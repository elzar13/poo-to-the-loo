/*
 * config.js - the knobs you are most likely to touch.
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  FR.CONFIG = {
    // Shown on the title screen. Bitmap font supports A-Z 0-9 and  . , : ! ? - _ ' / + * > < = ( )
    title: 'POO TO THE LOO',
    subtitle: 'A CNP PRODUCTION',
    levelName: 'LEVEL 1',

    // What the collectibles are called on screen, and the colour of the puff when you grab one.
    pickupName: 'POOPS',          // 'COINS' for the classic look (5-6 letters fit best)
    pickupColor: '#a7f070',       // stink green;  '#ffcd75' = gold

    levelSelect: true,       // L on the title screen opens a level picker (or open index.html?level=3). Practice runs never go on the leaderboard. Set to false before you publish if you don't want it.
    lives: 3,
    insaneLives: 3,          // INSANE RUN: the lives you start with (and all you will ever get - no extra lives from poops, points or bosses)
    // the CREDITS shown after the last level of a NEW RUN. One string per line; '# ' at the start = a yellow heading; '' = a gap. Font supports A-Z 0-9 and  . , : ! ? - _ ' / + * > < = ( )
    creditsSeconds: 38,      // how long the credits take to scroll (the credits song, assets/music/victory.mp3, is about 35 s and loops)
    credits: [
      '# THANKS FOR PLAYING!', 'A CLEVER NAME PODCAST EXCLUSIVE', '',
      'THANKS TO ALL THE TARDS THAT HAVE', 'SUPPORTED THE SHOW ALL THESE YEARS.',
      'NONE OF THIS WOULD HAVE BEEN POSSIBLE', 'WITHOUT YOU.', 'THANK YOU ALL!', '',
      'WE HOPE YOU ENJOYED THIS GAME.', 'THANKS FOR PLAYING!', '',
      '# THE CAST', 'TOM DESCHLONG', 'FACT SEAN', 'GIRTH WORM JIM', 'BOY SCOUT OF PODCASTING', 'TOM SALWAY', 'CUMMINEM', 'FAT OCHO MARTIN', 'ARTTY', '', ''
    ],
    // the DISCLAIMER: shown as a pop-up once each time the game opens (after the first click on the title picture) and any time the ! button on the title screen is pressed. One string per paragraph ('' = a gap); long lines wrap by themselves.
    disclaimer: [
      'THIS GAME IS A WORK OF PARODY AND SATIRE.', '',
      'ALL CHARACTERS, NAMES, PLACES AND EVENTS ARE FICTIONAL. ANY LIKENESS TO REAL PEOPLE, PLACES OR BUSINESSES IS PURELY COINCIDENTAL.', '',
      'IT IS ALL JUST JOKES, MADE FOR FUN AND NOT MEANT TO OFFEND ANYONE.', '',
      'NO POOPS WERE HARMED IN THE MAKING OF THIS GAME.'
    ],
    // the COLLECTION page: one entry per secret (id = the secret's id used by B.secret(); an entry with  boss: 'goose', kills: 10  is a BOSS: beat that level's boss `kills` times in total (any run, saved in this browser) to unlock it - see bossId in the level files; sprite = small in-game sheet, art = big sheet for this page, both in assets/manifest.js; optional chance = its own 0-1 odds). Locked ones show a silhouette and the hint.
    collection: [
      { id: 'fella', sound: 'yellowmenace', sprite: 'fella', art: 'fella_big', name: 'YELLOW MENACE', quote: 'CAN\'T USE ELECTRICITY SOME DAYS.', where: 'FOUND IN THE SEWERS', hint: 'RARELY SEEN IN THE SEWERS...' },
      { id: 'sewerrat', sound: 'ratdie', sprite: 'sewerrat', art: 'sewerrat', name: 'SEWER RAT', quote: 'SPENDS A LARGE AMOUNT OF TIME IN TUNNELS AND SEWERS.', where: 'FOUND IN THE SEWERS', hint: 'SQUASH EVERY RAT IN THE SEWERS...' },
      { id: 'trainfella', sound: 'alboom', sprite: 'skytrainfella', art: 'trainfella_big', name: 'MAGIC CARPET RIDER', quote: 'I LIKE GOATS.', where: 'FOUND IN SKY HIGH', hint: 'BEAT EVERY SINGLE ONE IN SKY HIGH...' },
      { id: 'tiremonkey', sound: 'oopsie', sprite: 'tiremonkey', art: 'tiremonkey_big', name: 'OOPSIE', quote: 'DRIVING WITH FLIP FLOPS.', where: 'FOUND IN TIRE DODGE', hint: 'RARELY SEEN AT TIRE DODGE...' },
      { id: 'treefella', sound: 'betterchoice', sprite: 'treefella', art: 'treefella_big', name: 'THE BETTER CHOICE', quote: 'HARD WORKING, SPEAK LITTLE ENGLISH.', where: 'FOUND IN THE JUNGLE', hint: 'RARELY SEEN IN THE JUNGLE...' },
      { id: 'torontofella', sound: 'visashort', sprite: 'torontofella', art: 'torontofella_big', name: 'GTA CITIZEN', quote: 'JUST YOUR AVERAGE HARD WORKING CANADIAN.', where: 'FOUND DOWNTOWN', hint: 'RARELY SEEN DOWNTOWN...' },
      { id: 'railfella', sound: 'guy1', sprite: 'railfella', art: 'railfella_big', name: 'CRASH VINDALOO', quote: 'WHEN HE\'S DRIVING STAY FAR AWAY.', where: 'FOUND ON THE RAILS', hint: 'RARELY SEEN ON THE RAILS... STOMP HIM!' },
      { id: 'mahalfella', sound: 'biowarfare', sprite: 'mahalfella', art: 'mahalfella_big', name: 'BIOLOGICAL WARFARE', quote: 'CAN\'T BREATHE.', where: 'FOUND IN TRASH MAHAL', hint: 'RARELY SEEN IN TRASH MAHAL...' },
      { id: 'poop', sound: 'splat', stat: 'poops', need: 5000, art: 'poop_big', name: 'POOP', quote: 'IT\'S POOP...', where: 'COLLECTED 5000 POOPS', hint: 'COLLECT 5000 POOPS IN TOTAL' },
      { id: 'luckyfella', sound: 'luckyfella', sprite: 'luckyfella', art: 'luckyfella_big', global: true, chance: 0.02, name: 'LUCKY YELLOW FELLA', quote: 'LOVE YOU LONG TIME.', where: 'FOUND ANYWHERE', hint: 'RARELY SEEN... ANYWHERE...' },
      { id: 'piraterat', sound: 'ratdie', sprite: 'piraterat', art: 'piraterat_big', chance: 1 / 15, name: 'MEDIA MANAGER', quote: 'CAN BE FOUND WORKING AT THE HIGHEST LEVELS OF MEDIA.', where: 'HIDING IN THE RAT KING FIGHT', hint: 'SOMETIMES HIDES IN THE RAT KING FIGHT...' },
      { id: 'skydragon', sound: 'rulerofczars', stat: 'dragons', need: 20, art: 'skydragon_big', name: 'RULER OF CZARS', quote: 'HAMMER AND SICKLE.', where: 'FOUND IN SKY HIGH', hint: 'SHOOT DOWN DRAGONS IN SKY HIGH' },
      { id: 'golddragon', sound: 'goldenczar', chance: 0.01, art: 'golddragon_big', name: 'GOLDEN CZAR', quote: 'WHAT\'S BETTER THAN A GOLD RUSSIAN DRAGON?', where: 'FOUND IN SKY HIGH', hint: 'SOMETIMES A DRAGON IS GOLD... SHOOT HIM!' },
      { id: 'boss_tire', sound: 'machineshort', boss: 'tire', kills: 10, art: 'coltire', name: 'TIRE CHUCKERS', quote: 'IT\'S LIKE INDIAN DODGEBALL OR SOMETHING IDK.', where: 'LEVEL 11 - TIRE DODGE', hint: 'BEAT TIRE DODGE 10 TIMES' },
      { id: 'bathfella', sound: 'theog', sprite: 'bathfella', art: 'bathfella_big', name: 'THE OG', quote: 'JUST A LITTLE BIT OF FASCISM.', where: 'HIDING IN BATHROOM INVADERS', hint: 'SOMETIMES HIDES IN THE BATHROOM FIGHT...' },
      { id: 'seaserpent', sound: 'rainbowserpent', sprite: 'seaserpent', art: 'seaserpent_big', name: 'RAINBOW SERPENT', quote: 'MEET HIM IN THE BATHROOM AT THE PINK PONY CLUB.', where: 'LURKING IN TRASH MAHAL', hint: 'SOMETHING LURKS IN THE WATER... JUMP IN?' },
      { id: 'viperfella', sound: 'moneyholder', sprite: 'viperfella', art: 'viperfella_big', name: 'STRONG MONEY HOLDER', quote: 'MONEY MONEY MONEY.', where: 'HIDING IN THE VIPER FIGHT', hint: 'SOMETIMES HIDES IN THE VIPER FIGHT...' },
      { id: 'ballfella', sound: 'ballfella', sprite: 'ballfella', art: 'ballfella_big', name: 'BALL FELLA', quote: 'MAY SPONTANEOUSLY EXPLODE.', where: 'HIDING IN THE COBRA CHICKEN FIGHT', hint: 'SOMETIMES HIDES IN THE COBRA CHICKEN FIGHT...' },
      { id: 'cowfella', sound: 'slavicfella', sprite: 'cowfella', art: 'cowfella_big', name: 'SLAVIC FELLA', quote: 'PASTIMES INCLUDE SQUATTING AND VODKA.', where: 'HIDING IN THE COW GOD FIGHT', hint: 'SOMETIMES HIDES IN THE COW GOD FIGHT...' },
      { id: 'visa', sound: 'visashort', stat: 'visas', need: 20, art: 'visa_big', name: 'CANADIAN VISA', quote: 'MIGHT BE THE EASIEST THING TO EVER ACQUIRE.', where: 'PICKED UP 20 TIMES', hint: 'PICK UP 20 VISAS (ONE PER LEVEL COUNTS)' },
      { id: 'carpet', sound: 'power', stat: 'carpets', need: 20, art: 'carpet_big', name: 'MAGIC CARPET', quote: 'DON\'T NEED A LICENSE TO DRIVE THIS BAD BOY.', where: 'RIDDEN 20 TIMES', hint: 'RIDE THE MAGIC CARPET 20 TIMES (ONE PER LEVEL COUNTS)' },
      { id: 'goldpoop', sound: 'power', stat: 'goldpoops', need: 20, art: 'goldpoop_big', name: 'THE GOLDEN POOP', quote: 'THE ULTIMATE WEAPON.', where: 'PICKED UP 20 TIMES', hint: 'PICK UP 20 GOLDEN POOPS (ONE PER LEVEL COUNTS)' },
      { id: 'boss_goose', sound: 'honk', boss: 'goose', kills: 10, art: 'colgoose', name: 'THE COBRA CHICKEN', quote: 'SOME SAY IT\'S A CHICKEN. SOME SAY IT\'S A COBRA.', where: 'BOSS OF LEVEL 3', hint: 'BEAT THE COBRA CHICKEN 10 TIMES' },
      { id: 'boss_ratking', sound: 'ratking', boss: 'ratking', kills: 10, art: 'ratking_big', name: 'THE RAT KING', quote: 'WAS PROMISED 3000 YEARS AGO.', where: 'BOSS OF LEVEL 6', hint: 'BEAT THE RAT KING 10 TIMES' },
      { id: 'boss_tub', sound: 'bathtub', boss: 'tub', kills: 10, art: 'coltub', name: 'THE BATHTUB', quote: 'THE MOST HATED OF ADVERSARIES.', where: 'BOSS OF LEVEL 7', hint: 'BEAT THE BATHROOM BOSS 10 TIMES' },
      { id: 'boss_bear', sound: 'whompabear', boss: 'bear', kills: 10, art: 'colbear', name: 'WHOMPA BEAR', quote: 'HE WILL CHASE YOU. HE WILL FIND YOU. BEWARE.', where: 'BOSS OF LEVEL 8', hint: 'SURVIVE THE BEAR CHASE 10 TIMES' },
      { id: 'boss_bigrig', sound: 'truckhorn', boss: 'bigrig', kills: 10, art: 'colbigrig', name: 'BIG RIG', quote: 'THE NOT SO SILENT ASSASSIN.', where: 'BOSS OF LEVEL 9', hint: 'BEAT THE BIG RIG 10 TIMES' },
      { id: 'boss_viper', sound: 'viperhiss', boss: 'viper', kills: 10, art: 'colviper', name: 'THE VIPER', quote: 'JUST YOUR AVERAGE SNAKE.', where: 'BOSS OF LEVEL 12', hint: 'BEAT THE VIPER 10 TIMES' },
      { id: 'boss_cowgod', sound: 'moo', boss: 'cowgod', kills: 10, art: 'colcowgod', name: 'THE COW GOD', quote: 'TASTES DELICIOUS MEDIUM RARE.', where: 'BOSS OF LEVEL 13', hint: 'BEAT THE COW GOD 10 TIMES' },
      { id: 'megapoop', sound: 'win', goldall: true, frames: 6, art: 'megapoop_big', name: 'THE MEGA POOP', quote: 'YOU DID IT!', where: 'A GOLDEN POOP ON EVERY LEVEL', hint: 'GET THE GOLDEN POOP (EVERY POOP) ON EVERY LEVEL' }
    ],
    // the MUSIC CHANGER (title menu + options): [music name (as in manifest music_<name>), name shown in the menu (14 letters max)]
    musicTracks: [['title', 'MAIN THEME'], ['level', 'JUNGLE'], ['city', 'DOWNTOWN'], ['boss', 'SHOWDOWN'], ['rails', 'INDIA EXPRESS'], ['sewer', 'SEWERS'], ['ratboss', 'RAT KING'], ['boss2', 'THE EYE'], ['bathroom', 'PLUNGER PROT.'], ['bear', 'BLIZZARD'], ['sky', 'SOARING CLOUDS'], ['trash', 'RAGA JUNKYARD'], ['tires', 'TIRE DODGE'], ['viper', 'VIPER'], ['cowgod', 'COW GOD']],
    secretChance: 0.1,       // chance (0-1) per run that a level's secret bonus creature appears (sewer level). ?secret=1 in the address forces it
    extraLifeEvery: 20,      // collect this many poops in a level = +1 life (0 = off)
    extraLifeScore: 25000,   // every this many points = +1 life (0 = off)
    lifeCap: 6,              // never more than this many lives at once
    blasterSeconds: 12,      // how long a golden poop lets you throw poops
    visaMusicDuck: 0.15,  // while the visa theme plays the normal music is turned down to this fraction (1 = no change, 0 = silent)
    shieldSeconds: 5,        // how long a visa makes you invulnerable
    timeLimit: 180,          // seconds PER LEVEL (running out = game over). Lives refill every level; the score carries over.

    maxParallax: 0.5,        // a wide background never moves faster than this x the camera speed
    parallax: 0.12,          // how much the backdrop picture drifts as you run (0 = completely still, 0.25 = more movement)
    smoothScaling: true,     // false = plain pixel scaling (can shimmer when the window isn't an exact multiple of 384x224)

    music: true,
    musicVolume: 0.7,        // 0..1  (0.55 suits the built-in tune; 0.7 matches the custom 8-bit track)
    sfxVolume: 0.8,          // 0..1
  levelFlags: { 0: 'india', 1: 'canada', 3: 'india', 4: 'israel', 7: 'canada', 9: 'india' },   // goal-pole flag per level, by 0-based level index: 0 Jungle Temple, 1 Downtown, 3 On the Rails, 4 Sewers, 7 Bear Chase, 9 Trash Mahal. Any level not listed flies the Canadian one (the flags: canada, india, israel - drawn in js/game.js)
  goldenBonus: 5000,                // bonus points on the clear screen for collecting EVERY poop in a level (golden poop)
  sfxGain: { ratdie: 1.0, visa: 1.0, viperhiss: 0.55, slavicfella: 0.4 },   // trim single sounds: 1 = normal, 1.5 = 50% louder, 0.8 = 20% quieter. Name = the sfx_... key in assets/manifest.js without 'sfx_'
    layerGain: { viper: 0.6 },  // a level's quiet second track (music_<name>_layer in assets/manifest.js) next to its music: 1 = as loud as the music, 0.3 = default, 0.6 = the snake charmer under the viper boss
    startMuted: false,

    leaderboard: {
      // 'auto'   = use the shared server list (api/scores.php) if it answers, otherwise this browser only
      // 'server' = same as auto (kept for clarity)
      // 'local'  = never talk to a server, scores live in this browser only
      mode: 'auto',
      endpoint: 'api/scores.php',
      storageKey: 'funkrunner.scores.v1',
      maxNameLength: 10,
      topN: 10
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
