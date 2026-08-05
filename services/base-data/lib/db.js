'use strict';
/*
 * 集解综合管理后台 · base.db 初始化
 * 执行 packages/contracts/base-schema.sql 建契约表 + admin 账户表（独立于 user-center）
 */
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'base.db');
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);

// 执行跨服务契约 schema（见 ADR-0006）
const schemaSql = fs.readFileSync(
  path.join(__dirname, '..', '..', '..', 'packages', 'contracts', 'base-schema.sql'),
  'utf8',
);

// Migration: airports 旧表 → 新 schema（22→21 字段：去 wikipedia_link，加 name_zh）
// 必须在执行 schemaSql 之前检查，否则旧表的 CREATE INDEX 会因列不存在而报错
// flight_schedules 的 FK 引用了 airports(iata)，旧表删除后 FK 失效，需一并重建
// 同时检测 iata_code 是否缺少 UNIQUE 约束（FK 引用需要）
try {
  const tableDef = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='airports'").get();
  if (tableDef) {
    const sql = tableDef.sql;
    const needsRebuild = sql.includes('lat REAL') || // 旧 schema (lat/lng/city_id)
                        (sql.includes('iata_code') && !sql.includes('iata_code TEXT UNIQUE')) || // 缺 UNIQUE
                        (sql.includes('wikipedia_link') && !sql.includes('name_zh')); // 有 wikipedia_link 无 name_zh
    if (needsRebuild) {
      db.exec('DROP TABLE IF EXISTS flight_schedules');
      db.exec('DROP TABLE IF EXISTS airports');
      console.log('✅ airports + flight_schedules 旧表已删除，将由新 schema 重建（需重新 seed 数据）');
    }
  }
} catch (_) { /* airports 表不存在，正常 */ }

// Migration: airlines 旧表（iata PRIMARY KEY）→ 新 schema（id PRIMARY KEY, iata UNIQUE）
try {
  const tableDef = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='airlines'").get();
  if (tableDef && tableDef.sql.includes('iata TEXT PRIMARY KEY')) {
    db.exec('DROP TABLE IF EXISTS airlines');
    console.log('✅ airlines 旧表已删除，将由新 schema 重建（需重新 seed 数据）');
  }
} catch (_) { /* airlines 表不存在，正常 */ }

// Migration: flight_schedules 旧表（无冗余字段）→ 新 schema（含冗余名称+航程时间）
// 必须在 schemaSql 之前执行，否则 CREATE TABLE IF NOT EXISTS 不会重建
try {
  const tableDef = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='flight_schedules'").get();
  if (tableDef && !tableDef.sql.includes('airline_name')) {
    db.exec('DROP TABLE IF EXISTS flight_schedules');
    console.log('✅ flight_schedules 旧表已删除（无冗余字段），将由新 schema 重建');
  }
} catch (_) { /* 表不存在，正常 */ }

// Migration: currencies 旧表（name_en/has_exchange_rate）→ 新 schema（name_zh/symbol/countries/has_rate）
// 必须在 schemaSql 之前执行，否则 CREATE TABLE IF NOT EXISTS 不会重建
try {
  const tableDef = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='currencies'").get();
  if (tableDef && tableDef.sql.includes('has_exchange_rate')) {
    db.exec('DROP TABLE IF EXISTS currencies');
    console.log('✅ currencies 旧表已删除（旧 schema），将由新 schema 重建（需重新 seed 数据）');
  }
} catch (_) { /* currencies 表不存在，正常 */ }

db.exec(schemaSql);

// Migration: 为已有数据库添加 countries 新列（新库由 schema 直接建好）
const migrations = [
  'ALTER TABLE countries ADD COLUMN alpha_3 TEXT',
  'ALTER TABLE countries ADD COLUMN numeric_code TEXT',
  'ALTER TABLE countries ADD COLUMN iso3166_2 TEXT',
  'ALTER TABLE countries ADD COLUMN is_sovereign INTEGER DEFAULT 1',
  'ALTER TABLE planes ADD COLUMN name_zh TEXT',
  'ALTER TABLE planes ADD COLUMN manufacturer_zh TEXT',
  'ALTER TABLE regions ADD COLUMN name_zh TEXT',
  'ALTER TABLE countries ADD COLUMN phonecode TEXT',
  'ALTER TABLE countries ADD COLUMN capital TEXT',
  'ALTER TABLE countries ADD COLUMN currency TEXT',
  'ALTER TABLE countries ADD COLUMN currency_name TEXT',
  'ALTER TABLE countries ADD COLUMN currency_symbol TEXT',
  'ALTER TABLE countries ADD COLUMN tld TEXT',
  'ALTER TABLE countries ADD COLUMN native_name TEXT',
  'ALTER TABLE countries ADD COLUMN population INTEGER',
  'ALTER TABLE countries ADD COLUMN gdp REAL',
  'ALTER TABLE countries ADD COLUMN region TEXT',
  'ALTER TABLE countries ADD COLUMN region_id INTEGER',
  'ALTER TABLE countries ADD COLUMN subregion TEXT',
  'ALTER TABLE countries ADD COLUMN subregion_id INTEGER',
  'ALTER TABLE countries ADD COLUMN nationality TEXT',
  'ALTER TABLE countries ADD COLUMN area_sq_km INTEGER',
  'ALTER TABLE countries ADD COLUMN latitude REAL',
  'ALTER TABLE countries ADD COLUMN longitude REAL',
  'ALTER TABLE countries ADD COLUMN wiki_data_id TEXT',
];
for (const sql of migrations) {
  try { db.exec(sql); } catch (_) { /* 列已存在 */ }
}

// admin 账户体系（独立于 user-center，存 base.db）
db.exec(`
  CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

function nowISO() { return new Date().toISOString(); }
function all(sql, ...p) { return db.prepare(sql).all(...p); }
function get(sql, ...p) { return db.prepare(sql).get(...p); }
function run(sql, ...p) { return db.prepare(sql).run(...p); }

module.exports = { db, all, get, run, nowISO };
