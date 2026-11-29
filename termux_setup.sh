#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"

detect_device() {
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

DEV_ID="$(detect_device)"
MODEL_RAW="$(getprop ro.product.model 2>/dev/null || echo unknown)"

echo "=========================================="
echo " ObjectOrient Termux 一键初始化"
echo " 工作目录: $SCRIPT_DIR"
echo " 设备型号: $MODEL_RAW -> 自动识别为: $DEV_ID"
echo "=========================================="

if [ ! -d "$HOME/storage/shared" ]; then
  echo "[1/4] 申请 Android 存储访问权限 (请在弹窗中点击允许)..."
  termux-setup-storage || true
else
  echo "[1/4] 已有存储权限 ($HOME/storage/shared)。"
fi

if ! command -v python3 >/dev/null 2>&1 && ! command -v python >/dev/null 2>&1; then
  echo "[2/4] 安装 Python 3..."
  pkg update -y
  pkg install -y python
else
  echo "[2/4] Python 已就绪: $(command -v python3 || command -v python)"
fi

echo "[3/4] 设置启动脚本权限..."
chmod +x "$SCRIPT_DIR/start_termux.sh"
if [ -f "$SCRIPT_DIR/server.py" ]; then
  chmod +x "$SCRIPT_DIR/server.py"
fi

echo "[4/4] 生成桌面快捷方式与命令行入口..."
mkdir -p "$HOME/.shortcuts" "$HOME/bin"

cat > "$HOME/.shortcuts/面向对象学习.sh" <<EOF
#!/usr/bin/env bash
export OO_DEVICE_ID="$DEV_ID"
exec "$SCRIPT_DIR/start_termux.sh"
EOF
chmod +x "$HOME/.shortcuts/面向对象学习.sh"

cat > "$HOME/bin/oo-start" <<EOF
#!/usr/bin/env bash
export OO_DEVICE_ID="$DEV_ID"
exec "$SCRIPT_DIR/start_termux.sh" "\$@"
EOF
chmod +x "$HOME/bin/oo-start"

echo ""
echo "初始化完成！"
echo "1. 在手机/平板桌面添加 Termux:Widget 小部件，即可一键点击「面向对象学习.sh」启动。"
echo "2. 或在 Termux 中直接运行: bash \"$SCRIPT_DIR/start_termux.sh\""
echo "   (若将 ~/bin 加入 PATH，也可直接输入 oo-start)"
echo ""
echo "=========================================="
echo " 【重要·小米澎湃 OS 后台保活必做设置】"
echo "=========================================="
echo " 为防止切到浏览器刷题/看 PDF 时后端被系统冻结（导致 PDF 加载卡住），请完成以下两步："
echo " 第 1 步：打开「设置 -> 应用设置 -> 应用管理 -> Termux -> 省电策略」，勾选「无限制」。"
echo " 第 2 步：在多任务切换界面长按/下拉 Termux 卡片并点击「锁定」，允许其后台常驻。"
echo " （提示：start_termux.sh 也会自动申请 termux-wake-lock，并在检测到服务假死时自动重启）"
echo "=========================================="
