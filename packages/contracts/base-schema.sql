-- base.db schema 契约 —— jijieji 集解综合管理后台
-- 这是跨服务只读契约（见 ADR-0006、CONTEXT-MAP.md）。base-data 服务执行本文件建表；
-- 各业务用 readonly=true 连接消费。schema 变更走版本化，业务按此契约读。
-- 域术语见 services/base-data/CONTEXT.md

PRAGMA journal_mode = WAL;      -- 一写多读：admin 是唯一 writer，各业务只读
PRAGMA foreign_keys = ON;

-- ---- 地理 ----
CREATE TABLE IF NOT EXISTS countries (
  code TEXT PRIMARY KEY,          -- ISO 3166-1 alpha-2: US, CN, VN
  name TEXT NOT NULL,             -- 英文短名称
  name_zh TEXT,                   -- 中文名
  alpha_3 TEXT,                   -- ISO 3166-1 alpha-3: USA, CHN
  numeric_code TEXT,              -- ISO 3166-1 numeric: 840, 156
  iso3166_2 TEXT,                 -- ISO 3166-2 引用: ISO 3166-2:CN
  is_sovereign INTEGER DEFAULT 1, -- 是否独立主权 (1=是, 0=否)
  flag_code TEXT,                 -- 国旗代码，默认同 code；可指定如 TW→TW 用联合国旗
  visible INTEGER DEFAULT 1,      -- 是否可见 (1=可见, 0=隐藏)
  phonecode TEXT,                 -- 国际电话代码
  capital TEXT,                   -- 首都
  currency TEXT,                  -- 货币代码
  currency_name TEXT,             -- 货币名称
  currency_symbol TEXT,           -- 货币符号
  tld TEXT,                       -- 顶级域名
  native_name TEXT,               -- 本地名称
  population INTEGER,             -- 人口
  gdp REAL,                       -- GDP（美元）
  region TEXT,                    -- 大区名称（如 Asia）
  region_id INTEGER,              -- 大区 ID → world_regions
  subregion TEXT,                 -- 二级区域名称（如 Southern Asia）
  subregion_id INTEGER,           -- 二级区域 ID → world_subregions
  nationality TEXT,               -- 国籍
  area_sq_km INTEGER,             -- 面积（平方公里）
  latitude REAL,                  -- 纬度
  longitude REAL,                 -- 经度
  wiki_data_id TEXT               -- WikiData ID
);

CREATE TABLE IF NOT EXISTS regions (
  code TEXT PRIMARY KEY,          -- ISO 3166-2: CN-BJ, US-CA, JP-13
  country_code TEXT NOT NULL,
  name TEXT NOT NULL,
  name_zh TEXT,                   -- 中文名
  type TEXT,                      -- province / state / municipality / sar / prefecture ...
  FOREIGN KEY (country_code) REFERENCES countries(code)
);
CREATE INDEX IF NOT EXISTS idx_regions_country ON regions(country_code);

-- 世界大区（洲）
CREATE TABLE IF NOT EXISTS world_regions (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  name_zh TEXT,
  wiki_data_id TEXT
);

-- 世界二级区域（次洲级）
CREATE TABLE IF NOT EXISTS world_subregions (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  name_zh TEXT,
  region_id INTEGER,
  wiki_data_id TEXT,
  FOREIGN KEY (region_id) REFERENCES world_regions(id)
);

-- 语言（ISO 639-1）
CREATE TABLE IF NOT EXISTS languages (
  code TEXT PRIMARY KEY,          -- ISO 639-1 代码: zh, en, ja
  name TEXT NOT NULL,             -- 英文名称
  name_zh TEXT,                   -- 中文名称
  native_name TEXT,               -- 本地名称
  speakers INTEGER DEFAULT 0,     -- 使用人口（近似值，含母语+第二语言）
  weight INTEGER DEFAULT 0        -- 权重排序（按使用人口降序）
);

-- 时区
CREATE TABLE IF NOT EXISTS timezones (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  utc_offset TEXT NOT NULL,        -- UTC 偏移: UTC+8, UTC-5, UTC+9:30
  tz_name TEXT NOT NULL,           -- IANA 时区名: Asia/Shanghai
  country TEXT,                    -- 国家名
  major_cities TEXT,               -- 主要城市
  name_zh TEXT                     -- 中文备注
);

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

