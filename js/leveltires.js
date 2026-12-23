/*
 * leveltires.js - LEVEL 9, TIRE DODGE: a survival level (like dodgeball). One screen, no shooting, no stomping.
 * Three tire-launching machines sit on a hill and a tower on the right; you stay on the flat ground on the left (a fence keeps you off the hill).
 *   - The BLUE guy (on the hill top) ROLLS his tires straight off the edge and down the stairs - jump them.
 *   - The YELLOW guy (middle deck) fires HOPPERS: they bounce down the hill and keep bouncing across the ground.
 *   - The PURPLE guy (top deck) LOBS tires in big arcs that land in the middle of the ground and bounce on towards you.
 *   - One at a time a machine starts to smoke, catches fire (it stops shooting), and breaks down for good. The machines that are left shoot faster.
 *   - Survive until the last one breaks down. Dying restarts the stage you were in (the machines that already broke stay broken).
 * A few poops lie on the ground for the brave. A clock at the top shows how long is left. The score counts every tire you dodge.
 * TWEAKS (all in the B.dodge({...}) call below):
 *   stageSecs   how long each stage lasts, in seconds (3 numbers = 3 stages; a machine breaks at the end of each)
 *   breakOrder  which machine breaks first / second / third (0 = the BLUE one, 1 = YELLOW, 2 = PURPLE)
 *   period      frames between one machine's shots in each stage (smaller = more tires)     speedMul  how fast the tires fly in each stage
 *   minGap      the fewest frames between two launches (the fairness guard)                  restartStage  false = dying restarts the whole level
 *   checkpointSecs      a checkpoint every this many seconds inside a stage (12 = at 0, 12 s of each 24 s stage; dying puts you back at the last one). 0 = only at the start of each stage
 *   runMul / accelMul   how much faster you run in THIS level (1.45 = 45% faster) and how quickly you start and stop (2 = twice as fast)
 *   smokeSecs / fireSecs   how long a doomed machine smokes / burns before it breaks
 * The look is in assets/dodger.png (6 frames of 56x40: blue, yellow, purple, each "empty" then "tire loaded"), assets/tire.png (18x18),
 * assets/bg_tires.png (480x288) and assets/tiles_tires.png. Music: put a song at assets/music/tires.mp3 (it falls back to the level song).
 * The drawing and the clock are in js/game.js (drawDodge, drawDodgeBar); the rules are in js/dodge.js.
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  // the view is zoomed OUT in this level (480x288 instead of 384x224) so the whole hill fits on the screen
  const B = new FR.Builder('LEVEL 11', 30, 18, { theme: 'tires', sub: 'TIRE DODGE', bossId: 'boss_tire', music: 'tires', timeLimit: 210, view: { w: 480, h: 288 } });
  const G = B.G;                                                       // the ground row (16)

  B.ground(0, 29).start(3);

  // the hill: stairs (1 tile each) up to the hill top (5 tiles high = too high to jump onto), and a tower with two decks above it
  B.raise(16, 16, 1).raise(17, 17, 2).raise(18, 18, 3).raise(19, 19, 4).raise(20, 29, 5);
  for (let r = 3; r <= 10; r++) { B.brick(28, r); B.brick(29, r); }    // the tower
  B.oneway(21, 27, 8);                                                 // the yellow guy's deck
  B.oneway(19, 27, 5);                                                 // the purple guy's deck (sticks out furthest)

  // poops on the ground for the brave (they are all on the left of the fence)
  B.coinRow(7, G - 1, 3);
  B.coinArc(10, 5, G - 1, 3);
  B.coinRow(14, G - 1, 1);
  B.coinRow(1, G - 1, 2);

  B.secret('tiremonkey', 7, 10, 50);                                   // the TIRE MONKEY (about 1 run in 10): floats over the safe ground, jump up and grab him

  B.dodge({
    limit: 248,
    launchers: [
      { x: 388, y: 176, kind: 'roll', skin: 0 },       // BLUE, on the hill top (y = the floor under his feet, x = left edge of the 56px picture)
      { x: 388, y: 128, kind: 'hop',  skin: 1 },       // YELLOW, middle deck
      { x: 388, y: 80,  kind: 'lob',  skin: 2 }        // PURPLE (turban), top deck
    ],
    breakOrder: [1, 0, 2],                              // yellow breaks first, then blue, and the purple guy (the lobber) is the last one standing
    stageSecs: [24, 24, 22],
    period: [230, 135, 75],
    speedMul: [0.64, 0.76, 0.86],                       // how fast the tires move (1 = the original speed). The path they fly (how far per bounce) stays the original one: see pathMul in js/dodge.js
    smokeSecs: 3.5, fireSecs: 1.8, windup: 26, minGap: 40, checkpointSecs: 12, restartStage: true,
    runMul: 1.45, accelMul: 2                           // you run 45% faster here and start/stop twice as quickly (the other levels are untouched)
  });

  FR.LEVELS = FR.LEVELS || [];
  FR.LEVELS.push(B.build());
})(typeof window !== 'undefined' ? window : globalThis);
