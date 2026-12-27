#!/bin/sh
# Lay the site out in $1: the page and everything it imports, as they are in the repo.
# A second argument is a level to use in place of data/level.json.
set -eu
out=${1:-_site}
rm -rf "$out"; mkdir -p "$out/data" "$out/vendor"
cp index.html "$out"/
cp -r app cobol docs "$out"/ 2>/dev/null || cp -r app cobol "$out"/
mkdir -p "$out/vendor/cob3d"
cp -r vendor/cob3d/src vendor/cob3d/cobol vendor/cob3d/vendor "$out/vendor/cob3d/"
cp "${2:-data/level.json}" "$out/data/level.json"
touch "$out/.nojekyll"
echo "built $out"
