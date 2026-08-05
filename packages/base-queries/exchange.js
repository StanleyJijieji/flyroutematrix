'use strict';
/*
 * 汇率换算纯函数 —— 接收 db 句柄（node:sqlite DatabaseSync 风格：db.prepare(sql).get()/.all()）。
 * exchange_rates 以 USD/EUR/CNY 三种为基准存储；任一 HAS_RATE 货币均有 USD 汇率。
 */

// 规范化货币代码为大写 3 字母
function norm(code) {
  return String(code == null ? '' : code).toUpperCase().trim();
}

// 校验货币存在且有汇率数据
function assertHasRate(db, code) {
  const row = db.prepare('SELECT has_rate FROM currencies WHERE code=?').get(code);
  if (!row || !row.has_rate) throw new Error(`${code} 无汇率数据`);
}

// 取最新汇率日期（用于交叉换算时取较新者）
function latestDate(db) {
  const row = db.prepare("SELECT date FROM exchange_rates ORDER BY date DESC LIMIT 1").get();
  return row ? row.date : null;
}

/**
 * 货币换算
 * @param {object} db node:sqlite DatabaseSync 句柄
 * @param {object} opts { from, to, amount=1 }
 * @returns {{from,to,rate,amount,result,date}}
 */
function convertCurrency(db, { from, to, amount = 1 }) {
  from = norm(from);
  to = norm(to);
  amount = Number(amount);

  if (!/^[A-Z]{3}$/.test(from)) throw new Error(`${from} 无汇率数据`);
  if (!/^[A-Z]{3}$/.test(to)) throw new Error(`${to} 无汇率数据`);

  assertHasRate(db, from);
  assertHasRate(db, to);

  let rate;
  let date;

  if (from === to) {
    rate = 1;
    date = null;
  } else {
    // 直接：是否存有 base=from, target=to 的汇率
    const direct = db.prepare(
      'SELECT rate, date FROM exchange_rates WHERE base=? AND target=? ORDER BY date DESC LIMIT 1',
    ).get(from, to);
    if (direct) {
      rate = direct.rate;
      date = direct.date;
    } else {
      // 交叉：以 USD 为枢轴。rate = (USD→to) / (USD→from)
      const usdFrom = db.prepare(
        "SELECT rate, date FROM exchange_rates WHERE base='USD' AND target=? ORDER BY date DESC LIMIT 1",
      ).get(from);
      const usdTo = db.prepare(
        "SELECT rate, date FROM exchange_rates WHERE base='USD' AND target=? ORDER BY date DESC LIMIT 1",
      ).get(to);
      if (!usdFrom) throw new Error(`${from} 无汇率数据`);
      if (!usdTo) throw new Error(`${to} 无汇率数据`);
      rate = usdTo.rate / usdFrom.rate;
      // 取两者较新者；若相同则为该日期
      if (usdFrom.date && usdTo.date) {
        date = usdFrom.date >= usdTo.date ? usdFrom.date : usdTo.date;
      } else {
        date = usdFrom.date || usdTo.date || latestDate(db);
      }
    }
  }

  // rate 保留 6 位小数；result 用规整后的 rate 计算、保留 2 位小数
  rate = Math.round(rate * 1e6) / 1e6;
  const result = Math.round(amount * rate * 100) / 100;

  return { from, to, rate, amount, result, date };
}

/**
 * 取汇率（不带金额）
 * @returns {{from,to,rate,date}}
 */
function getRate(db, { from, to }) {
  const r = convertCurrency(db, { from, to, amount: 1 });
  return { from: r.from, to: r.to, rate: r.rate, date: r.date };
}

module.exports = { convertCurrency, getRate };
