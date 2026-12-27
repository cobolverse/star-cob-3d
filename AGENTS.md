# Working on Star Cob 3D

- The page is static: `index.html` imports `app/main.js`, which compiles `cobol/` with the vendored cob3d and cobgl.
- Game frame is x right, y up, z ahead; `app/render.js` maps it to cob3d's frame (x, y, origin - z) with a floating origin.
- COBOL lines stay within column 72. Names that are COBOL reserved words (CELLS, WORLD as a picture) break the build.
- A table record's texel holds exactly as many floats as the record has fields.
- Before a PR: `npm test`, then `sh site/build.sh _site && node site/check.mjs _site`. CI also plays it on Direct3D 11.
- Engine changes belong in cobolverse/cob3d; re-vendor after they merge and update `vendor/cob3d/VERSION`.
