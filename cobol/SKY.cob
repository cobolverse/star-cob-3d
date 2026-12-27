       IDENTIFICATION DIVISION.
       PROGRAM-ID. SKY.
      *----------------------------------------------------------------
      * The sky behind everything, one CALL for each pixel: the day's
      * colour overhead going down to the haze of the horizon, a sun
      * low ahead and cut in bands, as the posters of the eighties
      * drew it, a few clouds lying across it, and stars.
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
      * Change these while it plays.
       01 SUN-SIZE                 COMP-1 VALUE 0.11.
          88 SUN-SIZE-RANGE        VALUE 0 THRU 0.6.
       01 SUN-BANDS                COMP-1 VALUE 9.
          88 SUN-BANDS-RANGE       VALUE 0 THRU 30.
       01 STARS                    COMP-1 VALUE 0.006.
          88 STARS-RANGE           VALUE 0 THRU 0.05.
       01 CLOUDS                   COMP-1 VALUE 0.6.
          88 CLOUDS-RANGE          VALUE 0 THRU 1.
       LOCAL-STORAGE SECTION.
       01 ACROSS                   COMP-1.
       01 UPWARD                   COMP-1.
       01 RAY-X                    COMP-1.
       01 RAY-Y                    COMP-1.
       01 RAY-Z                    COMP-1.
       01 MAG                      COMP-1.
       01 HIGH                     COMP-1.
       01 TO-SUN                   COMP-1.
       01 DISC                     COMP-1.
       01 BAND                     COMP-1.
       01 HALO                     COMP-1.
       01 CELL-X                   COMP-1.
       01 CELL-Y                   COMP-1.
       01 LUCK                     COMP-1.
       01 STAR                     COMP-1.
       01 OFF-X                    COMP-1.
       01 OFF-Y                    COMP-1.
       01 LONG-WAY                 COMP-1.
       01 CLOUD                    COMP-1.
       01 SPIN                     COMP-1.
       01 C                        COMP-1.
       01 S                        COMP-1.
       01 PX                       COMP-1.
       01 PY                       COMP-1.
       LINKAGE SECTION.
       01 FRAME.
          05 SCREEN-W              COMP-1.
          05 SCREEN-H              COMP-1.
       COPY LOOK.
       COPY AIR.
      * The colour overhead and the sun: its colour and which way it
      * is, in cob3d's frame.
       01 HEAVENS.
          05 TOP-R                 COMP-1.
          05 TOP-G                 COMP-1.
          05 TOP-B                 COMP-1.
          05 SUN-R                 COMP-1.
          05 SUN-G                 COMP-1.
          05 SUN-B                 COMP-1.
          05 SUN-X                 COMP-1.
          05 SUN-Y                 COMP-1.
          05 SUN-Z                 COMP-1.
       01 PIXEL.
          05 PIXEL-X               COMP-1.
          05 PIXEL-Y               COMP-1.
       01 COLOR-OUT.
          05 OUT-R                 COMP-1.
          05 OUT-G                 COMP-1.
          05 OUT-B                 COMP-1.
       PROCEDURE DIVISION USING FRAME PIXEL COLOR-OUT.
       PAINT-THE-SKY.
      *    The way this pixel looks, out of the eye: the camera's roll
      *    turns the screen under it.
           COMPUTE PX = (PIXEL-X / SCREEN-W - 0.5) * VIEW-SPREAD
                      * VIEW-ASPECT
           COMPUTE PY = (PIXEL-Y / SCREEN-H - 0.5) * VIEW-SPREAD
           COMPUTE C = FUNCTION COS(VIEW-ROLL)
           COMPUTE S = FUNCTION SIN(VIEW-ROLL)
           COMPUTE ACROSS = PX * C + PY * S
           COMPUTE UPWARD = PY * C - PX * S
           COMPUTE RAY-X = AHEAD-X + SIDE-X * ACROSS + OVER-X * UPWARD
           COMPUTE RAY-Y = AHEAD-Y + SIDE-Y * ACROSS + OVER-Y * UPWARD
           COMPUTE RAY-Z = AHEAD-Z + SIDE-Z * ACROSS + OVER-Z * UPWARD
           COMPUTE MAG = FUNCTION SQRT(RAY-X ** 2 + RAY-Y ** 2
                                      + RAY-Z ** 2)
           COMPUTE RAY-X = RAY-X / MAG
           COMPUTE RAY-Y = RAY-Y / MAG
           COMPUTE RAY-Z = RAY-Z / MAG
           COMPUTE HIGH = FUNCTION MAX(0, RAY-Y + 0.02) ** 0.55
           COMPUTE HIGH = FUNCTION MIN(1, HIGH * 1.4)
           COMPUTE OUT-R = FOG-R + (TOP-R - FOG-R) * HIGH
           COMPUTE OUT-G = FOG-G + (TOP-G - FOG-G) * HIGH
           COMPUTE OUT-B = FOG-B + (TOP-B - FOG-B) * HIGH
           PERFORM PUT-UP-THE-SUN
           PERFORM LAY-THE-CLOUDS
           IF RAY-Y > 0.08
               PERFORM PUT-IN-A-STAR
           END-IF
      *    Below the horizon, where the ground ends, the haze again.
           IF RAY-Y < 0
               COMPUTE HIGH = FUNCTION MIN(1, 0 - RAY-Y * 12)
               COMPUTE OUT-R = OUT-R + (FOG-R * 0.6 - OUT-R) * HIGH
               COMPUTE OUT-G = OUT-G + (FOG-G * 0.6 - OUT-G) * HIGH
               COMPUTE OUT-B = OUT-B + (FOG-B * 0.6 - OUT-B) * HIGH
           END-IF
           GOBACK.

      * A disc, bright enough to glow, cut across by bands that widen
      * towards its foot; and a halo round it, in the haze.
       PUT-UP-THE-SUN.
           COMPUTE TO-SUN = RAY-X * SUN-X + RAY-Y * SUN-Y
                          + RAY-Z * SUN-Z
           COMPUTE TO-SUN = FUNCTION SQRT(FUNCTION MAX(0, 2 - 2
                          * TO-SUN))
           COMPUTE HALO = FUNCTION EXP(0 - TO-SUN * 6) * 0.9
                        + FUNCTION EXP(0 - TO-SUN * 22) * 1.4
           COMPUTE OUT-R = OUT-R + SUN-R * HALO * 0.3
           COMPUTE OUT-G = OUT-G + SUN-G * HALO * 0.3
           COMPUTE OUT-B = OUT-B + SUN-B * HALO * 0.3
           IF TO-SUN < SUN-SIZE
               MOVE 1 TO DISC
               COMPUTE BAND = (RAY-Y - SUN-Y + SUN-SIZE)
                            / (SUN-SIZE * 2)
               IF BAND < 0.55 AND SUN-BANDS > 0
                   COMPUTE BAND = BAND * SUN-BANDS
                   COMPUTE BAND = BAND - FUNCTION INTEGER(BAND)
                   IF BAND < 0.55 - (RAY-Y - SUN-Y + SUN-SIZE)
                                    / (SUN-SIZE * 2)
                       MOVE 0 TO DISC
                   END-IF
               END-IF
               COMPUTE DISC = DISC * FUNCTION MIN(1, (SUN-SIZE
                            - TO-SUN) * 300)
               COMPUTE OUT-R = OUT-R + SUN-R * DISC * 2.6
               COMPUTE OUT-G = OUT-G + SUN-G * DISC * 1.9
               COMPUTE OUT-B = OUT-B + SUN-B * DISC * 1.5
           END-IF.

      * Long thin clouds near the horizon, lit from behind by the sun.
       LAY-THE-CLOUDS.
           IF RAY-Y > 0.005 AND RAY-Y < 0.3 AND CLOUDS > 0
               COMPUTE LONG-WAY = FUNCTION ATAN(RAY-X
                                / FUNCTION MAX(0.05, 0 - RAY-Z))
               COMPUTE CLOUD = FUNCTION SIN(LONG-WAY * 7 + 1.3)
                    * FUNCTION SIN(LONG-WAY * 13 + 0.4)
                    + FUNCTION SIN(RAY-Y * 90 + LONG-WAY * 3)
               COMPUTE CLOUD = FUNCTION MAX(0, CLOUD - 0.6)
                    * FUNCTION MIN(1, (0.3 - RAY-Y) * 8)
                    * FUNCTION MIN(1, RAY-Y * 40) * CLOUDS
               COMPUTE OUT-R = OUT-R + (FOG-R * 0.5 + SUN-R * HALO
                             - OUT-R) * CLOUD * 0.6
               COMPUTE OUT-G = OUT-G + (FOG-G * 0.5 + SUN-G * HALO
                             - OUT-G) * CLOUD * 0.6
               COMPUTE OUT-B = OUT-B + (FOG-B * 0.5 + SUN-B * HALO
                             - OUT-B) * CLOUD * 0.6
           END-IF.

      * The sky is cut into cells, and a few cells have a star.
       PUT-IN-A-STAR.
           COMPUTE OFF-X = RAY-X / (1.3 + RAY-Y) * 300
           COMPUTE OFF-Y = RAY-Z / (1.3 + RAY-Y) * 300
           COMPUTE CELL-X = FUNCTION INTEGER(OFF-X)
           COMPUTE CELL-Y = FUNCTION INTEGER(OFF-Y)
           COMPUTE LUCK = FUNCTION SIN(FUNCTION MOD(CELL-X, 997)
                          * 12.9898 + CELL-Y * 78.233) * 43758.5453
           COMPUTE LUCK = LUCK - FUNCTION INTEGER(LUCK)
           IF LUCK < STARS
               COMPUTE OFF-X = OFF-X - CELL-X - 0.5
               COMPUTE OFF-Y = OFF-Y - CELL-Y - 0.5
               COMPUTE STAR = FUNCTION MAX(0, 1 - (OFF-X * OFF-X
                            + OFF-Y * OFF-Y) * 6)
                   * (0.6 + 0.4 * FUNCTION SIN(CLOCK * 2.3
                                               + LUCK * 6000))
                   * FUNCTION MIN(1, (RAY-Y - 0.08) * 4)
                   * (1 - HIGH * 0.2)
               COMPUTE OUT-R = OUT-R + STAR * 1.4
               COMPUTE OUT-G = OUT-G + STAR * 1.45
               COMPUTE OUT-B = OUT-B + STAR * 1.6
           END-IF.
