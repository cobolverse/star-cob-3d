// The page: it loads the COBOL, puts it on cob3d's stage, runs the game, and keeps the
// instruments, the history and the editor up to date. The rules are in PILOT and BOSS, the
// pictures in the GPU programs; this file moves things, asks them, and shows the answers.
import { createEngine, loadSources } from "../vendor/cob3d/src/cob3d.js";
import { compile, withDial, CobolError } from "../vendor/cob3d/vendor/cobgl/src/cobgl.js";
import { editor } from "./editor.js";
import { PROGRAMS, QUIET, BOOKS, passes, held } from "./programs.js";
import { cpuProgram } from "./cpu.js";
import { readCut, writeCut } from "./cut.js";
import { buildLevel } from "./level.js";
import { Game } from "./game.js";
import { createRender, sights } from "./render.js";
import { punchCard } from "./card.js";
import { createHistory, drawStats } from "./history.js";
import { createPace } from "./pace.js";
import { startSound, setSound, soundOn, sfx, startMusic, stopMusic, setVolume, setMusic, muffle } from "./sound.js";

const $ = (s) => document.querySelector(s);
const text = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.text(); };
const SLOW = 0.3;
const say = (message, bad = false) => { $("#said").textContent = message; $("#said").className = bad ? "bad" : ""; };
function sorry(message) { $("#sorry").textContent = message; $("#sorry").hidden = false; }
const loading = (what) => { $("#loading-what").textContent = what; };

const params = new URLSearchParams(location.search);

/* ---- the COBOL */
const fileOf = (name) => `cobol/${name}.${PROGRAMS.find((p) => p.name === name)?.cpu ? "cbl" : "cob"}`;
const names = [...PROGRAMS.map((p) => p.name), ...QUIET];
const original = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await text(fileOf(n))])));
const ownBooks = Object.fromEntries(await Promise.all(BOOKS.map(async (n) => [n, await text(`cobol/${n}.cpy`)])));
const engineSources = await loadSources(new URL("../vendor/cob3d/cobol/", import.meta.url));
const sources = { ...original }, running = { ...original };
const level = buildLevel(JSON.parse(await text("data/level.json")));
const card = punchCard(level);
$("#title-count").textContent = `the last ${level.commits.length} commits`;

/* ---- cob3d, on the canvas */
let quality = params.get("quality") ?? localStorage.getItem("star-cob-3d quality") ?? "auto";
let engine = null, stage = null;
const pixelRatio = () => Math.min(globalThis.devicePixelRatio ?? 1, quality === "1" ? 2 : 1.5);
try {
  engine = await createEngine($("#screen"), { sources: { programs: engineSources.programs, books: { ...engineSources.books, ...ownBooks } }, ground: false, sky: false, direct: false, pixelRatio: pixelRatio() });
  stage = engine.stage;
  stage.hold({ ...held(), PUNCHES: card.table });
  const gl = stage.gl, x = gl.getExtension("WEBGL_debug_renderer_info");
  $("#gpu-name").textContent = `Drawing with ${x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)}.`;
} catch (e) {
  sorry(e.message.includes("WebGL") ? "This browser has no WebGL 2, so the COBOL has no graphics card to run on. You can still read and edit it." : e.message);
}
const render = createRender();
const draw = (from) => passes(from, { punched: card.book });

/* ---- the rules, on the CPU, and the pictures, on the GPU */
const cpu = {};
let edits = 0;
async function run(name, source) {
  try {
    const p = PROGRAMS.find((x) => x.name === name);
    if (p?.cpu) {
      const made = await cpuProgram(name, source);
      if (sources[name] !== source) return null;
      // A VALUE that changed for HULL, SHIELD, BOSS-SHIELD or BOSS-HULL is what you have now.
      const was = cpu[name]?.dials ?? [];
      for (const d of made.dials) {
        const old = was.find((x) => x.name === d.name);
        const item = { HULL: "HULL", SHIELD: "SHIELD", "BOSS-SHIELD": "SHIELD", "BOSS-HULL": "HULL" }[d.name];
        if (item && old && old.value !== d.value) for (const g of [game, demo]) g?.fresh[name].add(item);
      }
      cpu[name] = made;
      for (const g of [game, demo]) if (g) g.rules[name] = made;
    } else if (stage) {
      const { ok, error } = stage.edit(draw({ ...running, [name]: source }));
      if (!ok) return error;
    } else compile(source, { books: { ...engineSources.books, ...ownBooks }, memory: true });
  } catch (e) {
    return { message: e.message, line: e instanceof CobolError ? e.line : 0, file: e.file };
  }
  if (running[name] !== source) edits++;
  running[name] = source;
  return null;
}
for (const { name, cpu: onCpu } of PROGRAMS) if (onCpu) cpu[name] = await cpuProgram(name, original[name]);
if (stage) {
  loading("Compiling the COBOL for your graphics card");
  await new Promise((r) => setTimeout(r, 30));
  const { ok, error } = stage.edit(draw(original));
  if (!ok) sorry(`${error.file || error.name} line ${error.line}: ${error.message}`);
}

