// From the game to what cob3d and the COBOL on the GPU read each frame. Nothing here draws:
// it fills tables. The actors (every ship, enemy and landmark) go into CAST, a run of rows for
// each shape; everything that is only light goes into the GLOW- tables; the camera, the lights
// and the day's air go to cob3d's SCENE and to the picture programs.
//
// cob3d's frame has z coming toward the eye, and the game's has z going ahead, so z is turned
// round here. The picture is also drawn round the eye (a floating origin): a number near the
// end of the level is large, and a GPU's numbers are short.
import { KIND, shapeTables } from "./models.js";
import { pretty } from "./kinds.js";

export const SHAPES = shapeTables();
export const ACTORS = 512, GLOWS = 1024;

// How many of each shape can be on the stage at once: each draw is one shape, for that many.
const CAPS = {
  [KIND.SHIP]: 1, [KIND.DART]: 18, [KIND.WRENCH]: 14, [KIND.FLYWHEEL]: 14, [KIND.CUBE]: 14, [KIND.PAGE]: 14, [KIND.GEAR]: 14,
  [KIND.PRISM]: 14, [KIND.CARRIER]: 8, [KIND.PEBBLE]: 24, [KIND.MINE]: 12, [KIND.GATE]: 6, [KIND.STAR]: 12, [KIND.TOWER]: 6,
  [KIND.FORK]: 10, [KIND.MONOLITH]: 26, [KIND.CORE]: 1, [KIND.REEL]: 2, [KIND.TURRET]: 4, [KIND.EYE]: 1, [KIND.FIN]: 2,
  [KIND.SPINE]: 2, [KIND.SHARD]: 48, [KIND.ROCKET]: 12, [KIND.BUBBLE]: 2,
};
export const BLOCKS = {};
{
  let first = 0;
  for (const [kind, cap] of Object.entries(CAPS)) { BLOCKS[kind] = { first, cap, count: SHAPES.info[kind].count }; first += cap; }
  if (first > ACTORS) throw new Error(`${first} actors is more than CAST has rows for`);
}

const places = new Float32Array(ACTORS * 4), turns = new Float32Array(ACTORS * 4), paints = new Float32Array(ACTORS * 4), mores = new Float32Array(ACTORS * 4);
const gPlaces = new Float32Array(GLOWS * 4), gWays = new Float32Array(GLOWS * 4), gInks = new Float32Array(GLOWS * 4), gKinds = new Float32Array(GLOWS * 4);
const PLAYER = [1.0, 0.5, 0.12], ENGINE = [0.35, 0.7, 1.0], BOLT = [0.45, 0.95, 1.0];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

/** A quaternion for yaw (about y), then pitch (about x), then roll (about z), in the game's frame, turned into cob3d's. */
function quat(yaw = 0, pitch = 0, roll = 0) {
  const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2), cr = Math.cos(roll / 2), sr = Math.sin(roll / 2);
  // q = qy * qx * qz
  const x = cy * sp * cr + sy * cp * sr, y = sy * cp * cr - cy * sp * sr, z = cy * cp * sr - sy * sp * cr, w = cy * cp * cr + sy * sp * sr;
  // Through the mirror that turns z round: (x, y, z, w) -> (-x, -y, z, w).
  return [-x, -y, z, w];
}

