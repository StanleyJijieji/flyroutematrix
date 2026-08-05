'use strict';
/*
 * 公开只读 API 层（ADR-0010）：/api/public/* 处理器，无 admin 鉴权。
 * 查询逻辑下沉到共享包 packages/base-queries，本层只做 HTTP 适配。
 */
const { db } = require('./db');
const { sendJSON } = require('./http');
const baseQueries = require('../../../packages/base-queries');
const qiniu = require('./qiniu');

function readBodyBuffer(req, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) { reject(new Error('文件过大')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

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

// POST /api/public/upload  原始二进制文件上传到七牛云
async function upload(req, res) {
  try {
    // 检查 token 是否存在（cookie 或 Bearer），不强制校验签名
    const cookieToken = (req.headers.cookie || '').match(/(?:^|;\s*)token=([^;]+)/);
    const bearerToken = (req.headers.authorization || '').startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim() : null;
    if (!cookieToken && !bearerToken) {
      return sendJSON(res, 401, { ok: false, error: '未登录' });
    }

    const contentType = req.headers['content-type'] || '';
    const extMap = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
    const ext = extMap[contentType] || '.jpg';

    const buffer = await readBodyBuffer(req, 2 * 1024 * 1024);
    if (!buffer.length) {
      return sendJSON(res, 400, { ok: false, error: '文件为空' });
    }

    const key = `avatar/${Date.now()}${ext}`;
    const result = await qiniu.uploadBuffer(key, buffer);
    if (!result.ok) {
      return sendJSON(res, 500, { ok: false, error: result.error });
    }
    return sendJSON(res, 200, { ok: true, url: result.url });
  } catch (e) {
    return sendJSON(res, 500, { ok: false, error: e.message });
  }
}

// GET /api/public/airports/search?q=xxx
async function searchAirports(req, res, query) {
  try {
    const q = (query.q || '').trim();
    if (!q) {
      return sendJSON(res, 200, { ok: true, data: [] });
    }
    const like = `%${q}%`;
    const upper = q.toUpperCase();
    const rows = db.prepare(`
      SELECT a.iata_code, a.name, a.name_zh, a.municipality, a.iso_country,
             a.type, a.latitude_deg, a.longitude_deg,
             c.name AS country_name, c.name_zh AS country_name_zh, c.flag_code
      FROM airports a
      LEFT JOIN countries c ON a.iso_country = c.code
      WHERE a.iata_code IS NOT NULL
        AND a.iata_code != ''
        AND a.type IN ('large_airport', 'medium_airport')
        AND (a.iata_code = ? OR a.name_zh LIKE ? OR a.name LIKE ? OR a.municipality LIKE ?)
      ORDER BY CASE
        WHEN a.iata_code = ? THEN 0
        WHEN a.name_zh LIKE ? THEN 1
        WHEN a.name LIKE ? THEN 2
        ELSE 3
      END, a.type DESC, a.scheduled_service DESC
      LIMIT 50
    `).all(upper, like, like, like, upper, like, like);
    return sendJSON(res, 200, { ok: true, data: rows });
  } catch (e) {
    return sendJSON(res, 500, { ok: false, error: e.message });
  }
}

module.exports = { exchangeConvert, exchangeRate, flights, upload, searchAirports };
