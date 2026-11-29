#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
HOST="127.0.0.1"
PORT="8765"
URL="http://${HOST}:${PORT}/"
PING_URL="http://${HOST}:${PORT}/api/ping"

# 申请 Termux 唤醒锁，防止小米澎湃 OS 切后台 15 秒冻结 Python 进程
termux-wake-lock >/dev/null 2>&1 || true

detect_device() {
  if [ -n "${1:-}" ]; then
    printf '%s' "$1"
    return
  fi
  if [ -n "${OO_DEVICE_ID:-}" ]; then
    printf '%s' "$OO_DEVICE_ID"
    return
  fi
  local model
  model="$(getprop ro.product.model 2>/dev/null || true)"
  local lowered
  lowered="$(printf '%s' "$model" | tr '[:upper:]' '[:lower:]')"
  case "$lowered" in
    *pad*|*tablet*|*2409*|*2410*|*2401*)
      printf 'pad7'
      ;;
    *)
      printf 'phone17'
      ;;
  esac
}

DEV_ID="$(detect_device "${1:-}")"

PY_BIN="python3"
if ! command -v "$PY_BIN" >/dev/null 2>&1; then
  PY_BIN="python"
fi

if ! command -v "$PY_BIN" >/dev/null 2>&1; then
  echo "[ObjectOrient] 未检测到 Python，请先运行: bash \"$SCRIPT_DIR/termux_setup.sh\""
  exit 1
fi

is_port_bound() {
  "$PY_BIN" -c "import socket,sys; s=socket.socket(); s.settimeout(0.3); rc=s.connect_ex(('${HOST}', ${PORT})); s.close(); sys.exit(0 if rc==0 else 1)" >/dev/null 2>&1
}

is_server_alive() {
  "$PY_BIN" -c "import json,sys,urllib.request
try:
    with urllib.request.urlopen('${PING_URL}', timeout=1.2) as resp:
        payload = json.loads(resp.read().decode('utf-8'))
        sys.exit(0 if resp.status == 200 and payload.get('ok') is True else 1)
except Exception:
    sys.exit(1)
" >/dev/null 2>&1
}

open_browser() {
  if command -v termux-open-url >/dev/null 2>&1; then
    termux-open-url "$URL" >/dev/null 2>&1 || am start -a android.intent.action.VIEW -d "$URL" >/dev/null 2>&1 || true
  else
    am start -a android.intent.action.VIEW -d "$URL" >/dev/null 2>&1 || true
  fi
}

LOG_DIR="${TMPDIR:-/data/data/com.termux/files/usr/tmp}"
mkdir -p "$LOG_DIR"
LOG_FILE="$LOG_DIR/oo_server_${PORT}.log"
PID_FILE="$LOG_DIR/oo_server_${PORT}.pid"

if is_server_alive; then
  echo "[ObjectOrient] 本地服务健康运行中 ($URL)，直接打开浏览器..."
  open_browser
  exit 0
fi

# 端口被占用但 /api/ping 无响应，说明旧进程可能已被澎湃 OS 冻结或僵死
if is_port_bound || [ -f "$PID_FILE" ]; then
  echo "[ObjectOrient] 检测到旧服务无响应（可能被系统冻结），正在清理僵死进程并重启..."
  if [ -f "$PID_FILE" ]; then
    OLD_PID="$(cat "$PID_FILE" 2>/dev/null || true)"
    if [ -n "$OLD_PID" ]; then
      kill "$OLD_PID" >/dev/null 2>&1 || true
    fi
    rm -f "$PID_FILE"
  fi
  pkill -f "ObjectOrient/server.py" >/dev/null 2>&1 || true
  for _ in $(seq 1 10); do
    if ! is_port_bound; then
      break
    fi
    sleep 0.15
  done
  if is_port_bound; then
    pkill -9 -f "ObjectOrient/server.py" >/dev/null 2>&1 || true
    sleep 0.25
  fi
fi

echo "[ObjectOrient] 启动本地服务 ($URL, device=$DEV_ID)..."
nohup "$PY_BIN" "$SCRIPT_DIR/server.py" --host "$HOST" --port "$PORT" --device "$DEV_ID" >"$LOG_FILE" 2>&1 &
SERVER_PID="$!"
printf '%s\n' "$SERVER_PID" > "$PID_FILE"

for _ in $(seq 1 30); do
  if is_server_alive; then
    echo "[ObjectOrient] 服务就绪 (PID=$SERVER_PID)，正在唤起浏览器..."
    open_browser
    exit 0
  fi
  sleep 0.25
done

echo "[ObjectOrient] 警告: 服务启动超时 (/api/ping 未就绪)，请检查日志: $LOG_FILE"
exit 1
