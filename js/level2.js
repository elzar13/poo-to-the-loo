/*
 * level2.js - LEVEL 2: downtown. Sidewalks, iron fences, manhole traps, a scaffold
 * gap, street-sweeper saws, coffee-cup walkers and angry geese.
 *
 * Same toolbox as level 1 (see levelkit.js). `theme: 'city'` makes the game use the
 * art listed under  themes.city  in assets/manifest.js (background, tiles, enemies...).
 *
 * Grid: 16px tiles, 14 rows tall (row 12 = sidewalk, row 13 = brick wall under it).
 * "col" is the tile column from the left, "row" counts down from the top.
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  const B = new FR.Builder('LEVEL 2', 280, 14, { theme: 'city', sub: 'DOWNTOWN', music: 'city', timeLimit: 240 });
  const G = B.G;   // street level (row 12). raise(c0, c1, h) lifts a stretch of street h tiles up = rooftops, plateaus, stairs

  // --- A. the staircase block: climb up onto a rooftop and back down ----------------
  B.ground(0, 36).start(2);
  B.coinRow(7, 10, 2);
  B.walker(12);
  B.coinArc(16, 3, 10, 2);
  B.raise(20, 21, 1);  B.raise(22, 23, 2);  B.raise(24, 29, 3);  B.raise(30, 31, 2);  B.raise(32, 33, 1);
  B.coinRow(25, 6, 3);
  B.walker(26, G - 3 - 1);

  // --- B. fence line: a low block with spikes on top, geese above --------------------
  B.ground(37, 48);
  B.spikes(40, 41);           B.coinArc(40, 3, 10, 3);
  B.golden(34, 8, 14);        // golden poop: unlocks the poop blaster for a while
  B.walker(45);
  B.flyer(46, 8, 34);
  B.raise(49, 54, 2);
  B.set(51, G - 3, FR.TILE.SPIKES); B.set(52, G - 3, FR.TILE.SPIKES);
  B.coinRow(50, 6, 3);
  B.ground(55, 60);

  // --- C. rooftop hopping: pillars of different heights over a bottomless street ------
  B.raise(63, 66, 1);   B.coinArc(61, 3, 9, 2);
  B.raise(70, 72, 2);   B.coinArc(67, 3, 8, 2);
  B.raise(76, 79, 1);   B.coinArc(73, 3, 8, 3);
  B.flyer(74, 6, 30);
  B.raise(83, 84, 3);   B.coinArc(80, 3, 7, 1);
  B.ground(88, 125);    B.coinArc(85, 3, 8, 3);

  // --- D. the long street: sweepers, manholes and a double-decker rooftop --------------
  B.checkpoint(90);
  B.powerup(95, 9);
  B.saw(98, 'x', 36, 0.05, 0);
  B.plate(103, 105);          B.coinRow(103, 9, 2);
  B.golden(111, 7, 14);
  B.walker(108);
  B.flyer(110, 8, 30);
  B.raise(114, 121, 2);       B.coinRow(115, 7, 4);
  B.saw(118, 'x', 20, 0.055, 1.2, (G - 2) * 16 - 8);
  B.walker(115, G - 2 - 1);
  B.saw(124, 'y', 24, 0.04, 0, 168);

  // --- NEW: the long street goes on - saws and manholes, then a crumbling girder bridge, then a spike yard ---
  B.ground(126, 150);          // (the street stops at col 150: the girder bridge below is the ONLY way over the gap)
  B.saw(130, 'x', 32, 0.05, 0.6);
  B.coinRow(130, 9, 2);
  B.walker(134);
  B.saw(138, 'y', 24, 0.045, 1.5, 168);
  B.golden(141, 8, 14);
  B.plate(143, 145);          B.coinRow(143, 9, 2);
  B.flyer(146, 8, 30);

  // the girder bridge: one long crumbling walkway over a bottomless gap - keep moving!
  B.crumble(151, 163, 11);    // the street from 151 to 163 is gone - only these crumbling girders cross the gap (stand still and they drop you)
  B.coinArc(152, 3, 9, 2);    B.coinArc(158, 3, 9, 2);
  B.powerup(157, 7);
  B.flyer(156, 8, 30);        B.flyer(161, 6, 30);

  // the spike yard
  B.ground(164, 215);
  B.walker(168);
  B.spikes(171, 172);         B.coinArc(171, 3, 10, 3);
  B.plate(176, 178);
  B.walker(180);
  B.towers(183, [2, 3, 2]);   B.coinRow(183, 7, 3);
  B.saw(190, 'x', 30, 0.05, 2.2);
  B.checkpoint(188);
  B.flyer(196, 8, 32);
  B.spikes(199, 200);
  B.walker(204);
  B.plate(207, 209);          B.coinRow(207, 9, 2);

  // --- E. the crane gap: girders climb up to a high plateau (the last one crumbles) --------
  B.oneway(217, 219, 11);     B.coinRow(218, 9, 2);
  B.oneway(222, 224, 10);     B.coinRow(223, 8, 2);
  B.crumble(227, 229, 9);     B.coinRow(228, 7, 2);
  B.flyer(223, 6, 36);
  B.raise(231, 236, 3);
  B.powerup(233, 6);
  B.walker(234, G - 3 - 1);
  B.coinRow(232, 6, 3);
  B.flyer(234, 4, 30);
  B.raise(237, 238, 2);  B.raise(239, 240, 1);

  // --- F. home stretch: spike alley, geese, then the long climb to the flag -----------------
  B.ground(241, 279);
  B.walker(245);
  B.spikes(248, 250);    B.coinArc(248, 3, 10, 3);
  B.flyer(253, 8, 32);
  B.spikes(255, 256);    B.coinArc(255, 3, 10, 3);
  B.walker(259);
  B.raise(263, 264, 1);  B.raise(265, 266, 2);  B.raise(267, 268, 3);  B.raise(269, 279, 4);
  B.coinRow(270, 5, 2);  B.coin(273, 4); B.coin(274, 4);
  B.secret('torontofella', 41, 8, 30);           // the rare Toronto fella (about 1 run in 10), floating over the flat stretch
  // swinging wrecking balls on chains, over two plain stretches of street
  B.swing(94, G, 4, 0.8, 0.04, 0, 'ball');
  B.swing(212, G, 4, 0.8, 0.04, 1.2, 'ball');
  B.goal(276, 2);

  FR.LEVELS = FR.LEVELS || [];
  FR.LEVELS.push(B.build());
})(typeof window !== 'undefined' ? window : globalThis);
