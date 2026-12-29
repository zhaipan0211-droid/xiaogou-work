#!/bin/bash
set -eu
cd "$(dirname "$0")"
url=http://127.0.0.1:15511
ready() {
 /usr/bin/curl -fsS --max-time 2 "$url/api/health" 2>/dev/null | grep -q 'xiaogou-workbench'
}
if ready; then
 /usr/bin/open "$url"
 exit
fi
export PATH="$HOME/.nvm/versions/node/v24.23.0/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! node -e 'process.exit(+process.versions.node.split(".")[0]<22?1:0)'; then
 echo "本机需要 Node 22 或更新版本。"
 exit 1
fi
echo "启动小狗评测工作台。评测期间请保持此窗口打开。"
node product/server.mjs &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for i in {1..80}; do
 if ready; then
  /usr/bin/open "$url"
  wait "$pid"
  exit
 fi
 sleep 0.25
done
echo "未能启动，请检查本机 15511 端口是否占用。"
exit 1
