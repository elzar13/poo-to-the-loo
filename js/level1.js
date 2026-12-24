/*
 * level1.js - LEVEL 1 (the jungle temple), built from the helper calls in levelkit.js
 * so it is easy to tweak.
 *
 * Grid: 16px tiles, 14 rows tall (row 0 = top, row 12 = grass, row 13 = dirt).
 * "col" is the tile column from the left, "row" counts down from the top.
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  // ======================================================================
  const B = new FR.Builder('LEVEL 1', 168, 14, { sub: 'JUNGLE TEMPLE' });

  // --- A. warm-up: coins, a walker, a little brick hill, first pit ---------
  B.ground(0, 27).start(2);
  B.coinRow(8, 10, 3);
  B.walker(17);
  B.towers(20, [1, 2, 3, 2, 1]);
  B.coin(22, 7);
  B.coinArc(27, 3, 10, 1);                    // arc over pit 1 (cols 28-30)

  // --- B. spike alley --------------------------------------------------------
  B.ground(31, 47);
  B.walker(34);
  B.spikes(36, 37);   B.coinRow(36, 9, 2);
  B.walker(40);       // patrols the gap between the two spike patches
  B.spikes(42, 44);   B.coinArc(42, 3, 10, 3);

  // --- C. the big pit: platforms, then crumbling blocks --------------------
  // (cols 48-61 are empty = bottomless)
  B.oneway(50, 51, 10);   B.coinRow(50, 8, 2);
  B.oneway(54, 56, 9);    B.coinRow(54, 7, 2);
  B.crumble(58, 59, 10);  B.coin(58, 8);
  B.crumble(60, 61, 11);

  // --- D. trap plates: stepping near them wakes the spikes -----------------
  B.ground(62, 82);
  B.plate(67, 69);        B.coinRow(68, 9, 2);
  B.plate(74, 75);        B.coinRow(74, 9, 2);
  B.walker(78);
  B.checkpoint(80);
  B.golden(71, 8, 16);        // golden poop: unlocks the poop-throwing blaster for a while

  // --- E. saw blades ---------------------------------------------------------
  B.ground(83, 134);
  B.powerup(86, 9);                                        // visa: a few seconds of invulnerability
  B.saw(89, 'x', 44, 0.045, 0);
  B.oneway(94, 100, 10);  B.coinRow(95, 8, 4);             // safe bonus route over the saws
  B.secret('treefella', 100, 7, 22);                        // the secret tree fella (about 1 run in 10), floating over the bonus route
  B.saw(97, 'x', 30, 0.060, 1.5);
  B.saw(103, 'y', 24, 0.040, 0, 168);                      // bobs up and down - duck under or hop over

  // --- F. flyers + brick tower -----------------------------------------------
  B.coinArc(109, 3, 10, 2);
  // (the second visa was removed: it sat too close to the first one)
  B.flyer(112, 8, 36);
  B.golden(112, 8, 14);
  B.towers(116, [1, 2, 3, 2, 1]);  B.coin(118, 7);
  B.flyer(121, 9, 44);
  B.coinRow(124, 10, 2);
  B.flyer(127, 7, 32);

  // --- G. crumbling stepping stones ------------------------------------------
  // (cols 135-143: nothing but four stones that fall away shortly after you land)
  B.crumble(136, 136, 12); B.crumble(138, 138, 12); B.crumble(140, 140, 12); B.crumble(142, 142, 12);
  B.coin(138, 8); B.coin(140, 8);

  // --- H. final gauntlet + staircase + flag -----------------------------------
  B.ground(144, 167);
  B.walker(148);
  B.spikes(151, 152);   B.coinArc(151, 3, 10, 3);
  B.towers(155, [1, 2, 3, 4, 5, 6]);
  B.coin(161, 4); B.coin(162, 4);
  // swinging spiked logs on vines, over two plain stretches of jungle floor (jump over them when they swing low)
  B.swing(107, B.G, 4, 0.9, 0.04, 0, 'log');
  B.swing(131, B.G, 4, 0.9, 0.04, 1.6, 'log');
  B.goal(163, 3);

  const out = B.build();
  out.walkerSize = { w: 18, h: 16 };                  // the little steam trains: a bit bigger (36x18 sprite) so they stop looking like toys
  FR.LEVELS = FR.LEVELS || [];
  FR.LEVELS.push(out);
})(typeof window !== 'undefined' ? window : globalThis);
