#!/bin/bash
# Xiaogou Work Standard · macOS
set -euo pipefail
umask 077
cd "$(dirname "$0")"
ROOT="$PWD"
export TZ=Asia/Shanghai
export DSH_HOME="$ROOT/home"
if [[ "${XIAOGOU_VERIFY:-}" == 1 ]]; then
  export DSH_HOME="$ROOT/.verify-home" XIAOGOU_READ_ONLY=1 XIAOGOU_PORT=3098 XIAOGOU_WORKDIR="$ROOT/.runtime/check-work"
  mkdir -p "$DSH_HOME/profiles"
  for profile in xiaogou desktop; do
    mkdir -p "$DSH_HOME/profiles/$profile"
    cp "$ROOT/home/profiles/$profile/"{cordis.patch.yml,cordis.yml,package.json} "$DSH_HOME/profiles/$profile/"
  done
  ln -sfn ../home/skills "$DSH_HOME/skills"
fi
APP="$ROOT/../../Xiaogou-Work-1.0/.runtime/DeepSeek Harness.app/Contents"
DSH="$APP/Resources/runtime/cli/bin/dsh"
fail() { echo "小狗 Work 启动失败。$1" >&2; exit 1; }
[ -x "$DSH" ] && [ -x "$APP/MacOS/DeepSeek Harness" ] || fail '请将 DeepSeek Harness 桌面版安装到「应用程序」。'
[ "$("$DSH" --version)" = "0.3.0-rc.1" ] || fail '此课堂版本配套 DeepSeek Harness 0.3.0-rc.1，请核对版本。'
if [ ! -f xiaogou.env ]; then
  cp xiaogou.env.example xiaogou.env
  echo '已创建 xiaogou.env，请填入三项课堂密钥，保存后重新打开。也可以复制自己的第一阶段配置。'
  if [ -t 0 ]; then open -e "$ROOT/xiaogou.env"; fi
  exit 1
fi
chmod 600 xiaogou.env
# 只读约定的变量，不执行配置里的命令。
unset AIHUBMIX_API_KEY XIAOGOU_OA_KEY XIAOGOU_KB_KEY XIAOGOU_KB_URL XIAOGOU_OA_URL
while IFS= read -r line || [ -n "$line" ]; do
  line=${line%$'\r'}
  key=${line%%=*}
  value=${line#*=}
  case "$key" in
    AIHUBMIX_API_KEY|XIAOGOU_OA_KEY|XIAOGOU_OA_URL|XIAOGOU_KB_KEY|XIAOGOU_KB_URL|NO_PROXY|no_proxy)
      case "$value" in \"*\") value=${value:1:${#value}-2};; \'*\') value=${value:1:${#value}-2};; esac
      export "$key=$value" ;;
  esac
done < xiaogou.env
for key in AIHUBMIX_API_KEY XIAOGOU_OA_URL XIAOGOU_OA_KEY XIAOGOU_KB_URL XIAOGOU_KB_KEY; do
  [ -n "${!key:-}" ] || fail "请在 xiaogou.env 中填写 $key。"
done
# Local OA legal entity is independent of the product name and mock fixtures.
unset XIAOGOU_INVOICE_TITLE
if [ -f "$ROOT/../reference/organization.json" ]; then
  XIAOGOU_INVOICE_TITLE=$(node -e 'const name=JSON.parse(require("node:fs").readFileSync(process.argv[1],"utf8")).company; if(typeof name!=="string"||!name.trim())process.exit(1);process.stdout.write(name.trim())' "$ROOT/../reference/organization.json") || fail '请检查本地公司资料中的发票抬头。'
  export XIAOGOU_INVOICE_TITLE
fi
plugin="$ROOT/plugins/weknora"
if [ ! -f "$plugin/dist/index.js" ]; then
  echo '首次启动，正在安装知识库插件…'
  temp=$(mktemp -d "$ROOT/plugins/.setup.XXXXXXXX")
  trap 'rm -rf "$temp"' EXIT
  curl -fsSL --max-time 60 --retry 2 https://registry.npmjs.org/@wxg-prc-cpg/dsh-weknora/-/dsh-weknora-0.1.0.tgz -o "$temp/plugin.tgz" || fail '无法下载知识库插件，请检查网络。'
  hash=$(openssl dgst -sha512 -binary "$temp/plugin.tgz" | openssl base64 -A)
  [ "$hash" = 'L6q32rNrDBU3Q8xE0SGYMlieC8sKswrp5GOslGka4UnH+f4boxLXLLMgkceE+Ub/c+C2tQ2rsaHXky9bO3pXlw==' ] || fail '知识库插件校验失败。'
  tar -xzf "$temp/plugin.tgz" -C "$temp"
  [ -f "$temp/package/dist/index.js" ] && [ ! -e "$plugin" ] || fail '插件目录异常，请重新解压标准包。'
  mv "$temp/package" "$plugin"
  rm -rf "$temp"
  trap - EXIT
fi
for profile in desktop xiaogou; do
  modules="$DSH_HOME/profiles/$profile/node_modules"
  mkdir -p "$modules/@wxg-prc-cpg"
  for pkg in xiaogou-brand xiaogou-write-guard; do
    ln -sfn "../../../../plugins/$pkg" "$modules/dsh-$pkg"
  done
  ln -sfn "../../../../../plugins/weknora" "$modules/@wxg-prc-cpg/dsh-weknora"
done
workdir="${XIAOGOU_WORKDIR:-$ROOT/../工作区/deepseek-harness/default-workspace}"
mkdir -p "$workdir/小狗Work产出" "$ROOT/.runtime"
cd "$workdir"
export XIAOGOU_WORK="$PWD" GIT_CEILING_DIRECTORIES="$ROOT/../工作区"
case "${1:-}" in
  --check)
    "$DSH" --profile xiaogou --dump-config >/dev/null
    echo '配置和插件加载成功。账号和服务状态请在连接器里检查。' ;;
  --web)
    shift
    exec "$DSH" --profile xiaogou --host 127.0.0.1 --port "${XIAOGOU_PORT:-3091}" "$@" ;;
  "") exec "$APP/MacOS/DeepSeek Harness" --user-data-dir="$ROOT/.runtime/desktop" ;;
  *) fail '未知启动选项。' ;;
esac
