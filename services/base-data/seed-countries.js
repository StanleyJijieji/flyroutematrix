'use strict';
/*
 * 种子脚本：读取 data/rawdata/regions.txt 导入 countries 表
 * 用法：node seed-countries.js  (Node >= 22.5.0，node:sqlite)
 */
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = path.join(__dirname, 'data', 'base.db');
const RAW_PATH = path.join(__dirname, 'data', 'rawdata', 'regions.txt');

const db = new DatabaseSync(DB_PATH);

// 确保表结构与契约一致：CREATE 对新库生效；ALTER 兼容旧库
db.exec(`
  CREATE TABLE IF NOT EXISTS countries (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    name_zh TEXT,
    alpha_3 TEXT,
    numeric_code TEXT,
    iso3166_2 TEXT,
    is_sovereign INTEGER DEFAULT 1,
    flag_code TEXT,
    visible INTEGER DEFAULT 1
  );
`);
for (const [col, type] of [
  ['alpha_3', 'TEXT'],
  ['numeric_code', 'TEXT'],
  ['iso3166_2', 'TEXT'],
  ['is_sovereign', 'INTEGER DEFAULT 1'],
  ['flag_code', 'TEXT'],
  ['visible', 'INTEGER DEFAULT 1'],
]) {
  try { db.exec(`ALTER TABLE countries ADD COLUMN ${col} ${type}`); } catch {}
}

const raw = fs.readFileSync(RAW_PATH, 'utf8');
const lines = raw.split(/\r\n|\r|\n/);

const insert = db.prepare(
  'INSERT OR REPLACE INTO countries (code, name, name_zh, alpha_3, numeric_code, iso3166_2, is_sovereign, flag_code) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
);

let count = 0;
for (let i = 3; i < lines.length; i++) {  // 跳过前3行：描述 / 空行 / 表头
  const line = lines[i];
  if (!line.trim()) continue;
  const cols = line.split('\t');
  if (cols.length < 7) continue;
  const name = cols[0];
  const code = cols[1];
  const alpha_3 = cols[2];
  const numeric_code = cols[3];
  const iso3166_2 = cols[4];
  const name_zh = cols[5].trim();
  const is_sovereign = cols[6] === '是' ? 1 : 0;
  const flag_code = code;  // 默认同 code，可在后台修改
  insert.run(code, name, name_zh, alpha_3, numeric_code, iso3166_2, is_sovereign, flag_code, 1);
  count++;
}

console.log(`已导入 ${count} 个国家/地区到 countries 表`);
