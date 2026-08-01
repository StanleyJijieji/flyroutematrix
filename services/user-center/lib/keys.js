'use strict';
/*
 * Ed25519 密钥对管理：首次启动生成，存 data/keys/，之后复用。
 * 私钥绝不入库（.gitignore *.pem / keys/）。公钥可被各业务拉取（/api/auth/public-key）。
 */
const fs = require('node:fs');
const path = require('node:path');
const jwt = require('../../../packages/contracts/jwt');

const KEYS_DIR = path.join(__dirname, '..', 'data', 'keys');
const PRIV_PATH = path.join(KEYS_DIR, 'private.pem');
const PUB_PATH = path.join(KEYS_DIR, 'public.pem');

fs.mkdirSync(KEYS_DIR, { recursive: true });

let privateKey, publicKey;
if (fs.existsSync(PRIV_PATH) && fs.existsSync(PUB_PATH)) {
  privateKey = fs.readFileSync(PRIV_PATH, 'utf8');
  publicKey = fs.readFileSync(PUB_PATH, 'utf8');
} else {
  const kp = jwt.generateKeyPairPEM();
  privateKey = kp.privateKey;
  publicKey = kp.publicKey;
  fs.writeFileSync(PRIV_PATH, privateKey, { mode: 0o600 });
  fs.writeFileSync(PUB_PATH, publicKey, { mode: 0o644 });
  console.log('✅ 已生成 Ed25519 密钥对:', KEYS_DIR);
  console.log('   各业务需获取 public.pem 本地缓存后验签（ADR-0005）');
}

module.exports = { privateKey, publicKey, PUB_PATH };
