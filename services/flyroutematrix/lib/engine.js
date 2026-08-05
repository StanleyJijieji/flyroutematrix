'use strict';
/*
 * 计算引擎：半自动求解（见 ADR-0003）
 * 1. 找最便宜往返票组做锚点
 * 2. 枚举中转城市子集 + 排列，找每段最便宜单程
 * 3. 算总成本（机票+住宿+日均+签证+当地交通）
 * 4. 算舒适度（红眼+转机超时，硬编码）
 * 5. 三维 min-max 归一化加权排序（见 ADR-0004）
 */

const { all, get, baseGet, baseAll } = require('./db');

// ---- 日期工具 ----
function parseDate(s) { return new Date(s); }
function daysBetween(a, b) { return Math.max(1, Math.round((parseDate(b) - parseDate(a)) / 86400000)); }
function getHour(iso) { return parseDate(iso).getHours(); }

// ---- 舒适度扣分（硬编码，见 CONTEXT.md Q13）----
const RED_EYE_START = 22, RED_EYE_END = 6, RED_EYE_PENALTY = 15;
const LAYOVER_THRESHOLD_H = 4, LAYOVER_PENALTY_PER_H = 3, LAYOVER_EXTRA_AT_8H = 10;

function isRedEye(depHour) { return depHour >= RED_EYE_START || depHour < RED_EYE_END; }

function comfortScore(anchor, legs) {
  let penalty = 0;
  const allSegs = [];
  if (anchor && anchor.segments) {
    // 往返模式：去程 → 中段 → 回程
    allSegs.push(...anchor.segments.slice(0, 1));
    allSegs.push(...legs.flatMap(l => l.segments || []));
    allSegs.push(...anchor.segments.slice(1));
  } else {
    // 环线模式：所有段按顺序
    allSegs.push(...legs.flatMap(l => l.segments || []));
  }
  // 红眼航班扣分
  for (const seg of allSegs) {
    if (seg.dep_time && isRedEye(getHour(seg.dep_time))) penalty += RED_EYE_PENALTY;
  }
  // 转机超时（仅扣 <24h 的连接，多日停留是正常旅行不是转机）
  for (let i = 0; i < allSegs.length - 1; i++) {
    if (!allSegs[i].arr_time || !allSegs[i + 1].dep_time) continue;
    const gapH = (parseDate(allSegs[i + 1].dep_time) - parseDate(allSegs[i].arr_time)) / 3600000;
    if (gapH > LAYOVER_THRESHOLD_H && gapH < 24) {
      penalty += (gapH - LAYOVER_THRESHOLD_H) * LAYOVER_PENALTY_PER_H;
      if (gapH > 8) penalty += LAYOVER_EXTRA_AT_8H;
    }
  }
  return penalty; // 越低越舒服
}

// ---- 签证计算（按入境次数，见 CONTEXT.md）----
function visaCost(citySequence) {
  // citySequence: [{code, country}] 按访问顺序，含锚点进出
  // 统计每国入境次数（连续同国不算新入境）
  const entries = {}; // country -> count
  let prevCountry = null;
  for (const c of citySequence) {
    if (c.country !== prevCountry) {
      entries[c.country] = (entries[c.country] || 0) + 1;
      prevCountry = c.country;
    }
  }
  // 查签证价：入境>1 用 multiple，否则 single；无记录视为免签
  let total = 0;
  const detail = [];
  for (const [country, count] of Object.entries(entries)) {
    const tier = count > 1 ? 'multiple' : 'single';
    // 跨库拆分：先从 base.db 查该国城市码，再从 app.db 查 cost_refs
    const cities = baseAllSafe("SELECT code FROM cities WHERE country_code=?", country);
    if (cities.length === 0) continue;
    const placeholders = cities.map(() => '?').join(',');
    const row = get(`SELECT price FROM cost_refs WHERE city_code IN (${placeholders}) AND category='visa' AND tier=?`, ...cities.map(c => c.code), tier);
    if (row) { total += row.price; detail.push({ country, entries: count, tier, price: row.price }); }
  }
  return { total, detail };
}

