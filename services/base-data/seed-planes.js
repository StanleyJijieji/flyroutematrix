'use strict';
/*
 * 机型数据导入 —— OpenFlights planes.dat
 * 数据源：data/rawdata/planes.dat（无表头 CSV）
 * 字段：Name, IATA code, ICAO code
 * 制造商从名称首词派生（如 "Boeing 787" → "Boeing"）
 * 可重复运行（先清空 planes 表再导入）
 * 用法: node seed-planes.js
 */

const fs = require('node:fs');
const path = require('node:path');
const { db, run } = require('./lib/db');

const DAT = path.join(__dirname, 'data', 'rawdata', 'planes.dat');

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

// 从名称派生制造商（首词）
function deriveManufacturer(name) {
  if (!name) return null;
  const first = name.split(/\s+/)[0];
  return first || null;
}

// ---- 读取并解析 ----
console.log('📂 读取 planes.dat...');
const rows = parseDat(fs.readFileSync(DAT, 'utf8'));
console.log(`   ${rows.length} 条记录`);

// ---- 导入 ----
const insertStmt = db.prepare(
  `INSERT INTO planes (name, iata_code, icao_code, manufacturer) VALUES (?,?,?,?)`
);

let stats = { total: 0, withIATA: 0, withICAO: 0, dupSkipped: 0 };

db.exec('BEGIN');
try {
  // 清空旧数据
  run('DELETE FROM planes');
  try { db.exec("UPDATE sqlite_sequence SET seq=0 WHERE name='planes'"); } catch (_) {}

  // UNIQUE(iata_code, icao_code) — 跳过完全重复组合
  const seen = new Set();

  for (const r of rows) {
    const name = clean(r[0]) || 'Unknown';
    const iata = clean(r[1]);
    const icao = clean(r[2]);
    const manufacturer = deriveManufacturer(name);

    const key = `${iata || ''}|${icao || ''}`;
    if (seen.has(key)) { stats.dupSkipped++; continue; }
    seen.add(key);

    insertStmt.run(name, iata, icao, manufacturer);
    stats.total++;
    if (iata) stats.withIATA++;
    if (icao) stats.withICAO++;
  }

  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  console.error('❌ 导入失败:', e.message);
  console.error(e.stack);
  process.exit(1);
}

// ---- 统计输出 ----
const total = db.prepare('SELECT COUNT(*) as n FROM planes').get();
const byMfr = db.prepare(
  "SELECT manufacturer, COUNT(*) as n FROM planes WHERE manufacturer IS NOT NULL GROUP BY manufacturer ORDER BY n DESC LIMIT 10"
).all();
const samples = db.prepare(
  "SELECT name, iata_code, icao_code, manufacturer FROM planes LIMIT 10"
).all();

console.log('\n✅ 导入完成！');
console.log(`   总机型数: ${total.n}`);
console.log(`   有 IATA 代码: ${stats.withIATA}`);
console.log(`   有 ICAO 代码: ${stats.withICAO}`);
console.log(`   跳过重复: ${stats.dupSkipped}`);
console.log('\n   按制造商 Top 10:');
byMfr.forEach(m => console.log(`     ${m.manufacturer}: ${m.n}`));
console.log('\n   示例机型:');
samples.forEach(p => console.log(
  `     ${p.iata_code || '---'} / ${p.icao_code || '----'} - ${p.name} [${p.manufacturer || '?'}]`
));
