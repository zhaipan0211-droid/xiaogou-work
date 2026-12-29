#!/bin/bash
set -eu
cd "$(dirname "$0")"
umask 077
url=http://127.0.0.1:15511
show_home() {
 echo "Meridian 已就绪，关闭此窗口后仍可访问 $url/"
 if [[ "${1:-}" != "--no-open" ]]; then
  /usr/bin/open "$url/"
 fi
}
ready() {
 /usr/bin/curl -fsS --max-time 2 "$url/api/health" 2>/dev/null | grep -q 'xiaogou-workbench'
}
if ready; then
 show_home "$@"
 exit
fi
export PATH="$HOME/.nvm/versions/node/v24.23.0/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! node -e 'process.exit(+process.versions.node.split(".")[0]<22?1:0)'; then
 echo "本机需要 Node 22 或更新版本。"
 exit 1
fi
echo "正在启动 Meridian…"
mkdir -p .runs
node --input-type=module <<'NODE'
import { spawn } from "node:child_process";
import { openSync, closeSync } from "node:fs";
const log = openSync(".runs/meridian-server.log", "a", 0o600);
const server = spawn(process.execPath, ["product/server.mjs"], {
  detached: true,
  stdio: ["ignore", log, log],
  env: { ...process.env, YF_PRODUCT_PORT: "15511" },
});
closeSync(log);
server.unref();
NODE
for i in {1..80}; do
 if ready; then
  show_home "$@"
  exit
 fi
 sleep 0.25
done
echo "未能启动，请检查本机 15511 端口和 .runs/meridian-server.log。"
exit 1
