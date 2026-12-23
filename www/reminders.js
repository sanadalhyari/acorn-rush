/* Acorn Rush: phone reminders ("Your energy is full!", "Your free spin is ready!").
 *
 * Everything is scheduled on the phone itself (@capacitor/local-notifications), so there is no server and no push
 * token. The game knows both times in advance. The plan is rebuilt while the game is open and when it goes to
 * the background, so a reminder only fires if the player has not come back.
 *
 * Rules: on by default once the phone allows notifications (the game asks after a run, never at launch), and the
 * player can turn them off in Settings; never between 8 PM and 9 AM, at most one a day, and at most two
 * after each visit. Then it stays quiet until the player returns.
 */
(function () {
  'use strict';
  const CFG = { from: 9, to: 20, minEnergyWait: 2 * 60 * 60 * 1000 }; // allowed hours (local time); skip "energy full" if it is sooner than this
  const ID = { energy: 101, spin: 102 };
  const TEXT = {
    energy: ['Your energy is full! ⚡', 'Nutmeg is rested and ready to slide.'],
    spin: ['Your free spin is ready! 🎡', 'Give the lucky wheel a whirl.'],
    both: ['Your free spin is ready! 🎡', 'Your energy is full too. Time to slide!'],
  };
  const tr = s => (window.TR ? window.TR(s) : s); // the reminder is written in the language the game is in now
  const Cap = window.Capacitor;
  const native = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform() && Cap.registerPlugin);
  const LN = native ? Cap.registerPlugin('LocalNotifications') : null;
  let H = null, lastSig = null, chain = Promise.resolve();

  /** Moves a time that falls at night to the next morning. */
  function daytime(ms) {
    const d = new Date(ms);
    if (d.getHours() < CFG.from) d.setHours(CFG.from, 0, 0, 0);
    else if (d.getHours() >= CFG.to) { d.setDate(d.getDate() + 1); d.setHours(CFG.from, 0, 0, 0); }
    return d.getTime();
  }
  /** Tomorrow at about the time the player is playing now, kept inside the allowed hours. */
  function spinTime(now) {
    const d = new Date(now);
    d.setDate(d.getDate() + 1);
    d.setMinutes(d.getMinutes() < 30 ? 0 : 30, 0, 0);
    if (d.getHours() < CFG.from) d.setHours(CFG.from, 0, 0, 0);
    else if (d.getHours() >= CFG.to) d.setHours(CFG.to, 0, 0, 0);
    return d.getTime();
  }
  /** s: {now, fullAt (0 when energy is full), spin (true once the wheel is unlocked)} -> [{kind, at}] */
  function plan(s) {
    const spin = s.spin ? spinTime(s.now) : 0;
    const energy = s.fullAt && s.fullAt - s.now >= CFG.minEnergyWait ? daytime(s.fullAt) : 0;
    if (spin && energy && new Date(spin).toDateString() === new Date(energy).toDateString()) return [{ kind: 'both', at: Math.max(spin, energy) }];
    const out = [];
    if (energy) out.push({ kind: 'energy', at: energy });
    if (spin) out.push({ kind: 'spin', at: spin });
    return out;
  }

  async function apply(list) {
    // Schedule first, then cancel what is no longer wanted: if the app is stopped halfway, a reminder is never lost.
    const notifications = list.map(r => ({
      id: r.kind === 'energy' ? ID.energy : ID.spin, title: tr(TEXT[r.kind][0]), body: tr(TEXT[r.kind][1]),
      schedule: { at: new Date(r.at), allowWhileIdle: true },
      isExactNotification: false, // Android: otherwise it opens the "Alarms & reminders" settings screen
      foreground: false, // never pop up over the game
      extra: { kind: r.kind },
    }));
    if (notifications.length) await LN.schedule({ notifications });
    const drop = Object.values(ID).filter(id => !notifications.some(n => n.id === id)).map(id => ({ id }));
    if (drop.length) await LN.cancel({ notifications: drop });
  }
  let perm = ''; // '' until the phone has answered, then 'granted', 'denied', 'prompt' or 'prompt-with-rationale'
  const askPhone = async ask => { try { perm = (await (ask ? LN.requestPermissions() : LN.checkPermissions())).display || perm; } catch (e) {} return perm; };

  const RM = (window.RM = {
    enabled: native, plan, CFG,
    /** Reminders are really being sent: wanted by the player and allowed by the phone. */
    on: () => native && !!H && H.on() && perm === 'granted',
    /** The phone has not asked the player about notifications yet. */
    undecided: () => native && perm.startsWith('prompt'),
    /** True when "energy full" is far enough away to be worth offering a reminder for. */
    energyWorth: () => { const s = H.state(); return !!s.fullAt && s.fullAt - s.now >= CFG.minEnergyWait; },
    /** h: {on(): the player's choice, changed(): refresh the buttons, state(), open(kind)} */
    init(h) {
      H = h; if (!native) return;
      try {
        const p = LN.addListener('localNotificationActionPerformed', e => { const x = e && e.notification && e.notification.extra; H.open((x && x.kind) || ''); });
        if (p && p.catch) p.catch(() => {});
      } catch (e) {}
      RM.resumed();
    },
    /** Asks the phone for permission (it shows its own question the first time only). Resolves true if allowed. */
    allow: async () => native && (await askPhone(true)) === 'granted',
    /** Rebuilds the reminders if anything changed. Cheap enough to call every second. */
    sync() {
      if (!native || !H) return;
      // Without permission, schedule() would show the phone's question by itself, so plan nothing until it is granted.
      const list = RM.on() ? plan(H.state()) : [];
      const sig = (window.I18N ? I18N.lang : '') + list.map(r => r.kind + Math.round(r.at / 60000)).join();
      if (sig === lastSig) return;
      lastSig = sig;
      chain = chain.then(() => apply(list)).catch(e => { console.warn('[RM]', (e && e.message) || e); });
    },
    /** The game is open again: clear old reminders, and check whether the phone still allows new ones. */
    async resumed() {
      if (!native || !H) return;
      try { await LN.removeAllDeliveredNotifications(); } catch (e) {}
      await askPhone(false);
      lastSig = null; RM.sync(); H.changed();
    },
  });
})();