/* ---- the game, and a demo of it behind the title */
let game = null, demo = null, base = null, startedAt = 0, mode = "title", paused = false, shake = localStorage.getItem("star-cob-3d shake") !== "off";
const rules = (g) => { g.rules.PILOT = cpu.PILOT; g.rules.BOSS = cpu.BOSS; g.noShake = !shake; return g; };
function newDemo() { demo = rules(new Game(level, { seed: `demo ${Math.random()}` })); demo.demo = true; }
newDemo();
const graph = createHistory($("#graph"), {
  onPick: (id) => { if (game?.cherryPick(id)) { sfx("picked"); after(); popup("cherry-picked", "good"); } },
  onRevert: (id) => { if (game?.revert(id)) { sfx("reverted"); after(); popup("reverted", "good"); } },
});
function after() { graph.draw(game.history, true); counts(); }
function counts() {
  const h = game.history, picked = h.picks, n = h.merged + picked;
  $("#history-count").textContent = n || h.missed ? `${n} merged${picked ? ` (${picked} picked)` : ""} · ${h.entries.filter((e) => !e.merged).length} unmerged · ${h.reverts} reverted` : "Nothing merged yet. Shoot a commit to merge it.";
}
function start({ from = null } = {}) {
  startSound();
  const keep = from && game ? game.history : null;
  game = rules(new Game(level));
  if (from) { game.history = keep; game.reset({ from }); game.counts = game.count(); }
  base = null;
  mode = "play"; paused = false; startedAt = performance.now();
  $("#app").classList.remove("title-on");
  $("#title").hidden = true; $("#end").hidden = true; $("#paused").hidden = true;
  graph.draw(game.history); counts();
  startMusic({ boss: from?.z === "boss" });
  callBoss(false);
  sfx("click");
  $("#screen").focus();
}
$("#start").onclick = () => start();
$("#again").onclick = () => start();
let lastCheckpoint = null;
$("#retry-boss").onclick = () => start({ from: lastCheckpoint });

