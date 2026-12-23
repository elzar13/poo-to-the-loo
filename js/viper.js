/*
 * viper.js - the VIPER boss (LEVEL 11): a one-screen fight inside a snake charmer's basket. A mixin on FR.World (like dodge.js).
 * Turned on by `level.viper = {...}` (see js/levelviper.js, which explains every setting).
 *
 * How the fight goes (each ROUND repeats, getting faster as his health drops):
 *   1. He is UNDERGROUND (you can't hurt him). A patch of floor starts to rumble and puff dust - that is where he comes up.
 *   2. ACTIONS (a list per round, see `script`): he shoots up out of the dust (touching the spot hurts), hangs there for a split second - THAT is when a poop hurts him - then sinks again.
 *        'pop'   = one pop-up.      'dbl'   = TWO dust patches at once (one each side of you): he comes up at one, then right away at the other.
 *        'under' = the dust starts UNDER YOUR FEET (red "!"): move or he erupts into you.
 *        'chase' = a mound of dirt races along the floor at you (jump it!), runs past and he surfaces behind you.
 *      A poop from close range (`closeRange`) does DOUBLE damage.
 *   3. THE STRIKE: a longer rumble near you, he rises, coils up (shaking) and LEAPS at where you were standing (a bite costs a life).
 *   4. He lands in his attack pose (hood up) and SPITS VENOM at you. A venom glob can't be shot down. It costs no life,
 *      but it makes you GROGGY (slow) for a few seconds, which makes the next bite harder to dodge. A glob that hits the floor leaves a venom PUDDLE
 *      for a few seconds (touching it = groggy again), so the floor fills up as the fight goes on. He stays exposed while he spits and recovers:
 *      this is your best chance to hit him - if you dare. Then he sinks and the next round starts.
 * Dying restarts the whole fight (`restartOnDeath: false` keeps his health). A fixed pattern (no dice) picks the spots, so a run is repeatable.
 */
