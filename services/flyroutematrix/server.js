'use strict';
/*
 * 航线矩阵 · 主服务器
 * 零依赖 Node HTTP 服务。认证走 JWT 本地验签（user-center 签发），基础数据只读直连 base.db。
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

// 七牛 logo 图片反代（解决 HTTPS 混合内容问题）
function proxyLogo(req, res, pathname) {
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
  proxyReq.end();
}
const { readJSON, readBody, sendJSON, getBearerToken } = require('./lib/http');
const auth = require('./lib/auth');
const domain = require('./lib/domain');
const { solve } = require('./lib/engine');
const { aiPick } = require('./lib/ai');
const { run, nowISO } = require('./lib/db');
const plans = require('./lib/plans');

const ROOT = __dirname;
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';

// 静态文件 MIME
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.map': 'application/json'
};

// ---- 路由表 ----
const routes = [
  // 城市/机场（只读，来自 base.db）
  ['GET',  '/api/cities',             domain.listCities],
  ['GET',  '/api/airports',           domain.listAirports],

  // 票组
  ['GET',  '/api/fares',              domain.listFares],
  ['POST', '/api/fares',              domain.createFare],
  ['DELETE', '/api/fares/:id',        domain.deleteFare],

  // 备用价格
  ['GET',  '/api/cost-refs',          domain.listCostRefs],
  ['POST', '/api/cost-refs',          domain.upsertCostRef],
  ['DELETE', '/api/cost-refs/:id',    domain.deleteCostRef],
];

// GET /api/auth/me —— JWT 本地验签，返回当前用户（供前端确认登录态）
function handleMe(req, res) {
  const token = getBearerToken(req);
  const payload = auth.verifyUser(token);
  if (!payload) return sendJSON(res, 200, { ok: true, user: null });
  return sendJSON(res, 200, { ok: true, user: { id: payload.user_id, email: payload.email } });
}

// ---- 求解 + AI 终选（需认证）----
async function handleSolve(req, res) {
  const payload = auth.requireAuth(req, res);
  if (!payload) return;
  const userEmail = payload.email;
  const params = await readJSON(req);
  console.log('求解参数:', JSON.stringify(params));
  const result = solve(params);
  if (result.error) {
    console.log('求解错误:', result.error);
    return sendJSON(res, 400, { ok: false, error: result.error });
  }
  run('INSERT INTO trips (user_email, params_json, result_json, created_at) VALUES (?,?,?,?)',
    userEmail, JSON.stringify(params), JSON.stringify(result.candidates.slice(0, 3)), nowISO());
  return sendJSON(res, 200, { ok: true, data: result.candidates });
}

async function handleAiPick(req, res) {
  const payload = auth.requireAuth(req, res);
  if (!payload) return;
  const { candidates, tripParams } = await readJSON(req);
  if (!Array.isArray(candidates) || !candidates.length) {
    return sendJSON(res, 400, { ok: false, error: '需要 candidates 数组' });
  }
  const result = await aiPick(candidates, tripParams);
  if (result.error) return sendJSON(res, 500, { ok: false, error: result.error });
  return sendJSON(res, 200, { ok: true, data: result });
}

// ---- 路由匹配 ----
function matchRoute(method, pathname) {
  if (method === 'GET' && pathname === '/api/auth/me') return { handler: handleMe, params: {} };
  if (method === 'POST' && pathname === '/api/solve') return { handler: handleSolve, params: {} };
  if (method === 'POST' && pathname === '/api/ai-pick') return { handler: handleAiPick, params: {} };

  // Plans
  if (method === 'GET' && pathname === '/api/plans') return { handler: plans.list, params: {} };
  if (method === 'POST' && pathname === '/api/plans') return { handler: plans.create, params: {} };
  if (method === 'POST' && pathname.startsWith('/api/plans/') && pathname.endsWith('/search')) {
    const id = pathname.split('/')[3];
    return { handler: plans.search, params: { id } };
  }
  if (method === 'POST' && pathname.startsWith('/api/plans/') && pathname.endsWith('/analyze')) {
    const id = pathname.split('/')[3];
    return { handler: plans.analyze, params: { id } };
  }
  if (method === 'POST' && pathname.match(/^\/api\/plans\/\d+\/fares$/)) {
    const id = pathname.split('/')[3];
    return { handler: plans.createFare, params: { id } };
  }
  if (method === 'DELETE' && pathname.match(/^\/api\/plans\/\d+\/fares\/\d+$/)) {
    const parts = pathname.split('/');
    return { handler: plans.deleteFare, params: { id: parts[3], fareId: parts[5] } };
  }
  if (method === 'GET' && pathname.startsWith('/api/plans/') && pathname !== '/api/plans') {
    const id = pathname.split('/')[3];
    return { handler: plans.getOne, params: { id } };
  }
  if (method === 'PUT' && pathname.startsWith('/api/plans/')) {
    const id = pathname.split('/')[3];
    return { handler: plans.update, params: { id } };
  }
  if (method === 'DELETE' && pathname.startsWith('/api/plans/')) {
    const id = pathname.split('/')[3];
    return { handler: plans.remove, params: { id } };
  }

  for (const [m, pattern, handler] of routes) {
    if (m !== method) continue;
    if (!pattern.includes(':')) {
      if (pattern === pathname) return { handler, params: {} };
    } else {
      const parts = pattern.split('/');
      const pathParts = pathname.split('/');
      if (parts.length !== pathParts.length) continue;
      const params = {};
      let match = true;
      for (let i = 0; i < parts.length; i++) {
        if (parts[i].startsWith(':')) params[parts[i].slice(1)] = decodeURIComponent(pathParts[i]);
        else if (parts[i] !== pathParts[i]) { match = false; break; }
      }
      if (match) return { handler, params: {} };
    }
  }
  return null;
}

// ---- 静态文件托管 ----
const STATIC_DIR = path.join(ROOT, 'frontend', 'dist');

function serveStatic(req, res, pathname) {
  let rel = (pathname === '/' || pathname === '') ? 'index.html' : pathname.replace(/^\/+/, '');
  try { rel = decodeURIComponent(rel); } catch { res.writeHead(400); res.end('400'); return; }

  const filePath = path.resolve(STATIC_DIR, rel);
  if (!filePath.startsWith(STATIC_DIR)) { res.writeHead(403); res.end('403'); return; }

  fs.stat(filePath, (err, stats) => {
    if (!err && stats.isDirectory()) {
      // 目录请求 → 尝试目录下的 index.html
      const dirIdx = path.join(filePath, 'index.html');
      if (fs.existsSync(dirIdx)) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        if (req.method === 'HEAD') { res.end(); return; }
        fs.createReadStream(dirIdx).pipe(res);
        return;
      }
    }
    if (err || !stats.isFile()) {
      if (!pathname.startsWith('/api')) {
        const idx = path.join(STATIC_DIR, 'index.html');
        if (fs.existsSync(idx)) {
          fs.createReadStream(idx).pipe(res);
          return;
        }
      }
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('404');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(filePath).pipe(res);
  });
}

// ---- 主处理 ----
async function handle(req, res) {
  let pathname;
  try { pathname = new URL(req.url, 'http://localhost').pathname; }
  catch { return sendJSON(res, 400, { ok: false, error: '请求地址无效' }); }

  const matched = matchRoute(req.method, pathname);

  if (matched) {
    req.params = matched.params;
    if (req.method === 'DELETE' && pathname.includes('/api/fares/')) {
      const id = pathname.split('/').pop();
      return domain.deleteFare(req, res, id);
    }
    if (req.method === 'DELETE' && pathname.includes('/api/cost-refs/')) {
      const id = pathname.split('/').pop();
      return domain.deleteCostRef(req, res, id);
    }
    return matched.handler(req, res, matched.params);
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    // logo 图片反代
    if (pathname.startsWith('/logos/')) {
      return proxyLogo(req, res, pathname);
    }
    return serveStatic(req, res, pathname);
  }

  sendJSON(res, 404, { ok: false, error: '未找到' });
}

const server = http.createServer(async (req, res) => {
  try { await handle(req, res); }
  catch (e) {
    console.error('服务器错误:', e);
    if (!res.headersSent) {
      if (e instanceof SyntaxError) sendJSON(res, 400, { ok: false, error: '请求格式错误' });
      else sendJSON(res, 500, { ok: false, error: '服务器内部错误' });
    } else res.end();
  }
});

server.listen(PORT, HOST, () => {
  console.log(`航线矩阵已启动: http://localhost:${PORT}`);
  if (!fs.existsSync(path.join(ROOT, 'frontend', 'dist', 'index.html'))) {
    console.log('⚠️ 前端未构建，请先 cd frontend && npm install && npm run build');
  }
});
