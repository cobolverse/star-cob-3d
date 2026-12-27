      * CAST: who is on the stage this frame. The page fills one row
      * for each actor: where it is (and how big), how it is turned (a
      * quaternion), its paint (and how bright a hit made it), and
      * what it is: its shape, a glow, its age and a number of its
      * own. A row whose shape is 0 is empty. Each shape draws from
      * its own run of rows, from FIRST-ACTOR on.
       01 ACTOR-PLACES.
          05 ACTOR-PLACE OCCURS 512 TIMES.
             10 PLACE-X            COMP-1.
             10 PLACE-Y            COMP-1.
             10 PLACE-Z            COMP-1.
             10 PLACE-SIZE         COMP-1.
       01 ACTOR-TURNS.
          05 ACTOR-TURN OCCURS 512 TIMES.
             10 TURN-X             COMP-1.
             10 TURN-Y             COMP-1.
             10 TURN-Z             COMP-1.
             10 TURN-W             COMP-1.
       01 ACTOR-PAINTS.
          05 ACTOR-PAINT OCCURS 512 TIMES.
             10 PAINT-R            COMP-1.
             10 PAINT-G            COMP-1.
             10 PAINT-B            COMP-1.
             10 PAINT-FLASH        COMP-1.
       01 ACTOR-MORES.
          05 ACTOR-MORE OCCURS 512 TIMES.
             10 MORE-SHAPE         COMP-1.
             10 MORE-GLOW          COMP-1.
             10 MORE-AGE           COMP-1.
             10 MORE-OWN           COMP-1.
       01 FIRST-ACTOR              COMP-1.
       01 SHAPE-NO                 COMP-1.
