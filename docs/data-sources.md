# 数据源与数据库参考

> **最后核对日期**：2026-08-05
> **维护提醒**：新增 / 修改 seed 脚本或数据源时，同步更新本文。本文为描述性参考材料（非术语表、非 ADR），以代码为准；若日期过旧，请重新核对 `services/base-data/seed-*.js` 与 `packages/contracts/base-schema.sql`。
>
> 跨服务架构见 [CONTEXT-MAP.md](../CONTEXT-MAP.md)；基础数据契约见 [base-schema.sql](../packages/contracts/base-schema.sql)；相关决策见 [ADR-0001](adr/0001-relational-tables-not-json-blob.md) ~ [ADR-0010](adr/0010-base-data-public-readonly-api.md)。

## 1. 数据库总览

所有库均为 SQLite（WAL 模式），线上用 `node:sqlite` 零依赖。每服务一个库文件 + Litestream 备份。

| 数据库 | 所属服务 | 唯一写入者 | 存储内容 | 相关 ADR |
|--------|----------|-----------|----------|----------|
| `users.db` | user-center | user-center | 用户账户 `users`、邮箱验证码 `verify_codes` | [ADR-0005](adr/0005-user-center-issues-signed-tokens-verified-locally.md) |
| `base.db` | base-data / 管理后台 | 管理后台（唯一 writer） | 地理、机场、航司、航班计划、机型、货币、汇率、Logo 等基础参考数据 | [ADR-0006](adr/0006-base-data-direct-read-only-db.md) |
| `app.db` | flyroutematrix | flyroutematrix | 业务数据：票组 `fare_groups`、备用价格 `cost_refs`、求解记录 `trips` | [ADR-0001](adr/0001-relational-tables-not-json-blob.md)、[ADR-0002](adr/0002-fare-group-as-pricing-atom.md) |

**读写分离约定**（[ADR-0006](adr/0006-base-data-direct-read-only-db.md)）：`base.db` 开 WAL，管理后台是唯一 writer，各业务用 `readonly=true` 直连。base-data 服务进程挂了，业务读路径仍存活。业务库不再内嵌 countries/cities/airports 表，改为引用 `base.db` 的城市码 / 机场码做外键。

## 2. 数据源明细

路径前缀：seed 脚本在 `services/base-data/`，原始数据在 `services/base-data/data/rawdata/`。

