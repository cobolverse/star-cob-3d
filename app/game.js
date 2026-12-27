// The game itself: where everything is, what hits what, and what your history holds. The
// rules that are numbers live in COBOL: PILOT for your ship and BOSS for ORIGIN. This file
// moves things, and asks them. It draws nothing; app.js turns what it holds into the tables
// the picture programs read.
import { KIND } from "./models.js";
import { KINDS, pretty } from "./kinds.js";
import { SHAPE_OF, SKIES, BOSS_SKY, pen, dice } from "./level.js";

export const CODE = Object.fromEntries(KINDS.map((k, i) => [k, i + 1]));
const BOUND_X = 24, LOW = 4, HIGH = 28, AHEAD = 280, SHIP_R = 1.7;
const HP = { feat: 20, fix: 20, perf: 30, test: 30, docs: 10, ci: 30, refactor: 20, merge: 50, chore: 10 };
const WORTH = { feat: 100, fix: 100, perf: 120, test: 120, docs: 80, ci: 120, refactor: 100, merge: 300, chore: 60 };
const RED = [1.0, 0.18, 0.16];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
/** How near a point comes to a moving point between two frames. */
function near(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = dx * dx + dy * dy + dz * dz;
  const t = l ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy + (p.z - a.z) * dz) / l, 0, 1) : 0;
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t), p.z - (a.z + dz * t));
}

export class Game {
  constructor(level, { seed = "star cob" } = {}) {
    this.level = level;
    this.roll = dice(seed);
    this.rules = {};                  // PILOT and BOSS, each { L, RUN }, set by the page
    this.fresh = { PILOT: new Set(["HULL", "SHIELD"]), BOSS: new Set(["SHIELD", "HULL"]) };
    this.reset();
  }

  /** Start over: from the beginning, or `from` a checkpoint ({ z, name } of a gate, or z "boss"), keeping your history. */
  reset({ from = null } = {}) {
    const keep = from ? this.history : null, atBoss = from?.z === "boss";
    this.state = "play";
    this.clock = 0;
    this.ship = { x: 0, y: 14, z: 0, vx: 0, vy: 0, roll: 0, pitch: 0, hull: 100, shield: 60, sinceHit: 9, cooldown: 0, alive: true };
    this.cam = { x: 0, y: 14, z: -11.5, roll: 0, pitch: 0.06, yaw: 0, lens: 1.55 };
    this.stats = null;
    this.enemies = []; this.bolts = []; this.shots = []; this.shards = []; this.sparks = []; this.props = [];
    this.next = 0;                    // the next of level.things to bring in
    this.banner = { text: "", sub: "", at: -9 };
    this.bannerNext = 0;
    this.score = 0;
    this.hurt = 0;
    this.hitTaken = 0;
    this.justMerged = [];
    this.boss = null;
    this.bossDamage = 0; this.bossHits = 0;
    this.fresh.PILOT = new Set(["HULL", "SHIELD"]);
    this.fresh.BOSS = new Set(["SHIELD", "HULL"]);
    this.history = keep ?? { entries: [], rows: [], merged: 0, missed: 0, reverts: 0, picks: 0 };
    this.counts = this.count();
    this.log = [];                    // what happened this frame, for the sound and the page
    this.ended = null;
    this.startedAt = 0;
    this.checkpoint = from;
    if (from) {
      const z = atBoss ? this.level.boss - 200 : from.z - 20;
      this.ship.z = z;
      this.next = this.level.things.findIndex((t) => t.z > z + (atBoss ? 260 : 25));
      if (this.next < 0) this.next = this.level.things.length;
      this.bannerNext = this.level.banners.findIndex((b) => b.z > z + 40);
      if (this.bannerNext < 0) this.bannerNext = this.level.banners.length;
      this.cam.z = z - 11.5;
      if (!atBoss) this.say(from.name, "GOING ON FROM HERE");
    }
  }

