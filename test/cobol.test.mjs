// Every program compiles: the rules to JavaScript, the pictures to GLSL, in every pass the
// page draws. If Khronos's glslangValidator is installed it has to agree that the GLSL is good,
// and if GnuCOBOL is, the rules have to compile there too. Lines stay inside columns 8 to 72.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compile } from "../vendor/cob3d/vendor/cobgl/src/cobgl.js";
import { FULL_SCREEN } from "../vendor/cob3d/vendor/cobgl/src/library.js";
import { PROGRAMS, passes } from "../app/programs.js";
import { punchCard } from "../app/card.js";
import { buildLevel } from "../app/level.js";
import { own, ownBooks, engine, level, root, fileOf } from "./sources.mjs";

const has = (tool, arg) => { try { execFileSync(tool, [arg], { stdio: "ignore" }); return true; } catch { return false; } };
const card = punchCard(buildLevel(level()));
const books = { ...engine.books, ...ownBooks };

test("every line of our COBOL is inside columns 8 to 72", () => {
  for (const [name, source] of Object.entries({ ...own, ...ownBooks })) {
    source.split("\n").forEach((l, i) => assert.ok(l.length <= 72, `${name} line ${i + 1} is ${l.length} columns wide`));
  }
});

test("the rules compile to JavaScript", () => {
  for (const { name } of PROGRAMS.filter((p) => p.cpu)) assert.ok(compile(own[name], { target: "js", file: name }).code.length > 100, name);
});

test("every pass compiles to GLSL, and glslangValidator agrees", () => {
  const validator = has("glslangValidator", "--version"), dir = mkdtempSync(join(tmpdir(), "glsl-"));
  const seen = new Set();
  for (const pass of passes(own, { punched: card.book })) {
    const opts = { books: { ...books, ...pass.books }, memory: true, dials: true };
    const vertex = compile(pass.vertex ?? FULL_SCREEN, { ...opts, file: pass.vertexFile ?? "FULL" });
    const pixel = compile(pass.pixel, { ...opts, file: pass.file, from: vertex });
    for (const [made, ext] of [[vertex, "vert"], [pixel, "frag"]]) {
      if (seen.has(made.code)) continue;
      seen.add(made.code);
      const file = join(dir, `${pass.name.replace(/\W/g, "_")}.${ext}`);
      writeFileSync(file, made.code);
      if (validator) {
        try { execFileSync("glslangValidator", [file], { stdio: "pipe" }); }
        catch (e) { assert.fail(`${pass.name} ${ext}: ${e.stdout}`); }
      }
    }
  }
  console.log(`${seen.size} shaders${validator ? ", all validated by glslangValidator" : " (glslangValidator is not installed)"}`);
});

test("the rules compile in GnuCOBOL", { skip: !has("cobc", "--version") }, () => {
  for (const { name } of PROGRAMS.filter((p) => p.cpu)) execFileSync("cobc", ["-fsyntax-only", join(root, fileOf(name))], { stdio: "pipe" });
});
