#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${APP_DIR}"

REBUILD=false
OPEN_BROWSER="${OPEN_BROWSER:-1}"
for arg in "$@"; do
  case "${arg}" in
    --rebuild) REBUILD=true ;;
    --no-browser) OPEN_BROWSER=0 ;;
  esac
done

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js 22+ is required. Install it from https://nodejs.org or your distro package manager."
  exit 1
fi

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
if [ "${NODE_MAJOR}" -lt 22 ]; then
  echo "Error: Node.js 22 or newer is required (found $(node -v))."
  exit 1
fi

if [ ! -d "node_modules" ]; then
  echo "Installing dependencies..."
  npm install
fi

if [ "${REBUILD}" = true ] || [ ! -f "dist/index.html" ] || [ -n "$(find src public index.html package.json -newer dist/index.html 2>/dev/null | head -n 1)" ]; then
  echo "Building production frontend..."
  npm run build
fi

PORT="${PORT:-3000}"
echo "Starting CineTrackr on http://localhost:${PORT} ..."

if [ "${OPEN_BROWSER}" = "1" ] && command -v xdg-open >/dev/null 2>&1; then
  (
    for _ in $(seq 1 30); do
      if node -e "fetch('http://127.0.0.1:${PORT}/').then(() => process.exit(0)).catch(() => process.exit(1))" >/dev/null 2>&1; then
        xdg-open "http://localhost:${PORT}" >/dev/null 2>&1 || true
        break
      fi
      sleep 0.25
    done
  ) &
fi

NODE_ENV=production PORT="${PORT}" exec node server.ts
