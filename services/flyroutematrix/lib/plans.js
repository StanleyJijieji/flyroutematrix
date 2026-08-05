'use strict';
/*
 * 行程规划：CRUD + 多段搜索 + 分析（调用 solve 引擎）
 */

const { all, get, run, nowISO, baseAll, baseGet } = require('./db');
const { readJSON, sendJSON } = require('./http');
const auth = require('./auth');
const { solve } = require('./engine');

// ---- Plan CRUD ----

async function list(req, res) {
  const payload = auth.requireAuth(req, res);
  if (!payload) return;
  const rows = all('SELECT * FROM plans WHERE user_id=? ORDER BY updated_at DESC', payload.user_id);
  const result = rows.map(parsePlan);
  return sendJSON(res, 200, { ok: true, data: result });
}

async function getOne(req, res, params) {
  const payload = auth.requireAuth(req, res);
  if (!payload) return;
  const row = get('SELECT * FROM plans WHERE id=? AND user_id=?', Number(params.id), payload.user_id);
  if (!row) return sendJSON(res, 404, { ok: false, error: '规划不存在' });
  const plan = parsePlan(row);
  // Also fetch associated fares
  const fares = all('SELECT * FROM fare_groups WHERE plan_id=? ORDER BY created_at DESC', Number(params.id));
  plan.fares = fares.map(parseFare);
  return sendJSON(res, 200, { ok: true, data: plan });
}

async function create(req, res) {
  const payload = auth.requireAuth(req, res);
  if (!payload) return;
  const body = await readJSON(req);
  const { name, origin_city, return_city, depart_date, return_date, stopovers } = body;
  if (!name || !origin_city || !depart_date || !return_date) {
    return sendJSON(res, 400, { ok: false, error: '缺少必填字段: name, origin_city, depart_date, return_date' });
  }
  const rc = return_city || origin_city; // default return = origin
  const now = nowISO();
  const result = run(
    'INSERT INTO plans (user_id, name, origin_city, return_city, depart_date, return_date, stopovers_json, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    payload.user_id, name, origin_city.toUpperCase(), rc.toUpperCase(), depart_date, return_date,
    JSON.stringify(stopovers || []), 'draft', now, now
  );
  return sendJSON(res, 200, { ok: true, id: result.lastInsertRowid });
}

async function update(req, res, params) {
  const payload = auth.requireAuth(req, res);
  if (!payload) return;
  const body = await readJSON(req);
  const id = Number(params.id);
  const existing = get('SELECT * FROM plans WHERE id=? AND user_id=?', id, payload.user_id);
  if (!existing) return sendJSON(res, 404, { ok: false, error: '规划不存在' });

  const fields = [];
  const vals = [];
  for (const k of ['name', 'origin_city', 'return_city', 'depart_date', 'return_date', 'status']) {
    if (body[k] !== undefined) {
      fields.push(`${k}=?`);
      vals.push(k.includes('city') ? body[k].toUpperCase() : body[k]);
    }
  }
  if (body.stopovers !== undefined) {
    fields.push('stopovers_json=?');
    vals.push(JSON.stringify(body.stopovers));
  }
  fields.push('updated_at=?');
  vals.push(nowISO());
  vals.push(id);
  run(`UPDATE plans SET ${fields.join(',')} WHERE id=?`, ...vals);
  return sendJSON(res, 200, { ok: true });
}

async function remove(req, res, params) {
  const payload = auth.requireAuth(req, res);
  if (!payload) return;
  const id = Number(params.id);
  run('DELETE FROM fare_groups WHERE plan_id=?', id);
  run('DELETE FROM plans WHERE id=? AND user_id=?', id, payload.user_id);
  return sendJSON(res, 200, { ok: true });
}

// ---- Multi-step search ----

async function search(req, res, params) {
  const payload = auth.requireAuth(req, res);
  if (!payload) return;
  const id = Number(params.id);
  const plan = get('SELECT * FROM plans WHERE id=? AND user_id=?', id, payload.user_id);
  if (!plan) return sendJSON(res, 404, { ok: false, error: '规划不存在' });

  const stopovers = JSON.parse(plan.stopovers_json || '[]');
  const origin = plan.origin_city;
  const returnCity = plan.return_city;

  // Step 1: Resolve cities to airports
  // Build city pairs: origin -> stop1, stop1 -> stop2, ..., stopN -> returnCity (and reverse)
  const cities = [origin, ...stopovers.map(s => s.city_code), returnCity];
  const cityPairs = [];
  for (let i = 0; i < cities.length - 1; i++) {
    cityPairs.push({ from: cities[i], to: cities[i + 1], direction: 'outbound' });
    cityPairs.push({ from: cities[i + 1], to: cities[i], direction: 'return' });
  }

  // Resolve each city to its airports (IATA large/medium only)
  // 策略: 1) city_code 本身就是 IATA 码  2) 城市中文名 → airports.name_zh LIKE  3) keywords LIKE
  const cityAirports = {};
  for (const cityCode of [...new Set(cities)]) {
    // 策略1: city_code 直接是机场 IATA 码
    let airports = baseAll(
      `SELECT iata_code FROM airports WHERE iata_code=? AND iata_code != '' AND type IN ('large_airport','medium_airport')`,
      cityCode
    );
    // 策略2: 城市中文名 → name_zh 模糊匹配
    if (airports.length === 0) {
      const cityRow = baseGet('SELECT name FROM cities WHERE code=?', cityCode);
      if (cityRow) {
        airports = baseAll(
          `SELECT iata_code FROM airports WHERE name_zh LIKE ? AND iata_code != '' AND type IN ('large_airport','medium_airport') ORDER BY type DESC`,
          `%${cityRow.name}%`
        );
      }
    }
    // 策略3: keywords 字段包含城市码
    if (airports.length === 0) {
      airports = baseAll(
        `SELECT iata_code FROM airports WHERE keywords LIKE ? AND iata_code != '' AND type IN ('large_airport','medium_airport') ORDER BY type DESC`,
        `%${cityCode}%`
      );
    }
    cityAirports[cityCode] = airports.map(a => a.iata_code);
  }

  // Step 2: Search flights for each airport pair
  const BASE_DATA_URL = process.env.BASE_DATA_URL || 'http://localhost:3002';
  const allFlights = [];

  for (const pair of cityPairs) {
    const fromAirports = cityAirports[pair.from] || [];
    const toAirports = cityAirports[pair.to] || [];
    for (const fromCode of fromAirports) {
      for (const toCode of toAirports) {
        try {
          const date = pair.direction === 'return' ? plan.return_date : plan.depart_date;
          const url = `${BASE_DATA_URL}/api/public/flights?from=${fromCode}&to=${toCode}&date=${date}`;
          const resp = await fetch(url);
          const data = await resp.json();
          if (data.ok && data.data) {
            for (const flight of data.data) {
              allFlights.push({
                ...flight,
                city_from: pair.from,
                city_to: pair.to,
                direction: pair.direction,
                from_airport: fromCode,
                to_airport: toCode,
              });
            }
          }
        } catch (e) {
          // ignore fetch errors
        }
      }
    }
  }

  // Update plan status
  run('UPDATE plans SET status=?, updated_at=? WHERE id=?', 'results', nowISO(), id);

  return sendJSON(res, 200, { ok: true, data: { flights: allFlights, cityAirports } });
}

