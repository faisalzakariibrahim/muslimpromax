#!/usr/bin/env bash
# Builds the web app for muslimpromax.app and packs it for Hostinger.
# Usage: bash hosting/pack.sh <output.zip>   (run "npm ci" once first)
set -euo pipefail
OUT=$(realpath -m "${1:?usage: hosting/pack.sh <output.zip>}")
cd "$(dirname "$0")/.."
EXPO_PUBLIC_WEB_URL="${EXPO_PUBLIC_WEB_URL:-https://muslimpromax.app}" npx expo export -p web --clear
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
cp hosting/server.js hosting/package.json "$TMP/"
cp -r dist "$TMP/dist"
# Pre-compress text files: the main script drops from 7.8 MB to about 1 MB.
node - "$TMP/dist" <<'JS'
const fs = require("fs"), path = require("path"), zlib = require("zlib");
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const f = path.join(d, e.name);
    if (e.isDirectory()) walk(f);
    else if (/\.(js|css|html|json|svg|ttf)$/.test(e.name)) {
      const b = fs.readFileSync(f);
      if (b.length > 1024) fs.writeFileSync(f + ".br", zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 10, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: b.length } }));
    }
  }
})(process.argv[2]);
JS
rm -f "$OUT"
(cd "$TMP" && zip -q -r -X "$OUT" .)
ls -la "$OUT"
