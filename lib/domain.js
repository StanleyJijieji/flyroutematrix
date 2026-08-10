'use strict';
/*
 * 域 CRUD：城市 / 机场 / 票组 / 备用价格
 */

const { all, get, run, nowISO, baseAll } = require('./db');
const { readJSON, sendJSON } = require('./http');

// ==================== 城市（只读，数据来自 airports.csv 导入）====================

async function listCities(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const country = url.searchParams.get('country');
  const q = url.searchParams.get('q');
  let sql = `SELECT c.id, c.code, c.name, c.country_code, c.lat, c.lng, co.name as country_name
             FROM cities c JOIN countries co ON c.country_code = co.code`;
  const conditions = [], params = [];
  if (country) { conditions.push('c.country_code=?'); params.push(country.toUpperCase()); }
  if (q) { conditions.push('(c.code = ? OR c.name LIKE ? OR c.code LIKE ?)'); params.push(q.toUpperCase(), `%${q}%`, `%${q.toUpperCase()}%`); }
  if (conditions.length) sql += ' WHERE ' + conditions.join(' AND ');
  sql += ` ORDER BY CASE WHEN c.code = ? THEN 0 WHEN c.name LIKE ? THEN 1 ELSE 2 END, c.name LIMIT 100`;
  params.push(q ? q.toUpperCase() : '', q ? `%${q}%` : '%');
  return sendJSON(res, 200, { ok: true, data: baseAll(sql, ...params) });
}

// ==================== 机场（只读，来自 base.db）====================

async function listAirports(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const country = url.searchParams.get('country');
  const q = url.searchParams.get('q');
  const typeFilter = url.searchParams.get('types'); // e.g. 'large_airport,medium_airport'
  let sql = `SELECT a.id, a.iata_code AS iata, a.icao_code AS icao, a.name, a.name_zh,
                    a.latitude_deg AS lat, a.longitude_deg AS lng, a.type,
                    a.scheduled_service, a.municipality AS city_name,
                    a.iso_country AS country_code, a.ident
             FROM airports a`;
  const conditions = [], params = [];
  // Only airports with IATA codes by default
  conditions.push("a.iata_code != ''");
  if (country) { conditions.push('a.iso_country=?'); params.push(country.toUpperCase()); }
  if (q) {
    conditions.push('(a.name LIKE ? OR a.name_zh LIKE ? OR a.iata_code LIKE ? OR a.municipality LIKE ? OR a.keywords LIKE ?)');
    params.push(`%${q}%`, `%${q}%`, `%${q.toUpperCase()}%`, `%${q}%`, `%${q}%`);
  }
  if (typeFilter) {
    const types = typeFilter.split(',').map(s => s.trim()).filter(Boolean);
    if (types.length > 0) {
      conditions.push(`a.type IN (${types.map(() => '?').join(',')})`);
      params.push(...types);
    }
  }
  if (conditions.length) sql += ' WHERE ' + conditions.join(' AND ');
  // Order: large_airport first, then medium, then by scheduled_service
  sql += ` ORDER BY CASE a.type WHEN 'large_airport' THEN 0 WHEN 'medium_airport' THEN 1 ELSE 2 END, a.scheduled_service DESC LIMIT 200`;
  return sendJSON(res, 200, { ok: true, data: baseAll(sql, ...params) });
}

// ==================== 票组 ====================

async function listFares(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const type = url.searchParams.get('type');
  const origin = url.searchParams.get('origin');
  const dest = url.searchParams.get('destination');
  let sql = 'SELECT * FROM fare_groups';
  const conditions = [], params = [];
  if (type) { conditions.push('type=?'); params.push(type); }
  if (origin) { conditions.push('origin=?'); params.push(origin.toUpperCase()); }
  if (dest) { conditions.push('destination=?'); params.push(dest.toUpperCase()); }
  if (conditions.length) sql += ' WHERE ' + conditions.join(' AND ');
  sql += ' ORDER BY price ASC';
  const rows = all(sql, ...params);
  return sendJSON(res, 200, { ok: true, data: rows.map(parseFareRow) });
}

async function createFare(req, res) {
  const body = await readJSON(req);
  const { type, segments, price, currency, source } = body;
  if (!type || !Array.isArray(segments) || segments.length === 0 || price == null) {
    return sendJSON(res, 400, { ok: false, error: '缺少必填字段: type, segments, price' });
  }
  if (!['ow', 'rt', 'oj'].includes(type)) {
    return sendJSON(res, 400, { ok: false, error: 'type 必须是 ow/rt/oj' });
  }
  const origin = segments[0].origin;
  const destination = segments[0].dest; // 远端城市（OW/RT/OJ 都是去程到达地）
  const result = run(
    'INSERT INTO fare_groups (type,origin,destination,price,currency,source,segments_json,created_at) VALUES (?,?,?,?,?,?,?,?)',
    type, origin.toUpperCase(), destination.toUpperCase(),
    Number(price), currency || 'CNY', source || 'manual',
    JSON.stringify(segments), nowISO()
  );
  return sendJSON(res, 200, { ok: true, id: result.lastInsertRowid });
}

async function deleteFare(req, res, id) {
  run('DELETE FROM fare_groups WHERE id=?', Number(id));
  return sendJSON(res, 200, { ok: true });
}

function parseFareRow(row) {
  return { ...row, segments: JSON.parse(row.segments_json) };
}

// ==================== 备用价格 ====================

async function listCostRefs(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const city = url.searchParams.get('city');
  const category = url.searchParams.get('category');
  let sql = 'SELECT * FROM cost_refs';
  const conditions = [], params = [];
  if (city) { conditions.push('city_code=?'); params.push(city.toUpperCase()); }
  if (category) { conditions.push('category=?'); params.push(category); }
  if (conditions.length) sql += ' WHERE ' + conditions.join(' AND ');
  sql += ' ORDER BY city_code, category, tier';
  return sendJSON(res, 200, { ok: true, data: all(sql, ...params) });
}

async function upsertCostRef(req, res) {
  const { city_code, category, tier, price, currency, note } = await readJSON(req);
  if (!city_code || !category || !tier || price == null) {
    return sendJSON(res, 400, { ok: false, error: '缺少必填字段: city_code, category, tier, price' });
  }
  run(`INSERT INTO cost_refs (city_code,category,tier,price,currency,note) VALUES (?,?,?,?,?,?)
       ON CONFLICT(city_code,category,tier) DO UPDATE SET price=excluded.price, currency=excluded.currency, note=excluded.note`,
    city_code.toUpperCase(), category, tier, Number(price), currency || 'CNY', note || null);
  return sendJSON(res, 200, { ok: true });
}

async function deleteCostRef(req, res, id) {
  run('DELETE FROM cost_refs WHERE id=?', Number(id));
  return sendJSON(res, 200, { ok: true });
}

module.exports = {
  listCities,
  listAirports,
  listFares, createFare, deleteFare,
  listCostRefs, upsertCostRef, deleteCostRef
};
