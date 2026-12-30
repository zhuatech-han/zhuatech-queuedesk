#!/bin/zsh
# 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
set -eu
cd "$(dirname "$0")"
export PATH="$HOME/Tools/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
export PORT=4320
url=http://127.0.0.1:4320/#phone/examples
is_ready() {
  curl --silent --fail --max-time 1 "$url" | grep -q '知华排队'
}
if is_ready; then
  open "$url"
  exit 0
fi
if ! command -v node >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 24 ? 0 : 1)'; then
  echo "需要 Node.js 24 或更新版本。"
  exit 1
fi
node server.js --demo &
server_pid=$!
trap 'kill "$server_pid" 2>/dev/null || true' EXIT
for attempt in {1..40}; do
  if is_ready; then
    open "$url"
    echo "关闭这个终端窗口或按 Control+C 可停止服务。"
    wait "$server_pid"
    exit 0
  fi
  sleep 0.2
done
echo "启动失败，请检查本机 4320 端口。"
exit 1
