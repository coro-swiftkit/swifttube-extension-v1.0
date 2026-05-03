#!/usr/bin/env zsh
# Build a clean Chrome Web Store zip from this folder.
# Regenerates icons/ from assets/SVG-SwiftTube-128p.png, then zips the package
# excluding everything listed in .zipignore.
#
# Usage: ./build.sh

set -euo pipefail
cd "${0:A:h}"

MASTER="assets/SVG-SwiftTube-128p.png"
if [[ ! -f "$MASTER" ]]; then
  print -P "%F{red}Missing $MASTER%f" >&2
  exit 1
fi

VERSION=$(grep -E '"version"' manifest.json | head -n1 | sed -E 's/.*"version": *"([^"]+)".*/\1/')
NAME="swifttube-${VERSION}.zip"
OUT_DIR="dist"
OUT="${OUT_DIR}/${NAME}"

print -P "%F{cyan}Regenerating icons/ from $MASTER%f"
mkdir -p icons
for size in 16 32 48 128; do
  sips -z $size $size "$MASTER" --out "icons/${size}.png" >/dev/null
done

print -P "%F{cyan}Cleaning macOS metadata%f"
find . -name ".DS_Store" -delete

mkdir -p "$OUT_DIR"
rm -f "$OUT"

# Build exclude args from .zipignore (one pattern per line, # = comment).
EXCLUDES=()
while IFS= read -r line; do
  [[ -z "$line" || "$line" == \#* ]] && continue
  EXCLUDES+=("-x" "$line" "-x" "*/$line")
done < .zipignore

print -P "%F{cyan}Zipping → $OUT%f"
zip -r "$OUT" . "${EXCLUDES[@]}" >/dev/null

print -P "%F{green}Built $OUT (v$VERSION)%f"
unzip -l "$OUT"
