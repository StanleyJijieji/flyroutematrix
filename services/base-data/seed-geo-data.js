'use strict';
/*
 * 导入 countries-states-cities-database 的 4 个 CSV 文件
 * - regions.csv → world_regions (7 大区/洲)
 * - subregions.csv → world_subregions (23 二级区域)
 * - countries.csv → countries (只补充缺失的)
 * - states.csv → regions (省级行政区)
 *
 * 用法: node --experimental-sqlite seed-geo-data.js
 */
const fs = require('node:fs');
const path = require('node:path');

// 先初始化数据库（执行 schema + migrations）
const { db } = require('./lib/db');

const DATA_DIR = path.join(__dirname, 'data', 'rawdata', 'countries-states-cities-database');

/* ---- 简易 CSV 解析器（支持引号包裹） ---- */
function parseCSV(content) {
  const lines = [];
  let cur = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    if (inQuotes) {
      if (ch === '"') {
        if (content[i + 1] === '"') { field += '"'; i++; }
        else { inQuotes = false; }
      } else { field += ch; }
    } else {
      if (ch === '"') { inQuotes = true; }
      else if (ch === ',') { cur.push(field); field = ''; }
      else if (ch === '\n') { cur.push(field); lines.push(cur); cur = []; field = ''; }
      else if (ch === '\r') { /* skip */ }
      else { field += ch; }
    }
  }
  if (field || cur.length) { cur.push(field); lines.push(cur); }
  return lines;
}

function readCSV(filename) {
  const content = fs.readFileSync(path.join(DATA_DIR, filename), 'utf8');
  const rows = parseCSV(content);
  const headers = rows[0];
  return rows.slice(1).filter(r => r.length === headers.length).map(r => {
    const obj = {};
    headers.forEach((h, i) => { obj[h] = r[i]; });
    return obj;
  });
}

/* ---- 中文翻译表 ---- */

// 7 大区
const REGION_ZH = {
  'Africa': '非洲',
  'Americas': '美洲',
  'Asia': '亚洲',
  'Europe': '欧洲',
  'Oceania': '大洋洲',
  'Polar': '极地',
  'Antarctica': '南极洲',
};

// 23 二级区域
const SUBREGION_ZH = {
  'Australia and New Zealand': '澳大利亚和新西兰',
  'Caribbean': '加勒比',
  'Central America': '中美洲',
  'Central Asia': '中亚',
  'Eastern Africa': '东非',
  'Eastern Asia': '东亚',
  'Eastern Europe': '东欧',
  'Melanesia': '美拉尼西亚',
  'Micronesia': '密克罗尼西亚',
  'Middle Africa': '中非',
  'Northern Africa': '北非',
  'Northern America': '北美',
  'Northern Europe': '北欧',
  'Polynesia': '波利尼西亚',
  'South America': '南美洲',
  'South-Eastern Asia': '东南亚',
  'Southern Africa': '南部非洲',
  'Southern Asia': '南亚',
  'Southern Europe': '南欧',
  'Western Africa': '西非',
  'Western Asia': '西亚',
  'Western Europe': '西欧',
};

