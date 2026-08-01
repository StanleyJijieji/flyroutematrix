'use strict';
/*
 * 一次性迁移：把 flyroutematrix 旧 app.db 里的 countries/cities/airports 复制到 base.db
 * 运行：cd services/base-data && node migrate-from-appdb.js
 * 保留原始 id（airports.city_id 引用不变）。cities.region_code 置空（旧库无 Region 层）。
 */
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { db } = require('./lib/db'); // 触发 base.db 建表

const APP_DB = path.join(__dirname, '..', 'flyroutematrix', 'data', 'app.db');
if (!path.basename(APP_DB)) { console.error('路径错误'); process.exit(1); }

console.log('源 app.db:', APP_DB);
const src = new DatabaseSync(APP_DB, { readOnly: true });

function tableExists(t) {
  return !!src.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(t);
}

let cC = 0, cCi = 0, cA = 0;

if (tableExists('countries')) {
  const useTx = db.exec.bind(db);
  for (const r of src.prepare('SELECT code, name FROM countries').all()) {
    try { db.prepare('INSERT OR IGNORE INTO countries (code, name) VALUES (?,?)').run(r.code, r.name); cC++; } catch {}
  }
}
if (tableExists('cities')) {
  for (const r of src.prepare('SELECT id, code, name, country_code, lat, lng FROM cities').all()) {
    try {
      db.prepare('INSERT OR IGNORE INTO cities (id, code, name, country_code, region_code, lat, lng) VALUES (?,?,?,?,NULL,?,?)')
        .run(r.id, r.code, r.name, r.country_code, r.lat, r.lng);
      cCi++;
    } catch {}
  }
  // 同步自增序列，避免后续插入冲突
  try { db.exec("UPDATE sqlite_sequence SET seq=(SELECT MAX(id) FROM cities) WHERE name='cities'"); } catch {}
}
if (tableExists('airports')) {
  for (const r of src.prepare('SELECT id, iata, icao, name, city_id, country_code, lat, lng, type, scheduled_service FROM airports').all()) {
    try {
      db.prepare('INSERT OR IGNORE INTO airports (id, iata, icao, name, city_id, country_code, lat, lng, type, scheduled_service) VALUES (?,?,?,?,?,?,?,?,?,?)')
        .run(r.id, r.iata, r.icao, r.name, r.city_id, r.country_code, r.lat, r.lng, r.type, r.scheduled_service);
      cA++;
    } catch {}
  }
  try { db.exec("UPDATE sqlite_sequence SET seq=(SELECT MAX(id) FROM airports) WHERE name='airports'"); } catch {}
}

console.log(`迁移完成: countries=${cC}, cities=${cCi}, airports=${cA}`);
console.log('base.db:', path.join(__dirname, 'data', 'base.db'));
src.close();
