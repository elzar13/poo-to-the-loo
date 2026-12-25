/*
 * game.js - everything you SEE: drawing, screens (title / play / tally / name
 * entry / scoreboard), HUD, sounds triggered from engine events, main loop.
 */
(function (g) {
  'use strict';
  const FR = g.FR;
  const CFG = FR.CONFIG;
  const T = 16; let VW = 384, VH = 224;          // (a level can ask for a bigger view: `view: {w, h}` - the invaders level zooms out)
  const TILE = FR.TILE;

  const stage = document.getElementById('stage');
  // The picture is drawn at the tiny native size (384x224) into `buf`, then `present()` scales it to the real
  // screen size with "sharp bilinear" scaling: blow it up by a whole number first (crisp pixels), then a gentle
  // smooth step to the exact size. Plain nearest-neighbour scaling at in-between sizes (2.5x, 3.7x...) makes
  // pixels alternately wide and narrow, which crawls and shimmers while the screen scrolls - hard on the eyes.
  const canvas = document.getElementById('game');          // what the player sees
  const view = canvas.getContext('2d');
  const buf = document.createElement('canvas'); buf.width = VW; buf.height = VH;
  const ctx = buf.getContext('2d');                         // everything below draws here
  const mid = document.createElement('canvas'), midCtx = mid.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const OX = () => (VW - 384) >> 1;                         // the panels are laid out for 384 px: this centres them in a wider view
  function setView(w, h) {
    if (w === VW && h === VH) return;
    VW = w; VH = h; buf.width = w; buf.height = h; ctx.imageSmoothingEnabled = false;
    stage.style.setProperty('--ar-w', w); stage.style.setProperty('--ar-h', h);
  }
  function present() {
    const dpr = g.devicePixelRatio || 1;
    const W = Math.max(1, Math.round(canvas.clientWidth * dpr)), H = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const scale = Math.min(W / VW, H / VH);
    if (CFG.smoothScaling === false || Math.abs(scale - Math.round(scale)) < 0.02) {       // whole-number size: nothing to smooth
      view.imageSmoothingEnabled = false; view.drawImage(buf, 0, 0, VW, VH, 0, 0, W, H); return;
    }
    const k = Math.max(1, Math.min(8, Math.ceil(scale)));
    if (mid.width !== VW * k || mid.height !== VH * k) { mid.width = VW * k; mid.height = VH * k; midCtx.imageSmoothingEnabled = false; }
    midCtx.drawImage(buf, 0, 0, VW, VH, 0, 0, VW * k, VH * k);
    view.imageSmoothingEnabled = true; view.imageSmoothingQuality = 'high';
    view.drawImage(mid, 0, 0, VW * k, VH * k, 0, 0, W, H);
  }

  const nameForm = document.getElementById('nameform');
  const nfName = document.getElementById('nf-name');
  const nfScore = document.getElementById('nf-score');
  const nfMsg = document.getElementById('nf-msg');
  const nfSubmit = document.getElementById('nf-submit');
  const nfSkip = document.getElementById('nf-skip');
  const btnMute = document.getElementById('btn-mute');
  const btnFull = document.getElementById('btn-full');

  const COL = { white: '#f4f4f4', yellow: '#ffcd75', cyan: '#73eff7', red: '#b13e53', green: '#a7f070', orange: '#ef7d57', gray: '#94b0c2', dark: '#1a1c2c' };

  let A = null;                       // loaded assets (placeholders + any real files found)
  let state = 'loading', stateT = 0, tickN = 0;
  let world = null, levelIndex = 0, runScore = 0;   // runScore = points banked from the levels already finished
  let LA = null;                      // art for the current level's theme (null = the normal level 1 art)
  let cam = 0, look = 0, shake = 0, elecTiles = [];
  let popups = [], parts = [];
  let board = null;                   // { entries, source } for the title screen / scoreboard
  let result = null;                  // last finished run: { score, won, name, rank, ... }
  let tallyLines = [], bossNote = null;                                     // bossNote = what the clear screen says about the boss you just beat (BEATEN 3/10)
  let submitting = false;
  let pausedBy = null;

  // ------------------------------------------------------------------ helpers
  const pad = (n, w) => String(Math.max(0, Math.floor(n))).padStart(w, '0');
  const fmt = (n) => String(Math.floor(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  // while the last thing the player touched was a controller, the on-screen prompts talk about its buttons instead of the keyboard's
  const padWords = (str) => (typeof str === 'string' && FR.Input.device() === 'pad') ? str.replace('ESC MENU', 'START MENU').replace(/\bENTER\b/g, 'A').replace(/\bESC\b/g, 'B').replace('CLICK OR ARROWS', 'D-PAD').replace(/\bARROWS\b/g, 'D-PAD') : str;
  function text(str, x, y, o) { str = padWords(str); A ? A.text(ctx, str, x, y, o) : FR.drawText(ctx, str, x, y, o); }

  const SH = (name) => (LA && LA.sheets[name]) || A.sheets[name];     // a themed sheet if the level has one
  function sheetFrame(name, i, dx, dy, flip, dw, dh) {
    const s = SH(name);
    i = Math.max(0, Math.min(i, s.frames - 1));
    const w = dw || s.fw, h = dh || s.fh;
    dx = Math.round(dx); dy = Math.round(dy);
    if (flip) {
      ctx.save(); ctx.translate(dx + w, dy); ctx.scale(-1, 1);
      ctx.drawImage(s.img, i * s.fw, 0, s.fw, s.fh, 0, 0, w, h);
      ctx.restore();
    } else ctx.drawImage(s.img, i * s.fw, 0, s.fw, s.fh, dx, dy, w, h);
  }
  // draw a character sprite centred on cx with its feet on `bottom`
  function character(name, i, cx, bottom, flip) {
    const s = SH(name);
    sheetFrame(name, i, cx - s.fw / 2 - cam, bottom - s.fh, flip);
  }
  // a dark outline around the player + a soft shadow on whatever is below him (so he stays easy to see on any background)
  let silCache = null;
  function playerOutline(i, cx, bottom, flip) {
    const s = SH('player'); if (!s) return;
    if (!silCache || silCache.src !== s.img) {
      const c = document.createElement('canvas'); c.width = s.img.width; c.height = s.img.height;
      const x = c.getContext('2d'); x.drawImage(s.img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = 'rgba(8,10,26,0.9)'; x.fillRect(0, 0, c.width, c.height);
      silCache = { src: s.img, img: c };
    }
    i = Math.max(0, Math.min(i, s.frames - 1));
    const dx = Math.round(cx - s.fw / 2 - cam), dy = Math.round(bottom - s.fh);
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([ox, oy]) => {
      if (flip) { ctx.save(); ctx.translate(dx + ox + s.fw, dy + oy); ctx.scale(-1, 1); ctx.drawImage(silCache.img, i * s.fw, 0, s.fw, s.fh, 0, 0, s.fw, s.fh); ctx.restore(); }
      else ctx.drawImage(silCache.img, i * s.fw, 0, s.fw, s.fh, dx + ox, dy + oy, s.fw, s.fh);
    });
  }
  // the shadow lands on the first floor below the player: it shrinks and fades the higher he is
  function playerShadow(w, p) {
    const cx = p.x + p.w / 2, c = Math.floor(cx / T), feet = p.y + p.h;
    let gy = null;
    for (let r = Math.max(0, Math.floor((feet - 1) / T)); r < w.rows; r++) {
      if (w.solid(c, r) || (w.tileAt(c, r) === FR.TILE.ONEWAY && r * T >= feet - 1)) { gy = r * T; break; }
    }
    if (gy == null) return;
    const h = Math.max(0, gy - feet), k = Math.max(0, 1 - h / 120), wd = Math.round(6 + 8 * k), a = 0.32 + 0.38 * k;
    const x = Math.round(cx - cam - wd / 2);
    ctx.fillStyle = 'rgba(6,8,22,' + a.toFixed(2) + ')';
    ctx.fillRect(x, gy - 2, wd, 2); ctx.fillRect(x + 1, gy - 3, wd - 2, 1); ctx.fillRect(x + 1, gy, wd - 2, 1);
  }
  // animated pickup (coin, poop, ...) centred on its 16x16 tile, whatever size the artwork is
  function pickup(x, y, t, i) {
    const s = SH('coin'), seq = s.anim || [0, 1, 2, 1], spd = s.speed || 8;
    const f = seq[(Math.floor(t / spd) + i) % seq.length];
    sheetFrame('coin', f, x + T / 2 - s.fw / 2, y + T / 2 - s.fh / 2);
  }
  // the golden poop = the collectible poop sprite (whatever art is in use) tinted gold
  let goldCache = null;
  function goldPoop(cx, cy, t, i) {
    const s = SH('coin');
    if (!goldCache || goldCache.src !== s.img) {
      const c = document.createElement('canvas'); c.width = s.img.width; c.height = s.img.height;
      const x = c.getContext('2d'); x.drawImage(s.img, 0, 0);
      x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(255,200,40,0.78)'; x.fillRect(0, 0, c.width, c.height);
      goldCache = { src: s.img, img: c };
    }
    const seq = s.anim || [0, 1, 2, 1], f = seq[(Math.floor(t / (s.speed || 8)) + i) % seq.length];
    ctx.drawImage(goldCache.img, f * s.fw, 0, s.fw, s.fh, Math.round(cx - s.fw / 2), Math.round(cy - s.fh / 2), s.fw, s.fh);
  }
  // four-pointed twinkle star (a plus shape that grows and shrinks); k = 0..1
  function sparkle(x, y, k, color) {
    const n = k > 0.66 ? 3 : k > 0.33 ? 2 : 1;
    ctx.fillStyle = color || '#ffffff';
    x = Math.round(x); y = Math.round(y);
    ctx.fillRect(x, y, 1, 1);
    for (let i = 1; i <= n; i++) { ctx.fillRect(x - i, y, 1, 1); ctx.fillRect(x + i, y, 1, 1); ctx.fillRect(x, y - i, 1, 1); ctx.fillRect(x, y + i, 1, 1); }
  }
  // soft additive light blob
  function glow(cx, cy, r, a, rgb) {
    const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gr;
    ctx.fillRect(Math.floor(cx - r), Math.floor(cy - r), Math.ceil(r * 2), Math.ceil(r * 2));
    ctx.restore();
  }
  const pickupName = () => String(CFG.pickupName || 'COINS').toUpperCase();
  function panel(x, y, w, h, border) {
    ctx.fillStyle = 'rgba(26,28,44,0.88)'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = border || COL.cyan;
    ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
  }
  function addParts(x, y, n, color, spread, up) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = (0.4 + Math.random()) * (spread || 1.5);
      parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (up || 0), life: 24 + Math.random() * 16, color });
    }
  }
  function popup(x, y, str, color) { popups.push({ x, y, str, color: color || COL.white, life: 50 }); }

  // --------------------------------------------------------------- background
  function drawBackground(camX) {
    const themed = LA && LA.bg;                              // a level theme brings its own full picture
    const sky = themed || A.bgs.bg_sky.img;
    const iw = sky.width || sky.naturalWidth, ih = sky.height || sky.naturalHeight;
    // the backdrop drifts slowly the same way the level scrolls (CONFIG.parallax, 0 = frozen) - a picture that stays
    // put while the floor races past feels wrong. Mirrored copies on each side hide the join so it never runs out.
    if (themed && LA.still && iw < VW * 1.25) {              // a single picture that stays put (the boss arena: lettering must not be mirrored)
      ctx.drawImage(sky, 0, 0, iw, ih, 0, 0, VW, VH);
      return;
    }
    if (iw >= VW * 1.25 && world && world.W > VW) {
      // a WIDE backdrop (longer than 384px): it is spread across the whole level, so the scenery keeps changing
      // as you go and the far end of the picture is what you see at the flag.
      const sw = Math.min(iw, VW * ih / VH);
      // the picture is spread over the level, but never scrolls faster than CONFIG.maxParallax x the camera (short levels
      // like the boss arena would otherwise whip the backdrop past at 3x speed - that is what hurts the eyes)
      const span = Math.min(iw - sw, (world.W - VW) * (CFG.maxParallax || 0.5));
      const sx = Math.round(span * Math.max(0, Math.min(1, camX / (world.W - VW))));
      ctx.drawImage(sky, sx, 0, sw, ih, 0, 0, VW, VH);
      if (themed) return;
    } else {
        const f = CFG.parallax == null ? 0.12 : CFG.parallax;
        const s = Math.round(camX * f) % (2 * VW);
        for (let k = 0; k < 3; k++) {
          const x = k * VW - s;
          if (x >= VW || x + VW <= 0) continue;
          if (k & 1) { ctx.save(); ctx.translate(x + VW, 0); ctx.scale(-1, 1); ctx.drawImage(sky, 0, 0, iw, ih, 0, 0, VW, VH); ctx.restore(); }
          else ctx.drawImage(sky, 0, 0, iw, ih, x, 0, VW, VH);
        }
        if (themed) return;
    }
    ['bg_clouds', 'bg_far', 'bg_mid'].forEach((k) => {
      const b = A.bgs[k];
      if (b.off) return;                                   // layer switched off in assets/manifest.js
      const im = b.img, iw = im.width || im.naturalWidth, ih = im.height || im.naturalHeight;
      const y = b.align === 'top' ? 0 : VH - ih;
      let x = -((camX * b.speed) % iw);
      if (x > 0) x -= iw;
      for (; x < VW; x += iw) ctx.drawImage(im, Math.round(x), y);
    });
  }

  // -------------------------------------------------------------------- world
  // ---- train cars: the floor of the train level is drawn as coaches (cream + red, windows), freight cars (rusty planks, sliding doors)
  // and station platforms, instead of plain tiles. The level lists them in  level.cars = [{from,to,style}]  (js/leveltrain.js).
  const R_ = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  function drawCarTile(w, id, c, r, x, y) {
    const car = (w.level.cars || []).find((k) => c >= k.from && c <= k.to);
    if (!car) return false;
    let d = 0; while (w.tileAt(c, r - d - 1) === TILE.GRASS || w.tileAt(c, r - d - 1) === TILE.DIRT) d++;
    const bottom = w.tileAt(c, r + 1) !== TILE.GRASS && w.tileAt(c, r + 1) !== TILE.DIRT;     // last row of the car side
    const lc = c - car.from, wide = c === car.from, endc = c === car.to;
    const k = car.style;
    if (k === 'platform') {
      R_(x, y, T, T, '#8f8c9a'); R_(x, y, T, 1, '#b8b4c4');
      if (d === 0) { R_(x, y, T, 3, '#f2c61e'); R_(x, y + 3, T, 1, '#b8960f'); for (let i = 0; i < T; i += 4) R_(x + i, y, 2, 3, '#2a2a34'); }
      else { R_(x + 7, y, 1, T, '#7a7786'); R_(x, y + 7, T, 1, '#7a7786'); R_(x + 3, y + 3, 1, 1, '#6a6776'); }
      if (bottom) R_(x, y + 13, T, 3, '#5c5a68');
      return true;
    }
    if (k === 'loco' && w.level.coal && c >= w.level.coal.from && c <= w.level.coal.to && r < w.level.rows - 3) return drawCoalTile(w, d, c, r, x, y);
    if (k === 'loco') return drawLocoTile(w, d, c, r, x, y, lc, car, bottom);
    const coach = k === 'coach';
    if (d === 0) {                                   // roof slab (the part you stand on) + gutter + upper wall
      R_(x, y, T, 4, coach ? '#8e99a6' : '#7d6a60'); R_(x, y, T, 1, coach ? '#d2dae2' : '#b09a8c'); R_(x, y + 3, T, 1, '#5d6670');
      for (let i = 2; i < T; i += 5) R_(x + i, y + 1, 1, 2, coach ? '#a8b2bd' : '#94806f');          // roof ribs
      if ((c * 5) % 11 < 3) R_(x + 3 + (c % 5), y + 1, 3, 2, '#9a5a3a');                            // rust
      R_(x, y + 4, T, 2, '#3c424c');                                                                  // gutter shadow
      R_(x, y + 6, T, 10, coach ? '#3a64a8' : '#8a4630');
      R_(x, y + 6, T, 1, coach ? '#e8dcb0' : '#6e3524');
      for (let i = 0; i < T; i += 8) { R_(x + i + 1, y + 9, 1, 1, coach ? '#7ea0d4' : '#5e3020'); }   // rivets
      if (!coach) { for (let i = 3; i < T; i += 4) R_(x + i, y + 7, 1, 9, '#6e3524'); }
    } else {                                          // the side of the car
      if (coach) {
        R_(x, y, T, T, '#3a64a8');
        if (d === 1) {                                // window band
          R_(x + 2, y + 1, 12, 9, '#dfe6f0'); R_(x + 3, y + 2, 10, 7, '#1f2a40'); R_(x + 3, y + 2, 10, 1, '#6f86ac'); R_(x + 4, y + 3, 3, 2, '#8da6c4'); R_(x + 8, y + 3, 4, 2, '#34476a');
          if ((c % 3) === 1) R_(x + 3, y + 2, 10, 7, '#f2c874');                          // a lit window
          R_(x, y + 10, T, 1, '#2b4a80'); R_(x, y + 11, T, 3, '#e8dcb0'); R_(x, y + 14, T, 2, '#2a2a34');
        } else { R_(x, y + 2, T, 6, '#2b4a80'); R_(x, y + 12, T, 4, '#2a2a34'); }
      } else {
        R_(x, y, T, T, '#8a4630');
        for (let i = 3; i < T; i += 4) R_(x + i, y, 1, T, '#6e3524');
        const door = (lc % 8) >= 2 && (lc % 8) <= 5;                                          // a sliding door every few tiles
        if (door) {
          if (lc % 8 === 2 || lc % 8 === 4) { R_(x, y, T, T, '#7a3c28'); }
          if (d === 1) R_(x, y, T, 2, '#5a5a62');                                              // door rail
          if (lc % 8 === 3) { R_(x + 12, y + 5, 3, 5, '#c8c0b0'); }
          if (lc % 8 === 2 || lc % 8 === 5) R_(lc % 8 === 2 ? x : x + 15, y, 1, T, '#3a2218');
        }
        if (d === 1) { R_(x + 1 + (c % 3) * 3, y + 9, 5, 3, '#9a5a3a'); }
        R_(x, y + 13, T, 3, '#3c3a42');
      }
    }
    if (bottom) { R_(x, y + 13, T, 3, '#33323a'); }
    // car ends: a dark end plate, a buffer and a coupling hook reaching into the gap
    const left = w.tileAt(c - 1, r) === 0, right = w.tileAt(c + 1, r) === 0;
    if (left) { R_(x, y, 2, T, '#2c2a32'); if (d === 1 || (d === 0 && false)) { R_(x - 4, y + 5, 4, 5, '#9aa2ac'); R_(x - 5, y + 4, 1, 7, '#c6ccd4'); R_(x - 3, y + 11, 3, 1, '#4a4a54'); } }
    if (right) { R_(x + T - 2, y, 2, T, '#2c2a32'); if (d === 1) { R_(x + T, y + 5, 4, 5, '#9aa2ac'); R_(x + T + 4, y + 4, 1, 7, '#c6ccd4'); R_(x + T, y + 11, 3, 1, '#4a4a54'); } }
    return true;
  }

  // the coal heap in the tender: black lumps with a few shiny edges (the part you walk up to reach the flag)
  function drawCoalTile(w, d, c, r, x, y) {
    R_(x, y, T, T, '#1b1b22');
    for (let i = 0; i < 6; i++) { const lx = x + ((i * 5 + c * 3 + r * 7) % 13), ly = y + ((i * 7 + c * 5 + r * 3) % 12), lw = 3 + ((i + c + r) % 3); R_(lx, ly, lw, 3, '#2b2b35'); R_(lx, ly, lw, 1, '#4a4a58'); R_(lx + 1, ly + 1, 1, 1, '#8a8a9a'); }
    if (d === 0) { R_(x, y, T, 3, '#26262f'); for (let i = 0; i < 4; i++) { const lx = x + i * 4 + ((c + i) % 2), lh = 1 + ((c * 3 + i) % 3); R_(lx, y - lh, 3, lh + 1, '#2b2b35'); R_(lx, y - lh, 3, 1, '#5a5a68'); } }
    return true;
  }

  // the bottom row of the locomotive: the chassis, small wheels under the tender, three big red driving wheels joined by a rod, a small front wheel, and the rail
  function drawLocoUnder(w, c, r, x, y, lc) {
    const hi = '#8088a6', red = '#b0302a';
    R_(x, y, T, T, '#16161c'); R_(x, y, T, 3, '#2a2c3a'); R_(x, y, T, 1, '#505673');            // the frame
    if (w.tileAt(c - 1, r) === 0 && lc === 0) R_(x, y, 2, T, '#0c0c10');
    const wheel = (cx, rad) => {
      const cy = y + 14 - rad;
      for (let i = 0; i < rad * 2; i++) { const dy = rad - i - 0.5, hw = Math.round(Math.sqrt(Math.max(0, rad * rad - dy * dy))); R_(cx - hw, cy - rad + i, hw * 2, 1, i < 2 ? '#e0584c' : red); }
      R_(cx - 1, cy - 1, 3, 3, '#3e4358'); R_(cx, cy, 1, 1, '#c8c8d4');
      if (rad >= 7) { R_(cx - rad + 2, cy, 1, 1, '#3a0e0c'); R_(cx + rad - 3, cy, 1, 1, '#3a0e0c'); R_(cx, cy - rad + 2, 1, 1, '#3a0e0c'); R_(cx, cy + rad - 3, 1, 1, '#3a0e0c'); }
    };
    if (lc >= 6 && lc <= 10) R_(x, y + 5, T, 2, '#9a9aa6');                                      // the side rod joining the driving wheels
    if (lc === 1 || lc === 3) wheel(x + 8, 6);                                                    // tender wheels
    else if (lc === 6 || lc === 8 || lc === 10) wheel(x + 8, 8);                                  // driving wheels
    else if (lc === 12) wheel(x + 8, 5);                                                          // the little front wheel
    R_(x, y + 14, T, 2, '#7a7a88'); R_(x, y + 14, T, 1, '#a8a8b8');                              // the rail
  }

  // the steam locomotive at the end of the train level: coal tender (lc 0-3), cab (4-7), boiler (8-12) with brass bands, a dome, a chimney
  function drawLocoTile(w, d0, c, r, x, y, lc, car, bottom) {
    const rr = r - (w.level.rows - 3);                 // 0 = the roof you run on, 1 = the body, 2 = the wheels and the rail
    const blk = '#3a3f52', hi = '#8088a6', brass = '#d8a838', brassD = '#9a7420', red = '#b0302a';
    const tender = lc <= 3, cab = lc >= 4 && lc <= 7;
    if (rr === 0) {                                     // the top you run on
      R_(x, y, T, T, blk); R_(x, y, T, 2, hi); R_(x, y + 2, T, 1, '#16161c');
      if (tender) {
        R_(x, y, T, 1, '#6a6a78');
        for (let i = 0; i < 5; i++) { const lw = 3 + ((c * 7 + i * 5) % 4), lx = x + ((i * 4 + c * 3) % 13); R_(lx, y - 1 - ((i + c) % 3), lw, 2 + ((i + c) % 3), '#14141a'); R_(lx + 1, y - 1 - ((i + c) % 3), 1, 1, '#5a5a66'); }   // lumps of coal
      } else if (cab) { R_(x, y, T, 3, '#505673'); R_(x, y, T, 1, '#6a6a78'); if (lc === 4) R_(x, y, 2, T, '#16161c'); }
      else { R_(x, y, T, 1, '#6a6a78'); }
      R_(x, y + 3, T, 13, blk);
      if (lc === 9 || lc === 6 + 6) { /* brass band is drawn below as well */ }
      // things standing on the boiler, drawn behind the player: dome, whistle, chimney (with steam)
      if (lc === 11) { for (let i = 0; i < 8; i++) { const hw = Math.round(Math.sqrt(64 - i * i * 1.0)); R_(x + 8 - hw + 2, y - 8 + i, hw * 2, 1, i < 2 ? '#f0cc60' : brass); } R_(x + 2, y - 1, 16, 1, brassD); }
      if (lc === 10) {                                  // the chimney now stands on the far side of the flag pole
        R_(x + 3, y - 30, 10, 30, blk); R_(x + 4, y - 30, 2, 30, hi); R_(x + 1, y - 34, 14, 5, blk); R_(x + 2, y - 34, 12, 1, '#6a6a78');
        R_(x + 3, y - 12, 10, 2, brass); R_(x + 3, y - 14, 10, 1, brassD);
        for (let i = 0; i < 5; i++) {                  // steam puffs drifting up and sideways
          const t = ((tickN * 0.6 + i * 24) % 120) / 120, px = x + 8 + t * 22 + Math.sin(i * 2 + tickN * 0.05) * 3, py = y - 36 - t * 46, rr = 3 + t * 7;
          ctx.save(); ctx.globalAlpha = 0.75 * (1 - t); ctx.fillStyle = '#e8e8ee'; ctx.beginPath(); ctx.arc(px, py, rr, 0, 6.3); ctx.fill(); ctx.restore();
        }
      }
      return true;
    }
    // sides
    if (rr >= 2) { drawLocoUnder(w, c, r, x, y, lc); return true; }
    R_(x, y, T, T, blk);
    R_(x, y, T, 1, '#16161c');
    if (tender) {
      R_(x + 1, y + 2, 14, 10, '#454b62'); R_(x + 1, y + 2, 14, 1, hi); R_(x + 7, y + 2, 1, 10, '#1c1c24');
      R_(x + 2, y + 5, 1, 1, '#6a6a78'); R_(x + 12, y + 8, 1, 1, '#6a6a78'); R_(x, y + 12, T, 1, red); R_(x, y + 13, T, 1, brassD);
      if (lc === 1) { R_(x + 3, y + 4, 10, 4, '#c8b060'); R_(x + 4, y + 5, 8, 2, '#26262e'); }     // little name plate
    } else if (cab) {
      R_(x, y, T, T, '#3e4358');
      if (lc === 5 || lc === 6) { R_(x + 2, y + 2, 12, 8, brass); R_(x + 3, y + 3, 10, 6, '#f2c874'); R_(x + 3, y + 3, 10, 1, '#fff0b8'); R_(x + 8, y + 3, 1, 6, brassD); }
      else { R_(x + 3, y + 3, 10, 7, '#4a5068'); R_(x + 3, y + 3, 10, 1, hi); }
      R_(x, y + 11, T, 1, red); R_(x, y + 12, T, 1, brassD);
      if (lc === 4) R_(x, y, 2, T, '#16161c');
    } else {
      R_(x, y + 1, T, 11, '#424860'); R_(x, y + 1, T, 1, hi);
      for (let i = 1; i < T; i += 4) R_(x + i, y + 3, 1, 1, '#6a6a78');
      if (lc === 10 || lc === 12) { R_(x + 5, y, 6, T - 3, brass); R_(x + 5, y, 1, T - 3, '#f0cc60'); R_(x + 10, y, 1, T - 3, brassD); }       // brass bands round the boiler
      if (lc === 8) { R_(x + 4, y + 3, 8, 5, '#16161c'); R_(x + 6, y + 4, 4, 3, '#f2c874'); }                                          // a lamp / gauge
      R_(x, y + 11, T, 1, red); R_(x, y + 12, T, 1, brassD);
    }
    R_(x, y + 13, T, 3, '#16161c');                                                  // running board
    if (lc === 12 && w.tileAt(c + 1, r) === 0) { R_(x + T - 3, y + 2, 3, 11, '#16161c'); R_(x + T - 5, y + 5, 2, 5, brass); }
    if (lc === 0 && w.tileAt(c - 1, r) === 0) { R_(x, y, 2, T, '#16161c'); if (rr === 1) { R_(x - 4, y + 5, 4, 5, '#9aa2ac'); R_(x - 5, y + 4, 1, 7, '#c6ccd4'); } }
    return true;
  }

  // electric wire hazard: a jagged bolt between the two electrodes of the tile, redrawn every few frames, plus a flickering glow
  function drawArc(c, r) {
    const x0 = c * T - cam + 4.5, x1 = c * T - cam + 12.5, y0 = r * T + 3, ph = (tickN >> 1) + c * 7;
    if (x1 < -4 || x0 > VW + 4) return;
    const rnd = (k) => { const v = Math.sin(ph * 12.9898 + k * 78.233 + c * 3.1) * 43758.5453; return v - Math.floor(v); };
    const on = rnd(99) > 0.12;                                      // now and then a frame with no bolt = it really flickers
    glow(x0 - 0.5, y0, 5, 0.3 + rnd(98) * 0.2, '115,239,247'); glow(x1 + 0.5, y0, 5, 0.3 + rnd(97) * 0.2, '115,239,247');
    if (!on) return;
    const pts = [[x0, y0]];
    for (let k = 1; k < 6; k++) pts.push([x0 + (x1 - x0) * k / 6, y0 + (rnd(k) - 0.5) * 9 + (k === 3 ? 2 : 0)]);
    pts.push([x1, y0]);
    ctx.save(); ctx.lineJoin = 'miter';
    ctx.strokeStyle = 'rgba(115,239,247,0.55)'; ctx.lineWidth = 3; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke();
    if (rnd(50) > 0.45) {                                          // a side branch
      const b = pts[2 + Math.floor(rnd(51) * 3)];
      ctx.strokeStyle = 'rgba(190,250,255,0.9)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(b[0] + (rnd(52) - 0.5) * 8, b[1] - 3 - rnd(53) * 5); ctx.stroke();
    }
    ctx.restore();
    if (rnd(60) > 0.82) addParts(x0 + cam + 4, y0 - 2, 1, '#9ff4ff', 0.9, 0.3);       // a stray spark
  }
  // murky sewage in the pits: a translucent green body with a wavy surface, a few bubbles and a slow shimmer (drawn behind the walkway)
  function drawMurk() {                                    // level 12: dirty brown-green pit water with an oil sheen and floating rubbish
    const top = 200;
    ctx.fillStyle = 'rgba(74,68,38,0.94)'; ctx.fillRect(0, top, VW, VH - top);
    ctx.fillStyle = 'rgba(38,34,20,0.6)'; ctx.fillRect(0, top + 9, VW, VH - top - 9);
    for (let x = 0; x < VW; x += 2) {
      const wy = top + Math.round(Math.sin((x + cam) * 0.08 + tickN * 0.05) * 1.5 + Math.sin((x + cam) * 0.21 - tickN * 0.08) * 0.8);
      ctx.fillStyle = '#9c9458'; ctx.fillRect(x, wy, 2, 1);
      ctx.fillStyle = '#625a34'; ctx.fillRect(x, wy + 1, 2, 1);
      if (((x + cam) * 3 + Math.round(tickN * 0.3)) % 41 < 7) { ctx.fillStyle = 'rgba(140,96,200,0.45)'; ctx.fillRect(x, wy + 2, 2, 1); ctx.fillStyle = 'rgba(80,190,170,0.35)'; ctx.fillRect(x, wy + 3, 2, 1); }   // oil sheen
    }
    for (let i = 0; i < 9; i++) {                           // rubbish bobbing on the surface (it drifts with the level)
      const bx = (((i * 97 + 30) - cam * 0.8) % 440 + 440) % 440 - 28, by = top - 1 + Math.round(Math.sin(tickN * 0.05 + i * 1.9) * 1.2);
      if (i % 3 === 0) { ctx.fillStyle = '#1c1c26'; ctx.fillRect(Math.round(bx), by - 3, 7, 4); ctx.fillStyle = '#4c4e60'; ctx.fillRect(Math.round(bx) + 1, by - 3, 3, 1); }        // a bag
      else if (i % 3 === 1) { ctx.fillStyle = '#9cc8e8'; ctx.fillRect(Math.round(bx), by - 2, 6, 2); ctx.fillStyle = '#d8eefc'; ctx.fillRect(Math.round(bx) + 1, by - 2, 2, 1); }         // a bottle
      else { ctx.fillStyle = '#c0483c'; ctx.fillRect(Math.round(bx), by - 2, 4, 3); ctx.fillStyle = '#e8d0c0'; ctx.fillRect(Math.round(bx), by - 2, 4, 1); }                         // a can
    }
    for (let i = 0; i < 6; i++) {                           // bubbles that rise and pop
      const t = ((tickN * 0.4 + i * 41) % 60) / 60, bx = ((i * 127 + 36) % 384 + 384 - (cam * 0.5) % 384) % 384, by = VH - 4 - t * 20;
      ctx.fillStyle = 'rgba(190,190,120,' + (0.6 * (1 - t)) + ')'; ctx.fillRect(Math.round(bx), Math.round(by), 2, 2);
    }
  }
  function drawSewage() {
    const top = 200;
    ctx.fillStyle = 'rgba(34,86,44,0.9)'; ctx.fillRect(0, top, VW, VH - top);
    ctx.fillStyle = 'rgba(20,52,30,0.55)'; ctx.fillRect(0, top + 10, VW, VH - top - 10);
    for (let x = 0; x < VW; x += 2) {
      const wy = top + Math.round(Math.sin((x + cam) * 0.09 + tickN * 0.06) * 1.5 + Math.sin((x + cam) * 0.23 - tickN * 0.09) * 0.8);
      ctx.fillStyle = '#7cc45a'; ctx.fillRect(x, wy, 2, 1);
      ctx.fillStyle = '#4c8a3c'; ctx.fillRect(x, wy + 1, 2, 1);
    }
    for (let i = 0; i < 7; i++) {                          // bubbles that rise and pop
      const t = ((tickN * 0.4 + i * 37) % 60) / 60, bx = ((i * 131 + 40) % 384 + 384 - (cam * 0.5) % 384) % 384, by = VH - 4 - t * 22;
      ctx.fillStyle = 'rgba(160,220,120,' + (0.7 * (1 - t)) + ')'; ctx.fillRect(Math.round(bx), Math.round(by), 2, 2);
    }
  }
  const SOLID_FRAME = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 7, 9: 8, 10: 9 };    // tile id -> frame in tiles.png (the garbage heap, id 10, alternates with frame 10 on odd columns)

  function drawWorld(w, drawPlayerToo) {
    const sx = shake > 0 && OPT.shake ? Math.round((Math.random() - 0.5) * 4) : 0;
    ctx.save(); ctx.translate(sx, 0);
    drawBackground(cam);
    if (w.viper) drawViperBack(w);
    if (w.cow) drawCowBack(w);                                                // the cow god and his six arms (in the background)                                            // the charmer, then the basket's rim in front of him
    if (w.sky) drawSkyClouds();
    if (LA && LA.water) { if (LA.water === 'murky') drawMurk(); else drawSewage(); }
    if (w.waterSecret && !w.waterSecret.got) {                       // the serpent lurking in one of the pits (Trash Mahal): his head bobs out of the water
      const ws = w.waterSecret, ss = SH('seaserpent'), cx = (ws.c0 + ws.c1 + 1) * 8 - cam;
      if (ss && cx > -40 && cx < VW + 40) {
        const by = 222 + Math.round(Math.sin(w.t * 0.05) * 3);
        glow(cx, by - ss.fh / 2, 26, 0.25 + 0.1 * Math.sin(w.t * 0.1), '120,200,255');
        sheetFrame('seaserpent', 0, cx - ss.fw / 2, by - ss.fh, Math.sin(w.t * 0.012) < 0);
        for (let k = 0; k < 4; k++) { const ph = (w.t * 0.05 + k * 0.25) % 1; sparkle(cx + Math.cos(k * 2.1) * 16, by - 14 - ph * 30, Math.sin(ph * Math.PI), k % 2 ? '#ffffff' : '#9fe0ff'); }
      }
    }

    // saws sit BEHIND the ground so they look like they come out of it
    w.saws.forEach((s) => {
      ctx.fillStyle = '#333c57';
      if (s.axis === 'x') ctx.fillRect(Math.round(s.cx - s.range - cam), Math.round(s.cy) - 1, Math.round(s.range * 2), 2);
      else ctx.fillRect(Math.round(s.cx - cam) - 1, Math.round(s.cy - s.range), 2, Math.round(s.range * 2));
      sheetFrame('objects', 5 + ((w.t >> 2) & 1), s.x - 8 - cam, s.y - 8);
    });

    // swinging traps: a beam, a rope (vine / chain) and the weight on the end
    w.swings.forEach((s) => {
      const k = SWING_LOOK[s.kind] || SWING_LOOK.ball, px = Math.round(s.px - cam), py = Math.round(s.py), bx = Math.round(s.x - cam), by = Math.round(s.y);
      ctx.fillStyle = k.beam; ctx.fillRect(px - 9, py - 4, 18, 4); ctx.fillStyle = k.beamHi; ctx.fillRect(px - 9, py - 4, 18, 1); ctx.fillStyle = '#1a1c2c'; ctx.fillRect(px - 9, py, 18, 1);
      const dx = bx - px, dy = by - py, n = Math.max(3, Math.round(Math.hypot(dx, dy) / 4));
      for (let i = 0; i <= n; i++) {                                                           // the rope: little links / vine segments
        const f = i / n, lx = Math.round(px + dx * f), ly = Math.round(py + dy * f);
        ctx.fillStyle = i % 2 ? k.rope : k.ropeHi; ctx.fillRect(lx - 1, ly - 1, 2, 3);
      }
      ctx.fillStyle = '#1a1c2c'; ctx.fillRect(px - 1, py, 3, 2);
      if (s.kind === 'log') { sheetFrame('objects', 5 + ((w.t >> 2) & 1), bx - 8, by - 8); return; }
      ctx.fillStyle = '#1a1c2c'; ctx.beginPath(); ctx.arc(bx, by, 7.5, 0, 7); ctx.fill();                                // the weight: a dark ball with a lit side and short spikes
      ctx.fillStyle = k.body; ctx.beginPath(); ctx.arc(bx, by, 6, 0, 7); ctx.fill();
      ctx.fillStyle = k.hi; ctx.beginPath(); ctx.arc(bx - 2, by - 2, 2.6, 0, 7); ctx.fill();
      ctx.fillStyle = '#1a1c2c';
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + s.th * 0.5 + w.t * 0.02, sx = bx + Math.cos(a) * 7, sy = by + Math.sin(a) * 7; ctx.fillRect(Math.round(sx) - 1, Math.round(sy) - 1, 2, 2); ctx.fillStyle = k.spk; ctx.fillRect(Math.round(bx + Math.cos(a) * 8.5), Math.round(by + Math.sin(a) * 8.5), 1, 1); ctx.fillStyle = '#1a1c2c'; }
    });

    // tiles
    const c0 = Math.max(0, Math.floor(cam / T)), c1 = Math.min(w.cols - 1, c0 + Math.ceil(VW / T) + 1);
    for (let r = 0; r < w.rows; r++) for (let c = c0; c <= c1; c++) {
      const id = w.tiles[r * w.cols + c];
      if (!id) continue;
      let ox = 0;
      if (id === TILE.CRUMBLE) {
        const s = w.crumbleAt(c, r);
        if (s && s.state === 'gone') continue;
        if (s && s.state === 'shake') ox = (w.t & 2) ? -1 : 1;
      } else if (id === TILE.PLATE) {
        const t = w.trapAt(c, r);
        if (t && t.state === 'warn') ox = (w.t & 2) ? -1 : 1;
      }
      if (id === TILE.SPIKES && w.chase) {                                  // icicles in the runner level: a dark halo and a drop shadow so they stand out from the snowy background
        const hx = c * T - cam + 8, hy = r * T + 11, gr = ctx.createRadialGradient(hx, hy, 1, hx, hy, 15);
        gr.addColorStop(0, 'rgba(8,12,38,0.6)'); gr.addColorStop(1, 'rgba(8,12,38,0)'); ctx.fillStyle = gr; ctx.fillRect(hx - 15, hy - 15, 30, 30);
        ctx.fillStyle = 'rgba(8,12,38,0.5)'; ctx.beginPath(); ctx.ellipse(hx + 1, r * T + 15, 8, 2, 0, 0, 7); ctx.fill();
        ctx.save(); ctx.filter = 'brightness(0)'; ctx.globalAlpha = 0.6; sheetFrame('tiles', SOLID_FRAME[id], c * T - cam + 2, r * T + 1, false, T, T);
        ctx.globalAlpha = 0.7; for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1]]) sheetFrame('tiles', SOLID_FRAME[id], c * T - cam + ox, r * T + oy, false, T, T); ctx.restore();   // + a thin dark edge
      }
      if (!((id === TILE.GRASS || id === TILE.DIRT) && LA && LA.cars && drawCarTile(w, id, c, r, c * T - cam, r * T))) sheetFrame('tiles', id === TILE.GARBAGE && (c & 1) ? 10 : SOLID_FRAME[id], c * T - cam + ox, r * T, false, T, T);
      if (id === TILE.SPIKES && LA && LA.electric) drawArc(c, r);
    }

    // pop-up spikes rising out of trap plates
    const ts = SH('tiles');
    w.traps.forEach((t) => {
      if (t.h <= 0) return;
      const k = ts.fh / 16, h = Math.round(t.h);
      ctx.drawImage(ts.img, 4 * ts.fw, (16 - h) * k, ts.fw, h * k, Math.round(t.col * T - cam), t.row * T - h, T, h);
    });
    // little warning sparks on a trap that is about to fire
    w.traps.forEach((t) => { if (t.state === 'warn' && (w.t & 4)) { ctx.fillStyle = COL.red; ctx.fillRect(Math.round(t.col * T - cam + 6), t.row * T - 3, 4, 2); } });

    // checkpoints
    w.checkpoints.forEach((cp) => {
      const top = cp.gy / T - 2;
      sheetFrame('objects', cp.active ? 1 : 0, cp.x - cam, top * T);
      sheetFrame('objects', 2, cp.x - cam, (top + 1) * T);
    });

    // goal pole
    if (w.goal) {
      const gl = w.goal, x = gl.col * T - cam;
      for (let r = gl.topRow; r < gl.gy / T; r++) sheetFrame('objects', 2, x, r * T);
      sheetFrame('objects', 2, x, (gl.topRow - 1) * T);
      drawFlag(flagKindFor(levelIndex), x + 8, (gl.topRow - 1) * T + 1, w.t);
    }

    // coins
    w.coins.forEach((c) => {
      if (c.got || c.x - cam < -T || c.x - cam > VW) return;
      if (c.bonus) goldPoop(c.x - cam + T / 2, c.y + T / 2, w.t, c.i); else pickup(c.x - cam, c.y, w.t, c.i);
    });

    // visas (shield power-up): a soft golden halo, the book, and twinkling stars around it
    w.powerups.forEach((q, qi) => {
      if (q.got || q.x - cam < -20 || q.x - cam > VW + 20) return;
      const cx = q.x + q.w / 2 - cam, cy = q.y + q.h / 2, pulse = 0.5 + 0.5 * Math.sin(w.t * 0.12 + qi);
      if (q.kind === 'blaster') {                                   // the golden poop
        glow(cx, cy, 18 + pulse * 3, 0.45 + pulse * 0.2, '255,210,70');
        goldPoop(cx, cy, w.t, qi);
        for (let k = 0; k < 5; k++) {
          const ph = (w.t * 0.045 + k * 0.2 + qi * 0.37) % 1, ang = k * 2.4 + qi, rad = 8 + (k % 3) * 3;
          sparkle(cx + Math.cos(ang) * rad, cy + Math.sin(ang * 1.3) * (rad - 1), Math.sin(ph * Math.PI), k % 2 ? '#fff6c8' : '#ffd23f');
        }
        return;
      }
      if (q.kind === 'secret') {                                    // a secret fella: floats and faces the way he drifts
        const sp = ((collList().find((c) => c.id === q.id) || {}).sprite) || q.id;
        glow(cx, cy, 20 + pulse * 4, 0.4 + pulse * 0.2, '255,230,120');
        sheetFrame(sp, 0, cx - SH(sp).fw / 2, cy - SH(sp).fh / 2 + Math.sin(w.t * 0.1) * 1.5, Math.cos(w.t * 0.028 + q.ph) < 0);
        for (let k = 0; k < 6; k++) { const ph = (w.t * 0.05 + k * 0.17) % 1, ang = k * 2.1; sparkle(cx + Math.cos(ang) * (10 + k % 3 * 3), cy + Math.sin(ang * 1.3) * 11, Math.sin(ph * Math.PI), k % 2 ? '#ffffff' : '#ffe14a'); }
        return;
      }
      glow(cx, cy, 16 + pulse * 3, 0.38 + pulse * 0.17, '255,214,120');
      sheetFrame('power', 0, cx - SH('power').fw / 2, cy - SH('power').fh / 2);
      for (let k = 0; k < 5; k++) {
        const ph = (w.t * 0.045 + k * 0.2 + qi * 0.37) % 1;                                  // each star lives 0..1
        const ang = k * 2.4 + qi, rad = 8 + (k % 3) * 3;
        sparkle(cx + Math.cos(ang) * rad, cy + Math.sin(ang * 1.3) * (rad - 1), Math.sin(ph * Math.PI), k % 2 ? '#fff6c8' : '#ffcd75');
      }
    });

    // thrown poops
    w.shots.forEach((s) => {
      const x = Math.round(s.x - cam), y = Math.round(s.y);
      ctx.fillStyle = '#4a2c14'; ctx.fillRect(x - 1, y + 2, 8, 5); ctx.fillRect(x, y, 6, 3); ctx.fillRect(x + 2, y - 2, 3, 2);
      ctx.fillStyle = '#8b5a2b'; ctx.fillRect(x, y + 3, 6, 3); ctx.fillRect(x + 1, y + 1, 4, 2); ctx.fillRect(x + 3, y - 1, 1, 1);
      ctx.fillStyle = '#c98d4a'; ctx.fillRect(x + 1, y + 3, 2, 1);
    });

    // toxic drips from the ceiling pipes (bright acid green so they don't read as the background sewage)
    if (LA && w.drips) w.drips.forEach((d) => {
      const x = Math.round(d.x - cam);
      if (x < -20 || x > VW + 20) return;
      const k = (w.t + d.phase) % d.period, y = Math.round(d.y);
      ctx.fillStyle = '#2f3a38'; ctx.fillRect(x - 5, d.top - 3, 10, 5); ctx.fillStyle = '#566664'; ctx.fillRect(x - 5, d.top - 3, 10, 1);   // nozzle
      ctx.fillStyle = '#9cff3c';
      if (d.state === 'warn') {                                         // goo gathers: the drop swells, then trembles just before it lets go
        const t = Math.min(1, k / 50), sz = 2 + Math.round(t * 5), sh = k > 36 ? ((k >> 1) & 1) : 0;
        ctx.fillStyle = '#5fcf30'; ctx.fillRect(x - 2 + sh, d.top + 2, 4, sz);
        ctx.fillStyle = '#9cff3c'; ctx.fillRect(x - 3 + sh, d.top + sz - 1, 6, 4); ctx.fillRect(x - 2 + sh, d.top + sz + 3, 4, 1);
        ctx.fillStyle = '#e8ffb0'; ctx.fillRect(x - 2 + sh, d.top + sz, 2, 2);
        if (k > 36) { ctx.fillStyle = 'rgba(160,255,60,0.22)'; ctx.fillRect(x - 6, d.top, 12, sz + 8); }
      } else if (d.state === 'fall') {
        ctx.fillStyle = 'rgba(160,255,60,0.18)'; ctx.fillRect(x - 8, y - 12, 16, 26);                                   // glow
        ctx.fillStyle = 'rgba(160,255,60,0.35)'; ctx.fillRect(x - 5, y - 8, 10, 18);
        ctx.fillStyle = '#5fcf30'; ctx.fillRect(x - 1, y - 14, 2, 8);                                                  // trail
        ctx.fillStyle = '#9cff3c'; ctx.fillRect(x - 4, y - 5, 8, 9); ctx.fillRect(x - 3, y - 8, 6, 3); ctx.fillRect(x - 2, y - 10, 4, 2); ctx.fillRect(x - 3, y + 4, 6, 1);
        ctx.fillStyle = '#e8ffb0'; ctx.fillRect(x - 3, y - 4, 2, 4);
      } else if (d.state === 'splat') {
        const t = 14 - d.splat;
        if (!d.wet) { ctx.fillRect(x - 5 - t, d.floor - 2, 5 + t, 2); ctx.fillRect(x, d.floor - 2, 5 + t, 2); }
        ctx.fillRect(x - 3 - (t >> 1), d.floor - 4 - (t >> 1), 2, 2); ctx.fillRect(x + 1 + (t >> 1), d.floor - 4 - (t >> 1), 2, 2);
      }
    });

    if (w.vents && w.vents.length) drawVents(w);

    // hockey pucks flying down their lanes (and the warning that comes first)
    if (w.pucks) w.pucks.forEach((d) => {
      const k = (w.t + d.phase) % d.period;
      const sx = (d.dir > 0 ? d.c0 * T : d.c1 * T + T) - cam, y = d.row * T + 4;
      if (d.state === 'warn' && sx > -20 && sx < VW + 20) {
        const on = (w.t >> 2) & 1;
        ctx.fillStyle = on ? 'rgba(255,70,60,0.35)' : 'rgba(255,70,60,0.12)'; ctx.fillRect(Math.round(Math.min(sx, sx - d.dir * (d.c1 - d.c0 + 1) * T * 0.5)), y + 1, Math.round((d.c1 - d.c0 + 1) * T * 0.5), 6);
        if (on) text('!', Math.round(sx - d.dir * 8), y - 2, { color: COL.red, align: 'center' });
      }
      if (d.state === 'fly') drawPuck(d.x - cam, d.y, d.dir, false);
    });

    // enemies
    w.enemies.forEach((e) => {
      if (e.dead) return;
      if (e.kind === 'walker' && e.voice && A.sheets.sitter) {                // a seated guy
        const cx = e.x + e.w / 2, bottom = e.y + e.h + 1, s = SH('sitter');
        if (e.squish > 0) sheetFrame('sitter', e.voice - 1, cx - 14 - cam, bottom - 9, false, 28, 9);
        else sheetFrame('sitter', e.voice - 1, cx - s.fw / 2 - cam, bottom - s.fh - ((w.t >> 5) & 1), false);       // sways up and down a pixel
      } else if (e.kind === 'walker') {
        const wn = e.rare ? (((collList().find((c) => c.id === e.rare) || {}).sprite) || 'walker') : 'walker';      // a rare walker has his own picture (walk A | walk B | squished)
        if (e.rare && e.rare !== 'railfella' && !e.squish) glow(e.x + e.w / 2 - cam, e.y + e.h / 2, 14, 0.3, '255,226,110');
        if (e.squish > 0) character(wn, 2, e.x + e.w / 2, e.y + e.h, false);
        else if (e.hit > 0 && ((w.t >> 1) & 1)) { ctx.save(); ctx.globalAlpha = 0.45; character(wn, (w.t >> 4) & 1, e.x + e.w / 2, e.y + e.h, e.dir < 0); ctx.restore(); }   // just dinged: blinks
        else character(wn, (w.t >> 4) & 1, e.x + e.w / 2, e.y + e.h, e.dir < 0);
      } else if (e.kind === 'thrower') {
        drawThrower(w, e);
      } else {
        const s = SH('flyer');
        sheetFrame('flyer', (w.t >> 3) & 1, e.x + e.w / 2 - s.fw / 2 - cam, e.y + e.h / 2 - s.fh / 2, e.dir < 0);
      }
    });

    if (w.tossed && w.tossed.length) drawTossed(w);
    if (w.sky) drawSky(w);
    if (w.chase) { drawBear(w); drawBuddy(w); }
    if (w.dodge) drawDodge(w);
    if (w.viper) { drawViperDust(w); drawViper(w); }
    if (w.cow) drawCowFists(w);
    if (w.boss) drawBoss(w);
    if (w.eye) drawEye(w);
    if (w.carpet && w.carpet.state !== 'gone') drawCarpetPickup(w);
    if (drawPlayerToo) drawPlayer(w);
    if (w.viper) drawViperVenom(w);
    if (w.cow) drawCowFx(w);
    if (w.dodge) drawDodgeTires(w);
    if (w.boss) drawBossProj(w);
    drawLasers(w);
    if (w.boss && w.bossCfg.type === 'rat') drawFlood(w);

    if (LA && LA.snowfall) {                                                 // falling snow (screen space, drifting with the wind)
      for (let i = 0; i < 80; i++) {
        const sp = 0.45 + (i % 4) * 0.22, fx = ((i * 137.5 + tickN * 0.22 * (1 + (i % 3) * 0.35) + Math.sin(tickN * 0.02 + i) * 7) % (VW + 16) + VW + 16) % (VW + 16) - 8, fy = (i * 53 + tickN * sp) % (VH + 8);
        ctx.fillStyle = 'rgba(255,255,255,' + (0.55 + (i % 3) * 0.15) + ')'; ctx.fillRect(Math.round(fx), Math.round(fy), (i % 5 === 0) ? 2 : 1, (i % 5 === 0) ? 2 : 1);
      }
    }
    if (w.chase) {                                                           // danger: the screen edge goes red while the bear is right behind you
      const d = Math.max(0, Math.min(1, (70 - (w.player.x - w.chase.bx)) / 70));
      if (d > 0 && w.status === 'playing' && !w.chase.rev) { const gr = ctx.createLinearGradient(0, 0, 90, 0); gr.addColorStop(0, 'rgba(255,40,40,' + (0.45 * d).toFixed(2) + ')'); gr.addColorStop(1, 'rgba(255,40,40,0)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, 90, VH); }
    }
    // particles + popups
    parts.forEach((p) => { ctx.fillStyle = p.color; ctx.fillRect(Math.round(p.x - cam), Math.round(p.y), 2, 2); });
    popups.forEach((p) => text(p.str, p.x - cam, p.y, { color: p.color, align: 'center' }));
    ctx.restore();
  }

  // ---- the goose boss
  function drawBoss(w) {
    const b = w.boss, im = A.boss;
    if (!b || b.state === 'dead') return;
    if (w.bossCfg.type === 'rat') { drawRat(w); return; }
    if (w.bossCfg.type === 'goalie') { drawGoalie(w); return; }
    if (w.bossCfg.type === 'invaders') { drawInvaders(w); return; }
    const flying = ['rise', 'air', 'tired', 'descend'].includes(b.state);
    const cx = Math.round(b.x + b.w / 2 - cam);
    let img = flying ? im.fly : im.ground;
    if (b.state === 'dying') img = im.ground;
    ctx.save();
    if (b.state === 'dying' && ((tickN >> 1) & 1)) ctx.globalAlpha = 0.45;
    if (!img) {                                                       // no art found: a plain stand-in so the fight still works
      ctx.fillStyle = '#8b6b4a'; ctx.fillRect(Math.round(b.x - cam), Math.round(b.y), b.w, b.h);
    } else if (flying) {
      // flap by swapping between the two pictures (no stretching, so the pixels stay crisp)
      const nf = Math.max(1, A.bossFrames.fly || 1), dw = Math.round(img.naturalWidth / nf), dh = img.naturalHeight;
      const period = b.state === 'tired' ? 22 : b.state === 'descend' ? 7 : 11;
      const fi = nf > 1 ? Math.floor(tickN / period) % nf : 0;
      const wob = b.state === 'tired' ? Math.round(Math.sin(tickN * 0.5)) : 0, dip = fi === 1 ? 2 : 0;
      ctx.drawImage(img, fi * dw, 0, dw, dh, cx - dw / 2 + wob, Math.round(b.y + b.h - dh + 4) + dip, dw, dh);
    } else {
      const dw = img.naturalWidth, dh = img.naturalHeight;
      const shake = b.state === 'startle' ? Math.round(Math.sin(tickN * 1.3) * 2) : 0;
      const step = b.state === 'grounded' ? Math.abs(Math.sin(b.t * 0.18)) * 2 : 0;
      const dy = Math.round(b.y + b.h - dh + 3 - step);
      if (b.face > 0) { ctx.translate(cx + shake + dw / 2, dy); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0); }
      else ctx.drawImage(img, cx + shake - dw / 2, dy);
    }
    if (b.flash > 0 && img) {                                          // white flash when hit
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5;
      if (flying) { const nf = Math.max(1, A.bossFrames.fly || 1), dw = Math.round(img.naturalWidth / nf); ctx.drawImage(img, 0, 0, dw, img.naturalHeight, cx - dw / 2, Math.round(b.y + b.h - img.naturalHeight + 4), dw, img.naturalHeight); }
    }
    ctx.restore();
    if (b.flash > 0 && !flying && img) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55;
      const dw = img.naturalWidth, dh = img.naturalHeight, dy = Math.round(b.y + b.h - dh + 3);
      if (b.face > 0) { ctx.translate(cx + dw / 2, dy); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0); } else ctx.drawImage(img, cx - dw / 2, dy);
      ctx.restore();
    }
    if (b.state === 'startle' && ((tickN >> 3) & 1)) text('!', cx, Math.round(b.y) - 14, { color: COL.red, align: 'center', scale: 2 });
    if (b.state === 'tired') text('...', cx, Math.round(b.y) - 12, { color: COL.cyan, align: 'center' });
  }

  // a puck: black disc with a pale rim and a motion streak. `ret` = a returned puck (golden glow)
  function drawPuck(x, y, dir, ret, gold) {
    x = Math.round(x); y = Math.round(y);
    ctx.fillStyle = ret ? 'rgba(255,220,90,0.35)' : 'rgba(200,210,230,0.25)'; ctx.fillRect(x - dir * 10 - (dir > 0 ? 0 : -0), y + 3, 10, 2);
    if (ret) { ctx.fillStyle = 'rgba(255,230,120,0.3)'; ctx.fillRect(x - 3, y - 3, 14, 14); }
    if (gold) { const pl = 0.3 + 0.2 * Math.sin(tickN * 0.4); ctx.fillStyle = 'rgba(255,215,70,' + pl + ')'; ctx.fillRect(x - 4, y - 4, 16, 16); }
    ctx.fillStyle = gold ? '#7a5a10' : '#0c0d14'; ctx.fillRect(x, y + 1, 8, 6); ctx.fillRect(x + 1, y, 6, 8);
    ctx.fillStyle = (ret || gold) ? '#ffe27a' : '#8a93ad'; ctx.fillRect(x + 1, y + 1, 6, 1); ctx.fillRect(x + 1, y + 6, 6, 1);
  }

  // ---- the Goalie (hockey boss). Sheet assets/goalie.png: 0 guard | 1 wind-up | 2 slap | 3 dazed (56x60, facing right; the game flips him)
  function drawGoalie(w) {
    const b = w.boss, s = SH('goalie');
    const cx = Math.round(b.x + b.w / 2 - cam), bottom = Math.round(b.y + b.h) + 1;
    // lane warnings: the lane flashes red just before a puck is shot down it
    if (b.marks) b.marks.forEach((m) => {
      const on = (tickN >> 2) & 1, x0 = Math.round(w.bossCfg.arena[0] * T - cam), x1 = Math.round(b.x - cam);
      ctx.fillStyle = m.gold ? (on ? 'rgba(255,214,70,0.38)' : 'rgba(255,214,70,0.14)') : (on ? 'rgba(255,70,60,0.3)' : 'rgba(255,70,60,0.1)'); ctx.fillRect(x0, Math.round(m.y), x1 - x0, 8);
      if (on) text(m.gold ? '*' : '!', x0 + 10, Math.round(m.y) - 1, { color: m.gold ? COL.yellow : COL.red, align: 'center' });
    });
    if (!s) { ctx.fillStyle = '#c33'; ctx.fillRect(Math.round(b.x - cam), Math.round(b.y), b.w, b.h); return; }
    let f = 0, dx = 0, dy = 0;
    if (b.state === 'volley') f = b.swing > 6 ? 2 : (b.swing > 0 ? 1 : ((b.vt % 60) > 40 ? 1 : 0));
    if (b.state === 'dazed' || b.state === 'dying') { f = 3; dx = Math.round(Math.sin(b.t * 0.3) * 1); }
    if (b.state === 'intro') dy = (b.t >> 3) & 1;
    ctx.save();
    if (b.state === 'dying' && ((tickN >> 1) & 1)) ctx.globalAlpha = 0.5;
    ctx.translate(cx + dx, bottom + dy); ctx.scale(-1, 1);
    const it = () => ctx.drawImage(s.img, f * s.fw, 0, s.fw, s.fh, -s.fw / 2, -s.fh, s.fw, s.fh);
    it();
    if (b.flash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55; it(); }
    ctx.restore();
    if (b.state === 'dazed') for (let k = 0; k < 3; k++) {
      const a = tickN * 0.14 + k * 2.09; ctx.fillStyle = k === 1 ? '#fff6a8' : '#ffd23f';
      ctx.fillRect(Math.round(cx + Math.cos(a) * 14) - 1, Math.round(b.y - 2 + Math.sin(a) * 3) - 1, 3, 3);
    }
  }

  // ---- THE EYE (second half of the double boss). Sheet assets/eye.png: 0 eye SHUT (shielded) | 1 eye OPEN (vulnerable), 50x50
  // the magic carpet: drops from the ceiling, then bobs and sparkles until you catch it
  function carpetImg(cx, cy, tilt, a) {
    const s = SH('carpet'); ctx.save(); ctx.translate(Math.round(cx), Math.round(cy)); ctx.rotate(tilt); if (a != null) ctx.globalAlpha = a;
    if (s) ctx.drawImage(s.img, 0, 0, s.fw, s.fh, -s.fw / 2, -s.fh / 2, s.fw, s.fh);
    else { ctx.fillStyle = '#b3262e'; ctx.fillRect(-20, -6, 40, 12); ctx.fillStyle = '#f4b41b'; ctx.fillRect(-20, -6, 40, 2); }
    ctx.restore();
  }
  function drawCarpetPickup(w) {
    const k = w.carpet, by = k.state === 'idle' ? k.y + Math.sin(k.t * 0.07) * 3 : k.y, x = k.x - cam;
    glow(x, by, 30, 0.22 + 0.08 * Math.sin(tickN * 0.2), '255,205,90');
    carpetImg(x, by, Math.sin(k.t * 0.05) * 0.08);
    for (let i = 0; i < 3; i++) sparkle(x + Math.cos(tickN * 0.05 + i * 2.1) * 26, by + Math.sin(tickN * 0.07 + i * 2.1) * 12, 0.5 + 0.5 * Math.sin(tickN * 0.2 + i * 2), i === 1 ? '#73eff7' : '#ffcd75');
  }

  function drawEye(w) {
    const E = w.eye; if (!E || E.state === 'sleep' || E.state === 'dead') return;
    const s = SH('eye'), cx = Math.round(E.x + E.w / 2 - cam), cy = Math.round(E.y + E.h / 2);
    const open = E.state === 'exposed' || E.state === 'dying';
    if (E.state === 'charge') {                                           // the red glow gathering before it fires
      const k = Math.min(1, E.t / 40), r = 8 + k * 16;
      glow(cx, cy, r, 0.25 + 0.35 * k, '255,50,40');
    }
    if (open) glow(cx, cy, 20, 0.18 + 0.08 * Math.sin(tickN * 0.3), '255,60,50');
    ctx.save(); ctx.translate(cx + (E.state === 'dying' ? Math.round(Math.sin(E.t * 0.9) * 2) : 0), cy);
    ctx.rotate(Math.sin(tickN * 0.03) * 0.07);
    const dx = (w.player.x + w.player.w / 2) - (E.x + E.w / 2);                // the art looks left: mirror it when you are on its right
    if (Math.abs(dx) > 6) E.face = dx > 0 ? 1 : -1;
    if (E.face === 1) ctx.scale(-1, 1);
    if (E.state === 'emerge' && ((tickN >> 1) & 1)) ctx.globalAlpha = 0.7;
    if (E.state === 'dying' && ((tickN >> 1) & 1)) ctx.globalAlpha = 0.55;
    const f = (open || E.state === 'charge') ? 1 : 0;
    const it = () => { if (s) ctx.drawImage(s.img, f * s.fw, 0, s.fw, s.fh, -s.fw / 2, -s.fh / 2, s.fw, s.fh); else { ctx.fillStyle = '#7a95c8'; ctx.fillRect(-17, -19, 34, 38); } };
    it();
    if (E.flash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6; it(); }
    ctx.restore();
  }

  // red lasers: bolts (small glowing darts) and beams (a thin warning line, then a thick burning beam)
  function drawLasers(w) {
    if (!w.lasers) return;
    w.lasers.forEach((q) => {
      const x = Math.round(q.x - cam), y = Math.round(q.y);
      if (q.kind === 'bolt') {
        ctx.save(); ctx.translate(x + 3, y + 3); ctx.rotate(q.a);
        ctx.fillStyle = 'rgba(255,50,40,0.28)'; ctx.fillRect(-9, -5, 20, 10);
        ctx.fillStyle = '#ff2a2a'; ctx.fillRect(-7, -2, 14, 4); ctx.fillStyle = '#ffd0d0'; ctx.fillRect(-4, -1, 9, 2);
        ctx.restore();
        return;
      }
      if (q.t < q.warn) {                                                 // warning: a thin flickering line (+ "!" ) that fills in as it gets close
        const k = q.t / q.warn, on = (tickN >> 1) & 1;
        ctx.fillStyle = 'rgba(255,60,50,' + (on ? 0.20 + 0.25 * k : 0.08) + ')'; ctx.fillRect(x, y, q.w, q.h);
        ctx.fillStyle = 'rgba(255,90,80,' + (on ? 0.9 : 0.4) + ')';
        if (q.vert) { ctx.fillRect(x + (q.w >> 1), y, 1, q.h); if (on) text('!', x + (q.w >> 1), y + 2, { color: COL.red, align: 'center' }); }
        else { ctx.fillRect(x, y + (q.h >> 1), q.w, 1); if (on) text('!', x + 8, y + (q.h >> 1) - 3, { color: COL.red, align: 'center' }); }
      } else {                                                            // firing
        const k = (q.t - q.warn) / q.fire, wob = (tickN & 1) ? 1 : 0;
        ctx.fillStyle = 'rgba(255,40,30,0.30)'; ctx.fillRect(x - 3, y - 3, q.w + 6, q.h + 6);
        ctx.fillStyle = 'rgba(255,60,50,0.75)'; ctx.fillRect(x - wob, y - wob, q.w + wob * 2, q.h + wob * 2);
        ctx.fillStyle = '#ffffff'; if (q.vert) ctx.fillRect(x + (q.w >> 2) + 1, y, q.w >> 1, q.h); else ctx.fillRect(x, y + (q.h >> 2) + 1, q.w, q.h >> 1);
        if ((tickN % 3) === 0) addParts(q.vert ? q.x + q.w / 2 : q.x + Math.random() * q.w, q.vert ? q.y + q.h - 2 : q.y + q.h / 2, 1, '#ff7a6a', 1.2, 0.4);
        if (k > 0.8) { ctx.fillStyle = 'rgba(26,28,44,' + ((k - 0.8) * 2.5) + ')'; }
      }
    });
  }

  // ---- the fake "COURSE CLEAR" panel of the double boss: it counts up like the real one, then cracks and shatters
  let fakeLines = null, shards = [];
  // the cracks: 22 long jagged cracks radiating from the middle (they run out past the panel, across the whole screen), each with forks.
  // `start` = how many frames after the first crack it begins to grow, so the network spreads in waves.
  const crackPaths = (() => {
    const paths = []; let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const walk = (a, steps, len, start, w, x, y) => {
      const pts = [[x, y]];
      for (let k = 0; k < steps; k++) { a += (rnd() - 0.5) * 1.1; x += Math.cos(a) * (len * (0.6 + rnd() * 0.8)); y += Math.sin(a) * (len * (0.6 + rnd() * 0.8)) * 0.8; pts.push([x, y]); }
      return { pts, start, w };
    };
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + rnd() * 0.25, start = Math.floor(i * 2.6);
      const main = walk(a, 17, 17, start, 2 + (i % 3 === 0 ? 1 : 0), 0, 0); paths.push(main);
      for (let b = 0; b < 2; b++) {                                          // forks
        const at = 3 + Math.floor(rnd() * 9), [fx, fy] = main.pts[at];
        paths.push(walk(a + (rnd() < 0.5 ? -1 : 1) * (0.6 + rnd() * 0.6), 7, 12, start + at * 2, 2, fx, fy));
      }
    }
    return paths;
  })();
  let crackFlash = 0;
  function fakePanelRect() { const h = 34 + fakeLines.length * 13, y = Math.round((VH - h) / 2) - 2; return { x: 60 + OX(), y, w: 264, h }; }
  function drawFakePanel() {
    if (!fakeLines || !world.fake) return;
    const t = world.fake.t, R = fakePanelRect(), last = fakeLines[fakeLines.length - 1];
    const cr = Math.max(0, t - 205), jit = t > 262 ? 4 : (t > 235 ? 3 : (t > 218 ? 2 : (t > 205 ? 1 : 0)));
    const jx = jit ? ((tickN * 7) % (jit * 2 + 1)) - jit : 0, jy = jit ? ((tickN * 5) % (jit * 2 + 1)) - jit : 0;
    ctx.save(); ctx.translate(jx, jy);
    panel(R.x, R.y, R.w, R.h);
    text(hasNext() ? 'COURSE CLEAR!' : 'YOU DID IT!', VW / 2, R.y + 9, { align: 'center', scale: 2, color: COL.yellow, shadowColor: COL.red });
    fakeLines.filter((l) => t >= l.at).forEach((l) => {
      const ly = R.y + 30 + l.i * 13;
      text(l.label, 80 + OX(), ly, { color: l.total || l.gold ? COL.yellow : COL.white });
      if (l.note) text(l.note, 214 + OX(), ly, { align: 'right', color: COL.gray });
      text(fmt(l.value), 304 + OX(), ly, { align: 'right', color: l.total ? COL.yellow : COL.white });
    });
    if (t > last.at + 20 && ((tickN >> 5) & 1)) text(practice ? 'PRESS ENTER FOR LEVEL SELECT' : hasNext() ? 'PRESS ENTER FOR LEVEL ' + (levelIndex + 2) : 'PRESS ENTER', VW / 2, R.y + R.h - 12, { align: 'center', color: COL.cyan });
    if (cr > 0) {                                                          // cracks spreading out from the middle, in waves
      const ox = R.x + R.w / 2, oy = R.y + R.h / 2, hot = t > 235;
      if (hot) { const gl = Math.min(0.55, (t - 235) / 70); ctx.fillStyle = 'rgba(255,40,30,' + gl + ')'; ctx.fillRect(ox - 22, oy - 14, 44, 28); }       // something red glowing behind it
      const stroke = (wd, col, dash) => {
        ctx.lineWidth = wd; ctx.strokeStyle = col; ctx.lineCap = 'square'; ctx.lineJoin = 'miter';
        crackPaths.forEach((cp) => {
          const grow = Math.min(1, Math.max(0, (cr - cp.start) / 34)); if (grow <= 0) return;
          const n = cp.pts.length - 1, upto = grow * n; ctx.beginPath(); ctx.moveTo(Math.round(ox + cp.pts[0][0]), Math.round(oy + cp.pts[0][1]));
          for (let k = 1; k <= Math.ceil(upto); k++) { const f = Math.min(1, upto - (k - 1)), [x0, y0] = cp.pts[k - 1], [x1, y1] = cp.pts[k]; ctx.lineTo(Math.round(ox + x0 + (x1 - x0) * f), Math.round(oy + y0 + (y1 - y0) * f)); }
          ctx.lineWidth = wd + (cp.w > 2 && wd > 1 ? 1 : 0); ctx.stroke();
        });
      };
      if (hot) stroke(6, 'rgba(255,60,40,0.45)');                          // red light leaking out of the cracks
      stroke(5, '#07080f');                                                // the crack itself
      stroke(1, 'rgba(255,255,255,0.7)');                                 // bright edge
    }
    ctx.restore();
    if (crackFlash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (crackFlash / 9 * 0.7).toFixed(2) + ')'; ctx.fillRect(0, 0, VW, VH); }
  }
  function makeShards() {
    const R = fakePanelRect(); shards = [];
    const cx = R.x + R.w / 2, cy = R.y + R.h / 2;
    for (let y = R.y; y < R.y + R.h; y += 14) for (let x = R.x; x < R.x + R.w; x += 18) {
      const w = 10 + Math.floor(Math.random() * 10), h = 8 + Math.floor(Math.random() * 8), dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) + 1;
      shards.push({ x, y, w, h, vx: dx / d * (1.5 + Math.random() * 2.5), vy: dy / d * 1.5 - 2 - Math.random() * 2, rot: 0, vr: (Math.random() - 0.5) * 0.4, c: Math.random() < 0.18 ? COL.cyan : (Math.random() < 0.5 ? '#1a1c2c' : '#2c3050') });
    }
  }
  function drawShards() {
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i]; s.vy += 0.28; s.x += s.vx; s.y += s.vy; s.rot += s.vr;
      if (s.y > VH + 20) { shards.splice(i, 1); continue; }
      ctx.save(); ctx.translate(Math.round(s.x + s.w / 2), Math.round(s.y + s.h / 2)); ctx.rotate(s.rot);
      ctx.fillStyle = s.c; ctx.fillRect(-s.w / 2, -s.h / 2, s.w, s.h); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(-s.w / 2, -s.h / 2, s.w, 1);
      ctx.restore();
    }
  }

  // ---- the Rat King (sewer boss). Sprite sheet assets/ratking.png: 0 idle | 1 charge | 2 stunned (frames 56x52, facing right)
  function drawRat(w) {
    const b = w.boss, s = SH('ratking');
    if (!s) { ctx.fillStyle = '#8b6b4a'; ctx.fillRect(Math.round(b.x - cam), Math.round(b.y), b.w, b.h); return; }
    const cx = Math.round(b.x + b.w / 2 - cam), bottom = Math.round(b.y + b.h) + 1;
    let f = 0, dx = 0, dy = 0, rot = 0;
    switch (b.state) {
      case 'startle': dy = 0; break;
      case 'roar': dx = (tickN & 2) ? -1 : 1; break;
      case 'summon': dy = -Math.abs(Math.round(Math.sin(b.t * 0.3) * 3)); break;
      case 'windup': f = 1; dx = (tickN & 2) ? -1 : 1; rot = -0.06; break;
      case 'charge': f = 1; dy = (tickN >> 2) & 1; rot = 0.06; break;
      case 'stunned': f = 2; rot = Math.sin(b.t * 0.12) * 0.09; break;
      case 'dying': f = 2; rot = Math.min(1.5, b.t * 0.03) * -b.face; break;
      case 'swim': dy = Math.round(Math.sin(tickN * 0.12) * 1.5); rot = Math.sin(tickN * 0.1) * 0.05; break;
      default: dy = (b.state === 'idle' && ((tickN >> 3) & 1)) ? -1 : 0; break;
    }
    ctx.save();
    if (b.state === 'dying' && ((tickN >> 1) & 1)) ctx.globalAlpha = 0.5;
    ctx.translate(cx + dx, bottom + dy); ctx.rotate(rot); if (b.face < 0) ctx.scale(-1, 1);
    const drawIt = () => ctx.drawImage(s.img, f * s.fw, 0, s.fw, s.fh, -s.fw / 2, -s.fh, s.fw, s.fh);
    drawIt();
    if (b.flash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55; drawIt(); }
    ctx.restore();
    if (b.state === 'windup' && ((tickN >> 2) & 1)) text('!', cx, Math.round(b.y) - 14, { color: COL.red, align: 'center', scale: 2 });
    if (b.state === 'startle' && ((tickN >> 3) & 1)) text('!', cx, Math.round(b.y) - 14, { color: COL.red, align: 'center', scale: 2 });
    if (b.state === 'charge') {                                         // speed lines
      ctx.fillStyle = 'rgba(220,210,190,0.55)';
      for (let k = 0; k < 3; k++) ctx.fillRect(cx - b.dir * (16 + ((tickN * 3 + k * 9) % 14)), bottom - 10 - k * 9, 8, 1);
    }
    if (b.state === 'stunned') {                                        // dizzy stars circling his head
      for (let k = 0; k < 3; k++) {
        const a = tickN * 0.14 + k * 2.09;
        ctx.fillStyle = k === 1 ? '#fff6a8' : '#ffd23f';
        ctx.fillRect(Math.round(cx + Math.cos(a) * 12) - 1, Math.round(b.y - 2 + Math.sin(a) * 3) - 1, 3, 3);
      }
    }
  }

  // the rising sewage of the Rat King's flood (drawn over the player so you can see you're in trouble)
  function drawFlood(w) {
    const b = w.boss; if (!b || !b.flood || b.flood.st === 'off') return;
    const f = b.flood, y = Math.round(f.y);
    if (f.st === 'warn') {                                              // the pipes rattle and the warning flashes
      if ((tickN >> 3) & 1) text(b.flood.high ? 'GET TO THE TOP!' : 'GET HIGH!', VW / 2, 52, { color: COL.red, align: 'center', scale: 2 });
      return;
    }
    if (y >= VH) return;
    ctx.fillStyle = 'rgba(38,98,46,0.72)'; ctx.fillRect(0, y, VW, VH - y);
    ctx.fillStyle = 'rgba(18,52,28,0.55)'; ctx.fillRect(0, y + 12, VW, VH - y - 12);
    for (let x = 0; x < VW; x += 2) {
      const wy = y + Math.round(Math.sin((x + cam) * 0.1 + tickN * 0.08) * 1.5 + Math.sin((x + cam) * 0.27 - tickN * 0.1));
      ctx.fillStyle = '#9cff3c'; ctx.fillRect(x, wy, 2, 1); ctx.fillStyle = '#5fcf30'; ctx.fillRect(x, wy + 1, 2, 2);
    }
    for (let i = 0; i < 9; i++) {
      const t = ((tickN * 0.5 + i * 41) % 70) / 70, bx = (i * 97 + 23) % VW, by = VH - t * (VH - y);
      if (by > y + 3) { ctx.fillStyle = 'rgba(170,240,120,' + (0.6 * (1 - t)) + ')'; ctx.fillRect(bx, Math.round(by), 2, 2); }
    }
  }

  function drawBossProj(w) {
    w.bossProj.forEach((q) => {
      const x = Math.round(q.x - cam), y = Math.round(q.y);
      if (q.kind === 'egg') {                                          // (the goose's dropping - the kind is still called 'egg' in the engine)
        const o = '#10140a', body = '#8aa22e', hi = '#c4dc58';
        ctx.fillStyle = o; ctx.fillRect(x + 2, y - 2, 2, 2); ctx.fillRect(x + 1, y, 4, 2); ctx.fillRect(x - 1, y + 2, 8, 7);
        ctx.fillStyle = body; ctx.fillRect(x + 2, y - 1, 2, 2); ctx.fillRect(x + 1, y + 1, 4, 2); ctx.fillRect(x, y + 3, 6, 5);
        ctx.fillStyle = hi; ctx.fillRect(x + 1, y + 4, 2, 2);
        ctx.fillStyle = '#f2f2e6'; ctx.fillRect(x + 3, y + 5, 2, 2); ctx.fillRect(x + 2, y + 7, 3, 1);            // the white bit on top of a goose dropping
      } else if (q.kind === 'feather') {
        const fi = A.boss && A.boss.feather;
        if (fi) {                                                       // the feather picture, turned so its tip points the way it flies
          ctx.save(); ctx.translate(x + 3, y + 3); ctx.rotate(q.rot + Math.PI / 4); ctx.imageSmoothingEnabled = false;
          ctx.drawImage(fi, -fi.width / 2, -fi.height / 2); ctx.restore();
          return;
        }
        const dx = Math.cos(q.rot), dy = Math.sin(q.rot);                      // a short stair-stepped line of pixels, pointing the way it flies
        for (let k = -3; k <= 3; k++) {
          const px = x + 2 + Math.round(dx * k * 1.8), py = y + 2 + Math.round(dy * k * 1.8);
          ctx.fillStyle = '#3a2a1c'; ctx.fillRect(px - 1, py - 1, 4, 4);
        }
        for (let k = -3; k <= 3; k++) {
          const px = x + 2 + Math.round(dx * k * 1.8), py = y + 2 + Math.round(dy * k * 1.8);
          ctx.fillStyle = k > 1 ? '#e8dcc0' : '#a58660'; ctx.fillRect(px, py, 2, 2);
        }
      } else if (q.kind === 'puck') {
        drawPuck(x, y, q.vx < 0 ? -1 : 1, q.ret, q.gold && !q.ret);
      } else if (q.kind === 'inv') {                                   // the invaders' shots: 0 toothpaste | 1 deodorant spray | 2 soap bubble | 3 body wash | 4 water drop
        // each shot is drawn as the thing it is (toothpaste tube, spray cloud, soap bubble, body-wash drop, water drop) with a dark outline that hugs its shape and a strong dark shadow behind it
        const cx = x + 2.5, cy = y + 4.5, wob = Math.round(Math.sin(tickN * 0.4 + q.seed));
        glow(cx, cy, 12, 0.62, '8,10,34');
        const circ = (px, py, r) => { ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill(); };
        const shape = (ox, oy, dark) => {
          const c = (col) => { ctx.fillStyle = dark ? '#080c28' : col; }, X = cx + ox, Y = cy + oy;
          if (q.sub === 0) {                                                     // toothpaste tube: white body, blue stripe, red cap (pointing down)
            c('#ffffff'); ctx.fillRect(X - 3, Y - 6, 7, 9); c('#4a8cff'); ctx.fillRect(X - 3, Y - 3, 7, 2); c('#e8483c'); ctx.fillRect(X - 2, Y + 3, 5, 3); c('#b8c0d0'); ctx.fillRect(X - 3, Y - 7, 7, 1);
          } else if (q.sub === 1) {                                              // deodorant: a puffy spray cloud
            c('#eef4ff'); circ(X - 3, Y + 1, 3); circ(X + 3, Y + 1, 3); circ(X, Y - 2, 3.5); circ(X, Y + 3, 3); c('#9db4d8'); ctx.fillRect(X - 1, Y - 7 + wob, 1, 1); ctx.fillRect(X + 2, Y - 8, 1, 1);
          } else if (q.sub === 2) {                                              // soap bubble
            c('#9fd0ff'); circ(X, Y, 5); if (!dark) { ctx.fillStyle = 'rgba(235,246,255,0.95)'; circ(X, Y, 3.6); ctx.fillStyle = '#ffffff'; ctx.fillRect(X - 3, Y - 3, 2, 2); }
          } else {                                                               // body wash (teal) / water (blue): a falling teardrop
            c(q.sub === 3 ? '#18b8c8' : '#4aa8ff'); circ(X, Y + 2, 4); ctx.beginPath(); ctx.moveTo(X, Y - 7); ctx.lineTo(X - 3.5, Y); ctx.lineTo(X + 3.5, Y); ctx.fill();
            if (!dark) { ctx.fillStyle = q.sub === 3 ? '#b8f4ff' : '#d4ecff'; ctx.fillRect(X - 2, Y + 1, 1, 3); }
          }
        };
        for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) shape(ox, oy, true);
        shape(0, 0, false);
      } else if (q.kind === 'goo' && q.hang > 0) {                     // still gathering on the pipe: a swelling, trembling drop with a warning streak
        const sw = Math.min(1, 1 - q.hang / 40), tr = (q.hang % 4 < 2) ? 1 : 0;
        ctx.fillStyle = 'rgba(160,255,60,' + (0.12 + 0.25 * sw) + ')'; ctx.fillRect(x + 2, y + 6, 2, 60);
        ctx.fillStyle = '#5fcf30'; ctx.fillRect(x + 2, y - 8, 2, 7);
        ctx.fillStyle = '#9cff3c'; const r = 2 + Math.round(sw * 2); ctx.fillRect(x + 3 - r + tr, y + 2 - Math.round(sw * 2), r * 2, 3 + r * 2);
        ctx.fillStyle = '#e8ffb0'; ctx.fillRect(x + 2 + tr, y + 1, 1, 2);
      } else if (q.kind === 'goo') {                                   // toxic goo shaken loose from the pipes (same look as the ceiling drips)
        ctx.fillStyle = 'rgba(160,255,60,0.3)'; ctx.fillRect(x - 3, y - 6, 12, 18);
        ctx.fillStyle = '#5fcf30'; ctx.fillRect(x + 2, y - 8, 2, 7);
        ctx.fillStyle = '#9cff3c'; ctx.fillRect(x, y - 1, 6, 8); ctx.fillRect(x + 1, y - 3, 4, 2); ctx.fillRect(x + 1, y + 7, 4, 1);
        ctx.fillStyle = '#e8ffb0'; ctx.fillRect(x + 1, y, 2, 4);
      } else if (q.acid) {
        ctx.fillStyle = '#9cff3c'; ctx.fillRect(x, y + 1, q.w, 3); ctx.fillStyle = '#e8ffb0'; ctx.fillRect(x + 2, y, q.w - 4, 1);
      } else {                                                         // splatted dropping on the floor
        ctx.fillStyle = '#8aa22e'; ctx.fillRect(x, y + 1, q.w, 3); ctx.fillStyle = '#c4dc58'; ctx.fillRect(x + 2, y, q.w - 4, 1); ctx.fillStyle = '#f2f2e6'; ctx.fillRect(x + 4, y, 4, 2);
      }
    });
  }

  // SPACE INVADERS level: the grid, the bathtub, its shower
  function drawInvaders(w) {
    const b = w.boss, s = SH('invaders'), tubS = SH('bathtub');
    if (b.state === 'sleep') return;
    if (s) for (const g of b.grid) {
      if (!g.alive) continue;
      const x = Math.round(b.gx + g.c * FR.INV.CW - cam), y = Math.round(b.gy0 + g.r * FR.INV.CH), wob = (b.state === 'wait' || b.state === 'wave') ? ((b.anim ^ (g.c & 1)) ? 0.12 : -0.12) : 0;
      ctx.save(); ctx.translate(x + 9, y + 9); ctx.rotate(wob); ctx.drawImage(s.img, g.type * 18, 0, 18, 18, -9, -9, 18, 18); ctx.restore();
    }
    if (b.state === 'dead') return;
    (b.tubs || []).forEach((t) => drawTub(w, t, tubS));
  }
  function drawTub(w, t, tubS) {
    if (t.state === 'gone') return;
    const G = w.tubGeom(t), sc = t.sc, TW = Math.round(57 * sc), TH = Math.round(64 * sc);
    const shk = (t.state === 'split') ? ((tickN & 2) ? -2 : 2) : 0;
    const x = Math.round(t.x - cam) + shk, y = Math.round(t.y), cx = Math.round(G.cx - cam);
    if (t.state === 'warn') {                                      // a thin dripping line + flashing floor mark: it is about to pour
      const k = Math.min(1, t.t / 40), sy = Math.round(G.sy);
      ctx.fillStyle = 'rgba(110,200,255,' + (0.25 + 0.2 * ((tickN >> 2) & 1)) + ')'; ctx.fillRect(cx - 1, sy, 2, w.boss.gy - sy);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.3 + 0.4 * k) + ')'; ctx.fillRect(cx - 12, w.boss.gy - 3, 24, 2);
      for (let k2 = 0; k2 < 6; k2++) { const yy = sy + ((tickN * 4 + k2 * 31) % (w.boss.gy - sy)); ctx.fillStyle = '#9ad8ff'; ctx.fillRect(cx - 1, yy, 2, 4); }
    }
    ctx.save();
    if ((t.state === 'dying' || t.state === 'burst') && ((tickN >> 1) & 1)) ctx.globalAlpha = 0.55;
    const sx = t.state === 'dying' ? Math.round(Math.sin(t.t * 0.9) * 2) : 0;
    const dr = () => { if (tubS) ctx.drawImage(tubS.img, 0, 0, tubS.fw, tubS.fh, x + sx, y, TW + (tubS.fw === 57 ? 0 : 0), TH); else { ctx.fillStyle = '#d7dde5'; ctx.fillRect(x + sx, y + 20 * sc, TW, 40 * sc); } };
    dr();
    if (t.enr && t.state !== 'dying' && tubS) { ctx.filter = 'sepia(1) saturate(7) hue-rotate(-45deg)'; ctx.globalAlpha = 0.35 + 0.25 * ((tickN >> 3) & 1); dr(); ctx.filter = 'none'; ctx.globalAlpha = 1; }          // the enraged tub pulses red (where the browser can tint)
    if (t.flash > 0 || (t.state === 'split' && ((tickN >> 2) & 1))) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6; dr(); }
    ctx.restore();
    if (t.state === 'split') {                                     // cracks across the big tub
      ctx.fillStyle = '#10141c'; const k = Math.min(1, t.t / 60);
      for (let i = 0; i < 6; i++) { const cy = y + 16 * sc + i * 9 * sc * k; ctx.fillRect(x + TW / 2 + Math.round(Math.sin(i * 2.1) * 10 * sc), Math.round(cy), 2, 6); }
    }
    if (t.state === 'pour') {                                      // the torrent
      const wd = G.wd, top = Math.round(G.sy), h = w.boss.gy - top;
      glow(cx, top + h / 2, 30, 0.12, '110,200,255');
      ctx.fillStyle = 'rgba(70,170,255,0.85)'; ctx.fillRect(cx - wd / 2, top, wd, h);
      ctx.fillStyle = 'rgba(190,235,255,0.9)'; ctx.fillRect(cx - wd / 2 + 2, top, 3, h); ctx.fillRect(cx + wd / 2 - 5, top, 2, h);
      for (let k = 0; k < 8; k++) { const yy = top + ((tickN * 7 + k * 23) % h); ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - wd / 2 + 1 + (k * 5) % (wd - 3), yy, 2, 4); }
      ctx.fillStyle = 'rgba(190,235,255,0.7)'; ctx.fillRect(cx - wd / 2 - 6, w.boss.gy - 3, wd + 12, 3);
    }
    if (t.enr && t.state !== 'dying') { ctx.fillStyle = 'rgba(255,60,60,' + (0.5 + 0.4 * ((tickN >> 3) & 1)) + ')'; ctx.fillRect(x + TW / 2 - 4, y - 8, 8, 2); ctx.fillRect(x + TW / 2 - 1, y - 12, 2, 6); }
  }

  // ---------------------------------------------------------------- the flying level (js/sky.js)
  function drawSkyClouds() {                                                  // two layers of soft clouds drifting past (parallax) so the speed shows
    [[0.35, 0.5, 9, 5], [0.7, 0.35, 5, 9]].forEach(([par, alpha, n, sz], layer) => {
      ctx.fillStyle = 'rgba(255,255,255,' + alpha + ')';
      const span = VW + 160;
      for (let i = 0; i < n; i++) {
        const x = (((i * 211 + layer * 97) - cam * par) % span + span) % span - 60, y = 28 + ((i * 67 + layer * 41) % (VH - 70)), r = sz + (i % 3) * 2;
        [[0, 0, r], [r * 1.1, -r * 0.35, r * 1.2], [r * 2.3, 0, r], [r * 1.2, r * 0.3, r * 1.1]].forEach(([dx, dy, rr]) => { ctx.beginPath(); ctx.arc(Math.round(x + dx), Math.round(y + dy), rr, 0, 7); ctx.fill(); });
      }
    });
  }
  function skyBullet(q) {                                                    // soap bars (tumbling) and soap bubbles
    const cx = Math.round(q.x + q.w / 2 - cam), cy = Math.round(q.y + q.h / 2);
    if (q.kind === 'wall' || q.kind === 'bubble') {
      const r = q.kind === 'wall' ? 5 : 4;
      const hg = ctx.createRadialGradient(cx, cy, r - 1, cx, cy, r + 6);                    // a dark soft shadow so they stand out against the white clouds
      hg.addColorStop(0, 'rgba(20,30,80,0.55)'); hg.addColorStop(1, 'rgba(20,30,80,0)'); ctx.fillStyle = hg; ctx.fillRect(cx - r - 7, cy - r - 7, 2 * r + 14, 2 * r + 14);
      ctx.fillStyle = 'rgba(110,175,245,0.75)'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
      ctx.strokeStyle = '#1c2a6e'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, r + 0.5, 0, 7); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, r - 0.5, 0, 7); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - 2, cy - 2, 2, 1);
      return;
    }
    const s = SH('skysoap');
    sheetFrame('skysoap', 0, cx - s.fw / 2, cy - s.fh / 2, (((q.x + q.y) / 7) | 0) & 1);
  }
  // the polar bear chasing you in the runner level (assets/bear.png, faces right; bobs as he runs)
  function drawBear(w) {
    const C = w.chase, s = SH('bear'), gap = w.player.x - C.bx, hop = Math.round(Math.abs(Math.sin(tickN * 0.2)) * 3), lean = Math.sin(tickN * 0.2) * 0.035;
    const rev = !!C.rev, fx = (rev ? C.rev.fx - s.fw / 2 : C.bx + 8 - s.fw) - cam, fy = C.by - s.fh + 3 - hop;      // rev: he is running AWAY from you, facing left
    if (fx > VW || fx + s.fw < -4) return;
    ctx.fillStyle = 'rgba(20,30,60,0.35)'; ctx.beginPath(); ctx.ellipse(Math.round(fx + s.fw * 0.5 + (rev ? -2 : 3)), Math.round(C.by), s.fw * 0.42, 3, 0, 0, 7); ctx.fill();
    if (C.fin && C.fin.open) {                                                // the crevasse: a dark void where the ground was
      const x0 = C.fin.cols[0] * T - cam, x1 = (C.fin.cols[1] + 1) * T - cam, y0 = 12 * T, gr = ctx.createLinearGradient(0, y0, 0, VH);
      gr.addColorStop(0, '#0b1030'); gr.addColorStop(1, '#02030c'); ctx.fillStyle = gr; ctx.fillRect(x0, y0, x1 - x0, VH - y0);
      ctx.fillStyle = '#dff2ff'; ctx.fillRect(x0 - 1, y0, 1, VH - y0); ctx.fillRect(x1, y0, 1, VH - y0);
    } else if (C.fin && C.fin.cols) {                                          // cracks spreading under his feet
      const cx0 = Math.round(C.bx - 24 - cam), k = Math.min(1, (C.fin.t - 40) / 30);
      ctx.fillStyle = '#0b1030'; for (let i = 0; i < 9; i++) { const dx = Math.round((i - 4) * 9 * k); ctx.fillRect(cx0 + dx, 12 * T + 1 + (i % 2) * 2, 2, 2 + (i % 3)); ctx.fillRect(cx0 + dx - 3, 12 * T, 6, 1); }
    }
    const shk = C.fin && C.fin.t > 40 && !C.fall ? ((tickN & 2) ? -1 : 1) : 0;
    ctx.save(); ctx.translate(Math.round(fx + s.fw * 0.5) + shk, Math.round(fy + s.fh)); ctx.rotate(C.fall ? C.fall.rot : lean); if (rev) ctx.scale(-1, 1);
    ctx.drawImage(s.img, 0, 0, s.fw, s.fh, -Math.round(s.fw * 0.5), -s.fh, s.fw, s.fh); ctx.restore();
  }
  // the buddy runs along in front of you and clears every hazard perfectly (his path is recorded in js/chase.js)
  function drawBuddy(w) {
    const b = w.buddyAt(); if (!b) return;
    const s = SH('buddy'), run = Math.abs(Math.sin(b.x * 0.09)), hop = b.air ? 0 : Math.round(run * 2), tilt = b.air ? -0.12 : Math.sin(b.x * 0.09) * 0.05;
    const dx = b.x - cam; if (dx < -20 || dx > VW + 20) return;
    ctx.save(); ctx.translate(Math.round(dx), Math.round(b.feetY + 1 - hop)); ctx.rotate(tilt);
    ctx.drawImage(s.img, 0, 0, s.fw, s.fh, -Math.round(s.fw / 2), -s.fh, s.fw, s.fh); ctx.restore();
  }
  function drawSky(w) {
    const S = w.sky;
    S.foes.forEach((f) => {
      if (f.dead || !f.active) return;
      const nm = f.type === 'bird' ? 'flyer' : f.type === 'jet' ? 'skytrainfella' : f.gold ? 'skydragon_gold' : 'skydragon', s = SH(nm), fr = f.type === 'bird' ? (w.t >> 3) & 1 : 0;
      const dx = f.x + f.w / 2 - s.fw / 2 - cam, dy = f.y + f.h / 2 - s.fh / 2 + (f.type === 'bird' ? 0 : Math.round(Math.sin(w.t * 0.12 + f.ph)));
      sheetFrame(nm, fr, dx, dy);
      if (f.flash > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.7; sheetFrame(nm, fr, dx, dy); ctx.restore(); }
    });
    const b = S.boss;
    if (b && b.state !== 'dead') {
      const s = SH('skytruck'), dying = b.state === 'dying', charging = b.sub === 'warn' || b.sub === 'go';
      const shk = dying ? Math.round(Math.sin(b.t * 1.3) * 2) : (b.sub === 'warn' ? ((w.t & 1) ? 1 : -1) : 0);
      const dx = b.x + b.w / 2 - s.fw / 2 - cam + shk, dy = b.y + b.h / 2 - s.fh / 2 + (charging || b.sub ? 0 : Math.round(Math.sin(w.t * 0.12) * 1));
      if (b.sub === 'warn') {                                                               // the lane it is about to charge down
        ctx.fillStyle = 'rgba(255,60,50,' + (0.14 + 0.1 * ((w.t >> 2) & 1)) + ')'; ctx.fillRect(0, Math.round(b.y - 2), Math.round(b.x - cam), b.h + 4);
        if ((w.t >> 2) & 1) text('!', 14, Math.round(b.y + b.h / 2) - 4, { color: COL.red, scale: 2 });
        if ((w.t & 3) === 0) parts.push({ x: b.x + 44, y: b.y - 2, vx: 0.2, vy: -1.1, life: 26, color: Math.random() < 0.5 ? '#6b6f80' : '#aab0c0' });        // exhaust
      }
      if (b.sub === 'go') {                                                                 // speed streaks
        ctx.save(); ctx.globalAlpha = 0.25; sheetFrame('skytruck', 0, dx + 16, dy); ctx.globalAlpha = 0.12; sheetFrame('skytruck', 0, dx + 34, dy); ctx.restore();
        if ((w.t & 1) === 0) parts.push({ x: b.x + b.w, y: b.y + b.h - 4, vx: 1.5, vy: -0.2, life: 14, color: '#d8dce8' });
      }
      ctx.save();
      if (dying && ((w.t >> 1) & 1)) ctx.globalAlpha = 0.6;
      sheetFrame('skytruck', 0, dx, dy);
      if (b.flash > 0 || dying) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = dying ? 0.3 : 0.6; sheetFrame('skytruck', 0, dx, dy); }
      ctx.restore();
    }
    S.proj.forEach(skyBullet);
  }
  function drawSkyBar(w) {
    const b = w.sky.boss;
    if (!b || b.state === 'dead') return;
    const bw = 200, x = (VW - bw) / 2, y = 29, off = 52, frac = Math.max(0, b.hp / b.maxHp);
    ctx.fillStyle = 'rgba(26,28,44,0.75)'; ctx.fillRect(x - 36, y - 3, bw + 40, 14);
    text('BIG RIG', x - 32, y, { color: COL.orange });
    ctx.fillStyle = '#333c57'; ctx.fillRect(x + off, y, bw - off, 7);
    ctx.fillStyle = b.flash > 0 ? '#ffffff' : COL.red; ctx.fillRect(x + off + 1, y + 1, Math.round((bw - off - 2) * frac), 5);
  }

  // ---- TIRE DODGE level (js/dodge.js): the launcher guys on the hill, the smoke and fire, the flying tires, and the clock
  const dodgeTintCache = {};
  function dodgeTinted(skin, frame, rgba) {                                  // a launcher picture darkened (a broken-down machine)
    const key = skin + '_' + frame + '_' + rgba, s = SH('dodger'); if (!s) return null;
    if (!dodgeTintCache[key] || dodgeTintCache[key].src !== s.img) {
      const c = document.createElement('canvas'); c.width = s.fw; c.height = s.fh; const x = c.getContext('2d');
      x.drawImage(s.img, frame * s.fw, 0, s.fw, s.fh, 0, 0, s.fw, s.fh); x.globalCompositeOperation = 'source-atop'; x.fillStyle = rgba; x.fillRect(0, 0, s.fw, s.fh);
      dodgeTintCache[key] = { src: s.img, img: c };
    }
    return dodgeTintCache[key].img;
  }
  let tireRim = null;                                                        // a pale outline for the dark tire, so it never disappears into the dark junkyard
  function dodgeSmoke(cx, cy, n, dark, spread) {
    for (let k = 0; k < n; k++) {
      const life = 70, ph = (tickN + k * life / n) % life, f = ph / life;
      const x = cx + Math.sin(k * 2.1 + ph * 0.06) * (spread || 5) + f * 9, y = cy - f * 36, r = Math.round(2 + f * 6);
      ctx.fillStyle = (dark ? 'rgba(34,30,38,' : 'rgba(176,170,180,') + (0.6 * (1 - f)).toFixed(2) + ')';
      ctx.fillRect(Math.round(x - r), Math.round(y - r), r * 2, r * 2);
    }
  }
  function drawDodge(w) {
    const D = w.dodge, s = SH('dodger'); if (!s) return;
    // the keep-out line: you can't walk past it, onto the hill (two traffic cones)
    const lx = D.cfg.limit, gy = (w.rows - 2) * 16;
    ctx.fillStyle = 'rgba(255,210,63,0.30)'; for (let y = gy - 46; y < gy; y += 6) ctx.fillRect(lx, y, 1, 3);
    [lx + 5, lx + 23].forEach((cx) => {
      ctx.fillStyle = '#e8672c'; ctx.fillRect(cx, gy - 9, 6, 9); ctx.fillRect(cx + 1, gy - 12, 4, 3); ctx.fillRect(cx + 2, gy - 14, 2, 2);
      ctx.fillStyle = '#f5f1e6'; ctx.fillRect(cx + 1, gy - 7, 4, 2);
      ctx.fillStyle = '#3a2a30'; ctx.fillRect(cx - 1, gy - 1, 8, 1);
    });
    for (const m of D.m) {
      const top = m.y - s.fh, cx = m.x + s.fw / 2;
      const loaded = m.wind > 0, fr = m.skin * 2 + (loaded ? 1 : 0);
      if (m.st === 'dead') {
        const im = dodgeTinted(m.skin, 0, 'rgba(18,12,20,0.72)');
        if (im) ctx.drawImage(im, Math.round(m.x), Math.round(top + 3));
        dodgeSmoke(cx - 6, m.y - 10, 3, true, 4);
        continue;
      }
      let ox = 0, oy = 0;
      if (m.st === 'fire') { ox = (tickN & 2) ? 2 : -2; oy = (tickN & 4) ? 1 : 0; }
      else if (m.st === 'smoke') { ox = (tickN & 4) ? 1 : 0; oy = 0; }
      else if (loaded) ox = (tickN & 2) ? 1 : -1;                              // the whole machine shakes as the tire is wound up
      else oy = ((tickN + m.i * 5) >> 3) & 1;                                  // pumping away
      if (m.st === 'smoke' || m.st === 'fire') glow(cx, m.y - 18, m.st === 'fire' ? 34 : 22, m.st === 'fire' ? 0.32 : 0.12, '255,120,40');
      ctx.drawImage(s.img, fr * s.fw, 0, s.fw, s.fh, Math.round(m.x + ox), Math.round(top + oy), s.fw, s.fh);
      if (m.st === 'fire') {                                                   // flames along the machine (the red flicker also tints it)
        ctx.save(); ctx.globalAlpha = 0.18 + 0.1 * Math.sin(tickN * 0.5); ctx.fillStyle = '#ff3a1a'; ctx.fillRect(Math.round(m.x + ox), Math.round(top + oy), s.fw, s.fh); ctx.restore();
        for (let k = 0; k < 7; k++) {
          const hgt = Math.round(8 + 6 * Math.sin(tickN * 0.45 + k * 1.9) + (k % 3) * 2), fx = Math.round(m.x + 4 + k * 8 + ox), by = Math.round(m.y - 4);
          ctx.fillStyle = '#e23a1c'; ctx.fillRect(fx, by - hgt, 6, hgt);
          ctx.fillStyle = '#ff9a24'; ctx.fillRect(fx + 1, by - Math.round(hgt * 0.72), 4, Math.round(hgt * 0.72));
          ctx.fillStyle = '#ffe27a'; ctx.fillRect(fx + 2, by - Math.round(hgt * 0.4), 2, Math.round(hgt * 0.4));
        }
        dodgeSmoke(cx - 4, m.y - 16, 8, true, 7);
      } else if (m.st === 'smoke') dodgeSmoke(cx - 4, m.y - 18, 5, false, 5);
      if (loaded && m.wind < 14 && ((tickN >> 1) & 1)) { ctx.fillStyle = '#ffe27a'; ctx.fillRect(Math.round(m.x + 2), Math.round(m.y - 6), 2, 2); ctx.fillRect(Math.round(m.x - 3), Math.round(m.y - 11), 2, 2); }   // sparks just before it fires
    }
  }
  function drawDodgeTires(w) {
    const D = w.dodge, s = SH('tire'); if (!s) return;
    if (!tireRim || tireRim.src !== s.img) {
      const c = document.createElement('canvas'); c.width = s.fw; c.height = s.fh; const x = c.getContext('2d');
      x.drawImage(s.img, 0, 0, s.fw, s.fh, 0, 0, s.fw, s.fh); x.globalCompositeOperation = 'source-in'; x.fillStyle = 'rgba(244,232,210,0.95)'; x.fillRect(0, 0, s.fw, s.fh);
      tireRim = { src: s.img, img: c };
    }
    for (const e of D.tires) {
      const cx = e.x + 8 - cam, cy = e.y + 8 + 1;
      if (cx < -20 || cx > VW + 20) continue;
      if (e.air) {                                                              // a shadow on the ground where it will touch down next, drawn exactly like the player's jump shadow (bigger and darker the closer it gets)
        const L = w.dodgeLand(e);
        if (L && L.x > -8 && L.x < VW + 8) { const k = Math.max(0, 1 - L.h / 120), wd = Math.round(8 + 10 * k), a = 0.32 + 0.38 * k, sx = Math.round(L.x - cam - wd / 2), sy = Math.round(L.y); ctx.fillStyle = 'rgba(6,8,22,' + a.toFixed(2) + ')'; ctx.fillRect(sx, sy - 2, wd, 2); ctx.fillRect(sx + 1, sy - 3, wd - 2, 1); ctx.fillRect(sx + 1, sy, wd - 2, 1); }   // the same look as the player's jump shadow
      }
      [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([ox, oy]) => { ctx.save(); ctx.translate(Math.round(cx) + ox, Math.round(cy) + oy); ctx.rotate(e.rot); ctx.drawImage(tireRim.img, -s.fw / 2, -s.fh / 2); ctx.restore(); });
      ctx.save(); ctx.translate(Math.round(cx), Math.round(cy)); ctx.rotate(e.rot); ctx.drawImage(s.img, 0, 0, s.fw, s.fh, -s.fw / 2, -s.fh / 2, s.fw, s.fh); ctx.restore();
    }
  }
  // ---------------------------------------------------------------- level 12: throwers, tossed poops, toxic vents
  function poopBlob(x, y, rot, danger) {                                       // a poop in the air (x, y = its centre)
    ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(rot);
    if (danger) glow(0, 0, 9, 0.28 + 0.12 * ((tickN >> 2) & 1), '255,70,50');
    ctx.fillStyle = '#2a170a'; ctx.fillRect(-5, -2, 10, 6); ctx.fillRect(-4, -4, 8, 3); ctx.fillRect(-2, -6, 4, 3);
    ctx.fillStyle = '#6b3f1c'; ctx.fillRect(-4, -1, 8, 4); ctx.fillRect(-3, -3, 6, 2); ctx.fillRect(-1, -5, 2, 2);
    ctx.fillStyle = '#b07a3c'; ctx.fillRect(-3, 0, 3, 1); ctx.fillRect(-1, -4, 1, 1);
    ctx.restore();
  }
  function drawThrower(w, e) {
    const s = SH('thrower'); if (!s) return;
    const cx = Math.round(e.x + e.w / 2 - cam), bottom = Math.round(e.y + e.h + 1), flip = e.face < 0;
    if (e.squish > 0) { ctx.save(); ctx.translate(cx, bottom); ctx.scale(flip ? -1 : 1, 0.28); ctx.drawImage(s.img, e.skin * s.fw, 0, s.fw, s.fh, -s.fw / 2, -s.fh, s.fw, s.fh); ctx.restore(); return; }
    const wind = e.state === 'wind' ? e.st / e.windup : 0, sinceToss = e.cd > e.period - 8 ? (e.period - e.cd) / 8 : 1;
    const lean = -wind * 0.3 + (1 - sinceToss) * 0.18, bob = (e.state === 'idle' && e.onGround && Math.abs(e.vy) < 0.1) ? ((w.t >> 4) & 1) : 0;
    ctx.save(); ctx.translate(cx, bottom - bob); ctx.rotate(lean * (flip ? -1 : 1)); if (flip) ctx.scale(-1, 1);
    ctx.drawImage(s.img, e.skin * s.fw, 0, s.fw, s.fh, -s.fw / 2, -s.fh, s.fw, s.fh);
    ctx.restore();
    if (e.state === 'wind') poopBlob(cx - e.face * 3, bottom - 33 - Math.round(wind * 4), 0, false);       // the poop held up before the throw
  }
  function drawTossed(w) {
    w.tossed.forEach((q) => {
      const x = q.x + 3 - cam; if (x < -12 || x > VW + 12) return;
      if (q.age % 3 === 0) parts.push({ x: q.x + 3, y: q.y + 3, vx: -q.vx * 0.2, vy: 0.1, life: 10, color: '#8a5a2a' });
      poopBlob(x, q.y + 3, q.age * 0.3 * (q.vx >= 0 ? 1 : -1), true);
    });
  }
  function drawVents(w) {
    w.vents.forEach((v) => {
      const x = Math.round(v.x - cam); if (x < -30 || x > VW + 30) return;
      const fl = v.floor, k = (w.t + v.phase) % v.period, warn = v.state === 'warn', live = v.state === 'puff' || v.state === 'fade';
      ctx.fillStyle = '#1c1c24'; ctx.fillRect(x - 6, fl - 2, 12, 2); ctx.fillStyle = '#4a4c5c'; ctx.fillRect(x - 6, fl - 3, 12, 1);                     // the grate
      for (let i = -4; i <= 3; i += 2) { ctx.fillStyle = warn || live ? '#a8e03c' : '#0c0c12'; ctx.fillRect(x + i, fl - 2, 1, 2); }
      if (warn) {                                                              // bubbling and little wisps, more and more of them
        const kk = Math.min(1, k / v.warn);
        glow(x, fl - 2, 8 + kk * 8, 0.15 + kk * 0.25, '160,230,60');
        for (let i = 0; i < 2 + Math.round(kk * 4); i++) {
          const ph = ((w.t * 0.8 + i * 19) % 24) / 24, wx = x + Math.sin(ph * 5 + i * 2) * 3 + (i % 3 - 1) * 2, wy = fl - 3 - ph * (6 + kk * 10);
          ctx.fillStyle = 'rgba(190,235,90,' + ((1 - ph) * 0.8).toFixed(2) + ')'; ctx.fillRect(Math.round(wx), Math.round(wy), 2, 2);
        }
        if (kk > 0.7 && ((w.t >> 2) & 1)) text('!', x, fl - 14, { align: 'center', color: COL.yellow });
      }
      if (live && v.h > 2) {                                                   // the column of gas: the vapor sprite, revealed from the ground up as it rises
        const s = SH('vapor');
        if (s) {
          const fr = (w.t >> 3) & 3, shown = Math.min(s.fh, Math.round(v.h * s.fh / v.maxH));       // how much of the sprite is out of the vent
          ctx.save(); ctx.globalAlpha = v.state === 'fade' ? Math.max(0.25, v.h / v.maxH) : 1;
          ctx.drawImage(s.img, fr * s.fw, s.fh - shown, s.fw, shown, Math.round(x - s.fw / 2), fl - 2 - shown, s.fw, shown);
          ctx.restore();
        } else {
          const n = Math.ceil(v.h / 6);
          for (let i = 0; i < n; i++) {
            const f = i / Math.max(1, n - 1), cy = fl - 3 - i * 6, r = 4 + Math.round(f * 3) + ((i + (w.t >> 3)) & 1), wob = Math.round(Math.sin(w.t * 0.12 + i * 1.3) * (1 + f * 3));
            ctx.fillStyle = 'rgba(70,90,20,' + (0.5 - f * 0.12).toFixed(2) + ')'; ctx.fillRect(x - r - 1 + wob, cy - r, r * 2 + 2, r * 2 - 1);
            ctx.fillStyle = 'rgba(150,200,50,' + (0.75 - f * 0.2).toFixed(2) + ')'; ctx.fillRect(x - r + wob, cy - r + 1, r * 2, r * 2 - 3);
          }
        }
        glow(x, fl - v.h / 2, 18, 0.14, '170,230,60');
      }
    });
  }
  const SWING_LOOK = {                                                                     // the colours of each swinging-trap kind (see Builder.swing in js/levelkit.js)
    log:  { beam: '#a56a3a', beamHi: '#d9a066', rope: '#38b764', ropeHi: '#a7f070' },
    ball: { beam: '#566c86', beamHi: '#94b0c2', rope: '#566c86', ropeHi: '#94b0c2', body: '#566c86', hi: '#f4f4f4', spk: '#94b0c2' },
    junk: { beam: '#6b4226', beamHi: '#a56a3a', rope: '#94b0c2', ropeHi: '#566c86', body: '#a56a3a', hi: '#ffcd75', spk: '#94b0c2' },
    rust: { beam: '#5d275d', beamHi: '#b13e53', rope: '#a56a3a', ropeHi: '#ef7d57', body: '#b13e53', hi: '#ef7d57', spk: '#ffcd75' }
  };
  // ---------------------------------------------------------------- goal flags (parody flags drawn in code: 32x20, waving; every emblem is a poop). Which flag flies in which level: CONFIG.levelFlags (canada, india, israel)
  const flagCache = {};
  let flagNow = 'canada';
  function flagKindFor() { return flagNow; }
  function flagCanvas(kind) {
    if (flagCache[kind]) return flagCache[kind];
    const c = document.createElement('canvas'); c.width = 32; c.height = 20; const x = c.getContext('2d');
    const R = (col, a, b, w, h) => { x.fillStyle = col; x.fillRect(a, b, w, h); };
    const star = (cx, cy, col) => { R(col, cx, cy - 1, 1, 3); R(col, cx - 1, cy, 3, 1); R(col, cx - 1, cy - 1, 1, 1); R(col, cx + 1, cy + 1, 1, 1); };
    // PARODY flags: same colours and layout as the real ones so you can tell which country it is meant to be, but the emblem is always a poop
    const POOP = ['....d....', '...dbd...', '..dbbbd..', '.ddbbbdd.', '.dbbbbbd.', 'dbwkbwkbd', 'dbbbbbbbd', 'dbbdddbbd', '.ddddddd.'];
    const poop = (cx, top) => POOP.forEach((row, ry) => { for (let k = 0; k < 9; k++) { const ch = row[k]; if (ch !== '.') R({ d: '#4a2a10', b: '#7b4a1e', w: '#ffffff', k: '#1a1c2c' }[ch], cx - 4 + k, top + ry, 1, 1); } });
    if (kind === 'india') {
      R('#ff8a1f', 0, 0, 32, 7); R('#fffdf2', 0, 7, 32, 6); R('#2ea32a', 0, 13, 32, 7); poop(16, 6);
    } else if (kind === 'israel') {
      R('#fffdf2', 0, 0, 32, 20); R('#2b5fd9', 0, 2, 32, 3); R('#2b5fd9', 0, 15, 32, 3); poop(16, 6);
    } else {                                                                      // canada
      R('#e0301e', 0, 0, 8, 20); R('#fff4d6', 8, 0, 16, 20); R('#e0301e', 24, 0, 8, 20);
      R('#4a2a10', 10, 13, 12, 5); R('#7b4a1e', 11, 14, 10, 3); R('#4a2a10', 12, 10, 8, 4); R('#7b4a1e', 13, 11, 6, 3); R('#4a2a10', 14, 7, 6, 4); R('#7b4a1e', 15, 8, 4, 3); R('#4a2a10', 16, 5, 3, 3); R('#7b4a1e', 16, 6, 2, 1);
      R('#ffffff', 13, 14, 2, 2); R('#1a1c2c', 14, 15, 1, 1); R('#ffffff', 17, 14, 2, 2); R('#1a1c2c', 17, 15, 1, 1); R('#4a2a10', 15, 16, 2, 1);
    }
    R('rgba(0,0,0,0.25)', 0, 19, 32, 1);
    return (flagCache[kind] = c);
  }
  function drawFlag(kind, px, py, t) {
    const c = flagCanvas(kind);
    for (let cx = 0; cx < 32; cx++) { const wv = Math.round(Math.sin(t * 0.12 + cx * 0.28) * 1.6 * (cx / 32 + 0.1)); ctx.drawImage(c, cx, 0, 1, 20, Math.round(px + cx), Math.round(py + wv), 1, 20); }
  }

  // ---------------------------------------------------------------- the COW GOD (js/cowgod.js)
  const COW_ANGLE = [-0.55, 0, 0.5, -0.55, 0, 0.5];
  const COW_COL = ['255,140,40', '255,220,90', '255,200,80', '170,225,255', '120,200,255', '150,230,60'];
  const cowCache = {};
  function cowTinted(sheet, i, kind) {                                         // a copy of one frame: white (hit flash) or dark grey (a broken arm)
    const key = kind + i; if (cowCache[key] && cowCache[key].src === sheet.img) return cowCache[key].img;
    const cv = document.createElement('canvas'); cv.width = sheet.fw; cv.height = sheet.fh; const x = cv.getContext('2d');
    x.drawImage(sheet.img, i * sheet.fw, 0, sheet.fw, sheet.fh, 0, 0, sheet.fw, sheet.fh);
    x.globalCompositeOperation = 'source-atop'; x.fillStyle = kind === 'w' ? '#ffffff' : 'rgba(30,30,48,0.62)'; x.fillRect(0, 0, sheet.fw, sheet.fh);
    cowCache[key] = { src: sheet.img, img: cv }; return cv;
  }
  function cowArm(w, i, bob) {
    const V = w.cow, as = SH('cowarms'); if (!as) return;
    const a = V.arms[i], s = w.cowSocket(i), side = i < 3 ? -1 : 1, sl = V.sl.find((q) => q.arm === i), up = !!sl;
    if (sl && sl.st !== 'warn') return;                                         // the arm is the fist on the floor right now: it is not on his shoulder any more
    let ang = COW_ANGLE[i] - 0.3 * a.cast;                                       // (no idle wobble: turning a pixel-art arm by a tiny angle every frame makes its stair-stepped edges crawl and shimmer)
    if (a.broken) ang = 1.2; else if (up) ang = -1.35;
    ang = Math.round(ang * 40) / 40;                                              // angles snap to small steps so the pixel edges stay put between steps
    ctx.save(); ctx.translate(s.x, s.y + bob); if (side < 0) ctx.scale(-1, 1); ctx.rotate(ang);
    const pivx = 10, pivy = as.fh / 2, flash = a.flash > 0 && ((tickN >> 1) & 1);
    if (a.broken) ctx.drawImage(cowTinted(as, i, 'd'), -pivx, -pivy);
    else if (flash) ctx.drawImage(cowTinted(as, i, 'w'), -pivx, -pivy);
    else ctx.drawImage(as.img, i * as.fw, 0, as.fw, as.fh, -pivx, -pivy, as.fw, as.fh);
    ctx.restore();
    if (i === 5 && !a.broken) {                                                   // the gas arm has nothing in its hand in the picture: a little cloud of toxic gas floats there
      const h0 = w.cowHand(i), h = { x: h0.x - 19, y: h0.y - 4 }, k = 1.35 + 0.6 * a.cast;
      glow(h.x, h.y + bob - 4, 12 * k, 0.28, '150,230,60');
      for (let j = 0; j < 4; j++) { const ph = w.t * 0.06 + j * 1.7, r = (3.2 + 1.2 * Math.sin(ph * 1.3 + j)) * k, ox = Math.cos(ph) * 4 * k, oy = -Math.abs(Math.sin(ph * 0.8 + j)) * 5 * k - 2; ctx.fillStyle = 'rgba(' + (j % 2 ? '120,200,50' : '168,238,80') + ',' + (0.55 - j * 0.06).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(Math.round(h.x + ox), Math.round(h.y + bob + oy), r, 0, 7); ctx.fill(); }
    }
    if (a.cast > 0.05 && !a.broken) { const h = w.cowHand(i); glow(h.x, h.y + bob, 8 + 14 * a.cast, 0.25 + 0.35 * a.cast, COW_COL[i]); }
    if (a.broken && ((w.t + i * 7) % 24) < 3) { const h = w.cowHand(i); addParts(h.x, h.y + 20, 1, '#ffd23f', 0.6, 0.3); }          // sparks from a broken arm
  }
  function drawCowBack(w) {
    const V = w.cow, c = V.cfg, bs = SH('cowbody'); if (!bs) return;
    const bob = Math.round(Math.sin(w.t * 0.04) * 1.5), bx = c.body.x, by = c.body.y + Math.round(V.dy) + bob, rage = V.st === 'head' ? 1 : 0;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, VW, c.floor); ctx.clip();
    glow(240, by + 50, 96, 0.22 + 0.06 * Math.sin(w.t * 0.05) + 0.12 * rage, '255,214,120');                                           // his halo
    ctx.strokeStyle = 'rgba(255,236,160,' + (0.55 + 0.2 * Math.sin(w.t * 0.07)).toFixed(2) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(240, by + 38, 44 + Math.round(Math.sin(w.t * 0.07) * 1.5), 0, Math.PI * 2); ctx.stroke();
    const sh = V.st === 'head' || V.st === 'dying' ? Math.round((Math.random() - 0.5) * 3) : 0;
    ctx.drawImage(bs.img, bx + sh, by);
    if (V.flash > 0 && ((tickN >> 1) & 1)) { ctx.globalAlpha = 0.6; ctx.drawImage(cowTinted(bs, 0, 'w'), bx, by); ctx.globalAlpha = 1; }
    for (let i = 0; i < 6; i++) cowArm(w, i, bob);
    if (V.st === 'head' && !V.open) {                                           // the golden shield over the head while he summons his powers
      const hb = w.cowHeadBox(), cx = hb.x + hb.w / 2, cy = hb.y + 18, ss = SH('cowshield'); glow(cx, cy, 36, 0.22, '255,214,90');
      if (ss) { const k = 1 + 0.03 * Math.sin(w.t * 0.2); ctx.save(); ctx.translate(Math.round(cx), Math.round(cy)); ctx.scale(k, k); ctx.drawImage(ss.img, ((w.t >> 3) & 3) * ss.fw, 0, ss.fw, ss.fh, -ss.fw / 2, -ss.fh / 2, ss.fw, ss.fh); ctx.restore(); }
    }
    if (V.st === 'head' && V.open) { const hb = w.cowHeadBox(); if (((tickN >> 3) & 1)) text('SHOOT!', hb.x + hb.w / 2, hb.y - 20, { align: 'center', color: COL.yellow }); }
    if (V.st === 'head') { ctx.fillStyle = 'rgba(255,60,40,' + (0.12 + 0.1 * Math.sin(w.t * 0.2)).toFixed(2) + ')'; ctx.fillRect(0, 0, VW, c.floor); }
    ctx.restore();
  }
  function drawCowFists(w) {
    const V = w.cow, c = V.cfg, fl = c.floor, fs = SH('cowfists'); if (!fs) return;
    V.sl.forEach((s) => {
      const arm = V.arms[s.arm];
      if (s.st === 'warn') {                                                   // the shadow on the floor: it follows you, then locks and blinks faster
        const k = Math.min(1, s.t / s.W), locked = s.t >= s.W - c.lockFrames, on = locked ? ((tickN >> 1) & 1) : 1;
        ctx.fillStyle = 'rgba(40,0,0,' + (0.25 + 0.3 * k).toFixed(2) + ')'; ctx.fillRect(Math.round(s.x - 18), fl - 1, 36, 3);
        if (on) { glow(s.x, fl - 3, 18 + 6 * k, 0.2 + 0.25 * k, '255,60,40'); ctx.fillStyle = 'rgba(255,80,50,' + (0.4 + 0.4 * k).toFixed(2) + ')'; ctx.fillRect(Math.round(s.x - 14), fl - 2, 28, 2); }
        if (locked && on) text('!', s.x, fl - 22, { align: 'center', color: COL.red });
        return;
      }
      const bottom = w.cowFistBottom(s);
      const fx = Math.round(s.x - fs.fw / 2), fy = Math.round(bottom - fs.fh);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, VW, fl + 1); ctx.clip();
      if (s.st === 'fall') { ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(fx + 6, 0, fs.fw - 12, fy); }
      if (arm.flash > 0 && ((tickN >> 1) & 1)) ctx.drawImage(cowTinted(fs, s.arm, 'w'), fx, fy);
      else ctx.drawImage(fs.img, s.arm * fs.fw, 0, fs.fw, fs.fh, fx, fy, fs.fw, fs.fh);
      ctx.restore();
      if (s.st === 'impact') { glow(s.x, fl - 6, 26, 0.35 * (1 - s.t / 8), '255,230,170'); }
      if (s.arm === 5 && !arm.broken) cowGasFist(s, fl);                       // the GAS hand: toxic green smoke bursts out where it lands and keeps swirling around it
      if (!arm.broken && [0, 1, 2, 4].includes(s.arm)) cowHandFx(s, fl);                                 // fire, disc, mace and water hands each have their own animation
      if (s.arm === 3 && !arm.broken) cowZapFist(s, fl, fx, fy, fs);           // the LIGHTNING hand: live electric arcs crackle over it and the floor
      if (s.st === 'stay') {                                                   // its health, and a pulsing outline so you know it is the moment to shoot
        const bw = 30, bx = Math.round(s.x - bw / 2), by = fl - 74, fr = arm.hp / c.armHp;
        ctx.fillStyle = 'rgba(26,28,44,0.8)'; ctx.fillRect(bx - 1, by - 1, bw + 2, 6); ctx.fillStyle = ((tickN >> 3) & 1) ? COL.green : '#7ad98a'; ctx.fillRect(bx, by, Math.round(bw * fr), 4);
        if (s.t < 40 && cowTip.shoot++ < 40) text('SHOOT!', s.x, by - 10, { align: 'center', color: COL.yellow });
      }
    });
  }
  const cowTip = { shoot: 0 };
  function cowHandFx(s, fl) {
    if (s.st === 'fall' || s.st === 'warn') return;
    const age = s.st === 'impact' ? s.t : s.st === 'stay' ? 8 + s.t : 8 + s.S + s.t, fade = s.st === 'rise' ? Math.max(0, 1 - s.t / 16) : 1, hot = s.st === 'impact';
    ctx.save();
    if (s.arm === 0) {                                                           // FIRE: tongues of flame lick up around the fist, embers float off
      glow(s.x, fl - 24, 32, 0.22 * fade, '255,140,40');
      for (let i = 0; i < 9; i++) {
        const ph = ((age * 1.1 + i * 9) % 30) / 30, bx = s.x + (i - 4) * 4.5 + Math.sin(age * 0.2 + i) * 1.5, hh = 8 + (i % 3) * 5 + (hot ? 8 : 0), top = fl - 6 - ph * hh - (i % 2) * 4;
        ctx.globalAlpha = (1 - ph) * 0.9 * fade; ctx.fillStyle = i % 3 === 0 ? '#ffe45a' : i % 3 === 1 ? '#ff9a28' : '#ff5a1e';
        ctx.fillRect(Math.round(bx - 1), Math.round(top), 3, Math.round(fl - 4 - top));
      }
      if (hot && s.t === 1) addParts(s.x, fl - 8, 14, '#ff9a28', 2.4, 1);
      else if ((tickN % 4) === 0) addParts(s.x + (Math.random() - 0.5) * 22, fl - 10 - Math.random() * 30, 1, Math.random() < 0.5 ? '#ffd23f' : '#ff7a28', 0.5, 0.8);
    } else if (s.arm === 1) {                                                    // DISC: golden discs spin around the fist and throw off sparkles
      glow(s.x, fl - 30, 30, 0.16 * fade, '255,214,90');
      for (let i = 0; i < 4; i++) {
        const a = age * 0.12 + i * Math.PI / 2, cx = s.x + Math.cos(a) * 20, cy = fl - 30 + Math.sin(a) * 9, w = Math.abs(Math.cos(age * 0.3 + i)) * 4 + 1;
        ctx.globalAlpha = fade; ctx.fillStyle = '#ffd23f'; ctx.fillRect(Math.round(cx - w), Math.round(cy - 1), Math.round(w * 2), 3); ctx.fillStyle = '#fff6c8'; ctx.fillRect(Math.round(cx - w), Math.round(cy - 1), Math.round(w * 2), 1);
      }
      if ((tickN % 6) === 0) addParts(s.x + (Math.random() - 0.5) * 36, fl - 20 - Math.random() * 24, 1, '#ffe14a', 0.6, 0.3);
      if (hot) { ctx.globalAlpha = 1 - s.t / 8; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(s.x, fl - 1, 8 + s.t * 4, 3 + s.t * 0.6, 0, 0, 7); ctx.stroke(); }
    } else if (s.arm === 2) {                                                    // MACE: dust rolls out, pebbles hop and settle, cracks stay in the floor
      ctx.globalAlpha = 0.8 * fade; ctx.fillStyle = '#3a2f4a'; [[-14, 1], [-7, 3], [6, 2], [13, 1]].forEach((c) => ctx.fillRect(s.x + c[0], fl - 1, 5, 1 + c[1] % 2));
      for (let i = 0; i < 7; i++) {
        const ph = Math.min(1, (age + i * 2) / 40), dir = i % 2 ? 1 : -1, hop = Math.abs(Math.sin(ph * Math.PI * (1 + i % 2))) * (14 - i) * (1 - ph * 0.7);
        ctx.globalAlpha = (1 - ph * 0.5) * fade; ctx.fillStyle = i % 2 ? '#8a7f9a' : '#b9a98a'; ctx.fillRect(Math.round(s.x + dir * (8 + ph * (10 + i * 3))), Math.round(fl - 3 - hop), 2 + (i % 2), 2);
      }
      for (let i = 0; i < 5; i++) { const ph = ((age * 0.7 + i * 11) % 36) / 36; ctx.globalAlpha = (1 - ph) * 0.35 * fade; ctx.fillStyle = '#d8c8a0'; ctx.beginPath(); ctx.arc(Math.round(s.x + (i - 2) * 9), Math.round(fl - 3 - ph * 14), 3 + ph * 4, 0, 7); ctx.fill(); }
      if (hot && s.t === 1) addParts(s.x, fl - 4, 10, '#b9a98a', 2.2, 0.8);
    } else if (s.arm === 4) {                                                    // WATER: a puddle spreads and ripples, drops splash up and fall back
      const pw = Math.min(26, 8 + age * 0.8);
      ctx.globalAlpha = 0.55 * fade; ctx.fillStyle = '#4aa8e8'; ctx.beginPath(); ctx.ellipse(s.x, fl - 1, pw, 3, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = '#bfe8ff'; ctx.lineWidth = 1; for (let k = 0; k < 2; k++) { const ph = ((age * 0.8 + k * 20) % 40) / 40; ctx.globalAlpha = (1 - ph) * 0.8 * fade; ctx.beginPath(); ctx.ellipse(s.x, fl - 1, 4 + ph * 22, 1 + ph * 3, 0, 0, 7); ctx.stroke(); }
      for (let i = 0; i < 8; i++) {
        const ph = ((age * 1.2 + i * 7) % 28) / 28, dir = i % 2 ? 1 : -1, x = s.x + dir * (4 + (i % 4) * 4 + ph * 10), y = fl - 4 - Math.sin(ph * Math.PI) * (12 + (i % 3) * 6);
        ctx.globalAlpha = (1 - ph * 0.4) * fade; ctx.fillStyle = i % 2 ? '#bfe8ff' : '#6fc3ff'; ctx.fillRect(Math.round(x), Math.round(y), 2, 3);
      }
      if (hot && s.t === 1) addParts(s.x, fl - 6, 14, '#6fc3ff', 2.4, 1);
    }
    ctx.restore();
  }
  function cowGasFist(s, fl) {
    if (s.st === 'fall' || s.st === 'warn') return;
    const age = s.st === 'impact' ? s.t : s.st === 'stay' ? 8 + s.t : 8 + s.S + s.t, fade = s.st === 'rise' ? Math.max(0, 1 - s.t / 16) : 1;
    glow(s.x, fl - 14, 30, 0.2 * fade, '150,230,60');
    ctx.save();
    for (let i = 0; i < 12; i++) {                                              // puffs roll out along the floor, then drift up and thin out
      const ph = ((age * 0.9 + i * 13) % 70) / 70, dir = i % 2 ? 1 : -1, sp = 6 + (i % 5) * 5;
      const x = s.x + dir * (4 + ph * (14 + sp)) + Math.sin(age * 0.05 + i) * 3, y = fl - 4 - ph * (10 + (i % 4) * 8), r = 4 + ph * 6 + (i % 3);
      ctx.globalAlpha = Math.max(0, (1 - ph) * 0.55) * fade; ctx.fillStyle = i % 3 ? '#8fd42e' : '#c4ec5a';
      ctx.beginPath(); ctx.arc(Math.round(x), Math.round(y), r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    if (s.st === 'impact' && s.t === 1) addParts(s.x, fl - 6, 14, '#96e63c', 2.2, 0.5);
  }
  function cowZapFist(s, fl, fx, fy, fs) {
    if (s.st === 'fall' || s.st === 'warn') return;
    const fade = s.st === 'rise' ? Math.max(0, 1 - s.t / 16) : 1, hot = s.st === 'impact';
    if (hot) glow(s.x, fl - 4, 26, 0.3 * (1 - s.t / 8), '200,235,255');
    ctx.save(); ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
    const bolt = (x0, y0, x1, y1, n, jag) => {                                   // a thin jagged line between two points
      ctx.beginPath(); ctx.moveTo(Math.round(x0), Math.round(y0));
      for (let j = 1; j < n; j++) { const u = j / n; ctx.lineTo(Math.round(x0 + (x1 - x0) * u + (Math.random() - 0.5) * jag), Math.round(y0 + (y1 - y0) * u + (Math.random() - 0.5) * jag)); }
      ctx.lineTo(Math.round(x1), Math.round(y1));
      ctx.globalAlpha = 0.85 * fade; ctx.strokeStyle = '#78c8ff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.globalAlpha = fade; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.stroke();
    };
    const top = fl - 56;
    if ((tickN & 1) === 0 || hot) {
      for (let k = 0; k < (hot ? 3 : 2); k++) { const a = Math.random() < 0.5 ? -1 : 1; bolt(s.x + a * (6 + Math.random() * 4), top + 10 + Math.random() * 40, s.x + a * (16 + Math.random() * 10), fl - 1 - Math.random() * 6, 4, 8); }     // arcs jump from the fist to the floor
      bolt(s.x - 8 + Math.random() * 16, top + 12, s.x - 8 + Math.random() * 16, top + 44, 4, 7);                                                                                   // one crawling over the fist itself
    }
    ctx.restore();
    if (hot && s.t === 1) { addParts(s.x, fl - 6, 10, '#aae1ff', 2.6, 0.6); addParts(s.x, fl - 6, 5, '#ffffff', 2, 0.4); }
  }
  function drawCowFx(w) {
    const V = w.cow, c = V.cfg, fl = c.floor, vs = SH('vapor');
    V.fx.forEach((e) => {
      if (e.delay > 0) return;
      const x = Math.round(e.x);
      switch (e.k) {
        case 'fireball': {
          const fb = SH('cowfire'), cx = e.x + e.w / 2, cy = e.y + e.h / 2; glow(cx, cy, 15, 0.35, '255,140,40');
          if (fb) {                                                              // the sprite faces right with the ball at its right edge: turn it to face where it flies
            const left = e.vx < 0, ang = Math.atan2(e.vy, left ? -e.vx : e.vx), fr = ((w.t >> 2) + Math.floor(e.x / 9)) & 3;
            ctx.save(); ctx.translate(Math.round(cx), Math.round(cy)); if (left) ctx.scale(-1, 1); ctx.rotate(ang); ctx.drawImage(fb.img, fr * fb.fw, 0, fb.fw, fb.fh, -(fb.fw - 6), -Math.round(fb.fh / 2), fb.fw, fb.fh); ctx.restore();
          } else { ctx.fillStyle = '#ff6a1a'; ctx.fillRect(Math.round(e.x - 1), Math.round(e.y - 1), 12, 12); }
          break;
        }
        case 'flame': {
          const fs2 = SH('cowflame'), life = Math.min(1, (e.life - e.t) / 30), grow = Math.min(1, e.t / 8); glow(e.x, fl - 6, 16, 0.25 * life, '255,140,40');
          if (fs2) { const fr = ((w.t >> 2) + Math.floor(e.x / 7)) & 3, hh = Math.max(1, Math.round(fs2.fh * grow)); ctx.save(); ctx.globalAlpha = life; ctx.drawImage(fs2.img, fr * fs2.fw, 0, fs2.fw, fs2.fh, Math.round(e.x - fs2.fw / 2), fl + 1 - hh, fs2.fw, hh); ctx.restore(); }
          break;
        }
        case 'disc': {
          const ds = SH('cowdisc'); glow(e.x, e.y, 14, 0.3, '255,214,90');
          if (ds) { const df = (((w.t >> 2) + Math.floor(e.x / 40)) % 6) * ds.fw; ctx.drawImage(ds.img, df, 0, ds.fw, ds.fh, Math.round(e.x - ds.fw / 2), Math.round(e.y - ds.fh / 2), ds.fw, ds.fh); if (e.flash > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.8; ctx.drawImage(ds.img, df, 0, ds.fw, ds.fh, Math.round(e.x - ds.fw / 2), Math.round(e.y - ds.fh / 2), ds.fw, ds.fh); ctx.restore(); } }
          break;
        }
        case 'mace': {
          if (e.st === 'warn') {
            const k = e.t / e.warn, on = e.t < e.warn - c.lockFrames || ((tickN >> 1) & 1);
            ctx.fillStyle = 'rgba(60,0,0,' + (0.2 + 0.25 * k).toFixed(2) + ')'; ctx.fillRect(x - 26, fl - 2, 52, 3);
            if (on) { ctx.fillStyle = 'rgba(255,70,50,' + (0.35 + 0.4 * k).toFixed(2) + ')'; ctx.fillRect(x - 26, fl - 3, 52, 2); ctx.fillRect(x - 26, fl - 3, 2, 3); ctx.fillRect(x + 24, fl - 3, 2, 3); }
            if (e.t >= e.warn - c.lockFrames && on) text('!', x, fl - 22, { align: 'center', color: COL.red });
          } else if (e.st === 'fall' || e.st === 'hit' || e.st === 'rest') {
            const ms = SH('cowmace'), sm = SH('cowsmash'), al = e.st === 'rest' ? Math.max(0, 1 - e.t / 34) : 1;
            const sb = e.st === 'fall' ? -10 + (fl + 10) * (e.t / 7) * (e.t / 7) : fl;                    // the bottom of the picture: the spikes touch the floor when it lands
            ctx.save(); ctx.globalAlpha = al;
            if (ms) { const top = Math.round(sb - ms.fh), mx = Math.round(x - ms.fw / 2); if (top > 0) ctx.drawImage(ms.img, 0, 0, ms.fw, 3, mx, 0, ms.fw, top + 1); ctx.drawImage(ms.img, mx, top); }
            if (sm && e.st !== 'fall') { const f = e.st === 'hit' ? (e.t < 3 ? 0 : e.t < 7 ? 1 : 2) : 2; ctx.drawImage(sm.img, f * sm.fw, 0, sm.fw, sm.fh, Math.round(x - sm.fw / 2), fl + 1 - sm.fh, sm.fw, sm.fh); }
            ctx.restore();
            if (e.st === 'hit') glow(x, fl - 8, 34, 0.4 * (1 - e.t / 10), '255,230,170');
          }
          break;
        }
        case 'bolt': {
          if (e.st === 'warn') {
            const k = e.t / e.warn, on = (tickN >> 2) & 1 || k > 0.7;
            glow(x, fl - 3, 12 + 8 * k, 0.15 + 0.3 * k, '170,225,255');
            if (on) { ctx.fillStyle = 'rgba(190,235,255,' + (0.4 + 0.5 * k).toFixed(2) + ')'; ctx.fillRect(x - 8, fl - 2, 16, 2); ctx.fillRect(x - 1, fl - 12 - Math.round(k * 20), 2, 10 + Math.round(k * 20)); }
            if (k > 0.5 && on) text('!', x, fl - 30, { align: 'center', color: COL.cyan });
          } else {
            const bs = SH('cowbolt'), zs = SH('cowzap'), al = e.st === 'fade' ? 1 - e.t / 16 : 1, tt = e.st === 'hit' ? e.t : 10 + e.t;
            ctx.save(); ctx.globalAlpha = Math.max(0, al); glow(x, fl / 2, 50, 0.16, '170,225,255');
            if (bs) { const fr = e.st === 'fade' ? 2 : ((e.t >> 1) & 1); ctx.drawImage(bs.img, fr * bs.fw, 0, bs.fw, bs.fh, Math.round(x - bs.fw / 2), fl - 258, bs.fw, 258); }      // top to floor
            if (zs) { const zf = Math.min(3, Math.floor(tt / 6)); ctx.drawImage(zs.img, zf * zs.fw, 0, zs.fw, zs.fh, Math.round(x - zs.fw / 2), fl + 1 - zs.fh, zs.fw, zs.fh); }
            ctx.restore();
          }
          break;
        }
        case 'wave': {
          const ws = SH('cowwave');
          if (ws) { ctx.save(); ctx.translate(Math.round(e.x + e.dir * 12), 0); ctx.scale(e.dir, 1); ctx.drawImage(ws.img, ((w.t >> 3) & 3) * ws.fw, 0, ws.fw, ws.fh, -ws.fw, fl + 1 - ws.fh, ws.fw, ws.fh); if (e.flash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.8; ctx.drawImage(ws.img, ((w.t >> 3) & 3) * ws.fw, 0, ws.fw, ws.fh, -ws.fw, fl + 1 - ws.fh, ws.fw, ws.fh); } ctx.restore(); }     // its front edge is the front of the hurting part
          break;
        }
        case 'gas': {
          if (e.st === 'warn') {
            const k = e.t / e.warn; glow(x, fl - 2, 8 + k * 8, 0.15 + k * 0.25, '160,230,60');
            for (let i = 0; i < 2 + Math.round(k * 4); i++) { const ph = ((w.t * 0.8 + i * 19) % 24) / 24; ctx.fillStyle = 'rgba(190,235,90,' + ((1 - ph) * 0.8).toFixed(2) + ')'; ctx.fillRect(Math.round(x + Math.sin(ph * 5 + i * 2) * 3 + (i % 3 - 1) * 2), Math.round(fl - 3 - ph * (6 + k * 10)), 2, 2); }
            if (k > 0.7 && ((w.t >> 2) & 1)) text('!', x, fl - 14, { align: 'center', color: COL.yellow });
          } else if (vs && e.h > 2) {
            const shown = Math.min(vs.fh, Math.round(e.h * vs.fh / 48)); ctx.save(); ctx.globalAlpha = e.st === 'fade' ? Math.max(0.25, e.h / 48) : 1;
            ctx.drawImage(vs.img, ((w.t >> 3) & 3) * vs.fw, vs.fh - shown, vs.fw, shown, x - vs.fw / 2, fl - 2 - shown, vs.fw, shown); ctx.restore(); glow(x, fl - e.h / 2, 16, 0.12, '170,230,60');
          }
          break;
        }
        default: break;
      }
    });
  }
  const rnd2 = (n) => { const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
  function drawCowBar(w) {
    const V = w.cow, c = V.cfg, y = 29;
    ctx.fillStyle = 'rgba(26,28,44,0.75)'; ctx.fillRect(86, y - 3, 308, 14);
    text('COW GOD', 90, y, { color: COL.orange });
    if (V.st === 'head' || V.st === 'dying' || V.st === 'dead' || V.st === 'sink') {
      const bw = 190, bx = 180; ctx.fillStyle = '#333c57'; ctx.fillRect(bx, y, bw, 7); ctx.fillStyle = V.flash > 0 ? '#ffffff' : V.open ? COL.green : COL.red; ctx.fillRect(bx + 1, y + 1, Math.round((bw - 2) * Math.max(0, V.head.hp / V.head.max)), 5);
      return;
    }
    V.arms.forEach((a, i) => {
      const bx = 152 + i * 36 + (i > 2 ? 6 : 0), down = V.sl.some((q) => q.arm === i && q.st === 'stay');
      ctx.fillStyle = '#333c57'; ctx.fillRect(bx, y, 32, 7);
      ctx.fillStyle = a.broken ? '#4a4a58' : down && ((tickN >> 3) & 1) ? '#ffffff' : down ? COL.green : COL.red;
      ctx.fillRect(bx + 1, y + 1, a.broken ? 30 : Math.round(30 * a.hp / c.armHp), 5);
    });
  }
  // ---------------------------------------------------------------- the VIPER boss (js/viper.js)
  let vWhite = null;
  function viperWhite(s) {                                                     // a white copy of the sheet (the hit flash)
    if (!vWhite || vWhite.src !== s.img) {
      const c = document.createElement('canvas'); c.width = s.img.width; c.height = s.img.height; const x = c.getContext('2d');
      x.drawImage(s.img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
      vWhite = { src: s.img, img: c };
    }
    return vWhite.img;
  }
  // frame i of the sheet, centred on cx with its bottom at `bottom`; flip mirrors it around cx; rot tilts it
  function vFrame(i, cx, bottom, flip, rot, flash) {
    const s = SH('viper'); if (!s) return;
    const x = Math.round(cx - s.fw / 2), y = Math.round(bottom - s.fh);
    ctx.save();
    if (rot) { const ox = Math.round(cx), oy = Math.round(bottom - s.fh / 2); ctx.translate(ox, oy); ctx.rotate(rot); ctx.translate(-ox, -oy); }
    if (flip) { ctx.translate(Math.round(cx) * 2, 0); ctx.scale(-1, 1); }
    ctx.drawImage(s.img, i * s.fw, 0, s.fw, s.fh, x, y, s.fw, s.fh);
    if (flash) { ctx.globalAlpha = 0.85; ctx.drawImage(viperWhite(s), i * s.fw, 0, s.fw, s.fh, x, y, s.fw, s.fh); }
    ctx.restore();
  }
  // the lunge frames (4 = launch, 5 = strike): the bottom `hh` rows of the cell, drawn `sc` times bigger, bottom-centred on cx / bottom
  function vFrameS(i, cx, bottom, flip, flash, sc, hh) {
    const s = SH('viper'); if (!s) return; const dw = s.fw * sc, dh = hh * sc;
    ctx.save(); ctx.translate(Math.round(cx), Math.round(bottom)); if (flip) ctx.scale(-1, 1);
    ctx.drawImage(s.img, i * s.fw, s.fh - hh, s.fw, hh, -dw / 2, -dh, dw, dh);
    if (flash) { ctx.globalAlpha = 0.85; ctx.drawImage(viperWhite(s), i * s.fw, s.fh - hh, s.fw, hh, -dw / 2, -dh, dw, dh); }
    ctx.restore();
  }
  // the snake charmer sits behind the rim of the basket and plays; floating notes drift down into the arena. The rim picture goes over him.
  function drawViperBack(w) {
    const V = w.viper, ch = SH('charmer'), fr = SH('viperfront');
    const spd = 1 + V.phase * 0.35;
    if (ch) {
      const bob = Math.round(Math.sin(w.t * 0.09 * spd) * 1.5), sway = Math.round(Math.sin(w.t * 0.045 * spd) * 1.5);
      ctx.drawImage(ch.img, 240 - Math.round(ch.fw / 2) + sway, 18 + bob);
    }
    if (fr) ctx.drawImage(fr.img, 0, 0);
    for (let i = 0; i < 5; i++) {                                              // music notes: they leave the flute and wobble down the wall
      const age = (w.t * 0.55 * spd + i * 34) % 170, k = age / 170;
      const nx = 232 + Math.sin(age * 0.07 + i * 1.7) * 14 - k * (30 + i * 6) * (i % 2 ? -1 : 1), ny = 116 + k * 92;
      const a = Math.min(1, k * 6) * (1 - k * k);
      ctx.save(); ctx.globalAlpha = Math.max(0, a * 0.9);
      ctx.fillStyle = '#3a2210'; ctx.fillRect(Math.round(nx) - 1, Math.round(ny) + 5, 7, 5); ctx.fillRect(Math.round(nx) + 4, Math.round(ny) - 1, 3, 8);
      ctx.fillStyle = '#fff2c4'; ctx.fillRect(Math.round(nx), Math.round(ny) + 6, 5, 3); ctx.fillRect(Math.round(nx) + 5, Math.round(ny), 1, 8); ctx.fillRect(Math.round(nx) + 5, Math.round(ny), 3, 2);
      ctx.restore();
    }
  }
  // the warning: the floor swells, cracks and puffs dust where he is about to come up
  function dustPatch(V, x, k, mark) {
    const fl = V.cfg.floor, wd = Math.round(26 + k * 22), mh = 2 + Math.round(k * 5);
    if (mark) glow(x, fl - 3, 18, 0.18 + 0.18 * ((tickN >> 3) & 1), '255,70,50');                                                                        // red = it is coming for YOU
    ctx.fillStyle = 'rgba(30,12,4,' + (0.18 + 0.2 * k).toFixed(2) + ')'; ctx.fillRect(Math.round(x - wd / 2 - 6), fl - 1, wd + 12, 3);                      // the floor darkens around the spot
    ctx.fillStyle = '#3a2210'; ctx.fillRect(Math.round(x - wd / 2) - 1, fl - mh - 1, wd + 2, mh + 1);                                                      // the swelling mound (dark edge, bright top)
    ctx.fillStyle = '#e8b868'; ctx.fillRect(Math.round(x - wd / 2), fl - mh, wd, mh); ctx.fillStyle = '#fbe2a6'; ctx.fillRect(Math.round(x - wd / 2) + 2, fl - mh, wd - 4, 1);
    ctx.fillStyle = 'rgba(40,20,8,0.9)';
    [[-16, 4], [-10, 6], [9, 5], [15, 3], [-3, 3], [4, 4]].forEach(([ox, len]) => ctx.fillRect(Math.round(x + ox * (0.7 + k * 0.7)), fl, 1, 1 + Math.round(len * k)));
    for (let i = 0; i < 10 + Math.round(k * 12); i++) {
      const ph = ((tickN * 0.9 + i * 23) % 40) / 40, ox = ((((i * 37) % 31) - 15)) * (0.6 + k * 0.8);
      const px0 = Math.round(x + ox + Math.sin(ph * 6 + i) * 2), py0 = Math.round(fl - 2 - ph * (12 + 22 * k)), sz = 2 + (i % 2) + (k > 0.5 ? 1 : 0), al = ((1 - ph) * (0.55 + 0.45 * k)).toFixed(2);
      ctx.fillStyle = 'rgba(60,34,14,' + (al * 0.8).toFixed(2) + ')'; ctx.fillRect(px0 - 1, py0 - 1, sz + 2, sz + 2);                                    // a dark rim so the pale dust shows on the tan wicker
      ctx.fillStyle = 'rgba(255,240,200,' + al + ')'; ctx.fillRect(px0, py0, sz, sz);
    }
    if (mark && ((tickN >> 3) & 1)) text('!', x, fl - 48, { align: 'center', scale: 2, color: COL.red });
  }
  // the racing mound of dirt (jump it!)
  function drawMound(V) {
    const fl = V.cfg.floor, x = Math.round(V.mx), d = V.cdir, tl = Math.min(x, x - d * 38);
    ctx.fillStyle = 'rgba(30,12,4,0.3)'; ctx.fillRect(tl, fl - 1, 38, 3);                                                                              // the trail of churned floor
    ctx.fillStyle = 'rgba(58,34,16,0.8)'; for (let i = 1; i < 7; i++) ctx.fillRect(x - d * i * 6, fl - 1 - (i & 1), 2, 2);
    const rows = [[8, 10], [5, 16], [2, 22], [0, 24]];                                                                                                  // [y above floor, width]
    ctx.fillStyle = '#3a2210'; rows.forEach(([y, wd], i) => ctx.fillRect(x - (wd >> 1) - 1, fl - y - 3 - (i === 3 ? 0 : 0), wd + 2, 4));
    ctx.fillStyle = '#e8b868'; rows.forEach(([y, wd]) => ctx.fillRect(x - (wd >> 1), fl - y - 2, wd, 2));
    ctx.fillStyle = '#fbe2a6'; ctx.fillRect(x - 3, fl - 10, 6, 1); ctx.fillRect(x - 7, fl - 7, 4, 1);
    for (let i = 0; i < 9; i++) {                                                                                                                       // dirt flung up behind it
      const ph = ((tickN * 1.1 + i * 17) % 22) / 22, px0 = Math.round(x - d * (6 + ph * 22 + (i % 3) * 3)), py0 = Math.round(fl - 3 - Math.sin(ph * Math.PI) * (8 + (i % 4) * 3));
      ctx.fillStyle = 'rgba(60,34,14,0.7)'; ctx.fillRect(px0 - 1, py0 - 1, 4, 4); ctx.fillStyle = 'rgba(255,240,200,' + (1 - ph).toFixed(2) + ')'; ctx.fillRect(px0, py0, 2 + (i & 1), 2 + (i & 1));
    }
  }
  function drawViperDust(w) {
    const V = w.viper, c = V.cfg, ph = Math.min(V.phase, 2);
    if (V.st === 'warn' || V.st === 'sWarn') {
      const dur = V.st === 'warn' ? (V.under ? c.underWarn : c.warn)[ph] : c.strikeWarn[ph], k = Math.min(1, V.t / dur);
      dustPatch(V, V.x, k, V.st === 'sWarn' || V.under);
      if (V.dual === 1) dustPatch(V, V.x2, k, false);
    } else if (V.dual === 1 && (V.st === 'rise' || V.st === 'up' || V.st === 'sink')) dustPatch(V, V.x2, 1, false);       // the second patch keeps swelling while he is up at the first
    else if (V.st === 'cWarn') dustPatch(V, V.x, Math.min(1, V.t / c.chaseWarn[ph]), false);
    else if (V.st === 'chase') drawMound(V);
  }
  function drawViper(w) {
    const V = w.viper, fl = V.cfg.floor, flash = V.flash > 0 && ((tickN >> 1) & 1), face = V.face;
    const H = [83, 84, 78, 33];
    const emerge = (fr, fi, sx, flip, sh) => {                                // draw a frame rising out of / sinking into the floor, clipped at the floor line
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, VW, fl + 1); ctx.clip();
      vFrame(fi, V.x + (sh || 0), fl + Math.round((1 - fr) * H[fi]) + 1, flip, 0, flash); ctx.restore();
    };
    switch (V.st) {
      case 'rise': case 'up': case 'sink': { const fr = w.viperFrac(); emerge(fr, 1, 0, face > 0); break; }
      case 'sRise': emerge(w.viperFrac(), 1, 0, face > 0); break;
      case 'coil': { const sh = (tickN & 2) ? 2 : -2; vFrame(2, V.x + sh, fl + 1, face < 0, 0, flash); break; }
      case 'lunge': {
        const u = Math.min(1, V.t / V.ldur), tx = Math.round(V.tx), hot = (tickN >> 2) & 1;
        ctx.fillStyle = hot ? 'rgba(255,70,50,0.6)' : 'rgba(255,70,50,0.3)';                                                                            // where he will land: a red bracket on the floor
        ctx.fillRect(tx - 26, fl - 1, 52, 2); ctx.fillRect(tx - 26, fl - 6, 2, 5); ctx.fillRect(tx + 24, fl - 6, 2, 5);
        ctx.fillStyle = 'rgba(6,8,22,0.3)'; ctx.fillRect(Math.round(V.lx - 18), fl - 1, 36, 2);                                                         // his shadow on the floor
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, VW, fl + 1); ctx.clip();
        if (u < 0.45) vFrameS(4, V.lx, V.ly + 12, V.dir > 0, flash, 1.5, 64); else vFrameS(5, V.lx, V.ly + 22, V.dir > 0, flash, 1.5, 41);
        ctx.restore(); break;
      }
      case 'attack': {
        const wnd = V.cfg.windup[Math.min(V.phase, 2)], winding = V.t < wnd, sh = winding ? ((tickN & 2) ? 1 : -1) : 0;
        vFrame(0, V.x + sh, fl + 1, face < 0, 0, flash);
        if (winding) glow(V.x + face * 50, fl - 42, 6 + 8 * (V.t / wnd), 0.35 + 0.35 * (V.t / wnd), '176,90,255');        // venom gathering in his mouth
        break;
      }
      case 'sink2': { const fr = w.viperFrac(); ctx.save(); ctx.beginPath(); ctx.rect(0, 0, VW, fl + 1); ctx.clip(); vFrame(0, V.x, fl + Math.round((1 - fr) * 83) + 1, face < 0, 0, flash); ctx.restore(); break; }
      case 'dying': case 'dead': {
        const fr = w.viperFrac(), sh = (tickN & 2) ? 2 : -2;
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, VW, fl + 1); ctx.clip();
        vFrame(0, V.x + sh * (V.st === 'dying' ? 1 : 0), fl + Math.round((1 - fr) * 83) + 1, face < 0, 0, (tickN >> 1) & 1); ctx.restore(); break;
      }
      default: break;
    }
  }
  // venom globs and the puddles they leave, and the groggy stars around your head
  function drawViperVenom(w) {
    const V = w.viper, fl = V.cfg.floor, p = w.player;
    V.splats.forEach((s) => { const a = 1 - s.t / 40, wd = 6 + Math.min(10, s.t >> 1); ctx.fillStyle = 'rgba(140,60,220,' + (0.7 * a).toFixed(2) + ')'; ctx.fillRect(Math.round(s.x - wd / 2), fl - 2, wd, 2); ctx.fillStyle = 'rgba(214,160,255,' + (0.6 * a).toFixed(2) + ')'; ctx.fillRect(Math.round(s.x - wd / 2) + 2, fl - 2, 2, 1); });
    V.puddles.forEach((q) => {
      const fade = Math.min(1, (q.life - q.t) / 40), wd = Math.round(26 * Math.min(1, q.t / 8)), x0 = Math.round(q.x - wd / 2);
      glow(q.x, fl - 2, 14, 0.12 * fade, '176,90,255');
      ctx.fillStyle = 'rgba(48,14,84,' + (0.85 * fade).toFixed(2) + ')'; ctx.fillRect(x0 - 1, fl - 5, wd + 2, 5);
      ctx.fillStyle = 'rgba(150,64,230,' + (0.9 * fade).toFixed(2) + ')'; ctx.fillRect(x0, fl - 4, wd, 3);
      ctx.fillStyle = 'rgba(226,176,255,' + (0.85 * fade).toFixed(2) + ')'; ctx.fillRect(x0 + 3, fl - 4, 5, 1); ctx.fillRect(x0 + wd - 8, fl - 3, 3, 1);
      if (((tickN + Math.round(q.x)) & 31) < 4) { ctx.fillStyle = 'rgba(226,176,255,' + fade.toFixed(2) + ')'; ctx.fillRect(x0 + 6 + ((Math.round(q.x) * 7) % (wd - 8 > 1 ? wd - 8 : 1)), fl - 6, 2, 2); }   // a bubble pops now and then
    });
    V.venom.forEach((e) => {
      const cx = Math.round(e.x + 4), cy = Math.round(e.y + 4);
      glow(cx, cy, 9, 0.35, '176,90,255');
      ctx.fillStyle = '#2a0e44'; ctx.fillRect(cx - 4, cy - 2, 8, 5); ctx.fillRect(cx - 2, cy - 4, 4, 9);
      ctx.fillStyle = '#9a3fe0'; ctx.fillRect(cx - 3, cy - 2, 6, 4); ctx.fillRect(cx - 2, cy - 3, 4, 6);
      ctx.fillStyle = '#e0b0ff'; ctx.fillRect(cx - 2, cy - 2, 2, 2);
      if ((tickN & 3) === 0) parts.push({ x: e.x + 4 - e.vx * 3, y: e.y + 6, vx: 0, vy: 0.5, life: 14, color: '#9a3fe0' });                          // drips behind it
    });
    if (p.groggy > 0 && !p.dead) {
      const pcx = p.x + p.w / 2 - cam, top = p.y - 5, fade = Math.min(1, p.groggy / 30);
      glow(pcx, p.y + p.h / 2, 12, 0.22 * fade, '150,255,60');
      for (let k = 0; k < 3; k++) {
        const ang = tickN * 0.14 + k * 2.09;
        sparkle(pcx + Math.cos(ang) * 9, top + Math.sin(ang) * 3, 0.5 + 0.5 * Math.sin(tickN * 0.3 + k), k === 1 ? '#ffe27a' : '#b8ff60');
      }
      if ((tickN >> 3) & 1) text('GROGGY', pcx, top - 12, { align: 'center', color: COL.green });
    }
  }
  function drawViperBar(w) {
    const V = w.viper, bw = 200, x = Math.round((VW - bw) / 2), y = 29, frac = Math.max(0, V.hp / V.maxHp), vul = w.viperVulnerable();
    ctx.fillStyle = 'rgba(26,28,44,0.75)'; ctx.fillRect(x - 36, y - 3, bw + 40, 14);
    text('VIPER', x - 32, y, { color: COL.orange });
    ctx.fillStyle = '#333c57'; ctx.fillRect(x + 34, y, bw - 34, 7);
    ctx.fillStyle = V.flash > 0 ? '#ffffff' : (vul ? COL.green : COL.red); ctx.fillRect(x + 35, y + 1, Math.round((bw - 36) * frac), 5);        // green while he can be hurt
  }
  function drawDodgeBar(w) {
    const D = w.dodge, bw = 214, x = Math.round((VW - bw) / 2), y = 29;
    const left = w.dodgeLeft(), total = D.cfg.stageSecs.reduce((a, b) => a + b, 0), mm = Math.floor(Math.ceil(left) / 60), ss = Math.ceil(left) % 60;
    ctx.fillStyle = 'rgba(26,28,44,0.75)'; ctx.fillRect(x, y - 3, bw, 19);
    text('SURVIVE', x + 6, y, { color: COL.orange });
    text(mm + ':' + pad(ss, 2), x + 62, y, { color: D.phase === 'won' ? COL.green : COL.white });
    D.m.forEach((m, i) => {                                                    // one little box per machine: its colour while it works, red when it is about to go, grey when it is dead
      const bx = x + 108 + i * 34, dead = m.st === 'dead', bad = m.st === 'smoke' || m.st === 'fire';
      const col = dead ? '#4a4a58' : bad && ((tickN >> 3) & 1) ? '#e8483c' : ['#3f8ee0', '#f0be3c', '#9a58d8'][m.skin] || '#ffffff';
      ctx.fillStyle = '#1a1c2c'; ctx.fillRect(bx, y - 1, 28, 7); ctx.fillStyle = col; ctx.fillRect(bx + 1, y, 26, 5);
      if (dead) { ctx.fillStyle = '#1a1c2c'; ctx.fillRect(bx + 4, y + 2, 20, 1); }
    });
    ctx.fillStyle = '#333c57'; ctx.fillRect(x + 4, y + 10, bw - 8, 2);
    ctx.fillStyle = COL.orange; ctx.fillRect(x + 4, y + 10, Math.round((bw - 8) * (1 - left / total)), 2);
  }

  function drawBossBar(w) {
    if (w.sky) { drawSkyBar(w); return; }
    const b = (w.eye && w.eye.state !== 'sleep') ? w.eye : w.boss;
    if (!b || b.state === 'sleep' || b.state === 'dead') return;
    const inv = w.bossCfg.type === 'invaders';
    if (inv && b.state === 'wait') return;
    if (inv && b.state === 'tub' && b.tubs.length > 1) {                    // after the split: one small health bar for each tub
      const live = b.tubs.filter((t) => t.state !== 'gone' || true).slice(1), bw2 = 120, y2 = 29;
      ctx.fillStyle = 'rgba(26,28,44,0.75)'; ctx.fillRect(VW / 2 - bw2 - 12, y2 - 3, bw2 * 2 + 24, 14);
      live.forEach((t, i) => {
        const bx = VW / 2 - bw2 - 6 + i * (bw2 + 12), fr = Math.max(0, t.hp / t.maxHp);
        ctx.fillStyle = '#333c57'; ctx.fillRect(bx, y2, bw2, 7);
        ctx.fillStyle = t.flash > 0 ? '#ffffff' : (t.enr ? COL.orange : COL.red); ctx.fillRect(bx + 1, y2 + 1, Math.round((bw2 - 2) * fr), 5);
      });
      return;
    }
    const nm = (inv ? b.barName : (b === w.eye ? b.name : w.bossCfg.name)) || 'COBRA CHICKEN', rat = nm.length > 6, off = nm.length > 9 ? 54 : rat ? 44 : 12;         // (the longer name needs more room)
    const bw = 200, x = (VW - bw) / 2, y = 29, frac = Math.max(0, inv ? b.barFrac : b.hp / b.maxHp);
    ctx.fillStyle = 'rgba(26,28,44,0.75)'; ctx.fillRect(x - 36, y - 3, bw + 40, 14);
    text(nm, x - 32, y, { color: COL.orange });
    ctx.fillStyle = '#333c57'; ctx.fillRect(x + off, y, bw - off, 7);
    ctx.fillStyle = b.flash > 0 ? '#ffffff' : (b.state === 'grounded' || b.state === 'stunned' || b.state === 'dazed' || b.state === 'exposed' ? COL.green : COL.red);
    ctx.fillRect(x + off + 1, y + 1, Math.round((bw - off - 2) * frac), 5);
  }

  function drawPlayer(w) {
    const p = w.player;
    if (p.invuln > 0 && !p.dead && ((tickN >> 2) & 1)) return;
    let f = 0;
    if (p.dead) f = 5;
    else if (p.pole) f = p.pole.phase === 'slide' ? 4 : (p.pole.phase === 'walk' ? [1, 2, 3, 2][Math.floor(p.runT / 5) & 3] : 0);
    else if (p.crouch) f = p.onGround && Math.abs(p.vx) > 0.15 ? [2, 6, 2, 7][Math.floor(p.runT / 3) & 3] : 2;       // 6 and 7 = the crouch-walk waddle
    else if (!p.onGround) f = (Math.abs(p.vx) < 0.45 && SH('player').frames > 8) ? 8 : 4;                 // 8 = jumping straight up (no lean); 4 = the leaning jump
    else if (Math.abs(p.vx) > 0.15) f = [1, 2, 3, 2][Math.floor(p.runT / 5) & 3];
    const pcx = p.x + p.w / 2, pcy = p.y + p.h / 2;
    if (p.shield > 0 && !p.dead) {
      const warn = p.shield < 100 && ((tickN >> 2) & 1);                        // flickers when it is about to run out
      const pulse = 0.5 + 0.5 * Math.sin(tickN * 0.2);
      if (!warn) {
        glow(pcx - cam, pcy, 22 + pulse * 3, 0.68 + pulse * 0.17, '255,205,100');
        glow(pcx - cam, pcy, 10, 0.35, '255,255,230');
      }
    }
    if (p.blaster > 0 && !p.dead && !(p.blaster < 100 && ((tickN >> 2) & 1))) glow(pcx - cam, pcy, 14, 0.32, '255,210,70');
    if (!p.dead && !p.pole) playerShadow(w, p);
    if (p.carpet && !p.dead) {                                                  // riding the magic carpet: it tilts into the turn and bobs
      const bob = Math.sin(tickN * 0.15) * 1.5;
      glow(pcx - cam, p.y + p.h + 4, 26, 0.16, '255,205,90');
      carpetImg(pcx - cam, p.y + p.h + 4 + bob, Math.max(-0.25, Math.min(0.25, p.vx * 0.1)) + (p.vy * 0.04));
      if (tickN % 3 === 0) parts.push({ x: pcx - p.facing * 18 + Math.random() * 6, y: p.y + p.h + 5 + Math.random() * 6, vx: -p.facing * 0.3, vy: 0.2, life: 22, color: Math.random() < 0.5 ? '#ffcd75' : '#73eff7' });
      f = 0; playerOutline(f, pcx, p.y + p.h + bob, p.facing < 0); character('player', f, pcx, p.y + p.h + bob, p.facing < 0);
    } else { playerOutline(f, pcx, p.y + p.h, p.facing < 0); character('player', f, pcx, p.y + p.h, p.facing < 0); }
    if (p.shield > 0 && !p.dead) {                                              // second, additive pass = the character itself glows
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.28 + 0.12 * Math.sin(tickN * 0.2);
      character('player', f, pcx, p.y + p.h, p.facing < 0);
      ctx.restore();
      for (let k = 0; k < 3; k++) {                                              // little stars orbiting the character
        const ang = tickN * 0.07 + k * 2.09;
        sparkle(pcx - cam + Math.cos(ang) * 11, pcy + Math.sin(ang) * 9, 0.5 + 0.5 * Math.sin(tickN * 0.2 + k * 2), k === 1 ? '#ffffff' : '#ffcd75');
      }
    }
  }

  function drawHUD(w) {
    drawBossBar(w);
    if (w.dodge) drawDodgeBar(w);
    if (w.viper) drawViperBar(w);
    if (w.cow) drawCowBar(w);
    ctx.fillStyle = 'rgba(26,28,44,0.6)'; ctx.fillRect(0, 0, VW, 25);       // keeps the numbers readable over clouds
    text('SCORE', 8, 5, { color: COL.yellow });
    text(pad(w.score, 6), 8, 14);
    text(pickupName(), 112, 5, { color: COL.yellow });
    text(pad(w.coinCount, 2) + '/' + pad(w.totalCoins, 2), 112, 14);
    if (w.totalCoins > 0 && w.coinCount >= w.totalCoins) goldPoop(104, 17, w.t, 0);          // every poop in this level collected so far
    text('TIME', 200, 5, { color: COL.yellow });
    const secs = Math.ceil(w.timeLeft / 60);
    text(pad(secs, 3), 200, 14, { color: secs <= 30 && ((tickN >> 3) & 1) ? COL.red : COL.white });
    if (w.hard) text(w.insane ? 'INSANE' : 'HARD', w.insane ? 154 : 160, 9, { color: ((tickN >> 5) & 1) ? COL.red : (w.insane ? COL.white : COL.orange) });
    text('LIVES', VW - 8 - w.maxLives * 11, 5, { color: COL.yellow });
    if (w.player.blaster > 0) {                                 // golden poop timer
      const forever = w.player.blaster > 1e8, left = forever ? 1 : Math.min(1, w.player.blaster / w.blasterFrames), low = !forever && w.player.blaster < 100;
      text('FIRE', 160, 5, { color: '#ffd23f' });
      ctx.fillStyle = '#333c57'; ctx.fillRect(160, 15, 34, 5);
      ctx.fillStyle = low && ((tickN >> 2) & 1) ? COL.red : '#ffd23f'; ctx.fillRect(161, 16, Math.round(32 * left), 3);
    }
    if (w.player.shield > 0) {                                  // shield timer: visa icon + draining bar
      const left = w.player.shield / w.shieldFrames, low = w.player.shield < 100;
      sheetFrame('power', 0, 230, 4, false, 16, 16);
      text('SHIELD', 250, 5, { color: COL.yellow });
      ctx.fillStyle = '#333c57'; ctx.fillRect(250, 15, 50, 5);
      ctx.fillStyle = low && ((tickN >> 2) & 1) ? COL.red : COL.yellow; ctx.fillRect(251, 16, Math.round(48 * left), 3);
    }
    if (hint && hint.t > 0 && !(hint.after && w.t < hint.after)) {                                      // tutorial tip (hint.after = wait until the level title has gone)
      const a = Math.min(1, hint.t / 30, (300 - hint.t) / 15 + 0.2); ctx.globalAlpha = a;
      const hw = Math.max(140, ((A && A.textWidth) ? A.textWidth(hint.str) : 0) + 16), hy = (w.dodge || w.viper || w.cow) ? 52 : 36;           // the box grows with a long tip (and sits under the clock in the tire level)
      ctx.fillStyle = 'rgba(26,28,44,0.8)'; ctx.fillRect(Math.round(VW / 2 - hw / 2), hy, hw, 16);
      ctx.fillStyle = '#ffcd75'; ctx.fillRect(Math.round(VW / 2 - hw / 2), hy, hw, 1); ctx.fillRect(Math.round(VW / 2 - hw / 2), hy + 15, hw, 1);
      text(hint.str, VW / 2, hy + 4, { color: COL.yellow, align: 'center' });
      ctx.globalAlpha = 1;
    }
    if (w.lives > 5) { sheetFrame('objects', 7, VW - 8 - 11 + 1, 13, false, 10, 10); text('X' + w.lives, VW - 8 - 12, 15, { align: 'right', color: COL.yellow }); }          // 6 or more lives: a heart and a number (so a good player can stack them)
    else for (let i = 0; i < w.lives; i++) sheetFrame('objects', 7, VW - 8 - (Math.min(5, w.maxLives) - i) * 11 + 1, 13, false, 10, 10);
  }

  // ------------------------------------------------------------------ screens
  function drawLoading() {
    ctx.fillStyle = COL.dark; ctx.fillRect(0, 0, VW, VH);
    text('LOADING...', VW / 2, VH / 2 - 4, { align: 'center' });
  }

  const UI = { rects: [] };                                   // clickable rows of the screen being drawn (main menu, try-again card)
  let titleIdx = 0, goIdx = 0;
  // DISCLAIMER pop-up: opens by itself once per page load (right after the first click on the title picture) and whenever the "!" button on the title screen is pressed
  let discOn = false, discT = 0, discSeen = false;
  function openDisclaimer() { discOn = true; discT = 0; discSeen = true; FR.Audio.sfx('select'); }
  function drawDisclaimer() {
    ctx.fillStyle = 'rgba(13,14,23,0.78)'; ctx.fillRect(0, 0, VW, VH);
    const lines = []; (CFG.disclaimer || []).forEach((p) => { if (!p) lines.push(''); else wrapText(p, 34).forEach((l) => lines.push(l)); });
    const lh = 10, h = 44 + lines.length * lh + 14, y = Math.round((VH - h) / 2);
    panel(48 + OX(), y, 288, h);
    text('DISCLAIMER', VW / 2, y + 10, { align: 'center', scale: 2, color: COL.yellow, shadowColor: COL.red });
    lines.forEach((l, k) => text(l, VW / 2, y + 34 + k * lh, { align: 'center', color: COL.white }));
    if (discT > 20 && ((tickN >> 5) & 1)) text(((window.matchMedia && matchMedia('(pointer:coarse)').matches) ? 'TAP' : 'PRESS ANY KEY OR CLICK') + ' TO CONTINUE', VW / 2, y + h - 12, { align: 'center', color: COL.cyan });
  }
  // can this browser keep the game's saved progress (unlocked levels, collection, boss counters)? Some privacy settings / private windows say no: the title screen then warns about it
  const noSave = (() => { try { g.localStorage.setItem('funkrunner.t', '1'); const ok = g.localStorage.getItem('funkrunner.t') === '1'; g.localStorage.removeItem('funkrunner.t'); return !ok; } catch (e) { return true; } })();
  let titleSplash = true, splashHit = false;                  // the first screen after loading: just the picture + title + PRESS ANY KEY (no menu); any key or click goes on to the menu
  function titleItems() { const a = [{ id: 'new', t: 'NEW RUN' }, hardUnlocked() ? { id: 'hard', t: 'HARD RUN', hard: true } : { id: 'hard', t: 'HARD RUN - LOCKED', hard: true, locked: true }, insaneUnlocked() ? { id: 'insane', t: 'INSANE RUN', insane: true } : { id: 'insane', t: 'INSANE RUN - LOCKED', insane: true, locked: true }]; if (selectOn()) a.push({ id: 'levels', t: 'LEVEL SELECT' }); a.push({ id: 'coll', t: 'COLLECTION' }, { id: 'scores', t: 'SCOREBOARD' }, { id: 'music', t: 'MUSIC: ' + musicName() }, { id: 'options', t: 'OPTIONS' }); return a; }
  // ------------------------------------------------------------ MUSIC CHANGER (title menu + options): AUTO = every screen/level plays its own song; pick a song and it plays everywhere
  const MUSIC_TRACKS = () => [['auto', 'AUTO'], ['shuffle', 'SHUFFLE']].concat((CFG.musicTracks || []).filter((t) => !FR.Audio.hasMusic || FR.Audio.hasMusic(t[0])));
  const musicName = () => { const t = MUSIC_TRACKS().find((q) => q[0] === OPT.music); return t ? t[1] : 'AUTO'; };
  const ctxMusic = () => (state === 'playing' || state === 'paused' || (state === 'settings' && MENU.from === 'paused') ? ((world && world.level.music) || 'level') : 'title');
  let lastShuffle = '', shuffleAt = 0;
  function playMus(name) {
    let n = OPT.music && OPT.music !== 'auto' ? OPT.music : name;
    if (n === 'shuffle') {                                                   // a random song (never the same twice in a row); a new one on every screen / level and every 2.5 minutes
      const L = MUSIC_TRACKS().slice(2).map((t) => t[0]).filter((t) => t !== lastShuffle); n = lastShuffle = L[Math.floor(Math.random() * L.length)] || name; shuffleAt = tickN;
    }
    FR.Audio.playMusic(n);
  }
  function musicStep(d) {                                                    // d = +1 next song / -1 previous (also the SKIP button)
    const L = MUSIC_TRACKS(), i = Math.max(0, L.findIndex((q) => q[0] === OPT.music));
    OPT.music = L[(i + d + L.length) % L.length][0]; saveOpt(); playMus(ctxMusic());
  }
  // visa / golden poop COLLECTION counters: each counts at most ONCE per level attempt (picking it up again after a checkpoint respawn does not count)
  function pickCount(k) {
    if (!world) return; world.pkDone = world.pkDone || {}; if (world.pkDone[k]) return; world.pkDone[k] = true;
    const pl = world.player; statAdd(k, 1).forEach((c) => popup(pl.x, pl.y - 26, 'NEW! ' + c.name + ' ADDED TO COLLECTION', COL.cyan));
  }
  function openMusic(direct) {                                                // the song list (from the title menu or the options)
    if (direct) { FR.Audio.sfx('select'); MENU.from = state; state = 'settings'; stateT = 0; stage.dataset.state = 'settings'; FR.Input.clearPressed(); MENU.opened = 'direct'; }
    MENU.page = 'music'; MENU.drag = -1; MENU.listen = false; MENU.note = '';
    MENU.idx = 1 + Math.max(0, MUSIC_TRACKS().findIndex((q) => q[0] === OPT.music)); MENU.mOff = 0;       // (row 0 is BACK, at the top)
  }
  function titleAct(id) {
    FR.Audio.sfx('select');
    if (id === 'new') startGame();
    else if (id === 'hard') { if (hardUnlocked()) startGame('hard'); else titleNote = 150; }
    else if (id === 'insane') { if (insaneUnlocked()) startGame('insane'); else titleNote = 150; }
    else if (id === 'levels') { selIdx = 0; selOff = 0; setState('select'); }
    else if (id === 'coll') { MENU.opened = 'direct'; openCollection(); }
    else if (id === 'scores') setState('scores');
    else if (id === 'options') openMenu();
    else if (id === 'music') openMusic(true);
  }
  // THE TITLE SCREEN WALKER: in the background of the main menu the player walks over the bridge, up the stairs and collects poops on the way to the golden toilet.
  // WALK = the path on the title picture (x, y of his feet in the 384x224 screen); he gets smaller as he gets further away. Only used with assets/title_bg.jpg.
  const WALK = [[322, 177], [305, 180], [285, 181], [265, 182], [245, 184], [228, 190], [212, 196], [196, 202], [180, 206], [160, 207], [142, 208], [128, 208], [111, 194], [86, 177], [49, 156], [38, 142], [46, 131], [63, 120], [78, 113], [100, 108], [112, 100], [126, 90], [142, 80], [158, 74], [172, 84], [186, 88], [200, 88]];
  const WALK_SEG = WALK.map((p, i) => (i ? Math.hypot(p[0] - WALK[i - 1][0], p[1] - WALK[i - 1][1]) : 0)), WALK_LEN = WALK_SEG.reduce((a, b) => a + b, 0);
  const WALK_SPEED = 0.3, WALK_STAY = 330, WALK_START = 40, WALK_POOPS = 13;       // units per frame / frames he waits at the toilet / frames before he appears / poops on the way
  let walkT = 0;
  const walkAt = (d) => { let i = 1; while (i < WALK.length - 1 && d > WALK_SEG[i]) { d -= WALK_SEG[i]; i++; } const a = WALK[i - 1], b = WALK[i], f = Math.max(0, Math.min(1, d / (WALK_SEG[i] || 1))); return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, left: b[0] < a[0] - 0.01 }; };
  const walkSize = (y) => Math.round(24 * (0.55 + Math.max(0, Math.min(1, (y - 88) / 122)) * 0.3));       // further up the path = further away = smaller
  function titleWalker() {
    walkT++;
    const total = WALK_LEN / WALK_SPEED, cycle = WALK_START + total + WALK_STAY + 60, u = (walkT % cycle) - WALK_START;
    const d = Math.max(0, Math.min(u, total)) * WALK_SPEED, sm = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = true;
    // the poops, evenly spaced along the path (the first a little way in, the last just before the toilet)
    const cs = SH('coin'), ca = cs.anim || [0, 1, 2, 1];
    for (let k = 0; k < WALK_POOPS; k++) {
      const pd = WALK_LEN * (0.04 + 0.9 * k / (WALK_POOPS - 1)), p = walkAt(pd), got = u >= 0 && d >= pd - 2, age = got ? (d - pd) / WALK_SPEED : 0;
      if (got && age > 16) continue;                                                       // collected: gone
      if (u < 0 && walkT % cycle > cycle - 60) continue;                                   // (the screen is empty for a moment between two walks)
      const sz = walkSize(p.y) / 24, dw = cs.fw * 0.5 * sz * 1.3, dh = cs.fh * 0.5 * sz * 1.3, bob = got ? -age * 0.5 : Math.round(Math.sin(walkT * 0.08 + k) * 1);
      ctx.globalAlpha = got ? 1 - age / 16 : 1;
      sheetFrame('coin', ca[(Math.floor(walkT / (cs.speed || 8)) + k) % ca.length], p.x - dw / 2, p.y - dh * 0.8 + bob, false, dw, dh * (got ? 1 + age * 0.03 : 1));
    }
    ctx.globalAlpha = 1;
    if (u >= 0 && u < total + WALK_STAY + 40) {
      const w = walkAt(d), arrived = u >= total, sz = walkSize(w.y), fr = arrived ? 0 : [1, 2, 3, 2][(walkT >> 4) & 3];
      ctx.globalAlpha = u < 20 ? u / 20 : (u > total + WALK_STAY ? Math.max(0, 1 - (u - total - WALK_STAY) / 40) : 1);
      ctx.fillStyle = 'rgba(20,10,30,0.35)'; ctx.beginPath(); ctx.ellipse(w.x, w.y, sz * 0.3, sz * 0.1, 0, 0, 7); ctx.fill();
      sheetFrame('player', fr, w.x - sz / 2, w.y - sz + 1, arrived ? false : w.left, sz, sz);
    }
    ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = sm;
  }
  function drawTitle() {
    const camX = tickN * 0.6;
    cam = 0;
    if (A.titleImage) ctx.drawImage(A.titleImage, 0, 0, VW, VH);
    else {
      if (A.titleBg) { const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = true; ctx.drawImage(A.titleBg, 0, 0, VW, VH); ctx.imageSmoothingEnabled = sm; if (state === 'title') titleWalker(); }      // the picture made for the title screen
      else {
      drawBackground(camX);
      for (let x = 0; x < VW; x += T) { sheetFrame('tiles', 0, x, 12 * T, false, T, T); sheetFrame('tiles', 1, x, 13 * T, false, T, T); }
      // a tiny running demo on the ground
      const px = 28 + ((tickN * 0.9) % (VW - 56));
      character('player', [1, 2, 3, 2][(tickN >> 3) & 3], px, 12 * T, false);
      for (let i = 0; i < 5; i++) pickup(60 + i * 56, 10 * T + Math.round(Math.sin(tickN * 0.05 + i) * 3), tickN, i);
      }
      const title = String(CFG.title || 'POO TO THE LOO').toUpperCase();
      let sc = 3; while (A.textWidth(title, sc) > VW - 24 && sc > 1) sc--;
      const bob = Math.round(Math.sin(tickN * 0.06) * 3);
      const ink = A.titleBg ? { c: '#fff4d8', o: '#2a1040', s: '#150826', sub: '#ffe28a' } : null;      // with the title picture: cream letters in a deep purple outline, so they stand out from the orange sky and the gold toilet
      const outlined = (str, y, scale, col, o) => { if (o) for (let a = 0; a < 8; a++) text(str, VW / 2 + Math.round(Math.cos(a * 0.785) * scale * 0.9), y + Math.round(Math.sin(a * 0.785) * scale * 0.9), { align: 'center', scale, color: ink.o, shadow: false }); text(str, VW / 2, y, { align: 'center', scale, color: col, shadowColor: o ? ink.s : undefined }); };
      if (ink) outlined(title, 30 + bob, sc, ink.c, true); else text(title, VW / 2, 30 + bob, { align: 'center', scale: sc, color: COL.yellow, shadowColor: COL.red });
      if (CFG.subtitle) { const sub = String(CFG.subtitle).toUpperCase(), sy = 30 + sc * 7 + 10 + bob; if (ink) outlined(sub, sy, 1, ink.sub, true); else text(sub, VW / 2, sy, { align: 'center', color: COL.cyan }); }
    }
    // the main menu list: NEW RUN / LEVEL SELECT / COLLECTION / SCOREBOARD / OPTIONS
    if (titleSplash && state === 'title') {                                    // the clean title screen: nothing but the art, the title and a blinking prompt
      const a = 0.78 + 0.22 * Math.sin(tickN * 0.07), ol = (str, y, sc, col) => { for (let k = 0; k < 8; k++) text(str, VW / 2 + Math.round(Math.cos(k * 0.785) * sc), y + Math.round(Math.sin(k * 0.785) * sc), { align: 'center', scale: sc, color: '#150826', shadow: false }); text(str, VW / 2, y, { align: 'center', scale: sc, color: col, shadow: false }); };
      ctx.save(); ctx.globalAlpha = a;
      ol('PRESS ANY KEY', 126, 2, '#fff4d8');
      ol('TO CONTINUE', 148, 1, '#ffe28a');
      ctx.restore(); UI.rects = []; return;
    }
    const items = titleItems(), n = items.length, ph = 12 + n * 13, py = (A.titleBg ? 92 : 80) - (n > 6 ? 10 : 0);      // (a little lower with the title picture, so the walker's last steps up by the toilet stay in view)
    panel(118, py, 148, ph);
    UI.rects = [];
    items.forEach((it, k) => {
      const y = py + 8 + k * 13, sel = k === titleIdx;
      if (sel) { ctx.fillStyle = 'rgba(255,205,117,0.2)'; ctx.fillRect(124, y - 3, 136, 12); if ((tickN >> 4) & 1 || tickN < 10) text('>', 128, y, { color: COL.yellow, shadow: false }); }
      text(it.t, VW / 2, y, { align: 'center', color: sel ? ((it.hard || it.insane) && !it.locked ? (it.insane ? COL.white : COL.orange) : COL.yellow) : (it.locked ? '#566c86' : (it.hard || it.insane) ? COL.red : COL.white) });
      UI.rects.push({ x: 120, y: y - 3, w: 144, h: 12, id: it.id, i: k });
    });
    if (titleNote > 0) { titleNote--; text('FINISH A WHOLE NEW RUN TO UNLOCK IT', VW / 2, py + ph + 6, { align: 'center', color: COL.orange }); }
    else if (!FR.Audio.ready() && ((tickN >> 5) & 1)) text('CLICK OR PRESS A KEY FOR SOUND', VW / 2, py + ph + 6, { align: 'center', color: COL.gray });
    const Ik = FR.Input, bk = Ik.bindings(), nm = Ik.keyName;
    const mv = Ik.isDefault('left') && Ik.isDefault('right') ? 'ARROWS/WASD' : nm(bk.left[0]) + '/' + nm(bk.right[0]);
    const jp = Ik.isDefault('jump') ? 'SPACE' : nm(bk.jump[0]), fr = Ik.isDefault('fire') ? 'SHIFT' : nm(bk.fire[0]);
    if (window.matchMedia && matchMedia('(pointer:coarse)').matches) { text('TAP TO SELECT   TURN YOUR PHONE SIDEWAYS', VW / 2, 208, { align: 'center', color: COL.white }); return; }       // touch screens: no keyboard hints
    text(mv + ' MOVE   ' + jp + ' JUMP   ' + fr + ' FIRE', VW / 2, 203, { align: 'center', color: COL.white });
    text(nm(bk.crouch[0]) + ' CROUCH   M MUTE   ESC MENU', VW / 2, 213, { align: 'center', color: COL.gray });
  }

  let SELBACK = { x: 64, y: 0, w: 40, h: 14 }, selBackHot = false;                    // the BACK button of the level select
  let SELR = [], SEL_N = 0;                                                         // clickable rows of the level select / slots of the collection page
  function drawSelect() {
    drawTitle(); SELR = [];
    ctx.fillStyle = 'rgba(26,28,44,0.7)'; ctx.fillRect(0, 0, VW, VH);
    // as levels get added the list grows: two-line rows while they fit, then one-line rows, then a scrolling window (never taller than the screen)
    const n = FR.LEVELS.length, room = VH - 8 - 64;
    const two = n * 22 <= room, rowH = two ? 22 : 14, vis = two ? n : Math.min(n, Math.floor(room / rowH));
    selVis = vis; selOff = Math.max(0, Math.min(n - vis, selOff)); const off = selOff;      // the window only moves with the keys / the wheel, never because the mouse hovers a row
    const h = 64 + vis * rowH, y = Math.round((VH - h) / 2);
    panel(60, y, 264, h);
    text('LEVEL SELECT', VW / 2, y + 9, { align: 'center', scale: 2, color: COL.yellow, shadowColor: COL.red });
    SELBACK.y = y + 6; ctx.fillStyle = selBackHot ? 'rgba(255,205,117,0.3)' : 'rgba(255,255,255,0.08)'; ctx.fillRect(SELBACK.x, SELBACK.y, SELBACK.w, SELBACK.h);
    text('< BACK', SELBACK.x + SELBACK.w / 2, SELBACK.y + 3, { align: 'center', color: selBackHot ? COL.yellow : COL.white });
    for (let k = 0; k < vis; k++) {
      const i = off + k, lv = FR.LEVELS[i], ly = y + 32 + k * rowH, on = i === selIdx;
      SELR.push({ x: 66, y: ly - 4, w: 252, h: rowH, i });
      if (on) { ctx.fillStyle = 'rgba(115,239,247,0.18)'; ctx.fillRect(66, ly - 4, 252, rowH - 2); if ((tickN >> 4) & 1) text('>', 72, ly + (two ? 1 : 0), { color: COL.yellow }); }
      const open = levelBeaten(i);
      const nm = open ? (i + 1) + '. ' + String(lv.name || 'LEVEL').replace(/^LEVEL \d+$/, 'LEVEL ' + (i + 1)) : (i + 1) + '. ???';       // a locked level shows no name (no spoilers)
      if (open && levelGolden(i)) goldPoop(305, ly + (two ? 4 : 3), tickN, i);
      if (two) {
        text(nm, 86, ly - 1, { color: !open ? COL.gray : on ? COL.yellow : COL.white });
        if (!open) text('LOCKED', 86, ly + 8, { color: COL.gray });
        else if (lv.sub) text(String(lv.sub).toUpperCase(), 86, ly + 8, { color: on ? COL.cyan : COL.gray });
      } else {
        text(nm, 86, ly, { color: !open ? COL.gray : on ? COL.yellow : COL.white });
        if (!open) text('LOCKED', 176, ly, { color: COL.gray });
        else if (lv.sub) text(String(lv.sub).toUpperCase(), 176, ly, { color: on ? COL.cyan : COL.gray });
      }
    }
    if (off > 0) text('^', 312, y + 30, { color: COL.yellow });                                     // more levels above / below
    if (off + vis < n) text('v', 312, y + h - 34, { color: COL.yellow });
    text('CLICK OR ARROWS   ENTER PLAY   ESC BACK', VW / 2, y + h - 12, { align: 'center', color: COL.gray });
    text(levelBeaten(selIdx) ? 'PRACTICE RUN - NOT ON THE LEADERBOARD' : 'BEAT THIS LEVEL IN A RUN TO UNLOCK IT', VW / 2, y + h - 22, { align: 'center', color: COL.orange });
  }

  function drawCenterCard(lines, o) {
    o = o || {};
    const lh = (l) => 7 * (l.s || 1) + 7;                       // each line is as tall as its text + a gap
    const h = 14 + lines.reduce((a, l) => a + lh(l), 0), y = Math.round((VH - h) / 2);
    panel(72 + OX(), y, 240, h, o.border);
    let ly = y + 9;
    lines.forEach((l) => { text(l.t, VW / 2, ly, { align: 'center', color: l.c, scale: l.s }); ly += lh(l); });
  }

  function drawTally() {
    drawWorld(world, true);
    const rows = tallyLines.filter((l) => stateT >= l.at);
    const h = 34 + tallyLines.length * 13;
    const y = Math.round((VH - h) / 2) - 2;
    panel(60 + OX(), y, 264, h);
    if (goldNow && y > 16) { goldPoop(VW / 2 - 52 + OX(), y - 9, tickN, 0); text('GOLDEN POOP!', VW / 2 + 6 + OX(), y - 12, { align: 'center', color: ((tickN >> 3) & 1) ? COL.yellow : COL.white }); }
    text(hasNext() ? 'COURSE CLEAR!' : 'YOU DID IT!', VW / 2, y + 9, { align: 'center', scale: 2, color: COL.yellow, shadowColor: COL.red });
    rows.forEach((l) => {
      const ly = y + 30 + l.i * 13;
      text(l.label, 80 + OX(), ly, { color: l.total || l.gold ? COL.yellow : COL.white });
      if (l.note) text(l.note, 214 + OX(), ly, { align: 'right', color: COL.gray });
      text(fmt(l.value), 304 + OX(), ly, { align: 'right', color: l.total ? COL.yellow : COL.white });
    });
    if (bossNote && stateT > tallyLines[tallyLines.length - 1].at + 12) {
      text(bossNote.name + ' BEATEN  ' + bossNote.n + '/' + bossNote.need, VW / 2 + OX(), y + h + 8, { align: 'center', color: bossNote.done ? COL.green : COL.cyan });
      if (bossNote.fresh) text('NEW! ADDED TO COLLECTION', VW / 2 + OX(), y + h + 19, { align: 'center', color: COL.yellow });
    }
    if (megaNew && stateT > tallyLines[tallyLines.length - 1].at + 12) text('NEW! THE MEGA POOP ADDED TO COLLECTION', VW / 2 + OX(), y + h + (bossNote ? 30 : 8), { align: 'center', color: ((tickN >> 3) & 1) ? COL.yellow : COL.white });
    if (stateT > tallyLines[tallyLines.length - 1].at + 20 && ((tickN >> 5) & 1)) text(practice ? 'PRESS ENTER FOR LEVEL SELECT' : hasNext() ? 'PRESS ENTER FOR LEVEL ' + (levelIndex + 2) : 'PRESS ENTER', VW / 2, y + h - 12, { align: 'center', color: COL.cyan });
  }

  function drawGameOver() {
    drawWorld(world, true);
    ctx.fillStyle = 'rgba(26,28,44,0.55)'; ctx.fillRect(0, 0, VW, VH);
    const why = world.overReason === 'time' ? "TIME'S UP!" : world.overReason === 'bear' ? 'THE BEAR GOT YOU!' : 'OUT OF LIVES';
    UI.rects = [];
    if (practice) {                                             // a level picked from LEVEL SELECT: TRY AGAIN or go back to the menu
      const opts = [{ id: 'again', t: 'TRY AGAIN' }, { id: 'menu', t: 'BACK TO MENU' }], y0 = 70;
      panel(72 + OX(), y0, 240, 100, COL.red);
      text('GAME OVER', VW / 2, y0 + 9, { align: 'center', scale: 3, color: COL.red });
      text(why, VW / 2, y0 + 37, { align: 'center', color: COL.gray });
      text('SCORE ' + fmt(result.score), VW / 2, y0 + 49, { align: 'center', color: COL.yellow });
      opts.forEach((o, k) => {
        const y = y0 + 68 + k * 14, sel = k === goIdx;
        if (sel) { ctx.fillStyle = 'rgba(255,205,117,0.2)'; ctx.fillRect(112 + OX(), y - 3, 160, 12); text('>', 118 + OX(), y, { color: COL.yellow, shadow: false }); }
        text(o.t, VW / 2, y, { align: 'center', color: sel ? COL.yellow : COL.white });
        UI.rects.push({ x: 112 + OX(), y: y - 3, w: 160, h: 12, id: o.id, i: k });
      });
      return;
    }
    drawCenterCard([
      { t: 'GAME OVER', s: 3, c: COL.red },
      { t: why, c: COL.gray },
      { t: 'SCORE ' + fmt(result.score), c: COL.yellow },
      { t: stateT > 40 && ((tickN >> 5) & 1) ? 'PRESS ENTER' : ' ', c: COL.cyan }
    ], { border: COL.red });
  }

  function drawNameEntry() {
    ctx.fillStyle = COL.dark; ctx.fillRect(0, 0, VW, VH);
    drawBackground(tickN * 0.4);
    ctx.fillStyle = 'rgba(26,28,44,0.7)'; ctx.fillRect(0, 0, VW, VH);
  }

  function drawScores() {
    drawBackground(tickN * 0.4);
    ctx.fillStyle = 'rgba(26,28,44,0.55)'; ctx.fillRect(0, 0, VW, VH);
    panel(56, 8, 272, 208);
    const hardList = boardMode !== 'normal', insList = boardMode === 'insane', showRes = !!result && (result.mode || 'normal') === boardMode;      // the run that just finished is only highlighted on ITS list
    text(insList ? 'INSANE RUN TOP 10' : hardList ? 'HARD RUN TOP 10' : 'TOP 10 RUNNERS', VW / 2, 16, { align: 'center', scale: 2, color: insList ? COL.white : hardList ? COL.red : COL.yellow, shadowColor: hardList ? '#5d275d' : COL.red });
    if (hardUnlocked()) text('< LEFT / RIGHT: ' + (boardModes().length > 2 ? 'CHANGE' : (hardList ? 'NORMAL' : 'HARD RUN')) + ' LIST >', VW / 2, 32, { align: 'center', color: COL.gray, shadow: false });
    const entries = (board && board.entries) || [];
    const mine = showRes && result.name ? result.name.toLowerCase() : null;
    for (let i = 0; i < 10; i++) {
      const y = 45 + i * 13, e = entries[i];
      const me = e && mine && e.name.toLowerCase() === mine;
      if (me) { ctx.fillStyle = 'rgba(255,205,117,0.18)'; ctx.fillRect(64, y - 3, 256, 13); }
      const c = me ? COL.yellow : (i < 3 ? COL.white : COL.gray);
      text(String(i + 1).padStart(2, ' ') + '.', 72, y, { color: c });
      text(e ? e.name : '----------', 100, y, { color: e ? c : '#566c86' });
      text(e ? pad(e.score, 6) : '------', 312, y, { align: 'right', color: e ? c : '#566c86' });
      if (me && ((tickN >> 4) & 1)) text('>', 64, y, { color: COL.yellow, shadow: false });
    }
    // message about the run that just finished
    let msg = '', mc = COL.cyan;
    if (showRes && result.submitted) {
      if (result.rank >= 1 && result.rank <= 10) { msg = result.improved ? 'NEW PERSONAL BEST - RANK #' + result.rank + '!' : 'YOUR BEST IS ' + fmt(result.best) + ' (RANK #' + result.rank + ')'; mc = COL.green; }
      else if (result.rank > 10) { msg = 'YOU ARE RANK #' + result.rank + ' - TOP 10 NEEDS MORE ' + pickupName() + '!'; }
      else msg = 'SCORE SAVED';
    } else if (showRes) msg = 'YOUR SCORE: ' + fmt(result.score) + ' (NOT SAVED)';
    text(msg, VW / 2, 184, { align: 'center', color: mc });
    if ((tickN >> 5) & 1) text('PRESS ENTER FOR MENU', VW / 2, 197, { align: 'center' });
    if (board) text(board.source === 'server' ? 'ONLINE SCOREBOARD' : 'SCORES SAVED IN THIS BROWSER ONLY', VW / 2, 207, { align: 'center', color: '#566c86', shadow: false });
  }

  function drawIntro(w) {
    if (w.t > 130 || w.status !== 'playing') return;
    const a = w.t < 100 ? 1 : 1 - (w.t - 100) / 30;
    ctx.save(); ctx.globalAlpha = Math.max(0, a);
    text(String(w.level.name || CFG.levelName || 'LEVEL 1').toUpperCase(), VW / 2, 64, { align: 'center', scale: 3, color: COL.yellow, shadowColor: COL.red });
    if (w.level.sub) text(String(w.level.sub).toUpperCase(), VW / 2, 90, { align: 'center', color: COL.cyan });
    text(w.cow ? 'DODGE HIS POWERS  -  SHOOT THE FIST WHEN IT SLAMS' : w.viper ? 'SHOOT THE VIPER  -  DODGE HIS VENOM' : 'COLLECT ' + pickupName() + '  -  REACH THE FLAG!', VW / 2, 108, { align: 'center' });
    if (w.hard) text(w.insane ? 'INSANE RUN  -  NO CHECKPOINTS  -  NO EXTRA LIVES' : 'HARD RUN  -  NO CHECKPOINTS', VW / 2, 120, { align: 'center', color: COL.red });
    ctx.restore();
  }

  // ------------------------------------------------------------------- states
  function setState(s) {
    state = s; stateT = 0; titleNote = 0; walkT = 0;
    FR.Input.clearPressed();            // a key mashed on the previous screen must not skip this one
    const Au = FR.Audio;
    if (s === 'title' || s === 'select' || s === 'name' || s === 'scores' || s === 'credits') { LA = null; setView(384, 224); }       // menus use the normal background
    nameForm.hidden = s !== 'name';
    stage.dataset.state = s;
    if (s === 'credits') FR.Audio.playMusic('victory');                             // the credits song (it loops, so a player who walks away is never met with silence)
    else if (s === 'title' || s === 'select' || s === 'scores') playMus('title');
    else if (s === 'playing') { if (!pausedBy) playMus((world && world.level.music) || 'level'); }
    else if (s === 'clear' || s === 'gameover') Au.stopMusic();
    if (s === 'name') {
      nfScore.textContent = 'SCORE: ' + fmt(result.score) + (result.mode === 'insane' ? '  (INSANE RUN)' : result.hard ? '  (HARD RUN)' : '');
      nfMsg.textContent = ''; nfSubmit.disabled = false; nfSkip.disabled = false; submitting = false;
      try { nfName.value = g.localStorage.getItem('funkrunner.name') || ''; } catch (e) { nfName.value = ''; }
      kbR = 0; kbC = 0; kbDraw();
      setTimeout(() => { nfName.focus(); nfName.select(); }, 30);
    } else if (document.activeElement === nfName) nfName.blur();
    if (s === 'title') { boardMode = 'normal'; refreshBoard(); }
  }

  const boardModes = () => ['normal'].concat(hardUnlocked() ? ['hard'] : [], insaneUnlocked() ? ['insane'] : []);          // the lists you can flip between
  function refreshBoard() { const m = boardMode; FR.Leaderboard.load(m).then((b) => { if (boardMode === m) board = b; }).catch(() => {}); }

  const hasNext = () => levelIndex < FR.LEVELS.length - 1;

  let runLives = 3, hint = null, hintShown = false;
  const vTip = { under: 0, chase: 0 };                                          // how many times the viper's "MOVE!" / "JUMP IT!" tips have popped up
  // HARD RUN: unlocked by finishing a whole NEW RUN (every level in order, through the credits). No checkpoints of any kind. Saved in this browser; index.html?unlock=1 unlocks it for testing (?unlock=0 locks it again)
  const HARD_KEY = 'funkrunner.hard';
  const hardUnlocked = () => { try { return g.localStorage.getItem(HARD_KEY) === '1'; } catch (e) { return false; } };
  const INSANE_KEY = 'funkrunner.insane';                                       // INSANE RUN: unlocked by finishing a whole HARD RUN. Same as the hard run, but you can NOT earn any extra life (what you start with is all you get)
  const insaneUnlocked = () => { try { return g.localStorage.getItem(INSANE_KEY) === '1'; } catch (e) { return false; } };
  function setInsaneUnlocked(on) { try { if (on) g.localStorage.setItem(INSANE_KEY, '1'); else g.localStorage.removeItem(INSANE_KEY); } catch (e) { /* no storage */ } }
  function setHardUnlocked(on) { try { if (on) g.localStorage.setItem(HARD_KEY, '1'); else g.localStorage.removeItem(HARD_KEY); } catch (e) { /* no storage */ } }
  let creditsPreview = false;
  let hardRun = false, insaneRun = false, boardMode = 'normal', creditsNew = false, creditsHard = false, creditsInsane = false, creditsInsaneNew = false, titleNote = 0;
  const runMode = () => (insaneRun ? 'insane' : hardRun ? 'hard' : 'normal');
  // LEVEL SELECT is earned: a level shows up in the picker once you have BEATEN it in a run (saved in this browser). index.html?levels=all unlocks every level for testing, ?levels=none locks them again
  const GOLD_KEY = 'funkrunner.golden';                                        // levels where EVERY poop was collected in one run = a golden poop
  const goldMap = () => { try { return JSON.parse(g.localStorage.getItem(GOLD_KEY) || '{}') || {}; } catch (e) { return {}; } };
  const levelGolden = (i) => !!goldMap()[i];
  function markGolden(i) { try { const o = goldMap(); if (!o[i]) { o[i] = 1; g.localStorage.setItem(GOLD_KEY, JSON.stringify(o)); } } catch (e) { /* no storage */ } }
  let goldNow = false, megaNew = false;
  const BEAT_KEY = 'funkrunner.beaten';
  const beatenMap = () => { try { return JSON.parse(g.localStorage.getItem(BEAT_KEY) || '{}') || {}; } catch (e) { return {}; } };
  const levelBeaten = (i) => !!beatenMap()[i];
  function markBeaten(i) { try { const o = beatenMap(); if (!o[i]) { o[i] = 1; g.localStorage.setItem(BEAT_KEY, JSON.stringify(o)); } } catch (e) { /* no storage */ } }
  function pickLevel(i) { if (levelBeaten(i)) { FR.Audio.sfx('select'); startAt(i); } else FR.Audio.sfx('tick'); }       // a locked row just ticks
  let selOff = 0, selVis = 99;                       // level select: first visible row / rows that fit
  const selShow = () => { if (selIdx < selOff) selOff = selIdx; else if (selIdx >= selOff + selVis) selOff = selIdx - selVis + 1; };       // keys: scroll just enough to keep the pick on screen
  let practice = false, selIdx = 0;                  // practice = started from the level picker (never goes on the leaderboard)
  const selectOn = () => CFG.levelSelect !== false && FR.LEVELS.length > 1;
  function startGame(mode) { levelIndex = 0; runScore = 0; practice = false; insaneRun = mode === 'insane'; hardRun = mode === 'hard' || mode === true || insaneRun; runLives = insaneRun ? (CFG.insaneLives || CFG.lives) : CFG.lives; startLevel(); }       // a brand-new run
  function startAt(i) { levelIndex = Math.max(0, Math.min(FR.LEVELS.length - 1, i)); runScore = 0; runLives = CFG.lives; practice = true; hardRun = false; insaneRun = false; startLevel(); }

  // the clock refills on every level; the score AND your lives carry over (finish with 2 left = start the next level with 2)
  function startLevel() {
    const lvl = FR.LEVELS[levelIndex];
    setView((lvl.view && lvl.view.w) || 384, (lvl.view && lvl.view.h) || 224);
    LA = (lvl.theme && A.themes && A.themes[lvl.theme]) || null;
    flagNow = (CFG.levelFlags && CFG.levelFlags[levelIndex]) || 'canada';     // each flag level has its own flag (CONFIG.levelFlags); anything not listed flies the Canadian one
    world = new FR.World(lvl, { hard: hardRun && !practice, insane: insaneRun && !practice, lives: runLives, baseLives: CFG.lives, timeLimit: lvl.timeLimit || CFG.timeLimit, startScore: runScore, shieldFrames: Math.round((CFG.shieldSeconds || 5) * 60), blasterFrames: Math.round((CFG.blasterSeconds || 12) * 60), secretRoll: Math.floor(Math.random() * 1000), extraLifeEvery: CFG.extraLifeEvery, lifeCap: CFG.lifeCap, scoreLifeStep: CFG.extraLifeScore || 0, secrets: (lvl.secrets || []).filter((s) => { const ce = collList().find((c) => c.id === s.id) || {}, f = /[?&]secret=(1|all|([a-z]+))/.exec(g.location.search); return !!f && (f[1] === '1' || f[1] === 'all' || f[2] === s.id) || Math.random() < (ce.chance != null ? ce.chance : (CFG.secretChance == null ? 0.1 : CFG.secretChance)); }).map((s) => s.id) });
    // GLOBAL secrets (collection entries with  global: true  - the Lucky Fella): any normal level (no boss levels) can get one, floating over a random stretch of ground
    collList().filter((c) => c.global).forEach((ce) => {
      if (lvl.boss || lvl.sky || (lvl.bossId && lvl.sub !== 'TIRE DODGE')) return;
      const f = /[?&]secret=(1|all|([a-z]+))/.exec(g.location.search), forced = !!f && (f[1] === '1' || f[1] === 'all' || f[2] === ce.id);
      if (!forced && !(Math.random() < (ce.chance == null ? 0.02 : ce.chance))) return;
      for (let tries = 0; tries < 60; tries++) {
        const c = 10 + Math.floor(Math.random() * Math.max(1, lvl.cols - 22)); let r = 0; while (r < lvl.rows && !world.solid(c, r)) r++;
        if (r >= lvl.rows || r < 6) continue;
        world.powerups.push({ kind: 'secret', id: ce.id, x0: c * 16, y0: (r - 4) * 16, x: c * 16, y: (r - 4) * 16, w: 22, h: 26, range: 36, ph: 0, got: false }); break;
      }
    });
    elecTiles = [];
    if (LA && LA.electric) for (let r = 0; r < world.rows; r++) for (let c = 0; c < world.cols; c++) if (world.tileAt(c, r) === FR.TILE.SPIKES) elecTiles.push(c * T + 8);
    cam = 0; look = 0; popups = []; parts = []; result = null; pausedBy = null; hint = null; hintShown = false;
    followCamera(true);
    if (world.dodge) hint = { t: 420, str: 'DODGE THE TIRES  -  SURVIVE UNTIL THE MACHINES BREAK DOWN' };
    if (world.level.hint) hint = { t: 360, after: 140, str: world.level.hint };
    if (world.cow) hint = { t: 360, after: 140, str: 'THE FIST STAYS DOWN FOR A MOMENT  -  SHOOT IT TO BREAK THE ARM' };
    if (world.viper) hint = { t: 300, after: 140, str: 'WATCH THE DUST  -  SHOOT HIM WHEN HE SURFACES  -  VENOM MAKES YOU SLOW' };
    if (world.chase) hint = { t: 420, str: 'RUN!  JUMP THE HAZARDS  -  LEFT BRAKES, RIGHT SPRINTS' };
    if (world.sky) { const k = FR.Input.bindings().fire; hint = { t: 360, str: ((window.matchMedia && matchMedia('(pointer:coarse)').matches) ? 'FIRE' : 'HOLD ' + FR.Input.keyName(k[0]).replace('L-', '')) + ' TO SHOOT  -  ARROWS TO FLY' }; hintShown = true; }
    if (FR.padApply) FR.padApply();
    { const tj = document.querySelector('#t-jump .lbl'); if (tj) tj.textContent = world.sky ? '\u25B2 UP' : 'JUMP'; }              // Sky High flies: the big touch button is UP there (the arrow below it is DOWN)
    if (world.sky) pickCount('carpets');                                                       // Sky High starts ON the carpet: that counts as one ride
    FR.Input.clearPressed();
    setState('playing');
  }

  function gameOverAct(id) { FR.Audio.sfx('select'); if (id === 'again') startAt(levelIndex); else setState('title'); }
  function buildTally() { tallyLines = tallyLinesFrom(world.tally, world.finalScore); }
  function tallyLinesFrom(t, finalScore) {
    const L = [];
    if (t.carried) L.push({ label: 'EARLIER LEVELS', note: '', value: t.carried });
    L.push(
      { label: pickupName(), note: t.coins + '/' + t.totalCoins, value: t.coinPoints },
      { label: 'KILLS', note: 'X' + t.stomps, value: t.stompPoints },
      { label: 'TIME BONUS', note: t.seconds + ' SEC', value: t.timeBonus },
      { label: 'LIVES BONUS', note: 'X' + t.lives, value: t.lifeBonus },
      ...(t.flagBonus ? [{ label: 'FLAG BONUS', note: '', value: t.flagBonus }] : []),
      ...(t.goldBonus ? [{ label: 'GOLDEN POOP', note: '', value: t.goldBonus, gold: true }] : []),
      ...(t.bossBonus ? [{ label: (world && world.dodge) ? 'SURVIVAL BONUS' : 'BOSS BONUS', note: '', value: t.bossBonus }] : []),
      { label: 'TOTAL', note: '', value: finalScore, total: true }
    );
    return L.map((l, i) => Object.assign(l, { i, at: 20 + i * 28 + (i === L.length - 1 ? 14 : 0) }));
  }

  // ------------------------------------------------------------ credits (after the last level of a NEW RUN) + the HARD RUN unlock
  const creditSpeed = () => (VH + creditRows().total - 20) / ((CFG.creditsSeconds || 38) * 60);       // the credits take creditsSeconds to scroll (a bit longer than the song)
  function creditRows() {
    let y = 0; const rows = [];
    (CFG.credits || ['THANKS FOR PLAYING!']).forEach((s) => {
      const h = /^# /.test(s);
      rows.push({ t: h ? s.slice(2) : s, h, y });
      y += !s ? 8 : h ? 20 : 12;
    });
    return { rows, total: y };
  }
  const creditsEnd = () => Math.ceil((VH + creditRows().total - 20) / creditSpeed());
  function startCredits() {
    creditsInsane = insaneRun; creditsHard = hardRun && !insaneRun; creditsNew = !hardRun && !hardUnlocked(); creditsInsaneNew = creditsHard && !insaneUnlocked();
    if (creditsNew) setHardUnlocked(true);
    if (creditsInsaneNew) setInsaneUnlocked(true);                  // saved the moment the credits start, so closing the tab can't lose it
    setState('credits');
  }
  // The credits background is a slideshow of every level's backdrop (about 3 s each, slow pan / zoom, cross-faded), in level order
  function drawCreditsSlide(k, local, per) {
    const lv = FR.LEVELS[k], th = lv && lv.theme && A.themes && A.themes[lv.theme], f = Math.max(0, Math.min(1, local / per));
    if (!th || !th.bg) { LA = null; drawBackground(local * 0.4); return; }                    // the jungle (level 1) has no theme: its normal backdrop
    const im = th.bg, iw = im.width || im.naturalWidth, ih = im.height || im.naturalHeight; if (!iw || !ih) return;
    if (iw >= VW * 1.25) {                                                                   // a wide picture: show a different stretch of it for each level, drifting slowly
      const sw = Math.min(iw, VW * ih / VH), room = iw - sw, sx = Math.round(Math.min(room, ((k * 0.37) % 1) * room * 0.8 + f * 70));
      ctx.drawImage(im, sx, 0, sw, ih, 0, 0, VW, VH);
    } else {                                                                                 // a single picture: a slow zoom in
      const z = 1 + 0.07 * f, w = VW * z, h = VH * z; ctx.drawImage(im, 0, 0, iw, ih, Math.round((VW - w) / 2), Math.round((VH - h) / 2), Math.round(w), Math.round(h));
    }
  }
  function drawCreditsBg(t, end) {
    const n = FR.LEVELS.length, per = Math.max(60, end / n), fade = 28;
    const k = Math.min(n - 1, Math.floor(t / per)), local = t - k * per;
    drawCreditsSlide(k, local, per);
    if (k < n - 1 && local > per - fade) { ctx.save(); ctx.globalAlpha = (local - (per - fade)) / fade; drawCreditsSlide(k + 1, 0, per); ctx.restore(); }
    LA = null;
    return k;
  }
  function drawCredits() {
    const end = creditsEnd(); drawCreditsBg(stateT, end);
    ctx.fillStyle = 'rgba(26,28,44,0.72)'; ctx.fillRect(0, 0, VW, VH);

    if (stateT <= end) {
      const C = creditRows(), top = VH - stateT * creditSpeed();
      C.rows.forEach((r) => {
        const y = Math.round(top + r.y);
        if (!r.t || y < -20 || y > VH) return;
        if (r.h) text(r.t, VW / 2, y, { align: 'center', scale: 2, color: COL.yellow, shadowColor: COL.red });
        else text(r.t, VW / 2, y, { align: 'center', color: COL.white });
      });
      if (stateT > 20 && ((tickN >> 5) & 1)) text('ENTER = SKIP', VW - 8, VH - 10, { align: 'right', color: COL.gray, shadow: false });
      return;
    }
    panel(66, 62, 252, 100);
    if (creditsInsane) {
      text('INSANE RUN COMPLETE!', VW / 2, 74, { align: 'center', scale: 2, color: ((tickN >> 3) & 1) ? COL.white : COL.red, shadowColor: COL.dark });
      text('FOUR LIVES. NO CHECKPOINTS. NO MERCY.'.replace('FOUR', String(CFG.insaneLives || CFG.lives)), VW / 2, 100, { align: 'center', color: COL.white });
      text('YOU ARE A LEGEND', VW / 2, 114, { align: 'center', color: COL.cyan });
    } else if (creditsNew) {
      text('HARD RUN UNLOCKED!', VW / 2, 74, { align: 'center', scale: 2, color: ((tickN >> 3) & 1) ? COL.red : COL.orange, shadowColor: COL.dark });
      text('NO CHECKPOINTS - DIE AND START OVER', VW / 2, 100, { align: 'center', color: COL.white });
      text('FIND IT ON THE TITLE SCREEN', VW / 2, 114, { align: 'center', color: COL.cyan });
    } else if (creditsHard) {
      text('HARD RUN COMPLETE!', VW / 2, 74, { align: 'center', scale: 2, color: ((tickN >> 3) & 1) ? COL.red : COL.orange, shadowColor: COL.dark });
      text('NO CHECKPOINTS. NO MERCY.', VW / 2, 100, { align: 'center', color: COL.white });
      text(creditsInsaneNew ? 'INSANE RUN UNLOCKED! (TITLE SCREEN)' : 'YOU BEAT THE WHOLE GAME THE HARD WAY', VW / 2, 114, { align: 'center', color: creditsInsaneNew ? COL.yellow : COL.cyan });
    } else {
      text('THANKS FOR PLAYING!', VW / 2, 74, { align: 'center', scale: 2, color: COL.yellow, shadowColor: COL.red });
      text('YOU BEAT THE WHOLE GAME', VW / 2, 100, { align: 'center', color: COL.white });
    }
    if (stateT > end + 30 && ((tickN >> 5) & 1)) text('PRESS ENTER FOR THE SCOREBOARD', VW / 2, 144, { align: 'center', color: COL.cyan });
  }

  function finishRun(won) {
    result = {
      won, hard: hardRun && !practice, mode: practice ? 'normal' : runMode(), score: won ? world.finalScore : world.score, name: null, submitted: false, rank: 0, improved: false, best: 0
    };
    bossNote = won ? bossBeaten(world.level) : null;
    if (won) markBeaten(levelIndex);
    goldNow = !!(won && world.totalCoins > 0 && world.coinCount >= world.totalCoins);
    if (goldNow) { markGolden(levelIndex); const gb = CFG.goldenBonus == null ? 5000 : CFG.goldenBonus; world.tally.goldBonus = gb; world.finalScore += gb; }          // every poop in the level = a bonus
    megaNew = !!(won && goldLevels().every((i) => levelGolden(i)) && collAdd('megapoop'));          // a golden poop on EVERY level = the MEGA POOP
    if (won) { buildTally(); setState('clear'); FR.Audio.sfx('win'); }
    else { goIdx = 0; setState('gameover'); FR.Audio.sfx('gameover'); }
  }

  // ---- the on-screen keyboard for the name screen (shown when a game controller is connected; also clickable): D-pad moves, A types, B deletes
  const KB_ROWS = ['ABCDEFGHIJ'.split(''), 'KLMNOPQRST'.split(''), 'UVWXYZ0123'.split(''), '456789.!-_'.split(''), ['SPACE', 'DEL', 'SAVE', 'SKIP']];
  let kbR = 0, kbC = 0, kbEls = [];
  function buildKeyboard() {
    const kb = document.getElementById('nf-kb'); if (!kb) return;
    kb.innerHTML = ''; kbEls = [];
    KB_ROWS.forEach((row, r) => {
      const line = document.createElement('div'); line.className = 'kbrow'; kbEls[r] = [];
      row.forEach((k, c) => {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = k; b.className = 'kbkey' + (k.length > 1 ? ' wide' : '');
        b.addEventListener('mousedown', (e) => e.preventDefault());
        b.addEventListener('click', () => { kbR = r; kbC = c; kbPress(); kbDraw(); });
        line.appendChild(b); kbEls[r].push(b);
      });
      kb.appendChild(line);
    });
    kbDraw();
  }
  function kbDraw() { kbEls.forEach((row, r) => row.forEach((b, c) => b.classList.toggle('sel', r === kbR && c === kbC))); }
  function kbMove(dx, dy) {
    const last = KB_ROWS.length - 1;
    if (dy) {
      const wasAction = kbR === last, from = kbR, nr = Math.max(0, Math.min(last, kbR + dy));
      if (nr !== from) {                                                          // keep the cursor roughly under/over where it was (the bottom row has 4 wide keys)
        if (nr === last) kbC = Math.min(3, Math.floor(kbC * 4 / KB_ROWS[0].length));
        else if (wasAction) kbC = Math.min(KB_ROWS[0].length - 1, Math.round((kbC + 0.5) * KB_ROWS[0].length / 4 - 0.5));
        kbR = nr;
      }
    } else {
      const n = KB_ROWS[kbR].length; kbC = (kbC + dx + n) % n;
    }
    FR.Audio.sfx('tick'); kbDraw();
  }
  function kbPress(key) {
    const k = key || KB_ROWS[kbR][kbC];
    if (k === 'SAVE') { FR.Audio.sfx('select'); submitScore(false); return; }
    if (k === 'SKIP') { FR.Audio.sfx('select'); submitScore(true); return; }
    if (k === 'DEL') nfName.value = nfName.value.slice(0, -1);
    else if (nfName.value.length < (nfName.maxLength > 0 ? nfName.maxLength : 10)) nfName.value += (k === 'SPACE' ? ' ' : k);
    FR.Audio.sfx('tick'); nfMsg.textContent = '';
  }

  async function submitScore(skip) {
    if (submitting) return;
    if (skip) { result.name = null; refreshBoardThen(); return; }
    const name = FR.Leaderboard.cleanName(nfName.value);
    if (!name) { nfMsg.textContent = 'TYPE A NAME FIRST'; nfName.focus(); return; }
    submitting = true; nfSubmit.disabled = true; nfSkip.disabled = true; nfMsg.textContent = 'SAVING...';
    try { g.localStorage.setItem('funkrunner.name', name); } catch (e) { /* ignore */ }
    const r = await FR.Leaderboard.submit(name, result.score, result.mode || 'normal');
    boardMode = result.mode || 'normal';
    Object.assign(result, { name: r.name, submitted: true, rank: r.rank, improved: r.improved, best: r.best });
    board = { entries: r.entries, source: r.source };
    setState('scores');
    FR.Audio.sfx('win');
  }
  async function refreshBoardThen() {
    boardMode = (result && result.mode) || 'normal';
    try { board = await FR.Leaderboard.load(boardMode); } catch (e) { /* ignore */ }
    setState('scores');
  }

  // ------------------------------------------------------------ engine events
  const honkName = () => ['honk', 'honk2', 'honk3'][Math.floor(Math.random() * 3)];
  // ------------------------------------------------------------ the COLLECTION (secrets you have found; saved in this browser)
  const COLL_KEY = 'funkrunner.collection';
  const COLL = { sel: 0, sil: {} };
  const collList = () => CFG.collection || [];
  function collLoad() { try { return JSON.parse(g.localStorage.getItem(COLL_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function collFound(id) { return !!collLoad()[id]; }
  // BOSS entries: beat a level's boss `kills` times IN TOTAL (any runs, practice too; saved in this browser) to unlock it
  const BOSS_KEY = 'funkrunner.bosskills';
  function bossLoad() { try { return JSON.parse(g.localStorage.getItem(BOSS_KEY) || '{}') || {}; } catch (e) { return {}; } }
  const bossCount = (id) => bossLoad()[id] || 0;
  function bossBeaten(level) {                                              // a level with a bossId was cleared = its boss was beaten once more
    const c = level && level.bossId && collList().find((x) => x.id === level.bossId); if (!c) return null;
    const d = bossLoad(); d[c.id] = (d[c.id] || 0) + 1;
    try { g.localStorage.setItem(BOSS_KEY, JSON.stringify(d)); } catch (e) { /* no storage */ }
    const need = c.kills || 10, fresh = d[c.id] >= need && collAdd(c.id);
    return { name: c.name, n: Math.min(d[c.id], need), need, fresh, done: d[c.id] >= need };
  }
  // STAT entries (stat: 'poops', need: 5000): unlocked by a LIFETIME total (every poop you collect, any run, saved in this browser)
  const STAT_KEY = 'funkrunner.stats';
  function statLoad() { try { return JSON.parse(g.localStorage.getItem(STAT_KEY) || '{}') || {}; } catch (e) { return {}; } }
  const statCount = (k) => statLoad()[k] || 0;
  function statAdd(k, n) {
    const d = statLoad(); d[k] = (d[k] || 0) + n;
    try { g.localStorage.setItem(STAT_KEY, JSON.stringify(d)); } catch (e) { /* no storage */ }
    return collList().filter((c) => c.stat === k && d[k] >= (c.need || 1) && collAdd(c.id));          // the entries this just unlocked
  }
  const goldLevels = () => FR.LEVELS.map((l, i) => i).filter((i) => FR.LEVELS[i].coins && FR.LEVELS[i].coins.length);
  const collHint = (c) => (c.goldall ? (c.hint || 'GOLDEN POOP ON EVERY LEVEL') + '  ' + goldLevels().filter((i) => levelGolden(i)).length + '/' + goldLevels().length : c.stat ? (c.hint || 'KEEP COLLECTING') + '  ' + Math.min(statCount(c.stat), c.need) + '/' + c.need : c.kills ? (c.hint || 'BEAT HIM ' + c.kills + ' TIMES') + '  ' + Math.min(bossCount(c.id), c.kills) + '/' + c.kills : (c.hint || 'KEEP PLAYING TO FIND HIM...'));
  function collAdd(id) {
    const d = collLoad(); if (d[id]) return false; d[id] = Date.now(); try { g.localStorage.setItem(COLL_KEY, JSON.stringify(d)); } catch (e) { /* no storage */ }
    setTimeout(() => { const c = collList().find((x) => x.id === id); if (c && c.sound) { if (c.sound === 'moo') moo(1 + Math.floor(Math.random() * 3)); else FR.Audio.sfx(c.sound); } }, 450);          // a new entry: it makes its own sound (the same one as in the collection)
    return true;
  }
  function silhouette(name) {                                                    // the sprite as a dark shape (for entries you have not found)
    if (COLL.sil[name]) return COLL.sil[name];
    const s = SH(name), c = document.createElement('canvas'); c.width = s.fw; c.height = s.fh;
    const x = c.getContext('2d'); x.drawImage(s.img, 0, 0, s.fw, s.fh, 0, 0, s.fw, s.fh); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#2b3350'; x.fillRect(0, 0, s.fw, s.fh);
    return (COLL.sil[name] = c);
  }
  function wrapText(str, maxChars) {
    const out = []; let line = '';
    String(str).split(' ').forEach((wd) => { if ((line + ' ' + wd).trim().length > maxChars) { out.push(line); line = wd; } else line = (line + ' ' + wd).trim(); });
    if (line) out.push(line); return out;
  }
  function openCollection() {                                                     // from the title screen (button or B)
    FR.Audio.sfx('select'); COLL.sel = 0;
    MENU.from = state; state = 'settings'; stateT = 0; stage.dataset.state = 'settings'; FR.Input.clearPressed();
    MENU.page = 'collection'; MENU.idx = 0; MENU.drag = -1; MENU.listen = false; MENU.note = '';
  }
  function drawCollectionPage() {
    const L = collList(), x0 = 40 + OX(), w = 304, y0 = 8, h = 208;
    panel(x0, y0, w, h);
    const nFound = L.filter((c) => collFound(c.id)).length;
    text('COLLECTION', VW / 2, y0 + 8, { align: 'center', scale: 2, color: COL.yellow, shadowColor: COL.red });
    text(nFound + ' / ' + L.length + ' FOUND', VW / 2, y0 + 26, { align: 'center', color: COL.cyan });
    const c = L[Math.min(COLL.sel, L.length - 1)];
    MENU.rects = []; COLL.slots = []; COLL.big = null;
    const CW = 10, TS = 24, TG = 3, gx0 = Math.round(VW / 2 - (Math.min(L.length, CW) * (TS + TG) - TG) / 2), gy0 = y0 + 40;      // a grid of little sprites: click one to look at it
    L.forEach((e, i) => {
      const bx = gx0 + (i % CW) * (TS + TG), by2 = gy0 + Math.floor(i / CW) * (TS + TG), on = i === COLL.sel, f = collFound(e.id), art = e.art || e.id, ss = SH(art);
      COLL.slots.push({ x: bx, y: by2, w: TS, h: TS, i });
      ctx.fillStyle = on ? COL.yellow : '#2a3050'; ctx.fillRect(bx, by2, TS, TS); ctx.fillStyle = on ? '#3b5dc9' : '#333c57'; ctx.fillRect(bx + 1, by2 + 1, TS - 2, TS - 2);
      const k = Math.min((TS - 6) / ss.fw, (TS - 6) / ss.fh), dw = Math.round(ss.fw * k), dh = Math.round(ss.fh * k), dx = bx + Math.round((TS - dw) / 2), dy = by2 + Math.round((TS - dh) / 2);
      if (f) sheetFrame(art, e.frames ? (tickN >> 3) % e.frames : 0, dx, dy, false, dw, dh); else { ctx.globalAlpha = 0.6; ctx.drawImage(silhouette(art), 0, 0, ss.fw, ss.fh, dx, dy, dw, dh); ctx.globalAlpha = 1; text('?', bx + TS / 2, by2 + TS / 2 - 3, { align: 'center', color: COL.gray }); }
    });
    const rows = Math.ceil(L.length / CW), dTop = gy0 + rows * (TS + TG) + 4, dBot = y0 + h - 26;
    if (c) {
      const found = collFound(c.id), art = c.art || c.id, s = SH(art), kr = Math.min((dBot - dTop - 8) / s.fh, 110 / s.fw), k = kr >= 1 ? Math.min(3, Math.floor(kr)) : Math.max(0.2, kr), dw = Math.round(s.fw * k), dh = Math.round(s.fh * k), sx = x0 + 22, sy = dTop + Math.max(0, Math.round((dBot - dTop - dh) / 2));
      ctx.fillStyle = 'rgba(59,93,201,0.35)'; ctx.fillRect(sx - 8, sy - 6, dw + 16, dh + 12); COLL.big = { x: sx - 8, y: sy - 6, w: dw + 16, h: dh + 12 };
      const sm0 = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = k < 1 || sm0;
      if (found) { glow(sx + dw / 2, sy + dh / 2, 46, 0.25, '255,226,110'); sheetFrame(art, c.frames ? (tickN >> 3) % c.frames : 0, sx, sy + Math.round(Math.sin(tickN * 0.06) * 2), false, dw, dh); }
      else ctx.drawImage(silhouette(art), 0, 0, s.fw, s.fh, sx, sy, dw, dh);
      ctx.imageSmoothingEnabled = sm0;
      const tx = sx + dw + 20, cols = Math.max(10, Math.floor((x0 + w - 12 - tx) / 6));      // (text wraps inside the panel, whatever the picture's width)
      if (found) {
        text(c.name, tx, sy, { color: COL.yellow });
        const ql = wrapText(c.quote, cols); ql.forEach((ln, i) => text(ln, tx, sy + 18 + i * 11, { color: COL.white }));
        text(c.where, tx, Math.max(sy + dh - 4, sy + 22 + ql.length * 11), { color: COL.cyan });          // (below the quote, even for a short picture)
      } else {
        text('???', tx, sy, { color: COL.gray });
        wrapText(collHint(c), cols).forEach((ln, i) => text(ln, tx, sy + 18 + i * 11, { color: COL.gray }));
      }
    }
    const by = y0 + h - 20;
    ctx.fillStyle = 'rgba(59,93,201,0.55)'; ctx.fillRect(x0 + 6, by - 3, w - 12, 14);
    text('> BACK (ESC)  -  ENTER = HEAR IT', VW / 2, by, { align: 'center', color: COL.yellow });
    MENU.rects.push({ x: x0 + 6, y: by - 3, w: w - 12, h: 14 });
  }
  const themeOf = () => (world && world.level.theme) || '';
  const trainDeath = (e) => e.kind === 'walker' && !themeOf();                                                          // the steam-train enemies of the jungle: a train whistle
  const garbageDeath = (e) => e.kind === 'flyer';                                                              // the flying garbage bags (in every level): the cartoon splat
  let mooAt = -999;
  function moo(which) { if (tickN - mooAt < 90 && which == null) return; mooAt = tickN; FR.Audio.sfx('moo' + (which || (1 + Math.floor(Math.random() * 3)))); }          // the Cow God's voice: one of three moos, never two at once
  const onScr = (x) => x - cam > -30 && x - cam < VW + 30;                    // sounds of things far off screen are skipped
  const spawnVoice = (e) => e.kind === 'thrower' && e.voice > 1;      // the two Trash Mahal fellas with the spoken lines (DO NOT REDEEM / WHY DID YOU) say them when they APPEAR, not when they die
  const voiceSfx = (e) => (e.kind === 'thrower' ? ['guy1', 'donotredeem', 'whydidyou'][(e.voice || 1) - 1] || 'guy1' : 'guy' + e.voice);      // each Trash Mahal thrower has his own voice; the seated guys on the train keep guy1-3
  const deathSfx = (e) => (ratDeath(e) ? 'ratdie' : trainDeath(e) ? 'trainwhistle' : garbageDeath(e) ? 'splat' : 'stomp');
  const ratDeath = (e) => e.kind === 'walker' && world && (world.level.theme === 'sewer' || world.level.theme === 'sewerboss');   // rats in the sewer levels have their own death sound
  function handleEvents(w) {
    const Au = FR.Audio;
    for (const e of w.events) {
      switch (e.type) {
        case 'jump': Au.sfx('jump'); break;
        case 'land': addParts(e.x, e.y, 3, '#94b0c2', 0.8, 0.3); break;
        case 'coin': statAdd('poops', 1).forEach((c) => popup(e.x, e.y - 22, 'NEW! ' + c.name + ' ADDED TO COLLECTION', COL.cyan)); Au.sfx('coin'); addParts(e.x, e.y, 6, CFG.pickupColor || COL.yellow, 1.4); break;
        case 'stomp': Au.sfx(deathSfx(e)); if (e.voice && !spawnVoice(e)) Au.sfx(voiceSfx(e)); addParts(e.x, e.y + 4, 8, e.kind === 'flyer' ? COL.gray : COL.orange, 1.6, 0.5); popup(e.x, e.y - 6, '+200', COL.white); break;
        case 'hurt': Au.sfx('hurt'); shake = 10; addParts(e.x, e.y, 16, COL.red, 2.2, 1); break;
        case 'power': pickCount('visas'); Au.sfx('power'); Au.sfx('visa'); Au.duck((CFG.visaMusicDuck == null ? 0.15 : CFG.visaMusicDuck), 4.6); addParts(e.x, e.y, 18, '#ffcd75', 2.2, 0.6); addParts(e.x, e.y, 8, '#ffffff', 1.4); if (levelIndex === 0) { popup(e.x, e.y - 12, 'SHIELD!', COL.yellow); popup(e.x, e.y + 2, 'VISA ACQUIRED', COL.white || '#ffffff'); popup(e.x, e.y + 14, 'IMMUNITY OBTAINED', COL.white || '#ffffff'); } break;          // (the explaining pop-ups only show in the first level)
        case 'bossWake': Au.sfx(honkName()); popup(e.x, e.y - 12, 'HONK!', COL.red); break;
        case 'ratWake': Au.sfx('squeal'); popup(e.x, e.y - 12, 'SQUEAK!', COL.red); break;
        case 'ratSqueal': Au.sfx('squeal'); break;
        case 'ratCharge': Au.sfx('squeal'); break;
        case 'ratDust': addParts(e.x, e.y - 2, 2, '#9aa89a', 1.2, 0.3); break;
        case 'ratSlam': Au.sfx('crumble'); Au.sfx('stomp'); shake = 14; addParts(e.x, e.y, 18, '#c9b58a', 2.4, 0.8); addParts(e.x, e.y, 8, '#9cff3c', 2, 0.7); popup(e.x, e.y - 22, 'BONK!', COL.yellow); break;
        case 'ratRecover': Au.sfx('ratdie'); break;
        case 'ratSummon': Au.sfx('squeal'); addParts(e.x, e.y + 10, 10, '#6b7a6b', 1.6, 0.5); break;
        case 'ratSwim': addParts(e.x + (Math.random() - 0.5) * 24, e.y, 3, '#bff77a', 1, 0.5); break;
        case 'floodWarn': Au.sfx('rumble'); shake = 60; popup(e.x, e.y, 'FLOOD!', COL.red); break;
        case 'armor': Au.sfx('clank'); addParts(e.x, e.y + 4, 8, '#d8e2f4', 2, 0.6); popup(e.x, e.y - 10, 'CLANK!', COL.yellow); break;
        case 'puckShot': if (e.x - cam > -20 && e.x - cam < VW + 20) Au.sfx('clack'); break;
        case 'puckDeflect': Au.sfx('clack'); Au.sfx('select'); addParts(e.x, e.y, 8, '#ffe27a', 2, 0.6); popup(e.x, e.y - 12, 'BACK!', COL.yellow); break;
        case 'goalieWake': Au.sfx('clank'); popup(e.x - 30, e.y - 12, 'THE GOALIE!', COL.red); popup(e.x - 30, e.y + 6, 'POOP THE GOLD PUCKS BACK!', COL.yellow); break;
        case 'goaliePuck': Au.sfx('clack'); break;
        case 'fakeWin': fakeLines = tallyLinesFrom(world.fake.tally.tally, world.fake.tally.finalScore); Au.stopMusic(); Au.sfx('win'); shards = []; break;
        case 'fakeCrack': Au.sfx(e.big ? 'bigcrack' : 'crack'); if (e.big) { Au.sfx('rumble'); crackFlash = 9; } else crackFlash = 3; shake = e.big ? 70 : 26; break;
        case 'fakeShatter': makeShards(); Au.sfx('crumble'); Au.sfx('hurt'); shake = 60; addParts(e.x, e.y, 30, '#ff5a4a', 3, 0.8); popup(e.x, e.y - 40, 'BUT WAIT...', COL.red); playMus('boss2'); break;
        case 'stumble': Au.sfx('hurt'); shake = 8; addParts(e.x, e.y, 10, '#f4fbff', 1.8, 0.8); popup(e.x, e.y - 14, 'OOF!', COL.red); break;
        case 'bearRoar': Au.sfx('crumble'); shake = 12; popup(Math.max(e.x + 40, cam + 60), 60, 'RAAWR!', COL.red); break;
        case 'reverse': Au.sfx('power'); shake = 6; addParts(e.x, e.y, 22, '#ffd23f', 2.4, 0.7); popup(e.x, e.y - 18, 'REVERSE!', COL.yellow); hint = { t: 150, str: 'ROLE REVERSAL!  CHASE THE BEAR - SHOOT HIM FOR POINTS' }; break;
        case 'reverseEnd': Au.sfx('tick'); shake = 8; popup(e.x, e.y - 18, 'HE TURNS! RUN!', COL.red); hint = { t: 120, str: 'THE BEAR IS BACK - RUN!' }; break;
        case 'bearHit': Au.sfx('stomp'); addParts(e.x, e.y, 8, '#7a4a21', 1.6, 0.6); popup(e.x, e.y - 8, '+50', COL.white); break;
        case 'crevasseCrack': Au.sfx('bigcrack'); shake = 16; addParts(e.x, e.y, 14, '#dff2ff', 1.6, 0.5); popup(e.x, e.y - 50, '!', COL.red); break;
        case 'crevasseRumble': Au.sfx('crumble'); shake = 6; addParts(e.x, e.y, 5, '#dff2ff', 1.2, 0.6); break;
        case 'crevasseOpen': Au.sfx('bearfall'); shake = 18; addParts(e.x, e.y, 26, '#f4fbff', 2.6, 0.9); addParts(e.x, e.y, 10, '#8fb6d8', 2, 0.7); break;
        case 'bearGone': shake = 6; break;
        case 'dodgeCheckpoint': Au.sfx('checkpoint'); popup(e.x, e.y - 8, 'CHECKPOINT!', COL.cyan); break;
        case 'tireWind': Au.sfx('tirewind'); break;
        case 'tireLaunch': Au.sfx('tirelaunch'); addParts(e.x - 6, e.y, 6, '#d8cfc2', 1.5, 0.2); break;
        case 'tireBounce': Au.sfx('tirebounce'); addParts(e.x, e.y, 3, '#a89a96', 0.9, 0.35); break;
        case 'tireHit': addParts(e.x, e.y, 10, '#2a2622', 2, 0.6); break;
        case 'machineSmoke': Au.sfx('machinebreak'); popup(e.x - 6, e.y - 30, 'OVERHEATING!', COL.orange); break;
        case 'machineFire': Au.sfx('machinefire'); shake = 8; popup(e.x - 6, e.y - 30, 'ON FIRE!', COL.red); break;
        case 'machineBoom': Au.sfx('machineboom'); shake = 26; addParts(e.x, e.y + 8, 34, '#ff9a24', 3.4, 1.1); addParts(e.x, e.y + 8, 14, '#ffe27a', 2.6, 0.8); addParts(e.x, e.y + 8, 16, '#3a343c', 2.2, 0.5); popup(e.x - 6, e.y - 30, 'BROKEN DOWN!', COL.yellow); if (e.left > 0) popup(Math.min(e.x - 40, VW - 70), e.y - 42, 'THE REST SPEED UP!', COL.red); break;
        case 'cowIntro': Au.sfx('rumble'); moo(3); shake = 24; popup(VW / 2, 70, 'THE COW GOD!', COL.yellow); break;
        case 'cowRaise': Au.sfx('charge'); break;
        case 'cowCharge': addParts(e.x, e.y, 2, ['#ff8c28', '#ffdc5a', '#ffc850', '#aae1ff', '#78c8ff', '#96e63c'][e.arm], 1, 0.4); break;
        case 'cowFire': Au.sfx('toss'); Au.sfx('machinefire'); break;
        case 'cowBurst': Au.sfx('machinefire'); shake = 4; addParts(e.x, e.y - 4, 12, '#ff8c28', 2, 0.7); addParts(e.x, e.y - 4, 6, '#ffd23f', 1.6, 0.5); break;
        case 'cowDisc': Au.sfx('tirelaunch'); break;
        case 'cowDiscTurn': Au.sfx('clank'); addParts(e.x, e.y, 6, '#ffd23f', 1.4, 0.4); break;
        case 'cowMaceWarn': Au.sfx('rumblelow'); break;
        case 'cowSmash': Au.sfx('stomp'); Au.sfx('crumble'); shake = 14; addParts(e.x, e.y - 3, 14, '#d8c8a0', 2.4, 0.8); addParts(e.x, e.y - 3, 8, '#ffd23f', 2, 0.5); break;
        case 'cowBoltWarn': Au.sfx('tick'); break;
        case 'cowZap': Au.sfx('zap'); Au.sfx('crack'); shake = 7; addParts(e.x, e.y - 2, 10, '#aae1ff', 2.2, 0.5); addParts(e.x, e.y - 2, 5, '#ffffff', 1.6, 0.4); break;
        case 'cowWave': break;                                   // (no sound: the goose hiss was wrong here)
        case 'cowGasWarn': Au.sfx('tick'); break;
        case 'cowGas': Au.sfx('gas'); addParts(e.x, e.y - 4, 8, '#96e63c', 1.4, 0.6); break;
        case 'cowRumble': if (onScr(e.x)) { Au.sfx('rumblelow'); shake = Math.max(shake, 2); } break;
        case 'cowTick': Au.sfx('tick'); break;
        case 'cowSlamWarn': Au.sfx('rumble'); shake = 4; break;
        case 'cowSlam': Au.sfx('stomp'); Au.sfx('crumble'); shake = 18; addParts(e.x, e.y - 2, 18, '#d8c8a0', 2.6, 0.9); addParts(e.x, e.y - 2, 8, '#4a8ad8', 2, 0.6); break;
        case 'cowHit': Au.sfx('clank'); addParts(e.x, e.y, 8, '#ffffff', 1.8, 0.4); addParts(e.x, e.y, 5, '#4a8ad8', 1.6, 0.4); break;
        case 'cowFxHit': Au.sfx('clank'); addParts(e.x, e.y, 6, e.kind === 'wave' ? '#bfe6ff' : '#ffd23f', 1.8, 0.4); addParts(e.x, e.y, 3, '#ffffff', 1.4, 0.3); break;
        case 'cowFxDie': Au.sfx('stomp'); addParts(e.x, e.y, 16, e.kind === 'wave' ? '#9ad8ff' : '#ffd23f', 2.4, 0.7); addParts(e.x, e.y, 8, '#ffffff', 1.8, 0.5); shake = 4; break;
        case 'cowBlock': Au.sfx('tick'); addParts(e.x, e.y, 3, '#ffffff', 1.2, 0.3); break;
        case 'cowDrop': if (e.n) { Au.sfx('power'); popup(e.x, e.y - 14, '+' + e.n + ' POOPS!', COL.yellow); addParts(e.x, e.y, 14, '#c8873a', 2.2, 1.2); } else popup(VW / 2, e.y, 'ALL ARMS BROKEN! +' + e.points, COL.yellow); break;
        case 'cowArmBreak': Au.sfx('machineboom'); moo(); shake = 26; addParts(e.x, e.y, 30, '#4a8ad8', 3, 1); addParts(e.x, e.y, 16, '#ffd23f', 2.6, 0.8); popup(e.x, e.y - 30, 'ARM BROKEN!  ' + e.left + ' LEFT', COL.yellow); break;
        case 'cowPhase': Au.sfx('rumble'); moo(); shake = 30; popup(VW / 2, 120, e.phase === 1 ? 'HE IS ANGRY!' : 'HE IS FURIOUS!', COL.red); break;
        case 'cowSink': Au.sfx('rumble'); shake = 20; popup(VW / 2, 110, 'HE FALLS!', COL.yellow); break;
        case 'cowHeadStart': Au.sfx('power'); moo(); popup(VW / 2, 110, 'HIS HEAD IS EXPOSED!', COL.yellow); break;
        case 'cowHeadOpen': Au.sfx('power'); popup(VW / 2, 120, 'SHIELD DOWN - SHOOT!', COL.green); break;
        case 'cowHeadShut': Au.sfx('clank'); addParts(e.x, e.y, 10, '#ffd23f', 1.8, 0.5); break;
        case 'cowShield': Au.sfx('clank'); addParts(e.x, e.y, 4, '#ffd23f', 1.4, 0.3); break;
        case 'cowHeadHit': Au.sfx('stomp'); Au.sfx('clank'); shake = 6; addParts(e.x, e.y, 10, '#ffffff', 1.8, 0.5); addParts(e.x, e.y, 6, '#4a8ad8', 1.8, 0.5); popup(e.x, e.y - 8, '+50', COL.yellow); break;
        case 'cowDying': Au.sfx('gameover'); moo(2); shake = 40; Au.stopMusic(); break;
        case 'cowBlast': Au.sfx('machineboom'); shake = 12; addParts(e.x, e.y, 14, '#ffd23f', 2.6, 0.8); addParts(e.x, e.y, 10, '#4a8ad8', 2.2, 0.6); addParts(e.x, e.y, 6, '#ffffff', 2, 0.4); break;
        case 'cowWin': Au.sfx('win'); addParts(e.x, e.y, 60, '#ffd23f', 3.6, 1.6); addParts(e.x, e.y, 30, '#ffffff', 2.6, 1.2); popup(e.x, e.y - 40, 'COW GOD DEFEATED!', COL.yellow); break;
        case 'viperWarn':
          if (e.strike) { popup(e.x, 190, 'WATCH OUT!', COL.red); }
          else if (e.kind === 'under') { if (vTip.under++ < 3) popup(e.x, 200, 'MOVE!', COL.red); }
          else if (e.kind === 'chase' && vTip.chase++ < 3) popup(e.x, 200, 'JUMP IT!', COL.yellow);
          Au.sfx('rumblelow'); break;
        case 'viperChase': Au.sfx('rumblelow'); Au.sfx('charge'); shake = 4; break;
        case 'puddleTouch': Au.sfx('venomsplat'); addParts(e.x, e.y - 3, 6, '#9a3fe0', 1.2, 0.5); popup(e.x, e.y - 24, 'STICKY!', COL.green); break;
        case 'viperRumble': Au.sfx('rumblelow'); shake = 3 + Math.round(e.k * 4); addParts(e.x, e.y - 2, 2, '#e0b070', 0.8, 0.4); break;
        case 'viperRise': Au.sfx('dirtburst'); Au.sfx('viperhiss'); shake = 8; addParts(e.x, e.y - 3, 16, '#e0b070', 2.2, 1.2); addParts(e.x, e.y - 3, 8, '#8a5427', 1.8, 1); break;
        case 'viperSink': Au.sfx('viperhiss'); addParts(e.x, e.y - 3, 6, '#e0b070', 1.2, 0.6); break;
        case 'viperCoil': Au.sfx('cobrahiss'); popup(e.x, e.y - 40, '!', COL.red); break;
        case 'viperLunge': Au.sfx('charge'); Au.sfx('spit'); break;
        case 'viperLand': Au.sfx('stomp'); shake = 14; addParts(e.x, e.y - 2, 14, '#e0b070', 2.2, 0.9); break;
        case 'viperSpit': Au.sfx('spit'); addParts(e.x, e.y, 6, '#b070f0', 1.4, 0.4); break;
        case 'venomSplat': Au.sfx('venomsplat'); addParts(e.x, e.y - 2, 8, '#9a3fe0', 1.6, 0.8); break;
        case 'venomHit': Au.sfx('venomsplat'); Au.sfx('hurt'); shake = 8; addParts(e.x, e.y, 14, '#9a3fe0', 2, 0.6); addParts(e.x, e.y, 6, '#b8ff60', 1.4, 0.5); popup(e.x, e.y - 20, 'GROGGY!', COL.green); break;
        case 'viperHit': Au.sfx('stomp'); addParts(e.x, e.y, 10, '#ffffff', 1.8, 0.5); addParts(e.x, e.y, 8, '#3fa34d', 1.8, 0.4); if (e.close) { Au.sfx('power'); shake = 6; addParts(e.x, e.y, 10, '#ffd23f', 2.4, 0.6); popup(e.x, e.y - 8, '+200 CLOSE!', COL.yellow); } else popup(e.x, e.y - 8, '+100', COL.yellow); break;
        case 'viperBlock': Au.sfx('tick'); addParts(e.x, e.y, 4, '#ffffff', 1.2, 0.3); break;
        case 'viperPhase': Au.sfx('rumble'); shake = 30; popup(VW / 2, 120, e.phase === 1 ? 'HE IS ANGRY!' : 'HE IS FURIOUS!', COL.red); break;
        case 'viperDying': Au.sfx('gameover'); shake = 40; Au.stopMusic(); break;
        case 'viperBlast': Au.sfx('stomp'); addParts(e.x, e.y, 10, '#ffd23f', 2.4, 0.8); addParts(e.x, e.y, 8, '#3fa34d', 2, 0.6); break;
        case 'viperWin': Au.sfx('win'); addParts(e.x, e.y, 40, '#ffd23f', 3.2, 1.4); addParts(e.x, e.y, 20, '#ffffff', 2.4, 1); popup(e.x, e.y - 40, 'VIPER DEFEATED!', COL.yellow); break;
        case 'dodgeWin': Au.sfx('win'); addParts(e.x, e.y, 40, '#ffd23f', 3.2, 1.4); addParts(e.x, e.y, 20, '#ffffff', 2.4, 1); popup(e.x, e.y - 22, 'YOU SURVIVED!', COL.yellow); break;
        case 'bearStep': addParts(e.x, e.y - 1, 2, '#f4fbff', 1.4, 0.5); break;
        case 'snowPuff': addParts(e.x, e.y - 1, 3, '#f4fbff', 0.9, 0.5); break;
        case 'trashPuff': addParts(e.x, e.y - 1, 3, (tickN & 4) ? '#8a7a5e' : '#c8c0a8', 0.9, 0.5); break;
        case 'throwerWind': if (onScr(e.x)) Au.sfx('tick'); break;
        case 'throwerToss': if (onScr(e.x)) Au.sfx('toss'); break;
        case 'tossedSplat': if (onScr(e.x)) { Au.sfx('venomsplat'); addParts(e.x, e.y, 7, '#6b3f1c', 1.5, 0.6); } break;
        case 'tossedPop': Au.sfx('splat'); addParts(e.x, e.y, 10, '#8b5a2b', 1.8, 0.6); popup(e.x, e.y - 8, 'CANCELLED!', COL.yellow); break;
        case 'ventWarn': if (onScr(e.x)) Au.sfx('tick'); break;
        case 'ventPuff': if (onScr(e.x)) { Au.sfx('gas'); addParts(e.x, e.y - 4, 8, '#b4e050', 1.2, 0.9); } break;
        case 'invWake': Au.sfx('rumble'); shake = 20; break;
        case 'invStart': Au.sfx('charge'); popup(world.boss.mid || 192, 70, 'INCOMING!', COL.red); break;
        case 'invStep': Au.sfx('tick'); break;
        case 'invDrop': Au.sfx('clack'); break;
        case 'invShot': Au.sfx('laser'); break;
        case 'invSplat': addParts(e.x, e.y, 5, e.sub === 2 ? '#bfe0ff' : e.sub === 3 ? '#18b8c8' : e.sub === 4 ? '#4aa8ff' : '#f0f0f0', 1.2, 0.5); break;
        case 'invHit': Au.sfx('stomp'); addParts(e.x, e.y, 12, ['#e8483c', '#e8eef4', '#bfe0ff', '#18b8c8'][e.gt], 2, 0.4); popup(e.x, e.y - 6, '+' + e.pts, COL.yellow); break;
        case 'tubWake': Au.sfx('rumble'); shake = 30; popup(e.x, e.y + 60, 'THE BATHTUB!', COL.red); break;       // (the level's own song, Plunger Protocol, keeps playing through the boss; add  playMus('boss');  here to bring the boss song back)
        case 'tubFan': Au.sfx('charge'); break;
        case 'tubWarn': Au.sfx('charge'); break;
        case 'tubPour': Au.sfx('rumble'); shake = 14; break;
        case 'tubDying': if (e.final) Au.stopMusic(); Au.sfx('hurt'); shake = e.final ? 40 : 22; if (!e.final) popup(e.x, e.y - 10, 'ONE DOWN!', COL.yellow); break;
        case 'tubSplit': Au.sfx('bigcrack'); shake = 30; popup(e.x, e.y - 20, 'MITOSIS!', COL.red); break;
        case 'tubEnrage': Au.sfx('rumble'); shake = 18; popup(e.x, e.y - 14, 'ENRAGED!', COL.red); break;
        case 'tubSplitDone': Au.sfx('crumble'); Au.sfx('rumble'); shake = 24; addParts(e.x, e.y, 24, '#bfe6ff', 2.6, 0.8); popup(e.x, e.y - 10, 'TWO TUBS!', COL.red); break;
        case 'invBoom': Au.sfx('crumble'); addParts(e.x, e.y, 10, '#9ad8ff', 2.4, 0.6); addParts(e.x, e.y, 4, '#ffffff', 1.6); shake = 8; break;
        case 'platformsCrumble': Au.sfx('rumble'); shake = 40; break;
        case 'tileBreak': if ((tickN & 1) === 0) Au.sfx('crumble'); addParts(e.x, e.y, 6, '#8a98a6', 1.6, 0.3); addParts(e.x, e.y, 3, '#f4c430', 1.4, 0.2); break;
        case 'carpetDrop': Au.sfx('power'); popup(e.x, e.y + 24, 'MAGIC CARPET!', COL.yellow); break;
        case 'carpetGet': pickCount('carpets'); Au.sfx('power'); addParts(e.x, e.y + 6, 22, '#ffd23f', 2.4, 0.6); addParts(e.x, e.y + 6, 10, '#73eff7', 1.8); popup(e.x, e.y - 14, 'FLY!', COL.yellow); break;
        case 'eyeWake': Au.sfx('rumble'); shake = 30; popup(e.x, e.y - 30, 'IT RETURNS!', COL.red); playMus('boss2'); break;
        case 'eyeCharge': Au.sfx('charge'); break;
        case 'eyeLaser': Au.sfx('laser'); break;
        case 'eyeBeam': Au.sfx('charge'); break;
        case 'eyeFire': Au.sfx('laser'); shake = 8; break;
        case 'eyeDying': Au.stopMusic(); Au.sfx('hurt'); shake = 40; break;
        case 'eyeBoom': Au.sfx('crumble'); addParts(e.x, e.y, 14, '#ff5a4a', 2.6, 0.8); addParts(e.x, e.y, 8, '#ffd23f', 2, 0.6); shake = 10; break;
        case 'bossHonk': Au.sfx(honkName()); break;
        case 'bossHiss': Au.sfx(Math.random() < 0.5 ? 'hiss' : 'hiss2'); break;
        case 'bossHit': Au.sfx('stomp'); addParts(e.x, e.y, 10, '#f4f4f4', 1.8, 0.5); addParts(e.x, e.y, 6, '#8b5a2b', 1.6, 0.4); break;
        case 'bossBlock': Au.sfx('tick'); addParts(e.x, e.y, 4, '#ffffff', 1.2, 0.3); break;
        case 'bossLand': Au.sfx('crumble'); Au.sfx('hiss'); addParts(e.x, e.y - 2, 16, '#c9b58a', 2.2, 0.6); break;
        case 'bossFeathers': Au.sfx('bounce'); break;
        case 'eggSplat': Au.sfx('crumble'); addParts(e.x, e.y, 6, '#a8c040', 1.4, 0.5); break;
        case 'bossDying': Au.sfx('gameover'); addParts(e.x, e.y + 10, 24, '#e8dcc0', 2.6, 0.9); break;
        case 'bossDown': Au.sfx('win'); addParts(e.x, e.y + 8, 30, '#ffd23f', 3, 1); popup(e.x, e.y - 20, (e.name || 'COBRA CHICKEN') + ' DOWN!  +' + (e.bonus || 3000), COL.yellow); break;
        case 'extraLife': Au.sfx('power'); addParts(e.x, e.y, 14, '#ff6b81', 2, 0.8); popup(e.x, e.y - 14, '1UP!', COL.red); break;
        case 'blaster': pickCount('goldpoops'); Au.sfx('power'); addParts(e.x, e.y, 18, '#ffd23f', 2.2, 0.6); addParts(e.x, e.y, 8, '#ffffff', 1.4); if (!world.chase && levelIndex === 0) { popup(e.x, e.y - 12, 'POOP BLASTER!', COL.yellow); popup(e.x, e.y + 2, 'POOP BLASTER ACQUIRED', COL.white); popup(e.x, e.y + 14, (window.matchMedia && matchMedia('(pointer:coarse)').matches) ? 'TAP FIRE TO SHOOT' : 'PRESS ' + FR.Input.keyName(FR.Input.bindings().fire[0]).replace('L-', '') + ' TO SHOOT', COL.white); }
          if (levelIndex === 0 && !hintShown) { hintShown = true; const k = FR.Input.bindings().fire; hint = { t: 300, str: (window.matchMedia && matchMedia('(pointer:coarse)').matches) ? 'TAP FIRE TO SHOOT' : 'PRESS ' + FR.Input.keyName(k[0]).replace('L-', '') + ' TO SHOOT' }; }   // the one-time tutorial tip (level 1 only)
          break;
        case 'shoot': Au.sfx('bounce'); break;
        case 'squadKill': if (!collFound(e.id)) popup(e.x, e.y - 24, e.label + ' ' + e.n + '/' + e.total, COL.cyan); break;       // the counter only shows while the collectible is still locked
        case 'secret': Au.sfx('win'); Au.sfx('power'); addParts(e.x, e.y, 30, '#ffe14a', 3, 1); addParts(e.x, e.y, 10, '#ffffff', 2, 0.6); popup(e.x, e.y - 16, (e.label || 'SECRET!') + '  +' + e.points, COL.yellow); if (collAdd(e.id)) popup(e.x, e.y - 28, 'NEW! ADDED TO COLLECTION', COL.cyan); break;
        case 'skyJetSpawn': Au.sfx('alboom'); break;                       // the flying train fella announces himself when he appears
        case 'skyKill': if (e.foe === 'balloon') statAdd('dragons', 1).forEach((c) => popup(e.x, e.y - 28, 'NEW! ' + c.name + ' ADDED TO COLLECTION', COL.cyan)); Au.sfx(e.foe === 'bird' ? 'splat' : 'stomp'); addParts(e.x, e.y, 12, e.foe === 'bird' ? '#d44848' : e.foe === 'jet' ? '#a8b4d0' : '#f0be3c', 2, 0.6); addParts(e.x, e.y, 5, '#ffffff', 1.4, 0.4); popup(e.x, e.y - 8, '+200', COL.white); if (e.squad && !collFound('trainfella')) popup(e.x, e.y - 20, 'TRAIN FELLAS ' + e.squad[0] + '/' + e.squad[1], COL.cyan); break;
        case 'skyBoss': Au.sfx('charge'); popup(e.x, e.y - 20, 'BIG RIG!', COL.red); shake = 12; break;
        case 'skyTruckRev': Au.sfx('truckhorn'); Au.sfx('rumble'); popup(e.x + 20, e.y - 10, 'LOOK OUT!', COL.red); break;
        case 'skyTruckGo': Au.sfx('rumble'); shake = 14; break;
        case 'skyBossFire': Au.sfx('laser'); break;
        case 'skyBoom': Au.sfx('crumble'); addParts(e.x, e.y, 10, '#ffb04a', 2.4, 0.6); addParts(e.x, e.y, 4, '#ffffff', 1.6); shake = 8; break;
        case 'skyBossDying': Au.stopMusic(); Au.sfx('hurt'); shake = 30; break;
        case 'shotHit': Au.sfx(deathSfx(e)); if (e.voice && !spawnVoice(e)) Au.sfx(voiceSfx(e)); addParts(e.x, e.y + 4, 10, '#8b5a2b', 1.8, 0.5); popup(e.x, e.y - 6, '+200', COL.white); break;
        case 'shotEnd': addParts(e.x, e.y, 3, '#8b5a2b', 0.9, 0.3); break;
        case 'blasterEnd': Au.sfx('tick'); break;
        case 'shieldEnd': Au.sfx('tick'); break;
        case 'checkpoint': Au.sfx('checkpoint'); popup(e.x, e.y - 8, 'CHECKPOINT!', COL.green); break;
        case 'crumbleStart': Au.sfx('select'); break;
        case 'crumble': Au.sfx('crumble'); addParts(e.x, e.y, 10, '#c98d4a', 1.4, 0.3); break;
        case 'trapWarn': Au.sfx('tick'); break;
        case 'trapUp': Au.sfx('bounce'); break;
        case 'goal': Au.sfx('pole'); popup(e.x, e.y - 10, '+' + e.bonus, COL.yellow); break;
        case 'respawn': followCamera(true); break;
        default: break;
      }
    }
    w.events.length = 0;
  }

  function followCamera(snap) {
    const p = world.player;
    // look a little ahead, and further ahead the faster you run (so the speed boost doesn't leave you off-centre)
    let target = p.x + p.w / 2 + (p.facing || 1) * 10 + p.vx * 7 - VW / 2;
    if (world.boss && world.boss.locked) target = world.bossCfg.arena[0] * 16;        // boss fight: the camera stays on the arena
    if (world.sky) target = world.sky.cam;                                              // the flying level scrolls by itself
    look = snap ? target : look + (target - look) * 0.08;
    cam = Math.max(0, Math.min(world.W - VW, Math.round(look)));
  }

  // ------------------------------------------------------------- main update
  function tick() {
    tickN++; stateT++;
    if (OPT.music === 'shuffle' && tickN - shuffleAt > 9000 && (state === 'playing' || state === 'title')) playMus(ctxMusic());      // shuffle: a new song every 2.5 minutes too
    const I = FR.Input;
    if (I.setPadMode) I.setPadMode(state === 'playing' ? 'play' : (state === 'select' || state === 'paused' || state === 'settings' || state === 'scores') ? 'menu' : 'none');     // what the pad's B button means right now (js/input.js)
    if (I.poll) I.poll();                                  // game controller (js/input.js)
    if (I.take('mute')) toggleMute();
    if (I.take('full')) toggleFull();

    parts.forEach((p) => { p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.life--; });
    parts = parts.filter((p) => p.life > 0);
    popups.forEach((p) => { p.y -= 0.5; p.life--; });
    if (crackFlash > 0) crackFlash--;
    if (hint && !(hint.after && world && world.t < hint.after) && --hint.t <= 0) hint = null;
    popups = popups.filter((p) => p.life > 0);
    if (shake > 0) shake--;

    switch (state) {
      case 'title':
        if (discOn) { discT++; const ph = I.takePadHit && I.takePadHit(); if (discT > 20 && (ph || I.take('start') || I.take('pause') || I.take('jump') || I.take('fire') || splashHit)) { discOn = false; FR.Audio.sfx('select'); } splashHit = false; I.clearPressed(); break; }
        if (titleSplash) { if (I.takePadHit && I.takePadHit()) splashHit = true; if (splashHit && stateT > 15) { titleSplash = false; FR.Audio.sfx('select'); if (!discSeen) openDisclaimer(); } splashHit = false; I.clearPressed(); break; }
        if (I.take('pause')) { openMenu(); break; }
        if (I.take('collect')) { MENU.opened = 'direct'; openCollection(); break; }
        if (selectOn() && I.take('levels')) { FR.Audio.sfx('select'); selIdx = 0; selOff = 0; setState('select'); break; }
        {
          const its = titleItems(), n = its.length; titleIdx = Math.min(titleIdx, n - 1);
          if (I.take('up')) { titleIdx = (titleIdx + n - 1) % n; FR.Audio.sfx('tick'); }
          if (I.take('down')) { titleIdx = (titleIdx + 1) % n; FR.Audio.sfx('tick'); }
          const ml = I.take('mleft'), mr = I.take('mright');
          if ((ml || mr) && its[titleIdx].id === 'music') { musicStep(mr ? 1 : -1); FR.Audio.sfx('tick'); }
          if (I.take('start')) titleAct(its[titleIdx].id);
        }
        break;

      case 'select': {
        const n = FR.LEVELS.length;
        if (I.take('mleft') || I.take('left') || I.take('up')) { selIdx = (selIdx + n - 1) % n; selShow(); FR.Audio.sfx('tick'); }
        if (I.take('mright') || I.take('right') || I.take('down')) { selIdx = (selIdx + 1) % n; selShow(); FR.Audio.sfx('tick'); }
        for (let d = 1; d <= Math.min(9, n); d++) if (I.take('d' + d)) { selIdx = d - 1; pickLevel(selIdx); break; }
        if (state === 'select' && I.take('start')) pickLevel(selIdx);
        else if (state === 'select' && (I.take('pause') || I.take('levels'))) setState('title');
        break;
      }

      case 'playing': {
        if (I.take('pause')) { openMenu(); break; }
        I.take('start');
        if (!padPlaced) { padPlaced = true; if (FR.padApply) FR.padApply(); }                  // (the touch buttons were hidden on the menus: place them now that they show)
        const jp = I.take('jump'), fp = I.take('fire');
        world.update({ left: I.held.left, right: I.held.right, jump: I.held.jump, crouch: I.held.crouch, jumpPressed: jp, firePressed: fp, fireHeld: !!I.held.fire });
        stage.dataset.fire = (world.player.blaster > 0 || world.sky) ? '1' : '0';       // (Sky High always shoots, so touch screens always get the FIRE button there)
        { const tf = document.getElementById('t-fire'); if (tf) tf.classList.toggle('on', stage.dataset.fire === '1'); }
        handleEvents(world);
        for (const en of world.enemies) if (!en.said && !en.dead && spawnVoice(en) && en.x - cam < VW - 8 && en.x - cam > -16) { en.said = true; FR.Audio.sfx(voiceSfx(en)); }
        if (world.player.boost > 0.25 && world.player.onGround && (tickN % 5) === 0) addParts(world.player.x + 5 - world.player.facing * 4, world.player.y + 14, 1, '#d5dbe2', 0.3, 0.25);
        if (world.player.shield > 0 && !world.player.dead && (tickN & 3) === 0) addParts(world.player.x + 2 + Math.random() * 6, world.player.y + 2 + Math.random() * 12, 1, Math.random() < 0.5 ? '#ffcd75' : '#fff6c8', 0.35, 0.2);
        if (elecTiles.length && (tickN % 38) === 0) {            // crackle when you are near the wires
          const px = world.player.x + 5; let near = 1e9; for (let i = 0; i < elecTiles.length; i++) near = Math.min(near, Math.abs(elecTiles[i] - px));
          if (near < 8 * T) FR.Audio.sfx('zap');
        }
        followCamera(false);
        if (world.status === 'cleared') finishRun(true);
        else if (world.status === 'over') finishRun(false);
        break;
      }

      case 'paused':
        if (pausedBy === 'hidden' || pausedBy === 'blur') { if (I.take('pause') || I.take('start')) resumeGame(); break; }
        menuKeys(I);
        break;
      case 'settings':
        menuKeys(I);
        break;

      case 'clear': {
        world.update(IDLE);                     // nothing happens; keeps flag animating
        const last = tallyLines[tallyLines.length - 1];
        tallyLines.forEach((l) => { if (stateT === l.at) FR.Audio.sfx(l.total ? 'checkpoint' : 'coin'); });
        if (I.take('start')) {
          if (stateT < last.at + 20) stateT = last.at + 20;
          else if (practice) { FR.Audio.sfx('select'); selIdx = Math.min(levelIndex + (hasNext() ? 1 : 0), FR.LEVELS.length - 1); selShow(); setState('select'); }       // a level picked from LEVEL SELECT goes back to LEVEL SELECT (the next level is highlighted)
          else if (hasNext()) { FR.Audio.sfx('select'); runScore = world.finalScore; runLives = world.lives; levelIndex++; startLevel(); }
          else if (practice) setState('title');
          else startCredits();
        }
        break;
      }

      case 'gameover':
        if (practice) {
          if (I.take('up') || I.take('down') || I.take('left') || I.take('right')) { goIdx = 1 - goIdx; FR.Audio.sfx('tick'); }
          if (stateT > 30 && I.take('start')) gameOverAct(goIdx === 0 ? 'again' : 'menu');
        } else if (stateT > 30 && I.take('start')) setState('name');
        break;

      case 'credits': {
        const end = creditsEnd();
        if (stateT === end + 1) FR.Audio.sfx(creditsNew ? 'win' : 'checkpoint');
        if (I.take('start')) { if (stateT < end) stateT = end; else if (stateT > end + 30) { FR.Audio.sfx('select'); if (creditsPreview) { creditsPreview = false; setState('title'); } else setState('name'); } }
        break;
      }

      case 'name': {
        const pad = I.device() === 'pad';
        nameForm.classList.toggle('pad', pad);                                  // a game controller is plugged in: show the on-screen keyboard
        const go = I.take('start'), up = I.take('up'), dn = I.take('down'), lf = [I.take('mleft'), I.take('left')].some(Boolean), rt = [I.take('mright'), I.take('right')].some(Boolean), bk = I.take('back');     // (take BOTH: the pad sets both, and one press must move one key)
        if (pad && !submitting) {
          if (up) kbMove(0, -1); if (dn) kbMove(0, 1); if (lf) kbMove(-1, 0); if (rt) kbMove(1, 0);
          if (go) kbPress(); else if (bk) kbPress('DEL');
        }
        break;
      }

      case 'scores':
        if ([I.take('left'), I.take('right'), I.take('mleft'), I.take('mright')].some(Boolean) && hardUnlocked() && stateT > 10) { { const ms = boardModes(); boardMode = ms[(ms.indexOf(boardMode) + 1) % ms.length]; } FR.Audio.sfx('tick'); board = null; refreshBoard(); }
        if (stateT > 20 && I.take('start')) { FR.Audio.sfx('select'); setState('title'); }       // back to the main menu (Enter there starts a new run)
        break;

      default: break;
    }
    I.take('pause');
    if (state !== 'playing') padPlaced = false;
  }
  let padPlaced = false;
  const IDLE = { left: false, right: false, jump: false, jumpPressed: false };

  let padToast = 0, padToastStr = '';
  FR.Input.onPadConnect = (gp, gone) => { padToast = 220; padToastStr = gp ? 'CONTROLLER CONNECTED' : 'CONTROLLER DISCONNECTED'; };
  function render() {
    ctx.imageSmoothingEnabled = false;
    switch (state) {
      case 'loading': drawLoading(); break;
      case 'title': drawTitle(); if (noSave && !titleSplash) text('THIS BROWSER WILL NOT SAVE YOUR PROGRESS', VW / 2, VH - 12, { align: 'center', color: COL.red }); if (discOn) drawDisclaimer(); break;
      case 'select': drawSelect(); break;
      case 'playing': drawWorld(world, true); drawHUD(world); drawIntro(world); if (world.fake) drawFakePanel(); if (shards.length) drawShards(); break;
      case 'paused':
        drawWorld(world, true); drawHUD(world);
        ctx.fillStyle = 'rgba(26,28,44,0.6)'; ctx.fillRect(0, 0, VW, VH);
        if (pausedBy === 'hidden' || pausedBy === 'blur') drawCenterCard([{ t: 'PAUSED', s: 3, c: COL.yellow }, { t: 'PRESS ENTER TO CONTINUE', c: COL.white }]);
        else drawMenu();
        break;
      case 'settings':
        if (MENU.from === 'select') drawSelect(); else if (MENU.from === 'scores') drawScores(); else drawTitle();
        ctx.fillStyle = 'rgba(26,28,44,0.6)'; ctx.fillRect(0, 0, VW, VH);
        drawMenu();
        break;
      case 'clear': drawTally(); break;
      case 'gameover': drawGameOver(); break;
      case 'name': drawNameEntry(); break;
      case 'scores': drawScores(); break;
      case 'credits': drawCredits(); break;
      default: break;
    }
    if (padToast > 0) { padToast--; const tw = padToastStr.length * 6 + 16; ctx.fillStyle = 'rgba(26,28,44,0.88)'; ctx.fillRect(Math.round(VW / 2 - tw / 2), VH - 24, tw, 14); ctx.fillStyle = COL.green; ctx.fillRect(Math.round(VW / 2 - tw / 2), VH - 24, tw, 1); text(padToastStr, VW / 2, VH - 21, { align: 'center', color: COL.white }); }
  }

  // ----------------------------------------------------------- pause / audio
  // ----------------------------------------------------------- pause menu
  // In a run:    RESUME / SOUND / CONTROLS / SCREEN SHAKE / BACK TO MENU
  // Title screen: SOUND / CONTROLS / SCREEN SHAKE / BACK  (same pages, no resume)
  const MENU = { page: 'main', idx: 0, from: 'paused', rects: [], drag: -1, last: 0, listen: false, note: '' };
  const OPT = { shake: true, music: 'auto', size: 0 };
  // SCREEN SIZE (phones held sideways): how much black bar is kept for the touch buttons. NORMAL = buttons beside the game, BIG = the game grows and the buttons sit a little over its edges, MAX = as big as the screen allows
  const SIZES = [['NORMAL', '41.5vh'], ['BIG', '28vh'], ['MAX', '0px']];
  const applySize = () => { document.documentElement.style.setProperty('--gut', SIZES[OPT.size][1]); if (FR.padApply) FR.padApply(); };
  const sizeItems = () => (sideLayout() ? [{ id: 'size', t: 'SCREEN SIZE: ' + SIZES[OPT.size][0] }] : []);
  try { const o = JSON.parse(g.localStorage.getItem('fr_opt') || 'null'); if (o && o.shake === false) OPT.shake = false; if (o && o.size >= 0 && o.size < 3) OPT.size = o.size | 0; }  catch (e) { /* no storage */ }
  const saveOpt = () => { try { g.localStorage.setItem('fr_opt', JSON.stringify({ shake: OPT.shake, size: OPT.size })); }          // (the song choice is NOT saved: every time the game opens it starts on AUTO)
       catch (e) { /* no storage */ } };
  const SLIDER_KEY = ['master', 'music', 'sfx'];
  const CTRL_ROWS = [['left', 'MOVE LEFT'], ['right', 'MOVE RIGHT'], ['jump', 'JUMP'], ['crouch', 'CROUCH'], ['fire', 'FIRE POOP']];
  const inRun = () => state === 'paused';
  function menuItems() {
    switch (MENU.page) {
      case 'main': return inRun()
        ? [{ id: 'resume', t: 'RESUME' }].concat(practice ? [{ id: 'restart', t: 'RESTART LEVEL' }] : [], [{ id: 'sound', t: 'SOUND' }, { id: 'controls', t: 'CONTROLS' }, { id: 'pad', t: 'CONTROLLER' }, { id: 'collection', t: 'COLLECTION' }, { id: 'musicsel', t: 'SONG: ' + musicName() }, ...sizeItems(), { id: 'shake', t: 'SCREEN SHAKE: ' + (OPT.shake ? 'ON' : 'OFF') }, { id: 'leave', t: 'BACK TO MENU' }])
        : [{ id: 'sound', t: 'SOUND' }, { id: 'controls', t: 'CONTROLS' }, { id: 'pad', t: 'CONTROLLER' }, { id: 'collection', t: 'COLLECTION' }, ...sizeItems(), { id: 'shake', t: 'SCREEN SHAKE: ' + (OPT.shake ? 'ON' : 'OFF') }, { id: 'musicsel', t: 'SONG: ' + musicName() }, { id: 'resume', t: 'BACK' }];
      case 'sound': return [{ id: 's0', t: 'MASTER' }, { id: 's1', t: 'MUSIC' }, { id: 's2', t: 'SOUND FX' }, { id: 'back', t: 'BACK' }];
      case 'controls': return CTRL_ROWS.map((r) => ({ id: 'k:' + r[0], t: r[1] })).concat([{ id: 'reset', t: 'RESET TO DEFAULTS' }, { id: 'back', t: 'BACK' }]);
      case 'pad': return [{ id: 'padlayout', t: 'DEFAULT LAYOUT: ' + (FR.Input.padCustom() ? 'OFF' : 'ON') }, { id: 'pb:jump', t: 'JUMP' }, { id: 'pb:fire', t: 'THROW POOP' }, { id: 'pb:crouch', t: 'CROUCH' }, { id: 'pb:pause', t: 'PAUSE' }, { id: 'padreset', t: 'RESET TO DEFAULT' }, { id: 'back', t: 'BACK' }];
      case 'collection': return [{ id: 'back', t: 'BACK' }];
      case 'music': return [{ id: 'back', t: 'BACK' }].concat(MUSIC_TRACKS().map((q) => ({ id: 'm:' + q[0], t: q[0] === 'auto' ? 'AUTO - EACH LEVEL ITS OWN SONG' : q[0] === 'shuffle' ? 'SHUFFLE - RANDOM SONGS' : q[1] })));
      default: return [{ id: 'no', t: 'NO, KEEP PLAYING' }, MENU.ask === 'restart' ? { id: 'yes', t: 'YES, RESTART THE LEVEL' } : { id: 'yes', t: 'YES, LEAVE THE RUN' }];
    }
  }
  function openMenu() {                       // from the pause key / button
    if (state === 'playing') pauseGame('menu');
    else if (state === 'title' || state === 'select' || state === 'scores') {
      MENU.from = state; state = 'settings'; stateT = 0; stage.dataset.state = 'settings'; FR.Input.clearPressed();
    } else return;
    MENU.opened = null;
    if (state === 'paused') { MENU.from = 'paused'; stage.dataset.state = 'paused'; }
    MENU.page = 'main'; MENU.idx = 0; MENU.drag = -1; MENU.listen = false; MENU.note = '';
  }
  function closeMenu() {
    FR.Input.stopCapture(); MENU.listen = false;
    if (state === 'settings') { state = MENU.from; stateT = 30; stage.dataset.state = MENU.from; FR.Input.clearPressed(); return; }
    resumeGame();
  }
  function menuBack() {
    if (MENU.listen) { stopListen(); return; }
    const back = (id) => { MENU.page = 'main'; MENU.idx = Math.max(0, menuItems().findIndex((it) => it.id === id)); };
    if (MENU.page === 'sound') back('sound');
    else if (MENU.page === 'controls') back('controls');
    else if (MENU.page === 'pad') back('pad');
    else if (MENU.page === 'music') { if (MENU.from !== 'paused' && MENU.opened === 'direct') { MENU.opened = null; closeMenu(); } else back('musicsel'); }
    else if (MENU.page === 'collection') { if (MENU.from === 'title' && MENU.opened === 'direct') { MENU.opened = null; closeMenu(); } else back('collection'); }
    else if (MENU.page === 'confirm') back(MENU.ask === 'restart' ? 'restart' : 'leave');
    else closeMenu();
  }
  function leaveRun() { pausedBy = null; FR.Audio.resume(); FR.Input.clearPressed(); setState('title'); }
  function stopListen() { MENU.listen = false; FR.Input.stopCapture(); FR.Input.stopPadCapture(); FR.Input.clearPressed(); }
  // controller remap: press the pad button you want for this action (ESC or a click cancels; it also gives up after 8 seconds)
  const STD_BTN = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'SELECT', 'START', 'L3', 'R3', 'UP', 'DOWN', 'LEFT', 'RIGHT', 'HOME'];
  const padBtnName = (i) => i == null ? 'NONE' : ((FR.Input.padInfo().mapping === 'standard' || !FR.Input.padInfo().connected) && STD_BTN[i] ? STD_BTN[i] + ' (BTN ' + i + ')' : 'BTN ' + i);
  function padBtnsText(a) {
    if (FR.Input.padCustom()) return padBtnName(FR.Input.padButton(a));
    const d = FR.Input.padDefaults[a].map((i) => STD_BTN[i]);
    return d.length ? d.join(' / ') + (a === 'fire' ? ' / B' : '') : (a === 'crouch' ? 'STICK DOWN' : 'NONE');
  }
  let padListenT = 0;
  function startPadListen(action) {
    MENU.listen = 'pad:' + action; MENU.note = ''; padListenT = 480;
    FR.Input.startCapture((code) => { if (code === 'Escape') stopListen(); });            // (ESC cancels)
    FR.Input.startPadCapture((i) => { FR.Input.setPadButton(action, i); FR.Audio.sfx('power'); MENU.note = padBtnName(i) + ' = ' + action.toUpperCase() + (action === 'crouch' ? '' : ''); stopListen(); });
  }
  function startListen(action) {
    MENU.listen = action; MENU.note = '';
    FR.Input.startCapture((code) => {
      if (code === 'Escape') { stopListen(); return; }
      if (FR.Input.rebind(action, code)) { FR.Audio.sfx('power'); MENU.note = ''; stopListen(); }
      else { FR.Audio.sfx('hurt'); MENU.note = 'THAT KEY IS RESERVED - TRY ANOTHER'; }
    });
  }
  function menuAct(i) {
    const it = menuItems()[i]; if (!it) return;
    FR.Audio.sfx('select');
    if (it.id === 'resume') closeMenu();
    else if (it.id === 'restart') { MENU.page = 'confirm'; MENU.ask = 'restart'; MENU.idx = 0; }          // only offered for levels picked from LEVEL SELECT; asks "are you sure?" first
    else if (it.id === 'sound') { MENU.page = 'sound'; MENU.idx = 0; }
    else if (it.id === 'controls') { MENU.page = 'controls'; MENU.idx = 0; MENU.note = ''; }
    else if (it.id === 'pad') { MENU.page = 'pad'; MENU.idx = 0; MENU.note = ''; }
    else if (it.id === 'padlayout') { FR.Input.setPadCustom(!FR.Input.padCustom()); MENU.note = FR.Input.padCustom() ? 'USING YOUR OWN BUTTONS' : 'USING THE DEFAULT LAYOUT'; }
    else if (it.id === 'padreset') { FR.Input.resetPad(); MENU.note = 'CONTROLLER RESET TO DEFAULT'; }
    else if (it.id.indexOf('pb:') === 0) startPadListen(it.id.slice(3));
    else if (it.id === 'collection') { MENU.page = 'collection'; MENU.idx = 0; COLL.sel = 0; }
    else if (it.id === 'shake') { OPT.shake = !OPT.shake; saveOpt(); }
    else if (it.id === 'size') { OPT.size = (OPT.size + 1) % SIZES.length; saveOpt(); applySize(); }
    else if (it.id === 'musicsel') openMusic(false);
    else if (it.id.indexOf('m:') === 0) { OPT.music = it.id.slice(2); saveOpt(); playMus(ctxMusic()); }
    else if (it.id === 'leave') { MENU.page = 'confirm'; MENU.ask = 'leave'; MENU.idx = 0; }
    else if (it.id === 'back') menuBack();
    else if (it.id === 'no') menuBack();
    else if (it.id === 'yes') { if (MENU.ask === 'restart') { pausedBy = null; FR.Audio.resume(); startAt(levelIndex); } else leaveRun(); }
    else if (it.id === 'reset') { FR.Input.resetBindings(); MENU.note = 'CONTROLS RESET'; }
    else if (it.id.indexOf('k:') === 0) startListen(it.id.slice(2));
  }
  function menuSlide(i, d, abs) {
    const k = SLIDER_KEY[i];
    const v = abs != null ? abs : Math.round((FR.Audio.getVolume(k) + d) * 20) / 20;
    FR.Audio.setVolume(k, v);
    if (k !== 'music' && tickN - MENU.last > 6) { MENU.last = tickN; FR.Audio.sfx('coin'); }
  }
  const isSlider = (i) => MENU.page === 'sound' && i < 3;
  function menuKeys(I) {
    if (MENU.listen) { I.clearPressed(); if (String(MENU.listen).indexOf('pad:') === 0 && --padListenT <= 0) { stopListen(); MENU.note = 'CANCELLED'; } return; }          // the remap prompt has the keyboard / the pad
    const n = menuItems().length;
    if (MENU.page === 'collection') { const n3 = collList().length; if (I.take('up')) { COLL.sel = (COLL.sel - 8 + n3) % n3; FR.Audio.sfx('tick'); } if (I.take('down')) { COLL.sel = COLL.sel + 8 < n3 ? COLL.sel + 8 : COLL.sel % 8; FR.Audio.sfx('tick'); } }
    else {
    if (I.take('up')) { MENU.idx = (MENU.idx + n - 1) % n; FR.Audio.sfx('tick'); }
    if (I.take('down')) { MENU.idx = (MENU.idx + 1) % n; FR.Audio.sfx('tick'); }
    }
    const l = I.take('mleft'), r = I.take('mright');
    if (isSlider(MENU.idx)) { if (l) menuSlide(MENU.idx, -0.05); if (r) menuSlide(MENU.idx, 0.05); }
    else if (MENU.page === 'collection') { const n2 = collList().length; if (n2 > 1) { if (l) { COLL.sel = (COLL.sel + n2 - 1) % n2; FR.Audio.sfx('tick'); } if (r) { COLL.sel = (COLL.sel + 1) % n2; FR.Audio.sfx('tick'); } } }
    else if ((l || r) && (menuItems()[MENU.idx].id === 'shake' || menuItems()[MENU.idx].id === 'size')) menuAct(MENU.idx);
    else if ((l || r) && menuItems()[MENU.idx].id === 'musicsel') { musicStep(r ? 1 : -1); FR.Audio.sfx('tick'); }
    if (I.take('start')) { if (MENU.page === 'collection') collSound(COLL.sel); else menuAct(MENU.idx); }          // collection: A / ENTER plays the sound of the picked creature (B / ESC = back)
    if (I.take('pause')) menuBack();
    ['left', 'right', 'jump', 'fire', 'crouch'].forEach((a) => I.take(a));
  }
  function menuPoint(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * VW, y: (e.clientY - r.top) / r.height * VH };
  }
  function collSound(i) { const L = collList(), c = L[Math.min(i, L.length - 1)]; if (c && c.sound && collFound(c.id)) { if (c.sound === 'moo') moo(1 + Math.floor(Math.random() * 3)); else FR.Audio.sfx(c.sound); } }          // click a creature you have found: it makes its sound (CONFIG.collection: sound)
  function menuPointer(e, kind) {
    if (MENU.listen) { if (kind === 'down') stopListen(); return; }
    const pt = menuPoint(e);
    if (MENU.page === 'collection' && COLL.slots && COLL.slots.length) {                // click a slot (or hover it) to look at that one; click the big picture for the next
      const sl = COLL.slots.find((s) => pt.x >= s.x && pt.x <= s.x + s.w && pt.y >= s.y && pt.y <= s.y + s.h);
      if (sl) { if (kind === 'down') { if (COLL.sel !== sl.i) { COLL.sel = sl.i; FR.Audio.sfx('tick'); } collSound(sl.i); } if (kind === 'down' || kind === 'move') return; }
      if (kind === 'down' && COLL.big && pt.x >= COLL.big.x && pt.x <= COLL.big.x + COLL.big.w && pt.y >= COLL.big.y && pt.y <= COLL.big.y + COLL.big.h) { collSound(COLL.sel); return; }
    }
    let hit = -1;
    MENU.rects.forEach((r, i) => { if (pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y - 2 && pt.y <= r.y + r.h + 2) hit = r.idx != null ? r.idx : i; });
    if (kind === 'down') {
      if (hit < 0) return;
      MENU.idx = hit;
      if (isSlider(hit)) { MENU.drag = hit; try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* ok */ } }
      else menuAct(hit);
    }
    if (kind === 'move' && MENU.drag < 0 && hit >= 0 && hit !== MENU.idx && e.pointerType === 'mouse') MENU.idx = hit;
    if (MENU.drag >= 0 && (kind === 'down' || kind === 'move')) {
      const sr = MENU.rects[MENU.drag].bar;
      menuSlide(MENU.drag, 0, Math.max(0, Math.min(1, Math.round((pt.x - sr.x) / sr.w * 20) / 20)));
    }
    if (kind === 'up') MENU.drag = -1;
  }
  function keysText(a) {
    const list = FR.Input.bindings()[a].map(FR.Input.keyName);
    return list.length > 2 ? list.slice(0, 2).join(' / ') + ' +' + (list.length - 2) : list.join(' / ');
  }
  function drawMusicPage(items) {
    const x0 = 52 + OX(), w = 280, y0 = 8, h = 208, rowH = 12, vis = 12, n = items.length;
    panel(x0, y0, w, h);
    text('MUSIC', VW / 2, y0 + 8, { align: 'center', color: COL.yellow, scale: 2 });
    text('NOW: ' + musicName(), VW / 2, y0 + 25, { align: 'center', color: COL.cyan });
    let mo = MENU.mOff || 0; if (MENU.idx < mo) mo = MENU.idx; if (MENU.idx >= mo + vis) mo = MENU.idx - vis + 1; MENU.mOff = Math.max(0, Math.min(n - vis, mo));
    MENU.rects = [];
    for (let k = 0; k < vis && MENU.mOff + k < n; k++) {
      const i = MENU.mOff + k, it = items[i], y = y0 + 38 + k * rowH, sel = i === MENU.idx, on = it.id === 'm:' + OPT.music, back = it.id === 'back';
      if (sel) { ctx.fillStyle = 'rgba(59,93,201,0.55)'; ctx.fillRect(x0 + 6, y - 3, w - 12, rowH - 1); }
      const col = sel ? COL.yellow : on ? COL.cyan : COL.white;
      if (back) text((sel ? '> ' : '') + it.t, VW / 2, y, { align: 'center', color: col });
      else { text((sel ? '> ' : '  ') + it.t, x0 + 14, y, { color: col }); if (on) text('PLAYING', x0 + w - 14, y, { align: 'right', color: COL.green }); }
      MENU.rects.push({ x: x0 + 6, y: y - 3, w: w - 12, h: rowH - 2, idx: i });
    }
    if (MENU.mOff > 0) text('...', x0 + w - 12, y0 + 36, { align: 'right', color: COL.gray });
    if (MENU.mOff + vis < n) text('...', x0 + w - 12, y0 + h - 12, { align: 'right', color: COL.gray });
    text('UP/DOWN + ENTER TO PICK  -  ESC = BACK', VW / 2, y0 + h - 12, { align: 'center', color: COL.gray, shadow: false });
  }
  function drawMenu() {
    const items = menuItems(), pg = MENU.page, rowH = pg === 'pad' ? 14 : 16;
    if (pg === 'collection') { drawCollectionPage(); return; }
    if (pg === 'music') { drawMusicPage(items); return; }
    const title = pg === 'main' ? (inRun() ? 'PAUSED' : 'OPTIONS') : pg === 'sound' ? 'SOUND' : pg === 'controls' ? 'CONTROLS' : pg === 'pad' ? 'CONTROLLER' : MENU.ask === 'restart' ? 'RESTART LEVEL?' : 'LEAVE THIS RUN?';
    const sub = pg === 'confirm' ? (MENU.ask === 'restart' ? 'YOU START THIS LEVEL OVER' : 'YOUR PROGRESS THIS RUN IS LOST') : '';
    const h = 34 + items.length * rowH + (sub ? 12 : 0) + 8 + (pg === 'pad' ? 28 : 0), x0 = 52 + OX(), w = 280, y0 = Math.round((VH - h) / 2);
    panel(x0, y0, w, h);
    text(title, VW / 2, y0 + 8, { align: 'center', color: COL.yellow, scale: 2 });
    let y = y0 + 28;
    if (sub) { text(sub, VW / 2, y, { align: 'center', color: COL.gray }); y += 14; }
    MENU.rects = [];
    items.forEach((it, i) => {
      const sel = i === MENU.idx, col = sel ? COL.yellow : COL.white;
      if (sel) { ctx.fillStyle = 'rgba(59,93,201,0.55)'; ctx.fillRect(x0 + 6, y - 3, w - 12, rowH - 2); }
      if (isSlider(i)) {
        const v = FR.Audio.getVolume(SLIDER_KEY[i]), bar = { x: x0 + 118, y: y + 1, w: 100, h: 5 };
        text(it.t, x0 + 14, y, { color: col });
        ctx.fillStyle = '#333c57'; ctx.fillRect(bar.x, bar.y, bar.w, bar.h);
        ctx.fillStyle = sel ? COL.yellow : COL.cyan; ctx.fillRect(bar.x, bar.y, Math.round(bar.w * v), bar.h);
        ctx.fillStyle = COL.white; ctx.fillRect(bar.x + Math.round(bar.w * v) - 1, bar.y - 2, 3, bar.h + 4);
        text(String(Math.round(v * 100)).padStart(3, ' '), x0 + w - 14, y, { align: 'right', color: col });
        MENU.rects.push({ x: x0 + 6, y: y - 3, w: w - 12, h: rowH - 2, bar });
      } else if (it.id.indexOf('pb:') === 0) {
        const a = it.id.slice(3), lis = MENU.listen === 'pad:' + a;
        text(it.t, x0 + 14, y, { color: col });
        text(lis ? ((tickN >> 4) & 1 ? 'PRESS A BUTTON...' : '') : padBtnsText(a), x0 + w - 14, y, { align: 'right', color: lis ? COL.orange : (FR.Input.padCustom() ? COL.cyan : col) });
        MENU.rects.push({ x: x0 + 6, y: y - 3, w: w - 12, h: rowH - 2 });
      } else if (it.id.indexOf('k:') === 0) {
        const a = it.id.slice(2), lis = MENU.listen === a;
        text(it.t, x0 + 14, y, { color: col });
        text(lis ? ((tickN >> 4) & 1 ? 'PRESS A KEY...' : '') : keysText(a), x0 + w - 14, y, { align: 'right', color: lis ? COL.orange : (FR.Input.isDefault(a) ? col : COL.cyan) });
        MENU.rects.push({ x: x0 + 6, y: y - 3, w: w - 12, h: rowH - 2 });
      } else {
        text((sel ? '> ' : '') + it.t, VW / 2, y, { align: 'center', color: col });
        MENU.rects.push({ x: x0 + 6, y: y - 3, w: w - 12, h: rowH - 2 });
      }
      y += rowH;
    });
    if (pg === 'pad') {                                         // what the browser sees: the pad's name, its layout, and the buttons / stick that are pressed right now
      const I = FR.Input.padInfo(); y += 1;
      if (!I.supported) text('THIS BROWSER HAS NO CONTROLLER SUPPORT', VW / 2, y, { align: 'center', color: COL.red });
      else if (I.blocked) { text('THE WEBSITE HOSTING THIS GAME BLOCKS CONTROLLERS', VW / 2, y, { align: 'center', color: COL.red }); text('(ITS FRAME NEEDS  allow="gamepad")', VW / 2, y + 11, { align: 'center', color: COL.white }); }
      else if (!I.connected) { text('NO CONTROLLER FOUND - PRESS A BUTTON ON IT', VW / 2, y, { align: 'center', color: COL.orange }); text('(BROWSERS HIDE IT UNTIL YOU DO)', VW / 2, y + 11, { align: 'center', color: COL.gray }); }
      else {
        text('FOUND: ' + String(I.id).replace(/\(.*$/, '').trim().toUpperCase().slice(0, 26) + (I.mapping === 'standard' ? '' : '  (NON-STANDARD)'), VW / 2, y, { align: 'center', color: I.mapping === 'standard' ? COL.green : COL.orange });
        text('DOWN: ' + (I.down.length ? I.down.join(' ') : '-') + '    STICK: ' + (I.axes.length ? I.axes.slice(0, 2).map((v) => v.toFixed(1)).join(' ') : '-'), VW / 2, y + 11, { align: 'center', color: COL.yellow });
      }
    }
    const hint = MENU.note || (pg === 'sound' ? 'ARROWS OR DRAG TO ADJUST' : pg === 'pad' ? (MENU.listen ? 'PRESS THE BUTTON - ESC TO CANCEL' : 'A = OK  -  B = BACK') : pg === 'controls' ? (MENU.listen ? 'ESC TO CANCEL' : 'ENTER TO CHANGE A KEY') : 'UP/DOWN + ENTER  -  ESC TO GO BACK');
    text(hint, VW / 2, y0 + h - 12, { align: 'center', color: MENU.note ? COL.orange : COL.gray });
  }

  function pauseGame(by) {
    if (state !== 'playing') return;
    pausedBy = by; state = 'paused'; stateT = 0;
    if (by !== 'menu' && by !== 'key') FR.Audio.suspend();          // tab hidden / window blurred = silence; the pause menu keeps the music so you can hear the sliders
  }
  function resumeGame() {
    pausedBy = null; state = 'playing'; stateT = 0;
    FR.Audio.resume(); FR.Input.clearPressed(); stage.dataset.state = 'playing';
  }
  function toggleMute() { FR.Audio.toggleMute(); syncVolUI(); }
  // the corner speaker opens a little master-volume slider (M still mutes; the pause menu has the full mixer)
  const volRange = document.getElementById('vol-range'), volPop = document.getElementById('vol-pop'), cornerEl = document.getElementById('corner');
  function syncVolUI() {
    const m = FR.Audio.isMuted(), v = FR.Audio.getVolume('master');
    btnMute.textContent = (m || v <= 0.001) ? '\uD83D\uDD07' : v < 0.35 ? '\uD83D\uDD08' : v < 0.7 ? '\uD83D\uDD09' : '\uD83D\uDD0A';
    btnMute.setAttribute('aria-pressed', String(m));
    if (volRange) volRange.value = String(Math.round((m ? 0 : v) * 100));
  }
  function toggleVolPop(open) {
    if (!volPop) return;
    const o = open == null ? volPop.hidden : open;
    volPop.hidden = !o; cornerEl.classList.toggle('vol-open', o);
    if (o) syncVolUI();
  }
  function toggleFull() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (stage.requestFullscreen) stage.requestFullscreen();
    } catch (e) { /* not allowed (e.g. iframe without allowfullscreen) */ }
  }

  // -------------------------------------------------------------------- touch controls of the sideways-phone layout
  // D-pad = ONE touch area (slide the thumb between arrows, two at once = a diagonal). Every control (d-pad, JUMP, FIRE) has a little cross OUTSIDE it: drag the cross to move that control
  // (kept on its own side of the screen, saved); double-tap the cross to put it back. The cross sits outside so mashing a button can never move it by accident.
  const sideLayout = () => !!(g.matchMedia && g.matchMedia('(pointer:coarse) and (orientation:landscape)').matches);
  function setupMovable(el, name, clamp) {
    if (!el) return; const grip = el.querySelector('.grip'); if (!grip) return;
    const KEY = 'funkrunner.btn.' + name, st = document.getElementById('stage'), vh = () => g.innerHeight / 100;
    let pos = { x: 0, y: 0 }; try { const o = JSON.parse(g.localStorage.getItem(KEY) || 'null'); if (o && isFinite(o.x) && isFinite(o.y)) pos = o; } catch (e) { /* none saved */ }     // (saved as a share of the screen height)
    function apply() {
      if (!sideLayout()) { el.style.removeProperty('--bx'); el.style.removeProperty('--by'); return; }
      el.style.setProperty('--bx', '0px'); el.style.setProperty('--by', '0px');
      const sr = st.getBoundingClientRect(), r = el.getBoundingClientRect(); if (!r.width || !sr.width) return;          // (hidden right now: measuring it would throw JUMP off the screen)
      const c = clamp(sr, r);
      const x = Math.max(c[0], Math.min(c[1], pos.x * vh())), y = Math.max(sr.top - r.top, Math.min(sr.bottom - r.bottom, pos.y * vh()));
      el.style.setProperty('--bx', x + 'px'); el.style.setProperty('--by', y + 'px');
    }
    let drag = null, lastTap = 0;
    grip.addEventListener('pointerdown', (e) => {
      if (!sideLayout()) return; e.preventDefault(); e.stopPropagation();           // (so the control itself does not count it as a press)
      try { grip.setPointerCapture(e.pointerId); } catch (er) { /* ok */ }
      const now = Date.now(); if (now - lastTap < 350) { pos = { x: 0, y: 0 }; try { g.localStorage.removeItem(KEY); } catch (er) { /* ok */ } apply(); lastTap = 0; return; } lastTap = now;
      drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, px: pos.x, py: pos.y }; grip.classList.add('moving'); el.classList.add('moving');
    });
    grip.addEventListener('pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return; pos = { x: drag.px + (e.clientX - drag.sx) / vh(), y: drag.py + (e.clientY - drag.sy) / vh() }; apply(); });
    const end = (e) => { if (!drag || e.pointerId !== drag.id) return; drag = null; grip.classList.remove('moving'); el.classList.remove('moving'); try { g.localStorage.setItem(KEY, JSON.stringify(pos)); } catch (er) { /* ok */ } };
    ['pointerup', 'pointercancel'].forEach((n) => grip.addEventListener(n, end));
    g.addEventListener('resize', apply); g.addEventListener('orientationchange', () => setTimeout(apply, 250)); apply(); setTimeout(apply, 300);
    const prev = FR.padApply; FR.padApply = () => { if (prev) prev(); apply(); };
  }
  const clampLeft = (sr, r) => [-r.left, sr.left + sr.width * 0.25 - r.left];                              // the d-pad: from the screen edge to a quarter into the game
  const clampRight = (sr, r) => [sr.right - sr.width * 0.25 - r.left, g.innerWidth - r.right];             // JUMP / FIRE: the mirror image
  function setupPad() {
    const pad = document.querySelector('#touch .dpad'); if (!pad) return;
    const I = FR.Input;
    const BTN = { up: document.getElementById('t-up'), left: document.getElementById('t-left'), right: document.getElementById('t-right'), down: document.getElementById('t-down') };
    const ACT = { left: 'left', right: 'right', down: 'crouch' };           // (no up arrow in the sideways layout: JUMP is its own big button)
    let on = {};
    function dirs(e) {
      const r = pad.getBoundingClientRect(), u = r.width / 3, dx = (e.clientX - (r.left + r.width / 2)) / u, dy = (e.clientY - r.top) / u;       // (two rows: left / right on top, down under them)
      return { down: dy > 1, left: dx < -0.5, right: dx > 0.5 };
    }
    function setDirs(d) { Object.keys(ACT).forEach((k) => { if (d[k] && !on[k]) { I.press(ACT[k]); BTN[k].classList.add('down'); } else if (!d[k] && on[k]) { I.release(ACT[k]); BTN[k].classList.remove('down'); } on[k] = !!d[k]; }); }
    pad.addEventListener('pointerdown', (e) => {
      if (!sideLayout()) return; e.preventDefault(); if (FR.Audio) FR.Audio.unlock();
      try { pad.setPointerCapture(e.pointerId); } catch (er) { /* ok */ }
      pad.dataset.pid = e.pointerId; setDirs(dirs(e));
    });
    pad.addEventListener('pointermove', (e) => { if (String(e.pointerId) === pad.dataset.pid) setDirs(dirs(e)); });
    const end = (e) => { if (String(e.pointerId) !== pad.dataset.pid) return; pad.dataset.pid = ''; setDirs({}); };
    ['pointerup', 'pointercancel'].forEach((n) => pad.addEventListener(n, end));
    pad.addEventListener('contextmenu', (e) => e.preventDefault());
    FR.padApply = null; setupMovable(pad, 'dpad', clampLeft);
  }

  // -------------------------------------------------------------------- boot
  function boot() {
    FR.Input.bindButton(document.getElementById('t-left'), 'left');
    FR.Input.bindButton(document.getElementById('t-down'), 'crouch');
    FR.Input.bindButton(document.getElementById('t-right'), 'right');
    FR.Input.bindButton(document.getElementById('t-jump'), 'jump');
    FR.Input.bindButton(document.getElementById('t-fire'), 'fire');
    // the menu pad (sideways phone): same actions as the arrow keys / Enter / Esc
    { const mb = (id, acts) => { const el = document.getElementById(id); if (!el) return; const down = (e) => { e.preventDefault(); acts.forEach((a) => FR.Input.press(a)); FR.Audio.unlock(); el.classList.add('down'); }, up = (e) => { e.preventDefault(); acts.forEach((a) => FR.Input.release(a)); el.classList.remove('down'); };
        el.addEventListener('pointerdown', down); ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => el.addEventListener(n, up)); el.addEventListener('contextmenu', (e) => e.preventDefault()); };
      mb('m-up', ['up']); mb('m-down', ['down']); mb('m-left', ['mleft', 'left']); mb('m-right', ['mright', 'right']); mb('m-ok', ['start']); mb('m-back', ['pause']); }
    setupPad();
    applySize();
    setupMovable(document.getElementById('t-jump'), 'jump', clampRight); setupMovable(document.getElementById('t-fire'), 'fire', clampRight);
    btnMute.addEventListener('click', (e) => { e.stopPropagation(); FR.Audio.unlock(); toggleMute(); if (!FR.Audio.isMuted() && FR.Audio.getVolume('master') <= 0.001) FR.Audio.setVolume('master', 0.5); toggleVolPop(true); canvas.focus(); });      // one click = quick mute / unmute AND the slider pops up
    if (volRange) {
      volRange.addEventListener('input', () => {
        FR.Audio.unlock(); const v = volRange.value / 100;
        FR.Audio.setVolume('master', v); if (FR.Audio.isMuted() && v > 0) FR.Audio.setMuted(false);
        syncVolUI();
      });
      volRange.addEventListener('change', () => { FR.Audio.sfx('coin'); canvas.focus(); });      // a blip so you can hear the new level
      volRange.addEventListener('keydown', (e) => e.stopPropagation());
      document.addEventListener('pointerdown', (e) => { if (!volPop.hidden && !e.target.closest('#vol-wrap')) toggleVolPop(false); });
      syncVolUI();
    }
    btnFull.addEventListener('click', (e) => {
      e.stopPropagation();
      if (sideLayout()) { OPT.size = (OPT.size + 1) % SIZES.length; saveOpt(); applySize(); padToast = 110; padToastStr = 'SCREEN SIZE: ' + SIZES[OPT.size][0]; }          // on a sideways phone this button changes the screen size (fullscreen does nothing there)
      else toggleFull();
      canvas.focus();
    });

    // tap / click the picture = "start" on every screen except while playing
    const inMenu = () => state === 'settings' || (state === 'paused' && pausedBy !== 'hidden' && pausedBy !== 'blur');
    window.addEventListener('keydown', () => { if ((titleSplash || discOn) && state === 'title') splashHit = true; });
    canvas.addEventListener('pointerdown', (e) => { if (titleSplash && state === 'title') splashHit = true; });
    { const bd = document.getElementById('btn-disc'); if (bd) bd.addEventListener('click', (e) => { e.stopPropagation(); FR.Audio.unlock(); if (!discOn && state === 'title') openDisclaimer(); canvas.focus(); }); }
    canvas.addEventListener('pointerdown', (e) => {
      FR.Audio.unlock();
      if (inMenu()) menuPointer(e, 'down');
      else if (discOn && state === 'title') { splashHit = true; }
      else if (state === 'select' && (() => { const q = menuPoint(e); return q.x >= SELBACK.x && q.x <= SELBACK.x + SELBACK.w && q.y >= SELBACK.y && q.y <= SELBACK.y + SELBACK.h; })()) { FR.Audio.sfx('select'); setState('title'); }
      else if (state === 'select') { const q = menuPoint(e), h = SELR.find((r) => q.x >= r.x && q.x <= r.x + r.w && q.y >= r.y && q.y <= r.y + r.h); if (h) { selIdx = h.i; pickLevel(h.i); } }
      else if ((state === 'title' || (state === 'gameover' && practice)) && (() => { const q = menuPoint(e), h = UI.rects.find((r) => q.x >= r.x && q.x <= r.x + r.w && q.y >= r.y - 1 && q.y <= r.y + r.h + 1); if (!h) return state === 'title'; if (state === 'title') { titleIdx = h.i; titleAct(h.id); } else if (stateT > 30) { goIdx = h.i; gameOverAct(h.id); } return true; })()) { /* handled by the list */ }
      else if (state !== 'playing') FR.Input.press('start');
      canvas.focus();
    });
    canvas.addEventListener('wheel', (e) => {
      if (state === 'select') { const n = FR.LEVELS.length, o = selOff; selOff = Math.max(0, Math.min(n - selVis, selOff + (e.deltaY > 0 ? 1 : -1))); if (selOff !== o) { selIdx = Math.max(selOff, Math.min(selOff + selVis - 1, selIdx)); FR.Audio.sfx('tick'); } e.preventDefault(); }
      else if (inMenu() && MENU.page === 'music') { const n = menuItems().length; MENU.idx = Math.max(0, Math.min(n - 1, MENU.idx + (e.deltaY > 0 ? 1 : -1))); FR.Audio.sfx('tick'); e.preventDefault(); }
      else if (inMenu() && MENU.page === 'collection') { const n = collList().length; if (n > 1) { COLL.sel = (COLL.sel + (e.deltaY > 0 ? 1 : n - 1)) % n; FR.Audio.sfx('tick'); e.preventDefault(); } }
    }, { passive: false });
    canvas.addEventListener('pointermove', (e) => {
      if (state === 'select' && e.pointerType === 'mouse') { const q = menuPoint(e); selBackHot = q.x >= SELBACK.x && q.x <= SELBACK.x + SELBACK.w && q.y >= SELBACK.y && q.y <= SELBACK.y + SELBACK.h; }
      if (state === 'select' && e.pointerType === 'mouse') { const q = menuPoint(e), h = SELR.find((r) => q.x >= r.x && q.x <= r.x + r.w && q.y >= r.y && q.y <= r.y + r.h); if (h) selIdx = h.i; }
      if (inMenu()) menuPointer(e, 'move');
      else if ((state === 'title' || (state === 'gameover' && practice)) && e.pointerType === 'mouse') { const q = menuPoint(e), h = UI.rects.find((r) => q.x >= r.x && q.x <= r.x + r.w && q.y >= r.y - 1 && q.y <= r.y + r.h + 1); if (h) { if (state === 'title') titleIdx = h.i; else goIdx = h.i; } }
    });
    canvas.addEventListener('pointerup', (e) => { if (inMenu()) menuPointer(e, 'up'); FR.Input.release('start'); });
    canvas.addEventListener('pointercancel', () => { MENU.drag = -1; });
    const btnMenu = document.getElementById('btn-menu');
    if (btnMenu) btnMenu.addEventListener('click', (e) => { e.stopPropagation(); FR.Audio.unlock(); if (inMenu()) menuBack(); else openMenu(); canvas.focus(); });

    nameForm.addEventListener('submit', (e) => { e.preventDefault(); submitScore(false); });
    buildKeyboard();
    nfSkip.addEventListener('click', () => submitScore(true));
    nfName.addEventListener('keydown', (e) => e.stopPropagation());

    document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame('hidden'); });
    g.addEventListener('blur', () => { if (state === 'playing') pauseGame('blur'); });

    try { if (navigator.userActivation && navigator.userActivation.hasBeenActive) FR.Audio.unlock(); } catch (e) { /* ok */ }      // if the page was opened from a click, sound can start right away
    if (CFG.startMuted) toggleMute();
    document.title = String(CFG.title || 'Poo to the Loo');

    let last = performance.now(), acc = 0;
    const STEP = 1000 / 60;
    function frame(now) {
      g.requestAnimationFrame(frame);
      let dt = Math.min(100, now - last); last = now;
      if (Math.abs(dt - STEP) < 1.2) dt = STEP;       // browsers deliver frames a hair early/late; without this every so often a frame is skipped or doubled = a visible hitch
      acc += dt;
      let n = 0;
      while (acc >= STEP - 0.001 && n < 5) { tick(); acc -= STEP; n++; }
      if (n === 5) acc = 0;
      render();
      present();
    }
    g.requestAnimationFrame(frame);

    FR.loadAssets(FR.ASSET_MANIFEST).then((assets) => {
      A = assets;
      if (A.custom.length) console.log('[funk-runner] using custom assets:', A.custom.join(', '));
      setState('title');
      try {                                                   // index.html?level=3 jumps straight into a level (practice)
        const q = /[?&]level=(\d+)/.exec(g.location.search);
        if (q && selectOn()) startAt(parseInt(q[1], 10) - 1);
        if (/[?&]cowhead=1/.test(g.location.search) && world && world.cowToHead) world.cowToHead();       // index.html?level=13&cowhead=1 = start the Cow God fight at THE HEAD (testing)
        const u = /[?&]unlock=(0|1|2)/.exec(g.location.search); if (u) { setHardUnlocked(u[1] !== '0'); setInsaneUnlocked(u[1] === '2'); }       // index.html?unlock=1 = hard run unlocked (testing)
        const lq = /[?&]levels=(all|none)/.exec(g.location.search); if (lq) { const o = {}; if (lq[1] === 'all') FR.LEVELS.forEach((l, i) => { o[i] = 1; }); g.localStorage.setItem(BEAT_KEY, JSON.stringify(o)); }
        const cq = /[?&]collection=(all|none)/.exec(g.location.search); if (cq) { const o = {}; if (cq[1] === 'all') collList().forEach((c) => { o[c.id] = 1; }); g.localStorage.setItem(COLL_KEY, JSON.stringify(o)); }       // index.html?collection=all = every collectible unlocked, =none = locked again (testing)
        if (/[?&]credits=1/.test(g.location.search)) { titleSplash = false; discSeen = true; creditsNew = false; creditsHard = false; creditsPreview = true; setState('credits'); }       // index.html?credits=1 = watch the credits (nothing gets unlocked)
      } catch (e) { /* ignore */ }
    });
  }

  FR.game = { get world() { return world; }, get state() { return state; }, startGame, setState };   // handy for debugging in the console
  boot();
})(window);
