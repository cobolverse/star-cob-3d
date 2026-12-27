       IDENTIFICATION DIVISION.
       PROGRAM-ID. PILOT.
      *----------------------------------------------------------------
      * Your ship, COB-1. CALLed once a frame, on the CPU. The page
      * says how long the frame was, how hard you were hit and what
      * your history holds; PILOT says how fast you fly, how hard you
      * shoot and what is left of you.
      *
      * Change a number and the ship has it at once: HULL and SHIELD
      * are what you have right now, so you can mend the ship by
      * typing. Everything else carries on as it was.
      *----------------------------------------------------------------
       DATA DIVISION.
       WORKING-STORAGE SECTION.
      * Change these while it plays.
       01 HULL                 PIC 9(4) VALUE 100.
          88 HULL-RANGE        VALUE 1 THRU 9999.
       01 SHIELD               PIC 9(4) VALUE 60.
          88 SHIELD-RANGE      VALUE 0 THRU 9999.
       01 CRUISE-SPEED         COMP-1 VALUE 46.
          88 CRUISE-SPEED-RANGE VALUE 10 THRU 160.
       01 AGILITY              COMP-1 VALUE 30.
          88 AGILITY-RANGE     VALUE 5 THRU 120.
       01 MAX-HULL             PIC 9(4) VALUE 100.
          88 MAX-HULL-RANGE    VALUE 1 THRU 9999.
       01 MAX-SHIELD           PIC 9(4) VALUE 60.
          88 MAX-SHIELD-RANGE  VALUE 0 THRU 9999.
       01 SHIELD-REGEN         COMP-1 VALUE 5.
          88 SHIELD-REGEN-RANGE VALUE 0 THRU 200.
       01 REGEN-PAUSE          COMP-1 VALUE 2.5.
          88 REGEN-PAUSE-RANGE VALUE 0 THRU 10.
       01 FIRE-RATE            COMP-1 VALUE 6.
          88 FIRE-RATE-RANGE   VALUE 1 THRU 30.
       01 SHOT-POWER           PIC 9(4) VALUE 10.
          88 SHOT-POWER-RANGE  VALUE 1 THRU 9999.
       01 GUNS                 PIC 9 VALUE 1.
          88 GUNS-RANGE        VALUE 1 THRU 5.
       01 BOOST                COMP-1 VALUE 1.6.
          88 BOOST-RANGE       VALUE 1 THRU 4.
      * What each commit is worth once it is in your history.
       01 FEAT-POWER           PIC 99 VALUE 2.
       01 FIX-REPAIR           PIC 99 VALUE 12.
       01 FIX-SHIELD           PIC 99 VALUE 4.
       01 PERF-RATE            COMP-1 VALUE 0.07.
       01 TEST-REGEN           COMP-1 VALUE 1.5.
       01 DOCS-SCORE           COMP-1 VALUE 0.1.
       01 CI-AGILITY           COMP-1 VALUE 2.
       01 REFACTOR-HULL        PIC 99 VALUE 6.
       01 MERGES-PER-GUN       PIC 99 VALUE 15.
      * A commit whose CI failed takes this much off, until you
      * revert it.
       01 BROKEN-COST          COMP-1 VALUE 0.12.
       LOCAL-STORAGE SECTION.
       01 DAMAGE               COMP-1.
       01 WORSE                COMP-1.
       LINKAGE SECTION.
       01 FLIGHT.
          05 DT                COMP-1.
          05 HIT-TAKEN         COMP-1.
          05 BOOSTING          COMP-1.
          05 BRAKING           COMP-1.
          05 JUST-MERGED       PIC 9 COMP-5.
             88 MERGED-A-FIX   VALUE 2.
      *    How many commits of each kind are in your history.
          05 FEATS             PIC 9(4) COMP-5.
          05 FIXES             PIC 9(4) COMP-5.
          05 PERFS             PIC 9(4) COMP-5.
          05 TESTS             PIC 9(4) COMP-5.
          05 DOCS              PIC 9(4) COMP-5.
          05 CIS               PIC 9(4) COMP-5.
          05 REFACTORS         PIC 9(4) COMP-5.
          05 MERGES            PIC 9(4) COMP-5.
          05 CHORES            PIC 9(4) COMP-5.
          05 BROKEN            PIC 9(4) COMP-5.
      *    What is left of the ship. The page keeps it between frames,
      *    and asks for a fresh one when HULL or SHIELD changes.
       01 SHIP-NOW.
          05 HULL-NOW          COMP-1.
          05 SHIELD-NOW        COMP-1.
          05 SINCE-HIT         COMP-1.
          05 FRESH-HULL        PIC 9 COMP-5.
          05 FRESH-SHIELD      PIC 9 COMP-5.
       01 SHIP-OUT.
          05 OUT-SPEED         COMP-1.
          05 OUT-AGILITY       COMP-1.
          05 OUT-FIRE-RATE     COMP-1.
          05 OUT-POWER         COMP-1.
          05 OUT-GUNS          COMP-1.
          05 OUT-MAX-HULL      COMP-1.
          05 OUT-MAX-SHIELD    COMP-1.
          05 OUT-SCORE-RATE    COMP-1.
          05 OUT-GLITCH        COMP-1.
          05 OUT-ALIVE         COMP-1.
       PROCEDURE DIVISION USING FLIGHT SHIP-NOW SHIP-OUT.
       MAIN-LINE.
           IF FRESH-HULL > 0
               MOVE HULL TO HULL-NOW
               MOVE 0 TO FRESH-HULL
           END-IF
           IF FRESH-SHIELD > 0
               MOVE SHIELD TO SHIELD-NOW
               MOVE 0 TO FRESH-SHIELD
           END-IF
           PERFORM WORK-OUT-THE-SHIP
           PERFORM WHAT-JUST-MERGED
           PERFORM TAKE-THE-HIT
           PERFORM RECHARGE
           IF HULL-NOW > 0
               MOVE 1 TO OUT-ALIVE
           ELSE
               MOVE 0 TO OUT-ALIVE
           END-IF
           GOBACK.

       WORK-OUT-THE-SHIP.
      *    Each broken commit costs a share; three cost a third.
           COMPUTE WORSE = FUNCTION MAX(0.3, 1 - BROKEN-COST * BROKEN)
           COMPUTE OUT-SPEED = CRUISE-SPEED
           IF BOOSTING > 0
               COMPUTE OUT-SPEED = CRUISE-SPEED * BOOST
           END-IF
           IF BRAKING > 0
               COMPUTE OUT-SPEED = CRUISE-SPEED * 0.55
           END-IF
           COMPUTE OUT-AGILITY = (AGILITY + CI-AGILITY * CIS) * WORSE
           COMPUTE OUT-FIRE-RATE = FIRE-RATE * (1 + PERF-RATE * PERFS)
                                 * WORSE
           COMPUTE OUT-POWER = SHOT-POWER + FEAT-POWER * FEATS
           COMPUTE OUT-GUNS = FUNCTION MIN(5, GUNS
                            + FUNCTION INTEGER(MERGES / MERGES-PER-GUN))
           COMPUTE OUT-MAX-HULL = MAX-HULL + REFACTOR-HULL * REFACTORS
           COMPUTE OUT-MAX-SHIELD = MAX-SHIELD + FIX-SHIELD * FIXES
           COMPUTE OUT-SCORE-RATE = 1 + DOCS-SCORE * DOCS
           COMPUTE OUT-GLITCH = FUNCTION MIN(1, BROKEN * 0.34).

       WHAT-JUST-MERGED.
      *    A fix patches the hull the moment it is merged.
           IF MERGED-A-FIX
               COMPUTE HULL-NOW = FUNCTION MAX(HULL-NOW, FUNCTION MIN(
                       OUT-MAX-HULL, HULL-NOW + FIX-REPAIR))
           END-IF.

       TAKE-THE-HIT.
           IF HIT-TAKEN > 0
               MOVE 0 TO SINCE-HIT
               MOVE HIT-TAKEN TO DAMAGE
               IF SHIELD-NOW >= DAMAGE
                   SUBTRACT DAMAGE FROM SHIELD-NOW
               ELSE
                   COMPUTE HULL-NOW = HULL-NOW - (DAMAGE - SHIELD-NOW)
                   MOVE 0 TO SHIELD-NOW
               END-IF
           ELSE
               ADD DT TO SINCE-HIT
           END-IF.

       RECHARGE.
      *    The shield comes back once nothing has hit you for a while.
           IF SINCE-HIT > REGEN-PAUSE AND SHIELD-NOW < OUT-MAX-SHIELD
               COMPUTE SHIELD-NOW = FUNCTION MIN(OUT-MAX-SHIELD,
                       SHIELD-NOW + (SHIELD-REGEN + TEST-REGEN * TESTS)
                       * WORSE * DT)
           END-IF.