| 数据源 | 类型 | seed 脚本 | 原始数据文件 | 写入表 | 静态/动态 |
|--------|------|-----------|-------------|--------|-----------|
| OurAirports（主） | 文件 CSV | [seed-airports.js](../services/base-data/seed-airports.js) | `data/rawdata/airports (1).csv` | `airports` | 静态 |
| ThePortIndex（补跑道/slug） | 文件 CSV | seed-airports.js | `data/rawdata/airports.csv` | `airports` | 静态 |
| 中国民航机场中文名 | 文件 TXT | seed-airports.js | `data/rawdata/airportcn.txt` | `airports.name_zh` | 静态 |
| OpenFlights 航司 | 文件 DAT | [seed-airlines.js](../services/base-data/seed-airlines.js) | `data/rawdata/airlines.dat` | `airlines` | 静态 |
| OpenFlights 机型 | 文件 DAT | [seed-planes.js](../services/base-data/seed-planes.js) | `data/rawdata/planes.dat` | `planes` | 静态 |
| OpenFlights 航线 | 文件 DAT | [seed-routes.js](../services/base-data/seed-routes.js) | `data/rawdata/routes.dat` | `routes` | 静态 |
| ISO 3166 国家/行政区 | 文件 TXT | [seed-countries.js](../services/base-data/seed-countries.js) | `data/rawdata/regions.txt` | `countries`、`regions` | 静态 |
| 大区/二级区域/国家补充/省州 | 文件 CSV | [seed-geo-data.js](../services/base-data/seed-geo-data.js) | `data/rawdata/countries-states-cities-database/{regions,subregions,countries,states}.csv` | `world_regions`、`world_subregions`、`countries`、`regions` | 静态 |
| ISO 639-1 语言 | 文件 TXT | [seed-languages.js](../services/base-data/seed-languages.js) | `data/rawdata/countries-states-cities-database/iso-639-1.txt` | `languages` | 静态 |
| IANA 时区 | 文件 TXT | [seed-timezones.js](../services/base-data/seed-timezones.js) | `data/rawdata/countries-states-cities-database/timezone` | `timezones` | 静态 |
| ISO 4217 货币代码 | 文件 TXT | [seed-currencies.js](../services/base-data/seed-currencies.js) | `data/rawdata/iso4217` + `countries-states-cities-database/countries.csv` | `currencies` | 静态 |
| 民航批复飞行计划（2026 夏秋航季） | 文件 XLS | [seed-flight-schedules.js](../services/base-data/seed-flight-schedules.js) | `data/rawdata/airroute/` 下 7 个 xls | `flight_schedules` | 航季性更新 |
| 航司/制造商 Logo（4 种） | 文件图片 | [seed-logos.js](../services/base-data/seed-logos.js) | `data/rawdata/airline-logos-main/{flightaware_logos,fr24_banners,radarbox_banners,radarbox_logos}/` | `logos`（+ 七牛云对象存储） | 静态 |
| 汇率（欧洲央行） | HTTP API | [update-exchange-rates.js](../services/base-data/update-exchange-rates.js) | `https://api.frankfurter.dev/v1/latest` | `exchange_rates` | 动态（每日 cron） |
| 城市指标 | 后台录入 | 管理后台 UI | — | `city_metrics`（EAV） | 静态 / 按月（`period` 空=静态，`01..12`=按月如天气） |
| 景点 | 后台录入 | 管理后台 UI | — | `attractions` | 静态 |
| 飞机制造商 | 从 planes 派生 | [seed-manufacturers.js](../services/base-data/seed-manufacturers.js) | （派生 + 手工中文名映射） | `manufacturers` | 静态 |

补充脚本（中文别名）：[seed-airports-zh.js](../services/base-data/seed-airports-zh.js)、[seed-airlines-zh.js](../services/base-data/seed-airlines-zh.js)、[seed-planes-zh.js](../services/base-data/seed-planes-zh.js) 用于补全中文名称。

**静态 vs 动态小结**：绝大多数为静态导入（一次 seed 即可）；动态仅两类——① 汇率（Frankfurter API 每日更新，支持 31 种货币）② 航班计划（按航季更新 xls）。城市指标表 `city_metrics` 用 EAV 同表兼容静态（`period` 空）与季节性（`period` 为月份）。

## 3. 用到的 GitHub / 开源项目

| 项目 | 类别 | 用途 | 引用位置 | 仓库准确性 |
|------|------|------|----------|------------|
| `@tabler/icons-react`（tabler/tabler-icons） | 图标库（UI） | 管理后台前端 UI 图标；[ADR-0008](adr/0008-shadcn-cli-maia-preset-for-admin-frontend.md) 指定 `iconLibrary: tabler` | [package.json](../services/base-data/frontend/package.json)、[components.json](../services/base-data/frontend/components.json) | npm 包确认；GitHub 仓库为 tabler/tabler-icons |
| `flag-icons`（lipis/flag-icons） | 图标库（国旗 CSS） | 国家国旗图标 | [package.json](../services/base-data/frontend/package.json) | npm 包确认 |
| `airline-logos-main` | 图片资源（航司/制造商 Logo） | 4 种 Logo（flightaware / fr24_banner / radarbox_banner / radarbox_logo），上传七牛云后存 `logos` 表 | [seed-logos.js](../services/base-data/seed-logos.js) | 目录名 `-main` 表明从 GitHub 下载；**代码未标注仓库名，待确认** |
| OpenFlights（jpatokal/openflights） | 数据源 | 航司 `airlines.dat`、机型 `planes.dat`、航线 `routes.dat` | seed-airlines / seed-planes / seed-routes.js | 代码注释明确标 "OpenFlights" |
| OurAirports（ourairports/ourairports-data） | 数据源 | 全球机场数据（主数据源 85K+ 行） | [seed-airports.js](../services/base-data/seed-airports.js) | 代码注释标 "OurAirports 格式" |
| countries-states-cities-database（dr5hn/） | 数据源 | 大区/二级区域/国家补充/省州/时区/语言 | seed-geo-data / seed-timezones / seed-languages.js | 目录名直接对应；dr5hn 为该数据集维护者 |

