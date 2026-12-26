#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
sdk="${ANDROID_JAR:?}"
tools="${ANDROID_TOOLS:?}"
out="${BUILD_DIR:?}"
mkdir -p "$out"/{res/drawable-nodpi,classes,dex}
cp ../assets/icon-192.png "$out/res/drawable-nodpi/aura.png"
java -m jdk.compiler/com.sun.tools.javac.Main -source 8 -target 8 -Xlint:-options -encoding UTF-8 -cp "$sdk" -d "$out/classes" Ritorno.java
"$tools/d8" --min-api 26 --lib "$sdk" --output "$out/dex" "$out/classes/it/auratv/fallback/Ritorno.class"
"$tools/aapt2" compile --dir "$out/res" -o "$out/res.zip"
"$tools/aapt2" link -I "$sdk" --manifest AndroidManifest.xml -o "$out/unsigned.apk" "$out/res.zip"
zip -jq "$out/unsigned.apk" "$out/dex/classes.dex"
"$tools/zipalign" -f -p 4 "$out/unsigned.apk" "$out/aligned.apk"
"$tools/apksigner" sign --ks "${AURA_KEYSTORE:?}" --ks-pass file:"${AURA_PASS_FILE:?}" --out "$out/Auratv-Fallback.apk" "$out/aligned.apk"
"$tools/apksigner" verify --verbose "$out/Auratv-Fallback.apk"
"$tools/aapt2" dump badging "$out/Auratv-Fallback.apk" | head -15
