// The level as a punched card: the floor of the valley. Each column is one letter of the commit
// messages along the way, punched in IBM's twelve-row code (the 029 keypunch's): a digit is one
// hole, a letter a zone hole (12, 11 or 0) and a digit hole, and a few signs have three.
import { punchedBook } from "./books.js";

export const COLUMN_LONG = 2;
// Rows across the card, left to right: 12, 11, 0, 1 ... 9. A hole is a bit, the left one first.
const ROW = { 12: 0, 11: 1, 0: 2, 1: 3, 2: 4, 3: 5, 4: 6, 5: 7, 6: 8, 7: 9, 8: 10, 9: 11 };
const SIGNS = { "&": [12], "-": [11], "/": [0, 1], ".": [12, 3, 8], "<": [12, 4, 8], "(": [12, 5, 8], "+": [12, 6, 8], "|": [12, 7, 8], "!": [11, 2, 8],
  "$": [11, 3, 8], "*": [11, 4, 8], ")": [11, 5, 8], ";": [11, 6, 8], ",": [0, 3, 8], "%": [0, 4, 8], "_": [0, 5, 8], ">": [0, 6, 8], "?": [0, 7, 8],
  ":": [2, 8], "#": [3, 8], "@": [4, 8], "'": [5, 8], "=": [6, 8], '"': [7, 8] };

/** The rows punched for one character. */
export function holes(ch) {
  const c = ch.toUpperCase();
  if (c >= "0" && c <= "9") return [+c];
  if (c >= "A" && c <= "I") return [12, c.charCodeAt(0) - 64];
  if (c >= "J" && c <= "R") return [11, c.charCodeAt(0) - 73];
  if (c >= "S" && c <= "Z") return [0, c.charCodeAt(0) - 81];
  return SIGNS[c] ?? [];
}
const mask = (ch) => holes(ch).reduce((m, r) => m | (1 << ROW[r]), 0);

/** The card for a level: PUNCHES as a table (holes and whether CI failed, for each column), and its copybook. */
export function punchCard(level) {
  const length = Math.ceil((level.boss + 600) / COLUMN_LONG), rows = Math.max(1, Math.ceil(length / 1024));
  const table = new Float32Array(rows * 1024 * 2);
  for (const t of level.things) {
    if (t.type !== "commit") continue;
    const c = t.commit, text = `${c.sha} ${c.repo}: ${c.msg.split("\n")[0]}`.slice(0, 40), red = c.ci === "fail" ? 1 : 0;
    let col = Math.floor((t.z - 36) / COLUMN_LONG);
    for (const ch of text) {
      if (col >= 0 && col < rows * 1024 && !table[col * 2]) { table[col * 2] = mask(ch); table[col * 2 + 1] = red; }
      col++;
    }
  }
  return { table, book: punchedBook(rows, COLUMN_LONG) };
}
