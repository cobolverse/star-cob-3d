       IDENTIFICATION DIVISION.
       PROGRAM-ID. LAND.
      *----------------------------------------------------------------
      * The ground: a grid of corners that keeps up with you, CALLed
      * once for each corner. Its columns stand still across the way,
      * closer together in the valley than on the mountains, and its
      * rows go by every ROW-LONG units, so a corner never slides over
      * the ground it stands on. RELIEF says how high it is there,
      * and three heights a step apart say which way it faces.
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
      * Change these while it plays.
       01 MOUNTAINS                COMP-1 VALUE 150.
          88 MOUNTAINS-RANGE       VALUE 0 THRU 400.
       01 VALLEY-HALF              COMP-1 VALUE 46.
          88 VALLEY-HALF-RANGE     VALUE 30 THRU 120.
       78 ACROSS                   VALUE 97.
       78 STEP                     VALUE 1.5.
       LOCAL-STORAGE SECTION.
       COPY RELIEFWS.
       01 COLUMN-NO                PIC S9(9) COMP-5.
       01 ROW-NO                   PIC S9(9) COMP-5.
       01 GOING                    COMP-1.
       01 HERE-X                   COMP-1.
       01 HERE-Z                   COMP-1.
       01 HIGH                     COMP-1.
       01 HIGH-X                   COMP-1.
       01 HIGH-Z                   COMP-1.
       01 HERE-WALL                COMP-1.
       01 MAG                      COMP-1.
       01 COLUMN-1.
          05 M1-X                  COMP-1.
          05 M1-Y                  COMP-1.
          05 M1-Z                  COMP-1.
          05 M1-W                  COMP-1.
       01 COLUMN-2.
          05 M2-X                  COMP-1.
          05 M2-Y                  COMP-1.
          05 M2-Z                  COMP-1.
          05 M2-W                  COMP-1.
       01 COLUMN-3.
          05 M3-X                  COMP-1.
          05 M3-Y                  COMP-1.
          05 M3-Z                  COMP-1.
          05 M3-W                  COMP-1.
       01 COLUMN-4.
          05 M4-X                  COMP-1.
          05 M4-Y                  COMP-1.
          05 M4-Z                  COMP-1.
          05 M4-W                  COMP-1.
       LINKAGE SECTION.
       01 VERTEX.
          05 VERTEX-NO             PIC S9(9) COMP-5.
      * Where the grid is: its first row, in the game's units, and
      * where the eye is, which the picture is drawn round.
       01 GRID-AT.
          05 FIRST-ROW-Z           COMP-1.
          05 ROW-LONG              COMP-1.
          05 ORIGIN-X              COMP-1.
          05 ORIGIN-Z              COMP-1.
       COPY GPU.
       01 PLACE.
          05 CLIP-X                COMP-1.
          05 CLIP-Y                COMP-1.
          05 CLIP-Z                COMP-1.
          05 CLIP-W                COMP-1.
       COPY SURFACE.
       01 GROUND-AT.
          05 GROUND-X              COMP-1.
          05 GROUND-Z              COMP-1.
          05 GROUND-HEIGHT         COMP-1.
          05 GROUND-WALL           COMP-1.
       PROCEDURE DIVISION USING VERTEX PLACE SPOT FACING GROUND-AT.
       PLACE-THE-CORNER.
           COMPUTE COLUMN-NO = FUNCTION MOD(VERTEX-NO, ACROSS)
           COMPUTE ROW-NO = VERTEX-NO / ACROSS
      *    Across: from -1 to 1, then spread out towards the sides.
           COMPUTE GOING = (COLUMN-NO - (ACROSS - 1) / 2)
                         / ((ACROSS - 1) / 2)
           COMPUTE HERE-X = GOING * (60 + 840 * GOING * GOING
                          * FUNCTION ABS(GOING))
           COMPUTE HERE-Z = FIRST-ROW-Z + ROW-NO * ROW-LONG
           MOVE HERE-X TO RELIEF-X
           MOVE HERE-Z TO RELIEF-Z
           PERFORM RAISE-THE-GROUND
           MOVE RELIEF-HEIGHT TO HIGH
           MOVE WALL TO HERE-WALL
           COMPUTE RELIEF-X = HERE-X + STEP
           PERFORM RAISE-THE-GROUND
           MOVE RELIEF-HEIGHT TO HIGH-X
           MOVE HERE-X TO RELIEF-X
           COMPUTE RELIEF-Z = HERE-Z + STEP
           PERFORM RAISE-THE-GROUND
           MOVE RELIEF-HEIGHT TO HIGH-Z
      *    In cob3d's frame z comes toward the eye: so z is turned.
           COMPUTE SPOT-X = HERE-X - ORIGIN-X
           MOVE HIGH TO SPOT-Y
           COMPUTE SPOT-Z = ORIGIN-Z - HERE-Z
           COMPUTE FACING-X = HIGH - HIGH-X
           MOVE STEP TO FACING-Y
           COMPUTE FACING-Z = HIGH-Z - HIGH
           MOVE HERE-X TO GROUND-X
           MOVE HERE-Z TO GROUND-Z
           MOVE HIGH TO GROUND-HEIGHT
           MOVE HERE-WALL TO GROUND-WALL
           MOVE VIEW-COLUMN(1) TO COLUMN-1
           MOVE VIEW-COLUMN(2) TO COLUMN-2
           MOVE VIEW-COLUMN(3) TO COLUMN-3
           MOVE VIEW-COLUMN(4) TO COLUMN-4
           COMPUTE CLIP-X = M1-X * SPOT-X + M2-X * SPOT-Y
                          + M3-X * SPOT-Z + M4-X
           COMPUTE CLIP-Y = M1-Y * SPOT-X + M2-Y * SPOT-Y
                          + M3-Y * SPOT-Z + M4-Y
           COMPUTE CLIP-Z = M1-Z * SPOT-X + M2-Z * SPOT-Y
                          + M3-Z * SPOT-Z + M4-Z
           COMPUTE CLIP-W = M1-W * SPOT-X + M2-W * SPOT-Y
                          + M3-W * SPOT-Z + M4-W
           GOBACK.

       COPY RELIEF.
