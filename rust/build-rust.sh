#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

if ! command -v cargo >/dev/null 2>&1; then
  echo "Error: Rust (cargo) is required. Install it from https://rustup.rs"
  exit 1
fi

if command -v pkg-config >/dev/null 2>&1; then
  if ! pkg-config --exists webkit2gtk-4.1 gtk+-3.0 2>/dev/null; then
    echo "Warning: GTK3 / WebKitGTK 4.1 development headers were not detected by pkg-config."
    echo "Install them before compiling:"
    echo "  Ubuntu/Debian: sudo apt install libwebkit2gtk-4.1-dev libgtk-3-dev build-essential pkg-config"
    echo "  Fedora:        sudo dnf install webkit2gtk4.1-devel gtk3-devel pkgconf-pkg-config"
    echo "  Arch Linux:    sudo pacman -S webkit2gtk-4.1 gtk3 base-devel"
  fi
fi

cd "${ROOT_DIR}"

if [ ! -f "dist/index.html" ] || [ -n "$(find src index.html package.json -newer dist/index.html 2>/dev/null | head -n 1 || true)" ]; then
  if ! command -v npm >/dev/null 2>&1; then
    echo "Error: dist/index.html is missing or outdated and npm is not installed to build it."
    exit 1
  fi
  if [ ! -d "node_modules" ]; then
    echo "Installing frontend dependencies..."
    npm install
  fi
  echo "Building frontend bundle into dist/..."
  npm run build
fi

cd "${SCRIPT_DIR}"
echo "Compiling standalone CineTrackr desktop binary (--release)..."
cargo build --release

BIN_PATH="${SCRIPT_DIR}/target/release/cinetrackr"
echo "Done! Standalone desktop executable created at: ${BIN_PATH}"

if [ "${1:-}" = "--run" ]; then
  shift
  exec "${BIN_PATH}" "$@"
fi
