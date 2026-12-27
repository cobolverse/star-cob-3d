      * RELIEF: how high the ground is at RELIEF-X, RELIEF-Z (in the
      * game's own units, z ahead), into RELIEF-HEIGHT. A valley runs
      * down the middle, a punched card on its floor, and mountains
      * rise on both sides: three octaves of value noise, each a
      * smooth blend of four lucky numbers at the corners of a cell.
      * WALL is how far up the side of the valley the point is.
       RAISE-THE-GROUND.
           COMPUTE WALL = (FUNCTION ABS(RELIEF-X) - VALLEY-HALF)
                        / 150
           COMPUTE WALL = FUNCTION MAX(0, FUNCTION MIN(1, WALL))
           MOVE 0 TO RIDGES
           MOVE 0.011 TO OCTAVE-SCALE
           MOVE 1 TO OCTAVE-SIZE
           PERFORM ADD-AN-OCTAVE 3 TIMES
           COMPUTE RELIEF-HEIGHT = -2 + 0.6 * (1 - WALL)
                 * FUNCTION SIN(RELIEF-Z * 0.021
                 + FUNCTION SIN(RELIEF-X * 0.07))
                 + WALL * WALL * (MOUNTAINS * RIDGES + 30)
                 + WALL * 6 * RIDGES.

       ADD-AN-OCTAVE.
           COMPUTE CELL-U = RELIEF-X * OCTAVE-SCALE + 17.3
           COMPUTE CELL-V = RELIEF-Z * OCTAVE-SCALE
           COMPUTE CELL-I = FUNCTION INTEGER(CELL-U)
           COMPUTE CELL-J = FUNCTION INTEGER(CELL-V)
           COMPUTE CELL-U = CELL-U - CELL-I
           COMPUTE CELL-V = CELL-V - CELL-J
           COMPUTE CELL-U = CELL-U * CELL-U * (3 - 2 * CELL-U)
           COMPUTE CELL-V = CELL-V * CELL-V * (3 - 2 * CELL-V)
           COMPUTE LUCK-A = FUNCTION SIN(FUNCTION MOD(CELL-I, 289)
                  * 12.9898 + FUNCTION MOD(CELL-J, 289) * 78.233)
                  * 43758.5453
           COMPUTE LUCK-B = FUNCTION SIN(FUNCTION MOD(CELL-I + 1,
                  289) * 12.9898 + FUNCTION MOD(CELL-J, 289)
                  * 78.233) * 43758.5453
           COMPUTE LUCK-C = FUNCTION SIN(FUNCTION MOD(CELL-I, 289)
                  * 12.9898 + FUNCTION MOD(CELL-J + 1, 289)
                  * 78.233) * 43758.5453
           COMPUTE LUCK-D = FUNCTION SIN(FUNCTION MOD(CELL-I + 1,
                  289) * 12.9898 + FUNCTION MOD(CELL-J + 1, 289)
                  * 78.233) * 43758.5453
           COMPUTE LUCK-A = LUCK-A - FUNCTION INTEGER(LUCK-A)
           COMPUTE LUCK-B = LUCK-B - FUNCTION INTEGER(LUCK-B)
           COMPUTE LUCK-C = LUCK-C - FUNCTION INTEGER(LUCK-C)
           COMPUTE LUCK-D = LUCK-D - FUNCTION INTEGER(LUCK-D)
           COMPUTE RIDGES = RIDGES + OCTAVE-SIZE * (
                 (LUCK-A + (LUCK-B - LUCK-A) * CELL-U) * (1 - CELL-V)
               + (LUCK-C + (LUCK-D - LUCK-C) * CELL-U) * CELL-V)
           COMPUTE OCTAVE-SCALE = OCTAVE-SCALE * 2.1
           COMPUTE OCTAVE-SIZE = OCTAVE-SIZE * 0.45.
