'use strict';
/*
 * 用户中心 · HTTP 工具（照搬 sparrow，去掉 session cookie——JWT 不需要）
 */
const crypto = require('node:crypto');

const BODY_LIMIT = 10 * 1024 * 1024;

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

function sendJSON(res, code, obj, extraHeaders = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders });
  res.end(body);
}

function genCode() {
  return String(Math.floor(Math.random() * 1000000)).padStart(6, '0');
}

function normalizeEmail(email) {
  if (typeof email !== 'string') return '';
  return email.trim().toLowerCase();
}

function isEmail(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s); }

function parseCookies(header) {
  const cookies = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    cookies[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  }
  return cookies;
}

function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64);
  return salt.toString('hex') + ':' + hash.toString('hex');
}

function verifyPassword(pw, stored) {
  if (typeof stored !== 'string') return false;
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const salt = Buffer.from(parts[0], 'hex');
  const hash = Buffer.from(parts[1], 'hex');
  if (hash.length !== 64) return false;
  const computed = crypto.scryptSync(pw, salt, 64);
  return crypto.timingSafeEqual(hash, computed);
}

function getBearerToken(req) {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
}

/** 从 Cookie 头读 token（ADR-0009 cookie 传输） */
function getCookieToken(req) {
  const cookies = parseCookies(req.headers.cookie);
  return cookies.token || null;
}

// ---- CORS ----
// 业务前端跨域调用户中心（credentials 模式）。ALLOWED_ORIGINS 逗号分隔，不能用 *。
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);

function corsHeaders(req) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    return {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
  }
  return {};
}

// ---- Auth Cookie（ADR-0009）----
function buildCookie(value, maxAge) {
  const parts = [`token=${value}`, 'Path=/', `Max-Age=${maxAge}`, 'SameSite=Lax', 'HttpOnly'];
  const domain = process.env.COOKIE_DOMAIN;
  if (domain) parts.push(`Domain=${domain}`);
  if (process.env.COOKIE_SECURE !== 'false') parts.push('Secure');
  return parts.join('; ');
}

/** 签发 token 到 httpOnly cookie（跨子域共享） */
function setAuthCookie(res, token) {
  res.setHeader('Set-Cookie', buildCookie(token, 604800));
}

/** 清除 token cookie（logout） */
function clearAuthCookie(res) {
  res.setHeader('Set-Cookie', buildCookie('', 0));
}

module.exports = {
  readBody, readJSON, sendJSON,
  genCode, normalizeEmail, isEmail, parseCookies,
  hashPassword, verifyPassword, getBearerToken, getCookieToken, corsHeaders,
  setAuthCookie, clearAuthCookie,
};