// ---- Analyze (uses solve engine) ----

async function analyze(req, res, params) {
  const payload = auth.requireAuth(req, res);
  if (!payload) return;
  const id = Number(params.id);
  const plan = get('SELECT * FROM plans WHERE id=? AND user_id=?', id, payload.user_id);
  if (!plan) return sendJSON(res, 404, { ok: false, error: '规划不存在' });

  const stopovers = JSON.parse(plan.stopovers_json || '[]');

  // Check closure: at least 1 outbound fare + 1 return fare
  const fares = all('SELECT * FROM fare_groups WHERE plan_id=?', id);
  const parsedFares = fares.map(parseFare);

  const hasOutbound = parsedFares.some(f => f.origin === plan.origin_city);
  const hasReturn = parsedFares.some(f => f.destination === plan.return_city || f.origin === plan.return_city);

  if (!hasOutbound || !hasReturn) {
    return sendJSON(res, 400, { ok: false, error: '需要至少录入去程和回程各一张票价才能分析' });
  }

  // Build solve params
  const solveParams = {
    origin: plan.origin_city,
    destination: plan.return_city,
    transit_cities: stopovers.map(s => ({ code: s.city_code, desire: s.priority || 50 })),
    lodging_tier: '3star_downtown',
    daily_tier: 'comfort',
    weights: { cost: 0.5, comfort: 0.3, desire: 0.2 },
    plan_id: id,
  };

  const result = solve(solveParams);
  if (result.error) {
    return sendJSON(res, 400, { ok: false, error: result.error });
  }

  // Save solve record
  run('INSERT INTO trips (user_email, params_json, result_json, created_at) VALUES (?,?,?,?)',
    payload.email, JSON.stringify(solveParams), JSON.stringify(result.candidates.slice(0, 3)), nowISO());

  // Update plan status
  run('UPDATE plans SET status=?, updated_at=? WHERE id=?', 'analyzed', nowISO(), id);

  return sendJSON(res, 200, { ok: true, data: result.candidates });
}

// ---- Fare input (for plan) ----

async function createFare(req, res, params) {
  const payload = auth.requireAuth(req, res);
  if (!payload) return;
  const id = Number(params.id);
  const plan = get('SELECT id FROM plans WHERE id=? AND user_id=?', id, payload.user_id);
  if (!plan) return sendJSON(res, 404, { ok: false, error: '规划不存在' });

  const body = await readJSON(req);
  const { type, segments, price, currency, source } = body;
  if (!type || !Array.isArray(segments) || segments.length === 0 || price == null) {
    return sendJSON(res, 400, { ok: false, error: '缺少必填字段: type, segments, price' });
  }
  if (!['ow', 'rt', 'oj'].includes(type)) {
    return sendJSON(res, 400, { ok: false, error: 'type 必须是 ow/rt/oj' });
  }
  const origin = segments[0].origin;
  const destination = segments[0].dest;
  const result = run(
    'INSERT INTO fare_groups (type,origin,destination,price,currency,source,segments_json,plan_id,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    type, origin.toUpperCase(), destination.toUpperCase(),
    Number(price), currency || 'CNY', source || 'manual',
    JSON.stringify(segments), id, nowISO()
  );
  return sendJSON(res, 200, { ok: true, id: result.lastInsertRowid });
}

async function deleteFare(req, res, params) {
  const payload = auth.requireAuth(req, res);
  if (!payload) return;
  const fareId = Number(params.fareId);
  run('DELETE FROM fare_groups WHERE id=? AND plan_id=?', fareId, Number(params.id));
  return sendJSON(res, 200, { ok: true });
}

// ---- Helpers ----

function parsePlan(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    origin_city: row.origin_city,
    return_city: row.return_city,
    depart_date: row.depart_date,
    return_date: row.return_date,
    stopovers: JSON.parse(row.stopovers_json || '[]'),
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function parseFare(row) {
  return { ...row, segments: JSON.parse(row.segments_json) };
}

module.exports = { list, getOne, create, update, remove, search, analyze, createFare, deleteFare };
