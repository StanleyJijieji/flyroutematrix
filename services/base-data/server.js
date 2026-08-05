'use strict';
/*
 * 集解综合管理后台 · 主服务
 * base.db 唯一 writer；admin 独立账户（HMAC 令牌）；通用 CRUD + API 表文档。
 * 各业务只读直连 base.db，不调本服务（ADR-0006）。
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { sendJSON, corsHeaders, readJSON } = require('./lib/http');
const adminAuth = require('./lib/admin-auth');
const crud = require('./lib/crud');
const { RESOURCES } = require('./lib/resources');
const userDb = require('./lib/user-db');
const publicApi = require('./lib/public-api');

const PORT = process.env.PORT || 3002;
const HOST = process.env.HOST || '0.0.0.0';
const FRONTEND_DIST = path.join(__dirname, 'frontend', 'dist');

adminAuth.seedDefaultAdmin();

async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;
  const segs = pathname.split('/').filter(Boolean);

  // 非/API：托管 admin 前端静态文件（C2 产物）；SPA fallback 到 index.html
  if (segs[0] !== 'api') {
    if (req.method === 'GET') {
      // 七牛 logo 图片反代（解决 HTTPS 混合内容问题）
      if (segs[0] === 'logos') {
        const qiniuUrl = `http://pics.jijieji.com${pathname}`;
        const proxyReq = http.request(qiniuUrl, { method: 'GET' }, proxyRes => {
          res.writeHead(proxyRes.statusCode || 200, {
            'Content-Type': proxyRes.headers['content-type'] || 'image/png',
            'Cache-Control': 'public, max-age=86400',
          });
          proxyRes.pipe(res);
        });
        proxyReq.on('error', () => {
          res.writeHead(502, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: '图片代理失败' }));
        });
        return proxyReq.end();
      }
      // 尝试精确匹配静态文件（防止路径穿越）
      const safe = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
      const filePath = path.join(FRONTEND_DIST, safe);
      if (filePath.startsWith(FRONTEND_DIST) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath);
        const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
        res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' });
        return res.end(fs.readFileSync(filePath));
      }
      // SPA fallback
      const idx = path.join(FRONTEND_DIST, 'index.html');
      if (fs.existsSync(idx)) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(fs.readFileSync(idx));
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<meta charset="utf-8"><title>base-data admin</title><p>admin 前端未构建。运行 <code>cd frontend && npm run build</code>。API 文档见 <code>GET /api/admin/docs</code>。</p>');
    }
    return sendJSON(res, 404, { ok: false, error: '未找到' });
  }

  // /api/public/*  公开只读、无 admin 鉴权（ADR-0010）
  if (segs[0] === 'api' && segs[1] === 'public') {
    const rest = segs.slice(2);
    if (rest[0] === 'exchange' && rest[1] === 'convert' && req.method === 'GET') return publicApi.exchangeConvert(req, res, Object.fromEntries(url.searchParams));
    if (rest[0] === 'exchange' && rest[1] === 'rate' && req.method === 'GET') return publicApi.exchangeRate(req, res, Object.fromEntries(url.searchParams));
    if (rest[0] === 'flights' && req.method === 'GET') return publicApi.flights(req, res, Object.fromEntries(url.searchParams));
    if (rest[0] === 'airports' && rest[1] === 'search' && req.method === 'GET') return publicApi.searchAirports(req, res, Object.fromEntries(url.searchParams));
    if (rest[0] === 'upload' && req.method === 'POST') return publicApi.upload(req, res);
    return sendJSON(res, 404, { ok: false, error: '未找到' });
  }

  // /api/admin/*
  if (segs[1] !== 'admin') return sendJSON(res, 404, { ok: false, error: '未找到' });
  const rest = segs.slice(2);

  if (rest.length === 1 && rest[0] === 'health' && req.method === 'GET') {
    return sendJSON(res, 200, { ok: true, service: 'base-data', tables: Object.keys(RESOURCES) });
  }
  if (rest.length === 1 && rest[0] === 'login' && req.method === 'POST') {
    return adminAuth.login(req, res);
  }
  if (rest.length === 1 && rest[0] === 'me' && req.method === 'GET') {
    return adminAuth.me(req, res);
  }
  if (rest.length === 1 && rest[0] === 'docs' && req.method === 'GET') {
    return adminAuth.requireAdmin(crud.docs)(req, res);
  }

  // 用户管理（读 user-center 的 users.db）
  if (rest.length === 1 && rest[0] === 'users' && req.method === 'GET') {
    return adminAuth.requireAdmin(handleListUsers)(req, res, Object.fromEntries(url.searchParams));
  }
  if (rest.length === 2 && rest[0] === 'users' && rest[1] === 'reset-password' && req.method === 'POST') {
    return adminAuth.requireAdmin(handleResetPassword)(req, res);
  }
  // 更新用户信息
  if (rest.length === 2 && rest[0] === 'users' && req.method === 'PUT') {
    const body = await readJSON(req);
    const ok = userDb.updateUser(Number(rest[1]), body);
    res.writeHead(ok ? 200 : 404, { 'content-type': 'application/json' });
    res.end(JSON.stringify(ok ? { ok: true } : { ok: false, error: '用户不存在' }));
    return;
  }

  const resource = rest[0];
  const isResource = resource && Object.prototype.hasOwnProperty.call(RESOURCES, resource);

  // /api/admin/:resource  (GET list / POST create)
  if (isResource && rest.length === 1) {
    if (req.method === 'GET') return adminAuth.requireAdmin(crud.list)(req, res, resource, Object.fromEntries(url.searchParams));
    if (req.method === 'POST') {
      const body = await readJSON(req);
      return adminAuth.requireAdmin(crud.create)(req, res, resource, body);
    }
  }
  // /api/admin/:resource/:id  (PUT / DELETE)
  if (isResource && rest.length === 2) {
    const id = rest[1];
    if (req.method === 'PUT') {
      const body = await readJSON(req);
      return adminAuth.requireAdmin(crud.update)(req, res, resource, id, body);
    }
    if (req.method === 'DELETE') return adminAuth.requireAdmin(crud.remove)(req, res, resource, id);
  }

  return sendJSON(res, 404, { ok: false, error: '未找到' });
}

async function handleListUsers(req, res, query) {
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(500, Math.max(1, parseInt(query.limit) || 50));
  const search = (query.search || '').trim();
  try {
    const { rows, total } = userDb.listUsers({ page, limit, search });
    return sendJSON(res, 200, { ok: true, data: rows, total, page, limit });
  } catch (e) {
    return sendJSON(res, 500, { ok: false, error: '读取用户数据失败: ' + e.message });
  }
}

async function handleResetPassword(req, res) {
  const { userId, newPassword } = await readJSON(req);
  if (!userId || !newPassword || newPassword.length < 6) {
    return sendJSON(res, 400, { ok: false, error: '用户ID和新密码必填，密码至少6位' });
  }
  try {
    const ok = userDb.resetPassword(userId, newPassword);
    if (!ok) return sendJSON(res, 404, { ok: false, error: '用户不存在' });
    return sendJSON(res, 200, { ok: true });
  } catch (e) {
    return sendJSON(res, 500, { ok: false, error: '重置密码失败: ' + e.message });
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, corsHeaders(req)); res.end(); return; }
  // 统一加 CORS
  const origWriteHead = res.writeHead.bind(res);
  res.writeHead = (code, headers) => origWriteHead(code, { ...corsHeaders(req), ...(headers || {}) });
  try { await handle(req, res); }
  catch (e) {
    console.error('服务器错误:', e);
    if (!res.headersSent) sendJSON(res, 500, { ok: false, error: '服务器内部错误' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`集解综合管理后台已启动: http://localhost:${PORT}`);
  console.log(`  admin API: /api/admin/*   文档: GET /api/admin/docs`);
  console.log(`  迁移旧数据: npm run migrate`);
});
