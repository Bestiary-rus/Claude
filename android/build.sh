#!/bin/sh
# Сборка APK без Android Studio. TOOLS — папка с инструментами из Maven Central:
#   apktool-lib (из него берутся prebuilt/linux/aapt2 и android-framework.jar — его положить в prebuilt/),
#   dalvik-dx, apksig, org.robolectric:android-all.
set -e
cd "$(dirname "$0")"
: "${TOOLS:?укажите TOOLS=/путь/к/инструментам}"
OUT=out; rm -rf $OUT; mkdir -p $OUT/assets $OUT/classes $OUT/sign
python3 ../src/build.py >/dev/null
cp ../safe.html $OUT/assets/
"$TOOLS/prebuilt/linux/aapt2" compile --dir res -o $OUT/res.zip
mkdir -p $OUT/gen
"$TOOLS/prebuilt/linux/aapt2" link -o $OUT/base.apk --manifest AndroidManifest.xml \
  -I "$TOOLS/prebuilt/android-framework.jar" -A $OUT/assets --java $OUT/gen $OUT/res.zip
javac -encoding UTF-8 -nowarn -Xlint:-options --release 8 -cp "$(ls $TOOLS/android-all-*.jar)" -d $OUT/classes $(find src $OUT/gen -name '*.java')
java -cp "$(ls $TOOLS/dalvik-dx-*.jar)" com.android.dx.command.Main --dex --min-sdk-version=24 --output=$OUT/classes.dex $OUT/classes
python3 align.py $OUT/base.apk $OUT/classes.dex $OUT/unsigned.apk
# Подпись v2 (Android 7+); подпись v1 не нужна при minSdk 24
APKSIG="$(ls $TOOLS/apksig-*.jar)"
javac -nowarn -cp "$APKSIG" -d $OUT/sign Sign.java
java --add-exports java.base/sun.security.x509=ALL-UNNAMED --add-exports java.base/sun.security.pkcs=ALL-UNNAMED -cp "$APKSIG:$OUT/sign" Sign release.keystore budget budget $OUT/unsigned.apk ../MoySeif.apk
ls -la ../MoySeif.apk
