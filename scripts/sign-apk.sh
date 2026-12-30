#!/usr/bin/env bash
# Signs the release APK. The first run makes the signing key and its password in tools/signing/ (git-ignored).
# Back both up: without them no later version can update the installed app.
set -euo pipefail
REPO=$(cd "$(dirname "$0")/.." && pwd)
export JAVA_HOME=${JAVA_HOME:-$REPO/../meditation_metronome/.tools/jdk}
export PATH=$JAVA_HOME/bin:$PATH
APKSIGNER=$REPO/tools/android-sdk/build-tools/36.0.0/apksigner
DIR=$REPO/tools/signing
KEY=$DIR/release.p12
PASS=$DIR/release-keystore-password.txt
ALIAS=simplebudget
VERSION=$(sed -n 's/^  "version": "\(.*\)",$/\1/p' "$REPO/package.json")
IN=$REPO/android/app/build/outputs/apk/release/app-release-unsigned.apk
OUT=$REPO/release/$VERSION/simple-budget-$VERSION.apk

[ -f "$IN" ] || { echo "No unsigned APK at $IN. Build it first."; exit 1; }
if [ ! -f "$KEY" ]; then
  [ ! -e "$PASS" ] || { echo "$PASS exists without a key. Restore the key from your backup."; exit 1; }
  mkdir -p "$DIR"; chmod 700 "$DIR"
  (umask 077; head -c 32 /dev/urandom | base64 | tr -d '/+=\n' > "$PASS")
  keytool -genkeypair -keystore "$KEY" -storetype PKCS12 -storepass:file "$PASS" -alias "$ALIAS" \
    -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Wyrcan LLC, O=Wyrcan LLC, C=US"
  chmod 600 "$KEY"
  echo "New signing key made. Back up everything in $DIR outside this computer."
fi
mkdir -p "$(dirname "$OUT")"
# These two flags let F-Droid copy the signature onto its own build.
"$APKSIGNER" sign --alignment-preserved true --v4-signing-enabled false --ks "$KEY" --ks-key-alias "$ALIAS" \
  --ks-pass "file:$PASS" --out "$OUT" "$IN"
"$APKSIGNER" verify --print-certs "$OUT" | grep -i "SHA-256"
echo "Signed: $OUT"
