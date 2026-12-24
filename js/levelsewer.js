/*
 * levelsewer.js - LEVEL 4: the sewers. A walkway runs along a tunnel full of murky green water; the pits are the
 * water channels (you can't swim - fall in and you lose a life). Rats patrol the walkways, toxic goo drips from the
 * ceiling pipes (touch it and you lose a life), pipes make floating platforms, rotten grates crumble, and there are rusty spikes, pop-up steam traps and
 * spinning grinder blades.
 *
 * PLACEHOLDER ART until your own pictures arrive: assets/bg_sewer.png (1536x224), tiles_sewer.png (7-tile sheet like
 * tiles2.png), walker_sewer.png (rats, 3 frames of 20x24).
 * Swap them by overwriting those files (same names/sizes) or edit themes.sewer in assets/manifest.js.
 *
 * Grid: 16px tiles, 14 rows (row 12 = walkway, row 13 = the wall under it).
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  const B = new FR.Builder('LEVEL 5', 220, 14, { theme: 'sewer', sub: 'THE SEWERS', timeLimit: 220, music: 'sewer' });
  const G = B.G;
  const spikesOn = (c0, c1, h) => { for (let c = c0; c <= c1; c++) B.set(c, G - h - 1, FR.TILE.SPIKES); };

  // --- A: the manhole you fell through - an easy walkway to get used to the dark -----------------------------
  B.ground(0, 30).start(2);
  B.coinRow(6, 10, 3);
  B.walker(12);
  B.drip(16, 170, 0);
  B.raise(19, 20, 1);
  spikesOn(26, 26, 0);

  // --- B: first water channel, then a pipe run overhead -------------------------------------------------------
  B.ground(34, 58);                           // (channel 31-33)
  B.oneway(39, 45, 9);                        B.coinRow(41, 8, 3);
  B.golden(43, 7, 14);
  B.walker(38);
  B.drip(36, 160, 20); B.drip(47, 160, 90);
  B.drip(55, 150, 40);
  B.plate(51, 53);                            B.coinRow(51, 9, 3);
  B.walker(56);

  // --- C: rotten grates over the water ---------------------------------------------------------------------------
  B.crumble(59, 63, G);                       // (channel 59-63, but the grate holds for a moment)
  B.coinArc(59, 5, 9, 2);
  B.ground(64, 92);
  B.raise(68, 72, 1);                         B.raise(73, 77, 2);
  spikesOn(70, 71, 1);
  B.walker(66);
  B.drip(69, 150, 0); B.drip(79, 150, 75); B.drip(87, 140, 30);                               B.walker(75, G - 2 - 1);
  B.saw(82, 'y', 24, 0.045, 0, 168);
  B.walker(89);

  // --- D: wide channel with floating pipes ----------------------------------------------------------------------
  B.oneway(94, 96, 12); B.oneway(98, 100, 12);  // (channel 93-101: hop pipe to pipe)
  B.coinRow(94, 10, 3); B.coinRow(98, 10, 3);
  B.powerup(97, 6);
  B.drip(96, 130, 0);
  B.ground(102, 130);
  B.checkpoint(104);
  B.towers(108, [2, 3, 2]);                   B.coinRow(108, 6, 3);
  B.walker(113);
  B.drip(111, 150, 10); B.drip(117, 150, 85);
  spikesOn(120, 121, 0);
  B.walker(126);
  B.golden(124, 7, 14);

  // --- E: long grinder walkway ------------------------------------------------------------------------------------
  B.ground(134, 166);                         // (channel 131-133)
  B.saw(140, 'x', 24, 0.05, 0, (G - 1) * 16 - 8);
  B.plate(145, 147);
  B.walker(143);
  B.drip(137, 140, 0); B.drip(149, 140, 70);
  B.oneway(150, 155, 9);                      B.coinRow(151, 8, 3);
  B.walker(158);
  B.drip(153, 130, 40); B.drip(160, 130, 105);
  B.saw(162, 'x', 20, 0.05, 1.5, (G - 1) * 16 - 8);
  B.checkpoint(164);
  B.secret('fella', 152, 6, 34);                       // the secret fella (about 1 run in 10), floating over the grinder walkway

  // --- F: the last channels and the way out (a ladder up to the street: the flag) ----------------------------------
  B.crumble(167, 169, G);                     // (channel 167-169)
  B.ground(170, 186);
  B.raise(174, 178, 1);                       spikesOn(176, 177, 1);
  B.walker(172);
  B.drip(172, 150, 0); B.drip(181, 150, 75);
  B.walker(184);
  B.oneway(188, 190, 12);                     B.oneway(192, 194, 12);   // (channel 187-194)
  B.coinRow(188, 10, 3); B.coinRow(192, 10, 3);
  B.ground(195, 219);
  B.walker(199);
  B.drip(196, 140, 0); B.drip(202, 140, 70); B.drip(210, 140, 35);
  B.raise(203, 207, 1); B.raise(208, 212, 2);
  B.coinArc(204, 5, 8, 2);
  // swinging rusty weights on chains from the pipes, over two plain stretches of tunnel floor
  B.swing(114, G, 4, 0.9, 0.04, 0, 'rust');
  B.swing(195, G, 4, 0.9, 0.04, 2.0, 'rust');
  B.goal(216, 4);

  FR.LEVELS = FR.LEVELS || [];
  B.squad('sewerrat', 'walker', 'SEWER RATS', 'RAT PACK DOWN!');                // stomp or shoot EVERY rat in the sewers to unlock the SEWER RAT in the collection
  const out = B.build();
  out.walkerSize = { w: 12, h: 20 };          // the rats are tall (they stand on their hind legs)
  FR.LEVELS.push(out);
})(typeof window !== 'undefined' ? window : globalThis);
