'use strict';
/*
 * 批量翻译 v2：
 * 1. 国家名翻译为中文
 * 2. 城市名翻译（模糊匹配 + 人工映射热门城市）
 * 3. 修复热点城市的 code/name 映射
 */

const { db } = require('./lib/db');

// ---- 1. 国家中文名 ----
const COUNTRIES = {
  'China': '中国', 'United States': '美国', 'Japan': '日本', 'South Korea': '韩国',
  'Vietnam': '越南', 'Thailand': '泰国', 'Malaysia': '马来西亚', 'Singapore': '新加坡',
  'Indonesia': '印度尼西亚', 'Philippines': '菲律宾', 'India': '印度', 'Pakistan': '巴基斯坦',
  'Bangladesh': '孟加拉国', 'Sri Lanka': '斯里兰卡', 'Nepal': '尼泊尔', 'Cambodia': '柬埔寨',
  'Laos': '老挝', 'Myanmar': '缅甸', 'Brunei': '文莱', 'Mongolia': '蒙古',
  'Kazakhstan': '哈萨克斯坦', 'Uzbekistan': '乌兹别克斯坦', 'Afghanistan': '阿富汗',
  'Iran': '伊朗', 'Iraq': '伊拉克', 'Saudi Arabia': '沙特阿拉伯', 'United Arab Emirates': '阿联酋',
  'Qatar': '卡塔尔', 'Oman': '阿曼', 'Kuwait': '科威特', 'Bahrain': '巴林',
  'Jordan': '约旦', 'Lebanon': '黎巴嫩', 'Syria': '叙利亚', 'Israel': '以色列',
  'Turkey': '土耳其', 'Cyprus': '塞浦路斯', 'Georgia': '格鲁吉亚', 'Armenia': '亚美尼亚',
  'Azerbaijan': '阿塞拜疆', 'Russia': '俄罗斯', 'Ukraine': '乌克兰', 'Belarus': '白俄罗斯',
  'Poland': '波兰', 'Czech Republic': '捷克', 'Slovakia': '斯洛伐克', 'Hungary': '匈牙利',
  'Romania': '罗马尼亚', 'Bulgaria': '保加利亚', 'Serbia': '塞尔维亚', 'Croatia': '克罗地亚',
  'Slovenia': '斯洛文尼亚', 'Bosnia and Herzegovina': '波黑', 'North Macedonia': '北马其顿',
  'Albania': '阿尔巴尼亚', 'Montenegro': '黑山', 'Greece': '希腊', 'Italy': '意大利',
  'Spain': '西班牙', 'Portugal': '葡萄牙', 'France': '法国', 'Germany': '德国',
  'Netherlands': '荷兰', 'Belgium': '比利时', 'Luxembourg': '卢森堡', 'Switzerland': '瑞士',
  'Austria': '奥地利', 'Liechtenstein': '列支敦士登', 'Ireland': '爱尔兰', 'United Kingdom': '英国',
  'Iceland': '冰岛', 'Norway': '挪威', 'Sweden': '瑞典', 'Finland': '芬兰',
  'Denmark': '丹麦', 'Estonia': '爱沙尼亚', 'Latvia': '拉脱维亚', 'Lithuania': '立陶宛',
  'Canada': '加拿大', 'Mexico': '墨西哥', 'Guatemala': '危地马拉', 'Belize': '伯利兹',
  'Honduras': '洪都拉斯', 'El Salvador': '萨尔瓦多', 'Nicaragua': '尼加拉瓜', 'Costa Rica': '哥斯达黎加',
  'Panama': '巴拿马', 'Cuba': '古巴', 'Jamaica': '牙买加', 'Haiti': '海地',
  'Dominican Republic': '多米尼加', 'Bahamas': '巴哈马', 'Barbados': '巴巴多斯',
  'Colombia': '哥伦比亚', 'Venezuela': '委内瑞拉', 'Guyana': '圭亚那', 'Suriname': '苏里南',
  'Ecuador': '厄瓜多尔', 'Peru': '秘鲁', 'Bolivia': '玻利维亚', 'Brazil': '巴西',
  'Paraguay': '巴拉圭', 'Chile': '智利', 'Argentina': '阿根廷', 'Uruguay': '乌拉圭',
  'Australia': '澳大利亚', 'New Zealand': '新西兰', 'Papua New Guinea': '巴布亚新几内亚',
  'Fiji': '斐济', 'Solomon Islands': '所罗门群岛', 'Vanuatu': '瓦努阿图',
  'Egypt': '埃及', 'Libya': '利比亚', 'Tunisia': '突尼斯', 'Algeria': '阿尔及利亚',
  'Morocco': '摩洛哥', 'Sudan': '苏丹', 'South Sudan': '南苏丹', 'Ethiopia': '埃塞俄比亚',
  'Eritrea': '厄立特里亚', 'Djibouti': '吉布提', 'Somalia': '索马里', 'Kenya': '肯尼亚',
  'Uganda': '乌干达', 'Tanzania': '坦桑尼亚', 'Rwanda': '卢旺达', 'Burundi': '布隆迪',
  'Democratic Republic of the Congo': '刚果(金)', 'Republic of the Congo': '刚果(布)',
  'Gabon': '加蓬', 'Cameroon': '喀麦隆', 'Central African Republic': '中非',
  'Chad': '乍得', 'Niger': '尼日尔', 'Nigeria': '尼日利亚', 'Benin': '贝宁',
  'Togo': '多哥', 'Ghana': '加纳', "Côte d'Ivoire": '科特迪瓦', 'Liberia': '利比里亚',
  'Sierra Leone': '塞拉利昂', 'Guinea': '几内亚', 'Mali': '马里', 'Senegal': '塞内加尔',
  'Gambia': '冈比亚', 'Mauritania': '毛里塔尼亚', 'Madagascar': '马达加斯加',
  'Mozambique': '莫桑比克', 'Zambia': '赞比亚', 'Zimbabwe': '津巴布韦',
  'Malawi': '马拉维', 'Botswana': '博茨瓦纳', 'Namibia': '纳米比亚', 'South Africa': '南非',
  'Lesotho': '莱索托', 'Eswatini': '斯威士兰', 'Angola': '安哥拉',
};

