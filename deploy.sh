#!/usr/bin/env bash
set -euo pipefail

# ============================================================
# jijieji.com 平台一键部署脚本
# 前提：服务器已装 Node.js >= 22.5.0、Nginx、PM2
# 用法：在项目根目录执行 bash deploy.sh
# ============================================================

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

echo "==== jijieji.com 平台部署 ===="
echo "根目录: $ROOT"
echo ""

# ---- 1. 环境检查 ----
echo "[1/7] 检查环境..."
check() {
  if ! command -v "$1" &>/dev/null; then
    echo "  ❌ 未安装 $1"
    echo "  $2"
    exit 1
  fi
  echo "  ✅ $1: $(command -v $1)"
}
check node "请安装 Node.js >= 22.5.0: https://nodejs.org/"
check npm "随 Node.js 一起安装"
check nginx "请安装: apt install nginx  或  yum install nginx"

# Node 版本检查
NODE_MAJOR=$(node -e "console.log(process.versions.node.split('.')[0])")
if [ "$NODE_MAJOR" -lt 22 ]; then
  echo "  ❌ Node.js 版本过低（需要 >=22.5.0，当前 $(node -v)）"
  exit 1
fi
echo "  ✅ Node.js $(node -v)"

# PM2 检查
if ! command -v pm2 &>/dev/null; then
  echo "  ⚠️  PM2 未安装，正在安装..."
  npm install -g pm2
fi
echo "  ✅ PM2: $(pm2 --version)"
echo ""

# ---- 2. 安装依赖 ----
echo "[2/7] 安装依赖..."
for svc in user-center base-data flyroutematrix; do
  echo "  → $svc..."
  cd "$ROOT/services/$svc"
  npm install --omit=dev 2>/dev/null || npm install
done
cd "$ROOT/services/base-data/frontend"
echo "  → admin 前端依赖..."
npm install
cd "$ROOT"
echo "  ✅ 依赖安装完成"
echo ""

# ---- 3. 构建前端 ----
echo "[3/7] 构建前端..."
echo "  → admin 前端..."
(cd "$ROOT/services/base-data/frontend" && npm run build)
echo "  → flyroutematrix 前端..."
(cd "$ROOT/services/flyroutematrix/frontend" && npm install && npm run build)
echo "  ✅ 前端构建完成"
echo ""

# ---- 4. 准备配置文件 ----
echo "[4/7] 检查配置文件..."

# user-center 邮件配置（可选）
if [ ! -f "$ROOT/services/user-center/email.config.json" ]; then
  echo "  ⚠️  user-center/email.config.json 不存在（验证码将以 devCode 返回）"
  echo "     如需邮件发送，请参考 email.config.example.json 创建"
fi

# flyroutematrix AI 配置（可选）
if [ ! -f "$ROOT/services/flyroutematrix/ai.config.json" ]; then
  echo "  ⚠️  flyroutematrix/ai.config.json 不存在（AI 终选功能将不可用）"
fi
echo ""

# ---- 5. 创建日志目录 ----
echo "[5/7] 创建日志目录..."
mkdir -p "$ROOT/logs"
echo "  ✅ logs/"
echo ""

# ---- 6. 启动 PM2 ----
echo "[6/7] 启动 PM2 服务..."
pm2 delete all 2>/dev/null || true
pm2 start "$ROOT/ecosystem.config.cjs"
pm2 save
echo ""
echo "  ✅ PM2 服务已启动："
pm2 list
echo ""

# 设置开机自启
echo "  设置 PM2 开机自启..."
pm2 startup 2>/dev/null || echo "  ⚠️  请手动执行 pm2 startup 完成开机自启配置"
echo ""

# ---- 7. Nginx 配置 ----
echo "[7/7] 配置 Nginx..."
NGINX_CONF_SRC="$ROOT/deploy/nginx.conf"

if [ -d /etc/nginx/sites-available ]; then
  # Debian/Ubuntu
  cp "$NGINX_CONF_SRC" /etc/nginx/sites-available/jijieji
  ln -sf /etc/nginx/sites-available/jijieji /etc/nginx/sites-enabled/jijieji
  echo "  ✅ 已安装到 sites-available/"
elif [ -d /etc/nginx/conf.d ]; then
  # CentOS/RHEL/通用
  cp "$NGINX_CONF_SRC" /etc/nginx/conf.d/jijieji.conf
  echo "  ✅ 已安装到 conf.d/"
else
  echo "  ⚠️  找不到 Nginx 配置目录，请手动复制 $NGINX_CONF_SRC"
fi

# 测试并重载
nginx -t && systemctl reload nginx || nginx -s reload
echo "  ✅ Nginx 已重载"
echo ""

echo "============================================================"
echo "✅ 部署完成！"
echo ""
echo "服务地址："
echo "  用户中心:   http://user.jijieji.com"
echo "  管理后台:   http://admin.jijieji.com"
echo "  航线矩阵:   http://fly.jijieji.com"
echo ""
echo "常用命令："
echo "  pm2 list              # 查看服务状态"
echo "  pm2 logs              # 查看日志"
echo "  pm2 restart all       # 重启所有服务"
echo "  pm2 restart <名称>    # 重启单个服务"
echo ""
echo "⚠️  请确保以下 DNS 记录已指向本服务器："
echo "  user.jijieji.com  → $(curl -s ifconfig.me 2>/dev/null || echo '本机IP')"
echo "  admin.jijieji.com → 同上"
echo "  fly.jijieji.com   → 同上"
echo ""
echo "⚠️  如需 HTTPS，请执行："
echo "  apt install certbot python3-certbot-nginx"
echo "  certbot --nginx -d user.jijieji.com -d admin.jijieji.com -d fly.jijieji.com"
echo "============================================================"
