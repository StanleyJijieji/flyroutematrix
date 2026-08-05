'use strict';
/*
 * 种子脚本：读取 timezone 导入 timezones 表
 * 用法：node --experimental-sqlite seed-timezones.js  (Node >= 22.5.0，node:sqlite)
 */
const fs = require('node:fs');
const path = require('node:path');
const { db } = require('./lib/db');

const RAW_PATH = path.join(__dirname, 'data', 'rawdata', 'countries-states-cities-database', 'timezone');

// 国家名中文映射
const COUNTRY_ZH = {
  'United States': '美国', 'United States Minor Outlying Islands': '美属小离岛',
  'China': '中国', 'Japan': '日本', 'South Korea': '韩国', 'India': '印度',
  'United Kingdom': '英国', 'France': '法国', 'Germany': '德国', 'Russia': '俄罗斯',
  'Australia': '澳大利亚', 'Canada': '加拿大', 'Brazil': '巴西', 'Mexico': '墨西哥',
  'Indonesia': '印尼', 'Philippines': '菲律宾', 'Vietnam': '越南', 'Thailand': '泰国',
  'Malaysia': '马来西亚', 'Singapore': '新加坡', 'New Zealand': '新西兰',
  'Turkey': '土耳其', 'Iran': '伊朗', 'Saudi Arabia': '沙特阿拉伯', 'Egypt': '埃及',
  'South Africa': '南非', 'Nigeria': '尼日利亚', 'Kenya': '肯尼亚', 'Argentina': '阿根廷',
  'Chile': '智利', 'Colombia': '哥伦比亚', 'Peru': '秘鲁', 'Pakistan': '巴基斯坦',
  'Bangladesh': '孟加拉国', 'Kazakhstan': '哈萨克斯坦', 'Uzbekistan': '乌兹别克斯坦',
  'American Samoa': '美属萨摩亚', 'Cook Islands': '库克群岛', 'French Polynesia': '法属波利尼西亚',
  'Niue': '纽埃', 'Kiribati': '基里巴斯', 'Fiji': '斐济', 'Pitcairn': '皮特凯恩群岛',
  'Tuvalu': '图瓦卢', 'Nauru': '瑙鲁', 'Tonga': '汤加', 'Samoa': '萨摩亚',
  'Wallis and Futuna': '瓦利斯和富图纳', 'Norfolk Island': '诺福克岛',
  'Antarctica': '南极洲', 'Iceland': '冰岛', 'Greenland': '格陵兰',
  'Portugal': '葡萄牙', 'Spain': '西班牙', 'Ireland': '爱尔兰', 'Poland': '波兰',
  'Ukraine': '乌克兰', 'Belarus': '白俄罗斯', 'Finland': '芬兰', 'Greece': '希腊',
  'Romania': '罗马尼亚', 'Bulgaria': '保加利亚', 'Denmark': '丹麦', 'Norway': '挪威',
  'Sweden': '瑞典', 'Netherlands': '荷兰', 'Belgium': '比利时', 'Austria': '奥地利',
  'Switzerland': '瑞士', 'Czech Republic': '捷克', 'Slovakia': '斯洛伐克', 'Hungary': '匈牙利',
  'Slovenia': '斯洛文尼亚', 'Croatia': '克罗地亚', 'Serbia': '塞尔维亚', 'Estonia': '爱沙尼亚',
  'Latvia': '拉脱维亚', 'Lithuania': '立陶宛', 'Israel': '以色列', 'Lebanon': '黎巴嫩',
  'Jordan': '约旦', 'Syria': '叙利亚', 'Iraq': '伊拉克', 'Afghanistan': '阿富汗',
  'Nepal': '尼泊尔', 'Sri Lanka': '斯里兰卡', 'Myanmar': '缅甸', 'Cambodia': '柬埔寨',
  'Laos': '老挝', 'Brunei': '文莱', 'Timor-Leste': '东帝汶', 'Mongolia': '蒙古',
  'North Korea': '朝鲜', 'Taiwan': '中国台湾', 'Hong Kong': '中国香港', 'Macau': '中国澳门',
  'Algeria': '阿尔及利亚', 'Tunisia': '突尼斯', 'Libya': '利比亚', 'Morocco': '摩洛哥',
  'Mauritania': '毛里塔尼亚', 'Senegal': '塞内加尔', 'Mali': '马里', 'Ghana': '加纳',
  'Ethiopia': '埃塞俄比亚', 'Eritrea': '厄立特里亚', 'Djibouti': '吉布提', 'Somalia': '索马里',
  'Tanzania': '坦桑尼亚', 'Uganda': '乌干达', 'Rwanda': '卢旺达', 'Burundi': '布隆迪',
  'Angola': '安哥拉', 'Mozambique': '莫桑比克', 'Zambia': '赞比亚', 'Zimbabwe': '津巴布韦',
  'Botswana': '博茨瓦纳', 'Malawi': '马拉维', 'Madagascar': '马达加斯加', 'Mauritius': '毛里求斯',
  'Seychelles': '塞舌尔', 'Sudan': '苏丹', 'South Sudan': '南苏丹', 'Chad': '乍得',
  'Cameroon': '喀麦隆', 'Central African Republic': '中非共和国', 'Gabon': '加蓬',
  'Congo': '刚果', 'Equatorial Guinea': '赤道几内亚', 'Sao Tome and Principe': '圣多美和普林西比',
  'Bhutan': '不丹', 'Yemen': '也门', 'Oman': '阿曼', 'Qatar': '卡塔尔',
  'United Arab Emirates': '阿联酋', 'Bahrain': '巴林', 'Kuwait': '科威特',
  'Cuba': '古巴', 'Dominican Republic': '多米尼加', 'Haiti': '海地', 'Jamaica': '牙买加',
  'Bahamas': '巴哈马', 'Barbados': '巴巴多斯', 'Trinidad and Tobago': '特立尼达和多巴哥',
  'Puerto Rico': '波多黎各', 'Guadeloupe': '瓜德罗普', 'Martinique': '马提尼克',
  'Bolivia': '玻利维亚', 'Paraguay': '巴拉圭', 'Uruguay': '乌拉圭', 'Venezuela': '委内瑞拉',
  'Ecuador': '厄瓜多尔', 'Guyana': '圭亚那', 'Suriname': '苏里南', 'Falkland Islands': '福克兰群岛',
  'Aruba': '阿鲁巴', 'Curaçao': '库拉索', 'Sint Maarten': '圣马丁',
  'Saint Helena': '圣赫勒拿', 'Montserrat': '蒙特塞拉特', 'Bermuda': '百慕大',
  'Cayman Islands': '开曼群岛', 'Turks and Caicos Islands': '特克斯和凯科斯群岛',
  'British Virgin Islands': '英属维尔京群岛', 'Anguilla': '安圭拉', 'Saint Kitts and Nevis': '圣基茨和尼维斯',
  'Saint Lucia': '圣卢西亚', 'Saint Vincent and the Grenadines': '圣文森特和格林纳丁斯',
  'Dominica': '多米尼克', 'Grenada': '格林纳达', 'Antigua and Barbuda': '安提瓜和巴布达',
  'Palau': '帕劳', 'Micronesia': '密克罗尼西亚', 'Marshall Islands': '马绍尔群岛',
  'Solomon Islands': '所罗门群岛', 'Vanuatu': '瓦努阿图', 'New Caledonia': '新喀里多尼亚',
};

