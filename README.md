# FUNK RUNNER

A two-level, Mario-style 8/16-bit platformer that runs in any browser. No build step,
no dependencies: just static files (plus one tiny optional PHP file for the shared scoreboard).

* Run, jump, stomp enemies, collect coins, dodge spikes / pop-up traps / saw blades / crumbling floors, reach the flag
* **Two levels** - a jungle temple, then downtown Toronto (coffee-cup walkers, angry geese). After the first flag, *Continue* goes straight to level 2 and the score carries over
* 3 lives and a 180-second clock *per level* (both refill for level 2), a checkpoint at the halfway point, score tally after each level
* Top-10 scoreboard with **one row per unique player name** (their best score)
* Funky chiptune music + sound effects, generated live - **no audio files required**
* All art is plain PNG files in `assets/` - replace any of them by dropping a new PNG in with the same name
* Works with keyboard, and on phones/tablets with on-screen buttons. Scales to any size.

---

## 1. Try it

**Easiest:** double-click `index.html`. Everything works except the *shared* scoreboard
(scores are then saved in that browser only), and optional audio files.

**Better:** serve the folder so it behaves like the real site:

```
cd funk-runner
php -S localhost:8000        # then open http://localhost:8000      (PHP gives you the shared scoreboard too)
# or:  python3 -m http.server 8000     (no shared scoreboard, browser-only scores)
```

Controls: **Arrows / WASD** move, **Space / W / Up / Z** jump (tap for a short hop, hold for a full jump - holding all the way up floats you ~15% higher), **hold left/right** for half a second and you start to speed up (up to 1.15x; let go or turn around to reset), **Shift / J / C** throw a poop (only while you have the golden-poop power), **P** pause, **M** mute, **F** fullscreen, **Enter** confirm.

---

## 2. Put it on your friend's website

Upload the whole `funk-runner` folder to the site (for example to `https://theirsite.com/game/`).

* **Link to it:** `<a href="/game/">Play!</a>`
* **Or embed it in a page:**

```html
<iframe src="/game/index.html" width="960" height="560"
        style="border:0;max-width:100%" allow="autoplay; fullscreen; gamepad" allowfullscreen></iframe>
```
The game keeps its shape and scales to whatever size you give it. (Click inside the frame once so it receives the keyboard.)

### The shared scoreboard
* If the host runs **PHP** (almost every normal web host does), `api/scores.php` stores the scores in
  `api/data/scores.json` automatically. The folder `api/` must be writable by the web server
  (on most hosts it already is; otherwise set it to `755`/`775`). The data folder is created and
  protected with an `.htaccess` file on first use. If the site is on nginx, add `location /game/api/data/ { deny all; }`.
* If the host is **static only** (GitHub Pages, Netlify drop, etc.) the game still works: it detects the missing
  server and keeps scores **in each visitor's own browser**. The scoreboard screen says which mode is active.
* **Unique players** = unique *names* (not case sensitive: "Sam" and "SAM" are the same person). Playing again only
  updates your row if you beat your own best. There are no accounts or passwords.
* Honest limit: the game runs in the visitor's browser, so a determined person can fake a score. `scores.php`
  rejects impossible scores (`MAX_SCORE` at the top of the file - a full 13-level run is worth roughly 100,000, so the cap is 250,000) but can't stop
  every cheat. Fine for friends; not for prize money.
* To wipe the board: delete `api/data/scores.json`.

---

## 3. Swapping in your own art and sound

