#!/usr/bin/env bash
# setup.sh — One-time / auto-check setup for ANY Linux, WSL2, or macOS PC.
#
# - Fast & 100% offline when dependencies are already installed.
# - Detects missing system tools (gcc, make, python3, bc, awk, bash).
# - Creates .venv and installs Flask dependencies only if missing.
# - Builds (or rebuilds for this CPU architecture) the native ./minishell binary.

set -euo pipefail

cd "$(dirname "$0")"

QUIET=0
for arg in "$@"; do
    case "$arg" in
        --quiet|-q) QUIET=1 ;;
    esac
done

log() {
    if [ "$QUIET" -eq 0 ]; then
        echo "$@"
    fi
}

check_pkg_cmd() {
    if command -v apt-get >/dev/null 2>&1; then
        echo "sudo apt-get update && sudo apt-get install -y gcc make libc6-dev bash coreutils procps gawk bc python3 python3-venv python3-pip"
    elif command -v dnf >/dev/null 2>&1; then
        echo "sudo dnf install -y gcc make bash coreutils procps-ng gawk bc python3 python3-pip"
    elif command -v pacman >/dev/null 2>&1; then
        echo "sudo pacman -Sy --needed gcc make bash coreutils procps-ng gawk bc python python-pip"
    elif command -v apk >/dev/null 2>&1; then
        echo "sudo apk add --no-cache gcc make musl-dev bash coreutils procps gawk bc python3 py3-pip"
    elif command -v brew >/dev/null 2>&1; then
        echo "brew install gcc make bash gawk bc python"
    else
        echo "Install: gcc, make, bash, coreutils, procps, awk, bc, python3, python3-venv, pip"
    fi
}

# ── 1. Check required system CLI tools ────────────────────────────────────────
MISSING=()
for tool in gcc make bash python3 awk bc; do
    if ! command -v "$tool" >/dev/null 2>&1; then
        MISSING+=("$tool")
    fi
done

if [ "${#MISSING[@]}" -gt 0 ]; then
    echo "[!] Missing system tool(s): ${MISSING[*]}"
    INSTALL_CMD="$(check_pkg_cmd)"
    echo "    Recommended command:"
    echo "      $INSTALL_CMD"
    if [ -t 0 ] && [[ "$INSTALL_CMD" == sudo* || "$INSTALL_CMD" == brew* ]]; then
        read -r -p "    Install automatically now? [Y/n]: " ans
        if [[ -z "$ans" || "$ans" =~ ^[Yy]$ ]]; then
            eval "$INSTALL_CMD"
        else
            echo "[ERROR] Please install the missing tools above and re-run."
            exit 1
        fi
    else
        echo "[ERROR] Install the missing tools above and re-run."
        exit 1
    fi
fi

# ── 2. Ensure Python Flask environment (offline-safe if already installed) ────
py_has_deps() {
    local py="$1"
    [ -x "$py" ] && "$py" -c "import flask, flask_cors" >/dev/null 2>&1
}

if py_has_deps ".venv/bin/python"; then
    log "[OK] Python venv ready (.venv/bin/python)"
elif py_has_deps "$(command -v python3)"; then
    log "[OK] System python3 already has Flask dependencies"
else
    log "[*] Setting up isolated Python environment (.venv)..."
    if ! python3 -m venv .venv 2>/dev/null; then
        if command -v apt-get >/dev/null 2>&1; then
            echo "[!] python3-venv is missing."
            if [ -t 0 ]; then
                read -r -p "    Install python3-venv now with sudo? [Y/n]: " ans
                if [[ -z "$ans" || "$ans" =~ ^[Yy]$ ]]; then
                    sudo apt-get update && sudo apt-get install -y python3-venv python3-pip
                    python3 -m venv .venv
                else
                    echo "[ERROR] Run: sudo apt-get install -y python3-venv python3-pip"
                    exit 1
                fi
            else
                echo "[ERROR] Run: sudo apt-get install -y python3-venv python3-pip"
                exit 1
            fi
        else
            echo "[ERROR] Could not create .venv. Ensure python3 venv/pip support is installed."
            exit 1
        fi
    fi

    log "[*] Installing Python packages (requires internet once)..."
    .venv/bin/pip install --no-cache-dir -r web/requirements.txt
    if ! py_has_deps ".venv/bin/python"; then
        echo "[ERROR] Flask installation failed. Check internet connection and try again."
        exit 1
    fi
    log "[OK] Python dependencies installed."
fi

# ── 3. Compile ./minishell natively for this PC's CPU/OS ─────────────────────
if [ -x "./minishell" ] && printf 'exit\n' | ./minishell >/dev/null 2>&1; then
    make >/dev/null
    log "[OK] C99 Mini Shell binary ready (./minishell)"
else
    log "[*] Building C99 Mini Shell binary for this machine..."
    make clean >/dev/null
    make
    log "[OK] Build complete (./minishell)"
fi

log "[DONE] Mini Shell & OS Lab Studio is ready to run offline!"
