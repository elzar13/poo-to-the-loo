/*
 * levelinvaders.js - LEVEL 8, BOSS: the Bathroom Invaders (a Space Invaders level).
 * A short corridor (the view is zoomed OUT in this level: 480x288 instead of 384x224) (grab the golden poop!), then a one-screen bathroom arena. Walk in, and 55 pieces of bathroom stuff hang at the top.
 * JUMP ON THE MAGIC CARPET: it only slides left/right along the bottom and your poops only go UP.
 *   - The grid marches sideways, drops a step at each wall and speeds up as you thin it out. If it reaches the bottom you lose a life.
 *   - They shoot (every third shot is aimed at you). A poop that meets one of their shots cancels it.
 *   - When all 55 are gone THE BATHTUB drops in: it fans out water drops and showers a column of water (it warns first - get out from under it).
 * Rows (top to bottom): toothbrush (30 pts), deodorant (20), soap (20), body wash x2 (10).
 * THE BATHTUB starts BIG (`bigScale` 1.5x) and at half health (`splitAt`) SPLITS into two normal tubs, each with its own health bar and `splitHp` (0.75) x the original `hp`.
 *   When one dies the other gets angry (faster). `harder: false` puts the first part (the grid) back to its gentler original numbers.
 * CHECKPOINT: once the grid is cleared, dying to the bathtub restarts at the bathtub (a new full-health big tub), not the grid. `checkpoint: false` = the old restart from the very beginning.
 * Tweaks: `hp` of the bathtub in the B.boss({...}) call; the grid size, speeds and attacks are in updateInvaders() in js/engine.js.
 * PLACEHOLDER art: assets/bg_bath.png (480x288) and tiles_bath.png (floor + wall tiles), the sprites are assets/invaders.png and assets/bathtub.png.
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  const B = new FR.Builder('LEVEL 7', 60, 18, { theme: 'bath', sub: 'BATHROOM INVADERS', music: 'bathroom', bossId: 'boss_tub', timeLimit: 380, view: { w: 480, h: 288 } });      // view = zoomed out (the normal view is 384x224)
  const G = B.G;

  B.ground(0, 59).start(2);       // (all the way to the last column, so no gap shows when the camera slides)

  // corridor
  B.coinRow(5, G - 2, 4);
  B.checkpoint(10);
  B.golden(13, G - 2, 0);                  // the golden poop: in this level it lasts the whole fight

  // arena (columns 16-45 = exactly one screen of the zoomed-out view, 480 px). No platforms: the carpet slides along the bottom.
  B.secret('bathfella', 30, G - 2, 110);             // the hidden bathroom fella (about 1 run in 10): drifts along the carpet's lane - slide the carpet into him
  B.boss({ type: 'invaders', name: 'BATHROOM', col: 34, arena: [16, 45], door: [], hp: 24, carpetCol: 28, bigScale: 1.5, splitHp: 0.75, splitAt: 0.5, harder: true, checkpoint: true });

  FR.LEVELS = FR.LEVELS || [];
  FR.LEVELS.push(B.build());
})(typeof window !== 'undefined' ? window : globalThis);
