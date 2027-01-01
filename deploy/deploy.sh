#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo "=== ToonForge 一键部署脚本（Ubuntu / Debian） ==="

MEM_MB="$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)"
SWAP_MB="$(awk '/SwapTotal/ {print int($2/1024)}' /proc/meminfo)"
if [ "${MEM_MB}" -lt 3500 ] && [ "${SWAP_MB}" -lt 1024 ] && [ ! -f /swapfile ]; then
  echo "[0/4] 检测到物理内存为 ${MEM_MB}MB，自动创建 4G Swap 虚拟内存防止构建 OOM..."
  fallocate -l 4G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=4096 status=none
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "[1/4] 安装 Docker..."
  curl -fsSL https://get.docker.com | sh
  systemctl enable --now docker
else
  echo "[1/4] Docker 已安装，跳过"
fi

if [ ! -f .env ]; then
  echo "[2/4] 初始化 deploy/.env ..."
  read -r -p "请输入用户访问域名（例如 app.example.com，没有域名先填 :80）: " APP_DOMAIN
  read -r -p "请输入管理后台域名（例如 admin.example.com）: " ADMIN_DOMAIN
  read -r -p "请设置超管账号（默认 admin）: " ADMIN_USER
  ADMIN_USER="${ADMIN_USER:-admin}"
  read -r -s -p "请设置超管密码（至少 8 位）: " ADMIN_PASS
  echo ""
  if [ "${#ADMIN_PASS}" -lt 8 ]; then
    echo "错误：超管密码至少 8 位"
    exit 1
  fi
  MT_SECRET="$(openssl rand -base64 32)"
  cat > .env <<EOF
APP_DOMAIN=${APP_DOMAIN}
ADMIN_DOMAIN=${ADMIN_DOMAIN}
ADMIN_USER=${ADMIN_USER}
ADMIN_PASS=${ADMIN_PASS}
MT_SECRET=${MT_SECRET}
EOF
  chmod 600 .env
else
  echo "[2/4] 检测到已有 .env，保留现有配置"
fi

echo "[3/4] 创建持久化数据目录..."
mkdir -p ../data/payment ../data/multiTenant ../data/workspaces/myProject

echo "[4/4] 构建并启动 ToonForge + Caddy（HTTPS）..."
docker compose -f compose.prod.yaml up -d --build

echo ""
echo "=== 部署完成 ==="
echo "请确保 DNS 已把 APP_DOMAIN 和 ADMIN_DOMAIN 解析到本机公网 IP，并放行 80 / 443 端口。"
echo "登录后进入超管后台 ->「充值订单」上传微信/支付宝收款码；"
echo "再到「供应商管理」->「模型路由」->「价格配置」填写模型 API Key 并发布模型即可。"