// ---- 住宿 / 日均 / 当地交通 ----
function cityCosts(cityCodes, tripDays, lodgingTier, dailyTier) {
  const numCities = new Set(cityCodes).size;
  const daysPerCity = Math.ceil(tripDays / numCities);
  let lodging = 0, daily = 0, transport = 0;
  const detail = { lodging: [], daily: [], transport: [] };
  for (const code of [...new Set(cityCodes)]) {
    const lodgingRow = get("SELECT price FROM cost_refs WHERE city_code=? AND category='lodging' AND tier=?", code, lodgingTier);
    if (lodgingRow) { const c = lodgingRow.price * daysPerCity; lodging += c; detail.lodging.push({ city: code, nights: daysPerCity, price: c }); }
    const dailyRow = get("SELECT price FROM cost_refs WHERE city_code=? AND category='daily' AND tier=?", code, dailyTier);
    if (dailyRow) { const c = dailyRow.price * daysPerCity; daily += c; detail.daily.push({ city: code, days: daysPerCity, price: c }); }
    const transportRow = get("SELECT price FROM cost_refs WHERE city_code=? AND category='transport' AND tier='local'", code);
    if (transportRow) { transport += transportRow.price; detail.transport.push({ city: code, price: transportRow.price }); }
  }
  return { lodging, daily, transport, detail };
}

// ---- 子集 + 排列枚举 ----
function* subsets(arr) {
  const n = arr.length;
  for (let mask = 0; mask < (1 << n); mask++) {
    const sub = [];
    for (let i = 0; i < n; i++) if (mask & (1 << i)) sub.push(arr[i]);
    yield sub;
  }
}

function* permutations(arr) {
  if (arr.length <= 1) { yield arr; return; }
  for (let i = 0; i < arr.length; i++) {
    const rest = [...arr.slice(0, i), ...arr.slice(i + 1)];
    for (const perm of permutations(rest)) yield [arr[i], ...perm];
  }
}

// ---- 查最便宜票组 ----
// 解析票组行，跳过日期为空的航段
function parseFare(row) {
  return { ...row, segments: JSON.parse(row.segments_json) };
}

// 检查票组是否有有效日期（所有航段都有 dep_time 和 arr_time）
function hasValidDates(fare) {
  return fare.segments.length > 0 && fare.segments.every(s => s.dep_time && s.arr_time);
}

function cheapestRT(origin, dest, planFilter = '') {
  const rows = all(`SELECT * FROM fare_groups WHERE type='rt' AND origin=? AND destination=? ${planFilter} ORDER BY price ASC`, origin, dest);
  // 优先选择有有效日期的票组
  for (const row of rows) {
    const fare = parseFare(row);
    if (hasValidDates(fare)) return fare;
  }
  // 没有有效日期的票组也返回（可能用户还没填日期）
  if (rows.length) return parseFare(rows[0]);
  return null;
}

function cheapestOW(origin, dest, planFilter = '') {
  const rows = all(`SELECT * FROM fare_groups WHERE type='ow' AND origin=? AND destination=? ${planFilter} ORDER BY price ASC`, origin, dest);
  for (const row of rows) {
    const fare = parseFare(row);
    if (hasValidDates(fare)) return fare;
  }
  if (rows.length) return parseFare(rows[0]);
  return null;
}

