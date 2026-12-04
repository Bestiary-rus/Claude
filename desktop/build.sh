#!/bin/sh
# Сборка Warden для Windows (запускается в Linux, Wine не нужен):
#   dist/Warden-<версия>-Setup.exe    — установщик: ставится без прав администратора, ярлыки на рабочем столе и в «Пуске»
#   dist/Warden-<версия>-portable.zip — переносная версия: данные рядом с программой, в папке Warden-data
# Нужны: node и npm, python3, makensis (пакет nsis). Значки уже лежат в build/ и app/ (пересобрать: node make-icon.js).
set -e
cd "$(dirname "$0")"
export LANG=C.UTF-8 LC_ALL=C.UTF-8   # без UTF-8 makensis падает на русском тексте
VER=$(node -p "require('./app/package.json').version")
APPVER=$(sed -n "s/^const APP_VERSION = '\(.*\)';/\1/p" ../src/js/00-core.js)
[ "$VER" = "$APPVER" ] || [ "$VER" = "$APPVER.0" ] || { echo "версии не совпадают: app/package.json $VER, приложение $APPVER"; exit 1; }

python3 ../src/build.py >/dev/null
cp ../safe.html app/safe.html
[ -d node_modules ] || npm install --no-audit --no-fund
[ -f build/icon.ico ] && [ -f app/icon.png ] && [ -f app/icon-snow.png ] && [ -f app/icon-cap.png ] && [ -f build/welcome.bmp ] || node make-icon.js

rm -rf dist
npx electron-packager app Warden --platform=win32 --arch=x64 --electron-version=31.7.7 --asar \
  --out=dist --overwrite --quiet
APPDIR=dist/Warden-win32-x64
node patch-exe.mjs "$APPDIR/Warden.exe" build/icon.ico "$VER"

# переносная версия
cp -r "$APPDIR" dist/Warden
cp portable.txt "Как запустить.txt" dist/Warden/
python3 zipdir.py dist/Warden "dist/Warden-$VER-portable.zip"

# установщик
node nsis-files.js "$APPDIR" > build/uninstall-files.nsh
makensis -V2 -INPUTCHARSET UTF8 -DVERSION="$VER" -DSRC="$APPDIR" -DOUTFILE="dist/Warden-$VER-Setup.exe" installer.nsi
ls -la "dist/Warden-$VER-Setup.exe" "dist/Warden-$VER-portable.zip"
