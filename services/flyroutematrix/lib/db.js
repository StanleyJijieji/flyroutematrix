'use strict';
/*
 * 数据库初始化与工具函数
 * 业务表（fare_groups/cost_refs/trips）在 app.db 读写；
 * 基础数据（countries/cities/airports）在 base.db 只读直连（ADR-0006）。
 */

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'app.db');

// base.db 只读连接（集解综合管理后台维护，各业务只读消费）
const BASE_DB_PATH = process.env.BASE_DB_PATH || path.join(ROOT, '..', '..', 'base-data', 'data', 'base.db');

fs.mkdirSync(DATA_DIR, { recursive: true });

// 业务库（读写）
const db = new DatabaseSync(DB_PATH);

db.exec(`
  -- 票组（定价原子，见 ADR-0002；航段内嵌 segments_json）
  CREATE TABLE IF NOT EXISTS fare_groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,           -- 'ow'单程 / 'rt'往返 / 'oj'开口
    origin TEXT NOT NULL,         -- 首段出发城市码（冗余，供查询）
    destination TEXT NOT NULL,    -- 末段到达城市码（冗余，供查询）
    price REAL NOT NULL,
    currency TEXT DEFAULT 'CNY',
    source TEXT DEFAULT 'manual', -- 'manual' / 'crawl'
    segments_json TEXT NOT NULL,  -- [{origin,dest,airline,flight_no,dep_time,arr_time,airport_origin,airport_dest}]
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_fg_origin_dest ON fare_groups(origin, destination);
  CREATE INDEX IF NOT EXISTS idx_fg_type ON fare_groups(type);

  -- 备用价格（住宿/日均/签证/当地交通，按城市+类型+档次索引）
  CREATE TABLE IF NOT EXISTS cost_refs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    city_code TEXT NOT NULL,
    category TEXT NOT NULL,       -- 'lodging'/'daily'/'visa'/'transport'
    tier TEXT NOT NULL,
    price REAL NOT NULL,
    currency TEXT DEFAULT 'CNY',
    note TEXT,
    UNIQUE(city_code, category, tier)
  );

  -- 求解请求记录
  CREATE TABLE IF NOT EXISTS trips (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_email TEXT NOT NULL,
    params_json TEXT NOT NULL,
    result_json TEXT,
    created_at TEXT NOT NULL
  );

  -- 行程规划
  CREATE TABLE IF NOT EXISTS plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    origin_city TEXT NOT NULL,
    return_city TEXT NOT NULL,
    depart_date TEXT NOT NULL,
    return_date TEXT NOT NULL,
    stopovers_json TEXT,
    status TEXT DEFAULT 'draft',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_plans_user ON plans(user_id);
`);

try { db.exec('ALTER TABLE fare_groups ADD COLUMN plan_id INTEGER'); } catch (_) { /* column exists */ }

// 基础数据库（只读）
let baseDb = null;
if (fs.existsSync(BASE_DB_PATH)) {
  baseDb = new DatabaseSync(`file:${BASE_DB_PATH}?mode=ro`);
  console.log('✅ 已连接 base.db（只读）:', BASE_DB_PATH);
} else {
  console.warn('⚠️ base.db 不存在，基础数据查询将返回空。路径:', BASE_DB_PATH);
}

// ---- 通用工具 ----

function nowISO() { return new Date().toISOString(); }

// 业务库（app.db 读写）
function all(sql, ...params) { return db.prepare(sql).all(...params); }
function get(sql, ...params) { return db.prepare(sql).get(...params); }
function run(sql, ...params) { return db.prepare(sql).run(...params); }

// 基础库（base.db 只读）
function baseAll(sql, ...params) {
  if (!baseDb) return [];
  return baseDb.prepare(sql).all(...params);
}
function baseGet(sql, ...params) {
  if (!baseDb) return undefined;
  return baseDb.prepare(sql).get(...params);
}

module.exports = { db, all, get, run, nowISO, baseDb, baseAll, baseGet, BASE_DB_PATH };