> 说明：上表"仓库准确性"列标注了每个项目名是来自代码直接引用还是推断。GitHub 组织/仓库名中，`tabler/tabler-icons`、`lipis/flag-icons`、`jpatokal/openflights`、`ourairports/ourairports-data`、`dr5hn/countries-states-cities-database` 为对应开源项目的常用仓库地址；`airline-logos-main` 的原始仓库未在代码中标注，需人工确认。

## 4. 简明数据表

按数据表维度一览，含数据库分类、数据源、标准与更新频率。

| 数据表 | 所属数据库 | 数据库分类 | 数据源 | 数据源 URL | 数据标准 | 更新频率 |
|--------|-----------|-----------|--------|-----------|----------|----------|
| `users` | `users.db` | 身份认证 | user-center 自有 | — | — | 动态（用户注册时写入） |
| `verify_codes` | `users.db` | 身份认证 | user-center 自有 | — | — | 动态（短期，自动过期） |
| `countries` | `base.db` | 基础参考 | regions.txt + countries-states-cities-database | https://github.com/dr5hn/countries-states-cities-database | ISO 3166-1 | 静态 |
| `regions` | `base.db` | 基础参考 | countries-states-cities-database `states.csv` | https://github.com/dr5hn/countries-states-cities-database | ISO 3166-2 | 静态 |
| `world_regions` | `base.db` | 基础参考 | countries-states-cities-database `regions.csv` | https://github.com/dr5hn/countries-states-cities-database | — | 静态 |
| `world_subregions` | `base.db` | 基础参考 | countries-states-cities-database `subregions.csv` | https://github.com/dr5hn/countries-states-cities-database | — | 静态 |
| `cities` | `base.db` | 基础参考 | 迁移自旧 app.db + 后台录入 | — | IATA 城市码 / `geo_<geonameId>` | 静态（后台维护） |
| `airports` | `base.db` | 基础参考 | OurAirports + ThePortIndex + airportcn.txt | https://ourairports.com/data/ | IATA / ICAO | 静态 |
| `airlines` | `base.db` | 基础参考 | OpenFlights `airlines.dat` | https://github.com/jpatokal/openflights | IATA / ICAO | 静态 |
| `planes` | `base.db` | 基础参考 | OpenFlights `planes.dat` | https://github.com/jpatokal/openflights | IATA / ICAO | 静态 |
| `manufacturers` | `base.db` | 基础参考 | 从 planes 派生 + 手工中文名映射 | — | — | 静态 |
| `routes` | `base.db` | 基础参考 | OpenFlights `routes.dat` | https://github.com/jpatokal/openflights | — | 静态 |
| `flight_schedules` | `base.db` | 基础参考 | 民航批复飞行计划 xls（内部数据） | — | — | 半年手动更新（按航季） |
| `languages` | `base.db` | 基础参考 | `iso-639-1.txt` | https://github.com/dr5hn/countries-states-cities-database | ISO 639-1 | 静态 |
| `timezones` | `base.db` | 基础参考 | `timezone` | https://github.com/dr5hn/countries-states-cities-database | IANA | 静态 |
| `currencies` | `base.db` | 基础参考 | `iso4217` + `countries.csv` | — | ISO 4217 | 静态 |
| `exchange_rates` | `base.db` | 基础参考 | Frankfurter API（欧洲央行） | https://api.frankfurter.dev | — | 自动日更 |
| `city_metrics` | `base.db` | 基础参考 | 后台录入（EAV） | — | EAV | 静态 / 按月（`period`） |
| `attractions` | `base.db` | 基础参考 | 后台录入 | — | — | 静态 |
| `logos` | `base.db` | 基础参考 | airline-logos-main（→ 七牛云） | GitHub（仓库名待确认） | — | 静态 |
| `fare_groups` | `app.db` | 业务 | 用户录入 | — | — | 动态（用户录入） |
| `cost_refs` | `app.db` | 业务 | 用户录入 | — | — | 静态（用户维护） |
| `trips` | `app.db` | 业务 | 用户求解生成 | — | — | 动态（求解时写入） |

