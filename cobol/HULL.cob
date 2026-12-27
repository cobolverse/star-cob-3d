       IDENTIFICATION DIVISION.
       PROGRAM-ID. HULL.
      *----------------------------------------------------------------
      * Paints every ship: one CALL for each pixel of it. The paint
      * number from the model says what the surface is made of, and
      * cob3d's LIGHTING lights it, physically, by the sun and the
      * lights SCENE placed. The film is left to FINISH, after the
      * glow, so a lit thing here can be far brighter than white.
      *
      * The lines between panels, and the light an edge catches, are
      * worked out from where the pixel is on its shape.
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
      * Change these while it plays.
       01 EXPOSURE                 COMP-1 VALUE 1.0.
          88 EXPOSURE-RANGE        VALUE 0.2 THRU 4.
       01 LIGHT-POWER              COMP-1 VALUE 1.8.
          88 LIGHT-POWER-RANGE     VALUE 0 THRU 12.
       01 PANEL-LINES              COMP-1 VALUE 1.
          88 PANEL-LINES-RANGE     VALUE 0 THRU 1.
       01 EDGE-SHINE               COMP-1 VALUE 0.6.
          88 EDGE-SHINE-RANGE      VALUE 0 THRU 2.
       01 RIM-LIGHT                COMP-1 VALUE 0.5.
          88 RIM-LIGHT-RANGE       VALUE 0 THRU 2.
      * What each paint is made of: colour, metal and roughness.
       01 GUNMETAL-R               COMP-1 VALUE 0.055.
       01 GUNMETAL-G               COMP-1 VALUE 0.06.
       01 GUNMETAL-B               COMP-1 VALUE 0.075.
       01 CARD-R                   COMP-1 VALUE 0.80.
       01 CARD-G                   COMP-1 VALUE 0.74.
       01 CARD-B                   COMP-1 VALUE 0.60.
       LOCAL-STORAGE SECTION.
       COPY SHADING.
       01 PAINT-NO                 PIC S9(4) COMP-5.
       01 NEAREST-EDGE             COMP-1.
       01 LINE-ACROSS              COMP-1.
       01 CELL                     COMP-1.
       01 FAR-AWAY                 COMP-1.
       01 HAZE                     COMP-1.
       01 RIM                      COMP-1.
       01 PULSE                    COMP-1.
       01 LIGHT-UP                 COMP-1.
       01 TO-EYE-X                 COMP-1.
       01 TO-EYE-Y                 COMP-1.
       01 TO-EYE-Z                 COMP-1.
       LINKAGE SECTION.
       COPY SURFACE.
       COPY HANDED.
       COPY LIGHTS.
       COPY AIR.
       01 COLOR-OUT.
          05 OUT-R                 COMP-1.
          05 OUT-G                 COMP-1.
          05 OUT-B                 COMP-1.
       PROCEDURE DIVISION USING SPOT FACING KIT TINT ON-SHAPE
                                SHAPE-FACING CORNERS-OFF COLOR-OUT.
       MAIN-LINE.
           COMPUTE MAG = FUNCTION SQRT(FACING-X ** 2 + FACING-Y ** 2
                                      + FACING-Z ** 2) + 0.000001
           COMPUTE SN-X = FACING-X / MAG
           COMPUTE SN-Y = FACING-Y / MAG
           COMPUTE SN-Z = FACING-Z / MAG
           COMPUTE PAINT-NO = KIT-PAINT + 0.5
           MOVE 0 TO GLOW-R GLOW-G GLOW-B
           COMPUTE OCCLUSION = KIT-SHADE * (0.8 + 0.2 * SN-Y)
           COMPUTE PULSE = 0.75 + 0.25 * FUNCTION SIN(CLOCK * 5
                         + TINT-OWN * 7)
           COMPUTE LIGHT-UP = LIGHT-POWER * (1 + KIT-GLOW)
           EVALUATE PAINT-NO
               WHEN 1 PERFORM OWN-PAINT
               WHEN 2 PERFORM GUNMETAL
               WHEN 3 PERFORM GLASS
               WHEN 4 PERFORM OWN-LIGHT
               WHEN 5 PERFORM BARE-METAL
               WHEN 6 PERFORM WHITE-HOT
               WHEN 7 PERFORM WARNING-LIGHT
               WHEN 8 PERFORM CARD-STOCK
               WHEN OTHER PERFORM ROCK
           END-EVALUATE
           IF PAINT-NO NOT = 4 AND PAINT-NO NOT = 6
              AND PAINT-NO NOT = 7
               PERFORM CATCH-THE-EDGES
           END-IF
           IF PANEL-LINES > 0 AND (PAINT-NO = 1 OR PAINT-NO = 2
              OR PAINT-NO = 8)
               PERFORM CUT-THE-PANELS
           END-IF
      *    A hit flashes the whole ship white for a moment.
           COMPUTE GLOW-R = GLOW-R + KIT-FLASH * 3
           COMPUTE GLOW-G = GLOW-G + KIT-FLASH * 3
           COMPUTE GLOW-B = GLOW-B + KIT-FLASH * 3
           PERFORM LIGHT-THE-SURFACE
           PERFORM LIGHT-THE-RIM
           PERFORM FADE-INTO-THE-AIR
           MOVE SHADE-R TO OUT-R
           MOVE SHADE-G TO OUT-G
           MOVE SHADE-B TO OUT-B
           GOBACK.

      * Glossy paint in the actor's own colour, like a car's.
       OWN-PAINT.
           COMPUTE ALBEDO-R = TINT-R * 0.78
           COMPUTE ALBEDO-G = TINT-G * 0.78
           COMPUTE ALBEDO-B = TINT-B * 0.78
           MOVE 0.25 TO METALNESS
           MOVE 0.34 TO ROUGHNESS.

       GUNMETAL.
           MOVE GUNMETAL-R TO ALBEDO-R
           MOVE GUNMETAL-G TO ALBEDO-G
           MOVE GUNMETAL-B TO ALBEDO-B
           MOVE 0.85 TO METALNESS
           MOVE 0.42 TO ROUGHNESS.

      * A canopy: nearly black, very smooth, a little of the colour
      * of the instruments behind it.
       GLASS.
           MOVE 0.02 TO ALBEDO-R
           MOVE 0.025 TO ALBEDO-G
           MOVE 0.04 TO ALBEDO-B
           MOVE 0 TO METALNESS
           MOVE 0.06 TO ROUGHNESS
           COMPUTE GLOW-R = TINT-R * 0.06
           COMPUTE GLOW-G = TINT-G * 0.10
           COMPUTE GLOW-B = TINT-B * 0.14.

       OWN-LIGHT.
           COMPUTE ALBEDO-R = TINT-R * 0.3
           COMPUTE ALBEDO-G = TINT-G * 0.3
           COMPUTE ALBEDO-B = TINT-B * 0.3
           MOVE 0 TO METALNESS
           MOVE 0.3 TO ROUGHNESS
           COMPUTE GLOW-R = TINT-R * LIGHT-UP * PULSE
           COMPUTE GLOW-G = TINT-G * LIGHT-UP * PULSE
           COMPUTE GLOW-B = TINT-B * LIGHT-UP * PULSE.

       BARE-METAL.
           MOVE 0.62 TO ALBEDO-R
           MOVE 0.64 TO ALBEDO-G
           MOVE 0.68 TO ALBEDO-B
           MOVE 1 TO METALNESS
           MOVE 0.26 TO ROUGHNESS.

      * An engine's throat, blue-white, brighter when it boosts (the
      * actor's glow is how hard it burns).
       WHITE-HOT.
           MOVE 0.9 TO ALBEDO-R ALBEDO-G ALBEDO-B
           MOVE 0 TO METALNESS
           MOVE 0.5 TO ROUGHNESS
           COMPUTE GLOW-R = 0.55 * LIGHT-UP * PULSE
           COMPUTE GLOW-G = 0.78 * LIGHT-UP * PULSE
           COMPUTE GLOW-B = 1.00 * LIGHT-UP * PULSE.

       WARNING-LIGHT.
           MOVE 0.3 TO ALBEDO-R
           MOVE 0.03 TO ALBEDO-G
           MOVE 0.02 TO ALBEDO-B
           MOVE 0 TO METALNESS
           MOVE 0.4 TO ROUGHNESS
           COMPUTE GLOW-R = 1.0 * LIGHT-UP * PULSE
           COMPUTE GLOW-G = 0.12 * LIGHT-UP * PULSE
           COMPUTE GLOW-B = 0.06 * LIGHT-UP * PULSE.

      * The colour of a punch card: COB-1 is painted in it.
       CARD-STOCK.
           MOVE CARD-R TO ALBEDO-R
           MOVE CARD-G TO ALBEDO-G
           MOVE CARD-B TO ALBEDO-B
           MOVE 0.05 TO METALNESS
           MOVE 0.46 TO ROUGHNESS.

      * Rock: rough and dark, with a little of the actor's colour.
       ROCK.
           COMPUTE ALBEDO-R = 0.11 + TINT-R * 0.06
           COMPUTE ALBEDO-G = 0.10 + TINT-G * 0.06
           COMPUTE ALBEDO-B = 0.10 + TINT-B * 0.06
           MOVE 0 TO METALNESS
           MOVE 0.9 TO ROUGHNESS.

      * Near an edge of its face a surface catches more light, as a
      * real edge is never sharp: lighter, and smoother.
       CATCH-THE-EDGES.
           COMPUTE NEAREST-EDGE = FUNCTION MIN(OFF-A,
                                  FUNCTION MIN(OFF-B, OFF-C))
           IF NEAREST-EDGE < 0.06
               COMPUTE LINE-ACROSS = (1 - NEAREST-EDGE / 0.06)
                                   * EDGE-SHINE
               COMPUTE ALBEDO-R = ALBEDO-R * (1 + LINE-ACROSS * 0.5)
               COMPUTE ALBEDO-G = ALBEDO-G * (1 + LINE-ACROSS * 0.5)
               COMPUTE ALBEDO-B = ALBEDO-B * (1 + LINE-ACROSS * 0.5)
               COMPUTE ROUGHNESS = ROUGHNESS
                                 * (1 - LINE-ACROSS * 0.45)
           END-IF.

      * Panel lines: a grid on the shape itself, across the two ways
      * the face lies along, every 0.7 units.
       CUT-THE-PANELS.
           MOVE 1 TO LINE-ACROSS
           IF FUNCTION ABS(SF-X) < 0.8
               COMPUTE CELL = ON-X / 0.7 + 0.25
               COMPUTE CELL = CELL - FUNCTION INTEGER(CELL)
               IF CELL < 0.035
                   MOVE 0.45 TO LINE-ACROSS
               END-IF
           END-IF
           IF FUNCTION ABS(SF-Z) < 0.8
               COMPUTE CELL = ON-Z / 0.9 + 0.5
               COMPUTE CELL = CELL - FUNCTION INTEGER(CELL)
               IF CELL < 0.03
                   MOVE 0.45 TO LINE-ACROSS
               END-IF
           END-IF
           COMPUTE ALBEDO-R = ALBEDO-R * LINE-ACROSS
           COMPUTE ALBEDO-G = ALBEDO-G * LINE-ACROSS
           COMPUTE ALBEDO-B = ALBEDO-B * LINE-ACROSS
           IF LINE-ACROSS < 1
               MOVE 0.7 TO ROUGHNESS
               COMPUTE OCCLUSION = OCCLUSION * 0.6
           END-IF.

      * The edge of a ship, seen side on, lit in the colour of the day.
       LIGHT-THE-RIM.
           COMPUTE TO-EYE-X = EYE-X - SPOT-X
           COMPUTE TO-EYE-Y = EYE-Y - SPOT-Y
           COMPUTE TO-EYE-Z = EYE-Z - SPOT-Z
           COMPUTE FAR-AWAY = FUNCTION SQRT(TO-EYE-X ** 2
                            + TO-EYE-Y ** 2 + TO-EYE-Z ** 2) + 0.0001
           COMPUTE RIM = 1 - FUNCTION MAX(0, (SN-X * TO-EYE-X
                       + SN-Y * TO-EYE-Y + SN-Z * TO-EYE-Z)
                       / FAR-AWAY)
           COMPUTE RIM = RIM ** 3 * RIM-LIGHT * OCCLUSION
           COMPUTE SHADE-R = SHADE-R + RIM-R * RIM
           COMPUTE SHADE-G = SHADE-G + RIM-G * RIM
           COMPUTE SHADE-B = SHADE-B + RIM-B * RIM.

      * Far things go into the haze of the horizon.
       FADE-INTO-THE-AIR.
           COMPUTE HAZE = 1 - FUNCTION EXP(0 - (FAR-AWAY / FOG-REACH)
                        ** 2)
           COMPUTE SHADE-R = SHADE-R + (FOG-R - SHADE-R) * HAZE
           COMPUTE SHADE-G = SHADE-G + (FOG-G - SHADE-G) * HAZE
           COMPUTE SHADE-B = SHADE-B + (FOG-B - SHADE-B) * HAZE.

       COPY LIGHTING REPLACING ==PERFORM DEVELOP-THE-FILM== BY
                               ==CONTINUE==.
