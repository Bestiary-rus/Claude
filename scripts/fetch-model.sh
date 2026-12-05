#!/usr/bin/env bash
# Скачивает русскую модель Vosk и перепаковывает в .tar.gz для vosk-browser.
# Модель: vosk-model-small-ru-0.22 (Apache 2.0), https://alphacephei.com/vosk/models
set -euo pipefail
NAME="vosk-model-small-ru-0.22"
OUT_DIR="${1:-public/models}"
OUT="$OUT_DIR/$NAME.tar.gz"
mkdir -p "$OUT_DIR"
if [ -s "$OUT" ]; then echo "Модель уже есть: $OUT"; exit 0; fi
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
curl -fL --retry 4 --retry-delay 5 -o "$TMP/model.zip" "https://alphacephei.com/vosk/models/$NAME.zip"
unzip -q "$TMP/model.zip" -d "$TMP"
test -d "$TMP/$NAME/am" || { echo "Неожиданная структура архива"; ls -R "$TMP" | head; exit 1; }
# vosk-browser ждёт tar.gz с одной папкой верхнего уровня
tar -C "$TMP" -czf "$OUT" "$NAME"
ls -la "$OUT"
