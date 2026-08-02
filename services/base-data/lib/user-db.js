'use strict';
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { hashPassword } = require('./http');

// users.db 位于 user-center 服务目录下
const USER_DB_PATH = path.join(__dirname, '..', '..', 'user-center', 'data', 'users.db');

let userDb = null;

function getDb() {
  if (!userDb) {
    userDb = new DatabaseSync(USER_DB_PATH);
  }
  return userDb;
}

function listUsers({ page = 1, limit = 50, search = '' } = {}) {
  const offset = (page - 1) * limit;
  const db = getDb();
  let where = '';
  const params = [];
  if (search) {
    where = ' WHERE email LIKE ?';
    params.push(`%${search}%`);
  }
  const total = db.prepare(`SELECT COUNT(*) c FROM users${where}`).get(...params).c;
  const rows = db.prepare(`SELECT id, email, created_at, last_login_at FROM users${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(...params, limit, offset);
  return { rows, total };
}

function resetPassword(userId, newPassword) {
  const db = getDb();
  const hashed = hashPassword(newPassword);
  const result = db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashed, userId);
  return result.changes > 0;
}

module.exports = { listUsers, resetPassword };
