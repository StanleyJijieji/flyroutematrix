'use strict';
/*
 * 通用 CRUD —— 由 resources 清单驱动，参数化查询，资源名白名单
 */
const { all, get, run, nowISO } = require('./db');
const { sendJSON } = require('./http');
const { RESOURCES } = require('./resources');

function resolve(resource) {
  const r = RESOURCES[resource];
  if (!r) return null;
  return r;
}

// GET /api/admin/:resource?search=&page=&limit=
async function list(req, res, resource, query) {
  const r = resolve(resource);
  if (!r) return sendJSON(res, 404, { ok: false, error: '未知资源' });
  const page = Math.max(1, parseInt(query.page) || 1);
  const limit = Math.min(10000, Math.max(1, parseInt(query.limit) || 50));
  const offset = (page - 1) * limit;
  const search = (query.search || '').trim();

  // 构建 WHERE 条件：搜索 + 列精确过滤
  const conditions = [];
  const params = [];

  if (search && r.search.length) {
    conditions.push('(' + r.search.map(c => `${c} LIKE ?`).join(' OR ') + ')');
    params.push(...r.search.map(() => `%${search}%`));
  }

  // 列精确过滤：任何匹配 cols 的 query 参数（排除分页/搜索参数）
  // 支持 __notnull=1 和 __null=1 后缀进行空值筛选
  // 支持 __in=a,b,c 后缀进行 IN 过滤
  const reserved = new Set(['page', 'limit', 'search']);
  for (const [k, v] of Object.entries(query)) {
    if (reserved.has(k)) continue;
    if (k.endsWith('__notnull') && v === '1') {
      const col = k.slice(0, -9);  // '__notnull' = 9 chars
      if (r.cols.includes(col)) conditions.push(`(${col} IS NOT NULL AND ${col} != '')`);
    } else if (k.endsWith('__null') && v === '1') {
      const col = k.slice(0, -6);  // '__null' = 6 chars
      if (r.cols.includes(col)) conditions.push(`(${col} IS NULL OR ${col} = '')`);
    } else if (k.endsWith('__in') && typeof v === 'string') {
      const col = k.slice(0, -4);  // '__in' = 4 chars
      if (r.cols.includes(col) && v) {
        const vals = v.split(',').map(s => s.trim()).filter(Boolean);
        if (vals.length) {
          conditions.push(`${col} IN (${vals.map(() => '?').join(',')})`);
          params.push(...vals);
        }
      }
    } else if (r.cols.includes(k) && v !== undefined && v !== '') {
      conditions.push(`${k} = ?`);
      params.push(v);
    }
  }

  const where = conditions.length ? ' WHERE ' + conditions.join(' AND ') : '';
  const total = get(`SELECT COUNT(*) c FROM ${r.table}${where}`, ...params).c;
  const rows = all(`SELECT * FROM ${r.table}${where} ORDER BY ${r.pk} LIMIT ? OFFSET ?`, ...params, limit, offset);
  return sendJSON(res, 200, { ok: true, data: rows, total, page, limit });
}

// POST /api/admin/:resource
async function create(req, res, resource, body) {
  const r = resolve(resource);
  if (!r) return sendJSON(res, 404, { ok: false, error: '未知资源' });
  const cols = r.cols.filter(c => body[c] !== undefined);
  if (!cols.length) return sendJSON(res, 400, { ok: false, error: '无有效字段' });
  // city_metrics.updated_at 默认填
  if (r.table === 'city_metrics' && !cols.includes('updated_at')) cols.push('updated_at');
  const vals = cols.map(c => c === 'updated_at' && body[c] === undefined ? nowISO() : body[c]);
  const placeholders = cols.map(() => '?').join(',');
  try {
    const result = run(`INSERT INTO ${r.table} (${cols.join(',')}) VALUES (${placeholders})`, ...vals);
    return sendJSON(res, 201, { ok: true, id: result.lastInsertRowid });
  } catch (e) {
    return sendJSON(res, 400, { ok: false, error: e.message });
  }
}

// PUT /api/admin/:resource/:id
async function update(req, res, resource, id, body) {
  const r = resolve(resource);
  if (!r) return sendJSON(res, 404, { ok: false, error: '未知资源' });
  const cols = r.cols.filter(c => body[c] !== undefined);
  if (!cols.length) return sendJSON(res, 400, { ok: false, error: '无有效字段' });
  const sets = cols.map(c => `${c}=?`).join(',');
  const vals = cols.map(c => body[c]);
  try {
    const result = run(`UPDATE ${r.table} SET ${sets} WHERE ${r.pk}=?`, ...vals, id);
    if (result.changes === 0) return sendJSON(res, 404, { ok: false, error: '未找到记录' });
    return sendJSON(res, 200, { ok: true, changes: result.changes });
  } catch (e) {
    return sendJSON(res, 400, { ok: false, error: e.message });
  }
}

// DELETE /api/admin/:resource/:id
async function remove(req, res, resource, id) {
  const r = resolve(resource);
  if (!r) return sendJSON(res, 404, { ok: false, error: '未知资源' });
  try {
    const result = run(`DELETE FROM ${r.table} WHERE ${r.pk}=?`, id);
    if (result.changes === 0) return sendJSON(res, 404, { ok: false, error: '未找到记录' });
    return sendJSON(res, 200, { ok: true, changes: result.changes });
  } catch (e) {
    // 外键约束等：FOREIGN KEY constraint failed / SQLITE_CONSTRAINT
    const msg = String(e.message || e);
    if (/constraint/i.test(msg)) {
      return sendJSON(res, 400, { ok: false, error: '存在关联记录，无法删除（外键约束）', detail: msg });
    }
    return sendJSON(res, 400, { ok: false, error: msg });
  }
}

// GET /api/admin/docs —— API 表文档（用户需求 #4）
async function docs(req, res) {
  return sendJSON(res, 200, { ok: true, resources: RESOURCES });
}

module.exports = { list, create, update, remove, docs };