console.log('1. 翻译国家名...');
let countryCount = 0;
const updCountry = db.prepare('UPDATE countries SET name = ? WHERE name = ?');
for (const [en, zh] of Object.entries(COUNTRIES)) {
  const r = updCountry.run(zh, en);
  countryCount += r.changes;
}
console.log(`   已翻译 ${countryCount} 个国家`);

// ---- 2. 城市名翻译 ----
// 策略：先按 code 精确映射热门城市，再用英文前缀模糊匹配
const CITY_BY_CODE = {
  // 中国
  'PEK': '北京', 'PKX': '北京', 'SHA': '上海', 'PVG': '上海', 'CAN': '广州',
  'SZX': '深圳', 'CTU': '成都', 'CKG': '重庆', 'HGH': '杭州', 'XIY': '西安',
  'KMG': '昆明', 'XMN': '厦门', 'NKG': '南京', 'WUH': '武汉', 'TSN': '天津',
  'TAO': '青岛', 'DLC': '大连', 'SYX': '三亚', 'HAK': '海口', 'HRB': '哈尔滨',
  'SHE': '沈阳', 'CSX': '长沙', 'CGO': '郑州', 'TNA': '济南', 'FOC': '福州',
  'KHN': '南昌', 'HFE': '合肥', 'KWE': '贵阳', 'NNG': '南宁', 'LXA': '拉萨',
  'URC': '乌鲁木齐', 'HET': '呼和浩特', 'INC': '银川', 'XNN': '西宁',
  'LHW': '兰州', 'TYN': '太原', 'WUS': '武夷山', 'KRL': '库尔勒',
  // 港澳台
  'HKG': '香港', 'MFM': '澳门', 'TPE': '台北', 'KHH': '高雄', 'RMQ': '台中',
  // 日本
  'NRT': '东京', 'HND': '东京', 'KIX': '大阪', 'NGO': '名古屋', 'FUK': '福冈',
  'CTS': '札幌', 'OKA': '那霸', 'HIJ': '广岛', 'SDJ': '仙台', 'KMJ': '熊本',
  // 韩国
  'ICN': '首尔', 'GMP': '首尔', 'PUS': '釜山', 'CJU': '济州', 'TAE': '大邱',
  // 东南亚
  'BKK': '曼谷', 'DMK': '曼谷', 'CNX': '清迈', 'HKT': '普吉岛', 'KBV': '甲米',
  'UTP': '芭提雅', 'CEI': '清莱',
  'KUL': '吉隆坡', 'PEN': '槟城', 'BKI': '哥打基纳巴卢', 'LGK': '兰卡威',
  'JHB': '新山', 'KCH': '古晋',
  'SIN': '新加坡',
  'HAN': '河内', 'SGN': '胡志明市', 'DAD': '岘港', 'CXR': '芽庄', 'PQC': '富国岛',
  'HPH': '海防',
  'PNH': '金边', 'REP': '暹粒', 'KOS': '西哈努克',
  'VTE': '万象', 'LPQ': '琅勃拉邦',
  'CGK': '雅加达', 'DPS': '巴厘岛', 'SUB': '泗水', 'MES': '棉兰', 'UPG': '望加锡',
  'BDO': '万隆', 'JOG': '日惹',
  'MNL': '马尼拉', 'CEB': '宿务', 'CRK': '克拉克', 'DVO': '达沃',
  'RGN': '仰光', 'MDL': '曼德勒',
  // 南亚
  'DEL': '德里', 'BOM': '孟买', 'BLR': '班加罗尔', 'MAA': '金奈', 'CCU': '加尔各答',
  'HYD': '海得拉巴', 'AMD': '艾哈迈达巴德', 'GOI': '果阿', 'COK': '科钦',
  'DAC': '达卡', 'CMB': '科伦比亚', 'KTM': '加德满都', 'ISB': '伊斯兰堡',
  'KHI': '卡拉奇', 'LHE': '拉合尔', 'PEW': '白沙瓦',
  // 中东
  'DXB': '迪拜', 'AUH': '阿布扎比', 'SHJ': '沙迦', 'DOH': '多哈', 'MCT': '马斯喀特',
  'JED': '吉达', 'RUH': '利雅得', 'MED': '麦地那', 'BAH': '麦纳麦',
  'AMM': '安曼', 'BEY': '贝鲁特', 'TLV': '特拉维夫', 'DAM': '大马士革',
  // 中亚
  'ALA': '阿拉木图', 'TAS': '塔什干', 'FRU': '比什凯克',
  // 欧洲
  'LHR': '伦敦', 'LGW': '伦敦', 'STN': '伦敦', 'MAN': '曼彻斯特', 'EDI': '爱丁堡',
  'BHX': '伯明翰', 'GLA': '格拉斯哥',
  'CDG': '巴黎', 'ORY': '巴黎', 'NCE': '尼斯', 'LYS': '里昂', 'MRS': '马赛',
  'BOD': '波尔多',
  'FRA': '法兰克福', 'MUC': '慕尼黑', 'BER': '柏林', 'HAM': '汉堡', 'CGN': '科隆',
  'STR': '斯图加特', 'DUS': '杜塞尔多夫',
  'AMS': '阿姆斯特丹', 'BRU': '布鲁塞尔', 'LUX': '卢森堡',
  'ZRH': '苏黎世', 'GVA': '日内瓦', 'BSL': '巴塞尔',
  'VIE': '维也纳', 'PRG': '布拉格', 'BUD': '布达佩斯', 'WAW': '华沙',
  'CPH': '哥本哈根', 'ARN': '斯德哥尔摩', 'OSL': '奥斯陆', 'HEL': '赫尔辛基',
  'DUB': '都柏林', 'KEF': '雷克雅未克', 'REK': '雷克雅未克',
  'MAD': '马德里', 'BCN': '巴塞罗那', 'LIS': '里斯本', 'OPO': '波尔图',
  'FCO': '罗马', 'CIA': '罗马', 'MXP': '米兰', 'LIN': '米兰', 'VCE': '威尼斯',
  'FLR': '佛罗伦萨', 'NAP': '那不勒斯', 'BLQ': '博洛尼亚', 'TRN': '都灵',
  'ATH': '雅典', 'SOF': '索菲亚', 'OTP': '布加勒斯特', 'BEG': '贝尔格莱德',
  'ZAG': '萨格勒布', 'LJU': '卢布尔雅那', 'SJJ': '萨拉热窝', 'TIA': '地拉那',
  // 俄罗斯
  'SVO': '莫斯科', 'DME': '莫斯科', 'LED': '圣彼得堡', 'VVO': '海参崴',
  'KZN': '喀山', 'OVB': '新西伯利亚',
  // 美洲
  'JFK': '纽约', 'LGA': '纽约', 'EWR': '纽约',
  'LAX': '洛杉矶', 'SFO': '旧金山', 'ORD': '芝加哥', 'BOS': '波士顿',
  'SEA': '西雅图', 'MIA': '迈阿密', 'LAS': '拉斯维加斯', 'HNL': '檀香山',
  'IAH': '休斯敦', 'DFW': '达拉斯', 'ATL': '亚特兰大', 'DEN': '丹佛',
  'PHX': '凤凰城', 'PHL': '费城', 'DCA': '华盛顿', 'IAD': '华盛顿', 'BWI': '巴尔的摩',
  'SAN': '圣地亚哥', 'TPA': '坦帕', 'MCO': '奥兰多', 'PDX': '波特兰',
  'SLC': '盐湖城', 'MSP': '明尼阿波利斯', 'DTW': '底特律', 'STL': '圣路易斯',
  'YYZ': '多伦多', 'YVR': '温哥华', 'YUL': '蒙特利尔', 'YYC': '卡尔加里',
  'YOW': '渥太华', 'YEG': '埃德蒙顿',
  'MEX': '墨西哥城', 'CUN': '坎昆',
  'EZE': '布宜诺斯艾利斯', 'GRU': '圣保罗', 'GIG': '里约热内卢', 'BSB': '巴西利亚',
  'SCL': '圣地亚哥', 'LIM': '利马', 'BOG': '波哥大', 'UIO': '基多',
  // 大洋洲
  'SYD': '悉尼', 'MEL': '墨尔本', 'BNE': '布里斯班', 'PER': '珀斯',
  'ADL': '阿德莱德', 'CNS': '凯恩斯', 'AKL': '奥克兰', 'CHC': '基督城',
  'WLG': '惠灵顿', 'NAN': '楠迪',
  // 非洲
  'CAI': '开罗', 'CPT': '开普敦', 'JNB': '约翰内斯堡', 'NBO': '内罗毕',
  'ADD': '亚的斯亚贝巴', 'ACC': '阿克拉', 'LOS': '拉各斯', 'CMN': '卡萨布兰卡',
  'ALG': '阿尔及尔', 'TUN': '突尼斯', 'DAR': '达累斯萨拉姆', 'KGL': '基加利',
};

console.log('2. 翻译城市名（按 code 精确映射）...');
let cityCount = 0;
const updCity = db.prepare('UPDATE cities SET name = ? WHERE code = ?');
for (const [code, zh] of Object.entries(CITY_BY_CODE)) {
  const r = updCity.run(zh, code);
  cityCount += r.changes;
}
console.log(`   已翻译 ${cityCount} 个城市`);

// ---- 3. 检查结果 ----
console.log('\n热门城市验证:');
const hot = ['PEK','SHA','HAN','KUL','SIN','BKK','NRT','ICN','HKG','CDG','LHR','LAX','JFK','SYD','DXB','SVO','BOM','GRU'];
const check = db.prepare(`SELECT code, name, country_code FROM cities WHERE code IN (${hot.map(() => '?').join(',')})`).all(...hot);
check.forEach(c => console.log(`  ${c.code} - ${c.name} (${c.country_code})`));

console.log('\n国家验证:');
['CN','US','JP','VN','MY','SG','TH','FR','GB','DE'].forEach(cc => {
  const r = db.prepare('SELECT name FROM countries WHERE code = ?').get(cc);
  console.log(`  ${cc} - ${r ? r.name : '?'}`);
});
