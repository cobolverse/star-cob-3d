// Every shape in Star Cob, as faceted low-poly models. A part is a handful of points and a
// paint; the part is the smallest solid that holds them all (its convex hull), so every face is
// flat and points out. A shape is a list of parts. They are built in the game's own frame
// (x right, y up, z ahead) and turned into cob3d's (z toward the eye) as the table is made.
//
// A paint is a number HULL.cob understands:
//   1 the thing's own colour, glossy   2 dark gunmetal       3 glass
//   4 a light in the thing's colour    5 bare metal          6 white-hot
//   7 warning red light                8 card stock (ivory)  9 rock

export const KIND = {
  SHIP: 1, BOLT: 2, SHOT: 3, DART: 4, WRENCH: 5, FLYWHEEL: 6, CUBE: 7, PAGE: 8, GEAR: 9, PRISM: 10, CARRIER: 11, PEBBLE: 12,
  MINE: 13, GATE: 14, STAR: 15, TOWER: 16, FORK: 17, MONOLITH: 18, CORE: 20, REEL: 21, TURRET: 22, EYE: 23, FIN: 24, SHARD: 25,
  ROCKET: 26, BUBBLE: 27, SPINE: 28,
};

/* ---- the convex hull of a few points: try every plane through three of them */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function hull(points) {
  const faces = new Map(), n = points.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
    let nv = cross(sub(points[j], points[i]), sub(points[k], points[i]));
    const len = Math.hypot(...nv);
    if (len < 1e-7) continue;
    nv = nv.map((v) => v / len);
    let d = dot(nv, points[i]), above = 0, below = 0;
    for (const p of points) { const s = dot(nv, p) - d; if (s > 1e-5) above++; else if (s < -1e-5) below++; }
    if (above && below) continue;
    if (above) { nv = nv.map((v) => -v); d = -d; }
    const key = [...nv, d].map((v) => Math.round(v * 1e4)).join();
    if (!faces.has(key)) faces.set(key, { nv, on: points.filter((p) => Math.abs(dot(nv, p) - d) <= 1e-5) });
  }
  const tris = [];
  for (const { nv, on } of faces.values()) {
    const ring = [...new Map(on.map((p) => [p.map((v) => v.toFixed(5)).join(), p])).values()];
    const c = ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length, s[2] + p[2] / ring.length], [0, 0, 0]);
    const u = sub(ring[0], c), ul = Math.hypot(...u) || 1, uu = u.map((v) => v / ul), vv = cross(nv, uu);
    ring.sort((a, b) => Math.atan2(dot(sub(a, c), vv), dot(sub(a, c), uu)) - Math.atan2(dot(sub(b, c), vv), dot(sub(b, c), uu)));
    for (let t = 1; t + 1 < ring.length; t++) {
      const tri = [ring[0], ring[t], ring[t + 1]];
      if (dot(cross(sub(tri[1], tri[0]), sub(tri[2], tri[0])), nv) < 0) tri.reverse();
      tris.push(tri);
    }
  }
  return tris;
}

