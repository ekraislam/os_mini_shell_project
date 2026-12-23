#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

bash ./setup.sh --quiet
pkill -f '[w]eb/app.py' >/dev/null 2>&1 || true

echo "Starting Mini Shell & 70 OS Lab Experiments Studio..."
if [ -x ".venv/bin/python" ] && .venv/bin/python -c "import flask, flask_cors" >/dev/null 2>&1; then
    exec .venv/bin/python web/app.py
else
    exec python3 web/app.py
fi