// 250 国家与地区中文名
const COUNTRY_ZH = {
  'Afghanistan':'阿富汗','Aland Islands':'奥兰群岛','Albania':'阿尔巴尼亚','Algeria':'阿尔及利亚',
  'American Samoa':'美属萨摩亚','Andorra':'安道尔','Angola':'安哥拉','Anguilla':'安圭拉',
  'Antarctica':'南极洲','Antigua and Barbuda':'安提瓜和巴布达','Argentina':'阿根廷','Armenia':'亚美尼亚',
  'Aruba':'阿鲁巴','Australia':'澳大利亚','Austria':'奥地利','Azerbaijan':'阿塞拜疆',
  'Bahamas':'巴哈马','Bahrain':'巴林','Bangladesh':'孟加拉国','Barbados':'巴巴多斯',
  'Belarus':'白俄罗斯','Belgium':'比利时','Belize':'伯利兹','Benin':'贝宁',
  'Bermuda':'百慕大','Bhutan':'不丹','Bolivia':'玻利维亚','Bosnia and Herzegovina':'波黑',
  'Botswana':'博茨瓦纳','Bouvet Island':'布韦岛','Brazil':'巴西','British Indian Ocean Territory':'英属印度洋领地',
  'Brunei':'文莱','Bulgaria':'保加利亚','Burkina Faso':'布基纳法索','Burundi':'布隆迪',
  'Cambodia':'柬埔寨','Cameroon':'喀麦隆','Canada':'加拿大','Cape Verde':'佛得角',
  'Cayman Islands':'开曼群岛','Central African Republic':'中非共和国','Chad':'乍得','Chile':'智利',
  'China':'中国','Christmas Island':'圣诞岛','Cocos Islands':'科科斯群岛','Colombia':'哥伦比亚',
  'Comoros':'科摩罗','Congo':'刚果（布）','Congo, Democratic Republic of':'刚果（金）','Cook Islands':'库克群岛',
  'Costa Rica':'哥斯达黎加','Croatia':'克罗地亚','Cuba':'古巴','Cyprus':'塞浦路斯',
  'Czech Republic':'捷克','Czechia':'捷克','Denmark':'丹麦','Djibouti':'吉布提',
  'Dominica':'多米尼克','Dominican Republic':'多米尼加','Ecuador':'厄瓜多尔','Egypt':'埃及',
  'El Salvador':'萨尔瓦多','Equatorial Guinea':'赤道几内亚','Eritrea':'厄立特里亚','Estonia':'爱沙尼亚',
  'Eswatini':'斯威士兰','Ethiopia':'埃塞俄比亚','Falkland Islands':'福克兰群岛','Faroe Islands':'法罗群岛',
  'Fiji':'斐济','Finland':'芬兰','France':'法国','French Guiana':'法属圭亚那',
  'French Polynesia':'法属波利尼西亚','French Southern Territories':'法属南方领地','Gabon':'加蓬','Gambia':'冈比亚',
  'Georgia':'格鲁吉亚','Germany':'德国','Ghana':'加纳','Gibraltar':'直布罗陀',
  'Greece':'希腊','Greenland':'格陵兰','Grenada':'格林纳达','Guadeloupe':'瓜德罗普',
  'Guam':'关岛','Guatemala':'危地马拉','Guernsey':'根西岛','Guinea':'几内亚',
  'Guinea-Bissau':'几内亚比绍','Guyana':'圭亚那','Haiti':'海地','Heard Island and McDonald Islands':'赫德岛',
  'Holy See':'梵蒂冈','Honduras':'洪都拉斯','Hong Kong':'中国香港','Hungary':'匈牙利',
  'Iceland':'冰岛','India':'印度','Indonesia':'印度尼西亚','Iran':'伊朗',
  'Iraq':'伊拉克','Ireland':'爱尔兰','Isle of Man':'马恩岛','Israel':'以色列',
  'Italy':'意大利','Ivory Coast':'科特迪瓦','Jamaica':'牙买加','Japan':'日本',
  'Jersey':'泽西岛','Jordan':'约旦','Kazakhstan':'哈萨克斯坦','Kenya':'肯尼亚',
  'Kiribati':'基里巴斯','Kosovo':'科索沃','Kuwait':'科威特','Kyrgyzstan':'吉尔吉斯斯坦',
  'Laos':'老挝','Latvia':'拉脱维亚','Lebanon':'黎巴嫩','Lesotho':'莱索托',
  'Liberia':'利比里亚','Libya':'利比亚','Liechtenstein':'列支敦士登','Lithuania':'立陶宛',
  'Luxembourg':'卢森堡','Macao':'中国澳门','Madagascar':'马达加斯加','Malawi':'马拉维',
  'Malaysia':'马来西亚','Maldives':'马尔代夫','Mali':'马里','Malta':'马耳他',
  'Marshall Islands':'马绍尔群岛','Martinique':'马提尼克','Mauritania':'毛里塔尼亚','Mauritius':'毛里求斯',
  'Mayotte':'马约特','Mexico':'墨西哥','Micronesia':'密克罗尼西亚联邦','Moldova':'摩尔多瓦',
  'Monaco':'摩纳哥','Mongolia':'蒙古','Montenegro':'黑山','Montserrat':'蒙特塞拉特',
  'Morocco':'摩洛哥','Mozambique':'莫桑比克','Myanmar':'缅甸','Namibia':'纳米比亚',
  'Nauru':'瑙鲁','Nepal':'尼泊尔','Netherlands':'荷兰','New Caledonia':'新喀里多尼亚',
  'New Zealand':'新西兰','Nicaragua':'尼加拉瓜','Niger':'尼日尔','Nigeria':'尼日利亚',
  'Niue':'纽埃','Norfolk Island':'诺福克岛','North Korea':'朝鲜','North Macedonia':'北马其顿',
  'Northern Mariana Islands':'北马里亚纳群岛','Norway':'挪威','Oman':'阿曼','Pakistan':'巴基斯坦',
  'Palau':'帕劳','Palestine':'巴勒斯坦','Panama':'巴拿马','Papua New Guinea':'巴布亚新几内亚',
  'Paraguay':'巴拉圭','Peru':'秘鲁','Philippines':'菲律宾','Pitcairn':'皮特凯恩群岛',
  'Poland':'波兰','Portugal':'葡萄牙','Puerto Rico':'波多黎各','Qatar':'卡塔尔',
  'Reunion':'留尼汪','Romania':'罗马尼亚','Russia':'俄罗斯','Rwanda':'卢旺达',
  'Saint Barthelemy':'圣巴泰勒米','Saint Helena':'圣赫勒拿','Saint Kitts and Nevis':'圣基茨和尼维斯','Saint Lucia':'圣卢西亚',
  'Saint Martin':'圣马丁','Saint Pierre and Miquelon':'圣皮埃尔和密克隆','Saint Vincent and the Grenadines':'圣文森特和格林纳丁斯','Samoa':'萨摩亚',
  'San Marino':'圣马力诺','Sao Tome and Principe':'圣多美和普林西比','Saudi Arabia':'沙特阿拉伯','Senegal':'塞内加尔',
  'Serbia':'塞尔维亚','Seychelles':'塞舌尔','Sierra Leone':'塞拉利昂','Singapore':'新加坡',
  'Sint Maarten':'圣马丁','Slovakia':'斯洛伐克','Slovenia':'斯洛文尼亚','Solomon Islands':'所罗门群岛',
  'Somalia':'索马里','South Africa':'南非','South Georgia and the South Sandwich Islands':'南乔治亚','South Korea':'韩国',
  'South Sudan':'南苏丹','Spain':'西班牙','Sri Lanka':'斯里兰卡','Sudan':'苏丹',
  'Suriname':'苏里南','Svalbard and Jan Mayen':'斯瓦尔巴','Sweden':'瑞典','Switzerland':'瑞士',
  'Syria':'叙利亚','Taiwan':'中国台湾','Tajikistan':'塔吉克斯坦','Tanzania':'坦桑尼亚',
  'Thailand':'泰国','Timor-Leste':'东帝汶','Togo':'多哥','Tokelau':'托克劳',
  'Tonga':'汤加','Trinidad and Tobago':'特立尼达和多巴哥','Tunisia':'突尼斯','Turkey':'土耳其',
  'Turkmenistan':'土库曼斯坦','Turks and Caicos Islands':'特克斯和凯科斯群岛','Tuvalu':'图瓦卢','Uganda':'乌干达',
  'Ukraine':'乌克兰','United Arab Emirates':'阿联酋','United Kingdom':'英国','United States':'美国',
  'United States Minor Outlying Islands':'美属小离岛','Uruguay':'乌拉圭','Uzbekistan':'乌兹别克斯坦','Vanuatu':'瓦努阿图',
  'Vatican City':'梵蒂冈','Venezuela':'委内瑞拉','Vietnam':'越南','Virgin Islands, British':'英属维尔京群岛',
  'Virgin Islands, U.S.':'美属维尔京群岛','Wallis and Futuna':'瓦利斯和富图纳','Western Sahara':'西撒哈拉','Yemen':'也门',
  'Zambia':'赞比亚','Zimbabwe':'津巴布韦',
};