/* ---- input: keys, a gamepad, and touch */
const down = new Set();
const typing = (e) => e.target.closest?.("textarea, input, select, dialog");
addEventListener("keydown", (e) => {
  if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (mode === "title" && (k === "enter" || (k === " " && document.activeElement === $("#screen")))) { start(); e.preventDefault(); return; }
  if (k === "p" || k === "escape") { if (mode === "play") pause(!paused); e.preventDefault(); return; }
  if (["arrowleft", "arrowright", "arrowup", "arrowdown", " "].includes(k) && !e.target.closest("button, a")) e.preventDefault();
  down.add(k);
});
addEventListener("keyup", (e) => down.delete(e.key.toLowerCase()));
addEventListener("blur", () => { down.clear(); if (mode === "play" && !paused) pause(true); });
document.addEventListener("visibilitychange", () => { if (document.hidden && mode === "play") pause(true); });
$("#screen").addEventListener("pointerdown", () => { $("#screen").focus(); if (paused) pause(false); });
$("#paused").addEventListener("pointerdown", () => pause(false));
function pause(yes) {
  paused = yes; $("#paused").hidden = !yes; $("#pause").textContent = yes ? "Go on" : "Pause";
  muffle(yes ? 1 : 0);
  if (!yes) $("#screen").focus();
}
$("#pause").onclick = () => { if (mode === "play") pause(!paused); };
let touch = null, boosting = false;
$("#screen").addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") return; touch = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY }; $("#screen").setPointerCapture(e.pointerId); e.preventDefault(); });
$("#screen").addEventListener("pointermove", (e) => { if (touch?.id === e.pointerId) { touch.x = e.clientX; touch.y = e.clientY; } });
for (const n of ["pointerup", "pointercancel"]) $("#screen").addEventListener(n, (e) => { if (touch?.id === e.pointerId) touch = null; });
const boostButton = $("#boost");
boostButton.addEventListener("pointerdown", (e) => { boosting = true; boostButton.classList.add("on"); boostButton.setPointerCapture(e.pointerId); e.preventDefault(); });
for (const n of ["pointerup", "pointercancel"]) boostButton.addEventListener(n, () => { boosting = false; boostButton.classList.remove("on"); });
function input() {
  const any = (...ks) => ks.some((k) => down.has(k));
  let x = (any("arrowright", "d") ? 1 : 0) - (any("arrowleft", "a") ? 1 : 0), y = (any("arrowup", "w") ? 1 : 0) - (any("arrowdown", "s") ? 1 : 0);
  let fire = any(" ", "j", "k", "z"), boost = any("shift") || boosting, brake = any("x", "c");
  for (const pad of navigator.getGamepads?.() ?? []) {
    if (!pad) continue;
    const [ax, ay] = pad.axes;
    if (Math.abs(ax) > 0.15) x = ax;
    if (Math.abs(ay) > 0.15) y = -ay;
    const b = (i) => pad.buttons[i]?.pressed;
    if (b(14)) x = -1; if (b(15)) x = 1; if (b(12)) y = 1; if (b(13)) y = -1;
    fire ||= b(0) || b(2); boost ||= b(7) || b(5); brake ||= b(6) || b(4);
    if (b(9) && mode === "title") start();
  }
  if (touch) { x = (touch.x - touch.x0) / 40; y = -(touch.y - touch.y0) / 40; fire = true; }
  return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)), fire, boost, brake };
}

/** The demo flies itself: line up on whatever is next, and shoot. */
function autopilot(g) {
  const s = g.ship, next = g.enemies.filter((e) => e.z > s.z + 10 && !e.mine).sort((a, b) => a.z - b.z)[0];
  const aim = g.boss ? g.bossAt : next ?? { x: Math.sin(g.clock * 0.4) * 10, y: 14 };
  return { x: Math.max(-1, Math.min(1, (aim.x - s.x) / 4)), y: Math.max(-1, Math.min(1, (aim.y - s.y) / 4)), fire: !!next || !!g.boss, boost: false, brake: false };
}

/* ---- one frame */
const pace = createPace();
let before = performance.now(), failing = "", lastStats = "", took = 16;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(1 / 20, (now - before) / 1000);
  took = now - before;
  before = now;
  try { tick(dt); failing = ""; }
  catch (e) { if (failing !== e.message) { failing = e.message; say(e.message, true); console.error(e); } }
}
const editingNow = () => $("#code").contains(document.activeElement) && document.activeElement.matches("textarea, input[type=range]");
function tick(dt) {
  const g = mode === "title" ? demo : game, slow = mode === "play" && editingNow();
  if (!(mode === "play" && paused)) g.step(dt * (slow ? SLOW : 1), mode === "title" || params.has("autopilot") ? autopilot(g) : input());
  if (mode === "title" && (g.state === "dead" || g.state === "won" || g.ship.z > level.boss + 400)) newDemo();
  if (mode === "play") react(g);
  muffle(mode === "play" && paused ? 1 : slow ? 0.6 : 0);
  if (stage) {
    stage.scale = quality === "auto" ? pace(took, mode === "play" && !paused) : +quality;
    const [w, h] = [$("#screen").clientWidth, $("#screen").clientHeight];
    const values = render.frame(g, engine, { dt, title: mode === "title", slow, paused: mode === "play" && paused, aspect: w / Math.max(1, h) });
    stage.frame(values);
  }
  hud(g);
}