  /* ---- the history */
  count() {
    const c = Object.fromEntries(KINDS.map((k) => [k, 0]));
    let broken = 0;
    for (const e of this.history.entries) if (e.merged && !e.reverted) { c[e.kind]++; if (e.ci === "fail") broken++; }
    return { ...c, broken };
  }
  remember(entry) {
    this.history.entries.push(entry);
    this.history.rows.push({ type: "commit", entry });
    this.counts = this.count();
    this.log.push({ what: "history", entry });
    return entry;
  }
  merge(entry, how) {
    entry.merged = true; entry.how = how; entry.at = this.clock;
    if (how === "pick") this.history.picks++; else this.history.merged++;
    this.justMerged.push(CODE[entry.kind]);
    this.counts = this.count();
    this.log.push({ what: entry.ci === "fail" ? "broken" : "merged", entry, how });
  }
  /** The page calls these when you click a node in the history. */
  cherryPick(id) {
    const e = this.history.entries.find((x) => x.id === id);
    if (!e || e.merged) return false;
    this.merge(e, "pick");
    this.history.rows.push({ type: "pick", entry: e });
    return true;
  }
  revert(id) {
    const e = this.history.entries.find((x) => x.id === id);
    if (!e || !e.merged || e.reverted || e.ci !== "fail") return false;
    e.reverted = true; e.revertedAt = this.clock;
    this.history.reverts++;
    this.history.rows.push({ type: "revert", entry: e });
    this.counts = this.count();
    this.log.push({ what: "reverted", entry: e });
    return true;
  }

  /* ---- bringing the level in */
  bringIn() {
    const things = this.level.things;
    while (this.next < things.length && things[this.next].z < this.ship.z + AHEAD) {
      const t = things[this.next++];
      if (t.type === "commit") this.spawnCommit(t);
      else if (t.type === "monolith") this.props.push({ kind: KIND.MONOLITH, x: t.x, y: 0, z: t.z, yaw: Math.PI / 2 + t.turn, tint: [0.85, 0.82, 0.72], size: 1 });
      else if (t.type === "tower") this.props.push({ kind: KIND.TOWER, x: t.x, y: 0, z: t.z, yaw: 0.3, tint: pen(t.event.repo), size: 1, label: `NEW: ${t.event.repo}` });
      else if (t.type === "gate") this.props.push({ kind: KIND.GATE, x: t.x, y: t.y, z: t.z, yaw: 0, roll: 0, spinning: 0.4, tint: pen(t.event.repo), size: 1, gate: t.event, passed: false });
      else if (t.type === "star") this.enemies.push(this.enemy({ kind: "star", shape: KIND.STAR, x: t.x, y: t.y, z: t.z, hp: 1, tint: [1, 0.85, 0.25], r: 2.4, event: t.event, pickup: true }));
      else if (t.type === "mine") this.enemies.push(this.enemy({ kind: "issue", shape: KIND.MINE, x: t.x, y: t.y, z: t.z, hp: 30, tint: [0.9, 0.2, 0.15], r: 2.4, event: t.event, mine: true }));
      else if (t.type === "pr") this.enemies.push(this.enemy({ kind: "pr", shape: KIND.ROCKET, x: t.x, y: t.y, z: t.z, hp: 10, tint: pen(t.event.repo), r: 1.8, event: t.event, form: "dive", size: 1.3 }));
      else if (t.type === "fork") this.enemies.push(this.enemy({ kind: "chore", shape: KIND.FORK, x: t.x, y: t.y, z: t.z, hp: 20, tint: pen(t.event.repo), r: 2.2, event: t.event, splits: true }));
    }
    const b = this.level.banners;
    while (this.bannerNext < b.length && b[this.bannerNext].z < this.ship.z + 40) {
      const { text, sub } = b[this.bannerNext++];
      this.say(text, sub);
    }
  }
  say(text, sub = "") { this.banner = { text, sub, at: this.clock }; }

  enemy(o) {
    return { id: `e${Math.floor(this.roll() * 1e9)}`, age: 0, flash: 0, yaw: Math.PI, pitch: 0, roll: 0, spin: this.roll() * 6, fire: 2 + this.roll() * 3, maxHp: o.hp, alive: true, ...o, home: { x: o.x, y: o.y } };
  }
  spawnCommit(t) {
    const c = t.commit, red = c.ci === "fail";
    this.enemies.push(this.enemy({
      kind: c.kind, shape: SHAPE_OF[c.kind] ?? KIND.PEBBLE, commit: c, x: t.cx, y: t.cy, z: t.z, hp: HP[c.kind] ?? 20, size: 1.35,
      tint: red ? RED : pen(c.repo), red, r: c.kind === "merge" ? 4.6 : 3.1, form: t.form, slot: t.slot, of: t.of, side: t.side,
    }));
  }

