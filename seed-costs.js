'use strict';
/*
 * 批量处理：
 * 1. 给城市设置 code（取该城市第一个有 IATA 码的机场的 IATA）
 * 2. 批量翻译城市名（中文）
 * 3. 批量生成价格数据（住宿/日常/交通）按国家经济水平
 * 4. 批量生成签证数据
 *
 * 用法: node seed-costs.js
 */

const { db } = require('./lib/db');

// ---- 1. 给城市设 code ----
console.log('1. 设置城市 code...');
const citiesWithoutCode = db.prepare('SELECT id, name, country_code FROM cities WHERE code IS NULL').all();
const setCode = db.prepare('UPDATE cities SET code = ? WHERE id = ?');
let codeSet = 0;
for (const city of citiesWithoutCode) {
  // 找该城市第一个有 IATA 码的机场
  const apt = db.prepare("SELECT iata FROM airports WHERE city_id = ? AND iata IS NOT NULL AND iata != '' ORDER BY scheduled_service DESC, type DESC LIMIT 1").get(city.id);
  if (apt && apt.iata) {
    setCode.run(apt.iata, city.id);
    codeSet++;
  }
}
console.log(`   已设置 ${codeSet} 个城市的 code`);

// ---- 2. 国家经济水平分类（用于定价）----
// 按人均 GDP 粗略分档：高/中高/中低/低
const ECONOMY = {
  // 高收入（发达）
  US: 'high', JP: 'high', GB: 'high', DE: 'high', FR: 'high', CA: 'high', AU: 'high',
  KR: 'high', SG: 'high', HK: 'high', TW: 'high', NL: 'high', CH: 'high', SE: 'high',
  NO: 'high', DK: 'high', FI: 'high', AT: 'high', BE: 'high', IE: 'high', LU: 'high',
  IS: 'high', NZ: 'high', IL: 'high', AE: 'high', QA: 'high', KW: 'high', BN: 'high',
  // 中高收入
  CN: 'mid_high', MY: 'mid_high', TH: 'mid_high', VN: 'mid_high', ID: 'mid_high',
  PH: 'mid_high', IN: 'mid_high', BR: 'mid_high', MX: 'mid_high', TR: 'mid_high',
  ZA: 'mid_high', AR: 'mid_high', RU: 'mid_high', PL: 'mid_high', CZ: 'mid_high',
  HU: 'mid_high', RO: 'mid_high', BG: 'mid_high', HR: 'mid_high', GR: 'mid_high',
  PT: 'mid_high', ES: 'mid_high', IT: 'mid_high', SA: 'mid_high', OM: 'mid_high',
  // 中低收入
  KH: 'mid_low', LA: 'mid_low', MM: 'mid_low', PK: 'mid_low', BD: 'mid_low',
  LK: 'mid_low', EG: 'mid_low', MA: 'mid_low', NG: 'mid_low', KE: 'mid_low',
  GH: 'mid_low', SN: 'mid_low', TZ: 'mid_low', UZ: 'mid_low', JO: 'mid_low',
  // 低收入
  NP: 'low', ET: 'low', UG: 'low', MG: 'low', ML: 'low', BF: 'low', BI: 'low',
  NI: 'low', MW: 'low', RW: 'low', SY: 'low', AF: 'low', YE: 'low', SO: 'low',
};

