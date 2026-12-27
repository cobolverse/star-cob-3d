// Copybooks the page writes as it starts, as a COBOL shop would generate one from a data
// dictionary: COBOL needs a table's size when it compiles, and only the page knows how many
// corners the shapes came to, or how long the level's punched card is.
const card = (lines) => lines.map((l) => (l.startsWith("*") ? "      " : "       ") + l).join("\n") + "\n";

/** SHAPES: every corner of every shape (x, y, z and paint), its face (normal and shade), and each shape's run. */
export function shapesBook(rows, kinds) {
  const table = (record, prefix, fields) => [
    `01 ${record}.`,
    `   05 ${prefix}-ROW OCCURS ${rows} TIMES.`,
    `      10 ${prefix}-COLUMN OCCURS 1024 TIMES.`,
    ...fields.map((f) => `         15 ${f.padEnd(20)} COMP-1.`),
  ];
  return card([
    "* SHAPES: written by the page from models.js. Do not edit.",
    ...table("SHAPE-CORNERS", "CORNER", ["CORNER-X", "CORNER-Y", "CORNER-Z", "CORNER-PAINT"]),
    ...table("SHAPE-FACES", "FACE", ["FACE-X", "FACE-Y", "FACE-Z", "FACE-SHADE"]),
    "01 SHAPE-RANGES.",
    `   05 SHAPE-RANGE OCCURS ${kinds} TIMES.`,
    "      10 RANGE-FIRST          COMP-1.",
    "      10 RANGE-COUNT          COMP-1.",
    "      10 RANGE-RADIUS         COMP-1.",
    "      10 RANGE-SPARE          COMP-1.",
  ]);
}

/** PUNCHED: the level's punched card, one column of twelve holes for each COLUMN-LONG units along the way. */
export function punchedBook(rows, long) {
  return card([
    "* PUNCHED: written by the page from the level. Do not edit.",
    `78 COLUMN-LONG              VALUE ${long}.`,
    `78 CARD-COLUMNS             VALUE ${rows * 1024}.`,
    "01 PUNCHES.",
    `   05 PUNCH-ROW OCCURS ${rows} TIMES.`,
    "      10 PUNCH-COLUMN OCCURS 1024 TIMES.",
    "         15 PUNCH-HOLES          COMP-1.",
    "         15 PUNCH-HUE            COMP-1.",
  ]);
}