// 中国省级行政区中文名（按 ISO 3166-2 代码）
const CHINA_PROVINCE_ZH = {
  'CN-BJ': '北京市', 'CN-TJ': '天津市', 'CN-HE': '河北省', 'CN-SX': '山西省',
  'CN-NM': '内蒙古自治区', 'CN-LN': '辽宁省', 'CN-JL': '吉林省', 'CN-HL': '黑龙江省',
  'CN-SH': '上海市', 'CN-JS': '江苏省', 'CN-ZJ': '浙江省', 'CN-AH': '安徽省',
  'CN-FJ': '福建省', 'CN-JX': '江西省', 'CN-SD': '山东省', 'CN-HA': '河南省',
  'CN-HB': '湖北省', 'CN-HN': '湖南省', 'CN-GD': '广东省', 'CN-GX': '广西壮族自治区',
  'CN-HI': '海南省', 'CN-CQ': '重庆市', 'CN-SC': '四川省', 'CN-GZ': '贵州省',
  'CN-YN': '云南省', 'CN-XZ': '西藏自治区', 'CN-SN': '陕西省', 'CN-GS': '甘肃省',
  'CN-QH': '青海省', 'CN-NX': '宁夏回族自治区', 'CN-XJ': '新疆维吾尔自治区',
  'CN-HK': '香港特别行政区', 'CN-MO': '澳门特别行政区', 'CN-TW': '台湾省',
};

