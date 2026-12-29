#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/Xiaogou-Work-2.0/运行版"
umask 077
mkdir -p .runtime
if /usr/sbin/lsof -nP -iTCP:3091 -sTCP:LISTEN >/dev/null 2>&1; then
  echo '本机 3091 端口正在使用。请先查看已打开的小狗 Work 2.0 窗口。'
  exit 1
fi
echo '正在打开小狗 Work 2.0 网页版。请保留本终端，按 Control+C 停止服务。'
unset XIAOGOU_READ_ONLY XIAOGOU_WORKDIR
export XIAOGOU_PORT=3091
exec ./Start-Web.command > .runtime/web.log 2>&1
