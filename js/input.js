/*
 * input.js - keyboard + on-screen touch buttons, turned into simple actions:
 *   left, right, jump, start, pause, mute, full
 * FR.Input.held[action]  -> is it down right now
 * FR.Input.take(action)  -> true once per fresh press (then false until pressed again)
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  // keys the player can rebind (left / right / jump / fire); each action has a list of keys
  const DEFAULTS = {
    left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'],
    jump: ['ArrowUp', 'KeyW', 'Space', 'KeyZ', 'KeyX', 'KeyK'],
    fire: ['ShiftLeft', 'ShiftRight', 'KeyJ', 'KeyC', 'KeyV'],
    crouch: ['ArrowDown', 'KeyS']
  };
  // keys that always do the same thing (menus, pause, mute...). Arrows also always work for menu navigation.
  const FIXED = {
    Enter: ['start'], NumpadEnter: ['start'], KeyP: ['pause'], Escape: ['pause'],
    KeyM: ['mute'], KeyF: ['full'], KeyL: ['levels'], KeyB: ['collect'],
    ArrowUp: ['up'], ArrowDown: ['down'], ArrowLeft: ['mleft'], ArrowRight: ['mright']
  };
  for (let i = 1; i <= 9; i++) { FIXED['Digit' + i] = ['d' + i]; FIXED['Numpad' + i] = ['d' + i]; }
  const RESERVED = { Escape: 1, Enter: 1, NumpadEnter: 1, KeyP: 1, KeyM: 1, KeyF: 1, KeyL: 1, KeyB: 1 };
  for (let i = 1; i <= 9; i++) { RESERVED['Digit' + i] = 1; RESERVED['Numpad' + i] = 1; }
  const copy = (o) => { const r = {}; Object.keys(o).forEach((k) => { r[k] = o[k].slice(); }); return r; };
  let bindings = copy(DEFAULTS);
  try {
    const sv = JSON.parse(g.localStorage.getItem('fr_keys') || 'null');
    if (sv) Object.keys(DEFAULTS).forEach((k) => { if (Array.isArray(sv[k]) && sv[k].length && sv[k].every((c) => typeof c === 'string' && !RESERVED[c])) bindings[k] = sv[k]; });
  } catch (e) { /* no storage */ }
  let KEYS = {};
  function rebuild() {
    KEYS = {};
    const add = (c, a) => { (KEYS[c] = KEYS[c] || []).push(a); };
    Object.keys(FIXED).forEach((c) => FIXED[c].forEach((a) => add(c, a)));
    Object.keys(bindings).forEach((a) => bindings[a].forEach((c) => add(c, a)));
  }
  rebuild();
  const save = () => { try { g.localStorage.setItem('fr_keys', JSON.stringify(bindings)); } catch (e) { /* no storage */ } };
  const BLOCK = { ArrowLeft: 1, ArrowRight: 1, ArrowUp: 1, ArrowDown: 1, Space: 1 };
  const NAMES = { ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', ArrowUp: 'UP', ArrowDown: 'DOWN', Space: 'SPACE', ShiftLeft: 'L-SHIFT', ShiftRight: 'R-SHIFT',
    ControlLeft: 'L-CTRL', ControlRight: 'R-CTRL', AltLeft: 'L-ALT', AltRight: 'R-ALT', Tab: 'TAB', Backspace: 'BKSP', Enter: 'ENTER', Escape: 'ESC',
    Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`' };
  const keyName = (c) => NAMES[c] || c.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'NUM ').toUpperCase();
  let capture = null;        // when set, the next key press goes here instead of the game (used by the remap menu)

  const held = {};
  let pressed = {};

  function press(a) { if (!held[a]) pressed[a] = true; held[a] = true; }
  function release(a) { held[a] = false; }

  const typing = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);

  g.addEventListener('keydown', (e) => {
    if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (capture) { e.preventDefault(); if (!e.repeat) { const f = capture; f(e.code); } return; }
    if (FR.Audio) FR.Audio.unlock();                                  // ANY key starts the sound (browsers only allow it after a key press or click)
    const acts = KEYS[e.code];
    if (!acts) return;
    if (BLOCK[e.code]) e.preventDefault();
    if (e.repeat) return;
    acts.forEach(press);
    if (FR.Audio) FR.Audio.unlock();
  });
  g.addEventListener('keyup', (e) => { const acts = KEYS[e.code]; if (acts) acts.forEach(release); });
  g.addEventListener('blur', () => { Object.keys(held).forEach((k) => { held[k] = false; }); });
  // Phones only allow sound to start from the END of a tap, so unlock on these too.
  ['pointerdown', 'mousedown', 'pointerup', 'touchstart', 'touchend', 'click'].forEach((n) => g.addEventListener(n, () => { if (FR.Audio) FR.Audio.unlock(); }, { passive: true }));

  // ---- GAMEPAD (the browser Gamepad API: Xbox / PlayStation / Switch pads and most others with the "standard" layout) ----
  //   left stick or D-pad = move (and move through menus) | A / Cross = jump (and OK in menus) | D-pad up also jumps | stick or D-pad down = crouch / drop through
  //   X / Square, B / Circle, RB, RT = throw poops | Start = pause | Select = level select (on the title screen)
  // (A pad only shows up after you press one of its buttons once; that is a browser rule.)
  let padNow = {}, padOn = true, padInfo = { connected: false };
  try { padOn = g.localStorage.getItem('fr_pad') !== 'off'; } catch (e) { /* no storage */ }
  g.addEventListener('gamepadconnected', (e) => { if (FR.Input && FR.Input.onPadConnect) FR.Input.onPadConnect(e.gamepad); });
  g.addEventListener('gamepaddisconnected', (e) => { if (FR.Input && FR.Input.onPadConnect) FR.Input.onPadConnect(null, e.gamepad); });
  function pollPad() {
    let list = (g.navigator && g.navigator.getGamepads) ? g.navigator.getGamepads() : [];
    padInfo = { connected: false, supported: !!(g.navigator && g.navigator.getGamepads), down: [], axes: [] };
    for (let k = 0; k < list.length; k++) { const gp = list[k]; if (gp && gp.connected) { padInfo.connected = true; padInfo.id = gp.id; padInfo.mapping = gp.mapping; padInfo.down = []; gp.buttons.forEach((bt, i) => { if (bt && (bt.pressed || bt.value > 0.5)) padInfo.down.push(i); }); padInfo.axes = Array.from(gp.axes).slice(0, 4).map((v) => Math.round(v * 10) / 10); break; } }
    if (!padOn) list = [];
    const now = {};
    for (let k = 0; k < list.length; k++) {
      const gp = list[k]; if (!gp || !gp.connected) continue;
      const b = (i) => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      const L = b(14) || ax < -0.4, R = b(15) || ax > 0.4, U = b(12) || ay < -0.6, D = b(13) || ay > 0.6;
      if (L) { now.left = 1; now.mleft = 1; }
      if (R) { now.right = 1; now.mright = 1; }
      if (U) now.up = 1;
      if (D) { now.down = 1; now.crouch = 1; }
      if (b(0) || b(12)) now.jump = 1;
      if (b(0)) now.start = 1;
      if (b(1) || b(2) || b(5) || b(7)) now.fire = 1;
      if (b(9)) now.pause = 1;
      if (b(8)) now.levels = 1;
      if (b(3)) now.collect = 1;
    }
    Object.keys(now).forEach((a) => { if (!padNow[a]) { press(a); if (FR.Audio) FR.Audio.unlock(); } });
    Object.keys(padNow).forEach((a) => { if (!now[a]) release(a); });
    padNow = now;
  }

  FR.Input = {
    held,
    poll: pollPad,
    padInfo: () => padInfo, padEnabled: () => padOn,
    setPad(on) { padOn = !!on; try { g.localStorage.setItem('fr_pad', on ? 'on' : 'off'); } catch (e) { /* no storage */ } },
    press, release,
    bindings: () => bindings, defaults: DEFAULTS, keyName,
    isDefault: (a) => bindings[a].join() === DEFAULTS[a].join(),
    startCapture(fn) { capture = fn; },
    stopCapture() { capture = null; },
    // give 'action' one key; if another action had it, that action takes the key this one gave up
    rebind(action, code) {
      if (RESERVED[code]) return false;
      const old = bindings[action].slice();
      Object.keys(bindings).forEach((k) => { if (k !== action) bindings[k] = bindings[k].filter((c) => c !== code); });
      bindings[action] = [code];
      Object.keys(bindings).forEach((k) => { if (!bindings[k].length) bindings[k] = [old.find((c) => c !== code) || old[0]]; });
      rebuild(); save(); Object.keys(held).forEach((k) => { held[k] = false; }); return true;
    },
    resetBindings() { bindings = copy(DEFAULTS); rebuild(); save(); },
    take(a) { const v = !!pressed[a]; pressed[a] = false; return v; },
    clearPressed() { pressed = {}; },

    // wire a DOM element up as an on-screen button
    bindButton(el, action) {
      if (!el) return;
      const down = (e) => { e.preventDefault(); press(action); if (FR.Audio) FR.Audio.unlock(); el.classList.add('down'); };
      const up = (e) => { e.preventDefault(); release(action); el.classList.remove('down'); };
      el.addEventListener('pointerdown', down);
      ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => el.addEventListener(n, up));
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
