'use strict';
/*
 * 用户中心 · 主服务
 * 零依赖（除 nodemailer）node:http。签发 JWT，各业务本地验签（ADR-0005）。
 */
const http = require('node:http');
const { readJSON, sendJSON, corsHeaders } = require('./lib/http');
const auth = require('./lib/auth');

const PORT = process.env.PORT || 3001;
const HOST = process.env.HOST || '0.0.0.0';

const routes = [
  ['POST', '/api/auth/send-code',   auth.sendCode],
  ['POST', '/api/auth/register',    auth.register],
  ['POST', '/api/auth/login',       auth.login],
  ['POST', '/api/auth/reset',       auth.reset],
  ['POST', '/api/auth/logout',      auth.logout],
  ['GET',  '/api/auth/public-key',  auth.publicKey],
  ['GET',  '/api/auth/me',          auth.me],
  ['POST', '/api/auth/change-password', auth.changePassword],
  ['GET',  '/api/profile',              auth.getProfile],
  ['PUT',  '/api/profile',              auth.updateProfile],
];

async function handle(req, res) {
  let pathname;
  try { pathname = new URL(req.url, 'http://localhost').pathname; }
  catch { return sendJSON(res, 400, { ok: false, error: '请求地址无效' }, corsHeaders(req)); }

  const cors = corsHeaders(req);

  // OPTIONS 预检
  if (req.method === 'OPTIONS') {
    res.writeHead(204, cors); res.end(); return;
  }

  if (pathname === '/api/auth/health') return sendJSON(res, 200, { ok: true, service: 'user-center' }, cors);

  for (const [m, pattern, handler] of routes) {
    if (m === req.method && pattern === pathname) {
      try { return await handler(req, res); }
      catch (e) {
        console.error('处理错误:', e);
        if (!res.headersSent) return sendJSON(res, 500, { ok: false, error: '服务器内部错误' }, cors);
        return;
      }
    }
  }
  return sendJSON(res, 404, { ok: false, error: '未找到' }, cors);
}

const server = http.createServer(async (req, res) => {
  // 给所有响应加 CORS 头
  const cors = corsHeaders(req);
  const origWriteHead = res.writeHead.bind(res);
  res.writeHead = (code, headers) => origWriteHead(code, { ...cors, ...(headers || {}) });
  try { await handle(req, res); }
  catch (e) {
    console.error('服务器错误:', e);
    if (!res.headersSent) sendJSON(res, 500, { ok: false, error: '服务器内部错误' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`用户中心已启动: http://localhost:${PORT}`);
  console.log(`  验签公钥: GET /api/auth/public-key （各业务拉取后本地缓存）`);
});
