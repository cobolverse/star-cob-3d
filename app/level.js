// The level is the organization's history, oldest first: each run of commits to one
// repository is a wave of enemies, each day its own sky, and the public events of those days
// (stars, releases, issues, pull requests, forks, new repositories) are what else you meet.
import { KIND } from "./models.js";

/** A seeded random number generator, so a snapshot always makes the same level. */
export function dice(seed) {
  let s = 0;
  for (const c of String(seed)) s = (Math.imul(s ^ c.charCodeAt(0), 2654435761) >>> 0);
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// A colour for every repository, from a 90s box of pens.
const PENS = [[0.20, 0.78, 0.70], [0.95, 0.40, 0.62], [0.60, 0.85, 0.25], [0.98, 0.68, 0.20], [0.35, 0.62, 1.00], [0.70, 0.45, 0.95], [1.00, 0.50, 0.38], [0.30, 0.90, 0.95], [0.92, 0.88, 0.35], [0.55, 0.95, 0.60]];
export function pen(repo) { let h = 7; for (const c of repo) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PENS[h % PENS.length]; }

// A sky for each day: the top, the ground, the grid, the sun and the haze at the horizon.
export const SKIES = [
  { top: [0.05, 0.06, 0.20], ground: [0.10, 0.17, 0.22], grid: [0.30, 0.95, 0.85], sun: [1.00, 0.55, 0.30], fog: [0.62, 0.36, 0.48] },
  { top: [0.03, 0.12, 0.34], ground: [0.10, 0.16, 0.22], grid: [0.40, 0.85, 1.00], sun: [1.00, 0.86, 0.55], fog: [0.34, 0.52, 0.72] },
  { top: [0.18, 0.05, 0.22], ground: [0.20, 0.10, 0.14], grid: [1.00, 0.45, 0.70], sun: [1.00, 0.75, 0.25], fog: [0.85, 0.45, 0.35] },
  { top: [0.02, 0.10, 0.14], ground: [0.06, 0.16, 0.14], grid: [0.35, 1.00, 0.55], sun: [0.75, 1.00, 0.85], fog: [0.20, 0.45, 0.42] },
  { top: [0.14, 0.08, 0.34], ground: [0.18, 0.14, 0.26], grid: [0.80, 0.62, 1.00], sun: [1.00, 0.80, 0.90], fog: [0.62, 0.44, 0.64] },
  { top: [0.04, 0.04, 0.06], ground: [0.10, 0.10, 0.12], grid: [1.00, 0.60, 0.20], sun: [1.00, 0.35, 0.20], fog: [0.30, 0.16, 0.14] },
];
export const BOSS_SKY = { top: [0.02, 0.0, 0.04], ground: [0.08, 0.02, 0.06], grid: [1.0, 0.25, 0.35], sun: [1.0, 0.2, 0.25], fog: [0.30, 0.04, 0.10] };

export const SHAPE_OF = { feat: KIND.DART, fix: KIND.WRENCH, perf: KIND.FLYWHEEL, test: KIND.CUBE, docs: KIND.PAGE, ci: KIND.GEAR, refactor: KIND.PRISM, merge: KIND.CARRIER, chore: KIND.PEBBLE };
const FORMS = ["v", "line", "snake", "ring", "swoop", "stairs"];
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const day = (iso) => iso.slice(0, 10);
export const dayName = (iso) => `${MONTHS[+iso.slice(5, 7) - 1]} ${+iso.slice(8, 10)}`;

/**
 * Turns a snapshot into a level: things at distances along the way, each with what it
 * is and where it came from. `most` keeps the newest commits only, so a level stays a few
 * minutes long.
 */
export function buildLevel(snapshot, { most = 160 } = {}) {
  const roll = dice(snapshot.made ?? "star cob");
  const commits = snapshot.commits.slice(-most);
  const things = [], banners = [], days = [];
  let z = 260, wave = [], lastDay = "";
  const placed = [];                              // [time, z] to place the events by

  const flush = () => {
    if (!wave.length) return;
    const form = wave[0].kind === "merge" && wave.length === 1 ? "solo" : FORMS[Math.floor(roll() * FORMS.length)];
    const cx = (roll() * 2 - 1) * 12, cy = 9 + roll() * 12, side = roll() < 0.5 ? -1 : 1;
    wave.forEach((c, i) => {
      things.push({ type: "commit", commit: c, z: z + i * 12, form, slot: i, of: wave.length, cx, cy, side });
      placed.push([c.at, z + i * 12]);
    });
    z += 46 + wave.length * 12;
    wave = [];
  };
  for (const c of commits) {
    if (day(c.at) !== lastDay) {
      flush();
      lastDay = day(c.at);
      const all = commits.filter((d) => day(d.at) === lastDay);
      days.push({ at: lastDay, z: z - 40, sky: days.length % SKIES.length });
      // Each new day opens with a gate: fly through it for a full shield.
      if (days.length > 1) things.push({ type: "gate", event: { repo: "cobolverse", title: dayName(c.at), day: true }, z: z + 10, x: 0, y: 15 });
      banners.push({ z: z - 30, text: dayName(c.at), sub: `${all.length} COMMIT${all.length === 1 ? "" : "S"} TO ${new Set(all.map((d) => d.repo)).size} REPOSITOR${new Set(all.map((d) => d.repo)).size === 1 ? "Y" : "IES"}` });
      z += 50;
    }
    if (wave.length && (wave[0].repo !== c.repo || wave.length >= 6)) flush();
    wave.push(c);
  }
  flush();
  const end = z + 60;

  // Events go where their time falls among the commits.
  const where = (at) => {
    if (!placed.length) return 300;
    let lo = 0, hi = placed.length - 1;
    if (at <= placed[0][0]) return placed[0][1] - 30;
    if (at >= placed[hi][0]) return Math.min(end - 20, placed[hi][1] + 20);
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (placed[mid][0] <= at) lo = mid; else hi = mid; }
    return placed[lo][1] + 5;
  };
  const first = commits[0]?.at ?? "";
  for (const e of (snapshot.events ?? []).filter((e) => e.at >= first)) {
    const ez = where(e.at), x = (roll() * 2 - 1) * 16, y = 8 + roll() * 14;
    if (e.type === "star") things.push({ type: "star", event: e, z: ez, x, y });
    else if (e.type === "release") things.push({ type: "gate", event: e, z: ez + 15, x: 0, y: 15 });
    else if (e.type === "repo") { const side = roll() < 0.5 ? -1 : 1; things.push({ type: "tower", event: e, z: ez + 40, x: side * (34 + roll() * 8), y: 0 }); banners.push({ z: ez - 10, text: "NEW REPOSITORY", sub: e.repo.toUpperCase() }); }
    else if (e.type === "issue") things.push({ type: "mine", event: e, z: ez + 8, x, y });
    else if (e.type === "pr") things.push({ type: "pr", event: e, z: ez + 8, x, y });
    else if (e.type === "fork") things.push({ type: "fork", event: e, z: ez + 8, x, y });
  }
  // Punch cards stand along the way, for the eye to measure speed by.
  for (let m = 120; m < end + 400; m += 70 + roll() * 70) things.push({ type: "monolith", z: m, x: (roll() < 0.5 ? -1 : 1) * (32 + roll() * 30), y: 0, turn: roll() * 0.6 - 0.3 });
  things.sort((a, b) => a.z - b.z);
  banners.push({ z: end + 40, text: "HEAD -> MAIN", sub: "ORIGIN GUARDS THE NEWEST COMMIT" });
  return { things, banners, days, end, boss: end + 160, commits, from: first, to: commits.at(-1)?.at, org: snapshot.org ?? "cobolverse", made: snapshot.made };
}
