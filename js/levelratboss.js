/*
 * levelratboss.js - LEVEL 5, BOSS: the Rat King, in the sewers.
 * A short corridor (grab the golden poop!), then a one-screen arena with three levels of ground:
 *   the FLOOR (where he charges), the MIDDLE platforms (safe from his charge) and a TOP platform.
 * How the fight goes:
 *   - He paws the ground ("!"), then CHARGES across the floor. Jump over him, or hop up on a platform.
 *   - He slams into the wall and is STUNNED (dizzy stars): shoot him with poop, or drop through a platform (press Down)
 *     and stomp him. Goo shakes loose from the pipes when he hits the wall - watch the ceiling.
 *   - From 3/4 health he bounces off the wall and charges straight back, and whistles rats out of the wall pipes. Below half health he also FLOODS the arena - get up on the platforms!
 * DOUBLE BOSS: when the Rat King falls the level seems to be over (score panel and all) - but it is a fake-out: the panel cracks and THE EYE
 *   bursts out, floating around firing red lasers (see updateEye() in js/engine.js). It is only vulnerable while its eye is open (after it fires).
 * (BOSS tweaks: hp in the B.boss({...}) call; the rest is in updateRat() in js/engine.js.)
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  const B = new FR.Builder('LEVEL 6', 48, 14, { theme: 'sewerboss', sub: 'RAT KING', bossId: 'boss_ratking', music: 'ratboss', timeLimit: 440 });
  const G = B.G;

  B.ground(0, 47).start(2);       // (all the way to the last column: the camera slides right when the boss falls, and a gap there looked wrong)

  // corridor
  B.coinRow(5, 10, 4);
  B.checkpoint(10);
  B.golden(13, 10, 0);                  // the golden poop: in this level it lasts the whole fight

  // arena (columns 16-39 = exactly one screen)
  B.oneway(17, 21, 9);                  // middle platforms (the flood stops just below these)
  B.oneway(34, 38, 9);
  B.oneway(25, 30, 6);                  // top platform
  B.coinRow(18, 8, 3); B.coinRow(35, 8, 3); B.coinRow(26, 5, 4);

  B.secret('piraterat', 23, 6, 40);                // the hidden pirate rat (about 1 run in 15): floats above the arena
  B.boss({ type: 'rat', name: 'RAT KING', col: 33, arena: [16, 39], door: [], hp: 16, floodRow: 9, highFloodRow: 7, highFlood: false, swimStomp: true, phase2: { hp: 48, name: 'THE EYE' } });

  FR.LEVELS = FR.LEVELS || [];
  FR.LEVELS.push(B.build());
})(typeof window !== 'undefined' ? window : globalThis);
