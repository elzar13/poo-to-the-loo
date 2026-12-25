/*
 * levelsky.js - LEVEL 7: SKY HIGH (a flying shoot-'em-up on the magic carpet; the engine part is js/sky.js).
 * The screen scrolls by itself. Fly anywhere on screen (arrows), poops fly straight ahead (hold the fire button = rapid fire).
 * Grab poops, dodge the bullets, shoot the birds (1 hit), jets (2 hits) and balloon gunners (3 hits).
 * At the end the BIG RIG (an 18 wheeler) boss arrives: it shoots soap and bubbles and CHARGES across the screen (dodge its lane). Beat it to clear the level. Dying sends you back to the last checkpoint (screen position).
 * HOW TO EDIT: at(camX, y, type) puts a foe that enters the right edge when the screen is at camX (y = pixels from the top, 36-190).
 *   run(camX, y, n)/wave(...) paint poop lines. The B.sky({...}) call has speed (px per frame), bossCam (where the screen stops) and bossHp.
 * PLACEHOLDER art: assets/bg_flight.png (1536x224), skytrainfella.png (2 frames 48x54; the winged garbage bags use the normal flyer.png), skydragon.png (the dragon gunners, 46x40), skytruck.png (the boss, 96x34), skysoap.png (their ammo, 20x16). All face LEFT.
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  const BOSS_CAM = 3400, VW = 384;
  const B = new FR.Builder('LEVEL 9', 245, 14, { theme: 'flight', sub: 'SKY HIGH', music: 'sky', bossId: 'boss_bigrig', timeLimit: 320 });
  B.sky({ holdGap: 18, tapGap: 5, speed: 0.8, lifeEvery: 60, bossCam: BOSS_CAM, bossHp: 70 });
  B.start(2);
  B.rareFoe('golddragon');                         // about 1 run in 100 one of the dragon gunners is GOLD: shoot him down to unlock the gold dragon

  const at = (camX, y, type) => B.foe(camX + VW + 16, y, type);
  const coinAtPx = (wx, y) => B.coin(Math.floor(wx / 16), Math.floor(y / 16));
  const run = (camX, y, n, gap) => { for (let i = 0; i < n; i++) coinAtPx(camX + VW + 40 + i * (gap || 16), y); };                              // a straight line
  const wave = (camX, y, n, amp) => { for (let i = 0; i < n; i++) coinAtPx(camX + VW + 40 + i * 16, y + Math.sin(i * 0.7) * (amp || 22)); };    // a wavy line

  // A: warm-up - just poops and one lazy bird
  run(40, 110, 8); wave(260, 124, 12, 10);
  at(330, 56, 'bird');
  run(380, 140, 6);

  // B: birds in a row, then more
  at(600, 70, 'bird'); at(640, 120, 'bird'); at(680, 170, 'bird');
  wave(640, 152, 10, 8);                                                                           // (a calm lane between the birds)
  at(820, 100, 'bird'); at(850, 150, 'bird'); at(880, 100, 'bird');
  run(850, 60, 8);
  B.powerup(Math.floor((1000 + VW + 40) / 16), 8, 14);                                            // a visa shield

  // C: balloon gunners
  at(950, 60, 'balloon'); at(1000, 165, 'balloon');
  wave(960, 112, 12, 10);
  B.skyCp(1180);
  at(1250, 90, 'jet'); at(1330, 150, 'jet');
  run(1250, 200, 10); run(1400, 40, 6);

  // D: balloon wall with birds weaving between them
  at(1500, 56, 'balloon'); at(1540, 112, 'balloon'); at(1580, 168, 'balloon');
  at(1620, 84, 'bird'); at(1660, 140, 'bird'); at(1700, 84, 'bird');
  wave(1560, 152, 10, 4);                                                                         // (the gap between the balloons)

  // E: V of birds, then jets
  at(1900, 110, 'bird'); at(1930, 90, 'bird'); at(1930, 130, 'bird'); at(1960, 70, 'bird'); at(1960, 150, 'bird');
  run(1960, 110, 8);
  at(2060, 100, 'jet'); at(2100, 170, 'jet'); at(2160, 60, 'jet');
  B.skyCp(2200);
  B.powerup(Math.floor((2280 + VW + 40) / 16), 9, 14);
  wave(2080, 124, 12, 22);                                                                        // (earlier and flatter than before: it used to run straight through the crossfire)

  // F: crossfire
  at(2400, 60, 'balloon'); at(2400, 170, 'balloon');
  at(2440, 110, 'jet'); at(2500, 140, 'jet'); at(2560, 80, 'jet');
  at(2600, 100, 'bird'); at(2630, 150, 'bird'); at(2660, 60, 'bird'); at(2690, 120, 'bird');
  run(2450, 200, 5); run(2650, 40, 8);
  B.skyCp(2750);

  // G: gauntlet
  at(2850, 60, 'balloon'); at(2900, 120, 'balloon'); at(2950, 175, 'balloon');
  for (let i = 0; i < 6; i++) at(3000 + i * 36, 60 + i * 24, 'bird');
  at(3040, 160, 'jet'); at(3110, 90, 'jet'); at(3170, 150, 'jet');
  wave(2900, 118, 14, 14);

  // H: breather before the boss
  B.powerup(Math.floor((3260 + VW + 40) / 16), 8, 14);
  run(3200, 100, 8); run(3260, 150, 7);   // (7, not 8: the 8th poop sat past the right edge of the locked boss screen and could never be reached)

  FR.LEVELS = FR.LEVELS || [];
  const out = B.build();
  // Poops that sat right in a bird / jet / balloon lane (or at the very top edge where a foe enters) were missed by the expert test pilot in 20-65% of runs, so they were taken out:
  // the golden poop (every poop) is a fair ask now. (The boss part is untouched.)
  const DROP = new Set('119,2 86,7 96,7 97,7 183,12 167,9 43,8 44,8 158,9 164,6 110,12 149,6 75,9 86,3 157,8 74,9 83,3 84,3 85,3 79,3 80,3 81,3 82,3 111,12 150,6 159,8 160,8'.split(' '));
  out.coins = out.coins.filter((c) => !DROP.has(c.col + ',' + c.row));
  FR.LEVELS.push(out);
})(typeof window !== 'undefined' ? window : globalThis);
