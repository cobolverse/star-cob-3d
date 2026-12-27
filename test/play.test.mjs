// Plays Star Cob without a screen, with PILOT and BOSS as cobgl compiles them for the page, and
// fills every table the GPU would read each frame through cob3d's core. A pilot that only shoots
// gets to ORIGIN; ORIGIN's shield doesn't fall to guns in any reasonable time; BOSS with its
// shield at 0 does fall. Merging, missing, reverting and cherry-picking change what PILOT gives.
import { test } from "node:test";
import assert from "node:assert/strict";
import { compile, withDial } from "../vendor/cob3d/vendor/cobgl/src/cobgl.js";
import { createCore } from "../vendor/cob3d/src/cob3d.js";
import { buildLevel } from "../app/level.js";
import { Game } from "../app/game.js";
import { createRender, sights, BLOCKS, SHAPES } from "../app/render.js";
import { punchCard } from "../app/card.js";
import { own, engine, level as snapshot } from "./sources.mjs";

const load = (source) => new Function(compile(source, { target: "js" }).code)();
const level = buildLevel(snapshot());
const tough = () => load(withDial(own.PILOT, compile(own.PILOT, { target: "js" }).dials.find((d) => d.name === "HULL"), 9999));

function play(game, seconds, { shoot = true, dodge = true, edit = null } = {}) {
  const dt = 1 / 60;
  game.stop = false;
  for (let t = 0; t < seconds && !game.stop && ["play", "boss", "dying", "winning"].includes(game.state); t += dt) {
    const s = game.ship, ahead = game.enemies.filter((e) => e.z > s.z + 8 && !e.mine).sort((a, b) => a.z - b.z)[0];
    let x = 0, y = 0;
    const aim = game.boss && game.state === "boss" ? game.bossAt : ahead;
    if (aim) { x = Math.sign(aim.x - s.x) * Math.min(1, Math.abs(aim.x - s.x) / 3); y = Math.sign(aim.y - s.y) * Math.min(1, Math.abs(aim.y - s.y) / 3); }
    if (dodge) for (const p of game.shots) if (p.z > s.z && p.z < s.z + 20 && Math.hypot(p.x - s.x, p.y - s.y) < 4) x = p.x > s.x ? -1 : 1;
    game.step(dt, { x, y, fire: shoot, boost: false, brake: false });
    edit?.(game);
  }
}
const newGame = () => { const g = new Game(level); g.rules.PILOT = load(own.PILOT); g.rules.BOSS = load(own.BOSS); return g; };

test("the level and its punched card", () => {
  assert.ok(level.things.filter((t) => t.type === "commit").length > 50);
  const card = punchCard(level);
  assert.ok(card.table.some((v) => v > 0), "letters are punched");
  assert.ok(Object.values(BLOCKS).every((b) => b.count > 0 && b.count % 3 === 0), "every shape is whole triangles");
  assert.ok(SHAPES.total < SHAPES.rows * 1024);
});

test("an autopilot gets to ORIGIN, its shield holds, and a 0 brings it down", () => {
  const game = newGame();
  game.rules.PILOT = tough(); game.fresh.PILOT.add("HULL");
  play(game, 300, { edit: (g) => { if (g.boss?.arrived) g.stop = true; } });
  const h = game.history;
  assert.equal(game.state, "boss", "an autopilot gets to ORIGIN");
  assert.ok(h.merged > 20, `and merges commits on the way (${h.merged})`);
  assert.ok(game.stats.power > 10, "feats add power");
  const broken = h.entries.find((e) => e.merged && e.ci === "fail");
  if (broken) {
    const before = game.counts.broken;
    assert.ok(game.revert(broken.id));
    assert.equal(game.counts.broken, before - 1, "a revert takes a broken commit out");
    assert.equal(game.revert(broken.id), false, "only once");
  }
  let missed = h.entries.find((e) => !e.merged);
  if (!missed) { missed = game.remember({ id: "test@0000000", sha: "0000000", repo: "test", msg: "fix: a missed one", kind: "fix", ci: "pass", merged: false, reverted: false }); h.missed++; }
  const merged = h.merged + h.picks;
  assert.ok(game.cherryPick(missed.id));
  assert.equal(h.merged + h.picks, merged + 1, "a cherry-pick merges a missed commit");
  assert.equal(game.cherryPick(missed.id), false, "only once");
  play(game, 90);
  const b = game.boss;
  assert.ok(b.shield > 95000 && b.shield < 99999, `guns barely scratch it (${b.shield})`);
  assert.ok(b.lastHit, "and the shield knows where it was hit");
  assert.equal(compile(own.BOSS, { target: "js" }).dials.find((d) => d.name === "BOSS-SHIELD").max, null, "BOSS-SHIELD has no slider: it has to be typed");
  const zero = own.BOSS.replace(/(01 BOSS-SHIELD +PIC 9\(5\) VALUE )99999\./, "$10.");
  assert.notEqual(zero, own.BOSS);
  game.rules.BOSS = load(zero); game.fresh.BOSS.add("SHIELD");
  play(game, 120);
  assert.ok(["winning", "won"].includes(game.state), "with no shield, ORIGIN goes down");
});

test("going down stops the history, and a gate is a checkpoint", () => {
  const cp = newGame();
  cp.rules.PILOT = tough(); cp.fresh.PILOT.add("HULL");
  play(cp, 300, { edit: (g) => { if (g.checkpoint) g.stop = true; } });
  assert.ok(cp.checkpoint, "the first day's gate is a checkpoint");
  const rows = cp.history.rows.length, where = cp.checkpoint;
  cp.reset({ from: where });
  assert.equal(cp.history.rows.length, rows, "the history is kept");
  assert.ok(Math.abs(cp.ship.z - where.z) < 30, "and you start at the gate");
  play(cp, 5);
  const before = cp.history.rows.length;
  cp.ship.hull = 0; cp.rules.PILOT.L.HULL = 0;
  cp.die();
  play(cp, 6, { shoot: false });
  assert.ok(["dying", "dead"].includes(cp.state), cp.state);
  assert.equal(cp.history.rows.length, before, "no misses after you are down");
});

test("every frame's tables are numbers, through cob3d's core", () => {
  const core = createCore(engine, { ground: false, sky: false, aspect: () => 16 / 9 });
  const render = createRender(), game = newGame();
  game.rules.PILOT = tough(); game.fresh.PILOT.add("HULL");
  for (let i = 0; i < 1200; i++) {
    play(game, 1 / 30);
    const v = render.frame(game, core, { dt: 1 / 30, aspect: 16 / 9 });
    if (i % 100) continue;
    for (const [k, x] of Object.entries(v)) {
      if (ArrayBuffer.isView(x)) assert.ok(x.every(Number.isFinite), `${k} has a number that isn't one`);
      else if (typeof x === "number") assert.ok(Number.isFinite(x), `${k} is ${x}`);
    }
    assert.ok(v["ACTOR-MORES"].some((m, j) => j % 4 === 0 && m === 1), "COB-1 is on the stage");
  }
  const at = render.project(game.ship.x, game.ship.y, game.ship.z);
  assert.ok(at && at.x > 0.2 && at.x < 0.8 && at.y > 0.3 && at.y < 0.95, `COB-1 is on the screen (${JSON.stringify(at)})`);
  sights(game, render.project);
});
