'use strict';
/*
 * admin 独立账户体系（与 user-center 正交，存 base.db.admins）
 * HMAC-SHA256 短令牌（12h），admin-secret 首次生成存 data/（不入库）
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { get, run, nowISO } = require('./db');
const { isEmail, normalizeEmail, verifyPassword, hashPassword, getBearerToken, sendJSON } = require('./http');

const SECRET_PATH = path.join(__dirname, '..', 'data', 'admin-secret');
const TTL_SEC = 12 * 60 * 60; // 12 小时
fs.mkdirSync(path.dirname(SECRET_PATH), { recursive: true });

let SECRET;
if (fs.existsSync(SECRET_PATH)) {
  SECRET = Buffer.from(fs.readFileSync(SECRET_PATH, 'utf8'), 'hex');
} else {
  SECRET = crypto.randomBytes(32);
  fs.writeFileSync(SECRET_PATH, SECRET.toString('hex'), { mode: 0o600 });
  console.log('✅ 已生成 admin-secret:', SECRET_PATH);
}

const b64url = (b) => Buffer.from(b).toString('base64url');

function signAdmin(admin) {
  const now = Math.floor(Date.now() / 1000);
  const payload = { admin_id: admin.id, email: admin.email, iat: now, exp: now + TTL_SEC };
  const p = b64url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', SECRET).update(p).digest('base64url');
  return `${p}.${sig}`;
}

function verifyAdmin(token) {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [p, s] = parts;
  const sig = crypto.createHmac('sha256', SECRET).update(p).digest('base64url');
  if (sig !== s) return null;
  let payload;
  try { payload = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')); }
  catch { return null; }
  if (payload.exp && Math.floor(Date.now() / 1000) >= payload.exp) return null;
  return payload;
}

// POST /api/admin/login {email, password}
async function login(req, res) {
  const { email, password } = await require('./http').readJSON(req);
  const e = normalizeEmail(email);
  const pw = String(password || '');
  if (!e || !isEmail(e)) return sendJSON(res, 400, { ok: false, error: '邮箱格式不正确' });
  const admin = get('SELECT * FROM admins WHERE email=?', e);
  if (!admin || !verifyPassword(pw, admin.password_hash)) {
    return sendJSON(res, 401, { ok: false, error: '邮箱或密码错误' });
  }
  return sendJSON(res, 200, { ok: true, token: signAdmin(admin), admin: { id: admin.id, email: admin.email } });
}

// GET /api/admin/me
async function me(req, res) {
  const token = getBearerToken(req);
  const p = verifyAdmin(token);
  if (!p) return sendJSON(res, 200, { ok: true, admin: null });
  return sendJSON(res, 200, { ok: true, admin: { id: p.admin_id, email: p.email } });
}

// 鉴权中间件：失败返 401，成功把 admin 挂到 req
function requireAdmin(handler) {
  return async (req, res, ...args) => {
    const p = verifyAdmin(getBearerToken(req));
    if (!p) return sendJSON(res, 401, { ok: false, error: '未登录或令牌已过期' });
    req.admin = p;
    return handler(req, res, ...args);
  };
}

// 启动时若无 admin，种一个默认（env 可覆盖）
function seedDefaultAdmin() {
  if (get('SELECT COUNT(*) c FROM admins').c > 0) return;
  const email = process.env.ADMIN_BOOTSTRAP_EMAIL || 'admin@jijieji.com';
  const pw = process.env.ADMIN_BOOTSTRAP_PASSWORD || 'admin123';
  run('INSERT INTO admins (email,password_hash,created_at) VALUES (?,?,?)', email, hashPassword(pw), nowISO());
  console.warn('⚠️ 已创建默认 admin（请尽快改密）:', email, '/', pw);
}

module.exports = { login, me, requireAdmin, verifyAdmin, signAdmin, seedDefaultAdmin };