// 环线模式：查找某段航程的最便宜票段（先找 OW，再从 RT/OJ 中提取单程段）
// excludeIds: 已使用的 RT/OJ 票组 ID 集合（避免同一票组被重复计价）
function findSegment(origin, dest, excludeIds, planFilter = '') {
  // 1. 先找 OW 票组
  const ow = cheapestOW(origin, dest, planFilter);
  if (ow) return { id: ow.id, price: ow.price, segments: ow.segments, sourceType: 'ow' };

  // 2. 从 RT/OJ 票组中提取匹配段
  const rtRows = all(`SELECT * FROM fare_groups WHERE type IN ('rt','oj') ${planFilter} ORDER BY price ASC`);
  // 优先有有效日期的
  for (const row of rtRows) {
    if (excludeIds && excludeIds.has(row.id)) continue;
    const fare = parseFare(row);
    const seg = fare.segments.find(s => s.origin.toUpperCase() === origin && s.dest.toUpperCase() === dest);
    if (seg && seg.dep_time && seg.arr_time) {
      return { id: fare.id, price: fare.price, segments: [seg], sourceType: 'rt' };
    }
  }
  // 没有有效日期的也返回
  for (const row of rtRows) {
    if (excludeIds && excludeIds.has(row.id)) continue;
    const fare = parseFare(row);
    const seg = fare.segments.find(s => s.origin.toUpperCase() === origin && s.dest.toUpperCase() === dest);
    if (seg) {
      return { id: fare.id, price: fare.price, segments: [seg], sourceType: 'rt' };
    }
  }
  return null;
}

// ---- 归一化 + 加权 ----
function normalizeAndWeight(candidates, weights) {
  if (!candidates.length) return [];
  const costs = candidates.map(c => c.cost);
  const comforts = candidates.map(c => c.comfort);
  const desires = candidates.map(c => c.desireScore);
  const minC = Math.min(...costs), maxC = Math.max(...costs);
  const minF = Math.min(...comforts), maxF = Math.max(...comforts);
  const minD = Math.min(...desires), maxD = Math.max(...desires);

  for (const c of candidates) {
    const nCost = maxC === minC ? 1 : 1 - (c.cost - minC) / (maxC - minC);       // 成本越低分越高
    const nComfort = maxF === minF ? 1 : 1 - (c.comfort - minF) / (maxF - minF);  // 越舒服分越高
    const nDesire = maxD === minD ? 1 : (c.desireScore - minD) / (maxD - minD);    // 渴望越高分越高
    c.scores = { cost: nCost, comfort: nComfort, desire: nDesire };
    c.totalScore = weights.cost * nCost + weights.comfort * nComfort + weights.desire * nDesire;
  }
  candidates.sort((a, b) => b.totalScore - a.totalScore);
  return candidates;
}

