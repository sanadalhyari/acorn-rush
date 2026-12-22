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
    freeAcornsPerAd: 60,
    freeAcornAdsPerDay: 5,

    // In-app products. Create the SAME ids in App Store Connect and Google Play Console.
    // type: 'consumable' (buy many times) or 'non-consumable' (buy once, restorable).
    // price is only a fallback label; the real local price comes from the store.
    products: [
      // section: deals | packs | acorns | power | club   (sets where it shows in the Premium tab)
      { id: 'mega_bundle',   type: 'non-consumable', section: 'deals', title: 'Everything bundle', desc: 'All 4 cosmetic packs, the Trail pack, Golden acorn and Remove ads', price: '$9.99', icon: 'mega', tag: 'Save 70%' },
      { id: 'starter_pack',  type: 'non-consumable', section: 'deals', title: 'Starter pack',     desc: 'No more ads between runs, 2,000 acorns and 3 of every power-up', price: '$3.99', icon: 'starter', tag: 'One time' },
      { id: 'golden_acorn',  type: 'non-consumable', section: 'deals', title: 'Golden acorn',     desc: 'Every acorn you collect counts double, forever', price: '$4.99', icon: 'golden' },
      { id: 'remove_ads',    type: 'non-consumable', section: 'deals', title: 'Remove ads',       desc: 'No more ads between runs. Bonus video ads stay optional.', price: '$2.99', icon: 'noads' },
      { id: 'spin_plus',     type: 'non-consumable', section: 'deals', title: 'Lucky spin plus',  desc: 'A second free spin every day, and every spin prize is doubled', price: '$1.99', icon: 'spin' },
      { id: 'royal_pack',    type: 'non-consumable', section: 'packs', title: 'Royal pack',       desc: 'Royal carriage sled (+20% acorns), Diamond crown, Royal cape, Gold-dust trail', price: '$4.99', icon: 'royal', tag: 'Legendary' },
      { id: 'starlight_pack',type: 'non-consumable', section: 'packs', title: 'Starlight pack',   desc: 'Starlight sled (+15% acorns), Wizard hat, Galaxy scarf, Starlight trail', price: '$3.99', icon: 'starlight' },
      { id: 'ninja_pack',    type: 'non-consumable', section: 'packs', title: 'Ninja pack',       desc: 'Shadow sled (+10% acorns), Ninja headband, Midnight scarf, Smoke trail', price: '$2.99', icon: 'ninja' },
      { id: 'holiday_pack',  type: 'non-consumable', section: 'packs', title: 'Holiday pack',     desc: 'Candy-cane sled (+10% acorns), Santa hat, Peppermint scarf, Snowflake trail', price: '$2.99', icon: 'holiday', tag: 'Seasonal' },
      { id: 'trail_pack',    type: 'non-consumable', section: 'packs', title: 'Trail pack',       desc: 'Rainbow, Fire and Hearts trails behind your sled', price: '$1.99', icon: 'trails' },
      { id: 'acorns_pouch',  type: 'consumable',     section: 'acorns', title: 'Pouch of acorns',  desc: '1,000 acorns',                              acorns: 1000,  price: '$0.99', icon: 'pouch' },
      { id: 'acorns_basket', type: 'consumable',     section: 'acorns', title: 'Basket of acorns', desc: '3,500 acorns (best for a new sled)',        acorns: 3500,  price: '$2.99', icon: 'basket', tag: 'Popular' },
      { id: 'acorns_chest',  type: 'consumable',     section: 'acorns', title: 'Treasure chest',   desc: '10,000 acorns',                             acorns: 10000, price: '$6.99', icon: 'chest', tag: 'Best value' },
      { id: 'acorns_vault',  type: 'consumable',     section: 'acorns', title: 'Acorn vault',      desc: '30,000 acorns: enough for every upgrade',   acorns: 30000, price: '$14.99', icon: 'vault', tag: '+50% free' },
      { id: 'powerup_box',   type: 'consumable',     section: 'power', title: 'Power-up box',     desc: '5 shields, 5 head starts, 5 mega magnets and 5 second chances', price: '$1.99', icon: 'pbox' },
      { id: 'revive_pack',   type: 'consumable',     section: 'power', title: 'Second-chance pack', desc: '5 second chances to keep sliding after a bonk', price: '$0.99', icon: 'rpack' },
      { id: 'nutmeg_club',   type: 'subscription',   section: 'club', title: 'Nutmeg Club',      desc: '300 acorns every day, double mission rewards, no ads between runs and the Club headphones', price: '$4.99/month', icon: 'club', tag: 'Monthly' },
    ],
  };
  // ---------------------------------------------------------------- /CONFIG

  // TestFlight copies (flag set by the iOS app, see CapacitorView.swift) always use Google's test ads,
  // so testers never see or tap real ads. The App Store version gets false and shows real ads.
  if (window.__acornTestFlight === true) CONFIG.testAds = true;
  const Cap = window.Capacitor;
  const native = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  const platform = native ? Cap.getPlatform() : 'web';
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

  let adsStarted = false;
  async function initAds() {
    if (!native || adsStarted) return;
    adsStarted = true;
    AdMob = plugin('AdMob');
    if (!AdMob) return log('AdMob plugin missing');
    try {
      // 1) Consent (GDPR / US states) through Google's User Messaging Platform
      // A consent problem (for example no privacy message set up in AdMob) must not stop ads.
      try {
        const info = await AdMob.requestConsentInfo({});
        if (info.isConsentFormAvailable && info.status === 'REQUIRED') await AdMob.showConsentForm();
        const after = await AdMob.requestConsentInfo({});
        NM.privacyRequired = after.privacyOptionsRequirementStatus === 'REQUIRED';
        if (after.canRequestAds === false) { log('consent: cannot request ads'); NM.adProblem = 'consent'; hooks.onChange(); return; }
      } catch (e) { log('consent check failed, continuing', e); }
      // 2) iOS App Tracking Transparency prompt
      if (platform === 'ios') {
        try { const s = await AdMob.trackingAuthorizationStatus(); if (s.status === 'notDetermined') await AdMob.requestTrackingAuthorization(); } catch (e) {}
      }
      // 3) Start the SDK. Content rating General keeps ads family friendly.
      await AdMob.initialize({ initializeForTesting: CONFIG.testAds, maxAdContentRating: 'General' });
    } catch (e) { log('ads init failed', e); return; }

    AdMob.addListener('onRewardedVideoAdReward', () => { rewardEarned = true; });
    AdMob.addListener('onRewardedVideoAdDismissed', () => { finishReward(); });
    AdMob.addListener('onRewardedVideoAdFailedToShow', () => { finishReward(); });
    AdMob.addListener('interstitialAdDismissed', () => { finishInter(); });
    AdMob.addListener('interstitialAdFailedToShow', () => { finishInter(); });
    loadRewarded(); loadInter();
    hooks.onChange();
  }

  let rewardBusy = false;
  async function loadRewarded(retry = 0) {
    if (!AdMob || rewardBusy) return;
    rewardBusy = true;
    try { await AdMob.prepareRewardVideoAd({ adId: units().rewarded, isTesting: CONFIG.testAds }); NM._rewardReady = true; NM.adProblem = ''; hooks.onChange(); }
    catch (e) { NM._rewardReady = false; NM.adProblem = (e && (e.message || e.code)) || 'load failed'; log('rewarded load failed', e); setTimeout(() => loadRewarded(retry + 1), Math.min(60, 5 * 2 ** retry) * 1000); }
    rewardBusy = false;
  }
  let interBusy = false;
  async function loadInter(retry = 0) {
    if (!AdMob || interBusy || hooks.isRemoveAds()) return;
    interBusy = true;
    try { await AdMob.prepareInterstitial({ adId: units().interstitial, isTesting: CONFIG.testAds }); NM._interReady = true; }
    catch (e) { NM._interReady = false; log('interstitial load failed', e); setTimeout(() => loadInter(retry + 1), Math.min(60, 5 * 2 ** retry) * 1000); }
    interBusy = false;
  }

  let rewardEarned = false, rewardResolve = null;
  function finishReward() {
    const r = rewardResolve; rewardResolve = null; NM._rewardReady = false;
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
      if (!rewardResolve) { if (AdMob) loadRewarded(); if (hooks.toast) hooks.toast(NM.noVideoText()); }
      return Promise.resolve(false);
    }
    return new Promise(res => {
      rewardResolve = res; rewardEarned = false;
      AdMob.showRewardVideoAd().then(() => { rewardEarned = true; }).catch(() => finishReward());
    });
  };

  let interResolve = null;
  function finishInter() { const r = interResolve; interResolve = null; NM._interReady = false; lastInterAt = Date.now(); if (r) r(); loadInter(); }
  /** Call when a run ends (crash or finish line). */
  NM.runEnded = () => { runs++; runsSinceAd++; };
  /** Call before starting the next run. Shows an interstitial when pacing allows; resolves when it's closed. */
  NM.maybeInterstitial = function () {
    if (hooks.isRemoveAds()) return Promise.resolve();
    const due = runs >= CONFIG.interstitialFirstAfterRuns && runsSinceAd >= CONFIG.interstitialEveryRuns &&
      Date.now() - lastInterAt > CONFIG.interstitialMinGapSec * 1000;
    if (!due) return Promise.resolve();
    if (sim) { runsSinceAd = 0; lastInterAt = Date.now(); return new Promise(r => { alert('[Simulated interstitial ad]'); r(); }); }
    if (!AdMob || !NM._interReady) return Promise.resolve();
    runsSinceAd = 0;
    return new Promise(res => {
      interResolve = res;
      AdMob.showInterstitial().catch(() => finishInter());
      setTimeout(() => { if (interResolve === res) finishInter(); }, 90000); // never leave the game stuck
    });
  };
  NM.showPrivacyOptions = () => AdMob ? AdMob.showPrivacyOptionsForm().catch(() => {}) : Promise.resolve();

  // ============================================================ IN-APP PURCHASES
  let store = null;
  const catalog = CONFIG.products;
  NM.catalog = catalog;

  /** Product list with live local prices. */
  NM.products = () => catalog.map(p => {
    const sp = store && store.get(p.id);
    const price = sp && sp.pricing ? sp.pricing.price : (native ? '' : p.price);
    return Object.assign({}, p, { price, canBuy: sim || !!(sp && sp.canPurchase), owned: !!(sp && sp.owned) });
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
    store.error(e => { log('store error', e && e.message); });
    store.initialize([plat]).then(() => hooks.onChange());
    return true;
  }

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
    // Never let a plugin problem stop the game from starting.
    const tryStore = () => { try { return initStore(); } catch (e) { log('store init failed', e); return false; } };
    if (!native) { hooks.onChange(); return; }
    try { initAds(); } catch (e) { log('ads init failed', e); }
    // Cordova plugins (the store) are ready after 'deviceready'
    if (!tryStore()) document.addEventListener('deviceready', tryStore, { once: true });
    setTimeout(() => { if (!AdMob) initAds(); }, 4000);
  };
})();
