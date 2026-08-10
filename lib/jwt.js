'use strict';
/*
 * 共享 JWT 契约 —— jijieji 平台身份令牌
 * user-center 用 signToken() 签发（持 Ed25519 私钥）；
 * 各业务用 verifyToken() 本地验签（持公钥），运行时不依赖 user-center。
 * 见 ADR-0005。载荷见 CONTEXT-MAP.md "Shared Contracts"。
 */

const crypto = require('node:crypto');

const HEADER = { alg: 'EdDSA', typ: 'JWT' };
const ISS = 'jijieji-user-center';
const TTL_SEC = 7 * 24 * 60 * 60; // 7 天，见 ADR-0005（无撤销表）

const b64url = (buf) => Buffer.from(buf).toString('base64url');
const b64urlDecode = (str) => Buffer.from(str, 'base64url');

/**
 * 签发 JWT。
 * @param {{user_id:string|number, email:string}} payload 用户身份
 * @param {string|Buffer|crypto.KeyObject} privateKeyEd25519 Ed25519 私钥（PEM/KeyObject）
 * @returns {string} JWT 字符串
 */
function signToken(payload, privateKeyEd25519) {
  const key = typeof privateKeyEd25519 === 'string'
    ? crypto.createPrivateKey(privateKeyEd25519)
    : privateKeyEd25519;
  const now = Math.floor(Date.now() / 1000);
  const full = { user_id: payload.user_id, email: payload.email, iss: ISS, iat: now, exp: now + TTL_SEC };
  const h = b64url(JSON.stringify(HEADER));
  const p = b64url(JSON.stringify(full));
  const data = `${h}.${p}`;
  const sig = crypto.sign(null, Buffer.from(data), key); // Ed25519: algo = null
  return `${data}.${b64url(sig)}`;
}

/**
 * 本地验签 JWT。不调 user-center。
 * @param {string} token JWT 字符串
 * @param {string|Buffer|crypto.KeyObject} publicKeyEd25519 Ed25519 公钥（PEM/KeyObject）
 * @returns {{user_id:string|number, email:string, iss:string, iat:number, exp:number}} 载荷
 * @throws {Error} 签名无效 / 过期 / 格式错误
 */
function verifyToken(token, publicKeyEd25519) {
  const parts = String(token).split('.');
  if (parts.length !== 3) throw new Error('malformed token');
  const [h, p, s] = parts;
  const data = `${h}.${p}`;
  const key = typeof publicKeyEd25519 === 'string'
    ? crypto.createPublicKey(publicKeyEd25519)
    : publicKeyEd25519;
  const ok = crypto.verify(null, Buffer.from(data), key, b64urlDecode(s));
  if (!ok) throw new Error('bad signature');
  const payload = JSON.parse(b64urlDecode(p).toString('utf8'));
  if (payload.iss !== ISS) throw new Error('unknown issuer');
  if (payload.exp && Math.floor(Date.now() / 1000) >= payload.exp) throw new Error('expired');
  return payload;
}

/** 生成一对 Ed25519 密钥（PEM）。user-center 首次启动时用。 */
function generateKeyPairPEM() {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  return {
    privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    publicKey: publicKey.export({ type: 'spki', format: 'pem' }),
  };
}

module.exports = { signToken, verifyToken, generateKeyPairPEM, ISS, TTL_SEC, HEADER };
