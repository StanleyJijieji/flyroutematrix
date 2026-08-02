'use strict';
/*
 * 航空公司数据导入 —— OpenFlights airlines.dat
 * 数据源：data/rawdata/airlines.dat（无表头 CSV）
 * 字段：Airline ID, Name, Alias, IATA, ICAO, Callsign, Country, Active
 * 国家全名 → ISO alpha-2 代码映射（静态表 + countries 表兜底）
 * 可重复运行（先清空 airlines 表再导入）
 * 用法: node seed-airlines.js
 */

const fs = require('node:fs');
const path = require('node:path');
const { db, run } = require('./lib/db');

const DAT = path.join(__dirname, 'data', 'rawdata', 'airlines.dat');

if (!fs.existsSync(DAT)) { console.error('找不到', DAT); process.exit(1); }

// ---- 国家全名 → ISO alpha-2 映射 ----
const COUNTRY_MAP = {
  'United States': 'US', 'United Kingdom': 'GB', 'China': 'CN', 'Russia': 'RU',
  'South Korea': 'KR', 'Germany': 'DE', 'France': 'FR', 'Japan': 'JP',
  'Australia': 'AU', 'Canada': 'CA', 'India': 'IN', 'Brazil': 'BR',
  'Singapore': 'SG', 'Thailand': 'TH', 'Malaysia': 'MY', 'Indonesia': 'ID',
  'Vietnam': 'VN', 'Philippines': 'PH', 'Turkey': 'TR', 'United Arab Emirates': 'AE',
  'Qatar': 'QA', 'Saudi Arabia': 'SA', 'Netherlands': 'NL', 'Spain': 'ES',
  'Italy': 'IT', 'Switzerland': 'CH', 'Ireland': 'IE', 'Mexico': 'MX',
  'Argentina': 'AR', 'South Africa': 'ZA', 'Egypt': 'EG', 'Kenya': 'KE',
  'Nigeria': 'NG', 'Ethiopia': 'ET', 'Pakistan': 'PK', 'Bangladesh': 'BD',
  'Sri Lanka': 'LK', 'Nepal': 'NP', 'Kazakhstan': 'KZ', 'Uzbekistan': 'UZ',
  'New Zealand': 'NZ', 'Finland': 'FI', 'Sweden': 'SE', 'Norway': 'NO',
  'Denmark': 'DK', 'Poland': 'PL', 'Czech Republic': 'CZ', 'Greece': 'GR',
  'Portugal': 'PT', 'Austria': 'AT', 'Belgium': 'BE', 'Luxembourg': 'LU',
  'Hungary': 'HU', 'Romania': 'RO', 'Bulgaria': 'BG', 'Croatia': 'HR',
  'Serbia': 'RS', 'Slovenia': 'SI', 'Slovakia': 'SK', 'Lithuania': 'LT',
  'Latvia': 'LV', 'Estonia': 'EE', 'Ukraine': 'UA', 'Belarus': 'BY',
  'Moldova': 'MD', 'Georgia': 'GE', 'Armenia': 'AM', 'Azerbaijan': 'AZ',
  'Israel': 'IL', 'Lebanon': 'LB', 'Jordan': 'JO', 'Syria': 'SY',
  'Iraq': 'IQ', 'Iran': 'IR', 'Kuwait': 'KW', 'Bahrain': 'BH',
  'Oman': 'OM', 'Yemen': 'YE', 'Afghanistan': 'AF', 'Taiwan': 'TW',
  'Hong Kong': 'HK', 'Macau': 'MO', 'Mongolia': 'MN', 'Cambodia': 'KH',
  'Laos': 'LA', 'Myanmar': 'MM', 'Brunei': 'BN', 'Tibet': 'CN',
  'North Korea': 'KP', 'Colombia': 'CO', 'Peru': 'PE', 'Chile': 'CL',
  'Venezuela': 'VE', 'Ecuador': 'EC', 'Bolivia': 'BO', 'Paraguay': 'PY',
  'Uruguay': 'UY', 'Iceland': 'IS', 'Morocco': 'MA', 'Algeria': 'DZ',
  'Tunisia': 'TN', 'Libya': 'LY', 'Sudan': 'SD', 'Tanzania': 'TZ',
  'Uganda': 'UG', 'Ghana': 'GH', 'Senegal': 'SN', 'Ivory Coast': 'CI',
  'Cameroon': 'CM', 'Angola': 'AO', 'Mozambique': 'MZ', 'Zimbabwe': 'ZW',
  'Zambia': 'ZM', 'Madagascar': 'MG', 'Mauritius': 'MU', 'Seychelles': 'SC',
  'Maldives': 'MV', 'Fiji': 'FJ', 'Papua New Guinea': 'PG', 'Solomon Islands': 'SB',
  'Vanuatu': 'VU', 'Tonga': 'TO', 'Samoa': 'WS', 'Kiribati': 'KI',
  'Tuvalu': 'TV', 'Nauru': 'NR', 'Palau': 'PW', 'Marshall Islands': 'MH',
  'Micronesia': 'FM', 'Northern Cyprus': 'CY', 'Cyprus': 'CY', 'Malta': 'MT',
  'Andorra': 'AD', 'Monaco': 'MC', 'Liechtenstein': 'LI', 'San Marino': 'SM',
  'Vatican City': 'VA', 'Timor-Leste': 'TL', 'East Timor': 'TL', 'Cuba': 'CU',
  'Jamaica': 'JM', 'Haiti': 'HT', 'Dominican Republic': 'DO', 'Bahamas': 'BS',
  'Barbados': 'BB', 'Trinidad and Tobago': 'TT', 'Panama': 'PA', 'Costa Rica': 'CR',
  'Guatemala': 'GT', 'Honduras': 'HN', 'El Salvador': 'SV', 'Belize': 'BZ',
  'Nicaragua': 'NI', 'Greenland': 'GL', 'Puerto Rico': 'PR',
};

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
console.log('📂 读取 airlines.dat...');
const rows = parseDat(fs.readFileSync(DAT, 'utf8'));
console.log(`   ${rows.length} 条记录`);

