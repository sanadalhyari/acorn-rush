# Acorn Rush: mobile app (iOS + Android)

The web game, wrapped as a native app with **Capacitor 9**, with **Google AdMob** ads and **in-app purchases**.
It runs fully offline: Three.js r128 and the Fredoka font are bundled in `www/`.

## What's in the app

**Ads (AdMob)**: player-friendly, family-safe (content rating "General").
- Rewarded videos, always optional: *double your acorns* after a run, *keep sliding* after a bonk (when you have no Second chance), and *Free acorns* in the shop (750 acorns, 5 per day).
- Interstitials between runs: at most one every 3 runs and 2 minutes, never in a player's first 4 runs, and never for players with Remove ads, the Mega bundle or Nutmeg Club. A 2-second break screen with Nutmeg says "A short ad, then back to the slope." first, only when an ad is loaded (`snackBreak` in `index.html`). Keep its words neutral: Google does not allow text that asks players to tap or watch an ad.
- No banners: they would cover the 3D slope.
- Consent: Google's consent form (GDPR and US states) and, on iOS, Apple's tracking prompt. A "Privacy settings" button appears in the shop where the law requires it.

**In-app purchases** (⭐ Premium tab in the Acorn shop, grouped into Best deals, Cosmetic packs, Acorns, Power-ups and Membership). Tapping a pack tries it on Nutmeg before buying.

| Product ID | Type | Gives | Suggested price |
|---|---|---|---|
| `mega_bundle` | Non-consumable | All 4 cosmetic packs + Trail pack + Golden acorn + Remove ads | $14.99 |
| `starter_pack` | Non-consumable | 10,000 acorns + 100 diamonds + 3 of each power-up. Does not remove ads | $1.99 |
| `golden_acorn` | Non-consumable | All acorns count double, forever | $4.99 |
| `remove_ads` | Non-consumable | No interstitials + 10 video rewards a day without the video (`INST` in `index.html`; Lucky spins excluded, no paid random prizes) + energy refills twice as fast + Sunrise scarf and trail | $4.99 |
| `spin_plus` | Non-consumable | 2 free lucky spins a day, all spin prizes doubled | $1.99 |
| `dragon_pack` | Non-consumable | Frost dragon set: sled, hat, scarf and trail. Its sled must stay exactly as strong as the Phoenix sled sold for acorns | $14.99 |
| `royal_pack` | Non-consumable | Royal carriage sled (+20% acorns), Diamond crown, Royal cape, Gold-dust trail | $4.99 |
| `starlight_pack` | Non-consumable | Starlight sled (+15%), Wizard hat, Galaxy scarf, Starlight trail | $3.99 |
| `ninja_pack` | Non-consumable | Shadow sled (+10%), Ninja headband, Ninja-night scarf, Smoke trail | $2.99 |
| `holiday_pack` | Non-consumable | Candy-cane sled (+10%), Santa hat, Peppermint scarf, Snowflake trail | $2.99 |
| `trail_pack` | Non-consumable | Rainbow, Fire and Hearts trails | $1.99 |
| `diamonds_handful` | Consumable | 80 diamonds | $0.99 |
| `diamonds_pouch` | Consumable | 500 diamonds | $4.99 |
| `diamonds_chest` | Consumable | 1,200 diamonds | $9.99 |
| `powerup_box` | Consumable | 5 of every power-up | $1.99 |
| `revive_pack` | Consumable | 10 second chances | $0.99 |
| `nutmeg_club` | Auto-renewing subscription (1 month) | 1,500 acorns and 10 diamonds a day, double mission rewards, no interstitials, 10 video rewards a day without the video, Club headphones | $4.99/month |

Premium cosmetics also show in the normal Sleds, Hats, Scarves and Trails tabs with a ⭐ Premium button that jumps to their pack.
"Restore purchases" (required by Apple) is at the bottom of the Premium tab. Purchases are saved with the rest of the game in `localStorage` `nutmeg-save`.

