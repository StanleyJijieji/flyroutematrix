'use strict';
/*
 * JWT 本地验签 —— 运行时不依赖 user-center（ADR-0005）
 * 启动时从 user-center 拉取 Ed25519 公钥并缓存。
 * verifyToken 来自共享契约 packages/contracts/jwt.js。
 */

const { verifyToken } = require('../../../packages/contracts/jwt');
const { getBearerToken, getToken, sendJSON } = require('./http');

const USER_CENTER_URL = process.env.USER_CENTER_URL || 'http://localhost:3001';

let pubKeyPem = null;

/** 启动时拉取公钥（带重试） */
async function fetchPublicKey() {
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      const res = await fetch(`${USER_CENTER_URL}/api/auth/public-key`);
      const data = await res.json();
      if (data.ok && data.publicKey) {
        pubKeyPem = data.publicKey;
        console.log('✅ 已获取 user-center 公钥（JWT 本地验签就绪）');
        return;
      }
    } catch (e) {
      // user-center 尚未启动，重试
    }
    await new Promise(r => setTimeout(r, 2000));
  }
  console.warn('⚠️ 无法连接 user-center 获取公钥，JWT 验签暂不可用。请确保 user-center 已启动。');
}

// 异步拉取（不阻塞服务器启动）
fetchPublicKey();

/**
 * 验证 JWT 令牌。成功返回 { user_id, email }，失败返回 null。
 */
function verifyUser(token) {
  if (!pubKeyPem || !token) return null;
  try {
    return verifyToken(token, pubKeyPem);
  } catch {
    return null;
  }
}

/**
 * 要求认证中间件。验签成功返回 payload { user_id, email }，失败发送 401 并返回 null。
 */
function requireAuth(req, res) {
  const token = getToken(req);
  const payload = verifyUser(token);
  if (!payload) {
    sendJSON(res, 401, { ok: false, error: '未登录或令牌已过期' });
    return null;
  }
  return payload;
}

module.exports = { requireAuth, verifyUser, fetchPublicKey };