/** The renderer: keeps what only the picture needs (shock rings, lights that fade), and fills the tables. */
export function createRender() {
  const fx = [];                   // rings and flashes, each { x, y, z, age, life, size, ink, kind }
  let flash = 0, boom = null, lastClock = 0, roll = 0;
  const cam = { eye: [0, 14, -12], look: [0, 14, 40], fov: 64, roll: 0, origin: 0, view: new Float32Array(16), look3: null };

  function heard(game) {
    for (const l of game.log) {
      if (l.what === "boom") {
        const at = l.at;
        if (at) {
          fx.push({ kind: 3, ...at, age: 0, life: l.big ? 1.1 : 0.55, size: l.big ? 26 : 9, ink: l.big ? [1, 0.6, 0.3] : [1, 0.75, 0.45], power: l.big ? 3 : 2.2 });
          fx.push({ kind: 1, ...at, age: 0, life: l.big ? 0.45 : 0.25, size: l.big ? 16 : 6, ink: [1, 0.85, 0.6], power: l.big ? 5 : 3 });
          boom = { ...at, power: l.big ? 900 : 260, age: 0 };
        }
        if (l.big) flash = Math.max(flash, 0.35);
      }
      if (l.what === "shield-down") flash = Math.max(flash, 0.8);
      if (l.what === "gate" && l.prop) fx.push({ kind: 3, x: l.prop.x, y: l.prop.y, z: l.prop.z, age: 0, life: 0.9, size: 22, ink: l.prop.tint, power: 2.5 });
      if (l.what === "star" && l.enemy) fx.push({ kind: 4, x: l.enemy.x, y: l.enemy.y, z: l.enemy.z, age: 0, life: 0.6, size: 9, ink: [1, 0.85, 0.3], power: 4 });
    }
  }

  /** Where the camera is, and what it looks at, from the game's own camera and the ship. */
  function frameCamera(game, dt, { title = false } = {}) {
    const s = game.ship, c = game.cam, boss = game.boss;
    // A chase camera: above and behind, leaning into the turn, looking past the ship.
    const eye = [c.x, c.y + 1.6, c.z - 1.5];
    const ahead = boss?.arrived ? 70 : 55;
    let look = [c.x * 0.6 + s.x * 0.4 + s.vx * 0.12, c.y * 0.55 + s.y * 0.45 + 2.2, s.z + ahead];
    if (title) { eye[0] += Math.sin(game.clock * 0.25) * 7; eye[1] += 2.5; }
    if (!s.alive) {
      // Down: the camera slows and looks back at where COB-1 went.
      const t = clamp((game.clock - (game.ended?.at ?? game.clock)) / 2, 0, 1);
      look = mix(look, [s.x, s.y, s.z], t);
    }
    const want = clamp(-(c.roll ?? 0) * 0.6, -0.35, 0.35);
    roll = lerp(roll, want, 1 - Math.exp(-dt * 6));
    const boostFov = clamp(((s.speed ?? 46) - 46) / 40, -0.4, 1);
    cam.fov = lerp(cam.fov, 62 + boostFov * 10, 1 - Math.exp(-dt * 4));
    cam.eye = eye; cam.look = look; cam.roll = roll; cam.origin = eye[2];
  }

  /** Into cob3d's frame, round the eye. */
  const R = (x, y, z) => [x, y, cam.origin - z];

  /** Every table and value for one frame. `engine` is cob3d's; it is told where the camera and the lights are. */
  function frame(game, engine, { dt = 1 / 60, title = false, slow = false, paused = false, aspect = 16 / 9 } = {}) {
    if (!paused) heard(game);
    const wait = paused ? 0 : Math.max(0, game.clock - lastClock);
    lastClock = game.clock;
    frameCamera(game, wait || dt, { title });
    const s = game.ship, st = game.stats ?? {}, sky = game.sky();

    /* ---- the actors */
    places.fill(0); turns.fill(0); paints.fill(0); mores.fill(0);
    const used = {};
    const put = (kind, x, y, z, { yaw = 0, pitch = 0, roll = 0, size = 1, tint = [1, 1, 1], flash = 0, glow = 0, own = 0 } = {}) => {
      const b = BLOCKS[kind];
      if (!b) return;
      const n = used[kind] ?? 0;
      if (n >= b.cap) return;
      used[kind] = n + 1;
      const i = (b.first + n) * 4, [rx, ry, rz] = R(x, y, z), q = quat(yaw, pitch, roll);
      places[i] = rx; places[i + 1] = ry; places[i + 2] = rz; places[i + 3] = size;
      turns[i] = q[0]; turns[i + 1] = q[1]; turns[i + 2] = q[2]; turns[i + 3] = q[3];
      paints[i] = tint[0]; paints[i + 1] = tint[1]; paints[i + 2] = tint[2]; paints[i + 3] = flash;
      mores[i] = kind; mores[i + 1] = glow; mores[i + 2] = game.clock; mores[i + 3] = own;
    };
    // Nearest first, so that when a shape has more on the stage than rows, the far ones go.
    const near = (list) => list.slice().sort((a, b) => Math.abs(a.z - s.z) - Math.abs(b.z - s.z));
    for (const p of near(game.props)) put(p.kind, p.x, p.y, p.z, { yaw: p.yaw, pitch: p.pitch, roll: p.roll, size: p.size, tint: p.tint, glow: p.gate ? 0.6 : 0, own: (p.z * 0.37) % 1 });
    for (const e of near(game.enemies)) {
      const blink = e.red ? (Math.sin(game.clock * 9 + e.z) > 0.6 ? 0.18 : 0) : 0;
      put(e.shape, e.x, e.y, e.z, { yaw: e.yaw, pitch: e.pitch, roll: e.roll, size: e.size ?? 1, tint: e.tint, flash: Math.max(e.flash * 0.8, blink), glow: e.red ? 0.6 : 0, own: (e.z * 0.13) % 1 });
    }
    for (const p of game.shards) put(KIND.SHARD, p.x, p.y, p.z, { yaw: p.yaw, pitch: p.pitch, size: p.size, tint: p.tint, flash: Math.max(0, p.life - 0.9) * 2 });
    if (game.boss) bossParts(game, put);
    if (s.alive) {
      const hit = game.hurt > 0.55 ? (game.hurt - 0.55) * 2 : 0;
      put(KIND.SHIP, s.x, s.y, s.z, { yaw: (s.vx ?? 0) * 0.006, pitch: s.pitch, roll: s.roll * 0.85, size: 1, tint: PLAYER, flash: hit, glow: (s.speed ?? 46) > 50 ? 0.8 : 0 });
      // The shield shows round COB-1 for a moment when a shot hits it, while there is shield left.
      if (game.hurt > 0.05 && s.shield > 0.5) put(KIND.BUBBLE, s.x, s.y, s.z, { size: 3.2, tint: [0.3, 0.7, 1], glow: game.hurt * 0.3 });
    }
    let hit = { x: 0, y: 1, z: 0, age: 9 };
    if (game.boss && game.boss.shield > 0) {
      const at = game.bossAt, b = game.boss;
      put(KIND.BUBBLE, at.x, at.y, at.z, { size: 24, tint: [0.35, 0.7, 1], glow: 0.22 + b.bubbleHit * 0.35 });
      if (b.lastHit) { const h = b.lastHit, l = Math.hypot(h.dx, h.dy, h.dz) || 1; hit = { x: h.dx / l, y: h.dy / l, z: -h.dz / l, age: game.clock - h.at }; }
    }

    /* ---- the glows */
    gKinds.fill(0);
    let g = 0;
    const glow = (kind, x, y, z, size, ink, power, { way = null, long = 0, life = 0, own = 0 } = {}) => {
      if (g >= GLOWS) return;
      const i = g * 4, [rx, ry, rz] = R(x, y, z);
      gPlaces[i] = rx; gPlaces[i + 1] = ry; gPlaces[i + 2] = rz; gPlaces[i + 3] = size;
      if (way) { const l = Math.hypot(...way) || 1; gWays[i] = way[0] / l; gWays[i + 1] = way[1] / l; gWays[i + 2] = -way[2] / l; gWays[i + 3] = long; }
      else { gWays[i] = 0; gWays[i + 1] = 0; gWays[i + 2] = 0; gWays[i + 3] = 0; }
      gInks[i] = ink[0]; gInks[i + 1] = ink[1]; gInks[i + 2] = ink[2]; gInks[i + 3] = power;
      gKinds[i] = kind; gKinds[i + 1] = life; gKinds[i + 2] = own; gKinds[i + 3] = 0;
      g++;
    };
    if (s.alive) {
      const burn = clamp(((s.speed ?? 46) - 20) / 46, 0.3, 2.2);
      for (const side of [-1, 1]) {
        const ex = s.x + side * 2.05 * Math.cos(s.roll), ey = s.y + side * 2.05 * Math.sin(s.roll);
        glow(6, ex, ey, s.z - 2.0 - burn * 0.45, 0.2, ENGINE, 1.5, { way: [0, 0, -1], long: 0.45 + burn * 0.45 });
      }
      glow(6, s.x, s.y, s.z - 2.2 - burn * 0.35, 0.16, ENGINE, 1.2, { way: [0, 0, -1], long: 0.35 + burn * 0.35 });
      if (s.cooldown > (1 / Math.max(0.5, st.fireRate ?? 6)) - 0.05) for (const side of [-1, 1]) glow(4, s.x + side * 2.05 * Math.cos(s.roll), s.y + side * 2.05 * Math.sin(s.roll), s.z + 2.6, 0.7, BOLT, 1.6, { own: Math.random() });
    }
    for (const b of game.bolts) glow(2, b.x, b.y, b.z, 0.14, BOLT, 6, { way: [b.vx, b.vy, b.vz], long: 2.6 });
    for (const p of game.shots) glow(5, p.x, p.y, p.z, 0.95, [1, 0.3, 0.1], 2.2);
    for (const e of game.enemies) {
      if (e.pickup) glow(4, e.x, e.y, e.z, 4.5, [1, 0.85, 0.3], 1.4, { own: game.clock * 0.05 });
      else if (e.red) glow(1, e.x, e.y, e.z, 6, [1, 0.15, 0.1], 0.35 + 0.25 * Math.sin(game.clock * 9 + e.z));
      if (e.form === "dive") glow(6, e.x, e.y, e.z + 1.6, 0.35, [1, 0.6, 0.3], 3, { way: [0, 0, 1], long: 1.4 });
    }
    for (const p of game.props) if (p.gate && !p.passed) glow(1, p.x, p.y, p.z, 16, p.tint, 0.12);
    if (game.boss) {
      const at = game.bossAt, b = game.boss, angry = b.phase >= 3 ? [1, 0.25, 0.2] : b.phase === 2 ? [1, 0.6, 0.2] : [0.4, 0.9, 1.0];
      glow(1, at.x, at.y - 3.2, at.z - 8, 7, angry, 0.5 + Math.sin(game.clock * 3) * 0.15);
    }
    for (const p of game.sparks) glow(1, p.x, p.y, p.z, p.size * 1.15, p.colour, 3.2 * (p.life / p.max), { life: 1 - p.life / p.max });
    for (const f of fx) glow(f.kind, f.x, f.y, f.z, f.size * (f.kind === 1 ? 1 + f.age / f.life : 1), f.ink, f.power * (f.kind === 1 ? 1 - f.age / f.life : 1), { life: f.age / f.life, own: f.own ?? 0 });
    if (!paused) { for (const f of fx) f.age += wait; for (let i = fx.length - 1; i >= 0; i--) if (fx[i].age >= fx[i].life) fx.splice(i, 1); }

    /* ---- the camera, through cob3d's SCENE */
    const eye = R(...cam.eye), look = R(...cam.look);
    const d = [eye[0] - look[0], eye[1] - look[1], eye[2] - look[2]], dist = Math.hypot(...d);
    engine.camera({ lookAt: look, distance: dist, yaw: Math.atan2(d[0], d[2]) * 180 / Math.PI, pitch: Math.asin(d[1] / dist) * 180 / Math.PI, fov: cam.fov, drift: 0, near: 0.5, far: 2400, now: true });

    /* ---- the lights: the sun, COB-1's engines, the last big explosion, and ORIGIN's eye or a gate */
    // The sun in the sky is low ahead; the light that shows the ships comes from high behind the eye, in the sun's colour.
    const sun = [0.18, 0.32, -1], sunL = Math.hypot(...sun), key = [-0.35, 0.8, 0.5], keyL = Math.hypot(...key), lights = [
      { kind: "sun", at: key.map((v) => v / keyL), tint: sky.sun.map((v) => v * 1.3 + 0.35), power: 1 },
    ];
    lights.push(s.alive ? { kind: "point", at: R(s.x, s.y + 0.3, s.z - 2.4), tint: ENGINE, power: 26 * clamp(((s.speed ?? 46) - 10) / 40, 0.5, 2), reach: 26, flicker: 0.15 } : { kind: "point", at: [0, -500, 0], power: 0 });
    if (boom) { boom.age += wait; lights.push({ kind: "point", at: R(boom.x, boom.y, boom.z), tint: [1, 0.6, 0.3], power: boom.power * Math.exp(-boom.age * 5), reach: 70 }); if (boom.age > 1.2) boom = null; }
    else lights.push({ kind: "point", at: [0, -500, 0], power: 0 });
    if (game.boss) { const at = game.bossAt; lights.push({ kind: "point", at: R(at.x, at.y - 3, at.z - 10), tint: game.boss.phase >= 3 ? [1, 0.2, 0.15] : [0.4, 0.8, 1], power: 600, reach: 90, flicker: 0.1 }); }
    else { const gate = game.props.find((p) => p.gate && !p.passed && p.z > s.z); lights.push(gate ? { kind: "point", at: R(gate.x, gate.y, gate.z), tint: gate.tint, power: 300, reach: 60 } : { kind: "point", at: [0, -500, 0], power: 0 }); }
    engine.setLights(lights);

    const v = engine.values(game.clock + 0.0001);
    // The roll, as a turn of the picture: x and y of every column of VIEW, about the middle of the screen.
    const view = v.VIEW, c = Math.cos(cam.roll), sn = Math.sin(cam.roll), a = aspect;
    for (let k = 0; k < 4; k++) {
      const x = view[k * 4], y = view[k * 4 + 1];
      view[k * 4] = c * x - (sn / a) * y; view[k * 4 + 1] = sn * a * x + c * y;
    }
    cam.view.set(view);
    // The camera's ways, as SCENE works them out, for the sky and the glows.
    const ah = [-d[0] / dist, -d[1] / dist, -d[2] / dist], sl = Math.hypot(ah[2], ah[0]), side = [-ah[2] / sl, 0, ah[0] / sl];
    const over = [side[1] * ah[2] - side[2] * ah[1], side[2] * ah[0] - side[0] * ah[2], side[0] * ah[1] - side[1] * ah[0]];

    flash = Math.max(0, flash - wait * 2.2);
    const boss = game.boss;
    const fog = boss ? BOSS_FOG : 1;
    return {
      ...v,
      "ACTOR-PLACES": places, "ACTOR-TURNS": turns, "ACTOR-PAINTS": paints, "ACTOR-MORES": mores,
      "GLOW-PLACES": gPlaces, "GLOW-WAYS": gWays, "GLOW-INKS": gInks, "GLOW-KINDS": gKinds,
      "SIDE-X": side[0], "SIDE-Y": side[1], "SIDE-Z": side[2], "OVER-X": over[0], "OVER-Y": over[1], "OVER-Z": over[2],
      "AHEAD-X": ah[0], "AHEAD-Y": ah[1], "AHEAD-Z": ah[2], "VIEW-SPREAD": 2 * Math.tan(cam.fov * Math.PI / 360), "VIEW-ASPECT": a, "VIEW-ROLL": cam.roll,
      "SKY-R": lerp(sky.top[0], sky.fog[0], 0.5) * 0.9, "SKY-G": lerp(sky.top[1], sky.fog[1], 0.5) * 0.9, "SKY-B": lerp(sky.top[2], sky.fog[2], 0.5) * 0.9,
      "GROUND-R": sky.ground[0] * 0.5, "GROUND-G": sky.ground[1] * 0.5, "GROUND-B": sky.ground[2] * 0.5,
      "FOG-R": sky.fog[0] * 0.42, "FOG-G": sky.fog[1] * 0.42, "FOG-B": sky.fog[2] * 0.42,
      "RIM-R": sky.grid[0] * 0.35 + 0.05, "RIM-G": sky.grid[1] * 0.35 + 0.05, "RIM-B": sky.grid[2] * 0.35 + 0.08,
      "GRID-R": sky.grid[0], "GRID-G": sky.grid[1], "GRID-B": sky.grid[2], "FOG-REACH": 950 * fog, CLOCK: game.clock,
      "TOP-R": sky.top[0], "TOP-G": sky.top[1], "TOP-B": sky.top[2], "SUN-R": sky.sun[0], "SUN-G": sky.sun[1], "SUN-B": sky.sun[2],
      "SUN-X": sun[0] / sunL, "SUN-Y": sun[1] / sunL, "SUN-Z": sun[2] / sunL,
      "FIRST-ROW-Z": Math.floor((cam.eye[2] - 40) / ROW_LONG) * ROW_LONG, "ROW-LONG": ROW_LONG, "ORIGIN-X": 0, "ORIGIN-Z": cam.origin,
      "SHIP-X": s.x, "SHIP-Z": s.z, "SHIP-HIGH": s.y + 2, "SHIP-THERE": s.alive ? 1 : 0,
      "HIT-X": hit.x, "HIT-Y": hit.y, "HIT-Z": hit.z, "HIT-AGE": hit.age,
      HURT: game.hurt, FLASH: flash, SLOW: slow ? 1 : 0, GLITCH: title ? 0 : st.glitch ?? 0, FADE: game.state === "dead" || game.state === "won" ? 0.5 : 1,
    };
  }

  /** Where a point of the game is on the screen, as fractions from the top left, or null if behind the eye. */
  function project(x, y, z) {
    const [rx, ry, rz] = R(x, y, z), m = cam.view;
    const cx = m[0] * rx + m[4] * ry + m[8] * rz + m[12], cy = m[1] * rx + m[5] * ry + m[9] * rz + m[13], cw = m[3] * rx + m[7] * ry + m[11] * rz + m[15];
    if (cw < 0.5) return null;
    return { x: (cx / cw) * 0.5 + 0.5, y: 0.5 - (cy / cw) * 0.5, depth: cw };
  }

  return { frame, project, cam };
}