/** What the page does about what just happened in the game. */
function react(g) {
  if (!base && g.stats) base = { ...g.stats };
  for (const l of g.log) {
    const pan = l.at ? Math.max(-1, Math.min(1, (l.at.x - g.ship.x) / 30)) : 0;
    if (l.what === "history" || l.what === "merged" || l.what === "broken" || l.what === "missed") after();
    if (l.what === "merged") { sfx(l.how === "pick" ? "picked" : "merged", { kind: l.entry.kind }); popup(`+ ${l.entry.kind} · ${BLURB[l.entry.kind] ?? ""}`, "good", l.entry); }
    else if (l.what === "broken") { sfx("broken"); popup("CI failed · click it to revert", "bad", l.entry); }
    else if (["fire", "enemy-fire", "boss-fire", "ding", "bubble", "hurt", "star", "gate", "boss", "shield-down", "shield-up", "dead", "won"].includes(l.what)) sfx(l.what, { pan });
    else if (l.what === "boom") sfx("boom", { big: l.big, pan });
    if (l.what === "star") popup("+5000 · a star", "star");
    if (l.what === "boss") { startMusic({ boss: true }); callBoss(true); }
    if (l.what === "won" || l.what === "dead") stopMusic();
  }
  const shown = JSON.stringify(g.stats);
  if (shown !== lastStats) { lastStats = shown; drawStats($("#stats"), g.stats, base); }
  if ((g.state === "dead" || g.state === "won") && $("#end").hidden) end(g);
}
const BLURB = { feat: "power", fix: "repair + shield", perf: "fire rate", test: "recharge", docs: "score", ci: "agility", refactor: "hull", merge: "guns", chore: "score" };

/* ---- the instruments */
const el = Object.fromEntries(["score", "merged", "boss-bar", "boss-shield", "boss-hull", "boss-what", "boss-number", "sight-near", "sight-far", "lock", "lock-box", "label", "label-head", "label-text",
  "banner", "banner-text", "banner-sub", "status", "shield-bar", "shield-num", "hull-bar", "hull-num", "guns", "power", "broken-note", "popups"].map((id) => [id, document.getElementById(id)]));
