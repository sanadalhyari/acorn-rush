/* Acorn Rush: anonymous game statistics (where players crash, stop and come back).
 *
 * The phone keeps small counters ("level 4 crash, halfway down: 2") and sends the totals to our own game server,
 * which adds them to everyone else's (server/index.tsx). There is no player ID, device ID, name or location in
 * what is sent, and nothing that links one upload to another. "Came back after 3 days" is worked out on the phone,
 * so the server never needs to recognise anybody.
 *
 * Players can switch it off in Settings: counting and sending both stop, and unsent counts are deleted.
 * If you add a counter here, also add it to STAT_KEY in server/index.tsx, and check PRIVACY.md and Apple's
 * privacy answers still match.
 */
(function () {
  'use strict';
  const URL_ = 'https://game-server-production-41493208.up.railway.app/stats';
  const KEY = 'acorn-stats', KEEP_DAYS = 14, MIN_GAP = 60000, MAX_LEVEL = 200;
  const NM = window.NM || {};
  // Testers and the simulator are counted apart from real players. In a plain browser nothing is counted.
  const src = window.__acornTestFlight === true || window.__acornSim === true || NM.sim ? 'test' : NM.native ? 'live' : '';
  let S = null, H = null, sending = false, lastSend = 0, seenAt = 0;

  const pad = n => String(n).padStart(2, '0');
  const dayOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const today = () => dayOf(new Date());
  const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  const active = () => !!(src && S && H && H.on());
  const lv = l => Math.max(1, Math.min(MAX_LEVEL, l | 0));
  const part = p => Math.max(0, Math.min(9, Math.floor(p * 10))); // which tenth of the track

  function add(k, n, day) {
    n = n === undefined ? 1 : Math.round(n);
    if (!active() || !(n > 0)) return;
    const d = day || today(), q = (S.q[d] = S.q[d] || {});
    q[k] = (q[k] || 0) + n;
  }
  function clear() { S.q = {}; S.out = null; S.run = null; save(); }

  /** Once per day the game is open: counts an active player, and how many days after their first day they came back. */
  function newDay() {
    const d = today();
    if (!active() || S.last === d) return;
    S.last = d; add('dau');
    const n = daysBetween(S.first, d);
    if (S.fresh && n >= 1 && n <= 30) add('ret:' + n);
  }
  function playTime() {
    const t = Date.now();
    if (!document.hidden && seenAt) add('secs', Math.min(90, (t - seenAt) / 1000));
    seenAt = document.hidden ? 0 : t;
  }
  function progress() { if (S.run && H.playing()) S.run.p = part(H.progress()); }

  async function send(leaving) {
    if (!active() || sending || (!leaving && Date.now() - lastSend < MIN_GAP)) return;
    for (const d in S.q) if (daysBetween(d, today()) > KEEP_DAYS) delete S.q[d];
    // A batch keeps its random number until the server confirms it, so a retry is never counted twice.
    if (!S.out) {
      if (!Object.keys(S.q).length) return;
      S.out = { id: Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12), src, d: S.q };
      S.q = {};
    }
    save(); sending = true; lastSend = Date.now();
    const id = S.out.id;
    try {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 15000);
      const r = await fetch(URL_, { method: 'POST', body: JSON.stringify(S.out), keepalive: !!leaving, credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl.signal });
      const a = await r.json(); clearTimeout(to);
      if (a && (a.ok === true || a.bad === true) && S.out && S.out.id === id) { S.out = null; save(); } // bad: it will never be accepted, so drop it
    } catch (e) { /* offline: try again later */ }
    sending = false;
  }

  // Which bonus video was watched to the end, from the button that opened it.
  const AD_BUTTONS = { '#enAd': 'energy', '#adDouble': 'double', '#adRevive': 'revive', '[data-adstreak]': 'streak', '[data-dospin]': 'spin', '[data-free]': 'acorns', '[data-adk=energy]': 'energy', '[data-adk=acorns]': 'acorns' };
  let adPlace = 'other';
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('button'); if (!b) return;
    adPlace = 'other'; for (const q in AD_BUTTONS) if (b.matches(q)) adPlace = AD_BUTTONS[q];
  }, true);

  const ST = (window.ST = {
    enabled: !!src,
    /** h: {on(): the Settings switch, runs: finished runs so far, playing(): in a solo run, progress(): 0..1} */
    init(h) {
      H = h; if (!src) return;
      try { S = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
      const first = !S || !S.first;
      // fresh: this player's very first day is counted, so "came back" and "reached level N" are complete for them
      if (first) S = { first: today(), fresh: !h.runs && h.on() };
      S.q = S.q || {}; S.out = S.out || null; S.run = S.run || null; S.last = S.last || '';
      if (!h.on()) clear();
      if (first && S.fresh) { add('new'); add('reach:1'); }
      if (S.run) { add('quit:' + S.run.l + ':' + S.run.p, 1, S.run.d); S.run = null; } // the app was closed in the middle of a run
      newDay(); seenAt = document.hidden ? 0 : Date.now(); save();
      if (NM.showRewarded) {
        const show = NM.showRewarded;
        NM.showRewarded = function () { const at = adPlace; return show.apply(NM, arguments).then(ok => { if (ok) add('ad:' + at); return ok; }); };
      }
      setInterval(() => { if (!active() || document.hidden) return; newDay(); playTime(); progress(); save(); }, 20000);
      document.addEventListener('visibilitychange', () => {
        if (!active()) return;
        if (document.hidden) { if (seenAt) add('secs', Math.min(90, (Date.now() - seenAt) / 1000)); seenAt = 0; progress(); save(); send(true); }
        else { seenAt = Date.now(); newDay(); save(); }
      });
      setTimeout(send, 4000);
    },
    /** The Settings switch was changed. */
    changed() { if (S && H && !H.on()) clear(); else if (active()) { newDay(); seenAt = Date.now(); save(); } },
    start(l) { if (!active()) return; add('start:' + lv(l)); S.run = { l: lv(l), p: 0, d: today() }; save(); },
    /** p: how far down the track (0..1). what: 'still', or the kind of moving obstacle */
    crash(l, p, what) { if (!active()) return; add('crash:' + lv(l) + ':' + part(p)); add('hit:' + (/^[a-z]{2,12}$/.test(what || '') ? what : 'still')); S.run = null; save(); send(); },
    /** Quit from the pause menu. Counted like closing the app in the middle of a run. */
    quit(p) { if (!active() || !S.run) return; add('quit:' + S.run.l + ':' + part(p)); S.run = null; save(); send(); },
    /** best: the highest level this player has unlocked now */
    win(l, best) {
      if (!active()) return;
      add('win:' + lv(l)); S.run = null;
      if (S.fresh && best <= MAX_LEVEL && best > (S.reach || 1)) { for (let i = (S.reach || 1) + 1; i <= best; i++) add('reach:' + i); S.reach = best; }
      save(); send();
    },
    race() { add('race'); },
    /** Wanted to play but had no energy. */
    empty() { add('empty'); },
    earn(n) { add('earn', n); },
    /** Something bought with acorns. Real-money purchases are not counted here: the App Store reports those. */
    buy(cat, id, price) { add('buy:' + cat + ':' + String(id).toLowerCase()); add('spend', price); },
    _state: () => S, _send: send,
  });
})();
