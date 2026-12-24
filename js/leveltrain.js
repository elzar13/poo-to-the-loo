/*
 * leveltrain.js - LEVEL 3: the train. You run along the roofs of a freight train; the pits are the gaps
 * between the cars (the couplings). Cars come in different heights, with vents, crates, rotten roof
 * panels, spinning exhaust fans and a few passengers who would like you off their roof.
 *
 * Art: the background (assets/bg_train.png) is your 4 Gemini pictures (originals in assets/sources/train_1-4) and the tiles
 * (assets/tiles_train.png) are plain steel. Swap in your own files with the same names (see README).
 *
 * Grid: 16px tiles, 14 rows (row 12 = car roof, row 13 = car side).
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  const B = new FR.Builder('LEVEL 4', 240, 14, { theme: 'train', sub: 'ON THE RAILS', music: 'rails', timeLimit: 200 });
  const G = B.G;
  const spikesOn = (c0, c1, h) => { for (let c = c0; c <= c1; c++) B.set(c, G - h - 1, FR.TILE.SPIKES); };
  const hole = (c0, c1, row) => { for (let c = c0; c <= c1; c++) { for (let r = row; r <= G + 1; r++) B.set(c, r, FR.TILE.EMPTY); B.set(c, row, FR.TILE.CRUMBLE); } };

  // --- station platform (start) -----------------------------------------------------------
  B.ground(0, 13).start(2);
  B.coinRow(6, 10, 3);
  B.walker(10);

  // --- car 1: flat roof, a couple of vents -------------------------------------------------
  B.ground(16, 39);                           // (gap 14-15: the first coupling is a short one)
  B.raise(22, 23, 1);                         B.coinArc(20, 4, 10, 2);
  B.plate(28, 30);                            B.coinRow(28, 9, 3);
  B.sitter(25, 1);
  B.sitter(34, 2);

  // --- car 2: one tile higher, spikes and a goose -----------------------------------------
  B.raise(43, 66, 1);                         // (gap 40-42)
  spikesOn(49, 50, 1);                        B.coinArc(48, 4, 9, 3);
  B.flyer(55, 8, 30);
  B.sitter(58, 3, G - 1 - 1);
  B.towers(62, [1, 2]);                       B.coinRow(62, 7, 2);

  // --- car 3: back to roof level, a gantry overhead with a golden poop -------------------
  B.ground(70, 95);                           // (gap 67-69)
  B.oneway(76, 81, 9);                        B.coinRow(77, 8, 4);
  B.golden(79, 7, 14);
  B.saw(86, 'x', 30, 0.05, 0.4);
  B.sitter(73, 2);
  B.walker(91);

  // --- car 4: raised, with a rotten stretch of roof ------------------------------------------
  B.raise(99, 118, 1);                        // (gap 96-98)
  B.powerup(105, 7);
  hole(106, 110, G - 1);                      // crumbling panels over a hole in the car
  B.coinArc(105, 7, 9, 3);
  B.flyer(112, 8, 30);
  B.sitter(116, 1, G - 1 - 1);

  // --- car 5: checkpoint at the front, fans and vents ----------------------------------------
  B.ground(122, 147);                         // (gap 119-121)
  B.checkpoint(124);
  B.saw(130, 'y', 24, 0.045, 0, 168);
  B.plate(135, 137);                          B.coinRow(135, 9, 3);
  B.sitter(128, 3);
  B.walker(141);
  B.flyer(138, 8, 32);
  B.coinArc(143, 3, 10, 2);

  // --- car 6: the cargo car - stacked crates to climb -----------------------------------------
  B.ground(151, 179);                         // (gap 148-150)
  B.towers(156, [2, 3, 2]);                   B.coinRow(156, 6, 3);
  B.sitter(153, 2);
  B.sitter(161, 1);
  B.towers(166, [1, 2, 3]);
  B.oneway(170, 174, 9);                      B.coinRow(171, 8, 3);
  B.saw(172, 'x', 20, 0.05, 1.0, (G - 1) * 16 - 8);
  B.flyer(176, 7, 28);

  // --- car 7: a step up, spikes and a golden poop -----------------------------------------------
  B.raise(182, 186, 1);                       // (gap 180-181)
  B.raise(187, 205, 2);
  B.golden(190, 8, 14);
  spikesOn(195, 196, 2);                      B.coinArc(194, 4, 8, 3);
  B.sitter(192, 3, G - 2 - 1);
  B.saw(199, 'x', 20, 0.05, 2.0, (G - 2) * 16 - 8);
  B.sitter(203, 2, G - 2 - 1);

  // --- car 8: stepping back down, a second checkpoint before the last coupling ---------------
  B.raise(209, 224, 1);                       // (gap 206-208)
  B.flyer(215, 7, 30);
  B.coinRow(218, 9, 2);

  // --- the locomotive: the last stretch is the coal tender, cab and boiler of a steam engine; the flag is on the boiler --------------------------------------------------------------------
  B.raise(227, 239, 1);                       // (gap 225-226) the locomotive stands one tile higher, level with the last freight car
  // the coal heap in the tender: a staircase of coal up towards the flag (the pole is far taller than one jump)
  [[227, 2], [228, 3], [229, 4], [230, 5], [231, 6], [232, 7]].forEach(([c, h]) => B.raise(c, c, h));        // (heights from the old floor row: 1 to 6 tiles above the new roof)
  B.coinRow(228, B.G - 5, 1); B.coinRow(230, B.G - 7, 1); B.coinRow(232, B.G - 9, 1);
  B.sitter(231, 1, G - 7);                    // the blue fella (moved here from car 8) sits on the step before the top: jump over him to reach the flag
  B.rareWalker('railfella', 80, B.G - 1, 3);     // the rare Rail Fella (about 1 run in 10): a gold-lit walker on the roof; stomp or shoot him 3 times
  // swinging iron weights hanging from the car roofs, over two plain stretches of roof
  B.swing(102, G - 1, 4, 0.9, 0.04, 0.5, 'ball');
  B.swing(220, G - 1, 4, 0.9, 0.04, 0, 'ball');
  B.goal(236, 4);

  // what each stretch of floor is, for the artwork (game.js draws coaches / freight cars / platforms from this)
  const out = B.build();
  out.coal = { from: 227, to: 232 };            // tiles above the floor in these columns are drawn as lumps of coal
  out.cars = [
    { from: 0, to: 13, style: 'platform' }, { from: 16, to: 39, style: 'coach' }, { from: 43, to: 66, style: 'freight' },
    { from: 70, to: 95, style: 'coach' }, { from: 99, to: 118, style: 'freight' }, { from: 122, to: 147, style: 'coach' },
    { from: 151, to: 179, style: 'freight' }, { from: 182, to: 205, style: 'coach' }, { from: 209, to: 224, style: 'freight' },
    { from: 227, to: 239, style: 'loco' }
  ];
  out.walkerSize = { w: 12, h: 22 };                  // the train fellas are tall (22x26 sprite)
  FR.LEVELS = FR.LEVELS || [];
  FR.LEVELS.push(out);
})(typeof window !== 'undefined' ? window : globalThis);