const shownText = new Map();
const put = (node, value) => { if (shownText.get(node) !== value) { shownText.set(node, value); node.textContent = value; } };
let bannerAt = -1;
function hud(g) {
  const s = g.ship, st = g.stats ?? {}, sight = sights(g, render.project), title = mode === "title";
  put(el.score, g.score.toLocaleString("en-US"));
  const merged = g.history.merged + g.history.picks;
  put(el.merged, String(merged));
  const shieldMax = Math.max(1, st.maxShield ?? 60), hullMax = Math.max(1, st.maxHull ?? 100);
  el["shield-bar"].style.width = `${Math.max(0, Math.min(100, (s.shield / shieldMax) * 100))}%`;
  el["hull-bar"].style.width = `${Math.max(0, Math.min(100, (s.hull / hullMax) * 100))}%`;
  el["hull-bar"].parentElement.parentElement.classList.toggle("low", s.hull / hullMax < 0.3);
  put(el["shield-num"], String(Math.max(0, Math.round(s.shield))));
  put(el["hull-num"], String(Math.max(0, Math.round(s.hull))));
  put(el.guns, String(st.guns ?? 1));
  put(el.power, String(Math.round(st.power ?? 10)));
  const broken = g.counts?.broken ?? 0;
  el["broken-note"].hidden = !broken;
  put(el["broken-note"], `${broken} broken in your history`);
  // ORIGIN.
  const b = g.boss;
  el["boss-bar"].hidden = !b;
  if (b) {
    el["boss-shield"].style.width = `${(b.shield / 99999) * 100}%`;
    el["boss-hull"].style.width = `${(b.hull / Math.max(1, b.full)) * 100}%`;
    put(el["boss-what"], b.shield > 0 ? "SHIELD" : "HULL");
    put(el["boss-number"], String(b.shield > 0 ? b.shield : b.hull));
  }
  // The sights, and the commit in them.
  const live = s.alive && !title && g.state !== "winning";
  el["sight-near"].setAttribute("transform", `translate(${sight.near.x * 100} ${sight.near.y * 100})`);
  el["sight-far"].setAttribute("transform", `translate(${sight.far.x * 100} ${sight.far.y * 100})`);
  el["sight-near"].style.opacity = el["sight-far"].style.opacity = live ? 1 : 0;
  const L = sight.lock && live ? sight.lock : null;
  el.lock.style.opacity = L ? 1 : 0;
  el.label.hidden = !L || !sight.label;
  if (L) {
    const r = Math.max(1.6, Math.min(7, 140 / L.at.depth)), x = L.at.x * 100, y = L.at.y * 100, k = r * 0.45, ry = r * 1.6;
    el["lock-box"].setAttribute("d", `M${x - r} ${y - ry + k * 1.6}v${-k * 1.6}h${k}M${x + r - k} ${y - ry}h${k}v${k * 1.6}M${x + r} ${y + ry - k * 1.6}v${k * 1.6}h${-k}M${x - r + k} ${y + ry}h${-k}v${-k * 1.6}`);
    el.lock.classList.toggle("red", !!sight.label?.red);
    if (sight.label) {
      el.label.style.left = `${x + r}%`; el.label.style.top = `${y}%`;
      el.label.classList.toggle("red", !!sight.label.red);
      put(el["label-head"], sight.label.red && sight.label.kind !== "issue" ? `${sight.label.head} · CI failed` : sight.label.head);
      put(el["label-text"], sight.label.text);
    }
  }
  // The banner, for a few seconds after the game says something.
  const age = g.clock - g.banner.at, on = !title && age >= 0 && age < 3.2 && g.banner.text;
  if (on && bannerAt !== g.banner.at) { bannerAt = g.banner.at; put(el["banner-text"], g.banner.text); put(el["banner-sub"], g.banner.sub); }
  el.banner.classList.toggle("on", !!on);
  // A word at the foot of the picture.
  const stuck = b && b.shield > 0 && g.clock - b.since > 14 && Math.floor(g.clock / 3) % 2 === 0;
  put(el.status, title ? "" : paused ? "" : editingNow() ? "editing: time runs at 0.3" : stuck ? "its shield is a VALUE in BOSS" : broken ? `${broken} broken: click one to revert` : "");
}
let pops = 0;
function popup(textNow, kind = "good") {
  if (mode !== "play" || pops > 6) return;
  const p = document.createElement("div"), s = game.ship, at = render.project(s.x, s.y + 3, s.z + 6) ?? { x: 0.5, y: 0.55 };
  p.className = `pop ${kind}`; p.textContent = textNow;
  p.style.left = `${at.x * 100 + (Math.random() - 0.5) * 8}%`; p.style.top = `${at.y * 100 - 4}%`;
  pops++;
  p.addEventListener("animationend", () => { p.remove(); pops--; });
  el.popups.append(p);
}

function callBoss(on) { for (const btn of $("#tabs").children) btn.classList.toggle("call", on && btn.dataset.name === "BOSS"); }
function end(g) {
  const won = g.state === "won", h = g.history, secs = Math.round((performance.now() - startedAt) / 1000);
  mode = "over";
  callBoss(false);
  $("#end").classList.toggle("lost", !won);
  $("#end-title").textContent = won ? "MAIN IS GREEN" : "HULL BREACH";
  $("#end-what").textContent = won ? `ORIGIN is down. ${edits ? `You changed the COBOL ${edits} time${edits > 1 ? "s" : ""} on the way.` : "You did it without changing a line of COBOL."}` : g.boss ? "ORIGIN got you. Its shield is in BOSS, if you want to read it." : "COB-1 went down in the history. PILOT holds its HULL.";
  const rows = [["Score", g.score.toLocaleString("en-US")], ["Shot and merged", h.merged], ["Cherry-picked", h.picks], ["Reverted", h.reverts], ["Got past you", h.entries.filter((e) => !e.merged).length],
    ["Broken commits left", g.counts.broken], ["Edits to the COBOL", edits], ["Time", `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`]];
  $("#end-stats").innerHTML = rows.map(([a, v]) => `<dt>${a}</dt><dd>${v}</dd>`).join("");
  lastCheckpoint = g.checkpoint;
  $("#retry-boss").hidden = !g.checkpoint || won;
  $("#retry-boss").textContent = g.checkpoint?.z === "boss" ? "Try ORIGIN again" : g.checkpoint ? `Go on from ${g.checkpoint.name}` : "";
  $("#end").hidden = false;
  $("#again").focus();
}

