// node site/check.mjs _site
// Plays the built site in Chrome, on its software GPU (SwiftShader) unless ANGLE says otherwise,
// at a desktop size and a phone's. Fails on any script error, any failed request or any failed
// step: the title over a demo that is drawn; a flight that merges commits; a revert from the
// history; a GPU program edited wrong and then right; ORIGIN, whose shield goes when BOSS says 0;
// and the phone's panels. SHOTS=dir keeps screenshots; EXECUTABLE=path runs another Chrome.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, extname, normalize } from "node:path";

const require = createRequire(import.meta.url), dir = process.argv[2] || "_site", SHOTS = process.env.SHOTS || "shots";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".cob": "text/plain", ".cbl": "text/plain", ".cpy": "text/plain", ".woff2": "font/woff2", ".json": "application/json", ".jpg": "image/jpeg", ".png": "image/png" };
const { chromium } = require("playwright-core");
await mkdir(SHOTS, { recursive: true });
const server = createServer(async (req, res) => {
  let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (path.endsWith("/")) path += "index.html";
  let body;
  try { body = await readFile(join(dir, normalize(path))); } catch { res.writeHead(404).end(); return; }
  res.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream" }).end(body);
}).listen(0);
const url = `http://localhost:${server.address().port}/`;
const angle = process.env.ANGLE || "swiftshader";
const launch = process.env.EXECUTABLE ? { executablePath: process.env.EXECUTABLE } : { channel: process.env.CHANNEL || "chrome" };
const browser = await chromium.launch({ ...launch, args: ["--use-gl=angle", `--use-angle=${angle}`, "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox", "--autoplay-policy=no-user-gesture-required"] });
let failed = 0;

async function show(page, name) {
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
  if (process.env.LOG_SHOTS) { const jpeg = await page.screenshot({ type: "jpeg", quality: 50 }); console.log(`::group::${name}.jpg`); console.log(`SHOT ${name} ${jpeg.toString("base64")}`); console.log("::endgroup::"); }
}
/** How bright the picture is: the mean of every pixel, 0 to 1, read in the same task as a frame. */
const brightness = (page) => page.evaluate(() => { const px = window.starCob.snapshot(); let s = 0; for (let i = 0; i < px.length; i += 4) s += px[i] + px[i + 1] + px[i + 2]; return s / (px.length / 4) / 3; });
const wait = (page, f, arg, timeout = angle === "swiftshader" ? 60_000 : 400_000) => page.waitForFunction(f, arg, { timeout });

