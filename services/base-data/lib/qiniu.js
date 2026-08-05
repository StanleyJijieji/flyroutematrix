'use strict';
/*
 * 七牛云对象存储模块
 * 使用官方 qiniu SDK 进行文件上传和 token 生成
 */
const qiniu = require('qiniu');
const fs = require('node:fs');
const path = require('node:path');

const CONFIG_PATH = path.join(__dirname, '..', 'qiniu.config.json');

function loadConfig() {
  if (!fs.existsSync(CONFIG_PATH)) return null;
  return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
}

// 生成上传凭证
function generateToken(key, expiresInSeconds = 3600) {
  const config = loadConfig();
  if (!config) throw new Error('qiniu.config.json 未找到');

  const mac = new qiniu.auth.digest.Mac(config.accessKey, config.secretKey);
  const scope = key ? `${config.bucket}:${key}` : config.bucket;
  const putPolicy = new qiniu.rs.PutPolicy({ scope, expires: expiresInSeconds });
  return putPolicy.uploadToken(mac);
}

// 上传文件到七牛云
function uploadFile(key, filePath) {
  return new Promise((resolve, reject) => {
    const config = loadConfig();
    if (!config) return reject(new Error('qiniu.config.json 未找到'));

    const mac = new qiniu.auth.digest.Mac(config.accessKey, config.secretKey);
    const scope = `${config.bucket}:${key}`;
    const putPolicy = new qiniu.rs.PutPolicy({ scope });
    const token = putPolicy.uploadToken(mac);

    const uploadConfig = new qiniu.conf.Config();
    // 区域映射: z0→华东, z1→华北, z2→华南, na0→北美, as0→东南亚
    const zoneMap = {
      z0: qiniu.zone.Zone_z0,
      z1: qiniu.zone.Zone_z1,
      z2: qiniu.zone.Zone_z2,
      na0: qiniu.zone.Zone_na0,
      as0: qiniu.zone.Zone_as0,
    };
    uploadConfig.zone = zoneMap[config.region] || qiniu.zone.Zone_z2;

    const uploader = new qiniu.form_up.FormUploader(uploadConfig);
    const putExtra = new qiniu.form_up.PutExtra();

    uploader.putFile(token, key, filePath, putExtra, (err, body, info) => {
      if (err) {
        resolve({ ok: false, error: err.message });
        return;
      }
      if (info.statusCode === 200) {
        const url = `${config.domain}/${body.key}`;
        resolve({ ok: true, key: body.key, url, hash: body.hash });
      } else {
        resolve({ ok: false, error: body.error || `HTTP ${info.statusCode}` });
      }
    });
  });
}

// 上传 Buffer 到七牛云（无需写临时文件）
function uploadBuffer(key, buffer) {
  return new Promise((resolve, reject) => {
    const config = loadConfig();
    if (!config) return reject(new Error('qiniu.config.json 未找到'));

    const mac = new qiniu.auth.digest.Mac(config.accessKey, config.secretKey);
    const scope = `${config.bucket}:${key}`;
    const putPolicy = new qiniu.rs.PutPolicy({ scope });
    const token = putPolicy.uploadToken(mac);

    const uploadConfig = new qiniu.conf.Config();
    const zoneMap = {
      z0: qiniu.zone.Zone_z0,
      z1: qiniu.zone.Zone_z1,
      z2: qiniu.zone.Zone_z2,
      na0: qiniu.zone.Zone_na0,
      as0: qiniu.zone.Zone_as0,
    };
    uploadConfig.zone = zoneMap[config.region] || qiniu.zone.Zone_z2;

    const uploader = new qiniu.form_up.FormUploader(uploadConfig);
    const putExtra = new qiniu.form_up.PutExtra();

    uploader.put(token, key, buffer, putExtra, (err, body, info) => {
      if (err) { resolve({ ok: false, error: err.message }); return; }
      if (info.statusCode === 200) {
        resolve({ ok: true, key: body.key, url: `${config.domain}/${body.key}`, hash: body.hash });
      } else {
        resolve({ ok: false, error: body.error || `HTTP ${info.statusCode}` });
      }
    });
  });
}

// 生成文件访问 URL
function getFileUrl(key) {
  const config = loadConfig();
  if (!config) return null;
  return `${config.domain}/${key}`;
}

// 检查配置是否有效
function isConfigured() {
  return loadConfig() !== null;
}

module.exports = { loadConfig, generateToken, uploadFile, uploadBuffer, getFileUrl, isConfigured };
