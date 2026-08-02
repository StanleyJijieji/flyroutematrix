// 国家代码 → 大洲二位码映射
// 用于按大洲分组显示国家列表

const COUNTRY_CONTINENT: Record<string, string> = {
  // 亚洲 AS
  CN:'AS',JP:'AS',KR:'AS',KP:'AS',IN:'AS',PK:'AS',BD:'AS',BT:'AS',VN:'AS',TH:'AS',
  LA:'AS',KH:'AS',MM:'AS',MY:'AS',SG:'AS',ID:'AS',PH:'AS',BN:'AS',TL:'AS',LK:'AS',
  MV:'AS',AF:'AS',IR:'AS',IQ:'AS',SA:'AS',AE:'AS',QA:'AS',BH:'AS',KW:'AS',OM:'AS',
  YE:'AS',SY:'AS',LB:'AS',JO:'AS',IL:'AS',PS:'AS',TR:'AS',GE:'AS',AM:'AS',AZ:'AS',
  KZ:'AS',UZ:'AS',TM:'AS',KG:'AS',TJ:'AS',MN:'AS',TW:'AS',HK:'AS',MO:'AS',NP:'AS',
  // 欧洲 EU
  GB:'EU',FR:'EU',DE:'EU',IT:'EU',ES:'EU',PT:'EU',NL:'EU',BE:'EU',LU:'EU',IE:'EU',
  DK:'EU',SE:'EU',NO:'EU',FI:'EU',IS:'EU',AT:'EU',CH:'EU',LI:'EU',MC:'EU',AD:'EU',
  SM:'EU',VA:'EU',MT:'EU',PL:'EU',CZ:'EU',SK:'EU',HU:'EU',RO:'EU',BG:'EU',GR:'EU',
  SI:'EU',HR:'EU',RS:'EU',BA:'EU',MK:'EU',AL:'EU',ME:'EU',XK:'EU',LT:'EU',LV:'EU',
  EE:'EU',BY:'EU',UA:'EU',MD:'EU',RU:'EU',
  // 北美洲 NA
  US:'NA',CA:'NA',MX:'NA',GT:'NA',BZ:'NA',SV:'NA',HN:'NA',NI:'NA',CR:'NA',PA:'NA',
  CU:'NA',JM:'NA',HT:'NA',DO:'NA',BS:'NA',BB:'NA',TT:'NA',PR:'NA',KN:'NA',LC:'NA',
  VC:'NA',AG:'NA',DM:'NA',GD:'NA',GL:'NA',PM:'NA',MQ:'NA',GP:'NA',MF:'NA',BL:'NA',
  CW:'NA',AW:'NA',BQ:'NA',SX:'NA',KY:'NA',BM:'NA',TC:'NA',VG:'NA',VI:'NA',
  // 南美洲 SA
  BR:'SA',AR:'SA',CL:'SA',CO:'SA',PE:'SA',VE:'SA',EC:'SA',BO:'SA',PY:'SA',UY:'SA',
  GY:'SA',SR:'SA',FK:'SA',GF:'SA',
  // 大洋洲 OC
  AU:'OC',NZ:'OC',PG:'OC',FJ:'OC',SB:'OC',VU:'OC',NC:'OC',PF:'OC',TO:'OC',WS:'OC',
  KI:'OC',TV:'OC',NR:'OC',PW:'OC',MH:'OC',FM:'OC',CK:'OC',NU:'OC',WF:'OC',PN:'OC',
  TF:'OC',CC:'OC',CX:'OC',
  // 非洲 AF
  EG:'AF',SD:'AF',SS:'AF',ET:'AF',ER:'AF',DJ:'AF',SO:'AF',KE:'AF',UG:'AF',TZ:'AF',
  RW:'AF',BI:'AF',MZ:'AF',MW:'AF',ZM:'AF',ZW:'AF',BW:'AF',NA:'AF',ZA:'AF',LS:'AF',
  SZ:'AF',AO:'AF',CG:'AF',CD:'AF',CF:'AF',GA:'AF',CM:'AF',TD:'AF',NE:'AF',NG:'AF',
  BJ:'AF',TG:'AF',GH:'AF',CI:'AF',BF:'AF',ML:'AF',SN:'AF',GM:'AF',GW:'AF',GN:'AF',
  SL:'AF',LR:'AF',MR:'AF',DZ:'AF',TN:'AF',LY:'AF',MA:'AF',EH:'AF',ST:'AF',GQ:'AF',
  KM:'AF',MG:'AF',MU:'AF',SC:'AF',CV:'AF',RE:'AF',YT:'AF',
  // 南极洲 AN
  AQ:'AN',BV:'AN',HM:'AN',GS:'AN',
  // 其他
  ZZ:'AN',XP:'AS',
}

// 大洲中文名
export const CONTINENT_LABELS: Record<string, string> = {
  AS: '亚洲',
  EU: '欧洲',
  NA: '北美洲',
  SA: '南美洲',
  AF: '非洲',
  OC: '大洋洲',
  AN: '南极洲',
}

// 大洲排序
const CONTINENT_ORDER = ['AS', 'EU', 'NA', 'SA', 'AF', 'OC', 'AN']

export function getContinent(countryCode: string): string {
  return COUNTRY_CONTINENT[countryCode] || ''
}

// 按大洲分组国家
export function groupByContinent<T extends { code: string }>(
  countries: T[]
): { continent: string; label: string; countries: T[] }[] {
  const groups: Record<string, T[]> = {}
  for (const c of countries) {
    const cont = getContinent(c.code) || 'OTHER'
    if (!groups[cont]) groups[cont] = []
    groups[cont].push(c)
  }
  return CONTINENT_ORDER
    .filter(cont => groups[cont])
    .map(cont => ({
      continent: cont,
      label: CONTINENT_LABELS[cont] || cont,
      countries: groups[cont],
    }))
    .concat(
      groups['OTHER']
        ? [{ continent: 'OTHER', label: '其他', countries: groups['OTHER'] }]
        : []
    )
}
