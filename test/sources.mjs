// The COBOL, read from the repository as the page reads it over the network.
import { readFileSync } from "node:fs";
import { PROGRAMS, QUIET, BOOKS } from "../app/programs.js";
import { PROGRAMS as ENGINE, BOOKS as ENGINE_BOOKS } from "../vendor/cob3d/src/cob3d.js";

export const root = new URL("..", import.meta.url).pathname;
const read = (p) => readFileSync(root + p, "utf8");
export const fileOf = (name) => `cobol/${name}.${PROGRAMS.find((p) => p.name === name)?.cpu ? "cbl" : "cob"}`;
export const own = Object.fromEntries([...PROGRAMS.map((p) => p.name), ...QUIET].map((n) => [n, read(fileOf(n))]));
export const ownBooks = Object.fromEntries(BOOKS.map((n) => [n, read(`cobol/${n}.cpy`)]));
export const engine = {
  programs: Object.fromEntries(ENGINE.map((n) => [n, read(`vendor/cob3d/cobol/${n}.cob`)])),
  books: Object.fromEntries(ENGINE_BOOKS.map((n) => [n, read(`vendor/cob3d/cobol/${n}.cpy`)])),
};
export const level = () => JSON.parse(read(process.env.LEVEL ?? "data/level.json"));
