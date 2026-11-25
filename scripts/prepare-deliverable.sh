#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="$ROOT/deliverable/extension"

rm -rf "$DEST"
mkdir -p "$DEST/icons"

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
  cp "$ROOT/$name" "$DEST/$name"
done

cp -a "$ROOT/icons/." "$DEST/icons/"

"$ROOT/scripts/prepare-manual-zip.sh"

echo "Pacote atualizado: $ROOT/deliverable"
echo "Distribua a pasta deliverable/ (zip) com Instalar-Apdata-Ponto.cmd"
echo "Instalação manual: $ROOT/Apdata-Ponto-Extension.zip"