       IDENTIFICATION DIVISION.
       PROGRAM-ID. BUBBLE.
      *----------------------------------------------------------------
      * A shield: a ball of light round ORIGIN while BOSS-SHIELD holds,
      * and round COB-1 for a moment when a shot hits it. It is light
      * added to what is behind: strongest at its edge, where the eye
      * looks through most of it, in cells like a honeycomb, and a
      * ripple runs out from where the last shot hit.
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 SHIELD-LIGHT             COMP-1 VALUE 1.6.
          88 SHIELD-LIGHT-RANGE    VALUE 0 THRU 6.
       01 HONEYCOMB                    COMP-1 VALUE 9.
          88 HONEYCOMB-RANGE           VALUE 2 THRU 30.
       LOCAL-STORAGE SECTION.
       01 TO-EYE-X                 COMP-1.
       01 TO-EYE-Y                 COMP-1.
       01 TO-EYE-Z                 COMP-1.
       01 MAG                      COMP-1.
       01 EDGE                     COMP-1.
       01 A                        COMP-1.
       01 B                        COMP-1.
       01 CELL                     COMP-1.
       01 RIPPLE                   COMP-1.
       01 AWAY                     COMP-1.
       01 LIGHT                    COMP-1.
       01 DRIFT                    COMP-1.
       LINKAGE SECTION.
       COPY SURFACE.
       COPY HANDED.
       COPY LIGHTS.
      * Where on the ball the last shot hit, and how long ago.
       01 HIT.
          05 HIT-X                 COMP-1.
          05 HIT-Y                 COMP-1.
          05 HIT-Z                 COMP-1.
          05 HIT-AGE               COMP-1.
       01 COLOR-OUT.
          05 OUT-R                 COMP-1.
          05 OUT-G                 COMP-1.
          05 OUT-B                 COMP-1.
          05 OUT-A                 COMP-1.
       PROCEDURE DIVISION USING SPOT FACING KIT TINT ON-SHAPE
                                COLOR-OUT.
       MAIN-LINE.
           COMPUTE TO-EYE-X = EYE-X - SPOT-X
           COMPUTE TO-EYE-Y = EYE-Y - SPOT-Y
           COMPUTE TO-EYE-Z = EYE-Z - SPOT-Z
           COMPUTE MAG = FUNCTION SQRT(TO-EYE-X ** 2 + TO-EYE-Y ** 2
                       + TO-EYE-Z ** 2) * FUNCTION SQRT(FACING-X ** 2
                       + FACING-Y ** 2 + FACING-Z ** 2) + 0.00001
           COMPUTE EDGE = 1 - FUNCTION ABS(TO-EYE-X * FACING-X
                        + TO-EYE-Y * FACING-Y + TO-EYE-Z * FACING-Z)
                        / MAG
           COMPUTE EDGE = EDGE ** 2.5
      *    The honeycomb: three sets of bands, crossed.
           COMPUTE DRIFT = ON-AGE * 0.15
           COMPUTE A = (ON-X * 0.866 + ON-Y * 0.5) * HONEYCOMB + DRIFT
           COMPUTE B = (ON-X * -0.866 + ON-Y * 0.5) * HONEYCOMB - DRIFT
           COMPUTE CELL = ON-Y * HONEYCOMB + ON-Z * 3
           COMPUTE A = FUNCTION ABS(A - FUNCTION INTEGER(A) - 0.5)
           COMPUTE B = FUNCTION ABS(B - FUNCTION INTEGER(B) - 0.5)
           COMPUTE CELL = FUNCTION ABS(CELL - FUNCTION INTEGER(CELL)
                        - 0.5)
           COMPUTE CELL = FUNCTION MAX(A, FUNCTION MAX(B, CELL))
           COMPUTE CELL = FUNCTION MAX(0, CELL - 0.42) * 12
      *    The ripple from the last hit.
           COMPUTE AWAY = FUNCTION SQRT((ON-X - HIT-X) ** 2
                        + (ON-Y - HIT-Y) ** 2 + (ON-Z - HIT-Z) ** 2)
           COMPUTE RIPPLE = FUNCTION EXP(0 - (AWAY - HIT-AGE * 2.2)
                          ** 2 * 40) * FUNCTION MAX(0, 1 - HIT-AGE)
                          * 3
           COMPUTE LIGHT = (0.02 + EDGE * 0.8 + CELL * (0.05 + EDGE
                         * 0.6) + RIPPLE * (0.4 + CELL)) * KIT-GLOW
                         * SHIELD-LIGHT
           COMPUTE OUT-R = TINT-R * LIGHT + RIPPLE * KIT-GLOW * 0.3
           COMPUTE OUT-G = TINT-G * LIGHT + RIPPLE * KIT-GLOW * 0.3
           COMPUTE OUT-B = TINT-B * LIGHT + RIPPLE * KIT-GLOW * 0.3
           MOVE 1 TO OUT-A
           GOBACK.
