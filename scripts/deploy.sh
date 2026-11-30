#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
GIT_SHA=$(git rev-parse HEAD 2>/dev/null || printf unknown)
APP_VERSION=$(node -p "require('./package.json').version" 2>/dev/null || printf 0.1.0)
export GIT_SHA APP_VERSION

set_env() {
  key=$1
  value=$2
  tmp=$(mktemp)
  if [ -f .env ]; then
    grep -v "^${key}=" .env > "$tmp" || true
  else
    : > "$tmp"
  fi
  printf '%s=%s\n' "$key" "$value" >> "$tmp"
  mv "$tmp" .env
}

if [ ! -f .env ]; then
  secret=$(node -e "console.log(require('crypto').randomBytes(24).toString('hex'))")
  db=$(node -e "console.log(require('crypto').randomBytes(16).toString('hex'))")
  printf 'APP_SECRET=%s\nPOSTGRES_PASSWORD=%s\nAPP_BIND=127.0.0.1\nAPP_PORT=\nGIT_SHA=%s\nAPP_VERSION=%s\n' "$secret" "$db" "$GIT_SHA" "$APP_VERSION" > .env
else
  set_env GIT_SHA "$GIT_SHA"
  set_env APP_VERSION "$APP_VERSION"
  grep -q "^APP_BIND=" .env || set_env APP_BIND 127.0.0.1
fi

docker compose up -d --build
mapped=$(docker compose port app 3000)
port=${mapped##*:}
url="http://127.0.0.1:${port}"
printf '%s\n' "$url" > runtime-endpoint.txt
echo "本机地址"
echo "$url"
echo "只监听 127.0.0.1，公网 IP 不能直接访问。反代请指向这个地址。"
echo "初始账号 admin / admin"