// 解析原始数据（前2行为空行+表头，跳过）
const raw = fs.readFileSync(RAW_PATH, 'utf8');
const lines = raw.split(/\r\n|\r|\n/);

const tzs = [];
for (let i = 2; i < lines.length; i++) {
  const line = lines[i];
  if (!line.trim()) continue;
  const cols = line.split('\t');
  if (cols.length < 3) continue;
  const utc_offset = cols[0].trim();
  const tz_name = cols[1].trim();
  const country = cols[2].trim();
  const major_cities = (cols[3] || '').trim();
  if (!tz_name) continue;
  const name_zh = COUNTRY_ZH[country] || '';
  tzs.push({ utc_offset, tz_name, country, major_cities, name_zh });
}

if (tzs.length === 0) {
  console.warn('⚠️  未解析到任何时区数据，请检查数据文件是否存在:', RAW_PATH);
  process.exit(0);
}

// 清空旧数据后重新导入（自增 PK，需先删除）
db.exec('DELETE FROM timezones');

// 写入数据库
const insert = db.prepare(
  'INSERT INTO timezones (utc_offset, tz_name, country, major_cities, name_zh) VALUES (?, ?, ?, ?, ?)',
);

db.exec('BEGIN');
for (const r of tzs) {
  insert.run(r.utc_offset, r.tz_name, r.country, r.major_cities, r.name_zh);
}
db.exec('COMMIT');
console.log(`✅ 已导入 ${tzs.length} 条时区到 timezones 表`);

// 验证
const cnt = db.prepare('SELECT COUNT(*) c FROM timezones').get().c;
console.log(`timezones 表总数: ${cnt}`);
const sample = db.prepare("SELECT * FROM timezones WHERE tz_name = 'Asia/Shanghai'").get();
if (sample) {
  console.log('示例 Asia/Shanghai:', JSON.stringify(sample, null, 2));
} else {
  // 输出前5条作为验证
  const top5 = db.prepare('SELECT * FROM timezones LIMIT 5').all();
  console.log('前5条:', JSON.stringify(top5, null, 2));
}
