       IDENTIFICATION DIVISION.
       PROGRAM-ID. BOSS.
      *----------------------------------------------------------------
      * ORIGIN, the guardian of main. CALLed once a frame, on the CPU,
      * once you reach the end of the history. The page says how much
      * damage your shots did; BOSS takes it off the shield, then off
      * the hull, and says when to fire back and how.
      *
      * The shield holds 99999, and every shot that hits it takes off
      * one, however hard it hits. Only the hull feels how hard.
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
      * Change these while it plays. A new BOSS-SHIELD or BOSS-HULL
      * is what ORIGIN has, from that moment.
       01 BOSS-SHIELD          PIC 9(5) VALUE 99999.
       01 BOSS-HULL            PIC 9(5) VALUE 2400.
       01 FIRE-EVERY           COMP-1 VALUE 1.25.
          88 FIRE-EVERY-RANGE  VALUE 0.2 THRU 10.
       01 VOLLEY-SIZE          PIC 99 VALUE 7.
          88 VOLLEY-SIZE-RANGE VALUE 1 THRU 40.
       01 SHOT-SPEED           COMP-1 VALUE 34.
          88 SHOT-SPEED-RANGE  VALUE 5 THRU 120.
       01 SHOT-DAMAGE          PIC 999 VALUE 12.
          88 SHOT-DAMAGE-RANGE VALUE 0 THRU 200.
       01 SPIN                 COMP-1 VALUE 0.9.
          88 SPIN-RANGE        VALUE 0 THRU 6.
      * What ORIGIN is doing now. BOSS changes these.
       01 COOLDOWN             COMP-1 VALUE 2.5.
       01 SPIRAL               COMP-1 VALUE 0.
       01 VOLLEYS              PIC 9(4) VALUE 0.
       LOCAL-STORAGE SECTION.
       01 PHASE                PIC 9.
       LINKAGE SECTION.
       01 FIGHT.
          05 DT                COMP-1.
          05 CLOCK             COMP-1.
          05 HITS-IN           PIC 9(5) COMP-5.
          05 DAMAGE-IN         PIC 9(5) COMP-5.
      *    What is left of ORIGIN. The page keeps it between frames.
       01 BOSS-NOW.
          05 SHIELD-NOW        PIC 9(5) COMP-5.
          05 HULL-NOW          PIC 9(5) COMP-5.
          05 FRESH-SHIELD      PIC 9 COMP-5.
          05 FRESH-HULL        PIC 9 COMP-5.
       01 BOSS-OUT.
          05 OUT-FULL-HULL     COMP-1.
          05 OUT-PHASE         COMP-1.
          05 OUT-VOLLEY        COMP-1.
          05 OUT-PATTERN       COMP-1.
          05 OUT-AIM           COMP-1.
          05 OUT-SHOT-SPEED    COMP-1.
          05 OUT-SHOT-DAMAGE   COMP-1.
          05 OUT-SPIN          COMP-1.
          05 OUT-SWAY-X        COMP-1.
          05 OUT-SWAY-Y        COMP-1.
          05 OUT-DEAD          COMP-1.
       PROCEDURE DIVISION USING FIGHT BOSS-NOW BOSS-OUT.
       MAIN-LINE.
           IF FRESH-SHIELD > 0
               MOVE BOSS-SHIELD TO SHIELD-NOW
               MOVE 0 TO FRESH-SHIELD
           END-IF
           IF FRESH-HULL > 0
               MOVE BOSS-HULL TO HULL-NOW
               MOVE 0 TO FRESH-HULL
           END-IF
           PERFORM TAKE-DAMAGE
           PERFORM CHOOSE-PHASE
           PERFORM FIRE-BACK
           MOVE BOSS-HULL TO OUT-FULL-HULL
           MOVE PHASE TO OUT-PHASE
           COMPUTE OUT-SPIN = SPIN * PHASE
           COMPUTE OUT-SWAY-X = 9 * FUNCTION SIN(CLOCK * 0.45 * PHASE)
           COMPUTE OUT-SWAY-Y = 4 * FUNCTION SIN(CLOCK * 0.7)
           IF HULL-NOW = 0
               MOVE 1 TO OUT-DEAD
           ELSE
               MOVE 0 TO OUT-DEAD
           END-IF
           GOBACK.

       TAKE-DAMAGE.
      *    PIC 9 has no sign: take 30 from 20 and what is left is 10,
      *    not -10. So look before subtracting.
           IF SHIELD-NOW > 0
               IF HITS-IN >= SHIELD-NOW
                   MOVE 0 TO SHIELD-NOW
               ELSE
                   SUBTRACT HITS-IN FROM SHIELD-NOW
               END-IF
           ELSE
               IF DAMAGE-IN >= HULL-NOW
                   MOVE 0 TO HULL-NOW
               ELSE
                   SUBTRACT DAMAGE-IN FROM HULL-NOW
               END-IF
           END-IF.

       CHOOSE-PHASE.
           EVALUATE TRUE
               WHEN SHIELD-NOW > 0
                   MOVE 1 TO PHASE
               WHEN HULL-NOW * 2 > BOSS-HULL
                   MOVE 2 TO PHASE
               WHEN OTHER
                   MOVE 3 TO PHASE
           END-EVALUATE.

       FIRE-BACK.
           MOVE 0 TO OUT-VOLLEY
           MOVE SHOT-SPEED TO OUT-SHOT-SPEED
           MOVE SHOT-DAMAGE TO OUT-SHOT-DAMAGE
           COMPUTE SPIRAL = SPIRAL + SPIN * PHASE * DT
           SUBTRACT DT FROM COOLDOWN
           IF COOLDOWN <= 0 AND HULL-NOW > 0
               ADD 1 TO VOLLEYS
               COMPUTE COOLDOWN = FIRE-EVERY / PHASE ** 0.5
               MOVE VOLLEY-SIZE TO OUT-VOLLEY
               MOVE SPIRAL TO OUT-AIM
      *        Shield up: fans aimed at you. Then rings, then spirals.
               EVALUATE PHASE
                   WHEN 1
                       MOVE 1 TO OUT-PATTERN
                   WHEN 2
                       IF FUNCTION MOD(VOLLEYS, 2) = 0
                           MOVE 2 TO OUT-PATTERN
                           COMPUTE OUT-VOLLEY = VOLLEY-SIZE * 2
                       ELSE
                           MOVE 1 TO OUT-PATTERN
                       END-IF
                   WHEN OTHER
                       MOVE 3 TO OUT-PATTERN
                       COMPUTE OUT-VOLLEY = VOLLEY-SIZE + 4
                       COMPUTE COOLDOWN = COOLDOWN * 0.45
               END-EVALUATE
           END-IF.
