/*
 * assets/manifest.js - THE place to swap art and sound.
 * ---------------------------------------------------------------------------
 * How it works: for every entry below the game tries to load  assets/<file>.
 * If the file is missing (or fails to load) it quietly uses the built-in
 * placeholder, so you can replace things one at a time. Nothing else to edit.
 *
 * SPRITE SHEETS are a single ROW of frames, left to right, art facing RIGHT
 * (the game flips it when walking left). Frames are 16x16 by default. If your
 * artist draws bigger (say 32x32 characters) set frameW/frameH - the sprite is
 * drawn at its native size, bottom-centred on the hitbox, so nothing else changes.
 * Tiles and objects must stay 16x16.
 *
 *   player.png   (8)  0 idle | 1 run A | 2 run passing / crouch | 3 run B | 4 jump | 5 hurt | 6-7 crouch-walk (optional: with only 6 frames he just holds the crouch pose) | 8 jump straight up, no lean (optional: without it frame 4 is used)
 *   walker.png   (3)  0 walk A | 1 walk B | 2 squished         (this zip: a steam train, 36x18 frames)
 *   flyer.png    (2)  0 wings up | 1 wings down                (this zip: a winged garbage bag, 20x19 frames)
 *   visa.png (1)  the shield power-up, floats around and sparkles
 *   coin.png     (3)  0 full | 1 turning | 2 edge-on   (animates 0,1,2,1)
 *   tiles.png    (7)  0 grass top | 1 dirt | 2 brick | 3 crumbling block
 *                     4 spikes | 5 trap plate (pop-up spikes use frame 4) | 6 floating platform
 *   objects.png  (8)  0 checkpoint off | 1 checkpoint on | 2 flag pole segment
 *                     3 flag top A | 4 flag top B | 5 saw A | 6 saw B | 7 heart (lives icon)
 *
 * BACKGROUNDS: bg_sky stretches over the screen; the other three tile sideways
 * and scroll at different speeds (parallax).
 *
 * AUDIO: mp3 / ogg / wav. Music files loop. If a file is missing, the built-in
 * chiptune / synth sound effect plays instead.
 * NOTE: browsers only load audio files when the page is served over http(s),
 * not when opened by double-clicking index.html (images are fine either way).
 *
 * Want blank templates to paint over?   node tools/export-templates.js
 * (or just open assets/templates/ - they are already generated).
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  FR.ASSET_MANIFEST = {
    basePath: 'assets/',

    sheets: {
      // the dude: 6 frames of 24x24 = 0 idle | 1-3 run cycle (plays 1,2,3,2) | 4 jump | 5 knocked out. Art faces right.
      player:  { file: 'player.png', frameW: 24, frameH: 24 },                    // e.g. { file: 'player.png', frameW: 32, frameH: 32 }
      walker:  { file: 'walker.png', frameW: 36, frameH: 18 },
      flyer:   { file: 'flyer.png', frameW: 20, frameH: 19 },
      // the train level's seated guys: 3 frames of 24x24 (guy 1 blue, guy 2 turban, guy 3 red); their voices are sfx_guy1-3
      sitter:  { file: 'guys.png', frameW: 24, frameH: 24 },
      invaders: { file: 'invaders.png', frameW: 18, frameH: 18 },    // level 6: the 4 invader types (0 toothbrush | 1 deodorant | 2 soap | 3 body wash), 18x18 each
      bathtub:  { file: 'bathtub.png', frameW: 57, frameH: 64 },      // level 6 boss: the bathtub with its shower (one frame)
      carpet:  { file: 'carpet.png', frameW: 48, frameH: 28 },         // the MAGIC CARPET power-up (one frame, 48x28; used as the pickup and under the player while flying)
      buddy:      { file: 'buddy.png', frameW: 36, frameH: 37 },             // the guy who runs along with you in level 6 and never trips (one smooth non-pixel frame, faces RIGHT; the game bobs him)
      bear:       { file: 'bear.png', frameW: 64, frameH: 67 },              // the chasing polar bear of level 6 (faces RIGHT, one frame; the game bobs him)
      skydragon:  { file: 'skydragon.png', frameW: 46, frameH: 40 },           // the dragon gunner of level 7 (replaces the balloons; faces left, 2 identical frames, the game bobs him)
      sewerrat: { file: 'walker_sewer.png', frameW: 20, frameH: 24 },        // the SEWER RAT collectible (the collection page uses frame 0; put a bigger picture in sewerrat_big.png and set art: 'sewerrat_big' in js/config.js)
      // COLLECTION pictures (one frame each). The six col_*.png are cut from the in-game boss art (the full-size boss is seen while playing): you can overwrite them with bigger pictures (and change frameW/frameH to match) whenever you like
      colgoose: { file: 'col_goose.png', frameW: 96, frameH: 58 },
      coltub: { file: 'col_tub.png', frameW: 57, frameH: 64 },
      colbear: { file: 'col_bear.png', frameW: 64, frameH: 67 },
      colbigrig: { file: 'col_bigrig.png', frameW: 96, frameH: 34 },
      colviper: { file: 'col_viper.png', frameW: 136, frameH: 83 },
      colcowgod: { file: 'col_cowgod.png', frameW: 212, frameH: 225 },
      tiremonkey: { file: 'tiremonkey.png', frameW: 27, frameH: 36 },
      torontofella: { file: 'torontofella.png', frameW: 32, frameH: 34 },          // the rare Downtown fella (floats like the other secrets)
      torontofella_big: { file: 'torontofella_big.png', frameW: 91, frameH: 96 },
      mahalfella: { file: 'mahalfella.png', frameW: 45, frameH: 34 },               // the rare Trash Mahal fella
      mahalfella_big: { file: 'mahalfella_big.png', frameW: 128, frameH: 96 },
      railfella: { file: 'railfella.png', frameW: 22, frameH: 26 },                 // the rare On the Rails walker (walk A | walk B | squished): stomp or shoot him 3 times
      railfella_big: { file: 'railfella_big.png', frameW: 68, frameH: 104 },
      luckyfella: { file: 'luckyfella.png', frameW: 36, frameH: 34 },           // the LUCKY FELLA: a very rare floating fella that can show up in ANY normal level (1 run in 50)
      luckyfella_big: { file: 'luckyfella_big.png', frameW: 100, frameH: 96 },
      piraterat: { file: 'piraterat.png', frameW: 30, frameH: 34 },             // the PIRATE RAT: hidden in the Rat King fight (1 run in 15)
      piraterat_big: { file: 'piraterat_big.png', frameW: 85, frameH: 96 },
      skydragon_big: { file: 'skydragon_big.png', frameW: 120, frameH: 103 },   // the sky dragon (collection) - unlocked by shooting 20 dragon gunners in Sky High
      golddragon_big: { file: 'golddragon_big.png', frameW: 120, frameH: 103 }, // the GOLD dragon (1 run in 100 one of the Sky High dragons is gold)
      skydragon_gold: { file: 'skydragon_gold.png', frameW: 46, frameH: 40 },   // the in-game gold dragon (same 2 frames as skydragon.png)
      coltire: { file: 'col_tire.png', frameW: 120, frameH: 40 },               // the three Tire Dodge guys (beat Tire Dodge 10 times)
      bathfella: { file: 'bathfella.png', frameW: 33, frameH: 34 },            // rare encounters of the boss fights + Trash Mahal (small = floats in the level, _big = collection page)
      bathfella_big: { file: 'bathfella_big.png', frameW: 92, frameH: 96 },
      seaserpent: { file: 'seaserpent.png', frameW: 37, frameH: 40 },          // Trash Mahal: rises out of ONE of the water pits (1 run in 10); fall in that pit to unlock it
      seaserpent_big: { file: 'seaserpent_big.png', frameW: 89, frameH: 96 },
      viperfella: { file: 'viperfella.png', frameW: 52, frameH: 34 },
      viperfella_big: { file: 'viperfella_big.png', frameW: 147, frameH: 96 },
      ballfella: { file: 'ballfella.png', frameW: 22, frameH: 34 },
      ballfella_big: { file: 'ballfella_big.png', frameW: 63, frameH: 96 },
      cowfella: { file: 'cowfella.png', frameW: 32, frameH: 34 },
      cowfella_big: { file: 'cowfella_big.png', frameW: 90, frameH: 96 },
      visa_big: { file: 'visa_big.png', frameW: 64, frameH: 64 },     // the VISA collectible (pick it up 20 times in total, 1 per level)
      carpet_big: { file: 'carpet_big.png', frameW: 104, frameH: 60 },        // the MAGIC CARPET collectible (ride it 20 times in total, 1 per level)
      goldpoop_big: { file: 'goldpoop_big.png', frameW: 32, frameH: 68 },     // the GOLDEN POOP collectible (same idea)
      megapoop_big: { file: 'megapoop_big.png', frameW: 96, frameH: 96 },     // THE MEGA POOP (a golden poop on EVERY level): 6 frames of glitter
      poop_big: { file: 'poop_big.png', frameW: 78, frameH: 80 },                   // the POOP LORD (5000 poops collected in total)
      tiremonkey_big: { file: 'tiremonkey_big.png', frameW: 73, frameH: 96 },
      ratking_big: { file: 'ratking_big.png', frameW: 91, frameH: 96 },
      trainfella_big: { file: 'trainfella_big.png', frameW: 60, frameH: 67 }, // the train fella at full size for the COLLECTION page
      skytrainfella: { file: 'skytrainfella.png', frameW: 48, frameH: 54 },  // level 7 (flying): the flying train fella (replaces the jets; 2 identical frames, the game bobs him). The winged garbage bags are the normal 'flyer' sheet
      skytruck:   { file: 'skytruck.png', frameW: 96, frameH: 34 },         // the BIG RIG (18 wheeler) boss, faces left, 2 frames (both the same; the game flashes it when hit)
      skysoap:    { file: 'skysoap.png', frameW: 20, frameH: 16 },          // the bar of soap the enemies throw (bubbles are drawn by the game)
      fella:   { file: 'fella.png', frameW: 29, frameH: 30 },        // the SECRET FELLA (rare bonus in the sewer level, see level.secret)
      treefella:     { file: 'treefella.png', frameW: 30, frameH: 34 },        // the secret tree fella of the jungle level (small, in the level)
      treefella_big: { file: 'treefella_big.png', frameW: 56, frameH: 63 }, // and his big version for the COLLECTION page
      fella_big: { file: 'fella_big.png', frameW: 53, frameH: 56 },   // the same fella at his original pixel-art size: used on the COLLECTION page
      dodger:  { file: 'dodger.png', frameW: 56, frameH: 40 },       // level 9 (tire dodge): the 3 launcher guys, 2 frames each: 0 blue empty | 1 blue tire loaded | 2-3 yellow | 4-5 purple (faces LEFT)
      tire:    { file: 'tire.png', frameW: 18, frameH: 18 },
      viper:   { file: 'viper.png', frameW: 144, frameH: 96 },        // level 11 (the VIPER boss): 4 frames of 144x96 = 0 attack pose, faces RIGHT | 1 coiled, faces LEFT | 2 coiled, faces RIGHT | 3 the leap, faces LEFT. Bottom-centred (the game flips them)
      charmer: { file: 'charmer.png', frameW: 107, frameH: 120 },     // the snake charmer above the basket (one frame)
      viperfront: { file: 'viper_front.png', frameW: 480, frameH: 288 }, // the basket's rope rim + wall + floor with the sky cut out: drawn over the charmer so he sits behind the rim          // level 9: the flying tire (the game spins it)
      thrower: { file: 'thrower.png', frameW: 40, frameH: 32 },       // level 12 (TRASH MAHAL): the poop-throwing fellas, 3 frames of 40x32 = 0 white | 1 blue | 2 green. Face RIGHT, arm out (the game flips them and draws the poop)
      cowbody: { file: 'cow_body.png', frameW: 135, frameH: 200 },         // level 13 (THE COW GOD): the god himself, no arms (the game draws the six arms on his shoulders)
      cowarms: { file: 'cow_arms.png', frameW: 82, frameH: 66 },           // 6 arms: 0 fire | 1 disc | 2 mace | 3 lightning | 4 water | 5 gas. Shoulder end on the LEFT (the game flips and turns them)
      cowfists: { file: 'cow_fists.png', frameW: 48, frameH: 112 },        // the 6 slam fists, same order, bottom-aligned (they land on the floor)
      cowbolt:   { file: 'cow_bolt.png',   frameW: 46, frameH: 252 },       // level 13 effects: lightning column, 3 frames (thin / wide / fading fragments), drawn from the top to the floor
      cowzap:    { file: 'cow_zap.png',    frameW: 57, frameH: 29 },        // the bolt's ground impact, 4 frames, bottom-centred on the floor
      cowwave:   { file: 'cow_wave.png',   frameW: 32, frameH: 26 },        // the water wave, 4 frames, facing right (the game flips it)
      cowfire:   { file: 'cow_fire.png',   frameW: 31, frameH: 17 },        // the fireball, 4 frames, facing right, the ball is at the right edge (the game rotates it)
      cowflame:  { file: 'cow_flame.png',  frameW: 16, frameH: 24 },        // the flame left on the floor, 4 frames, bottom-centred
      cowmace:   { file: 'cow_mace.png',   frameW: 44, frameH: 91 },        // the falling mace (one picture; the game stretches the shaft up out of the screen)
      cowsmash:  { file: 'cow_smash.png',  frameW: 61, frameH: 29 },        // the mace's smash, 3 frames, bottom-centred on the floor
      cowdisc:   { file: 'cow_disc.png',   frameW: 22, frameH: 22 },        // the golden chakram, 6 frames spinning (loops)
      cowshield: { file: 'cow_shield.png', frameW: 62, frameH: 62 },        // the golden shield over his head in the head stage, 4 frames (loops)
      vapor:   { file: 'vapor.png',   frameW: 36, frameH: 52 },       // level 12: the toxic gas column, 4 frames of 36x52 (loops), bottom-centred on the vent. It is revealed from the ground up as the gas rises
      eye:     { file: 'eye.png', frameW: 50, frameH: 50 },            // THE EYE, second half of the Rat King double boss (2 frames: 0 eye shut | 1 eye open)
      goalie:  { file: 'goalie.png', frameW: 56, frameH: 60 },        // the Goalie boss (4 frames: 0 guard | 1 wind-up | 2 slap | 3 dazed), facing right
      ratking: { file: 'ratking.png', frameW: 56, frameH: 52 },     // the Rat King (3 frames: 0 idle | 1 charge | 2 stunned), facing right
      power:   { file: 'visa.png' },
      // The collectible. Currently a floating poop: 4 frames of 16x34 (bob + rising stink lines).
      // anim = the order frames play in, speed = game ticks per frame (60 ticks = 1 second).
      // It is centred on its tile, so any frame size works. Classic coin: { file: 'coin.png' } with the old 16x16 sheet.
      coin:    { file: 'coin.png', frameW: 16, frameH: 34, anim: [0, 1, 2, 3], speed: 7 },
      tiles:   { file: 'tiles.png' },
      objects: { file: 'objects.png' }
    },

    // Add  off: true  to hide a layer. Here bg_sky.png is ONE full picture (the jungle temple),
    // so the three scrolling placeholder layers on top of it are switched off.
    // To go back to the layered look: delete assets/bg_sky.png and remove the three "off: true".
    backgrounds: {
      bg_sky:    { file: 'bg_sky.png' },                  // stretched to fill the screen
      bg_clouds: { file: 'bg_clouds.png', speed: 0.10, align: 'top',    off: true },
      bg_far:    { file: 'bg_far.png',    speed: 0.25, align: 'bottom', off: true },
      bg_mid:    { file: 'bg_mid.png',    speed: 0.50, align: 'bottom', off: true }
    },

    // LEVEL THEMES. A level that says  theme: 'city'  (see js/level2.js) uses these files instead of the
    // normal ones above. Only list what is different - anything missing or not found falls back to the
    // normal art. Same sheet rules as above (one row of frames, art facing right, frameW/frameH if bigger).
    //   walker2.png  (3)  coffee cup:  0 walk A | 1 walk B | 2 squished   (16x16; the cup hops along)
    //   flyer2.png   (2)  goose:       0 wings up | 1 wings down          (24x16)
    //   tiles2.png   (7)  same order as tiles.png: sidewalk, brick wall, crate, cracked concrete,
    //                     iron fence spikes, manhole trap plate, scaffold plank
    //   objects2.png (8)  same as objects.png, with a Canadian flag on the goal pole
    // bg_city.png is the Toronto skyline: 4 panels side by side (1536x224), spread across the whole level.
    themes: {
      city: {
        background: 'bg_city.png',
        sheets: {
          walker:  { file: 'walker2.png' },
          flyer:   { file: 'flyer2.png', frameW: 24, frameH: 16 },
          tiles:   { file: 'tiles2.png' },
          objects: { file: 'objects2.png' }
        }
      },
      // level 3, the train (js/leveltrain.js). Art: bg_train.png (4 panels, 1536x224) and tiles_train.png (same layout as tiles2.png)
      train: {
        background: 'bg_train.png',
        cars: true,                                 // floor tiles are drawn as train cars (coaches / freight / platforms) by game.js
        electric: true,                             // the spike tiles are drawn as crackling electric arcs (animated in game.js)
        sheets: {
          walker:  { file: 'walker_train.png', frameW: 22, frameH: 26 },   // the train fella (walk A | walk B | squished)
          flyer:   { file: 'flyer.png', frameW: 20, frameH: 19 },          // the winged garbage bag
          tiles:   { file: 'tiles_train.png' },
          objects: { file: 'objects2.png' }
        }
      },
      // level 4, the sewers (js/levelsewer.js). Art: bg_sewer.png, tiles_sewer.png, walker_sewer.png (rats), flyer_sewer.png (cockroaches)
      sewer: {
        background: 'bg_sewer.png',
        water: true,                                // animated murky water drawn in the pits, behind the walkway (game.js)
        sheets: {
          walker:  { file: 'walker_sewer.png', frameW: 20, frameH: 24 },
          tiles:   { file: 'tiles_sewer.png' },
          objects: { file: 'objects2.png' }
        }
      },
      // level 6, the hockey arena (js/levelhockey.js). Art: bg_hockey.png, tiles_hockey.png (8 tiles: the 8th is ICE), walker_hockey.png (armored goalie, 3 frames of 20x24)
      hockey: {
        background: 'bg_hockey.png',
        sheets: {
          walker:  { file: 'walker_hockey.png', frameW: 20, frameH: 24 },
          tiles:   { file: 'tiles_hockey.png' },
          objects: { file: 'objects2.png' }
        }
      },
      // the Goalie's arena (js/levelgoalie.js): the same arena art
      hockeyboss: {
        background: 'bg_hockey.png',
        sheets: {
          walker:  { file: 'walker_hockey.png', frameW: 20, frameH: 24 },
          tiles:   { file: 'tiles_hockey.png' },
          objects: { file: 'objects2.png' }
        }
      },
      // the Rat King's arena (js/levelratboss.js): same sewer art, no water layer (the flood is drawn by the game)
      sewerboss: {
        background: 'bg_sewer.png',
        sheets: {
          walker:  { file: 'walker_sewer.png', frameW: 20, frameH: 24 },
          tiles:   { file: 'tiles_sewer.png' },
          objects: { file: 'objects2.png' }
        }
      },
      // level 6, the frozen north (js/levelwinter.js). Art: bg_winter.png (1536x224), tiles_winter.png (9 tiles: the usual 7 + ICE + SNOW), walker_winter.png (snowman)
      winter: {
        background: 'bg_winter.png',
        snowfall: true,                             // falling snowflakes drawn over the scene (game.js)
        sheets: {
          walker:  { file: 'walker_winter.png', frameW: 20, frameH: 24 },
          tiles:   { file: 'tiles_winter.png' },
          objects: { file: 'objects2.png' }
        }
      },
      // level 7, SKY HIGH (js/levelsky.js): wide sunny backdrop (the clouds in front of it are drawn by the game)
      flight: { background: 'bg_flight.png', sheets: {} },
      // level 6, the bathroom invaders (js/levelinvaders.js). Art: bg_bath.png (384x224) + tiles_bath.png (same 7-tile layout as tiles2.png)
      bath: {
        background: 'bg_bath.png',
        still: true,
        sheets: {
          walker:  { file: 'walker_sewer.png', frameW: 20, frameH: 24 },
          tiles:   { file: 'tiles_bath.png' },
          objects: { file: 'objects2.png' }
        }
      },
      // level 9, TIRE DODGE (js/leveltires.js): dusk junkyard. bg_tires.png is 480x288 (one picture, does not scroll), tiles_tires.png = the usual 7 tiles (ground top, dirt, steel girder, ..., 7th = the wooden deck)
      tires: {
        background: 'bg_tires.png',
        still: true,
        sheets: {
          tiles:   { file: 'tiles_tires.png' },
          objects: { file: 'objects2.png' }
        }
      },
      // level 11, the VIPER boss (js/levelviper.js): the inside of a snake charmer's basket. bg_viper.png is 480x288 (one picture); the ground tiles are invisible (the picture has the floor)
      viper: {
        background: 'bg_viper.png',
        still: true,
        sheets: {
          tiles:   { file: 'tiles_viper.png' },
          objects: { file: 'objects2.png' }
        }
      },
      // level 13, THE COW GOD (js/levelcowgod.js): one 480x288 picture (temple hall); the ground tiles are invisible (the picture has the floor)
      cowgod: {
        background: 'bg_cowgod.png',
        still: true,
        sheets: {
          tiles:   { file: 'tiles_viper.png' },
          objects: { file: 'objects2.png' }
        }
      },
      // level 12, TRASH MAHAL (js/levelgarbage.js): a rubbish tip in front of the Taj Mahal. bg_trash.png (767x224, 4 pictures side by side, spread over the level),
      // tiles_trash.png (11 tiles: the usual 7, 2 spare (ice, snow), then 2 garbage heaps), murky water in the pits
      trash: {
        background: 'bg_trash.png',
        water: 'murky',
        sheets: {
          tiles:   { file: 'tiles_trash.png' },
          objects: { file: 'objects2.png' }
        }
      },
      // the goose boss level (js/level3.js). Drop a bg_boss.png (384x224, or wider) in assets/ to give it its own background.
      boss: {
        background: 'bg_boss.png',
        still: true,                                // one picture that does not scroll (set false to let a narrow picture drift)
        sheets: {                                   // curb + asphalt tiles in the arena's night colours (assets/tiles_boss.png, same layout as tiles2.png)
          walker:  { file: 'walker2.png' },
          flyer:   { file: 'flyer2.png', frameW: 24, frameH: 16 },
          tiles:   { file: 'tiles_boss.png' },
          objects: { file: 'objects2.png' }
        }
      }
    },

    // the goose boss (level 3): standing/walking picture and the flying picture (wings spread)
    boss: { ground: 'boss_ground.png', fly: 'boss_fly.png', feather: 'feather.png' },      // feather.png = the feathers the goose fans at you (24x24, pointing up-right)
    bossFrames: { fly: 2 },            // boss_fly.png = 2 pictures side by side: wings up, wings down (flap animation)

    audio: {
      music_level: 'music/level.mp3',
      music_boss:  'music/boss.mp3',       // boss level song (Final Showdown, ~151 s = the boss level's time limit)
      music_sewer: 'music/sewer.mp3',      // level 4 (the sewers)
      music_boss2: 'music/boss2.mp3',      // the second boss of level 5 (THE EYE): starts when the screen cracks and explodes
      music_ratboss: 'music/ratboss.mp3',  // level 5, the Rat King fight
      music_viper: 'music/viper.mp3',      // level 11 (the viper boss): put a song here. Missing = plays the level track
      music_cowgod: 'music/cowgod.mp3',    // level 13 (the cow god): put a song here. Missing = plays the boss track
      music_viper_layer: 'music/viper_layer.mp3', // level 11: the snake charmer's tune, played quietly UNDER the viper song (music_<name>_layer = a second track for level music <name>; its volume is CONFIG.layerGain)
      music_trash: 'music/trash.mp3',      // level 12 (Trash Mahal): 'Raga Junkyard'
      music_tires: 'music/tires.mp3',      // level 11 (tire dodge): the tire dodge theme
      music_city:  'music/toronto.mp3',    // level 2's own track (levels pick theirs with  music: 'city'). Missing = plays the level track
      music_victory: 'music/victory.mp3',  // the CREDITS song (loops; the credits scroll takes CONFIG.creditsSeconds so the whole song fits once)
      music_bathroom: 'music/bathroom.mp3',  // level 7 (Bathroom Invaders): 'Plunger Protocol'
      music_rails: 'music/rails.mp3',        // level 4 (On the Rails): 'Expressway of India'
      music_bear: 'music/bear.mp3',          // level 8 (Bear Chase): 'Blizzard Pursuit'
      music_sky: 'music/sky.mp3',            // level 9 (Sky High): 'Soaring Clouds'
      music_title: 'music/title.mp3',      // title, level-select and scoreboard screens (funk soundtrack main theme)
      sfx_jump:       'sfx/jump.wav',
      sfx_coin:       'sfx/coin.wav',
      sfx_stomp:      'sfx/stomp.wav',
      sfx_hurt:       'sfx/hurt.wav',
      sfx_checkpoint: 'sfx/checkpoint.wav',
      sfx_power:      'sfx/power.wav',
      sfx_win:        'sfx/win.wav',
      sfx_gameover:   'sfx/gameover.wav',
      sfx_crumble:    'sfx/crumble.wav',
      sfx_select:     'sfx/select.wav',
      // the goose boss: three honks (played at random while it flies) and two hisses (while it is on the ground)
      sfx_visashort: 'sfx/visashort.mp3', sfx_machineshort: 'sfx/machineshort.mp3',   // 2-second versions for the Collection page
      sfx_yellowmenace: 'sfx/yellowmenace.mp3', sfx_ballfella: 'sfx/ballfella.mp3', sfx_oopsie: 'sfx/oopsie.mp3', sfx_betterchoice: 'sfx/betterchoice.mp3',      // Collection page voices (click a creature you have found)
      sfx_biowarfare: 'sfx/biowarfare.mp3', sfx_rainbowserpent: 'sfx/rainbowserpent.mp3', sfx_ratking: 'sfx/ratking.mp3',   // (ratking = 7 s, Collection only)
      sfx_luckyfella: 'sfx/luckyfella.mp3', sfx_bathtub: 'sfx/bathtub.mp3', sfx_theog: 'sfx/theog.mp3', sfx_moneyholder: 'sfx/moneyholder.mp3', sfx_whompabear: 'sfx/whompabear.mp3',
      sfx_slavicfella: 'sfx/slavicfella.mp3', sfx_rulerofczars: 'sfx/rulerofczars.mp3', sfx_goldenczar: 'sfx/goldenczar.mp3',
      sfx_moo1: 'sfx/moo1.mp3', sfx_moo2: 'sfx/moo2.mp3', sfx_moo3: 'sfx/moo3.mp3',     // level 13: the Cow God's moos (random: when he appears, loses an arm, changes phase, dies)
      sfx_visa: 'sfx/visa.mp3',           // the visa theme: plays quietly for the 5 s of immunity (the first 8 s of the original file were near-silent and are cut)
      sfx_trainwhistle: 'sfx/trainwhistle.mp3',   // the steam trains (jungle) and the flying train fellas: a split-second train whistle when they die
      sfx_splat: 'sfx/splat.mp3',                 // the flying garbage bags: a splat when they die
      sfx_ratdie: 'sfx/ratdie.mp3',          // the sewer levels: played when a rat dies (stomped or shot)
      sfx_guy1: 'sfx/guy1.mp3', sfx_guy2: 'sfx/guy2.mp3', sfx_guy3: 'sfx/guy3.mp3',     // played when a seated guy is stomped or shot
      sfx_truckhorn: 'sfx/truckhorn.mp3',    // Sky High: the big rig's horn when it charges (starts when the warning shows)
      sfx_honk: 'sfx/honk.mp3', sfx_honk2: 'sfx/honk2.mp3', sfx_honk3: 'sfx/honk3.mp3',
      sfx_hiss: 'sfx/hiss.mp3', sfx_hiss2: 'sfx/hiss2.mp3',
      sfx_cobrahiss: 'sfx/cobrahiss.mp3',        // level 11, the viper: the big hiss when it coils up to strike (the goose boss keeps hiss.mp3 / hiss2.mp3)
      sfx_viperhiss: 'sfx/viperhiss.mp3',        // level 11, the viper: a smaller, softer hiss when it rises out of the sand and sinks back down
      sfx_machinebreak: 'sfx/machinebreak.mp3',  // Tire Dodge: a machine starts breaking down (parts banging, then clunking on the floor); the fire crackle + boom pop after it are the built-in synth sounds
      sfx_alboom: 'sfx/alboom.mp3',              // Sky High: the train fellas (the unlockable squad) die with this
      sfx_donotredeem: 'sfx/donotredeem.mp3',    // Trash Mahal: the BLUE thrower's voice when he is stomped or shot (the white one keeps guy1, the green one has whydidyou)
      sfx_whydidyou: 'sfx/whydidyou.mp3',        // Trash Mahal: the GREEN thrower's voice
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
