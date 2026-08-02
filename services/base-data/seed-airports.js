'use strict';
/*
 * 机场数据合并导入 —— 22 字段统一 Schema
 * 数据源：
 *   1. data/rawdata/airports (1).csv  — OurAirports 格式（85K+ 行，主数据源）
 *   2. data/rawdata/airports.csv      — ThePortIndex 格式（9K+ 行，补充跑道/slug）
 *   3. data/rawdata/airportcn.txt     — 中国民航机场中文名称（IATA/ICAO → 中文地名）
 * 合并键：ident
 * 用法: node seed-airports.js
 * 可重复运行（先清空 airports 表再导入）
 */

const fs = require('node:fs');
const path = require('node:path');
const { db, run, all } = require('./lib/db');

const CSV1 = path.join(__dirname, 'data', 'rawdata', 'airports (1).csv');
const CSV2 = path.join(__dirname, 'data', 'rawdata', 'airports.csv');
const CN_TXT = path.join(__dirname, 'data', 'rawdata', 'airportcn.txt');

if (!fs.existsSync(CSV1)) { console.error('找不到', CSV1); process.exit(1); }
if (!fs.existsSync(CSV2)) { console.error('找不到', CSV2); process.exit(1); }
if (!fs.existsSync(CN_TXT)) { console.error('找不到', CN_TXT); process.exit(1); }

// ---- CSV 解析（处理引号、逗号、转义双引号）----
function parseCSV(text) {
  const rows = [];
  let row = [], cell = '', inQuote = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuote) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else inQuote = false;
      } else cell += ch;
    } else {
      if (ch === '"') inQuote = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (ch === '\r') { /* skip */ }
      else cell += ch;
    }
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }

  const headers = rows[0].map(h => h.trim().replace(/^"|"$/g, ''));
  return rows.slice(1)
    .filter(r => r.length > 1 || (r.length === 1 && r[0].trim()))
    .map(r => {
      const obj = {};
      for (let i = 0; i < headers.length; i++) {
        obj[headers[i]] = (r[i] || '').trim();
      }
      return obj;
    });
}

// ---- 解析 airportcn.txt（Tab 分隔，兼容 \r / \n / \r\n 换行）----
// 格式: 行号 \t 四字码(ICAO) \t 三字码(IATA) \t 协调机场 \t 简称 \t 英文地名 \t 中文地名
function parseAirportCn(text) {
  const nameByIATA = new Map();
  const nameByICAO = new Map();
  // 去除 BOM，统一换行后逐行处理
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  for (const line of lines) {
    if (!line.trim()) continue;
    const cols = line.split('\t');
    if (cols.length < 7) continue;
    // 跳过表头
    if (cols[0].trim() === '行号') continue;
    const icao = (cols[1] || '').trim();
    const iata = (cols[2] || '').trim();
    const nameZh = (cols[6] || '').trim();
    if (!nameZh) continue;
    if (iata) nameByIATA.set(iata, nameZh);
    if (icao) nameByICAO.set(icao, nameZh);
  }
  return { nameByIATA, nameByICAO };
}

// ---- 清洗工具 ----

// 布尔值归一化: yes/true/1 → 1, no/false/0/'' → 0
function parseBool(val) {
  if (!val) return 0;
  const v = String(val).toLowerCase().trim();
  return (v === 'yes' || v === 'true' || v === '1') ? 1 : 0;
}

// ICAO 校验：严格 4 位字符才算标准 ICAO 代码
function isValidICAO(code) {
  return code && code.length === 4 && /^[A-Z0-9]{4}$/.test(code);
}

// IATA 校验：3 位大写字母/数字
function isValidIATA(code) {
  return code && code.length === 3 && /^[A-Z0-9]{3}$/.test(code);
}

// slug 生成: name + ident → 小写横线分隔
function generateSlug(name, ident) {
  const base = (name || '').toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const suffix = ident ? '-' + ident.toLowerCase() : '';
  return (base || 'airport') + suffix;
}