  /** Where a wave's member wants to be, by its form and age. */
  steer(e, dt) {
    const i = e.slot ?? 0, mid = ((e.of ?? 1) - 1) / 2, a = e.age, h = e.home;
    let x = h.x, y = h.y;
    switch (e.form) {
      case "v": x += (i - mid) * 6; y += Math.abs(i - mid) * 2.6 + Math.sin(a * 1.3) * 1.5; break;
      case "line": x += (i - mid) * 7 + Math.sin(a * 0.9) * 6; break;
      case "snake": x += Math.sin(a * 1.6 + i * 0.7) * 14; y += Math.cos(a * 1.1 + i * 0.7) * 5; break;
      case "ring": { const ang = a * 1.2 + (i / (e.of ?? 1)) * Math.PI * 2; x += Math.cos(ang) * 9; y += Math.sin(ang) * 6; break; }
      case "swoop": x = clamp(e.side * (44 - a * 22), -BOUND_X, BOUND_X) + (i - mid) * 3; y += Math.sin(a * 2 + i) * 3; break;
      case "stairs": x += (i - mid) * 6; y += (i - mid) * 3 + Math.sin(a * 1.5) * 2; break;
      case "dive": { const s = this.ship, near = clamp(1 - (e.z - s.z) / 160, 0, 1); x = lerp(h.x, s.x, near * 0.8); y = lerp(h.y, s.y, near * 0.8); break; }
      default: x += Math.sin(a * 0.6) * 8; y += Math.cos(a * 0.8) * 3;
    }
    y = clamp(y, LOW, HIGH + 4);
    const k = 1 - Math.exp(-dt * 3);
    const dx = (x - e.x) * k, dy = (y - e.y) * k;
    e.x += dx; e.y += dy;
    e.roll = lerp(e.roll, -dx / Math.max(dt, 1e-3) * 0.04, k);
  }

  /* ---- one step of the game: dt in seconds, already slowed when you are editing */
  step(dt, input) {
    this.log = [];
    if (this.state !== "play" && this.state !== "boss" && this.state !== "dying" && this.state !== "winning") return;
    this.clock += dt;
    const s = this.ship;
    this.runPilot(dt, input);
    const st = this.stats;
    if (this.state === "play" || this.state === "boss") this.fly(dt, input, st);
    this.cameraFollow(dt);
    if (this.state === "play") { this.bringIn(); if (s.z > this.level.boss - 120 && !this.boss) this.wakeBoss(); }
    this.moveEnemies(dt);
    if (this.boss) this.runBoss(dt);
    this.moveBolts(dt);
    this.moveShots(dt);
    this.moveBits(dt);
    this.hurt = Math.max(0, this.hurt - dt * 2.5);
    if (this.state === "dying" && this.clock - this.ended.at > 2.2) this.state = "dead";
    if (this.state === "winning" && this.clock - this.ended.at > 4.5) this.state = "won";
  }

  runPilot(dt, input) {
    const P = this.rules.PILOT, s = this.ship;
    if (!P) return;
    const L = P.L, c = this.counts;
    Object.assign(L, {
      DT: dt, HIT_TAKEN: this.hitTaken, BOOSTING: input.boost ? 1 : 0, BRAKING: input.brake ? 1 : 0, JUST_MERGED: this.justMerged.shift() ?? 0,
      FEATS: c.feat, FIXES: c.fix, PERFS: c.perf, TESTS: c.test, DOCS: c.docs, CIS: c.ci, REFACTORS: c.refactor, MERGES: c.merge, CHORES: c.chore, BROKEN: c.broken,
      HULL_NOW: s.hull, SHIELD_NOW: s.shield, SINCE_HIT: s.sinceHit,
      FRESH_HULL: this.fresh.PILOT.has("HULL") ? 1 : 0, FRESH_SHIELD: this.fresh.PILOT.has("SHIELD") ? 1 : 0,
    });
    this.fresh.PILOT.clear();
    this.hitTaken = 0;
    P.RUN();
    s.hull = L.HULL_NOW; s.shield = L.SHIELD_NOW; s.sinceHit = L.SINCE_HIT;
    this.stats = {
      speed: L.OUT_SPEED, agility: L.OUT_AGILITY, fireRate: L.OUT_FIRE_RATE, power: L.OUT_POWER, guns: clamp(Math.round(L.OUT_GUNS), 1, 5),
      maxHull: L.OUT_MAX_HULL, maxShield: L.OUT_MAX_SHIELD, scoreRate: L.OUT_SCORE_RATE, glitch: L.OUT_GLITCH,
    };
    if (L.OUT_ALIVE <= 0 && s.alive && this.state !== "winning") this.die();
  }

