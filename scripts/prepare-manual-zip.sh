#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STAGE="$ROOT/.build/Apdata-Ponto-Extension"
ZIP="$ROOT/Apdata-Ponto-Extension.zip"

rm -rf "$STAGE" "$ZIP"
mkdir -p "$STAGE/icons"

files=(
  manifest.json
  content.js
  content.css
  popup.html
  popup.css
  popup.js
  apdata-shared.js
)

for name in "${files[@]}"; do
  cp "$ROOT/$name" "$STAGE/$name"
done

cp "$ROOT/extension/INSTALAR-MANUAL.txt" "$STAGE/INSTALAR-MANUAL.txt"

cp -a "$ROOT/icons/." "$STAGE/icons/"

(
  cd "$ROOT/.build"
  zip -r -q "$ZIP" Apdata-Ponto-Extension
)

rm -rf "$ROOT/.build"

echo "Criado: $ZIP"
echo "Usuário: descompactar e em chrome://extensions → Carregar sem compactação → esta pasta."