/* ---- ways to make points */
const box = (x, y, z, w, h, d) => [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].map((c) => [x + a * w / 2, y + b * h / 2, z + c * d / 2])));
/** A box with its edges cut off: a bevel of `b` on every edge. */
const bevel = (x, y, z, w, h, d, b) => [...box(x, y, z, w - 2 * b, h - 2 * b, d), ...box(x, y, z, w - 2 * b, h, d - 2 * b), ...box(x, y, z, w, h - 2 * b, d - 2 * b)];
/** A ring of `n` points round the z axis at depth z (or round x or y). */
const ring = (n, r, z, { axis = "z", turn = 0, x = 0, y = 0, rx = r } = {}) => Array.from({ length: n }, (_, i) => {
  const a = turn + (i / n) * Math.PI * 2, u = Math.cos(a) * rx, v = Math.sin(a) * r;
  return axis === "z" ? [x + u, y + v, z] : axis === "x" ? [z, y + v, x + u] : [x + u, z, y + v];
});
/** A flat ring of `n` points at height y round (cx, cz). */
const flat = (n, r, y, cx, cz) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]; });
const tube = (n, r, z0, z1, o = {}) => [...ring(n, r, z0, o), ...ring(n, r, z1, o)];
const cone = (n, r, z0, z1, o = {}) => [...ring(n, r, z0, o), o.axis === "x" ? [z1, o.y ?? 0, o.x ?? 0] : o.axis === "y" ? [o.x ?? 0, z1, o.y ?? 0] : [o.x ?? 0, o.y ?? 0, z1]];
const mirror = (pts) => pts.map(([x, y, z]) => [-x, y, z]);
const at = (pts, dx, dy, dz) => pts.map(([x, y, z]) => [x + dx, y + dy, z + dz]);
const scale = (pts, s) => pts.map((p) => p.map((v, i) => v * (Array.isArray(s) ? s[i] : s)));
const spin = (pts, a, axis = "y") => pts.map(([x, y, z]) => {
  const c = Math.cos(a), s = Math.sin(a);
  return axis === "y" ? [x * c + z * s, y, z * c - x * s] : axis === "z" ? [x * c - y * s, x * s + y * c, z] : [x, y * c - z * s, y * s + z * c];
});
const part = (paint, pts, shade = 1) => ({ paint, pts, shade });
const pair = (paint, pts, shade) => [part(paint, pts, shade), part(paint, mirror(pts), shade)];
/** A loop of `n` blocks round the z axis: a ring that is not convex as a whole, so each block is its own part. */
const hoop = (n, r0, r1, z0, z1, paint, { every = 1, other = paint, gap = 0.04, turn = 0 } = {}) => Array.from({ length: n }, (_, i) => {
  const a = turn + (i / n + gap / 2) * Math.PI * 2, b = turn + ((i + 1) / n - gap / 2) * Math.PI * 2;
  const pts = [a, b].flatMap((t) => [r0, r1].flatMap((r) => [[Math.cos(t) * r, Math.sin(t) * r, z0], [Math.cos(t) * r, Math.sin(t) * r, z1]]));
  return part(i % every ? other : paint, pts);
});
/** An icosphere: a ball of flat faces, `level` times divided. Not a hull: its triangles are given straight. */
function ball(r, level) {
  const t = (1 + Math.sqrt(5)) / 2;
  let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const norm = (p) => { const l = Math.hypot(...p); return p.map((x) => x / l); };
  v = v.map(norm);
  for (let k = 0; k < level; k++) {
    const mid = new Map(), next = [];
    const m = (a, b) => { const key = a < b ? `${a},${b}` : `${b},${a}`; if (!mid.has(key)) { v.push(norm(v[a].map((x, i) => (x + v[b][i]) / 2))); mid.set(key, v.length - 1); } return mid.get(key); };
    for (const [a, b, c] of f) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    f = next;
  }
  return f.map((tri) => tri.map((i) => v[i].map((x) => x * r)));
}

