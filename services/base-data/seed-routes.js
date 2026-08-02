'use strict';
/*
 * 航线数据导入 —— OpenFlights routes.dat
 * 数据源：data/rawdata/routes.dat（无表头 CSV）
 * 字段：Airline, Airline ID, Source Airport, Source Airport ID,
 *       Dest Airport, Dest Airport ID, Codeshare, Stops, Equipment
 * 可重复运行（先清空 routes 表再导入）
 * 用法: node seed-routes.js
 */

const fs = require('node:fs');
const path = require('node:path');
const { db, run } = require('./lib/db');

const DAT = path.join(__dirname, 'data', 'rawdata', 'routes.dat');

if (!fs.existsSync(DAT)) { console.error('找不到', DAT); process.exit(1); }

// ---- CSV 解析（处理引号、逗号、转义双引号，返回原始行数组）----
function parseDat(text) {
  const rows = [];
  let row = [], cell = '', inQuote = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuote) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else inQuote = false;
      } else cell += ch;
    } else {
      if (ch === '"') inQuote = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (ch === '\r') { /* skip */ }
      else cell += ch;
    }
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.length > 1 || (r.length === 1 && r[0].trim()));
}

// 清洗单元格：\N / 空字符串 → null
function clean(val) {
  if (val === undefined) return null;
  const v = val.trim();
  if (v === '\\N' || v === '') return null;
  return v;
}

// ---- 读取并解析 ----
console.log('📂 读取 routes.dat...');
const rows = parseDat(fs.readFileSync(DAT, 'utf8'));
console.log(`   ${rows.length} 条记录`);

// ---- 导入 ----
const insertStmt = db.prepare(
  `INSERT INTO routes (airline_code, airline_id, source_airport, source_airport_id, dest_airport, dest_airport_id, codeshare, stops, equipment) VALUES (?,?,?,?,?,?,?,?,?)`
);

let stats = { total: 0, codeshare: 0, direct: 0 };

db.exec('BEGIN');
try {
  // 清空旧数据
  run('DELETE FROM routes');
  try { db.exec("UPDATE sqlite_sequence SET seq=0 WHERE name='routes'"); } catch (_) {}

  for (const r of rows) {
    const airlineCode = clean(r[0]);
    const airlineId = clean(r[1]);
    const sourceAirport = clean(r[2]);
    const sourceAirportId = clean(r[3]);
    const destAirport = clean(r[4]);
    const destAirportId = clean(r[5]);
    const codeshare = clean(r[6]);
    const stops = parseInt(r[7]) || 0;
    const equipment = clean(r[8]);

    insertStmt.run(
      airlineCode,
      airlineId ? parseInt(airlineId) : null,
      sourceAirport,
      sourceAirportId ? parseInt(sourceAirportId) : null,
      destAirport,
      destAirportId ? parseInt(destAirportId) : null,
      codeshare,
      stops,
      equipment
    );
    stats.total++;
    if (codeshare === 'Y') stats.codeshare++;
    if (stops === 0) stats.direct++;
  }

  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  console.error('❌ 导入失败:', e.message);
  console.error(e.stack);
  process.exit(1);
}

// ---- 统计输出 ----
const total = db.prepare('SELECT COUNT(*) as n FROM routes').get();
const codeshareCount = db.prepare("SELECT COUNT(*) as n FROM routes WHERE codeshare='Y'").get();
const directCount = db.prepare('SELECT COUNT(*) as n FROM routes WHERE stops=0').get();
const byAirline = db.prepare(
  "SELECT airline_code, COUNT(*) as n FROM routes WHERE airline_code IS NOT NULL GROUP BY airline_code ORDER BY n DESC LIMIT 10"
).all();
const byEquipment = db.prepare(
  "SELECT equipment, COUNT(*) as n FROM routes WHERE equipment IS NOT NULL AND equipment != '' GROUP BY equipment ORDER BY n DESC LIMIT 10"
).all();

console.log('\n✅ 导入完成！');
console.log(`   总航线数: ${total.n}`);
console.log(`   代码共享航线: ${codeshareCount.n}`);
console.log(`   直飞航线 (stops=0): ${directCount.n}`);
console.log('\n   按航空公司 Top 10:');
byAirline.forEach(a => console.log(`     ${a.airline_code}: ${a.n}`));
console.log('\n   按机型 Top 10:');
byEquipment.forEach(e => console.log(`     ${e.equipment}: ${e.n}`));
