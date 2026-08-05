'use strict';
/*
 * 从 Frankfurter API 获取最新汇率并存入 exchange_rates 表
 * 每日 0-6 点随机时间由 cron 调用
 * 用法: node --experimental-sqlite update-exchange-rates.js
 */
const { db } = require('./lib/db');

// Frankfurter 支持的 31 种货币
const SUPPORTED = ['AUD','BGN','BRL','CAD','CHF','CNY','CZK','DKK','EUR','GBP','HKD','HUF','IDR','ILS','INR','ISK','JPY','KRW','MXN','MYR','NOK','NZD','PHP','PLN','RON','SEK','SGD','THB','TRY','USD','ZAR'];

async function fetchRates(base) {
  const symbols = SUPPORTED.filter(c => c !== base).join(',');
  const url = `https://api.frankfurter.dev/v1/latest?base=${base}&symbols=${symbols}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`API 返回 ${res.status}`);
  const data = await res.json();
  return { rates: data.rates, date: data.date };
}

async function main() {
  const now = new Date().toISOString();
  const bases = ['USD', 'EUR', 'CNY']; // 以3种主要货币为基准存储

  for (const base of bases) {
    try {
      const { rates, date } = await fetchRates(base);
      const stmt = db.prepare('INSERT OR REPLACE INTO exchange_rates (base, target, rate, date, updated_at) VALUES (?, ?, ?, ?, ?)');
      let count = 0;
      for (const [target, rate] of Object.entries(rates)) {
        stmt.run(base, target, rate, date, now);
        count++;
      }
      console.log(`✅ ${base}: ${count} 条汇率 (日期: ${date})`);
    } catch (e) {
      console.error(`❌ ${base} 获取失败:`, e.message);
    }
  }
  console.log('汇率更新完成');
  process.exit(0);
}

main();
