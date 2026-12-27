// The COBOL that is Star Cob, in the order of its tabs, and the passes that draw a frame.
// `cpu` programs run on the CPU and keep the rules; the rest run on the graphics card. cob3d's
// own SCENE (the camera and the lights) and its LIGHTING (which every material here COPYs) are
// in vendor/cob3d.
import { BLOCKS, SHAPES, LAND_ROWS } from "./render.js";
import { KIND } from "./models.js";
import { shapesBook } from "./books.js";

export const PROGRAMS = [
  { name: "PILOT", cpu: true, what: "COB-1: its speed, shield, hull and guns, and what each merged commit gives you. A new HULL or SHIELD is what you have, at once." },
  { name: "BOSS", cpu: true, what: "ORIGIN, the guardian of main, and its shield of 99999. You could shoot it down. Or you could read this." },
  { name: "HULL", what: "Paints every ship by what its surface is made of, lit by cob3d's LIGHTING: the sun, your engines, the last explosion." },
  { name: "VALLEY", what: "The ground: a punched card of the commits you fly over, its holes lit from below. Red columns broke CI." },
  { name: "LAND", what: "Raises the ground. Called for every corner of a grid that keeps up with you. Turn MOUNTAINS down to fly over a plain." },
  { name: "SKY", what: "The sky: the day's colour, a banded sun low ahead, clouds and stars." },
  { name: "FLARE", what: "Everything that is only light: shots, engine fire, sparks and shock rings." },
  { name: "BUBBLE", what: "ORIGIN's shield, and COB-1's when a shot hits it: a honeycomb of light that ripples where it is hit." },
  { name: "FINISH", what: "The film: glow, the roll-off of bright light, the lens, the grain, and what being hit feels like." },
];
// The other programs on the GPU. They are COBOL too, in cobol/, but have no tab.
export const QUIET = ["CRAFT", "GLOWS", "BRIGHT", "BLUR"];
export const BOOKS = ["AIR", "LOOK", "CAST", "HANDED", "RELIEF", "RELIEFWS", "SPARKLE"];

const card = (lines) => lines.map((l) => (l.startsWith("*") ? "      " : "       ") + l).join("\n") + "\n";
const fromBook = (picture, extra = []) => card([
  "* FROM: written by the page for each run, the picture it reads.",
  `01 ${picture}.`, "   05 FROM-ROW OCCURS 4096 TIMES.", "      10 FROM-DOT OCCURS 4096 TIMES.",
  "         15 FROM-R           COMP-1.", "         15 FROM-G           COMP-1.", "         15 FROM-B           COMP-1.", ...extra,
]);
const wayBook = (picture, x, y) => fromBook(picture).replace("* FROM:", "* WAY:") + card([`78 WAY-X                    VALUE ${x}.`, `78 WAY-Y                    VALUE ${y}.`]);

/** How many corners across the grid LAND draws, from its source (its 78 ACROSS). */
export function acrossOf(source) {
  const m = /78\s+ACROSS\s+VALUE\s+(\d+)\s*\./i.exec(source);
  return m ? Math.max(2, Math.min(400, +m[1])) : 97;
}
const grids = new Map();
/** The list of corners of LAND's grid, two triangles to a cell, anticlockwise from above in cob3d's frame. */
export function gridList(across, rows = LAND_ROWS) {
  if (grids.has(across)) return grids.get(across);
  const list = new Uint32Array((across - 1) * (rows - 1) * 6);
  let i = 0;
  for (let r = 0; r + 1 < rows; r++) for (let c = 0; c + 1 < across; c++) {
    const a = r * across + c, b = a + 1, d = a + across, e = d + 1;
    // Row r + 1 is further ahead, so further from the eye: (a, b, e) runs anticlockwise from above.
    list.set([a, b, e, a, e, d], i); i += 6;
  }
  grids.set(across, list);
  return list;
}

/** Every pass, in order, from the programs' sources: the sky, the ground, the ships, the light, then the film. */
export function passes(from, { punched, post = true } = {}) {
  const to = post ? "PLATE" : "SCREEN", SHAPE = shapesBook(SHAPES.rows, SHAPES.kinds), across = acrossOf(from.LAND);
  const list = [
    { name: "SKY", pixel: from.SKY, file: "SKY", to },
    { name: "LAND", vertex: from.LAND, vertexFile: "LAND", pixel: from.VALLEY, file: "VALLEY", books: { PUNCHED: punched }, to, depth: true, cull: "back", indices: gridList(across), count: (across - 1) * (LAND_ROWS - 1) * 6 },
  ];
  for (const [kind, b] of Object.entries(BLOCKS)) {
    if (+kind === KIND.BUBBLE) continue;
    list.push({ name: `CRAFT ${kind}`, vertex: from.CRAFT, vertexFile: "CRAFT", pixel: from.HULL, file: "HULL", books: { SHAPES: SHAPE }, to, depth: true, cull: "back",
      count: b.count, instances: b.cap, values: { "FIRST-ACTOR": b.first, "SHAPE-NO": +kind } });
  }
  const bubble = BLOCKS[KIND.BUBBLE];
  list.push(
    { name: "GLOWS", vertex: from.GLOWS, vertexFile: "GLOWS", pixel: from.FLARE, file: "FLARE", to, count: 6, instances: 1024, blend: "add", depth: "test" },
    { name: "BUBBLE", vertex: from.CRAFT, vertexFile: "CRAFT", pixel: from.BUBBLE, file: "BUBBLE", books: { SHAPES: SHAPE }, to, count: bubble.count, instances: bubble.cap, blend: "add", depth: "test", cull: "back",
      values: { "FIRST-ACTOR": bubble.first, "SHAPE-NO": KIND.BUBBLE } },
  );
  if (!post) return list;
  list.push(
    { name: "BRIGHT", pixel: from.BRIGHT, file: "BRIGHT", to: "GLOW-A", scale: 0.25, books: { FROM: fromBook("PLATE"), SHRINK: card(["78 KEEP-ALL                 VALUE 0."]) } },
    { name: "ACROSS", pixel: from.BLUR, file: "BLUR", to: "GLOW-B", scale: 0.25, books: { WAY: wayBook("GLOW-A", 1, 0) } },
    { name: "DOWN", pixel: from.BLUR, file: "BLUR", to: "GLOW-C", scale: 0.25, books: { WAY: wayBook("GLOW-B", 0, 1) } },
    { name: "SHRINK", pixel: from.BRIGHT, file: "BRIGHT", to: "GLOW-D", scale: 0.0625, books: { FROM: fromBook("GLOW-C"), SHRINK: card(["78 KEEP-ALL                 VALUE 1."]) } },
    { name: "WIDE ACROSS", pixel: from.BLUR, file: "BLUR", to: "GLOW-E", scale: 0.0625, books: { WAY: wayBook("GLOW-D", 1, 0) } },
    { name: "WIDE DOWN", pixel: from.BLUR, file: "BLUR", to: "GLOW-F", scale: 0.0625, books: { WAY: wayBook("GLOW-E", 0, 1) } },
    { name: "FINISH", pixel: from.FINISH, file: "FINISH" },
  );
  return list;
}

/** The tables that never change: the shapes. */
export const held = () => ({ "SHAPE-CORNERS": SHAPES.corners, "SHAPE-FACES": SHAPES.faces, "SHAPE-RANGES": SHAPES.ranges });
