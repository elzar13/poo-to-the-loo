/*
 * dodge.js - the TIRE DODGE level (LEVEL 9): a survival level. A mixin on FR.World (like chase.js and sky.js).
 * Turned on by `level.dodge = {...}` (see js/leveltires.js, which has every setting explained).
 *   - Three tire-launching machines sit on a hill on the right and fire tires at you. You stay on the flat ground on the left and dodge.
 *     You can't shoot or stomp: run, jump, crouch. ANY touch of a tire costs a life.
 *   - Every few seconds the machine whose turn it is starts to SMOKE, then catches FIRE (it stops firing), then breaks down for good.
 *     The machines that are left shoot faster. When the last one breaks down you win.
 *   - Dying restarts the CURRENT stage (machines already broken stay broken). `restartStage: false` = the whole level starts over.
 *   - Tires are plain physics (gravity, bounce, roll): they roll off the decks, bounce down the stairs and across the ground.
 *     A fixed pattern (no dice) decides each shot, so a run is always the same; launches are never closer together than `minGap` frames.
 */
(function (g) {
  'use strict';
  const FR = g.FR, P = FR.World.prototype, T = 16, TILE = FR.TILE;
  const BOX = 16, RAD = 7.5, GRAV = 0.33, MAXV = 9;
  const rnd = (n) => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };    // the same "random" numbers every run

  P.initDodge = function (level) {
    const c = Object.assign({
      limit: 248,                         // the right edge (px) of the part of the floor you may stand on
      stageSecs: [24, 24, 22],            // how long each stage lasts (a machine breaks down at the end of each)
      breakOrder: [1, 0, 2],              // which machine breaks down first, second, third (0 = the first in `launchers`)
      period: [230, 135, 75],             // frames between one machine's shots, in each stage (fewer machines left = shorter)
      speedMul: [0.64, 0.76, 0.86],         // how fast the tires move in each stage (1 = the original speed)
      pathMul: [1, 1.2, 1.42],              // the SHAPE of the flight in each stage (how far a tire travels per bounce): the original numbers. The tire then flies that same path at speedMul (slow motion)
      smokeSecs: 3.5, fireSecs: 1.8,      // a doomed machine smokes this long, then burns (no shooting) this long, then breaks
      windup: 26, minGap: 40,             // frames the tire shows on the machine before it fires / least frames between two launches (any machines)
      runMul: 1.45, accelMul: 2,         // you are quicker on your feet here: top speed x1.45, speeding up / braking x2 (the other levels are unchanged)
      aimLob: [0.3, 0.45, 0.7],           // chance (per stage) that a LOB is aimed at where you stand when it is launched (so standing still in a safe spot does not work)
      backspin: [0, 0.3, 0.5],            // chance (per stage) that a tire (not an aimed one) has BACKSPIN: when it first hits the flat ground it bounces back toward the hill, then comes round again
      checkpointSecs: 12,                 // a checkpoint every this many seconds inside a stage (dying puts you back at the last one; 0 = only the start of each stage)
      restartStage: true, dodgePts: 10, breakPts: 300, bonus: 2000, winPause: 160
    }, level.dodge);
    const ms = c.launchers.map((l, i) => ({ i, x: l.x, y: l.y, kind: l.kind, skin: l.skin == null ? i : l.skin, st: 'up', t: 0, cd: 0, wind: 0, shots: 0 }));
    this.dodge = { cfg: c, m: ms, tires: [], stage: 0, st: 0, t: 0, nextFree: 0, phase: 'play', winT: 0, passed: 0, bounceT: 0 };
    this.dodgeStage(true);
  };

  // a new stage: the stage clock starts and the machines that are left get staggered first shots
  P.dodgeStage = function (first) {
    const D = this.dodge, c = D.cfg, alive = D.m.filter((m) => m.st !== 'dead'), per = c.period[Math.min(D.stage, c.period.length - 1)];
    D.st = 0; D.cp = 0; D.nextFree = D.t + 30;
    alive.forEach((m, k) => { m.st = 'up'; m.t = 0; m.wind = 0; m.cd = Math.round((first ? 80 : 45) + per * k / Math.max(1, alive.length) * 0.9); });
  };

  // dying: the tires vanish and the current stage starts again
  P.dodgeReset = function () {
    const D = this.dodge, c = D.cfg;
    D.tires = [];
    if (!c.restartStage || this.hard) { D.stage = 0; D.phase = 'play'; D.m.forEach((m) => { m.st = 'up'; m.shots = 0; }); }
    const keep = this.hard ? 0 : D.cp; this.dodgeStage(false); D.st = keep; D.cp = keep;                       // back at the last checkpoint of this stage
  };

  // seconds left until the last machine breaks down (for the clock on the screen)
  P.dodgeLeft = function () {
    const D = this.dodge, c = D.cfg; if (D.phase === 'won') return 0;
    let f = Math.round(c.stageSecs[D.stage] * 60) - D.st;
    for (let k = D.stage + 1; k < c.stageSecs.length; k++) f += Math.round(c.stageSecs[k] * 60);
    return Math.max(0, f) / 60;
  };

  P.updateDodge = function () {
    const D = this.dodge, c = D.cfg, p = this.player;
    D.t++;
    const lim = c.limit - p.w;                                             // the fence: you can't walk onto the hill
    if (p.x > lim) { p.x = lim; if (p.vx > 0) p.vx = 0; }
    this.dodgeTires();
    if (D.phase === 'won') { if (++D.winT >= c.winPause && this.status === 'playing') this.finish(); return; }
    if (this.status !== 'playing') return;
    D.st++;
    const cpF = Math.round((c.checkpointSecs || 0) * 60);
    if (cpF > 0 && !this.hard && D.st % cpF === 0 && D.st < Math.round(c.stageSecs[D.stage] * 60) - Math.round(c.smokeSecs * 60)) { D.cp = D.st; this.emit('dodgeCheckpoint', { x: p.x + p.w / 2, y: p.y - 6 }); }
    const dur = Math.round(c.stageSecs[D.stage] * 60), doomed = D.m[c.breakOrder[D.stage]];
    if (doomed.st === 'up' && D.st >= dur - c.smokeSecs * 60) { doomed.st = 'smoke'; doomed.t = 0; this.emit('machineSmoke', { x: doomed.x + 28, y: doomed.y - 20, i: doomed.i }); }
    if (doomed.st === 'smoke' && D.st >= dur - c.fireSecs * 60) { doomed.st = 'fire'; doomed.t = 0; doomed.wind = 0; this.emit('machineFire', { x: doomed.x + 28, y: doomed.y - 20, i: doomed.i }); }
    for (const m of D.m) { m.t++; this.dodgeMachine(m); }
    if (D.st >= dur) {                                                      // BOOM: it breaks down for good, the others speed up
      doomed.st = 'dead'; doomed.t = 0; doomed.wind = 0; this.score += c.breakPts;
      this.emit('machineBoom', { x: doomed.x + 28, y: doomed.y - 20, i: doomed.i, left: D.m.filter((m) => m.st !== 'dead').length });
      D.stage++;
      if (D.stage >= c.stageSecs.length || !D.m.some((m) => m.st !== 'dead')) {
        D.phase = 'won'; D.winT = 0; D.tires = []; this.bossBonus = c.bonus; this.score += c.bonus;
        this.emit('dodgeWin', { x: p.x + p.w / 2, y: p.y });
      } else this.dodgeStage(false);
    }
  };

  P.dodgeMachine = function (m) {
    const D = this.dodge, c = D.cfg;
    if (m.st === 'dead' || m.st === 'fire') { m.wind = 0; return; }           // a burning machine can't shoot
    if (m.wind > 0) {
      if (--m.wind === 0) {
        this.dodgeShoot(m);
        const per = c.period[Math.min(D.stage, c.period.length - 1)] * (m.st === 'smoke' ? 1.3 : 1);
        m.cd = Math.round(per * (0.92 + 0.16 * rnd(m.i * 31 + m.shots * 7)));
      }
      return;
    }
    if (m.cd > 0 && --m.cd > 0) return;
    if (D.t + c.windup >= D.nextFree) {                                         // start winding up, if the spacing between launches allows it
      m.wind = c.windup; D.nextFree = D.t + c.windup + c.minGap;
      this.emit('tireWind', { x: m.x + 10, y: m.y - 13, i: m.i });
    }
  };

  // one shot: what it does is decided by the machine's kind and a fixed pattern
  //   'roll' = rolls straight off its deck (sometimes hops) | 'hop' = bounces off the deck at an angle | 'lob' = a big arc that lands in the middle of the ground
  P.dodgeShoot = function (m) {
    const D = this.dodge, c = D.cfg, s = D.stage, k = m.shots++, pm = c.pathMul[Math.min(s, c.pathMul.length - 1)], sp = c.speedMul[Math.min(s, c.speedMul.length - 1)];
    const r1 = rnd(m.i * 101 + k * 7.3 + s * 3.1), r2 = rnd(m.i * 57 + k * 13.7 + s * 9.9);
    let kind = m.kind, vx, vy = 0;
    if (m.kind === 'roll') { if (r1 < 0.28) { kind = 'hop'; vx = 2.6; vy = -2.4; } else { vx = 2.1 + 0.5 * r2; } }
    else if (m.kind === 'hop') { if (k % 4 === 3) { kind = 'roll'; vx = 3.5; } else { vx = 2.5 + 0.6 * r2; vy = -(3 + 1.4 * r1); } }
    else { vx = 3.3 + 0.9 * r2; vy = -(3.6 + 1.0 * r1); }
    const t = { x: m.x + 10 - BOX / 2, y: m.y - 40 + 27 - BOX / 2, vx: -vx * pm, vy, ts: sp / pm, kind, bn: (c.bounce || { roll: 0.42, hop: 0.58, lob: 0.66 })[kind] || 0.5, rot: 0, air: true, from: m.i };
    const r3 = rnd(m.i * 17 + k * 5.9 + s * 2.3), r4 = rnd(m.i * 29 + k * 3.3 + s * 8.7), pick = (a) => a[Math.min(s, a.length - 1)] || 0;
    if (kind === 'lob' && this.status === 'playing' && r3 < pick(c.aimLob || [])) {        // an AIMED lob: choose the launch speed that makes it come down on the player
      const p = this.player, want = p.x + p.w / 2 + (p.vx || 0) * 14; let best = 1e9;
      for (let v = 1.8; v <= 8; v += 0.05) {
        const q = { x: t.x, y: t.y, vx: -v * pm, vy };
        const L = this.dodgeLand(q); if (!L) continue;
        const d = Math.abs(L.x - want); if (d < best) { best = d; t.vx = q.vx; }
      }
      t.aimed = true;
    } else if (r4 < pick(c.backspin || [])) t.back = true;                                // backspin: turned round by the first bounce on the flat ground
    D.tires.push(t);
    this.emit('tireLaunch', { x: m.x + 10, y: m.y - 13, i: m.i, kind });
  };

  P.tireSolid = function (c, r) { return c < 0 ? this.solid(0, r) : this.solid(c, r); };       // the ground carries on to the left, off the screen

  // where an airborne tire will first touch down (x of its centre, y of the surface), by running the same physics forward: used for the shadow on the ground
  P.dodgeLand = function (e) {
    let x = e.x, y = e.y, vy = e.vy;
    for (let k = 0; k < 300; k++) {
      x += e.vx; vy = Math.min(vy + GRAV, MAXV); const pb = y + BOX; y += vy;
      if (vy < 0) continue;
      const r = Math.floor((y + BOX) / T), c0 = Math.floor(x / T), c1 = Math.floor((x + BOX - 0.001) / T);
      for (let c = c0; c <= c1; c++) if (this.tireSolid(c, r) || (this.tileAt(c, r) === TILE.ONEWAY && pb <= r * T + 0.001)) return { x: x + BOX / 2, y: r * T, h: r * T - (e.y + BOX) };
    }
    return null;
  };

  P.dodgeTires = function () {
    const D = this.dodge, p = this.player;
    if (D.bounceT > 0) D.bounceT--;
    for (let i = D.tires.length - 1; i >= 0; i--) {
      const e = D.tires[i];
      // sideways (a wall bounces it back; tires only ever run left, so this is rare)
      const ts = e.ts || 1;                                                        // slow motion: the path is the original one, flown at `ts` of its speed
      e.x += e.vx * ts;
      {
        const col = e.vx < 0 ? Math.floor(e.x / T) : Math.floor((e.x + BOX - 0.001) / T), r0 = Math.floor(e.y / T), r1 = Math.floor((e.y + BOX - 0.01) / T);
        for (let r = r0; r <= r1; r++) if (this.tireSolid(col, r)) { e.x = e.vx < 0 ? (col + 1) * T : col * T - BOX; e.vx = -e.vx * 0.5; break; }
      }
      // up / down: gravity, bouncing on the ground (decks only hold you up from above)
      e.vy = Math.min(e.vy + GRAV * ts, MAXV);
      const pb = e.y + BOX; e.y += e.vy * ts;
      const c0 = Math.floor(e.x / T), c1 = Math.floor((e.x + BOX - 0.001) / T);
      if (e.vy >= 0) {
        const r = Math.floor((e.y + BOX) / T); let hit = false;
        for (let c = c0; c <= c1 && !hit; c++) if (this.tireSolid(c, r) || (this.tileAt(c, r) === TILE.ONEWAY && pb <= r * T + 0.001)) hit = true;
        if (hit) {
          e.y = r * T - BOX;
          if (e.vy > 1.6) {
            if (e.vy > 3 && D.bounceT === 0 && e.x > -8 && e.x < this.W) { D.bounceT = 7; this.emit('tireBounce', { x: e.x + BOX / 2, y: e.y + BOX, v: e.vy }); }
            e.vy = -e.vy * e.bn;
            if (e.back && r >= this.rows - 2 && e.vx < 0) { e.back = false; e.vx = -e.vx * 0.8; this.emit('tireSpin', { x: e.x + BOX / 2, y: e.y + BOX }); }   // BACKSPIN: it bounces back toward the hill (the stairs send it round again)
          } else e.vy = 0;
          e.air = false;
        } else e.air = true;
      } else {
        const r = Math.floor(e.y / T);
        for (let c = c0; c <= c1; c++) if (this.tireSolid(c, r)) { e.y = (r + 1) * T; e.vy = 0; break; }
      }
      e.rot += e.vx * 0.13 * ts;
      if (e.x < -BOX - 8 || e.y > this.H + 40) { if (e.x < 0) { this.score += D.cfg.dodgePts; D.passed++; } D.tires.splice(i, 1); continue; }
      // the player
      if (this.status === 'playing' && !p.dead) {
        const cx = e.x + BOX / 2, cy = e.y + BOX / 2, nx = Math.max(p.x, Math.min(cx, p.x + p.w)), ny = Math.max(p.y, Math.min(cy, p.y + p.h));
        if ((cx - nx) * (cx - nx) + (cy - ny) * (cy - ny) < RAD * RAD) { this.emit('tireHit', { x: nx, y: ny }); this.hurt('tire'); }
      }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
