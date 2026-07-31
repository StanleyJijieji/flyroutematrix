'use strict';
/*
 * 认证模块（照搬 sparrow ADR-0003：邮箱验证码注册 + 密码登录 + session cookie）
 * 共用 sparrow 账户体系：ATTACH sparrow/workspace.db，login 查 sparrow.users
 */

const path = require('node:path');
const fs = require('node:fs');
const { db, get, run, nowISO } = require('./db');
const {
  readJSON, sendJSON, genCode, randomSid, normalizeEmail, isEmail,
  hashPassword, verifyPassword, setSessionCookie, clearSessionCookie
} = require('./http');

const ROOT = path.join(__dirname, '..');
const CODE_TTL_MS = 10 * 60 * 1000;
const CODE_COOLDOWN_MS = 60 * 1000;

// ---- ATTACH sparrow DB ----
const SPARROW_DB = path.join(ROOT, '..', 'sparrow', 'data', 'workspace.db');
let sparrowAttached = false;
try {
  if (fs.existsSync(SPARROW_DB)) {
    db.exec(`ATTACH DATABASE '${SPARROW_DB}' AS sparrow`);
    sparrowAttached = true;
    console.log('✅ 已连接 sparrow 账户库:', SPARROW_DB);
  } else {
    console.warn('⚠️ 未找到 sparrow DB，账户独立运行:', SPARROW_DB);
  }
} catch (e) {
  console.warn('⚠️ ATTACH sparrow DB 失败:', e.message);
}

// ---- 跨库用户查询 ----
// 查用户：先查 sparrow，再查本地
function findUserByEmail(email) {
  if (sparrowAttached) {
    const row = get('SELECT * FROM sparrow.users WHERE email=?', email);
    if (row) return { ...row, source: 'sparrow' };
  }
  const local = get('SELECT * FROM users WHERE email=?', email);
  return local ? { ...local, source: 'local' } : null;
}

// 注册用户：两边都写
function createUser(email, passwordHash) {
  // 本地库
  const result = run('INSERT INTO users (email,password_hash,created_at) VALUES (?,?,?)', email, passwordHash, nowISO());
  // sparrow 库（如果已连接且不存在）
  if (sparrowAttached) {
    try {
      run('INSERT INTO sparrow.users (email,password_hash,created_at) VALUES (?,?,?)', email, passwordHash, nowISO());
    } catch (e) { /* 可能已存在，忽略 */ }
  }
  return result.lastInsertRowid;
}

// ---- 邮件服务 ----
let transporter = null, mailFrom = null;
try {
  const cfgPath = path.join(ROOT, 'email.config.json');
  if (fs.existsSync(cfgPath)) {
    const nodemailer = require('nodemailer');
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    transporter = nodemailer.createTransport({
      host: cfg.host, port: cfg.port, secure: cfg.secure,
      auth: { user: cfg.user, pass: cfg.pass }
    });
    mailFrom = cfg.from;
  } else {
    console.warn('⚠️ 未找到 email.config.json，邮件接口将返回错误');
  }
} catch (e) { console.warn('⚠️ 邮件服务初始化失败:', e.message); }

async function sendMail(to, subject, html) {
  if (!transporter) throw new Error('邮件服务未配置');
  await transporter.sendMail({ from: mailFrom, to, subject, html });
}

// ---- 邮件模板 ----
function mailTemplate(title, code, color, bg) {
  return {
    subject: `【航线矩阵】${title}`,
    html: `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#f6f7f9;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif;">
<div style="max-width:480px;margin:0 auto;padding:32px 24px;">
<div style="background:#fff;border-radius:12px;padding:32px 28px;box-shadow:0 2px 8px rgba(0,0,0,.05);">
<h1 style="font-size:20px;color:#1f2937;text-align:center;margin:0 0 14px;">航线矩阵 · ${title}</h1>
<div style="background:${bg};border:1px dashed ${color};border-radius:10px;padding:22px 0;text-align:center;margin:0 0 24px;">
<span style="font-size:34px;font-weight:700;letter-spacing:10px;color:${color};">${code}</span>
</div>
<p style="font-size:13px;color:#6b7280;text-align:center;margin:0;">验证码 10 分钟内有效</p>
</div></div></body></html>`
  };
}

// ---- session 工具 ----
// session 存本地，但 user_email 用于跨库识别用户
function getSession(req) {
  const { parseCookies } = require('./http');
  const sid = parseCookies(req.headers.cookie).sid;
  if (!sid) return null;
  const row = get('SELECT user_email FROM sessions WHERE sid = ?', sid);
  return row ? row.user_email : null;
}

