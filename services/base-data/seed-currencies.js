'use strict';
/*
 * 种子脚本：读取 iso4217 + countries.csv 导入 currencies 表
 * 数据源1: data/rawdata/iso4217 （ISO 4217 货币代码，中文）
 * 数据源2: data/rawdata/countries-states-cities-database/countries.csv （补充英文名/符号/国家代码）
 * 用法：node --experimental-sqlite seed-currencies.js  (Node >= 22.5.0，node:sqlite)
 */
const fs = require('node:fs');
const path = require('node:path');
const { db } = require('./lib/db');

const ISO4217_PATH = path.join(__dirname, 'data', 'rawdata', 'iso4217');
const COUNTRIES_CSV = path.join(__dirname, 'data', 'rawdata', 'countries-states-cities-database', 'countries.csv');

// Frankfurter API 支持的 31 种货币（有汇率数据）
const HAS_RATE = new Set([
  'AUD','BGN','BRL','CAD','CHF','CNY','CZK','DKK','EUR','GBP',
  'HKD','HUF','IDR','ILS','INR','ISK','JPY','KRW','MXN','MYR',
  'NOK','NZD','PHP','PLN','RON','SEK','SGD','THB','TRY','USD','ZAR',
]);

// 简易 CSV 行解析（处理引号内的逗号和转义双引号）
function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') { current += '"'; i++; }
        else inQuotes = false;
      } else {
        current += ch;
      }
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ',') { result.push(current); current = ''; }
      else current += ch;
    }
  }
  result.push(current);
  return result;
}

// 去除脚注标记：[注 X] 和 [数字]
function stripFootnotes(s) {
  return s.replace(/\[注.*?\]/g, '').replace(/\[\d+\]/g, '').trim();
}

// 1. 解析 iso4217 文件（Tab 分隔，前3行为描述/空行/表头，跳过）
const isoRaw = fs.readFileSync(ISO4217_PATH, 'utf8');
const isoLines = isoRaw.split(/\r\n|\r|\n/);

// code → 货币对象
const currencies = new Map();

for (let i = 3; i < isoLines.length; i++) {
  const line = isoLines[i];
  if (!line.trim()) continue;
  const cols = line.split('\t');
  if (cols.length < 5) continue;
  const code = cols[0].trim();
  if (!/^[A-Z]{3}$/.test(code)) continue; // 只处理3位字母代码
  const numeric_code = cols[1].trim() || null;
  const minorRaw = stripFootnotes(cols[2]);
  const minor_unit = minorRaw === '.' || minorRaw === '' ? null : parseInt(minorRaw, 10);
  const name_zh = stripFootnotes(cols[3]);
  const countries = cols[4] ? cols[4].trim() : null;

  currencies.set(code, {
    code,
    numeric_code,
    minor_unit: isNaN(minor_unit) ? null : minor_unit,
    name_zh,
    countries,
    name: name_zh, // 暂用中文名，后续从 countries.csv 补充英文名
    symbol: null,
    country_codes: [],
  });
}

// 2. 解析 countries.csv，补充英文名/符号/国家代码
const csvRaw = fs.readFileSync(COUNTRIES_CSV, 'utf8');
const csvLines = csvRaw.split(/\r\n|\r|\n/);

// CSV 表头: id,name,iso3,iso2,numeric_code,phonecode,capital,currency,currency_name,currency_symbol,...
const csvHeader = parseCSVLine(csvLines[0]);
const colIdx = {};
for (let i = 0; i < csvHeader.length; i++) colIdx[csvHeader[i]] = i;

const iso2Idx = colIdx['iso2'];
const currencyIdx = colIdx['currency'];
const currencyNameIdx = colIdx['currency_name'];
const currencySymbolIdx = colIdx['currency_symbol'];

for (let i = 1; i < csvLines.length; i++) {
  const line = csvLines[i];
  if (!line.trim()) continue;
  const cols = parseCSVLine(line);
  if (cols.length <= currencySymbolIdx) continue;

  const iso2 = (cols[iso2Idx] || '').trim();
  const currencyCode = (cols[currencyIdx] || '').trim();
  const currencyName = (cols[currencyNameIdx] || '').trim();
  const currencySymbol = (cols[currencySymbolIdx] || '').trim();
  if (!currencyCode) continue;

  if (currencies.has(currencyCode)) {
    // 补充 iso4217 中已有货币的英文名和符号
    const cur = currencies.get(currencyCode);
    if (currencyName) cur.name = currencyName;
    if (currencySymbol && !cur.symbol) cur.symbol = currencySymbol;
    if (iso2) cur.country_codes.push(iso2);
  } else {
    // countries.csv 中有但 iso4217 中没有的货币
    currencies.set(currencyCode, {
      code: currencyCode,
      numeric_code: null,
      minor_unit: null,
      name_zh: null,
      countries: null,
      name: currencyName || currencyCode,
      symbol: currencySymbol || null,
      country_codes: iso2 ? [iso2] : [],
    });
  }
}

// 3. 写入数据库
const insert = db.prepare(
  'INSERT OR REPLACE INTO currencies (code, numeric_code, name, name_zh, symbol, minor_unit, country_codes, countries, has_rate, flag_code) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
);

db.exec('BEGIN');
let count = 0;
for (const cur of currencies.values()) {
  const has_rate = HAS_RATE.has(cur.code) ? 1 : 0;
  const country_codes = cur.country_codes.length > 0 ? cur.country_codes.join(',') : null;
  const flag_code = cur.code === 'EUR' ? 'eu' : (cur.country_codes[0] || null);
  insert.run(
    cur.code,
    cur.numeric_code,
    cur.name,
    cur.name_zh,
    cur.symbol,
    cur.minor_unit,
    country_codes,
    cur.countries,
    has_rate,
    flag_code,
  );
  count++;
}
db.exec('COMMIT');
console.log(`✅ 已导入 ${count} 种货币到 currencies 表`);

// 验证
const cnt = db.prepare('SELECT COUNT(*) c FROM currencies').get().c;
console.log(`currencies 表总数: ${cnt}`);

const cny = db.prepare("SELECT * FROM currencies WHERE code = 'CNY'").get();
if (cny) {
  console.log('示例 CNY:', JSON.stringify(cny, null, 2));
}

const usd = db.prepare("SELECT * FROM currencies WHERE code = 'USD'").get();
if (usd) {
  console.log('示例 USD:', JSON.stringify(usd, null, 2));
}

const rateCount = db.prepare('SELECT COUNT(*) c FROM currencies WHERE has_rate = 1').get().c;
console.log(`有汇率数据的货币数: ${rateCount}`);
