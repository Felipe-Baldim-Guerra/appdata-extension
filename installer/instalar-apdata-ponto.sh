#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$DIR"

if command -v python3 >/dev/null 2>&1; then
  exec python3 "$DIR/install.py"
fi

if command -v python >/dev/null 2>&1; then
  exec python "$DIR/install.py"
fi

echo "Python 3 não encontrado. Instale python3 e o pacote python3-tk."
exit 1