#!/bin/bash
set -eu
cd "$(dirname "$0")"
url=http://127.0.0.1:15510
if /usr/bin/curl -fsS --max-time 2 "$url/api/health" 2>/dev/null | grep -q xiaogou-eval; then
 /usr/bin/open "$url"
 exit
fi
if ! command -v node >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0])<22?1:0)' ; then
 export PATH="$HOME/.nvm/versions/node/v24.23.0/bin:$PATH"
fi
node studio/server.mjs &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for i in {1..60}; do
 if /usr/bin/curl -fsS --max-time 1 "$url/api/health" 2>/dev/null | grep -q xiaogou-eval; then
 /usr/bin/open "$url"
 wait "$pid"
 exit
 fi
 sleep 0.2
done
echo "启动失败，请检查 15510 端口。"
exit 1