/* ---- the shapes. Units are the game's: COB-1 is about four across. */
const SHAPES = {
  // COB-1: an ivory fuselage like a card on edge, a swept wing to two engine pods that carry the guns,
  // a V tail, and the orange of the first punch-card machines on its stripes.
  [KIND.SHIP]: [
    part(8, [[0, 0.02, 3.1], ...ring(6, 0.34, 1.4, { rx: 0.5, turn: Math.PI / 6 }), ...ring(6, 0.46, -0.4, { rx: 0.66, turn: Math.PI / 6 })]),
    part(8, [...ring(6, 0.46, -0.4, { rx: 0.66, turn: Math.PI / 6 }), ...ring(6, 0.36, -1.75, { rx: 0.5, turn: Math.PI / 6 })]),
    part(2, [...ring(6, 0.3, -1.75, { rx: 0.42, turn: Math.PI / 6 }), ...ring(6, 0.24, -2.05, { rx: 0.34, turn: Math.PI / 6 })], 0.7),
    part(6, [...ring(6, 0.2, -2.06, { rx: 0.28, turn: Math.PI / 6 }), [0, 0, -1.98]]),
    part(3, [[0, 0.62, 0.15], [0.26, 0.34, 1.15], [-0.26, 0.34, 1.15], [0.3, 0.38, -0.55], [-0.3, 0.38, -0.55], [0, 0.26, 1.7], [0, 0.5, -0.95]]),
    part(2, [[0, -0.42, 1.2], [0.35, -0.3, 0.8], [-0.35, -0.3, 0.8], [0.4, -0.38, -1.4], [-0.4, -0.38, -1.4], [0, -0.5, -0.6]], 0.6),
    ...pair(8, [[0.45, 0.04, 1.0], [0.45, -0.06, 1.0], [0.55, 0.04, -1.45], [0.55, -0.06, -1.45], [2.0, 0.06, 0.05], [2.0, -0.04, 0.05], [2.0, 0.06, -1.25], [2.0, -0.04, -1.25]]),
    ...pair(1, [[0.9, 0.07, 0.62], [1.05, 0.07, 0.42], [1.95, 0.08, 0.12], [1.95, 0.08, -0.12], [0.9, 0.12, 0.5]]),
    ...pair(4, [[1.0, 0.05, 0.66], [2.0, 0.07, 0.14], [1.0, 0.0, 0.62], [2.0, 0.02, 0.1], [1.5, 0.1, 0.4]]),
    ...pair(2, [...ring(6, 0.34, 1.7, { x: 2.05, turn: Math.PI / 6 }), ...ring(6, 0.4, 0.6, { x: 2.05, turn: Math.PI / 6 }), ...ring(6, 0.34, -1.5, { x: 2.05, turn: Math.PI / 6 })]),
    ...pair(5, [...ring(6, 0.22, 1.71, { x: 2.05, turn: Math.PI / 6 }), [2.05, 0, 2.45], [2.05, 0.08, 2.4]]),
    ...pair(1, [...ring(6, 0.42, 0.75, { x: 2.05, turn: Math.PI / 6 }), ...ring(6, 0.42, 0.25, { x: 2.05, turn: Math.PI / 6 })]),
    ...pair(5, [...ring(6, 0.3, -1.5, { x: 2.05, turn: Math.PI / 6 }), ...ring(6, 0.26, -1.85, { x: 2.05, turn: Math.PI / 6 })]),
    ...pair(6, [...ring(6, 0.2, -1.86, { x: 2.05, turn: Math.PI / 6 }), [2.05, 0, -1.78]]),
    ...pair(1, [[0.18, 0.35, -0.7], [0.24, 0.35, -1.75], [0.78, 0.95, -2.05], [0.74, 0.95, -1.7], [0.22, 0.42, -0.85]]),
    ...pair(8, [[0.4, 0.02, 2.0], [0.4, -0.03, 2.0], [0.42, 0.02, 1.5], [1.1, 0.0, 1.55], [1.1, -0.03, 1.5]]),
  ],
  // feat: an arrowhead, a new thing pointed at you
  [KIND.DART]: [
    part(2, [[0, 0, 2.6], [1.7, 0, -1.4], [-1.7, 0, -1.4], [0, 0.55, -0.9], [0, -0.35, -1.0], [0.5, 0.25, -1.3], [-0.5, 0.25, -1.3]]),
    ...pair(1, [[0.25, 0.12, 1.9], [1.6, 0.03, -1.3], [0.55, 0.3, -1.1], [1.0, 0.1, -1.38]]),
    part(4, [[0, 0.58, -0.88], [0.32, 0.26, -1.2], [-0.32, 0.26, -1.2], [0, 0.32, 0.5]]),
    ...pair(5, [[1.6, 0, -1.4], [1.0, 0, 0.1], [1.35, 0.95, -1.7], [1.25, 0.05, -1.6]]),
    part(6, [...ring(5, 0.22, -1.42, { y: 0.1 }), [0, 0.1, -1.2]]),
  ],
  // fix: a spanner with two jaws, and a nut of light between them
  [KIND.WRENCH]: [
    part(5, bevel(0, 0, -0.8, 0.8, 0.5, 2.8, 0.12)),
    part(2, [...flat(6, 0.6, 0.3, 0, -2.2), ...flat(6, 0.6, -0.3, 0, -2.2)]),
    ...pair(1, bevel(0.7, 0, 1.15, 0.55, 0.7, 1.6, 0.12)),
    part(2, bevel(0, 0, 0.45, 1.95, 0.62, 0.5, 0.1), 0.8),
    part(4, [...flat(6, 0.36, 0.2, 0, 1.15), ...flat(6, 0.36, -0.2, 0, 1.15)]),
  ],
  // perf: a flywheel on edge, spokes and all
  [KIND.FLYWHEEL]: [
    ...hoop(12, 1.45, 1.9, -0.35, 0.35, 1, { every: 3, other: 1, gap: 0.02 }),
    ...Array.from({ length: 4 }, (_, i) => part(2, spin(box(0, 0, 0, 2.9, 0.26, 0.3), (i * Math.PI) / 4, "z"))),
    part(4, tube(8, 0.55, -0.5, 0.5, { turn: 0.2 })),
    part(5, tube(8, 0.3, -0.62, 0.62, { turn: 0.2 })),
  ],
  // test: a cube with its edges cut, lit at every corner
  [KIND.CUBE]: [
    part(2, bevel(0, 0, 0, 2.2, 2.2, 2.2, 0.28)),
    ...[[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]].map(([a, b, c]) => part(1, box(a * 1.1, b * 1.1, c * 1.1, a ? 0.06 : 1.4, b ? 0.06 : 1.4, c ? 0.06 : 1.4))),
    ...[[-1, -1, -1], [1, -1, -1], [-1, 1, -1], [1, 1, -1], [-1, -1, 1], [1, -1, 1], [-1, 1, 1], [1, 1, 1]].map(([a, b, c]) => part(4, box(a * 0.98, b * 0.98, c * 0.98, 0.3, 0.3, 0.3))),
  ],
  // docs: a sheet of paper, one corner folded, with lines of light for its text
  [KIND.PAGE]: [
    part(8, [[-1.3, -0.03, -1.7], [1.3, -0.03, -1.7], [-1.3, -0.03, 1.7], [0.7, -0.03, 1.7], [1.3, -0.03, 1.1], [-1.3, 0.03, -1.7], [1.3, 0.03, -1.7], [-1.3, 0.03, 1.7], [0.7, 0.03, 1.7], [1.3, 0.03, 1.1]]),
    part(8, [[0.7, 0.04, 1.7], [1.3, 0.04, 1.1], [0.7, 0.55, 1.1], [0.72, 0.04, 1.12]], 0.85),
    ...[1.2, 0.75, 0.3, -0.15, -0.6, -1.05].map((z, i) => part(4, box(i % 3 === 2 ? -0.35 : -0.15, 0.04, z, i % 3 === 2 ? 1.6 : 2.0, 0.05, 0.16))),
  ],
  // ci: a gear of ten teeth round a lit hub
  [KIND.GEAR]: [
    part(1, tube(10, 1.35, -0.38, 0.38, { turn: Math.PI / 10 })),
    ...Array.from({ length: 10 }, (_, i) => part(2, spin([...box(1.5, 0, 0, 0.5, 0.5, 0.6), ...box(1.82, 0, 0, 0.1, 0.32, 0.5)], (i * Math.PI * 2) / 10, "z"))),
    part(4, tube(6, 0.5, -0.52, 0.52)),
    part(5, tube(6, 0.26, -0.62, 0.62)),
  ],
  // refactor: two pyramids, one turned in the other, and a crystal where they meet
  [KIND.PRISM]: [
    part(1, [[0, 1.7, 0], [1.5, -0.85, 0.85], [-1.5, -0.85, 0.85], [0, -0.85, -1.7]]),
    part(2, [[0, -1.7, 0.2], [1.05, 0.65, -0.45], [-1.05, 0.65, -0.45], [0, 0.65, 1.25]], 0.8),
    part(4, [[0, 0.7, 0], [0.45, 0, 0], [-0.45, 0, 0], [0, 0, 0.45], [0, 0, -0.45], [0, -0.7, 0]]),
  ],
  // merge: a carrier, the pull request that brought the commits in
  [KIND.CARRIER]: [
    part(2, [...ring(6, 1.25, -2.8, { rx: 1.55 }), ...ring(6, 1.05, 1.8, { rx: 1.3 }), [0, 0, 3.6], [0, 0.4, 3.2]]),
    part(1, [...ring(6, 1.32, -2.0, { rx: 1.62 }).filter(([, y]) => y > -0.2), ...ring(6, 1.1, 1.4, { rx: 1.36 }).filter(([, y]) => y > -0.2)].map(([x, y, z]) => [x, y + 0.05, z])),
    ...pair(2, [[1.3, 0, -2.4], [3.6, 0, -2.9], [3.6, 0.18, -1.5], [1.3, 0.18, 0.8], [1.3, -0.12, 0.6], [3.6, -0.12, -1.6]]),
    ...pair(1, [[3.0, 0.2, -2.7], [3.6, 0.2, -2.9], [3.6, 0.2, -1.5], [3.0, 0.2, -1.2], [3.3, 0.9, -2.6], [3.3, 0.9, -2.1]]),
    part(5, bevel(0, 1.35, -0.6, 0.7, 0.7, 2.0, 0.12)),
    part(3, box(0, 1.6, 0.2, 0.55, 0.22, 0.5)),
    part(4, [...ring(6, 0.75, -2.85), ...ring(6, 0.55, -2.95)]),
    ...pair(6, [...ring(5, 0.32, -2.85, { x: 0.95, y: -0.35 }), [0.95, -0.35, -2.7]]),
    ...pair(4, box(2.6, 0.2, -0.6, 0.12, 0.08, 1.6)),
  ],
  // chore: a pebble, with a seam of its colour
  [KIND.PEBBLE]: [
    part(9, [[1.3, 0.2, 0], [-1.2, -0.1, 0.3], [0.1, 1.2, -0.2], [0.2, -1.1, 0.1], [0, 0.1, 1.4], [-0.2, 0, -1.3], [0.8, 0.7, 0.8], [-0.7, -0.6, -0.8], [0.7, -0.6, -0.6], [-0.6, 0.7, 0.6]]),
    part(4, [[1.25, 0.25, 0.05], [0.75, 0.7, 0.8], [0.05, 0.15, 1.38], [1.0, 0.35, 0.5]]),
  ],
  // an issue: a mine, its spikes lit red
  [KIND.MINE]: [
    part(2, scale([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], ...[[1, 1, 1], [-1, -1, -1], [1, -1, 1], [-1, 1, -1], [1, 1, -1], [-1, -1, 1], [-1, 1, 1], [1, -1, -1]].map((p) => p.map((v) => v * 0.62))], 1.15)),
    ...[[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((d) => {
      const u = d[0] ? [0, 1, 0] : [1, 0, 0], w = cross(d, u);
      return part(7, [d.map((v) => v * 2.1), ...[0, 1, 2, 3].map((i) => { const a = i * Math.PI / 2; return d.map((v, k) => v * 1.0 + (u[k] * Math.cos(a) + w[k] * Math.sin(a)) * 0.3); })]);
    }),
    part(4, box(0, 0, 0, 0.5, 2.5, 0.5)),
  ],
  // a release: a gate of twelve beams to fly through
  [KIND.GATE]: [...hoop(12, 8.6, 9.6, -0.7, 0.7, 1, { every: 2, other: 2, gap: 0.03 }), ...hoop(24, 8.2, 8.45, -0.25, 0.25, 4, { gap: 0.15 })],
  // a star someone gave a repository
  [KIND.STAR]: [
    ...Array.from({ length: 5 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI * 2) / 5, b = a + Math.PI / 5, c = a - Math.PI / 5; return part(4, [[Math.cos(a) * 1.8, Math.sin(a) * 1.8, 0], [Math.cos(b) * 0.7, Math.sin(b) * 0.7, 0], [Math.cos(c) * 0.7, Math.sin(c) * 0.7, 0], [0, 0, 0.45], [0, 0, -0.45]]); }),
    part(6, [...ring(5, 0.5, 0, { turn: Math.PI / 2 }), [0, 0, 0.55], [0, 0, -0.55]]),
  ],
  // a new repository: a tower of racks on the ground, lit, with a beacon
  [KIND.TOWER]: [
    part(2, bevel(0, 13, 0, 7, 26, 7, 0.6)),
    ...Array.from({ length: 9 }, (_, i) => part(4, box(0, 3 + i * 2.6, -3.55, 5.2, 0.35, 0.12))),
    ...Array.from({ length: 9 }, (_, i) => part(4, box(-3.55, 3 + i * 2.6, 0, 0.12, 0.35, 5.2))),
    part(1, bevel(0, 26.6, 0, 8, 1.4, 8, 0.3)),
    part(5, box(0, 30, 0, 0.5, 6, 0.5)),
    part(6, box(0, 33.2, 0, 1.0, 1.0, 1.0)),
  ],
  // a fork: a branch that went its own way
  [KIND.FORK]: [
    part(5, bevel(0, 0, -1.3, 0.55, 0.55, 2.0, 0.1)),
    part(1, [[0, 0, -0.4], [0.28, 0, -0.4], [1.5, 0, 1.6], [1.1, 0, 1.85], [0, 0.28, -0.4], [1.3, 0.28, 1.75], [0.14, -0.2, -0.4]]),
    part(1, [[0, 0, -0.4], [-0.28, 0, -0.4], [-1.5, 0, 1.6], [-1.1, 0, 1.85], [0, 0.28, -0.4], [-1.3, 0.28, 1.75], [-0.14, -0.2, -0.4]]),
    ...pair(4, [...ring(6, 0.32, 1.85, { x: 1.3, y: 0.1 }), [1.3, 0.1, 2.2]]),
    part(4, [...ring(6, 0.32, -2.3), [0, 0, -2.65]]),
  ],
  // the ground's landmarks: punch cards on edge, with their holes punched
  [KIND.MONOLITH]: [
    part(8, [...box(0, 9, 0, 0.7, 18, 7.4).filter(([, y, z]) => !(y > 17 && z > 3)), [0.35, 18, 2.6], [-0.35, 18, 2.6], [0.35, 17.2, 3.7], [-0.35, 17.2, 3.7]]),
    ...Array.from({ length: 22 }, (_, i) => { const row = (i * 7) % 12, col = Math.floor(i / 2); return part(2, box(0, 1.6 + row * 1.3, -3.0 + col * 0.55, 0.78, 0.7, 0.25), 0.5); }),
  ],
  // ORIGIN, the guardian of main, in parts
  [KIND.CORE]: [
    part(2, [...bevel(0, 0, 0, 30, 14, 12, 2.2)]),
    part(1, [...box(0, 0, -6.1, 22, 10, 0.4), ...box(0, 0, -5.4, 26, 12, 0.4)]),
    part(5, bevel(0, 7.6, 1.4, 12, 1.4, 7, 0.4)),
    part(5, bevel(0, -7.6, 1.4, 12, 1.4, 7, 0.4)),
    ...pair(2, bevel(12.5, 0, 6.2, 4.5, 9, 3, 0.6), 0.7),
    ...pair(6, box(12.5, 0, 7.8, 3, 5, 0.3)),
    ...Array.from({ length: 6 }, (_, i) => part(4, box(-10 + i * 4, 6.4, -6.25, 2.4, 0.4, 0.2))),
    ...Array.from({ length: 6 }, (_, i) => part(4, box(-10 + i * 4, -6.4, -6.25, 2.4, 0.4, 0.2))),
  ],
  [KIND.REEL]: [
    ...hoop(14, 3.6, 4.4, -0.55, 0.55, 5, { every: 2, other: 2, gap: 0.02 }),
    part(1, tube(8, 2.9, -0.35, 0.35)),
    part(4, tube(6, 1.1, -0.8, 0.8)),
    ...[0, 1, 2].map((i) => part(2, spin(box(0, 2.0, -0.85, 1.2, 1.7, 0.22), (i * Math.PI * 2) / 3, "z"))),
  ],
  [KIND.TURRET]: [
    part(2, bevel(0, 0, 0, 3.2, 2.6, 3.2, 0.5)),
    part(5, tube(6, 0.42, -1.4, -4.6)),
    part(5, tube(6, 0.3, -1.4, -4.2, { x: 0.9 })),
    part(5, tube(6, 0.3, -1.4, -4.2, { x: -0.9 })),
    part(7, box(0, 0.7, -1.62, 1.8, 0.45, 0.12)),
  ],
  [KIND.EYE]: [part(4, [...ring(10, 2.8, 0), [0, 0, -1.9], [0, 0, 0.6]]), ...hoop(10, 3.0, 3.6, -0.4, 0.4, 2, { gap: 0.06 })],
  [KIND.FIN]: [part(1, [[0, 0, -4], [0, 0, 5], [7.5, 0.4, -6], [7.5, 0.4, -1], [0, 0.9, -3], [0, 0.9, 4], [7.5, 0.95, -5.5]]), part(4, [[6.5, 0.5, -6.1], [7.6, 0.5, -6.1], [7.6, 1.0, -1.0], [6.5, 0.4, -1.4], [7.55, 0.4, -1.0]])],
  [KIND.SPINE]: [part(2, [...ring(6, 0.8, -8, { axis: "x" }), ...ring(6, 0.8, 8, { axis: "x" })].map(([x, y, z]) => [x, y, z])), ...Array.from({ length: 5 }, (_, i) => part(4, box(-6 + i * 3, 0, -0.85, 1.0, 0.4, 0.2)))],
  [KIND.SHARD]: [part(1, [[0, 0.6, 0], [0.5, -0.3, 0.3], [-0.5, -0.3, 0.3], [0, -0.2, -0.6]]), part(2, [[0, 0.5, 0.05], [0.4, -0.25, 0.32], [0.2, 0.0, -0.4]], 0.7)],
  [KIND.ROCKET]: [
    part(1, [...ring(6, 0.5, -1.0), ...ring(6, 0.5, 0.8)]),
    part(5, [...ring(6, 0.5, 0.8), [0, 0, 1.8]]),
    ...[0, 1, 2, 3].map((i) => part(2, spin([[0.45, 0, -1.0], [1.15, 0, -1.3], [1.1, 0, -0.6], [0.45, 0, -0.2], [0.45, 0.05, -0.6]], i * Math.PI / 2 + Math.PI / 4, "z"))),
    part(6, [...ring(6, 0.32, -1.02), ...ring(6, 0.2, -1.3)]),
  ],
};