> **Rule of thumb:** put a file in `assets/` with the right name and it replaces the placeholder. Missing files
> quietly fall back to the built-in placeholder, so you can swap things **one at a time**.
> (Your browser's developer console may show red "404" lines for files you haven't added yet - that's expected and harmless.)

Ready-to-paint templates of every placeholder are in **`assets/templates/`**. Copy one up into `assets/`, paint over it, done.
(Re-generate them any time with `node tools/export-templates.js`.)

**Sprite sheets are ONE ROW of frames, left to right.** Characters face **right** (the game mirrors them for left). Transparent PNGs.

| File | Frames (16x16 each) | Order |
|---|---|---|
| `player.png` | 6 | idle, run A, run passing, run B, jump, hurt |
| `walker.png` | 3 (24x12 here) | walk A, walk B, squished. **This zip: a little steam train** (set `frameW`/`frameH` in the manifest if you change the size) |
| `flyer.png` | 2 (20x19 here) | wings up, wings down. **This zip: a winged garbage bag** |
| `visa.png` | 1 | the **shield power-up** (it floats around the level and sparkles; the sparkle/glow effects are drawn by the game) |
| `coin.png` | any | the collectible. This zip ships a **floating poop** (4 frames of 16x34: bob + rising stink lines). The built-in coin is 3 frames of 16x16 (full, turning, edge-on). |
| `tiles.png` | 7 | grass top, dirt, brick, crumbling block, spikes, trap plate, floating platform |
| `objects.png` | 8 | checkpoint off, checkpoint on, pole segment, flag top A, flag top B, saw A, saw B, heart (lives icon) |
| `bg_sky.png` | 384x224 | sky, stretched to fill the screen |
| `bg_clouds.png` / `bg_far.png` / `bg_mid.png` | 256x224 | parallax layers that tile sideways (make left and right edges match) |
| `walker2.png` / `flyer2.png` | 3 / 2 | **level 2 only:** the red maple-leaf coffee cup (16x16, it hops along) and the goose (24x16 - see `frameW` in the manifest) |
| `tiles2.png` / `objects2.png` | 7 / 8 | **level 2 only:** same order as `tiles.png` / `objects.png` (sidewalk, brick wall, crate, cracked concrete, iron spikes, manhole trap, scaffold plank; Canadian flag on the goal) |
| `bg_city.png` | 384x224 | **level 2 only:** the Toronto skyline picture (same rules as `bg_sky.png`) |
| `title.png` *(optional)* | 384x224 | full title screen picture; replaces the default title art |

**The collectible (poops / coins / anything):** it is centred on its tile, so any frame size works. In `assets/manifest.js`
the `coin` line sets `frameW`/`frameH`, `anim` (the order frames play, e.g. `[0,1,2,3]`) and `speed` (game ticks per frame).
The on-screen name and the colour of the pick-up puff are `pickupName` and `pickupColor` in `js/config.js`.
**To get the classic coins back:** delete `assets/coin.png` and set `pickupName: 'COINS'`, `pickupColor: '#ffcd75'`.
Sound: the pick-up "ding" is `sfx/coin.wav` in the manifest - drop in a "plop" if you like.

**Using one big painted background instead of layers:** this zip already does it - `assets/bg_sky.png` is a full
384x224 night-jungle picture, and the three scrolling placeholder layers are switched off with `off: true` in
`assets/manifest.js` (set it on any layer to hide it). To go back to the layered look, delete `assets/bg_sky.png` and
remove those three `off: true`. Tips for your own picture: the game draws its own ground over the bottom 32 px
(everything below y=192), so keep scenery above that line and make the strip below it dark - bottomless pits show it.
A single picture stays still while the level scrolls over it; for depth, split it into `bg_far` / `bg_mid` layers instead.

**Level 2's own art (themes):** a level can say `theme: 'city'` and the manifest's `themes.city` block lists the files it
uses instead of the normal ones (`bg_city.png`, `walker2.png`, `flyer2.png`, `tiles2.png`, `objects2.png`). Anything you
don't list - or any file that is missing - quietly falls back to the level 1 art, so you can swap the **coffee cup** or
**goose** alone by replacing `walker2.png` / `flyer2.png` (or pointing those lines at your own files). 

**Bigger characters:** if the artist draws 32x32 characters, say so in `assets/manifest.js`:
`player: { file: 'player.png', frameW: 32, frameH: 32 }`. The sprite is drawn at its native size, feet on the ground,
and the *collision box doesn't change* (so the level plays identically). Tiles/objects should stay 16x16.

**Music and sounds** (mp3 / ogg / wav) go in the paths listed in `assets/manifest.js`, for example
`assets/music/level.mp3` (loops), `assets/music/title.mp3` (title/menu theme), `assets/sfx/jump.wav`, `coin.wav`, `stomp.wav`, `hurt.wav`,
`checkpoint.wav`, `win.wav`, `gameover.wav`, `crumble.wav`, `select.wav`. They work both on a website and when you simply
double-click `index.html` (browsers block the game from *reading* local audio files, so in that case it plays them with a
plain audio player instead - the only difference is that a looping track may have a tiny gap at the loop point).
Served from a real website the loop is sample-accurate.

**Music in this zip:** `assets/music/level.mp3` is a custom 8-bit track (about 1:48, ~98 BPM). It plays during the game and
is reused on the title / scoreboard screens (`music_title` in the manifest - point it at another file to change that).
The game loops it seamlessly: it skips up to 0.1 s of silence at the start/end of a file (encoder/DAW padding) so there is no
gap. For the best loop, export the track so it ends exactly on a bar line, with no fade-out and no trailing silence.
Volume is `musicVolume` in `js/config.js`. Delete the mp3 to get the built-in funk tune back. Loud, long tracks use memory
(a decoded 2-minute stereo song is ~40 MB), so keep it under ~3 minutes.

**Level 2 music:** `assets/music/toronto.mp3` (about 1:04, loops) plays during level 2 only - it is `music_city` in the manifest, picked by `music: 'city'` in `js/level2.js`. If that file is missing, level 2 plays the normal level track. Any level can have its own track the same way: add a `music_xxx` line to the manifest and `music: 'xxx'` to the level.

You can rename any file or change paths in `assets/manifest.js`; that file is the single place that maps names to files.

---

## 4. Changing things

* **Title, lives, time limit, volume, scoreboard behaviour:** `js/config.js`
* **The levels:** `js/level1.js` and `js/level2.js` - built from readable calls like `B.ground(0, 27)`, `B.spikes(36, 37)`, `B.walker(17)`,
  `B.saw(89, 'x', 44, 0.045)`, `B.plate(67, 69)` (pop-up spike trap), `B.swing(107, B.G, 4, 0.9, 0.04, 0, 'log')` (swinging trap), `B.crumble(...)`, `B.coinRow(...)`.
  Columns count from the left (16 px each), rows from the top (row 12 is the grass line).
* **A third level:** copy `level2.js` to `level3.js`, change the layout, the name (`'LEVEL 3'`) and the `sub` subtitle, and
  add `<script src="js/level3.js"></script>` to `index.html` right after level2's line. That's all - the game plays the
  levels in the order they are added, with *Continue* between them and the scoreboard after the last one. Give it
  `theme: 'city'` to reuse level 2's art, or add a new theme to `assets/manifest.js`. (`timeLimit: 120` inside the
  builder's last argument makes a level shorter or longer than the default.)
* **How the controls feel** (speed, jump height, coyote time, the hold-to-run boost `boostDelay`/`boostMax`, the hold-jump bonus `holdLift`): `PHYS` at the top of `js/engine.js`.
* **Level 3 = the goose boss** (`js/level3.js`): walk into the arena and the goose wakes up, flies around dropping eggs and fanning feathers at you, gets tired and lands - only then do your poops hurt it (poops in the air bounce off, and they knock eggs/feathers out of the sky). In this level the golden poop lasts the whole fight. 12 hits beat it (`hp`, `airTime`, `groundTime` in the `B.boss({...})` call) and the level ends right there (no flag). Sounds: `assets/sfx/honk*.wav` (random honks while it flies) and `hiss*.wav` (while it is on the ground); your originals are in `assets/sources/sfx/`. The art is `assets/boss_fly.png` and `assets/boss_ground.png`; its background is `assets/bg_boss.png` (for now a single jungle panel - replace it with your own, 384x224 or wider), and its own song `assets/music/boss.mp3` (Final Showdown).
* **The dude**: `assets/player.png` is 6 frames of 24x24 (idle, 3 run frames that play 1-2-3-2, jump, knocked out). The original pictures are in `assets/sources/dude/`.
* **Level select (for testing)**: press **L** on the title screen, pick a level with the arrow keys (or press 1-9), Enter to play. Or open `index.html?level=3`. These are practice runs: they continue through the later levels but never ask for a name or touch the leaderboard. Turn it off with `levelSelect: false` in `js/config.js` before you publish.
* **Level 2 background**: `assets/bg_city.png` is 4 panels (CN Tower, subway, flatiron, lakefront); the originals are in `assets/sources/`.
* **Golden poop (poop blaster)**: `B.golden(col, row, range)` in a level file places one; grabbing it lets you throw poops at enemies for `blasterSeconds` (js/config.js, default 12). Thrown poops arc, bounce, and squash walkers and geese/bags for +200. The golden look is the normal poop sprite tinted gold, so it follows whatever poop art you use. A fire button shows up on touch screens while the power is on.
* **Extra lives**: `extraLifeEvery` in `js/config.js` (default 20 poops in a level = +1 life, 0 = off) and `lifeCap`.
* **Level 1 background**: `assets/bg_sky.png` is now 4 panels wide (1536x224, in order: original, ruins and torches, face statue, pyramid). The single panels are in `assets/sources/`.
* **Long backgrounds**: a background picture wider than 384px (e.g. 1152x224 = three panels side by side) is spread across the whole level, so the scenery changes as you go. Same file name, just swap it in; 224px tall.
* **Easier on the eyes**: `parallax` (how far the backdrop drifts as you scroll; 0 = still) and `smoothScaling` (sharp-bilinear scaling so pixels don't shimmer at in-between window sizes) in `js/config.js`.
* **The music:** the tune is written as plain text in the `SONG` block at the top of `js/audio.js`.

### The visa shield
Grab a floating visa and you are **invulnerable for 5 seconds** (enemies, spikes, traps and saws can't hurt you - pits still can).
The character glows gold, a timer bar shows in the top bar and flickers when it is nearly gone. Dying cancels it and the visa comes back.
Place them in a level with `B.powerup(col, row, range)` (see `level1.js`); change the duration with `shieldSeconds` in `js/config.js`.

### Scoring
Pick-up 100 - stomped enemy 200 - at each flag: 10 per second left, 500 per life left, 100-900 for how high you hit the pole.
The score carries from level 1 into level 2; the leaderboard gets the total at the end (or when you run out of lives/time).

### Checking it still works after you edit
```
node tools/test.js
```
Runs 24 automatic checks (rules, traps, score carry-over, scoreboard logic) and sends a robot through **both levels** to prove they can be finished.

---

## Files
```
index.html            the page (and the only file you must link to)
js/                   game code (config.js, levelkit.js, level1.js, level2.js, engine.js, game.js, audio.js, leaderboard.js, ...)
assets/manifest.js    which art / sound files to use
assets/templates/     blank-to-paint copies of every placeholder sprite
api/scores.php        shared scoreboard (optional)
tools/                export-templates.js (make templates), test.js (automatic checks)
```

## Pause menu and sound settings
Press **Esc** (or **P**, or the ☰ button in the corner) while playing: RESUME / SOUND / BACK TO MENU (asks "leave this run?" first; the run is lost).
SOUND has sliders for MASTER, MUSIC and SOUND FX (arrows or drag; remembered in the browser). On the title screen, Esc or ☰ opens the same sound sliders.
**CONTROLS** shows the keys and lets you remap left / right / jump / fire (Enter on a row, press the new key; Esc cancels; a key already in use swaps over; RESET TO DEFAULTS puts it back). Remaps are remembered in the browser. SCREEN SHAKE can be switched off in the same menu.
There is no "exit game" button: browsers don't let a page close its own tab.

## Level 3: the train
`js/leveltrain.js` - run along the roofs of a freight train; the pits are the gaps between the cars. 240 columns, 200 s, 48 poops, one checkpoint (a coal-heap staircase up the tender to the flag, a blue fella sitting on it; the locomotive stands level with the last freight car) (cols 124 and 212), two golden poops, a visa. The goose boss is now level 4 (the finale).
The background `assets/bg_train.png` (1560x224) is the four train pictures side by side (originals in `assets/sources/train_1.jpg`-`train_4.jpg`), cropped so the pictures' own train roofs are cut off and the game's roof tiles take their place at y=192 (everything below is dark = the pits), with 24 px soft blends at the joins. Panel order: market, market with gate, ghat, station. The tiles are still placeholder steel: `assets/tiles_train.png` (112x16, same 7-tile layout as `tiles2.png`; tiles 1 and 2 are the roof and the car side).

## Crouch
Hold **Down** (or S, or the ▼ touch button; remappable under CONTROLS) to crouch: the hitbox shrinks from 14 to 8 px (feet stay put), you walk slowly and can't build up the run boost. It works in the air too, so you can tuck under eggs, feathers, geese and saws mid-jump. He only stands back up when there is room above. Tweak `CROUCH_H` in `js/engine.js`.
The train level's spikes are now electrified wires (the spike tile in `assets/tiles_train.png`).

## Boss background and crouch-walk art
The goose fight now uses `assets/bg_boss.png` (Tim Hortons parking lot at night, 384x224; your original is in `assets/sources/`). The boss theme in the manifest has `still: true` so the picture stays put (a narrow picture would otherwise be mirrored as it scrolls) and uses the level 2 sidewalk tiles.
`assets/player.png` now has 8 frames: 6 and 7 are the crouch-walk waddle (frame 2 is the crouch pose). With only 6 frames the character just holds the crouch pose while moving. The old 6-frame sheet is in `assets/sources/`.
The boss arena floor is `assets/tiles_boss.png` (curb + asphalt in the night palette). The "NOW! THROW POOP!" hint was removed.

## Electric wires (train level)
The train theme has `electric: true` in `assets/manifest.js`: the spike tiles there are two electrodes (art in `assets/tiles_train.png`, tile 5) plus animated crackling bolts, glow and sparks drawn by `drawArc()` in `js/game.js`, and a quiet zap sound when you are within 8 tiles.

## Train car floors
With `cars: true` in `themes.train` (assets/manifest.js) the train level's floor tiles are drawn as cars by `drawCarTile()` in `js/game.js`: cream-and-red coaches with windows, rusty freight cars with plank walls and sliding doors, station platforms with a yellow safety strip, plus buffers and couplers at the ends facing each gap. Which stretch is which is the `out.cars` list at the bottom of `js/leveltrain.js`. Set `cars: false` to go back to the plain steel tiles in `assets/tiles_train.png`.
The coaches are blue with a cream stripe (the freight cars stay rusty red). The last stretch of the train level (`style: 'loco'`, cols 227-239) is a steam locomotive drawn by `drawLocoTile()`: coal tender, cab with a lit window, black boiler with brass bands, a dome, and a chimney with drifting steam; the flag is on the boiler.

## Goose attacks
The goose now drops greenish droppings (with the white bit on top) instead of eggs; they splat on the floor and your poops knock them out of the air, as before. Its feathers use `assets/feather.png` (24x24, tip pointing up-right; your original is in `assets/sources/feather_original.jpg`). Delete the `feather` line under `boss` in `assets/manifest.js` to go back to the little drawn feathers.

## The seated guys (train level)
Three guys sit cross-legged on the train roofs (`B.sitter(col, voice, row)` in `js/leveltrain.js`; voice 1 = blue shirt, 2 = turban, 3 = red outfit). They don't move: stomp them or hit them with a poop; touching them from the side hurts, like any enemy. Each plays its own voice clip (`assets/sfx/guy1-3.wav`) when it is stomped or shot. Pictures: `assets/guys.png` (3 frames of 24x24; the full-size cut-outs and your original audio files are in `assets/sources/`). 11 of them in the level, replacing most of the cup walkers.
Sheets in the manifest that have no built-in version (like `sitter`) are now loaded automatically.

## Level 4 - the sewers

`js/levelsewer.js`, theme `sewer`. 220 columns, 220 s, 37 poops, 2 checkpoints, 2 golden poops, a visa. The pits are
murky water channels (an animated green water layer is drawn behind the walkway; turn it on for any theme with
`water: true` in `assets/manifest.js`). Hazards: rusty spikes, pop-up steam/sludge traps, grinder blades, rotten
crumbling grates, floating pipe platforms. The boss level is now LEVEL 5.

Art files used by this level, to replace with your own (same names and sizes, or edit `themes.sewer` in the manifest):

| file | size | what |
|---|---|---|
| `assets/bg_sewer.png` | 1536x224 | tunnel backdrop (wide, spread across the level) |
| `assets/tiles_sewer.png` | 112x16 | 7 tiles: slab top, brick side, crate, grate, spikes, trap plate, pipe platform |
| `assets/walker_sewer.png` | 60x24 | rat: 3 frames of 20x24 (walk A, walk B, squished), facing right. Made from your standing-rat picture (original in `assets/sources/`) |

There are no flyers in this level. Instead, toxic goo drips from the ceiling pipes: `B.drip(col, period, phase)` in `js/levelsewer.js` (goo swells for 50 frames, then falls; touching it costs a life, the visa shield protects). The drip is drawn in code (`game.js`), so there is no art file for it. The rats' hitbox size is set by `out.walkerSize` at the bottom of the level file.

## Drop through floating platforms

Stand on a floating (one-way) platform and press Down (S / the touch down button) to fall through it. Solid ground never
lets you through. It uses the same key as crouch, so holding Down also crouches. The sewer level now plays its own track:
`assets/music/sewer.mp3` (`music_sewer` in the manifest).

## Level 5 - the Rat King (boss) and the new level order

`js/levelratboss.js`. The goose boss is LEVEL 6 (the last one; the hockey levels are shelved, see below). Art: `assets/ratking.png` (3 frames of 56x52, facing right:
0 idle | 1 charge | 2 stunned; originals in `assets/sources/ratking_*_original.png`), theme `sewerboss` (the sewer art).
Music: `assets/music/ratboss.mp3` (`music_ratboss` in the manifest).

How the fight works (all in `updateRat()` in `js/engine.js`):
1. He paws the ground ("!"), then CHARGES along the floor. Jump him, or stand on a platform (the charge can't reach them).
2. He slams into the wall and is STUNNED (dizzy stars). Shoot him with poop (1 damage) or press Down on a platform to drop
   through and land on his head (stomp = 2 damage). Goo shakes loose from the pipes when he hits the wall.
3. From 3/4 health he bounces off the wall and charges straight back (stun only after the second hit on the wall), and whistles rats out of the wall pipes (max 4 alive).
4. Under half health he also FLOODS the arena every few attacks: the pipes rumble ("GET HIGH!"), then the sewage rises to just
   under the middle platforms. Feet in the water = a lost life. The golden poop lasts the whole fight.
16 health. Tweaks: `hp` in `B.boss({...})`; charge speed, stun time and the flood timings are numbers in `updateRat()`.


## SHELVED: the hockey arena and the Goalie (files are in `_shelved/`, NOT in the game right now)

To bring them back: move `_shelved/levelhockey.js` and `_shelved/levelgoalie.js` into `js/` and add their two <script> lines to `index.html` between `levelratboss.js` and `level3.js` (and rename the goose to the next LEVEL number if you like). The engine, art and manifest entries are still in place.


**Level 6, `js/levelhockey.js`** (theme `hockey`): 230 columns, 46 poops, 2 checkpoints, 2 golden poops, a visa.
New things: **ICE** (`B.ice(c0,c1)`: slippery, you start and stop slowly; the grey rubber-mat sections are normal ground),
**armored goalies** (`out.walkerHp = 2`: the first stomp or poop only dents them, the second kills; they blink and say CLANK),
**puck lanes** (`B.puck(row, c0, c1, period, phase, dir, speed)`: the lane flashes red, then a puck flies down it; poops knock it out of the air),
skate blades instead of spikes, benches as floating platforms.
Art to replace (same names/sizes): `assets/bg_hockey.png` (1536x224), `assets/tiles_hockey.png` (128x16: the usual 7 tiles + an 8th ICE tile),
`assets/walker_hockey.png` (60x24: goalie, 3 frames of 20x24). Pucks are drawn in code.

**Level 7, `js/levelgoalie.js`** (BOSS, theme `hockeyboss`): the Goalie guards his net and your poops bounce off him. He fires pucks down
three lanes (low / mid / high, each flashes red first). THE TRICK: only the GOLD pucks (their lane flashes gold, the puck glows) can be poop-knocked back; plain pucks soak up your poops, so you have to dodge those.
A returned puck homes in on his chest, does 3 damage and leaves him dazed, and a dazed goalie takes direct poop hits (1 each). 15 health = 5 returned pucks. He speeds up and uses longer patterns as he is hurt.
Art: `assets/goalie.png` (224x60: 4 frames of 56x60 - guard | wind-up | slap | dazed - facing right, the game flips him).
Tweaks: `hp` in `levelgoalie.js`; the puck patterns and speeds are `PAT` / `speed` in `updateGoalie()` in `js/engine.js`.
Music: both levels use the normal level song until you add `music_hockey` / `music_goalie` to `assets/manifest.js`.

## The Rat King is now a DOUBLE BOSS (level 5)

When the Rat King goes down the usual "COURSE CLEAR!" panel appears and counts up (you can't move) - it is a fake-out. The panel cracks,
shatters, and **THE EYE** bursts out. The fake panel is built from the real tally (`peekTally()` in `js/engine.js`), so the numbers are real.
Art: `assets/eye.png` (100x50: 2 frames of 50x50 - eye SHUT | eye OPEN; made from your picture, original in `assets/sources/eye_original.png`).
How the second fight works (`updateEye()`):
- The Eye floats across the arena. While its eye is SHUT it is shielded (poops are blocked). After every attack it opens its eye, sinks lower
  for ~2 seconds and slowly follows you: that is when poops hurt it (1 each, 14 health). Shoot from a bench (the middle platforms).
- Attacks: FAN (aimed red bolts: 3, then 5, then 7), COLUMN (red beams from the ceiling where you stand - a warning line first), LANE (a beam across the arena at your height - jump or change level).
  Later phases add more beams, faster shots and combine them.
- It plays the goose's boss music (`music_boss`). Dying to the Eye restarts only the Eye fight; the rat stays beaten.
- Tweaks: `phase2: { hp, name }` in `js/levelratboss.js`; timings/counts are in `updateEye()`.

## Recent changes
- **Lives carry over** between levels (finish with 2, start the next with 2; the cap is `lifeCap` in `js/config.js`). Starting from the level picker gives the normal 3.
- **Bathtub:** when one of the two small tubs is destroyed the other goes ENRAGED (red pulse): it roams the whole arena, moves about 1.7x as fast, cycles quicker and fires one more drop per fan.
- **Cow God:** the chasing DISC and WAVE can be shot out of the air (`fxHp: 4` poops in `js/cowgod.js`, no reward: being safe is the reward).
- **Collection voices:** every creature with a `sound:` in `CONFIG.collection` speaks when clicked (the Rat King plays a 7-second version).
- **Phone, sideways:** the menus get a d-pad (left bar) and OK / BACK buttons (right bar); the d-pad has no up arrow (JUMP is its own button); the corner fullscreen button cycles SCREEN SIZE (NORMAL / BIG / MAX).
- **Volume slider:** the speaker button in the corner mutes/unmutes AND opens a small master-volume slider (M also mutes; the pause menu keeps the full mixer).
- **Shoot hint:** the first golden poop on level 1 shows "PRESS SHIFT TO SHOOT" (uses whatever key the player has set). Other levels don't.
- **The Eye** mirrors to face you (`assets/eye.png` art looks LEFT).
- The hockey arena and goalie levels are shelved in `_shelved/` (see the SHELVED section for how to restore).

## The MAGIC CARPET (Eye fight)
When The Eye bursts out, every floating platform in the arena crumbles away (`startArenaSeq()` in `js/engine.js`) and a magic carpet drops from the ceiling
into the middle (jump up to catch it). Riding it (`flyPlayer()`): arrows fly in all four directions (Up/Jump = up, Down = down), no gravity, and poops fly dead straight.
Dying loses the carpet; it drops again when the Eye wakes. When the Eye is beaten you step off. Art: `assets/carpet.png` (48x28, one frame, made from your
picture; original in `assets/sources/carpet_original.png`). Tweaks: flight speed `2.1` / `1.8` and the shot speed in `flyPlayer()`, the carpet height `gy - 50` and the crumble timing in `startArenaSeq()` / `updateArenaSeq()`.
The little floating poops that were on the platforms stay in the air - the carpet can collect them.

## File size
The songs are 128-160 kbps MP3s (the Jungle and Downtown tracks are 128 kbps copies). To swap a song, drop a new MP3 into `assets/music/` with the same name.

## LEVEL 6 - Bathroom Invaders (Space Invaders style; the goose is now LEVEL 7, the last one)
`js/levelinvaders.js`, theme `bath`. Walk into the arena and touch the **magic carpet**: it only slides left/right along the bottom and your poops only go UP.
55 invaders (5 rows x 11, like the arcade game) hang at the top and wait until you are on the carpet: toothbrush (30 pts), deodorant (20), soap (20), body wash x2 rows (10).
They march sideways, drop a step at every wall and speed up as you thin them out (the classic effect). They shoot from the bottom of a column (every third shot is aimed at you; a poop that meets one cancels it).
If they reach the bottom, or touch you, you lose a life and the fight restarts. Clear all 55 and the **bathtub** drops in (24 health): it fans out water drops, slides over to you, stops and its shower drips (warning), then pours a column of water down to the floor - step out from under it. It gets faster and wider with lower health, and in the last phase drifts toward you while pouring.
Art: `assets/invaders.png` (72x18: 4 sprites of 18x18: toothbrush | deodorant | soap | body wash), `assets/bathtub.png` (57x64), placeholder room `assets/bg_bath.png` (384x224) + `assets/tiles_bath.png`. Your originals: they were made from your five pictures.
Tweaks: bathtub `hp` in `levelinvaders.js`; grid size/speeds/shots and the tub's attacks are in `updateInvaders()` in `js/engine.js`. Music: it uses the normal level song, then the goose "Final Showdown" for the tub; add your own with `music: '...'` in the Builder line.
- **Zoomed-out levels:** a level can ask for a bigger view with `view: { w, h }` in its Builder line (see `levelinvaders.js`: 480x288 instead of 384x224). A background for such a level must be that size (`assets/bg_bath.png` is 480x288 now).
- **Player shadow:** a thin dark outline around the character plus a soft shadow on the floor below him (it shrinks and fades the higher he jumps). Code: `playerOutline()` / `playerShadow()` in `js/game.js`.
- **Fake-clear cracks** are now a spreading web of 22 long cracks with forks that run across the whole screen, with white flashes, harder shaking and new crack/boom sounds (`crack`, `bigcrack` in `js/audio.js`; timing in `updateFake()`). **The Eye** now glides smoothly from one attack to the next instead of snapping back to a start position.

## Level 6: BEAR CHASE (a runner: snow, ice and a giant polar bear)
- `js/levelwinter.js` (theme `winter`) + the runner engine `js/chase.js` (a mixin like `sky.js`, turned on by `out.chase = {...}` in the level file). Order: 1-5 as before, 6 bear chase, 7 Sky High, 8 Bathroom Invaders, 9 goose.
- You always run right by yourself. **LEFT brakes, RIGHT sprints, JUMP** (and stomp snowmen) as usual. The bear (`assets/bear.png`, faces right) starts 110 px behind and runs at `bearV` 1.82 px/frame (you run about 1.75-2.0).
- **Deep snow** (`B.snow`) slows you to ~55% so he gains; **ice** (`B.ice`) makes your speed change slowly. Snow patches are short on purpose.
- **Damage:** icicles, snowmen and pits cost a life, like everywhere else. **The bear catching you is GAME OVER** (all lives, "THE BEAR GOT YOU!"). `maxGap` (90 px) keeps him in sight, and the screen edge goes red when he is close.
- **Chasms:** two places (cols ~202-226 and ~349-377) have no ground at all - you jump across floating ice floes (`floe(col, width, row)` helper in `levelwinter.js`; one of them crumbles). Jump from the very edge, tap jump for a shorter hop, LEFT brakes. Snow, braking and bonking into a step are what let the bear catch you.
- **Visas** (invulnerability to icicles and snowmen, not pits or the bear) are back, three of them. Poops do not give 1UPs in this level (`lifeEvery: 0` in the `chase` line; set a number to bring them back). Three chasms (cols ~143, ~204 and ~349) plus lots of icicles and snowmen.
- **Icicle visibility:** in the runner level the icicles get a dark halo, a ground shadow, a drop shadow and a thin dark edge so they show up against the snowy trees (the block marked "icicles in the runner level" in `drawWorld`, `js/game.js`; delete it or lower the alpha numbers to tone it down).
- **ROLE REVERSAL (removed):** the Bear Chase used to have a golden poop that turned the chase around. It was cut because players found it confusing; the engine code (`chaseReverse` in `js/chase.js`) is still there, unused. Put `B.golden(c, r, range)` back in `levelwinter.js` to bring it back.
- **CREVASSE FINALE:** touch the flagpole and the game stops; the bear skids up behind you, the snow cracks under his feet, a crevasse opens and he falls in (new sound `bearfall` in `js/audio.js`, events `crevasseCrack` / `crevasseRumble` / `crevasseOpen` / `bearGone` in `js/game.js`), and then the COURSE CLEAR tally appears as normal. Code: `chaseFinale` in `js/chase.js`. Set `finale: false` in the `B.out.chase` line of `levelwinter.js` to turn it off.
- **Sky High bubbles** (the dragons' white circles) now have a dark soft shadow and a navy outline so they show up against the clouds (`skyBullet` in `js/game.js`).
- **The buddy is switched OFF** (`buddy: false` in the `chase` line of `levelwinter.js`; set it to `true` to bring him back). The details: (`assets/buddy.png`, 36x37, a smooth non-pixel drawing, faces right): a guy who runs along 40 px in front of you and clears every icicle, snowman and chasm perfectly. His path is recorded once at level start by a hidden "perfect" run (`recordBuddy` in `js/chase.js`) and he follows the recorded ground height at whatever x he is at, so he keeps up with you whatever you do. Settings: `buddy: true/false` and `buddyAhead` (px, negative = behind you) in the `chase` line. If you edit the level, `tools/test.js` checks that his recorded run still has no stumbles.
- Tuning is in the `B.out.chase = { bearV, gap0, maxGap, hold }` line at the bottom of `levelwinter.js`. The level is ~400 tiles (about a minute) and `tools/test.js` has a bot that clears it.
- Art (swap by overwriting, same names and sizes): `assets/bear.png` (64x67), `assets/bg_winter.png` (1536x224), `assets/tiles_winter.png` (9 tiles of 16x16), `assets/walker_winter.png` (snowman, 3 frames of 20x24). Falling snow is drawn when the theme has `snowfall: true`.

## Rat King phase 2 (THE EYE)
- HP raised from 14 to 24 (`phase2.hp` in `js/levelratboss.js`).

## Level 7: Sky High (flying shoot-'em-up)
- `js/levelsky.js` (layout) + `js/sky.js` (engine part). The screen scrolls by itself and you fly the magic carpet anywhere on screen. Arrows fly, fire (hold = rapid fire) throws poops straight ahead.
- Foes: bird = winged garbage bag (1 hit, wavy, aimed soap), jet = flying train fella (2 hits, fast, straight soap), dragon gunner (3 hits, 3-way fan of bubbles). At the end the screen stops and the BIG RIG (an 18 wheeler, 70 hits: fan, aimed bursts, a wall of bullets with a gap, a ring). Beat it to clear the level.
- Dying sends you back to the last checkpoint (a screen position, listed with `B.skyCp(camX)`); the boss fight restarts about 2 seconds before it.
- Edit the level with `at(camX, y, type)` and the coin helpers `run` / `wave` in `js/levelsky.js`. Speed, boss position and boss hp are in the `B.sky({...})` call.
- Art (all face LEFT): `assets/bg_flight.png` (1536x224), `skytrainfella.png` (the flying train fella, 2 frames 48x54; the winged garbage bags use the normal `flyer.png`), `skydragon.png` (the dragon gunners, 46x40), `skytruck.png` (the boss, 96x34), `skysoap.png` (20x16). Bullets and clouds are drawn in code (`drawSky`, `drawSkyClouds` in `js/game.js`).
- Extra lives in this level: one per 60 poops (`lifeEvery` in `B.sky({...})`; the normal levels use `extraLifeEvery` in `js/config.js`), because the level has 160 poops.

## Second boss music
- `assets/music/boss2.mp3` (`music_boss2` in the manifest) plays when the Rat King's screen cracks and shatters, and again if THE EYE wakes after you die in the second fight.

## Sewer extras
- Rats in the sewer levels (4 and the Rat King fight) play `assets/sfx/ratdie.mp3` (`sfx_ratdie`) when stomped or shot instead of the normal stomp sound.
- **Secret fella** (`assets/fella.png`, 29x30): about 1 run in 10 (`secretChance` in `js/config.js`) he floats over the grinder walkway in level 4 (`B.secret(col, row, range)` in `js/levelsewer.js`). Touch him for +2500 points; he stays collected after a death. Add `?secret=1` to the address to force him (e.g. `index.html?level=4&secret=1`).

## Collection page
- Open it from the title screen (the COLLECTION button top-left, or the B key) or from OPTIONS / the pause menu -> COLLECTION. Finding a secret saves it in this browser (`localStorage`, key `funkrunner.collection`) and shows "NEW! ADDED TO COLLECTION".
- Entries are listed in `CONFIG.collection` in `js/config.js`: `id`, `art` (sheet name in `assets/manifest.js`), `name`, `quote`, `where` and `hint` (shown while locked, with a silhouette). The name and quote are PLACEHOLDERS - edit them there. More entries get left/right browsing automatically; for a new secret, emit an event like the `fella` one in `js/engine.js` and call `collAdd('<id>')` in the matching `case` in `js/game.js`.
- `assets/fella_big.png` is the fella at his original pixel size (for the page); `assets/fella.png` is the small in-game version.
- To reset your own collection while testing: run `localStorage.removeItem('funkrunner.collection')` in the browser console.

- Secrets so far: the SEWER FELLA (level 4) and the TREE FELLA (level 1, floating over the bonus route above the saws). Each has its own roll (about 1 run in 10, or `chance` on its entry in `CONFIG.collection`). `?secret=1` forces all of them, `?secret=treefella` forces just that one. Add a secret to any level with `B.secret('<id>', col, row, range)`.
- Art: `assets/treefella.png` (30x34, in the level) and `assets/treefella_big.png` (56x63, original pixel size, collection page).

- Sky High firing: HOLDING fire shoots every `holdGap` frames (18, about 3 per second); TAPPING fire can shoot as fast as every `tapGap` frames (5). Both are in the `B.sky({...})` line of `js/levelsky.js`.

- Sky High enemy shots are bars of soap (birds, jets, boss) and soap bubbles (balloons, the boss's wall and ring).

## Train fella squad (collectible) and the bathroom shots
- Sky High: beat EVERY flying train fella in one run (11 of them; a counter pops up with each kill) and he unlocks in the collection (+1000 points). A train fella you miss and then die in front of flies in again after the respawn. `trainfella` entry in `CONFIG.collection`; art `skytrainfella.png` (in level) and `trainfella_big.png` (collection page).
- Sky High's balloon gunners are now dragons (`skydragon.png`, 46x40, faces left).
- Bathroom Invaders: the enemy shots are drawn as what they are (toothpaste tube, spray cloud, soap bubble, body-wash drop, water drop) with a shape-hugging dark outline and a stronger dark shadow behind them (`drawBossProj` in `js/game.js`, search for "the thing it is").

## Menus
- **Main menu** (title screen) is a list: NEW RUN, LEVEL SELECT, COLLECTION, SCOREBOARD, OPTIONS (LEVEL SELECT is left out if the game only has one level or `levelSelect: false`). Up/Down + Enter, or click/tap a row. The old shortcuts still work: `L` = level select, `B` = collection, `Esc` = options. The code is `titleItems()` / `titleAct()` in `js/game.js`.
- **RESTART LEVEL** shows up in the pause menu (it asks YES / NO first, so a stray key press cannot wipe a run) only when the level was picked from LEVEL SELECT (a "practice" run), not in a main run.
- **TRY AGAIN:** when you fail a level you picked from LEVEL SELECT, the game-over card offers TRY AGAIN (restarts that level with full lives) and BACK TO MENU. A normal run still goes to the name entry / scoreboard as before.


## Rat King: the HIGH FLOOD
The 1st flood works as before. Every 2nd flood after it (2nd, 4th...) is a HIGH flood: longer warning ("GET TO THE TOP!"), the water rises to row `highFloodRow` (7) so only the top platform (cols 25-30) is safe, and the Rat King SWIMS along the surface hunting for whoever is under him (state `swim` in `updateRat`, `js/engine.js`). He cannot hurt you on the top platform. A stomp from above (-2 HP) or a poop (-1 HP) hurts him while he swims. Settings in the `B.boss(...)` line of `js/levelratboss.js`: `highFlood: false` turns it off, `highFloodRow`, `swimStomp: false` (only poops hurt him), `swimLift` (how high he rides). The high flood is currently OFF (`highFlood: false` - it didn't feel right in play-testing); set it to `true` to bring it back.

## Mouse in the menus
LEVEL SELECT: hover highlights a row, click starts that level, mouse wheel scrolls. COLLECTION: click a slot in the strip to look at that one, click the big picture for the next, mouse wheel browses.

## Bathroom Invaders: the SPLITTING BATHTUB
The first part (the grid of bathroom stuff) is a bit harder now: faster shots, more of them on screen, a quicker march (`harder: false` in the `B.boss(...)` line of `js/levelinvaders.js` puts the old numbers back). The bathtub boss starts 1.5x bigger (`bigScale`). At half health (`splitAt`) it cracks and shakes (it can't be hurt), then bursts into TWO normal tubs, each with its own health bar and 75% of the original health (`splitHp`, 24 x 0.75 = 18 each). Only one tub pours at a time, and when one is destroyed the other gets angry (faster, red marker over it). Code: `updateTub`, `tubGeom`, `invShotHit` in `js/engine.js`; `drawTub` in `js/game.js`.

**Bathtub checkpoint:** once you have cleared the grid, dying to the bathtub puts you straight back on the magic carpet facing a fresh full-health big tub - no need to fight the invaders again (`checkpoint: false` in `js/levelinvaders.js` restores the old restart from the very beginning). Dying DURING the grid still restarts the grid.

After the split the two tubs each patrol their own half of the arena at different speeds (the right one is slower), and are kept at least ~120 px apart, so they never move as a pair.

## Update notes
- **Jungle train enemies** are bigger (36x18 sprite, 18x16 hitbox; `walkerSize` in `js/level1.js`).
- **Bear Chase:** no golden poop any more. Extra icicles on the ice sheet (cols 160, 166-167), 99, 235 and a pit at 268-269 were added instead.
- **Slipperier ice** (all levels): slower to start, much slower to stop. Tune it in `updatePlayer` in `js/engine.js` (the `ice ?` numbers: 0.035 accel, 0.04 skid, 0.009 friction).
- **Poop reachability bot:** `node tools/coinreach.js ["LEVEL 6"]` tries every jump from every standing spot (real physics) and lists poops nobody can grab. It found 21 poops in Bear Chase (arc tops over the chasms, too high for a normal jump); they were removed (`TOO_HIGH` in `js/levelwinter.js`). Every other level passes (Sky High is free flight, checked by bounds).

## Art / audio swaps
- Downtown geese (`assets/flyer2.png`, 24x16, 2 frames) redrawn as Canada geese: long black neck, white chinstrap, brown body, white rump, black tail.
- Train level: the coffee walkers are now the train fella (`assets/walker_train.png`, 3 frames of 22x26: walk A | walk B | squished, hitbox 12x22), and the geese are the winged garbage bags (`flyer.png`). Both set in the `train` theme of `assets/manifest.js`.
- Sewer rat death sound is twice as loud (file boosted +6 dB with a limiter, plus the `sfxGain` trim of 1.5 in `js/config.js`).
- Picking up a visa also shows "VISA ACQUIRED / IMMUNITY OBTAINED" (the `'power'` event in `js/game.js`).

## More sounds / UI
- Poop blaster pickup (not in Bear Chase) shows "POOP BLASTER ACQUIRED / PRESS <fire key> TO SHOOT" (TAP FIRE on phones).
- New death sounds (`assets/sfx/`, silence trimmed): `trainwhistle.mp3` (0.74 s) for the jungle's steam trains and the Sky High train fellas; `splat.mp3` (0.79 s) for the flying garbage bags (jungle, train level, Sky High). Chosen in `deathSfx` in `js/game.js`.
- COLLECTION page: the sprites are a grid of thumbnails (8 per row); click one (or use the arrow keys) to see the big picture, name and description underneath. Locked ones show a "?".

- Visa pickup plays the visa theme (`assets/sfx/visa.mp3`, cut from `passport_theme_use_this.mp3`: 5.2 s to match the 5 s of immunity, normalised loud, fading out at the end). Volume = `visa: 1.0` in `sfxGain` in `js/config.js`.
- While the visa theme plays, the level music is turned down to 15% (`visaMusicDuck` in `js/config.js`, 1 = no ducking) for 4.6 s and then fades back up.

## LEVEL 9 - TIRE DODGE (a survival level; the goose is now LEVEL 10, the last one)
`js/leveltires.js` (every setting is explained at the top of the file), the rules in `js/dodge.js` (a mixin on the World, like `chase.js` and `sky.js`), the drawing and the clock in `js/game.js` (`drawDodge`, `drawDodgeTires`, `drawDodgeBar`), theme `tires`. A zoomed-out one-screen level (480x288).
- You stay on the flat ground on the left (a line of traffic cones is the fence: you can't walk onto the hill). No shooting, no stomping: run, jump, crouch. Any touch of a tire costs a life.
- Three launcher guys on a hill and a tower: BLUE (hill top) **rolls** tires off the edge and down the stairs, YELLOW (middle deck) fires **hoppers** that bounce down the hill and keep bouncing, PURPLE (top deck) **lobs** big arcs that land in the middle of the ground. A machine winds up (the tire shows on it, it shakes and sparks) about half a second before it fires.
- One at a time a machine starts to SMOKE ("OVERHEATING!", 3.5 s, it still shoots, less often), catches FIRE ("ON FIRE!", 1.8 s, it stops shooting) and breaks down for good ("BROKEN DOWN!", explosion). The ones that are left shoot more often and the tires fly faster ("THE REST SPEED UP!"). Order: yellow, blue, purple. The level lasts 70 s (24 + 24 + 22); when the last machine goes you win (survival bonus 2000). A clock and three little boxes (one per machine) at the top show what is left.
- Dying restarts the stage you were in (broken machines stay broken; `restartStage: false` = start the whole level over). Each tire you get past is +10, each breakdown +300. 11 poops lie on the ground for the brave.
- Tires are plain physics (gravity, bounce, roll; `bounce` per kind in `js/dodge.js`), the shot pattern is fixed (no dice, so every run is the same), and two launches are never closer than `minGap` frames. `node tools/dodgebot.js` plays the level with a look-ahead bot to prove a deathless run exists (a bot that sees 20+ frames ahead clears it; `tools/test.js` runs the 70-frame one).
- Music: put a song at `assets/music/tires.mp3` (the manifest line `music_tires` is already there; without the file it plays the normal level song). New sounds (synthesised, in `js/audio.js`): `tirewind`, `tirelaunch`, `tirebounce`, `machinefire`, `machineboom` - or drop `assets/sfx/<name>.mp3` and add `sfx_<name>` to the manifest to replace any of them.
- Art: `assets/dodger.png` (6 frames of 56x40, art facing LEFT), `assets/tire.png` (18x18), `assets/bg_tires.png` (480x288, painted in Python: dusk junkyard), `assets/tiles_tires.png` (ground top, dirt, steel girder tower, ..., wooden deck).

- **Tire Dodge difficulty (eased after play-testing; tires another 5% slower, `speedMul` 0.71 / 0.84 / 0.95):** tires fly 25% slower than first built (`speedMul` 0.75 / 0.88 / 1.0 instead of 1 / 1.2 / 1.42), come a bit less often (`period` 230 / 135 / 75) and launches are at least 40 frames apart (`minGap`). To make it harder again, raise those numbers in `js/leveltires.js`.
- **Tire Dodge: faster movement (this level only):** you run 45% faster and start/stop twice as quickly (`runMul: 1.45`, `accelMul: 2` in `js/leveltires.js`; every other level keeps the normal feel). A bot with a 10-frame memory now lasts 40 s where it used to die within 6 s.
- **Tire Dodge landing shadows:** a bouncing/flying tire casts a small faint shadow where it will next touch the ground (`dodgeLand` in `js/dodge.js` runs the same physics forward; drawn in `drawDodgeTires`). It looks exactly like the player's jump shadow (same colour, bigger and darker as the tire gets close). To remove them, delete the `if (e.air) {...}` block in `drawDodgeTires`.
- **Tire Dodge: tires another 10% slower** (`speedMul` 0.64 / 0.76 / 0.86).
- **Tire Dodge: original bounce pattern, current speed.** Slowing the tires had squeezed every bounce into a shorter hop, so they bunched up near the hill. Now each tire flies the ORIGINAL path (how far it goes per bounce, where lobs land: `pathMul` 1 / 1.2 / 1.42 in `js/dodge.js`) but in slow motion at `speedMul` (0.64 / 0.76 / 0.86). So `speedMul` only changes how fast, never where tires land; to change the shape of the paths, change `pathMul`.
- **Tire Dodge checkpoints:** besides the start of each stage there is a checkpoint every 12 s inside a stage (`checkpointSecs: 12` in `js/leveltires.js`; 0 = only the stage starts). A "CHECKPOINT!" pops up when you pass one, and dying puts you back at the last one (tires cleared, broken machines stay broken, the clock goes back to that point). In a 70 s run that means you restart from about 0:00, 0:12, 0:24, 0:36, 0:48 or 1:00.

## LEVEL 11 - VIPER BOSS (the last boss: a one-screen fight inside a snake charmer's basket)
`js/levelviper.js` (the fight is explained at the top and every number is one line in the `B.viper({...})` call), the rules in `js/viper.js` (a mixin on the World), the drawing in `js/game.js` (`drawViperBack`, `drawViperDust`, `drawViper`, `drawViperVenom`, `drawViperBar`), theme `viper`. It sits after the goose boss; to move it, move its `<script src="js/levelviper.js">` line in `index.html` and rename `'LEVEL 11'`.
- You always have your poop blaster. The viper can only be hurt by poops, and only while he is OUT of the ground and not in the air.
- A round: he is underground -> dust swells where he'll come up -> a list of **actions** (the `script`, see below) -> **the strike**: a longer rumble with a red "!", he rises, coils up (shakes) and **leaps** at where you were standing (a red bracket on the floor shows where he will land; a bite costs a life) -> he lands in his **attack pose** (hood up, the biggest window for poops) and **spits venom** -> he sinks and the next round starts.
- The actions: **pop** = one pop-up (he shoots up out of the dust, hangs there for a split second = your chance, sinks). **dbl** = DOUBLE DUST: two patches, one each side of you; he comes up at one and then straight away at the other. **under** = the dust starts UNDER YOUR FEET (red glow and "!"): move or he erupts into you. **chase** = BURROW CHASE: a mound of dirt races along the floor at you - jump it (hold jump!) - it runs on past you and he comes up behind you.
- **Close range = double damage:** a poop thrown from within `closeRange` (58 px) of him does 2 damage and 200 points ("+200 CLOSE!"). Run in at the dust, shoot, run out.
- **Venom** costs NO life: a hit makes you GROGGY for 2.5 s (you run at 55% speed, slower to speed up, jump a little lower), which makes the next bite harder to dodge. A glob arcs towards where you stand when he spits and can't be shot down (poops do not cancel it). A glob that hits the floor leaves a **venom puddle** (2.5 / 3.5 / 4.5 s by phase, max 5): standing in one keeps you groggy ("STICKY!"), jumping over it is safe.
- His health (`hp`, now 24 hits) is split in three phases (at 66% and 33%): every phase has shorter warnings, shorter pop-up windows and more globs (1 -> 2 -> 3) that fly faster. The script is `script: [phase1 rounds, phase2 rounds, phase3 rounds]` (each round = a list of actions, rounds repeat) in `js/viper.js`; add `viper: { script: [...] }` to the `B.viper({...})` call in `js/levelviper.js` to change it. All per-phase numbers are three-value lists (`underWarn`, `chaseWarn`, `chaseSpeed`, `puddleSecs`, `warn`, `popUp`, `hidden`, `strikeWarn`, `coil`, `windup`, `globs`, `recover`, `venomSpeed`).
- Fairness: the leap takes at least `lunge: 48` frames, the hood only bites in a narrow area (poops still hit all of him), and with your back to a wall the leap falls short so you can always run away from him. Spots are picked by a fixed pattern (no dice), 70-150 px from you, never against a wall.
- Dying restarts the fight (his health refills; `restartOnDeath: false` keeps it). Each hit +100, defeating him +3000. 7 poops lie on the floor (they refill your score, not your ammo).
- `tools/test.js` has ~20 viper checks including a bot with a 0.3 s reaction time that must beat him.
- Music: put a song at `assets/music/viper.mp3` (the manifest line `music_viper` is already there; without the file the normal level song plays). New synthesised sounds in `js/audio.js`: `spit`, `venomsplat`, `dirtburst`, `rumblelow` (or add `assets/sfx/<name>.mp3` and `sfx_<name>` to the manifest).
- Art: `assets/viper.png` (6 frames of 144x96, bottom-centred: 0 attack pose facing RIGHT, 1 coil facing LEFT, 2 coil facing RIGHT, 3 old flat lunge (unused now), 4 lunge LAUNCH facing LEFT, 5 lunge STRIKE facing LEFT; the game mirrors them and draws 4 and 5 at 1.5x), `assets/charmer.png` (107x120, drawn behind the rim and bobbing), `assets/bg_viper.png` (480x288, the basket's floor surface is at y=256), `assets/viper_front.png` (480x288, the rope rim in front of the charmer, sky transparent), `assets/tiles_viper.png` (empty on purpose: the picture's floor shows).

## Game controller support
Plug in or pair a pad (Xbox, PlayStation, Switch Pro and most others with the standard layout) and press any button once (a browser rule); it then works in the menus and in every level. Left stick or D-pad = move / navigate; A (Cross) = jump and OK; D-pad up also jumps; stick or D-pad down = crouch / drop through platforms; X, B, RB or RT (Square, Circle, R1, R2) = throw poops; Start = pause; Select = level select (title screen); Y (Triangle) = collection (title screen). Code: `pollPad` in `js/input.js`, called once per frame from `tick` in `js/game.js`. Tested with a simulated pad; the button map is the `if (b(...))` lines in `pollPad` if you want to change it.

### Controller not detected?
Options > CONTROLLER shows live status (name, layout, buttons held). Browsers hide a pad until one of ITS buttons is pressed (a page click is not enough). If the game sits in an iframe, the embed needs `allow="gamepad"` (shown above) and the page must be https or localhost.

## HARD RUN (secret mode)
Finish a whole NEW RUN (every level in order, through the credits) and **HARD RUN** unlocks on the title screen. Practice runs from LEVEL SELECT never count. It is the same game with every checkpoint removed: flag checkpoints, the Sky High screen checkpoints, the Bathroom Invaders tub checkpoint and the Tire Dodge checkpoints are all off, so dying restarts the level (Tire Dodge restarts from stage 1).
- It has its **own top-10** (api/data/scores_hard.json on the server, a separate list in the browser). On the scoreboard, LEFT/RIGHT flips between the normal and hard lists once it is unlocked.
- The unlock is saved in the browser. To test it: `index.html?unlock=1` (and `?unlock=0` locks it again).
- The **credits** are `credits` in `js/config.js` (one string per line, `# ` = heading, `''` = gap). Put your real names in there.

## INSANE RUN (second secret mode)
Finish a whole **HARD RUN** (every level, through the credits) and **INSANE RUN** unlocks on the title screen. It is the hard run (no checkpoints) with one more rule: **you can not earn any extra life**. No life from poops, none from points (every 25,000), none from the Cow God's broken arms (that gives 2,000 points instead). You start with `insaneLives` (3, in `js/config.js`) and that is all you get for all 13 levels.
- Its own top-10 (`api/data/scores_insane.json` on the server, a separate list in the browser). On the scoreboard LEFT/RIGHT now flips between NORMAL, HARD and INSANE (once unlocked).
- The HUD shows INSANE, the level intro says "NO EXTRA LIVES", and finishing it shows its own credits message.
- Testing: `index.html?unlock=2` unlocks both modes, `?unlock=1` only the hard run, `?unlock=0` locks both.

## LEVEL 12 - TRASH MAHAL (a normal level: garbage heaps, poop-throwing fellas, toxic vents)
`js/levelgarbage.js` (the layout, one line per thing), theme `trash` in `assets/manifest.js`, art `assets/bg_trash.png` (the four Taj plates blended into one wide background), `assets/tiles_trash.png`, `assets/thrower.png` (3 skins: white, blue, green). It is last in the `<script>` order of `index.html`; to move it, move its `<script src="js/levelgarbage.js">` line and rename `'LEVEL 12'`.
- `B.trash(c0, c1)` - a garbage heap: solid ground that slows you to about half speed (like deep snow) and kicks up trash.
- `B.thrower(col, row, skin, {period, range, phase, pace, hop})` - a fella who tosses poop at you (skin 0 white, 1 blue, 2 green). `period` = frames between throws (120), `range` = how close you must be (210 px). The toss is aimed a little ahead of where you run, so keep moving; standing still gets you hit. Stomp him, or shoot him (or the poop in the air) with a golden poop for payback. Defeated fellas stay down after a respawn.
- `B.vent(col, period, phase, {warn, dur, maxH})` - a toxic gas vent: bubbles and a yellow "!" for `warn` frames, then a gas column for `dur` frames. Different `phase` values keep neighbouring vents out of step.
- Gas look: `assets/vapor.png` (4 frames of 36x52, drawn from the ground up as the gas rises; the harmful part is still the 12 px wide column set by `maxH`).
- `water: 'murky'` in a theme draws murky garbage water in the pits (`water: true` is the sewage one). A level can show a one-line `hint:` when it starts.
- Test it quickly with `?level=12`. Music: `assets/music/trash.mp3` ('Raga Junkyard', set by `music_trash` in the manifest and `music:'trash'` in the level).

## LEVEL 13 - THE COW GOD (the very last boss: a six-armed cow god in the background)
`js/levelcowgod.js` (one line per setting), the rules in `js/cowgod.js` (explained at the top), the drawing in `js/game.js` (`drawCowBack`, `drawCowFists`, `drawCowFx`, `drawCowBar`), theme `cowgod` in `assets/manifest.js`. It is last in the `<script>` order of `index.html`; to move it, move its `<script src="js/levelcowgod.js">` line and rename `'LEVEL 13'`. Try it with `?level=13`.
- **The fight:** he sits in the background. Each round he fires the power of one arm at a time (you just dodge), then SLAMS a fist down (a random arm each time, never the same twice in a row): shoot the fist while it rests to take a hit off THAT arm (16 hits each, `armHp`). A broken arm is gone for good. Break two arms and the next phase starts (quicker, more attacks at once, two fists per slam in the last phase). While a fist is slamming, that arm disappears from his shoulder (it comes back when the fist lifts). When all six arms are broken he sinks forward and the head fight starts: a golden shield covers the head while he summons his powers (`headScript`, harder as his health drops), then the shield drops for a window (`headOpen`) and poops count (`headHp`, 30). Shots during the shield just bounce off.
- **The powers:** arm 0 FIRE (a fireball that leaves flames) | 1 DISC (skims the floor to the far wall and back - jump it) | 2 MACE (red box on the floor, then a smash) | 3 LIGHTNING (marks, then bolts) | 4 WATER (a wave along the floor - jump it) | 5 GAS (bubbling spots, then toxic clouds in a row towards the nearer wall). Arms 0-2 are on his left (top to bottom), 3-5 on his right.
- **Tweaks** (the `B.cow({...})` call; every number is explained in `js/cowgod.js`): `armHp`, `headHp`, `stay` (frames a fist stays down: 190/170/150; keep it short enough that spamming can't break an arm in one stay), `slamWarn`, `followSpeed` / `lockFrames` (the shadow follows you slower than you run and locks 28 frames before the hit), `gap` / `cool` (time between attacks), `script` (which arms attack in which order, one list per phase; `[a, b]` = two at once), `balls`, `bolts`, `gasClouds`, `discSpeed`, `waveSpeed`, `restartOnDeath` (false = the arms you broke stay broken).
- **Art:** `assets/cow_body.png` (135x200), `assets/cow_arms.png` (6 frames of 82x66, shoulder end on the left; the game rotates and flips them), `assets/cow_fists.png` (6 frames of 48x112), effects `cow_fire.png` `cow_flame.png` `cow_disc.png` `cow_mace.png` `cow_smash.png` `cow_bolt.png` `cow_zap.png` `cow_wave.png` `cow_shield.png` (frame sizes in `assets/manifest.js`; the game rotates, flips and stretches them), `assets/bg_cowgod.png` (480x288 PLACEHOLDER temple hall: replace it with your own, the floor line is at y=256). Music: put `assets/music/cowgod.mp3` in (missing = the boss song plays).

## Sounds added for the viper level
`assets/sfx/cobrahiss.mp3` (the big hiss when it coils to strike; the goose boss keeps its own `hiss`), `assets/sfx/viperhiss.mp3` (the small soft hiss when it rises from or sinks into the sand; volume trim in `CONFIG.sfxGain`), and `assets/music/viper_layer.mp3` (the snake charmer's tune, played quietly UNDER the viper song). Any level can have a quiet second track like that: add `music_<levelmusic>_layer` to the audio list in `assets/manifest.js`, and set its loudness in `CONFIG.layerGain` (`js/config.js`, 0.6 for the viper; 1 = as loud as the music).


## Controller update (December 2026)
- **Hold to throw:** hold X, RB, RT (or B while playing) and you keep throwing poops while you have the golden poop. The keyboard fire key does the same.
- **B is BACK / RESUME** in the pause menu, settings and level select. While playing, B still throws.
- **Name screen:** when a controller is connected an on-screen keyboard appears (D-pad moves, A types, B deletes; SPACE / DEL / SAVE / SKIP are on the bottom row). The keys can also be clicked. The pad only shows up after you press one of its buttons once (a browser rule).
- **Auto-detect:** there is no ON/OFF switch any more. The game follows the LAST device you touched: press a pad button or move a stick = controller mode (prompts say A / B / START, the name screen shows the on-screen keyboard); press a key or move the mouse = keyboard mode.
- **Remap:** OPTIONS / PAUSE > CONTROLLER lets you pick your own buttons for JUMP, THROW POOP, CROUCH and PAUSE. DEFAULT LAYOUT ON/OFF switches between the standard layout and your own (your buttons are kept when you switch back). RESET TO DEFAULT clears them. A = OK and B = BACK in the menus never change. Pads with a non-standard layout also work: the D-pad "hat" axis is read, and anything odd can be fixed by remapping.
- If the game sits inside another site's frame and the pad is never found, the frame needs `allow="gamepad"`; the CONTROLLER page says so when the browser blocks it.
- **Collection:** A / ENTER plays the sound of the picked creature; B / ESC goes back (the BACK bar still works with the mouse).
- **New collection entries make their own sound:** the moment a secret sprite is picked up, or a poop / kill / boss requirement is met, the entry's collection sound plays (a moment after the usual pickup jingle).
- **Testing the Cow God head:** open `index.html?level=13&cowhead=1` (level select must be on, or add `&levels=all` once first). The fight starts at THE HEAD with all six arms already broken. Test-only, remove before a public release along with the other `?` hooks.
- **Title screen:** any controller button (or stick move) now gets you past "PRESS ANY KEY" and the disclaimer.
- **THE MEGA POOP (collection slot 30, glittering: 6 animation frames):** unlocked by getting the golden poop (every poop in the level) on EVERY level. The collection hint counts your progress (x/13). Art: `assets/megapoop_big.png` (6 frames of 96x96, side by side); the entry is the last one in `collection` in `js/config.js` (`goldall: true`). Test it with `?collection=all`.
