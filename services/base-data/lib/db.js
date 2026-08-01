'use strict';
/*
 * 基础数据中心 · base.db 初始化
 * 执行 packages/contracts/base-schema.sql 建契约表 + admin 账户表（独立于 user-center）
 */
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'base.db');
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);

// 执行跨服务契约 schema（见 ADR-0006）
const schemaSql = fs.readFileSync(
  path.join(__dirname, '..', '..', '..', 'packages', 'contracts', 'base-schema.sql'),
  'utf8',
);
db.exec(schemaSql);

// admin 账户体系（独立于 user-center，存 base.db）
db.exec(`
  CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

function nowISO() { return new Date().toISOString(); }
function all(sql, ...p) { return db.prepare(sql).all(...p); }
function get(sql, ...p) { return db.prepare(sql).get(...p); }
function run(sql, ...p) { return db.prepare(sql).run(...p); }

module.exports = { db, all, get, run, nowISO };