-- ---- 机场（22 字段统一 Schema）----
CREATE TABLE IF NOT EXISTS airports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ident TEXT,                     -- 综合标识码（如 00AK）
  type TEXT,                      -- large_airport / medium_airport / small_airport / heliport / seaplane_base / balloonport / closed
  name TEXT NOT NULL,
  name_zh TEXT,                   -- 机场中文名称
  latitude_deg REAL,              -- 纬度 WGS84
  longitude_deg REAL,             -- 经度 WGS84
  elevation_ft INTEGER,           -- 海拔（英尺）
  continent TEXT,                 -- 大洲二位码 AF/AN/AS/EU/NA/OC/SA
  iso_country TEXT,               -- ISO 3166-1 alpha-2 国家码
  iso_region TEXT,                -- ISO 3166-2 行政区代码 US-AK / CN-BJ
  municipality TEXT,              -- 所在城市/市镇
  scheduled_service INTEGER DEFAULT 0,  -- 0/1 是否有定期商业航班
  icao_code TEXT,                 -- 4 位 ICAO 代码（非 4 位不写入此列）
  iata_code TEXT UNIQUE,           -- 3 位 IATA 代码（FK 引用需 UNIQUE）
  gps_code TEXT,                  -- GPS/导航代码
  local_code TEXT,                -- 地方/民航局代码
  runway_count INTEGER,           -- 跑道数量
  longest_runway_ft INTEGER,      -- 最长跑道长度（英尺）
  home_link TEXT,                 -- 机场官方网站
  slug TEXT,                      -- URL 友好别名
  keywords TEXT,                  -- 别名/搜索关键词
  FOREIGN KEY (iso_country) REFERENCES countries(code)
);
CREATE INDEX IF NOT EXISTS idx_airports_ident ON airports(ident);
CREATE INDEX IF NOT EXISTS idx_airports_iata ON airports(iata_code);
CREATE INDEX IF NOT EXISTS idx_airports_icao ON airports(icao_code);
CREATE INDEX IF NOT EXISTS idx_airports_country ON airports(iso_country);
CREATE INDEX IF NOT EXISTS idx_airports_type ON airports(type);

-- ---- 航司 ----
CREATE TABLE IF NOT EXISTS airlines (
  id INTEGER PRIMARY KEY,
  iata TEXT UNIQUE,                  -- 2-letter IATA code (CA, VN)
  icao TEXT,                         -- 3-letter ICAO code (CCA)
  name TEXT NOT NULL,                -- Full airline name
  alias TEXT,                        -- Callsign/alias
  country_code TEXT,                 -- Country ISO code
  active INTEGER DEFAULT 1,          -- 1=active, 0=inactive
  name_zh TEXT,                      -- Chinese name
  FOREIGN KEY (country_code) REFERENCES countries(code)
);
CREATE INDEX IF NOT EXISTS idx_airlines_iata ON airlines(iata);
CREATE INDEX IF NOT EXISTS idx_airlines_icao ON airlines(icao);
CREATE INDEX IF NOT EXISTS idx_airlines_country ON airlines(country_code);

-- ---- 航班规划数据（民航批复飞行计划）----
CREATE TABLE IF NOT EXISTS flight_schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  flight_no TEXT NOT NULL,          -- 航班号 CSC3053
  airline_code TEXT,                 -- 航司代码（IATA或ICAO，从航班号提取）
  aircraft_type TEXT,                -- 机型代码 321/320/B748
  dep_airport TEXT,                  -- 出发机场 ICAO 四字码
  arr_airport TEXT,                  -- 到达机场 ICAO 四字码
  dep_time TEXT,                     -- 起飞时间 HH:MM
  arr_time TEXT,                     -- 到达时间 HH:MM
  days_of_week TEXT,                 -- 班期 "1,3,5,7"
  effective_from TEXT,               -- 生效日 2026-03-29
  effective_to TEXT,                 -- 截止日 2026-10-24
  route_code TEXT,                   -- 航路代号
  route TEXT,                        -- 航路
  approval_no TEXT,                  -- 批准号
  mission_type TEXT,                 -- 任务性质
  cargo_type TEXT,                   -- 客货性质
  source TEXT,                       -- 数据来源
  segment_no INTEGER DEFAULT 1,      -- 航段序号（多航段时）
  flight_duration INTEGER,           -- 航程时间（分钟）
  -- 冗余字段（由同步脚本从航司/机场/机型表批量填充）
  airline_name TEXT,
  airline_name_zh TEXT,
  dep_airport_name TEXT,
  dep_airport_name_zh TEXT,
  arr_airport_name TEXT,
  arr_airport_name_zh TEXT,
  aircraft_name TEXT,
  aircraft_name_zh TEXT
);
CREATE INDEX IF NOT EXISTS idx_fs_route ON flight_schedules(dep_airport, arr_airport);
CREATE INDEX IF NOT EXISTS idx_fs_airline ON flight_schedules(airline_code);
CREATE INDEX IF NOT EXISTS idx_fs_flightno ON flight_schedules(flight_no);
CREATE INDEX IF NOT EXISTS idx_fs_source ON flight_schedules(source);

