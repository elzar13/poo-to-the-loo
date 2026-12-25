/*
 * engine.js - the rules of the game: physics, collisions, enemies, traps,
 * scoring. Contains NO drawing and NO browser calls, so it can also be run
 * headlessly (tools/test.js does exactly that).
 *
 * Usage:   const world = new FR.World(FR.LEVELS[0], { lives: 3, timeLimit: 180, startScore: 0 });
 *          world.update({ left, right, jump, jumpPressed });   // call 60x per second
 *          world.events  -> array of things that happened this step (the game plays sounds from it)
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  const T = 16;
  const STAND_H = 14, CROUCH_H = 8;           // player hitbox heights (standing / holding down)
  const TILE = { EMPTY: 0, GRASS: 1, DIRT: 2, BRICK: 3, CRUMBLE: 4, SPIKES: 5, PLATE: 6, ONEWAY: 7, ICE: 8, SNOW: 9, GARBAGE: 10 };

  // Feel of the controls. Units: pixels and frames (60 fps).
  const PHYS = {
    runMax: 1.75, accel: 0.12, airAccel: 0.09, skid: 0.26, friction: 0.14, airFriction: 0.02,
    gravity: 0.33, maxFall: 6.5,
    jumpV: -6.1,          // normal jump (tap/short press)
    holdLift: 1.15,       // keep jump held on the way up and you float up 15% higher (gravity is lighter while rising and held)
    boostDelay: 30,       // frames (0.5 s) you must keep holding left/right before you start to speed up
    boostRamp: 45,        // ...then it takes this long to reach the top speed
    boostMax: 1.15,        // top speed = runMax x this
    cutV: -2.4,           // releasing the button early caps the upward speed here
    coyote: 6,            // frames you can still jump after walking off a ledge
    buffer: 7,            // frames a jump press is remembered before landing
    stompBounce: -4.0, stompBounceHeld: -6.0
  };
  const SCORE = { coin: 100, stomp: 200, perSecond: 10, perLife: 500 };

  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const INV = { CW: 26, CH: 22, SP: 18, STEP: 6, DROP: 8 };        // the invader grid: cell size, sprite size, sideways step, drop at each wall
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  class World {
    constructor(level, cfg) {
      cfg = cfg || {};
      this.level = level;
      this.cols = level.cols; this.rows = level.rows;
      this.W = this.cols * T; this.H = this.rows * T;
      this.tiles = Uint8Array.from(level.tiles);
      this.insane = !!cfg.insane; this.hard = !!cfg.hard || this.insane;                     // HARD RUN: every kind of checkpoint is off (dying = the level starts again)
      this.god = !!cfg.god;                       // testing only: hazards/enemies cannot hurt
      this.maxLives = Math.max(cfg.baseLives || 0, cfg.lives || 3);
      this.lives = cfg.lives || 3;
      this.scoreLifeStep = cfg.scoreLifeStep || 0; this.scoreLifeMark = this.scoreLifeStep ? Math.floor((cfg.startScore || 0) / this.scoreLifeStep) : 0; this.extraLifeEvery = cfg.extraLifeEvery || 0; this.lifeCap = cfg.lifeCap || 6; this.extraLives = 0;
      this.timeLeft = Math.round((cfg.timeLimit || 180) * 60);
      this.carried = cfg.startScore || 0;            // points banked from earlier levels
      this.score = this.carried; this.stomps = 0; this.coinCount = 0; this.deaths = 0;
      this.t = 0; this.events = []; this.status = 'playing';  // playing | dying | winning | cleared | over
      this.overReason = null;
      this.tally = null;

      this.coins = level.coins.map((c, i) => ({ x: c.col * T, y: c.row * T, got: false, i }));
      this.totalCoins = this.coins.length;

      this.enemies = [];
      this.walkerHp = level.walkerHp || 1;                               // 2 = armored goalies: it takes two stomps/poops
      const WS = level.walkerSize || { w: 12, h: 12 };                  // a level can have bigger walkers (the sewer rats)
      level.walkers.forEach((w) => this.enemies.push({
        kind: 'walker', hp: this.walkerHp, hit: 0, x: w.col * T + Math.floor((T - WS.w) / 2), y: (w.row + 1) * T - WS.h, w: WS.w, h: WS.h,
        vx: 0, vy: 0, dir: -1, speed: 0.45, onGround: false, squish: 0, dead: false
      }));
      (level.sitters || []).forEach((w) => this.enemies.push({          // the guys sitting cross-legged on the roof: stand still, stomp or shoot them; each has its own voice
        kind: 'walker', voice: w.voice, x: w.col * T + 1, y: (w.row + 1) * T - 20, w: 14, h: 20,
        vx: 0, vy: 0, dir: -1, speed: 0, onGround: false, squish: 0, dead: false
      }));
      // the THROWERS (level 12): fellas who stand their ground and lob poop at you (js/engine.js: updateThrower). skin 0-2 = which fella
      this.tossed = [];
      const TC = Object.assign({ range: 210, period: 120, windup: 26 }, level.throwerCfg || {});
      (level.throwers || []).forEach((q, i) => this.enemies.push({
        kind: 'thrower', skin: q.skin || 0, voice: (q.skin || 0) + 1, hp: 1, hit: 0, x: q.col * T + 2, y: (q.row + 1) * T - 22, w: 12, h: 22, vx: 0, vy: 0, dir: -1, face: -1, speed: 0.3, home: q.col * T + 2,
        pace: q.pace == null ? 14 : q.pace, state: 'idle', st: 0, cd: q.phase == null ? 40 + (i * 37) % 60 : q.phase, period: q.period || TC.period, range: q.range || TC.range, windup: TC.windup, hop: q.hop != null ? q.hop : 3, tosses: 0,
        onGround: false, squish: 0, dead: false
      }));
      // toxic vents (level 12): a grate in the ground that bubbles, then puffs a column of poison gas
      this.vents = (level.vents || []).map((v) => ({ col: v.col, x: v.col * T + 8, period: v.period || 170, phase: v.phase || 0, warn: v.warn || 50, dur: v.dur || 64, maxH: v.maxH || 44, floor: this.groundY(v.col), state: 'wait', h: 0 }));
      level.flyers.forEach((f, i) => this.enemies.push({
        kind: 'flyer', x: f.col * T + 2, y: f.row * T + 3, w: 12, h: 10, x0: f.col * T + 2, y0: f.row * T + 3,
        range: f.range, dir: 1, ph: i * 1.7, dead: false, squish: 0
      }));

      // the SQUAD collectible (B.squad in the level file): every enemy of the chosen kind gets a number; beat them all to unlock the collectible
      this.squad = null;
      if (level.squad) {
        let n = 0; this.enemies.forEach((e) => { if (level.squad.kinds.includes(e.kind) && !e.minion && !e.voice) e.sq = n++; });
        if (n) this.squad = { cfg: level.squad, killed: new Set(), total: n, done: false };
      }

      // visa power-ups: drift around, grant a few seconds of invulnerability (the shield)
      this.shieldFrames = cfg.shieldFrames || 300;
      this.blasterFrames = cfg.blasterFrames || 720; this.shots = []; this.shotKills = 0; this.secretPoints = 2500;
      this.powerups = (level.powerups || []).map((q, i) => ({
        kind: q.kind || 'shield', x0: q.col * T + 2, y0: q.row * T + 2, x: q.col * T + 2, y: q.row * T + 2, w: 12, h: 12, range: q.range, ph: i * 2.3, got: false
      }));

      (cfg.secrets || []).forEach((id) => {                              // the secret creatures: only the ones this run rolled
        const s = (level.secrets || []).find((x) => x.id === id); if (!s) return;
        if (s.water) { const pt = s.pits[(cfg.secretRoll || 0) % s.pits.length]; this.waterSecret = { id, c0: pt[0], c1: pt[1], got: false }; return; }
        if (s.foe) { (this.rareFoes = this.rareFoes || []).push(id); return; }
        if (s.walker) {                                                 // a RARE WALKER: an ordinary-looking walker (own picture) on the ground; beat it to unlock it (stomp or shoot; takes `hp` hits)
          this.enemies.push({ kind: 'walker', rare: id, hp: s.hp || 3, hit: 0, x: s.col * T + 1, y: (s.row + 1) * T - WS.h, w: WS.w, h: WS.h, vx: 0, vy: 0, dir: -1, speed: 0.45, onGround: false, squish: 0, dead: false });
          return;
        }
        this.powerups.push({ kind: 'secret', id, x0: s.col * T, y0: s.row * T, x: s.col * T, y: s.row * T, w: 22, h: 26, range: s.range, ph: 0, got: false });
      });

      // toxic drips: green goo gathers on a ceiling pipe, then falls to the floor. Touch it and you lose a life.
      this.drips = (level.drips || []).map((d) => {
        let floor = this.rows * T;                                   // fall until the first solid tile below (or the water)
        for (let r = 0; r < this.rows; r++) { const id = this.tiles[r * this.cols + d.col]; if (id && id !== TILE.SPIKES && id !== TILE.PLATE) { floor = r * T; break; } }
        const wet = floor >= this.rows * T;
        return { col: d.col, x: d.col * T + 8, period: d.period, phase: d.phase, top: d.top, floor: wet ? 204 : floor, wet, state: 'wait', y: d.top, vy: 0 };
      });

      // puck lanes: every `period` frames a warning flashes at one end of the lane, then a puck flies down it
      this.pucks = (level.pucks || []).map((d) => ({ row: d.row, c0: d.c0, c1: d.c1, period: d.period, phase: d.phase, dir: d.dir, speed: d.speed, state: 'wait', x: 0, y: d.row * T + 4 }));

      this.saws = level.saws.map((s) => ({
        cx: s.col * T + 8, cy: s.cy, axis: s.axis, range: s.range, speed: s.speed, phase: s.phase,
        x: s.col * T + 8, y: s.cy, r: 6
      }));

      this.swings = (level.swings || []).map((s) => ({ px: s.col * T + 8, py: s.py, len: s.len, amp: s.amp, speed: s.speed, phase: s.phase, kind: s.kind, th: 0, x: s.col * T + 8, y: s.py + s.len, r: 6 }));

      this.crumbles = {}; this.crumbleList = [];
      this.traps = []; this.trapAtKey = {};
      for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
        const id = this.tiles[r * this.cols + c];
        if (id === TILE.CRUMBLE) { const s = { col: c, row: r, state: 'idle', timer: 0 }; this.crumbles[r * this.cols + c] = s; this.crumbleList.push(s); }
        if (id === TILE.PLATE) { const s = { col: c, row: r, state: 'idle', timer: 0, h: 0 }; this.traps.push(s); this.trapAtKey[r * this.cols + c] = s; }
      }

      this.checkpoints = level.checkpoints.map((c) => ({ col: c.col, x: c.col * T, active: false, gy: this.groundY(c.col) }));
      this.goal = level.goal ? { col: level.goal.col, topRow: level.goal.topRow, gy: this.groundY(level.goal.col) } : null;

      this.bossCfg = level.boss || null; this.boss = null; this.bossProj = []; this.bossBonus = 0;
      if (this.bossCfg) this.resetBoss();

      this.chase = null; if (level.chase) { this.initChase(level); if (level.chase.lifeEvery != null) this.extraLifeEvery = level.chase.lifeEvery; }   // the runner level (js/chase.js); lifeEvery 0 = no 1UPs from poops
      this.viper = null;                                                          // the viper boss (js/viper.js): set up after the player exists, below
      this.cow = null;                                                            // the cow god, the last boss (js/cowgod.js): set up after the player exists, below
      this.dodge = null; if (level.dodge) this.initDodge(level);                 // the tire-dodge level (js/dodge.js)
      this.sky = null; if (level.sky) this.initSky(level);
      if (level.sky && level.sky.lifeEvery) this.extraLifeEvery = level.sky.lifeEvery;   // lots of poops in the flying level: a 1UP costs more of them                                   // the flying level (js/sky.js)
      const sx = level.start.col * T + (T - 10) / 2;
      this.spawn = { x: sx, y: this.groundY(level.start.col) - 14 };
      this.player = { x: 0, y: 0, w: 10, h: 14, crouch: false, vx: 0, vy: 0, onGround: false, facing: 1, coyote: 0, buffer: 0, invuln: 0, shield: 0, holdDir: 0, holdT: 0, boost: 0, lift: false, blaster: 0, carpet: false, fireCd: 0, dead: false, deadT: 0, deadWhy: '', runT: 0, prevBottom: 0, pole: null };
      if (level.viper) this.initViper(level);                                     // the viper boss level (js/viper.js)
      if (level.cow) this.initCow(level);                                         // the cow god level (js/cowgod.js)
      this.placePlayer();
      this.player.invuln = 0;
    }

    // ------------------------------------------------------------ helpers
    // one enemy of the squad is down: count it (the same enemy twice counts once); the last one unlocks the collectible
    rareKill(e) { if (e.rare) { this.score += this.secretPoints; this.secretFound = true; this.emit('secret', { id: e.rare, x: e.x + e.w / 2, y: e.y, points: this.secretPoints }); } }
    squadKill(e) {
      const q = this.squad; if (!q || q.done || e.sq == null) return;
      q.killed.add(e.sq);
      const ev = { x: e.x + e.w / 2, y: e.y, id: q.cfg.id, label: q.cfg.label, n: q.killed.size, total: q.total };
      this.emit('squadKill', ev);
      if (q.killed.size >= q.total) { q.done = true; this.score += 1000; this.emit('secret', { id: q.cfg.id, label: q.cfg.unlockLabel, x: ev.x, y: ev.y, points: 1000 }); }
    }
    emit(type, data) { const e = data || {}; e.type = type; this.events.push(e); }

    groundY(col) {
      for (let r = 0; r < this.rows; r++) {
        const id = this.tiles[r * this.cols + col];
        if (id === TILE.GRASS || id === TILE.DIRT || id === TILE.BRICK || id === TILE.PLATE || id === TILE.ICE || id === TILE.SNOW || id === TILE.GARBAGE) return r * T;
      }
      return this.H;
    }
    tileAt(c, r) { return (c < 0 || c >= this.cols || r < 0 || r >= this.rows) ? 0 : this.tiles[r * this.cols + c]; }
    trapAt(c, r) { return this.trapAtKey[r * this.cols + c]; }
    crumbleAt(c, r) { return this.crumbles[r * this.cols + c]; }

    solid(c, r) {
      if (c < 0 || c >= this.cols) return true;       // invisible walls at both ends of the level
      if (r < 0 || r >= this.rows) return false;
      const id = this.tiles[r * this.cols + c];
      if (id === TILE.GRASS || id === TILE.DIRT || id === TILE.BRICK || id === TILE.PLATE || id === TILE.ICE || id === TILE.SNOW || id === TILE.GARBAGE) return true;
      if (id === TILE.CRUMBLE) { const s = this.crumbles[r * this.cols + c]; return !s || s.state !== 'gone'; }
      return false;
    }
    // solid OR one-way (used by enemy ledge detection)
    floorAt(c, r) { return this.solid(c, r) || this.tileAt(c, r) === TILE.ONEWAY; }

    placePlayer() {
      const p = this.player;
      p.h = STAND_H; p.crouch = false; p.x = this.spawn.x; p.y = this.spawn.y; p.vx = 0; p.vy = 0; p.onGround = false;
      p.coyote = 0; p.buffer = 0; p.dead = false; p.deadT = 0; p.invuln = 120; p.shield = 0; p.blaster = 0; p.fireCd = 0; this.shots = []; p.holdDir = 0; p.holdT = 0; p.boost = 0; p.pole = null; p.carpet = false;
      p.groggy = 0; if (this.viper || this.cow) p.blaster = 1e9;          // the viper / cow god fight: you always have your poops, and venom wears off when you respawn
      if (this.sky) this.skyPlace();
      if (this.chase) this.chasePlace();
      if (this.invTubCheckpoint && this.boss && this.boss.state === 'tubIntro' && this.bossCfg.checkpoint !== false) {       // back onto the magic carpet, in the arena
        p.x = (this.bossCfg.carpetCol || (this.bossCfg.arena[0] + 6)) * T + 8 - p.w / 2; p.y = this.boss.gy - 30; p.carpet = true; p.blaster = 1e9; p.onGround = false; p.invuln = 150;     // (the golden poop lasts the whole fight, so you keep your poop blaster too)
      }
    }

    resetHazards() {
      this.traps.forEach((t) => { t.state = 'idle'; t.timer = 0; t.h = 0; });
      this.crumbleList.forEach((s) => { s.state = 'idle'; s.timer = 0; });
      this.powerups.forEach((q) => { if (q.kind !== 'secret') q.got = false; });          // a lost shield can be picked up again
      if (this.sky) this.skyReset();
      if (this.viper) this.viperReset();                          // the viper boss: dying restarts the fight
      if (this.cow) this.cowReset();                              // the cow god: the arms you broke stay broken
      this.tossed = [];                                            // poops in the air vanish when you respawn
      if (this.dodge) this.dodgeReset();                          // the tire level: the tires vanish and the current stage starts again
      if (this.bossCfg) this.resetBoss();                         // dying to the boss = the fight starts over
    }

    // ---------------------------------------------------------- collisions
    moveX(e, dx) {
      if (!dx) return false;
      e.x += dx;
      const r0 = Math.floor(e.y / T), r1 = Math.floor((e.y + e.h - 0.01) / T);
      if (dx > 0) {
        const c = Math.floor((e.x + e.w - 0.001) / T);
        for (let r = r0; r <= r1; r++) if (this.solid(c, r)) { e.x = c * T - e.w; return true; }
      } else {
        const c = Math.floor(e.x / T);
        for (let r = r0; r <= r1; r++) if (this.solid(c, r)) { e.x = (c + 1) * T; return true; }
      }
      return false;
    }

    // returns 'land' | 'bonk' | null.  isPlayer=true makes crumbling blocks react.
    moveY(e, dy, isPlayer) {
      const prevBottom = e.y + e.h;
      e.y += dy;
      const c0 = Math.floor(e.x / T), c1 = Math.floor((e.x + e.w - 0.001) / T);
      if (dy >= 0) {
        const r = Math.floor((e.y + e.h) / T);
        for (let c = c0; c <= c1; c++) {
          const oneway = this.tileAt(c, r) === TILE.ONEWAY && prevBottom <= r * T + 0.001 && !(isPlayer && e.drop > 0);
          if (this.solid(c, r) || oneway) {
            e.y = r * T - e.h;
            if (isPlayer) for (let k = c0; k <= c1; k++) if (this.tileAt(k, r) === TILE.CRUMBLE) this.touchCrumble(k, r);
            return 'land';
          }
        }
      } else {
        const r = Math.floor(e.y / T);
        for (let c = c0; c <= c1; c++) if (this.solid(c, r)) { e.y = (r + 1) * T; return 'bonk'; }
      }
      return null;
    }

    touchCrumble(c, r) {
      const s = this.crumbleAt(c, r);
      if (s && s.state === 'idle') { s.state = 'shake'; s.timer = 40; this.emit('crumbleStart', { x: c * T + 8, y: r * T + 8 }); }
    }

    // ------------------------------------------------------------ updating
    update(inp) {
      inp = inp || {};
      if (this.status === 'over' || this.status === 'cleared') return;
      this.t++;
      if (this.scoreLifeStep && this.status === 'playing') {                 // every 25,000 points = +1 life (a score that jumps over the line still pays out once per 25,000)
        const m = Math.floor(this.score / this.scoreLifeStep);
        while (this.scoreLifeMark < m) { this.scoreLifeMark++; if (!this.insane && this.lives < this.lifeCap) { this.lives++; this.maxLives = Math.max(this.maxLives, this.lives); this.extraLives++; this.emit('extraLife', { x: this.player.x + 5, y: this.player.y }); } }
      }
      if (this.fake) { this.updateFake(); return; }                        // the fake "course clear": everything holds still
      this.updateCrumbles();
      this.updateTraps();
      this.updateSaws();
      this.updateSwings();
      this.updateDrips();
      this.updateVents();
      this.updateTossed();
      this.updatePucks();
      this.updateEnemies();
      this.updatePowerups();
      this.updateShots();
      if (this.status === 'playing') {
        this.updatePlayer(inp);
        this.interact(inp);
        if (this.boss && this.status === 'playing') this.updateBoss();
        if (this.eye && this.status === 'playing') this.updateEye();
        if (this.sky && this.status === 'playing') this.updateSky();
        if (this.chase && this.status === 'playing') this.updateChase();
        if (this.dodge && this.status === 'playing') this.updateDodge();
        if (this.viper && this.status === 'playing') this.updateViper();
        if (this.cow && this.status === 'playing') this.updateCow();
        if ((this.seq || this.carpet) && this.status === 'playing') this.updateArenaSeq();
        if (this.status === 'playing' && !this.eyeDead && --this.timeLeft <= 0) {
          this.timeLeft = 0; this.status = 'over'; this.overReason = 'time';
          this.emit('gameover', { reason: 'time' });
        }
      } else if (this.status === 'dying') this.updateDying();
      else if (this.status === 'winning') { this.updateWinning(); if (this.chase) this.chaseFinale(); }
    }

    updateCrumbles() {
      const p = this.player;
      for (const s of this.crumbleList) {
        if (s.state === 'shake') {
          if (--s.timer <= 0) { s.state = 'gone'; s.timer = 170; this.emit('crumble', { x: s.col * T + 8, y: s.row * T + 8 }); }
        } else if (s.state === 'gone') {
          if (--s.timer <= 0) {
            const box = { x: s.col * T, y: s.row * T, w: T, h: T };
            if (!(this.status === 'playing' && overlap(p, box))) s.state = 'idle'; else s.timer = 5;
          }
        }
      }
    }

    updateTraps() {
      const p = this.player;
      for (const t of this.traps) {
        if (t.state === 'idle') {
          const cx = p.x + p.w / 2, tcx = t.col * T + 8, feet = p.y + p.h;
          if (this.status === 'playing' && Math.abs(cx - tcx) < 26 && feet > t.row * T - 30 && feet < t.row * T + 4) {
            t.state = 'warn'; t.timer = 30; this.emit('trapWarn', { x: t.col * T + 8, y: t.row * T });
          }
        } else if (t.state === 'warn') {
          if (--t.timer <= 0) { t.state = 'up'; t.timer = 70; this.emit('trapUp', { x: t.col * T + 8, y: t.row * T }); }
        } else if (t.state === 'up') {
          t.h = Math.min(12, t.h + 3);
          if (--t.timer <= 0) t.state = 'down';
        } else if (t.state === 'down') {
          t.h -= 2;
          if (t.h <= 0) { t.h = 0; t.state = 'cool'; t.timer = 60; }
        } else if (t.state === 'cool') {
          if (--t.timer <= 0) t.state = 'idle';
        }
      }
    }

    updatePowerups() {
      for (const q of this.powerups) {
        if (q.got) continue;
        q.x = q.x0 + Math.sin(this.t * 0.028 + q.ph) * q.range + Math.sin(this.t * 0.09 + q.ph) * 3;
        q.y = q.y0 + Math.sin(this.t * 0.055 + q.ph * 1.3) * 7;
      }
    }

    // thrown poops: arc, bounce a little, and squash whatever they hit
    updateShots() {
      for (let i = this.shots.length - 1; i >= 0; i--) {
        const s = this.shots[i];
        let dead = --s.life <= 0;
        if (!s.flat) s.vy = Math.min(s.vy + 0.28, 5);
        if (this.moveX(s, s.vx)) dead = true;
        if (this.moveY(s, s.vy, false) === 'land') { s.vy = -2.6; if (++s.bounces > 2) dead = true; }
        if (s.y > this.H + 24) dead = true;
        if (s.up && s.y < 26) dead = true;
        if (this.sky && s.x > this.sky.cam + this.sky.vw + 8) dead = true;
        if (!dead && this.sky && this.skyShotHit(s)) dead = true;
        if (s.flat && this.bossCfg && (s.x < this.bossCfg.arena[0] * T - 8 || s.x > (this.bossCfg.arena[1] + 1) * T + 2)) dead = true;
        if (!dead) for (const e of this.enemies) {
          if (e.dead || e.squish > 0 || !overlap(s, e)) continue;
          if (e.hp > 1) { if (e.hit <= 0) { e.hp--; e.hit = 30; this.emit('armor', { x: e.x + e.w / 2, y: e.y }); } dead = true; break; }
          this.shotKills++; this.stomps++; this.score += SCORE.stomp;
          if (e.kind === 'walker' || e.kind === 'thrower') e.squish = 24; else e.dead = true;
          this.emit('shotHit', { x: e.x + e.w / 2, y: e.y, kind: e.kind, voice: e.voice }); this.squadKill(e); this.rareKill(e);
          dead = true; break;
        }
        if (!dead) for (let k = this.tossed.length - 1; k >= 0; k--) if (overlap(s, this.tossed[k])) { const q = this.tossed[k]; this.tossed.splice(k, 1); dead = true; this.emit('tossedPop', { x: q.x + 3, y: q.y + 3 }); break; }     // your poop meets theirs: both gone
        if (!dead) for (const d of this.pucks) if (d.state === 'fly' && overlap(s, { x: d.x, y: d.y, w: 8, h: 8 })) { d.state = 'wait'; dead = true; this.emit('puckDeflect', { x: d.x, y: d.y }); break; }
        if (!dead && this.bossCfg && this.bossCfg.type === 'invaders' && this.invShotHit(s)) dead = true;
        if (!dead && this.viper && this.viperShotHit(s)) dead = true;
        if (!dead && this.cow && this.cowShotHit(s)) dead = true;
        const b = this.boss;
        if (!dead && b && b.state !== 'dead' && overlap(s, this.bossBox())) {
          dead = true;
          if (b.state === 'grounded' || b.state === 'stunned' || b.state === 'dazed' || b.state === 'swim') {
            b.hp--; b.flash = 10; b.hits++; b.vx = 0;
            this.emit('bossHit', { x: s.x + 3, y: s.y + 3, hp: b.hp });
            if (b.hp <= 0) { b.state = 'dying'; b.t = 0; this.bossProj = []; this.emit('bossDying', { x: b.x + b.w / 2, y: b.y }); }
          } else if (b.state !== 'dying') this.emit('bossBlock', { x: s.x + 3, y: s.y + 3 });
        }
        const E = this.eye;
        if (!dead && E && E.state !== 'sleep' && E.state !== 'dying' && E.state !== 'dead' && overlap(s, E)) {
          dead = true;
          if (E.state === 'exposed') {
            E.hp--; E.flash = 10;
            this.emit('bossHit', { x: s.x + 3, y: s.y + 3, hp: E.hp });
            if (E.hp <= 0) { E.state = 'dying'; E.t = 0; this.lasers = []; this.emit('eyeDying', { x: E.x + E.w / 2, y: E.y + E.h / 2 }); }
          } else this.emit('bossBlock', { x: s.x + 3, y: s.y + 3 });
        }
        if (!dead) for (let k = this.bossProj.length - 1; k >= 0; k--) {         // a poop knocks eggs and feathers out of the air
          const q = this.bossProj[k];
          if (q.kind !== 'splat' && q.kind !== 'puck' && overlap(s, q)) { this.bossProj.splice(k, 1); dead = true; this.emit('shotEnd', { x: q.x, y: q.y }); break; }
        }
        if (dead) { this.emit('shotEnd', { x: s.x + 3, y: s.y + 3 }); this.shots.splice(i, 1); }
      }
    }

    // ------------------------------------------------------------ the goose boss
    bossBox() {
      const b = this.boss;
      return { x: b.x, y: b.y, w: b.w, h: b.h };
    }

    resetBoss() {
      const c = this.bossCfg;
      if (this.eye === undefined) { this.eye = null; this.lasers = []; this.fake = null; this.phase2Active = false; }
      if (c.phase2 && this.phase2Active) {                                  // dying in the second fight restarts only the second fight (the rat stays beaten)
        c.seal.forEach(([col, r]) => { this.tiles[r * this.cols + col] = 0; });
        this.boss.locked = false; this.eye = this.newEye(true); this.lasers = []; this.bossProj = [];
        this.carpet = null; this.seq = null; if (this.player) this.player.carpet = false;       // the platforms stay gone; the carpet comes back when the Eye wakes
        return;
      }
      c.seal.forEach(([col, r]) => { this.tiles[r * this.cols + col] = 0; });
      c.door.forEach(([col, r]) => { this.tiles[r * this.cols + col] = TILE.BRICK; });
      const gy = this.groundY(c.col);
      this.boss = { hp: c.hp, maxHp: c.hp, state: 'sleep', t: 0, w: 48, h: 26, x: c.col * T - 24, y: gy - 26, gy, vx: 0, vy: 0, face: -1, flash: 0, hits: 0, locked: false, eggT: 60, fthT: 150, mid: ((c.arena[0] + c.arena[1] + 1) / 2) * T };
      this.bossProj = [];
      if (c.type === 'goalie') {                                             // the Goalie: big, fixed in front of his net on the right
        const bb = this.boss;
        bb.w = 36; bb.h = 46; bb.x = (c.arena[1] + 1) * T - 4 - 36 - 10; bb.y = gy - 46; bb.face = -1; bb.cycle = 0; bb.hitCd = 0; bb.volley = 0; bb.vt = 0; bb.marks = []; bb.idleT = 60; bb.swing = 0;
        this.bossProj = [];
      }
      if (c.type === 'invaders') {                                           // SPACE INVADERS: a grid of bathroom stuff, then the bathtub
        const bb = this.boss, ROWS = 5, COLS = 11, TYPES = [0, 1, 2, 3, 3];
        bb.w = 0; bb.h = 0; bb.x = -300; bb.y = 0; bb.grid = [];
        for (let r = 0; r < ROWS; r++) for (let k = 0; k < COLS; k++) bb.grid.push({ r, c: k, type: TYPES[r], alive: true });
        bb.alive = ROWS * COLS; bb.total = bb.alive; bb.gx = c.arena[0] * T + ((c.arena[1] - c.arena[0] + 1) * T - (10 * INV.CW + INV.SP)) / 2; bb.gy0 = -100; bb.dir = 1; bb.stepT = 0; bb.anim = 0; bb.fireT = 70; bb.fires = 0;
        bb.tub = null; bb.tubs = []; bb.barName = 'INVADERS'; bb.barFrac = 1; bb.finishAt = 0;
        this.carpet = null; this.seq = null; if (this.player) this.player.carpet = false;
        if (this.invTubCheckpoint && c.checkpoint !== false) {                // you already beat the grid: you come straight back to the bathtub (new full-health big tub)
          bb.grid.forEach((g) => { g.alive = false; }); bb.alive = 0; bb.gy0 = 44; bb.locked = true; bb.state = 'tubIntro'; bb.t = 0; bb.barName = 'BATHTUB';
          c.seal.forEach(([col, r]) => { this.tiles[r * this.cols + col] = TILE.BRICK; });
          this.carpet = { x: (c.carpetCol || (c.arena[0] + 6)) * T + 8, y: gy - 14, hy: gy - 14, state: 'gone', t: 0, w: 40, h: 14 };
          this.startTubs(); this.emit('tubWake', { x: ((c.arena[0] + c.arena[1] + 1) * T) / 2, y: 60 });
        }
      }
      if (c.type === 'rat') {                                                // the Rat King: smaller box, upright, no flying
        const bb = this.boss;
        bb.w = 28; bb.h = 40; bb.x = c.col * T - 14; bb.y = gy - 40; bb.cycle = 0; bb.rebound = false; bb.hitCd = 0; bb.idleT = 40; bb.dir = -1; bb.stunT = 0;
        bb.flood = { st: 'off', t: 0, y: this.H + 8, n: 0, high: false };
        this.enemies.forEach((e) => { if (e.minion) e.dead = true; });
      }
    }

    updateBoss() {
      const b = this.boss, c = this.bossCfg, p = this.player;
      if (c.type === 'rat') { this.updateRat(); return; }
      if (c.type === 'goalie') { this.updateGoalie(); return; }
      if (c.type === 'invaders') { this.updateInvaders(); return; }
      if (b.state === 'dead') {                                              // beaten: a moment to celebrate, then the level ends
        if (c.endOnDefeat && this.status === 'playing' && ++b.t >= 150) this.finish();
        return;
      }
      b.t++; if (b.flash > 0) b.flash--;
      const ax0 = c.arena[0] * T + 4, ax1 = (c.arena[1] + 1) * T - 4;
      const pcx = p.x + p.w / 2, bcx = () => b.x + b.w / 2;
      const rage = 1 - b.hp / b.maxHp;                                         // 0 = fresh, 1 = nearly beaten
      const setState = (s) => { b.state = s; b.t = 0; };
      const mkFly = () => { b.w = 50; b.h = 34; };                            // the flying body is taller than the walking one
      const mkWalk = () => { b.w = 48; b.h = 26; };

      switch (b.state) {
        case 'sleep':
          if (p.x + p.w > c.trigger * T) {
            b.locked = true; setState('startle');
            c.seal.forEach(([col, r]) => { this.tiles[r * this.cols + col] = TILE.BRICK; });       // the way back closes
            this.emit('bossWake', { x: bcx(), y: b.y });
          }
          break;
        case 'startle':                                                         // hops, honks, gets mad
          b.face = pcx < bcx() ? -1 : 1;
          b.y = b.gy - b.h - Math.abs(Math.sin(b.t * 0.22)) * 9;
          if (b.t === 30) this.emit('bossHonk', { x: bcx(), y: b.y });
          if (b.t >= 75) { b.y = b.gy - b.h; mkFly(); b.y = b.gy - 34; setState('rise'); this.emit('bossHonk', { x: bcx(), y: b.y }); }
          break;
        case 'rise':
          b.face = pcx < bcx() ? -1 : 1;
          b.y -= 2.4;
          if (b.y <= c.flyY) { b.y = c.flyY; setState('air'); b.eggT = 40; b.fthT = 110; b.honkT = 120 + Math.floor(Math.random() * 120); }
          break;
        case 'air': {
          b.face = pcx < bcx() ? -1 : 1;
          const amp = (ax1 - ax0) / 2 - 40, tx = b.mid + Math.sin(b.t * (0.019 + rage * 0.008)) * amp - b.w / 2;
          b.x += clamp(tx - b.x, -2.4 - rage, 2.4 + rage);
          b.y = c.flyY + Math.sin(b.t * 0.05) * 8;
          if (--b.eggT <= 0) {                                                  // eggs drop from above
            b.eggT = Math.round(78 - rage * 34);
            this.bossProj.push({ kind: 'egg', x: bcx() - 3, y: b.y + b.h - 4, w: 6, h: 8, vx: clamp((pcx - bcx()) * 0.007, -0.7, 0.7), vy: 0.4 });
          }
          if (--b.fthT <= 0) {                                                  // a fan of feathers aimed at you
            b.fthT = Math.round(150 - rage * 55);
            const ang = Math.atan2(p.y + 7 - (b.y + b.h / 2), pcx - bcx()), n = rage > 0.5 ? 5 : 3;
            for (let k = 0; k < n; k++) {
              const a = ang + (k - (n - 1) / 2) * 0.34, sp = 1.5 + rage * 0.4;
              this.bossProj.push({ kind: 'feather', x: bcx() - 3, y: b.y + b.h / 2, w: 6, h: 6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, rot: a, life: 260 });
            }
            this.emit('bossFeathers', { x: bcx(), y: b.y + 10 });
          }
          if (--b.honkT <= 0) { b.honkT = 150 + Math.floor(Math.random() * 170); this.emit('bossHonk', { x: bcx(), y: b.y }); }   // squawks now and then
          if (b.t >= c.airTime) setState('tired');
          break;
        }
        case 'tired':                                                           // gasping for air (a warning that it will land)
          b.y += Math.sin(b.t * 0.5) * 0.8 + 0.15;
          if (b.t >= 50) setState('descend');
          break;
        case 'descend':
          b.x += clamp(clamp(pcx - 24 - b.w / 2, ax0, ax1 - b.w) - b.x, -1.2, 1.2);
          b.y += 2.6;
          if (b.y + 26 >= b.gy) { mkWalk(); b.y = b.gy - b.h; b.hits = 0; setState('grounded'); b.hissT = 70; this.emit('bossLand', { x: bcx(), y: b.gy }); }
          break;
        case 'grounded': {
          b.face = pcx < bcx() ? -1 : 1;
          if (--b.hissT <= 0) { b.hissT = 130 + Math.floor(Math.random() * 90); this.emit('bossHiss', { x: bcx(), y: b.y }); }
          const sp = 0.5 + rage * 0.55, stun = b.flash > 0 ? 0.25 : 1;
          b.x = clamp(b.x + b.face * sp * stun, ax0, ax1 - b.w);
          b.y = b.gy - b.h;
          if (b.t >= c.groundTime || b.hits >= 4 + Math.round(rage * 2)) { mkFly(); b.y = b.gy - 30; setState('rise'); this.emit('bossHonk', { x: bcx(), y: b.y }); }
          break;
        }
        case 'dying':
          b.y = Math.min(b.y + 3, b.gy - b.h);
          if (b.t >= 110) {
            b.state = 'dead'; b.locked = false;
            c.door.forEach(([col, r]) => { this.tiles[r * this.cols + col] = 0; });
            c.seal.forEach(([col, r]) => { this.tiles[r * this.cols + col] = 0; });
            this.bossBonus = 3000; this.score += 3000; b.t = 0;
            this.emit('bossDown', { x: bcx(), y: b.y });
          }
          break;
        default: break;
      }

      // body contact
      if (b.state !== 'sleep' && b.state !== 'dying' && overlap(p, this.bossBox())) this.hurt('boss');

      // eggs and feathers
      for (let k = this.bossProj.length - 1; k >= 0; k--) {
        const q = this.bossProj[k];
        if (q.kind === 'egg') {
          q.vy = Math.min(q.vy + 0.14, 3.6); q.x += q.vx; q.y += q.vy;
          if (this.solid(Math.floor((q.x + 3) / T), Math.floor((q.y + q.h) / T))) { q.kind = 'splat'; q.y = Math.floor((q.y + q.h) / T) * T - 4; q.h = 4; q.w = 14; q.x -= 4; q.life = 40; this.emit('eggSplat', { x: q.x + 7, y: q.y }); }
        } else if (q.kind === 'feather') {
          q.x += q.vx; q.y += q.vy;
          if (--q.life <= 0 || this.solid(Math.floor((q.x + 3) / T), Math.floor((q.y + 3) / T)) || q.y > this.H) { this.bossProj.splice(k, 1); continue; }
        } else if (--q.life <= 0) { this.bossProj.splice(k, 1); continue; }
        if (overlap(p, q)) { this.hurt('boss'); if (q.kind !== 'splat') this.bossProj.splice(k, 1); }
      }
    }

    // ------------------------------------------------------------ double boss: the fake clear + THE EYE
    startFake() {
      this.phase2Active = true;
      this.fake = { t: 0, tally: this.peekTally() };
      this.emit('fakeWin', {});
    }

    updateFake() {
      const f = this.fake; f.t++;
      if (f.t === 205 || f.t === 216 || f.t === 228 || f.t === 246 || f.t === 256 || f.t === 272) this.emit('fakeCrack', { big: false });
      if (f.t === 235 || f.t === 262 || f.t === 281) this.emit('fakeCrack', { big: true });
      if (f.t >= 290) {                                                    // the panel shatters and something comes out
        const E = this.newEye(false); this.eye = E; this.fake = null;
        this.boss.locked = true; this.startArenaSeq();
        this.emit('fakeShatter', { x: E.x + E.w / 2, y: E.y + E.h / 2 });
      }
    }

    // ------------------------------------------------------------ the arena opens up + the MAGIC CARPET
    // When the Eye bursts out the floating platforms crumble away (all open air), and a magic carpet drops from the ceiling in the middle.
    // Catch it and you fly: arrows move freely in all four directions, no gravity, poops fly straight. Dying loses the carpet - it returns when the Eye wakes again.
    startArenaSeq() {
      const c = this.bossCfg, mid = (c.arena[0] + c.arena[1] + 1) / 2, q = [];
      for (let r = 0; r < this.rows; r++) for (let col = c.arena[0]; col <= c.arena[1]; col++) {
        if (this.tileAt(col, r) === TILE.ONEWAY) q.push({ col, row: r, at: 10 + Math.round(Math.abs(col + 0.5 - mid) * 3) + ((col * 7 + r * 5) % 7) });
      }
      this.seq = { t: 0, q, carpetAt: 55 };
      if (q.length) this.emit('platformsCrumble', {});
    }

    updateArenaSeq() {
      const s = this.seq, c = this.bossCfg, gy = this.boss.gy, cx = ((c.arena[0] + c.arena[1] + 1) / 2) * T;
      if (s) {
        s.t++;
        for (const t of s.q) if (t.at === s.t) { this.tiles[t.row * this.cols + t.col] = 0; this.emit('tileBreak', { x: t.col * T + 8, y: t.row * T + 8 }); }
        if (s.t === s.carpetAt) { this.carpet = { x: cx, y: 30, hy: gy - 50, state: 'drop', t: 0, w: 40, h: 14 }; this.emit('carpetDrop', { x: cx, y: 40 }); }
        if (s.t > s.carpetAt + 60) this.seq = null;
      }
      const k = this.carpet, p = this.player;
      if (k && k.state !== 'gone') {
        k.t++;
        if (k.state === 'drop') { k.y += Math.max(0.6, (k.hy - k.y) * 0.05); if (k.y >= k.hy - 0.5) { k.y = k.hy; k.state = 'idle'; } }
        const by = k.state === 'idle' ? k.y + Math.sin(k.t * 0.07) * 3 : k.y;
        if (!p.dead && overlap(p, { x: k.x - 22, y: by - 12, w: 44, h: 26 })) {
          k.state = 'gone'; p.carpet = true; p.vy = -1.6; p.vx = 0; p.onGround = false; p.pole = null;
          if (p.crouch) { p.crouch = false; p.y -= STAND_H - CROUCH_H; p.h = STAND_H; }
          this.emit('carpetGet', { x: p.x + 5, y: p.y + 7 });
        }
      }
    }

    flyPlayer(inp, dir) {
      const p = this.player, c = this.bossCfg;
      if (c && c.type === 'invaders') {                                            // SPACE INVADERS: the carpet slides left/right along the bottom, poops only go UP
        if (p.crouch) { p.crouch = false; p.y -= STAND_H - CROUCH_H; p.h = STAND_H; }
        if (dir) p.facing = dir;
        p.vx += (dir * 2.5 - p.vx) * 0.25; p.vy = 0; p.onGround = false; p.holdDir = 0; p.holdT = 0; p.boost = 0; p.lift = false;
        p.y += (this.boss.gy - 30 - p.y) * 0.2; p.prevBottom = p.y + p.h;
        if (this.moveX(p, p.vx)) p.vx = 0;
        p.x = clamp(p.x, c.arena[0] * T + 4, (c.arena[1] + 1) * T - 4 - p.w);
        p.runT += Math.abs(p.vx);
        if (p.invuln > 0) p.invuln--;
        if (p.shield > 0 && --p.shield === 0) this.emit('shieldEnd', {});
        if (p.fireCd > 0) p.fireCd--;
        if (p.blaster > 0) {
          if (inp.firePressed) p.fireBuf = 10; else if (p.fireBuf > 0) p.fireBuf--;
          if ((p.fireBuf > 0 || inp.fireHeld) && p.fireCd === 0 && this.shots.length < 2) {
            p.fireBuf = 0; p.fireCd = 15;
            this.shots.push({ x: p.x + p.w / 2 - 2, y: p.y - 4, w: 4, h: 9, vx: 0, vy: -4.6, bounces: 0, life: 120, flat: true, up: true });
            this.emit('shoot', { x: p.x + 5, y: p.y });
          }
          if (--p.blaster === 0) this.emit('blasterEnd', {});
        }
        return;
      }
      if (p.crouch) { p.crouch = false; p.y -= STAND_H - CROUCH_H; p.h = STAND_H; }     // (crouch / down = fly down while on the carpet)
      const up = (inp.jump ? 1 : 0) - (inp.crouch ? 1 : 0);
      if (dir) p.facing = dir;
      p.vx += (dir * 2.1 - p.vx) * 0.14; p.vy += (-up * 1.8 - p.vy) * 0.14;
      p.holdDir = 0; p.holdT = 0; p.boost = 0; p.lift = false; p.onGround = false; p.prevBottom = p.y + p.h;
      if (this.moveX(p, p.vx)) p.vx = 0;
      this.moveY(p, p.vy, true);
      const ax0 = c.arena[0] * T + 2, ax1 = (c.arena[1] + 1) * T - 2 - p.w;
      p.x = clamp(p.x, ax0, ax1); p.y = Math.max(34, p.y);
      p.runT += Math.abs(p.vx);
      if (p.invuln > 0) p.invuln--;
      if (p.shield > 0 && --p.shield === 0) this.emit('shieldEnd', {});
      if (p.fireCd > 0) p.fireCd--;
      if (p.blaster > 0) {
        if (inp.firePressed) p.fireBuf = 10; else if (p.fireBuf > 0) p.fireBuf--;       // a press during the cooldown is remembered; holding fire keeps shooting
        if ((p.fireBuf > 0 || inp.fireHeld) && p.fireCd === 0 && this.shots.length < 6) {
          p.fireBuf = 0; p.fireCd = 10;
          this.shots.push({ x: p.x + (p.facing > 0 ? p.w : -6), y: p.y + 4, w: 6, h: 6, vx: p.facing * 3.6, vy: 0, bounces: 0, life: 150, flat: true });
          this.emit('shoot', { x: p.x + 5, y: p.y + 6 });
        }
        if (--p.blaster === 0) this.emit('blasterEnd', {});
      }
    }

    newEye(sleeping) {
      const c = this.bossCfg, cfg = c.phase2, gy = this.boss.gy, cx = ((c.arena[0] + c.arena[1] + 1) / 2) * T;
      return { x: cx - 17, y: this.H / 2 - 19, w: 34, h: 38, state: sleeping ? 'sleep' : 'emerge', t: 0, hp: cfg.hp, maxHp: cfg.hp, flash: 0, cycle: 0, atk: null, idleT: 60, hoverY: gy - 128, cx, gy, name: cfg.name || 'THE EYE', dir: 1 };
    }

    // THE EYE floats over the arena firing red lasers. It is only vulnerable while its eye is OPEN (after it fires): then it drops
    // low and you can poop it from a bench. Attacks: FAN (aimed bolts), COLUMN (beams from the ceiling where you stand), LANE (a beam across your height).
    updateEye() {
      const E = this.eye, c = this.bossCfg, p = this.player, gy = E.gy;
      const ax0 = c.arena[0] * T + 6, ax1 = (c.arena[1] + 1) * T - 6;
      const pcx = p.x + p.w / 2, pcy = p.y + p.h / 2;
      E.t++; if (E.flash > 0) E.flash--;
      const rage = 1 - E.hp / E.maxHp, phase = rage < 0.34 ? 1 : rage < 0.67 ? 2 : 3;
      const setState = (st) => { E.state = st; E.t = 0; };
      const ease = (a, b, k) => a + (b - a) * Math.min(1, k);

      switch (E.state) {
        case 'sleep':                                                      // (only after dying in the second fight: you walk back in and it wakes again)
          if (p.x + p.w > c.trigger * T) {
            this.boss.locked = true; setState('emerge'); E.x = E.cx - 17; E.y = this.H / 2 - 19;
            c.seal.forEach(([col, r]) => { this.tiles[r * this.cols + col] = TILE.BRICK; });
            this.startArenaSeq(); this.emit('eyeWake', { x: E.x + 17, y: E.y + 19 });
          }
          break;
        case 'emerge': E.y = ease(this.H / 2 - 19, E.hoverY, E.t / 110); if (E.t >= 110) { E.idleT = 50; setState('hover'); } break;
        case 'hover': {
          E.ph = (E.ph || 0) + 0.022;                                      // one continuous drift: it glides back from wherever the last attack left it (no snapping to a start spot)
          const tx = E.cx - 17 + Math.sin(E.ph) * (95 + phase * 12), ty = E.hoverY + Math.sin(E.t * 0.06) * 8;
          E.x += clamp((tx - E.x) * 0.06, -3, 3); E.y += clamp((ty - E.y) * 0.06, -2, 2);
          if (E.t >= E.idleT) {
            E.cycle++;
            const order = phase === 1 ? ['fan', 'column'] : phase === 2 ? ['column', 'fan', 'lane'] : ['lane', 'column', 'fan', 'column'];
            E.atk = order[E.cycle % order.length]; setState('charge'); this.emit('eyeCharge', { x: E.x + 17, y: E.y + 19 });
          }
          break;
        }
        case 'charge': {                                                   // the eye glows: a warning
          E.x += Math.sign(pcx - (E.x + 17)) * 0.5;
          if (E.t >= 44 - phase * 5) {
            const ex = E.x + E.w / 2, ey = E.y + E.h / 2;
            if (E.atk === 'fan') {
              const n = [0, 3, 5, 7][phase], base = Math.atan2(pcy - ey, pcx - ex), sp = 2.1 + phase * 0.35;
              for (let k = 0; k < n; k++) { const a = base + (k - (n - 1) / 2) * 0.24; this.lasers.push({ kind: 'bolt', x: ex - 3, y: ey - 3, w: 6, h: 6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 300, a }); }
              this.emit('eyeLaser', { x: ex, y: ey });
            } else if (E.atk === 'column') {
              const sgn = (E.cycle & 1) ? 1 : -1, xs = phase === 1 ? [pcx] : phase === 2 ? [pcx, pcx + 64 * sgn] : [pcx - 60, pcx, pcx + 60];
              xs.forEach((bx) => this.lasers.push({ kind: 'beam', x: Math.max(ax0, Math.min(ax1 - 12, bx - 6)), y: 56, w: 12, h: gy - 56, t: 0, warn: 58 - phase * 5, fire: 28, vert: true }));
              this.emit('eyeBeam', { x: ex, y: ey });
            } else {
              const top = Math.max(60, Math.min(gy - 18, p.y - 2));
              this.lasers.push({ kind: 'beam', x: ax0, y: top, w: ax1 - ax0, h: 18, t: 0, warn: 62 - phase * 6, fire: 26, vert: false });
              this.emit('eyeBeam', { x: ex, y: ey });
            }
            E.exposeT = 125 - phase * 18; setState('exposed');
          }
          break;
        }
        case 'exposed': {                                                  // the eye is open: it sinks within reach, vulnerable
          E.y = ease(E.y, gy - 82, 0.06); E.x += Math.sign(pcx - (E.x + 17)) * 0.55;
          E.x = Math.max(ax0, Math.min(ax1 - E.w, E.x));
          if (E.t >= E.exposeT) { E.idleT = 45; setState('hover'); }
          break;
        }
        case 'dying':
          E.y += 0.5; E.x += Math.sin(E.t * 0.9) * 1.2; if (E.t % 9 === 0) this.emit('eyeBoom', { x: E.x + 17 + (E.t % 18 ? 8 : -8), y: E.y + 19 });
          if (E.t >= 120) {
            E.state = 'dead'; this.eyeDead = true; this.boss.locked = false; this.player.carpet = false;
            this.bossCfg.door.forEach(([col, r]) => { this.tiles[r * this.cols + col] = 0; });
            this.bossCfg.seal.forEach(([col, r]) => { this.tiles[r * this.cols + col] = 0; });
            this.bossBonus = (this.bossBonus || 0) + 5000; this.score += 5000;
            this.emit('bossDown', { x: E.x + 17, y: E.y, name: E.name, bonus: 5000 });
            this.finishAt = this.t + 150;
          }
          break;
        case 'dead': if (this.status === 'playing' && this.t >= this.finishAt) this.finish(); break;
        default: break;
      }

      // contact with the eye hurts while it is awake
      if ((E.state === 'hover' || E.state === 'charge' || E.state === 'exposed') && overlap(p, E)) this.hurt('boss');

      // lasers
      for (let k = this.lasers.length - 1; k >= 0; k--) {
        const q = this.lasers[k];
        if (q.kind === 'bolt') {
          q.x += q.vx; q.y += q.vy;
          if (q.x < ax0 - 20 || q.x > ax1 + 20 || q.y < 20 || q.y > this.H || this.solid(Math.floor((q.x + 3) / T), Math.floor((q.y + 3) / T)) || --q.life <= 0) { this.lasers.splice(k, 1); continue; }
          if (overlap(p, q)) { this.hurt('laser'); this.lasers.splice(k, 1); }
        } else {
          q.t++;
          if (q.t >= q.warn && q.t < q.warn + q.fire && overlap(p, q)) this.hurt('laser');
          if (q.t === q.warn) this.emit('eyeFire', { x: q.x + q.w / 2, y: q.y + q.h / 2 });
          if (q.t >= q.warn + q.fire + 3) this.lasers.splice(k, 1);
        }
      }
    }


    // ------------------------------------------------------------ SPACE INVADERS (level 6): a grid of bathroom stuff, then THE BATHTUB
    // You walk into the arena, jump on the magic carpet (it only slides left/right along the bottom) and your poops only go UP.
    // 5 rows x 11 = 55 invaders march sideways, drop a step at each wall and speed up as they thin out. Reach the bottom = you lose a life.
    // When all 55 are gone the bathtub drops in: it showers a column of water (it warns first) and fans out water drops.
    invBox(g) { const b = this.boss; return { x: b.gx + g.c * INV.CW, y: b.gy0 + g.r * INV.CH, w: INV.SP, h: INV.SP }; }

    // THE BATHTUB: starts BIG (1.5x). At half health it SPLITS into two normal-size tubs (each with its own health bar and `splitHp` of the original health).
    // Each tub has its own state machine (see updateTub). b.tubs holds all of them; b.tub is the first (big) one.
    tubGeom(t) {
      const sc = t.sc, rage = 1 - t.hp / t.maxHp, phase = Math.max(t.minPhase || 1, rage < 0.34 ? 1 : rage < 0.67 ? 2 : 3);
      return { sc, phase, cx: t.x + 29 * sc, sy: t.y + 52 * sc, wd: Math.round((14 + phase * 3) * (sc > 1 ? 1.3 : 1)), w: Math.round(58 * sc), h: Math.round(64 * sc) };
    }
    tubBox(t) { t = t || this.boss.tubs[0]; return { x: t.x + 4 * t.sc, y: t.y + 6 * t.sc, w: 50 * t.sc, h: 54 * t.sc }; }
    tubAlive(t) { return t.state !== 'dying' && t.state !== 'gone'; }

    invShotHit(s) {
      const b = this.boss;
      if (!b || b.state === 'sleep') return false;
      for (const g of b.grid) {
        if (!g.alive || !overlap(s, this.invBox(g))) continue;
        g.alive = false; b.alive--;
        const pts = [30, 20, 20, 10][g.type]; this.score += pts; this.bossBonus = (this.bossBonus || 0) + pts;
        const bx = this.invBox(g); this.emit('invHit', { x: bx.x + 9, y: bx.y + 9, gt: g.type, pts, left: b.alive });
        return true;
      }
      if (b.state === 'tub') for (const t of b.tubs) {
        if (!this.tubAlive(t) || !overlap(s, this.tubBox(t))) continue;
        if (t.state === 'split' || t.state === 'burst') { this.emit('bossBlock', { x: s.x + 2, y: s.y }); return true; }       // (he cannot be hurt while he is splitting)
        t.hp--; t.flash = 8; this.emit('bossHit', { x: s.x + 2, y: s.y, hp: t.hp });
        if (t.big && !t.splitDone && t.hp <= t.maxHp * (this.bossCfg.splitAt || 0.5)) { t.splitDone = true; t.state = 'split'; t.t = 0; this.bossProj = []; this.emit('tubSplit', { x: t.x + 29 * t.sc, y: t.y + 40 * t.sc }); }
        else if (t.hp <= 0) {
          const others = b.tubs.filter((o) => o !== t && this.tubAlive(o));
          t.state = 'dying'; t.t = 0; this.bossProj = [];
          others.forEach((o) => { o.enr = true; o.lane = null; o.spd = 1; o.minPhase = Math.max(o.minPhase || 1, 2); this.emit('tubEnrage', { x: o.x + 29 * o.sc, y: o.y + 10 * o.sc }); });          // the survivor goes ENRAGED: it roams the whole arena, much faster, with a quicker cycle and one more drop per fan (split the damage evenly and you hardly meet it)
          this.emit('tubDying', { x: t.x + 29 * t.sc, y: t.y + 32 * t.sc, final: !others.length });
        }
        return true;
      }
      return false;
    }

    newTub(x, hp, sc, extra) {
      return Object.assign({ x, y: 34, hp, maxHp: hp, sc, state: 'move', t: 0, dir: 1, flash: 0, cycle: 0, atk: 0 }, extra || {});
    }

    startTubs() {                                                           // the big bathtub drops in (also used for the respawn checkpoint)
      const b = this.boss, c = this.bossCfg, ax0 = c.arena[0] * T + 8, ax1 = (c.arena[1] + 1) * T - 8;
      const big = this.newTub((ax0 + ax1) / 2 - 43, c.hp, c.bigScale || 1.5, { y: -110, big: true, dir: 1 }); b.tub = big; b.tubs = [big];
    }

    updateTub(t) {
      const b = this.boss, c = this.bossCfg, p = this.player, gy = b.gy;
      const ax0 = c.arena[0] * T + 8, ax1 = (c.arena[1] + 1) * T - 8;
      t.t++; if (t.flash > 0) t.flash--;
      const G = this.tubGeom(t), phase = G.phase, sc = t.sc, tw = 58 * sc, tlo = ax0, thi = ax1 - tw;
      const pcx = p.x + p.w / 2, tcx = () => t.x + 29 * sc, next = (st) => { t.state = st; t.t = 0; };
      const other = b.tubs.some((o) => o !== t && this.tubAlive(o) && (o.state === 'seek' || o.state === 'warn' || o.state === 'pour'));
      const spd = t.enr ? 1.7 : 1;
      switch (t.state) {
        case 'move':
          const lane = t.lane;                                              // after the split each tub patrols its own half (they drift apart, never as a pair)
          t.x += t.dir * (0.9 + phase * 0.35) * spd * (t.big ? 0.8 : 1) * (t.spd || 1);
          if (lane) { if (t.x < lane[0]) t.dir = 1; else if (t.x > lane[1] - tw) t.dir = -1; }
          if (t.x < tlo) { t.x = tlo; t.dir = 1; } if (t.x > thi) { t.x = thi; t.dir = -1; }
          if (t.t >= 80 - phase * 8 - (t.enr ? 26 : 0)) {
            t.cycle++;
            if (t.cycle % 2 === 1 || other) { next('fan'); } else { next('seek'); }                  // (only one tub pours at a time)
          }
          break;
        case 'fan': {                                                     // water drops from the shower head, fanned downwards
          if (t.t === 1) this.emit('tubFan', { x: tcx(), y: t.y + 30 * sc });
          if (t.t === 12) {
            const n = [0, 3, 4, 5][phase] + (t.big ? 1 : 0) + (t.enr ? 1 : 0);
            for (let k = 0; k < n; k++) { const a = (k - (n - 1) / 2) * 0.34; this.bossProj.push({ kind: 'inv', sub: 4, x: tcx() - 2, y: t.y + 50 * sc, w: 5, h: 8, vx: Math.sin(a) * 1.9, vy: Math.cos(a) * 1.9, seed: k }); }
          }
          if (t.t >= 32) next('move');
          break;
        }
        case 'seek':                                                      // slides over to where you are...
          t.x += Math.max(-2.1 * spd, Math.min(2.1 * spd, (pcx - 29 * sc - t.x) * 0.08)); t.x = Math.max(tlo, Math.min(thi, t.x));
          if (t.t >= 42 - phase * 4 - (t.enr ? 6 : 0)) { next('warn'); this.emit('tubWarn', { x: tcx(), y: t.y + 50 * sc }); }
          break;
        case 'warn':                                                      // ...stops, and the shower starts to drip: get out from under it
          if (t.t >= 52 - phase * 8 - (t.enr ? 8 : 0)) { next('pour'); this.emit('tubPour', { x: tcx(), y: t.y + 50 * sc }); }
          break;
        case 'pour': {
          if (phase === 3 || t.enr) t.x += Math.sign(pcx - 29 * sc - t.x) * 0.6;
          t.x = Math.max(tlo, Math.min(thi, t.x));
          const g2 = this.tubGeom(t), box = { x: g2.cx - g2.wd / 2, y: g2.sy, w: g2.wd, h: gy - g2.sy };
          if (overlap(p, box)) this.hurt('water');
          if (t.t >= 46 + phase * 6) next('move');
          break;
        }
        case 'split':                                                     // the big tub cracks, shakes and bursts into two
          if (t.t % 10 === 0) this.emit('invBoom', { x: t.x + 10 + ((t.t * 7) % (40 * sc)), y: t.y + 16 + ((t.t * 11) % (34 * sc)) });
          if (t.t >= 80) {
            const cx = tcx(), mk = (dir, off) => this.newTub(Math.max(tlo, Math.min(ax1 - 58, cx - 29)), Math.round(c.hp * (c.splitHp || 0.75)), 1, { dir, delay: off, state: 'burst', minPhase: 1 });
            const L = mk(-1, 0), R = mk(1, 40), mid = (tlo + thi + 58) / 2; L.x = cx - 29; R.x = cx - 29;
            L.lane = [tlo, mid - 24]; R.lane = [mid + 24, thi + 58]; L.spd = 1.0; R.spd = 0.8;
            b.tubs.push(L, R); t.state = 'gone'; this.emit('tubSplitDone', { x: cx, y: t.y + 40 });
          }
          break;
        case 'burst':                                                     // the two halves fly apart (they cannot be hurt for a moment)
          t.x += t.dir * 3.6; if (t.x < tlo) { t.x = tlo; } if (t.x > thi) { t.x = thi; }
          if (t.t >= 26) { next('move'); t.t = -(t.delay || 0); t.dir = t.lane && t.x > (t.lane[0] + t.lane[1]) / 2 ? -1 : 1; }
          break;
        case 'dying':
          t.y += 0.25; if (t.t % 8 === 0) this.emit('invBoom', { x: t.x + 12 + ((t.t * 7) % 36), y: t.y + 16 + ((t.t * 11) % 34) });
          if (t.t >= 120) {
            t.state = 'gone';
            if (!b.tubs.some((o) => this.tubAlive(o) || o.state === 'split')) {
              b.state = 'dead'; b.t = 0; p.carpet = false;
              this.bossBonus = (this.bossBonus || 0) + 4000; this.score += 4000;
              this.emit('bossDown', { x: t.x + 29, y: t.y + 20, name: 'BATHTUB', bonus: 4000 });
            }
          }
          break;
        default: break;
      }
    }

    updateInvaders() {
      const b = this.boss, c = this.bossCfg, p = this.player, gy = b.gy;
      const ax0 = c.arena[0] * T + 8, ax1 = (c.arena[1] + 1) * T - 8, CW = INV.CW, SP = INV.SP;
      const setState = (st) => { b.state = st; b.t = 0; };
      const hash = (n) => ((Math.imul(n | 0, 2654435761) >>> 8) % 1000) / 1000;
      b.t++; if (b.flash > 0) b.flash--;
      const railTop = gy - 30;

      // enemy shots (falling drops): they hurt, and a poop that meets one cancels both (see updateShots)
      for (let k = this.bossProj.length - 1; k >= 0; k--) {
        const q = this.bossProj[k]; if (q.kind !== 'inv') continue;
        q.y += q.vy; q.x += q.vx + (q.sub === 2 ? Math.sin((this.t + q.seed) * 0.12) * 0.7 : 0);
        if (q.y > gy) { this.bossProj.splice(k, 1); this.emit('invSplat', { x: q.x, y: gy - 2, sub: q.sub }); continue; }
        if (overlap(p, q)) { this.hurt('invshot'); this.bossProj.splice(k, 1); }
      }

      switch (b.state) {
        case 'sleep':
          if (p.x + p.w > c.trigger * T) {
            b.locked = true; setState('wait');
            c.seal.forEach(([col, r]) => { this.tiles[r * this.cols + col] = TILE.BRICK; });
            this.carpet = { x: (c.carpetCol || (c.arena[0] + 6)) * T + 8, y: gy - 14, hy: gy - 14, state: 'idle', t: 0, w: 40, h: 14 };
            this.emit('invWake', { x: this.carpet.x, y: gy - 30 });
          }
          break;
        case 'wait':                                                        // the grid slides in from the top and hangs there until you are on the carpet
          b.gy0 += (44 - b.gy0) * 0.05;
          b.barFrac = 1;
          if (p.carpet && b.t > 90) { setState('wave'); b.gy0 = Math.round(b.gy0); this.emit('invStart', {}); }
          break;
        case 'wave': {
          const alive = b.grid.filter((g) => g.alive);
          const rage = 1 - b.alive / b.total; b.barFrac = b.alive / b.total;
          // march
          const hard = c.harder !== false;                                         // `harder: false` = the original, gentler wave
          const interval = Math.max(3, Math.round(3 + b.alive * (hard ? 0.24 : 0.3) - rage * 2));
          if (++b.stepT >= interval && alive.length) {
            b.stepT = 0; b.anim ^= 1;
            const minC = Math.min.apply(null, alive.map((g) => g.c)), maxC = Math.max.apply(null, alive.map((g) => g.c));
            const left = b.gx + minC * CW, right = b.gx + maxC * CW + SP, STEP = INV.STEP;
            if ((b.dir > 0 && right + STEP > ax1) || (b.dir < 0 && left - STEP < ax0)) { b.gy0 += INV.DROP; b.dir = -b.dir; this.emit('invDrop', {}); }
            else b.gx += b.dir * STEP;
            this.emit('invStep', { anim: b.anim });
          }
          // they shoot (from the bottom of a column; every third shot is aimed at you)
          if (--b.fireT <= 0 && alive.length) {
            const nShots = this.bossProj.filter((q) => q.kind === 'inv').length;
            if (nShots < (hard ? 4 : 3) + Math.round(rage * 2)) {
              b.fires++;
              const cols = {}; alive.forEach((g) => { if (!cols[g.c] || g.r > cols[g.c].r) cols[g.c] = g; });
              const list = Object.keys(cols).map((k) => cols[k]);
              let pick;
              if (b.fires % 3 === 0) { const pcx = p.x + p.w / 2; pick = list.reduce((m, g) => (Math.abs(this.invBox(g).x + 9 - pcx) < Math.abs(this.invBox(m).x + 9 - pcx) ? g : m), list[0]); }
              else pick = list[Math.floor(hash(this.t * 31 + b.fires * 17) * list.length) % list.length];
              const bx = this.invBox(pick), sp = [2.0, 1.6, 1.25, 1.75][pick.type] + rage * 0.8 + (hard ? 0.25 : 0);
              this.bossProj.push({ kind: 'inv', sub: pick.type, x: bx.x + 7, y: bx.y + 14, w: 5, h: 9, vx: 0, vy: sp, seed: b.fires * 13 });
              this.emit('invShot', { x: bx.x + 9, y: bx.y + 16 });
            }
            b.fireT = hard ? Math.round(40 - rage * 20 + hash(this.t + b.fires) * 22) : Math.round(52 - rage * 26 + hash(this.t + b.fires) * 26);
          }
          // reaching the bottom (or touching you) costs a life and restarts the fight
          let low = -1e9, touch = false;
          for (const g of alive) { const bx = this.invBox(g); low = Math.max(low, bx.y + bx.h); if (overlap(p, bx)) touch = true; }
          if (low >= railTop - 2 || touch) this.hurt('invaded');
          if (b.alive <= 0 && this.status === 'playing') {
            this.bossProj = []; setState('tubIntro'); this.emit('tubWake', { x: (ax0 + ax1) / 2, y: 60 });
            this.startTubs(); this.invTubCheckpoint = !this.hard;                    // CHECKPOINT: dying to the tub restarts at the tub, not the grid
          }
          break;
        }
        case 'tubIntro': {
          const t = b.tub; t.y += (34 - t.y) * 0.05; b.barName = 'BATHTUB'; b.barFrac = 1;
          if (b.t >= 100) { t.y = 34; setState('tub'); t.t = 0; }
          break;
        }
        case 'tub': {
          b.tubs.slice().forEach((t) => this.updateTub(t));
          // two tubs never overlap: the one that is not pouring gets nudged away
          const live = b.tubs.filter((t) => this.tubAlive(t) && t.state !== 'split' && t.state !== 'burst');
          if (live.length === 2) {
            const [A, B2] = live, gap = (A.x + 58 * A.sc / 2) - (B2.x + 58 * B2.sc / 2), need = 120;
            if (Math.abs(gap) < need) { const push = Math.min(1.2, (need - Math.abs(gap)) / 2 + 0.1), sg = gap >= 0 ? 1 : -1, mv = (t, d) => { if (t.state !== 'pour' && t.state !== 'warn') t.x = Math.max(ax0, Math.min(ax1 - 58, t.x + d)); }; mv(A, sg * push); mv(B2, -sg * push); }
          }
          const tot = b.tubs.reduce((m, t) => m + (t.state === 'gone' ? 0 : Math.max(0, t.hp)), 0), mx = b.tubs.reduce((m, t) => m + t.maxHp, 0);
          b.barFrac = b.tubs.length > 1 ? tot / (mx - b.tubs[0].maxHp) : Math.max(0, b.tubs[0].hp / b.tubs[0].maxHp);
          break;
        }
        case 'dead':
          if (c.endOnDefeat && this.status === 'playing' && b.t >= 150) this.finish();
          break;
        default: break;
      }
    }

    // ------------------------------------------------------------ the Goalie (hockey boss)
    // He guards his net and fires pucks down three lanes (LOW: jump it / stand on a platform, MID: duck under it by staying on the floor,
    // HIGH: only hits the top platform). Poops can't hurt him - but a poop that hits a puck SENDS IT BACK. A puck that hits him hurts
    // (3) and leaves him dazed, and a dazed goalie can be poop-blasted directly.
    updateGoalie() {
      const b = this.boss, c = this.bossCfg, p = this.player;
      if (b.state === 'dead') { if (c.endOnDefeat && this.status === 'playing' && ++b.t >= 150) this.finish(); return; }
      b.t++; if (b.flash > 0) b.flash--; if (b.swing > 0) b.swing--;
      const ax0 = c.arena[0] * T + 4;
      const rage = 1 - b.hp / b.maxHp, phase = rage < 0.34 ? 1 : rage < 0.67 ? 2 : 3;
      const gy = b.gy, LANE = { low: gy - 14, mid: gy - 62, high: gy - 104 };     // top y of the puck in each lane
      const speed = [0, 2.2, 2.9, 3.6][phase];
      // [delay, lane, golden?]  Only the GOLDEN puck can be sent back; plain pucks soak up your poops, so you must dodge them.
      const PAT = {
        1: [[0, 'low'], [55, 'mid', 1], [110, 'low'], [135, 'low'], [190, 'mid']],
        2: [[0, 'low'], [18, 'mid'], [65, 'low'], [80, 'high', 1], [130, 'mid'], [145, 'low'], [165, 'low'], [215, 'mid', 1]],
        3: [[0, 'low'], [12, 'mid'], [24, 'high'], [70, 'mid', 1], [80, 'low'], [92, 'low'], [135, 'high', 1], [148, 'mid'], [160, 'low'], [172, 'high'], [215, 'low'], [225, 'mid', 1]]
      };
      const setState = (st) => { b.state = st; b.t = 0; };
      switch (b.state) {
        case 'sleep':
          if (p.x + p.w > c.trigger * T) {
            b.locked = true; setState('intro');
            c.seal.forEach(([col, r]) => { this.tiles[r * this.cols + col] = TILE.BRICK; });
            this.emit('goalieWake', { x: b.x + 18, y: b.y });
          }
          break;
        case 'intro': if (b.t >= 90) setState('guard'); break;
        case 'guard': if (b.t >= b.idleT) { b.vt = 0; b.volley++; setState('volley'); b.idleT = 50; } break;
        case 'volley': {
          b.vt++;
          const pat = PAT[phase];
          for (const [d, lane, gold] of pat) {
            if (b.vt === d + 1) b.marks.push({ y: LANE[lane], t: 26, gold: !!gold });          // the lane flashes just before the shot (gold = the returnable one)
            if (b.vt === d + 27) {
              b.swing = 12; this.emit('goaliePuck', { x: b.x, y: LANE[lane] });
              this.bossProj.push({ kind: 'puck', x: b.x - 6, y: LANE[lane], w: 8, h: 8, vx: -speed, vy: 0, ret: false, gold: !!gold });
            }
          }
          const end = pat[pat.length - 1][0] + 27 + 30;
          if (b.vt >= end && !this.bossProj.some((q) => q.kind === 'puck' && !q.ret)) setState('guard');
          break;
        }
        case 'dazed':
          if (b.t >= 130 - Math.round(rage * 40) || b.hits >= 3) { b.idleT = 45; setState('guard'); }
          break;
        case 'dying':
          if (b.t >= 110) {
            b.state = 'dead'; b.locked = false;
            c.door.forEach(([col, r]) => { this.tiles[r * this.cols + col] = 0; });
            c.seal.forEach(([col, r]) => { this.tiles[r * this.cols + col] = 0; });
            this.bossBonus = 3000; this.score += 3000; b.t = 0;
            this.emit('bossDown', { x: b.x + 18, y: b.y, name: c.name || 'GOALIE' });
          }
          break;
        default: break;
      }
      for (let m = b.marks.length - 1; m >= 0; m--) if (--b.marks[m].t <= 0) b.marks.splice(m, 1);

      // pucks: a player's poop sends one back at him; a returned puck that reaches him does 3 damage
      for (let k = this.bossProj.length - 1; k >= 0; k--) {
        const q = this.bossProj[k];
        if (q.kind !== 'puck') continue;
        q.x += q.vx; if (q.ret) q.y += q.vy;
        if (!q.ret) {
          for (let i = this.shots.length - 1; i >= 0; i--) {
            const sh = this.shots[i];
            if (!overlap(sh, q)) continue;
            this.shots.splice(i, 1);
            if (q.gold) { q.ret = true; q.vx = 3.8; q.vy = (b.y + 14 - q.y) / Math.max(10, (b.x - q.x) / 3.8); this.emit('puckDeflect', { x: q.x, y: q.y }); }   // a returned puck heads for his chest, whatever lane it was in
            else this.emit('bossBlock', { x: q.x, y: q.y });                                  // a plain puck just soaks the poop up
            break;
          }
          if (!q.ret && overlap(p, q)) { this.hurt('puck'); this.bossProj.splice(k, 1); continue; }
          if (q.x < ax0 - 16) { this.bossProj.splice(k, 1); continue; }
        } else if (b.state !== 'dying' && b.state !== 'dead' && overlap(q, this.bossBox())) {
          this.bossProj.splice(k, 1);
          b.hp = Math.max(0, b.hp - 3); b.flash = 14; b.hits = 0;
          this.emit('bossHit', { x: q.x, y: q.y, hp: b.hp });
          if (b.hp <= 0) { b.state = 'dying'; b.t = 0; this.bossProj = []; this.emit('bossDying', { x: b.x + 18, y: b.y }); break; }
          else { this.bossProj = this.bossProj.filter((z) => z.kind !== 'puck'); b.marks = []; setState('dazed'); break; }
          continue;
        } else if (q.x > b.x + 60) { this.bossProj.splice(k, 1); continue; }
      }
      // touching him hurts (unless he is dazed)
      if ((b.state === 'guard' || b.state === 'volley' || b.state === 'intro') && overlap(p, this.bossBox())) this.hurt('boss');
    }

    // ------------------------------------------------------------ the Rat King (sewer boss)
    // idle -> (summon rats from the pipes) -> windup -> CHARGE across the floor -> slams the wall -> STUNNED (stomp him / shoot him) -> idle ...
    // At low health he also floods the arena: get up on the platforms. Floor = danger, platforms = safe, so DROP THROUGH to stomp him.
    updateRat() {
      const b = this.boss, c = this.bossCfg, p = this.player;
      if (b.state === 'dead') {
        if (c.endOnDefeat && this.status === 'playing' && ++b.t >= 150) { if (!c.phase2) this.finish(); else if (!this.eye && !this.fake) this.startFake(); }
        return;
      }
      b.t++; if (b.flash > 0) b.flash--; if (b.hitCd > 0) b.hitCd--;
      const ax0 = c.arena[0] * T + 4, ax1 = (c.arena[1] + 1) * T - 4;
      const pcx = p.x + p.w / 2, bcx = () => b.x + b.w / 2;
      const rage = 1 - b.hp / b.maxHp;
      const phase = rage < 0.25 ? 1 : rage < 0.5 ? 2 : 3;
      const setState = (st) => { b.state = st; b.t = 0; };
      const faceP = () => { b.face = pcx < bcx() ? -1 : 1; };
      const flood = b.flood;

      switch (b.state) {
        case 'sleep':
          if (p.x + p.w > c.trigger * T) {
            b.locked = true; setState('startle');
            c.seal.forEach(([col, r]) => { this.tiles[r * this.cols + col] = TILE.BRICK; });
            this.emit('ratWake', { x: bcx(), y: b.y });
          }
          break;
        case 'startle':
          faceP(); b.y = b.gy - b.h - Math.abs(Math.sin(b.t * 0.25)) * 8;
          if (b.t === 40) this.emit('ratSqueal', { x: bcx(), y: b.y });
          if (b.t >= 85) { b.y = b.gy - b.h; b.idleT = 30; setState('idle'); }
          break;
        case 'idle': {                                                          // paces towards you, sizing you up
          faceP(); b.y = b.gy - b.h;
          b.x = clamp(b.x + b.face * 0.35, ax0, ax1 - b.w);
          if (b.t >= b.idleT) {
            b.cycle++;
            const minions = this.enemies.filter((e) => e.minion && !e.dead).length;
            if (phase >= 2 && b.cycle % 2 === 0 && minions < 4) setState('summon');
            else if (phase === 3 && b.cycle % 2 === 1 && flood.st === 'off') { flood.st = 'warn'; flood.t = 0; flood.n++; flood.high = c.highFlood !== false && flood.n % 2 === 0; this.emit('floodWarn', { x: p.x, y: 60, high: flood.high }); setState('roar'); }
            else setState('windup');
          }
          break;
        }
        case 'roar':                                                            // rattles the pipes: the water is coming
          faceP(); if (b.t >= 60) setState(flood.high ? 'swim' : 'windup');
          break;
        case 'swim': {                                                          // HIGH FLOOD: he surfaces and SWIMS along the top of the water, hunting for whoever is under him
          const surf = flood.st === 'off' ? b.gy - b.h : Math.min(b.gy - b.h, flood.y - (c.swimLift || 18));
          b.y += clamp(surf - b.y, -3, 3);
          if (flood.st === 'off') { if (b.y >= b.gy - b.h - 0.5) { b.y = b.gy - b.h; b.idleT = 35; setState('idle'); } break; }
          const want = pcx + Math.sin(b.t * 0.035) * 70, sp = flood.st === 'warn' ? 0.35 : 1.5;
          b.face = want < bcx() ? -1 : 1; b.x = clamp(b.x + clamp(want - bcx(), -sp, sp), ax0, ax1 - b.w);
          if (flood.st !== 'warn' && b.t % 14 === 0) this.emit('ratSwim', { x: bcx(), y: flood.y });
          break;
        }
        case 'summon':                                                          // rears up, whistles, rats pour out of the wall pipes
          faceP();
          if (b.t === 30) {
            this.emit('ratSummon', { x: ax0, y: b.gy - 20 }); this.emit('ratSummon', { x: ax1, y: b.gy - 20 });
            this.enemies.push({ kind: 'walker', minion: true, x: ax0 + 2, y: b.gy - 20, w: 12, h: 20, vx: 0, vy: 0, dir: 1, speed: 0.8, onGround: false, squish: 0, dead: false });
            this.enemies.push({ kind: 'walker', minion: true, x: ax1 - 14, y: b.gy - 20, w: 12, h: 20, vx: 0, vy: 0, dir: -1, speed: 0.8, onGround: false, squish: 0, dead: false });
          }
          if (b.t >= 75) setState('windup');
          break;
        case 'windup':                                                          // paws the ground - a clear warning (he locks the direction at the end)
          faceP(); if (b.t === 1) this.emit('ratCharge', { x: bcx(), y: b.y });
          if (b.t >= (b.rebound ? 16 : 52 - Math.round(rage * 22))) { b.dir = b.rebound ? b.dir : b.face; setState('charge'); }
          break;
        case 'charge': {
          b.face = b.dir; const sp = 2.7 + rage * 1.9;
          b.x += b.dir * sp;
          if (b.t % 4 === 0) this.emit('ratDust', { x: bcx() - b.dir * 12, y: b.gy });
          const hit = b.x <= ax0 || b.x + b.w >= ax1;
          if (hit && phase >= 2 && !b.rebound) {                               // from 3/4 health he bounces off the wall and charges straight back (no stun yet)
            b.x = clamp(b.x, ax0, ax1 - b.w); b.rebound = true; b.dir = -b.dir; b.face = b.dir; this.emit('ratSlam', { x: bcx() + b.dir * -14, y: b.gy - 20 }); setState('windup');
          } else if (hit) {
            b.rebound = false;
            b.x = clamp(b.x, ax0, ax1 - b.w); b.hits = 0; b.stunT = Math.round(210 - rage * 80); setState('stunned');
            this.emit('ratSlam', { x: bcx() + b.dir * 14, y: b.gy - 20 });
            const span = ax1 - ax0 - 50;                                       // the impact shakes goo loose from the pipes
            for (let k = 0; k < 3 + phase; k++) this.bossProj.push({ kind: 'goo', x: ax0 + 25 + ((b.cycle * 83 + k * 127 + 31) % span), y: 70, w: 6, h: 8, vx: 0, vy: 0.3, hang: 40 + k * 6 });
          }
          break;
        }
        case 'stunned':                                                         // dizzy: stomp him from above or shoot him
          b.y = b.gy - b.h;
          if (phase >= 2 && b.t % 70 === 40) this.bossProj.push({ kind: 'goo', x: pcx - 3 + ((b.t * 7) % 40) - 20, y: 70, w: 6, h: 8, vx: 0, vy: 0.3, hang: 40 });    // more goo falls around you while you go for him
          if (b.t >= b.stunT || b.hits >= 4 + Math.round(rage * 2)) { b.idleT = 35; setState('idle'); this.emit('ratRecover', { x: bcx(), y: b.y }); }
          break;
        case 'dying':
          b.y = Math.min(b.y + 3, b.gy - b.h);
          if (b.t >= 110) {
            b.state = 'dead'; if (!c.phase2) b.locked = false;                 // (a double boss keeps the arena shut for the second fight)
            if (!c.phase2) { c.door.forEach(([col, r]) => { this.tiles[r * this.cols + col] = 0; }); c.seal.forEach(([col, r]) => { this.tiles[r * this.cols + col] = 0; }); }
            this.enemies.forEach((e) => { if (e.minion) e.dead = true; });
            flood.st = 'off'; flood.y = this.H + 8;
            this.bossBonus = 3000; this.score += 3000; b.t = 0;
            this.emit('bossDown', { x: bcx(), y: b.y, name: c.name || 'RAT KING' });
          }
          break;
        default: break;
      }

      // the flood: warn -> rise -> hold -> drain. Anyone with their feet in it is gone (just like falling in a pit).
      const top = (flood.high ? (c.highFloodRow || 7) : (c.floodRow || 9)) * T + 14, bottom = this.H + 8, hi = flood.high;
      if (b.state === 'dying' || b.state === 'dead') { flood.st = 'off'; flood.y = bottom; }
      switch (flood.st) {
        case 'warn': flood.y = bottom; if (++flood.t >= (hi ? 150 : 100)) { flood.st = 'rise'; flood.t = 0; } break;
        case 'rise': flood.t++; flood.y = bottom - (bottom - top) * Math.min(1, flood.t / (hi ? 170 : 120)); if (flood.t >= (hi ? 170 : 120)) { flood.st = 'hold'; flood.t = 0; } break;
        case 'hold': flood.y = top; if (++flood.t >= (hi ? 280 : 200)) { flood.st = 'drain'; flood.t = 0; } break;
        case 'drain': flood.t++; flood.y = top + (bottom - top) * Math.min(1, flood.t / 100); if (flood.t >= 100) { flood.st = 'off'; flood.y = bottom; } break;
        default: break;
      }
      if (flood.st !== 'off' && flood.y < bottom && p.y + p.h > flood.y + 3) this.hurt('sewage');

      // contact: dangerous unless he is stunned - then landing on him from above hurts HIM
      if (b.state !== 'sleep' && b.state !== 'dying' && overlap(p, this.bossBox())) {
        if (b.state === 'swim') {                                                  // swimming: only a stomp from the platform above hurts him (he cannot reach you up there)
          if (c.swimStomp !== false && p.vy > 0.3 && p.y + p.h - b.y < 18 && b.hitCd <= 0) {
            b.hp = Math.max(0, b.hp - 2); b.flash = 12; b.hitCd = 28; p.vy = -5.2; p.onGround = false;
            this.emit('bossHit', { x: p.x + 5, y: b.y + 4, hp: b.hp });
            if (b.hp <= 0) { b.state = 'dying'; b.t = 0; this.bossProj = []; this.emit('bossDying', { x: bcx(), y: b.y }); }
          }
        } else if (b.state === 'stunned') {
          if (p.vy > 0.3 && p.y + p.h - b.y < 18 && b.hitCd <= 0) {
            b.hp = Math.max(0, b.hp - 2); b.hits += 2; b.flash = 12; b.hitCd = 28; p.vy = -4.4; p.onGround = false;
            this.emit('bossHit', { x: p.x + 5, y: b.y + 4, hp: b.hp });
            if (b.hp <= 0) { b.state = 'dying'; b.t = 0; this.bossProj = []; this.emit('bossDying', { x: bcx(), y: b.y }); }
          }
        } else this.hurt('boss');
      }

      // goo falling from the pipes
      for (let k = this.bossProj.length - 1; k >= 0; k--) {
        const q = this.bossProj[k];
        if (q.kind === 'goo') {
          if (q.hang > 0) { q.hang--; continue; }                     // the drop swells on the pipe for a moment (a warning), then falls
          q.vy = Math.min(q.vy + 0.07, 2.6); q.y += q.vy;
          if (this.solid(Math.floor((q.x + 3) / T), Math.floor((q.y + q.h) / T))) { q.acid = true; q.kind = 'splat'; q.y = Math.floor((q.y + q.h) / T) * T - 4; q.h = 4; q.w = 14; q.x -= 4; q.life = 40; this.emit('eggSplat', { x: q.x + 7, y: q.y }); }
        } else if (--q.life <= 0) { this.bossProj.splice(k, 1); continue; }
        if (overlap(p, q)) { this.hurt('boss'); if (q.kind !== 'splat') this.bossProj.splice(k, 1); }
      }
    }

    updatePucks() {
      for (const d of this.pucks) {
        const k = (this.t + d.phase) % d.period;
        if (k === 0) d.state = 'warn';
        if (k === 40) { d.state = 'fly'; d.x = d.dir > 0 ? d.c0 * T : d.c1 * T + T - 8; this.emit('puckShot', { x: d.x, y: d.y }); }
        if (d.state === 'fly') {
          d.x += d.dir * d.speed;
          if (this.player && overlap(this.player, { x: d.x, y: d.y, w: 8, h: 8 })) this.hurt('puck');
          if (d.dir > 0 ? d.x > d.c1 * T + T : d.x < d.c0 * T - 8) d.state = 'wait';
        }
      }
    }

    updateDrips() {
      for (const d of this.drips) {
        const k = (this.t + d.phase) % d.period, warn = 50;
        if (k === 0) { d.state = 'warn'; d.y = d.top; d.vy = 0; }
        if (d.state === 'warn' && k >= warn) { d.state = 'fall'; d.vy = 0.4; }
        if (d.state === 'fall') {
          d.vy = Math.min(3, d.vy + 0.09); d.y += d.vy;
          if (this.player && overlap(this.player, { x: d.x - 3, y: d.y - 4, w: 6, h: 9 })) this.hurt('drip');
          if (d.y >= d.floor) { d.state = 'splat'; d.y = d.floor; d.splat = 14; }
        } else if (d.state === 'splat' && --d.splat <= 0) d.state = 'wait';
      }
    }

    // ---- the throwers (level 12): they face you, wind up (lean back), and lob a poop that lands where you are heading. Stomp or shoot them; your poop cancels theirs.
    updateThrower(e) {
      const p = this.player;
      e.vy = Math.min(e.vy + PHYS.gravity, 6);
      e.onGround = this.moveY(e, e.vy, false) === 'land'; if (e.onGround) e.vy = 0;
      if (e.y > this.H + 32) { e.dead = true; return; }
      const dx = (p.x + p.w / 2) - (e.x + e.w / 2), dy = (p.y + p.h) - (e.y + e.h), near = this.status === 'playing' && Math.abs(dx) <= e.range && Math.abs(dy) <= 120;
      if (near) e.face = dx >= 0 ? 1 : -1;
      if (e.state === 'idle') {
        if (e.onGround && e.pace > 0) {                                                       // paces a little, never off its ledge
          if (this.moveX(e, e.dir * e.speed) || Math.abs(e.x - e.home) > e.pace) e.dir = -e.dir;
          const fc = Math.floor((e.dir > 0 ? e.x + e.w + 1 : e.x - 1) / T);
          if (!this.floorAt(fc, Math.floor((e.y + e.h + 2) / T)) || this.tileAt(fc, Math.floor((e.y + e.h - 2) / T)) === TILE.SPIKES) e.dir = -e.dir;
          if (!near) e.face = e.dir;
        }
        if (near && --e.cd <= 0) { e.state = 'wind'; e.st = 0; this.emit('throwerWind', { x: e.x + e.w / 2, y: e.y }); }
      } else if (e.state === 'wind') {
        if (++e.st >= e.windup) {
          this.throwerToss(e); e.state = 'idle'; e.cd = e.period; e.tosses++;
          if (e.hop && e.onGround && e.tosses % e.hop === 0) { e.vy = -3.3; e.onGround = false; }   // now and then a little hop, like a hammer bro
        }
      }
    }
    throwerToss(e) {
      const p = this.player, G = 0.13, vy0 = -3.0, sx = e.x + e.w / 2 + e.face * 7, sy = e.y + 3;
      const ty = p.y + p.h * 0.6, tt = Math.max(24, (-vy0 + Math.sqrt(vy0 * vy0 + 2 * G * Math.max(-20, ty - sy))) / G);     // flight time to the height you are at
      const tx = p.x + p.w / 2 + (p.vx || 0) * tt * 0.6;                                                                     // lead the target a little: where you are heading
      const vx = Math.max(-2.4, Math.min(2.4, (tx - sx) / tt));
      this.tossed.push({ x: sx - 3, y: sy - 3, w: 6, h: 6, vx, vy: vy0, age: 0, g: G });
      this.emit('throwerToss', { x: sx, y: sy });
    }
    updateTossed() {
      const p = this.player;
      for (let i = this.tossed.length - 1; i >= 0; i--) {
        const q = this.tossed[i]; q.age++; q.vy += q.g; q.x += q.vx; q.y += q.vy;
        if (this.status === 'playing' && !p.dead && overlap(p, { x: q.x + 0.5, y: q.y + 0.5, w: 5, h: 5 })) { this.tossed.splice(i, 1); this.emit('tossedSplat', { x: q.x + 3, y: q.y + 3 }); this.hurt('thrown'); continue; }
        if (this.solid(Math.floor((q.x + 3) / T), Math.floor((q.y + 6) / T)) || q.y > this.H + 20 || q.x < -20 || q.x > this.W + 20 || q.age > 400) {
          if (q.y < this.H) this.emit('tossedSplat', { x: q.x + 3, y: q.y + 3 });
          this.tossed.splice(i, 1);
        }
      }
    }
    // ---- toxic vents: the grate bubbles (warning), then a column of gas shoots up; touching the gas costs a life
    updateVents() {
      for (const v of this.vents) {
        const k = (this.t + v.phase) % v.period;
        if (v.state === 'wait' && k < v.warn) { v.state = 'warn'; v.h = 0; this.emit('ventWarn', { x: v.x, y: v.floor }); }       // (also right at the start of the level)
        if (k === v.warn) { v.state = 'puff'; this.emit('ventPuff', { x: v.x, y: v.floor }); }
        if (v.state === 'puff') { v.h = Math.min(v.maxH, v.h + 4); if (k >= v.warn + v.dur) v.state = 'fade'; }
        else if (v.state === 'fade') { v.h -= 3; if (v.h <= 0) { v.h = 0; v.state = 'wait'; } }
        if ((v.state === 'puff' || v.state === 'fade') && v.h >= 6 && this.player && overlap(this.player, { x: v.x - 6, y: v.floor - v.h, w: 12, h: v.h })) this.hurt('toxic');
      }
    }

    updateSaws() {
      for (const s of this.saws) {
        const o = Math.sin(this.t * s.speed + s.phase) * s.range;
        if (s.axis === 'x') { s.x = s.cx + o; s.y = s.cy; } else { s.x = s.cx; s.y = s.cy + o; }
      }
    }

    updateSwings() {                                                        // pendulums: angle = amp * sin(t * speed + phase); the ball hangs from the pivot on a rod of length len
      for (const s of this.swings) {
        s.th = Math.sin(this.t * s.speed + s.phase) * s.amp;
        s.x = s.px + Math.sin(s.th) * s.len; s.y = s.py + Math.cos(s.th) * s.len;
      }
    }

    updateEnemies() {
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (e.squish > 0) { if (--e.squish === 0) e.dead = true; continue; }
        if (e.hit > 0) e.hit--;
        if (e.kind === 'thrower') { this.updateThrower(e); continue; }
        if (e.kind === 'walker') {
          e.vy = Math.min(e.vy + PHYS.gravity, 6);
          if (this.moveX(e, e.dir * e.speed)) e.dir = -e.dir;
          e.onGround = this.moveY(e, e.vy, false) === 'land';
          if (e.onGround) e.vy = 0;
          if (e.onGround) {
            const fx = e.dir > 0 ? e.x + e.w + 1 : e.x - 1;
            const fc = Math.floor(fx / T);
            const below = Math.floor((e.y + e.h + 2) / T);
            const body = Math.floor((e.y + e.h - 2) / T);
            if (!this.floorAt(fc, below) || this.tileAt(fc, body) === TILE.SPIKES) e.dir = -e.dir;
          }
          if (e.y > this.H + 32) e.dead = true;
        } else {
          e.x += e.dir * 0.55;
          if (Math.abs(e.x - e.x0) > e.range) { e.dir = -e.dir; e.x = e.x0 + Math.sign(e.x - e.x0) * e.range; }
          e.y = e.y0 + Math.sin(this.t * 0.07 + e.ph) * 9;
        }
      }
    }

    // is the player standing in deep snow? (slow: lower top speed and weaker acceleration, but it stops you quickly)
    onSnow(p) {
      const r = Math.floor((p.y + p.h + 0.5) / T), c0 = Math.floor(p.x / T), c1 = Math.floor((p.x + p.w - 0.001) / T);
      for (let c = c0; c <= c1; c++) { const id = this.tileAt(c, r); if (id === TILE.SNOW || id === TILE.GARBAGE) return id; }
      return false;
    }

    // is the player standing on ice? (slippery: slow to start, slow to stop)
    onIce(p) {
      const r = Math.floor((p.y + p.h + 0.5) / T), c0 = Math.floor(p.x / T), c1 = Math.floor((p.x + p.w - 0.001) / T);
      for (let c = c0; c <= c1; c++) if (this.tileAt(c, r) === TILE.ICE) return true;
      return false;
    }

    roomToStand(p) {
      const y0 = p.y - (STAND_H - CROUCH_H), c0 = Math.floor(p.x / T), c1 = Math.floor((p.x + p.w - 0.01) / T);
      const r0 = Math.floor(y0 / T), r1 = Math.floor((p.y - 0.01) / T);
      for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) if (this.solid(c, r)) return false;
      return true;
    }

    updatePlayer(inp) {
      const p = this.player;
      let dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      if (this.chase && !p.pole) dir = this.chase.rev ? (inp.right && !inp.left ? 0 : -1) : (inp.left && !inp.right ? 0 : 1);   // the runner level: you always run, LEFT = brake, RIGHT = boost (reversed while you chase the bear)
      if (this.sky) { this.flySky(inp, dir); return; }                      // the flying level

      // crouch: hold down = a smaller hitbox (feet stay put, the top comes down), on the ground or in the air.
      // Let go and he stands back up - but only if there is room above.
      if (!p.pole) {
        if (inp.crouch && !p.crouch) { p.crouch = true; p.y += STAND_H - CROUCH_H; p.h = CROUCH_H; p.prevBottom = p.y + p.h; }
        else if (!inp.crouch && p.crouch && this.roomToStand(p)) { p.crouch = false; p.y -= STAND_H - CROUCH_H; p.h = STAND_H; p.prevBottom = p.y + p.h; }
      }

      if (p.carpet) { this.flyPlayer(inp, dir); return; }                   // riding the magic carpet

      // drop through a floating (one-way) platform: press down while standing on one
      if (p.drop > 0) p.drop--;
      if (inp.crouch && p.onGround && !p.pole) {
        const r = Math.floor((p.y + p.h + 0.5) / T), c0 = Math.floor(p.x / T), c1 = Math.floor((p.x + p.w - 0.001) / T);
        let ow = false, solid = false;
        for (let c = c0; c <= c1; c++) { if (this.tileAt(c, r) === TILE.ONEWAY) ow = true; if (this.solid(c, r)) solid = true; }
        if (ow && !solid) { p.drop = 8; p.onGround = false; p.coyote = 0; p.y += 1; this.events.push({ type: 'drop' }); }
      }

      if (dir) {
        p.facing = dir;
        // keep holding the same direction for half a second and you start to speed up (up to 1.5x)
        if (p.holdDir === dir) p.holdT++; else { p.holdDir = dir; p.holdT = 0; }
        p.boost = p.crouch ? 0 : clamp((p.holdT - PHYS.boostDelay) / PHYS.boostRamp, 0, 1);
        const snow = p.onGround && this.onSnow(p);
        const gm = p.groggy > 0 ? this.viper.cfg.groggyMul : 1;                         // venom: groggy = slow
        const top = (p.crouch && p.onGround && !this.chase ? PHYS.runMax * 0.45 : PHYS.runMax * (1 + (PHYS.boostMax - 1) * p.boost)) * (snow ? 0.55 : 1) * gm;
        const skidding = p.vx * dir < 0;
        const ice = p.onGround && this.onIce(p);
        const dm = this.dodge ? this.dodge.cfg : null;                                  // the tire level can make you quicker on your feet (runMul / accelMul in leveltires.js)
        const a = (skidding ? (ice ? 0.04 : PHYS.skid) : (p.onGround ? (ice ? 0.035 : PHYS.accel * (snow ? 0.55 : 1)) : PHYS.airAccel)) * (dm ? dm.accelMul : 1) * (gm < 1 ? 0.7 : 1);
        p.vx += dir * a;
        p.vx = clamp(p.vx, -top * (dm ? dm.runMul : 1), top * (dm ? dm.runMul : 1));
      } else {
        p.holdDir = 0; p.holdT = 0; p.boost = 0;
        const f = p.onGround ? (this.onIce(p) ? 0.009 : PHYS.friction * (this.onSnow(p) ? 2.2 : 1)) : PHYS.airFriction;
        const ff = (this.dodge && p.onGround) ? f * this.dodge.cfg.accelMul : f;
        if (Math.abs(p.vx) <= ff) p.vx = 0; else p.vx -= Math.sign(p.vx) * ff;
      }

      if (inp.jumpPressed) p.buffer = PHYS.buffer; else if (p.buffer > 0) p.buffer--;
      if (p.onGround) p.coyote = PHYS.coyote; else if (p.coyote > 0) p.coyote--;
      if (p.buffer > 0 && p.coyote > 0) {
        p.vy = PHYS.jumpV * (p.groggy > 0 ? 0.92 : 1); p.lift = true; p.onGround = false; p.coyote = 0; p.buffer = 0;
        this.emit('jump', { x: p.x + p.w / 2, y: p.y + p.h });
      }
      if (!inp.jump && p.vy < PHYS.cutV) p.vy = PHYS.cutV;

      p.vy = Math.min(p.vy + (inp.jump && p.vy < 0 && p.lift ? PHYS.gravity / PHYS.holdLift : PHYS.gravity), PHYS.maxFall);
      p.prevBottom = p.y + p.h;
      if (this.moveX(p, p.vx)) { p.vx = 0; p.holdT = 0; p.boost = 0; }      // running into a wall starts the build-up over
      const res = this.moveY(p, p.vy, true);
      if (res === 'land') { if (!p.onGround && p.vy > 2) this.emit('land', { x: p.x + p.w / 2, y: p.y + p.h }); p.onGround = true; p.vy = 0; }
      else { p.onGround = false; if (res === 'bonk') p.vy = 0; }

      p.runT += Math.abs(p.vx);
      { const sk = (p.onGround && Math.abs(p.vx) > 0.3 && (this.t & 3) === 0) ? this.onSnow(p) : 0; if (sk) this.emit(sk === TILE.GARBAGE ? 'trashPuff' : 'snowPuff', { x: p.x + p.w / 2 - p.facing * 3, y: p.y + p.h }); }
      if (p.invuln > 0) p.invuln--;
      if (p.shield > 0 && --p.shield === 0) this.emit('shieldEnd', {});
      // golden poop: throw poops while the power lasts (max 3 in the air)
      if (p.fireCd > 0) p.fireCd--;
      if (p.blaster > 0) {
        if ((inp.firePressed || inp.fireHeld) && p.fireCd === 0 && this.shots.length < 3 && !p.pole) {     // (holding fire keeps throwing)
          p.fireCd = 14;
          this.shots.push({ x: p.x + (p.facing > 0 ? p.w : -6), y: p.y + (p.crouch ? 1 : 4), w: 6, h: 6, vx: p.facing * 3.1 + p.vx * 0.35, vy: -1.4, bounces: 0, life: 150 });
          this.emit('shoot', { x: p.x + 5, y: p.y + 6 });
        }
        if (--p.blaster === 0) this.emit('blasterEnd', {});
      }
      if (p.y > this.H + 16) this.die('pit');
    }

    interact(inp) {
      if (this.status !== 'playing') return;
      const p = this.player;

      for (const c of this.coins) {
        if (c.got) continue;
        if (overlap(p, { x: c.x + 3, y: c.y + 2, w: 10, h: 12 })) {
          c.got = true;
          if (c.bonus) { this.score += 100; this.bonusCoins = (this.bonusCoins || 0) + 1; this.emit('coin', { x: c.x + 8, y: c.y + 8, bonus: true }); continue; }   // bonus poops of the role reversal: points only
          this.coinCount++; this.score += SCORE.coin;
          this.emit('coin', { x: c.x + 8, y: c.y + 8 });
          // every N pickups = an extra life (N from CONFIG.extraLifeEvery, 0 = off)
          if (this.extraLifeEvery > 0 && this.coinCount % this.extraLifeEvery === 0 && !this.insane && this.lives < this.lifeCap) {
            this.lives++; this.maxLives = Math.max(this.maxLives, this.lives); this.extraLives++;
            this.emit('extraLife', { x: p.x + 5, y: p.y });
          }
        }
      }

      for (const q of this.powerups) {
        if (!q.got && overlap(p, { x: q.x - 2, y: q.y - 2, w: q.w + 4, h: q.h + 4 })) {
          q.got = true;
          if (q.kind === 'secret') { this.score += this.secretPoints; this.secretFound = true; this.emit('secret', { id: q.id, x: q.x + 11, y: q.y + 12, points: this.secretPoints }); }
          else if (q.kind === 'blaster') { p.blaster = this.bossCfg ? 1e9 : this.blasterFrames; if (this.chase) this.chaseReverse(q); this.emit('blaster', { x: q.x + 6, y: q.y + 6 }); }
          else { p.shield = this.shieldFrames; this.emit('power', { x: q.x + 6, y: q.y + 6 }); }
        }
      }

      for (const cp of this.hard ? [] : this.checkpoints) {
        if (!cp.active && overlap(p, { x: cp.x + 2, y: cp.gy - 32, w: 12, h: 32 })) {
          cp.active = true;
          this.spawn = { x: cp.x + 3, y: cp.gy - STAND_H };
          this.emit('checkpoint', { x: cp.x + 8, y: cp.gy - 24 });
        }
      }

      if (this.goal) {
        const gl = this.goal;
        const top = (gl.topRow - 1) * T + 4;
        if (overlap(p, { x: gl.col * T + 5, y: top, w: 6, h: gl.gy - top })) { this.startWin(top); return; }
      }

      // enemies: stomp from above, otherwise ouch
      for (const e of this.enemies) {
        if (e.dead || e.squish > 0 || !overlap(p, e)) continue;
        if (p.shield > 0) {                                                   // the VISA: while you are invulnerable, walking into an enemy defeats it (bosses are not enemies: they are unaffected)
          this.stomps++; this.score += SCORE.stomp;
          if (e.kind === 'walker' || e.kind === 'thrower') e.squish = 24; else e.dead = true;
          this.emit('stomp', { x: e.x + e.w / 2, y: e.y, kind: e.kind, voice: e.voice }); this.squadKill(e); this.rareKill(e);
          continue;
        }
        if (p.vy > 0 && p.prevBottom <= e.y + 7 && e.hp > 1) {
          if (e.hit <= 0) { e.hp--; e.hit = 30; this.emit('armor', { x: e.x + e.w / 2, y: e.y }); }
          p.lift = false; p.vy = inp.jump ? PHYS.stompBounceHeld : PHYS.stompBounce; p.onGround = false;
        } else if (e.hit > 0 && e.hp > 1) { /* just got dinged: a moment of grace */ }
        else if (p.vy > 0 && p.prevBottom <= e.y + 7) {
          this.stomps++; this.score += SCORE.stomp;
          if (e.kind === 'walker' || e.kind === 'thrower') e.squish = 24; else e.dead = true;
          p.lift = false; p.vy = inp.jump ? PHYS.stompBounceHeld : PHYS.stompBounce; p.onGround = false;
          this.emit('stomp', { x: e.x + e.w / 2, y: e.y, kind: e.kind, voice: e.voice }); this.squadKill(e); this.rareKill(e);
        } else this.hurt('enemy');
      }
      if (this.status !== 'playing') return;

      // static spikes
      const c0 = Math.floor(p.x / T), c1 = Math.floor((p.x + p.w - 0.01) / T);
      const r0 = Math.floor(p.y / T), r1 = Math.floor((p.y + p.h - 0.01) / T);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        if (this.tileAt(c, r) === TILE.SPIKES && overlap(p, { x: c * T + 2, y: r * T + 6, w: 12, h: 10 })) this.hurt('spikes');
      }
      // pop-up spikes
      for (const t of this.traps) {
        if (t.h >= 5 && overlap(p, { x: t.col * T + 2, y: t.row * T - t.h, w: 12, h: t.h })) this.hurt('trap');
      }
      // swinging traps
      for (const s of this.swings) {
        if (overlap(p, { x: s.x - s.r, y: s.y - s.r, w: s.r * 2, h: s.r * 2 })) this.hurt('saw');
      }
      // saws
      for (const s of this.saws) {
        if (overlap(p, { x: s.x - s.r, y: s.y - s.r, w: s.r * 2, h: s.r * 2 })) this.hurt('saw');
      }
    }

    hurt(why) { if (this.player.invuln > 0 || this.player.shield > 0 || this.god || this.status !== 'playing') return; this.die(why); }

    die(why) {
      if (this.status !== 'playing') return;
      const p = this.player;
      const ws = this.waterSecret, pcx = p.x + p.w / 2;
      if (ws && !ws.got && why === 'pit' && pcx >= ws.c0 * T - 8 && pcx <= (ws.c1 + 1) * T + 8) {     // you jumped in the serpent's pit: the sacrifice unlocks him
        ws.got = true; this.score += this.secretPoints; this.secretFound = true; this.emit('secret', { id: ws.id, x: pcx, y: this.H - 56, points: this.secretPoints });
      }
      this.lives--; this.deaths++; p.carpet = false;
      this.status = 'dying'; p.dead = true; p.deadT = 0; p.deadWhy = why; p.vx = 0;
      p.vy = why === 'pit' ? 0 : -5;
      this.emit('hurt', { why, x: p.x + p.w / 2, y: p.y + p.h / 2 });
    }

    updateDying() {
      const p = this.player;
      p.deadT++;
      p.vy = Math.min(p.vy + PHYS.gravity, PHYS.maxFall);
      p.y += p.vy;
      if (p.deadT > (p.deadWhy === 'pit' ? 55 : 80)) {
        if (this.lives <= 0) { this.status = 'over'; this.overReason = p.deadWhy === 'bear' ? 'bear' : 'lives'; this.emit('gameover', { reason: 'lives' }); }
        else { this.resetHazards(); this.placePlayer(); this.status = 'playing'; this.emit('respawn', {}); }
      }
    }

    startWin(top) {
      const p = this.player, gl = this.goal;
      const hy = p.y + p.h / 2;
      const frac = clamp(1 - (hy - top) / (gl.gy - top), 0, 1);
      this.flagBonus = 100 + Math.round(frac * 8) * 100;
      this.status = 'winning';
      p.pole = { phase: 'slide', t: 0 };
      p.x = gl.col * T + 6 - p.w; p.vx = 0; p.vy = 0; p.facing = 1;
      this.emit('goal', { x: gl.col * T + 8, y: p.y, bonus: this.flagBonus });
    }

    updateWinning() {
      const p = this.player, gl = this.goal, pl = p.pole;
      pl.t++;
      if (pl.phase === 'slide') {
        p.y += 1.7;
        if (p.y + p.h >= gl.gy) { p.y = gl.gy - p.h; pl.phase = 'wait'; pl.t = 0; }
      } else if (pl.phase === 'wait') {
        if (pl.t > 22) { pl.phase = 'walk'; pl.t = 0; p.x = gl.col * T + 11; p.onGround = true; }
      } else {
        p.vy = Math.min(p.vy + PHYS.gravity, PHYS.maxFall);
        if (this.moveY(p, p.vy, false) === 'land') { p.vy = 0; p.onGround = true; }
        p.runT += 1.3;
        if (this.chase && this.chase.cfg.finale) { if (pl.t > 55) { p.vx = 0; p.runT = 0; if (this.chaseFinaleDone()) this.finish(); } else { this.moveX(p, 1.3); } }
        else { this.moveX(p, 1.3); if (pl.t > 55) this.finish(); }
      }
    }

    finish() {
      const r = this.peekTally();
      this.tally = r.tally; this.finalScore = r.finalScore;
      this.status = 'cleared';
      this.emit('cleared', {});
    }

    // the tally as it would be right now (used by finish() and by the fake "course clear" panel of the double boss)
    peekTally() {
      const secs = Math.floor(this.timeLeft / 60);
      const tally = {
        coins: this.coinCount, totalCoins: this.totalCoins, coinPoints: this.coinCount * SCORE.coin,
        stomps: this.stomps, stompPoints: this.stomps * SCORE.stomp,
        seconds: secs, timeBonus: secs * SCORE.perSecond,
        lives: this.lives, lifeBonus: this.lives * SCORE.perLife,
        flagBonus: this.flagBonus || 0, bossBonus: this.bossBonus || 0,
        carried: this.carried
      };
      return { tally, finalScore: this.score + tally.timeBonus + tally.lifeBonus + tally.flagBonus };
    }
  }

  FR.World = World;
  FR.PHYS = PHYS;
  FR.SCORE = SCORE;
  FR.TILE = TILE; FR.INV = INV;
  FR.T = T;
  if (typeof module !== 'undefined' && module.exports) module.exports = World;
})(typeof window !== 'undefined' ? window : globalThis);