(function (g) {
  'use strict';
  const FR = g.FR, P = FR.World.prototype, T = 16;
  const rnd = (n) => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

  P.initViper = function (level) {
    const c = Object.assign({
      hp: 18,                              // poop hits to beat him
      floor: 256,                          // y of the floor surface (px)
      margin: 30,                          // he never comes up closer than this to a wall
      phaseAt: [0.66, 0.33],               // health fractions where phase 2 and 3 begin (faster, more venom)
      // ---- the numbers below have one value per PHASE (full health / under 2/3 / under 1/3). Frames: 60 = 1 second.
      script: [                            // what he does before each strike, round after round (the list repeats). One list per phase.
        [['pop', 'pop'], ['pop', 'chase']],
        [['pop', 'chase', 'pop'], ['dbl', 'pop'], ['under', 'pop', 'chase']],
        [['dbl', 'chase', 'under'], ['under', 'dbl', 'pop'], ['chase', 'dbl', 'chase']]
      ],
      underWarn: [72, 62, 54],             // dust under your feet before the eruption (long enough to run clear)
      chaseWarn: [40, 34, 28],             // swelling dust before the mound starts to run
      chaseSpeed: [1.5, 1.8, 2.1],         // speed of the mound (px per frame; you run at 1.75)
      chaseOver: 46,                       // how far past you it runs before he comes up
      puddleSecs: [1e6, 1e6, 1e6],         // how long a venom puddle stays (1e6 = it never dries up: the floor stays littered for the whole fight)
      warn: [64, 56, 48],                  // rumble + dust before a pop-up
      popUp: [54, 48, 42],                 // how long a pop-up hangs there (your window to hit him)
      hidden: [50, 40, 30],                // quiet time underground between two actions
      strikeWarn: [74, 64, 54],            // rumble before the strike
      coil: [28, 24, 20],                  // the coil-up (he shakes) before the leap
      windup: [36, 30, 24],                // hood flare before the first glob of venom
      globs: [1, 2, 3],                    // globs of venom per attack
      recover: [48, 38, 30],               // how long he stays exposed after the last glob
      venomSpeed: [1.9, 2.2, 2.5],         // sideways speed of a glob (px per frame)
      // ----
      popMin: 70, popMax: 150,             // a pop-up comes up this far from you (px) - close enough for a poop to reach
      lunge: 48, glob: 14,                 // frames of the leap (at least this many, more if you are far) / frames between two globs
      groggySecs: 2.5, groggyMul: 0.55,    // how long venom makes you groggy, and how fast you move then (0.55 = 55% speed)
      closeRange: 0, puddleMax: 28, puddleGroggy: 50,   // a poop thrown from within closeRange (px) does 2 damage (0 = no point-blank bonus) / max puddles on the floor / groggy frames while you touch one
      hitPts: 100, bonus: 3000, winPause: 170, restartOnDeath: true
    }, level.viper);
    this.viper = { cfg: c, hp: c.hp, maxHp: c.hp, st: 'intro', t: 0, x: 240, face: 1, pops: 0, cycle: 0, flash: 0, venom: [], splats: [], puddles: [], phase: 0, x2: 0, dual: 0, under: false, mx: 0, cdir: 1, crossed: false, ctrav: 0, shots: 0, winT: 0, lx: 0, ly: 0, fx: 0, tx: 0, ldur: 34, spot: 0, rumble: 0 };
    this.viperBegin(true);
  };

  P.viperBegin = function (first) {
    const V = this.viper;
    V.st = 'intro'; V.t = 0; V.pops = 0; V.venom = []; V.splats = []; V.puddles = []; V.flash = 0; V.spot = 0; V.dual = 0; V.under = false;
    if (V.hp > 0) V.phase = this.viperPhase();
  };

  // dying: the fight starts over (his health refills unless restartOnDeath is false)
  P.viperReset = function () {
    const V = this.viper;
    if (V.st === 'dead' || V.st === 'dying') return;
    if (V.cfg.restartOnDeath) V.hp = V.maxHp;
    this.viperBegin(false);
  };

  P.viperPhase = function () {
    const V = this.viper, f = V.hp / V.maxHp;
    return f > V.cfg.phaseAt[0] ? 0 : f > V.cfg.phaseAt[1] ? 1 : 2;
  };
  const per = (V, key) => V.cfg[key][Math.min(V.phase, V.cfg[key].length - 1)];

  // where he comes up. A pop-up is `popMin..popMax` px from you (on the side with room); the strike is a bit further so you see the leap coming
  P.viperPick = function (strike) {
    const V = this.viper, c = V.cfg, p = this.player, px = p.x + p.w / 2, k = ++V.spot;
    const d = (strike ? 95 : c.popMin) + (strike ? 40 : c.popMax - c.popMin) * rnd(k * 7.7 + V.cycle * 3.1);
    let side = rnd(k * 3.3 + 1.7) < 0.5 ? -1 : 1;
    if (px + side * d < c.margin || px + side * d > this.W - c.margin) side = -side;
    V.x = Math.max(c.margin, Math.min(this.W - c.margin, px + side * d));
    V.face = V.x > px ? -1 : 1;                                                  // he looks at you (1 = facing right)
  };

  // what comes next in the round: the next action of the script, or the strike when the list is done
  P.viperNext = function () {
    const V = this.viper, c = V.cfg, fl = c.floor, p = this.player, px = p.x + p.w / 2;
    const rounds = c.script[Math.min(V.phase, c.script.length - 1)], round = rounds[V.cycle % rounds.length];
    V.dual = 0; V.under = false;
    if (V.pops >= round.length) { this.viperPick(true); V.st = 'sWarn'; V.t = 0; this.emit('viperWarn', { x: V.x, y: fl, strike: true, kind: 'strike' }); return; }
    const act = round[V.pops], clampX = (x) => Math.max(c.margin, Math.min(this.W - c.margin, x));
    if (act === 'under') {
      V.x = clampX(px); V.face = 1; V.under = true; V.st = 'warn'; V.t = 0; this.emit('viperWarn', { x: V.x, y: fl, kind: 'under' });
    } else if (act === 'chase') {
      this.viperPick(false); V.mx = V.x; V.st = 'cWarn'; V.t = 0; this.emit('viperWarn', { x: V.x, y: fl, kind: 'chase' });
    } else if (act === 'dbl') {
      this.viperPick(false); const a = V.x; let b = clampX(2 * px - a);
      if (Math.abs(b - a) < 90) b = clampX(a + (a >= px ? -1 : 1) * 120);
      if (Math.abs(b - a) < 90) b = clampX(a + (a >= px ? 1 : -1) * 120);
      V.x2 = b; V.dual = 1; V.st = 'warn'; V.t = 0; this.emit('viperWarn', { x: V.x, y: fl, kind: 'dbl' });
    } else {
      this.viperPick(false); V.st = 'warn'; V.t = 0; this.emit('viperWarn', { x: V.x, y: fl, kind: 'pop' });
    }
  };

  // the part of him that can be seen (a box), or null while he is underground
  P.viperBox = function () {
    const V = this.viper, fl = V.cfg.floor;
    switch (V.st) {
      case 'rise': case 'up': case 'sink': case 'sRise': case 'coil': case 'sink2': {
        const h = Math.round(68 * this.viperFrac());
        return h < 8 ? null : { x: V.x - 13, y: fl - h, w: 26, h };
      }
      case 'lunge': return { x: V.lx - 26 + (V.dir || 1) * 8, y: V.ly - 14, w: 52, h: 28 };
      case 'attack': return { x: V.x - 36 + V.face * 10, y: fl - 64, w: 72, h: 64 };
      case 'dying': return { x: V.x - 36 + V.face * 10, y: fl - 64 * Math.max(0, 1 - V.t / 90), w: 72, h: 64 * Math.max(0, 1 - V.t / 90) };
      default: return null;
    }
  };
  // how far out of the ground he is (0..1)
  P.viperFrac = function () {
    const V = this.viper;
    switch (V.st) {
      case 'rise': case 'sRise': return Math.min(1, V.t / 10);
      case 'sink': return Math.max(0, 1 - V.t / 14);
      case 'sink2': return Math.max(0, 1 - V.t / 16);
      case 'up': case 'coil': case 'attack': case 'lunge': return 1;
      case 'dying': return Math.max(0, 1 - V.t / 90);
      default: return 0;
    }
  };
  // can a poop hurt him right now? (not underground, not while he is airborne or sinking away)
  P.viperVulnerable = function () {
    const V = this.viper;
    return V.st === 'up' || V.st === 'attack' || V.st === 'coil' || ((V.st === 'rise' || V.st === 'sRise') && V.t >= 3);
  };

  // called from updateShots(): true = this poop is used up
  P.viperShotHit = function (s) {
    const V = this.viper; if (V.st === 'dying' || V.st === 'dead' || V.st === 'intro') return false;
    const b = this.viperBox(); if (!b || !overlap(s, b)) return false;
    const x = s.x + 3, y = s.y + 3;
    if (!this.viperVulnerable()) { this.emit('viperBlock', { x, y }); return true; }
    const p = this.player, close = V.cfg.closeRange > 0 && Math.abs(p.x + p.w / 2 - V.x) <= V.cfg.closeRange, dmg = close ? 2 : 1;      // point blank = double damage
    V.hp = Math.max(0, V.hp - dmg); V.flash = 10; V.shots++; this.score += V.cfg.hitPts * dmg;
    this.emit('viperHit', { x, y, hp: V.hp, close });
    if (V.hp <= 0) { V.st = 'dying'; V.t = 0; V.venom = []; this.emit('viperDying', { x: V.x, y: V.cfg.floor - 40 }); }
    else if (this.viperPhase() !== V.phase) { V.phase = this.viperPhase(); this.emit('viperPhase', { x: V.x, y: V.cfg.floor - 70, phase: V.phase }); }
    return true;
  };

  P.updateViper = function () {
    const V = this.viper, c = V.cfg, p = this.player, fl = c.floor;
    V.t++; if (V.flash > 0) V.flash--;
    if (p.groggy > 0) p.groggy--;
    this.viperVenomStep();
    this.viperPuddles();
    for (let i = V.splats.length - 1; i >= 0; i--) if (++V.splats[i].t > 40) V.splats.splice(i, 1);
    const px = p.x + p.w / 2;
    if (V.st !== 'dying' && V.st !== 'dead' && V.st !== 'lunge' && V.st !== 'hidden' && V.st !== 'intro' && V.st !== 'warn' && V.st !== 'sWarn') V.face = V.x > px ? -1 : 1;   // always looks at you

    switch (V.st) {
      case 'intro': if (V.t >= 110) { V.st = 'hidden'; V.t = 0; } break;
      case 'hidden':
        if (V.t >= per(V, 'hidden')) {
          V.phase = this.viperPhase(); this.viperNext();
        }
        break;
      case 'warn': case 'sWarn': {
        const dur = V.st === 'warn' ? per(V, V.under ? 'underWarn' : 'warn') : per(V, 'strikeWarn');
        if (V.t % 14 === 1) this.emit('viperRumble', { x: V.x, y: fl, k: V.t / dur });
        if (V.t >= dur) { V.st = V.st === 'warn' ? 'rise' : 'sRise'; V.t = 0; this.emit('viperRise', { x: V.x, y: fl }); }
        break;
      }
      case 'rise': if (V.t >= 10) { V.st = 'up'; V.t = 0; } break;
      case 'up': if (V.t >= Math.round(per(V, 'popUp') * (V.dual === 1 ? 0.75 : 1))) { V.st = 'sink'; V.t = 0; this.emit('viperSink', { x: V.x, y: fl }); } break;
      case 'sink':
        if (V.t >= 14) {
          if (V.dual === 1) {                                                      // double dust: the other patch has been swelling all along - he is already coming up there
            V.dual = 2; V.x = V.x2; V.face = V.x > px ? -1 : 1; V.st = 'warn'; V.t = Math.max(0, per(V, 'warn') - 16); this.emit('viperRumble', { x: V.x, y: fl, k: 0.9 });
          } else { V.st = 'hidden'; V.t = 0; V.pops++; V.dual = 0; V.under = false; }
        }
        break;
      case 'cWarn': {
        const dur = per(V, 'chaseWarn');
        if (V.t % 12 === 1) this.emit('viperRumble', { x: V.x, y: fl, k: V.t / dur });
        if (V.t >= dur) { V.st = 'chase'; V.t = 0; V.mx = V.x; V.cdir = V.mx > px ? -1 : 1; V.crossed = false; V.ctrav = 0; this.emit('viperChase', { x: V.mx, y: fl }); }
        break;
      }
      case 'chase': {                                                              // a mound of dirt races at you (jump it!), runs on past you, and then he comes up
        const sp = per(V, 'chaseSpeed');
        if (!V.crossed) { if ((px >= V.mx ? 1 : -1) !== V.cdir) V.crossed = true; else V.mx += V.cdir * sp; }
        if (V.crossed) { V.mx += V.cdir * sp; V.ctrav += sp; }
        if (V.t % 10 === 1) this.emit('viperRumble', { x: V.mx, y: fl, k: 0.8 });
        if (V.ctrav >= c.chaseOver || V.mx <= c.margin || V.mx >= this.W - c.margin || V.t > 300) {
          V.x = Math.max(c.margin, Math.min(this.W - c.margin, V.mx)); V.face = V.x > px ? -1 : 1; V.st = 'rise'; V.t = 0; this.emit('viperRise', { x: V.x, y: fl });
        }
        break;
      }
      case 'sRise': if (V.t >= 10) { V.st = 'coil'; V.t = 0; this.emit('viperCoil', { x: V.x, y: fl - 50 }); } break;
      case 'coil':
        if (V.t >= per(V, 'coil')) {                                             // LEAP: at where you are standing right now
          V.fx = V.x; V.tx = Math.max(c.margin, Math.min(this.W - c.margin, px));
          const room = c.margin + 60;                                            // never corner you: with your back to a wall the leap falls short (so you can always run away from him)
          if (V.fx > px) V.tx = Math.max(V.tx, room); else V.tx = Math.min(V.tx, this.W - room);
          V.ldur = Math.round(Math.max(c.lunge, Math.min(c.lunge + 18, Math.abs(V.tx - V.fx) / 4.6)));
          V.st = 'lunge'; V.t = 0; V.lx = V.fx; V.ly = fl - 8; this.emit('viperLunge', { x: V.x, y: fl - 20 });
        }
        break;
      case 'lunge': {
        const u = Math.min(1, V.t / V.ldur);
        V.lx = V.fx + (V.tx - V.fx) * u; V.ly = fl - 8 - 60 * 4 * u * (1 - u); V.dir = V.tx >= V.fx ? 1 : -1;
        if (V.t >= V.ldur) { V.x = V.tx; V.face = V.x > px ? -1 : 1; V.st = 'attack'; V.t = 0; V.sp = 0; this.emit('viperLand', { x: V.x, y: fl }); }
        break;
      }
      case 'attack': {
        const w = per(V, 'windup'), n = per(V, 'globs');
        if (V.sp < n && V.t >= w + V.sp * c.glob) { this.viperSpit(V.sp); V.sp++; }
        if (V.t >= w + (n - 1) * c.glob + per(V, 'recover')) { V.st = 'sink2'; V.t = 0; this.emit('viperSink', { x: V.x, y: fl }); }
        break;
      }
      case 'sink2': if (V.t >= 16) { V.st = 'hidden'; V.t = 0; V.pops = 0; V.cycle++; } break;
      case 'dying':
        if (V.t === 1 || V.t % 12 === 0) this.emit('viperBlast', { x: V.x + (rnd(V.t) - 0.5) * 50, y: fl - 10 - rnd(V.t * 2) * 50 });
        if (V.t >= 90) { V.st = 'dead'; V.winT = 0; this.bossBonus = c.bonus; this.score += c.bonus; this.emit('viperWin', { x: V.x, y: fl - 30 }); }
        break;
      case 'dead': if (++V.winT >= c.winPause && this.status === 'playing') this.finish(); break;
      default: break;
    }

    // the racing mound is low but solid: jump it
    if (V.st === 'chase' && this.status === 'playing' && !p.dead && overlap(p, { x: V.mx - 8, y: fl - 8, w: 16, h: 8 })) this.hurt('viper');
    // touching him (any part you can see) costs a life
    const b = this.viperBox();
    if (b && V.st !== 'dying' && this.status === 'playing' && !p.dead) {
      // the hood only bites in a narrow area (poops still hit the whole body), so a standing start can just about run clear of the landing spot
      const hb = V.st === 'attack' ? { x: V.x - 18 + V.face * 6, y: b.y + 6, w: 48, h: b.h - 6 } : { x: b.x + 3, y: b.y + 3, w: b.w - 6, h: b.h - 3 };
      if (overlap(p, hb)) this.hurt('viper');
    }
  };

  // spit one glob at where you are standing now (it arcs, so keep moving or jump it)
  P.viperSpit = function (i) {
    const V = this.viper, c = V.cfg, p = this.player, g0 = 0.07;
    const sx = V.x + V.face * 50, sy = c.floor - 42;
    const tx = p.x + p.w / 2, ty = p.y + p.h * 0.6, dx = tx - sx, dy = ty - sy;
    const spd = per(V, 'venomSpeed') * (1 - 0.18 * (i % 2));
    const Tf = Math.max(22, Math.min(110, Math.abs(dx) / spd));
    V.venom.push({ x: sx - 4, y: sy - 4, w: 8, h: 8, vx: dx / Tf, vy: (dy - 0.5 * g0 * Tf * Tf) / Tf, g: g0, age: 0 });
    this.emit('viperSpit', { x: sx, y: sy });
  };
  // venom puddles: they stay for a few seconds, and standing in one keeps you groggy
  P.viperPuddles = function () {
    const V = this.viper, p = this.player, fl = V.cfg.floor;
    for (let i = V.puddles.length - 1; i >= 0; i--) {
      const q = V.puddles[i]; if (++q.t > q.life) { V.puddles.splice(i, 1); continue; }
      if (this.status === 'playing' && !p.dead && overlap(p, { x: q.x - 12, y: fl - 4, w: 24, h: 4 }) && !(p.invuln > 0 || p.shield > 0 || this.god)) {
        if (p.groggy <= 0) this.emit('puddleTouch', { x: p.x + p.w / 2, y: fl });
        p.groggy = Math.max(p.groggy, V.cfg.puddleGroggy);
      }
    }
  };
  P.viperVenomStep = function () {
    const V = this.viper, p = this.player, fl = V.cfg.floor;
    for (let i = V.venom.length - 1; i >= 0; i--) {
      const e = V.venom[i]; e.age++;
      e.vy += e.g; e.x += e.vx; e.y += e.vy;
      if (e.y + e.h >= fl || e.x < -12 || e.x > this.W + 12) {
        if (e.y + e.h >= fl) {
          V.splats.push({ x: e.x + 4, t: 0 }); this.emit('venomSplat', { x: e.x + 4, y: fl });
          if (V.st !== 'dying' && V.st !== 'dead') { { const nr = V.puddles.find((q) => Math.abs(q.x - (e.x + 4)) < 10); if (nr) nr.t = Math.min(nr.t, 8); else V.puddles.push({ x: e.x + 4, t: 0, life: Math.round(per(V, 'puddleSecs') * 60) }); } if (V.puddles.length > V.cfg.puddleMax) V.puddles.shift(); }
        }
        V.venom.splice(i, 1); continue;
      }
      if (this.status === 'playing' && !p.dead && overlap(p, { x: e.x + 1, y: e.y + 1, w: e.w - 2, h: e.h - 2 })) {
        V.venom.splice(i, 1);
        if (p.invuln > 0 || p.shield > 0 || this.god) continue;
        p.groggy = Math.round(V.cfg.groggySecs * 60);
        this.emit('venomHit', { x: e.x + 4, y: e.y + 4 });
      }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
