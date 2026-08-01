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
  const limit = Math.min(500, Math.max(1, parseInt(query.limit) || 50));
  const offset = (page - 1) * limit;
  const search = (query.search || '').trim();
  let where = '', params = [];
  if (search && r.search.length) {
    where = ' WHERE ' + r.search.map(c => `${c} LIKE ?`).join(' OR ');
    params = r.search.map(() => `%${search}%`);
  }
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