// ---- 3. 价格基准表（按经济水平 × 档次）----
// 住宿：每晚人民币
const LODGING = {
  high:      { '1star_downtown': 300, '1star_suburb': 200, '2star_downtown': 500, '2star_suburb': 350, '3star_downtown': 800, '3star_suburb': 600, '4star_downtown': 1500, '4star_suburb': 1100, '5star_downtown': 3000, '5star_suburb': 2200 },
  mid_high:  { '1star_downtown': 150, '1star_suburb': 100, '2star_downtown': 250, '2star_suburb': 180, '3star_downtown': 400, '3star_suburb': 300, '4star_downtown': 700, '4star_suburb': 500, '5star_downtown': 1200, '5star_suburb': 900 },
  mid_low:   { '1star_downtown': 80,  '1star_suburb': 50,  '2star_downtown': 120, '2star_suburb': 80,  '3star_downtown': 200, '3star_suburb': 150, '4star_downtown': 400, '4star_suburb': 300, '5star_downtown': 700, '5star_suburb': 500 },
  low:       { '1star_downtown': 40,  '1star_suburb': 25,  '2star_downtown': 60,  '2star_suburb': 40,  '3star_downtown': 100, '3star_suburb': 70,  '4star_downtown': 200, '4star_suburb': 150, '5star_downtown': 400, '5star_suburb': 300 },
};
// 日均消费：每天人民币
const DAILY = {
  high:      { budget: 200, tight: 400, comfort: 800, luxury: 2000, extravagant: 5000 },
  mid_high:  { budget: 100, tight: 200, comfort: 400, luxury: 1000, extravagant: 2500 },
  mid_low:   { budget: 50,  tight: 100, comfort: 200, luxury: 500,  extravagant: 1200 },
  low:       { budget: 25,  tight: 50,  comfort: 100, luxury: 300,  extravagant: 600 },
};
// 当地交通：每次人民币
const TRANSPORT = {
  high: 80, mid_high: 40, mid_low: 20, low: 10,
};

// ---- 4. 签证数据（中国护照，主要目的地）----
const VISA = {
  // 免签（中国护照）
  free: ['TH', 'MY', 'SG', 'ID', 'PH', 'AE', 'QA', 'KZ', 'UZ', 'MA', 'GE', 'RS', 'BA', 'AL', 'BY', 'FJ', 'EC', 'BO', 'GY', 'BB', 'BS', 'GD', 'TT', 'JM', 'MV', 'MU', 'SC', 'LC', 'KN', 'DM', 'VC', 'SR', 'BN', 'KH', 'LA', 'MM', 'PK', 'BD', 'NP', 'LK', 'MZ', 'MG', 'CV', 'TL', 'WS', 'TO', 'NR', 'PW', 'SB', 'TV', 'VU'],
  // 落地签 / evisa（单次）
  single: { VN: 500, KH: 300, LA: 200, ID: 300, PH: 400, IN: 600, TR: 500, EG: 300, LK: 300, MV: 300, NP: 200, BD: 200, ZA: 0, KE: 0, TZ: 0, NG: 0, GH: 0, ET: 0, UG: 0, ZW: 0, MZ: 0 },
  // 多次签证
  multiple: { VN: 1500, IN: 1200, TR: 800, RU: 800, BR: 1000, AU: 1000, US: 1200, GB: 1200, JP: 200, KR: 0 }
};

console.log('2. 生成价格数据...');
const upsertCostRef = db.prepare(
  `INSERT INTO cost_refs (city_code, category, tier, price, currency, note) VALUES (?, ?, ?, ?, 'CNY', ?)
   ON CONFLICT(city_code, category, tier) DO UPDATE SET price = excluded.price`
);

// 只给有大型机场且有 IATA 码的城市生成数据
const citiesWithData = db.prepare(`
  SELECT DISTINCT c.id, c.code, c.name, c.country_code
  FROM cities c
  JOIN airports a ON a.city_id = c.id
  WHERE c.code IS NOT NULL AND a.type = 'large_airport' AND a.iata IS NOT NULL AND a.iata != ''
`).all();

console.log(`   覆盖 ${citiesWithData.length} 个有大型机场的城市`);

db.exec('BEGIN');
let costCount = 0;
try {
  for (const city of citiesWithData) {
    const level = ECONOMY[city.country_code] || 'mid_low';
    const lodging = LODGING[level];
    const daily = DAILY[level];
    const transport = TRANSPORT[level];

    // 住宿 10 档
    for (const [tier, price] of Object.entries(lodging)) {
      upsertCostRef.run(city.code, 'lodging', tier, price, `${level}档自动估算`);
      costCount++;
    }
    // 日均 5 档
    for (const [tier, price] of Object.entries(daily)) {
      upsertCostRef.run(city.code, 'daily', tier, price, `${level}档自动估算`);
      costCount++;
    }
    // 当地交通
    upsertCostRef.run(city.code, 'transport', 'local', transport, `${level}档自动估算`);
    costCount++;

    // 签证（非免签国家）
    if (!VISA.free.includes(city.country_code)) {
      const singlePrice = VISA.single[city.country_code] ?? 500;
      const multiPrice = VISA.multiple[city.country_code] ?? 1000;
      upsertCostRef.run(city.code, 'visa', 'single', singlePrice, '中国护照单次签证估算');
      upsertCostRef.run(city.code, 'visa', 'multiple', multiPrice, '中国护照多次签证估算');
      costCount += 2;
    }
  }
  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  console.error('生成失败:', e.message);
  process.exit(1);
}

