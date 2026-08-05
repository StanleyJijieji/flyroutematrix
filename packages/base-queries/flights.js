'use strict';
/*
 * 航班查询纯函数 —— 接收 db 句柄（node:sqlite DatabaseSync 风格）。
 * dep_airport/arr_airport 存 ICAO 四字码；days_of_week 形如 "1,3,5,7"（中国排班 1=Mon..7=Sun）。
 */

const LOGOS_ORIGIN = 'http://pics.jijieji.com';

// 将 IATA/ICAO 解析为 ICAO 四字码
function resolveIcao(db, code) {
  const row = db.prepare(
    'SELECT icao_code FROM airports WHERE iata_code=? OR icao_code=? LIMIT 1',
  ).get(code, code);
  if (!row) throw new Error(`机场 ${code} 不存在`);
  return row.icao_code;
}

// JS getDay(): 0=Sun..6=Sat → 中国排班 1=Mon..7=Sun
function toChinaWeekday(dateStr) {
  const jsDay = new Date(dateStr).getDay();
  return jsDay === 0 ? 7 : jsDay;
}

// 计算 arrival_plus_days：dep_time(分钟) + flight_duration
function calcArrivalPlusDays(depTime, flightDuration) {
  if (!depTime) return null;
  const parts = String(depTime).split(':');
  const h = Number(parts[0]) || 0;
  const m = Number(parts[1]) || 0;
  const depMin = h * 60 + m;
  const total = depMin + (Number(flightDuration) || 0);
  if (total >= 2880) return 2;
  if (total >= 1440) return 1;
  return 0;
}

// logo 走服务端代理（HTTPS 友好）
function proxyLogo(url) {
  if (url && url.startsWith(LOGOS_ORIGIN)) {
    return url.replace(LOGOS_ORIGIN, '/logos');
  }
  return url;
}

/**
 * 查询航班
 * @param {object} db node:sqlite DatabaseSync 句柄
 * @param {object} opts { from, to, date }
 * @returns {Array<object>}
 */
function queryFlights(db, { from, to, date }) {
  const fromIcao = resolveIcao(db, from);
  const toIcao = resolveIcao(db, to);
  const wd = toChinaWeekday(date);

  const sql = `
    SELECT fs.flight_no, fs.aircraft_type, fs.airline_code, fs.dep_airport, fs.arr_airport,
           fs.dep_time, fs.arr_time, fs.flight_duration,
           fs.airline_name, fs.airline_name_zh,
           fs.aircraft_name, fs.aircraft_name_zh,
           fs.dep_airport_name_zh, fs.arr_airport_name_zh,
           al.country_code AS airline_country_code, co.name AS airline_country, co.name_zh AS airline_country_zh,
           p.manufacturer, p.manufacturer_zh,
           lg.url AS airline_logo
    FROM flight_schedules fs
    LEFT JOIN airlines al ON al.iata = fs.airline_code OR al.icao = fs.airline_code
    LEFT JOIN countries co ON co.code = al.country_code
    LEFT JOIN planes p ON p.iata_code = fs.aircraft_type OR p.icao_code = fs.aircraft_type
    LEFT JOIN logos lg ON lg.entity_type='airline' AND lg.entity_code = fs.airline_code AND lg.logo_type='flightaware'
    WHERE fs.dep_airport = ? AND fs.arr_airport = ?
      AND fs.effective_from <= ? AND fs.effective_to >= ?
      AND (',' || fs.days_of_week || ',') LIKE ?
    ORDER BY fs.dep_time
  `;

  const rows = db.prepare(sql).all(fromIcao, toIcao, date, date, `%,${wd},%`);

  return rows.map(r => ({
    flight_no: r.flight_no,
    aircraft_type: r.aircraft_type,
    aircraft_name_zh: r.aircraft_name_zh,
    airline_code: r.airline_code,
    airline_name: r.airline_name,
    airline_name_zh: r.airline_name_zh,
    airline_country_code: r.airline_country_code,
    airline_country: r.airline_country,
    airline_country_zh: r.airline_country_zh,
    airline_logo: proxyLogo(r.airline_logo),
    dep_airport: r.dep_airport,
    arr_airport: r.arr_airport,
    dep_airport_name_zh: r.dep_airport_name_zh,
    arr_airport_name_zh: r.arr_airport_name_zh,
    dep_time: r.dep_time,
    arr_time: r.arr_time,
    arrival_plus_days: calcArrivalPlusDays(r.dep_time, r.flight_duration),
    flight_duration: r.flight_duration,
  }));
}

module.exports = { queryFlights };
