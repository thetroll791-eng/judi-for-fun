#!/bin/bash
# Gabungkan part client jadi satu index.html, output ke server/public/
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
OUT="$DIR/../server/public/index.html"
mkdir -p "$(dirname "$OUT")"
cat "$DIR/c0_head.html" \
    "$DIR/c1_a.css" \
    "$DIR/c1_b.css" \
    "$DIR/c1_c.css" \
    "$DIR/c1_d.css" \
    "$DIR/c2_body.html" \
    "$DIR/c3_core.js" \
    "$DIR/c4_fx_shell.js" \
    "$DIR/c5_games1.js" \
    "$DIR/c6_games2.js" \
    "$DIR/c7_panels_boot.js" > "$OUT"
cp "$DIR/config.js" "$(dirname "$OUT")/config.js"
echo "OK -> $OUT ($(wc -c < "$OUT") bytes, $(wc -l < "$OUT") lines)"