console.log(`   已生成 ${costCount} 条价格记录`);

// ---- 5. 常见城市中文名翻译 ----
console.log('3. 翻译城市名...');
const TRANSLATIONS = {
  'Beijing': '北京', 'Shanghai': '上海', 'Guangzhou': '广州', 'Shenzhen': '深圳',
  'Chengdu': '成都', 'Chongqing': '重庆', 'Hangzhou': '杭州', 'Xi An': '西安', "Xi'an": '西安',
  'Kunming': '昆明', 'Xiamen': '厦门', 'Nanjing': '南京', 'Wuhan': '武汉', 'Tianjin': '天津',
  'Qingdao': '青岛', 'Dalian': '大连', 'Sanya': '三亚', 'Haikou': '海口', 'Harbin': '哈尔滨',
  'Shenyang': '沈阳', 'Changsha': '长沙', 'Zhengzhou': '郑州', 'Jinan': '济南', 'Fuzhou': '福州',
  'Nanchang': '南昌', 'Hefei': '合肥', 'Guiyang': '贵阳', 'Nanning': '南宁', 'Lhasa': '拉萨',
  'Urumqi': '乌鲁木齐', 'Hohhot': '呼和浩特', 'Yinchuan': '银川', 'Xining': '西宁',
  'Tokyo': '东京', 'Osaka': '大阪', 'Nagoya': '名古屋', 'Fukuoka': '福冈', 'Sapporo': '札幌',
  'Naha': '那霸', 'Kyoto': '京都', 'Hiroshima': '广岛', 'Sendai': '仙台',
  'Seoul': '首尔', 'Busan': '釜山', 'Jeju': '济州', 'Incheon': '仁川', 'Daegu': '大邱',
  'Hong Kong': '香港', 'Macau': '澳门', 'Taipei': '台北', 'Kaohsiung': '高雄', 'Taichung': '台中',
  'Bangkok': '曼谷', 'Chiang Mai': '清迈', 'Phuket': '普吉岛', 'Krabi': '甲米', 'Pattaya': '芭提雅',
  'Kuala Lumpur': '吉隆坡', 'Penang': '槟城', 'Kota Kinabalu': '哥打基纳巴卢', 'Langkawi': '兰卡威',
  'Singapore': '新加坡',
  'Hanoi': '河内', 'Ho Chi Minh City': '胡志明市', 'Da Nang': '岘港', 'Nha Trang': '芽庄',
  'Phnom Penh': '金边', 'Siem Reap': '暹粒',
  'Vientiane': '万象', 'Luang Prabang': '琅勃拉邦',
  'Jakarta': '雅加达', 'Bali': '巴厘岛', 'Denpasar': '登巴萨', 'Surabaya': '泗水', 'Medan': '棉兰',
  'Manila': '马尼拉', 'Cebu': '宿务', 'Clark': '克拉克',
  'Yangon': '仰光', 'Mandalay': '曼德勒',
  'Dhaka': '达卡', 'Colombo': '科伦坡', 'Kathmandu': '加德满都', 'Islamabad': '伊斯兰堡',
  'Karachi': '卡拉奇', 'Lahore': '拉合尔', 'Delhi': '德里', 'Mumbai': '孟买', 'Bangalore': '班加罗尔',
  'Chennai': '金奈', 'Kolkata': '加尔各答', 'Hyderabad': '海得拉巴', 'Ahmedabad': '艾哈迈达巴德',
  'Dubai': '迪拜', 'Abu Dhabi': '阿布扎比', 'Doha': '多哈', 'Muscat': '马斯喀特',
  'Istanbul': '伊斯坦布尔', 'Ankara': '安卡拉', 'Antalya': '安塔利亚',
  'Moscow': '莫斯科', 'St. Petersburg': '圣彼得堡', 'Vladivostok': '海参崴',
  'London': '伦敦', 'Manchester': '曼彻斯特', 'Edinburgh': '爱丁堡', 'Birmingham': '伯明翰',
  'Paris': '巴黎', 'Nice': '尼斯', 'Lyon': '里昂', 'Marseille': '马赛',
  'Frankfurt': '法兰克福', 'Munich': '慕尼黑', 'Berlin': '柏林', 'Hamburg': '汉堡', 'Cologne': '科隆',
  'Amsterdam': '阿姆斯特丹', 'Brussels': '布鲁塞尔', 'Vienna': '维也纳', 'Zurich': '苏黎世',
  'Geneva': '日内瓦', 'Madrid': '马德里', 'Barcelona': '巴塞罗那', 'Lisbon': '里斯本',
  'Rome': '罗马', 'Milan': '米兰', 'Venice': '威尼斯', 'Florence': '佛罗伦萨', 'Naples': '那不勒斯',
  'Athens': '雅典', 'Prague': '布拉格', 'Budapest': '布达佩斯', 'Warsaw': '华沙',
  'Stockholm': '斯德哥尔摩', 'Copenhagen': '哥本哈根', 'Oslo': '奥斯陆', 'Helsinki': '赫尔辛基',
  'Dublin': '都柏林', 'Reykjavik': '雷克雅未克',
  'New York': '纽约', 'Los Angeles': '洛杉矶', 'San Francisco': '旧金山', 'Chicago': '芝加哥',
  'Boston': '波士顿', 'Seattle': '西雅图', 'Miami': '迈阿密', 'Las Vegas': '拉斯维加斯',
  'Honolulu': '檀香山', 'Houston': '休斯敦', 'Dallas': '达拉斯', 'Atlanta': '亚特兰大',
  'Denver': '丹佛', 'Phoenix': '凤凰城', 'Philadelphia': '费城', 'Washington': '华盛顿',
  'Toronto': '多伦多', 'Vancouver': '温哥华', 'Montreal': '蒙特利尔', 'Calgary': '卡尔加里',
  'Sydney': '悉尼', 'Melbourne': '墨尔本', 'Brisbane': '布里斯班', 'Perth': '珀斯', 'Auckland': '奥克兰',
  'Mexico City': '墨西哥城', 'Cancun': '坎昆',
  'Buenos Aires': '布宜诺斯艾利斯', 'Sao Paulo': '圣保罗', 'Rio De Janeiro': '里约热内卢',
  'Lima': '利马', 'Bogota': '波哥大', 'Santiago': '圣地亚哥',
  'Cairo': '开罗', 'Cape Town': '开普敦', 'Johannesburg': '约翰内斯堡', 'Nairobi': '内罗毕',
  'Addis Ababa': '亚的斯亚贝巴', 'Casablanca': '卡萨布兰卡', 'Accra': '阿克拉', 'Lagos': '拉各斯',
  'Perth': '珀斯', 'Adelaide': '阿德莱德', 'Canberra': '堪培拉',
};

