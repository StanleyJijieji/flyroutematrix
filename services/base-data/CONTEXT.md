# 集解综合管理后台 (Base Data Admin)

平台共享的参考数据：地理、机场、航司、航班、城市指标、景点。各业务只读直连 `base.db` 消费；管理后台是唯一 writer。schema 即跨服务契约（见根 [CONTEXT-MAP.md](../../CONTEXT-MAP.md)）。

## Language

### 地理

**Country (国家)**:
主权国家，ISO 3166-1 alpha-2 代码为键（US/CN/VN）。
_Avoid_: 地区（与 Region 混淆）

**Region (行政区)**:
一级行政区划——省/州/直辖市/都道府县/SAR。ISO 3166-2 代码为键（CN-BJ、US-CA、JP-13）。城邦/城市国家（新加坡、香港）无 Region，留空。
_Avoid_: 地域、省份、state、province

**City (城市)**:
城市，地理层级最末级。归属一个 Country，可选归属一个 Region。业务键 `code`：有 IATA 城市码用 IATA（BJS/SHA，票组 origin/destination 存它）；无 IATA 码的城市（非通航旅游城镇）用 `geo_<geonameId>` 合成码——仅景点/城市指标内部引用，不参与票组。
_Avoid_: 城镇、municipality

### 地理关系

- 一个 **Country** 含零到多个 **Region**
- 一个 **Region** 含零到多个 **City**（城邦国家 Region 为空，City 直挂 Country）
- 一个 **City** 恰属一个 **Country**，可选属一个 **Region**

### 机场与航司

**Airport (机场)**:
物理机场，IATA 三字码为业务键（PEK、PKX、HAN）。归属一个 **City**——多机场城市（北京 PEK+PKX 共挂 City=BJS）。含 ICAO、坐标、类型、是否定期航班。
_Avoid_: 航站楼

**Airline (航空公司)**:
航司，IATA 两字码为业务键（CA、VN）。含 ICAO、名称、所属国（Country）、联盟（可选）。
_Avoid_: 航司（口语）

### 航班

**Flight Schedule (航班计划)**:
一条**周期性排班**记录：航司 + 航班号 + 出发机场 + 到达机场 + 起降时间 + 执飞星期 + 有效期。以国内航班为主。管"飞什么/几点飞"，与航线矩阵的**票组**（定价）正交——票组管"卖多少钱"，Flight Schedule 管"有哪些排班"。
_Avoid_: 航班（与航线矩阵的航段/票组歧义，见 [航线矩阵 CONTEXT](../flyroutematrix/CONTEXT.md)）、航班信息（含糊）

### 航班关系

- 一条 **Flight Schedule** 引用一个 **Airline** + 出发 **Airport** + 到达 **Airport**
- **Flight Schedule** 是排班参考；航线矩阵的**票组**引用城市码、不直接引用 Flight Schedule（票组的航段内嵌 segments_json 里可记航班号，但不做外键）

### 城市指标与景点

**City Metric (城市指标)**:
城市的一条命名参考指标，可选周期性。存于 EAV 表 `city_metrics(city_code, metric_key, value, period, period_unit, source, updated_at)`。`period` 可空（静态指标，如房价指数）或填月份（天气按月）。`metric_key` 词汇表由后台文档化：`overall_rating` / `living_index` / `weather_index` / `housing_index` / …。**景点数不存**，由景点表 `COUNT(*)` 推导。
_Avoid_: 城市数据（含糊）、城市评分（只是其中一个 metric_key）、Desire Score（那是航线矩阵里用户 per-trip 的渴望权重，主观输入，非基础数据）

**Attraction (景点)**:
旅游景点，归属一个 **City**（1:N）。含名称、类型（MVP 自由文本，远期可上受控词表）、坐标、可选热度/评分、来源。
_Avoid_: 景区（口语）

### 指标与景点关系

- 一条 **City Metric** 属于一个 **City**（按 city_code）
- 一个 **Attraction** 属于一个 **City**（按 city_code）
- "景点数"= 某城市的 `COUNT(attractions)`，不作为 City Metric 存储

## Flagged ambiguities

- "地域代码数据库"——resolved：指 **Country** + **Region** 两级地理码表，不含大洲。"地域"一词太泛，规范为 **Region（行政区）**。
- "国内航班信息"——resolved：以 **Flight Schedule（航班计划）** 为粒度（周期性排班），非按天实例、非粗航线。"航班"一词在航线矩阵上下文已歧义，这里规范为 Flight Schedule。
- "城市评分/城市数据"——resolved：规范为 **City Metric（城市指标）**，EAV 存储，静态与季节性同表。明确区分于航线矩阵的 **Desire Score**（用户主观 per-trip 输入，非基础数据）。
- "景点数"——resolved：不冗余存储，由景点表 `COUNT(*)` 推导。
