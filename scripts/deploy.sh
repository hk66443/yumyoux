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
  printf 'APP_SECRET=%s\nPOSTGRES_PASSWORD=%s\nAPP_PORT=\nGIT_SHA=%s\nAPP_VERSION=%s\n' "$secret" "$db" "$GIT_SHA" "$APP_VERSION" > .env
else
  set_env GIT_SHA "$GIT_SHA"
  set_env APP_VERSION "$APP_VERSION"
fi

docker compose up -d --build
mapped=$(docker compose port app 3000)
port=${mapped##*:}
url="http://127.0.0.1:${port}"
printf '%s\n' "$url" > runtime-endpoint.txt
echo "访问地址"
echo "$url"
if command -v hostname >/dev/null 2>&1; then
  hostname -I 2>/dev/null | tr ' ' '\n' | while read -r address; do
    [ -n "$address" ] || continue
    echo "http://${address}:${port}"
  done
fi
echo "初始账号 admin / admin"
