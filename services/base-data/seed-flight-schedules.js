'use strict';
/*
 * 导入民航批复飞行计划（2026夏秋航季）
 * 数据源：data/rawdata/airroute/ 下 7 个 xls 文件
 * 3 种结构：飞越计划、外国/港澳台定期航班、国内航司航班计划
 */
const fs = require('node:fs');
const path = require('node:path');
const XLSX = require('xlsx');
const { db, run } = require('./lib/db');

const RAW_DIR = path.join(__dirname, 'data', 'rawdata', 'airroute');
const SEASON_YEAR = 2026;

// ---- 工具函数 ----

// 从航班号提取航司代码前缀（字母部分）
function extractAirlineCode(flightNo) {
  if (!flightNo) return null;
  const m = String(flightNo).trim().match(/^([A-Za-z]+)/);
  return m ? m[1].toUpperCase() : null;
}

// 班期规范化：".3.567" 或 "1.3.5.7" → "1,3,5,7"；"1234567" → "1,2,3,4,5,6,7"
function normalizeDays(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  if (s.length === 0) return null;
  // 含 . 的格式：每个位置 1-7 或 .
  if (s.includes('.')) {
    const days = [];
    for (let i = 0; i < s.length && i < 7; i++) {
      if (s[i] !== '.') days.push(String(i + 1));
    }
    return days.join(',');
  }
  // 无 . 的格式：每位代表一个日期
  const days = [];
  for (let i = 0; i < s.length && i < 7; i++) {
    if (s[i] !== '0' && s[i] !== ' ') days.push(String(i + 1));
  }
  return days.length ? days.join(',') : null;
}

// 时间格式化：HHmm → HH:MM
function formatTime(t) {
  if (!t) return null;
  const s = String(t).trim();
  if (s.length === 0) return null;
  const padded = s.padStart(4, '0');
  return padded.slice(0, 2) + ':' + padded.slice(2);
}

// 计算航程时间（分钟）：dep_time/arr_time 格式 HH:MM，跨天时 arr < dep 则加 24h
function calcDuration(depTime, arrTime) {
  if (!depTime || !arrTime) return null;
  const dh = parseInt(depTime.slice(0, 2));
  const dm = parseInt(depTime.slice(3, 5));
  const ah = parseInt(arrTime.slice(0, 2));
  const am = parseInt(arrTime.slice(3, 5));
  if (isNaN(dh) || isNaN(dm) || isNaN(ah) || isNaN(am)) return null;
  let diff = (ah * 60 + am) - (dh * 60 + dm);
  if (diff < 0) diff += 24 * 60; // 跨天
  return diff;
}

// 日期格式化：yyyymmdd → ISO；MMDD → 补年份
function formatDate(d, defaultYear) {
  if (!d) return null;
  const s = String(d).trim();
  if (s.length === 8) {
    return s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8);
  }
  if (s.length === 4 && defaultYear) {
    return defaultYear + '-' + s.slice(0, 2) + '-' + s.slice(2);
  }
  return s;
}

// 安全取单元格值
function cell(row, idx) {
  const v = row[idx];
  if (v === undefined || v === null) return '';
  return String(v).trim();
}

// 安全值：undefined/null → null，其他 → 字符串
function safe(v) {
  if (v === undefined || v === null || v === '') return null;
  return String(v);
}

