'use strict';
/*
 * 批量上传航司 logo 到七牛云
 * 从 data/rawdata/airline-logos-main/ 读取 4 种 logo：
 *   flightaware_logos/ → flightaware
 *   fr24_banners/ → fr24_banner
 *   radarbox_banners/ → radarbox_banner
 *   radarbox_logos/ → radarbox_logo
 * 上传到七牛云 jijie bucket，并记录到 logos 表
 * 用法: node seed-logos.js [--dry-run] [--type=flightaware]
 */

const fs = require('node:fs');
const path = require('node:path');
const { db, all, run, nowISO } = require('./lib/db');
const qiniu = require('./lib/qiniu');

const LOGOS_DIR = path.join(__dirname, 'data', 'rawdata', 'airline-logos-main');

const LOGO_SOURCES = [
  { dir: 'flightaware_logos', type: 'flightaware' },
  { dir: 'fr24_banners', type: 'fr24_banner' },
  { dir: 'radarbox_banners', type: 'radarbox_banner' },
  { dir: 'radarbox_logos', type: 'radarbox_logo' },
];

// 命令行参数
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const typeFilter = args.find(a => a.startsWith('--type='))?.split('=')[1];

if (!qiniu.isConfigured()) {
  console.error('❌ qiniu.config.json 未找到，无法上传');
  process.exit(1);
}

console.log(`📁 Logo 批量上传${dryRun ? '（DRY RUN）' : ''}`);
console.log(`   七牛云配置: ${JSON.stringify(qiniu.loadConfig().bucket)} (${qiniu.loadConfig().region})`);
console.log('');

// 确保 logos 表存在
db.exec(`CREATE TABLE IF NOT EXISTS logos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL,
  entity_code TEXT NOT NULL,
  logo_type TEXT NOT NULL,
  qiniu_key TEXT NOT NULL,
  url TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(entity_type, entity_code, logo_type)
)`);
db.exec('CREATE INDEX IF NOT EXISTS idx_logos_entity ON logos(entity_type, entity_code)');

let stats = { total: 0, uploaded: 0, skipped: 0, failed: 0, alreadyExists: 0 };

async function main() {
  for (const source of LOGO_SOURCES) {
    if (typeFilter && source.type !== typeFilter) continue;

    const dirPath = path.join(LOGOS_DIR, source.dir);
    if (!fs.existsSync(dirPath)) {
      console.log(`⚠️  目录不存在: ${source.dir}`);
      continue;
    }

    const files = fs.readdirSync(dirPath).filter(f => f.endsWith('.png') || f.endsWith('.jpg') || f.endsWith('.svg'));
    console.log(`📂 ${source.dir} → ${source.type}: ${files.length} 个文件`);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const code = path.basename(file, path.extname(file));
      stats.total++;

      // 检查是否已上传
      const existing = db.prepare(
        "SELECT id FROM logos WHERE entity_type = 'airline' AND entity_code = ? AND logo_type = ?"
      ).get(code, source.type);

      if (existing) {
        stats.alreadyExists++;
        continue;
      }

      const qiniuKey = `logos/airline/${source.type}/${file}`;
      const filePath = path.join(dirPath, file);

      if (dryRun) {
        console.log(`   [DRY] ${code} → ${qiniuKey}`);
        stats.uploaded++;
        continue;
      }

      // 上传到七牛云
      try {
        const result = await qiniu.uploadFile(qiniuKey, filePath);
        if (result.ok) {
          db.prepare(
            'INSERT OR REPLACE INTO logos (entity_type, entity_code, logo_type, qiniu_key, url, created_at) VALUES (?,?,?,?,?,?)'
          ).run('airline', code, source.type, result.key, result.url, nowISO());
          stats.uploaded++;

          if ((i + 1) % 100 === 0) {
            console.log(`   进度: ${i + 1}/${files.length} (上传: ${stats.uploaded}, 跳过: ${stats.alreadyExists})`);
          }
        } else {
          console.error(`   ❌ ${code} 上传失败: ${result.error}`);
          stats.failed++;
        }
      } catch (e) {
        console.error(`   ❌ ${code} 异常: ${e.message}`);
        stats.failed++;
      }

      // 小延迟避免限流
      if (stats.uploaded % 10 === 0) {
        await new Promise(r => setTimeout(r, 100));
      }
    }
    console.log(`   ✅ ${source.type} 完成`);
  }

  console.log('\n========== 汇总 ==========');
  console.log(`   总文件数: ${stats.total}`);
  console.log(`   本次上传: ${stats.uploaded}`);
  console.log(`   已存在跳过: ${stats.alreadyExists}`);
  console.log(`   失败: ${stats.failed}`);

  // 数据库统计
  const dbCount = db.prepare('SELECT COUNT(*) as n FROM logos').get();
  console.log(`   数据库记录: ${dbCount.n}`);
}

main().catch(e => {
  console.error('❌ 运行失败:', e);
  process.exit(1);
});
