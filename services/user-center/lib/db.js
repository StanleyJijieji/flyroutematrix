'use strict';
/*
 * 用户中心 · users.db 初始化与工具
 * 只存 users + verify_codes，无 sessions（JWT 本地验签，见 ADR-0005）
 */
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'users.db');
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_login_at TEXT
  );
  CREATE TABLE IF NOT EXISTS verify_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    code TEXT NOT NULL,
    type TEXT NOT NULL,            -- 'register' / 'reset'
    expires_at TEXT NOT NULL,
    used INTEGER DEFAULT 0,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_vc_email_type ON verify_codes(email, type);
`);

// Migration: 添加 last_login_at 列（已有库兼容）
try { db.exec('ALTER TABLE users ADD COLUMN last_login_at TEXT'); } catch (_) { /* 列已存在 */ }

// Migration: 用户资料扩展字段
try { db.exec('ALTER TABLE users ADD COLUMN phone TEXT'); } catch (_) { /* 列已存在 */ }
try { db.exec('ALTER TABLE users ADD COLUMN status INTEGER DEFAULT 1'); } catch (_) { /* 列已存在 */ }
try { db.exec('ALTER TABLE users ADD COLUMN avatar_url TEXT'); } catch (_) { /* 列已存在 */ }
try { db.exec('ALTER TABLE users ADD COLUMN nickname TEXT'); } catch (_) { /* 列已存在 */ }
try { db.exec('ALTER TABLE users ADD COLUMN timezone TEXT'); } catch (_) { /* 列已存在 */ }
try { db.exec('ALTER TABLE users ADD COLUMN locale TEXT'); } catch (_) { /* 列已存在 */ }
try { db.exec('ALTER TABLE users ADD COLUMN updated_at TEXT'); } catch (_) { /* 列已存在 */ }

function nowISO() { return new Date().toISOString(); }
function all(sql, ...p) { return db.prepare(sql).all(...p); }
function get(sql, ...p) { return db.prepare(sql).get(...p); }
function run(sql, ...p) { return db.prepare(sql).run(...p); }

module.exports = { db, all, get, run, nowISO };
