'use strict';
/*
 * 用户中心 · 认证路由
 * 邮箱验证码注册 + 密码登录 + 验证码改密。成功签发 JWT（Ed25519），业务本地验签。
 * 无 session（ADR-0005）。无 sparrow 耦合——user-center 即唯一用户库。
 */
const path = require('node:path');
const fs = require('node:fs');
const { get, run, nowISO } = require('./db');
const {
  readJSON, sendJSON, genCode, normalizeEmail, isEmail,
  hashPassword, verifyPassword, getBearerToken,
  setAuthCookie, clearAuthCookie, getCookieToken,
} = require('./http');
const { signToken, verifyToken } = require('../../../packages/contracts/jwt');
const { privateKey, publicKey: pubKeyPem } = require('./keys');

const ROOT = path.join(__dirname, '..');
const CODE_TTL_MS = 10 * 60 * 1000;
const CODE_COOLDOWN_MS = 60 * 1000;

// ---- 邮件服务 ----
let transporter = null, mailFrom = null;
try {
  const cfgPath = path.join(ROOT, 'email.config.json');
  if (fs.existsSync(cfgPath)) {
    const nodemailer = require('nodemailer');
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    transporter = nodemailer.createTransport({
      host: cfg.host, port: cfg.port, secure: cfg.secure,
      auth: { user: cfg.user, pass: cfg.pass },
    });
    mailFrom = cfg.from;
  } else {
    console.warn('⚠️ 未找到 email.config.json，验证码将以 devCode 返回');
  }
} catch (e) { console.warn('⚠️ 邮件服务初始化失败:', e.message); }

async function sendMail(to, subject, html) {
  if (!transporter) throw new Error('邮件服务未配置');
  await transporter.sendMail({ from: mailFrom, to, subject, html });
}

function mailTemplate(title, code, color, bg) {
  return {
    subject: `【jijieji】${title}`,
    html: `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#f6f7f9;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif;">
<div style="max-width:480px;margin:0 auto;padding:32px 24px;">
<div style="background:#fff;border-radius:12px;padding:32px 28px;box-shadow:0 2px 8px rgba(0,0,0,.05);">
<h1 style="font-size:20px;color:#1f2937;text-align:center;margin:0 0 14px;">jijieji · ${title}</h1>
<div style="background:${bg};border:1px dashed ${color};border-radius:10px;padding:22px 0;text-align:center;margin:0 0 24px;">
<span style="font-size:34px;font-weight:700;letter-spacing:10px;color:${color};">${code}</span>
</div>
<p style="font-size:13px;color:#6b7280;text-align:center;margin:0;">验证码 10 分钟内有效</p>
</div></div></body></html>`,
  };
}

// ---- 用户 / 验证码 工具 ----
function findUserByEmail(email) {
  return get('SELECT * FROM users WHERE email=?', email);
}
function createUser(email, passwordHash) {
  const r = run('INSERT INTO users (email,password_hash,created_at) VALUES (?,?,?)', email, passwordHash, nowISO());
  return r.lastInsertRowid;
}
function recentCodeExists(email, type) {
  const row = get('SELECT created_at FROM verify_codes WHERE email=? AND type=? ORDER BY id DESC LIMIT 1', email, type);
  if (!row) return false;
  return (Date.now() - new Date(row.created_at).getTime()) < CODE_COOLDOWN_MS;
}
function findValidCode(email, code, type) {
  return get('SELECT id FROM verify_codes WHERE email=? AND code=? AND type=? AND used=0 AND expires_at>? ORDER BY id DESC LIMIT 1',
    email, code, type, nowISO());
}
function storeCode(email, code, type) {
  const now = new Date();
  run('INSERT INTO verify_codes (email,code,type,expires_at,used,created_at) VALUES (?,?,?,?,0,?)',
    email, code, type, new Date(now.getTime() + CODE_TTL_MS).toISOString(), now.toISOString());
}

function issueToken(user) {
  return signToken({ user_id: user.id, email: user.email }, privateKey);
}

// ---- 路由处理 ----