/* ---- the code */
let open = "PILOT", dialsOf = "", dialsNow = [];
const page = editor($("#src"), { label: "COBOL source", onChange: changed });
async function changed(source) {
  const name = open;
  sources[name] = source;
  const t0 = performance.now(), wrong = await run(name, source);
  if (sources[name] !== source) return;
  mine();
  if (name !== open) return;
  if (wrong) {
    page.mark(wrong.file === name || wrong.file === `${name}.cob` || !wrong.file ? wrong.line : 0);
    say(`${wrong.line ? `Line ${wrong.line}: ` : ""}${wrong.message} The last version that worked is still running.`, true);
    sfx("bad-edit");
  } else {
    page.mark(0);
    say(source === original[name] ? "This is the original." : `Compiled in ${Math.max(1, Math.round(performance.now() - t0))} ms and running.`);
    sfx("edit");
    drawDials();
  }
}
function mine() {
  for (const btn of $("#tabs").children) btn.classList.toggle("mine", sources[btn.dataset.name] !== original[btn.dataset.name]);
  $("#undo").disabled = sources[open] === original[open];
}
function drawDials() {
  let dials = [];
  const p = PROGRAMS.find((x) => x.name === open);
  try { dials = compile(running[open], p.cpu ? { target: "js" } : { books: { ...engineSources.books, ...ownBooks, PUNCHED: card.book, SHAPES: "" }, memory: true, dials: true }).dials.filter((d) => d.min !== null && d.max !== null); } catch { dials = []; }
  const shape = open + dials.map((d) => [d.name, d.min, d.max]).join();
  if (shape !== dialsOf) {
    dialsOf = shape;
    $("#dials").replaceChildren(...dials.map((d) => {
      const label = document.createElement("label"), out = document.createElement("output"), slider = document.createElement("input");
      slider.type = "range"; slider.min = d.min; slider.max = d.max; slider.step = d.type === "int" ? 1 : (d.max - d.min) / 400; slider.dataset.name = d.name;
      slider.addEventListener("input", () => {
        const nowDial = dialsNow.find((x) => x.name === d.name);
        if (!nowDial || page.waiting) return;
        page.set(withDial(running[open], nowDial, +slider.value), { keep: true });
        changed(page.text);
      });
      label.append(d.name, out, slider);
      return label;
    }));
  }
  dialsNow = dials;
  for (const d of dials) {
    const slider = $(`#dials input[data-name="${CSS.escape(d.name)}"]`);
    if (document.activeElement !== slider) slider.value = d.value;
    slider.previousElementSibling.textContent = d.type === "int" ? d.value : (+d.value).toFixed(2).replace(/\.?0+$/, "");
  }
}
function show(name) {
  page.flush();
  open = name;
  for (const btn of $("#tabs").children) { btn.setAttribute("aria-selected", btn.dataset.name === name); btn.tabIndex = btn.dataset.name === name ? 0 : -1; }
  $("#what").textContent = PROGRAMS.find((x) => x.name === name).what;
  page.set(sources[name]);
  mine();
  if (sources[name] !== running[name]) changed(sources[name]);
  else { say(`${sources[name].trimEnd().split("\n").length} lines of COBOL. Change any of them.`); drawDials(); }
  const at = sources[name].split("\n").findIndex((l) => /Change these while it plays/.test(l));
  if (at > 0) page.show(at + 6);
}
$("#tabs").replaceChildren(...PROGRAMS.map(({ name, cpu: onCpu }) => {
  const btn = document.createElement("button");
  btn.type = "button"; btn.role = "tab"; btn.dataset.name = name; btn.textContent = name;
  if (!onCpu) { btn.classList.add("gpu"); btn.title = "Runs on your graphics card"; } else btn.title = "Runs on the CPU: the rules";
  btn.onclick = () => show(name);
  return btn;
}));
$("#tabs").addEventListener("keydown", (e) => {
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!step) return;
  const all = [...$("#tabs").children], next = all[(all.indexOf(document.activeElement) + step + all.length) % all.length];
  next.focus(); next.click();
});
$("#undo").onclick = () => { page.set(original[open], { keep: true }); changed(original[open]); };
async function share() {
  page.flush();
  const mineNow = Object.fromEntries(Object.entries(running).filter(([n, s]) => s !== original[n]));
  const url = new URL(location.href);
  url.hash = Object.keys(mineNow).length ? await writeCut(mineNow) : "";
  try { await navigator.clipboard.writeText(url.href); say(Object.keys(mineNow).length ? "Copied. The link holds your COBOL." : "Copied. You haven't changed anything yet, so it opens the original."); }
  catch { history.replaceState?.(null, "", url.href); say("The link is in the address bar now."); }
}
$("#share").onclick = share;
$("#end-share").onclick = share;

