/*
 * assets.js - builds the placeholder art, then swaps in any real files it finds.
 * Also owns the little bitmap-font text renderer.
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});
  const hooks = (FR.hooks = FR.hooks || {});

  // Overridable so the same code can run under Node for tests.
  hooks.makeCanvas = hooks.makeCanvas || function (w, h) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
  };
  hooks.loadImage = hooks.loadImage || function (url) {
    return new Promise((resolve) => {
      const im = new Image();
      im.onload = () => resolve(im.naturalWidth > 0 ? im : null);
      im.onerror = () => resolve(null);
      im.src = url;
    });
  };

  function toCanvas(raster) {
    const c = hooks.makeCanvas(raster.width, raster.height);
    const ctx = c.getContext('2d');
    const id = ctx.createImageData(raster.width, raster.height);
    id.data.set(raster.data);
    ctx.putImageData(id, 0, 0);
    return c;
  }

  // -------------------------------------------------------------- bitmap text
  const FONT = () => FR.SPRITES.FONT;
  const atlasCache = {};
  let glyphIndex = null, glyphChars = '';

  function atlasFor(color) {
    if (atlasCache[color]) return atlasCache[color];
    if (!glyphIndex) {
      glyphChars = Object.keys(FONT()).join('');
      glyphIndex = {};
      for (let i = 0; i < glyphChars.length; i++) glyphIndex[glyphChars[i]] = i;
    }
    const c = hooks.makeCanvas(glyphChars.length * 6, 7);
    const ctx = c.getContext('2d');
    ctx.fillStyle = color;
    for (let i = 0; i < glyphChars.length; i++) {
      const rows = FONT()[glyphChars[i]];
      for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) if (rows[y][x] === '#') ctx.fillRect(i * 6 + x, y, 1, 1);
    }
    atlasCache[color] = c;
    return c;
  }

  function textWidth(str, scale) { return str.length * 6 * (scale || 1) - (scale || 1); }

  // opts: color, scale, align ('left'|'center'|'right'), shadow (default true), shadowColor
  function drawText(ctx, str, x, y, opts) {
    const o = opts || {};
    const scale = o.scale || 1;
    str = String(str).toUpperCase();
    const w = textWidth(str, scale);
    if (o.align === 'center') x = Math.round(x - w / 2);
    else if (o.align === 'right') x = Math.round(x - w);
    const pass = (color, ox, oy) => {
      const atlas = atlasFor(color);
      for (let i = 0; i < str.length; i++) {
        let gi = glyphIndex[str[i]];
        if (gi === undefined) gi = glyphIndex['?'];
        if (str[i] === ' ') continue;
        ctx.drawImage(atlas, gi * 6, 0, 5, 7, x + ox + i * 6 * scale, y + oy, 5 * scale, 7 * scale);
      }
    };
    if (o.shadow !== false) pass(o.shadowColor || '#1a1c2c', scale, scale);
    pass(o.color || '#f4f4f4', 0, 0);
  }

  // ------------------------------------------------------------ asset loading
  FR.loadAssets = async function (manifest) {
    const S = FR.SPRITES;
    const base = manifest.basePath || 'assets/';
    const out = { sheets: {}, bgs: {}, custom: [], text: drawText, textWidth };
    const jobs = [];

    S.SHEET_NAMES.forEach((name) => {
      const meta = (manifest.sheets && manifest.sheets[name]) || {};
      out.sheets[name] = { img: toCanvas(S.rasterizeSheet(name)), fw: 16, fh: 16, frames: S.SHEETS[name].length };
      if (meta.file) {
        jobs.push(hooks.loadImage(base + meta.file).then((im) => {
          if (!im) return;
          const fw = meta.frameW || 16, fh = meta.frameH || fw;
          out.sheets[name] = {
            img: im, fw, fh, frames: Math.max(1, Math.floor(im.naturalWidth / fw)),
            anim: meta.anim || null, speed: meta.speed || 0      // optional: frame order + ticks per frame
          };
          out.custom.push(meta.file);
        }));
      }
    });

    Object.keys(manifest.sheets || {}).forEach((name) => {            // extra sheets that have no built-in version (e.g. 'sitter', the seated guys)
      if (S.SHEET_NAMES.indexOf(name) >= 0) return;
      const meta = manifest.sheets[name] || {};
      if (!meta.file) return;
      jobs.push(hooks.loadImage(base + meta.file).then((im) => {
        if (!im) return;
        const fw = meta.frameW || 16, fh = meta.frameH || fw;
        out.sheets[name] = { img: im, fw, fh, frames: Math.max(1, Math.floor(im.naturalWidth / fw)), anim: null, speed: 0 };
        out.custom.push(meta.file);
      }));
    });

    S.BACKGROUND_NAMES.forEach((name) => {
      const meta = (manifest.backgrounds && manifest.backgrounds[name]) || {};
      out.bgs[name] = { img: toCanvas(S.rasterizeBackground(name)), speed: meta.speed || 0, align: meta.align || 'bottom', off: !!meta.off };
      if (meta.file) {
        jobs.push(hooks.loadImage(base + meta.file).then((im) => {
          if (!im) return;
          out.bgs[name].img = im;
          out.custom.push(meta.file);
        }));
      }
    });

    // themes: extra art used by levels that say  theme: 'name'  (see manifest.themes). Anything that is
    // missing or fails to load simply falls back to the normal (level 1) art, so a theme can be partial.
    out.themes = {};
    Object.keys(manifest.themes || {}).forEach((tn) => {
      const th = manifest.themes[tn] || {}, t = (out.themes[tn] = { bg: null, sheets: {}, still: !!th.still, electric: !!th.electric, cars: !!th.cars, water: !!th.water, snowfall: !!th.snowfall });
      if (th.background) {
        jobs.push(hooks.loadImage(base + th.background).then((im) => { if (im) { t.bg = im; out.custom.push(th.background); } }));
      }
      Object.keys(th.sheets || {}).forEach((name) => {
        const meta = th.sheets[name] || {};
        if (!meta.file || !S.SHEETS[name]) return;
        jobs.push(hooks.loadImage(base + meta.file).then((im) => {
          if (!im) return;
          const fw = meta.frameW || 16, fh = meta.frameH || fw;
          t.sheets[name] = { img: im, fw, fh, frames: Math.max(1, Math.floor(im.naturalWidth / fw)), anim: meta.anim || null, speed: meta.speed || 0 };
          out.custom.push(meta.file);
        }));
      });
    });

    out.boss = { ground: null, fly: null, feather: null }; out.bossFrames = manifest.bossFrames || {};
    Object.keys(manifest.boss || {}).forEach((k) => {
      jobs.push(hooks.loadImage(base + manifest.boss[k]).then((im) => { if (im) { out.boss[k] = im; out.custom.push(manifest.boss[k]); } }));
    });

    // optional full-screen title image (not part of the placeholder set)
    out.titleImage = null;
    jobs.push(hooks.loadImage(base + 'title.png').then((im) => { if (im) { out.titleImage = im; out.custom.push('title.png'); } }));

    // optional title BACKDROP (assets/title_bg.jpg): drawn behind the title text and the menu (the title screen's own picture, no level-1 ground)
    out.titleBg = null;
    jobs.push(hooks.loadImage(base + 'title_bg.jpg').then((im) => { if (im) { out.titleBg = im; out.custom.push('title_bg.jpg'); } }));

    await Promise.all(jobs);
    return out;
  };

  FR.drawText = drawText;
})(typeof window !== 'undefined' ? window : globalThis);