// POST /api/auth/send-code  {email, type:'register'|'reset'}
async function sendCode(req, res) {
  const { email, type } = await readJSON(req);
  const e = normalizeEmail(email);
  const t = String(type || 'register');
  if (!['register', 'reset'].includes(t)) return sendJSON(res, 400, { ok: false, error: 'type 非法' });
  if (!e || !isEmail(e)) return sendJSON(res, 400, { ok: false, error: '邮箱格式不正确' });
  if (t === 'register' && findUserByEmail(e)) return sendJSON(res, 400, { ok: false, error: '该邮箱已注册' });
  if (recentCodeExists(e, t)) return sendJSON(res, 429, { ok: false, error: '请求过于频繁,请60秒后再试' });
  const code = genCode();
  storeCode(e, code, t);
  // 改密防枚举：不暴露邮箱是否存在
  const resetMsg = '若该邮箱已注册,验证码已发送';
  if (!transporter) {
    return sendJSON(res, 200, { ok: true, message: t === 'reset' ? resetMsg : '验证码已发送', devCode: code });
  }
  try {
    const m = mailTemplate(
      t === 'register' ? '注册验证码' : '找回密码验证码',
      code,
      t === 'register' ? '#15803d' : '#c2410c',
      t === 'register' ? '#f0fdf4' : '#fff7ed',
    );
    await sendMail(e, m.subject, m.html);
  } catch { /* 防枚举：不暴露发送失败 */ }
  return sendJSON(res, 200, { ok: true, message: t === 'reset' ? resetMsg : '验证码已发送' });
}

// POST /api/auth/register  {email, code, password}
async function register(req, res) {
  const { email, code, password } = await readJSON(req);
  const e = normalizeEmail(email);
  const c = String(code || '').trim();
  const pw = String(password || '');
  if (!e || !isEmail(e)) return sendJSON(res, 400, { ok: false, error: '邮箱格式不正确' });
  if (!c) return sendJSON(res, 400, { ok: false, error: '验证码不能为空' });
  if (pw.length < 6) return sendJSON(res, 400, { ok: false, error: '密码至少6位' });
  const codeRow = findValidCode(e, c, 'register');
  if (!codeRow) return sendJSON(res, 400, { ok: false, error: '验证码错误或已过期' });
  if (findUserByEmail(e)) return sendJSON(res, 400, { ok: false, error: '该邮箱已注册' });
  const id = createUser(e, hashPassword(pw));
  run('UPDATE verify_codes SET used=1 WHERE id=?', codeRow.id);
  const token = issueToken({ id, email: e });
  setAuthCookie(res, token);
  return sendJSON(res, 200, { ok: true, user: { id, email: e } });
}

// POST /api/auth/login  {email, password}
async function login(req, res) {
  const { email, password } = await readJSON(req);
  const e = normalizeEmail(email);
  const pw = String(password || '');
  if (!e || !isEmail(e)) return sendJSON(res, 400, { ok: false, error: '邮箱格式不正确' });
  const user = findUserByEmail(e);
  if (!user || !verifyPassword(pw, user.password_hash)) return sendJSON(res, 401, { ok: false, error: '邮箱或密码错误' });
  run('UPDATE users SET last_login_at = ? WHERE id = ?', nowISO(), user.id);
  const token = issueToken(user);
  setAuthCookie(res, token);
  return sendJSON(res, 200, { ok: true, user: { id: user.id, email: user.email } });
}

// POST /api/auth/reset  {email, code, newPassword}
async function reset(req, res) {
  const { email, code, newPassword } = await readJSON(req);
  const e = normalizeEmail(email);
  const c = String(code || '').trim();
  const pw = String(newPassword || '');
  if (!e || !isEmail(e)) return sendJSON(res, 400, { ok: false, error: '邮箱格式不正确' });
  if (!c) return sendJSON(res, 400, { ok: false, error: '验证码不能为空' });
  if (pw.length < 6) return sendJSON(res, 400, { ok: false, error: '密码至少6位' });
  const codeRow = findValidCode(e, c, 'reset');
  if (!codeRow) return sendJSON(res, 400, { ok: false, error: '验证码错误或已过期' });
  const user = findUserByEmail(e);
  if (!user) return sendJSON(res, 400, { ok: false, error: '该邮箱未注册' });
  run('UPDATE users SET password_hash=? WHERE id=?', hashPassword(pw), user.id);
  run('UPDATE verify_codes SET used=1 WHERE id=?', codeRow.id);
  const token = issueToken(user);
  setAuthCookie(res, token);
  return sendJSON(res, 200, { ok: true, user: { id: user.id, email: user.email } });
}

