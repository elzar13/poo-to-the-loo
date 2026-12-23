/*
 * chase.js - the RUNNER levels (LEVEL 6 "BEAR CHASE"): the player runs by himself and a giant bear chases him.
 * A mixin on FR.World (like sky.js). Turned on by `level.chase = {...}` (see levelwinter.js).
 *   - You always run right. Hold LEFT to brake (coast) and RIGHT for the speed boost; JUMP (and stomp) as usual.
 *   - The bear runs at `bearV`. Deep snow slows you (the bear gains on you), ice makes your speed change slowly.
 *   - Spikes, snowmen and pits cost a life as usual (a visa shield protects you from the first two).
 *   - The bear catching you = GAME OVER (all lives). `maxGap` keeps the bear in sight so there is always tension.
 */
(function (g) {
  'use strict';
  const FR = g.FR, P = FR.World.prototype;

  P.initChase = function (level) {
    const c = Object.assign({ bearV: 1.72, gap0: 110, maxGap: 100, hold: 70, buddy: true, buddyAhead: 40, reverseFrames: 240, fleeV: 1.9, finale: true }, level.chase);
    this.chase = { cfg: c, bx: 0, by: 0, hold: 0, t: 0, near: false, stumbles: 0, best: 1e9, buddy: null, rev: null };
  };

  // called every time the player is (re)placed: the bear starts well behind him and waits a moment
  P.chasePlace = function () {
    const C = this.chase, p = this.player;
    C.bx = p.x - C.cfg.gap0; C.hold = C.cfg.hold; C.near = false; C.rev = null; p.facing = 1;
    C.by = this.groundY(Math.max(0, Math.floor(C.bx / 16)));
  };

  P.chaseGap = function () { return this.player.x - this.chase.bx; };

  P.updateChase = function () {
    const C = this.chase, c = C.cfg, p = this.player;
    C.t++;
    if (C.rev) { this.chaseRevTick(); return; }
    if (C.hold > 0) C.hold--; else C.bx += c.bearV;
    if (p.x - C.bx > c.maxGap) C.bx = p.x - c.maxGap;                          // never lose him completely
    // the bear keeps to the ground (he leaps pits)
    const col = Math.max(0, Math.min(this.cols - 1, Math.floor((C.bx - 8) / 16))), gy = this.groundY(col);
    if (gy < this.H) C.by += (gy - C.by) * 0.3;
    const gap = p.x - C.bx; C.best = Math.min(C.best, gap);
    if (gap < 46 && !C.near) { C.near = true; this.emit('bearRoar', { x: C.bx, y: C.by }); } else if (gap > 70) C.near = false;
    if (gap <= 0 && !this.god) { this.lives = 1; this.die('bear'); return; }      // the bear catching you = GAME OVER (all lives)
    if (this.t % 18 === 0) this.emit('bearStep', { x: C.bx - 14, y: C.by, gap });
  };


  // ---- ROLE REVERSAL: the golden poop turns the chase around. You run LEFT after the bear (who flees), for as long as the power lasts. ----
  P.chaseReverse = function (q) {
    const C = this.chase, p = this.player; if (C.rev) return;
    p.blaster = C.cfg.reverseFrames; p.invuln = Math.max(p.invuln, 30); p.holdDir = 0; p.holdT = 0; p.facing = -1;
    const fx = Math.min(C.bx - 24, p.x - 40 - 30);                                         // the bear turns round, a little way ahead of you (to the left)
    C.rev = { t: 0, fx };
    const src = this.powerups.indexOf(q); this.coins = this.coins.filter((k) => !(k.bonus && k.src === src));
    for (let k = 0, n = Math.ceil(C.cfg.reverseFrames * 2.1 / 26); k < n; k++) {         // bonus poops (gold, points only) along the way back
      const x = p.x - 40 - k * 26; if (x < 24) break;
      const col = Math.floor(x / 16), gy = this.groundY(col), base = gy < this.H ? gy : this.H - 36;
      this.coins.push({ x: x - 8, y: Math.max(24, base - 30 - Math.round(Math.sin(k * 0.8) * 7)), got: false, i: 100 + k, bonus: true, src });
    }
    this.emit('reverse', { x: p.x, y: p.y });
  };
  P.chaseRevTick = function () {
    const C = this.chase, R = C.rev, p = this.player;
    R.t++; R.fx -= C.cfg.fleeV;
    const gap = p.x - (R.fx + 30);
    if (gap < 22) R.fx = p.x - 22 - 30; else if (gap > 110) R.fx = p.x - 110 - 30;
    C.bx = R.fx + 24;
    const gy = this.groundY(Math.max(0, Math.min(this.cols - 1, Math.floor(R.fx / 16)))); if (gy < this.H) C.by += (gy - C.by) * 0.3;
    for (let i = this.shots.length - 1; i >= 0; i--) {                                      // poops splat on his back; it does nothing but score points
      const s = this.shots[i];
      if (s.x < R.fx + 30 && s.x + s.w > R.fx - 30 && s.y < C.by && s.y + s.h > C.by - 58) { this.shots.splice(i, 1); this.score += 50; this.emit('bearHit', { x: s.x, y: s.y }); }
    }
    if (p.x < 60) p.blaster = 0;                                                            // never run off the start of the map
    if (p.blaster <= 0) this.chaseUnreverse();
  };
  P.chaseUnreverse = function () {
    const C = this.chase, p = this.player;
    C.bx = Math.min(C.rev.fx + 24, p.x - 55); C.hold = 50; C.rev = null; C.near = false;
    p.facing = 1; p.holdDir = 0; p.holdT = 0; p.invuln = Math.max(p.invuln, 45);
    this.emit('reverseEnd', { x: p.x, y: p.y });
  };

  // ---- THE FINALE: you hit the flagpole, the game stops - and the ground opens up under the bear (js/chase.js, `finale: false` turns it off) ----
  P.chaseFinale = function () {
    const C = this.chase, c = C.cfg; if (!c.finale) return;
    const p = this.player;
    if (!C.fin) C.fin = { t: 0, done: false, cols: null, open: false };
    const F = C.fin; F.t++;
    if (F.t < 40) {                                                           // he is still running at you... but he never gets to you
      if (p.x - C.bx > 70) C.bx += c.bearV;
      else F.t = Math.max(F.t, 38);
    } else if (F.t === 40) {                                                 // the ground starts to crack under his feet
      const c0 = Math.floor((C.bx - 66) / 16), c1 = Math.min(Math.floor((C.bx + 12) / 16), (this.goal ? this.goal.col : this.cols) - 2);
      F.cols = [c0, c1]; this.emit('crevasseCrack', { x: C.bx - 24, y: C.by });
    } else if (F.t > 40 && F.t < 72) {
      if (F.t % 6 === 0) this.emit('crevasseRumble', { x: C.bx - 24 + (F.t % 12 ? 14 : -14), y: C.by });
    } else if (F.t === 72) {                                                 // the crevasse opens
      for (let col = F.cols[0]; col <= F.cols[1]; col++) for (let r = 10; r < this.rows; r++) this.tiles[r * this.cols + col] = 0;
      F.open = true; C.fall = { vy: 0, rot: 0, vx: 0.5 };
      this.emit('crevasseOpen', { x: C.bx - 24, y: C.by });
    } else if (F.t > 72 && C.fall) {                                         // and he falls in
      C.fall.vy = Math.min(C.fall.vy + 0.3, 7); C.by += C.fall.vy; C.bx += C.fall.vx; C.fall.rot += 0.035 + C.fall.vy * 0.004;
      if (!F.done && C.by > this.H + 90) { F.done = true; F.doneAt = F.t; this.emit('bearGone', { x: C.bx - 24, y: this.H }); }
    }
  };
  P.chaseFinaleDone = function () { const F = this.chase.fin; return !F || F.done && this.chase.fin.t > F.doneAt + 40; };
})(typeof window !== 'undefined' ? window : globalThis);

