/*
 * leaderboard.js - top-10 scoreboard, one row per unique player name.
 *
 *  - "Unique player" = the name, ignoring upper/lower case. Playing again as
 *    the same name only updates their row if the new score is higher.
 *  - Shared list: saved on the website's server through api/scores.php.
 *  - If the server is not there (static hosting, file:// preview, offline) it
 *    quietly falls back to a list kept in this browser only.
 */
(function (g) {
  'use strict';
  const FR = (g.FR = g.FR || {});

  const KEEP = 100; // how many unique players the list remembers (only the top N are shown)

  const cfg = () => (FR.CONFIG && FR.CONFIG.leaderboard) || {};

  function cleanName(s) {
    const max = cfg().maxNameLength || 10;
    return String(s == null ? '' : s).replace(/[^A-Za-z0-9 _\-.!']/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
  }

  function sortList(list) {
    return list.sort((a, b) => (b.score - a.score) || ((a.date || 0) - (b.date || 0)) || a.name.localeCompare(b.name));
  }

  // Pure function: returns { list, improved } - easy to test.
  function mergeScore(list, name, score, now) {
    const key = name.toLowerCase();
    const out = list.map((e) => ({ name: e.name, score: e.score, date: e.date }));
    const i = out.findIndex((e) => e.name.toLowerCase() === key);
    let improved = false;
    if (i < 0) { out.push({ name, score, date: now }); improved = true; }
    else if (score > out[i].score) { out[i] = { name, score, date: now }; improved = true; }
    sortList(out);
    return { list: out.slice(0, KEEP), improved };
  }

  function rankOf(list, name) {
    const key = name.toLowerCase();
    const i = list.findIndex((e) => e.name.toLowerCase() === key);
    return i < 0 ? 0 : i + 1;
  }

  // ------------------------------------------------------------- local copy
  const keyFor = (mode) => (cfg().storageKey || 'funkrunner.scores.v1') + (mode === 'hard' ? '.hard' : mode === 'insane' ? '.insane' : '');       // HARD RUN scores are a separate list
  function readLocal(mode) {
    try {
      const raw = g.localStorage.getItem(keyFor(mode));
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter((e) => e && typeof e.name === 'string' && typeof e.score === 'number') : [];
    } catch (e) { return []; }
  }
  function writeLocal(list, mode) {
    try { g.localStorage.setItem(keyFor(mode), JSON.stringify(list)); } catch (e) { /* private mode etc. */ }
  }

  // ----------------------------------------------------------------- server
  function useServer() { return cfg().mode !== 'local' && typeof g.fetch === 'function'; }

  async function request(method, body, mode) {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), 3500) : null;
    try {
      const res = await g.fetch((cfg().endpoint || 'api/scores.php') + (method === 'GET' && (mode === 'hard' || mode === 'insane') ? '?mode=' + mode : ''), {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store',
        signal: ctl ? ctl.signal : undefined
      });
      if (!res.ok) return null;
      const data = await res.json();
      return data && data.ok && Array.isArray(data.scores) ? data : null;
    } catch (e) { return null; } finally { if (timer) clearTimeout(timer); }
  }

  // -------------------------------------------------------------------- API
  const Leaderboard = {
    cleanName, mergeScore, rankOf, KEEP,

    // mode: 'hard' = the HARD RUN list (anything else = the normal list)
    // -> { entries (top N), source: 'server' | 'local' }
    async load(mode) {
      const n = cfg().topN || 10;
      if (useServer()) {
        const data = await request('GET', null, mode);
        if (data) return { entries: data.scores.slice(0, n), source: 'server' };
      }
      return { entries: readLocal(mode).sort((a, b) => b.score - a.score).slice(0, n), source: 'local' };
    },

    // -> { entries, source, rank (0 = not listed), improved, best, name }
    async submit(rawName, score, mode) {
      const n = cfg().topN || 10;
      const name = cleanName(rawName) || 'PLAYER';
      score = Math.max(0, Math.floor(score) || 0);

      // always keep a local copy too (that is what "THIS BROWSER ONLY" mode shows)
      const local = mergeScore(readLocal(mode), name, score, Date.now());
      writeLocal(local.list, mode);

      if (useServer()) {
        const data = await request('POST', { name, score, mode: mode === 'hard' || mode === 'insane' ? mode : 'normal' });
        if (data) {
          return { entries: data.scores.slice(0, n), source: 'server', rank: data.rank || 0, improved: !!data.improved, best: data.best || score, name };
        }
      }
      const mine = local.list.find((e) => e.name.toLowerCase() === name.toLowerCase());
      return { entries: local.list.slice(0, n), source: 'local', rank: rankOf(local.list, name), improved: local.improved, best: mine ? mine.score : score, name };
    }
  };

  FR.Leaderboard = Leaderboard;
  if (typeof module !== 'undefined' && module.exports) module.exports = Leaderboard;
})(typeof window !== 'undefined' ? window : globalThis);