// 插入一条记录
function insertRecord(rec) {
  const depTime = safe(rec.dep_time);
  const arrTime = safe(rec.arr_time);
  const duration = (depTime && arrTime) ? calcDuration(depTime, arrTime) : null;
  run(
    `INSERT INTO flight_schedules
     (flight_no, airline_code, aircraft_type, dep_airport, arr_airport,
      dep_time, arr_time, flight_duration, days_of_week, effective_from, effective_to,
      route_code, route, approval_no, mission_type, cargo_type, source, segment_no)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    safe(rec.flight_no), safe(rec.airline_code), safe(rec.aircraft_type),
    safe(rec.dep_airport), safe(rec.arr_airport),
    depTime, arrTime, duration, safe(rec.days_of_week),
    safe(rec.effective_from), safe(rec.effective_to),
    safe(rec.route_code), safe(rec.route), safe(rec.approval_no),
    safe(rec.mission_type), safe(rec.cargo_type), safe(rec.source), rec.segment_no || 1
  );
}

// ---- 读取 xls 文件 ----
function readXls(filePath) {
  const wb = XLSX.readFile(filePath, { cellDates: false });
  return wb;
}

// ---- 导入类型1：飞越计划（PKT 版本，跳过 UTC）----
function importFlyover() {
  const file = path.join(RAW_DIR, '2026年夏秋外国及港澳台地区航空公司定期飞越预先飞行计划(PKT).xls');
  console.log('📥 导入飞越计划 (PKT)...');
  const wb = readXls(file);
  const ws = wb.Sheets['FLIGHTPLAN'];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  // 第一行是表头
  let count = 0;
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!cell(row, 0)) continue; // 跳过空行

    const flightNo = cell(row, 0);
    const aircraft = cell(row, 1);
    const days = normalizeDays(cell(row, 2));
    const depAirport = cell(row, 3);
    const depTime = formatTime(cell(row, 4));
    const arrTime = formatTime(cell(row, 5));
    const arrAirport = cell(row, 6);
    const effFrom = formatDate(cell(row, 7));
    const effTo = formatDate(cell(row, 8));
    const routeCode = cell(row, 9);
    const route = cell(row, 10);
    const cargoType = cell(row, 12);

    insertRecord({
      flight_no: flightNo,
      airline_code: extractAirlineCode(flightNo),
      aircraft_type: aircraft,
      dep_airport: depAirport,
      arr_airport: arrAirport,
      dep_time: depTime,
      arr_time: arrTime,
      days_of_week: days,
      effective_from: effFrom,
      effective_to: effTo,
      route_code: routeCode,
      route: route,
      cargo_type: cargoType,
      source: '飞越',
      segment_no: 1,
    });
    count++;
  }
  console.log(`  ✅ 飞越计划: ${count} 条`);
  return count;
}

// ---- 导入类型2：外国/港澳台定期航班（24列，多航段）----
function importScheduled(filePath, sourceLabel) {
  console.log(`📥 导入${sourceLabel}...`);
  const wb = readXls(filePath);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  let count = 0;
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const flightNo = cell(row, 0);
    if (!flightNo) continue;

    const aircraft = cell(row, 1);
    const missionType = cell(row, 2);
    const days = normalizeDays(cell(row, 3));
    // 多航段：航站1, 离站1, 到达2, 航站2, 离站2, 到达3, 航站3, ...
    const airports = [cell(row, 4), cell(row, 7), cell(row, 10), cell(row, 13), cell(row, 16)];
    const depTimes = [cell(row, 5), cell(row, 8), cell(row, 11), cell(row, 14)];
    const arrTimes = [cell(row, 6), cell(row, 9), cell(row, 12), cell(row, 15)];
    const routeCode = cell(row, 18);
    const route = cell(row, 19);
    const effFrom = formatDate(cell(row, 20));
    const effTo = formatDate(cell(row, 21));
    const approvalNo = cell(row, 23);
    const cargoType = cell(row, 24);

    // 按航段拆分
    for (let seg = 0; seg < 4; seg++) {
      const dep = airports[seg];
      const arr = airports[seg + 1];
      if (!dep || !arr) break;
      insertRecord({
        flight_no: flightNo,
        airline_code: extractAirlineCode(flightNo),
        aircraft_type: aircraft,
        dep_airport: dep,
        arr_airport: arr,
        dep_time: formatTime(depTimes[seg]),
        arr_time: formatTime(arrTimes[seg]),
        days_of_week: days,
        effective_from: effFrom,
        effective_to: effTo,
        route_code: routeCode,
        route: route,
        approval_no: approvalNo,
        mission_type: missionType,
        cargo_type: cargoType,
        source: sourceLabel,
        segment_no: seg + 1,
      });
      count++;
    }
  }
  console.log(`  ✅ ${sourceLabel}: ${count} 条`);
  return count;
}

// ---- 导入类型3：国内航司航班计划（46列 FD 代码）----
function importDomestic(filePath, sourceLabel) {
  console.log(`📥 导入${sourceLabel}...`);
  const wb = readXls(filePath);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  let count = 0;
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const flightNo = cell(row, 0); // FD1
    if (!flightNo) continue;

    const aircraft = cell(row, 1); // FD2
    const days = normalizeDays(cell(row, 2)); // FD3
    // 多航段：FD4=航站1, FD5=离站1, FD6=到达2, FD7=航站2, FD8=离站2, FD9=到达3, FD10=航站3, ...
    const airports = [cell(row, 3), cell(row, 6), cell(row, 9), cell(row, 12), cell(row, 15)]; // FD4, FD7, FD10, FD13, FD16
    const depTimes = [cell(row, 4), cell(row, 7), cell(row, 10), cell(row, 13)]; // FD5, FD8, FD11, FD14
    const arrTimes = [cell(row, 5), cell(row, 8), cell(row, 11), cell(row, 14)]; // FD6, FD9, FD12, FD15
    const remarks = cell(row, 18); // FD19
    const missionType = cell(row, 20); // FD21
    const effFrom = formatDate(cell(row, 22), SEASON_YEAR); // FD23 (MMDD)
    const effTo = formatDate(cell(row, 23), SEASON_YEAR); // FD24 (MMDD)

    // 按航段拆分
    for (let seg = 0; seg < 4; seg++) {
      const dep = airports[seg];
      const arr = airports[seg + 1];
      if (!dep || !arr) break;
      insertRecord({
        flight_no: flightNo,
        airline_code: extractAirlineCode(flightNo),
        aircraft_type: aircraft,
        dep_airport: dep,
        arr_airport: arr,
        dep_time: formatTime(depTimes[seg]),
        arr_time: formatTime(arrTimes[seg]),
        days_of_week: days,
        effective_from: effFrom,
        effective_to: effTo,
        route: remarks,
        mission_type: missionType,
        source: sourceLabel,
        segment_no: seg + 1,
      });
      count++;
    }
  }
  console.log(`  ✅ ${sourceLabel}: ${count} 条`);
  return count;
}

// ---- 主流程 ----
console.log('🚀 开始导入航班规划数据...\n');

// 清空旧数据
console.log('🗑️ 清空 flight_schedules...');
run('DELETE FROM flight_schedules');
run("DELETE FROM sqlite_sequence WHERE name='flight_schedules'");
// 重置 AUTOINCREMENT
try { run('VACUUM'); } catch (_) {}

let total = 0;

// 1. 飞越计划（仅 PKT，跳过 UTC 避免重复）
total += importFlyover();

// 2. 外国定期航班
total += importScheduled(
  path.join(RAW_DIR, '2026年夏秋外国航空公司定期航班预先飞行计划（三字码）.xls'),
  '外国定期'
);

// 3. 港澳台定期航班
total += importScheduled(
  path.join(RAW_DIR, '2026年夏秋港澳台地区航空公司定期航班预先飞行计划（三字码).xls'),
  '港澳台定期'
);

// 4. 国内航司国内航班
total += importDomestic(
  path.join(RAW_DIR, '国内航司国内航班计划（三字码）.xls'),
  '国内'
);

// 5. 国内航司国际航班
total += importDomestic(
  path.join(RAW_DIR, '国内航司国际航班计划（三字码）.xls'),
  '国际'
);

// 6. 国内航司港澳台航班
total += importDomestic(
  path.join(RAW_DIR, '国内航司港澳台航班计划（三字码）.xls'),
  '港澳台'
);

console.log(`\n✨ 导入完成！总计 ${total} 条航班规划数据`);

// 验证数据
const stats = db.prepare(`
  SELECT source, COUNT(*) as cnt FROM flight_schedules GROUP BY source ORDER BY cnt DESC
`).all();
console.log('\n📊 各来源数据量:');
stats.forEach(s => console.log(`  ${s.source}: ${s.cnt} 条`));

// 验证关联率
const airlineMatch = db.prepare(`
  SELECT COUNT(DISTINCT fs.airline_code) as total,
    SUM(CASE WHEN a.id IS NOT NULL THEN 1 ELSE 0 END) as matched
  FROM (SELECT DISTINCT airline_code FROM flight_schedules WHERE airline_code IS NOT NULL) fs
  LEFT JOIN airlines a ON a.iata = fs.airline_code OR a.icao = fs.airline_code
`).get();
console.log(`\n🔗 航司关联率: ${airlineMatch.matched}/${airlineMatch.total}`);

const airportMatch = db.prepare(`
  WITH distinct_airports AS (
    SELECT dep_airport AS code FROM flight_schedules WHERE dep_airport IS NOT NULL AND dep_airport != ''
    UNION
    SELECT arr_airport AS code FROM flight_schedules WHERE arr_airport IS NOT NULL AND arr_airport != ''
  )
  SELECT COUNT(*) as total,
    SUM(CASE WHEN ap.id IS NOT NULL THEN 1 ELSE 0 END) as matched
  FROM distinct_airports da
  LEFT JOIN airports ap ON ap.icao_code = da.code
`).get();
console.log(`🔗 机场关联率: ${airportMatch.matched}/${airportMatch.total}`);

const planeMatch = db.prepare(`
  SELECT COUNT(DISTINCT aircraft_type) as total,
    SUM(CASE WHEN p.id IS NOT NULL THEN 1 ELSE 0 END) as matched
  FROM (SELECT DISTINCT aircraft_type FROM flight_schedules WHERE aircraft_type IS NOT NULL AND aircraft_type != '') fs
  LEFT JOIN planes p ON p.iata_code = fs.aircraft_type
`).get();
console.log(`🔗 机型关联率: ${planeMatch.matched}/${planeMatch.total}`);
