'use strict';
/*
 * 种子脚本：读取 iso-639-1.txt 导入 languages 表
 * 用法：node --experimental-sqlite seed-languages.js  (Node >= 22.5.0，node:sqlite)
 */
const fs = require('node:fs');
const path = require('node:path');
const { db } = require('./lib/db');

const RAW_PATH = path.join(__dirname, 'data', 'rawdata', 'countries-states-cities-database', 'iso-639-1.txt');

// 主要语言使用人口（百万，含母语+第二语言）
const SPEAKERS = {
  zh: 1320, en: 1130, hi: 615, es: 560, ar: 274, fr: 275, bn: 265, ru: 255, pt: 236, ur: 170,
  id: 199, de: 132, ja: 125, mr: 99, te: 95, tr: 88, ta: 86, ko: 81, vi: 85, pa: 33,
  fil: 77, th: 60, pl: 55, uk: 45, it: 68, nl: 30, ms: 60, my: 33, km: 16, lo: 8,
  ne: 17, si: 17, am: 25, az: 23, uz: 24, kk: 13, ky: 5, tg: 9, tk: 7, mn: 6,
  hu: 13, fi: 5, sv: 10, no: 5, da: 6, is: 0.4, cs: 13, sk: 7, ro: 24, bg: 9,
  hr: 7, sr: 12, sl: 2, mk: 2, sq: 8, et: 1, lv: 2, lt: 3, el: 13, fa: 70,
  ps: 50, ku: 20, hy: 12, ka: 4, he: 9, yi: 1, sw: 16, zu: 12, xh: 10,
  af: 17, so: 16, mg: 18, ny: 12, sn: 8, rw: 10, ha: 25, ig: 25, yo: 28, ff: 20,
  sg: 5, ln: 7, kg: 7, ts: 5, ss: 2, st: 6, tn: 5, ve: 1, nr: 1,
};

// 解析原始数据（第1行为表头，跳过）
const raw = fs.readFileSync(RAW_PATH, 'utf8');
const lines = raw.split(/\r\n|\r|\n/);

const langs = [];
for (let i = 1; i < lines.length; i++) {
  const line = lines[i];
  if (!line.trim()) continue;
  const cols = line.split('\t');
  if (cols.length < 4) continue;
  const code = cols[0].trim();
  const name_zh = cols[1].trim();
  const name = cols[2].trim();
  const native_name = cols[3].trim();
  if (!code) continue;
  langs.push({ code, name, name_zh, native_name });
}

if (langs.length === 0) {
  console.warn('⚠️  未解析到任何语言数据，请检查数据文件是否存在:', RAW_PATH);
  process.exit(0);
}

// 填充 speakers（百万）
for (const lang of langs) {
  lang.speakers = Math.round(SPEAKERS[lang.code] || 0);
}

// 按使用人口降序排名，weight = 排名（1=最多）
const sorted = [...langs].sort((a, b) => b.speakers - a.speakers);
for (let i = 0; i < sorted.length; i++) {
  sorted[i].weight = i + 1;
}

// 写入数据库
const insert = db.prepare(
  'INSERT OR REPLACE INTO languages (code, name, name_zh, native_name, speakers, weight) VALUES (?, ?, ?, ?, ?, ?)',
);

db.exec('BEGIN');
for (const r of langs) {
  insert.run(r.code, r.name, r.name_zh, r.native_name, r.speakers, r.weight);
}
db.exec('COMMIT');
console.log(`✅ 已导入 ${langs.length} 种语言到 languages 表`);

// 验证：输出前10条按权重排序
const top10 = db.prepare('SELECT code, name, name_zh, speakers, weight FROM languages ORDER BY weight LIMIT 10').all();
console.log('前10种语言（按使用人口降序）:');
for (const r of top10) {
  console.log(`  ${r.weight}. ${r.code} ${r.name} (${r.name_zh}) - ${r.speakers}M`);
}
