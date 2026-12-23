/* Acorn Rush: win celebrations (confetti, fireworks, flying acorns, prize reveals).
 *
 * Everything is drawn on one see-through canvas above the menus and moved from JavaScript. CSS transitions and
 * animations are not used on purpose: they don't play on phones with Reduce Motion on.
 * The canvas and its loop exist only while something is moving.
 *
 * FX.init({calm, low, sfx, buzz})  calm(): Camera shake is Off, so no shaking or flashes. low(): battery saver, fewer pieces.
 * FX.spin / cross / card / race / reward / boss are the celebrations; FX.clear() ends whatever is playing.
 * Nothing here changes acorns or saves: values are already banked when a celebration starts.
 */
(function () {
  'use strict';
  const H = { calm: () => false, low: () => false, sfx() {}, buzz() {} };
  const COL = ['#ff5a3c', '#ffd34a', '#3fc3ff', '#7ddb5c', '#ff7fb5', '#b48cff', '#ffffff'], GOLD = ['#ffd34a', '#fff1b0', '#f4a820', '#ffffff'];
  const TAU = Math.PI * 2, R = (a, b) => a + Math.random() * (b - a), pick = a => a[(Math.random() * a.length) | 0], cl = x => x < 0 ? 0 : x > 1 ? 1 : x;
  const spring = t => 1 - Math.exp(-7 * t) * Math.cos(13 * t), outC = x => 1 - Math.pow(1 - x, 3);
  let cv = null, g = null, W = 0, Hh = 0, dpr = 1, raf = 0, last = 0, bits = [], acts = [], undo = [], tap = { x: 0, y: 0 };

  addEventListener('pointerdown', e => { tap = { x: e.clientX, y: e.clientY }; }, { capture: true, passive: true });
  addEventListener('resize', size);
  function size() {
    if (!cv) return;
    dpr = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; Hh = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr);
  }
  function wake() {
    if (!cv) {
      cv = document.createElement('canvas'); cv.id = 'fx'; cv.setAttribute('aria-hidden', 'true');
      cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:38'; // over the menus, under the toast (40)
      document.body.appendChild(cv); g = cv.getContext('2d'); size();
    }
    if (!raf) { cv.style.display = 'block'; if (W !== innerWidth || Hh !== innerHeight) size(); last = performance.now(); raf = requestAnimationFrame(frame); }
  }
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now; raf = 0;
    try { step(dt); } catch (e) { console.warn('celebration', e); clear(); return; } // never leave a frozen picture on the screen
    if (bits.length || acts.length) raf = requestAnimationFrame(frame); else stop();
  }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; if (cv) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); cv.style.display = 'none'; } }
  function clear() { bits = []; acts = []; const u = undo; undo = []; u.forEach(f => f()); if (cv) stop(); }

  /** Runs fn(progress 0..1, seconds) for dur seconds, after a delay. */
  function act(delay, dur, fn, end) { acts.push({ t: -delay, dur, fn, end }); wake(); }
  const at = (delay, fn) => act(delay, 0, null, fn);
  function step(dt) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, Hh);
    const list = acts; // clear() swaps the array, so a celebration that is cleared part-way stops here
    for (const a of list) {
      if (acts !== list && !acts.includes(a)) continue;
      a.t += dt; if (a.t < 0) continue;
      if (a.fn) { g.save(); a.fn(a.dur ? cl(a.t / a.dur) : 1, Math.min(a.t, a.dur)); g.restore(); }
      if (a.t >= a.dur) { a.dead = true; if (a.end) a.end(); }
    }
    acts = acts.filter(a => !a.dead);
    for (const p of bits) draw(p, dt);
    bits = bits.filter(p => p.l > 0 && p.y < Hh + 60);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  // ------------------------------------------------------------ pieces
  const sprites = {};
  function sprite(e, s) { // an emoji drawn once at a fixed size, then stamped
    const k = e + s; if (sprites[k]) return sprites[k];
    const c = document.createElement('canvas'), n = Math.ceil(s * 1.4 * 2); c.width = c.height = n;
    const x = c.getContext('2d'); x.font = s * 2 + 'px "Apple Color Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(e, n / 2, n / 2 + s * .1);
    return sprites[k] = c;
  }
  function stamp(e, s, x, y, k, rot) { const c = sprite(e, s), w = c.width / 2 * k; g.save(); g.translate(x, y); g.rotate(rot || 0); g.drawImage(c, -w / 2, -w / 2, w, w); g.restore(); }
  function draw(p, dt) {
    p.l -= dt; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d + p.gr * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt;
    if (p.l <= 0) return;
    g.globalAlpha = Math.min(1, p.l / p.fade);
    if (p.k === 'spark') { g.globalCompositeOperation = 'lighter'; g.strokeStyle = p.c; g.lineWidth = p.s; g.lineCap = 'round'; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * .045, p.y - p.vy * .045); g.stroke(); g.globalCompositeOperation = 'source-over'; return; }
    if (p.k === 'emoji') { stamp(p.c, 26, p.x, p.y, p.s, p.a); return; }
    p.x += Math.sin(p.a * .7 + p.s) * 22 * dt; // paper flutters as it falls
    g.save(); g.translate(p.x, p.y); g.rotate(p.a * .5); g.scale(1, Math.cos(p.a * 1.3)); g.fillStyle = p.c;
    if (p.k === 'dot') { g.beginPath(); g.arc(0, 0, p.s * .5, 0, TAU); g.fill(); } else g.fillRect(-p.s / 2, -p.s * .3, p.s, p.s * .6);
    g.restore();
  }
  const many = n => Math.round(n * (H.low() ? .5 : 1));
  function put(k, x, y, vx, vy, o) { if (bits.length < 420) bits.push(Object.assign({ k, x, y, vx, vy, gr: 520, drag: 1.5, a: R(0, TAU), va: R(-9, 9), s: R(8, 14), l: R(2, 3.2), fade: .6, c: pick(COL) }, o)); }
  /** Paper from a point: angle in radians (up = -PI/2), spread either side. */
  function confetti(x, y, n, ang, spread, spd, cols) {
    for (let i = many(n); i--;) { const a = ang + R(-spread, spread), v = spd * R(.45, 1); put(Math.random() < .3 ? 'dot' : 'paper', x, y, Math.cos(a) * v, Math.sin(a) * v, { c: pick(cols || COL) }); }
    wake();
  }
  function cannons(n, cols) { const v = Math.min(1900, Hh * 1.75 + 300); confetti(-10, Hh * .8, n, -1.12, .28, v, cols); confetti(W + 10, Hh * .8, n, Math.PI + 1.12, .28, v, cols); H.sfx('popper'); }
  function rain(n, cols, secs) { for (let i = 0; i < 8; i++) at(i * secs / 8, () => { for (let j = many(n / 8); j--;) put('paper', R(0, W), -20, R(-30, 30), R(60, 200), { gr: 170, drag: .6, l: 5, c: pick(cols || COL) }); }); }
  function sparks(x, y, n, spd, cols, gr) { for (let i = many(n); i--;) { const a = R(0, TAU), v = spd * R(.35, 1); put('spark', x, y, Math.cos(a) * v, Math.sin(a) * v, { gr: gr == null ? 260 : gr, drag: 2.4, s: R(2, 3.6), l: R(.5, 1.1), fade: .5, c: pick(cols || GOLD) }); } wake(); }
  function firework(delay, x, y, cols) {
    const x0 = x + R(-40, 40);
    act(delay, .5, k => { const e = outC(k), px = x0 + (x - x0) * e, py = Hh + (y - Hh) * e; g.globalCompositeOperation = 'lighter'; g.strokeStyle = '#ffe9a8'; g.lineWidth = 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(px, py); g.lineTo(px + (x0 - x) * .06, py + 34 * (1 - k) + 6); g.stroke(); },
      () => { ring(x, y, 110, cols[0]); for (const s of [330, 200]) sparks(x, y, 34, s * 1.6, cols, 160); H.sfx('firework'); });
  }
  function ring(x, y, r, c, delay) { act(delay || 0, .5, k => { g.globalAlpha = (1 - k) * .8; g.strokeStyle = c || '#fff'; g.lineWidth = 10 * (1 - k) + 1; g.beginPath(); g.arc(x, y, r * outC(k) + 4, 0, TAU); g.stroke(); }); }
  function flash(a) { if (H.calm()) return; act(0, .3, k => { g.globalAlpha = a * (1 - k); g.fillStyle = '#fff6d8'; g.fillRect(0, 0, W, Hh); }); }
  function rays(x, y, r, t, al) {
    g.save(); g.translate(x, y); g.globalAlpha = al;
    let s = g.createRadialGradient(0, 0, 0, 0, 0, r); s.addColorStop(0, 'rgba(60,24,0,.8)'); s.addColorStop(.6, 'rgba(60,24,0,.55)'); s.addColorStop(1, 'rgba(60,24,0,0)'); g.fillStyle = s; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    s = g.createRadialGradient(0, 0, 0, 0, 0, r); s.addColorStop(0, 'rgba(255,226,120,.95)'); s.addColorStop(1, 'rgba(255,190,40,0)'); g.fillStyle = s; g.rotate(t * .7); g.beginPath();
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.moveTo(0, 0); g.arc(0, 0, r, a, a + TAU / 24); } g.fill(); g.restore();
  }
  function num(s, x, y, px) { g.save(); g.font = '700 ' + px + 'px Fredoka, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'ltr'; g.lineJoin = 'round'; g.lineWidth = px * .22; g.strokeStyle = '#5a2408'; g.strokeText(s, x, y); g.fillStyle = '#ffe27a'; g.fillText(s, x, y); g.restore(); }

  // ------------------------------------------------------------ page elements (scale / translate, so they add to any transform already there)
  const mid = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; };
  const shown = el => !!(el && el.isConnected && el.getClientRects().length);
  function style(el, p) { undo.push(() => { el.style[p] = ''; }); }
  function pop(el, delay, amt, dur) { if (!el) return; style(el, 'scale'); act(delay || 0, dur || .6, (k, t) => { el.style.scale = 1 + amt * Math.exp(-5 * t) * Math.sin(16 * t); }, () => { el.style.scale = ''; }); }
  function shake(el, px, delay) { if (!el || H.calm()) return; style(el, 'translate'); act(delay || 0, .4, k => { const a = px * (1 - k); el.style.translate = R(-a, a) + 'px ' + R(-a, a) + 'px'; }, () => { el.style.translate = ''; }); }
  function pulse(el, delay, n) { if (!el) return; style(el, 'scale'); act(delay, n * .8, (k, t) => { el.style.scale = 1 + .05 * Math.pow(Math.sin(t / .8 * Math.PI), 2); }, () => { el.style.scale = ''; }); }
  /** Counts a number up in an element. Stops if something else writes there. */
  function count(el, from, to, delay, dur, fmt) {
    let mine = fmt(from), off = false, tick = 0; el.textContent = mine; const seen = () => window.I18N && I18N.src ? I18N.src(el) : el.textContent;
    undo.push(() => { if (!off && seen() === mine) el.textContent = fmt(to); });
    act(delay, dur, (k, t) => { if (off) return; if (seen() !== mine) { off = true; return; } const s = fmt(Math.round(from + (to - from) * outC(k))); if (s !== mine) { el.textContent = mine = s; if (t - tick > .06) { tick = t; H.sfx('count', k); } } }, () => { if (!off) { el.textContent = mine = fmt(to); off = true; } });
  }
  /** A big word across the screen that bounces in and leaves. It is a page element, so it gets translated. */
  function banner(text, top, secs) {
    const e = document.createElement('div'); e.className = 'fxWord'; e.textContent = text; e.style.top = top; e.style.scale = 0; document.body.appendChild(e);
    undo.push(() => e.remove());
    act(0, secs, (k, t) => { const out = cl((t - secs + .22) / .22); e.style.scale = Math.max(0, spring(t * 1.1)) * (1 - out * .4); e.style.opacity = 1 - out; e.style.rotate = Math.sin(t * 7) * 3 * Math.exp(-2 * t) + 'deg'; }, () => e.remove());
  }
  /** Pictures that burst out of a point, then fly to a target one after another. */
  function fly(icon, x, y, to, n, delay, each) {
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + R(-.3, .3), r = R(40, 80), bx = x + Math.cos(a) * r, by = y + Math.sin(a) * r, sp = R(-3, 3);
      act(delay + i * .045, .85, k => {
        const b = outC(cl(k / .35)), f = Math.pow(cl((k - .35) / .65), 2), T = to(), px = x + (bx - x) * b, py = y + (by - y) * b;
        stamp(icon, 26, px + (T.x - px) * f + Math.sin(f * Math.PI) * (bx - x) * .8, py + (T.y - py) * f, .35 + .65 * b - .35 * f, sp * k);
      }, () => { const T = to(); sparks(T.x, T.y, 4, 160); if (each) each(i); });
    }
  }

  // ------------------------------------------------------------ the celebrations
  /** Lucky spin. o: wheel, pill (balance), msg, card, i, n (wedge and count), icon, amount (acorns, or how many of a power-up), acorns, before, after, big */
  function spin(o) {
    clear(); const cols = o.big ? GOLD : COL, step = 360 / o.n, low = H.low();
    const lit = document.createElement('div'), dim = document.createElement('div'), a0 = o.i * step, a1 = a0 + step; // the winning slice flashes, the others go dark; both turn with the wheel
    lit.className = dim.className = 'fxWedge';
    lit.style.background = `conic-gradient(transparent ${a0}deg,#fff ${a0}deg ${a1}deg,transparent ${a1}deg)`;
    dim.style.background = `conic-gradient(rgba(50,20,0,.6) ${a0}deg,transparent ${a0}deg ${a1}deg,rgba(50,20,0,.6) ${a1}deg)`;
    o.wheel.append(dim, lit); undo.push(() => { lit.remove(); dim.remove(); });
    const calm = H.calm(), end = o.big ? 3.3 : 2.7;
    act(0, end, (k, t) => { lit.style.opacity = calm ? .3 * cl(1 - t) : .75 * Math.pow(Math.cos(t * 9), 2) * cl(1.3 - t); dim.style.opacity = cl(t * 6) * cl((end - t) * 4); }, () => { lit.remove(); dim.remove(); });
    const wrap = o.wheel.parentNode, c = mid(wrap); if (!c.w) return;
    pop(wrap, 0, .09, .8); shake(o.card, o.big ? 9 : 4); pop(o.msg, .15, .22, .8);
    const ex = c.x, ey = c.y - c.w * .32; // the winning slice sits under the pointer
    sparks(ex, ey, 26, 480, GOLD); ring(ex, ey, 90, '#fff');
    // the prize jumps out of the slice, spins once and lands in the middle on turning rays
    const t0 = .3, hold = o.big ? 1.9 : 1.3;
    act(t0, hold + .35, (k, t) => {
      const e = Math.min(1.12, spring(t)), out = cl((t - hold) / .35), y = ey + (c.y - ey) * cl(t * 3.4), s = Math.max(0, e) * (1 - out);
      rays(c.x, c.y, c.w * .62 * Math.min(1, e), t, cl(t * 5) * (1 - out));
      stamp(o.icon, 92, c.x, y - 26 + Math.sin(t * 5) * 4, s, (1 - outC(cl(t * 1.6))) * -TAU);
      num((o.acorns ? '+' : '×') + Math.round(o.acorns ? o.amount * outC(cl((t - .1) / .6)) : o.amount), c.x, y + 52, 46 * s + .1);
    });
    at(t0, () => { H.sfx(o.big ? 'jackpot' : 'reveal'); H.buzz(o.big ? 60 : 35); });
    at(t0 + .12, () => { confetti(c.x, c.y, o.big ? 70 : 45, -Math.PI / 2, Math.PI, 760, cols); ring(c.x, c.y, c.w * .7, '#ffd34a'); flash(o.big ? .3 : .2); cannons(o.big ? 55 : 32, cols); });
    if (o.big) { at(t0, () => banner('Jackpot!', 'calc(var(--st,0px) + 7%)', 2.4)); firework(.7, W * .2, Hh * .2, GOLD); firework(1, W * .8, Hh * .16, COL); firework(1.35, W * .5, Hh * .1, GOLD); rain(low ? 40 : 90, GOLD, 2); }
    if (o.acorns && shown(o.pill)) { // then the acorns fly into the balance
      const n = Math.min(18, 7 + Math.round(o.amount / 14)), go = t0 + hold;
      const b = o.pill.querySelector('b') || o.pill; count(b, o.before, o.after, go + .75, n * .045 + .35, v => v.toLocaleString());
      fly('🌰', c.x, c.y - 20, () => shown(o.pill) ? mid(o.pill) : c, n, go, i => { if (i % 3 === 0) { pop(o.pill, 0, .2, .3); H.buzz(10); } if (i === n - 1) H.sfx('coin'); });
    } else at(t0 + hold + .2, () => { sparks(c.x, c.y, 30, 420, cols); ring(c.x, c.y, 80, '#fff'); });
  }
  /** The moment the finish line is crossed. */
  function cross(o) {
    clear(); wake(); cannons(o.race ? 30 : 42); flash(.3); H.buzz(35);
    if (o.word) banner(o.word, '24%', o.secs || 1.4);
    if (!o.race) { firework(.15, W * .25, Hh * .3, COL); firework(.5, W * .75, Hh * .24, GOLD); }
  }
  /** The end-of-level card. o: card, stars (element), n, final, again, title, boss */
  function card(o) {
    if (!shown(o.card)) return; wake();
    const line = window.I18N ? I18N.src(o.final) : o.final.textContent, m = /\d[\d,]*/.exec(line); // whatever the line says, its first number counts up
    if (m) { const to = +m[0].replace(/,/g, ''); if (to) count(o.final, 0, to, .25, Math.min(1.1, .3 + to / 60), v => line.replace(m[0], v.toLocaleString())); }
    [...o.stars.querySelectorAll('b')].forEach((b, i) => {
      b.style.animation = 'none'; b.style.scale = 0; const d = .4 + i * .38; undo.push(() => { b.style.scale = b.style.rotate = b.style.opacity = ''; });
      act(d, .24, k => { const e = k * k; b.style.scale = 4 - 3 * e; b.style.opacity = cl(k * 3); b.style.rotate = (1 - e) * -200 + 'deg'; }, () => {
        b.style.scale = b.style.rotate = b.style.opacity = ''; const p = mid(b); sparks(p.x, p.y, 22, 420); ring(p.x, p.y, 60, '#ffd34a'); pop(b, 0, .35, .5); shake(o.card, 3 + i * 2); H.sfx('star', i); H.buzz(15 + i * 12);
      });
    });
    const done = .4 + o.n * .38 + .25;
    if (o.n === 3) at(done, () => { H.sfx('jackpot'); cannons(45, GOLD); rain(70, GOLD, 1.6); firework(.1, W * .18, Hh * .16, GOLD); firework(.45, W * .82, Hh * .13, COL); firework(.8, W * .5, Hh * .08, GOLD); });
    if (o.boss) drop('👑', o.title, .2);
    pulse(o.again, done + .6, 4);
  }
  /** A big picture falls in, bounces above an element and stays a moment. */
  function drop(icon, el, delay) {
    const secs = 2.4; act(delay, secs, (k, t) => { const c = mid(el), y1 = Math.max(56, c.y - c.h / 2 - 34), f = cl(t / .32), y = t < .32 ? -80 + (y1 + 80) * f * f : y1 - Math.abs(Math.sin((t - .32) * 9)) * 46 * Math.exp(-3.4 * (t - .32)), out = cl((secs - t) / .3); g.globalAlpha = out; rays(c.x, y, 105 * cl((t - .3) * 5), t, out * .9); stamp(icon, 78, c.x, y, 1, Math.sin(t * 6) * .12); });
    at(delay + .32, () => { const c = mid(el); sparks(c.x, Math.max(56, c.y - 50), 34, 520); H.sfx('slam'); H.buzz(50); });
  }
  /** Race results. rank 1 gets the trophy and fireworks, 2 and 3 a medal. */
  function race(rank, title) {
    if (!rank || rank > 3 || !shown(title)) return; clear(); wake();
    drop(['🏆', '🥈', '🥉'][rank - 1], title, .1); pop(title, .42, .25, .8);
    if (rank === 1) { H.sfx('jackpot'); at(.4, () => { cannons(55); flash(.3); }); at(1.4, () => cannons(35, GOLD)); [[.5, .2, .2], [.8, .8, .15], [1.2, .5, .1], [1.7, .25, .14], [2, .75, .2]].forEach((f, i) => firework(f[0], W * f[1], Hh * f[2], i % 2 ? COL : GOLD)); rain(80, null, 2.4); }
    else at(.4, () => cannons(26));
  }
  /** A claimed reward: acorns spill from the button that was tapped. */
  function reward(n, icon, big) {
    const x = tap.x || innerWidth / 2, y = tap.y || innerHeight / 2; wake();
    confetti(x, y, big ? 60 : 24, -Math.PI / 2, big ? 1.3 : .9, big ? 900 : 620, big ? GOLD : COL); ring(x, y, big ? 110 : 60, '#ffd34a');
    for (let i = many(Math.min(16, 5 + n / 15)); i--;) put('emoji', x, y, R(-260, 260), R(-620, -300), { c: icon && i % 5 === 0 ? icon : '🌰', gr: 1300, drag: .3, s: R(.6, 1), l: R(.9, 1.4), va: R(-6, 6) });
    const nx = Math.max(70, Math.min(innerWidth - 70, x)); act(0, 1.3, (k, t) => { g.globalAlpha = cl((1 - k) * 4); num('+' + n, nx, y - 40 - 70 * outC(k), 38 * Math.max(.01, spring(t * 1.3))); });
    if (big) cannons(30, GOLD); H.buzz(big ? 35 : 20);
  }
  /** The moment a boss goes down, mid-run: quick, and clear of the track. */
  function boss() { wake(); cannons(34, GOLD); firework(.1, W * .2, Hh * .2, GOLD); firework(.4, W * .8, Hh * .18, COL); }

  window.FX = { init: h => Object.assign(H, h), clear, spin, cross, card, race, reward, boss, _step: step, _n: () => bits.length + acts.length };
})();
