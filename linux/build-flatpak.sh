#!/usr/bin/env bash
# Build and install CineTrackr as a Flatpak (user install).
#   ./linux/build-flatpak.sh            build + install
#   ./linux/build-flatpak.sh --bundle   also write CineTrackr.flatpak for sharing
set -euo pipefail

cd "$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MANIFEST="linux/flatpak/com.cinetrackr.App.yml"
APP_ID="com.cinetrackr.App"

for tool in flatpak flatpak-builder; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "Missing '$tool'. On Fedora run: sudo dnf install flatpak flatpak-builder"
    exit 1
  fi
done

flatpak remote-add --user --if-not-exists flathub https://dl.flathub.org/repo/flathub.flatpakrepo

if [ "${1:-}" = "--bundle" ]; then
  flatpak-builder --user --force-clean --install-deps-from=flathub \
    --repo=repo build-dir "$MANIFEST"
  flatpak build-bundle repo CineTrackr.flatpak "$APP_ID"
  echo "Bundle written to ./CineTrackr.flatpak  (install: flatpak install --user CineTrackr.flatpak)"
else
  flatpak-builder --user --install --force-clean --install-deps-from=flathub \
    build-dir "$MANIFEST"
  echo "Done. Run with: flatpak run $APP_ID"
fi