  fly(dt, input, st) {
    const s = this.ship, agility = Math.max(1, st?.agility ?? 30), speed = st?.speed ?? 46;
    const k = 1 - Math.exp(-dt * 6);
    s.vx = lerp(s.vx, input.x * agility, k);
    s.vy = lerp(s.vy, input.y * agility * 0.8, k);
    s.x = clamp(s.x + s.vx * dt, -BOUND_X, BOUND_X);
    s.y = clamp(s.y + s.vy * dt, LOW, HIGH);
    if (Math.abs(s.x) >= BOUND_X) s.vx *= 0.5;
    s.z += speed * dt;
    s.speed = speed;
    s.roll = lerp(s.roll, -s.vx * 0.028, 1 - Math.exp(-dt * 8));
    s.pitch = lerp(s.pitch, -s.vy * 0.016, 1 - Math.exp(-dt * 8));
    s.cooldown -= dt;
    if (input.fire && s.cooldown <= 0 && s.alive) {
      s.cooldown = 1 / Math.max(0.5, st?.fireRate ?? 6);
      this.fire(st?.guns ?? 1, st?.power ?? 10);
    }
    // Engine glow.
    if (this.roll() < 0.9) for (const side of [-1, 1]) this.spark({ x: s.x + side * 2.05, y: s.y, z: s.z - 1.7, vx: (this.roll() - 0.5) * 2, vy: (this.roll() - 0.5) * 2, vz: speed * 0.6, life: 0.18, colour: [0.45, 0.75, 1.0], size: 0.55 });
  }

  fire(guns, power) {
    const s = this.ship, speed = (s.speed ?? 46) + 230;
    const at = { 1: [[0, 0]], 2: [[-2.05, 0], [2.05, 0]], 3: [[0, 0], [-2.05, 0], [2.05, 0]], 4: [[-2.05, 0], [2.05, 0], [-0.9, 0.2], [0.9, 0.2]], 5: [[0, 0], [-2.05, 0], [2.05, 0], [-2.05, 0], [2.05, 0]] }[guns];
    at.forEach(([dx, dy], i) => {
      const fan = guns === 5 && i > 2 ? (i === 3 ? -0.09 : 0.09) : guns >= 4 && i < 2 ? (i ? 0.025 : -0.025) : 0;
      const x = s.x + dx * Math.cos(s.roll), y = s.y + dy + dx * Math.sin(s.roll);
      this.bolts.push({ x, y, z: s.z + 2, vx: fan * speed + s.vx * 0.3, vy: s.vy * 0.3, vz: speed, life: 1.1, power });
    });
    this.log.push({ what: "fire" });
  }

  cameraFollow(dt) {
    const s = this.ship, c = this.cam, k = 1 - Math.exp(-dt * 5);
    c.x = lerp(c.x, s.x * 0.72, k);
    c.y = lerp(c.y, 4.2 + s.y * 0.75, k);
    c.z = s.z - 11.5;
    c.roll = lerp(c.roll, s.roll * 0.35, k);
    c.yaw = lerp(c.yaw, s.vx * 0.0025, k);
    c.pitch = lerp(c.pitch, 0.07 - s.vy * 0.0015, k);
    if (this.hurt > 0.4 && !this.noShake) { c.x += (this.roll() - 0.5) * this.hurt * 0.8; c.y += (this.roll() - 0.5) * this.hurt * 0.8; }
  }