function requireAuth(req, res) {
  const userEmail = getSession(req);
  if (!userEmail) { sendJSON(res, 401, { ok: false, error: '未登录' }); return null; }
  return userEmail;
}

// ---- 防刷 / 校验码 ----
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

// ---- 路由处理 ----

async function sendRegisterCode(req, res) {
  const { email } = await readJSON(req);
  const e = normalizeEmail(email);
  if (!e || !isEmail(e)) return sendJSON(res, 400, { ok: false, error: '邮箱格式不正确' });
  if (findUserByEmail(e)) return sendJSON(res, 400, { ok: false, error: '该邮箱已注册' });
  if (recentCodeExists(e, 'register')) return sendJSON(res, 429, { ok: false, error: '请求过于频繁,请60秒后再试' });
  const code = genCode();
  storeCode(e, code, 'register');
  if (!transporter) {
    return sendJSON(res, 200, { ok: true, message: '验证码已发送', devCode: code });
  }
  try {
    const m = mailTemplate('注册验证码', code, '#15803d', '#f0fdf4');
    await sendMail(e, m.subject, m.html);
  } catch (err) { return sendJSON(res, 500, { ok: false, error: '验证码发送失败' }); }
  return sendJSON(res, 200, { ok: true, message: '验证码已发送' });
}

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
  createUser(e, hashPassword(pw));
  run('UPDATE verify_codes SET used=1 WHERE id=?', codeRow.id);
  const sid = randomSid();
  run('INSERT INTO sessions (sid,user_email,created_at) VALUES (?,?,?)', sid, e, nowISO());
  setSessionCookie(res, sid);
  return sendJSON(res, 200, { ok: true });
}

async function login(req, res) {
  const { email, password } = await readJSON(req);
  const e = normalizeEmail(email);
  const pw = String(password || '');
  if (!e || !isEmail(e)) return sendJSON(res, 400, { ok: false, error: '邮箱格式不正确' });
  const user = findUserByEmail(e);
  if (!user || !verifyPassword(pw, user.password_hash)) return sendJSON(res, 401, { ok: false, error: '邮箱或密码错误' });
  const sid = randomSid();
  run('INSERT INTO sessions (sid,user_email,created_at) VALUES (?,?,?)', sid, e, nowISO());
  setSessionCookie(res, sid);
  return sendJSON(res, 200, { ok: true });
}

async function logout(req, res) {
  const { parseCookies } = require('./http');
  await require('./http').readBody(req);
  const sid = parseCookies(req.headers.cookie).sid;
  if (sid) run('DELETE FROM sessions WHERE sid=?', sid);
  clearSessionCookie(res);
  return sendJSON(res, 200, { ok: true });
}

async function sendResetCode(req, res) {
  const { email } = await readJSON(req);
  const e = normalizeEmail(email);
  const msg = '若该邮箱已注册,验证码已发送';
  if (!e || !isEmail(e)) return sendJSON(res, 200, { ok: true, message: msg });
  if (!findUserByEmail(e)) return sendJSON(res, 200, { ok: true, message: msg });
  if (recentCodeExists(e, 'reset')) return sendJSON(res, 429, { ok: false, error: '请求过于频繁,请60秒后再试' });
  const code = genCode();
  storeCode(e, code, 'reset');
  if (!transporter) {
    return sendJSON(res, 200, { ok: true, message: msg, devCode: code });
  }
  try {
    const m = mailTemplate('找回密码验证码', code, '#c2410c', '#fff7ed');
    await sendMail(e, m.subject, m.html);
  } catch (err) { /* 防枚举：不暴露发送失败 */ }
  return sendJSON(res, 200, { ok: true, message: msg });
}

async function resetPassword(req, res) {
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
  const newHash = hashPassword(pw);
  // 更新两边
  if (user.source === 'sparrow' || sparrowAttached) {
    try { run('UPDATE sparrow.users SET password_hash=? WHERE email=?', newHash, e); } catch { /* ignore */ }
  }
  if (user.source === 'local') {
    run('UPDATE users SET password_hash=? WHERE id=?', newHash, user.id);
  }
  run('UPDATE verify_codes SET used=1 WHERE id=?', codeRow.id);
  return sendJSON(res, 200, { ok: true });
}

async function me(req, res) {
  const userEmail = getSession(req);
  if (!userEmail) return sendJSON(res, 200, { ok: true, user: null });
  const user = findUserByEmail(userEmail);
  return sendJSON(res, 200, { ok: true, user: user ? { email: user.email, created_at: user.created_at } : { email: userEmail } });
}

module.exports = {
  getSession, requireAuth,
  sendRegisterCode, register, login, logout, sendResetCode, resetPassword, me
};
