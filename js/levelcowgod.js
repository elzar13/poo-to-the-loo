/*
 * levelcowgod.js - LEVEL 13, THE COW GOD: the very last boss. One screen (the view is zoomed OUT like the tire and viper levels: 480x288).
 * He sits in the background with six arms. He fires a different power from each hand (you just dodge), then SLAMS a fist down - shoot the fist while it is down
 * to break that arm. Six arms, then the head. Everything about the fight is explained at the top of js/cowgod.js; every number is one line in the B.cow({...}) call below.
 * TWEAKS: armHp (poop hits per arm, 12), headHp (12), stay (frames a fist stays down: 210/180/150), gap and cool (time between attacks), slamWarn, script (which arms attack, in which order),
 *         restartOnDeath (true = dying brings every arm back).
 * ART: assets/cow_body.png (the god, 135x200), assets/cow_arms.png (6 arms, 82x66 each: fire | disc | mace | lightning | water | gas, shoulder end on the LEFT),
 *      assets/cow_fists.png (the 6 slam fists, 48x112 each, same order), assets/bg_cowgod.png (480x288 arena, the floor is at y=256). Music: assets/music/cowgod.mp3 (falls back to the boss song).
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  const B = new FR.Builder('LEVEL 13', 30, 18, { theme: 'cowgod', sub: 'THE COW GOD', bossId: 'boss_cowgod', music: 'cowgod', timeLimit: 420, view: { w: 480, h: 288 } });
  const G = B.G;

  B.ground(0, 29).start(3);

  // a few poops on the floor (extra score / an extra life)
  B.coinRow(7, G - 1, 2);
  B.coinRow(14, G - 1, 3);
  B.coinRow(23, G - 1, 2);

  B.secret('cowfella', 3, G - 4, 16);                // the hidden cow god fella (about 1 run in 10), floating at the left edge
  B.cow({ floor: G * 16 });

  FR.LEVELS = FR.LEVELS || [];
  FR.LEVELS.push(B.build());
})(typeof window !== 'undefined' ? window : globalThis);