// 部分主要国家省级行政区中文名
const STATE_ZH_OVERRIDE = {
  // 美国
  'US-AL': '阿拉巴马州', 'US-AK': '阿拉斯加州', 'US-AZ': '亚利桑那州', 'US-AR': '阿肯色州',
  'US-CA': '加利福尼亚州', 'US-CO': '科罗拉多州', 'US-CT': '康涅狄格州', 'US-DE': '特拉华州',
  'US-FL': '佛罗里达州', 'US-GA': '佐治亚州', 'US-HI': '夏威夷州', 'US-ID': '爱达荷州',
  'US-IL': '伊利诺伊州', 'US-IN': '印第安纳州', 'US-IA': '艾奥瓦州', 'US-KS': '堪萨斯州',
  'US-KY': '肯塔基州', 'US-LA': '路易斯安那州', 'US-ME': '缅因州', 'US-MD': '马里兰州',
  'US-MA': '马萨诸塞州', 'US-MI': '密歇根州', 'US-MN': '明尼苏达州', 'US-MS': '密西西比州',
  'US-MO': '密苏里州', 'US-MT': '蒙大拿州', 'US-NE': '内布拉斯加州', 'US-NV': '内华达州',
  'US-NH': '新罕布什尔州', 'US-NJ': '新泽西州', 'US-NM': '新墨西哥州', 'US-NY': '纽约州',
  'US-NC': '北卡罗来纳州', 'US-ND': '北达科他州', 'US-OH': '俄亥俄州', 'US-OK': '俄克拉何马州',
  'US-OR': '俄勒冈州', 'US-PA': '宾夕法尼亚州', 'US-RI': '罗得岛州', 'US-SC': '南卡罗来纳州',
  'US-SD': '南达科他州', 'US-TN': '田纳西州', 'US-TX': '得克萨斯州', 'US-UT': '犹他州',
  'US-VT': '佛蒙特州', 'US-VA': '弗吉尼亚州', 'US-WA': '华盛顿州', 'US-WV': '西弗吉尼亚州',
  'US-WI': '威斯康星州', 'US-WY': '怀俄明州', 'US-DC': '哥伦比亚特区',
  // 日本
  'JP-13': '东京都', 'JP-27': '大阪府', 'JP-14': '神奈川县', 'JP-23': '爱知县',
  'JP-11': '埼玉县', 'JP-12': '千叶县', 'JP-01': '北海道', 'JP-28': '兵库县',
  'JP-40': '福冈县', 'JP-22': '静冈县', 'JP-26': '京都府',
  // 俄罗斯
  'RU-MOW': '莫斯科市', 'RU-LEN': '列宁格勒州', 'RU-SPE': '圣彼得堡市',
  // 加拿大
  'CA-ON': '安大略省', 'CA-QC': '魁北克省', 'CA-BC': '不列颠哥伦比亚省', 'CA-AB': '阿尔伯塔省',
  // 澳大利亚
  'AU-NSW': '新南威尔士州', 'AU-VIC': '维多利亚州', 'AU-QLD': '昆士兰州', 'AU-WA': '西澳大利亚州',
  'AU-SA': '南澳大利亚州', 'AU-TAS': '塔斯马尼亚州',
  // 英国
  'GB-ENG': '英格兰', 'GB-SCT': '苏格兰', 'GB-WLS': '威尔士', 'GB-NIR': '北爱尔兰',
  // 印度
  'IN-MH': '马哈拉施特拉邦', 'IN-UP': '北方邦', 'IN-TN': '泰米尔纳德邦', 'IN-KA': '卡纳塔克邦',
  'IN-DL': '德里', 'IN-WB': '西孟加拉邦', 'IN-GJ': '古吉拉特邦', 'IN-TG': '特伦甘纳邦',
  // 德国
  'DE-BY': '巴伐利亚州', 'DE-NW': '北莱茵-威斯特法伦州', 'DE-BE': '柏林', 'DE-HH': '汉堡',
  // 法国
  'FR-IDF': '法兰西岛', 'FR-NOR': '诺曼底', 'FR-ARA': '奥弗涅-罗讷-阿尔卑斯',
  // 韩国
  'KR-11': '首尔特别市', 'KR-26': '釜山广域市', 'KR-41': '京畿道',
};

