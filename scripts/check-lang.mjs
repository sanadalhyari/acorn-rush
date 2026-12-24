// Lists English text in the game that a language file does not cover yet.
//   node scripts/check-lang.mjs            checks every file in www/lang
//   node scripts/check-lang.mjs --loose    also lists texts found only inside a longer one; most are fine, a few need their own line
// It works from the source code, so it can't be exact: it looks at each quoted text that reads like words for the player.
// Text it reports by mistake goes in IGNORE below.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const www = fileURLToPath(new URL('../www/', import.meta.url));
const read = f => readFileSync(www + f, 'utf8');
const IGNORE = [
  /^(Acorn Rush|English|Escape|Enter|Fredoka)$/, /^(AdMob|Ads|ads|SDK|consent|tracking|video|store|loading video|starting|interstitial|purchase|native setup|Promise|test ads|real ads|no video|not started|no AdMob)\b/,
  /^\d [a-z]+( [a-z]+)?\|/, // the level layout table
  /^YXZ$/, /^\[/, /Simulated|OK = watched|TestFlight only|Something went wrong while starting/, /attribute vec|uniform |gl_Position|gl_Frag|varying /, /sans-serif|Emoji/, /^(Buy|Capacitor|CdvPurchase|SUBSCRIBED|CHANNEL_ERROR|TIMED_OUT|TIMEOUT|GMT)\b/,
  /^(SplashScreen|StatusBar|App|LocalNotifications|MeshBasicMaterial|CANVAS|HEAVY|MEDIUM|LIGHT|REAL|READY|REQUIRED|General|use strict|ABCDEFGHJKLMNPQRSTUVWXYZ)$/, /^(ov|pill) hidden$/, /not ready|timed out|cannot request ads|loading anyway|load failed|products found/, /اللغة/,
  /^(Code|Everything is open\. Restart the game for test ads\.|That code is not right)$/, // only Google's testers see these
  /^(AcornCloud|AcornAge|InAppReview|POST|ov ov2|age check|ad screen hook|ad intro|invite links|iCloud is not available|iCloud)$/, /^(I want to report a player|Racing name:|Player id:|My player id:|What happened:|Report a player:)/, // the report email is for our team, so it stays in English
];

const files = readdirSync(www).filter(f => f.endsWith('.js') && f !== 'i18n.js');
const html = read('index.html');
const found = new Map(); // text -> where
const add = (s, where) => { s = s.replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim(); if (s && !found.has(s)) found.set(s, where); };
const looksLikeWords = s => /[A-Za-z]{2}/.test(s) && !/[{}<>=;_#\\]|\/\/|^\W*[a-z][\w-]*\W*$|^[a-z]+[A-Z]|^[.#\[]|\b(px|rgba?|var|url|deg)\b/.test(s) && (/^[^A-Za-z]*[A-Z][a-z]/.test(s) || /[a-z]{2,} [a-z]{2,}/.test(s) || /^[^A-Za-z]*[A-Z]{3,}$/.test(s));

function fromHtml(s, where) {
  s = s.replace(/<(style|script)[\s\S]*?<\/\1>/g, '');
  for (const m of s.matchAll(/aria-label="([^"]+)"/g)) add(m[1], where);
  for (const t of s.split(/<[^>]*>/)) if (looksLikeWords(t)) add(t, where);
}
function fromJs(src, where) {
  src = src.replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/([;,{})\]]\s*)\/\/ .*$/gm, '$1');
  for (const m of src.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) {
    const raw = (m[1] ?? m[2] ?? m[3]).replace(/\\(['"`])/g, '$1').replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
    for (const part of raw.split(/\$\{[^}]*\}|<[^>]*>|\{n\}/)) if (looksLikeWords(part)) add(part, where);
  }
}
fromHtml(html, 'index.html');
[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].forEach(m => fromJs(m[1], 'index.html'));
files.forEach(f => fromJs(read(f), f));

let bad = 0;
for (const f of readdirSync(www + 'lang')) {
  let pack; const ctx = { I18N: { add: p => (pack = p) } }; ctx.window = ctx; vm.runInNewContext(read('lang/' + f), ctx);
  const keys = Object.keys(pack.text), all = '\n' + keys.join('\n') + '\n';
  // a text is covered if it is (part of) a key; long texts may be split into sentences and " · " parts
  const strip = s => s.replace(/^[^\p{L}\p{N}{}]+|[^\p{L}\p{N}{}]+$/gu, ''), has = s => !/[A-Za-z]{2}/.test(s) || all.includes(strip(s));
  const covered = s => has(s) || (pack.extra && pack.extra(s)) || keys.some(k => k.includes('{') && k.replace(/\{n\w*\}/g, '0') === s.replace(/\d+/g, '0')) || s.split(/[.!?…]+\s+| · | \+ /).every(p => has(p) || keys.some(k => k.includes('{') && /\p{L}/u.test(k.replace(/\{\w+\}/g, '')) /* '+ {x}' alone would match any text */ && new RegExp('^' + strip(k).replace(/[.*+?^$()|[\]\\\/]/g, '\\$&').replace(/\{n\w*\}/g, '[\\d.,]+').replace(/\{\w+\}/g, '.+') + '$').test(strip(p))));
  const miss = [...found].filter(([s]) => !covered(s) && !IGNORE.some(r => r.test(s)));
  console.log(`${pack.name} (${f}): ${keys.length} texts, ${miss.length} to look at`);
  if (process.argv.includes('--loose')) for (const [s] of found) if (covered(s) && !keys.some(k => strip(k) === strip(s)) && !IGNORE.some(r => r.test(s))) console.log('  part of a longer text: ' + s);
  for (const [s, where] of miss) console.log(`  ${where}: ${s}`);
  for (const k of keys) { // a translation must use the same {parts} as the English
    const names = t => [...t.matchAll(/\{(\w+)/g)].map(m => m[1]).sort().join(), forms = [...pack.text[k].matchAll(/\{\w+:(\w+)\}/g)].map(m => m[1]);
    if (names(k) !== names(pack.text[k]) || forms.some(x => !pack.forms[x])) { console.log('  wrong {parts}: ' + k); bad++; }
  }
  bad += miss.length;
}
process.exit(bad ? 1 : 0);
