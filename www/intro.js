/* Acorn Rush: the animated opening.
 *
 * The phone first shows a still picture (iOS allows nothing else): "Powered by" and the Abdali Tech logo on black.
 * This file paints the same picture in the same place, takes the still one away, and brings it to life:
 * the red ring glows, opens like a tunnel, and Nutmeg sleds out of it.
 *
 *   First opening after an install or a new VERSION: Nutmeg's slope and the game's name, then the menu (about 3.7 s, a tap skips).
 *   Every other opening: the ring opens straight onto the menu, which can be tapped while Nutmeg is still flying past.
 *   Nobody waits for it before the game has loaded: the still picture covers the loading, as it always did.
 *
 * Moved from JavaScript, not CSS animations: those don't play on phones with Reduce Motion on.
 * It must never keep the game from showing: any error, a failed start or a timeout removes it (see kill).
 * Pictures: www/img/studio.webp and www/img/ride.webp, both written by art/icon/make.py. SHOT, LOGO and RIDE must match it.
 */
(function () {
  'use strict';
  const VERSION = '1', KEY = 'acorn-intro';                 // raise VERSION to show the long opening once more
  const SHOT = { size: 2732, w: 1220, h: 560 };             // studio.webp is the middle of the 2732 px still picture
  const LOGO = { x: 1409, y: 1396, r: 50 };                 // the red ring in that still picture
  const RIDE = { n: 12, cols: 4, w: 672, h: 832, fps: 14 }; // Nutmeg's riding loop
  const TAU = Math.PI * 2, SLOPE = -.46;
  const cl = x => x < 0 ? 0 : x > 1 ? 1 : x, seg = (t, a, b) => cl((t - a) / (b - a)), R = (a, b) => a + Math.random() * (b - a);
  const outC = x => 1 - Math.pow(1 - x, 3), inC = x => x * x * x, io = x => x * x * (3 - 2 * x);
  const back = x => 1 + 2.7 * Math.pow(x - 1, 3) + 1.7 * Math.pow(x - 1, 2);

  let cv, g, W = 0, H = 0, dpr = 1, raf = 0, last = 0, t = 0, wave = 0, painted = 0, shown = false, dead = false, started = false, going = false, exitAt = -1;
  let long = true, leaves = [], trees = [], dashes = [];
  const studio = new Image(), ride = new Image();
  let studioOK = false, rideOK = false;

  function hideStill() {
    if (shown) return; shown = true;
    try { const C = window.Capacitor; if (C && C.isNativePlatform && C.isNativePlatform()) C.registerPlugin('SplashScreen').hide({ fadeOutDuration: 0 }); } catch (e) {}
  }
  function kill() {
    if (dead) return; dead = true;
    cancelAnimationFrame(raf); removeEventListener('resize', size);
    if (cv) cv.remove();
    hideStill();
  }
  function size() {
    dpr = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }

  // ------------------------------------------------------------ the still picture, alive
  const K = () => Math.max(W, H) / SHOT.size;                // "aspect fill", like the phone does it
  const ring = () => ({ x: W / 2 + (LOGO.x - SHOT.size / 2) * K(), y: H / 2 + (LOGO.y - SHOT.size / 2) * K(), r: LOGO.r * K() });
  function halo(x, y, r, a) {
    if (a <= 0) return;
    const q = g.createRadialGradient(x, y, r * .9, x, y, r * 3.4);
    q.addColorStop(0, `rgba(255,70,95,${.75 * a})`); q.addColorStop(.25, `rgba(225,25,60,${.38 * a})`); q.addColorStop(1, 'rgba(160,0,30,0)');
    g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = q;
    g.beginPath(); g.arc(x, y, r * 3.4, 0, TAU); g.arc(x, y, r * .95, 0, TAU, true); g.fill(); g.restore();
  }
  function studioShot(glow) {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const k = K(), c = ring();
    if (studioOK) g.drawImage(studio, W / 2 - SHOT.w * k / 2, H / 2 - SHOT.h * k / 2, SHOT.w * k, SHOT.h * k);
    halo(c.x, c.y, c.r, glow);
  }
  /** Draws fn everywhere except inside the circle, so whatever is already below shows through it. */
  function outside(x, y, r, fn) {
    if (r <= 0) return fn();
    g.save(); g.beginPath(); g.rect(0, 0, W, H); g.arc(x, y, Math.max(0, r), 0, TAU, true); g.clip('evenodd'); fn(); g.restore();
  }
  function rim(x, y, r, a) {
    if (a <= 0) return;
    const w = Math.max(2, r * .06);
    g.save(); g.globalAlpha = a; g.lineWidth = w * 3.2; g.strokeStyle = 'rgba(230,30,65,.35)'; g.beginPath(); g.arc(x, y, r + w, 0, TAU); g.stroke();
    g.lineWidth = w * 1.7; g.strokeStyle = 'rgba(255,60,90,.7)'; g.beginPath(); g.arc(x, y, r + w * .5, 0, TAU); g.stroke();
    g.lineWidth = w * .7; g.strokeStyle = '#fff1f2'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.restore();
  }
  const far = (x, y) => Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) * 1.08;

  // ------------------------------------------------------------ Nutmeg's slope
  const U = () => Math.min(W, H * .6);
  function seed() {
    trees = []; dashes = [];
    for (let i = 0; i < 9; i++) trees.push({ x: i / 9, s: R(.75, 1.25), c: ['#e8452a', '#ffb52e', '#d9341c', '#ff8a1f'][i % 4] });
    for (let i = 0; i < 26; i++) dashes.push({ x: Math.random(), y: Math.random(), l: R(.05, .16), c: i % 3 ? 'rgba(255,255,255,.22)' : 'rgba(150,40,0,.20)' });
  }
  const wrap = (x, s) => ((x + s) % 1 + 1) % 1;              // the world slides up and to the right, past the sled
  function slope(s) {
    const u = U(), D = Math.hypot(W, H) * 1.3;
    let q = g.createLinearGradient(0, 0, 0, H);
    q.addColorStop(0, '#2f8fee'); q.addColorStop(.55, '#8fd2ff'); q.addColorStop(1, '#d8f1ff');
    g.fillStyle = q; g.fillRect(0, 0, W, H);
    // speed lines in the sky
    g.save(); g.translate(W / 2, H * .3); g.rotate(SLOPE); g.fillStyle = 'rgba(255,255,255,.38)';
    for (let i = 0; i < 9; i++) {
      const x = (wrap(i * .37, s * (.7 + i % 3 * .25)) - .5) * D, y = (i * .618 % 1 - .6) * H * .8, l = u * (.35 + i % 4 * .12);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y - 1.6); g.lineTo(x + l, y + 1.6); g.fill();
    }
    g.restore();
    // two rows of far hills
    [['#ffd27a', .10, .10, .56], ['#ffb04a', .16, .13, .63]].forEach(([c, v, h, y]) => {
      g.fillStyle = c; g.beginPath(); g.moveTo(-9, H);
      for (let x = -9; x <= W + 18; x += 9) { const p = x / u * 3 - s * v * 20; g.lineTo(x, H * y - (x - W / 2) * .16 - (Math.sin(p) + Math.sin(p * .53 + 2) * .7) * u * h * .5); }
      g.lineTo(W + 18, H); g.fill();
    });
    // the run itself
    g.save(); g.translate(W / 2, H * .575); g.rotate(SLOPE);
    for (const a of trees) {
      const x = (wrap(a.x, s * .55) - .5) * D, z = u * .15 * a.s;
      g.save(); g.translate(x, u * .012); g.rotate(-SLOPE * .8);
      g.fillStyle = '#8a4a1e'; g.fillRect(-z * .09, -z * .8, z * .18, z * .9);
      g.fillStyle = a.c; for (const [cx, cy, cr] of [[0, -1.25, .55], [-.42, -.92, .4], [.42, -.92, .4]]) { g.beginPath(); g.arc(z * cx, z * cy, z * cr, 0, TAU); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(-z * .16, -z * 1.42, z * .2, 0, TAU); g.fill();
      g.restore();
    }
    q = g.createLinearGradient(0, 0, 0, H * .7); q.addColorStop(0, '#ff9420'); q.addColorStop(.45, '#f3700f'); q.addColorStop(1, '#d9500a');
    g.fillStyle = q; g.fillRect(-D, 0, D * 2, D);
    g.fillStyle = '#ffc04d'; g.fillRect(-D, 0, D * 2, u * .03);
    for (const d of dashes) {
      const x = (wrap(d.x, s * (.8 + d.y * .9)) - .5) * D, y = u * .06 + d.y * d.y * H * .75, h = u * (.006 + d.y * .014);
      g.fillStyle = d.c; g.beginPath(); g.ellipse(x, y, u * d.l * (1 + d.y), h, 0, 0, TAU); g.fill();
    }
    g.restore();
  }
  function nutmeg(x, y, w, rot, shadow) {
    if (!rideOK) return;
    const f = Math.floor(wave * RIDE.fps) % RIDE.n, h = w * RIDE.h / RIDE.w;
    g.save(); g.translate(x, y);
    if (shadow > 0) { g.save(); g.translate(w * .06, h * .37); g.rotate(-.62); g.fillStyle = `rgba(120,30,0,${.28 * shadow})`; g.beginPath(); g.ellipse(0, 0, w * .5, w * .13, 0, 0, TAU); g.fill(); g.restore(); }
    g.rotate(rot);
    g.drawImage(ride, f % RIDE.cols * RIDE.w, Math.floor(f / RIDE.cols) * RIDE.h, RIDE.w, RIDE.h, -w / 2, -h / 2, w, h);
    g.restore();
  }
  const LEAF = ['#ff5a1f', '#ffc21f', '#e03a1a', '#ffe066', '#ff8a1f'];
  function spray(x, y, n, pow) {
    const u = U();
    for (let i = 0; i < n && leaves.length < 140; i++) {
      const a = SLOPE + R(-.55, .45), v = u * R(.5, 1.5) * pow;
      leaves.push({ x: x + R(-.05, .05) * u, y: y + R(-.05, .05) * u, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: u * R(.012, .026), a: R(0, 6), w: R(-9, 9), l: R(.7, 1.3), c: LEAF[i % 5] });
    }
  }
  function fall(dt) {
    const u = U();
    for (const p of leaves) {
      p.l -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += u * 1.3 * dt; p.a += p.w * dt;
      g.save(); g.globalAlpha = cl(p.l * 3); g.translate(p.x, p.y); g.rotate(p.a); g.scale(1, .35 + .65 * Math.abs(Math.sin(p.a * 1.3)));
      g.fillStyle = p.c; g.beginPath(); g.moveTo(-p.r * 1.5, 0); g.quadraticCurveTo(0, -p.r * 1.5, p.r * 1.5, 0); g.quadraticCurveTo(0, p.r * 1.5, -p.r * 1.5, 0); g.fill(); g.restore();
    }
    leaves = leaves.filter(p => p.l > 0);
  }
  /** The game's name, one bouncing letter at a time. Stays in English in every language, like the app's name. */
  function title(s, away) {
    const text = 'Acorn Rush', u = U(), px = u * .165;
    g.save(); g.font = `700 ${px}px Fredoka, system-ui, sans-serif`; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.lineJoin = 'round'; g.direction = 'ltr';
    const x0 = W / 2 - g.measureText(text).width / 2, y0 = H * .815, at = [];
    for (let i = 0; i < text.length; i++) at.push(x0 + g.measureText(text.slice(0, i)).width);
    for (const pass of [0, 1]) for (let i = 0; i < text.length; i++) {
      const k = seg(s, i * .045, i * .045 + .42); if (k <= 0 || text[i] === ' ') continue;
      const w = g.measureText(text[i]).width, hop = Math.sin(Math.max(0, s - .7) * 5.5 - i * .55) * px * .05 * seg(s, .7, 1);
      g.save(); g.globalAlpha = cl(k * 4) * (1 - away); g.translate(at[i] + w / 2, y0 - (1 - back(k)) * -px * 1.6 + hop + away * px * 2); g.rotate((1 - outC(k)) * (i % 2 ? .5 : -.5));
      if (!pass) { g.strokeStyle = '#a8370a'; g.lineWidth = px * .2; g.strokeText(text[i], -w / 2, px * .035); }
      else { g.fillStyle = '#fff'; g.fillText(text[i], -w / 2, 0); }
      g.restore();
    }
    g.restore();
  }

  // ------------------------------------------------------------ the two openings
  const T = { swell: .8, open: 1.42, name: 1.2, leave: 3 };
  function drawLong(dt) {
    const c = ring(), u = U(), hx = W / 2, hy = H * .44, big = u * .74;
    if (exitAt < 0 && t > T.leave) leave();
    const e = exitAt < 0 ? 0 : t - exitAt, go = seg(e, .16, .55), hole = inC(seg(e, .2, .68));
    const p = seg(t, T.swell, T.open), r = c.r * (1 + .12 * io(seg(t, .1, T.swell))) + inC(p) * far(c.x, c.y);
    const slide = wave * .62 + inC(go) * .25;
    const scene = () => {
      if (p > 0) {
        slope(slide);
        const j = back(seg(t, T.swell + .12, T.swell + .8)), crouch = io(seg(e, 0, .16)) * (1 - go), w = big * Math.max(.02, j) * (1 + .5 * inC(go));
        const x = c.x + (hx - c.x) * j + crouch * u * .07 - inC(go) * W * 1.35, y = c.y + (hy - c.y) * j - crouch * u * .05 + inC(go) * H * .5 + Math.sin(wave * 9) * u * .008;
        if (t > T.swell + .35) spray(x + w * .3, y + w * .32, go > 0 ? 5 : Math.random() < .55 ? 1 : 0, go > 0 ? 1.3 : 1);
        title(t - T.name, seg(e, .05, .3));
        nutmeg(x, y, w, Math.sin(wave * 4.5) * .025 + crouch * .12 - inC(go) * .12, cl(j) * (1 - go));
        fall(dt);
      }
      if (p < 1) {
        outside(c.x, c.y, p > 0 ? r : 0, () => studioShot(io(seg(t, 0, T.swell)) * (.8 + .2 * Math.sin(wave * 16))));
        if (t > .1) rim(c.x, c.y, r, seg(t, .1, .4) * (1 - p * p));
      }
    };
    if (hole > 0) { const rr = hole * far(W * .3, H * .6); outside(W * .3, H * .6, rr, scene); rim(W * .3, H * .6, rr, cl(hole * 9) * (1 - hole)); } else scene();
    if (e >= .7) kill();
  }
  function drawShort(dt) {
    const c = ring(), u = U(), p = seg(t, .16, .62), r = c.r * (1 + .12 * seg(t, 0, .16)) + inC(p) * far(c.x, c.y);
    if (p < 1) { outside(c.x, c.y, p > 0 ? r : 0, () => studioShot(seg(t, 0, .16))); rim(c.x, c.y, r, seg(t, 0, .12) * (1 - p * p)); }
    const j = outC(seg(t, .16, .56)), go = inC(seg(t, .5, 1.1));
    if (t > .16 && go < 1) {
      const w = u * .74 * Math.max(.02, j) * (1 + .5 * go), x = c.x + (W * .5 - c.x) * j - go * W * 1.35, y = c.y + (H * .44 - c.y) * j + go * H * .5;
      if (j > .3) spray(x + w * .3, y + w * .32, 3, 1.2);
      nutmeg(x, y, w, -.12 * go, 0);
    }
    fall(dt);
    if (t > 1.1 && !leaves.length || t > 2.4) kill();
  }
  function leave() { exitAt = t; cv.style.pointerEvents = 'none'; }

  function frame(now) {
    raf = 0; if (dead) return;
    try {
      const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
      if (W !== innerWidth || H !== innerHeight) size();
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      if (going) { t += dt; wave += dt; if (long) drawLong(dt); else drawShort(dt); }
      else {
        studioShot(0);
        if (studioOK && ++painted > 2) { hideStill(); if (started && rideOK) begin(); } // two frames are on the glass: the swap can't be seen
      }
    } catch (e) { kill(); }
    if (!dead) raf = requestAnimationFrame(frame);
  }
  function begin() {
    going = true; t = wave = 0;
    if (!long) cv.style.pointerEvents = 'none';               // the menu works from the first moment
    try { localStorage.setItem(KEY, VERSION); } catch (e) {}
  }

  try {
    try { long = localStorage.getItem(KEY) !== VERSION; } catch (e) {}
    cv = document.createElement('canvas'); cv.id = 'intro'; cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9000;touch-action:none'; // over everything except the start-up error screen
    document.body.appendChild(cv); g = cv.getContext('2d'); size(); seed(); addEventListener('resize', size);
    cv.addEventListener('pointerdown', () => { if (going && long && exitAt < 0 && t > T.open) leave(); else if (going && long && exitAt < 0) T.leave = T.open; });
    studio.onload = () => { studioOK = true; }; ride.onload = () => { rideOK = true; };
    studio.onerror = ride.onerror = kill;
    studio.src = 'img/studio.webp'; ride.src = 'img/ride.webp';
    if (document.fonts && document.fonts.load) document.fonts.load('700 40px Fredoka').catch(() => {});
    addEventListener('load', () => { if (!window.__gameStarted) kill(); }); // the game didn't start: show its message
    setTimeout(() => { if (!going) kill(); }, 8000);
    last = performance.now(); studioShot(0); raf = requestAnimationFrame(frame);
  } catch (e) { kill(); }

  /** The game calls this when it is ready. False means there is no opening, and the game takes the still picture away itself. */
  window.INTRO = { ready() { if (dead) return false; started = true; setTimeout(kill, 7000); return true; } };
})();
