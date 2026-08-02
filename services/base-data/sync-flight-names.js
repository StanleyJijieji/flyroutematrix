'use strict';
/*
 * 同步航班规划数据的冗余名称字段
 * 从 airlines / airports / planes 表批量查询，填充到 flight_schedules
 * 用法：node sync-flight-names.js
 * 在导入航班数据后执行，或航司/机场/机型数据更新后重新执行
 */
const { db, run, all, get } = require('./lib/db');

console.log('🔄 开始同步航班规划数据的冗余名称字段...\n');

// 1. 构建航司映射表：code → { name, name_zh }
console.log('📦 加载航司数据...');
const airlineRows = all('SELECT iata, icao, name, name_zh FROM airlines WHERE iata IS NOT NULL OR icao IS NOT NULL');
const airlineMap = {};
for (const a of airlineRows) {
  if (a.iata) airlineMap[a.iata] = { name: a.name, name_zh: a.name_zh || '' };
  if (a.icao) airlineMap[a.icao] = { name: a.name, name_zh: a.name_zh || '' };
}
console.log(`  航司映射: ${Object.keys(airlineMap).length} 个代码`);

// 2. 构建机场映射表：ICAO → { name, name_zh }
console.log('📦 加载机场数据...');
const airportRows = all("SELECT icao_code, iata_code, name, name_zh FROM airports WHERE icao_code IS NOT NULL AND icao_code != ''");
const airportMap = {};
for (const a of airportRows) {
  airportMap[a.icao_code] = { name: a.name, name_zh: a.name_zh || '' };
}
console.log(`  机场映射: ${Object.keys(airportMap).length} 个 ICAO 代码`);

// 3. 构建机型映射表：IATA → { name, name_zh }
console.log('📦 加载机型数据...');
const planeRows = all("SELECT iata_code, icao_code, name, name_zh FROM planes WHERE iata_code IS NOT NULL AND iata_code != ''");
const planeMap = {};
for (const p of planeRows) {
  planeMap[p.iata_code] = { name: p.name, name_zh: p.name_zh || '' };
  if (p.icao_code) planeMap[p.icao_code] = { name: p.name, name_zh: p.name_zh || '' };
}
console.log(`  机型映射: ${Object.keys(planeMap).length} 个代码`);

// 4. 批量更新 flight_schedules
console.log('\n🔄 批量更新冗余字段...');

// 航司名称
const airlineCodes = all("SELECT DISTINCT airline_code FROM flight_schedules WHERE airline_code IS NOT NULL AND airline_code != ''");
let airlineUpdated = 0;
for (const { airline_code } of airlineCodes) {
  const a = airlineMap[airline_code];
  if (a) {
    run('UPDATE flight_schedules SET airline_name = ?, airline_name_zh = ? WHERE airline_code = ?',
      a.name, a.name_zh || null, airline_code);
    airlineUpdated++;
  }
}
console.log(`  航司: ${airlineUpdated}/${airlineCodes.length} 个代码已更新`);

// 出发机场名称
const depAirports = all("SELECT DISTINCT dep_airport FROM flight_schedules WHERE dep_airport IS NOT NULL AND dep_airport != ''");
let depUpdated = 0;
for (const { dep_airport } of depAirports) {
  const a = airportMap[dep_airport];
  if (a) {
    run('UPDATE flight_schedules SET dep_airport_name = ?, dep_airport_name_zh = ? WHERE dep_airport = ?',
      a.name, a.name_zh || null, dep_airport);
    depUpdated++;
  }
}
console.log(`  出发机场: ${depUpdated}/${depAirports.length} 个代码已更新`);

// 到达机场名称
const arrAirports = all("SELECT DISTINCT arr_airport FROM flight_schedules WHERE arr_airport IS NOT NULL AND arr_airport != ''");
let arrUpdated = 0;
for (const { arr_airport } of arrAirports) {
  const a = airportMap[arr_airport];
  if (a) {
    run('UPDATE flight_schedules SET arr_airport_name = ?, arr_airport_name_zh = ? WHERE arr_airport = ?',
      a.name, a.name_zh || null, arr_airport);
    arrUpdated++;
  }
}
console.log(`  到达机场: ${arrUpdated}/${arrAirports.length} 个代码已更新`);

// 机型名称
const aircraftTypes = all("SELECT DISTINCT aircraft_type FROM flight_schedules WHERE aircraft_type IS NOT NULL AND aircraft_type != ''");
let aircraftUpdated = 0;
for (const { aircraft_type } of aircraftTypes) {
  // 机型可能含 / 分隔多个代码，取第一个匹配的
  const codes = aircraft_type.split(/[/\s,]+/).filter(Boolean);
  let matched = null;
  for (const c of codes) {
    if (planeMap[c]) { matched = planeMap[c]; break; }
  }
  if (matched) {
    run('UPDATE flight_schedules SET aircraft_name = ?, aircraft_name_zh = ? WHERE aircraft_type = ?',
      matched.name, matched.name_zh || null, aircraft_type);
    aircraftUpdated++;
  }
}
console.log(`  机型: ${aircraftUpdated}/${aircraftTypes.length} 个代码已更新`);

// 5. 统计
const total = get('SELECT COUNT(*) as c FROM flight_schedules').c;
const withAirlineName = get('SELECT COUNT(*) as c FROM flight_schedules WHERE airline_name IS NOT NULL').c;
const withDepName = get('SELECT COUNT(*) as c FROM flight_schedules WHERE dep_airport_name IS NOT NULL').c;
const withArrName = get('SELECT COUNT(*) as c FROM flight_schedules WHERE arr_airport_name IS NOT NULL').c;
const withAircraftName = get('SELECT COUNT(*) as c FROM flight_schedules WHERE aircraft_name IS NOT NULL').c;
const withDuration = get('SELECT COUNT(*) as c FROM flight_schedules WHERE flight_duration IS NOT NULL').c;

console.log('\n📊 同步结果:');
console.log(`  总记录: ${total}`);
console.log(`  航司名称: ${withAirlineName} (${Math.round(withAirlineName / total * 100)}%)`);
console.log(`  出发机场: ${withDepName} (${Math.round(withDepName / total * 100)}%)`);
console.log(`  到达机场: ${withArrName} (${Math.round(withArrName / total * 100)}%)`);
console.log(`  机型名称: ${withAircraftName} (${Math.round(withAircraftName / total * 100)}%)`);
console.log(`  航程时间: ${withDuration} (${Math.round(withDuration / total * 100)}%)`);
console.log('\n✅ 同步完成！');
