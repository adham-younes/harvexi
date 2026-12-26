#!/bin/sh
set -eu
cd "$(dirname "$0")"
sdk="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
bt="$sdk/build-tools/36.0.0"
jar="$sdk/platforms/android-36/android.jar"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p out "$tmp/classes"
"$bt/aapt2" compile --dir res -o "$tmp/res.zip"
"$bt/aapt2" link -I "$jar" --manifest AndroidManifest.xml -o "$tmp/base.apk" "$tmp/res.zip"
javac -encoding UTF-8 --release 8 -classpath "$jar" -d "$tmp/classes" MainActivity.java
"$bt/d8" --lib "$jar" --min-api 26 --output "$tmp" "$tmp"/classes/com/harvexi/localpreview/*.class
(cd "$tmp" && zip -q base.apk classes.dex)
"$bt/zipalign" -f 4 "$tmp/base.apk" out/harvexi-local-unsigned.apk
"$bt/aapt" dump badging out/harvexi-local-unsigned.apk | grep '^package:'
