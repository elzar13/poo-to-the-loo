# FUNK RUNNER - THE MASTER EDITING GUIDE

Everything you can change yourself, and exactly where. No programming needed: open the file in Notepad (or any text editor), change the value, save, refresh the game (Ctrl+F5 if you still see the old version).
**Make a copy of the folder first** if you are nervous. If something breaks, undo your last change.

Text rules: the game's font is ALL CAPS and supports A-Z 0-9 and  . , : ! ? - _ ' / + * > < = ( )
An apostrophe inside quoted text must be written `\'` (for example `'DON\'T'`), or just avoid apostrophes.

---------------------------------------------------------------------------------------------------

## 1. THE MAIN SETTINGS  ->  `js/config.js`

| Setting | What it does |
|---|---|
| `title`, `subtitle` | The words on the title screen (only used if there is no `assets/title.png`) |
| `pickupName` | What the collectibles are called ("POOPS") |
| `pickupColor` | Colour of the puff when you grab one |
| `levelSelect` | `true` = L on the title screen opens a level picker, and `?level=5` jumps to a level. Set `false` before publishing if you do not want people skipping around |
| `lives` | Starting lives (3) |
| `extraLifeEvery` | Poops needed for +1 life (20). `0` = off. The Sky High level has its own number (see section 4) |
| `lifeCap` | Most lives you can hold at once (6) |
| `blasterSeconds` | How long the golden poop lets you shoot (12) |
| `shieldSeconds` | How long the visa shield lasts (5) |
| `timeLimit` | Default seconds per level (180). Most levels set their own, see section 4 |
| `secretChance` | Odds a secret fella shows up in a run: `0.1` = 1 in 10, `1` = always, `0` = never |
| `collection` | The collection page entries, see section 2 |
| `musicVolume`, `sfxVolume`, `startMuted` | Default sound levels |
| `parallax` | How much the background drifts as you run (0 = still) |
| `leaderboard.mode` | `'auto'` = shared online scores if the server answers, `'local'` = this browser only |
| `leaderboard.maxNameLength`, `topN` | Name length (10) and how many scores are kept (10) |

---------------------------------------------------------------------------------------------------

## 2. THE COLLECTION PAGE AND SECRET FELLAS  ->  `js/config.js` -> `collection`

Each entry is one line:

```js
{ id: 'fella', sprite: 'fella', art: 'fella_big', name: 'SEWER FELLA', quote: 'YOUR QUOTE HERE.', where: 'FOUND IN THE SEWERS', hint: 'RARELY SEEN IN THE SEWERS...' }
```

* **Change freely:** `name` (title), `quote` (the description), `where` (small line at the bottom), `hint` (teaser while he is still locked).
* **Optional:** add `chance: 0.05,` to give that one fella his own odds (instead of `secretChance`).
* **Do not change:** `id`, `sprite`, `art` (they connect the entry to its pictures and to its spot in a level).

**Swap a fella's picture:** replace the files in `assets/`:
`fella.png` (small, in the level, 29x30) and `fella_big.png` (big, collection page, 53x56) for the sewer fella; `treefella.png` (30x34) and `treefella_big.png` (56x63) for the tree fella. Same names = automatic. Transparent PNG.

**Move a fella inside his level:** the line `B.secret('fella', 152, 6, 34);` in `js/levelsewer.js` (and `B.secret('treefella', 100, 7, 22);` in `js/level1.js`).
The numbers are: column (left to right, one tile = 16 px), row (top to bottom, row 12 = the ground), and how many pixels he drifts sideways.

**Add a brand-new secret fella (needs me or a little care):**
1. Put his two pictures in `assets/` (small + big).
2. In `assets/manifest.js`, copy the two `treefella` lines under `sheets:` and rename them (set the right pixel width/height).
3. In `js/config.js` copy a `collection` entry and give it a new `id`, `sprite`, `art`, `name`, etc.
4. In the level file add `B.secret('yourid', col, row, range);`.
Test it any time with `index.html?level=4&secret=yourid`  (`?secret=1` forces every fella in that level).

**Points for finding one:** `this.secretPoints = 2500` in `js/engine.js` (search for `secretPoints`).
**Reset your own collection** (to test again): open the browser console (F12) and run `localStorage.removeItem('funkrunner.collection')`.

