/*
 * cowgod.js - the COW GOD (LEVEL 13, the very last boss). A mixin on FR.World (like viper.js). Turned on by `level.cow = {...}` (see js/levelcowgod.js).
 *
 * He sits cross-legged in the BACKGROUND, six arms spread. The play area is the floor in front of him. You always have your poops.
 * Each round has two halves:
 *   1. THE ATTACKS: he lifts one arm at a time (it glows) and fires THAT hand's power at you. You can't hurt him now - just dodge.
 *        arm 0 (left top)     FIRE      a fireball lands where you stand, and leaves a patch of flames for a few seconds
 *        arm 1 (left middle)  DISC      a golden disc skims the floor to the far wall and comes BACK (jump it, twice)
 *        arm 2 (left bottom)  MACE      a red box shows on the floor, then a giant mace smashes down on it (get out of the box)
 *        arm 3 (right top)    LIGHTNING marks flash on the floor, then a bolt strikes each mark (move off them)
 *        arm 4 (right mid)    WATER     a wave rolls along the floor from his side of the room (jump it)
 *        arm 5 (right bottom) GAS       green bubbling spots, then toxic gas stands there for a few seconds
 *      The attacks of each round are DRAWN AT RANDOM (never the same two rounds in a row; the disc and the wave never come together). `randomRounds: false` brings back the fixed `script` lists.
 *   2. THE SLAM: a shadow grows on the floor (it follows you, then locks), and a FIST crashes down on it (the impact hurts).
 *      THE FIST STAYS DOWN for a few seconds: shoot it! Every poop that hits takes one hit off THAT arm. A broken arm is gone for good:
 *      it stops attacking and slamming. Break two arms and the next phase starts (faster, more attacks at once, two fists per slam).
 *   3. When all six arms are broken he sinks forward, stunned: THE HEAD is in reach. Shoot it while he rages (waves, lightning and gas).
 * A broken arm DROPS 5 POOPS where its fist was (cfg.armDrop); break all six and you get an extra life (cfg.armsLife).
 * Dying keeps the arms you already broke (`restartOnDeath: true` = the whole fight starts again). A fixed pattern (no dice) picks the spots.
 */
