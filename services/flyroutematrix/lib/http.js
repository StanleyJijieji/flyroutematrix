'use strict';
/*
 * HTTP 工具函数（精简版——auth 相关已移至 user-center）
 */

const BODY_LIMIT = 10 * 1024 * 1024;

// 读取请求体（字符串）
function readBody(req, limit = BODY_LIMIT) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) { reject(new Error('请求体过大')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function readJSON(req) {
  const raw = await readBody(req);
  if (!raw) return {};
  return JSON.parse(raw);
}

function sendJSON(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

function normalizeEmail(email) {
  if (typeof email !== 'string') return '';
  return email.trim().toLowerCase();
}

function isEmail(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s); }

/** 从 Cookie 头或 Authorization 头提取 token（ADR-0009：cookie 优先，Bearer fallback） */
function getToken(req) {
  const c = req.headers.cookie;
  if (c) {
    for (const part of c.split(';')) {
      const idx = part.indexOf('=');
      if (idx !== -1 && part.slice(0, idx).trim() === 'token') {
        const v = part.slice(idx + 1).trim();
        if (v) return v;
      }
    }
  }
  const h = req.headers['authorization'] || req.headers['Authorization'] || '';
  const m = h.match(/^Bearer\s+(.+)$/i);
  return m ? m[1].trim() : null;
}

module.exports = { readBody, readJSON, sendJSON, normalizeEmail, isEmail, getToken, getBearerToken: getToken };
