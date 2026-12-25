/*
 * levelwinter.js - LEVEL 6: BEAR CHASE (the frozen north, as a RUNNER).
 * You run by yourself - a giant polar bear is right behind you. JUMP the pits and icicles, stomp or hop the snowmen,
 * and watch the terrain: DEEP SNOW (white fluffy tiles) slows you down so the bear gains on you, ICE (glossy light-blue) makes your speed
 * change slowly. Hold LEFT to brake, RIGHT for the speed boost. Spikes, snowmen and pits cost a life (a visa protects you from the first two);
 * if the bear catches you it is GAME OVER. The engine for this is js/chase.js (settings in `out.chase` below).
 * ART: assets/bear.png (62x64 + outline, faces RIGHT), bg_winter.png (1536x224), tiles_winter.png (9 tiles: the usual 7 + ICE + SNOW),
 * walker_winter.png (snowman, 3 frames of 20x24). Swap them by overwriting those files (same names/sizes).
 * To tune: out.chase.bearV (bear speed, px/frame; you run about 1.75-2.0), gap0 (head start), maxGap (he never falls further behind than this),
 * Snow patches are short on purpose: a long one lets him catch you.
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  const B = new FR.Builder('LEVEL 8', 400, 14, { theme: 'winter', sub: 'BEAR CHASE', music: 'bear', bossId: 'boss_bear', timeLimit: 150 });
  const G = B.G, R = G - 1;                                   // R = the row just above the ground (coins, spikes, snowmen stand here)
  const spk = (c0, c1) => B.spikes(c0, c1);                   // icicles on the ground
  // an ice floe floating over a chasm: `w` tiles of ice at row `r` with nothing under it (crumbles = it falls away shortly after you land)
  const floe = (c, w, r, crumbles) => { for (let i = 0; i < w; i++) B.set(c + i, r, crumbles ? FR.TILE.CRUMBLE : FR.TILE.ICE); };

  // --- 1: warm-up on plain ground -------------------------------------------------------------------------------------
  B.ground(0, 27).start(3);
  B.coinRow(8, 9, 5);
  spk(12, 12);  spk(20, 20);                                               B.coinArc(18, 5, 9, 2);
  // pit 28-29
  B.ground(30, 52);
  B.walker(43);                                              B.coinArc(41, 5, 9, 2);
  spk(35, 35);  spk(49, 50);                                               B.coinArc(48, 5, 9, 2);
  B.checkpoint(52);

  // --- 2: the first snow patch (short - feel him gain on you) -------------------------------------------------------------
  B.snow(53, 57); B.ground(58, 59);                                            B.coinRow(54, R, 5);
  B.ground(60, 80);
  B.raise(66, 69, 1);                                        B.coinRow(66, 10, 4);
  spk(73, 74);                                               B.coinArc(72, 5, 9, 2);
  // pit 81-83
  B.coinArc(80, 6, 8, 3);

  // --- 3: ice: your speed changes slowly -----------------------------------------------------------------------------------
  B.ice(84, 103);
  B.checkpoint(88);
  spk(90, 91);                                               B.coinArc(89, 5, 9, 2);
  B.walker(95);  spk(99, 99);
  // pit 104-105
  B.ground(106, 125);
  B.powerup(114, 8);
  B.walker(111);                                             B.walker(120);
  spk(118, 119);                                             B.coinArc(117, 5, 9, 2);

  // --- 4: snow, then a long flat run - catch your breath -------------------------------------------------------------------
  B.snow(126, 130); B.ground(131, 132);                                          B.coinRow(127, R, 5);
  B.ground(133, 139);
  B.checkpoint(135);
  // --- CHASM C: a short warm-up crossing -----------------------------------------------------------------------------------------------
  floe(143, 3, G);   floe(149, 3, G - 1);
  B.coin(144, 10); B.coin(150, 9); B.coinArc(145, 4, 8, 2);

  // --- 5: thin ice over the lake, then a sheet of ice -----------------------------------------------------------------------
  B.crumble(152, 155, G);                                    B.coinArc(153, 3, 9, 1);
  B.ice(156, 175);
  B.coinArc(161, 5, 9, 1);
  spk(156, 156);  spk(169, 170);                // (the long sheet of ice: extra icicles while your speed is hard to control)
  B.checkpoint(172);

  // --- 6: snow and snowmen -------------------------------------------------------------------------------------------------------
  B.snow(176, 180); B.ground(181, 182);                                          B.coinRow(177, R, 5);
  B.ground(183, 200);
  B.walker(188);                                             B.walker(194);
  spk(197, 198);                                             B.coinArc(196, 5, 9, 2);
  // --- CHASM A: ice floes over a bottomless drop - jump from the very edge, land on each one (LEFT brakes if you are too fast) --------
  floe(204, 3, G);   floe(210, 3, G);   floe(216, 3, G - 1);   floe(222, 3, G);
  B.ground(227, 230);
  B.checkpoint(228);
  B.powerup(213, 6);                                         // a visa hovering over the chasm
  B.coin(205, 10); B.coin(211, 10); B.coin(217, 9); B.coin(223, 10);
  B.coinArc(206, 4, 8, 2); B.coinArc(212, 4, 8, 2); B.coinArc(218, 4, 7, 2);

  // --- 7: a long ice field with steps -------------------------------------------------------------------------------------------
  B.ice(231, 250);
  B.raise(238, 240, 1);                                      B.coinRow(238, 10, 3);
  spk(235, 235);  spk(244, 245);                                             B.coinArc(243, 5, 9, 2);
  B.walker(248);
  B.snow(251, 255); B.ground(256, 257);                                          B.coinRow(253, R, 4);
  B.ground(258, 267);  B.ground(270, 275);                      // a pit at 268-269
  spk(259, 259);  spk(264, 265);                                             B.coinArc(263, 5, 9, 2);
  B.walker(270);                                             B.powerup(266, 8);
  B.raise(273, 275, 1);
  // pit 276-278
  B.coin(275, 10); B.coin(276, 7); B.coin(278, 7);                  // (over the pit: all three are on one jump from the edge of the raised block)

  // (the old 'role reversal' golden poop - turn around and chase the bear - was removed; the ice sheet now has extra icicles, a snowman and a pit instead)

  // extra single icicles (placed by testing that a perfect runner still clears them all)
  spk(59, 59);  spk(227, 227);  spk(302, 302);

  // --- 8: the home stretch ---------------------------------------------------------------------------------------------------------
  B.ground(279, 300);
  B.checkpoint(285);
  spk(289, 289);                                             spk(293, 294);
  B.coinArc(292, 5, 9, 2);
  B.ice(301, 318);
  B.crumble(306, 308, G);                                    B.coinArc(306, 3, 9, 2);
  spk(312, 312);
  B.walker(315);
  B.snow(319, 322); B.ground(323, 324);                                          B.coinRow(320, R, 5);
  B.ground(325, 345);
  spk(330, 331);  spk(338, 338);                                             B.coinArc(329, 5, 9, 2);
  B.walker(336);
  B.coinRow(339, 9, 3);
  // --- CHASM B: the last crossing - smaller floes, one of them crumbles, then the run to the flag --------------------------------
  floe(349, 4, G);   floe(356, 2, G - 1);   floe(361, 3, G, true);   floe(367, 2, G);   floe(372, 3, G - 1);
  B.ground(378, 399);
  // the last crossing: the poops sit exactly where a normal jump from the edge of each floe flies (measured with the real physics), and the ones ON a floe stand at foot height,
  // so the whole crossing can be collected in one flowing run (no hops, no re-jumps)
  B.coin(351, 11); B.coin(357, 10); B.coin(362, 11); B.coin(368, 11); B.coin(373, 10);
  B.coin(354, 8);  B.coin(355, 8);  B.coin(358, 8);  B.coin(359, 7);  B.coin(365, 8);  B.coin(366, 8);  B.coin(370, 8);  B.coin(371, 8);
  spk(386, 386);                                             spk(390, 391);

  B.goal(395, 4);

  // the runner settings (js/chase.js)
  B.out.chase = { bearV: 1.82, gap0: 110, maxGap: 90, hold: 70, buddy: false, buddyAhead: 40, lifeEvery: 0 };

  FR.LEVELS = FR.LEVELS || [];
  const out = B.build();
  // These poops (arc tops over the chasms) are too high to grab with a normal jump (found by tools/coinreach.js, a bot that tries every jump), so they were removed:
  const TOO_HIGH = new Set('81,6 82,5 83,5 84,6 146,6 147,6 207,6 208,6 213,6 214,6 219,5 220,5 353,6 354,6 358,5 364,6 365,6 369,6'.split(' '));
  out.coins = out.coins.filter((c) => !TOO_HIGH.has(c.col + ',' + c.row));
  out.walkerSize = { w: 12, h: 20 };                  // snowmen are taller than the little default walkers
  FR.LEVELS.push(out);
})(typeof window !== 'undefined' ? window : globalThis);
