'use strict';
/*
 * 航线矩阵 · 主服务器
 * 零依赖（除 nodemailer）的 Node HTTP 服务，照搬 sparrow 架构
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { readJSON, readBody, sendJSON } = require('./lib/http');
const auth = require('./lib/auth');
const domain = require('./lib/domain');
const { solve } = require('./lib/engine');
const { aiPick } = require('./lib/ai');
const { run, nowISO } = require('./lib/db');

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
// [method, pathPattern, handler]  pathPattern 可含 :param
const routes = [
  // 认证
  ['POST', '/api/auth/send-code',     auth.sendRegisterCode],
  ['POST', '/api/auth/register',      auth.register],
  ['POST', '/api/auth/login',         auth.login],
  ['POST', '/api/auth/logout',        auth.logout],
  ['POST', '/api/auth/reset/send-code', auth.sendResetCode],
  ['POST', '/api/auth/reset',         auth.resetPassword],
  ['GET',  '/api/auth/me',            auth.me],

  // 城市（只读，数据来自 airports.csv）
  ['GET',  '/api/cities',             domain.listCities],

  // 机场（只读）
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

// ---- 求解 + AI 终选（需认证）----
async function handleSolve(req, res) {
  const userEmail = auth.requireAuth(req, res);
  if (!userEmail) return;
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
  const userEmail = auth.requireAuth(req, res);
  if (!userEmail) return;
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
  // 先匹配特殊路由
  if (method === 'POST' && pathname === '/api/solve') return { handler: handleSolve, params: {} };
  if (method === 'POST' && pathname === '/api/ai-pick') return { handler: handleAiPick, params: {} };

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

  // 敏感文件拦截
  const relNorm = path.relative(STATIC_DIR, filePath);
  if (relNorm.endsWith('.db') || relNorm.startsWith('data' + path.sep)) {
    res.writeHead(404); res.end('404'); return;
  }

  fs.stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      // SPA 回退：非 API 的 404 返回 index.html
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
    // 注入路径参数到 req（DELETE /api/fares/:id 等）
    req.params = matched.params;
    // 对于带 :param 的路由，手动提取参数传给 handler
    if (req.method === 'DELETE' && pathname.includes('/api/fares/')) {
      const id = pathname.split('/').pop();
      return domain.deleteFare(req, res, id);
    }
    if (req.method === 'DELETE' && pathname.includes('/api/cost-refs/')) {
      const id = pathname.split('/').pop();
      return domain.deleteCostRef(req, res, id);
    }
    return matched.handler(req, res);
  }

  if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(req, res, pathname);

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