/* ---- the bar, and settings */
$("#mute").onclick = () => { startSound(); setSound(!soundOn()); $("#mute").textContent = soundOn() ? "Sound on" : "Sound off"; $("#mute").setAttribute("aria-pressed", !soundOn()); };
$("#full").onclick = () => (document.fullscreenElement ? document.exitFullscreen() : $("#app").requestFullscreen?.());
const code = (on) => { $("#app").classList.toggle("no-code", !on); $("#code-toggle").setAttribute("aria-pressed", on); };
$("#code-toggle").onclick = () => code($("#app").classList.contains("no-code"));
for (const btn of $("#phone-tabs").children) btn.onclick = () => {
  const panel = btn.dataset.panel, on = btn.getAttribute("aria-pressed") !== "true";
  for (const b of $("#phone-tabs").children) b.setAttribute("aria-pressed", "false");
  $("#app").classList.remove("show-history", "show-code");
  if (on) { btn.setAttribute("aria-pressed", "true"); $("#app").classList.add(`show-${panel}`); if (mode === "play" && !paused) pause(true); }
};
$("#settings-open").onclick = () => { if (mode === "play" && !paused) pause(true); $("#settings").showModal(); };
$("#quality").value = quality;
$("#quality").onchange = (e) => { quality = e.target.value; localStorage.setItem("star-cob-3d quality", quality); };
$("#volume").oninput = (e) => { startSound(); setVolume(+e.target.value); };
$("#music").oninput = (e) => { startSound(); setMusic(+e.target.value); };
$("#shake").checked = shake;
$("#shake").onchange = (e) => { shake = e.target.checked; localStorage.setItem("star-cob-3d shake", shake ? "on" : "off"); for (const g of [game, demo]) if (g) g.noShake = !shake; };
$("#screen").addEventListener("webglcontextlost", () => sorry("The graphics card gave up. Reload the page to start again."));
$("#screen").addEventListener("webglcontextrestored", () => { $("#sorry").hidden = true; });

/* ---- go */
show("PILOT");
if (location.hash.length > 1) {
  const theirs = await readCut(location.hash, PROGRAMS.map((p) => p.name));
  for (const [name, source] of Object.entries(theirs)) {
    sources[name] = source;
    const wrong = await run(name, source);
    if (wrong) say(`${name}: ${wrong.message}`, true);
  }
  if (Object.keys(theirs).length) show(Object.keys(theirs)[0]);
}
addEventListener("hashchange", () => location.reload());
$("#app").classList.remove("loading");
$("#app").classList.add("title-on");
if (params.has("play")) start();
requestAnimationFrame(frame);

// For site/check.mjs: play `seconds` of the game at once, weaving and firing, without drawing.
// `aim` flies as the demo does; otherwise it weaves.
function advance(seconds, { fire = true, weave = true, aim = true } = {}) {
  for (let t = 0; t < seconds && mode === "play"; t += 1 / 60) {
    const c = game.clock;
    game.step(1 / 60, aim ? autopilot(game) : { x: weave ? Math.sin(c * 1.3) : 0, y: weave ? Math.cos(c * 0.9) * 0.6 : 0, fire, boost: false, brake: false });
    react(game);
  }
}
window.starCob = {
  advance, toBoss: () => start({ from: { z: "boss", name: "ORIGIN" } }), get game() { return game; }, get demo() { return demo; }, get mode() { return mode; },
  stage, engine, render, start, show, get page() { return page; }, level, pause, say, ready: true,
  /** The picture as it is now, as bytes, read in the same task as a frame drawn for it. */
  snapshot() { tick(0); return stage.read(); },
};
