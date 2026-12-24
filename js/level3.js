/*
 * level3.js - BOSS LEVEL (now the 10th and last level): the Canada goose (a.k.a. the cobra chicken).
 * A short corridor (grab the golden poop!), then a one-screen arena. Walk in and the goose wakes up, flies around
 * dropping droppings and feathers, gets tired, lands - that's when your poops hurt it. Beat it and the level ends - no flag.
 * (BOSS tweaks: hp, airTime, groundTime in the B.boss({...}) call below.)
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  const B = new FR.Builder('LEVEL 3', 48, 14, { theme: 'boss', sub: 'COBRA CHICKEN', bossId: 'boss_goose', music: 'boss', timeLimit: 270 });
  const G = B.G;

  B.ground(0, 47).start(2);       // (all the way to the last column: the camera slides right when the boss falls, and a gap there looked wrong)

  // corridor
  B.coinRow(5, 10, 4);
  B.checkpoint(10);
  B.golden(13, 10, 0);                  // the golden poop: in this level it lasts the whole fight

  // arena (columns 16-39 = exactly one screen). Two ledges to dodge eggs from.
  B.oneway(18, 21, 10);
  B.oneway(34, 37, 10);
  B.coinRow(19, 8, 2); B.coinRow(35, 8, 2);

  B.secret('ballfella', 28, 8, 60);                  // the hidden ball fella (about 1 run in 10), floating over the arena
  B.boss({ col: 33, arena: [16, 39], door: [], hp: 12, flyY: 44, airTime: 420, groundTime: 480 });

  FR.LEVELS = FR.LEVELS || [];
  FR.LEVELS.push(B.build());
})(typeof window !== 'undefined' ? window : globalThis);