/*
 * THE BUDDY: a guy who runs along with you and does everything PERFECTLY (assets/buddy.png).
 * His whole run is recorded once when the level starts: a hidden copy of the level is played by a simple "perfect" runner and we keep
 * the height he has at every x position. During the game he just stays `buddyAhead` px in front of you (negative = behind you) and
 * takes his height from that recording - so he jumps every icicle and floe at exactly the right spot, whatever you do.
 */
(function (g) {
  'use strict';
  const FR = g.FR, P = FR.World.prototype, T = FR.T, TILE = FR.TILE;

  function perfectInput(w) {
    const p = w.player, col = (x) => Math.floor(x / T), fr = Math.floor((p.y + p.h - 2) / T), D = w.chase && w.chase.rev ? -1 : 1;   // D = -1 while you are chasing the bear (running left)
    const front = D > 0 ? p.x + p.w : p.x;
    let jump = false;
    const look = Math.round(Math.max(p.vx, 0.8) * 13);
    for (let dx = 2; dx <= look; dx += 2) {
      const c = col(front + D * dx);
      if (w.tileAt(c, fr) === TILE.SPIKES || w.solid(c, fr)) { jump = true; break; }
    }
    for (const e of w.enemies) { const d = D > 0 ? e.x - (p.x + p.w) : p.x - (e.x + e.w); if (!e.dead && e.squish === 0 && d > -4 && d < 30 && Math.abs((e.y + e.h) - (p.y + p.h)) < 24) jump = true; }
    if (p.onGround && !w.solid(col(front + D * 5), fr + 1) && !w.solid(col(front + D * 5), fr + 2)) jump = true;    // pits and floes: jump from the very edge
    return { left: false, right: false, jump: jump || (!p.onGround && p.vy < 0 && p.lift), jumpPressed: jump && p.onGround };
  }

  P.buddyInput = perfectInput;
  // records { ys: height of his feet at every x, air: was he in the air } by playing a hidden copy of the level
  P.recordBuddy = function (level) {
    const w = new FR.World(level, { lives: 99, timeLimit: 999 });
    w.player.invuln = 0;
    w.chase.cfg.bearV = 0; w.chase.cfg.maxGap = 1e9;                                   // nobody chases the recording
    const n = Math.ceil(w.W) + 4, ys = new Float32Array(n).fill(NaN), air = new Uint8Array(n); let frames = 0, stumbles = 0;
    while (frames++ < 9000 && w.status === 'playing') {
      w.update(perfectInput(w));
      const p = w.player, x = Math.max(0, Math.floor(p.x + p.w / 2));
      if (x < n && Number.isNaN(ys[x])) { ys[x] = p.y + p.h; air[x] = p.onGround ? 0 : 1; }
      for (const e of w.events) if (e.type === 'hurt') { stumbles++; if (g.__bd) console.log('hurt', e.why, Math.round(p.x / T), p.y); }
      w.events.length = 0;
    }
    let last = NaN; for (let i = 0; i < n; i++) { if (Number.isNaN(ys[i])) ys[i] = last; else last = ys[i]; }
    for (let i = n - 1; i >= 0; i--) if (Number.isNaN(ys[i])) ys[i] = last = (i + 1 < n ? ys[i + 1] : 0);
    return { ys, air, stumbles, finished: w.status === 'winning' || w.status === 'cleared' };
  };

  // where is the buddy right now? { x (centre), feetY, air } or null
  P.buddyAt = function () {
    const C = this.chase; if (!C || !C.cfg.buddy) return null;
    if (!C.buddy) { const lv = this.level; if (!lv._buddy) lv._buddy = this.recordBuddy(lv); C.buddy = lv._buddy; }
    const p = this.player, cx = Math.max(8, Math.min(this.W - 8, p.x + p.w / 2 + C.cfg.buddyAhead)), i = Math.max(0, Math.min(C.buddy.ys.length - 1, Math.floor(cx)));
    return { x: cx, feetY: C.buddy.ys[i], air: !!C.buddy.air[i] };
  };
})(typeof window !== 'undefined' ? window : globalThis);
