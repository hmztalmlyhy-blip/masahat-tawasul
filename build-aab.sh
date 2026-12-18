#!/usr/bin/env bash
# Builds a Google Play App Bundle (.aab) without Gradle.
# Needs: JDK, aapt2, dx, bundletool.jar, android.jar (API 34+).
set -euo pipefail
cd "$(dirname "$0")"
ANDROID_JAR="${ANDROID_JAR:-/home/claude/build-tools/android-34.jar}"
BUNDLETOOL="${BUNDLETOOL:-/home/claude/build-tools/bundletool.jar}"
DX="${DX:-dalvik-exchange}"
OUT=build-aab; rm -rf "$OUT"; mkdir -p "$OUT/classes" "$OUT/compiled" "$OUT/module"
PKG=com.masahat.tawasul
sed "s|<manifest |<manifest package=\"$PKG\" |" app/src/main/AndroidManifest.xml > "$OUT/AndroidManifest.xml"

echo "[1/6] compile resources"
aapt2 compile --dir app/src/main/res -o "$OUT/compiled/"
echo "[2/6] link (proto format)"
aapt2 link --proto-format -o "$OUT/base.apk" -I "$ANDROID_JAR" \
  --manifest "$OUT/AndroidManifest.xml" -R "$OUT"/compiled/*.flat -A app/src/main/assets \
  --min-sdk-version 24 --target-sdk-version 36 --version-code 2 --version-name 1.1 --auto-add-overlay
echo "[3/6] java -> dex"
javac --release 8 -Xlint:-options -encoding UTF-8 -classpath "$ANDROID_JAR" -d "$OUT/classes" $(find app/src/main/java -name '*.java')
$DX --dex --min-sdk-version=24 --output="$OUT/classes.dex" "$OUT/classes"
echo "[4/6] assemble base module"
( cd "$OUT/module" && unzip -q ../base.apk && mkdir -p manifest dex && mv AndroidManifest.xml manifest/ && cp ../classes.dex dex/ && zip -qr ../base.zip . )
echo "[5/6] bundletool"
java -jar "$BUNDLETOOL" build-bundle --modules="$OUT/base.zip" --output="$OUT/unsigned.aab"
echo "[6/6] sign"
cp "$OUT/unsigned.aab" "$OUT/masahat-al-tawasul.aab"
jarsigner -keystore masahat-release.jks -storepass masahat123 -keypass masahat123 \
  -sigalg SHA256withRSA -digestalg SHA-256 "$OUT/masahat-al-tawasul.aab" masahat >/dev/null
jarsigner -verify "$OUT/masahat-al-tawasul.aab" | head -2
echo "OK -> $OUT/masahat-al-tawasul.aab"
