#!/usr/bin/env bash
# Run the same tests against a copy taken from the actual disk image.
set -euo pipefail
cd "$(dirname "$0")/.."
test "$(uname -m)" = arm64
dmg=SuperBioAgent-mac-arm64.dmg
version="$(node -p "require('./package.json').version")"
tmp="$(mktemp -d "${TMPDIR:-/tmp}/sba.XXXXXXXX")"
volume="$tmp/volume"
app="$tmp/SuperBioAgent.app"
mounted=false
cleanup() {
  if [[ "$mounted" = true ]]; then
    hdiutil detach "$volume" || return 1
  fi
  rm -rf "$tmp"
}
trap cleanup EXIT
hdiutil verify "release/$dmg"
mkdir "$volume"
hdiutil attach -readonly -nobrowse -noautoopen -mountpoint "$volume" "release/$dmg"
mounted=true
test "$(readlink "$volume/Applications")" = /Applications
ditto "$volume/SuperBioAgent.app" "$app"
hdiutil detach "$volume"
mounted=false

exe="$app/Contents/MacOS/SuperBioAgent"
test "$(lipo -archs "$exe")" = arm64
test "$(plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist")" = "$version"
codesign --verify --deep --strict "$app"
SBA_TEST_EXE="$exe" pnpm test:e2e

mkdir -p dist/macos-arm64
cp "release/$dmg" "dist/macos-arm64/$dmg"
(cd dist/macos-arm64 && shasum -a 256 "$dmg" > SHA256SUMS-mac.txt)
