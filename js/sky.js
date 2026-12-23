/*
 * sky.js - the FLYING level engine (a side-scrolling shoot-'em-up on the magic carpet). Adds methods to FR.World; the hooks are in engine.js (search "sky").
 * A level turns it on with  level.sky = { speed, foes:[{x,y,type}], cps:[camX..], bossCam, bossHp }  (built with B.sky(), B.foe(), B.skyCp() in levelkit.js).
 *  - the screen scrolls by itself (speed px per frame); you fly anywhere inside it. Poops always fly forward (hold fire = rapid fire).
 *  - foes: 'bird' (wavy, aimed pellets, 1 hit), 'jet' (fast, straight shots, 2 hits), 'balloon' (gunner, 3-way fan, 3 hits).
 *  - at the end the screen stops and the BIG RIG (an 18 wheeler) arrives (fan, aimed bursts, a wall of bullets with a gap). Beat it = level clear.
 *  - dying sends you back to the last checkpoint (a screen position), losing nothing else.
 * Tweaks: FOE sizes/hp and the boss moves below. Everything here is deterministic (no Math.random).
 */
(function (g) {
  'use strict';
  const FR = g.FR, World = FR.World, P = World.prototype, T = FR.T;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const FOE = { bird: { w: 16, h: 14, hp: 1 }, jet: { w: 30, h: 36, hp: 2 }, balloon: { w: 32, h: 24, hp: 3 } };      // 'bird' = the winged garbage bag, 'jet' = the flying train fella, 'balloon' = the dragon gunner

  P.initSky = function (level) {
    const c = level.sky;
    c.foes.forEach((f, i) => { f.id = i; });
    this.sky = { cfg: c, vw: (level.view && level.view.w) || 384, cam: 0, cpCam: 0, foes: [], proj: [], boss: null, t: 0, killed: new Set(), squad: false, jetTotal: c.foes.filter((f) => f.type === 'jet').length, goldId: -1 };
    const bl = c.foes.filter((f) => f.type === 'balloon');
    if (this.rareFoes && this.rareFoes.length && bl.length) this.sky.goldId = bl[Math.floor(bl.length / 2)].id;      // this run's GOLD dragon (a middle one)
    this.skyBuild(0);
  };
  P.skyBuild = function (from) {
    const S = this.sky;
    let late = 0;
    S.foes = S.cfg.foes.filter((f) => f.x >= from || (f.type === 'jet' && !S.killed.has(f.id))).map((f, i) => {   // (a train fella you had not beaten yet is never lost to a respawn: he flies in again)
      const d = FOE[f.type], fx = f.x >= from ? f.x : from + 20 + 60 * late++;
      const gold = f.id === S.goldId;
      return { id: f.id, type: f.type, gold, x: fx, y: f.y, y0: f.y, w: d.w, h: d.h, hp: gold ? d.hp + 2 : d.hp, t: 0, cd: 40 + ((f.x * 7 + i * 13) | 0) % 60, ph: (i * 1.9) % 6.28, flash: 0, dead: false, active: false };
    });
  };
  // called from placePlayer(): you always start (and restart) on the carpet at the left of the screen
  P.skyPlace = function () {
    const S = this.sky, p = this.player;
    p.x = S.cam + 40; p.y = this.H / 2 - 7; p.carpet = true; p.facing = 1; p.vx = 0; p.vy = 0;
  };
  // called from resetHazards(): dying rewinds the screen to the last checkpoint
  P.skyReset = function () {
    const S = this.sky;
    S.cam = S.cpCam; S.boss = null; S.proj = []; this.skyBuild(S.cpCam + S.vw);
  };

  P.skyShot = function (f, ang, sp, kind) {
    this.sky.proj.push({ x: f.x + f.w / 2 - 3.5, y: f.y + f.h / 2 - 3.5, w: 7, h: 7, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, kind: kind || 'orb' });
  };

  // the carpet: arrows fly in all four directions, fire = poops straight ahead
  P.flySky = function (inp, dir) {
    const p = this.player, S = this.sky;
    const up = (inp.jump ? 1 : 0) - (inp.crouch ? 1 : 0);
    p.vx += (dir * 2.6 - p.vx) * 0.2; p.vy += (-up * 2.6 - p.vy) * 0.2;
    p.facing = 1; p.onGround = false; p.holdDir = 0; p.holdT = 0; p.boost = 0; p.lift = false; p.pole = null; p.carpet = true; p.crouch = false; p.h = 14; p.prevBottom = p.y + p.h;
    p.x += p.vx; p.y += p.vy;
    const x0 = S.cam + 4, x1 = S.cam + S.vw - 4 - p.w;
    if (p.x < x0 || p.x > x1) { p.x = clamp(p.x, x0, x1); p.vx = 0; }
    if (p.y < 30 || p.y > this.H - p.h - 6) { p.y = clamp(p.y, 30, this.H - p.h - 6); p.vy = 0; }
    p.runT += Math.abs(p.vx);
    if (p.invuln > 0) p.invuln--;
    if (p.shield > 0 && --p.shield === 0) this.emit('shieldEnd', {});
    // HOLD fire = a relaxed pace (holdGap frames between shots); TAP fire = as fast as you can press, down to tapGap frames between shots
    const holdGap = S.cfg.holdGap || 18, tapGap = S.cfg.tapGap || 5;
    if (p.fireCd > 0) p.fireCd--;
    p.holdCd = Math.max(0, (p.holdCd || 0) - 1);
    if (inp.firePressed) p.fireBuf = 4; else if (p.fireBuf > 0) p.fireBuf--;
    if (((p.fireBuf > 0 && p.fireCd === 0) || (inp.fireHeld && p.holdCd === 0 && p.fireCd === 0)) && this.shots.length < 10) {
      p.fireBuf = 0; p.fireCd = tapGap; p.holdCd = holdGap;
      this.shots.push({ x: p.x + p.w, y: p.y + 4, w: 7, h: 6, vx: 5, vy: 0, bounces: 0, life: 100, flat: true });
      this.emit('shoot', { x: p.x + 8, y: p.y + 6 });
    }
  };

  // a poop hits a foe or the boss (called from updateShots); true = the poop is used up
  P.skyShotHit = function (s) {
    const S = this.sky;
    for (const f of S.foes) {
      if (f.dead || !f.active || !overlap(s, f)) continue;
      if (--f.hp <= 0) {
        f.dead = true; this.stomps++; this.shotKills++; this.score += FR.SCORE.stomp;
        const ev = { x: f.x + f.w / 2, y: f.y + f.h / 2, foe: f.type };   // (not `type`: emit() overwrites that with the event name)
        if (f.type === 'jet') {                                           // the TRAIN FELLA SQUAD: beat every one of them in a run to unlock him in the collection
          S.killed.add(f.id); ev.squad = [S.killed.size, S.jetTotal];
          if (S.killed.size >= S.jetTotal && !S.squad) { S.squad = true; this.score += 1000; ev.unlock = true; }
        }
        if (f.gold) ev.gold = true;
        this.emit('skyKill', ev);
        if (f.gold) { this.score += 2000; this.emit('secret', { id: 'golddragon', x: ev.x, y: ev.y, points: 2000 }); }
        if (ev.unlock) this.emit('secret', { id: 'trainfella', label: 'SQUAD DOWN!', x: ev.x, y: ev.y, points: 1000 });
      } else { f.flash = 6; this.emit('bossHit', { x: s.x + 3, y: s.y + 3, hp: f.hp }); }
      return true;
    }
    const b = S.boss;
    if (b && (b.state === 'fight' || b.state === 'enter') && overlap(s, b)) {
      if (b.state === 'fight') {
        b.hp--; b.flash = 6; this.emit('bossHit', { x: s.x + 3, y: s.y + 3, hp: b.hp });
        if (b.hp <= 0) { b.state = 'dying'; b.t = 0; S.proj = []; this.emit('skyBossDying', { x: b.x + b.w / 2, y: b.y + b.h / 2 }); }
      } else this.emit('bossBlock', { x: s.x + 3, y: s.y + 3 });
      return true;
    }
    return false;
  };

  P.updateSky = function () {
    const S = this.sky, p = this.player, cfg = S.cfg, vw = S.vw;
    S.t++;
    const hb = { x: p.x + 1, y: p.y + 2, w: 8, h: 10 };                         // a slightly forgiving hitbox for bullets
    // --- the screen scrolls (and carries you with it) until the boss
    if (!S.boss) {
      const dx = Math.min(cfg.speed, cfg.bossCam - S.cam);
      S.cam += dx; p.x += dx;
      if (S.cam >= cfg.bossCam - 0.01) {
        S.boss = { x: S.cam + vw + 20, y: this.H / 2 - 15, w: 88, h: 30, hp: cfg.bossHp, maxHp: cfg.bossHp, state: 'enter', t: 0, flash: 0, cd: 70, cycle: 0, ph: 0, q: [] };
        if (!this.hard) S.cpCam = Math.max(S.cpCam, cfg.bossCam - 100); this.emit('skyBoss', { x: S.cam + vw - 60, y: this.H / 2 });
      }
    }
    for (const cp of this.hard ? [] : (cfg.cps || [])) if (S.cam >= cp && cp > S.cpCam) { S.cpCam = cp; this.emit('checkpoint', { x: p.x + 5, y: p.y - 6 }); }

    // --- foes
    for (const f of S.foes) {
      if (f.dead) continue;
      if (!f.active) { if (f.x < S.cam + vw + 10) { f.active = true; if (f.type === 'jet') this.emit('skyJetSpawn', { x: f.x, y: f.y }); } else continue; }
      f.t++; if (f.flash > 0) f.flash--;
      const onScreen = f.x > S.cam + 20 && f.x < S.cam + vw - 14;
      const aim = () => Math.atan2((p.y + 7) - (f.y + f.h / 2), (p.x + 5) - (f.x + f.w / 2));
      if (f.type === 'bird') {
        f.x -= 0.55; f.y = f.y0 + Math.sin(f.t * 0.045 + f.ph) * 26;
        if (--f.cd <= 0) { f.cd = 150; if (onScreen) this.skyShot(f, aim(), 1.5); }
      } else if (f.type === 'jet') {
        f.x -= 1.7; f.y += clamp((p.y - f.y) * 0.015, -0.45, 0.45);
        if (f.t === 36 || f.t === 80) { if (onScreen) this.skyShot(f, Math.PI, 2.6); }
      } else {
        f.x -= 0.12; f.y = f.y0 + Math.sin(f.t * 0.03 + f.ph) * 14;
        if (--f.cd <= 0) { f.cd = 150; if (onScreen) for (const o of [-0.34, 0, 0.34]) this.skyShot(f, aim() + o, 1.45, 'bubble'); }
      }
      if (f.x + f.w < S.cam - 30) { f.dead = true; continue; }
      if (overlap(hb, { x: f.x + 1, y: f.y + 1, w: f.w - 2, h: f.h - 2 })) this.hurt('sky');
    }

    // --- bullets
    for (let k = S.proj.length - 1; k >= 0; k--) {
      const q = S.proj[k];
      q.x += q.vx; q.y += q.vy;
      if (q.x < S.cam - 20 || q.x > S.cam + vw + 40 || q.y < 20 || q.y > this.H + 10) { S.proj.splice(k, 1); continue; }
      if (overlap(hb, q)) { S.proj.splice(k, 1); this.hurt('sky'); }
    }

    // --- the Zeppelin
    const b = S.boss;
    if (b) this.updateZeppelin(b, hb);
  };

  P.updateZeppelin = function (b, hb) {                                  // (the boss is the BIG RIG, an 18 wheeler; the name is a leftover from the first version)
    const S = this.sky, p = this.player, vw = S.vw, rage = 1 - b.hp / b.maxHp, homeX = S.cam + vw - 104;
    b.t++; if (b.flash > 0) b.flash--;
    const fire = (ang, sp, kind) => S.proj.push({ x: b.x + 4, y: b.y + 8, w: 7, h: 7, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, kind: kind || 'orb' });
    const aim = () => Math.atan2((p.y + 7) - (b.y + 12), (p.x + 5) - (b.x + 4));
    const hit = () => { if (overlap(hb, { x: b.x + 3, y: b.y + 2, w: b.w - 6, h: b.h - 4 })) this.hurt('sky'); };
    if (b.state === 'enter') {
      b.x += (homeX - b.x) * 0.03;
      if (b.t > 110) { b.state = 'fight'; b.t = 0; b.ph = 0; b.sub = null; }
    } else if (b.state === 'fight') {
      if (b.sub === 'warn') {                                              // CHARGE: it revs up, lines itself up with you (the red lane shows where), then locks
        b.t2++; b.q.length = 0;
        b.x += (homeX + 8 - b.x) * 0.1;
        if (b.t2 < 34) b.y += clamp((p.y + 7 - b.h / 2 - b.y) * 0.12, -3, 3);
        b.y = clamp(b.y, 30, this.H - b.h - 6);
        if (b.t2 >= 58) { b.sub = 'go'; b.t2 = 0; this.emit('skyTruckGo', { x: b.x, y: b.y + b.h / 2 }); }
      } else if (b.sub === 'go') {                                         // ...and it barrels across the whole screen: get out of its lane
        b.x -= 5 + rage * 1.3;
        if (b.x + b.w < S.cam - 12) { b.sub = 'gone'; b.t2 = 0; }
      } else if (b.sub === 'gone') {
        if (++b.t2 > 45) { b.sub = 'return'; b.t2 = 0; b.x = S.cam + vw + 30; b.y = this.H / 2 - b.h / 2; }
      } else if (b.sub === 'return') {                                     // it drives back in from the right
        b.x += (homeX - b.x) * 0.06;
        if (Math.abs(b.x - homeX) < 4) { b.sub = null; b.cd = 45; }
      } else {
        b.ph += 0.02 + rage * 0.012;
        const tx = homeX + Math.sin(b.ph * 0.7) * 14, ty = this.H / 2 - b.h / 2 + Math.sin(b.ph) * 62;
        b.x += (tx - b.x) * 0.08; b.y += (ty - b.y) * 0.08; b.y = Math.max(30, b.y);
        for (let k = b.q.length - 1; k >= 0; k--) { if (--b.q[k] <= 0) { b.q.splice(k, 1); fire(aim(), 2.1 + rage * 0.4); } }     // queued burst shots
        if (--b.cd <= 0) {
          const order = ['fan', 'burst', 'charge', 'wall', 'fan', 'charge', 'ring', 'burst', 'charge'];
          const atk = order[b.cycle++ % order.length];
          if (atk === 'fan') { const n = rage > 0.5 ? 7 : 5, a0 = aim(); for (let k = 0; k < n; k++) fire(a0 + (k - (n - 1) / 2) * 0.22, 1.6 + rage * 0.3); this.emit('skyBossFire', {}); }
          else if (atk === 'burst') { const n = rage > 0.5 ? 5 : 3; for (let k = 0; k < n; k++) b.q.push(8 + k * 12); this.emit('skyBossFire', {}); }
          else if (atk === 'charge') { b.sub = 'warn'; b.t2 = 0; this.emit('skyTruckRev', { x: b.x, y: b.y }); }
          else if (atk === 'wall') {                                        // a curtain of bubbles with a gap right where you are: fly through it
            const gap = clamp(p.y + 7, 60, this.H - 50);
            for (let y = 32; y < this.H - 10; y += 17) if (Math.abs(y + 3 - gap) > 20) S.proj.push({ x: S.cam + vw + 4, y, w: 8, h: 8, vx: -(1.35 + rage * 0.3), vy: 0, kind: 'wall' });
            this.emit('skyBossFire', {});
          } else { const n = 10; for (let k = 0; k < n; k++) fire(Math.PI + (k - (n - 1) / 2) * 0.28 + (b.cycle % 2) * 0.14, 1.4 + rage * 0.3, 'bubble'); this.emit('skyBossFire', {}); }
          b.cd = Math.round(84 - rage * 28);
        }
      }
      hit();
    } else if (b.state === 'dying') {
      b.y += 0.25; b.x += 0.1;
      if (b.t % 6 === 0) this.emit('skyBoom', { x: b.x + 6 + ((b.t * 13) % 76), y: b.y + 2 + ((b.t * 7) % 24) });
      if (b.t >= 120) {
        b.state = 'dead'; b.t = 0; this.bossBonus = (this.bossBonus || 0) + 5000; this.score += 5000;
        this.emit('bossDown', { x: b.x + b.w / 2, y: b.y + b.h / 2, name: 'BIG RIG', bonus: 5000 });
      }
    } else if (b.state === 'dead') {
      if (b.t >= 150 && this.status === 'playing') this.finish();
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