---------------------------------------------------------------------------------------------------

## 3. LEVEL ORDER AND NAMES

The order is the order of the `<script src="js/level....js">` lines in `index.html`:

| # | File | Level |
|---|---|---|
| 1 | `level1.js` | Jungle temple |
| 2 | `level2.js` | Downtown (city) |
| 3 | `level3.js` | COBRA CHICKEN |
| 4 | `leveltrain.js` | On the rails (train) |
| 5 | `levelsewer.js` | The sewers |
| 6 | `levelratboss.js` | RAT KING (double boss) |
| 7 | `levelinvaders.js` | Bathroom Invaders (bathtub + eye) |
| 8 | `levelwinter.js` | Bear chase (winter) |
| 9 | `levelsky.js` | Sky High (flying) |
| 10 | `levelgarbage.js` | TRASH MAHAL (garbage heaps, poop-throwing fellas, toxic vents) |
| 11 | `leveltires.js` | TIRE DODGE (the tire machine) |
| 12 | `levelviper.js` | VIPER BOSS (snake charmer's basket) |
| 13 | `levelcowgod.js` | THE COW GOD (six-armed cow god boss; the last level) |

The order is by theme: Toronto (downtown, goose, train), underground (sewers, rat king, bathroom), then winter, the sky, the junkyard and the Indian finale.

To reorder: move the lines around in `index.html` and change the `'LEVEL 7'` names at the top of each file to match (the order of the `<script>` lines is the play order; `tools/test.js` and `tools/_harness.js` have the same list on one line and some tests find levels by number).
To hide a level: delete its `<script>` line (the file can stay).

At the top of each level file there is a line like
`new FR.Builder('LEVEL 6', 200, 14, { theme: 'winter', sub: 'BEAR CHASE', timeLimit: 150 })`
* `'LEVEL 6'` = the name shown. `sub` = subtitle. `timeLimit` = seconds for that level (running out = game over).
* `music: 'sewer'` picks the music track (see section 6). Leave it out for the normal level music.
* The two numbers (200, 14) are the level length and height in tiles. Do not change the height.

---------------------------------------------------------------------------------------------------

## 4. TWEAKING DIFFICULTY (the most common requests)

| I want to... | File and what to change |
|---|---|
| Give a boss more or less health | **Rat King:** `hp: 16` in `levelratboss.js` (the second boss, The Eye, is `phase2: { hp: 24 ...}` on the same line). **Goose:** `hp: 12` in `level3.js`. **Bathtub:** `hp: 24` in `levelinvaders.js`. **Big rig (Sky High boss):** `bossHp: 70` in `levelsky.js` |
| Change the flying level's speed | `speed: 0.8` in the `B.sky({...})` line in `levelsky.js` (bigger = faster). `bossCam` = where the boss appears |
| Change the flying level's fire rate | `holdGap: 18` (frames between shots while HOLDING fire; bigger = slower) and `tapGap: 5` (fastest you can shoot by tapping) in the same `B.sky({...})` line. 60 frames = 1 second |
| Change 1UP cost in the flying level | `lifeEvery: 60` in the same `B.sky({...})` line |
| Make a level longer or shorter on the clock | `timeLimit:` in that level's `FR.Builder(...)` line |
| Make rats and other walkers faster | `speed: 0.45` near the top of `js/engine.js` (inside the `level.walkers.forEach`) |
| Make walkers tougher | In a level file's `FR.Builder(..., { ... })` options add `walkerHp: 2` (2 = two hits to beat them) |
| Add or remove an enemy | In the level file: `B.walker(col)`, `B.flyer(col, row, range)`, `B.saw(...)`, `B.swing(col, surfaceRow, ropeTiles, amp, speed, phase, kind)` (a swinging trap: kind = log, ball, junk or rust), `B.drip(...)`. Delete the line to remove it |
| Move or remove poops | `B.coin(col,row)`, `B.coinRow(col,row,howMany)`, `B.coinArc(...)` lines |
| Add a golden poop or visa | `B.golden(col,row,range)` / `B.powerup(col,row,range)` |
| Move a checkpoint | `B.checkpoint(col)` |
| Add or remove traps in the Bear Chase | `spk(col, col)`, `B.walker(col)` and `B.ground(...)` lines in `js/levelwinter.js` (run `node tools/test.js` afterwards: a simple runner must still clear it) |
| Turn the bear-falls-into-a-crevasse ending off, or change how it looks/sounds | `finale: false` in the `B.out.chase` line of `js/levelwinter.js`; `chaseFinale` in `js/chase.js`; sound `bearfall` in `js/audio.js` |
| Change how the Sky High bubbles look (shadow, outline) | `skyBullet` in `js/game.js` |
| Make the Bathroom Invaders boss easier/harder: tub size, when it splits, health of the halves, the harder first part | `bigScale`, `splitAt`, `splitHp`, `hp`, `harder` in the `B.boss(...)` line of `js/levelinvaders.js` |
| Turn the Rat King's high swimming flood off, or change how high it rises | `highFlood`, `highFloodRow`, `swimStomp` in the `B.boss(...)` line of `js/levelratboss.js` |
| TIRE DODGE (level 9): how long it lasts, how fast the tires come, which machine breaks first, whether dying restarts the stage | the `B.dodge({...})` call in `js/leveltires.js` (`stageSecs`, `period`, `speedMul`, `breakOrder`, `minGap`, `restartStage`; every setting is explained at the top of that file) |
| Check that the tire level is fair (a bot plays it) | `node tools/dodgebot.js` (set `H=20` for a bot with a short memory; `CFG='{"period":[170,95,48]}'` to try other settings) |
| Check that every poop can really be collected | `node tools/coinreach.js` |
| Move / remove the Bear Chase golden poop | the `B.golden(...)` line in `js/levelwinter.js` |
| Make the bear faster / slower, closer,  | the `B.out.chase = {...}` line at the bottom of `js/levelwinter.js` (`bearV`, `gap0`, `maxGap`) |
| Make snow slower / ice slipperier | `js/engine.js`, search for `snow ? 0.55` (snow speed) and `0.018` / `0.05` (ice friction / ice acceleration; lower = slipperier) |
| Change how the player feels | `PHYS = { ... }` near the top of `js/engine.js`: `runMax` (speed), `jumpV` (jump height, more negative = higher), `gravity`, `coyote`, etc. |
| Change points | `SCORE = { coin: 100, stomp: 200, perSecond: 10, perLife: 500 }` in `js/engine.js` |
| Sky High enemies | The list at the bottom of `levelsky.js`: `at(camX, y, 'bird' / 'jet' / 'balloon')`. `camX` = how far along the level (0 to 3400); `y` = height on screen (36-190). Bullet speeds and the boss attacks are in `js/sky.js` |

How the grid works: one tile is 16 px. `col` counts tiles from the left edge of the level, `row` counts down from the top. The ground is row 12 (grass) and row 13 (dirt).
The level files have comments at the top explaining their own sections, and each section is labelled (A, B, C...) so you can find the part you want.

---------------------------------------------------------------------------------------------------

## 5. SWAPPING ART  ->  the `assets/` folder

**Rule of thumb:** a file with the right name in `assets/` replaces the old picture. Keep the same size and number of frames (frames sit side by side in ONE row, characters face right unless noted). Transparent PNGs.

| File | What it is |
|---|---|
| `player.png` | The runner (6 frames of 24x24) |
| `walker.png`, `walker2.png`, `walker_sewer.png`, `walker_winter.png`, `walker_hockey.png` | Ground enemies per level theme |
| `flyer.png`, `flyer2.png` | Flying enemies |
| `coin.png` | The poop collectible |
| `visa.png` | Shield power-up |
| `buddy.png` | The guy who runs along with you in level 6 (36x37, smooth drawing, faces RIGHT). Turn him off or move him with `buddy` / `buddyAhead` in `levelwinter.js` |
| `bear.png` | The bear that chases you in level 6 (64x67, faces RIGHT) |
| `tiles*.png` | Ground and platform tiles per level (`tiles2.png` jungle/city, `tiles_sewer.png`, `tiles_winter.png`, `tiles_train.png`, `tiles_bath.png`, `tiles_boss.png`) |
| `bg_*.png` | Level backgrounds (`bg_sewer`, `bg_winter`, `bg_flight`, `bg_bath`, `bg_boss` (goose level), `bg_train`, `bg_city`...). A background wider than 384 px scrolls across the level |
| `title.png` | Optional full title-screen picture (384x224) |
| `ratking.png`, `eye.png`, `boss_ground.png`, `boss_fly.png`, `goalie.png` | Bosses |
| `skytrainfella.png`, `skydragon.png`, `skytruck.png`, `skysoap.png` | Sky High enemies, the 18 wheeler boss (96x34) and the soap bar they throw (20x16). They face LEFT. The bubbles are drawn by the game |
| `invaders.png`, `bathtub.png` | Bathroom Invaders |
| `dodger.png`, `tire.png`, `bg_tires.png`, `tiles_tires.png` | TIRE DODGE: the 3 launcher guys (6 frames of 56x40: blue, yellow, purple, each empty then tire-loaded, facing LEFT), the tire (18x18), the 480x288 dusk junkyard background and its tiles |
| `carpet.png` | The magic carpet |
| `fella*.png`, `treefella*.png` | The secret fellas (section 2) |

Blank templates to paint over are in `assets/templates/`. The exact frame sizes are listed in `assets/manifest.js` (`frameW` / `frameH`).

---------------------------------------------------------------------------------------------------

## 6. SWAPPING MUSIC AND SOUND EFFECTS  ->  `assets/manifest.js` and `assets/music`, `assets/sfx`

Music files (mp3), listed in `assets/manifest.js`:

| Key | Plays |
|---|---|
| `music_title` | Title, level select, scoreboard |
| `music_level` | Most levels |
| `music_city` | Level 2 |
| `music_sewer` | Level 4 |
| `music_ratboss` | The Rat King fight |
| `music_boss2` | The Eye (after the screen cracks) |
| `music_boss` | Goose, Bathtub and other boss fights |

To change a song: overwrite the mp3 with the same name (or point the manifest line at a new file name).
Tip: the songs in this zip are 128-160 kbps MP3s (about 42 MB in total). For a smaller game re-encode them lower: `ffmpeg -i in.mp3 -b:a 96k out.mp3`.
Sound effects are the `sfx_...` lines in the same manifest (jump, coin, stomp, hurt, win, ratdie, honk...). Put a wav or mp3 in `assets/sfx/` and point the line at it. Missing ones fall back to built-in synth sounds.
Remember: browsers only load audio when the game is served over http(s), not when you double-click `index.html`.

---------------------------------------------------------------------------------------------------

## 7. HANDY ADDRESS TRICKS (add to the end of the web address)

* `index.html?level=4` - jump straight to level 4 (practice, never on the leaderboard)
* `index.html?level=4&secret=1` - same, with the secret fella forced in
* `index.html?secret=treefella` - force just the tree fella

---------------------------------------------------------------------------------------------------

## 8. BEFORE YOU PUBLISH

1. The level picker only lists levels the player has already beaten in a run, so nobody can skip ahead. `levelSelect: false` in `js/config.js` turns the picker off completely. Run `?levels=none` / `?collection=none` once in your own browser to clear your test unlocks (they are per-browser, so players start fresh anyway).
2. Upload the whole folder (see README.md section 2 for the shared scoreboard in `api/`).
3. Delete the `_shelved` folder, `tools` and `README.md` if you want a lighter upload (the game does not need them).
4. Optional safety net: `node tools/test.js` re-checks all the rules and plays every level with a robot after you edit (needs Node installed).

---------------------------------------------------------------------------------------------------

## 9. EXTRA NOTES

* **Make one sound louder or quieter:** `sfxGain` in `js/config.js`, for example `sfxGain: { ratdie: 1.15, coin: 0.8 }` (1 = normal, 1.15 = 15% louder, 0.8 = 20% quieter). The name is the `sfx_...` key in `assets/manifest.js` without the `sfx_`. Refresh the game after changing it.
* **Level select:** it adapts to the number of levels by itself (two-line rows up to 7 levels, then one-line rows, then a scrolling list after 10), so adding levels never overflows the screen.

## The viper boss (LEVEL 11)
Everything about the fight is in `js/levelviper.js` (`B.viper({...})`). The numbers you will want: `hp` (poop hits to win, 24), `lunge` (frames of the leap, 48 - bigger = easier to dodge), `groggySecs` / `groggyMul` (how long and how slow venom makes you), `closeRange` (point-blank distance for double damage), `script` (what he does each round: `'pop'`, `'dbl'`, `'under'`, `'chase'`) and the three-value lists `chaseSpeed`, `puddleSecs`, `warn`, `popUp`, `hidden`, `strikeWarn`, `coil`, `windup`, `globs`, `recover`, `venomSpeed` (full health / under 2/3 / under 1/3; 60 frames = 1 second). Music: `assets/music/viper.mp3` (optional). Test it quickly with `?level=11`. Details are in README.md ("LEVEL 11").

## Menu items
The main menu rows (NEW RUN, LEVEL SELECT, COLLECTION, SCOREBOARD, OPTIONS) are in `titleItems()` in `js/game.js`; rename them by editing the `t:` text there. RESTART LEVEL (pause menu) and TRY AGAIN (game over) only appear for levels started from LEVEL SELECT.


## Hard run and credits
- Credits text: `credits` list in `js/config.js` (`'# '` prefix = yellow heading, `''` = blank gap). They play after the last level of a NEW RUN.
- Hard run = `hard: true` passed to `new FR.World(...)`; every checkpoint type checks `this.hard`. New checkpoint-like features should do the same.
- Hard scores: `mode: 'hard'` in `FR.Leaderboard.load/submit` and the POST/GET of `api/scores.php`.

## Trash Mahal (LEVEL 12)
Everything is in `js/levelgarbage.js`. Tweaks: a thrower's `period` (frames between throws, bigger = easier) and `range` (how close you must be); a vent's `period`, `warn` (bubbling before the gas, 50) and `dur` (gas, 64); `B.trash(a, b)` makes a slow garbage heap. Level order is the order of the `<script>` lines in `index.html`. Try it with `?level=12`. Details are in README.md ("LEVEL 12").

## The cow god (LEVEL 13)
Everything about the fight is in `js/levelcowgod.js` (`B.cow({...})`) and explained at the top of `js/cowgod.js`. The numbers you will want: `armHp` (poop hits per arm, 16), `headHp` (30), `stay` (how long a fist stays down, three values for the three phases), `gap` / `cool` (time between his attacks), `slamWarn`, and `script` (which arm attacks next). Replace `assets/bg_cowgod.png` (480x288, floor at y=256) with your own arena. Music: `assets/music/cowgod.mp3` (optional). Try it with `?level=13`. Details are in README.md ("LEVEL 13").



## SQUAD COLLECTIBLES (beat every enemy of a kind in a level)
In a level file: `B.squad('sewerrat', 'walker', 'SEWER RATS', 'RAT PACK DOWN!');` (id of a CONFIG.collection entry, enemy kind(s), the counter's name, the unlock banner). Stomp or shoot EVERY enemy of that kind to unlock it. While it is still locked the screen shows e.g. SEWER RATS 3/13 after each kill; once it is in the collection the counter stops. Sky High's train fellas work the same way (built into js/sky.js). To add one: a `collection` entry in js/config.js, its sheet (and optionally a big picture) in assets/manifest.js, and the `B.squad(...)` line.

## Checking your levels with the bots (node tools/...)
- `node tools/reachall.js` - walks and jumps through every level with the real physics and lists every poop, power-up and secret nobody can reach.
- `node tools/skyreach.js` - the same check for the flying level (Sky High).
- `node tools/levelbot.js --level 7 --skill avg --runs 3` - a bot plays the level for real (no god mode) and prints one JSON line per run: cleared or not, deaths, time, where it died.
  `--all` plays all 13 levels. Skills: `novice` (short sight, makes mistakes), `avg`, `expert`. Runs are seeded, so a run can be replayed with `--seed`.
  A level is beatable if the avg / expert bot clears it with no deaths; the novice bot's deaths and timeouts show how hard it is for a weaker player.

## Test links (add to the end of index.html)
- `?collection=all` unlocks every collection entry, `?collection=none` locks them all again. (It is saved in that browser, so use `none` before you hand it over.)
- `?credits=1` plays the credits right away (nothing is unlocked, and it goes back to the title when it ends).
- `?levels=all` unlocks every level in the level picker, `?levels=none` locks them again (players earn them by beating levels in a run; saved in that browser).
- `?unlock=1` unlocks the hard run, `?unlock=0` locks it. `?level=5` starts level 5. `?secret=<id>` forces a secret fella.
