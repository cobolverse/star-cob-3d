       IDENTIFICATION DIVISION.
       PROGRAM-ID. VALLEY.
      *----------------------------------------------------------------
      * Paints the ground. The floor of the valley is one long punched
      * card: each column, every COLUMN-LONG units, is a letter of the
      * commits you fly over, in the twelve rows of an IBM card, and a
      * punched hole lets the light through from below. A column of a
      * commit whose CI failed shines red. On the mountains the day's
      * light runs along the contours.
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
      * Change these while it plays.
       01 EXPOSURE                 COMP-1 VALUE 1.0.
          88 EXPOSURE-RANGE        VALUE 0.2 THRU 4.
       01 HOLE-LIGHT               COMP-1 VALUE 2.4.
          88 HOLE-LIGHT-RANGE      VALUE 0 THRU 10.
       01 CONTOUR-LIGHT            COMP-1 VALUE 1.1.
          88 CONTOUR-LIGHT-RANGE   VALUE 0 THRU 6.
       01 CONTOUR-EVERY            COMP-1 VALUE 9.
          88 CONTOUR-EVERY-RANGE   VALUE 2 THRU 40.
       01 CARD-HALF                COMP-1 VALUE 42.
      * The card's stock: darker than paper, for flying over at night.
       01 STOCK-R                  COMP-1 VALUE 0.20.
       01 STOCK-G                  COMP-1 VALUE 0.18.
       01 STOCK-B                  COMP-1 VALUE 0.16.
       LOCAL-STORAGE SECTION.
       COPY SHADING.
       01 COLUMN-AT                PIC S9(9) COMP-5.
       01 ROW-AT                   PIC S9(9) COMP-5.
       01 TABLE-ROW                PIC S9(9) COMP-5.
       01 TABLE-COLUMN             PIC S9(9) COMP-5.
       01 ALONG                    COMP-1.
       01 ACROSS                   COMP-1.
       01 HOLES                    COMP-1.
       01 HUE                      COMP-1.
       01 PUNCHED                  COMP-1.
       01 INSIDE                   COMP-1.
       01 EDGE                     COMP-1.
       01 LINE-ON                  COMP-1.
       01 CONTOUR                  COMP-1.
       01 FAR-AWAY                 COMP-1.
       01 HAZE                     COMP-1.
       01 SHADOW                   COMP-1.
       01 DX                       COMP-1.
       01 DZ                       COMP-1.
       01 LIGHT-R                  COMP-1.
       01 LIGHT-G                  COMP-1.
       01 LIGHT-B                  COMP-1.
       LINKAGE SECTION.
       COPY PUNCHED.
       COPY SURFACE.
       COPY LIGHTS.
       COPY AIR.
       01 GROUND-AT.
          05 GROUND-X              COMP-1.
          05 GROUND-Z              COMP-1.
          05 GROUND-HEIGHT         COMP-1.
          05 GROUND-WALL           COMP-1.
      * Where COB-1 is over the ground, for its shadow.
       01 SHADOW-AT.
          05 SHIP-X                COMP-1.
          05 SHIP-Z                COMP-1.
          05 SHIP-HIGH             COMP-1.
          05 SHIP-THERE            COMP-1.
       01 COLOR-OUT.
          05 OUT-R                 COMP-1.
          05 OUT-G                 COMP-1.
          05 OUT-B                 COMP-1.
       PROCEDURE DIVISION USING SPOT FACING GROUND-AT COLOR-OUT.
       MAIN-LINE.
           COMPUTE MAG = FUNCTION SQRT(FACING-X ** 2 + FACING-Y ** 2
                                      + FACING-Z ** 2) + 0.000001
           COMPUTE SN-X = FACING-X / MAG
           COMPUTE SN-Y = FACING-Y / MAG
           COMPUTE SN-Z = FACING-Z / MAG
           MOVE 0 TO GLOW-R GLOW-G GLOW-B
           MOVE 1 TO OCCLUSION
           MOVE 0 TO METALNESS
           IF FUNCTION ABS(GROUND-X) < CARD-HALF
               PERFORM READ-THE-CARD
           ELSE
               PERFORM CLIMB-THE-MOUNTAIN
           END-IF
           PERFORM CAST-THE-SHADOW
           PERFORM LIGHT-THE-SURFACE
           PERFORM FADE-INTO-THE-AIR
           MOVE SHADE-R TO OUT-R
           MOVE SHADE-G TO OUT-G
           MOVE SHADE-B TO OUT-B
           GOBACK.

      * Which column of the card this is, and which of its rows; a
      * hole is a rectangle in the middle of a cell, as on a card.
       READ-THE-CARD.
           MOVE STOCK-R TO ALBEDO-R
           MOVE STOCK-G TO ALBEDO-G
           MOVE STOCK-B TO ALBEDO-B
           MOVE 0.55 TO ROUGHNESS
           COMPUTE ALONG = GROUND-Z / COLUMN-LONG
           COMPUTE COLUMN-AT = FUNCTION INTEGER(ALONG)
           COMPUTE ALONG = ALONG - COLUMN-AT
           COMPUTE ACROSS = (GROUND-X + CARD-HALF) / (CARD-HALF * 2)
                          * 12
           COMPUTE ROW-AT = FUNCTION INTEGER(ACROSS)
           COMPUTE ACROSS = ACROSS - ROW-AT
           MOVE 0 TO HOLES HUE
           IF COLUMN-AT >= 0 AND COLUMN-AT < CARD-COLUMNS
               COMPUTE TABLE-ROW = COLUMN-AT / 1024 + 1
               COMPUTE TABLE-COLUMN = FUNCTION MOD(COLUMN-AT, 1024)
                                    + 1
               MOVE PUNCH-HOLES(TABLE-ROW, TABLE-COLUMN) TO HOLES
               MOVE PUNCH-HUE(TABLE-ROW, TABLE-COLUMN) TO HUE
           END-IF
      *    Row 12 is nearest the left edge, then 11, 0, 1 ... 9.
           COMPUTE PUNCHED = FUNCTION MOD(FUNCTION INTEGER(HOLES
                           / 2 ** ROW-AT), 2)
           COMPUTE INSIDE = FUNCTION MAX(FUNCTION ABS(ALONG - 0.5)
                          / 0.36, FUNCTION ABS(ACROSS - 0.5) / 0.22)
      *    The printed lines between the rows, faint.
           COMPUTE LINE-ON = FUNCTION MIN(ACROSS, 1 - ACROSS)
           IF LINE-ON < 0.012
               COMPUTE ALBEDO-R = ALBEDO-R * 0.7
               COMPUTE ALBEDO-G = ALBEDO-G * 0.7
               COMPUTE ALBEDO-B = ALBEDO-B * 0.7
           END-IF
           IF PUNCHED > 0 AND INSIDE < 1
               IF HUE > 0.5
                   MOVE 1.0 TO LIGHT-R
                   MOVE 0.12 TO LIGHT-G
                   MOVE 0.08 TO LIGHT-B
               ELSE
                   MOVE GRID-R TO LIGHT-R
                   MOVE GRID-G TO LIGHT-G
                   MOVE GRID-B TO LIGHT-B
               END-IF
               COMPUTE EDGE = 1 - INSIDE
               COMPUTE EDGE = FUNCTION MIN(1, EDGE * 6)
               MOVE 0.02 TO ALBEDO-R ALBEDO-G ALBEDO-B
               COMPUTE GLOW-R = LIGHT-R * HOLE-LIGHT * EDGE
               COMPUTE GLOW-G = LIGHT-G * HOLE-LIGHT * EDGE
               COMPUTE GLOW-B = LIGHT-B * HOLE-LIGHT * EDGE
           ELSE
               IF PUNCHED > 0 AND INSIDE < 1.25
                   COMPUTE OCCLUSION = 0.4 + (INSIDE - 1) * 2.4
               END-IF
           END-IF.

      * Bare rock, dark, with the contour lines lit.
       CLIMB-THE-MOUNTAIN.
           COMPUTE ALBEDO-R = 0.05 + GROUND-R * 0.5
           COMPUTE ALBEDO-G = 0.05 + GROUND-G * 0.5
           COMPUTE ALBEDO-B = 0.06 + GROUND-B * 0.5
           MOVE 0.85 TO ROUGHNESS
           COMPUTE CONTOUR = (GROUND-HEIGHT + 3) / CONTOUR-EVERY
           COMPUTE CONTOUR = CONTOUR - FUNCTION INTEGER(CONTOUR)
           COMPUTE CONTOUR = FUNCTION MIN(CONTOUR, 1 - CONTOUR)
           COMPUTE CONTOUR = FUNCTION MAX(0, 1 - CONTOUR * 18)
                           * FUNCTION MIN(1, GROUND-WALL * 5)
           COMPUTE GLOW-R = GRID-R * CONTOUR * CONTOUR-LIGHT
           COMPUTE GLOW-G = GRID-G * CONTOUR * CONTOUR-LIGHT
           COMPUTE GLOW-B = GRID-B * CONTOUR * CONTOUR-LIGHT.

      * COB-1's shadow: soft, smaller and darker the lower it flies.
       CAST-THE-SHADOW.
           IF SHIP-THERE > 0
               COMPUTE DX = GROUND-X - SHIP-X
               COMPUTE DZ = GROUND-Z - SHIP-Z
               COMPUTE SHADOW = FUNCTION EXP(0 - (DX * DX * 0.25
                      + DZ * DZ * 0.5) / (1 + SHIP-HIGH * 0.12))
                      * 0.7 / (1 + SHIP-HIGH * 0.05)
               COMPUTE OCCLUSION = OCCLUSION * (1 - SHADOW)
               COMPUTE ALBEDO-R = ALBEDO-R * (1 - SHADOW)
               COMPUTE ALBEDO-G = ALBEDO-G * (1 - SHADOW)
               COMPUTE ALBEDO-B = ALBEDO-B * (1 - SHADOW)
           END-IF.

       FADE-INTO-THE-AIR.
           COMPUTE FAR-AWAY = FUNCTION SQRT((EYE-X - SPOT-X) ** 2
                 + (EYE-Y - SPOT-Y) ** 2 + (EYE-Z - SPOT-Z) ** 2)
           COMPUTE HAZE = 1 - FUNCTION EXP(0 - (FAR-AWAY / FOG-REACH)
                        ** 2)
           COMPUTE SHADE-R = SHADE-R + (FOG-R - SHADE-R) * HAZE
           COMPUTE SHADE-G = SHADE-G + (FOG-G - SHADE-G) * HAZE
           COMPUTE SHADE-B = SHADE-B + (FOG-B - SHADE-B) * HAZE.

       COPY LIGHTING REPLACING ==PERFORM DEVELOP-THE-FILM== BY
                               ==CONTINUE==.
