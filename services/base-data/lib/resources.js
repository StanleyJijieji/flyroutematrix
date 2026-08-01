'use strict';
/*
 * 资源清单 —— 8 个基础数据实体的 CRUD 元数据 + API 表文档描述
 * 既是 generic CRUD 的驱动数据，也是 /api/admin/docs 的来源（见用户需求"后台有 API 表文档"）
 */
const RESOURCES = {
  countries: {
    label: '国家', table: 'countries', pk: 'code', pkType: 'text',
    cols: ['code', 'name', 'name_zh'], search: ['code', 'name', 'name_zh'],
    desc: '主权国家，ISO 3166-1 alpha-2 代码为键',
    fields: [
      { name: 'code', type: 'TEXT PK', desc: 'ISO alpha-2，如 US/CN/VN' },
      { name: 'name', type: 'TEXT', desc: '英文名' },
      { name: 'name_zh', type: 'TEXT', desc: '中文名（可选）' },
    ],
  },
  regions: {
    label: '行政区', table: 'regions', pk: 'code', pkType: 'text',
    cols: ['code', 'country_code', 'name', 'type'], search: ['code', 'name'],
    desc: '一级行政区划（省/州/直辖市/SAR），ISO 3166-2 代码为键',
    fields: [
      { name: 'code', type: 'TEXT PK', desc: 'ISO 3166-2，如 CN-BJ / US-CA' },
      { name: 'country_code', type: 'TEXT FK→countries', desc: '所属国家' },
      { name: 'name', type: 'TEXT', desc: '名称' },
      { name: 'type', type: 'TEXT', desc: 'province/state/municipality/sar/prefecture' },
    ],
  },
  cities: {
    label: '城市', table: 'cities', pk: 'id', pkType: 'int',
    cols: ['code', 'name', 'country_code', 'region_code', 'lat', 'lng'], search: ['code', 'name'],
    desc: '城市，IATA 城市码或合成 geo_<geonameId> 为业务键',
    fields: [
      { name: 'id', type: 'INTEGER PK', desc: '自增' },
      { name: 'code', type: 'TEXT UNIQUE', desc: 'IATA 城市码 BJS/SHA 或 geo_<id>' },
      { name: 'name', type: 'TEXT', desc: '名称' },
      { name: 'country_code', type: 'TEXT FK→countries', desc: '所属国家' },
      { name: 'region_code', type: 'TEXT FK→regions', desc: '所属行政区（可空）' },
      { name: 'lat/lng', type: 'REAL', desc: '坐标' },
    ],
  },
  airports: {
    label: '机场', table: 'airports', pk: 'id', pkType: 'int',
    cols: ['iata', 'icao', 'name', 'city_id', 'country_code', 'lat', 'lng', 'type', 'scheduled_service'],
    search: ['iata', 'icao', 'name'],
    desc: '物理机场，IATA 三字码为业务键，归属一个城市（多机场共挂一城）',
    fields: [
      { name: 'id', type: 'INTEGER PK', desc: '自增' },
      { name: 'iata', type: 'TEXT UNIQUE', desc: 'PEK/PKX/HAN' },
      { name: 'icao', type: 'TEXT', desc: '如 ZBAA' },
      { name: 'name', type: 'TEXT', desc: '机场名' },
      { name: 'city_id', type: 'INT FK→cities', desc: '所属城市' },
      { name: 'country_code', type: 'TEXT FK→countries', desc: '所属国家' },
      { name: 'lat/lng', type: 'REAL', desc: '坐标' },
      { name: 'type', type: 'TEXT', desc: 'large/medium/small_airport' },
      { name: 'scheduled_service', type: 'INTEGER', desc: '0/1 是否定期航班' },
    ],
  },
  airlines: {
    label: '航司', table: 'airlines', pk: 'iata', pkType: 'text',
    cols: ['iata', 'icao', 'name', 'country_code', 'alliance'], search: ['iata', 'icao', 'name'],
    desc: '航空公司，IATA 两字码为键',
    fields: [
      { name: 'iata', type: 'TEXT PK', desc: 'CA/VN' },
      { name: 'icao', type: 'TEXT', desc: 'CCA' },
      { name: 'name', type: 'TEXT', desc: '名称' },
      { name: 'country_code', type: 'TEXT FK→countries', desc: '所属国' },
      { name: 'alliance', type: 'TEXT', desc: '联盟（可空）' },
    ],
  },
  flight_schedules: {
    label: '航班计划', table: 'flight_schedules', pk: 'id', pkType: 'int',
    cols: ['airline_iata', 'flight_no', 'dep_airport_iata', 'arr_airport_iata', 'dep_time', 'arr_time', 'days_of_week', 'effective_from', 'effective_to'],
    search: ['flight_no', 'dep_airport_iata', 'arr_airport_iata'],
    desc: '周期性排班（国内为主），管"飞什么/几点"，与票组（定价）正交',
    fields: [
      { name: 'id', type: 'INTEGER PK', desc: '自增' },
      { name: 'airline_iata', type: 'TEXT FK→airlines', desc: '航司' },
      { name: 'flight_no', type: 'TEXT', desc: 'CA1231' },
      { name: 'dep_airport_iata/arr_airport_iata', type: 'TEXT FK→airports', desc: '起降机场' },
      { name: 'dep_time/arr_time', type: 'TEXT', desc: 'HH:MM 当地时间' },
      { name: 'days_of_week', type: 'TEXT', desc: '"1,2,3,4,5" 周一=1..周日=7' },
      { name: 'effective_from/to', type: 'TEXT', desc: 'ISO 日期，有效期' },
    ],
  },
  city_metrics: {
    label: '城市指标', table: 'city_metrics', pk: 'id', pkType: 'int',
    cols: ['city_code', 'metric_key', 'value', 'period', 'period_unit', 'source', 'updated_at'],
    search: ['city_code', 'metric_key'],
    desc: 'EAV：静态(房价)+季节性(天气按月)同表。新增 metric 不改 schema',
    fields: [
      { name: 'id', type: 'INTEGER PK', desc: '自增' },
      { name: 'city_code', type: 'TEXT FK→cities', desc: '城市码' },
      { name: 'metric_key', type: 'TEXT', desc: 'overall_rating/living_index/weather_index/housing_index/...' },
      { name: 'value', type: 'REAL', desc: '数值' },
      { name: 'period', type: 'TEXT', desc: '可空=静态；01..12=按月' },
      { name: 'period_unit', type: 'TEXT', desc: 'null / month' },
      { name: 'source', type: 'TEXT', desc: '数据来源' },
      { name: 'updated_at', type: 'TEXT', desc: '更新时间' },
    ],
  },
  attractions: {
    label: '景点', table: 'attractions', pk: 'id', pkType: 'int',
    cols: ['city_code', 'name', 'type', 'lat', 'lng', 'rating', 'source'],
    search: ['name', 'city_code'],
    desc: '旅游景点，归属一个城市；景点数由 COUNT 推导不冗余存',
    fields: [
      { name: 'id', type: 'INTEGER PK', desc: '自增' },
      { name: 'city_code', type: 'TEXT FK→cities', desc: '所属城市' },
      { name: 'name', type: 'TEXT', desc: '名称' },
      { name: 'type', type: 'TEXT', desc: '自由文本：自然/人文/主题乐园' },
      { name: 'lat/lng', type: 'REAL', desc: '坐标' },
      { name: 'rating', type: 'REAL', desc: '热度/评分（可空）' },
      { name: 'source', type: 'TEXT', desc: '来源' },
    ],
  },
};

module.exports = { RESOURCES };
