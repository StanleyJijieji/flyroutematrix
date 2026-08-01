-- base.db schema 契约 —— jijieji 基础数据中心
-- 这是跨服务只读契约（见 ADR-0006、CONTEXT-MAP.md）。base-data 服务执行本文件建表；
-- 各业务用 readonly=true 连接消费。schema 变更走版本化，业务按此契约读。
-- 域术语见 services/base-data/CONTEXT.md

PRAGMA journal_mode = WAL;      -- 一写多读：admin 是唯一 writer，各业务只读
PRAGMA foreign_keys = ON;

-- ---- 地理 ----
CREATE TABLE IF NOT EXISTS countries (
  code TEXT PRIMARY KEY,          -- ISO 3166-1 alpha-2: US, CN, VN
  name TEXT NOT NULL,
  name_zh TEXT                    -- 中文名（可选）
);

CREATE TABLE IF NOT EXISTS regions (
  code TEXT PRIMARY KEY,          -- ISO 3166-2: CN-BJ, US-CA, JP-13
  country_code TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT,                      -- province / state / municipality / sar / prefecture ...
  FOREIGN KEY (country_code) REFERENCES countries(code)
);
CREATE INDEX IF NOT EXISTS idx_regions_country ON regions(country_code);

CREATE TABLE IF NOT EXISTS cities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,      -- IATA 城市码(BJS/SHA) 或合成 geo_<geonameId>
  name TEXT NOT NULL,
  country_code TEXT NOT NULL,
  region_code TEXT,               -- 可空（城邦/城市国家无一级行政区）
  lat REAL,
  lng REAL,
  FOREIGN KEY (country_code) REFERENCES countries(code),
  FOREIGN KEY (region_code) REFERENCES regions(code)
);
CREATE INDEX IF NOT EXISTS idx_cities_country ON cities(country_code);
CREATE INDEX IF NOT EXISTS idx_cities_region ON cities(region_code);

-- ---- 机场 ----
CREATE TABLE IF NOT EXISTS airports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  iata TEXT UNIQUE,               -- PEK, PKX, HAN（可空但存在则唯一）
  icao TEXT,                      -- ZBAA
  name TEXT NOT NULL,
  city_id INTEGER,                -- 关联 cities.id（多机场共挂一城）
  country_code TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  type TEXT,                      -- large_airport / medium_airport / small_airport
  scheduled_service INTEGER DEFAULT 0,
  FOREIGN KEY (city_id) REFERENCES cities(id),
  FOREIGN KEY (country_code) REFERENCES countries(code)
);
CREATE INDEX IF NOT EXISTS idx_airports_iata ON airports(iata);
CREATE INDEX IF NOT EXISTS idx_airports_city ON airports(city_id);
CREATE INDEX IF NOT EXISTS idx_airports_country ON airports(country_code);

-- ---- 航司 ----
CREATE TABLE IF NOT EXISTS airlines (
  iata TEXT PRIMARY KEY,          -- CA, VN（两字码）
  icao TEXT,                      -- CCA
  name TEXT NOT NULL,
  country_code TEXT,              -- 所属国
  alliance TEXT,                  -- 联盟（可空）
  FOREIGN KEY (country_code) REFERENCES countries(code)
);

-- ---- 航班计划（周期性排班，国内为主）----
CREATE TABLE IF NOT EXISTS flight_schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  airline_iata TEXT NOT NULL,     -- 引用 airlines.iata
  flight_no TEXT NOT NULL,        -- CA1231
  dep_airport_iata TEXT NOT NULL, -- 引用 airports.iata
  arr_airport_iata TEXT NOT NULL,
  dep_time TEXT,                  -- 08:00（当地时间，HH:MM）
  arr_time TEXT,                  -- 11:00
  days_of_week TEXT,              -- "1,2,3,4,5" 周一到周日=1..7
  effective_from TEXT,            -- ISO 日期
  effective_to TEXT,
  FOREIGN KEY (airline_iata) REFERENCES airlines(iata),
  FOREIGN KEY (dep_airport_iata) REFERENCES airports(iata),
  FOREIGN KEY (arr_airport_iata) REFERENCES airports(iata)
);
CREATE INDEX IF NOT EXISTS idx_fs_route ON flight_schedules(dep_airport_iata, arr_airport_iata);
CREATE INDEX IF NOT EXISTS idx_fs_airline ON flight_schedules(airline_iata);

-- ---- 城市指标（EAV：静态 + 季节性同表）----
CREATE TABLE IF NOT EXISTS city_metrics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  city_code TEXT NOT NULL,        -- 引用 cities.code
  metric_key TEXT NOT NULL,       -- overall_rating / living_index / weather_index / housing_index / ...
  value REAL,                     -- 数值（评分/指数）；非数值指标可另存
  period TEXT,                    -- 可空=静态；"01".."12"=按月（天气）
  period_unit TEXT,               -- null / "month"
  source TEXT,                    -- 数据来源
  updated_at TEXT NOT NULL,
  UNIQUE(city_code, metric_key, period),
  FOREIGN KEY (city_code) REFERENCES cities(code)
);
CREATE INDEX IF NOT EXISTS idx_cm_city ON city_metrics(city_code);
CREATE INDEX IF NOT EXISTS idx_cm_key ON city_metrics(metric_key);

-- ---- 景点 ----
CREATE TABLE IF NOT EXISTS attractions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  city_code TEXT NOT NULL,        -- 引用 cities.code
  name TEXT NOT NULL,
  type TEXT,                      -- 自由文本（MVP）：自然/人文/主题乐园/...
  lat REAL,
  lng REAL,
  rating REAL,                    -- 可空：热度/评分
  source TEXT,
  FOREIGN KEY (city_code) REFERENCES cities(code)
);
CREATE INDEX IF NOT EXISTS idx_attr_city ON attractions(city_code);
