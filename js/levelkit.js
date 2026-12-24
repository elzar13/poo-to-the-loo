/*
 * levelkit.js - the little toolbox the level files use to "paint" a level.
 * (level1.js and level2.js are built with it. To make your own level: copy
 * level2.js, change the calls, add the file to index.html. That's it.)
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  const TILE = { EMPTY: 0, GRASS: 1, DIRT: 2, BRICK: 3, CRUMBLE: 4, SPIKES: 5, PLATE: 6, ONEWAY: 7, ICE: 8, SNOW: 9, GARBAGE: 10 };

  function Builder(name, cols, rows, extra) {
    this.cols = cols;
    this.rows = rows;
    this.G = rows - 2; // ground (grass) row
    this.tiles = new Uint8Array(cols * rows);
    this.out = {
      name, cols, rows, coins: [], throwers: [], vents: [], walkers: [], sitters: [], flyers: [], saws: [], swings: [], drips: [], pucks: [], checkpoints: [], powerups: [],
      start: { col: 2 }, goal: null
    };
    Object.assign(this.out, extra || {});   // optional: theme, sub (subtitle), timeLimit
  }
  Builder.prototype = {
    set(c, r, id) { if (c >= 0 && c < this.cols && r >= 0 && r < this.rows) this.tiles[r * this.cols + c] = id; return this; },
    // terrain
    ground(c0, c1) { for (let c = c0; c <= c1; c++) { this.set(c, this.G, TILE.GRASS); this.set(c, this.G + 1, TILE.DIRT); } return this; },
    // raised ground: a block of street h tiles above the normal ground level (rooftops, plateaus, stairs). Works over a pit too.
    // ice floor (slippery) - same as ground() but the top tile is ICE
    ice(c0, c1) { for (let c = c0; c <= c1; c++) { this.set(c, this.G, TILE.ICE); this.set(c, this.G + 1, TILE.DIRT); } return this; },
    // deep snow floor: slows you down (same as ground() but the top tile is SNOW)
    snow(c0, c1) { for (let c = c0; c <= c1; c++) { this.set(c, this.G, TILE.SNOW); this.set(c, this.G + 1, TILE.DIRT); } return this; },
    // garbage heap floor (level 12): slows you down like deep snow (same as ground() but the top tile is a pile of rubbish)
    trash(c0, c1) { for (let c = c0; c <= c1; c++) { this.set(c, this.G, TILE.GARBAGE); this.set(c, this.G + 1, TILE.DIRT); } return this; },
    // a poop THROWER (level 12): stands on tile (c, row) and lobs poop at you. skin 0 white | 1 blue | 2 green. o = { period, range, phase, pace, hop }
    thrower(c, row, skin, o) { this.out.throwers.push(Object.assign({ col: c, row: row == null ? this.G - 1 : row, skin: skin || 0 }, o || {})); return this; },
    // a toxic VENT in the ground at column c: bubbles for `warn` frames, then puffs poison gas for `dur` frames, every `period` frames. phase offsets the timing.
    vent(c, period, phase, o) { this.out.vents.push(Object.assign({ col: c, period: period || 170, phase: phase || 0 }, o || {})); return this; },
    // a puck lane on `row` between columns c0..c1: dir -1 = shot from the right end, 1 = from the left. period in frames.
    puck(row, c0, c1, period, phase, dir, speed) { this.out.pucks.push({ row, c0, c1, period: period || 160, phase: phase || 0, dir: dir || -1, speed: speed || 2.2 }); return this; },
    raise(c0, c1, h) { for (let c = c0; c <= c1; c++) { for (let r = this.G - h; r <= this.G + 1; r++) this.set(c, r, r === this.G - h ? TILE.GRASS : TILE.DIRT); } return this; },
    plate(c0, c1) { for (let c = c0; c <= c1; c++) this.set(c, this.G, TILE.PLATE); return this; },   // pop-up spike trap
    spikes(c0, c1) { for (let c = c0; c <= c1; c++) this.set(c, this.G - 1, TILE.SPIKES); return this; },
    brick(c, r) { return this.set(c, r, TILE.BRICK); },
    towers(c0, heights) { heights.forEach((h, i) => { for (let k = 1; k <= h; k++) this.set(c0 + i, this.G - k, TILE.BRICK); }); return this; },
    oneway(c0, c1, r) { for (let c = c0; c <= c1; c++) this.set(c, r, TILE.ONEWAY); return this; },
    crumble(c0, c1, r) { for (let c = c0; c <= c1; c++) this.set(c, r, TILE.CRUMBLE); return this; },
    // things
    start(col) { this.out.start = { col }; return this; },
    coin(c, r) { this.out.coins.push({ col: c, row: r }); return this; },
    coinRow(c, r, n) { for (let i = 0; i < n; i++) this.coin(c + i, r); return this; },
    coinArc(c, n, r, bulge) { for (let i = 0; i < n; i++) this.coin(c + i, r - Math.round(bulge * Math.sin(Math.PI * i / Math.max(1, n - 1)))); return this; },
    sitter(c, voice, r) { this.out.sitters.push({ col: c, voice, row: r == null ? this.G - 1 : r }); return this; },   // voice 1-3 = which guy (picture + sound)
    walker(c, r) { this.out.walkers.push({ col: c, row: r == null ? this.G - 1 : r }); return this; },
    flyer(c, r, range) { this.out.flyers.push({ col: c, row: r, range: range || 32 }); return this; },
    // visa shield: floats around its tile (range = how far it drifts sideways, in px); row 8-9 is a good height
    powerup(c, r, range) { this.out.powerups.push({ col: c, row: r, range: range == null ? 22 : range }); return this; },
    // golden poop: grab it and you can throw poops at enemies for a while (press the fire button)
    golden(c, r, range) { this.out.powerups.push({ col: c, row: r, range: range == null ? 18 : range, kind: 'blaster' }); return this; },
    // axis 'x' = patrols left/right, 'y' = bobs up/down. centre is the tile + offset in px
    saw(c, axis, range, speed, phase, cyPx) {
      this.out.saws.push({ col: c, axis, range, speed, phase: phase || 0, cy: cyPx == null ? this.G * 16 - 8 : cyPx });
      return this;
    },
    // a swinging trap (a pendulum): hangs from a beam `ropeTiles` tiles above the surface it swings over (surfaceRow = the row of the floor/roof top it hangs above)
    // and swings through column c. At the bottom of its swing it skims the surface (jump over it); at the ends of the swing it is lifted clear of your head.
    // amp = how far it swings, in radians (0.8-1.0); speed = radians per frame the swing phase advances (0.04 = one swing every ~2.6 s); phase offsets the timing;
    // kind = the look: 'log' (a spiked log on a vine), 'ball' (an iron wrecking ball on a chain), 'junk' (a spiked lump of scrap), 'rust' (a rusty sewer ball)
    swing(c, surfaceRow, ropeTiles, amp, speed, phase, kind) {
      this.out.swings.push({ col: c, py: (surfaceRow - ropeTiles) * 16, len: ropeTiles * 16 - 10, amp: amp == null ? 0.9 : amp, speed: speed == null ? 0.045 : speed, phase: phase || 0, kind: kind || 'ball' });
      return this;
    },
    // toxic ceiling drip above column c: every `period` frames goo gathers for 50 frames, then falls. phase offsets the timing.
    drip(c, period, phase, topPx) { this.out.drips.push({ col: c, period: period || 150, phase: phase || 0, top: topPx == null ? 68 : topPx }); return this; },
    checkpoint(c) { this.out.checkpoints.push({ col: c }); return this; },
    // boss fight. col = where the boss sleeps, arena = [firstCol, lastCol] of the arena, door = cols of the brick door that
    // opens when the boss is beaten. rows used for the seal/door: G-1 .. G-4. hp = poop hits to beat it.
    boss(o) {
      const G = this.G, rows = [G - 1, G - 2, G - 3, G - 4];
      const seal = [], door = [];
      rows.forEach((r) => { seal.push([o.arena[0] - 1, r]); o.door.forEach((c) => { door.push([c, r]); this.set(c, r, TILE.BRICK); }); });
      this.out.boss = Object.assign({ hp: 12, trigger: o.arena[0] + 2, flyY: 34, airTime: 420, groundTime: 480, endOnDefeat: true }, o, { seal, door });
      return this;
    },
    // TIRE DODGE level (js/dodge.js): see leveltires.js for every setting
    dodge(o) { this.out.dodge = o; return this; },
    // VIPER boss level (js/viper.js): see levelviper.js for every setting
    viper(o) { this.out.viper = o || {}; return this; },
    // COW GOD boss level (js/cowgod.js): see levelcowgod.js for every setting
    cow(o) { this.out.cow = o || {}; return this; },
    // FLYING level (js/sky.js): B.sky({speed, bossCam (px), bossHp}), B.foe(x px, y px, 'bird'|'jet'|'balloon'), B.skyCp(camX px)
    sky(o) { this.out.sky = Object.assign({ holdGap: 18, tapGap: 5, speed: 0.8, bossCam: 3400, bossHp: 70, foes: [], cps: [] }, o); return this; },
    foe(x, y, type) { this.out.sky.foes.push({ x, y, type }); this.out.sky.foes.sort((a, b) => a.x - b.x); return this; },
    skyCp(camX) { this.out.sky.cps.push(camX); return this; },
    // a secret bonus creature that only shows up in some runs (CONFIG.secretChance): floats around (col,row), drifts `range` px sideways, touch it for points.
    // id = its entry in CONFIG.collection (name, picture, quote)
    // a SQUAD collectible: beat EVERY enemy of this kind in the level (stomp or shoot) and `id` (an entry of CONFIG.collection) is unlocked. kind = 'walker' | 'flyer' | ['walker','flyer'].
    // While it is still locked the screen shows how many are left ("SEWER RATS 3/12"); once it is in the collection that stops. label = the plural for that counter.
    squad(id, kind, label, unlockLabel) { this.out.squad = { id, kinds: [].concat(kind), label: label || 'ENEMIES', unlockLabel: unlockLabel || 'SQUAD DOWN!' }; return this; },
    secret(id, c, r, range) { (this.out.secrets = this.out.secrets || []).push({ id, col: c, row: r, range: range || 30 }); return this; },
    // a RARE WALKER (about 1 run in 10, like a secret): an ordinary walker with its own picture (sheet = the entry's `sprite`: walk A | walk B | squished) standing on row `r`; stomp or shoot him `hp` times to unlock `id`
    rareWalker(id, c, r, hp) { (this.out.secrets = this.out.secrets || []).push({ id, col: c, row: r == null ? this.G - 1 : r, walker: true, hp: hp || 3 }); return this; },
    // a RARE FOE (Sky High): about 1 run in 100 one of the dragon gunners is replaced by a gold one (id = its CONFIG.collection entry); shooting him down unlocks it
    rareFoe(id) { (this.out.secrets = this.out.secrets || []).push({ id, foe: true, col: 0, row: 0 }); return this; },
    // a WATER SECRET (Trash Mahal): about 1 run in 10 a creature lurks in ONE of the pits (`pits` = [[firstCol, lastCol], ...]); losing a life by falling into THAT pit unlocks it
    waterSecret(id, pits) { (this.out.secrets = this.out.secrets || []).push({ id, water: true, pits, col: 0, row: 0 }); return this; },
    goal(c, topRow) { this.out.goal = { col: c, topRow }; return this; },
    build() { this.out.tiles = this.tiles; return this.out; }
  };

  FR.TILE = TILE;
  FR.Builder = Builder;
})(typeof window !== 'undefined' ? window : globalThis);