/* ---- 导入函数 ---- */

function seedWorldRegions() {
  const rows = readCSV('regions.csv');
  const stmt = db.prepare('INSERT OR REPLACE INTO world_regions (id, name, name_zh, wiki_data_id) VALUES (?, ?, ?, ?)');
  let count = 0;
  for (const r of rows) {
    const name = r.name.trim();
    const nameZh = REGION_ZH[name] || '';
    stmt.run(Number(r.id), name, nameZh, r.wikiDataId?.trim() || null);
    count++;
  }
  console.log(`✅ world_regions: 导入 ${count} 条`);
}

function seedWorldSubregions() {
  const rows = readCSV('subregions.csv');
  const stmt = db.prepare('INSERT OR REPLACE INTO world_subregions (id, name, name_zh, region_id, wiki_data_id) VALUES (?, ?, ?, ?, ?)');
  let count = 0;
  for (const r of rows) {
    const name = r.name.trim();
    const nameZh = SUBREGION_ZH[name] || '';
    stmt.run(Number(r.id), name, nameZh, Number(r.region_id) || null, r.wikiDataId?.trim() || null);
    count++;
  }
  console.log(`✅ world_subregions: 导入 ${count} 条`);
}

function seedCountries() {
  const rows = readCSV('countries.csv');
  const insertStmt = db.prepare(
    `INSERT OR IGNORE INTO countries (code, name, name_zh, alpha_3, numeric_code, iso3166_2, is_sovereign, flag_code, visible)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
  );
  const updateZhStmt = db.prepare(
    "UPDATE countries SET name_zh = ? WHERE code = ? AND (name_zh IS NULL OR name_zh = '')"
  );
  // 更新详细信息字段
  const updateDetailStmt = db.prepare(
    `UPDATE countries SET
      phonecode = ?, capital = ?, currency = ?, currency_name = ?, currency_symbol = ?,
      tld = ?, native_name = ?, population = ?, gdp = ?, region = ?, region_id = ?,
      subregion = ?, subregion_id = ?, nationality = ?, area_sq_km = ?,
      latitude = ?, longitude = ?, wiki_data_id = ?
    WHERE code = ?`
  );
  let inserted = 0, updated = 0, detailed = 0;
  for (const r of rows) {
    const code = r.iso2?.trim();
    if (!code) continue;
    const name = r.name?.trim();
    const nameZh = COUNTRY_ZH[name] || '';
    const alpha3 = r.iso3?.trim() || null;
    const numeric = r.numeric_code?.trim() || null;
    const iso3166_2 = `ISO 3166-2:${code}`;
    const flagCode = code;
    // 先尝试插入（已存在则跳过）
    const before = db.prepare('SELECT code FROM countries WHERE code = ?').get(code);
    insertStmt.run(code, name, nameZh, alpha3, numeric, iso3166_2, 1, flagCode);
    const after = db.prepare('SELECT code FROM countries WHERE code = ?').get(code);
    if (!before && after) { inserted++; }
    // 补充中文名
    if (nameZh) {
      const result = updateZhStmt.run(nameZh, code);
      if (result.changes > 0) updated++;
    }
    // 更新详细信息
    updateDetailStmt.run(
      r.phonecode?.trim() || null,
      r.capital?.trim() || null,
      r.currency?.trim() || null,
      r.currency_name?.trim() || null,
      r.currency_symbol?.trim() || null,
      r.tld?.trim() || null,
      r.native?.trim() || null,
      r.population ? Number(r.population) : null,
      r.gdp ? parseFloat(r.gdp) : null,
      r.region?.trim() || null,
      r.region_id ? Number(r.region_id) : null,
      r.subregion?.trim() || null,
      r.subregion_id ? Number(r.subregion_id) : null,
      r.nationality?.trim() || null,
      r.area_sq_km ? Number(r.area_sq_km) : null,
      r.latitude ? parseFloat(r.latitude) : null,
      r.longitude ? parseFloat(r.longitude) : null,
      r.wikiDataId?.trim() || null,
      code,
    );
    detailed++;
  }
  console.log(`✅ countries: 新增 ${inserted} 条，补充中文名 ${updated} 条，详细信息 ${detailed} 条`);
}

function seedStates() {
  const rows = readCSV('states.csv');
  const stmt = db.prepare(
    `INSERT OR REPLACE INTO regions (code, country_code, name, name_zh, type)
     VALUES (?, ?, ?, ?, ?)`
  );
  let count = 0, zhCount = 0;
  for (const r of rows) {
    const code = r.iso3166_2?.trim();
    if (!code) continue;
    const countryCode = r.country_code?.trim();
    const name = r.name?.trim();
    const type = r.type?.trim() || null;
    // 中文名：优先使用中国省级行政区表，其次使用覆盖表
    let nameZh = CHINA_PROVINCE_ZH[code] || STATE_ZH_OVERRIDE[code] || '';
    if (nameZh) zhCount++;
    stmt.run(code, countryCode, name, nameZh || null, type);
    count++;
  }
  console.log(`✅ regions: 导入 ${count} 条，其中 ${zhCount} 条含中文名`);
}

/* ---- 主流程 ---- */
console.log('开始导入地理数据...\n');

seedWorldRegions();
seedWorldSubregions();
seedCountries();
seedStates();

console.log('\n地理数据导入完成。');
db.close();
