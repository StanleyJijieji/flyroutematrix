'use strict';
/*
 * 航司中文名导入 —— 从 ICAO航空公司代码.txt 导入（修正版 v2）
 * 严格只处理 3 列且 IATA 代码格式正确的行
 * 匹配时验证英文航司名相似度，避免 IATA 代码复用导致张冠李戴
 * 先清除所有旧的 name_zh，再重新导入
 * 用法: node seed-airlines-zh.js
 */

const fs = require('node:fs');
const path = require('node:path');
const { db, all, run } = require('./lib/db');

const TXT = path.join(__dirname, 'data', 'rawdata', 'ICAO航空公司代码 .txt');

if (!fs.existsSync(TXT)) { console.error('找不到', TXT); process.exit(1); }

const text = fs.readFileSync(TXT, 'utf8');
const lines = text.split('\n');

function hasChinese(str) {
  return /[\u4e00-\u9fff]/.test(str);
}

// 从名称中提取中文部分（括号前）
function extractChinese(name) {
  if (!name) return null;
  const trimmed = name.trim();
  if (!hasChinese(trimmed)) return null;
  const cut = trimmed.split(/[（(]/)[0].trim();
  return hasChinese(cut) ? cut : null;
}

// 从名称中提取英文部分（括号内）
function extractEnglish(name) {
  if (!name) return null;
  const trimmed = name.trim();
  // 尝试从括号中提取英文
  const match = trimmed.match(/[（(]([^)）]+)[)）]/);
  if (match) return match[1].trim().toLowerCase();
  // 没有括号，如果全是英文就返回本身
  if (!hasChinese(trimmed)) return trimmed.toLowerCase();
  return null;
}

function isValidIATA(code) {
  if (!code) return false;
  const c = code.trim();
  return /^[0-9A-Z]{2}$/.test(c);
}

// 航空业通用词，不算相似度
const STOP_WORDS = new Set(['air', 'airlines', 'airline', 'airways', 'airway', 'aviation', 'aircargo', 'cargo', 'express', 'international', 'intl', 'services', 'group', 'holding', 'company', 'co', 'ltd', 'inc', 'corp', 'corporation', 'the', 'and', 'of', 'a', 'for', 'lines', 'line', 'fly', 'flight', 'flights', 'jet', 'jets']);

// 计算两个英文名的相似度：是否有共同单词（排除通用词）
function nameSimilar(en1, en2) {
  if (!en1 || !en2) return 0;
  const words1 = new Set(en1.split(/[\s,-]+/).filter(w => w.length > 2 && !STOP_WORDS.has(w)));
  const words2 = new Set(en2.split(/[\s,-]+/).filter(w => w.length > 2 && !STOP_WORDS.has(w)));
  if (words1.size === 0 || words2.size === 0) return 0;
  let common = 0;
  for (const w of words1) {
    if (words2.has(w)) common++;
  }
  return common / Math.max(words1.size, words2.size);
}

// 清除所有旧的 name_zh
console.log('🗑️  清除所有旧的 name_zh...');
db.prepare("UPDATE airlines SET name_zh = NULL").run();
const cleared = db.prepare("SELECT changes() as n").get();
console.log(`   清除 ${cleared.n} 条`);

let stats = { total: 0, skipped: 0, matched: 0, updated: 0, rejected: 0 };
const rejectedSamples = [];
const codeToZh = new Map();

// 严格解析：只处理恰好 3 列且 IATA 代码有效的行
for (let i = 0; i < lines.length; i++) {
  const trimmed = lines[i].trim();
  if (!trimmed) continue;
  if (trimmed.startsWith('代码')) continue;
  if (/^\d+$/.test(trimmed)) continue;

  const parts = trimmed.split('\t');
  if (parts.length !== 3) {
    stats.skipped++;
    continue;
  }

  const code = parts[0].trim();
  const name = parts[1].trim();

  if (!isValidIATA(code)) {
    stats.skipped++;
    continue;
  }

  const zhName = extractChinese(name);
  if (!zhName) {
    stats.skipped++;
    continue;
  }

  const enName = extractEnglish(name);

  // 重复代码保留较长的中文名
  if (!codeToZh.has(code) || zhName.length > codeToZh.get(code).zh.length) {
    codeToZh.set(code, { zh: zhName, en: enName });
  }
  stats.total++;
}

console.log(`📂 解析完成：${stats.total} 条有效，${stats.skipped} 条跳过`);

// 更新数据库，带英文名相似度校验
db.exec('BEGIN');
try {
  const updateStmt = db.prepare("UPDATE airlines SET name_zh = ? WHERE iata = ?");
  const allAirlines = all('SELECT id, iata, icao, name, name_zh FROM airlines');

  for (const airline of allAirlines) {
    if (!airline.iata) continue;
    const entry = codeToZh.get(airline.iata);
    if (!entry) continue;

    stats.matched++;

    // 校验英文名相似度
    const dbEnName = (airline.name || '').toLowerCase();
    const txtEnName = entry.en;
    const sim = nameSimilar(dbEnName, txtEnName);

    if (sim < 0.15) {
      // 相似度太低，可能是 IATA 代码复用，跳过
      stats.rejected++;
      if (rejectedSamples.length < 20) {
        rejectedSamples.push(`  ${airline.iata} | DB: ${airline.name} | TXT: ${entry.zh} (${txtEnName}) | sim=${sim.toFixed(2)}`);
      }
      continue;
    }

    updateStmt.run(entry.zh, airline.iata);
    stats.updated++;
  }

  db.exec('COMMIT');
} catch (e) {
  db.exec('ROLLBACK');
  console.error('❌ 更新失败:', e.message);
  process.exit(1);
}

// 统计
const withZh = db.prepare("SELECT COUNT(*) as n FROM airlines WHERE name_zh IS NOT NULL AND name_zh != ''").get();
const totalAirlines = db.prepare('SELECT COUNT(*) as n FROM airlines').get();

console.log('\n✅ 导入完成！');
console.log(`   航司总数: ${totalAirlines.n}`);
console.log(`   有中文名: ${withZh.n}`);
console.log(`   匹配 IATA: ${stats.matched}`);
console.log(`   通过校验: ${stats.updated}`);
console.log(`   拒绝(代码复用): ${stats.rejected}`);

if (rejectedSamples.length > 0) {
  console.log('\n=== 被拒绝的匹配（IATA 代码复用）===');
  rejectedSamples.forEach(s => console.log(s));
}

// 验证
console.log('\n=== 验证 ===');
const checks = ['RH', 'AQ', 'W9', 'ZY', '4G', 'AA', 'CA', 'MU', 'CZ', 'OZ', 'JL', 'NH', 'KE', 'SQ', 'BA'];
for (const iata of checks) {
  const r = db.prepare("SELECT iata, name, name_zh, country_code FROM airlines WHERE iata = ?").get(iata);
  if (r) console.log(`  ${r.iata} | ${r.name} | ${r.name_zh || '(无)'} | ${r.country_code}`);
}
