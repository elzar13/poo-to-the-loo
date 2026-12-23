/*
 * audio.js - a tiny chiptune engine (Web Audio, zero audio files needed).
 *
 *  - Funky 8-bar loop in E minor: slap-ish pulse bass, off-beat chord stabs,
 *    25% pulse lead, kick/snare/hat noise drums, a little 16th-note swing.
 *  - Sound effects are synthesised too.
 *  - Any file listed in assets/manifest.js (audio section) overrides the synth.
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  // ------------------------------------------------------------------ song data
  const SONG = {
    bpm: 112,
    swing: 0.07,
    bass: {
      E1: 'E2 - E2 - E3 - E2 G2 A2 - E2 - B2 A2 G2 F#2',
      E2: 'E2 - - E2 - E3 - E2 - G2 - A2 - B2 - D3',
      A:  'A2 - A2 - A3 - A2 C#3 E3 - A2 - G2 - A2 -',
      C:  'C3 - C3 - C4 - C3 E3 G3 - C3 - B2 - C3 -',
      B:  'B2 - B2 - B3 - B2 D#3 F#3 - B2 - A2 - B2 -',
      T:  'B2 - B2 - B3 - A2 - G2 - F#2 - E2 - E2 -'
    },
    lead: {
      Em1: '- - - - B4 - D5 - E5 - - G5 E5 - D5 -',
      Em2: 'E5 - G5 - A5 - G5 E5 - - D5 - E5~ - - -',
      A:   '- - C#5 - E5 - A5 - G5 E5 C#5 - A4 - - -',
      C:   'G5 - E5 - C5 - E5 G5 B5 - G5 - E5 - - -',
      B:   'F#5 - D#5 - B4 - D#5 F#5 A5 - F#5 - D#5 - B4 -',
      T:   'B5 - A5 - G5 - F#5 - E5~ - - - - - - -'
    },
    chords: {
      Em7:   [64, 67, 71, 74],
      A7:    [61, 64, 67, 69],
      Cmaj7: [64, 67, 71, 72],
      B7:    [63, 66, 69, 71]
    },
    stab:  { S1: '..xx..x...x..x..', S2: '..x..x.x..xx....' },
    kick:  { K1: 'x..x..x...x..x..', K2: 'x..x....x..x..x.', KF: 'x.......x.......' },
    snare: { SN: '....x..g.g..x..g', SF: '....x.......xxxx' },
    hat:   'XxxxXxxxXxxxXxo.',
    arrangement: [
      { chord: 'Em7',   bass: 'E1', stab: 'S1', lead: 'Em1', kick: 'K1', snare: 'SN' },
      { chord: 'Em7',   bass: 'E2', stab: 'S2', lead: 'Em2', kick: 'K2', snare: 'SN' },
      { chord: 'A7',    bass: 'A',  stab: 'S1', lead: 'A',   kick: 'K1', snare: 'SN' },
      { chord: 'Em7',   bass: 'E2', stab: 'S2', lead: 'Em1', kick: 'KF', snare: 'SF' },
      { chord: 'Cmaj7', bass: 'C',  stab: 'S1', lead: 'C',   kick: 'K1', snare: 'SN' },
      { chord: 'B7',    bass: 'B',  stab: 'S2', lead: 'B',   kick: 'K2', snare: 'SN' },
      { chord: 'Em7',   bass: 'E1', stab: 'S1', lead: 'Em2', kick: 'K1', snare: 'SN' },
      { chord: 'B7',    bass: 'T',  stab: 'S2', lead: 'T',   kick: 'KF', snare: 'SF' }
    ]
  };

  const NOTE_IDX = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function parseLine(str) {
    return str.trim().split(/\s+/).map((tok) => {
      if (tok === '-') return null;
      const m = /^([A-G][#b]?)(-?\d)(~?)$/.exec(tok);
      if (!m) return null;
      return { midi: NOTE_IDX[m[1]] + (parseInt(m[2], 10) + 1) * 12, long: m[3] === '~' };
    });
  }
  const BASS = {}, LEAD = {};
  Object.keys(SONG.bass).forEach((k) => { BASS[k] = parseLine(SONG.bass[k]); });
  Object.keys(SONG.lead).forEach((k) => { LEAD[k] = parseLine(SONG.lead[k]); });

  // -------------------------------------------------------------------- engine
  let ctx = null, master = null, musicBus = null, sfxBus = null, noiseBuf = null;
  let muted = false, unlocked = false, loadStarted = false, heldSuspended = false;
  const buffers = {};
  const waves = {};
  const loading = {};        // music files that are still downloading / decoding
  const media = {};          // file:// mode only: key -> { el: <audio>, ok }
  const fileMode = typeof g.location !== 'undefined' && g.location.protocol === 'file:' && typeof g.Audio === 'function';
  // A music file nearly always has a few milliseconds of silence at the start (encoder / DAW padding) which would
  // make a gap every time the song loops. Find it (never more than 0.1 s at each end, so deliberate pauses
  // are left alone) and loop only the part in between.
  function loopBounds(buf) {
    if (buf._fr) return buf._fr;
    const sr = buf.sampleRate, n = buf.length, thr = 0.003, cap = Math.floor(0.1 * sr);
    const ch = []; for (let c = 0; c < buf.numberOfChannels; c++) ch.push(buf.getChannelData(c));
    const loud = (i) => { for (let c = 0; c < ch.length; c++) if (Math.abs(ch[c][i]) > thr) return true; return false; };
    let a = 0; while (a < Math.min(cap, n - 1) && !loud(a)) a++;
    let b = n; while (b > n - cap && b > a + 1 && !loud(b - 1)) b--;
    buf._fr = { start: a / sr, end: b / sr };
    return buf._fr;
  }
  let seq = null;            // running synth sequencer
  let override = null;       // running audio-file music {src, gain}
  let layer = null;          // a quiet second track played WITH a level's music: music_<name>_layer (e.g. the snake charmer's tune under the viper boss song). {src, gain, vol} or {el, vol}
  // player-adjustable levels (0..1) from the pause / sound menu; remembered in the browser
  const vols = { master: 1, music: 1, sfx: 1 };
  try { const sv = JSON.parse(g.localStorage.getItem('fr_vol') || 'null'); if (sv) ['master', 'music', 'sfx'].forEach((k) => { if (typeof sv[k] === 'number') vols[k] = Math.max(0, Math.min(1, sv[k])); }); } catch (e) { /* no storage */ }
  let duckF = 1, duckTok = 0;                                  // the music is turned down (ducked) while a power-up jingle plays
  const musicBase = () => (cfg().musicVolume == null ? 0.55 : cfg().musicVolume) * vols.music * duckF;
  const sfxBase = () => (cfg().sfxVolume == null ? 0.8 : cfg().sfxVolume) * vols.sfx;
  let wantedOnce = false;    // the wanted song plays a single time (credits)
  let wantedMusic = null;    // 'level' | 'title' | null  (what should be playing once audio is ready)

  const cfg = () => FR.CONFIG || {};

  function pulseWave(duty) {
    if (waves[duty]) return waves[duty];
    const N = 48, real = new Float32Array(N), imag = new Float32Array(N);
    for (let n = 1; n < N; n++) {
      real[n] = Math.sin(2 * Math.PI * n * duty) / (n * Math.PI);
      imag[n] = (1 - Math.cos(2 * Math.PI * n * duty)) / (n * Math.PI);
    }
    waves[duty] = ctx.createPeriodicWave(real, imag);
    return waves[duty];
  }

  function tone(dest, o) {
    const t = o.t, dur = o.dur;
    const osc = ctx.createOscillator();
    if (o.duty) osc.setPeriodicWave(pulseWave(o.duty)); else osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.slide || dur));
    const gain = ctx.createGain();
    const vol = o.vol == null ? 0.2 : o.vol;
    const a = o.a == null ? 0.004 : o.a;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(vol, t + a);
    const rel = Math.max(t + a + 0.002, t + dur * (o.hold == null ? 0.55 : o.hold));
    gain.gain.setValueAtTime(vol, rel);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node = osc;
    if (o.lp) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.Q.value = o.q || 1;
      f.frequency.setValueAtTime(o.lp, t);
      if (o.lp2) f.frequency.exponentialRampToValueAtTime(o.lp2, t + (o.lpTime || 0.1));
      osc.connect(f); node = f;
    }
    node.connect(gain); gain.connect(dest);
    if (o.vib) {
      const lfo = ctx.createOscillator(), lg = ctx.createGain();
      lfo.frequency.value = 5.5; lg.gain.value = o.vib;
      lfo.connect(lg); lg.connect(osc.frequency);
      lfo.start(t); lfo.stop(t + dur + 0.05);
    }
    osc.start(t); osc.stop(t + dur + 0.05);
  }

  function noise(dest, o) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = o.type || 'highpass'; f.Q.value = o.q || 0.7;
    f.frequency.setValueAtTime(o.f || 6000, o.t);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, o.t + o.dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(o.vol == null ? 0.2 : o.vol, o.t);
    gain.gain.exponentialRampToValueAtTime(0.0001, o.t + o.dur);
    src.connect(f); f.connect(gain); gain.connect(dest);
    src.start(o.t, Math.random() * 1.5, o.dur + 0.05);
  }

  // -------------------------------------------------------------- drum voices
  const drum = {
    kick(d, t, v) {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(165, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
      gain.gain.setValueAtTime(0.9 * v, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      osc.connect(gain); gain.connect(d); osc.start(t); osc.stop(t + 0.22);
    },
    snare(d, t, v) {
      noise(d, { t, dur: 0.14, vol: 0.42 * v, type: 'bandpass', f: 1900, q: 0.6 });
      tone(d, { t, dur: 0.09, f: 200, f2: 120, type: 'triangle', vol: 0.28 * v, hold: 0.1 });
    },
    hat(d, t, v, open) { noise(d, { t, dur: open ? 0.16 : 0.04, vol: 0.2 * v, type: 'highpass', f: 7000 }); }
  };

  // --------------------------------------------------------------- sequencer
  function scheduleStep(bar, step, t, stepDur) {
    const L = seq.layers, b = SONG.arrangement[bar];
    if (L.bass) {
      const n = BASS[b.bass][step];
      if (n) tone(musicBus1(), { t, dur: stepDur * 1.7, f: mtof(n.midi), duty: 0.5, vol: 0.2, hold: 0.3, lp: 1900, lp2: 260, lpTime: 0.13, q: 4 });
    }
    if (L.stab && SONG.stab[b.stab][step] === 'x') {
      SONG.chords[b.chord].forEach((m, i) => tone(musicBus1(), { t: t + i * 0.004, dur: stepDur * 1.1, f: mtof(m), duty: 0.25, vol: 0.11, hold: 0.25, lp: 3200 }));
    }
    if (L.lead) {
      const n = LEAD[b.lead][step];
      if (n) tone(musicBus1(), { t, dur: stepDur * (n.long ? 5 : 1.8), f: mtof(n.midi), duty: 0.25, vol: 0.13, hold: 0.7, lp: 3600, vib: 3 });
    }
    if (L.drums) {
      const bus = musicBus1();
      const k = SONG.kick[b.kick][step], s = SONG.snare[b.snare][step], h = SONG.hat[step];
      if (k === 'x') drum.kick(bus, t, 1);
      if (s === 'x') drum.snare(bus, t, 1); else if (s === 'g') drum.snare(bus, t, 0.28);
      if (h === 'X') drum.hat(bus, t, 1.25); else if (h === 'x') drum.hat(bus, t, 0.65); else if (h === 'o') drum.hat(bus, t, 1, true);
    }
  }
  const musicBus1 = () => seq.gain;

  function scheduleUntil(limit) {
    const stepDur = 60 / SONG.bpm / 4;
    while (seq.next < limit) {
      const swing = seq.step % 2 ? SONG.swing * stepDur : 0;
      scheduleStep(seq.bar, seq.step, seq.next + swing, stepDur);
      seq.step++;
      if (seq.step >= 16) { seq.step = 0; seq.bar = (seq.bar + 1) % SONG.arrangement.length; }
      seq.next += stepDur;
    }
  }
  function schedulerTick() { if (seq) scheduleUntil(ctx.currentTime + 0.14); }

  function startSynth(layers, vol) {
    const gain = ctx.createGain();
    gain.gain.value = vol;
    gain.connect(musicBus);
    seq = { layers, gain, step: 0, bar: 0, next: ctx.currentTime + 0.06, timer: null };
    seq.timer = setInterval(schedulerTick, 25);
    schedulerTick();
  }

  const layerVol = (name) => { const v = (cfg().layerGain || {})[name]; return v == null ? 0.3 : v; };       // how loud the layer is next to the music (CONFIG.layerGain)
  function syncLayer() { if (layer && layer.el) layer.el.volume = Math.max(0, Math.min(1, musicBase() * vols.master * layer.vol)); }
  function stopLayerNow() {
    if (!layer) return;
    const l = layer; layer = null;
    if (l.el) { try { l.el.pause(); } catch (e) { /* ignore */ } }
    else { try { l.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05); l.src.stop(ctx.currentTime + 0.3); } catch (e) { /* ignore */ } }
  }
  function startLayer(name) {
    stopLayerNow();
    if (!ctx || cfg().music === false) return;
    const key = 'music_' + name + '_layer', vol = layerVol(name), med = media[key], buf = buffers[key];
    if (med && med.ok) {                                  // file:// mode: its own audio element
      const el = med.el; el.loop = true; el.muted = muted; layer = { el, vol }; syncLayer();
      try { el.currentTime = 0; } catch (e) { /* not seekable yet */ }
      const p = el.play(); if (p && p.catch) p.catch(() => {});
      return;
    }
    if (buf) {
      const b = loopBounds(buf), src = ctx.createBufferSource(), gain = ctx.createGain();
      src.buffer = buf; src.loop = true; src.loopStart = b.start; src.loopEnd = b.end; gain.gain.value = vol;
      src.connect(gain); gain.connect(musicBus); src.start(0, b.start);
      layer = { src, gain, vol };
    }
  }
  function stopMusicNow() {
    stopLayerNow();
    wantedMusic = null;
    if (seq) {
      clearInterval(seq.timer);
      const gn = seq.gain;
      try { gn.gain.cancelScheduledValues(ctx.currentTime); gn.gain.setTargetAtTime(0, ctx.currentTime, 0.03); } catch (e) { /* ignore */ }
      setTimeout(() => { try { gn.disconnect(); } catch (e) { /* ignore */ } }, 400);
      seq = null;
    }
    if (override) {
      const o = override; override = null;
      if (o.el) { try { o.el.pause(); } catch (e) { /* ignore */ } }
      else { try { o.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03); o.src.stop(ctx.currentTime + 0.2); } catch (e) { /* ignore */ } }
    }
  }

  // --------------------------------------------------------------------- SFX
  const SFX = {
    jump(t, d) { tone(d, { t, dur: 0.16, f: 300, f2: 640, slide: 0.12, duty: 0.25, vol: 0.17, hold: 0.4 }); },
    coin(t, d) {
      tone(d, { t, dur: 0.07, f: 988, duty: 0.5, vol: 0.15, hold: 0.9 });
      tone(d, { t: t + 0.07, dur: 0.26, f: 1319, duty: 0.5, vol: 0.15, hold: 0.3 });
    },
    zap(t, d) {           // quiet electric crackle (the train level's wires)
      noise(d, { t, dur: 0.09, vol: 0.13, type: 'bandpass', f: 3400, q: 1.3 });
      noise(d, { t: t + 0.05, dur: 0.05, vol: 0.09, type: 'highpass', f: 6000 });
      tone(d, { t, dur: 0.07, f: 1900, f2: 320, slide: 0.06, type: 'sawtooth', vol: 0.05, hold: 0.3, lp: 3200 });
    },
    stomp(t, d) {
      tone(d, { t, dur: 0.14, f: 260, f2: 70, type: 'square', vol: 0.22, hold: 0.2 });
      noise(d, { t, dur: 0.08, vol: 0.2, type: 'lowpass', f: 2500 });
    },
    hurt(t, d) {
      tone(d, { t, dur: 0.6, f: 560, f2: 80, slide: 0.55, duty: 0.5, vol: 0.2, hold: 0.5 });
      tone(d, { t: t + 0.05, dur: 0.5, f: 280, f2: 55, slide: 0.45, type: 'sawtooth', vol: 0.1, hold: 0.5, lp: 900 });
    },
    power(t, d) {
      [659, 784, 988, 1319, 1568, 1976].forEach((f, i) => tone(d, { t: t + i * 0.055, dur: 0.16, f, duty: 0.25, vol: 0.13, hold: 0.5 }));
      tone(d, { t: t + 0.33, dur: 0.5, f: 2637, f2: 3136, slide: 0.4, duty: 0.5, vol: 0.06, hold: 0.8 });
    },
    checkpoint(t, d) { [523, 659, 784, 1047].forEach((f, i) => tone(d, { t: t + i * 0.08, dur: 0.14, f, duty: 0.25, vol: 0.14 })); },
    win(t, d) {
      const seqN = [[523, 0], [659, 0.12], [784, 0.24], [1047, 0.36], [784, 0.52], [1047, 0.64], [1319, 0.8]];
      seqN.forEach(([f, o], i) => tone(d, { t: t + o, dur: i === 6 ? 0.7 : 0.14, f, duty: 0.25, vol: 0.15, hold: i === 6 ? 0.8 : 0.5 }));
      [262, 330, 392, 523].forEach((f, i) => tone(d, { t: t + 0.8 + i * 0.005, dur: 0.7, f, duty: 0.5, vol: 0.06, hold: 0.8 }));
    },
    gameover(t, d) { [392, 330, 262, 196].forEach((f, i) => tone(d, { t: t + i * 0.3, dur: i === 3 ? 0.9 : 0.28, f, type: 'triangle', vol: 0.28, hold: 0.8 })); },
    crack(t, d) {           // a sharp crack in the glass/stone
      noise(d, { t, dur: 0.1, vol: 0.34, type: 'highpass', f: 2800, f2: 900 });
      tone(d, { t, dur: 0.1, f: 190, f2: 60, slide: 0.09, type: 'sawtooth', vol: 0.12, hold: 0.5, lp: 900 });
      noise(d, { t: t + 0.055, dur: 0.05, vol: 0.2, type: 'highpass', f: 4200, f2: 2000 });
    },
    bigcrack(t, d) {        // the whole panel splitting: a boom, a long tearing crack and falling chips
      noise(d, { t, dur: 0.55, vol: 0.44, type: 'lowpass', f: 1500, f2: 110 });
      noise(d, { t, dur: 0.22, vol: 0.34, type: 'highpass', f: 3200, f2: 700 });
      tone(d, { t, dur: 0.55, f: 120, f2: 34, slide: 0.5, type: 'sine', vol: 0.26, hold: 0.8 });
      [0.07, 0.12, 0.19, 0.27].forEach((o, k) => noise(d, { t: t + o, dur: 0.05, vol: 0.2 - k * 0.03, type: 'highpass', f: 4500 - k * 600, f2: 2200 }));
    },
    bearfall(t, d) {        // the polar bear falling into the crevasse: a long falling whistle, a wobbling roar, and a far-away thud
      tone(d, { t, dur: 1.5, f: 1250, f2: 110, slide: 1.4, type: 'sine', vol: 0.2, hold: 0.85, vib: 7 });
      tone(d, { t, dur: 1.3, f: 420, f2: 60, slide: 1.2, type: 'sawtooth', vol: 0.07, hold: 0.8, lp: 700 });
      noise(d, { t: t + 1.45, dur: 0.5, vol: 0.34, type: 'lowpass', f: 400, f2: 70 });
      tone(d, { t: t + 1.45, dur: 0.45, f: 70, f2: 32, slide: 0.4, type: 'sine', vol: 0.3, hold: 0.7 });
    },
    tirewind(t, d) {         // the launcher winds up: three quick ratchet clicks climbing in pitch
      [0, 0.07, 0.14].forEach((o, k) => { noise(d, { t: t + o, dur: 0.035, vol: 0.16, type: 'bandpass', f: 1500 + k * 500, q: 2.2 }); tone(d, { t: t + o, dur: 0.045, f: 140 + k * 45, f2: 90 + k * 40, slide: 0.04, type: 'square', vol: 0.06, hold: 0.3 }); });
    },
    tirelaunch(t, d) {       // a compressed-air "FWUMP" and a rubber thud
      noise(d, { t, dur: 0.2, vol: 0.3, type: 'lowpass', f: 2200, f2: 260 });
      tone(d, { t, dur: 0.16, f: 190, f2: 55, slide: 0.14, type: 'sine', vol: 0.3, hold: 0.7 });
      noise(d, { t: t + 0.02, dur: 0.07, vol: 0.12, type: 'highpass', f: 3200, f2: 1200 });
    },
    spit(t, d) {             // the viper spits: a wet hiss and a spluttering "ptoo"
      noise(d, { t, dur: 0.22, vol: 0.2, type: 'bandpass', f: 2600, f2: 900, q: 1.2 });
      tone(d, { t: t + 0.02, dur: 0.14, f: 520, f2: 140, slide: 0.12, type: 'sine', vol: 0.2, hold: 0.5 });
      [0.1, 0.16].forEach((o) => noise(d, { t: t + o, dur: 0.03, vol: 0.1, type: 'bandpass', f: 1400, q: 3 }));
    },
    venomsplat(t, d) {       // a gloopy splat on the floor
      tone(d, { t, dur: 0.15, f: 220, f2: 70, slide: 0.12, type: 'sine', vol: 0.22, hold: 0.4 });
      noise(d, { t, dur: 0.1, vol: 0.16, type: 'bandpass', f: 800, f2: 400, q: 1.5 });
    },
    dirtburst(t, d) {        // the viper bursts out of the ground: dirt thump and a rush of gravel
      tone(d, { t, dur: 0.22, f: 110, f2: 42, slide: 0.18, type: 'sine', vol: 0.34, hold: 0.7 });
      noise(d, { t, dur: 0.3, vol: 0.24, type: 'lowpass', f: 2400, f2: 300 });
      noise(d, { t: t + 0.03, dur: 0.12, vol: 0.1, type: 'highpass', f: 3500 });
    },
    toss(t, d) {             // a thrower lobs a poop: a quick whoosh
      noise(d, { t, dur: 0.18, vol: 0.14, type: 'bandpass', f: 500, f2: 1800, q: 0.9 });
      tone(d, { t, dur: 0.1, f: 180, f2: 320, slide: 0.1, type: 'sine', vol: 0.1, hold: 0.5 });
    },
    gas(t, d) {              // a vent puffs poison gas: a short hissing "pffft"
      noise(d, { t, dur: 0.45, vol: 0.2, type: 'bandpass', f: 1800, f2: 600, q: 0.7 });
      tone(d, { t, dur: 0.2, f: 90, f2: 60, slide: 0.2, type: 'sine', vol: 0.16, hold: 0.6 });
    },
    rumblelow(t, d) {        // the little tremor before he comes up
      tone(d, { t, dur: 0.2, f: 58, f2: 46, slide: 0.2, type: 'sine', vol: 0.22, hold: 0.8 });
      noise(d, { t, dur: 0.16, vol: 0.09, type: 'lowpass', f: 380 });
    },
    tirebounce(t, d) {       // a dull rubbery "bonk"
      tone(d, { t, dur: 0.12, f: 170, f2: 62, slide: 0.1, type: 'sine', vol: 0.2, hold: 0.5 });
      noise(d, { t, dur: 0.05, vol: 0.1, type: 'lowpass', f: 700 });
    },
    machinefire(t, d) {      // the machine bursts into flames: a whoosh and crackling
      noise(d, { t, dur: 0.5, vol: 0.2, type: 'bandpass', f: 500, f2: 1800, q: 0.8 });
      [0.05, 0.14, 0.2, 0.31, 0.38, 0.52, 0.6].forEach((o, k) => noise(d, { t: t + o, dur: 0.03, vol: 0.14 - (k % 3) * 0.02, type: 'highpass', f: 4200 - k * 250 }));
    },
    machineboom(t, d) {      // it breaks down for good: an explosion and falling bits of metal
      noise(d, { t, dur: 0.9, vol: 0.5, type: 'lowpass', f: 2400, f2: 70 });
      tone(d, { t, dur: 0.75, f: 110, f2: 28, slide: 0.7, type: 'sine', vol: 0.38, hold: 0.8 });
      noise(d, { t, dur: 0.16, vol: 0.3, type: 'highpass', f: 3500, f2: 800 });
      [0.28, 0.42, 0.6].forEach((o, k) => tone(d, { t: t + o, dur: 0.14, f: 620 - k * 120, f2: 240, slide: 0.12, type: 'triangle', vol: 0.12, hold: 0.4 }));
    },
    crumble(t, d) { noise(d, { t, dur: 0.28, vol: 0.28, type: 'lowpass', f: 900, f2: 200 }); },
    hiss(t, d) { noise(d, { t, dur: 0.7, vol: 0.2, type: 'highpass', f: 2500, f2: 5000 }); },
    honk(t, d) { tone(d, { t, dur: 0.32, f: 330, f2: 190, slide: 0.7, duty: 0.5, vol: 0.22 }); tone(d, { t: t + 0.04, dur: 0.28, f: 250, f2: 150, slide: 0.7, duty: 0.25, vol: 0.14 }); },
    laser(t, d) {           // a red laser shot
      tone(d, { t, dur: 0.22, f: 1500, f2: 260, slide: 0.2, type: 'sawtooth', vol: 0.11, hold: 0.4, lp: 3600 });
      tone(d, { t, dur: 0.12, f: 3000, f2: 900, slide: 0.1, duty: 0.25, vol: 0.06, hold: 0.5 });
    },
    charge(t, d) {          // the eye powers up
      tone(d, { t, dur: 0.7, f: 160, f2: 1500, slide: 0.65, type: 'sawtooth', vol: 0.08, hold: 0.9, lp: 2600 });
    },
    clack(t, d) {           // a puck on a stick / boards
      noise(d, { t, dur: 0.05, vol: 0.28, type: 'bandpass', f: 1800, q: 2 });
      tone(d, { t, dur: 0.06, f: 420, f2: 160, slide: 0.05, type: 'square', vol: 0.14, hold: 0.3 });
    },
    clank(t, d) {           // armour: a metal ping
      tone(d, { t, dur: 0.22, f: 1250, f2: 900, slide: 0.2, type: 'square', vol: 0.12, hold: 0.4 });
      tone(d, { t, dur: 0.2, f: 1870, f2: 1500, slide: 0.2, duty: 0.25, vol: 0.07, hold: 0.4 });
      noise(d, { t, dur: 0.04, vol: 0.2, type: 'highpass', f: 3000 });
    },
    squeal(t, d) {          // the Rat King: two angry chirps
      tone(d, { t, dur: 0.11, f: 1500, f2: 2500, slide: 0.9, duty: 0.25, vol: 0.15 });
      tone(d, { t: t + 0.13, dur: 0.16, f: 2700, f2: 1300, slide: 0.9, duty: 0.25, vol: 0.15 });
    },
    rumble(t, d) {          // the flood warning: pipes shaking
      noise(d, { t, dur: 1.4, vol: 0.3, type: 'lowpass', f: 380, f2: 140 });
      tone(d, { t, dur: 1.3, f: 60, f2: 42, slide: 0.9, type: 'sawtooth', vol: 0.12, hold: 0.9, lp: 220 });
    },
    bounce(t, d) { tone(d, { t, dur: 0.1, f: 220, f2: 440, duty: 0.5, vol: 0.14 }); },
    select(t, d) { tone(d, { t, dur: 0.06, f: 880, duty: 0.5, vol: 0.13 }); tone(d, { t: t + 0.06, dur: 0.08, f: 1175, duty: 0.5, vol: 0.13 }); },
    tick(t, d) { tone(d, { t, dur: 0.035, f: 1500, duty: 0.5, vol: 0.09, hold: 0.9 }); },
    pole(t, d) { tone(d, { t, dur: 0.9, f: 1200, f2: 300, slide: 0.85, duty: 0.25, vol: 0.13, hold: 0.9 }); }
  };

  // ---------------------------------------------------------------- public API
  let loopRef = null;                                      // the looping sfx that is playing (see loopSfx)
  const Audio = {
    // Call from inside a user gesture (key press, click, tap).
    unlock() {
      if (unlocked) { if (ctx && ctx.state === 'suspended' && !heldSuspended) ctx.resume(); return; }
      const AC = g.AudioContext || g.webkitAudioContext;
      if (!AC) return;
      try { ctx = new AC(); } catch (e) { return; }
      unlocked = true;
      master = ctx.createGain();
      master.gain.value = muted ? 0 : vols.master;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.15;
      master.connect(comp); comp.connect(ctx.destination);
      musicBus = ctx.createGain(); musicBus.gain.value = musicBase(); musicBus.connect(master);
      sfxBus = ctx.createGain(); sfxBus.gain.value = sfxBase(); sfxBus.connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      if (ctx.state === 'suspended') ctx.resume();
      Audio.loadOverrides();
      if (wantedMusic) Audio.playMusic(wantedMusic, wantedOnce);
    },

    // Try to fetch the optional audio files from the manifest. Missing files are fine.
    loadOverrides() {
      if (loadStarted || !ctx) return;
      loadStarted = true;
      const files = (FR.ASSET_MANIFEST && FR.ASSET_MANIFEST.audio) || {};
      const base = (FR.ASSET_MANIFEST && FR.ASSET_MANIFEST.basePath) || 'assets/';
      const byUrl = {};                                    // decode each file once, even if two names point at it
      Object.keys(files).forEach((key) => {
        const url = base + files[key];
        const isMusic = key.indexOf('music_') === 0;
        if (isMusic) loading[key] = true;

        // Opened by double-clicking index.html (file://): browsers forbid reading the file, but a plain
        // HTML audio player is allowed. Slightly less polished (tiny gap when looping), but it works.
        if (fileMode) {
          const el = new g.Audio();
          el.preload = 'auto';
          const done = (ok) => {
            if (media[key]) return;
            media[key] = { el, ok };
            loading[key] = false;
            if (isMusic && wantedMusic && key === 'music_' + wantedMusic) Audio.playMusic(wantedMusic, wantedOnce);
            else if (isMusic && wantedMusic && key === 'music_' + wantedMusic + '_layer' && ok && override) startLayer(wantedMusic);
          };
          el.addEventListener('canplaythrough', () => done(true), { once: true });
          el.addEventListener('error', () => done(false), { once: true });
          setTimeout(() => done(el.readyState >= 2), 5000);   // never wait forever for a browser that stays quiet
          el.src = url;
          return;
        }

        if (typeof fetch !== 'function') { loading[key] = false; return; }
        if (!byUrl[url]) {
          byUrl[url] = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)).then((ab) => {
            if (!ab) return null;
            return new Promise((res) => { ctx.decodeAudioData(ab, res, () => res(null)); });
          }).catch(() => null);                            // optional file: missing / unreadable is fine
        }
        byUrl[url].then((buf) => {
          if (buf) buffers[key] = buf;
          loading[key] = false;
          // the song we are waiting for is now ready (or turned out not to exist -> built-in tune)
          if (key.indexOf('music_') === 0 && wantedMusic && key === 'music_' + wantedMusic) Audio.playMusic(wantedMusic, wantedOnce);
          else if (buf && wantedMusic && key === 'music_' + wantedMusic + '_layer' && override) startLayer(wantedMusic);
        });
      });
    },

    // name: 'level' (full band) or 'title' (bass + drums + stabs)
    playMusic(name, once) {                             // once = play it a single time (no loop): used by the credits song
      wantedMusic = name; wantedOnce = !!once;
      if (!ctx || cfg().music === false) return;
      const keepWanted = wantedMusic;
      stopMusicNow();
      wantedMusic = keepWanted;
      // a level's own track (e.g. 'city'); if that file is missing, use the normal level track instead
      let key = 'music_' + name;
      const have = (k) => buffers[k] || loading[k] || (media[k] && media[k].ok);
      if (name !== 'title' && name !== 'level' && !have(key)) key = 'music_level';
      const buf = buffers[key];
      // the real track is still loading: wait in silence rather than flashing the built-in tune first
      if (!buf && loading[key]) return;
      const synthLayers = name === 'title' ? { bass: 1, stab: 1, drums: 1, lead: 0 } : { bass: 1, stab: 1, drums: 1, lead: 1 };
      const med = media[key];
      if (med && med.ok) {                                  // file:// mode: plain audio element
        const el = med.el;
        el.loop = !once; el.muted = muted; el.volume = Math.max(0, Math.min(1, musicBase() * vols.master));
        try { el.currentTime = 0; } catch (e) { /* not seekable yet */ }
        override = { el, start: 0, end: el.duration || null };
        startLayer(name);
        const p = el.play();
        if (p && p.catch) p.catch(() => {                   // the browser refused to start it: use the built-in tune
          if (override && override.el === el) { override = null; startSynth(synthLayers, name === 'title' ? 0.8 : 1); }
        });
        return;
      }
      if (buf) {
        const b = loopBounds(buf);
        const src = ctx.createBufferSource(), gain = ctx.createGain();
        src.buffer = buf; src.loop = !once; src.loopStart = b.start; src.loopEnd = b.end; gain.gain.value = 1;
        src.connect(gain); gain.connect(musicBus); src.start(0, b.start);
        override = { src, gain, start: b.start, end: b.end };
        startLayer(name);
        return;
      }
      startSynth(synthLayers, name === 'title' ? 0.8 : 1);
    },

    stopMusic() { if (ctx) stopMusicNow(); wantedMusic = null; },

    sfx(name) {
      if (!ctx) return;
      const buf = buffers['sfx_' + name];
      if (buf) {
        const src = ctx.createBufferSource(); src.buffer = buf;
        const gn = (cfg().sfxGain || {})[name];                          // per-sound volume trim (CONFIG.sfxGain), 1 = unchanged
        if (gn && gn !== 1) { const gx = ctx.createGain(); gx.gain.value = gn; src.connect(gx); gx.connect(sfxBus); } else src.connect(sfxBus);
        src.start();
        return;
      }
      const med = media['sfx_' + name];
      if (med && med.ok) {                                  // file:// mode
        const a = med.el.cloneNode(true);
        a.muted = muted; a.volume = Math.max(0, Math.min(1, sfxBase() * vols.master * ((cfg().sfxGain || {})[name] || 1)));
        const p = a.play(); if (p && p.catch) p.catch(() => {});
        return;
      }
      if (SFX[name]) SFX[name](ctx.currentTime + 0.005, sfxBus);
      else if (/\d$/.test(name)) this.sfx(name.replace(/\d+$/, ''));          // honk2 / honk3 missing -> plain honk
    },

    // a sound that repeats until stopLoop() (the Rat King's theme through the whole second fight)
    loopSfx(name) {
      if (!ctx) return; this.stopLoop();
      const gn = (cfg().sfxGain || {})[name] || 1, buf = buffers['sfx_' + name];
      if (buf) { const src = ctx.createBufferSource(), gx = ctx.createGain(); src.buffer = buf; src.loop = true; gx.gain.value = gn; src.connect(gx); gx.connect(sfxBus); src.start(); loopRef = { src, gn }; return; }
      const med = media['sfx_' + name];
      if (med && med.ok) { const a = med.el.cloneNode(true); a.loop = true; a.muted = muted; a.volume = Math.max(0, Math.min(1, sfxBase() * vols.master * gn)); const p = a.play(); if (p && p.catch) p.catch(() => {}); loopRef = { el: a, gn }; }
    },
    stopLoop() { if (!loopRef) return; try { if (loopRef.src) loopRef.src.stop(); if (loopRef.el) loopRef.el.pause(); } catch (e) { /* already stopped */ } loopRef = null; },
    isLooping() { return !!loopRef; },

    setMuted(m) {
      muted = !!m;
      if (loopRef && loopRef.el) loopRef.el.muted = muted;
      if (master) master.gain.setTargetAtTime(muted ? 0 : vols.master, ctx.currentTime, 0.02);
      if (override && override.el) override.el.muted = muted;
      if (layer && layer.el) layer.el.muted = muted;
    },
    // turn the music down to `level` (0-1) for `sec` seconds, then bring it back smoothly (used by the visa theme)
    duck(level, sec) {
      const tok = ++duckTok; duckF = level;
      const apply = (tc) => { if (ctx && musicBus) musicBus.gain.setTargetAtTime(musicBase(), ctx.currentTime, tc); if (override && override.el) override.el.volume = Math.max(0, Math.min(1, musicBase() * vols.master)); syncLayer(); };
      apply(0.06);
      setTimeout(() => { if (tok !== duckTok) return; duckF = 1; apply(0.5); }, Math.max(0, sec) * 1000);
    },
    getVolume(k) { return vols[k]; },
    setVolume(k, v) {
      if (!(k in vols)) return;
      vols[k] = Math.max(0, Math.min(1, v));
      try { g.localStorage.setItem('fr_vol', JSON.stringify(vols)); } catch (e) { /* no storage */ }
      if (ctx) {
        const t = ctx.currentTime;
        if (master && !muted) master.gain.setTargetAtTime(vols.master, t, 0.02);
        if (musicBus) musicBus.gain.setTargetAtTime(musicBase(), t, 0.02);
        if (sfxBus) sfxBus.gain.setTargetAtTime(sfxBase(), t, 0.02);
      }
      if (override && override.el) override.el.volume = Math.max(0, Math.min(1, musicBase() * vols.master));
      if (loopRef && loopRef.el) loopRef.el.volume = Math.max(0, Math.min(1, sfxBase() * vols.master * loopRef.gn));
      syncLayer();
    },
    toggleMute() { Audio.setMuted(!muted); return muted; },
    isMuted() { return muted; },
    ready() { return unlocked && !!ctx && ctx.state === 'running'; },        // false until the browser lets sound start (needs a click / key press)
    // what is playing right now (for tests / debugging)
    info() {
      return { layer: layer ? (layer.el ? 'file' : 'buffer') : null, playing: seq ? 'synth' : override ? 'file' : 'none', mode: fileMode ? 'audio-element (file://)' : 'web-audio', paused: override && override.el ? override.el.paused : null, time: override && override.el ? +override.el.currentTime.toFixed(2) : null, wanted: wantedMusic, loopStart: override ? override.start : null, loopEnd: override ? override.end : null, state: ctx ? ctx.state : 'locked' };
    },

    suspend() {
      heldSuspended = true;
      if (ctx && ctx.state === 'running') ctx.suspend();
      if (override && override.el) { try { override.el.pause(); } catch (e) { /* ignore */ } }
      if (layer && layer.el) { try { layer.el.pause(); } catch (e) { /* ignore */ } }
    },
    resume() {
      heldSuspended = false;
      if (ctx && ctx.state === 'suspended') ctx.resume();
      if (override && override.el) { const p = override.el.play(); if (p && p.catch) p.catch(() => {}); }
      if (layer && layer.el) { const p = layer.el.play(); if (p && p.catch) p.catch(() => {}); }
    },

    // Bounce the built-in song to an AudioBuffer without playing it (used by the
    // tests, and handy if you ever want to export it as a .wav).
    async renderOffline(seconds, layers) {
      const OAC = g.OfflineAudioContext || g.webkitOfflineAudioContext;
      if (!OAC) return null;
      const sr = 44100, oc = new OAC(2, Math.ceil(sr * seconds), sr);
      const saved = { ctx, musicBus, noiseBuf, seq, waves: Object.assign({}, waves) };
      Object.keys(waves).forEach((k) => { delete waves[k]; });
      try {
        ctx = oc;
        const comp = oc.createDynamicsCompressor();
        comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.15;
        comp.connect(oc.destination);
        musicBus = oc.createGain(); musicBus.gain.value = cfg().musicVolume == null ? 0.55 : cfg().musicVolume; musicBus.connect(comp);
        noiseBuf = oc.createBuffer(1, sr * 2, sr);
        const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const gain = oc.createGain(); gain.connect(musicBus);
        seq = { layers: layers || { bass: 1, stab: 1, drums: 1, lead: 1 }, gain, step: 0, bar: 0, next: 0.05 };
        scheduleUntil(seconds - 0.05);
        return await oc.startRendering();
      } finally {
        ctx = saved.ctx; musicBus = saved.musicBus; noiseBuf = saved.noiseBuf; seq = saved.seq;
        Object.keys(waves).forEach((k) => { delete waves[k]; });
        Object.assign(waves, saved.waves);
      }
    },
    SONG
  };

  FR.Audio = Audio;
})(typeof window !== 'undefined' ? window : globalThis);