// 国家码 → 大洲映射（用于 CSV2 独有记录补全 continent）
const COUNTRY_CONTINENT = {
  US:'NA',CA:'NA',MX:'NA',GT:'NA',BZ:'NA',SV:'NA',HN:'NA',NI:'NA',CR:'NA',PA:'NA',
  CU:'NA',JM:'NA',HT:'NA',DO:'NA',BS:'NA',BB:'NA',TT:'NA',PR:'NA',KN:'NA',LC:'NA',
  VC:'NA',AG:'NA',DM:'NA',GD:'NA',GL:'NA',PM:'NA',MQ:'NA',GP:'NA',MF:'NA',BL:'NA',
  CW:'NA',AW:'NA',BQ:'NA',SX:'NA',KY:'NA',BM:'NA',TC:'NA',VG:'NA',VI:'NA',BZ:'NA',
  CN:'AS',JP:'AS',KR:'AS',KP:'AS',IN:'AS',PK:'AS',BD:'AS',BT:'AS',VN:'AS',TH:'AS',
  LA:'AS',KH:'AS',MM:'AS',MY:'AS',SG:'AS',ID:'AS',PH:'AS',BN:'AS',TL:'AS',LK:'AS',
  MV:'AS',AF:'AS',IR:'AS',IQ:'AS',SA:'AS',AE:'AS',QA:'AS',BH:'AS',KW:'AS',OM:'AS',
  YE:'AS',SY:'AS',LB:'AS',JO:'AS',IL:'AS',PS:'AS',TR:'AS',GE:'AS',AM:'AS',AZ:'AS',
  KZ:'AS',UZ:'AS',TM:'AS',KG:'AS',TJ:'AS',MN:'AS',TW:'AS',HK:'AS',MO:'AS',NP:'AS',
  GB:'EU',FR:'EU',DE:'EU',IT:'EU',ES:'EU',PT:'EU',NL:'EU',BE:'EU',LU:'EU',IE:'EU',
  DK:'EU',SE:'EU',NO:'EU',FI:'EU',IS:'EU',AT:'EU',CH:'EU',LI:'EU',MC:'EU',AD:'EU',
  SM:'EU',VA:'EU',MT:'EU',PL:'EU',CZ:'EU',SK:'EU',HU:'EU',RO:'EU',BG:'EU',GR:'EU',
  SI:'EU',HR:'EU',RS:'EU',BA:'EU',MK:'EU',AL:'EU',ME:'EU',XK:'EU',LT:'EU',LV:'EU',
  EE:'EU',BY:'EU',UA:'EU',MD:'EU',RU:'EU',
  BR:'SA',AR:'SA',CL:'SA',CO:'SA',PE:'SA',VE:'SA',EC:'SA',BO:'SA',PY:'SA',UY:'SA',
  GY:'SA',SR:'SA',FK:'SA',GF:'SA',
  AU:'OC',NZ:'OC',PG:'OC',FJ:'OC',SB:'OC',VU:'OC',NC:'OC',PF:'OC',TO:'OC',WS:'OC',
  KI:'OC',TV:'OC',NR:'OC',PW:'OC',MH:'OC',FM:'OC',CK:'OC',NU:'OC',WF:'OC',PN:'OC',
  TF:'OC',CC:'OC',CX:'OC',
  EG:'AF',SD:'AF',SS:'AF',ET:'AF',ER:'AF',DJ:'AF',SO:'AF',KE:'AF',UG:'AF',TZ:'AF',
  RW:'AF',BI:'AF',MZ:'AF',MW:'AF',ZM:'AF',ZW:'AF',BW:'AF',NA:'AF',ZA:'AF',LS:'AF',
  SZ:'AF',AO:'AF',CG:'AF',CD:'AF',CF:'AF',GA:'AF',CM:'AF',TD:'AF',NE:'AF',NG:'AF',
  BJ:'AF',TG:'AF',GH:'AF',CI:'AF',BF:'AF',ML:'AF',SN:'AF',GM:'AF',GW:'AF',GN:'AF',
  SL:'AF',LR:'AF',MR:'AF',DZ:'AF',TN:'AF',LY:'AF',MA:'AF',EH:'AF',ST:'AF',GQ:'AF',
  KM:'AF',MG:'AF',MU:'AF',SC:'AF',CV:'AF',RE:'AF',YT:'AF',SH:'AC',
  AQ:'AN',BV:'AN',HM:'AN',GS:'AN',
};

function deriveContinent(countryCode) {
  return COUNTRY_CONTINENT[countryCode] || null;
}

// ---- 读取并解析两个 CSV ----
console.log('📂 读取 CSV1 (OurAirports)...');
const rows1 = parseCSV(fs.readFileSync(CSV1, 'utf8'));
console.log(`   ${rows1.length} 条记录`);

console.log('📂 读取 CSV2 (ThePortIndex)...');
const rows2 = parseCSV(fs.readFileSync(CSV2, 'utf8'));
console.log(`   ${rows2.length} 条记录`);

// ---- 读取并解析机场中文名称 ----
console.log('📂 读取 airportcn.txt (中文名称)...');
const { nameByIATA, nameByICAO } = parseAirportCn(fs.readFileSync(CN_TXT, 'utf8'));
console.log(`   IATA 映射 ${nameByIATA.size} 条, ICAO 映射 ${nameByICAO.size} 条`);

// ---- 构建 CSV2 ident 索引（用于合并）----
const csv2ByIdent = {};
for (const r of rows2) {
  if (r.ident) csv2ByIdent[r.ident] = r;
}

