/* Acorn Rush: ads (Google AdMob) and in-app purchases.
 *
 * Everything you need to change before release is in CONFIG below.
 * The game talks to this file only through window.NM, so the game still runs in a
 * plain browser: there NM.native is false, ads are off and the Premium tab says
 * "get the app". Add ?sim to the URL in a browser to fake ads and purchases for testing.
 */
(function () {
  'use strict';

  // ------------------------------------------------------------------ CONFIG
  const CONFIG = {
    // true = Google's test ads. Set to false ONLY for the release build, after you
    // have put your own unit IDs below. Never click your own live ads.
    testAds: false,
    ads: {
      android: {
        // Acorn Rush (Android) in Sanad's AdMob account
        rewarded: 'ca-app-pub-1924220642902411/7643889868',
        interstitial: 'ca-app-pub-1924220642902411/8315486478',
      },
      ios: {
        // Acorn Rush (iOS) in Sanad's AdMob account
        rewarded: 'ca-app-pub-1924220642902411/4386657787',
        interstitial: 'ca-app-pub-1924220642902411/6613879223',
      },
    },
    // Interstitial pacing: at most one every N finished runs, and not more often than minGapSec.
    interstitialEveryRuns: 3,
    interstitialMinGapSec: 120,
    interstitialFirstAfterRuns: 4, // let new players settle in first
    // Shown in Settings and under the Club offer (Apple requires both links inside the app).
    links: {
      privacy: 'https://alabdalitech.com/acorn-rush/privacy', // public privacy policy page; its button is hidden if this is empty
      terms: 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/', // Apple's standard licence
      support: 'info@alabdalitech.com', // public support email; Contact us and Report are hidden if this is empty
    },
    freeAcornsPerAd: 750,
    freeAcornAdsPerDay: 5,

    // In-app products. Create the SAME ids in App Store Connect and Google Play Console.
    // type: 'consumable' (buy many times) or 'non-consumable' (buy once, restorable).
    // price is only a fallback label; the real local price comes from the store.
    products: [
      // section: deals | legend | packs | gems | power | club   (sets where it shows in the Premium tab)
      { id: 'remove_ads',    type: 'non-consumable', section: 'deals', title: 'Remove ads',       desc: 'No ads between runs, video rewards without the video, energy twice as fast, Sunrise scarf and trail', price: '$4.99', icon: 'noads', tag: 'Great value' },
      { id: 'mega_bundle',   type: 'non-consumable', section: 'deals', title: 'Mega bundle',       desc: 'All 4 cosmetic packs, the Trail pack, Golden acorn and Remove ads', price: '$14.99', icon: 'mega', tag: 'Best deal' },
      { id: 'starter_pack',  type: 'non-consumable', section: 'deals', title: 'Starter pack',     desc: '10,000 acorns, 100 diamonds and 3 of every power-up', price: '$1.99', icon: 'starter', tag: 'One time' },
      { id: 'golden_acorn',  type: 'non-consumable', section: 'deals', title: 'Golden acorn',     desc: 'Every acorn you collect counts double, forever', price: '$4.99', icon: 'golden' },
      { id: 'dragon_pack',   type: 'non-consumable', section: 'legend', title: 'Frost dragon set', desc: 'Frost dragon sled (+25% acorns), Dragon horns, Dragon scales, Northern lights trail', price: '$14.99', icon: 'dragon' },
      { id: 'royal_pack',    type: 'non-consumable', section: 'packs', title: 'Royal pack',       desc: 'Royal carriage sled (+20% acorns), Diamond crown, Royal cape, Gold-dust trail', price: '$4.99', icon: 'royal' },
      { id: 'starlight_pack',type: 'non-consumable', section: 'packs', title: 'Starlight pack',   desc: 'Starlight sled (+15% acorns), Wizard hat, Galaxy scarf, Starlight trail', price: '$3.99', icon: 'starlight' },
      { id: 'ninja_pack',    type: 'non-consumable', section: 'packs', title: 'Ninja pack',       desc: 'Shadow sled (+10% acorns), Ninja headband, Midnight scarf, Smoke trail', price: '$2.99', icon: 'ninja' },
      { id: 'holiday_pack',  type: 'non-consumable', section: 'packs', title: 'Holiday pack',     desc: 'Candy-cane sled (+10% acorns), Santa hat, Peppermint scarf, Snowflake trail', price: '$2.99', icon: 'holiday', tag: 'Seasonal' },
      { id: 'trail_pack',    type: 'non-consumable', section: 'packs', title: 'Trail pack',       desc: 'Rainbow, Fire and Hearts trails behind your sled', price: '$1.99', icon: 'trails' },
      { id: 'diamonds_handful', type: 'consumable',  section: 'gems', title: 'Handful of diamonds', desc: '80 diamonds',    gems: 80,   price: '$0.99', icon: 'gems1' },
      { id: 'diamonds_pouch',   type: 'consumable',  section: 'gems', title: 'Pouch of diamonds',   desc: '500 diamonds',   gems: 500,  price: '$4.99', icon: 'gems2', tag: 'Popular' },
      { id: 'diamonds_chest',   type: 'consumable',  section: 'gems', title: 'Chest of diamonds',   desc: '1,200 diamonds', gems: 1200, price: '$9.99', icon: 'gems3', tag: 'Best value' },
      { id: 'powerup_box',   type: 'consumable',     section: 'power', title: 'Power-up box',     desc: '5 shields, 5 head starts, 5 mega magnets and 5 second chances', price: '$1.99', icon: 'pbox' },
      { id: 'revive_pack',   type: 'consumable',     section: 'power', title: 'Second-chance pack', desc: '10 second chances to keep sliding after a bonk', price: '$0.99', icon: 'rpack' },
      { id: 'nutmeg_club',   type: 'subscription',   section: 'club', title: 'Nutmeg Club',      desc: '1,500 acorns and 10 diamonds every day, double mission rewards, no ads, video rewards without the video and the Club headphones', price: '$4.99/month', icon: 'club', tag: 'Monthly' },
    ],
  };
  // ---------------------------------------------------------------- /CONFIG

  // TestFlight copies (flag set by the iOS app, see CapacitorView.swift) always use Google's test ads,
  // so testers never see or tap real ads. The App Store version gets false and shows real ads.
  if (window.__acornTestFlight === true || window.__acornSim === true) CONFIG.testAds = true;
  const Cap = window.Capacitor;
  const native = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  const platform = native ? Cap.getPlatform() : 'web';
  if (platform === 'android') CONFIG.links.terms = ''; // that licence is Apple's own; an empty link hides the button
  // Google's testers can't buy anything, so on Android a private code opens every paid item for them (Play Console >
  // Sign-in details). Only its SHA-256 is here, because this repository is public. That phone then gets Google's test ads.
  const REVIEW_HASH = '333a9a41c9b4e01fa93949024e395f32db784cace135b2b0eb5b85c9f98003b9', REVIEW = 'acorn-review';
  if (platform === 'android') try { if (localStorage.getItem(REVIEW) === '1') CONFIG.testAds = true; } catch (e) {}
  const sim = !native && /[?&]sim\b/.test(location.search);
  const plugin = name => (Cap && (Cap.registerPlugin ? Cap.registerPlugin(name) : Cap.Plugins && Cap.Plugins[name])) || null;
  const log = (...a) => { try { console.log('[NM]', ...a); } catch (e) {} };

  let hooks = { grant() {}, onChange() {}, isRemoveAds: () => false };
  const NM = (window.NM = {
    native, sim, platform, CONFIG,
    enabled: native || sim,
    privacyRequired: false,
    _rewardReady: sim, _interReady: sim,
  });

  // ============================================================ ADS
  let AdMob = null, runsSinceAd = 0, lastInterAt = 0, runs = 0;
  const units = () => CONFIG.ads[platform] || CONFIG.ads.android;

  /** Resolves with the promise's value, or rejects after ms so a stuck native call can't freeze ad setup. */
  const withTimeout = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(what + ' timed out')), ms))]);

  // Age group from the one-time birth-year question. Only the group is saved, never the year:
  // 'kid' (may be under 13): child-safe ads, no tracking prompt, no voice chat.
  // 'teen' (may be under 16): no personalised ads and no tracking prompt. 'adult': everything.
  const AGE = 'acorn-age';
  const readAge = () => { try { const g = localStorage.getItem(AGE); return /^(kid|teen|adult)$/.test(g) ? g : ''; } catch (e) { return ''; } };
  let age = readAge();
  NM.askAge = () => NM.enabled && !age;
  NM.voiceAllowed = !NM.enabled || (!!age && age !== 'kid');
  /** Saves the group for a birth year. Someone who may still be 12 or 15 counts as the younger group. */
  NM.setBirthYear = year => {
    const max = new Date().getFullYear() - year; // the oldest they turn this year
    age = max <= 13 ? 'kid' : max <= 16 ? 'teen' : 'adult';
    try { localStorage.setItem(AGE, age); } catch (e) {}
    NM.voiceAllowed = age !== 'kid';
    if (native) initAds();
  };
  // Some places (Texas, for example) require apps to use the age group that Apple provides. There it
  // replaces the birth-year question. It is read on every start and never saved.
  let ageChecked = !(native && platform === 'ios');
  let inited = false; // set by NM.init, so ads never start before the game's hooks are in place
  NM.ageReady = ageChecked ? Promise.resolve() : (async () => {
    await null; // let the rest of this file load first
    try {
      const r = await withTimeout(plugin('AcornAge').check(), 6000, 'age check');
      if (r && r.required && /^(kid|teen|adult)$/.test(r.group)) { age = r.group; NM.voiceAllowed = age !== 'kid'; }
    } catch (e) { log('age check', (e && e.message) || e); }
    ageChecked = true;
    initAds();
  })();

  let adsStarted = false;
  // ---- ad status, shown on screen in TestFlight and simulator copies so problems can be reported
  NM.adSteps = [];
  const step = s => { NM.adSteps.push(new Date().toTimeString().slice(3, 8) + ' ' + s); if (NM.adSteps.length > 7) NM.adSteps.shift(); log('ads:', s); drawAdDebug(); };
  NM.storeReady = false; NM.storeError = '';
  NM.adStatus = () => (CONFIG.testAds ? 'test ads' : 'real ads') + ' · ' + (NM._rewardReady ? 'video ready' : 'no video') + ' · ' + (NM.adSteps[NM.adSteps.length - 1] || 'not started');
  // Apple's reviewers run copies that look like TestFlight ones, so test tools stay hidden until
  // someone taps the Settings title 7 times (remembered on that phone).
  const TESTER = 'acorn-tester';
  NM.tester = () => { try { return localStorage.getItem(TESTER) === '1'; } catch (e) { return false; } };
  NM.setTester = on => {
    try { localStorage.setItem(TESTER, on ? '1' : '0'); } catch (e) {}
    const el = document.getElementById('adDebug'); if (el) el.remove();
    drawAdDebug();
  };
  NM.testCopy = native && (window.__acornTestFlight === true || window.__acornSim === true);
  const adDebug = () => NM.testCopy && NM.tester();
  function drawAdDebug() {
    if (!adDebug() || !document.body) return;
    let el = document.getElementById('adDebug');
    if (!el) {
      el = document.createElement('div'); el.id = 'adDebug';
      el.style.cssText = 'position:fixed;left:6px;bottom:calc(6px + env(safe-area-inset-bottom));max-width:70vw;font:10px/1.3 -apple-system,sans-serif;color:#fff;background:rgba(0,0,0,.55);padding:4px 6px;border-radius:6px;z-index:99998;pointer-events:none;white-space:pre-wrap';
      document.body.appendChild(el);
    }
    el.textContent = 'Ads (TestFlight only): ' + (CONFIG.testAds ? 'test' : 'REAL') + ', video ' + (NM._rewardReady ? 'READY' : 'not ready') + '\n' + NM.adSteps.join('\n');
  }

  async function initAds() {
    if (!native || !inited || adsStarted || !ageChecked || !age) return; // no ads or tracking before the age question is answered
    const young = age !== 'adult';
    adsStarted = true;
    AdMob = plugin('AdMob');
    if (!AdMob) { step('AdMob plugin missing'); return; }
    step('starting (' + (window.__acornTestFlight === true ? 'TestFlight' : window.__acornSim === true ? 'simulator' : 'store') + ')');
    // 1) Consent (GDPR / US states) through Google's User Messaging Platform.
    //    Each native call has a time limit, and a consent problem never stops ads.
    try {
      const info = await withTimeout(AdMob.requestConsentInfo({ tagForUnderAgeOfConsent: young }), 10000, 'consent');
      if (info.isConsentFormAvailable && info.status === 'REQUIRED') await AdMob.showConsentForm();
      const after = await withTimeout(AdMob.requestConsentInfo({ tagForUnderAgeOfConsent: young }), 10000, 'consent');
      NM.privacyRequired = after.privacyOptionsRequirementStatus === 'REQUIRED';
      step('consent ' + (after.status || '?') + (after.canRequestAds === false ? ', cannot request ads' : ''));
      if (after.canRequestAds === false) { NM.adProblem = 'consent'; hooks.onChange(); return; }
    } catch (e) { step('consent skipped: ' + ((e && e.message) || e)); }
    // 2) iOS App Tracking Transparency prompt (never wait more than 20 s for an answer)
    if (platform === 'ios' && !young) {
      try {
        const s = await withTimeout(AdMob.trackingAuthorizationStatus(), 5000, 'tracking status');
        if (s.status === 'notDetermined') await withTimeout(AdMob.requestTrackingAuthorization(), 20000, 'tracking prompt');
        step('tracking ' + s.status);
      } catch (e) { step('tracking: ' + ((e && e.message) || e)); }
    }
    // 3) Start the SDK. Content rating General keeps ads family friendly. Loading works even if start is slow.
    try { await withTimeout(AdMob.initialize({ initializeForTesting: CONFIG.testAds, maxAdContentRating: 'General', tagForChildDirectedTreatment: age === 'kid', tagForUnderAgeOfConsent: age === 'teen' }), 15000, 'SDK start'); step('SDK started'); }
    catch (e) { step('SDK start: ' + ((e && e.message) || e) + ', loading anyway'); }

    try {
      AdMob.addListener('onRewardedVideoAdReward', () => { rewardEarned = true; });
      AdMob.addListener('onRewardedVideoAdShowed', () => { adScreen(true); });
      AdMob.addListener('onRewardedVideoAdDismissed', () => { finishReward(); });
      AdMob.addListener('onRewardedVideoAdFailedToShow', e => { step('video failed to show: ' + ((e && e.message) || '')); finishReward(); });
      AdMob.addListener('interstitialAdShowed', () => { adScreen(true); });
      AdMob.addListener('interstitialAdDismissed', () => { finishInter(); });
      AdMob.addListener('interstitialAdFailedToShow', () => { finishInter(); });
    } catch (e) { step('listeners: ' + ((e && e.message) || e)); }
    loadRewarded(); loadInter();
    hooks.onChange();
  }

  let rewardBusy = false;
  async function loadRewarded(retry = 0) {
    if (!AdMob || rewardBusy) return;
    rewardBusy = true;
    step('loading video' + (retry ? ' (try ' + (retry + 1) + ')' : ''));
    try { await withTimeout(AdMob.prepareRewardVideoAd({ adId: units().rewarded, isTesting: CONFIG.testAds, npa: age !== 'adult' }), 45000, 'video load'); NM._rewardReady = true; NM.adProblem = ''; step('video ready'); hooks.onChange(); }
    catch (e) { NM._rewardReady = false; NM.adProblem = (e && (e.message || e.code)) || 'load failed'; step('video failed: ' + NM.adProblem + (e && e.code ? ' (code ' + e.code + ')' : '')); setTimeout(() => loadRewarded(retry + 1), Math.min(60, 5 * 2 ** retry) * 1000); }
    rewardBusy = false;
  }
  let interBusy = false;
  async function loadInter(retry = 0) {
    if (!AdMob || interBusy || hooks.isRemoveAds()) return;
    interBusy = true;
    try { await AdMob.prepareInterstitial({ adId: units().interstitial, isTesting: CONFIG.testAds, npa: age !== 'adult' }); NM._interReady = true; }
    catch (e) { NM._interReady = false; log('interstitial load failed', e); setTimeout(() => loadInter(retry + 1), Math.min(60, 5 * 2 ** retry) * 1000); }
    interBusy = false;
  }

  // The game goes quiet while a full-screen ad is up and brings its sound back when the ad closes.
  const adScreen = on => { try { if (NM.onAdScreen) NM.onAdScreen(on); } catch (e) { log('ad screen hook', e); } };

  let rewardEarned = false, rewardResolve = null;
  function finishReward() {
    const r = rewardResolve; rewardResolve = null; NM._rewardReady = false; adScreen(false);
    if (r) r(rewardEarned);
    rewardEarned = false; loadRewarded(); hooks.onChange();
  }
  /** Shows a rewarded video. Resolves true only if the player watched it to the end. */
  NM.rewardReady = () => !!NM._rewardReady;
  NM.adProblem = '';
  /** What to tell a player who taps a video button when no video is loaded. */
  NM.noVideoText = () => (typeof navigator !== 'undefined' && navigator.onLine === false)
    ? 'No internet, so no video right now. Try again when you are online.'
    : 'No video is ready right now. Please try again in a minute.';
  NM.showRewarded = function () {
    if (sim) return new Promise(r => setTimeout(() => r(confirm('[Simulated rewarded ad]\nOK = watched to the end, Cancel = closed early')), 50));
    if (!AdMob || !NM._rewardReady || rewardResolve) {
      // Tell the player instead of doing nothing, and try loading a video again now.
      if (!rewardResolve) {
        if (AdMob) loadRewarded();
        if (hooks.toast) hooks.toast(NM.noVideoText() + (adDebug() ? ' [' + (NM.adSteps[NM.adSteps.length - 1] || (AdMob ? 'ads not started' : 'no AdMob plugin')) + ']' : ''));
      }
      return Promise.resolve(false);
    }
    return new Promise(res => {
      rewardResolve = res; rewardEarned = false; adScreen(true);
      AdMob.showRewardVideoAd().then(() => { rewardEarned = true; }).catch(() => finishReward());
    });
  };

  let interResolve = null;
  function finishInter() { const r = interResolve; interResolve = null; NM._interReady = false; adScreen(false); lastInterAt = Date.now(); if (r) r(); loadInter(); }
  /** Call when a run ends (crash or finish line). */
  NM.runEnded = () => { runs++; runsSinceAd++; };
  /** Call before starting the next run. Shows an interstitial when pacing allows; resolves when it's closed. */
  NM.maybeInterstitial = function () {
    if (hooks.isRemoveAds()) return Promise.resolve();
    const due = runs >= CONFIG.interstitialFirstAfterRuns && runsSinceAd >= CONFIG.interstitialEveryRuns &&
      Date.now() - lastInterAt > CONFIG.interstitialMinGapSec * 1000;
    if (!due) return Promise.resolve();
    if (!sim && (!AdMob || !NM._interReady)) return Promise.resolve();
    runsSinceAd = 0;
    // A short "ad coming" screen first, only now that an ad is loaded. A problem there never blocks the next run.
    let intro; try { intro = hooks.beforeInterstitial && hooks.beforeInterstitial(); } catch (e) { log('ad intro', e); }
    return Promise.resolve(intro).catch(e => log('ad intro', e)).then(() => {
      if (sim) { lastInterAt = Date.now(); alert('[Simulated interstitial ad]'); return; }
      return new Promise(res => {
        interResolve = res;
        AdMob.showInterstitial().catch(() => finishInter());
        setTimeout(() => { if (interResolve === res) finishInter(); }, 90000); // never leave the game stuck
      });
    });
  };
  NM.openLink = url => { if (/^mailto:/.test(url)) location.href = url; else window.open(url, '_blank'); };
  NM.showPrivacyOptions = () => AdMob ? AdMob.showPrivacyOptionsForm().catch(() => {}) : Promise.resolve();

  // ============================================================ IN-APP PURCHASES
  let store = null;
  const catalog = CONFIG.products;
  NM.catalog = catalog;

  /** Product list with live local prices. */
  NM.products = () => catalog.map(p => {
    const sp = store && store.get(p.id);
    const price = sp && sp.pricing ? sp.pricing.price : (native ? '' : p.price);
    // unavailable: the store has answered and this product isn't there (not set up in App Store Connect yet,
    // or the Paid Apps agreement isn't active). The shop then says so instead of "Loading…".
    const unavailable = native && !!NM.storeReady && !(sp && sp.pricing);
    return Object.assign({}, p, { price, unavailable, canBuy: sim || !!(sp && sp.canPurchase), owned: !!(sp && sp.owned) });
  });

  function deliver(tx) {
    for (const pr of tx.products || []) {
      const p = catalog.find(c => c.id === pr.id);
      if (p) hooks.grant(p, tx.transactionId || '');
    }
  }

  function initStore() {
    const C = window.CdvPurchase;
    // The store plugin's script can still be loading at startup: wait for 'deviceready' then.
    if (!native || !C || !C.store || !C.Platform || !C.ProductType) { if (native) log('store not ready yet'); return false; }
    if (store) return true;
    const { store: s, ProductType, Platform, LogLevel } = C;
    store = s;
    store.verbosity = LogLevel ? LogLevel.WARNING : 2;
    const plat = platform === 'ios' ? Platform.APPLE_APPSTORE : Platform.GOOGLE_PLAY;
    store.register(catalog.map(p => ({
      id: p.id, platform: plat,
      type: p.type === 'consumable' ? ProductType.CONSUMABLE : p.type === 'subscription' ? ProductType.PAID_SUBSCRIPTION : ProductType.NON_CONSUMABLE,
    })));
    // Optional: server-side receipt check (e.g. iaptic.com). Leave unset to trust the store on device.
    // store.validator = 'https://validator.iaptic.com/v1/validate?appName=...&apiKey=...';
    store.when()
      .productUpdated(() => hooks.onChange())
      .approved(tx => {
        // The game records each transaction id, so a replayed transaction never pays out twice.
        deliver(tx);
        tx.finish();
      })
      .finished(() => hooks.onChange());
    store.error(e => { NM.storeError = (e && e.message) || 'store error'; step('store error: ' + NM.storeError); });
    step('store starting');
    const done = () => {
      if (NM.storeReady) return;
      NM.storeReady = true;
      const n = catalog.filter(p => { const sp = store.get(p.id); return sp && sp.pricing; }).length;
      step('store: ' + n + ' of ' + catalog.length + ' products found');
      hooks.onChange();
    };
    withTimeout(store.initialize([plat]), 20000, 'store start').then(done, e => { NM.storeError = (e && e.message) || 'store start failed'; step(NM.storeError); done(); });
    return true;
  }

  NM.canReview = platform === 'android';
  /** Opens every paid item if the code is right (Android only). Resolves to true or false. */
  NM.review = async function (code) {
    if (!NM.canReview) return false;
    const bytes = new TextEncoder().encode(String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''));
    const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
    if (hash !== REVIEW_HASH) return false;
    try { localStorage.setItem(REVIEW, '1'); } catch (e) {}
    for (const p of catalog) hooks.grant(p, 'review-' + p.id); // the game pays each id out once
    hooks.onChange();
    return true;
  };

  /** True while a subscription is active (the store re-checks it on every launch). */
  NM.subActive = id => !!(store && store.owned(id));

  /** Buy a product by id. Resolves to { ok, message? }. */
  NM.buy = async function (id) {
    const p = catalog.find(c => c.id === id);
    if (!p) return { ok: false, message: 'Unknown item' };
    if (sim) {
      if (!confirm('[Simulated store]\nBuy "' + p.title + '"?')) return { ok: false };
      hooks.grant(p, 'sim-' + Date.now() + '-' + Math.random().toString(36).slice(2)); hooks.onChange(); return { ok: true };
    }
    if (!store) return { ok: false, message: 'Purchases are available in the mobile app' };
    const sp = store.get(id), offer = sp && sp.getOffer();
    if (!offer) return { ok: false, message: 'This item is not available right now' };
    const err = await offer.order();
    if (err) {
      const cancelled = err.code === window.CdvPurchase.ErrorCode.PAYMENT_CANCELLED;
      return { ok: false, message: cancelled ? '' : (err.message || 'Purchase failed') };
    }
    return { ok: true, pending: true }; // the item arrives through .approved()
  };

  /** Restore one-time purchases (required by Apple). Already-owned items are re-applied. */
  NM.restore = async function () {
    if (sim) return { ok: true };
    if (!store) return { ok: false, message: 'Not available here' };
    const err = await store.restorePurchases();
    // Also re-apply anything the store already reports as owned.
    for (const p of catalog) if (p.type !== 'consumable' && store.owned(p.id)) hooks.grant(p, 'restore-' + p.id);
    hooks.onChange();
    return err ? { ok: false, message: err.message } : { ok: true };
  };

  // ============================================================ START
  NM.init = function (h) {
    hooks = Object.assign(hooks, h || {});
    inited = true;
    // Never let a plugin problem stop the game from starting.
    const tryStore = () => { try { return initStore(); } catch (e) { log('store init failed', e); return false; } };
    if (!native) { hooks.onChange(); return; }
    try { initAds(); } catch (e) { log('ads init failed', e); }
    // Cordova plugins (the store) are ready after 'deviceready'
    if (!tryStore()) document.addEventListener('deviceready', tryStore, { once: true });
    setTimeout(() => { if (!AdMob) initAds(); }, 4000);
  };
})();