// ---- 主求解 ----
function solve(params) {
  const { origin, destination, transit_cities = [], lodging_tier = '3star_downtown', daily_tier = 'budget', weights = { cost: 0.5, comfort: 0.3, desire: 0.2 } } = params;
  const planFilter = params.plan_id ? `AND plan_id=${Number(params.plan_id)}` : '';
  const originCode = origin.toUpperCase();
  const destCode = destination.toUpperCase();
  const isLoop = originCode === destCode; // 环线模式：出发=终点

  let anchor = null;
  let tripDays;

  if (!isLoop) {
    // 往返模式：找锚点往返票组
    anchor = cheapestRT(originCode, destCode, planFilter);
    if (!anchor) return { error: `找不到 ${originCode}↔${destCode} 的往返票组`, candidates: [] };
    tripDays = daysBetween(anchor.segments[0].dep_time, anchor.segments[anchor.segments.length - 1].dep_time);
    if (isNaN(tripDays)) {
      return { error: `锚点票组 #${anchor.id} 缺少日期信息，请在票组管理中补充航段出发和到达时间`, candidates: [] };
    }
  }

  // 2. 枚举子集 + 排列
  const candidates = [];
  const maxN = 5;
  const transit = transit_cities.filter(c => c.code && c.code.toUpperCase() !== destCode && (!isLoop || c.code.toUpperCase() !== originCode)).slice(0, maxN);

  if (isLoop && transit.length === 0) {
    return { error: '环线行程需要至少一个中转城市', candidates: [] };
  }

  const cityInfo = (code) => { const r = baseGet('SELECT country_code FROM cities WHERE code=?', code); return { code, country: r ? r.country_code : '??' }; };

  for (const subset of subsets(transit)) {
    for (const perm of permutations(subset)) {
      const permCodes = perm.map(c => c.code.toUpperCase());
      const legs = [];
      let valid = true;
      let airfare = 0;

      if (isLoop) {
        // 环线：origin → transit → ... → origin
        const itinerary = [originCode, ...permCodes, originCode];
        const usedFareIds = new Set();
        for (let i = 0; i < itinerary.length - 1; i++) {
          const seg = findSegment(itinerary[i], itinerary[i + 1], usedFareIds, planFilter);
          if (!seg) { valid = false; break; }
          legs.push(seg);
          // RT/OJ 票组只计一次价
          if (seg.sourceType === 'rt' && !usedFareIds.has(seg.id)) {
            usedFareIds.add(seg.id);
            airfare += seg.price;
          } else if (seg.sourceType === 'ow') {
            airfare += seg.price;
          }
        }
        // 行程天数从第一段出发到最后一段到达
        if (valid && legs.length > 0) {
          const firstDep = legs[0].segments[0]?.dep_time;
          const lastArr = legs[legs.length - 1].segments[legs[legs.length - 1].segments.length - 1]?.arr_time;
          if (firstDep && lastArr) tripDays = daysBetween(firstDep, lastArr);
          else tripDays = permCodes.length * 3; // 默认每城 3 天
        }
      } else {
        // 往返：锚点 + 中段
        const itinerary = [destCode, ...permCodes, destCode];
        if (permCodes.length > 0) {
          for (let i = 0; i < itinerary.length - 1; i++) {
            const fare = cheapestOW(itinerary[i], itinerary[i + 1], planFilter);
            if (!fare) { valid = false; break; }
            legs.push(fare);
          }
        }
        airfare = anchor.price + legs.reduce((s, l) => s + l.price, 0);
      }
      if (!valid) continue;

      // 签证：构建入境序列
      let entrySequence;
      if (isLoop) {
        entrySequence = [cityInfo(originCode), ...permCodes.map(cityInfo), cityInfo(originCode)];
      } else {
        entrySequence = [
          cityInfo(originCode),
          cityInfo(destCode),
          ...permCodes.map(cityInfo),
          cityInfo(destCode),
        ];
      }
      const visa = visaCost(entrySequence);

      // 住宿/日均/交通
      const visitedCities = isLoop ? [...permCodes] : [destCode, ...permCodes];
      const cc = cityCosts(visitedCities, tripDays, lodging_tier, daily_tier);

      // 总成本
      const cost = airfare + cc.lodging + cc.daily + cc.transport + visa.total;

      // 舒适度
      const comfort = comfortScore(anchor, legs);

      // 城市渴望分
      const desireScore = perm.reduce((s, c) => s + (Number(c.desire) || 0), 0);

      candidates.push({
        cities: isLoop ? [originCode, ...permCodes] : [destCode, ...permCodes],
        anchor: anchor ? { id: anchor.id, price: anchor.price, segments: anchor.segments } : null,
        legs: legs.map(l => ({ id: l.id, price: l.price, segments: l.segments })),
        cost, comfort, desireScore,
        breakdown: {
          airfare, lodging: cc.lodging, daily: cc.daily, transport: cc.transport, visa: visa.total,
          visaDetail: visa.detail, lodgingDetail: cc.detail.lodging, dailyDetail: cc.detail.daily,
          tripDays
        },
        visitedCities: perm.map(c => ({ code: c.code, desire: c.desire }))
      });
    }
  }

  // 3. 归一化 + 加权
  const scored = normalizeAndWeight(candidates, weights);

  return { candidates: scored.slice(0, 10) };
}

module.exports = { solve };
