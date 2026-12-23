/* Acorn Rush: progress backup in the player's own iCloud (no sign-in screen, no server of ours).
 *
 * How it stays safe:
 *  - Every install writes only its own slot ("save.<id>"), so a new or empty game can never overwrite another save.
 *  - Each slot says which revision of the other slots it already contains ("seen"). A save is replaced without asking
 *    only when the incoming one contains it, or when this game has barely been played. Otherwise the player chooses.
 *  - "Reset my game" is a save like any other, with a higher reset count (D.rst). It contains everything that was in
 *    iCloud at that moment, so the old progress can't return, and the player's other devices follow.
 *  - Level and runs never go down by themselves. If they do (a bad update, a lost or broken save), the last good copy
 *    kept on the phone comes back at the next launch, and the damaged one is never sent to iCloud.
 *
 * Load this before the game reads 'nutmeg-save': it puts the right save in place first. The native side is
 * ios/App/App/CloudSave.swift. Without it (Android, a browser) only the last good copy on the phone is used;
 * Android restores the whole game through Google's own app backup.
 */
(function () {
  'use strict';
  const VER = 2; // 2: diamonds. Older versions would drop them, so they must not take over these saves. Raise it when older versions of the game could no longer read a save
  const K = { save: 'nutmeg-save', me: 'nutmeg-online', meta: 'acorn-cloud', good: 'acorn-save-good', prev: 'acorn-save-prev' };
  const KEEP_OLD = 4; // slots that newer ones already contain, kept as a safety net
  const PUSH_DELAY = 4000;
  const OFF = 'save.off'; // in iCloud when the player deleted the backup, so their other devices stop too

  const parse = s => { try { const j = JSON.parse(s); return j && typeof j === 'object' && !Array.isArray(j) ? j : null; } catch (e) { return null; } };
  const read = k => { try { return parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const num = v => (typeof v === 'number' && isFinite(v) ? v : 0);
  const newId = () => { const a = new Uint32Array(3); crypto.getRandomValues(a); return Array.from(a, n => n.toString(36)).join(''); };

  // ---------- the rules, free of storage and screens so they can be tested ----------
  const usable = d => !!d && num(d.level) >= 1 && typeof d.own === 'object' && !!d.own;
  const paid = d => !!((d.tx && d.tx.length) || num(d.clubUntil) || Object.values(d.prem || {}).some(Boolean));
  /** Barely played: nothing worth asking about. A game that was reset on purpose doesn't count. */
  const fresh = d => !usable(d) || (d.level <= 1 && num(d.runs) <= 3 && !paid(d) && !num(d.rst));
  /** Diamonds, but nothing for a game without any, so it still matches a save from before there were diamonds. */
  const gems = d => { const g = d.gem; return g && (num(g.n) || g.ev || Object.keys(g.buy || {}).length || Object.keys(g.got || {}).length) ? [g] : []; };
  /** Adds to a save the diamonds bought in another one that it doesn't know about. Every purchase is counted once. */
  function bought(into, from) {
    const g = from && from.gem; if (!g || !g.buy) return;
    into.gem = Object.assign({ n: 0, buy: {}, got: {}, ev: '' }, into.gem); into.gem.buy = Object.assign({}, into.gem.buy); into.paid = Object.assign({ a: 0, inv: {} }, into.paid);
    for (const tx in g.buy) if (!(tx in into.gem.buy)) { const n = num(g.buy[tx]); into.gem.buy[tx] = n; into.gem.n = num(into.gem.n) + n; into.paid.g = num(into.paid.g) + n; }
  }
  /** What counts as progress. Opening the game, energy refilling and settings don't. */
  const sig = d => JSON.stringify([d.level, d.acorns, d.runs, d.own, d.inv, d.up, d.prem, (d.tx || []).length, d.clubUntil, d.stars, d.streak, d.boss, d.rst].concat(gems(d)));
  const further = (a, b) => num(b.d.level) - num(a.d.level) || num(b.d.runs) - num(a.d.runs) || num(b.t) - num(a.t);
  /** Level or runs went down without a reset. */
  const damaged = (d, was) => num(d.rst) < num(was.rst) || (num(d.rst) === num(was.rst) && (num(d.level) < num(was.level) || num(d.runs) < num(was.runs)));
  const contains = (slot, id, rev) => num((slot.seen || {})[id]) >= rev;

  /** The slot already contains everything this game has, so nothing is lost by moving to it. */
  function covers(slot, meta) {
    const f = meta.fork; // set when this phone was set up from another phone's backup: the slot we continued from
    return contains(slot, meta.id, meta.rev) ||
      !!(f && f.rev === meta.rev && ((slot.id === f.id && slot.rev >= f.rev) || contains(slot, f.id, f.rev)));
  }

  /** -> {act: 'none' | 'adopt' | 'ask', slot, seen: slots that need no further look} */
  function decide(local, meta, slots) {
    const seen = [], news = [];
    for (const s of slots) {
      if (s.id === meta.id || num(meta.seen[s.id]) >= s.rev) continue;
      if (fresh(s.d) || (usable(local) && sig(s.d) === sig(local))) seen.push(s); else news.push(s);
    }
    const top = news.filter(s => !news.some(o => o !== s && contains(o, s.id, s.rev))).sort(further);
    if (!top.length) return { act: 'none', seen };
    const slot = top[0];
    if (fresh(local) || covers(slot, meta)) return { act: 'adopt', slot, seen };
    return { act: 'ask', slot, seen };
  }
  /** The save to continue with: the slot's progress, this phone's own settings, and everything bought on either. */
  function merge(slot, local) {
    const d = JSON.parse(JSON.stringify(slot.d));
    if (usable(local)) {
      if (!fresh(local) && local.set) d.set = local.set;
      d.prem = Object.assign({}, d.prem); for (const k in local.prem || {}) if (local.prem[k]) d.prem[k] = true;
      d.tx = Array.from(new Set((d.tx || []).concat(local.tx || []))).slice(-300);
      bought(d, local);
      d.clubUntil = Math.max(num(d.clubUntil), num(local.clubUntil));
    }
    if (d.set && d.set !== (local && local.set)) { d.set.gfx = -1; d.set.remAsked = 0; } // these belong to the phone, not the player
    return d;
  }

  // ---------- this phone ----------
  const native = window.__acornCloud || null; // {ok, dev, slots}: put there by CloudSave.swift before the page loads
  let ok = !!(native && native.ok), slots = [], H = null, timer = 0, ticking = 0, busy = 0, asking = false, stopped = false, off = false, note = '';
  const BACK = '☁️ Welcome back! Your progress is here.';
  let meta = read(K.meta);
  if (!meta || !meta.id) meta = { id: newId(), rev: 1, seen: {}, level: 0, runs: 0 };
  meta.seen = meta.seen || {};
  if (native && native.dev && meta.dev !== native.dev) {
    // This phone was set up from another phone's backup, and both would now write the same slot: take a new one.
    if (meta.dev) { meta.seen[meta.id] = meta.rev; meta.fork = { id: meta.id, rev: meta.rev }; meta.id = newId(); meta.pushed = 0; }
    meta.dev = native.dev;
  }
  const saveMeta = () => write(K.meta, meta);
  const local = () => read(K.save);

  function load(obj) {
    const raw = obj || {}; slots = []; off = OFF in raw;
    if (off) return;
    for (const k in raw) {
      const s = k.startsWith('save.') ? parse(raw[k]) : null;
      if (s && s.id && 'save.' + s.id === k && num(s.v) <= VER && num(s.rev) && usable(s.d)) slots.push(s);
    }
  }
  const markSeen = list => { for (const s of list) meta.seen[s.id] = Math.max(num(meta.seen[s.id]), s.rev); };
  function adopt(slot) {
    const before = local(), d = merge(slot, before), wasReset = num(d.rst) > num(before && before.rst) && usable(before) && !fresh(before);
    if (usable(before) && !fresh(before)) write(K.prev, before);
    if (!write(K.save, d)) return false; // storage is full: change nothing
    if (wasReset) forget();
    note = wasReset ? 'Your game was reset on another device.' : BACK;
    if (fresh(before) && slot.me && slot.me.id) write(K.me, slot.me); // the same racer on the leaderboards
    markSeen(slots);
    for (const k in slot.seen || {}) if (k !== meta.id) meta.seen[k] = Math.max(num(meta.seen[k]), num(slot.seen[k]));
    changed(d);
    write(K.good, d); saveMeta();
    return true;
  }
  /** Progress moved on: remember how far, and that iCloud needs the new save. */
  function changed(d) { meta.rev++; meta.level = num(d.level); meta.runs = num(d.runs); meta.rst = num(d.rst); meta.sig = sig(d); }
  /** After a reset: best-run ghosts and set-aside copies of the old game. */
  function forget() {
    try { for (const k of Object.keys(localStorage)) if (k.startsWith('acorn-ghost-') || k === K.prev || k === 'nutmeg-level' || k === 'nutmeg-acorns') localStorage.removeItem(k); } catch (e) {}
  }

  const plugin = () => { const C = window.Capacitor; return native && C && C.registerPlugin ? C.registerPlugin('AcornCloud') : null; };
  let P = null;
  const send = d => {
    const rev = meta.rev;
    return P.set({ key: 'save.' + meta.id, value: JSON.stringify({ v: VER, id: meta.id, rev, seen: meta.seen, t: Date.now(), d, me: read(K.me) || undefined }) })
      .then(() => { meta.pushed = rev; saveMeta(); });
  };
  function push() {
    clearTimeout(timer); timer = 0;
    const d = read(K.good);
    if (!P || !ok || off || stopped || meta.pushed === meta.rev || fresh(d)) return;
    send(d).catch(() => {});
    // Tidy up: only slots this save already contains, and never the newest few.
    slots.filter(s => s.id !== meta.id && contains(meta, s.id, s.rev)).sort((a, b) => num(b.t) - num(a.t)).slice(KEEP_OLD)
      .forEach(s => { P.remove({ key: 'save.' + s.id }).catch(() => {}); });
  }

  // ---------- while playing ----------
  const when = t => { try { return new Date(t).toLocaleDateString(window.I18N ? I18N.lang + '-u-nu-latn' : undefined, { day: 'numeric', month: 'short' }); } catch (e) { return ''; } };
  function choice(title, d, t) {
    const b = document.createElement('button'), s = document.createElement('small');
    s.style.display = 'block';
    s.textContent = 'Level ' + num(d.level) + ' · ' + num(d.acorns).toLocaleString() + ' acorns' + (t ? ' · ' + when(t) : '');
    b.append(title, s); return b;
  }
  function ask(slot) {
    if (asking) return; asking = true;
    const now = local(), ov = document.createElement('div'), card = document.createElement('div');
    ov.className = 'ov ov2'; ov.id = 'cloudAsk'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Two saved games');
    ov.style.zIndex = 40; card.className = 'card'; card.style.textAlign = 'center';
    const h = document.createElement('h1'), p = document.createElement('p'), n = document.createElement('p');
    h.textContent = 'Two saved games';
    p.textContent = 'This device and your iCloud have different progress. Which one do you want to keep playing?';
    n.textContent = 'The other one will be replaced. Packs you bought stay yours either way.'; n.className = 'keys';
    const mine = choice('This device', now), theirs = choice('iCloud', slot.d, slot.t);
    const close = () => { ov.remove(); asking = false; };
    mine.onclick = () => {
      // Packs bought on the other device are kept too; the game adds their items at the next launch.
      H.keep(slot.d.prem || {}, slot.d); markSeen(slots); meta.rev++; saveMeta(); close(); push();
    };
    theirs.onclick = () => { const s = slots.find(x => x.id === slot.id) || slot; close(); take(s); };
    card.append(h, p, mine, theirs, n); ov.append(card); document.body.append(ov);
  }
  function take(slot) {
    if (!adopt(slot)) return;
    stopped = true; // nothing may write the old save back before the page reloads
    try { sessionStorage.setItem('acorn-cloud-note', note); } catch (e) {}
    H.reload();
  }
  function check() {
    clearInterval(ticking); ticking = 0;
    if (!H || stopped || asking) return;
    const r = decide(local(), meta, slots);
    if (r.seen.length) { markSeen(r.seen); saveMeta(); }
    if (r.act === 'none') return;
    if (busy || !H.safe()) { ticking = setInterval(check, 1000); return; } // wait for the menu or the end screen
    if (r.act === 'adopt') take(r.slot); else ask(r.slot);
  }
  const wipe = keys => Promise.all(keys.filter(k => k !== OFF).map(k => P.remove({ key: k })));
  function arrived(e) {
    if (!e || !e.slots) return;
    ok = !!e.ok; load(e.slots);
    if (H.changed) H.changed();
    if (off) { wipe(Object.keys(e.slots)); return; } // a device that was offline may have sent one more
    const own = slots.find(s => s.id === meta.id);
    if (!e.full && (!own || own.rev < meta.rev)) meta.pushed = 0; // iCloud dropped our write: send it again
    check(); push();
  }

  window.CloudSave = {
    decide, merge, fresh, sig, bought,
    /** Backup to iCloud is really available in this copy of the game. */
    on: () => ok,
    /** The player deleted the backup and hasn't turned it on again. */
    off: () => off,
    /** The player starts from zero. d is the new, empty save (D.rst raised). Reload the page when this is done. */
    async reset(d) {
      if (stopped) return;
      clearTimeout(timer); timer = 0; clearInterval(ticking); ticking = 0;
      if (!write(K.save, d)) throw new Error('storage');
      stopped = true; // the old game, still in memory, must not be saved again
      write(K.good, d); forget(); markSeen(slots); changed(d); saveMeta();
      if (!P || !ok || off) return;
      const cloud = async () => {
        load((await P.getAll()).slots); if (off) return;
        markSeen(slots); saveMeta();
        await send(d);
        await Promise.all(slots.filter(s => s.id !== meta.id).map(s => P.remove({ key: 'save.' + s.id })));
      };
      // If iCloud is slow, the phone is reset already and the next launch sends the rest.
      await Promise.race([cloud().catch(() => {}), new Promise(r => setTimeout(r, 3000))]);
    },
    /** Deletes every save in the player's iCloud and stops backing up on all their devices. The phone's own save stays. */
    async erase() {
      if (!P || !ok) throw new Error('iCloud is not available');
      clearTimeout(timer); timer = 0;
      await P.set({ key: OFF, value: '{}' }); // first, so nothing is sent again halfway
      off = true; slots = [];
      await wipe(Object.keys((await P.getAll()).slots));
      meta.pushed = 0; saveMeta();
    },
    async resume() {
      if (!P) return;
      await P.remove({ key: OFF });
      off = false; meta.pushed = 0; saveMeta(); push();
    },
    /** True once a different save has been put in place and the page is about to reload. */
    locked: () => stopped,
    /** Call after every save of D. */
    saved(d) {
      if (stopped || damaged(d, meta)) return; // damaged: keep the last good copy
      const s = sig(d);
      if (s !== meta.sig) { changed(d); saveMeta(); }
      write(K.good, d);
      if (P && meta.pushed !== meta.rev && !timer) timer = setTimeout(push, PUSH_DELAY);
    },
    /** The app is going to the background: don't wait. */
    flush: push,
    /** Wraps something that must not be interrupted by a reload, such as a video ad. */
    guard: f => function () { busy++; const r = f.apply(this, arguments); Promise.resolve(r).catch(() => {}).then(() => { busy--; }); return r; },
    /** h: {safe(): a good moment to interrupt, keep(prem, d): add packs and diamonds bought in save d, reload(), toast(text), changed(): refresh Settings} */
    init(h) {
      H = h;
      let text = null; try { text = sessionStorage.getItem('acorn-cloud-note'); sessionStorage.removeItem('acorn-cloud-note'); } catch (e) {}
      if (text || restored) setTimeout(() => h.toast(text || note || BACK), 900);
      P = plugin(); if (!P) return;
      try { const l = P.addListener('changed', arrived); if (l && l.catch) l.catch(() => {}); } catch (e) {}
      P.getAll().then(arrived).catch(() => {});
    },
  };

  // ---------- at launch, before the game reads its save ----------
  let restored = false;
  try {
    const good = read(K.good), now = local();
    if (usable(good) && (!usable(now) || damaged(now, good))) {
      if (now) write(K.prev, now);
      write(K.save, good); restored = true;
    }
    if (native) {
      load(native.slots);
      const r = decide(local(), meta, slots);
      markSeen(r.seen);
      if (r.act === 'adopt' && adopt(r.slot)) restored = true;
    }
    saveMeta();
  } catch (e) { console.warn('[cloud save]', e); }
})();
