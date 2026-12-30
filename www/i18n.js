/* Acorn Rush: languages.
 *
 * The game's code stays in plain English. This file translates text as it reaches the page, using the list in
 * lang/<code>.js, so new features need no special calls. Text that isn't in the list shows in English.
 *
 * Adding a language: copy lang/ar.js to lang/<code>.js, translate it, and add its script tag in index.html after this one.
 * It then appears in Settings by itself. scripts/check-lang.mjs lists English text that has no translation yet.
 *
 * Rules for the game's code:
 *  - Never read text back from the page to decide something: it may be translated. If you must, use I18N.src(element).
 *  - Never do textContent+=. Use append().
 *  - Text that isn't on the page (drawn on a canvas, or in a phone notification) goes through TR('...').
 *
 * Keys in a language file are the English texts. {n} (any name starting with n) stands for a number, and any other
 * {name} for text, which is translated too. In the translation, {n:acorn} picks the right plural of forms.acorn.
 */
(function () {
  'use strict';
  const KEY = 'acorn-lang', LRM = '\u200e';
  const packs = {};
  let choice = 'auto', cur = 'en', P = null, watcher = null;
  try { choice = localStorage.getItem(KEY) || 'auto'; } catch (e) {}

  /** The first of the phone's languages that the game has. */
  function phoneLang() {
    const list = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en']);
    for (const l of list) { const c = String(l).toLowerCase().split('-')[0]; if (c === 'en' || packs[c]) return c; }
    return 'en';
  }

  // Same digits everywhere: a phone set to Arabic writes (1240).toLocaleString() as ١٬٢٤٠, next to 1240 from the rest of the game
  const local = Number.prototype.toLocaleString;
  Number.prototype.toLocaleString = function (l, o) { return local.call(this, l || 'en-US', o); };

  // ------------------------------------------------------------ translating one text
  const NUM = '[+\\-−]?\\d+(?:[.,:]\\d+)*', LATIN = /[A-Za-z]/, esc = s => s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
  function compile(pack) {
    const exact = new Map(), pats = [];
    for (const k in pack.text) {
      if (!/\{\w+\}/.test(k)) { exact.set(k, pack.text[k]); continue; }
      const names = [], lit = k.replace(/\{\w+\}/g, '');
      const re = k.split(/(\{\w+\})/).map(p => { const m = /^\{(\w+)\}$/.exec(p); if (!m) return esc(p); names.push(m[1]); return m[1][0] === 'n' ? '(' + NUM + ')' : '((?:(?![.!?…] ).)+?)'; }).join(''); // a part never runs past the end of a sentence
      // strict: the English has no words of its own (like "{x} ×{n}"), so it only counts if its parts can be translated
      pats.push({ re: new RegExp('^' + re + '$'), names, out: pack.text[k], w: lit.length, strict: !LATIN.test(lit) });
    }
    pats.sort((a, b) => b.w - a.w);
    return { pack, exact, pats, rules: new Intl.PluralRules(pack.code), cache: new Map() };
  }
  function plural(form, val) {
    const f = P.pack.forms[form], n = Math.abs(parseFloat(val.replace(/,/g, ''))) || 0, r = P.rules.select(n);
    return (f[r] || f.other).replace('#', val);
  }
  function whole(s) { // a full match: the text itself, or a pattern with its parts filled in
    if (P.exact.has(s)) return P.exact.get(s);
    const x = P.pack.extra && P.pack.extra(s); if (x) return x;
    for (const p of P.pats) {
      const m = p.re.exec(s); if (!m) continue;
      const v = {}; let ok = true;
      p.names.forEach((name, i) => { const raw = m[i + 1]; if (name[0] === 'n') { v[name] = raw; return; } const t = LATIN.test(raw) ? find(raw) : raw; if (t === null && p.strict) ok = false; v[name] = t === null ? raw : t; });
      if (ok) return p.out.replace(/\{(\w+)(?::(\w+))?\}/g, (_, name, form) => form ? plural(form, v[name]) : v[name]);
    }
    return null;
  }
  function pieces(s, parts, sep) { // translate the parts one by one; worth it if any of them is known
    let hit = false; const out = parts.map(p => { if (!LATIN.test(p)) return p; const t = find(p); if (t !== null) hit = true; return t === null ? p : t; });
    return hit ? out.join(sep) : null;
  }
  function find(s) {
    let t = whole(s); if (t !== null) return t;
    const m = /^([^\p{L}\p{N}+\-−("]*)(.*?)([^\p{L}\p{N}]*)$/su.exec(s); // icons and punctuation around the words
    if (m && (m[1] || m[3]) && m[2]) {
      const e = /^([.!?…)%:]*)(.*)$/su.exec(m[3]);
      for (const [a, b, c] of [[m[1], m[2] + m[3], ''], [m[1], m[2] + e[1], e[2]], [m[1], m[2], m[3]]]) if (b !== s && (t = whole(b)) !== null) return a + t + c;
    }
    const sent = s.split(/([.!?…]+\s+)/);
    if (sent.length > 1) { const ps = []; for (let i = 0; i < sent.length; i += 2) { const e = sent[i + 1] || '', q = e.trimEnd(); if (sent[i] || q) ps.push(sent[i] + q); } if (ps.length > 1) return pieces(s, ps, ' '); }
    for (const sep of [' · ', ' + ']) if (s.includes(sep)) return pieces(s, s.split(sep), sep);
    return null;
  }
  const missing = new Set();
  // In right-to-left text a sign would jump to the wrong side of its number: "+40" would show as "40+"
  const signs = s => P.pack.dir === 'rtl' ? s.replace(/(^|[^\p{L}\p{N}\u200e])([+\-−×#])(?=\d)/gu, '$1' + LRM + '$2') : s;
  function tr(s) {
    if (!P || s == null) return s;
    s = String(s);
    if (!LATIN.test(s)) return /[+\-−×#]\d/.test(s) ? signs(s) : s;
    let r = P.cache.get(s); if (r !== undefined) return r;
    const [, a, core, b] = /^(\s*)([^]*?)(\s*)$/.exec(s), t = find(core.replace(/\s+/g, ' '));
    if (/[A-Za-z]{2}/.test((t === null ? core : t).replace(/Acorn Rush|English|TestFlight|iOS|Android|iCloud|App Store|Google Play|WhatsApp|iPhone/g, ''))) { if (missing.size < 500) missing.add(core); }
    r = t === null ? s : a + signs(t) + b;
    if (P.cache.size > 3000) P.cache.clear();
    P.cache.set(s, r); return r;
  }

  // ------------------------------------------------------------ the page
  const texts = new WeakMap(), attrs = new WeakMap(), ATTR = ['aria-label', 'title', 'placeholder'];
  const skip = e => !e || e.nodeName === 'SCRIPT' || e.nodeName === 'STYLE' || (e.closest && e.closest('[data-notr],#adDebug'));
  function doText(n) {
    const was = texts.get(n); if (was && n.data === was.out) { if (P && was.p === P) return; } // our own change
    const src = was && n.data === was.out ? was.src : n.data, out = tr(src);
    if (out !== src || was) texts.set(n, { src, out, p: P });
    if (n.data !== out) n.data = out;
  }
  function doAttrs(e) {
    for (const a of ATTR) { const v = e.getAttribute(a); if (v === null) continue;
      let all = attrs.get(e); const was = all && all[a], src = was && v === was.out ? was.src : v, out = tr(src);
      if (out === src && !was) continue; if (!all) attrs.set(e, all = {}); all[a] = { src, out }; if (v !== out) e.setAttribute(a, out); }
  }
  function walk(n) {
    if (n.nodeType === 3) { if (!skip(n.parentElement)) doText(n); return; }
    if (n.nodeType !== 1 || skip(n)) return;
    doAttrs(n); for (let c = n.firstChild; c; c = c.nextSibling) c.nodeType === 3 ? doText(c) : walk(c);
  }
  function changed(list) {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(n => { if (n.isConnected) walk(n); });
      else if (m.type === 'characterData') { if (m.target.isConnected) walk(m.target); }
      else if (!skip(m.target)) doAttrs(m.target);
    }
  }
  function apply() {
    cur = choice !== 'auto' && (choice === 'en' || packs[choice]) ? choice : phoneLang();
    if (watcher) { watcher.disconnect(); watcher = null; }
    const H = document.documentElement, was = P; P = packs[cur] || null;
    H.lang = cur; H.dir = P ? P.pack.dir || 'ltr' : 'ltr';
    if (P || was) walk(document.body);
    if (P) (watcher = new MutationObserver(changed)).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
    drawPicker();
  }

  // ------------------------------------------------------------ the choice in Settings
  function drawPicker() {
    const box = document.getElementById('langSeg'); if (!box) return;
    box.replaceChildren(...[['auto', tr('Same as phone')], ['en', 'English'], ...Object.values(packs).map(p => [p.pack.code, p.pack.name])].map(([v, name]) => {
      const b = document.createElement('button'); b.textContent = name; b.classList.toggle('on', v === choice); b.onclick = () => I18N.set(v); return b; }));
  }

  const I18N = (window.I18N = {
    missing, // English texts that were shown without a translation
    get lang() { return cur; }, get rtl() { return document.documentElement.dir === 'rtl'; },
    /** Called by lang/<code>.js. */
    add(pack) { packs[pack.code] = compile(pack); apply(); },
    set(v) { choice = v; try { localStorage.setItem(KEY, v); } catch (e) {} apply(); },
    /** The English text of an element, whatever language it is showing. */
    src(e) { let s = ''; const w = document.createTreeWalker(e, 4); while (w.nextNode()) { const n = w.currentNode, r = texts.get(n); s += r && r.out === n.data ? r.src : n.data; } return s; },
  });
  /** A racing name as the player it belongs to sees it, whatever language this phone uses. */
  I18N.as = (lang, name) => { const p = packs[lang]; return String((p && p.pack.extra && /^[A-Z][a-z]+ [A-Z][a-z]+ \d+$/.test(name) && p.pack.extra(String(name))) || name); };
  window.TR = tr;
  drawPicker();
})();
