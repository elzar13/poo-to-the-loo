/*
 * sprites-data.js
 * ---------------------------------------------------------------------------
 * Built-in PLACEHOLDER art, stored as plain data (no canvas needed) so the same
 * code can run in the browser and in Node (tools/export-templates.js uses it to
 * write PNG templates you can paint over).
 *
 * Every sprite sheet is ONE ROW of 16x16 frames. Frame order is documented in
 * assets/manifest.js and README.md. Replace any sheet by dropping a PNG with
 * the same layout into /assets - the placeholders are only a fallback.
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  // Sweetie-16 palette (one character per colour so sprites are readable)
  const PALETTE = {
    k: '#1a1c2c', p: '#5d275d', r: '#b13e53', o: '#ef7d57',
    y: '#ffcd75', g: '#a7f070', G: '#38b764', t: '#257179',
    n: '#29366f', b: '#3b5dc9', l: '#41a6f6', c: '#73eff7',
    w: '#f4f4f4', s: '#94b0c2', S: '#566c86', d: '#333c57',
    e: '#d9a066', W: '#a56a3a', E: '#6b4226'     // wood: light, mid, dark (the jungle spike stakes and trap planks)
  };

  const mirror = (rows) => rows.map((r) => r + r.split('').reverse().join(''));
  const blank = (n) => Array(n).fill('................');
  const pad = (rows, before) => blank(before).concat(rows, blank(16 - before - rows.length));

  // ------------------------------------------------------------------ PLAYER
  const HEAD = [
    '................',
    '.....kkkkkk.....',
    '....krrrrrrk....',
    '...krrrrrrrrk...',
    '...krrrrkkkkkk..',
    '...kkkyyyyyyk...',
    '...kyyykyykyyk..',
    '...kyyyyyyyyyk..',
    '....kyyyyyyk....',
    '...kkwwbbwwkk...',
    '..kyywwbbwwyyk..',
    '..kyyybbbbyyyk..',
    '...kkkbbbbkkk...'
  ];
  const HEAD_HURT = HEAD.slice();
  HEAD_HURT[6] = '...kywkyykwyk...';
  HEAD_HURT[7] = '...kyyykkkyyk...';

  const player = [
    HEAD.concat(['....kbbbbbbk....', '....kbbkkbbk....', '...kppk..kppk...']),   // 0 idle
    HEAD.concat(['....kbbbbbbk....', '...kbbk.kbbk....', '..kppk...kppk...']),   // 1 run A
    HEAD.concat(['....kbbbbbbk....', '....kbbbbbbk....', '....kppkkppk....']),   // 2 run passing
    HEAD.concat(['....kbbbbbbk....', '....kbbk.kbbk...', '...kppk..kppk...']),   // 3 run B
    HEAD.concat(['...kbbbbbbbbk...', '..kbbk....kbbk..', '..kppk....kppk..']),   // 4 jump
    HEAD_HURT.concat(['...kbbbbbbbbk...', '..kbbk....kbbk..', '..kppk....kppk..']) // 5 hurt
  ];

  // ------------------------------------------------------------------ WALKER
  const WALK_BODY = [
    '................',
    '................',
    '................',
    '.....kkkkkk.....',
    '...kkppppppkk...',
    '..kppppppppppk..',
    '.kppkkppppkkppk.',
    '.kppwwkppkwwppk.',
    '.kppwkkppkkwppk.',
    '.kppppppppppppk.',
    '..kppwppppwppk..',
    '..kppppppppppk..',
    '...kkppppppkk...',
    '....kkkkkkkk....'
  ];
  const walker = [
    WALK_BODY.concat(['..kkook..kookk..', '..kkkk....kkkk..']),
    WALK_BODY.concat(['...kookkkkook...', '...kkkk..kkkk...']),
    blank(12).concat([
      '..kkkkkkkkkkkk..',
      '.kppwwkppkwwppk.',
      '.kppppppppppppk.',
      '..kkkkkkkkkkkk..'
    ])
  ];

  // ------------------------------------------------------------------ FLYER
  const flyer = [
    mirror([
      '........', '.kk.....', 'kSSk....', 'kSSSk.kk', 'kSSSSkdd', '.kSSSkdd',
      '..kkkdrd', '.....kdd', '......kd', '.......k', '........', '........',
      '........', '........', '........', '........'
    ]),
    mirror([
      '........', '........', '........', '......kk', '.....kdd', '....kkdd',
      '.kkkkdrd', 'kSSSSkdd', 'kSSSk.kd', '.kSk...k', '..k.....', '........',
      '........', '........', '........', '........'
    ])
  ];

  // ------------------------------------------------------------------ COIN (procedural ellipses)
  function coinFrame(rx) {
    const rows = [];
    const ry = 6.5;
    for (let y = 0; y < 16; y++) {
      let row = '';
      for (let x = 0; x < 16; x++) {
        const dx = x + 0.5 - 8, dy = y + 0.5 - 8;
        const e = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
        if (e > 1) { row += '.'; continue; }
        const irx = rx - 1.1, iry = ry - 1.1;
        const inner = irx > 0.4 ? (dx * dx) / (irx * irx) + (dy * dy) / (iry * iry) : 99;
        if (inner > 1) row += 'k';
        else if (Math.abs(dx) < 1 && Math.abs(dy) < 3.5 && rx > 3) row += 'o';
        else if (dx < 0 && dy < 0 && dx / rx + dy / ry < -0.75) row += 'w';
        else if (dx > 0 && dy > 0 && e > 0.55) row += 'o';
        else row += 'y';
      }
      rows.push(row);
    }
    return rows;
  }
  const coin = [coinFrame(6), coinFrame(4), coinFrame(2.2)];

  // ------------------------------------------------------------------ TILES
  const DIRT = [
    'pppprppppppprppp', 'pppppppppppppppp', 'prpppppppprppppp', 'pppppppkpppppppp',
    'pppppppppppprppp', 'pprpppppppppppkp', 'pppppppppprppppp', 'pppkpppppppppppp',
    'prppppppppppprpp', 'pppppppprppppppp', 'pppprpppppppkppp', 'pppppppppppppppp'
  ];
  const tiles = [
    // 0 grass top
    ['gGgGGgGGgGGgGGgG', 'GGGGGGGGGGGGGGGG', 'GGtGGGGGtGGGGGtG', 'tttGttGtttGttGtt'].concat(DIRT),
    // 1 dirt
    ['pppprppppppprppp', 'pppppppppppppppp', 'prpppppppprppppp', 'pppppppkpppppppp'].concat(DIRT),
    // 2 brick
    [
      'kkkkkkkkkkkkkkkk', 'orrrrrrkorrrrrrk', 'orrrrrrkorrrrrrk', 'orrrrrrkorrrrrrk',
      'kkkkkkkkkkkkkkkk', 'rrkorrrrrrkorrrr', 'rrkorrrrrrkorrrr', 'rrkorrrrrrkorrrr',
      'kkkkkkkkkkkkkkkk', 'orrrrrrkorrrrrrk', 'orrrrrrkorrrrrrk', 'orrrrrrkorrrrrrk',
      'kkkkkkkkkkkkkkkk', 'rrkorrrrrrkorrrr', 'rrkorrrrrrkorrrr', 'rrkorrrrrrkorrrr'
    ],
    // 3 crumbling block
    [
      'kkkkkkkkkkkkkkkk', 'kyyyyyyyyyyyyyyk', 'kyyooyyyyyyyooyk', 'kyyyyykyyyyyyyyk',
      'kyyyykkyyyooyyyk', 'kyyyykyyyyyyyyyk', 'kyoyyykyyyyyyyyk', 'kyyyyyykkyyyyyyk',
      'kyyyyyyykyyyyoyk', 'kyyooyyykyyyyyyk', 'kyyyyyyyyyykyyyk', 'kyyyyoyyyykkyyyk',
      'kyyyyyyyyykyyyyk', 'kyyyooyyyyyyyyyk', 'kyyyyyyyyyyyyyok', 'kkkkkkkkkkkkkkkk'
    ],
    // 4 spikes (sharpened wooden stakes)
    blank(4).concat([
      '...kk......kk...', '..keWk....keWk..', '..keWk....keWk..', '.keeWEk..keeWEk.',
      '.keWWEk..keWWEk.', 'keeWWEEkkeeWWEEk', 'keeWEWEkkeeWEWEk', 'keeWWEEkkeeWWEEk',
      'keeWWEWkkeeWWEWk', 'keeWEWEkkeeWEWEk', 'keeWWEEkkeeWWEEk', 'kkkkkkkkkkkkkkkk'
    ]),
    // 5 trap plate (wooden planks; pop-up stakes rise out of the slits)
    [
      'kkkkkkkkkkkkkkkk', 'keeeeeeeeeeeeeek', 'keEEeEEeEEeEEeek', 'keEEeEEeEEeEEeek',
      'keeeeeeeeeeeeeek', 'kWWWWWWWWWWWWWWk', 'kWeWWWWWWWWWWeWk', 'kWWWWWWWWWWWWWWk',
      'kEEEEEEEEEEEEEEk', 'kWWWWWWWWWWWWWWk', 'kWWWWWWWWWWWWWWk', 'kWWWWWWWWWWWWWWk',
      'kWeWWWWWWWWWWeWk', 'kWWWWWWWWWWWWWWk', 'kEEEEEEEEEEEEEEk', 'kkkkkkkkkkkkkkkk'
    ],
    // 6 one-way floating platform (jump up through it, land on top)
    [
      'kkkkkkkkkkkkkkkk', 'kyyyyyyyyyyyyyyk', 'kyyyoyyyyyyyoyyk', 'kooooooooooooook',
      'kkkkkkkkkkkkkkkk'
    ].concat(blank(11))
  ];

  // ------------------------------------------------------------------ OBJECTS
  const POLE = '......ksSk......';
  const sawFrame = (rot) => {                  // the "saw" is a spiked log: a round wooden log, end-on, with sharpened stakes all round it (it spins)
    const N = 7, BODY = 4.6;
    const inside = (x, y) => {
      if (x < 0 || y < 0 || x > 15 || y > 15) return false;
      const dx = x + 0.5 - 8, dy = y + 0.5 - 8, r = Math.hypot(dx, dy);
      if (r <= BODY) return true;
      const th = Math.atan2(dy, dx);
      for (let i = 0; i < N; i++) {                                           // the stakes: a thin wedge pointing out from the log
        const a = rot + (i * Math.PI * 2) / N, along = dx * Math.cos(a) + dy * Math.sin(a), perp = Math.abs(-dx * Math.sin(a) + dy * Math.cos(a));
        if (along > 0 && along < 7.9 && perp <= 1.7 - 0.2 * (along - 4)) return true;
      }
      return false;
    };
    const rows = [];
    for (let y = 0; y < 16; y++) {
      let row = '';
      for (let x = 0; x < 16; x++) {
        if (!inside(x, y)) { row += '.'; continue; }
        const dx = x + 0.5 - 8, dy = y + 0.5 - 8, r = Math.hypot(dx, dy), edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
        if (r > BODY + 0.5) row += edge ? 'E' : (dx + dy < 0 ? 'e' : 'W');       // the stakes: dark wood edge, light wood inside
        else if (edge) row += 'k';                                              // outline round the log
        else if (r < 1.3 || (r > 2.3 && r < 3.1)) row += 'E';                   // heart + a growth ring
        else if (dx + dy < -2) row += 'e';
        else row += 'W';
      }
      rows.push(row);
    }
    return rows;
  };
  const flagTop = (wave) => {
    const rows = [
      '......kkkk......', '......kyyk......',
      wave ? '......ksSkkkkkk.' : '......ksSkkkkk..',
      wave ? '......ksSrrrrrrk' : '......ksSrrrrrk.',
      wave ? '......ksSrrrrrk.' : '......ksSrrrrk..',
      wave ? '......ksSrrrrk..' : '......ksSrrrk...',
      wave ? '......ksSrrk....' : '......ksSrrk....',
      '......ksSkk.....'
    ];
    while (rows.length < 16) rows.push(POLE);
    return rows;
  };
  const checkpoint = (on) => {
    const f = on ? 'G' : 'S';
    return [
      POLE, POLE, '......ksSkkkk...',
      '......ksS' + f + f + f + f + 'k..',
      '......ksS' + f + f + f + 'k...',
      '......ksSkk.....'
    ].concat(Array(10).fill(POLE));
  };
  const heart = mirror([
    '........', '........', '...kkk..', '..krrrk.', '.krwrrrr', '.krrrrrr',
    '.krrrrrr', '..krrrrr', '...krrrr', '....krrr', '.....krr', '......kr',
    '.......k', '........', '........', '........'
  ]);
  const objects = [
    checkpoint(false),                  // 0 checkpoint (inactive)
    checkpoint(true),                   // 1 checkpoint (active)
    Array(16).fill(POLE),               // 2 flag pole segment
    flagTop(false),                     // 3 flag pole top, wave A
    flagTop(true),                      // 4 flag pole top, wave B
    sawFrame(0),                        // 5 saw blade A
    sawFrame(Math.PI / 7),              // 6 saw blade B
    heart                               // 7 heart (lives icon)
  ];

  // little navy visa book with a gold diamond (the real one is assets/visa.png)
  const power = [pad([
    '....kkkkkkkk....', '...knnnnnnnnk...', '...knbbbbbbnk...', '...knbyyyybnk...', '...knbbyybbnk...', '...knbyyyybnk...',
    '...knbbyybbnk...', '...knbbbbbbnk...', '...knnnnnnnnk...', '...kwwwwwwwwk...', '....kkkkkkkk....'
  ], 2)];

  const SHEETS = { player, walker, flyer, coin, tiles, objects, power };

  // -------------------------------------------------------------- BITMAP FONT
  const FONT_SRC = {
    A: '.###.|#...#|#...#|#####|#...#|#...#|#...#', B: '####.|#...#|#...#|####.|#...#|#...#|####.',
    C: '.###.|#...#|#....|#....|#....|#...#|.###.', D: '####.|#...#|#...#|#...#|#...#|#...#|####.',
    E: '#####|#....|#....|####.|#....|#....|#####', F: '#####|#....|#....|####.|#....|#....|#....',
    G: '.###.|#...#|#....|#.###|#...#|#...#|.###.', H: '#...#|#...#|#...#|#####|#...#|#...#|#...#',
    I: '.###.|..#..|..#..|..#..|..#..|..#..|.###.', J: '..###|...#.|...#.|...#.|...#.|#..#.|.##..',
    K: '#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#', L: '#....|#....|#....|#....|#....|#....|#####',
    M: '#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#', N: '#...#|##..#|#.#.#|#..##|#...#|#...#|#...#',
    O: '.###.|#...#|#...#|#...#|#...#|#...#|.###.', P: '####.|#...#|#...#|####.|#....|#....|#....',
    Q: '.###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#', R: '####.|#...#|#...#|####.|#.#..|#..#.|#...#',
    S: '.####|#....|#....|.###.|....#|....#|####.', T: '#####|..#..|..#..|..#..|..#..|..#..|..#..',
    U: '#...#|#...#|#...#|#...#|#...#|#...#|.###.', V: '#...#|#...#|#...#|#...#|#...#|.#.#.|..#..',
    W: '#...#|#...#|#...#|#.#.#|#.#.#|##.##|#...#', X: '#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#',
    Y: '#...#|#...#|.#.#.|..#..|..#..|..#..|..#..', Z: '#####|....#|...#.|..#..|.#...|#....|#####',
    0: '.###.|#...#|#..##|#.#.#|##..#|#...#|.###.', 1: '..#..|.##..|..#..|..#..|..#..|..#..|.###.',
    2: '.###.|#...#|....#|...#.|..#..|.#...|#####', 3: '#####|...#.|..#..|...#.|....#|#...#|.###.',
    4: '...#.|..##.|.#.#.|#..#.|#####|...#.|...#.', 5: '#####|#....|####.|....#|....#|#...#|.###.',
    6: '..##.|.#...|#....|####.|#...#|#...#|.###.', 7: '#####|....#|...#.|..#..|.#...|.#...|.#...',
    8: '.###.|#...#|#...#|.###.|#...#|#...#|.###.', 9: '.###.|#...#|#...#|.####|....#|...#.|.##..',
    ' ': '.....|.....|.....|.....|.....|.....|.....',
    '.': '.....|.....|.....|.....|.....|.##..|.##..', ',': '.....|.....|.....|.....|.##..|.##..|.#...',
    ':': '.....|.##..|.##..|.....|.##..|.##..|.....', '!': '..#..|..#..|..#..|..#..|..#..|.....|..#..',
    '?': '.###.|#...#|....#|...#.|..#..|.....|..#..', '-': '.....|.....|.....|.###.|.....|.....|.....',
    _: '.....|.....|.....|.....|.....|.....|#####', "'": '..#..|..#..|.....|.....|.....|.....|.....',
    '/': '....#|....#|...#.|..#..|.#...|#....|#....', '+': '.....|..#..|..#..|#####|..#..|..#..|.....',
    '*': '.....|#.#.#|.###.|#####|.###.|#.#.#|.....', '>': '#....|.#...|..#..|...#.|..#..|.#...|#....',
    '<': '....#|...#.|..#..|.#...|..#..|...#.|....#', '=': '.....|.....|#####|.....|#####|.....|.....',
    '(': '...#.|..#..|.#...|.#...|.#...|..#..|...#.', ')': '.#...|..#..|...#.|...#.|...#.|..#..|.#...',
    '#': '.#.#.|#####|.#.#.|.#.#.|#####|.#.#.|.....'
  };
  const FONT = {};
  Object.keys(FONT_SRC).forEach((ch) => { FONT[ch] = FONT_SRC[ch].split('|'); });

  // -------------------------------------------------------------- RASTERISER
  function hexToRgb(h) {
    return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  }
  const RGB = {};
  Object.keys(PALETTE).forEach((k) => { RGB[k] = hexToRgb(PALETTE[k]); });

  // Returns {width,height,data:Uint8ClampedArray RGBA} for a sheet of 16x16 frames.
  function rasterizeSheet(name) {
    const frames = SHEETS[name];
    const width = frames.length * 16, height = 16;
    const data = new Uint8ClampedArray(width * height * 4);
    frames.forEach((rows, fi) => {
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const ch = rows[y][x];
          if (ch === '.' || !RGB[ch]) continue;
          const i = ((y * width) + fi * 16 + x) * 4;
          data[i] = RGB[ch][0]; data[i + 1] = RGB[ch][1]; data[i + 2] = RGB[ch][2]; data[i + 3] = 255;
        }
      }
    });
    return { width, height, data };
  }

  // ------------------------------------------------------- BACKGROUND LAYERS
  function newImage(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  function put(img, x, y, rgb) {
    if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
    const i = (y * img.width + x) * 4;
    img.data[i] = rgb[0]; img.data[i + 1] = rgb[1]; img.data[i + 2] = rgb[2]; img.data[i + 3] = 255;
  }
  const TAU = Math.PI * 2;

  function rasterizeBackground(name) {
    if (name === 'bg_sky') {
      const img = newImage(384, 224);
      const bands = [['n', 0], ['b', 56], ['l', 104], ['c', 152]];
      const bayer = [0, 0.5, 0.75, 0.25];
      for (let y = 0; y < 224; y++) {
        let bi = 0;
        for (let i = 0; i < bands.length; i++) if (y >= bands[i][1]) bi = i;
        const off = y - bands[bi][1];
        for (let x = 0; x < 384; x++) {
          let key = bands[bi][0];
          if (bi > 0 && off < 12) {
            const t = off / 12;
            if (bayer[(x & 1) + 2 * (y & 1)] >= t) key = bands[bi - 1][0];
          }
          put(img, x, y, RGB[key]);
        }
      }
      return img;
    }
    if (name === 'bg_far') {            // distant mountains, tiles every 256px
      const img = newImage(256, 224);
      for (let x = 0; x < 256; x++) {
        const top = Math.round(120 + 20 * Math.sin(TAU * x / 256 + 0.5) + 12 * Math.sin(TAU * 2 * x / 256 + 2) + 7 * Math.sin(TAU * 5 * x / 256));
        for (let y = top; y < 224; y++) put(img, x, y, y - top < 2 ? RGB.l : RGB.b);
      }
      return img;
    }
    if (name === 'bg_mid') {            // rolling teal hills, tiles every 256px
      const img = newImage(256, 224);
      for (let x = 0; x < 256; x++) {
        const top = Math.round(158 + 13 * Math.sin(TAU * x / 256 + 1.3) + 7 * Math.sin(TAU * 3 * x / 256));
        for (let y = top; y < 224; y++) put(img, x, y, y - top < 2 ? RGB.G : RGB.t);
      }
      return img;
    }
    if (name === 'bg_clouds') {         // drifting clouds, tiles every 256px
      const img = newImage(256, 224);
      const clouds = [[50, 40, 1], [168, 72, 0.8], [112, 22, 0.6], [232, 30, 0.7]];
      clouds.forEach(([cx, cy, sc]) => {
        const blobs = [[-20, 4, 11], [-6, -3, 14], [10, 0, 12], [22, 5, 9]];
        for (let y = cy - 24; y < cy + 24; y++) {
          for (let x = cx - 44; x < cx + 44; x++) {
            let hit = false;
            for (const [bx, by, br] of blobs) {
              const dx = x - (cx + bx * sc), dy = y - (cy + by * sc);
              if (dx * dx + dy * dy <= (br * sc) * (br * sc)) { hit = true; break; }
            }
            if (hit && y <= cy + 8 * sc) put(img, x, y, y > cy + 5 * sc ? RGB.s : RGB.w);
          }
        }
      });
      return img;
    }
    return null;
  }

  FR.SPRITES = {
    PALETTE, SHEETS, FONT, rasterizeSheet, rasterizeBackground,
    SHEET_NAMES: Object.keys(SHEETS),
    BACKGROUND_NAMES: ['bg_sky', 'bg_far', 'bg_mid', 'bg_clouds']
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = FR.SPRITES;
})(typeof window !== 'undefined' ? window : globalThis);
