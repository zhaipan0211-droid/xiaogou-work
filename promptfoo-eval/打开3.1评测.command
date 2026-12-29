#!/bin/bash
set -eu
cd "$(dirname "$0")"
export PROMPTFOO_CONFIG_DIR="$PWD/.runs/batch-v22-v31-6cHdK1/store"
export PROMPTFOO_DISABLE_TELEMETRY=1 PROMPTFOO_DISABLE_UPDATE=1 PROMPTFOO_DISABLE_SHARING=1 PROMPTFOO_DISABLE_REMOTE_GENERATION=1
test -f "$PROMPTFOO_CONFIG_DIR/promptfoo.db"
port=15500
url="http://127.0.0.1:$port"
if /usr/sbin/lsof -nP -iTCP:$port -sTCP:LISTEN >/dev/null 2>&1; then
  if /usr/bin/curl -fsS --max-time 5 "$url/api/results" | grep -qF 'eval-16h-2026-12-16T08:55:17'; then
    /usr/bin/open "$url/eval/eval-16h-2026-12-16T08:55:17"
    exit
  fi
  echo '15500 端口已由其他程序使用。'
  exit 1
fi
exec node --require ./v22/loopback.cjs ./node_modules/.bin/promptfoo view -p "$port" "${1:--y}"