(function (g) {
  'use strict';
  const FR = g.FR, P = FR.World.prototype, T = 16;
  const rnd = (n) => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const NAMES = ['fire', 'disc', 'mace', 'bolt', 'water', 'gas'];
  const BASE_ANGLE = [-0.55, 0, 0.5, -0.55, 0, 0.5];                 // how each arm hangs when he is just sitting there (radians, 0 = straight out, negative = up)

  P.initCow = function (level) {
    const c = Object.assign({
      floor: 256,                                  // y of the floor surface (px)
      armHp: 16, headHp: 30,                       // poop hits to break an arm / to beat the head (the head can only be hurt while its shield is down)
      margin: 26,                                  // nothing is aimed closer than this to a wall
      followSpeed: 1.3, lockFrames: 28,            // the slam / mace shadow follows you at this speed (you run at 1.75) and LOCKS this many frames before the hit
      body: { x: 172, y: 54 },                     // top-left of the body picture
      sockets: [[25, 64], [23, 85], [32, 104], [110, 64], [112, 85], [103, 104]],   // where each arm joins the body (px inside the body picture)
      armLen: 72,                                  // shoulder -> hand
      headDrop: 125,                               // how far he sinks when only the head is left
      phaseAt: [2, 4],                             // broken arms needed for phase 2 and phase 3
      // what he does before each slam. Arm numbers 0-5 (see the list above); [a, b] = two arms at once. One list per phase, rounds repeat.
      randomRounds: true,                          // false = use the fixed lists below instead of drawing each round at random
      script: [
        [[0, 3], [4, 1], [2, 5], [3, 0]],
        [[0, 4, 2], [5, 1, 3], [3, 2, 1], [4, 5, 0]],
        [[1, [5, 2]], [[4, 0], 3, 2], [2, [3, 1], 5], [5, [0, 4], 1]]
      ],
      // ---- the numbers below have one value per PHASE (60 frames = 1 second)
      sp: [1, 0.85, 0.72],                         // wind-ups and warnings are multiplied by this (smaller = quicker)
      gap: [46, 38, 30],                           // frames between two attacks of a round
      cool: [80, 66, 54],                          // a calm moment after the last attack, before the slam
      slams: [1, 1, 2],                            // fists per slam
      slamWarn: [74, 62, 52],                      // the shadow on the floor before the fist falls (it locks 18 frames before the hit)
      stay: [190, 170, 150],                       // how long a fist stays down for you to shoot (keep it short enough that spamming cannot break an arm in ONE stay: 1 hit per 14 frames)
      balls: [1, 2, 3],                            // fireballs per fire attack
      discSpeed: [2.2, 2.5, 2.8], waveSpeed: [1.7, 2.0, 2.3],
      fxHp: 4,                                     // the DISC and the WAVE can be shot out of the air: this many poops destroy one (no reward, being safe is the reward)
      bolts: [1, 2, 3], gasClouds: [2, 3, 4], gasLife: [150, 170, 190],
      maceWarn: [58, 52, 46], boltWarn: [42, 36, 30], gasWarn: [50, 44, 38], fireWind: 34, castWind: 30,
      // ---- the head stage: he summons powers (one list per stage as his health drops), then the shield drops for a while - shoot!
      headScript: [[4, 1, 5], [3, 0, 4, 2], [5, 3, 1, 2, 0]],       // (the last stage used to fire three PAIRS at once: now five attacks one after another)
      headGap: [46, 40, 36], headCool: 70, headOpen: [210, 180, 150],
      // ----
      dropGrace: 135,                              // after an arm breaks, this many frames of quiet (no attacks) so you can pick up its poops
      armDrop: 5, armsLife: true,                  // a broken arm drops this many poops; breaking all six arms gives one extra life
      pairStagger: 16,                             // two arms that attack together: the second one starts this many frames after the first (no more everything-at-once)
      armPts: 500, hitPts: 50, bonus: 6000, winPause: 220, restartOnDeath: false
    }, level.cow);
    const arms = [0, 1, 2, 3, 4, 5].map((i) => ({ i, hp: c.armHp, flash: 0, broken: false, cast: 0, off: 0 }));
    this.cow = { cfg: c, arms, head: { hp: c.headHp, max: c.headHp }, st: 'intro', t: 0, ht: 0, round: 0, phase: 0, plan: [], pi: 0, nextAt: 0, acts: [], fx: [], sl: [], later: [], ptr: 0, dy: 0, flash: 0, shots: 0, winT: 0, sunk: false, hs: 'attack', ho: 0, open: false };
    this.cowBegin(true);
  };

  const per = (V, key) => V.cfg[key][Math.min(V.phase, V.cfg[key].length - 1)];

  P.cowBegin = function (first) {
    const V = this.cow;
    V.acts = []; V.fx = []; V.sl = []; V.later = []; V.arms.forEach((a) => { a.cast = 0; a.off = 0; a.flash = 0; });
    V.t = 0; V.ht = 0; V.pi = 0; V.plan = [];
    if (first) V.st = 'intro';
    else if (V.st !== 'dying' && V.st !== 'dead') {
      if (V.sunk) { V.st = 'head'; this.cowHeadPlan(); }
      else { V.st = 'attack'; this.cowPlan(); V.nextAt = 70; }
    }
    V.phase = this.cowPhase();
  };

  // testing: jump straight to the head stage (all six arms broken, he has already sunk). index.html?level=13&cowhead=1
  P.cowToHead = function () {
    const V = this.cow; if (!V) return;
    V.arms.forEach((a) => { a.hp = 0; a.broken = true; a.cast = 0; a.off = 0; });
    V.acts = []; V.fx = []; V.sl = []; V.later = [];
    V.sunk = true; V.dy = V.cfg.headDrop; V.st = 'head'; V.t = 0; this.cowHeadPlan();
  };

  // dying: the arms you broke stay broken (restartOnDeath: true brings them all back)
  P.cowReset = function () {
    const V = this.cow; if (V.st === 'dying' || V.st === 'dead') return;
    if (V.cfg.restartOnDeath) { V.arms.forEach((a) => { a.hp = V.cfg.armHp; a.broken = false; }); V.head.hp = V.head.max; V.sunk = false; V.dy = 0; V.st = 'intro'; }
    this.cowBegin(false);
  };

  P.cowBroken = function () { return this.cow.arms.filter((a) => a.broken).length; };
  P.cowPhase = function () { const V = this.cow, n = this.cowBroken(); return n >= V.cfg.phaseAt[1] ? 2 : n >= V.cfg.phaseAt[0] ? 1 : 0; };

  // where an arm's shoulder and hand are (world px)
  P.cowSocket = function (i) { const c = this.cow.cfg; return { x: c.body.x + c.sockets[i][0], y: c.body.y + c.sockets[i][1] + this.cow.dy }; };
  P.cowHand = function (i) {
    const V = this.cow, s = this.cowSocket(i), side = i < 3 ? -1 : 1, a = BASE_ANGLE[i] - 0.25 * V.arms[i].cast;
    return { x: s.x + side * Math.cos(a) * V.cfg.armLen, y: s.y + Math.sin(a) * V.cfg.armLen };
  };

  // RANDOM rounds: each round draws its arms by chance (nothing repeats back to back, and the disc + the wave never come as a pair: both are floor jumps).
  //   phase 1: 2 attacks | phase 2: 3 attacks | phase 3: 4 arms, two of them at once. `script` / `headScript` in the config are the old fixed lists: set `randomRounds: false` to use them again.
  const shuffle = (a) => { a = a.slice(); for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };
  const badPair = (a, b) => (a === 1 && b === 4) || (a === 4 && b === 1);
  P.cowDraw = function (pool, singles, pairs, last, noAdj) {
    let out = null;
    for (let tries = 0; tries < 10; tries++) {
      const sh = shuffle(pool), el = []; let n = 0, ok = true;
      for (let k = 0; k < singles && n < sh.length; k++) el.push(sh[n++]);
      for (let k = 0; k < pairs && n + 1 < sh.length; k++) { if (badPair(sh[n], sh[n + 1])) { ok = false; break; } el.push([sh[n], sh[n + 1]]); n += 2; }
      if (!ok) continue;
      out = shuffle(el);
      if (noAdj && out.some((e, k) => k && [].concat(e).some((a) => [].concat(out[k - 1]).some((b) => badPair(a, b))))) { out = null; continue; }      // (head stage: the floor-jump attacks - disc and wave - never come one right after the other)
      const flat = out.flat(), same = last && flat.length === last.length && flat.every((x) => last.includes(x));
      if (!same && !(last && last.length && flat[0] === last[last.length - 1])) break;
    }
    return out || shuffle(pool).slice(0, singles);
  };

  // the list of arms for this round (broken arms are skipped)
  P.cowPlan = function () {
    const V = this.cow, c = V.cfg, alive = (i) => !V.arms[i].broken;
    if (c.randomRounds === false) {
      const rounds = c.script[Math.min(V.phase, c.script.length - 1)], round = rounds[V.round % rounds.length];
      V.plan = round.map((e) => (Array.isArray(e) ? e.filter(alive) : alive(e) ? [e] : [])).filter((e) => e.length);
    } else {
      const pool = [0, 1, 2, 3, 4, 5].filter(alive), ph = Math.min(V.phase, 2), want = [[2, 0], [3, 0], [2, 1]][ph];
      const el = this.cowDraw(pool, want[0], want[1], V.lastRound);
      V.lastRound = el.flat(); V.plan = el.map((e) => (Array.isArray(e) ? e : [e]));
    }
    V.pi = 0;
  };

  // ------------------------------------------------------------------------------------------------------------------ the update
  P.updateCow = function () {
    const V = this.cow, c = V.cfg, p = this.player, fl = c.floor, px = p.x + p.w / 2;
    V.t++; if (V.flash > 0) V.flash--;
    V.arms.forEach((a) => { if (a.flash > 0) a.flash--; });
    // an arm that is winding up
    for (let i = V.acts.length - 1; i >= 0; i--) {
      const a = V.acts[i], arm = V.arms[a.arm]; a.t++; arm.cast = Math.min(1, a.t / a.wind);
      if (a.t % 10 === 1) this.emit('cowCharge', { x: this.cowHand(a.arm).x, y: this.cowHand(a.arm).y, arm: a.arm, k: a.t / a.wind });
      if (a.t >= a.wind) { V.acts.splice(i, 1); this.cowLaunch(a.arm); arm.off = 18; }
    }
    V.arms.forEach((a) => { if (!V.acts.some((q) => q.arm === a.i)) { if (a.off > 0) { a.off--; a.cast = Math.max(0, a.off / 18); } else a.cast = 0; } });
    for (let i = V.later.length - 1; i >= 0; i--) { const l = V.later[i]; if (--l.d <= 0) { V.later.splice(i, 1); if (!V.arms[l.arm].broken) this.cowCast(l.arm); } }
    this.cowEffects();

    switch (V.st) {
      case 'intro': if (V.t === 2) this.emit('cowIntro', { x: 240, y: 100 }); if (V.t >= 130) { V.st = 'attack'; V.t = 0; this.cowPlan(); V.nextAt = 50; } break;
      case 'attack': {
        if (V.pi < V.plan.length) {
          if (V.t >= V.nextAt) { this.cowCastGroup(V.plan[V.pi]); V.pi++; V.nextAt = V.t + per(V, 'gap'); }
        } else if (V.t >= V.nextAt + per(V, 'cool') - per(V, 'gap') && (!V.fx.some((e) => e.k === 'flame' || (e.k === 'gas' && e.st !== 'fade')) || V.t >= V.nextAt + 330)) this.cowStartSlam();    // the fist waits until the flames and gas are gone (so it never drops on you in a pocket you can't leave)
        break;
      }
      case 'slam': this.cowSlams(px); break;
      case 'sink': {
        V.dy = Math.min(c.headDrop, V.dy + 1.4); if (V.t % 8 === 1) this.emit('cowRumble', { x: 240 + (rnd(V.t) - 0.5) * 120, y: fl });
        if (V.dy >= c.headDrop) { V.st = 'head'; V.t = 0; V.sunk = true; this.cowHeadPlan(); this.emit('cowHeadStart', { x: 240, y: fl - 30 }); }
        break;
      }
      case 'head': this.cowHeadStage(); break;
      case 'dying':
        if (V.t === 1 || V.t % 9 === 0) this.emit('cowBlast', { x: 240 + (rnd(V.t * 3.1) - 0.5) * 110, y: c.body.y + V.dy + 20 + rnd(V.t * 1.7) * 110 });
        if (V.t >= 120) { V.st = 'dead'; V.winT = 0; V.fx = []; this.bossBonus = c.bonus; this.score += c.bonus; this.emit('cowWin', { x: 240, y: fl - 80 }); }
        break;
      case 'dead': if (++V.winT >= c.winPause && this.status === 'playing') this.finish(); break;
      default: break;
    }
    // anything dangerous touching you
    if (this.status === 'playing' && !p.dead && V.st !== 'dying' && V.st !== 'dead') {
      for (const hz of this.cowHazards()) if (overlap(p, hz)) { this.hurt('cow'); break; }
    }
  };

  // arms that attack together start a few frames apart, so the two attacks never land on the very same frame
  P.cowCastGroup = function (arms) { const V = this.cow; arms.forEach((i, k) => { if (k === 0) this.cowCast(i); else V.later.push({ arm: i, d: k * (V.cfg.pairStagger || 0) }); }); };
  P.cowCast = function (i) {
    const V = this.cow, c = V.cfg, sp = per(V, 'sp'), wind = Math.round((i === 0 ? c.fireWind : c.castWind) * sp);
    V.acts.push({ arm: i, t: 0, wind });
    this.emit('cowRaise', { x: this.cowHand(i).x, y: this.cowHand(i).y, arm: i });
  };

  // an arm's power goes off
  P.cowLaunch = function (i) {
    const V = this.cow, c = V.cfg, p = this.player, fl = c.floor, px = p.x + p.w / 2, h = this.cowHand(i), side = i < 3 ? -1 : 1, sp = per(V, 'sp');
    const clampX = (x) => Math.max(c.margin, Math.min(this.W - c.margin, x));
    switch (NAMES[i]) {
      case 'fire': {
        const n = per(V, 'balls');
        for (let k = 0; k < n; k++) {
          const tx = clampX(px + p.vx * 14 + (k === 0 ? 0 : (k === 1 ? 1 : -1) * 58)), dx = tx - h.x, Tf = Math.max(46, Math.min(120, Math.abs(dx) / 2.0 + 30)), g0 = 0.06, dy = fl - 6 - h.y;
          V.fx.push({ k: 'fireball', delay: k * 13, x: h.x - 5, y: h.y - 5, w: 10, h: 10, vx: dx / Tf, vy: (dy - 0.5 * g0 * Tf * Tf) / Tf, g: g0, t: 0, from: i });
        }
        this.emit('cowFire', { x: h.x, y: h.y }); break;
      }
      case 'disc': V.fx.push({ k: 'disc', x: h.x, y: h.y, w: 12, h: 12, dir: -side, st: 'dive', t: 0, home: h.x, y0: h.y, speed: per(V, 'discSpeed'), from: i, hp: c.fxHp, flash: 0 }); this.emit('cowDisc', { x: h.x, y: h.y }); break;
      case 'mace': V.fx.push({ k: 'mace', x: clampX(px), st: 'warn', t: 0, warn: Math.round(per(V, 'maceWarn')), from: i }); this.emit('cowMaceWarn', { x: px, y: fl }); break;
      case 'bolt': {
        const n = per(V, 'bolts'), offs = [0, -66, 66], warn = Math.round(per(V, 'boltWarn'));
        for (let k = 0; k < n; k++) V.fx.push({ k: 'bolt', x: clampX(px + p.vx * 10 + offs[k]), st: 'warn', t: 0, warn: warn + k * 6, from: i });
        this.emit('cowBoltWarn', { x: px, y: fl }); break;
      }
      case 'water': {
        const n = per(V, 'waveSpeed'); V.fx.push({ k: 'wave', x: side < 0 ? -12 : this.W + 12, dir: -side, speed: n, h: 20, from: i, t: 0, hp: c.fxHp, flash: 0 });
        if (V.phase >= 2) V.fx.push({ k: 'wave', delay: 70, x: side < 0 ? this.W + 12 : -12, dir: side, speed: n, h: 20, from: i, t: 0, hp: c.fxHp, flash: 0 });
        this.emit('cowWave', { x: h.x, y: h.y }); break;
      }
      case 'gas': {
        const n = per(V, 'gasClouds'), dir = px < 240 ? -1 : 1, xs = [];                // a row of clouds running towards the NEARER wall: the way to the middle of the room is always open
        for (let k = 0; k < n; k++) { const x = clampX(px + p.vx * 12 + dir * k * 88); if (!xs.some((q) => Math.abs(q - x) < 36)) xs.push(x); }
        xs.forEach((x, k) => V.fx.push({ k: 'gas', x, st: 'warn', t: 0, warn: Math.round(per(V, 'gasWarn')) + k * 8, life: per(V, 'gasLife'), h: 0, from: i }));
        this.emit('cowGasWarn', { x: px, y: fl }); break;
      }
      default: break;
    }
  };

  // ------------------------------------------------------------------------------------------------------------------ the attacks in flight
  P.cowEffects = function () {
    const V = this.cow, c = V.cfg, fl = c.floor, p = this.player, px = p.x + p.w / 2;
    for (let i = V.fx.length - 1; i >= 0; i--) {
      const e = V.fx[i];
      if (e.delay > 0) { e.delay--; continue; }
      e.t++; if (e.flash > 0) e.flash--;
      switch (e.k) {
        case 'fireball':
          e.vy += e.g; e.x += e.vx; e.y += e.vy;
          if (e.y + e.h >= fl - 1) { V.fx.splice(i, 1, { k: 'flame', x: e.x + 5, t: 0, life: 170 }); this.emit('cowBurst', { x: e.x + 5, y: fl }); }
          else if (e.x < -20 || e.x > this.W + 20) V.fx.splice(i, 1);
          break;
        case 'flame': if (e.t >= e.life) V.fx.splice(i, 1); break;
        case 'disc': {
          if (e.st === 'dive') { const u = Math.min(1, e.t / 26); e.y = e.y0 + (fl - 9 - 6 - e.y0) * (u * u * (3 - 2 * u)); e.x += e.dir * e.speed * 0.35; if (u >= 1) { e.st = 'out'; e.t = 0; } }
          else if (e.st === 'out') { e.x += e.dir * e.speed; if ((e.dir > 0 && e.x > this.W - 14) || (e.dir < 0 && e.x < 14)) { e.st = 'turn'; e.t = 0; this.emit('cowDiscTurn', { x: e.x, y: e.y }); } }
          else if (e.st === 'turn') { if (e.t >= 26) { e.st = 'back'; e.dir = -e.dir; } }                     // it hangs at the far wall for a moment (so the two passes are never on top of each other)
          else { e.x += e.dir * e.speed; if (e.x < -30 || e.x > this.W + 30) V.fx.splice(i, 1); }
          break;
        }
        case 'mace': {
          if (e.st === 'warn') { if (e.t < e.warn - c.lockFrames) { const d = Math.max(c.margin, Math.min(this.W - c.margin, px)) - e.x; e.x += Math.max(-c.followSpeed, Math.min(c.followSpeed, d)); } if (e.t % 12 === 1) this.emit('cowRumble', { x: e.x, y: fl }); if (e.t >= e.warn) { e.st = 'fall'; e.t = 0; } }
          else if (e.st === 'fall') { if (e.t >= 7) { e.st = 'hit'; e.t = 0; this.emit('cowSmash', { x: e.x, y: fl }); } }
          else if (e.st === 'hit') { if (e.t >= 10) { e.st = 'rest'; e.t = 0; } }
          else if (e.t >= 34) V.fx.splice(i, 1);
          break;
        }
        case 'bolt': {
          if (e.st === 'warn') { if (e.t % 10 === 1) this.emit('cowTick', { x: e.x, y: fl }); if (e.t >= e.warn) { e.st = 'hit'; e.t = 0; this.emit('cowZap', { x: e.x, y: fl }); } }
          else if (e.st === 'hit') { if (e.t >= 10) { e.st = 'fade'; e.t = 0; } }
          else if (e.t >= 16) V.fx.splice(i, 1);
          break;
        }
        case 'wave': e.x += e.dir * e.speed; if (e.x < -30 || e.x > this.W + 30) V.fx.splice(i, 1); break;
        case 'gas': {
          if (e.st === 'warn') { if (e.t % 12 === 1) this.emit('cowTick', { x: e.x, y: fl }); if (e.t >= e.warn) { e.st = 'live'; e.t = 0; this.emit('cowGas', { x: e.x, y: fl }); } }
          else if (e.st === 'live') { e.h = Math.min(48, e.h + 3); if (e.t >= e.life) { e.st = 'fade'; e.t = 0; } }
          else { e.h -= 2; if (e.h <= 0) V.fx.splice(i, 1); }
          break;
        }
        default: V.fx.splice(i, 1);
      }
    }
  };

  // every box that hurts right now
  // how far down the fist is (y of its bottom edge): the same number the drawing uses
  P.cowFistBottom = function (s) { const fl = this.cow.cfg.floor, yf = s.st === 'fall' ? s.y * s.y : s.y; return fl - (1 - yf) * 150; };
  P.cowHazards = function () {
    const V = this.cow, fl = V.cfg.floor, out = [];
    for (const e of V.fx) {
      if (e.delay > 0) continue;
      switch (e.k) {
        case 'fireball': out.push({ x: e.x + 1, y: e.y + 1, w: e.w - 2, h: e.h - 2, kind: 'fireball' }); break;
        case 'flame': if (e.t > 8) out.push({ x: e.x - 8, y: fl - 12, w: 16, h: 12, kind: 'flame' }); break;
        case 'disc': out.push({ x: e.x - 8, y: e.y - 8, w: 16, h: 16, kind: 'disc' }); break;
        case 'mace': if (e.st === 'hit') out.push({ x: e.x - 26, y: fl - 56, w: 52, h: 56, kind: 'mace' }); break;
        case 'bolt': if (e.st === 'hit') out.push({ x: e.x - 7, y: 0, w: 14, h: fl, kind: 'bolt' }); break;
        case 'wave': out.push({ x: e.x - 12, y: fl - e.h, w: 24, h: e.h, kind: 'wave' }); break;
        case 'gas': if ((e.st === 'live' || e.st === 'fade') && e.h >= 6) out.push({ x: e.x - 9, y: fl - e.h, w: 18, h: e.h, kind: 'gas' }); break;
        default: break;
      }
    }
    for (const s of V.sl) if (s.st === 'fall' || s.st === 'impact') { const b = this.cowFistBottom(s); out.push({ x: s.x - 13, y: b - 64, w: 26, h: 64, kind: 'fist' }); }       // the box is the fist you SEE: it hurts only where the fist is
    return out;
  };
  // where the danger WILL be soon (a warning on the floor): for tests and bots, the game draws these as marks
  P.cowWarnings = function () {
    const V = this.cow, fl = V.cfg.floor, out = [];
    for (const e of V.fx) {
      if (e.delay > 0) continue;
      if (e.k === 'mace' && e.st === 'warn') out.push({ x: e.x - 26, y: fl - 56, w: 52, h: 56, kind: 'mace', left: e.warn - e.t });
      else if (e.k === 'bolt' && e.st === 'warn') out.push({ x: e.x - 7, y: 0, w: 14, h: fl, kind: 'bolt', left: e.warn - e.t });
      else if (e.k === 'gas' && e.st === 'warn') out.push({ x: e.x - 9, y: fl - 48, w: 18, h: 48, kind: 'gas', left: e.warn - e.t });
    }
    for (const s of V.sl) if (s.st === 'warn') out.push({ x: s.x - 13, y: fl - 64, w: 26, h: 64, kind: 'fist', left: s.W - s.t });
    return out;
  };

  // ------------------------------------------------------------------------------------------------------------------ the slam
  P.cowStartSlam = function () {
    const V = this.cow, c = V.cfg, n = Math.min(per(V, 'slams'), V.arms.filter((a) => !a.broken).length), picks = [];
    const alive = V.arms.filter((a) => !a.broken);
    if (!alive.length) { this.cowGoHead(); return; }
    const pickFrom = (list) => { const fresh = list.filter((x) => !(V.lastSlam || []).includes(x.i)); const src = fresh.length ? fresh : list; return src[Math.floor(Math.random() * src.length)]; };     // completely random, but never the arm that just slammed (it would look like a bug)
    const first = pickFrom(alive); picks.push(first);
    if (n > 1) { const second = pickFrom(alive.filter((x) => x !== first)); if (second) picks.push(second); }
    V.lastSlam = picks.map((x) => x.i);
    const px0 = this.player.x + this.player.w / 2;
    V.sl = picks.map((a, k) => ({ arm: a.i, k, x: this.cowSlamTarget(k, px0), st: 'warn', t: 0, W: per(V, 'slamWarn') + k * 12, y: 0, S: per(V, 'stay') }));
    V.st = 'slam'; V.t = 0;
    this.emit('cowSlamWarn', { x: 240, y: c.floor });
  };

  P.cowSlams = function (px) {
    const V = this.cow, c = V.cfg, fl = c.floor;
    for (let i = V.sl.length - 1; i >= 0; i--) {
      const s = V.sl[i], arm = V.arms[s.arm]; s.t++;
      switch (s.st) {
        case 'warn': {
          if (s.t < s.W - c.lockFrames) { const d = this.cowSlamTarget(s.k, px) - s.x; s.x += Math.max(-c.followSpeed, Math.min(c.followSpeed, d)); }     // the shadow follows you, a bit slower than you run, then LOCKS
          if (V.sl.length > 1 && s.k === 1 && Math.abs(s.x - V.sl[0].x) < 80) s.x = Math.max(34, Math.min(this.W - 34, V.sl[0].x + (V.sl[0].x < 240 ? 1 : -1) * 110));
          if (s.t % 14 === 1) this.emit('cowRumble', { x: s.x, y: fl });
          if (s.t >= s.W) { s.st = 'fall'; s.t = 0; }
          break;
        }
        case 'fall': s.y = Math.min(1, s.t / 6); if (s.t >= 6) { s.st = 'impact'; s.t = 0; s.y = 1; this.emit('cowSlam', { x: s.x, y: fl, arm: s.arm }); } break;
        case 'impact': if (s.t >= 8) { s.st = 'stay'; s.t = 0; } break;
        case 'stay': if (s.t >= s.S || arm.broken) { s.st = 'rise'; s.t = 0; } break;
        case 'rise': s.y = Math.max(0, 1 - s.t / 16); if (s.t >= 16) V.sl.splice(i, 1); break;
        default: break;
      }
    }
    if (!V.sl.length) {
      V.round++; V.phase = this.cowPhase();
      if (V.arms.every((a) => a.broken)) { this.cowGoHead(); return; }
      V.st = 'attack'; V.t = 0; this.cowPlan(); V.nextAt = 56 + (V.grace || 0); V.grace = 0;
    }
  };

  // a broken arm drops poops around the fist (reachable from the floor or with a jump), and they count in the level's poop total
  P.cowDropPoops = function (x) {
    const V = this.cow, n = V.cfg.armDrop || 0, fl = V.cfg.floor, base = 900 + this.coins.length;
    for (let k = 0; k < n; k++) {
      const cx = Math.max(30, Math.min(this.W - 30, x + (k - (n - 1) / 2) * 12)), cy = fl - 12;                // a tight little pile right under the fist
      this.coins.push({ x: Math.round(cx - 8), y: cy - 8, got: false, i: base + k, drop: true });
    }
    V.grace = V.cfg.dropGrace || 0;                                              // a calm moment to collect them
    this.totalCoins += n; this.emit('cowDrop', { x, y: fl - 30, n });
  };
  // all six arms gone = a reward
  P.cowArmsLife = function (x) {
    if (!this.insane && this.lives < this.lifeCap) { this.lives++; this.maxLives = Math.max(this.maxLives, this.lives); this.extraLives++; this.emit('extraLife', { x: this.player.x + 5, y: this.player.y }); }
    else { this.score += 2000; this.emit('cowDrop', { x, y: V_FL(this) - 60, n: 0, points: 2000 }); }
  };
  const V_FL = (w) => w.cow.cfg.floor;

  P.cowSlamTarget = function (k, px) { return Math.max(34, Math.min(this.W - 34, k === 0 ? px : px + (px < 240 ? 1 : -1) * 118)); };

  P.cowGoHead = function () { const V = this.cow; V.st = 'sink'; V.t = 0; V.sl = []; V.acts = []; V.later = []; this.emit('cowSink', { x: 240, y: V.cfg.floor }); };

  // the last stage: the head is low enough to shoot, but a golden shield covers it while he summons his powers. When the set is over the shield drops for a while.
  P.cowHeadStage = function () {
    const V = this.cow, c = V.cfg, fl = c.floor, st = this.cowHeadStageNo();
    V.phase = st;                                                                // the powers get stronger as his health drops
    if (V.hs === 'open') { V.open = true; if (--V.ho <= 0) { V.hs = 'attack'; V.open = false; this.cowHeadPlan(); this.emit('cowHeadShut', { x: 240, y: fl - 40 }); } return; }
    V.open = false; V.ht++;
    if (V.pi < V.plan.length) { if (V.ht >= V.nextAt) { this.cowCastGroup(V.plan[V.pi]); V.pi++; V.nextAt = V.ht + c.headGap[st]; } }
    else if (V.ht >= V.nextAt + c.headCool - c.headGap[st] && (!V.fx.some((e) => e.k === 'flame' || (e.k === 'gas' && e.st !== 'fade')) || V.ht >= V.nextAt + 330)) {
      V.hs = 'open'; V.ho = c.headOpen[st]; V.open = true; this.emit('cowHeadOpen', { x: 240, y: fl - 40 });
    }
  };
  P.cowHeadStageNo = function () { const f = this.cow.head.hp / this.cow.head.max; return f > 0.66 ? 0 : f > 0.33 ? 1 : 2; };
  P.cowHeadPlan = function () { const V = this.cow, st = this.cowHeadStageNo(); V.hs = 'attack'; V.open = false; V.ht = 0; V.pi = 0; V.nextAt = 50; V.phase = st; V.plan = (V.cfg.randomRounds === false ? V.cfg.headScript[st] : this.cowDraw([0, 1, 2, 3, 4, 5], [3, 4, 5][Math.min(st, 2)], 0, V.lastHead, true)).map((e) => (Array.isArray(e) ? e : [e])); V.lastHead = V.plan.flat(); };
  P.cowHeadBox = function () { const V = this.cow, b = V.cfg.body; return { x: b.x + 67 - 18, y: b.y + V.dy + 34, w: 36, h: Math.min(46, V.cfg.floor - (b.y + V.dy + 34)) }; };

  // ------------------------------------------------------------------------------------------------------------------ being hit
  // called from updateShots(): true = this poop is used up
  P.cowShotHit = function (s) {
    const V = this.cow, fl = V.cfg.floor; if (V.st === 'dying' || V.st === 'dead' || V.st === 'intro') return false;
    const x = s.x + 3, y = s.y + 3;
    for (let i = V.fx.length - 1; i >= 0; i--) {                                              // a chasing DISC or WAVE: four poops destroy it
      const e = V.fx[i]; if ((e.k !== 'disc' && e.k !== 'wave') || e.delay > 0) continue;
      const bx = e.k === 'disc' ? { x: e.x - 10, y: e.y - 10, w: 20, h: 20 } : { x: e.x - 14, y: fl - e.h - 8, w: 28, h: e.h + 10 };
      if (!overlap(s, bx)) continue;
      e.hp = (e.hp == null ? V.cfg.fxHp : e.hp) - 1; e.flash = 8;
      if (e.hp <= 0) { V.fx.splice(i, 1); this.emit('cowFxDie', { x: e.x, y: e.k === 'disc' ? e.y : fl - 10, kind: e.k }); }
      else this.emit('cowFxHit', { x: e.x, y: e.k === 'disc' ? e.y : fl - 10, hp: e.hp, kind: e.k });
      return true;
    }
    if (V.st === 'head') {
      const b = this.cowHeadBox(); if (b.h <= 0 || !overlap(s, b)) return false;
      if (!V.open) { this.emit('cowShield', { x, y }); return true; }                              // the shield is up: the poop bounces off
      V.head.hp--; V.flash = 10; this.score += V.cfg.hitPts; this.emit('cowHeadHit', { x, y, hp: V.head.hp });
      if (V.head.hp <= 0) { V.st = 'dying'; V.t = 0; V.fx = []; this.emit('cowDying', { x: 240, y: fl - 60 }); }
      return true;
    }
    for (const sl of V.sl) {
      if (sl.st === 'warn') continue;
      if (!overlap(s, { x: sl.x - 14, y: fl - 62, w: 28, h: 62 })) continue;
      if (sl.st !== 'stay') { this.emit('cowBlock', { x, y }); return true; }                   // while it is crashing down or lifting off: bounces off
      const arm = V.arms[sl.arm]; arm.hp = Math.max(0, arm.hp - 1); arm.flash = 8; V.shots++; this.score += V.cfg.hitPts;
      this.emit('cowHit', { x, y, arm: sl.arm, hp: arm.hp });
      if (arm.hp <= 0) {
        arm.broken = true; this.score += V.cfg.armPts; sl.st = 'rise'; sl.t = 0; V.acts = V.acts.filter((q) => q.arm !== arm.i);
        this.emit('cowArmBreak', { x: sl.x, y: fl - 30, arm: arm.i, left: V.arms.filter((a) => !a.broken).length });
        this.cowDropPoops(sl.x);
        if (V.cfg.armsLife && V.arms.every((a) => a.broken)) this.cowArmsLife(sl.x);
        const ph = this.cowPhase(); if (ph !== V.phase) { V.phase = ph; this.emit('cowPhase', { x: 240, y: 110, phase: ph }); }
      }
      return true;
    }
    return false;
  };
})(typeof window !== 'undefined' ? window : globalThis);
