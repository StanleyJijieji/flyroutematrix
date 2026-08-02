'use strict';
/*
 * 为机场表补充中文名
 * 策略：
 * 1. 对 ICAO 以 Z 开头（中国机场）的，从英文名提取城市名翻译
 * 2. 对已有中文名的跳过
 * 3. 对外国机场，保留英文（可选翻译）
 */
const { db, run, all, get } = require('./lib/db');

console.log('🔄 开始补充机场中文名...\n');

// 中国主要机场 ICAO → 中文名 映射表（按航班数据中出现的频率排序）
const CHINA_AIRPORT_ZH = {
  'ZGGG': '广州/白云', 'ZSPD': '上海/浦东', 'ZBAA': '北京/首都', 'ZUUU': '成都/双流',
  'ZGSZ': '深圳/宝安', 'ZSAM': '厦门/高崎', 'ZLXY': '西安/咸阳', 'ZPPP': '昆明/长水',
  'ZSWZ': '温州/龙湾', 'ZUCK': '重庆/江北', 'ZHHH': '武汉/天河', 'ZSSS': '上海/虹桥',
  'ZGHA': '长沙/黄花', 'ZLIC': '银川/河东', 'ZGSF': '珠海/金湾', 'ZGNJ': '南宁/吴圩',
  'ZGHK': '海口/美兰', 'ZJHK': '海口/美兰', 'ZGSY': '三亚/凤凰', 'ZJSY': '三亚/凤凰',
  'ZUCK': '重庆/江北', 'ZULS': '拉萨/贡嘎', 'ZUUU': '成都/双流', 'ZUTF': '成都/天府',
  'ZUUU': '成都/双流', 'ZGNN': '南宁/吴圩', 'ZGOW': '汕头/外砂', 'ZGZJ': '湛江/坡头',
  'ZLDH': '敦煌', 'ZLHQ': '且末', 'ZLHZ': '哈密', 'ZLJQ': '酒泉/泉河',
  'ZLLN': '兰州/中川', 'ZLXN': '西宁/曹家堡', 'ZLYA': '延安/二十里堡', 'ZLYL': '榆林/西沙',
  'ZMAT': '阿勒泰', 'ZMHN': '阿克苏/温宿', 'ZMKL': '喀什', 'ZMKG': '克拉玛依',
  'ZMKJ': '库车/龟兹', 'ZMKU': '库尔勒', 'ZMTG': '塔城', 'ZMWH': '伊宁',
  'ZMYK': '于田/万方', 'ZPDL': '大理', 'ZPLJ': '丽江/三义', 'ZPNT': '宁蒗/泸沽湖',
  'ZPSM': '普洱/思茅', 'ZPTL': '腾冲/驼峰', 'ZPUA': '昭通', 'ZPWG': '文山/普者黑',
  'ZPXI': '西双版纳/嘎洒', 'ZSAM': '厦门/高崎', 'ZSAQ': '安庆', 'ZSCG': '常州/奔牛',
  'ZSCN': '南昌/昌北', 'ZSFY': '阜阳', 'ZSFZ': '福州/长乐', 'ZSGS': '井冈山',
  'ZSGZ': '赣州/黄金', 'ZSHC': '杭州/萧山', 'ZSHA': '上海/虹桥', 'ZSLD': '连云港/花果山',
  'ZSLG': '连云港/白塔埠', 'ZSLQ': '台州/路桥', 'ZSNB': '宁波/栎社', 'ZSNJ': '南京/禄口',
  'ZSOF': '芜湖/宣州', 'ZSPD': '上海/浦东', 'ZSQD': '青岛/胶东', 'ZSQL': '连云港/花果山',
  'ZSQZ': '泉州/晋江', 'ZSSS': '上海/虹桥', 'ZSTN': '南通/兴东', 'ZSTX': '台州/路桥',
  'ZSWX': '无锡/硕放', 'ZSWY': '温州/龙湾', 'ZSWZ': '温州/龙湾', 'ZSXZ': '徐州/观音',
  'ZSYN': '盐城/南洋', 'ZSYT': '烟台/蓬莱', 'ZSZS': '舟山/普陀山',
  'ZUBD': '邦达', 'ZUCK': '重庆/江北', 'ZUGY': '贵阳/龙洞堡', 'ZUJH': '西双版纳/嘎洒',
  'ZULS': '拉萨/贡嘎', 'ZUMY': '绵阳/南郊', 'ZUNN': '南宁/吴圩', 'ZUNZ': '南充/高坪',
  'ZUSH': '宜宾/菜坝', 'ZUSJ': '西昌/青山', 'ZUTC': '铜仁/凤凰', 'ZUTM': '天水/麦积山',
  'ZUUU': '成都/双流', 'ZUYB': '宜宾/五粮液', 'ZUZM': '遵义/新舟',
  'ZBAA': '北京/首都', 'ZBAD': '北京/大兴', 'ZBBB': '北京', 'ZBCF': '赤峰/玉龙',
  'ZBCZ': '长治/王村', 'ZBDH': '秦皇岛/山海关', 'ZBDS': '东营/胜利', 'ZBHH': '呼和浩特/白塔',
  'ZBLA': '海拉尔/东山', 'ZBLF': '临汾/乔李', 'ZBMT': '满洲里/西郊', 'ZBNH': '漠河/古莲',
  'ZBPK': '大同/云冈', 'ZBSJ': '石家庄/正定', 'ZBTJ': '天津/滨海', 'ZBTL': '通辽',
  'ZBYC': '运城/张孝', 'ZBYN': '太原/武宿', 'ZBZL': '扎兰屯/成吉思汗',
  'ZGCJ': '张家界/荷花', 'ZGHA': '长沙/黄花', 'ZGHK': '海口/美兰', 'ZGHL': '海口/美兰',
  'ZGNN': '南宁/吴圩', 'ZGOW': '汕头/外砂', 'ZGSD': '珠海/金湾', 'ZGSF': '珠海/金湾',
  'ZGSY': '三亚/凤凰', 'ZUGY': '贵阳/龙洞堡', 'ZWHM': '哈密', 'ZWHZ': '哈密',
  'ZWLN': '伊宁', 'ZWLZ': '兰州/中川', 'ZWMN': '阿克苏/温宿', 'ZWNL': '阿勒泰',
  'ZWQN': '克拉玛依', 'ZWSC': '喀什', 'ZWSH': '乌鲁木齐/地窝堡', 'ZWTN': '和田',
  'ZWTL': '塔城', 'ZWYN': '伊宁', 'ZXYN': '兴义',
};

