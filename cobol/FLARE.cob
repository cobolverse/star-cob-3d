       IDENTIFICATION DIVISION.
       PROGRAM-ID. FLARE.
      *----------------------------------------------------------------
      * The light of one glow, for each pixel of its square: added to
      * what is behind it. A kind says what shape the light takes.
      *   1 a soft spark          2 a shot, a line of light
      *   3 a shock ring          4 a star's twinkle, a cross
      *   5 a ball of plasma      6 engine fire, a long flame
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
       01 BRIGHTNESS               COMP-1 VALUE 1.
          88 BRIGHTNESS-RANGE      VALUE 0 THRU 4.
       LOCAL-STORAGE SECTION.
       01 KIND-NO                  PIC S9(4) COMP-5.
       01 FAR-OUT                  COMP-1.
       01 LIGHT                    COMP-1.
       01 CORE                     COMP-1.
       01 ALONG                    COMP-1.
       01 WHITE                    COMP-1.
       LINKAGE SECTION.
       COPY SPARKLE.
       01 COLOR-OUT.
          05 OUT-R                 COMP-1.
          05 OUT-G                 COMP-1.
          05 OUT-B                 COMP-1.
          05 OUT-A                 COMP-1.
       PROCEDURE DIVISION USING QUAD INK MANNER COLOR-OUT.
       MAIN-LINE.
           COMPUTE KIND-NO = MANNER-KIND + 0.5
           COMPUTE FAR-OUT = QUAD-U * QUAD-U + QUAD-V * QUAD-V
           MOVE 0 TO WHITE
           EVALUATE KIND-NO
               WHEN 2 PERFORM A-SHOT
               WHEN 3 PERFORM A-RING
               WHEN 4 PERFORM A-TWINKLE
               WHEN 5 PERFORM A-BALL
               WHEN 6 PERFORM A-FLAME
               WHEN OTHER PERFORM A-SPARK
           END-EVALUATE
           COMPUTE LIGHT = LIGHT * INK-POWER * BRIGHTNESS
           COMPUTE OUT-R = (INK-R + (1 - INK-R) * WHITE) * LIGHT
           COMPUTE OUT-G = (INK-G + (1 - INK-G) * WHITE) * LIGHT
           COMPUTE OUT-B = (INK-B + (1 - INK-B) * WHITE) * LIGHT
           MOVE 1 TO OUT-A
           GOBACK.

       A-SPARK.
           COMPUTE LIGHT = FUNCTION MAX(0, 1 - FAR-OUT)
           COMPUTE LIGHT = LIGHT * LIGHT * (1 - MANNER-LIFE * 0.5)
           COMPUTE WHITE = FUNCTION MAX(0, 1 - FAR-OUT * 5)
                         * (1 - MANNER-LIFE).

      * Bright along its middle, white at its heart, fading at its tail.
       A-SHOT.
           COMPUTE ALONG = 1 - QUAD-U * QUAD-U
           COMPUTE CORE = FUNCTION EXP(0 - QUAD-V * QUAD-V * 7)
           COMPUTE LIGHT = CORE * ALONG * (0.3 + 0.7 * (QUAD-U + 1)
                         / 2)
           COMPUTE WHITE = FUNCTION EXP(0 - QUAD-V * QUAD-V * 30)
                         * ALONG.

      * A ring that grows as the glow ages, and thins as it goes.
       A-RING.
           COMPUTE FAR-OUT = FUNCTION SQRT(FAR-OUT)
           COMPUTE ALONG = FAR-OUT - (0.25 + MANNER-LIFE * 0.7)
           COMPUTE LIGHT = FUNCTION EXP(0 - ALONG * ALONG * 140)
                         * (1 - MANNER-LIFE) ** 1.5
           MOVE 0.3 TO WHITE.

       A-TWINKLE.
           COMPUTE LIGHT = FUNCTION EXP(0 - FUNCTION ABS(QUAD-U) * 9
                         - QUAD-V * QUAD-V * 140)
                         + FUNCTION EXP(0 - FUNCTION ABS(QUAD-V) * 9
                         - QUAD-U * QUAD-U * 140)
                         + FUNCTION MAX(0, 1 - FAR-OUT * 3) ** 2
           COMPUTE WHITE = FUNCTION MAX(0, 1 - FAR-OUT * 8).

       A-BALL.
           COMPUTE LIGHT = FUNCTION EXP(0 - FAR-OUT * 6) * 0.7
                         + FUNCTION MAX(0, 1 - FAR-OUT * 5) ** 2 * 1.6
           COMPUTE WHITE = FUNCTION MAX(0, 1 - FAR-OUT * 14) * 0.7.

      * Engine fire: hottest at the nozzle (u = -1), blue then gone.
       A-FLAME.
           COMPUTE ALONG = (QUAD-U + 1) / 2
           COMPUTE CORE = FUNCTION EXP(0 - QUAD-V * QUAD-V * 6
                        * (1 + ALONG * 3))
           COMPUTE LIGHT = CORE * (1 - ALONG) ** 1.6
           COMPUTE WHITE = CORE * FUNCTION MAX(0, 0.4 - ALONG) * 2.
