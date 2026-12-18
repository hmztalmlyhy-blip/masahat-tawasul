#!/usr/bin/env bash
# Builds a signed APK without Gradle (needs: JDK 8+, aapt, dx, zipalign, apksigner, android.jar API 34).
# Usage: ANDROID_JAR=/path/to/android-34/android.jar ./build-apk.sh
set -euo pipefail
cd "$(dirname "$0")"
ANDROID_JAR="${ANDROID_JAR:-/home/claude/build-tools/android-34.jar}"

DX="${DX:-dalvik-exchange}"
OUT=build; rm -rf "$OUT"; mkdir -p "$OUT/classes" "$OUT/gen"
PKG=com.masahat.tawasul
MAN="$OUT/AndroidManifest.xml"
sed "s|<manifest |<manifest package=\"$PKG\" |" app/src/main/AndroidManifest.xml > "$MAN"

echo "[1/6] resources"
aapt package -f -m -J "$OUT/gen" -M "$MAN" -S app/src/main/res -A app/src/main/assets \
  -I "$ANDROID_JAR" --min-sdk-version 24 --target-sdk-version 36 \
  --version-code 2 --version-name 1.1 -F "$OUT/unsigned.apk"

echo "[2/6] compile java"
javac --release 8 -Xlint:-options -encoding UTF-8 -classpath "$ANDROID_JAR" -d "$OUT/classes" \
  $(find app/src/main/java "$OUT/gen" -name '*.java')

echo "[3/6] dex"
$DX --dex --min-sdk-version=24 --output="$OUT/classes.dex" "$OUT/classes"

echo "[4/6] add dex"
( cd "$OUT" && aapt add -f unsigned.apk classes.dex >/dev/null )

echo "[5/6] align"
zipalign -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"

echo "[6/6] sign"
apksigner sign --ks masahat-release.jks --ks-pass pass:masahat123 --key-pass pass:masahat123 \
  --ks-key-alias masahat --out "$OUT/masahat-al-tawasul.apk" "$OUT/aligned.apk"
apksigner verify --verbose "$OUT/masahat-al-tawasul.apk" | head -5
echo "OK -> $OUT/masahat-al-tawasul.apk"