async function visit(name, options, steps) {
  const page = await browser.newPage(options), problems = [];
  // A software Direct3D 11 (WARP) takes seconds a frame, so give every step longer there.
  page.setDefaultTimeout(angle === "swiftshader" ? 30_000 : 240_000);
  page.on("pageerror", (e) => problems.push(`script error: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
  page.on("requestfailed", (r) => problems.push(`request failed: ${r.url()}`));
  page.on("response", (r) => { if (r.status() >= 400) problems.push(`${r.status()}: ${r.url()}`); });
  try {
    await page.goto(url + (options.path ?? ""));
    await wait(page, () => window.starCob?.ready, null, 300_000);
    const renderer = await page.evaluate(() => { const gl = window.starCob.stage?.gl, x = gl?.getExtension("WEBGL_debug_renderer_info"); return gl ? (x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : "no WebGL 2"; });
    console.log(`${name}: ${renderer}`);
    if (process.env.MUST_BE && !new RegExp(process.env.MUST_BE, "i").test(renderer)) throw new Error(`Chrome did not draw with ${process.env.MUST_BE}`);
    const sorry = await page.evaluate(() => (document.getElementById("sorry").hidden ? "" : document.getElementById("sorry").textContent));
    if (sorry) throw new Error(`the page says: ${sorry}`);
    await steps(page);
  } catch (e) { problems.push(`failed: ${e.message.split("\n")[0]}`); await show(page, `${name}-failed`).catch(() => {}); }
  if (problems.length) { failed++; console.log(`not ok ${name}`); for (const p of problems) console.log(`  ${p}`); }
  else console.log(`ok ${name}`);
  await page.close();
}

// The desktop flies on the autopilot, so that a slow GPU's seconds between steps are flown too.
await visit("desktop", { viewport: { width: 1280, height: 720 }, path: `?quality=${process.env.QUALITY || "0.75"}&autopilot` }, async (page) => {
  await page.waitForTimeout(2500);
  const title = await brightness(page);
  console.log(`  the demo behind the title: brightness ${title.toFixed(3)}`);
  if (!(title > 0.04)) throw new Error(`the demo is black (${title})`);
  await show(page, "title");
  await page.click("#start", { force: true });
  await wait(page, () => window.starCob.mode === "play");
  await page.evaluate(() => window.starCob.advance(26));
  await page.waitForTimeout(1500);
  const flight = await page.evaluate(() => { const g = window.starCob.game; return { merged: g.history.merged, rows: document.querySelectorAll("#graph li").length, z: Math.round(g.ship.z), state: g.state, score: document.getElementById("score").textContent }; });
  console.log(`  after 26 seconds: ${JSON.stringify(flight)}`);
  if (!(flight.merged > 0 && flight.rows > 0)) throw new Error("nothing merged into the history");
  const lit = await brightness(page);
  if (!(lit > 0.04)) throw new Error(`the flight is black (${lit})`);
  await show(page, "flight");
  // A broken commit, reverted from the history: fly on until one is merged, if none is yet.
  for (let more = 0; more < 6; more++) {
    const any = await page.evaluate(() => window.starCob.game.history.entries.some((x) => x.merged && x.ci === "fail" && !x.reverted));
    if (any) break;
    await page.evaluate(() => window.starCob.advance(8));
  }
  const reverted = await page.evaluate(() => {
    const g = window.starCob.game, broken = () => g.history.entries.filter((x) => x.merged && x.ci === "fail" && !x.reverted).length;
    const before = broken();
    if (!before) return "none broken";
    const b = document.querySelector("#graph li.fail button.can");
    if (!b) return "no button";
    b.click();
    return broken() === before - 1 ? "reverted" : "not reverted";
  });
  console.log(`  revert: ${reverted}`);
  if (reverted === "no button" || reverted === "not reverted") throw new Error(`revert: ${reverted}`);
  // A GPU program, edited wrong, then right.
  await page.click('#tabs button[data-name="HULL"]', { force: true });
  await wait(page, () => document.querySelector("#src textarea").value.includes("TO METALNESS"));
  const hull = await page.inputValue("#src textarea");
  await page.fill("#src textarea", hull.replace("MOVE 0.85 TO METALNESS", "MOVE 0.85 TO METALNES"));
  await wait(page, () => document.getElementById("said").classList.contains("bad"));
  console.log(`  a mistake in HULL: ${await page.textContent("#said")}`);
  await page.fill("#src textarea", hull.replace("MOVE 0.34 TO ROUGHNESS", "MOVE 0.9 TO ROUGHNESS"));
  await wait(page, () => /Compiled/.test(document.getElementById("said").textContent));
  // ORIGIN.
  await page.evaluate(() => window.starCob.toBoss());
  await page.evaluate(() => window.starCob.advance(10));
  await page.waitForTimeout(1500);
  const boss = await page.evaluate(() => ({ shield: window.starCob.game.boss.shield, shown: !document.getElementById("boss-bar").hidden, number: document.getElementById("boss-number").textContent }));
  console.log(`  ORIGIN: ${JSON.stringify(boss)}`);
  if (!(boss.shown && boss.shield > 99000)) throw new Error("ORIGIN's shield is not up");
  await show(page, "origin");
  // On a slow GPU the tab can switch after the click returns, so wait for BOSS to be open.
  await page.click('#tabs button[data-name="BOSS"]', { force: true });
  await wait(page, () => /01 BOSS-SHIELD +PIC 9\(5\) VALUE 99999\./.test(document.querySelector("#src textarea").value));
  const bossSource = await page.inputValue("#src textarea");
  await page.fill("#src textarea", bossSource.replace(/(01 BOSS-SHIELD +PIC 9\(5\) VALUE )99999\./, "$10."));
  console.log(`  BOSS-SHIELD to 0: ${await page.evaluate(() => document.getElementById("said").textContent)}`);
  await wait(page, () => window.starCob.game.boss?.shield === 0 || window.starCob.game.state !== "boss");
  await page.evaluate(() => window.starCob.advance(80));
  await wait(page, () => !document.getElementById("end").hidden, null, 30_000);
  const end = await page.textContent("#end-title");
  console.log(`  the end: ${end}`);
  if (end !== "MAIN IS GREEN") throw new Error(`the end says ${end}`);
  await show(page, "won");
});

await visit("phone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, path: "?quality=0.5" }, async (page) => {
  await page.waitForTimeout(2000);
  await show(page, "phone-title");
  await page.tap("#start", { force: true });
  await wait(page, () => window.starCob.mode === "play");
  const box = await page.locator("#screen").boundingBox();
  if (!(box.width >= 380 && box.height > 300)) throw new Error(`the picture is ${box.width} by ${box.height}`);
  await page.evaluate(() => window.starCob.advance(12));
  await page.waitForTimeout(1500);
  const lit = await brightness(page);
  if (!(lit > 0.04)) throw new Error(`the flight is black (${lit})`);
  await show(page, "phone-flight");
  await page.tap('#phone-tabs button[data-panel="history"]', { force: true });
  if (!(await page.isVisible("#history"))) throw new Error("the history does not open");
  await show(page, "phone-history");
  await page.tap('#phone-tabs button[data-panel="code"]', { force: true });
  if (!(await page.isVisible("#src"))) throw new Error("the COBOL does not open");
  await show(page, "phone-code");
});

await browser.close(); server.close();
process.exit(failed ? 1 : 0);
