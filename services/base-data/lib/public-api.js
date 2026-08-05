'use strict';
/*
 * 公开只读 API 层（ADR-0010）：/api/public/* 处理器，无 admin 鉴权。
 * 查询逻辑下沉到共享包 packages/base-queries，本层只做 HTTP 适配。
 */
const { db } = require('./db');
const { sendJSON } = require('./http');
const baseQueries = require('../../../packages/base-queries');

// GET /api/public/exchange/convert?from=&to=&amount=
async function exchangeConvert(req, res, query) {
  try {
    const data = baseQueries.exchange.convertCurrency(db, {
      from: query.from,
      to: query.to,
      amount: query.amount === undefined ? 1 : query.amount,
    });
    return sendJSON(res, 200, { ok: true, data });
  } catch (e) {
    return sendJSON(res, 400, { ok: false, error: e.message });
  }
}

// GET /api/public/exchange/rate?from=&to=
async function exchangeRate(req, res, query) {
  try {
    const data = baseQueries.exchange.getRate(db, { from: query.from, to: query.to });
    return sendJSON(res, 200, { ok: true, data });
  } catch (e) {
    return sendJSON(res, 400, { ok: false, error: e.message });
  }
}

// GET /api/public/flights?from=&to=&date=
async function flights(req, res, query) {
  const { from, to, date } = query;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(new Date(date).getTime())) {
    return sendJSON(res, 400, { ok: false, error: 'date 缺失或格式非法' });
  }
  try {
    const data = baseQueries.flights.queryFlights(db, { from, to, date });
    return sendJSON(res, 200, { ok: true, data });
  } catch (e) {
    return sendJSON(res, 400, { ok: false, error: e.message });
  }
}

module.exports = { exchangeConvert, exchangeRate, flights };