  moveEnemies(dt) {
    const s = this.ship;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.age += dt; e.flash = Math.max(0, e.flash - dt * 6);
      e.z -= (e.pickup ? 0 : e.mine ? 2 : e.form === "dive" ? 30 : 9) * dt;
      if (e.form === "dive") { e.yaw = Math.PI; e.roll += dt * 4; }
      if (!e.pickup && !e.mine) this.steer(e, dt);
      e.spin += dt * (e.pickup ? 2.2 : 1);
      if (e.shape === KIND.FLYWHEEL || e.shape === KIND.GEAR) e.roll += dt * 3;
      if (e.shape === KIND.CUBE || e.shape === KIND.PEBBLE || e.mine || e.shape === KIND.PRISM) { e.yaw = e.spin; e.pitch = e.spin * 0.7; }
      if (e.pickup) e.yaw = e.spin;
      if (e.shape === KIND.PAGE) { e.pitch = Math.sin(e.age * 2) * 0.6 - 0.9; e.roll = Math.sin(e.age * 1.3) * 0.5; }
      const ahead = e.z - s.z;
      // Close enough, and still ahead: fire back.
      if (!e.pickup && ahead > 25 && ahead < 190 && s.alive) {
        if (!e.armed) { e.armed = true; e.fire = 0.3 + this.roll() * 1.4; }
        e.fire -= dt;
        if (e.fire <= 0) {
          e.fire = (e.red ? 1.3 : 2.2) + this.roll() * 1.8;
          if (e.kind === "merge") e.fire *= 0.6;
          this.enemyShot(e, 30 + (e.red ? 6 : 0), e.red ? 9 : 7);
        }
      }
      // Ram.
      if (s.alive && Math.hypot(e.x - s.x, e.y - s.y, e.z - s.z) < e.r + SHIP_R) {
        if (e.pickup) this.collect(e);
        else { this.hit(e.mine ? 20 : 14); this.damage(e, 999, "ram"); }
      }
      if (ahead < -18) {
        e.alive = false;
        // Once COB-1 is down, the history stops: nothing more gets past it.
        if (e.commit && s.alive) { this.remember(this.entryOf(e)); this.history.missed++; this.log.push({ what: "missed", enemy: e }); }
      }
    }
    this.enemies = this.enemies.filter((e) => e.alive);
    for (const p of this.props) {
      if (p.spinning) p.roll = (p.roll ?? 0) + dt * p.spinning;
      if (p.gate && !p.passed && p.z < s.z) {
        p.passed = true;
        if (p.gate.day) this.checkpoint = { z: p.z, name: p.gate.title };
        if (Math.hypot(s.x - p.x, s.y - p.y) < 8.5) this.throughGate(p);
      }
    }
    this.props = this.props.filter((p) => p.z > this.cam.z - 20);
  }

  entryOf(e) {
    const c = e.commit;
    return { id: `${c.repo}@${c.sha}`, sha: c.sha, repo: c.repo, msg: pretty(c.msg), kind: c.kind, ci: c.ci, when: c.at, merged: false, reverted: false };
  }

  enemyShot(from, speed, damage) {
    // Where to aim to meet the ship: |d + u t| = speed t, for the ship's velocity u.
    const s = this.ship, u = { x: s.vx * 0.7, y: s.vy * 0.7, z: s.speed ?? 46 };
    const d = { x: s.x - from.x + (this.roll() - 0.5) * 3, y: s.y - from.y + (this.roll() - 0.5) * 3, z: s.z - from.z };
    const a = u.x * u.x + u.y * u.y + u.z * u.z - speed * speed, b = 2 * (d.x * u.x + d.y * u.y + d.z * u.z), c = d.x * d.x + d.y * d.y + d.z * d.z;
    let t = Math.abs(a) < 1e-6 ? -c / b : (() => { const q = b * b - 4 * a * c; if (q < 0) return -1; const r = [(-b - Math.sqrt(q)) / (2 * a), (-b + Math.sqrt(q)) / (2 * a)].filter((v) => v > 0); return r.length ? Math.min(...r) : -1; })();
    if (!(t > 0)) t = Math.sqrt(c) / speed;
    const dx = d.x + u.x * t, dy = d.y + u.y * t, dz = d.z + u.z * t, l = Math.hypot(dx, dy, dz) || 1;
    this.shots.push({ x: from.x, y: from.y, z: from.z, vx: (dx / l) * speed, vy: (dy / l) * speed, vz: (dz / l) * speed, life: 6, damage });
    this.log.push({ what: "enemy-fire" });
  }

  moveBolts(dt) {
    // Shots still in the air when COB-1 goes down go with it.
    if (!this.ship.alive) this.bolts = [];
    for (const b of this.bolts) {
      const was = { x: b.x, y: b.y, z: b.z };
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.life -= dt;
      for (const e of this.enemies) {
        if (!e.alive || b.life <= 0) continue;
        if (near(e, was, b) < e.r + 0.7) {
          b.life = 0;
          if (e.pickup) this.collect(e); else this.damage(e, b.power, "shot");
          this.burst(b.x, b.y, b.z, e.tint, 5, 0.25);
        }
      }
      if (this.boss && b.life > 0) this.hitBoss(b, was);
    }
    this.bolts = this.bolts.filter((b) => b.life > 0);
  }

  moveShots(dt) {
    const s = this.ship;
    for (const p of this.shots) {
      const was = { x: p.x, y: p.y, z: p.z };
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.life -= dt;
      if (s.alive && near(s, was, p) < SHIP_R + 0.5) { p.life = 0; this.hit(p.damage); this.burst(p.x, p.y, p.z, [1, 0.5, 0.3], 8, 0.3); }
      if (p.z < this.cam.z) p.life = 0;
      if (this.roll() < 0.35) this.spark({ x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, life: 0.14, colour: [1, 0.35, 0.15], size: 1.1 });
    }
    this.shots = this.shots.filter((p) => p.life > 0);
  }

  moveBits(dt) {
    for (const p of this.sparks) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= 6 * dt; p.life -= dt; }
    this.sparks = this.sparks.filter((p) => p.life > 0 && p.z > this.cam.z);
    for (const p of this.shards) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy -= 14 * dt; p.yaw += p.spin * dt; p.pitch += p.spin * 0.7 * dt; p.life -= dt; }
    this.shards = this.shards.filter((p) => p.life > 0 && p.y > -2 && p.z > this.cam.z);
  }

  hit(damage) {
    if (!this.ship.alive || this.state === "winning") return;
    this.hitTaken += damage;
    this.hurt = Math.min(1, this.hurt + 0.6);
    this.log.push({ what: "hurt", damage });
  }

  damage(e, power, how) {
    e.hp -= power; e.flash = 1;
    if (e.hp > 0) { this.log.push({ what: "ding" }); return; }
    e.alive = false;
    this.explode(e);
    const rate = this.stats?.scoreRate ?? 1;
    if (e.commit) {
      const entry = this.remember(this.entryOf(e));
      this.merge(entry, how);
      this.score += Math.round((e.red ? 50 : WORTH[e.kind] ?? 100) * rate) * 10;
    } else if (e.event) {
      this.score += Math.round((e.mine ? 150 : e.kind === "pr" ? 120 : 80) * rate) * 10;

    }
    if (e.splits) for (const side of [-1, 1]) this.enemies.push(this.enemy({ kind: "chore", shape: KIND.PEBBLE, x: e.x + side * 2, y: e.y, z: e.z, hp: 10, tint: e.tint, r: 1.8, form: "loose", event: e.event, size: 0.6 }));
  }

  collect(e) {
    e.alive = false;
    this.score += Math.round(500 * (this.stats?.scoreRate ?? 1)) * 10;
    this.burst(e.x, e.y, e.z, [1, 0.9, 0.3], 24, 0.6);
    this.log.push({ what: "star", enemy: e });
  }

  throughGate(p) {
    this.ship.shield = Math.max(this.ship.shield, this.stats?.maxShield ?? 60);
    this.score += 2000;
    if (p.gate.day) this.say("SHIELD FULL", `THROUGH TO ${p.gate.title}`);
    else this.say(`RELEASE ${p.gate.title ?? ""}`.slice(0, 24), `${p.gate.repo.toUpperCase()}: SHIELD FULL`);
    this.burst(p.x, p.y, p.z, p.tint, 40, 0.8);
    this.log.push({ what: "gate", prop: p });
  }

  explode(e) {
    this.burst(e.x, e.y, e.z, e.tint, 34, 0.9);
    this.burst(e.x, e.y, e.z, [1, 0.95, 0.8], 10, 0.4);
    for (let i = 0; i < 5; i++) {
      if (this.shards.length > 36) break;
      const a = this.roll() * Math.PI * 2, u = 8 + this.roll() * 10;
      this.shards.push({ x: e.x, y: e.y, z: e.z, vx: Math.cos(a) * u, vy: Math.sin(a) * u + 6, vz: (this.roll() - 0.3) * 12, yaw: 0, pitch: 0, spin: (this.roll() - 0.5) * 16, life: 1.1 + this.roll() * 0.6, tint: e.tint, size: 0.7 + this.roll() * 0.8 });
    }
    this.log.push({ what: "boom", big: e.kind === "merge", at: { x: e.x, y: e.y, z: e.z } });
  }

  burst(x, y, z, colour, n, life) {
    for (let i = 0; i < n; i++) {
      const a = this.roll() * Math.PI * 2, b = this.roll() * Math.PI - Math.PI / 2, u = 6 + this.roll() * 22;
      this.spark({ x, y, z, vx: Math.cos(a) * Math.cos(b) * u, vy: Math.sin(b) * u, vz: Math.sin(a) * Math.cos(b) * u + (this.ship.speed ?? 0) * 0.4, life: life * (0.5 + this.roll()), colour: mix(colour, [1, 1, 1], this.roll() * 0.4), size: 0.4 + this.roll() * 0.7 });
    }
  }
  spark(p) { if (this.sparks.length < 380) this.sparks.push({ ...p, max: p.life }); else this.sparks[Math.floor(this.roll() * this.sparks.length)] = { ...p, max: p.life }; }

  die() {
    const s = this.ship;
    s.alive = false;
    this.state = "dying";
    this.ended = { at: this.clock, won: false };
    this.burst(s.x, s.y, s.z, [1, 0.6, 0.2], 80, 1.2);
    this.burst(s.x, s.y, s.z, [0.9, 0.86, 0.72], 40, 1.0);
    this.say("HULL BREACH", "COB-1 IS DOWN");
    this.log.push({ what: "boom", big: true, at: { x: s.x, y: s.y, z: s.z } }, { what: "dead" });
  }

  /* ---- ORIGIN */
  wakeBoss() {
    this.state = "boss";
    this.boss = { x: 0, y: 17, z: this.ship.z + 260, arrived: false, shield: 99999, hull: 2400, full: 2400, phase: 1, flash: 0, bubbleHit: 0, spin: 0, sway: { x: 0, y: 0 }, dying: 0, since: this.clock };
    this.fresh.BOSS = new Set(["SHIELD", "HULL"]);
    this.checkpoint = { z: "boss", name: "ORIGIN" };
    this.say("ORIGIN", "THE GUARDIAN OF MAIN. ITS SHIELD IS 99999");
    this.log.push({ what: "boss" });
  }
  runBoss(dt) {
    const B = this.rules.BOSS, b = this.boss, s = this.ship;
    // ORIGIN comes in, then keeps its distance ahead of you.
    const want = s.z + 80;
    b.z = b.arrived ? want : Math.max(want, b.z - 70 * dt);
    if (b.z <= want + 0.5) b.arrived = true;
    b.flash = Math.max(0, b.flash - dt * 9); b.bubbleHit = Math.max(0, b.bubbleHit - dt * 3);
    if (!B) return;
    const L = B.L;
    Object.assign(L, { DT: b.arrived ? dt : 0, CLOCK: this.clock, HITS_IN: this.bossHits, DAMAGE_IN: Math.round(this.bossDamage), SHIELD_NOW: b.shield, HULL_NOW: b.hull,
      FRESH_SHIELD: this.fresh.BOSS.has("SHIELD") ? 1 : 0, FRESH_HULL: this.fresh.BOSS.has("HULL") ? 1 : 0 });
    this.fresh.BOSS.clear();
    this.bossDamage = 0; this.bossHits = 0;
    const had = b.shield;
    B.RUN();
    b.shield = L.SHIELD_NOW; b.hull = L.HULL_NOW; b.full = Math.max(1, L.OUT_FULL_HULL); b.phase = L.OUT_PHASE;
    b.spin += (L.OUT_SPIN || 0) * dt; b.sway = { x: L.OUT_SWAY_X || 0, y: L.OUT_SWAY_Y || 0 };
    if (had > 0 && b.shield === 0 && this.state !== "winning") { this.say("SHIELD DOWN", "ORIGIN IS OPEN"); this.score += 50000; this.burst(b.x, b.y, b.z, [0.5, 0.8, 1], 120, 1.2); this.log.push({ what: "shield-down" }); }
    if (had === 0 && b.shield > 0) this.log.push({ what: "shield-up" });
    if (L.OUT_VOLLEY > 0 && b.arrived && s.alive && this.state === "boss") this.volley(L);
    if (L.OUT_DEAD > 0 && this.state === "boss") this.bossDown();
    if (this.state === "winning") {
      b.dying += dt;
      if (this.roll() < 0.5) this.burst(b.x + (this.roll() - 0.5) * 30, b.y + (this.roll() - 0.5) * 18, b.z, [1, 0.5 + this.roll() * 0.4, 0.2], 18, 0.9);
      if (this.roll() < 0.15) { const at = this.bossAt; this.log.push({ what: "boom", big: true, at: { x: at.x + (this.roll() - 0.5) * 30, y: at.y + (this.roll() - 0.5) * 16, z: at.z - 6 } }); }
    }
  }
  get bossAt() { const b = this.boss; return b && { x: b.x + b.sway.x, y: b.y + b.sway.y - (b.dying ** 2) * 2, z: b.z }; }
  volley(L) {
    const at = this.bossAt, s = this.ship, n = Math.max(1, Math.min(48, Math.round(L.OUT_VOLLEY))), speed = Math.max(5, L.OUT_SHOT_SPEED), dmg = Math.max(0, L.OUT_SHOT_DAMAGE);
    const from = { x: at.x, y: at.y, z: at.z - 7 }, fwd = s.speed ?? 46;
    if (L.OUT_PATTERN === 1) {
      // ORIGIN keeps pace with you, so aim where you will be across, not along.
      const tof = Math.hypot(s.x - from.x, s.y - from.y, s.z - from.z) / speed;
      const dx = s.x + s.vx * tof * 0.8 - from.x, dy = s.y + s.vy * tof * 0.8 - from.y, dz = s.z - from.z;
      const base = Math.atan2(dx, -dz), up = Math.atan2(dy, Math.hypot(dx, dz));
      for (let i = 0; i < n; i++) {
        const a = base + (n > 1 ? (i / (n - 1) - 0.5) * 0.42 : 0);
        this.shots.push({ ...from, vx: Math.sin(a) * Math.cos(up) * speed, vy: Math.sin(up) * speed, vz: -Math.cos(a) * Math.cos(up) * speed + fwd, life: 7, damage: dmg });
      }
    } else {
      const spread = L.OUT_PATTERN === 2 ? 0.55 : 0.42;
      for (let i = 0; i < n; i++) {
        const a = L.OUT_AIM + (i / n) * Math.PI * 2;
        const dx = Math.cos(a) * spread, dy = Math.sin(a) * spread, l = Math.hypot(dx, dy, 1);
        this.shots.push({ ...from, x: from.x + dx * 6, y: from.y + dy * 6, vx: (dx / l) * speed, vy: (dy / l) * speed, vz: (-1 / l) * speed + fwd, life: 7, damage: dmg });
      }
    }
    this.log.push({ what: "boss-fire" });
  }
  hitBoss(bolt, was) {
    const b = this.boss, at = this.bossAt;
    if (!b.arrived && b.z - this.ship.z > 200) return;
    if (this.state !== "boss") return;
    if (b.shield > 0) {
      const R = 24;
      if (near(at, was, bolt) < R) {
        bolt.life = 0; b.bubbleHit = 1;
        b.lastHit = { dx: bolt.x - at.x, dy: bolt.y - at.y, dz: bolt.z - at.z, at: this.clock };
        this.bossHits++;
        this.burst(bolt.x, bolt.y, bolt.z, [0.5, 0.8, 1], 4, 0.25);
        this.log.push({ what: "bubble" });
      }
      return;
    }
    const dx = (bolt.x - at.x) / 17, dy = (bolt.y - at.y) / 11, dz = (bolt.z - at.z) / 9;
    if (dx * dx + dy * dy + dz * dz < 1 || near(at, was, bolt) < 9) {
      bolt.life = 0; b.flash = 1;
      this.bossDamage += bolt.power; this.bossHits++;
      this.score += 10;
      this.burst(bolt.x, bolt.y, bolt.z, [1, 0.6, 0.3], 6, 0.3);
      this.log.push({ what: "ding" });
    }
  }
  bossDown() {
    this.state = "winning";
    this.ended = { at: this.clock, won: true };
    this.score += 200000;
    this.shots = [];
    this.say("MAIN IS GREEN", "ORIGIN IS DOWN");
    const at = this.bossAt;
    this.log.push({ what: "boom", big: true, at: { x: at.x, y: at.y, z: at.z - 8 } }, { what: "won" });
  }

  /* ---- what the picture programs need */
  sky() {
    const days = this.level.days, z = this.ship.z;
    if (this.boss) return BOSS_SKY;
    let i = 0;
    while (i + 1 < days.length && days[i + 1].z <= z) i++;
    const now = SKIES[days[i]?.sky ?? 0], next = days[i + 1] ? SKIES[days[i + 1].sky] : now;
    const t = days[i + 1] ? clamp((z - (days[i + 1].z - 80)) / 80, 0, 1) : 0;
    return Object.fromEntries(Object.keys(now).map((k) => [k, mix(now[k], next[k], t)]));
  }
}
