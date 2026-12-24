/*
 * levelviper.js - LEVEL 11, VIPER BOSS: the final boss. One screen, inside a snake charmer's basket (the charmer sits above the rim, playing his flute).
 * You always have your poops. The viper lives under the floor:
 *   - the dust and the little rumble show where he comes up. POP-UPS (2-3 per round): he shoots up, hangs there for a split second - shoot him NOW - and sinks.
 *   - then THE STRIKE: a bigger rumble, he rises, coils (shaking) and LEAPS at you. A bite costs a life: jump it or run out from under it.
 *   - he lands in his attack pose and SPITS VENOM. You can't shoot a venom glob down. A hit costs no life but makes you GROGGY (slow) for 2.5 s,
 *     which makes the next leap harder to dodge. He stays exposed while he spits and recovers - hit him then.
 *   - lower health = shorter warnings, more pop-ups and more venom.
 * TWEAKS (all in the B.viper({...}) call below, one number per phase where it says so): hp, script (the actions of each round: pop, dbl, under, chase), closeRange, warn, popUp, hidden, strikeWarn, coil, windup, globs, recover,
 * venomSpeed, groggySecs, groggyMul, restartOnDeath (false = his health stays down when you die). Every setting is explained in js/viper.js.
 * ART: assets/viper.png (4 frames of 144x96: 0 attack pose facing right | 1 coiled, facing left | 2 coiled, facing right | 3 the leap, facing left),
 *      assets/bg_viper.png (480x288 basket), assets/viper_front.png (the rope rim + wall + floor with the sky cut out: the charmer sits between the two),
 *      assets/charmer.png (the snake charmer), assets/tiles_viper.png (the ground tiles are invisible: the picture has the floor). Music: assets/music/viper.mp3 (falls back to the boss song).
 * The drawing is in js/game.js (drawViper...), the rules in js/viper.js.
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  // the view is zoomed OUT (480x288) like the tire level; the floor is the ground row (y = 256)
  const B = new FR.Builder('LEVEL 12', 30, 18, { theme: 'viper', sub: 'VIPER BOSS', bossId: 'boss_viper', music: 'viper', timeLimit: 420, view: { w: 480, h: 288 } });
  const G = B.G;

  B.ground(0, 29).start(3);

  // a few poops on the floor (extra score / an extra life), clear of where he usually comes up
  B.coinRow(6, G - 1, 2);
  B.coinRow(13, G - 1, 3);
  B.coinRow(22, G - 1, 2);

  B.secret('viperfella', 3, G - 4, 16);              // the hidden viper fella (about 1 run in 10), floating at the left edge
  B.viper({ hp: 28, floor: G * 16 });

  FR.LEVELS = FR.LEVELS || [];
  FR.LEVELS.push(B.build());
})(typeof window !== 'undefined' ? window : globalThis);