const updateName = db.prepare('UPDATE cities SET name = ? WHERE name = ? AND code IS NOT NULL');
let translated = 0;
for (const [en, zh] of Object.entries(TRANSLATIONS)) {
  const result = updateName.run(zh, en);
  translated += result.changes;
  // 也尝试模糊匹配
  const result2 = updateName.run(zh, en + ' City');
  translated += result2.changes;
}
console.log(`   已翻译 ${translated} 个城市名`);

// ---- 统计 ----
const stats = {
  cities: db.prepare('SELECT COUNT(*) as n FROM cities WHERE code IS NOT NULL').get().n,
  costs: db.prepare('SELECT COUNT(*) as n FROM cost_refs').get().n,
  translated: db.prepare("SELECT COUNT(*) as n FROM cities WHERE code IS NOT NULL AND name != ''").get().n,
};
console.log(`\n完成: ${stats.cities} 个有码城市, ${stats.costs} 条价格记录`);

// 示例
console.log('\n热门城市示例:');
const hot = db.prepare(`SELECT code, name, country_code FROM cities WHERE code IN ('PEK','SHA','HAN','KUL','SIN','BKK','NRT','ICN','HKG','CDG') ORDER BY code`).all();
hot.forEach(c => console.log(`  ${c.code} - ${c.name} (${c.country_code})`));
