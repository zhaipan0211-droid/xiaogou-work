#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/Xiaogou-Work-3.1/运行版"
umask 077
mkdir -p .runtime
if [ -f .runtime/web.log ] && /usr/sbin/lsof -nP -iTCP:3093 -sTCP:LISTEN >/dev/null 2>&1; then
  exec node scripts/open-sail.mjs
fi
echo '正在打开小狗 Work · Synora 工作台。请保留本终端，按 Control+C 停止服务。'
unset XIAOGOU_VERIFY XIAOGOU_READ_ONLY XIAOGOU_WORKDIR
export XIAOGOU_PORT=3093
exec ./Start-Web.command > .runtime/web.log 2>&1