export const ROW_LONG = 4, LAND_ROWS = 300;
const BOSS_FOG = 0.75;

/** ORIGIN, in parts, round where BOSS says it is. */
function bossParts(game, put) {
  const b = game.boss, at = game.bossAt, d = b.dying, wob = d ? Math.sin(game.clock * 30) * d * 0.03 : 0, fl = b.flash * 0.35;
  const hull = [0.30, 0.28, 0.38], trim = [0.62, 0.18, 0.28], gold = [0.95, 0.72, 0.3];
  const angry = b.phase >= 3 ? [1, 0.25, 0.2] : b.phase === 2 ? [1, 0.6, 0.2] : [0.4, 0.9, 1.0];
  const p = (dx, dy, dz) => [at.x + dx, at.y + dy, at.z + dz];
  put(KIND.CORE, ...p(0, 0, 0), { roll: wob, tint: hull, flash: fl, glow: b.phase * 0.3 });
  put(KIND.FIN, ...p(14, 2, 2), { roll: -0.25 + wob, tint: trim, flash: fl });
  put(KIND.FIN, ...p(-14, 2, 2), { roll: Math.PI + 0.25 - wob, tint: trim, flash: fl });
  put(KIND.REEL, ...p(-8.5, 1.5, -7.2), { roll: b.spin, tint: gold, flash: fl, glow: 0.3 });
  put(KIND.REEL, ...p(8.5, 1.5, -7.2), { roll: -b.spin, tint: gold, flash: fl, glow: 0.3 });
  put(KIND.SPINE, ...p(0, 9.5, 0), { tint: angry, flash: fl, glow: b.phase * 0.4 });
  put(KIND.SPINE, ...p(0, -9.5, 0), { tint: angry, flash: fl, glow: b.phase * 0.4 });
  for (const [x, y] of [[-15, 8.5], [15, 8.5], [-15, -8.5], [15, -8.5]]) put(KIND.TURRET, ...p(x, y, -4), { yaw: Math.PI, tint: [0.36, 0.34, 0.44], flash: fl });
  put(KIND.EYE, ...p(0, -3.2, -7.2), { roll: game.clock * 0.5, tint: angry, flash: fl, glow: 1 + b.phase * 0.5 });
}