// GET /api/auth/public-key  → 供各业务一次性拉取公钥并本地缓存（运行时不再依赖 user-center）
async function publicKey(req, res) {
  return sendJSON(res, 200, { ok: true, publicKey: pubKeyPem });
}

// GET /api/auth/me  (Cookie: token=<jwt> 或 Authorization: Bearer <token>)  → 验令牌返用户
async function me(req, res) {
  const token = getCookieToken(req) || getBearerToken(req);
  if (!token) return sendJSON(res, 200, { ok: true, user: null });
  try {
    const p = verifyToken(token, pubKeyPem);
    return sendJSON(res, 200, { ok: true, user: { id: p.user_id, email: p.email } });
  } catch {
    return sendJSON(res, 401, { ok: false, error: '令牌无效或已过期' });
  }
}

// POST /api/auth/logout  → 清除 token cookie
async function logout(req, res) {
  clearAuthCookie(res);
  return sendJSON(res, 200, { ok: true });
}

// GET /api/profile  → 返回当前用户资料
async function getProfile(req, res) {
  const token = getCookieToken(req) || getBearerToken(req);
  if (!token) return sendJSON(res, 401, { ok: false, error: '未登录' });
  let payload;
  try { payload = verifyToken(token, pubKeyPem); }
  catch { return sendJSON(res, 401, { ok: false, error: '未登录' }); }
  const user = get('SELECT id, email, nickname, avatar_url, status, locale, timezone FROM users WHERE id=?', payload.user_id);
  if (!user) return sendJSON(res, 401, { ok: false, error: '未登录' });
  return sendJSON(res, 200, { ok: true, user });
}

// PUT /api/profile  → 更新当前用户资料（nickname/avatar_url/locale/timezone，部分更新）
async function updateProfile(req, res) {
  const token = getCookieToken(req) || getBearerToken(req);
  if (!token) return sendJSON(res, 401, { ok: false, error: '未登录' });
  let payload;
  try { payload = verifyToken(token, pubKeyPem); }
  catch { return sendJSON(res, 401, { ok: false, error: '未登录' }); }
  const body = await readJSON(req);
  const allowed = ['nickname', 'avatar_url', 'locale', 'timezone'];
  const sets = [];
  const vals = [];
  for (const f of allowed) {
    if (body[f] !== undefined) {
      sets.push(`${f}=?`);
      vals.push(body[f]);
    }
  }
  if (sets.length) {
    sets.push('updated_at=?');
    vals.push(nowISO(), payload.user_id);
    run(`UPDATE users SET ${sets.join(', ')} WHERE id=?`, ...vals);
  }
  const user = get('SELECT id, email, nickname, avatar_url, status, locale, timezone FROM users WHERE id=?', payload.user_id);
  return sendJSON(res, 200, { ok: true, user });
}

// POST /api/auth/change-password  → 校验当前密码后修改密码
async function changePassword(req, res) {
  const token = getCookieToken(req) || getBearerToken(req);
  if (!token) return sendJSON(res, 401, { ok: false, error: '未登录' });
  let payload;
  try { payload = verifyToken(token, pubKeyPem); }
  catch { return sendJSON(res, 401, { ok: false, error: '未登录' }); }
  const { currentPassword, newPassword } = await readJSON(req);
  const user = get('SELECT * FROM users WHERE id=?', payload.user_id);
  if (!user) return sendJSON(res, 401, { ok: false, error: '未登录' });
  if (!verifyPassword(String(currentPassword || ''), user.password_hash)) {
    return sendJSON(res, 400, { ok: false, error: '当前密码错误' });
  }
  if (String(newPassword || '').length < 6) {
    return sendJSON(res, 400, { ok: false, error: '密码至少6位' });
  }
  run('UPDATE users SET password_hash=?, updated_at=? WHERE id=?', hashPassword(String(newPassword)), nowIso(), payload.user_id);
  return sendJSON(res, 200, { ok: true });
}

module.exports = { sendCode, register, login, reset, publicKey, me, logout, getProfile, updateProfile, changePassword };