## 5. 计划接入的数据源

尚未落地，记录需求与候选源。

| 数据需求 | 候选数据源 | URL | 数据标准 | 更新频率 | 状态 |
|----------|-----------|-----|----------|----------|------|
| 全球主要城市天气 | Open-Meteo | https://api.open-meteo.com/v1/forecast?latitude=39.90&longitude=116.40&current_weather=true | — | 动态（按需调用，免 key） | 计划中 |
| 全球主要城市数据库（top 300） | 未找到合适数据源 | — | — | 静态 | 待找源 |
| 国内城市数据库（县级市及以上） | 未找到合适数据源 | — | — | 静态 | 待找源 |
| 菜谱、食材数据库 | HowToCook | https://github.com/Anduin2017/HowToCook | — | 静态 | 计划中 |

> 待找源的两项，可参考下节 public-apis 的筛选结果，或考虑：GeoNames（城市）、countries-states-cities-database 的 `cities.csv`（全球城市，但量大需筛选 top 300）、民政部行政区划数据（国内县级市）。

## 6. public-apis 免费 API 筛选

> 来源：[public-apis/public-apis](https://github.com/public-apis/public-apis) 仓库 README 实际抓取分析。
> 筛选标准：① 免费（免 key 优先）② 服务创业者生活（旅游/省钱）与硬核用户（coding 辅助）。
> ⚠️ README 的 `Auth` 列可能过时——exchangerate.host（现需免费 key）、Pirate Weather（需免费 key）、ADS-B Exchange（已商业付费）均与标注不符，接入前实测确认。

### 6.1 Top 10 最值得接入（优先免 key、与现有数据源互补）

| # | API | 分类 | 一句话理由 | 需 Key | 免费边界 | URL |
|---|-----|------|-----------|--------|----------|-----|
| 1 | OpenSky Network | 交通 | 免 key 实时全球航班追踪，直接增强航线矩阵核心能力 | 免（匿名） | 匿名 400 次/天；免费账户 4000 次/天 | https://opensky-network.org/apidoc/index.html |
| 2 | REST Countries | 地理 | 免 key 国家元数据，补强基础数据中心，无配额 | 免 | 无限额 | https://restcountries.com |
| 3 | GeoNames | 地理 | 免 key 全球地名/行政区划/海拔，城市数据库深度权威补充 | 免（注册用户名） | 免费（合理使用） | http://www.geonames.org/export/web-services.html |
| 4 | Nominatim (OSM) | 地理 | 免 key 正反向地理编码 + POI，解决地址↔坐标与景点搜索 | 免 | 1 次/秒 | https://nominatim.org/ |
| 5 | Teleport | 生活消费 | 免 key 城市生活成本/宜居度，创业旅居选址独有差异化价值 | 免 | 免费 | https://developers.teleport.org/ |
| 6 | CoinGecko | 财务 | 免 key 加密货币行情，财务数据中心的加密资产维度 | 免 | ~30 次/分 | https://www.coingecko.com/api |
| 7 | Currency-api (fawazahmed0) | 财务 | 免 key 无配额汇率，Frankfurter 的零成本高可用备用 | 免 | 无限额 | https://github.com/fawazahmed0/currency-api |
| 8 | Open Food Facts | 食物 | 免 key 全球食品条码/营养库，生活省钱 + 食材营养关联 | 免 | 免费 | https://world.openfoodfacts.org/data |
| 9 | Arbeitnow | 求职 | 免 key 远程职位聚合，直击自由职业者求职刚需 | 免 | 免费 | https://documenter.getpostman.com/view/18545278/UVJbJdKh |
| 10 | SeatGeek | 事件 | 城市演唱会/赛事数据，补 AI 推荐的"软因素" | 免费 key | 免费层 | https://platform.seatgeek.com/ |

> 硬核用户加分项（免 key 测试数据）：[JSONPlaceholder](https://jsonplaceholder.typicode.com)、[DummyJSON](https://dummyjson.com)、[Httpbin](https://httpbin.org)——给 coding 辅助与原型测试用，接入成本几乎为零。

### 6.2 按分类精选（补充 Top 10 之外的候选）

**旅游交通**：Amadeus for Developers（GDS 级机票/酒店，OAuth 免费，生产计费）、TransitLand（全球 GTFS 公交聚合，免 key）、GraphHopper（距离矩阵估地面交通成本，免费层）、Navitia（欧洲多模式公交路程规划，免费层）、Orizn Visa（199 国签证要求，免费层）。

**地理城市**：GeoDB Cities（结构化城市/人口/坐标，免费层 1 次/秒）、administrative-divisions-db（各国行政区划层级，免 key）、Graph Countries（货币/语言/邻国，免 key）、OpenCage / Geoapify（地理编码，免费层 2500 次/天）。

**天气气候**：Pirate Weather（Dark Sky 兼容，免 key 备用，⚠️ 实际需注册免费 key）、RainViewer（全球雷达降水图，免 key）、AviationWeather NOAA（航空气象，免 key）、OpenAQ / AQICN（空气质量，免费层）。

**生活消费**（public-apis 最稀缺赛道）：OpenVan（121 国油价 + 食物成本指数，免 key）、Statistics of the World（218 国宏观经济 IMF&世行，免 key）、Econdb（全球宏观时序，免 key）。Numbeo 不在该仓库；Teleport 是生活成本主力。

**食物菜谱**：TheMealDB（菜谱库，测试 key=`1`）、Spoonacular（菜谱/膳食规划，免费 150 次/天）、TheCocktailDB（鸡尾酒，测试 key=`1`）、Edamam（菜谱/营养，免费层）。

**财务汇率**：CoinCap（实时加密货币，免 key）、exchangerate.dev（回溯至 1999，免 key 1 万/月）、VATComply（汇率 + VAT 校验，免 key，跨境创业有用）。

**创业商业**：Tenders.guru（欧洲 5 国政府采购/招标 JSON，免 key）、Domainsdb.info（域名搜索，免 key）、markerapi（商标查询，免 key）、OpenCorporates（多国公司实体，免费层）、USAspending.gov（美国联邦合同/拨款，免 key）。

**求职远程**：freehire（开源技术职位，免 key）、GraphQL Jobs（免 key）、AI Dev Jobs（AI/ML 职位，免 key）、Adzuna / Findwork / The Muse（职位聚合，免费层）、Upwork（自由职业，OAuth）。

**开发者工具**（硬核用户）：GitHub REST API（仓库/代码/issue，OAuth）、npm Registry（库元数据，免 key）、jsDelivr（CDN 包统计，免 key）、Judge0 CE / Wandbox（在线编译 35+ 语言，免费层）、QuickChart / Kroki（图表图片生成，免 key）、FakerAPI / RandomUser（假数据生成，免 key）、Shields（SVG 徽章，免 key）。

**新闻事件**：Ticketmaster（活动/艺人，免费层）、Eventbrite（活动发现，OAuth）、Noozra（200+ RSS 新闻标题，免 key）、GNews / News API / Currents（新闻聚合，免费层）。

**政府开放数据**：Wikidata（结构化知识库，POI/景点/实体最全，免 key）、Census.gov / data.gov（美国统计，免 key）、RIDB / National Park Service（美国休闲区/博物馆 POI，免费层）、Wikipedia / Archive.org（百科/互联网档案馆，免 key）。

## 7. 维护清单

新增数据源时检查：

- [ ] 在「数据源明细」与「简明数据表」各加一行，注明 seed 脚本、原始文件、写入表、静态/动态。
- [ ] 若引入新的 GitHub 项目，在「用到的 GitHub / 开源项目」表登记，并标注仓库准确性。
- [ ] 若新增 SQLite 库或改变写入者，更新「数据库总览」。
- [ ] 计划接入的数据源落地后，从「计划接入」移至正式表格。
- [ ] public-apis 的推荐项接入后，从「Top 10」移至正式表格并标注实际可用性。
- [ ] 更新本文顶部的「最后核对日期」。