/** The commit in your sights, and what to say about it: the nearest to the far sight, on the screen. */
export function sights(game, project) {
  const s = game.ship;
  const far = project(s.x, s.y, s.z + 70) ?? { x: 0.5, y: 0.5 }, near = project(s.x, s.y, s.z + 28) ?? far;
  let lock = null, best = 0.06;
  for (const e of game.enemies) {
    if (!e.commit && !e.event) continue;
    if (e.z < s.z + 8) continue;
    const at = project(e.x, e.y, e.z);
    if (!at) continue;
    const dd = Math.hypot(at.x - far.x, (at.y - far.y) * 0.6);
    if (dd < best + 0.8 / at.depth) { best = dd; lock = { e, at }; }
  }
  let label = null;
  if (lock) {
    const e = lock.e;
    if (e.commit) label = { head: `${e.commit.sha} · ${e.commit.repo}`, kind: e.commit.kind, red: e.red, text: pretty(e.commit.msg) };
    else if (e.event?.type === "issue") label = { head: `issue #${e.event.n} · ${e.event.repo}`, kind: "issue", red: true, text: e.event.title ?? "" };
    else if (e.event?.type === "pr") label = { head: `pull request #${e.event.n} · ${e.event.repo}`, kind: "pr", text: e.event.title ?? "" };
    else if (e.event?.type === "star") label = { head: `a star for ${e.event.repo}`, kind: "star", text: "fly into it" };
    else if (e.event?.type === "fork") label = { head: `a fork of ${e.event.repo}`, kind: "fork", text: e.event.by ? `by ${e.event.by}` : "" };
  }
  return { far, near, lock, label };
}