**Diamonds** (`GEM`, `gemSync`, `gemSpend` in `www/index.html`)
- Earned: 5 for the first win against a boss and 1 for the first 3 stars on a level (levels 1 to 50 only, 100 in total), 5 every 7th day of the login streak (a video doesn't double them), 10 a week for the weekly event's goal.
- Spent on: Crystal sled 800, Crystal crown 400, Crystal sparkle trail 300, planes 200 each (Star rocket 300), ships 200 each, a full energy tank 20, keep sliding after a crash 10. Every diamond purchase takes two taps.
- Never sell Lucky spins or any other random prize for diamonds, or anything that helps in online races.
- Diamonds bought with money are spent last and survive "Start from zero", and so do things they helped to buy. First-time rewards aren't paid again after it. Each bought pack is stored by its transaction, so joining two saves never loses or doubles one.

**Subscription note:** create `nutmeg_club` as an auto-renewable subscription (App Store: in a subscription group; Google Play: a base plan of 1 month). The game re-checks it with the store on every launch. Apple only reports an expired subscription reliably with server-side receipt validation, so set `store.validator` (for example iaptic.com) before you launch the Club.

**Controls (mobile only)**
- Tutorial: a new player's first run on level 1 teaches one thing at a time (`LESSONS` and `LS` in `www/index.html`): launch, steer, hop, dodge, yellow pads, flip, power-up rings. At each one the game slows to a stop, shows a short card with a moving hand, and goes on once the player has done it. The track is fixed up to 470 (`lessonRow`), so each thing arrives right after its lesson. A retry only repeats what is left, and Skip tutorial ends it. `D.howto` is set when it is done or skipped, or when level 1 is finished. Never in races.
- How to play: 6 cards to look things up, from the ❓ How to play button on the menu or pause screen. On the menu it also has "Practise it in level 1", which plays the lessons again.
- Tricks and combos: in the air, flick up to flip or flick sideways to spin (as many as fit in one jump); land it for bonus acorns (flip 4, spin 3, +3 for a double, +7 for a triple and +4 more for each trick after that, times the combo) and a burst of speed, shown on the trick card with the trick count and combo; land half-way through a flip and Nutmeg is knocked off, hits the ground and starts again from 0 speed (run continues, combo lost); land half-way through a spin and it's a sloppy landing (speed and combo lost). Tricks, close calls past obstacles and big air build a combo (x2 to x5, 4 seconds) that multiplies those bonuses. New daily mission: land N tricks.
- Power-ups on the track: glowing rings to drive through. 🚀 Rocket (3 s of top speed, smashes obstacles), 🛡️ Shield, 🧲 Magnet (8 s), ✖2 Double acorns (10 s), 🦘 Super jump (10 s, much higher hops). Level 1 always has a rocket early on. Active ones show with timers on the left. New daily mission: grab N power-ups.
- Ghost races: finishing a level saves your run; replaying a level shows a see-through Nutmeg doing your best time, with a 👻 +/- seconds tag at the top right. Beating it updates the ghost. Can be hidden in ⚙ Settings. Stored per level in localStorage (acorn-ghost-N).
- Star ratings and Levels map: 1 star for finishing, 2 for no bonks, 3 for no bonks plus the level's acorn target (30 + 6 per level). The end screen shows the stars and what's missing; the 🗺️ Levels button (menu and end screen) shows chapters of 5 levels with stars, and any unlocked level can be replayed.
- Moving obstacles (from level 2, more often in later levels; never across an acorn lane): a rolling log that rolls side to side, a pinecone swinging from a beam across the track, and a duck that waddles across.
- First five minutes: instant retry (a big Try again button right after a bonk), a calmer start (the shop appears after the first run, missions and the lucky spin after the second, the Levels map after level 1, and the daily streak only opens by itself for players with 3+ runs), the end screen always shows a next goal (acorns until the next item, or how far from your best on this level), levels 1 and 2 are gentler (the first 140 m of level 1 has no obstacles), and after 3 bonks in a row on a level the next run starts with a free shield. Interstitials still wait until after the 4th run.
- Sound: a built-in synth engine (no audio files). Every event has its own sound (acorn pickups climb a musical scale when you chain them, golden acorns shimmer, boost whoosh, ramp boing, landing thumps scaled by impact, cartoon bonk, rope stretch clicks and twang on launch, trick whooshes and landing arpeggios, power-up jingles, rocket roar, star chimes, win fanfare, soft button ticks), wind and sled scrape that follow your speed, and light background music in a different key and tempo for each world. Separate Sound effects and Music switches in ⚙ Settings.
- Comfort and performance settings (⚙): camera shake Full/Low/Off, Large text, Left-handed layout (HUD mirrored), Colour-blind friendly colours, and Graphics Auto/High/Battery saver. Auto starts at full quality and steps down (lower resolution, then no shadows, nearer fog, fewer roadside props) if the phone drops below about 42 fps.
- Bug sweep (2026-12-22): music and sounds now pause when the app goes to the background (also on menus), audio unlocks reliably on iPhone, a revive no longer leaves a half-finished trick, spins need a clearly deliberate flick so fast steering doesn't trigger them, one run counts once even with revives, and leaving an online race clears the combo, power-up and ghost HUD. A 120-run random-input stress test (levels 1-9, 170k frames) found no errors.
- Speedometer: a live km/h readout above the speed bar (it glows at high speed and shows BOOST or AIR), and the run summary shows your top speed.
- Slingshot start: each level begins with Nutmeg held by a rope tied between two posts. Pull down to stretch it (sideways to aim) and let go to launch. A stronger pull gives a bigger speed boost.
- The track is a narrow run between fences, with scenery right beside it, a gradient sky with a sun per world, and a progress bar with a percentage.
- Swipe anywhere to steer. It's relative, so your thumb never runs out of room.
- Lift your finger to hop: a small jump on the ground, and one extra lift in the air to reach higher acorns.
- Tilt steering is an option in ⚙ Settings (iOS asks for motion access). Settings also has sensitivity, vibration and sound.
- Haptics via `@capacitor/haptics` (run `npm install` once after updating).
- A one-time "Swipe to steer" hint plays at the start of the first run.

**Acorn ceiling:** each level has one golden mega ramp with an "ACORN CEILING" sign and two boost pads in front of it. A dense field of golden acorns (worth 2 each) floats high above. Only a full-speed, dead-centre launch reaches it.

**Retention features**
- Daily missions: 3 new missions every day (easy, medium, hard) from 9 kinds (acorns, boost pads, big jumps, mid-air acorns, levels, distance, ramps, clean level, shop). Finishing all 3 gives a bonus. Club members get double rewards.
- Login streak: a 7-day reward calendar that grows each day (power-ups on days 3, 5, 6 and 7). It opens by itself on the first launch each day. A rewarded video claims it twice.
- Lucky spin: 1 free spin a day (2 with Lucky spin plus), plus up to 20 extra spins a day by watching a video for each.
- Red dots on the Daily missions and Lucky spin buttons show when something is waiting.

Other mobile touches: portrait lock, safe areas for notches, pause button, auto-pause when the app goes to the background, Android back button (closes the shop, pauses), app icon and opening screen (3D scene and size script in `art/icon/`, regenerate with `npm run assets`; the still picture comes to life in `www/intro.js`).

## Files

- `www/index.html`: the game (same game as the web artifact, plus the hooks above)
- `www/monetize.js`: all ad and purchase code. **Every ID you need to change is in `CONFIG` at the top.**
- `android/`, `ios/`: native projects (generated by Capacitor, with AdMob app IDs already added)
- `capacitor.config.json`: app name and bundle id `com.acornrush.game` (it can't change after the first App Store upload)

## Languages

The game is written in English. `www/i18n.js` translates text as it reaches the page, with the list in `www/lang/ar.js` (Arabic). It follows the phone's language, and players can change it in Settings.

- New text: write plain English in the code as usual, then add its translation to `www/lang/ar.js`. Until then it shows in English.
- `node scripts/check-lang.mjs` lists texts that have no translation yet.
- Don't read text back from the page to decide something (use `I18N.src(element)` if there is no other way), and don't use `textContent+=`.
- Text drawn on a canvas or sent as a notification goes through `TR('...')`.
- New language: copy `lang/ar.js`, translate it, and add its script tag in `index.html`. For iOS, also add it to `CFBundleLocalizations` and add an `InfoPlist.strings`.

## Build it

Needs Node 24+, Android Studio (for Android) and a Mac with Xcode 16+ (for iOS).

```bash
npm install
npm run android   # copies the game in and opens Android Studio, then press Run
npm run ios       # same for Xcode (Mac only)
```

After editing anything in `www/`, run `npx cap sync`.

**Test in a browser without a phone:** `npm run serve` then open `http://localhost:8080/?sim`. `?sim` fakes ads and purchases with pop-ups so you can try every button. Without `?sim` the Premium tab just says the items live in the app.

## Before release

1. Done: real ad unit IDs are in `CONFIG.ads` and `testAds` is `false`.
2. Done: the real AdMob app IDs are in `AndroidManifest.xml` and `Info.plist`.
3. Done: `Info.plist` has Google's full SKAdNetwork list (50 IDs, December 2026).
4. Publish a privacy policy (a template is in `PRIVACY.md`) and link it in both stores.
5. Never tap your own live ads; add your phones as AdMob test devices instead.

Optional: purchases are trusted on the device. If you want server-side receipt checks against cheaters, set `store.validator` in `monetize.js` (for example with iaptic.com).

## Game statistics

- `www/stats.js` counts things on the phone (tries, crashes and where on the track, runs abandoned by closing the app, levels reached, play time, returning players, energy running out, acorns earned and spent, bonus videos watched) and posts the totals to `/stats` on the game server. `server/index.tsx` adds them to daily totals in the `stats` table.
- Anonymous by design: no player or device ID is sent, "came back after N days" is worked out on the phone, and we store no IP address (Railway's own connection logs do hold them for a while). Keep it that way: PRIVACY.md and Apple's privacy answers depend on it.
- On by default, with a switch in Settings. TestFlight and simulator copies are counted separately from App Store players; a plain browser counts nothing.
- Results: `https://<game server>/stats#<STATS_KEY>`. `STATS_KEY` is a variable on the server; never put it in this public repo.

## Online play: races, voice chat and leaderboards

**What players get** (🏁 Online race and 🏆 Leaderboards buttons on the start and game-over cards):
- **Quick race:** matched with up to 3 other players waiting at the same time. If nobody turns up within 20 seconds, the player can race 3 CPU squirrels instead (clearly marked "CPU"). No voice in quick races.
- **Private room:** "Create room" shows a 4-letter code; friends tap "Join with code". The race starts when everybody in the room has tapped "I'm ready". After a race, "Race again" goes back to the room, ready, and the next race starts once everyone has tapped it. Voice chat works here only: each player's mic is off until they tap 🎤, and each player can mute anyone with 🔊.
- **In the race** everyone slides the same course at once and sees the other squirrels on their own sleds, with their hats, scarves and a name tag. A bonk costs about a second instead of ending the run, power-ups are off so it's fair, and a "Place 2/4" pill shows the order. Acorns collected are kept as usual.
- **Leaderboards:** "Best run" (most acorns in one solo run) and "Race wins" (online races won against at least one real player), each for this week (resets Monday) and all time.
- **Endless run:** a run that never ends and keeps getting faster and harder (purple button on the menu, from level 3). The score is metres + acorns, with its own "Endless" board. "Challenge a friend" shares `https://<server>/c/SCORE`, whose button opens `acornrush://endless/SCORE` with that score as the one to beat. **Deploy `server/index.tsx` before a build with this goes out:** the older server knows neither the board nor the link.
- **Names:** players start with a ready-made name like "Brave Otter 42" and can type their own (3 to 16 characters), except players who may be under 13. **Deploy `server/index.tsx` before a build with this goes out:** the server checks every name (`nameProblem`: rude words in English and Arabic, links, phone numbers) for races and leaderboards, and without it typing a name only says that it could not be checked. To take a reported name away: `update players set name_locked = true where device = '...'` in the Postgres database; within a minute that player gets a ready-made name everywhere.

**How it works**
- `www/online.js`: all online code. The server address is `CONFIG.server` at the top: `wss://game-server-production-41493208.up.railway.app`.
- The server is our own small program on Railway (project `nutmeg-game-server`: a `game-server` function plus a `Postgres` database). Its code is in `server/index.tsx` (one TypeScript file, runs on Bun). To change it, paste the new code into the function in the Railway dashboard, or ask me.
- Lobbies, matchmaking and leaderboards go through the server. Positions (15 per second) and voice go **directly between phones** over WebRTC; if two phones can't link directly, positions fall back to the server at 5 per second.
- Run scores are capped at 1,500 acorns (endless scores at 200,000), checked on the server. Each player can post at most once every 15 seconds.
- Results: each phone sends its own time and also keeps it in the room's list on the server, so a phone that lost its connection still gets it. Every phone sorts the same times the same way. In a room a phone is known by an id made fresh at each start (`RID`), because `ME.id` can be the same on two phones (iCloud, phone backups).
- `index.html` has small hooks, all marked `ONLINE`: the race course is seeded so everyone gets the same obstacles, `crash()`/`win()` report to online.js, `loop()` calls `NO.tick`, and `window.NG` lets online.js start races and draw the other squirrels.
- The Supabase client was removed (online play uses the game server only).

**Cost and limits:** Railway bills by use. This server and database idle at a few dollars a month, covered by the $5 Hobby plan; there are no message caps. Check usage in the Railway dashboard as players grow. Health check: open `https://game-server-production-41493208.up.railway.app/health` (it shows "ok" and the number of open rooms).

**Voice chat details:** the mic is off until a player taps 🎤 and turns itself off when the app goes to the background. A green ring around 🎤 shows your own voice level. While a friend talks, their row lights up in the room and a green speaker bubble floats over their squirrel in the race. 🔈 mutes everyone at once, and muting one player is remembered next time. If a voice link drops, it reconnects by itself (up to 3 tries); the room shows "connecting…" or "voice unavailable" next to that player. If the microphone is blocked, the room explains how to allow it in the phone's Settings.

**Voice on strict networks:** some mobile networks block direct links between phones. Races still work there (positions go through the server), but voice needs a TURN relay. The app already asks the game server for relay credentials (`turn` in `server/index.tsx`, set with the `TURN_URLS` and `TURN_SECRET` variables); until a relay is set up it simply uses direct links.

**Store paperwork for online play**
- Google Play: in the content rating questionnaire, answer yes to "users can interact" (voice chat). In Data safety, declare "App activity: in-app interactions" (race positions) and "Audio" (voice, sent to other players, not stored), and that the generated player ID is collected.
- Apple: in App Privacy, declare "Gameplay content" and "Audio data" (not linked to identity, not used for tracking). Typed racing names add "User ID" (Apple counts a screen name as one), and the age rating question about user-generated content has to be looked at again. The microphone prompt text is in `Info.plist` (`NSMicrophoneUsageDescription`).
- The privacy policy template now has Online play and Voice chat sections.

**Test online play in a browser:** `npm run serve`, then open `http://localhost:8080/` in two different browsers (for example Chrome and Firefox, so each gets its own player), create a room in one and join it from the other. A browser on another device works too, if it can reach your computer.

## Ship levels
- Levels 6, 14, 21, 27, 37, 42 and 49, and now and then after 50: `sea` in the `LEVELS` table of `www/index.html`. Never in races.
- Slide sideways to steer, down to dive, up to come back and leap out. A quick tap dives, comes up, or flips in the air.
- The code is the block "ship levels". `spath(d)` is the safe line that acorns and rings sit on; `seaWalls` are the log booms (dive) and reefs (come up).
- Ship designs: make a group with `shipG(id)`, put moving parts in `SHIPFX`, show it with `showShip(id)`. Nose towards -z, about 4 long and 2 wide, seat ring at (0, 1.1, .16), waterline at y = .3. All designs collide the same. The shop sells four more (Rubber duck, Pirate ship, Narwhal, Sea turtle).

## Wild maps
- Levels 4 and 22 (Misty Canals), 9 and 32 (Rainforest River), 12 and 41 (Hidden Temple), and now and then after 50: `wild` in the `LEVELS` table. Worlds 10 to 12 are only for them: races, the weekly event and endless stop at `WILD0`.
- The river splits in two: a tunnel with acorns on one side, a climb with a rocket and a ramp on the other. The sign shows which is which. Every other split ends at a high fall, where the glider opens by itself. Swiping down folds it.
- The code is the block "wild maps" in `www/index.html`. `wildReset` lays out splits and falls, `wildPlan` puts everything on the way, `glideTick` is the glider, `wildScatter` is the scenery. `H()` takes its height from `wildH` there.
- All pictures on walls, rocks and trees are painted in code (`TEXF`), so there are no image files.

## Difficulty
- Level 1 is easy and every level after it is a little harder. It is all in `www/index.html`, in the block "difficulty".
- `hardAt(l)` is the target for a level and never goes down. To make the whole game easier or harder, change the 2.5 in it.
- `STYLES[..].hd` says how hard a kind of track is by itself, so a busy kind gets fewer obstacles and an empty kind gets more. A new kind of track needs its own `hd`.
- `topSpeed(l)` is the cruising speed: it rises from 28.5 on level 1 to 43 on level 50.
- Online races and the weekly event don't use any of this. They keep the old numbers, because players on different versions must get the same course.
