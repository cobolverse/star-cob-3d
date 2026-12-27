// PILOT and BOSS run on the CPU, as JavaScript that cobgl made. A half-typed loop may never
// end, and on the page that would freeze the game, so a new version first runs in a worker.
import { compile } from "../vendor/cob3d/vendor/cobgl/src/cobgl.js";

const WORKER = URL.createObjectURL(new Blob([`onmessage = ({ data }) => {
  try {
    const { L, RUN } = new Function(data.code)();
    for (const dt of [0.016, 0.05, 0.2, 1]) { L.DT = dt; L.FRESH_HULL = 1; L.FRESH_SHIELD = 1; RUN(); }
    postMessage("");
  } catch (e) { postMessage(e.message); }
};`], { type: "text/javascript" }));
const NEEDS = {
  PILOT: ["DT", "HIT_TAKEN", "HULL_NOW", "SHIELD_NOW", "FRESH_HULL", "FRESH_SHIELD", "OUT_SPEED", "OUT_FIRE_RATE", "OUT_POWER", "OUT_ALIVE"],
  BOSS: ["DT", "HITS_IN", "DAMAGE_IN", "SHIELD_NOW", "HULL_NOW", "FRESH_SHIELD", "FRESH_HULL", "OUT_VOLLEY", "OUT_DEAD"],
};

export async function cpuProgram(name, source) {
  const made = compile(source, { target: "js", file: name });
  const wrong = await new Promise((done) => {
    const w = new Worker(WORKER), end = (m) => { clearTimeout(timer); w.terminate(); done(m); };
    const timer = setTimeout(() => end("This program never gets to its GOBACK."), 1500);
    w.onmessage = (e) => end(e.data);
    w.onerror = (e) => end(e.message);
    w.postMessage({ code: made.code });
  });
  if (wrong) throw new Error(wrong);
  const program = new Function(made.code)();
  for (const n of NEEDS[name] ?? []) if (!(n in program.L)) throw new Error(`The game needs ${n.replaceAll("_", "-")} in the LINKAGE SECTION of ${name}.`);
  return { ...program, dials: made.dials };
}
