#!/usr/bin/env bash
# Build the probe zip: probe/src plus real pdf.js files (under their original
# .mjs names and as .js copies) and a >1 MB PDF. Prints the zip path.
#   build-zip.sh [output.zip]     default: /tmp/sectile-moodle-probe/probe.zip
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../../.." && pwd)"
pdfjs="$repo/node_modules/pdfjs-dist"
big="$repo/test/fixtures/out/big.pdf"
out="${1:-/tmp/sectile-moodle-probe/probe.zip}"

[ -d "$pdfjs" ] || { echo "missing $pdfjs (run npm install)" >&2; exit 1; }
[ -f "$big" ] || (cd "$repo" && node test/fixtures/generate.mjs --big >&2)

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
stage="$work/stage"
cp -r "$here/src" "$stage"
mkdir -p "$stage/build" "$stage/wasm" "$stage/cmaps" "$stage/standard_fonts"
cp "$pdfjs/build/pdf.mjs" "$pdfjs/build/pdf.worker.mjs" "$stage/build/"
cp "$pdfjs/build/pdf.mjs" "$stage/build/pdf.js"
cp "$pdfjs/build/pdf.worker.mjs" "$stage/build/pdf.worker.js"
head -c 20000 "$pdfjs/build/pdf.mjs.map" > "$stage/build/pdf.mjs.map"
cp "$pdfjs/wasm/qcms_bg.wasm" "$pdfjs/wasm/openjpeg.wasm" "$pdfjs/wasm/openjpeg_nowasm_fallback.js" "$stage/wasm/"
cp "$pdfjs/cmaps/78-EUC-H.bcmap" "$stage/cmaps/"
cp "$pdfjs/standard_fonts/FoxitFixed.pfb" "$pdfjs/standard_fonts/LiberationSans-BoldItalic.ttf" "$stage/standard_fonts/"

# Four copies of the fixture under different names so that qpdf does not share
# their objects: ~1.3 MB, enough for many 64 KiB range requests.
for n in a b c d; do cp "$big" "$work/$n.pdf"; done
qpdf --empty --pages "$work/a.pdf" "$work/b.pdf" "$work/c.pdf" "$work/d.pdf" -- "$stage/deck.pdf"

mkdir -p "$(dirname "$out")"
out="$(cd "$(dirname "$out")" && pwd)/$(basename "$out")"
rm -f "$out"
(cd "$stage" && zip -qr "$out" .)
echo "$out"
