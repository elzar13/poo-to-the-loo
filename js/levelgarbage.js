/*
 * levelgarbage.js - LEVEL 12: TRASH MAHAL. A normal run-and-jump level through a rubbish tip in front of the Taj Mahal.
 * The tables are turned: now THEY throw poop at YOU.
 *
 *  - GARBAGE HEAPS (B.trash): a pile of bags and bottles for a floor. Walking through it slows you down (like the deep snow of level 6).
 *  - THROWERS (B.thrower): fellas in three colours who stand their ground and lob poop at where you are heading (hammer-bro style: they wind up,
 *    throw, and now and then hop). Stomp them or shoot them. A poop of yours that meets a poop of theirs cancels both.
 *    The golden poops (B.golden) are the payback: they give you the poop blaster for 12 seconds.
 *  - TOXIC VENTS (B.vent): a grate in the ground bubbles, then puffs a column of poison gas. Jump it or wait for it to clear.
 *  - MURKY WATER PITS: gaps in the ground (the water is drawn by the theme 'trash'); the big one has floating pallets to hop across.
 *
 * Tweaks: how often they throw = `period` in B.thrower(col, row, skin, { period: 120 }); how far they see you = `range` (px);
 * the defaults for the whole level are in `throwerCfg` below. Vents: B.vent(col, period, phase, { warn: 50, dur: 64, maxH: 44 }).
 * Art: assets/bg_trash.png (the 4 Taj pictures side by side, spread over the level), assets/tiles_trash.png (11 tiles: the usual 7, 2 spare, then
 * 2 garbage heaps), assets/thrower.png (3 fellas, 40x32 frames, facing right).
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  const B = new FR.Builder('LEVEL 10', 252, 14, {
    theme: 'trash', music: 'trash', sub: 'TRASH MAHAL', timeLimit: 300,
    hint: 'THEY THROW POOP NOW  -  GARBAGE SLOWS YOU  -  DODGE THE GAS',
    throwerCfg: { range: 210, period: 120, windup: 26 }
  });
  const G = B.G;   // ground row (12)

  // --- A. the welcome heap: one small pile to learn the slowdown, a golden poop, and the first fella ----------
  B.ground(0, 37).start(2);
  B.coinRow(6, 10, 3);
  B.trash(11, 16);             B.coinArc(11, 6, 10, 2);
  B.coinRow(19, 10, 2);
  B.golden(22, 8, 14);         // payback time
  B.coinRow(26, 10, 2);
  B.thrower(31, G - 1, 0);     // the first fella is far away, so you see the poop coming
  B.coinArc(37, 5, 9, 2);   // over the first pit (cols 38-40)

  // --- B. first pit of murky water, then a heap with a vent, and a fella on a ledge --------------------------
  B.ground(41, 72);
  B.coinRow(43, 10, 2);
  B.trash(46, 54);             B.vent(50, 170, 0);
  B.coinArc(47, 6, 9, 2);
  B.raise(58, 62, 2);          B.thrower(60, G - 2 - 1, 1);
  B.coinRow(58, 8, 3);
  B.coinRow(66, 10, 3);
  B.coinArc(70, 5, 9, 2);

  // --- C. the vent yard: two gas vents in a heap, then a green fella behind them --------------------------------
  B.ground(76, 112);
  B.checkpoint(79);
  B.trash(82, 96);             B.vent(85, 150, 0);   B.vent(91, 150, 75);
  B.coinArc(83, 5, 10, 2);     B.coinArc(89, 4, 10, 2);
  B.powerup(94, 8);
  B.thrower(103, G - 1, 2);
  B.coinRow(99, 10, 3);
  B.coinArc(110, 6, 9, 2);

  // --- D. the big pit: hop across floating pallets while a fella throws at you from the far bank ---------------
  B.oneway(115, 117, 10);      B.coinRow(115, 8, 3);
  B.oneway(120, 122, 10);      B.coinRow(120, 8, 3);
  B.oneway(125, 126, 10);      B.coinRow(125, 8, 2);
  B.ground(128, 172);
  B.thrower(133, G - 1, 1, { period: 140 });
  B.checkpoint(110);           // (before the pit, so a respawn is never right next to the fella on the far bank)

  // --- E. the long heap: vents, a white fella up on a ledge and a green one at the end ----------------------------
  B.trash(136, 152);           B.vent(138, 140, 0);  B.vent(144, 140, 70);  B.vent(150, 140, 35);
  B.raise(140, 143, 2);        B.thrower(141, G - 2 - 1, 0);
  B.coinRow(140, 8, 4);        B.coinArc(145, 4, 10, 2);
  B.golden(147, 8, 14);
  B.coinRow(155, 10, 3);
  B.thrower(160, G - 1, 2);
  B.coinArc(164, 6, 9, 2);

  // --- F. second pit, the gauntlet (a golden poop, two fellas, three vents) --------------------------------------
  B.ground(176, 211);
  B.checkpoint(179);
  B.golden(181, 8, 14);
  B.coinRow(177, 10, 2);
  B.trash(184, 204);           B.vent(188, 130, 0);  B.vent(194, 130, 65);  B.vent(200, 130, 30);
  B.thrower(191, G - 1, 0, { period: 110 });
  B.raise(205, 209, 2);        B.thrower(207, G - 2 - 1, 1);
  B.coinArc(185, 5, 10, 2);    B.coinArc(196, 4, 10, 2);   B.coinRow(205, 8, 4);

  // --- G. the home stretch to the Taj: one more pit, a last heap with vents, two fellas and the flag --------------
  B.ground(215, 251);
  B.checkpoint(217);
  B.coinArc(212, 5, 9, 3);
  B.trash(220, 238);           B.vent(223, 130, 0);  B.vent(229, 130, 65);  B.vent(235, 130, 30);
  B.thrower(226, G - 1, 2);    B.thrower(238, G - 1, 1, { period: 110 });
  B.coinArc(221, 5, 10, 2);    B.coinArc(231, 4, 10, 2);
  B.raise(244, 251, 1);
  B.coinRow(243, 9, 3);
  B.secret('mahalfella', 88, 8, 30);             // the rare Mahal fella (about 1 run in 10), floating over the long flat stretch
  B.waterSecret('seaserpent', [[38, 40], [73, 75], [113, 127], [173, 175], [212, 214]]);   // the rare serpent (about 1 run in 10) lurks in ONE of these pits (cols from-to); fall in THAT pit to unlock him
  // swinging lumps of spiked scrap on chains, over the long plain stretches of the Mahal's floor
  B.swing(45, G, 4, 0.75, 0.04, 0, 'junk');   // before the first vent heap (not above its gas), with the run-up after the pit
  B.swing(90, G, 4, 0.9, 0.04, 1.0, 'junk');
  B.swing(152, G, 4, 0.9, 0.04, 2.2, 'junk');
  B.swing(185, G, 4, 0.9, 0.04, 0.4, 'junk');
  B.goal(248, 6);

  FR.LEVELS = FR.LEVELS || [];
  FR.LEVELS.push(B.build());
})(typeof window !== 'undefined' ? window : globalThis);
