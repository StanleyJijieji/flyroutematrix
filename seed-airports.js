'use strict';
/*
 * 从 data/airports.csv 导入 countries / cities / airports 三张表
 * 用法: node seed-airports.js
 * 可重复运行，使用 INSERT OR IGNORE / OR REPLACE
 */

const fs = require('node:fs');
const path = require('node:path');
const { db } = require('./lib/db');

const CSV_PATH = path.join(__dirname, 'data', 'airports.csv');

if (!fs.existsSync(CSV_PATH)) {
  console.error('找不到 data/airports.csv');
  process.exit(1);
}

// ---- CSV 解析（简单版，处理引号）----
function parseCSV(text) {
  const lines = text.split('\n').filter(l => l.trim());
  const headers = lines[0].split(',');
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const row = {};
    const cells = [];
    let cur = '', inQuote = false;
    for (const ch of lines[i]) {
      if (ch === '"') { inQuote = !inQuote; continue; }
      if (ch === ',' && !inQuote) { cells.push(cur); cur = ''; continue; }
      cur += ch;
    }
    cells.push(cur);
    for (let j = 0; j < headers.length; j++) {
      row[headers[j].trim()] = (cells[j] || '').trim();
    }
    rows.push(row);
  }
  return rows;
}

console.log('读取 CSV...');
const rows = parseCSV(fs.readFileSync(CSV_PATH, 'utf8'));
console.log(`共 ${rows.length} 条机场记录`);

// ---- 预处理语句 ----
const upsertCountry = db.prepare(
  `INSERT OR IGNORE INTO countries (code, name) VALUES (?, ?)`
);
const findCity = db.prepare(
  `SELECT id FROM cities WHERE name = ? AND country_code = ?`
);
const insertCity = db.prepare(
  `INSERT INTO cities (code, name, country_code, lat, lng) VALUES (?, ?, ?, ?, ?)`
);
const insertAirport = db.prepare(
  `INSERT OR REPLACE INTO airports (iata, icao, name, city_id, country_code, lat, lng, type, scheduled_service)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
);

// ---- 导入 ----
const tx = db.exec.bind(db); // 事务
let countryCount = 0, cityCount = 0, airportCount = 0;

db.exec('BEGIN');
try {
  for (const row of rows) {
    const countryCode = row.country_code;
    const countryName = row.country;
    if (!countryCode) continue;

    // 1. 国家
    const before = upsertCountry.run(countryCode, countryName).changes;
    // 也可以用 count 判断，但简单跑就行

    // 2. 城市（按 municipality 名 + country 去重）
    const cityName = row.municipality || row.name;
    let cityRow = findCity.get(cityName, countryCode);
    if (!cityRow) {
      const lat = parseFloat(row.latitude) || 0;
      const lng = parseFloat(row.longitude) || 0;
      const result = insertCity.run(null, cityName, countryCode, lat, lng);
      cityRow = { id: result.lastInsertRowid };
      cityCount++;
    }

    // 3. 机场
    const iata = row.iata || null;
    const icao = row.icao || null;
    const lat = parseFloat(row.latitude) || 0;
    const lng = parseFloat(row.longitude) || 0;
    const scheduled = row.scheduled_service === 'true' ? 1 : 0;
    insertAirport.run(iata, icao, row.name, cityRow.id, countryCode, lat, lng, row.type, scheduled);
    airportCount++;
  }
  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  console.error('导入失败:', e.message);
  process.exit(1);
}

// ---- 统计 ----
const countries = db.prepare('SELECT COUNT(*) as n FROM countries').get();
const cities = db.prepare('SELECT COUNT(*) as n FROM cities').get();
const airports = db.prepare('SELECT COUNT(*) as n FROM airports').get();
console.log(`导入完成: ${countries.n} 个国家, ${cities.n} 个城市, ${airports.n} 个机场`);

// 导出部分中国机场供参考
const cnAirports = db.prepare("SELECT a.iata, a.name, c.name as city FROM airports a JOIN cities c ON a.city_id = c.id WHERE a.country_code = 'CN' AND a.iata != '' LIMIT 10").all();
console.log('\n中国机场示例:');
cnAirports.forEach(a => console.log(`  ${a.iata} - ${a.name} (${a.city})`));