// 国家名 DB 查询缓存
const countryCache = new Map();

function resolveCountryCode(countryName) {
  if (!countryName) return null;
  // 1. 静态映射
  if (COUNTRY_MAP[countryName]) return COUNTRY_MAP[countryName];
  // 2. DB 查询（带缓存）
  if (countryCache.has(countryName)) return countryCache.get(countryName);
  const row = db.prepare('SELECT code FROM countries WHERE name = ?').get(countryName);
  const code = row ? row.code : null;
  countryCache.set(countryName, code);
  return code;
}

// ---- 导入 ----
const insertStmt = db.prepare(
  `INSERT INTO airlines (id, iata, icao, name, alias, country_code, active) VALUES (?,?,?,?,?,?,?)`
);

let stats = { total: 0, skipped: 0, active: 0, withIATA: 0, dupIATA: 0, countryResolved: 0, countryNull: 0 };
const usedIATA = new Set();

db.exec('BEGIN');
try {
  // 清空旧数据
  run('DELETE FROM airlines');
  try { db.exec("UPDATE sqlite_sequence SET seq=0 WHERE name='airlines'"); } catch (_) {}

  for (const r of rows) {
    const id = parseInt(r[0]);
    // 跳过 id=-1 (Unknown) 或无效 id
    if (!id || id === -1) { stats.skipped++; continue; }

    const name = clean(r[1]) || 'Unknown';
    // alias 列存储 callsign（字段索引 5），schema 注释为 "Callsign/alias"
    const alias = clean(r[5]);
    let iata = clean(r[3]);
    const icao = clean(r[4]);
    const country = clean(r[6]);
    const active = clean(r[7]) === 'Y' ? 1 : 0;

    // IATA: "-" 视为 NULL
    if (iata === '-') iata = null;

    // IATA 去重（iata 列有 UNIQUE 约束）
    if (iata) {
      if (usedIATA.has(iata)) { iata = null; stats.dupIATA++; }
      else usedIATA.add(iata);
    }

    const countryCode = resolveCountryCode(country);
    if (countryCode) stats.countryResolved++;
    else stats.countryNull++;

    insertStmt.run(id, iata, icao, name, alias, countryCode, active);
    stats.total++;
    if (active) stats.active++;
    if (iata) stats.withIATA++;
  }

  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  console.error('❌ 导入失败:', e.message);
  console.error(e.stack);
  process.exit(1);
}

// ---- 统计输出 ----
const total = db.prepare('SELECT COUNT(*) as n FROM airlines').get();
const activeCount = db.prepare('SELECT COUNT(*) as n FROM airlines WHERE active=1').get();
const withIATA = db.prepare("SELECT COUNT(*) as n FROM airlines WHERE iata IS NOT NULL AND iata != ''").get();
const byCountry = db.prepare(
  "SELECT country_code, COUNT(*) as n FROM airlines WHERE country_code IS NOT NULL GROUP BY country_code ORDER BY n DESC LIMIT 10"
).all();

console.log('\n✅ 导入完成！');
console.log(`   总航空公司数: ${total.n}`);
console.log(`   跳过 (id=-1): ${stats.skipped}`);
console.log(`   活跃 (active=1): ${activeCount.n}`);
console.log(`   有 IATA 代码: ${withIATA.n}`);
console.log(`   重复 IATA 置空: ${stats.dupIATA}`);
console.log(`   国家解析成功: ${stats.countryResolved}`);
console.log(`   国家为空: ${stats.countryNull}`);
console.log('\n   按国家 Top 10:');
byCountry.forEach(c => console.log(`     ${c.country_code}: ${c.n}`));

// 中国航空公司示例
const cnAirlines = db.prepare(
  "SELECT id, iata, icao, name, alias, active FROM airlines WHERE country_code='CN' LIMIT 15"
).all();
if (cnAirlines.length) {
  console.log('\n   中国航空公司示例:');
  cnAirlines.forEach(a => console.log(
    `     ${a.iata || '??'} / ${a.icao || '???'} - ${a.name} | ${a.alias || '-'} [${a.active ? 'active' : 'inactive'}]`
  ));
}
