'use strict';
/*
 * 飞机制造商导入 —— 从 planes 表提取去重，补全中文名和国家
 * 用法: node seed-manufacturers.js
 */

const { db, all } = require('./lib/db');

// 制造商英文 → {中文名, 国家代码}
const MFR_INFO = {
  'Boeing': { zh: '波音', country: 'US' },
  'Airbus': { zh: '空中客车', country: 'FR' },
  'Embraer': { zh: '巴西航空工业', country: 'BR' },
  'Bombardier': { zh: '庞巴迪', country: 'CA' },
  'Canadair': { zh: '加拿大飞机', country: 'CA' },
  'ATR': { zh: 'ATR', country: 'FR' },
  'McDonnell Douglas': { zh: '麦道', country: 'US' },
  'McDonnell': { zh: '麦道', country: 'US' },
  'Douglas': { zh: '道格拉斯', country: 'US' },
  'Lockheed': { zh: '洛克希德', country: 'US' },
  'Lockheed Martin': { zh: '洛克希德·马丁', country: 'US' },
  'Convair': { zh: '康维尔', country: 'US' },
  'Fokker': { zh: '福克', country: 'NL' },
  'Saab': { zh: '萨博', country: 'SE' },
  'Avro': { zh: '阿弗罗', country: 'GB' },
  'British Aerospace': { zh: '英国宇航', country: 'GB' },
  'British Aircraft': { zh: '英国飞机公司', country: 'GB' },
  'BAC': { zh: '英国飞机公司', country: 'GB' },
  'BAe': { zh: '英国宇航', country: 'GB' },
  'De Havilland': { zh: '德哈维兰', country: 'CA' },
  'Tupolev': { zh: '图波列夫', country: 'RU' },
  'Ilyushin': { zh: '伊留申', country: 'RU' },
  'Antonov': { zh: '安东诺夫', country: 'UA' },
  'Sukhoi': { zh: '苏霍伊', country: 'RU' },
  'Yakovlev': { zh: '雅克夫列夫', country: 'RU' },
  'Dornier': { zh: '多尼尔', country: 'DE' },
  'Fairchild': { zh: '费尔柴尔德', country: 'US' },
  'Grumman': { zh: '格鲁曼', country: 'US' },
  'Gulfstream': { zh: '湾流', country: 'US' },
  'Hawker': { zh: '霍克', country: 'GB' },
  'Pilatus': { zh: '皮拉图斯', country: 'CH' },
  'Shorts': { zh: '肖特', country: 'GB' },
  'Short': { zh: '肖特', country: 'GB' },
  'Vickers': { zh: '维克斯', country: 'GB' },
  'Cessna': { zh: '塞斯纳', country: 'US' },
  'Beechcraft': { zh: '比奇', country: 'US' },
  'Beech': { zh: '比奇', country: 'US' },
  'Piper': { zh: '派珀', country: 'US' },
  'Learjet': { zh: '利尔喷气', country: 'US' },
  'Dassault': { zh: '达索', country: 'FR' },
  'CASA': { zh: '西班牙航空制造', country: 'ES' },
  'NAMC': { zh: '日本航空机制造', country: 'JP' },
  'Mitsubishi': { zh: '三菱', country: 'JP' },
  'IAI': { zh: '以色列航空工业', country: 'IL' },
  'Piaggio': { zh: '比亚乔', country: 'IT' },
  'Rockwell': { zh: '罗克韦尔', country: 'US' },
  'Aerospatiale/Alenia': { zh: '法国宇航/阿莱尼亚', country: 'FR' },
  'Aerospatiale': { zh: '法国宇航', country: 'FR' },
  'Sud Aviation': { zh: '南方航空', country: 'FR' },
  'Aero Commander': { zh: '航空指挥官', country: 'US' },
  'Royal Aircraft': { zh: '皇家飞机', country: 'GB' },
  'Curtiss-Wright': { zh: '柯蒂斯-莱特', country: 'US' },
  'Gulfstream/Rockwell': { zh: '湾流/罗克韦尔', country: 'US' },
  'COMAC': { zh: '中国商飞', country: 'CN' },
  'Harbin': { zh: '哈尔滨飞机工业', country: 'CN' },
  'Partenavia': { zh: '帕特纳维亚', country: 'IT' },
  'Concorde': { zh: '协和式', country: 'GB' },
  'Raytheon': { zh: '雷神', country: 'US' },
  'Let': { zh: '莱特', country: 'CZ' },
};

// 确保 manufacturers 表存在（无外键约束，避免数据不一致时插入失败）
db.exec(`CREATE TABLE IF NOT EXISTS manufacturers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  name_zh TEXT,
  country_code TEXT,
  logo_url TEXT,
  description TEXT
)`);

// 预加载所有国家代码
const countryCodes = new Set(all('SELECT code FROM countries').map(r => r.code));

// 从 planes 表获取所有制造商
const planes = all('SELECT DISTINCT manufacturer FROM planes WHERE manufacturer IS NOT NULL ORDER BY manufacturer');
console.log(`📂 从机型表提取 ${planes.length} 个制造商`);

let stats = { created: 0, updated: 0, skipped: 0 };

for (const { manufacturer } of planes) {
  const info = MFR_INFO[manufacturer];
  const zh = info?.zh || '';
  const country = info?.country || '';

  // 检查国家是否存在
  let validCountry = country;
  if (country && !countryCodes.has(country)) validCountry = '';

  // 检查是否已存在
  const existing = db.prepare('SELECT id FROM manufacturers WHERE name = ?').get(manufacturer);

  if (existing) {
    // 更新中文名和国家（不覆盖已设置的值）
    db.prepare("UPDATE manufacturers SET name_zh = COALESCE(NULLIF(name_zh, ''), ?), country_code = COALESCE(NULLIF(country_code, ''), ?) WHERE id = ?")
      .run(zh, validCountry, existing.id);
    stats.updated++;
  } else {
    db.prepare('INSERT INTO manufacturers (name, name_zh, country_code) VALUES (?, ?, ?)')
      .run(manufacturer, zh, validCountry);
    stats.created++;
  }
}

const total = db.prepare('SELECT COUNT(*) as n FROM manufacturers').get();
const withZh = db.prepare("SELECT COUNT(*) as n FROM manufacturers WHERE name_zh IS NOT NULL AND name_zh != ''").get();
const withCountry = db.prepare("SELECT COUNT(*) as n FROM manufacturers WHERE country_code IS NOT NULL AND country_code != ''").get();

console.log('\n✅ 导入完成！');
console.log(`   总制造商数: ${total.n}`);
console.log(`   有中文名: ${withZh.n}`);
console.log(`   有国家: ${withCountry.n}`);
console.log(`   新增: ${stats.created}, 更新: ${stats.updated}`);

// 输出列表
const list = db.prepare('SELECT name, name_zh, country_code FROM manufacturers ORDER BY name').all();
console.log('\n=== 制造商列表 ===');
list.forEach(m => console.log(`  ${m.name} | ${m.name_zh || '?'} | ${m.country_code || '?'}`));
