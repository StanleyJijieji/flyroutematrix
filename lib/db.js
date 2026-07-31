'use strict';
/*
 * 数据库初始化与工具函数
 * 表结构见 CONTEXT.md 与 ADR-0001/0002
 */

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'app.db');

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(DB_PATH);

db.exec(`
  -- 认证（照搬 sparrow）
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    sid TEXT PRIMARY KEY,
    user_email TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS verify_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    code TEXT NOT NULL,
    type TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER DEFAULT 0,
    created_at TEXT NOT NULL
  );

  -- 国家表
  CREATE TABLE IF NOT EXISTS countries (
    code TEXT PRIMARY KEY,        -- US, CN, VN
    name TEXT NOT NULL            -- United States, China, Vietnam
  );

  -- 城市表（关联国家，供查询/评分/签证）
  CREATE TABLE IF NOT EXISTS cities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE,             -- 可选城市码（如 BJS），用于票组 origin/destination
    name TEXT NOT NULL,           -- 北京, 河内
    country_code TEXT NOT NULL,   -- 关联 countries.code
    lat REAL,
    lng REAL,
    FOREIGN KEY (country_code) REFERENCES countries(code)
  );
  CREATE INDEX IF NOT EXISTS idx_cities_country ON cities(country_code);

  -- 机场表（从 airports.csv 导入）
  CREATE TABLE IF NOT EXISTS airports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    iata TEXT,                    -- PEK, HAN（可为空）
    icao TEXT,                    -- ZBAA（可为空）
    name TEXT NOT NULL,           -- Beijing Capital International
    city_id INTEGER,              -- 关联 cities.id（按 municipality 匹配）
    country_code TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    type TEXT,                    -- large_airport / medium_airport / small_airport
    scheduled_service INTEGER DEFAULT 0,  -- 0/1
    FOREIGN KEY (city_id) REFERENCES cities(id),
    FOREIGN KEY (country_code) REFERENCES countries(code)
  );
  CREATE INDEX IF NOT EXISTS idx_airports_iata ON airports(iata);
  CREATE INDEX IF NOT EXISTS idx_airports_city ON airports(city_id);
  CREATE INDEX IF NOT EXISTS idx_airports_country ON airports(country_code);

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
`);

// ---- 通用工具 ----

function nowISO() { return new Date().toISOString(); }

function all(sql, ...params) {
  return db.prepare(sql).all(...params);
}

function get(sql, ...params) {
  return db.prepare(sql).get(...params);
}

function run(sql, ...params) {
  return db.prepare(sql).run(...params);
}

module.exports = { db, all, get, run, nowISO };
