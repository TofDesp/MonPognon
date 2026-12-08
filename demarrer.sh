#!/usr/bin/env bash
# Mon Pognon — démarrage local (Mac / Linux). Télécharge PocketBase au premier lancement.
set -e
cd "$(dirname "$0")"
VERSION="0.40.6"
if [ ! -x ./pocketbase ]; then
  OS=$(uname -s | tr '[:upper:]' '[:lower:]')
  ARCH=$(uname -m); case "$ARCH" in x86_64) ARCH=amd64;; aarch64|arm64) ARCH=arm64;; esac
  URL="https://github.com/pocketbase/pocketbase/releases/download/v${VERSION}/pocketbase_${VERSION}_${OS}_${ARCH}.zip"
  echo "Téléchargement de PocketBase ${VERSION} (${OS}/${ARCH})…"
  curl -fL -o pb.zip "$URL"
  unzip -o -q pb.zip pocketbase && rm pb.zip && chmod +x pocketbase
  [ "$OS" = "darwin" ] && xattr -d com.apple.quarantine pocketbase 2>/dev/null || true
fi
echo "Mon Pognon : http://127.0.0.1:8090  (Ctrl+C pour arrêter)"
( sleep 2; (command -v open >/dev/null && open http://127.0.0.1:8090) || (command -v xdg-open >/dev/null && xdg-open http://127.0.0.1:8090) || true ) &
exec ./pocketbase serve --http 127.0.0.1:8090
