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

  // ---- GAMEPAD (the browser Gamepad API: Xbox / PlayStation / Switch pads and most others) ----
  //   left stick or D-pad = move (and move through menus) | A / Cross = OK in menus | B / Circle = BACK / RESUME in menus (and throws poops while playing)
  //   Start = pause | Select = level select (on the title screen) | the PLAY buttons below can be remapped in OPTIONS > CONTROLLER
  //   Default play layout: A / D-pad up = JUMP | X, RB, RT (and B) = THROW POOPS (hold to keep throwing) | stick or D-pad down = CROUCH | Start = PAUSE
  // The game follows the LAST device you touched: press a pad button or move a stick = controller mode; press a key or move the mouse = keyboard mode (FR.Input.device()).
  // (A pad only shows up after you press one of its buttons once; that is a browser rule. Pads with a non-standard layout: remap the buttons in the CONTROLLER menu.)
  const PAD_DEFAULT = { jump: [0, 12], fire: [2, 5, 7], crouch: [], pause: [9] };
  const PAD_ACTIONS = ['jump', 'fire', 'crouch', 'pause'];
  let padNow = {}, padInfo = { connected: false }, padMode = 'play', padCapture = null, lastDevice = 'kb', padSig = '', prevBtns = {}, justCaptured = false, padHit = false;
  let padCustom = false, padMap = { jump: 0, fire: 2, crouch: null, pause: 9 };        // custom layout: ONE button per action (null = none)
  try {
    padCustom = g.localStorage.getItem('fr_padcustom') === '1';
    const sv = JSON.parse(g.localStorage.getItem('fr_padmap') || 'null');
    if (sv) PAD_ACTIONS.forEach((a) => { if (a in sv && (sv[a] === null || (Number.isInteger(sv[a]) && sv[a] >= 0 && sv[a] < 32))) padMap[a] = sv[a]; });
  } catch (e) { /* no storage */ }
  const savePadMap = () => { try { g.localStorage.setItem('fr_padmap', JSON.stringify(padMap)); g.localStorage.setItem('fr_padcustom', padCustom ? '1' : '0'); } catch (e) { /* no storage */ } };
  const setDevice = (d) => { lastDevice = d; };
  ['keydown', 'mousedown', 'wheel'].forEach((n) => g.addEventListener(n, () => setDevice('kb'), { passive: true, capture: true }));
  g.addEventListener('pointerdown', () => setDevice('kb'), { passive: true, capture: true });
  let lastMX = -1, lastMY = -1;
  g.addEventListener('mousemove', (e) => { if (Math.abs(e.clientX - lastMX) + Math.abs(e.clientY - lastMY) > 6) { setDevice('kb'); } lastMX = e.clientX; lastMY = e.clientY; }, { passive: true, capture: true });
  g.addEventListener('gamepadconnected', (e) => { if (FR.Input && FR.Input.onPadConnect) FR.Input.onPadConnect(e.gamepad); });
  g.addEventListener('gamepaddisconnected', (e) => { if (FR.Input && FR.Input.onPadConnect) FR.Input.onPadConnect(null, e.gamepad); });
  // the d-pad of a pad with a NON-standard layout is often reported as one "hat" axis (axis 9): -1 up, then clockwise in steps of 2/7, 1.29 = nothing
  function hatDir(v) {
    if (v == null || v > 1.1 || v < -1.1) return null;
    const k = Math.round((v + 1) * 3.5);                        // 0 up, 1 up-right, 2 right, 3 down-right, 4 down, 5 down-left, 6 left, 7 up-left
    return [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]][k % 8];
  }
  function pollPad() {
    let list = [];
    try { list = (g.navigator && g.navigator.getGamepads) ? g.navigator.getGamepads() : []; } catch (e) { padInfo = { connected: false, supported: true, blocked: true, down: [], axes: [] }; return; }     // (a page inside someone else's iframe needs allow="gamepad")
    padInfo = { connected: false, supported: !!(g.navigator && g.navigator.getGamepads), down: [], axes: [] };
    for (let k = 0; k < list.length; k++) { const gp = list[k]; if (gp && gp.connected) { padInfo.connected = true; padInfo.id = gp.id; padInfo.mapping = gp.mapping; padInfo.down = []; gp.buttons.forEach((bt, i) => { if (bt && (bt.pressed || bt.value > 0.5)) padInfo.down.push(i); }); padInfo.axes = Array.from(gp.axes).slice(0, 4).map((v) => Math.round(v * 10) / 10); break; } }
    const now = {};
    let sig = '', active = false;
    for (let k = 0; k < list.length; k++) {
      const gp = list[k]; if (!gp || !gp.connected) continue;
      const b = (i) => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
      const hat = gp.mapping !== 'standard' && gp.axes.length > 9 ? hatDir(gp.axes[9]) : null;
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      sig += 'b' + padInfo.down.join(',') + 's' + (Math.abs(ax) > 0.5 ? Math.sign(ax) : 0) + ',' + (Math.abs(ay) > 0.5 ? Math.sign(ay) : 0) + 'h' + (hat ? hat.join() : '');
      if (padInfo.down.length || Math.abs(ax) > 0.5 || Math.abs(ay) > 0.5 || hat) active = true;
      if (padCapture) {                                                    // the remap prompt: the next NEW button press is the answer
        const hit = gp.buttons.findIndex((bt, i) => bt && (bt.pressed || bt.value > 0.5) && !prevBtns[i]);
        if (hit >= 0) { const f = padCapture; padCapture = null; justCaptured = true; f(hit); }
      }
      const L = b(14) || ax < -0.4 || (hat && hat[0] < 0), R = b(15) || ax > 0.4 || (hat && hat[0] > 0), U = b(12) || ay < -0.5 || (hat && hat[1] < 0), D = b(13) || ay > 0.6 || (hat && hat[1] > 0);
      if (L) { now.left = 1; now.mleft = 1; }
      if (R) { now.right = 1; now.mright = 1; }
      if (U) { now.up = 1; if (padMode === 'play' && !padCustom) now.jump = 1; }          // stick up / D-pad up = JUMP (Sky High: fly UP) with the default layout
      if (D) { now.down = 1; now.crouch = 1; }
      const any = (list2) => list2.some((i) => i != null && b(i));
      if (padCustom) {
        PAD_ACTIONS.forEach((a) => { if (padMap[a] != null && b(padMap[a])) now[a] = 1; });
      } else {
        PAD_ACTIONS.forEach((a) => { if (any(PAD_DEFAULT[a])) now[a] = 1; });
        if (b(1) && padMode === 'play') now.fire = 1;                       // B throws poops while playing
      }
      if (b(0)) now.start = 1;                                              // A = OK in the menus
      if (b(1)) { now.back = 1; if (padMode === 'menu') now.pause = 1; }    // B = BACK / RESUME in the menus (and delete on the name screen)
      if (padMode === 'menu' && b(9)) now.pause = 1;                        // Start still closes the menus even if PAUSE was remapped
      if (b(8)) now.levels = 1;
      if (b(3)) now.collect = 1;
    }
    prevBtns = {}; padInfo.down.forEach((i) => { prevBtns[i] = 1; });
    if (!padCapture && !justCaptured) Object.keys(now).forEach((a) => { if (!padNow[a]) { press(a); if (FR.Audio) FR.Audio.unlock(); } });     // (while remapping, nothing is pressed: the button you choose must not also act)
    Object.keys(padNow).forEach((a) => { if (!now[a]) release(a); });
    justCaptured = false;
    if (sig !== padSig && active) { setDevice('pad'); padHit = true; }          // a NEW button press or stick move (not a held button or a drifting stick) = the controller is in use
    padSig = sig;
    padNow = now;
  }

  FR.Input = {
    held,
    poll: pollPad,
    takePadHit() { const h = padHit; padHit = false; return h; },          // any NEW pad button / stick move since the last call (the 'press any key' screen)
    setPadMode(m) { padMode = m; },
    padInfo: () => padInfo, padEnabled: () => true,
    device: () => (lastDevice === 'pad' && padInfo.connected ? 'pad' : 'kb'),          // which device was touched last: 'pad' or 'kb' (keyboard / mouse / touch)
    // the controller layout: DEFAULT (on) or your own (off); one button per action
    padActions: PAD_ACTIONS, padDefaults: PAD_DEFAULT,
    padCustom: () => padCustom, setPadCustom(on) { padCustom = !!on; savePadMap(); },
    padButton: (a) => padMap[a],
    setPadButton(a, i) { padMap[a] = i; padCustom = true; savePadMap(); },
    resetPad() { padMap = { jump: 0, fire: 2, crouch: null, pause: 9 }; padCustom = false; savePadMap(); },
    startPadCapture(fn) { padCapture = fn; }, stopPadCapture() { padCapture = null; },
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
