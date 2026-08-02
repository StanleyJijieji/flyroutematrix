'use strict';
/*
 * 机型中文名 + 制造商中文名导入
 * 读取 planes 表，根据制造商映射翻译 manufacturer_zh 和 name_zh
 * 用法: node seed-planes-zh.js
 */

const { db, all, run } = require('./lib/db');

// 制造商英文 → 中文映射
// 支持多词制造商（按名称前缀匹配）
const MANUFACTURER_PATTERNS = [
  // 多词制造商优先匹配
  ['McDonnell Douglas', '麦道'],
  ['British Aerospace', '英国宇航'],
  ['Lockheed Martin', '洛克希德·马丁'],
  ['De Havilland', '德哈维兰'],
  ['Sud Aviation', '南方航空'],
  ['Aerospatiale/Alenia', '法国宇航/阿莱尼亚'],
  ['Aerospatiale', '法国宇航'],
  ['Gulfstream/Rockwell', '湾流/罗克韦尔'],
  ['Aero Commander', '航空指挥官'],
  ['British Aircraft', '英国飞机公司'],
  ['Royal Aircraft', '皇家飞机'],
  ['Curtiss-Wright', '柯蒂斯-莱特'],
  // 单词制造商
  ['Boeing', '波音'],
  ['Airbus', '空中客车'],
  ['Embraer', '巴西航空工业'],
  ['Bombardier', '庞巴迪'],
  ['Canadair', '加拿大飞机'],
  ['ATR', 'ATR'],
  ['McDonnell', '麦道'],
  ['Douglas', '道格拉斯'],
  ['Lockheed', '洛克希德'],
  ['Convair', '康维尔'],
  ['Fokker', '福克'],
  ['Saab', '萨博'],
  ['Avro', '阿弗罗'],
  ['Tupolev', '图波列夫'],
  ['Ilyushin', '伊留申'],
  ['Antonov', '安东诺夫'],
  ['Sukhoi', '苏霍伊'],
  ['Yakovlev', '雅克夫列夫'],
  ['Dornier', '多尼尔'],
  ['Fairchild', '费尔柴尔德'],
  ['Grumman', '格鲁曼'],
  ['Gulfstream', '湾流'],
  ['Hawker', '霍克'],
  ['Pilatus', '皮拉图斯'],
  ['Raytheon', '雷神'],
  ['Shorts', '肖特'],
  ['Short', '肖特'],
  ['Vickers', '维克斯'],
  ['Cessna', '塞斯纳'],
  ['Beechcraft', '比奇'],
  ['Beech', '比奇'],
  ['Piper', '派珀'],
  ['Learjet', '利尔喷气'],
  ['Dassault', '达索'],
  ['BAC', '英国飞机公司'],
  ['BAe', '英国宇航'],
  ['CASA', '西班牙航空制造'],
  ['NAMC', '日本航空机制造'],
  ['Mitsubishi', '三菱'],
  ['IAI', '以色列航空工业'],
  ['Piaggio', '比亚乔'],
  ['Rockwell', '罗克韦尔'],
  ['Sikorsky', '西科斯基'],
  ['Bell', '贝尔'],
  ['Agusta', '阿古斯塔'],
  ['Eurocopter', '欧洲直升机'],
  ['Aero', '航空'],
  ['Let', '莱特'],
  ['Yak', '雅克夫列夫'],
  ['Il', '伊留申'],
  ['Tu', '图波列夫'],
  ['Su', '苏霍伊'],
];

function findManufacturer(name) {
  if (!name) return null;
  for (const [en, zh] of MANUFACTURER_PATTERNS) {
    if (name.startsWith(en + ' ') || name === en) {
      return { en, zh };
    }
  }
  return null;
}

// 生成中文机型名：替换制造商前缀为中文
function translateName(name, mfrEn, mfrZh) {
  if (!name) return null;
  if (name.startsWith(mfrEn + ' ')) {
    return mfrZh + ' ' + name.slice(mfrEn.length + 1);
  }
  if (name === mfrEn) {
    return mfrZh;
  }
  return mfrZh + ' ' + name;
}

let stats = { total: 0, translated: 0, noMatch: 0 };

const planes = all('SELECT id, name, manufacturer, name_zh, manufacturer_zh FROM planes');
stats.total = planes.length;

console.log(`📂 读取 ${planes.length} 条机型记录`);

db.exec('BEGIN');
try {
  const updateStmt = db.prepare('UPDATE planes SET manufacturer = ?, manufacturer_zh = ?, name_zh = ? WHERE id = ?');

  for (const plane of planes) {
    const match = findManufacturer(plane.name);
    if (!match) {
      stats.noMatch++;
      continue;
    }

    const { en: mfrEn, zh: mfrZh } = match;
    const nameZh = translateName(plane.name, mfrEn, mfrZh);

    // 只更新空的 name_zh
    const finalNameZh = plane.name_zh || nameZh;
    updateStmt.run(mfrEn, mfrZh, finalNameZh, plane.id);
    stats.translated++;
  }

  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  console.error('❌ 更新失败:', e.message);
  process.exit(1);
}

// 统计输出
const totalPlanes = db.prepare('SELECT COUNT(*) as n FROM planes').get();
const withZh = db.prepare("SELECT COUNT(*) as n FROM planes WHERE name_zh IS NOT NULL AND name_zh != ''").get();
const withMfrZh = db.prepare("SELECT COUNT(*) as n FROM planes WHERE manufacturer_zh IS NOT NULL AND manufacturer_zh != ''").get();

console.log('\n✅ 导入完成！');
console.log(`   总机型数: ${totalPlanes.n}`);
console.log(`   有中文名: ${withZh.n}`);
console.log(`   有制造商中文名: ${withMfrZh.n}`);
console.log(`   本次翻译: ${stats.translated}`);
console.log(`   未匹配: ${stats.noMatch}`);

// 输出制造商汇总
const mfrStats = db.prepare(
  "SELECT manufacturer, manufacturer_zh, COUNT(*) as n FROM planes WHERE manufacturer IS NOT NULL GROUP BY manufacturer ORDER BY n DESC LIMIT 15"
).all();
console.log('\n   制造商 Top 15:');
mfrStats.forEach(m => console.log(`     ${m.manufacturer} (${m.manufacturer_zh || '?'}): ${m.n}`));

// 输出部分示例
const samples = db.prepare(
  "SELECT name, name_zh, manufacturer, manufacturer_zh FROM planes LIMIT 15"
).all();
console.log('\n   示例:');
samples.forEach(p => console.log(`     ${p.name} → ${p.name_zh || '?'} [${p.manufacturer} / ${p.manufacturer_zh || '?'}]`));
