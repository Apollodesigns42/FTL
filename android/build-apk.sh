#!/usr/bin/env bash
# Baut die APK lokal. Voraussetzungen: JDK 17, Gradle ≥ 8.7, Android-SDK (ANDROID_HOME) mit Plattform 34.
set -euo pipefail
cd "$(dirname "$0")"
rm -rf app/src/main/assets/www
mkdir -p app/src/main/assets/www
cp -r ../index.html ../style.css ../js app/src/main/assets/www/
gradle assembleDebug --no-daemon
cp app/build/outputs/apk/debug/app-debug.apk ../Sternenflucht.apk
echo "Fertig: Sternenflucht.apk"