// 中国 ICAO 前缀映射
const ICAO_PREFIX_AREA = {
  'ZB': '华北', 'ZG': '中南', 'ZH': '中南', 'ZL': '西北', 'ZP': '西南',
  'ZS': '华东', 'ZU': '西南', 'ZW': '新疆', 'ZM': '新疆',
};

// 中国城市英文 → 中文 映射
const CITY_EN_ZH = {
  'Beijing': '北京', 'Shanghai': '上海', 'Guangzhou': '广州', 'Shenzhen': '深圳',
  'Chengdu': '成都', 'Hangzhou': '杭州', 'Xian': '西安', 'Chongqing': '重庆',
  'Nanjing': '南京', 'Wuhan': '武汉', 'Tianjin': '天津', 'Changsha': '长沙',
  'Zhengzhou': '郑州', 'Sanya': '三亚', 'Haikou': '海口', 'Xiamen': '厦门',
  'Kunming': '昆明', 'Qingdao': '青岛', 'Dalian': '大连', 'Jinan': '济南',
  'Shenyang': '沈阳', 'Harbin': '哈尔滨', 'Changchun': '长春', 'Nanning': '南宁',
  'Lhasa': '拉萨', 'Urumqi': '乌鲁木齐', 'Lanzhou': '兰州', 'Yinchuan': '银川',
  'Xining': '西宁', 'Taiyuan': '太原', 'Hohhot': '呼和浩特', 'Shijiazhuang': '石家庄',
  'Guiyang': '贵阳', 'Nanchang': '南昌', 'Fuzhou': '福州', 'Wenzhou': '温州',
  'Ningbo': '宁波', 'Zhuhai': '珠海', 'Yangzhou': '扬州', 'Yantai': '烟台',
  'Weihai': '威海', 'Lijiang': '丽江', 'Wenzhou': '温州', 'Sanya': '三亚',
  'Guilin': '桂林', 'Luoyang': '洛阳', 'Wuxi': '无锡', 'Yiwu': '义乌',
  'Tangshan': '唐山', 'Baotou': '包头', 'Dunhuang': '敦煌', 'Jiayuguan': '嘉峪关',
  'Kashgar': '喀什', 'Hotan': '和田', 'Korla': '库尔勒', 'Aksu': '阿克苏',
  'Altay': '阿勒泰', 'Tacheng': '塔城', 'Karamay': '克拉玛依',
  'Hami': '哈密', 'Yining': '伊宁', 'Kuche': '库车',
  'Wuhan': '武汉', 'Yichang': '宜昌', 'Xiangyang': '襄阳',
  'Zhangjiajie': '张家界', 'Changde': '常德', 'Hengyang': '衡阳',
  'Jingdezhen': '景德镇', 'Jiujiang': '九江', 'Ganzhou': '赣州',
  'Quanzhou': '泉州', 'Jinjiang': '晋江', 'Wuyishan': '武夷山',
  'Lianyungang': '连云港', 'Nantong': '南通', 'Salta': '盐城',
  'Changzhou': '常州', 'Xuzhou': '徐州', 'Yancheng': '盐城',
  'Jining': '济宁', 'Linyi': '临沂', 'Weifang': '潍坊',
  'Yanji': '延吉', 'Baishan': '白山', 'Tonghua': '通化',
  'Jiamusi': '佳木斯', 'Qiqihar': '齐齐哈尔', 'Mohe': '漠河',
  'Manzhouli': '满洲里', 'Hailar': '海拉尔', 'Tongliao': '通辽',
  'Ordos': '鄂尔多斯', 'Erenhot': '二连浩特',
  'Datong': '大同', 'Changzhi': '长治', 'Linfen': '临汾',
  'Yuncheng': '运城', 'Yangquan': '阳泉',
  'Wuhai': '乌海', 'Alxa': '阿拉善',
  'Handan': '邯郸', 'Qinhuangdao': '秦皇岛', 'Chengde': '承德',
  'Cangzhou': '沧州', 'Baoding': '保定',
  'Anyang': '安阳', 'Nanyang': '南阳', 'Xinyang': '信阳',
  'Shangqiu': '商丘', 'Pingdingshan': '平顶山',
  'Lhasa': '拉萨', 'Nyingchi': '林芝', 'Qamdo': '昌都', 'Ngari': '阿里',
  'Bangda': '邦达', 'Xigaze': '日喀则',
  'Lincang': '临沧', 'Baoshan': '保山', 'Pu': '普洱',
  'Liping': '黎平', 'Tongren': '铜仁', 'Libo': '荔波',
  'Luzhou': '泸州', 'Yibin': '宜宾', 'Dazhou': '达州',
  'Mianyang': '绵阳', 'Nanchong': '南充', 'Guangyuan': '广元',
  'Panzhihua': '攀枝花', 'Xichang': '西昌', 'Kangding': '康定',
  'Daocheng': '稻城', 'Jiuzhaigou': '九寨沟', 'Hongyuan': '红原',
  'Bijie': '毕节', 'Zunyi': '遵义', 'Anshun': '安顺', 'Libo': '荔波',
  'Tongren': '铜仁', 'Xingyi': '兴义',
  'Dunhuang': '敦煌', 'Jiayuguan': '嘉峪关', 'Tianshui': '天水',
  'Zhangye': '张掖', 'Jinchang': '金昌',
  'Golmud': '格尔木', 'Yushu': '玉树',
  'Alashan': '阿拉善', 'Ejin': '额济纳',
  'Atushi': '阿图什', 'Shache': '莎车', 'Ruoqiang': '若羌',
  'Zhaotong': '昭通', 'Wenshan': '文山', 'Pu': '普洱',
  'Diqing': '迪庆', 'Ninglang': '宁蒗',
};