-- ---- 机型 ----
CREATE TABLE IF NOT EXISTS planes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,                -- Full aircraft name
  name_zh TEXT,                      -- Chinese name
  iata_code TEXT,                    -- 3-letter IATA code
  icao_code TEXT,                    -- 4-letter ICAO code
  manufacturer TEXT,                 -- Manufacturer (derived from name)
  manufacturer_zh TEXT,              -- Manufacturer Chinese name
  UNIQUE(iata_code, icao_code)
);

-- ---- 飞机制造商 ----
CREATE TABLE IF NOT EXISTS manufacturers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,         -- 英文名
  name_zh TEXT,                      -- 中文名
  country_code TEXT,                 -- 国家代码
  logo_url TEXT,                     -- Logo URL（七牛云）
  description TEXT                   -- 简介
);
CREATE INDEX IF NOT EXISTS idx_planes_iata ON planes(iata_code);
CREATE INDEX IF NOT EXISTS idx_planes_icao ON planes(icao_code);

-- ---- 历史航线 ----
CREATE TABLE IF NOT EXISTS routes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  airline_code TEXT,                 -- IATA or ICAO code of airline
  airline_id INTEGER,                -- OpenFlights airline ID
  source_airport TEXT,               -- IATA/ICAO source airport code
  source_airport_id INTEGER,         -- OpenFlights airport ID
  dest_airport TEXT,                 -- IATA/ICAO destination airport code
  dest_airport_id INTEGER,           -- OpenFlights airport ID
  codeshare TEXT,                    -- "Y" if codeshare, empty otherwise
  stops INTEGER DEFAULT 0,           -- Number of stops (0=direct)
  equipment TEXT                     -- Plane type IATA codes (space-separated)
);
CREATE INDEX IF NOT EXISTS idx_routes_airline ON routes(airline_code);
CREATE INDEX IF NOT EXISTS idx_routes_source ON routes(source_airport);
CREATE INDEX IF NOT EXISTS idx_routes_dest ON routes(dest_airport);
CREATE INDEX IF NOT EXISTS idx_routes_pair ON routes(source_airport, dest_airport);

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

-- ---- Logo 图片（七牛云对象存储）----
CREATE TABLE IF NOT EXISTS logos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL,        -- 'airline' / 'manufacturer'
  entity_code TEXT NOT NULL,        -- IATA/ICAO 代码 或 制造商英文名
  logo_type TEXT NOT NULL,          -- 'flightaware' / 'fr24_banner' / 'radarbox_banner' / 'radarbox_logo'
  qiniu_key TEXT NOT NULL,          -- 七牛云存储 key
  url TEXT,                         -- 完整访问 URL
  created_at TEXT NOT NULL,
  UNIQUE(entity_type, entity_code, logo_type)
);
CREATE INDEX IF NOT EXISTS idx_logos_entity ON logos(entity_type, entity_code);

-- ---- 货币 ----
-- 货币（ISO 4217）
CREATE TABLE IF NOT EXISTS currencies (
  code TEXT PRIMARY KEY,          -- ISO 4217 字母代码: USD, CNY, EUR
  numeric_code TEXT,              -- ISO 4217 数字代码: 840, 156, 978
  name TEXT NOT NULL,             -- 货币名称（英文）
  name_zh TEXT,                   -- 货币名称（中文）
  symbol TEXT,                    -- 货币符号
  minor_unit INTEGER,             -- 辅助单位小数位
  country_codes TEXT,             -- 使用该货币的国家代码（逗号分隔 α2）
  countries TEXT,                 -- 使用该货币的国家名称
  has_rate INTEGER DEFAULT 0,     -- 是否有汇率数据（Frankfurter API 支持）
  flag_code TEXT                  -- 国旗代码：EUR→eu，其余默认取 country_codes 第一个；可覆盖
);

-- 参考汇率（欧洲央行数据，via frankfurter.dev）
CREATE TABLE IF NOT EXISTS exchange_rates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  base TEXT NOT NULL,             -- 基准货币: USD
  target TEXT NOT NULL,           -- 目标货币: CNY
  rate REAL NOT NULL,             -- 汇率
  date TEXT NOT NULL,             -- 汇率日期 (YYYY-MM-DD)
  updated_at TEXT NOT NULL,       -- 更新时间
  UNIQUE(base, target, date)
);