// Shapes whose triangles are given straight, not hulls.
const STRAIGHT = { [KIND.BUBBLE]: ball(1, 3) };

/** Every shape's triangles: [{ kind, tris: [[a, b, c, paint, shade]] }]. */
export function shapes() {
  const out = {};
  for (const [kind, parts] of Object.entries(SHAPES)) out[kind] = parts.flatMap(({ paint, pts, shade }) => hull(pts).map((t) => [...t, paint, shade]));
  for (const [kind, tris] of Object.entries(STRAIGHT)) out[kind] = tris.map((t) => [...t, 1, 1]);
  return out;
}

/**
 * The shapes as the tables CRAFT.cob reads, in cob3d's frame: z flipped, so each triangle's
 * corners are flipped too, to keep them anticlockwise from outside. CORNERS holds x, y, z and the
 * paint of every corner, FACES each corner's face normal and its shade, and RANGES each shape's
 * first corner and how many. Corners run three to a triangle, so a corner's number says which
 * corner of its triangle it is.
 */
export const WIDE = 1024;
export function shapeTables() {
  const all = shapes(), kinds = Object.keys(all).map(Number).sort((a, b) => a - b);
  const total = kinds.reduce((n, k) => n + all[k].length * 3, 0), rows = Math.ceil(total / WIDE);
  const corners = new Float32Array(rows * WIDE * 4), faces = new Float32Array(rows * WIDE * 4);
  const most = Math.max(...kinds) + 1, ranges = new Float32Array(most * 4), info = {};
  let i = 0;
  for (const k of kinds) {
    const first = i;
    let r = 0;
    for (const [a, b, c, paint, shade] of all[k]) {
      const tri = [a, c, b].map(([x, y, z]) => [x, y, -z]);
      const n = cross(sub(tri[1], tri[0]), sub(tri[2], tri[0])), l = Math.hypot(...n) || 1;
      for (const p of tri) {
        corners.set([p[0], p[1], p[2], paint], i * 4);
        faces.set([n[0] / l, n[1] / l, n[2] / l, shade], i * 4);
        r = Math.max(r, Math.hypot(...p));
        i++;
      }
    }
    ranges.set([first, i - first, r, 0], k * 4);
    info[k] = { first, count: i - first, radius: r };
  }
  return { corners, faces, ranges, rows, kinds: most, info, total };
}