let updated = 0;
let skipped = 0;
let total = 0;

// 先处理有 ICAO 代码但无中文名的机场
const airports = all("SELECT id, icao_code, iata_code, name, name_zh FROM airports WHERE icao_code IS NOT NULL AND icao_code != '' AND (name_zh IS NULL OR name_zh = '')");
console.log(`找到 ${airports.length} 个缺少中文名的机场（有ICAO代码）`);

for (const a of airports) {
  total++;
  let zhName = null;

  // 1. 先查精确映射表
  if (a.icao_code && CHINA_AIRPORT_ZH[a.icao_code]) {
    zhName = CHINA_AIRPORT_ZH[a.icao_code];
  }

  // 2. 对中国机场（Z开头），从英文名提取城市名
  if (!zhName && a.icao_code && a.icao_code.startsWith('Z')) {
    const name = a.name || '';
    for (const [en, zh] of Object.entries(CITY_EN_ZH)) {
      if (name.startsWith(en) || name.includes(en)) {
        // 提取机场名部分
        const afterCity = name.slice(name.indexOf(en) + en.length).trim();
        zhName = zh + '/' + (afterCity || '机场');
        break;
      }
    }
  }

  if (zhName) {
    run('UPDATE airports SET name_zh = ? WHERE id = ?', zhName, a.id);
    updated++;
  } else {
    skipped++;
  }
}

console.log(`\n✅ 更新: ${updated} 个机场`);
console.log(`⏭️ 跳过: ${skipped} 个机场（无匹配）`);

// 统计最终覆盖率
const finalTotal = get("SELECT COUNT(*) as c FROM airports WHERE icao_code IS NOT NULL AND icao_code != ''").c;
const finalZh = get("SELECT COUNT(*) as c FROM airports WHERE icao_code IS NOT NULL AND icao_code != '' AND name_zh IS NOT NULL AND name_zh != ''").c;
console.log(`\n📊 最终覆盖率: ${finalZh}/${finalTotal} (${Math.round(finalZh/finalTotal*100)}%)`);

// 检查主要机场
const majors = ['ZGGG','ZSPD','ZBAA','ZUUU','ZGSZ','ZSAM','ZLXY','ZPPP','ZUCK','ZHHH','ZSSS','ZGHA'];
console.log('\n主要机场:');
for (const code of majors) {
  const r = get("SELECT name_zh, name FROM airports WHERE icao_code = ?", code);
  console.log(`  ${code}: ${r?.name_zh || 'NO_ZH'} | ${r?.name}`);
}