// ---- 收集国家码（确保 FK 完整）----
const countryMap = new Map(); // code → name
for (const r of rows1) {
  if (r.iso_country) countryMap.set(r.iso_country, null); // CSV1 无国家名
}
for (const r of rows2) {
  if (r.country_code) countryMap.set(r.country_code, r.country || null);
}

// ---- 导入 ----
const VALID_TYPES = new Set(['large_airport','medium_airport','small_airport','heliport','seaplane_base','balloonport','closed']);

const insertStmt = db.prepare(
  `INSERT INTO airports
     (ident, type, name, name_zh, latitude_deg, longitude_deg, elevation_ft,
      continent, iso_country, iso_region, municipality, scheduled_service,
      icao_code, iata_code, gps_code, local_code,
      runway_count, longest_runway_ft, home_link, slug, keywords)
   VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
);

let stats = { total: 0, fromCSV1: 0, fromCSV2Only: 0, merged: 0, countries: 0, dupIATA: 0, nameZh: 0 };

// 跟踪已使用的 IATA 代码（iata_code 有 UNIQUE 约束，重复时置空保留记录）
const usedIATA = new Set();

db.exec('BEGIN');
try {
  // 1. 确保国家数据存在（FK 引用）
  for (const [code, name] of countryMap) {
    const existing = db.prepare('SELECT code FROM countries WHERE code=?').get(code);
    if (!existing) {
      run('INSERT INTO countries (code, name, visible) VALUES (?, ?, 1)', code, name || code);
      stats.countries++;
    } else if (name) {
      // 补充国家名（若原库只有 code）
      run('UPDATE countries SET name=? WHERE code=? AND (name IS NULL OR name=code)', name, code);
    }
  }

  // 2. 清空旧数据
  run('DELETE FROM airports');
  // 重置自增序列
  try { db.exec("UPDATE sqlite_sequence SET seq=0 WHERE name='airports'"); } catch (_) {}

  // 3. 导入 CSV1（主数据源），合并 CSV2 数据
  const csv1Idents = new Set();
  for (const r of rows1) {
    const ident = r.ident;
    if (!ident) continue;
    csv1Idents.add(ident);

    const c2 = csv2ByIdent[ident];

    // ICAO 校验：非 4 位代码移入 local_code
    let icaoCode = (r.icao_code || '').trim();
    let localCode = (r.local_code || '').trim();
    if (!isValidICAO(icaoCode)) {
      if (icaoCode && !localCode) localCode = icaoCode;
      icaoCode = '';
    }
    // 如果 CSV1 无有效 ICAO，尝试从 CSV2 补充
    if (!icaoCode && c2 && isValidICAO(c2.icao)) {
      icaoCode = c2.icao;
    }

    // IATA 校验
    let iataCode = (r.iata_code || '').trim();
    if (!isValidIATA(iataCode)) {
      // 非标准 IATA，移入 local_code
      if (iataCode && !localCode) localCode = iataCode;
      iataCode = '';
    }
    if (!iataCode && c2 && isValidIATA(c2.iata)) {
      iataCode = c2.iata;
    }
    // IATA 去重：重复的 IATA 置空（保留机场记录但不设 IATA）
    if (iataCode && usedIATA.has(iataCode)) { iataCode = ''; stats.dupIATA++; }
    if (iataCode) usedIATA.add(iataCode);

    // 中文名称查找（优先 IATA，其次 ICAO）
    let nameZh = null;
    if (iataCode && nameByIATA.has(iataCode)) nameZh = nameByIATA.get(iataCode);
    else if (icaoCode && nameByICAO.has(icaoCode)) nameZh = nameByICAO.get(icaoCode);
    if (nameZh) stats.nameZh++;

    // 跑道数据（来自 CSV2）
    let runwayCount = null, longestRunwayFt = null;
    if (c2) {
      runwayCount = parseInt(c2.runway_count) || null;
      longestRunwayFt = parseInt(c2.longest_runway_ft) || null;
      stats.merged++;
    }

    // slug
    let slug = (c2 && c2.slug) ? c2.slug.trim() : '';
    if (!slug) slug = generateSlug(r.name, ident);

    // type 校验
    let type = (r.type || '').trim();
    if (!VALID_TYPES.has(type)) type = type || null;

    insertStmt.run(
      ident,
      type,
      r.name || 'Unknown',
      nameZh,
      parseFloat(r.latitude_deg) || null,
      parseFloat(r.longitude_deg) || null,
      parseInt(r.elevation_ft) || null,
      (r.continent || '').trim() || null,
      (r.iso_country || '').trim() || null,
      (r.iso_region || '').trim() || null,
      (r.municipality || '').trim() || null,
      parseBool(r.scheduled_service),
      icaoCode || null,
      iataCode || null,
      (r.gps_code || '').trim() || null,
      localCode || null,
      runwayCount,
      longestRunwayFt,
      (r.home_link || '').trim() || null,
      slug || null,
      (r.keywords || '').trim() || null
    );
    stats.fromCSV1++;
    stats.total++;
  }

  // 4. 导入 CSV2 独有记录（不在 CSV1 中的）
  for (const r of rows2) {
    const ident = (r.ident || '').trim();
    if (!ident || csv1Idents.has(ident)) continue;

    // ICAO 校验
    let icaoCode = (r.icao || '').trim();
    let localCode = '';
    if (!isValidICAO(icaoCode)) {
      if (icaoCode) localCode = icaoCode;
      icaoCode = '';
    }

    let iataCode = (r.iata || '').trim();
    if (!isValidIATA(iataCode)) {
      if (iataCode && !localCode) localCode = iataCode;
      iataCode = '';
    }
    // IATA 去重
    if (iataCode && usedIATA.has(iataCode)) { iataCode = ''; stats.dupIATA++; }
    if (iataCode) usedIATA.add(iataCode);

    // 中文名称查找（优先 IATA，其次 ICAO）
    let nameZh = null;
    if (iataCode && nameByIATA.has(iataCode)) nameZh = nameByIATA.get(iataCode);
    else if (icaoCode && nameByICAO.has(icaoCode)) nameZh = nameByICAO.get(icaoCode);
    if (nameZh) stats.nameZh++;

    const countryCode = (r.country_code || '').trim();
    const slug = (r.slug || '').trim() || generateSlug(r.name, ident);
    let type = (r.type || '').trim();
    if (!VALID_TYPES.has(type)) type = type || null;

    insertStmt.run(
      ident,
      type,
      r.name || 'Unknown',
      nameZh,
      parseFloat(r.latitude) || null,
      parseFloat(r.longitude) || null,
      parseInt(r.elevation_ft) || null,
      deriveContinent(countryCode),
      countryCode || null,
      null, // CSV2 无 iso_region
      (r.municipality || '').trim() || null,
      parseBool(r.scheduled_service),
      icaoCode || null,
      iataCode || null,
      null, // CSV2 无 gps_code
      localCode || null,
      parseInt(r.runway_count) || null,
      parseInt(r.longest_runway_ft) || null,
      null, // CSV2 无 home_link（url 是第三方链接，已按规则舍弃）
      slug || null,
      null  // CSV2 无 keywords
    );
    stats.fromCSV2Only++;
    stats.total++;
  }

  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  console.error('❌ 导入失败:', e.message);
  console.error(e.stack);
  process.exit(1);
}

// ---- 统计输出 ----
const total = db.prepare('SELECT COUNT(*) as n FROM airports').get();
const withIATA = db.prepare("SELECT COUNT(*) as n FROM airports WHERE iata_code IS NOT NULL AND iata_code != ''").get();
const withNameZh = db.prepare("SELECT COUNT(*) as n FROM airports WHERE name_zh IS NOT NULL AND name_zh != ''").get();
const withScheduled = db.prepare('SELECT COUNT(*) as n FROM airports WHERE scheduled_service=1').get();
const byType = db.prepare("SELECT type, COUNT(*) as n FROM airports GROUP BY type ORDER BY n DESC").all();
const byCountry = db.prepare("SELECT iso_country, COUNT(*) as n FROM airports WHERE iso_country IS NOT NULL GROUP BY iso_country ORDER BY n DESC LIMIT 10").all();

console.log('\n✅ 导入完成！');
console.log(`   总机场数: ${total.n}`);
console.log(`   来源 CSV1 (OurAirports): ${stats.fromCSV1}`);
console.log(`   来源 CSV2 独有 (ThePortIndex): ${stats.fromCSV2Only}`);
console.log(`   两源合并记录: ${stats.merged}`);
console.log(`   新增国家: ${stats.countries}`);
console.log(`   有 IATA 代码: ${withIATA.n}`);
console.log(`   重复 IATA 置空: ${stats.dupIATA}`);
console.log(`   有中文名称: ${stats.nameZh} (DB ${withNameZh.n})`);
console.log(`   有定期航班: ${withScheduled.n}`);
console.log('\n   按类型分布:');
byType.forEach(t => console.log(`     ${t.type || '(空)'}: ${t.n}`));
console.log('\n   按国家 Top 10:');
byCountry.forEach(c => console.log(`     ${c.iso_country}: ${c.n}`));

// 中国机场示例
const cnAirports = db.prepare(
  "SELECT ident, iata_code, icao_code, name, name_zh, municipality, type FROM airports WHERE iso_country='CN' AND iata_code != '' LIMIT 10"
).all();
if (cnAirports.length) {
  console.log('\n   中国机场示例 (有 IATA):');
  cnAirports.forEach(a => console.log(`     ${a.iata_code} / ${a.icao_code || '----'} - ${a.name} | ${a.name_zh || '-'} (${a.municipality || '?'}) [${a.type}]`));
}
