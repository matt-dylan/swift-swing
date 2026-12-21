#!/bin/sh
# Copy the shipped web app (repo root) into native/www for Capacitor.
# Run from native/ (or via `npm run sync-web`).  The root app stays the single
# source of truth: never edit files inside www/ — edit the root and re-run this.
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/native/www"
rm -rf "$OUT"
mkdir -p "$OUT/js" "$OUT/icons"
for f in index.html styles.css legal.css manifest.webmanifest sw.js \
         privacy.html terms.html support.html \
         js/app.js js/data.js; do
  cp "$ROOT/$f" "$OUT/$f"
done
cp "$ROOT"/icons/*.png "$OUT/icons/"
echo "synced web app -> native/www ($(du -sh "$OUT" | cut -f1))"
