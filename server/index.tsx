// Nutmeg's Leaf Slide: game server (Railway Function, Bun).
// One WebSocket per player. It relays lobby presence and messages between players in the same channel
// (rooms, quick-match lobby, WebRTC signalling) and serves the leaderboards from Postgres.
// Positions and voice normally go phone to phone; this server only relays positions when a direct link fails.
import { SQL } from "bun";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const PORT = Number(Bun.env.PORT) || 8080;
const MAX_MSG = 16 * 1024;     // bytes per message
const MAX_CHANNELS = 8;        // per connection
const MAX_PER_CHANNEL = 32;    // rooms are capped at 4 by the game; the quick-match lobby can hold more
const RATE = 60;               // messages per second per connection (token bucket)

const db = Bun.env.DATABASE_URL ? new SQL(Bun.env.DATABASE_URL) : null;

const SCHEMA = `
create table if not exists players (
  device uuid primary key,
  name text not null check (char_length(name) between 3 and 24),
  last_submit timestamptz not null default 'epoch',
  created_at timestamptz not null default now()
);
create table if not exists scores (
  device uuid not null references players(device) on delete cascade,
  kind text not null check (kind in ('run','wins')),
  period text not null,
  value int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (device, kind, period)
);
create index if not exists scores_board on scores (kind, period, value desc, updated_at);
-- 'event' = the weekly event's board (best acorns on that week's track), 'endless' = best score in an endless run
alter table scores drop constraint if exists scores_kind_check;
alter table scores add constraint scores_kind_check check (kind in ('run','wins','event','endless'));
-- true once we took a reported name away: the player keeps a ready-made name on the leaderboards and in races
alter table players add column if not exists name_locked boolean not null default false;
create table if not exists stats (
  src text not null check (src in ('live','test')),
  day date not null,
  k text not null,
  n bigint not null default 0,
  primary key (src, day, k)
);
`;
const NAME_RE = /^[A-Z][a-z]{2,9} [A-Z][a-z]{2,9} [0-9]{1,2}$/;   // a ready-made name, "Brave Otter 42"

// ---- typed racing names. Strangers and children see them, so the server checks every name, not only the game.
// Letters of any language, digits, single spaces, - and _. No links, and at most 4 digits, so no phone numbers.
const NAME_MAX = 16, NAME_ALL = 20;   // what a player can type; with the number the game adds when two racers share a name
const BAD_PART = ("fuck fuk fck phuck shit bitch cunt nigger faggot dickhead cocksuck pussy porn penis vagina whore slut wank bastard asshole arsehole " +
  "jizz blowjob dildo masturb hitler retard pedophil paedo kkk killyour suicide sharmout sharmut charmout shrmot sharmoot kosom kusom 2a7ba 9a7ba manyak manyok mnayik " +
  "شرموط شراميط قحبه قحاب منيوك منايك متناك طيز كسم كساختك كسامك نيكك عاهره ممحون هتلر داعش يلعن").split(" ");
const BAD_WORD = ("ass arse cum cock dick tit tits fag fagot nigga niga nazi rapist sex sexy anal anus rape gay homo hoe kys isis boob boobs twat prick kos kuss koss zeb zebi zob zib neek nik ayre ayri teez tiz 3ars a7ba khara " +
  "كس زب زبي زبر نيك انيك ينيك عرص خول خرا خره كلب كلبه حمار حيوان عير اير سكس بز بزاز منيك زنا زاني ديوث لوطي admin moderator support").split(" ");
const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b" };
function plain(s: string) {   // the way a reader would see through tricks: no accents or tatweel, one shape for each Arabic letter
  return s.normalize("NFKD").replace(/[\p{M}ـ]/gu, "").toLowerCase().replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[کڪ]/g, "ك").replace(/ی/g, "ي");
}
const once = (s: string) => s.replace(/(.)\1+/gu, "$1");
function rude(name: string) {
  const a = plain(name), words = (f: string) => f.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const leet = a.replace(/[\p{L}\p{N}]+/gu, w => /\p{L}/u.test(w) ? w.replace(/[0-9]/g, d => LEET[d] || d) : w);   // "sh1t", but not "Omar 455"
  for (const f of [a, leet]) {
    const ws = words(f), all = ws.join(""), two = (s: string) => s.replace(/(.)\1{2,}/gu, "$1$1"), no9 = (s: string) => s.replace(/[0-9]+/g, "");
    if ([all, no9(all)].some(t => [t, two(t), once(t)].some(x => BAD_PART.some(b => x.includes(b))))) return true;
    // short words are only looked at whole, or names like Hassan, Nazir and زبيدة would be refused
    for (const w of [...ws, ...ws.map(no9), ...(ws.every(w => w.length === 1) ? [all] : [])]) if (BAD_WORD.includes(w) || w.length > 3 && BAD_WORD.includes(once(w))) return true;
  }
  return /acorn ?rush|abdali/.test(a);   // nobody may look like us
}
/** Why a name can't be used, or "" when it is fine. */
function nameProblem(n: any, max = NAME_ALL): string {
  if (typeof n !== "string") return "chars";
  if (NAME_RE.test(n)) return "";
  if ([...n].length < 3) return "short"; if ([...n].length > max || n.length > 24) return "long";
  if (n !== n.normalize("NFC") || !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]*$/u.test(n) || / $| {2}|\p{M}{3}/u.test(n) || !/\p{L}/u.test(n)) return "chars";
  if ((n.match(/\p{N}/gu) || []).length > 4) return "digits";
  return rude(n) ? "rude" : "";
}
// The ready-made name shown instead of one that isn't allowed: always the same one for the same player.
const SAFE_A = ["Brave", "Happy", "Speedy", "Sunny", "Lucky", "Jolly", "Clever", "Mighty"], SAFE_B = ["Badger", "Fox", "Bunny", "Beaver", "Panda", "Raccoon", "Kitten", "Lynx"];
function safeName(id: string) { const h = createHash("sha256").update(id).digest(); return SAFE_A[h[0] % 8] + " " + SAFE_B[h[1] % 8] + " " + (1 + h[2] % 99); }
// Players whose name we took away, after a report: update players set name_locked = true where device = '...';
let locked = new Set<string>();
async function readLocked() { if (db) try { locked = new Set((await db`select device::text as d from players where name_locked`).map((r: any) => r.d)); } catch (e) { console.error("locked names", (e as Error).message); } }
const nameFor = (n: any, id: string) => (NAME_RE.test(String(n)) || !locked.has(id)) && !nameProblem(n) ? n as string : safeName(id);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

if (db) { try { await db.unsafe(SCHEMA); console.log("schema ready"); } catch (e) { console.error("schema failed", (e as Error).message); } }
if (db) { await readLocked(); setInterval(readLocked, 60_000); }
else console.warn("No DATABASE_URL: leaderboards are off");

function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  return y + "-W" + String(Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7)).padStart(2, "0");
}

async function submitScore(a: any) {
  const device = String(a.p_device || ""), kind = String(a.p_kind || "");
  let value = Number(a.p_value) | 0;
  if (!UUID_RE.test(device) ) throw new Error("bad player");
  const name = nameFor(a.p_name, device);
  if (kind !== "run" && kind !== "wins" && kind !== "event" && kind !== "endless") throw new Error("bad kind");
  if (kind !== "wins" && (value < 1 || value > (kind === "endless" ? 200000 : 1500))) throw new Error("bad value");
  if (kind === "wins") value = 1;
  const w = isoWeek();
  const [p] = await db!`insert into players (device, name) values (${device}, ${name})
    on conflict (device) do update set name = excluded.name returning last_submit`;
  if (new Date(p.last_submit).getTime() > Date.now() - 15000) return { ok: false, reason: "too_fast" };
  await db!`update players set last_submit = now() where device = ${device}`;
  for (const period of kind === "event" ? [w] : [w, "all"]) {   // the weekly event only has a weekly board
    if (kind !== "wins")
      await db!`insert into scores (device, kind, period, value) values (${device}, ${kind}, ${period}, ${value})
        on conflict (device, kind, period) do update set value = greatest(scores.value, excluded.value),
        updated_at = case when excluded.value > scores.value then now() else scores.updated_at end`;
    else
      await db!`insert into scores (device, kind, period, value) values (${device}, 'wins', ${period}, 1)
        on conflict (device, kind, period) do update set value = scores.value + 1, updated_at = now()`;
  }
  return { ok: true };
}

async function getBoard(a: any) {
  const kind = a.p_kind === "wins" ? "wins" : a.p_kind === "event" ? "event" : a.p_kind === "endless" ? "endless" : "run";
  const period = a.p_period === "week" || kind === "event" ? isoWeek() : "all";
  const device = UUID_RE.test(String(a.p_device || "")) ? String(a.p_device) : null;
  const top = await db!`select s.device::text as device, pl.name, s.value, rank() over (order by s.value desc, s.updated_at) as rk
    from scores s join players pl using (device) where s.kind = ${kind} and s.period = ${period}
    order by s.value desc, s.updated_at limit 50`;
  let me = null;
  if (device) {
    const r = await db!`select rk, name, value from (
      select s.device, pl.name, s.value, rank() over (order by s.value desc, s.updated_at) as rk
      from scores s join players pl using (device) where s.kind = ${kind} and s.period = ${period}) t
      where device = ${device}::uuid`;
    if (r.length) me = { rank: Number(r[0].rk), name: r[0].name, value: r[0].value };
  }
  return { kind, top: top.map((r: any) => ({ rank: Number(r.rk), name: r.name, value: r.value, me: r.device === device })), me, week: isoWeek() };
}

// Voice relay (TURN) for phones that can't link directly: short-lived credentials signed with TURN_SECRET,
// the shared secret the coturn service checks (coturn's use-auth-secret / TURN REST API scheme).
const TURN_URLS = (Bun.env.TURN_URLS || "").split(",").map(s => s.trim()).filter(Boolean);
const TURN_TTL = 6 * 3600;
function turn(a: any) {
  if (!TURN_URLS.length || !Bun.env.TURN_SECRET) return { urls: [], ttl: 0 };
  const who = UUID_RE.test(String(a.p_device || "")) ? String(a.p_device).slice(0, 8) : "anon";
  const username = Math.floor(Date.now() / 1000 + TURN_TTL) + ":" + who;
  const credential = createHmac("sha1", Bun.env.TURN_SECRET).update(username).digest("base64");
  return { urls: TURN_URLS, username, credential, ttl: TURN_TTL };
}

// ---- anonymous game statistics (www/stats.js): only totals per day are stored, never who sent them.
// Phones POST counts to /stats. The results page is /stats#<STATS_KEY>; without STATS_KEY it is off.
const STAT_KEY = /^(new|dau|empty|race|secs|earn|spend|ret:([1-9]|[12]\d|30)|(start|win|reach):([1-9]\d{0,2})|(crash|quit):([1-9]\d{0,2}):\d|hit:[a-z]{2,12}|ad:[a-z]{2,8}|buy:[a-z]{2,8}:[a-z0-9_]{1,16})$/;
const STAT_BIG = new Set(["secs", "earn", "spend"]);
const STAT_MAX_BODY = 32 * 1024, STAT_KEYS_PER_DAY = 5000, STAT_PER_MIN = 20;
const CORS = { "access-control-allow-origin": "*", "cache-control": "no-store" };
const statSeen = new Set<string>();             // batch numbers already counted, so a retry isn't counted twice
const statHits = new Map<string, number>();     // uploads per address in this minute: memory only, wiped every minute
setInterval(() => statHits.clear(), 60_000);
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

async function addStats(req: Request, ip: string) {
  const reply = (o: any, status = 200) => Response.json(o, { status, headers: CORS });
  if (!db) return reply({ ok: false }, 503);
  const hits = (statHits.get(ip) || 0) + 1; statHits.set(ip, hits);
  if (hits > STAT_PER_MIN) return reply({ ok: false }, 429);
  if (Number(req.headers.get("content-length") || 0) > STAT_MAX_BODY) return reply({ bad: true }, 400);
  let m: any; try { const t = await req.text(); if (t.length > STAT_MAX_BODY) throw 0; m = JSON.parse(t); } catch { return reply({ bad: true }, 400); }
  if (!m || !/^[a-z0-9]{8,24}$/.test(String(m.id)) || (m.src !== "live" && m.src !== "test") || !m.d || typeof m.d !== "object") return reply({ bad: true }, 400);
  if (statSeen.has(m.id)) return reply({ ok: true });
  const lo = isoDay(Date.now() - 15 * 864e5), hi = isoDay(Date.now() + 864e5), rows: { day: string; k: string; n: number }[] = [];
  for (const [day, ks] of Object.entries(m.d)) {
    if (!/^\d{4}-\d\d-\d\d$/.test(day) || day < lo || day > hi || isNaN(Date.parse(day)) || isoDay(Date.parse(day)) !== day || !ks || typeof ks !== "object") continue;
    for (const [k, v] of Object.entries(ks as any)) {
      const n = Math.floor(Number(v));
      if (STAT_KEY.test(k) && n > 0) rows.push({ day, k, n: Math.min(n, STAT_BIG.has(k) ? 100_000 : 500) });
    }
  }
  if (!rows.length) return reply({ ok: true });
  if (statSeen.size > 50_000) statSeen.clear();
  statSeen.add(m.id);
  try {
    // New names are only added while the day has room, so junk uploads can't fill the database.
    await db`insert into stats (src, day, k, n)
      select ${m.src}, r.day, r.k, r.n from jsonb_to_recordset(${JSON.stringify(rows)}::text::jsonb) as r(day date, k text, n bigint)
      where (select count(*) from stats s where s.src = ${m.src} and s.day = r.day) < ${STAT_KEYS_PER_DAY}
      order by r.day, r.k
      on conflict (src, day, k) do update set n = stats.n + excluded.n`;
  } catch (e) { statSeen.delete(m.id); console.error("stats failed", (e as Error).message); return reply({ ok: false }, 500); }
  return reply({ ok: true });
}

const sha = (s: string) => createHash("sha256").update(s).digest();
async function readStats(req: Request, url: URL, ip: string) {
  const key = Bun.env.STATS_KEY || "", hits = (statHits.get("r" + ip) || 0) + 1; statHits.set("r" + ip, hits);
  const no = (status: number) => Response.json({ ok: false }, { status, headers: { "cache-control": "no-store" } });
  if (!db || !key) return no(404);
  if (hits > 60) return no(429);
  if (!timingSafeEqual(sha(req.headers.get("x-stats-key") || ""), sha(key))) return no(403);
  const src = url.searchParams.get("src") === "test" ? "test" : "live";
  const days = Math.min(365, Math.max(1, Number(url.searchParams.get("days")) | 0 || 7)), from = isoDay(Date.now() - (days - 1) * 864e5);
  const sum: Record<string, number> = {}, byDay: Record<string, Record<string, number>> = {};
  for (const r of await db`select k, sum(n)::text as n from stats where src = ${src} and day >= ${from}::date group by k`) sum[r.k] = Number(r.n);
  const lead = isoDay(Date.now() - (days + 30) * 864e5);
  for (const r of await db`select day::text as day, k, n::text as n from stats where src = ${src} and day >= ${lead}::date and (k in ('new','dau') or k like 'ret:%')`)
    (byDay[r.day] ||= {})[r.k] = Number(r.n);
  // Came back: of the players whose Nth day after their first fell in this period (up to yesterday), how many played that day.
  const back = [1, 3, 7, 14, 30].map(n => {
    let came = 0, of = 0;
    for (let i = 1; i <= days; i++) { const d = Date.now() - i * 864e5; came += byDay[isoDay(d)]?.["ret:" + n] || 0; of += byDay[isoDay(d - n * 864e5)]?.new || 0; }
    return { n, came: Math.min(came, of), of };
  });
  const daily = Array.from({ length: days }, (_, i) => { const d = isoDay(Date.now() - (days - 1 - i) * 864e5); return { d, dau: byDay[d]?.dau || 0, new: byDay[d]?.new || 0 }; });
  return Response.json({ ok: true, days, src, sum, back, daily }, { headers: { "cache-control": "no-store" } });
}

const STATS_PAGE = String.raw`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="apple-mobile-web-app-title" content="Acorn stats"><title>Acorn Rush statistics</title>
<style>
:root{color-scheme:light;--page:#f5f4f1;--card:#fff;--ink:#191919;--ink2:#666;--line:#e6e4df;--bar:#257de0;--track:#eef2f7;--h:37,125,224}
@media(prefers-color-scheme:dark){:root{color-scheme:dark;--page:#101010;--card:#191919;--ink:#efefef;--ink2:#9c9c9c;--line:#2c2c2c;--bar:#338ced;--track:#24282d;--h:51,140,237}}
*{box-sizing:border-box}body{margin:0;background:var(--page);color:var(--ink);font:16px/1.45 -apple-system,system-ui,sans-serif;padding:calc(16px + env(safe-area-inset-top)) 16px calc(32px + env(safe-area-inset-bottom))}
main{max-width:640px;margin:0 auto}h1{font-size:22px;margin:0 0 12px}h2{font-size:17px;margin:0 0 2px}p{margin:0}.sub{color:var(--ink2);font-size:14px;margin-bottom:12px}
.seg{display:flex;gap:4px;background:var(--line);border-radius:10px;padding:3px;margin-bottom:8px}.seg button{flex:1;min-height:40px;border:0;border-radius:8px;background:none;color:var(--ink);font:inherit;font-size:14px}.seg button[aria-pressed=true]{background:var(--card);font-weight:600}
section{background:var(--card);border-radius:14px;padding:16px;margin-top:12px}
.tiles{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px}.tile{background:var(--card);border-radius:14px;padding:14px 16px}.tile span{color:var(--ink2);font-size:14px;display:block}.tile b{font-size:26px;font-weight:600}
.row .sub{margin:0}.row{display:grid;grid-template-columns:var(--c,104px) 1fr 52px;gap:10px;align-items:center;min-height:30px;font-size:15px}.row>:last-child{text-align:right;font-variant-numeric:tabular-nums}
.bar{height:14px;background:var(--track);border-radius:0 4px 4px 0;overflow:hidden}.bar i{display:block;height:100%;background:var(--bar);border-radius:0 4px 4px 0;min-width:2px}
.lv{border-top:1px solid var(--line);padding:10px 0}.lv:first-of-type{border-top:0}.lv .top{display:flex;justify-content:space-between;gap:12px;font-size:15px}.lv .top b{white-space:nowrap}.lv .top span{color:var(--ink2);font-size:14px;text-align:right}
.heat{display:flex;gap:2px;margin-top:8px}.heat i{flex:1;height:18px;border-radius:3px;background:var(--track)}.ends{display:flex;justify-content:space-between;color:var(--ink2);font-size:13px;margin-top:3px}
ul{margin:6px 0 0;padding-left:20px}li{margin:6px 0}.note{color:var(--ink2);font-size:14px;margin-top:10px}
.days{display:flex;align-items:flex-end;gap:2px;height:90px;border-bottom:1px solid var(--line)}.days div{flex:1;display:flex;align-items:flex-end;justify-content:center;height:100%}.days i{width:100%;max-width:24px;background:var(--bar);border-radius:4px 4px 0 0}
#tip{min-height:20px;color:var(--ink2);font-size:14px;margin-bottom:6px}
</style></head><body><main>
<h1>Acorn Rush statistics</h1>
<div class="seg" id="src" role="group" aria-label="Which players"><button data-v="live">App Store players</button><button data-v="test">Testers</button></div>
<div class="seg" id="days" role="group" aria-label="Period"><button data-v="1">Today</button><button data-v="7">7 days</button><button data-v="30">30 days</button><button data-v="90">90 days</button></div>
<div id="out"><p class="sub">Loading…</p></div>
</main><script>
(function(){
'use strict';
var $=function(i){return document.getElementById(i)},store=function(k,v){try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}};
// The key sits after the # so it is never sent in an address or written to a server log.
var key=decodeURIComponent(location.hash.slice(1))||store('k')||'';if(key)store('k',key);
var src=store('src')||'test',days=store('days')||'7',ask=0,MIN=20;
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;for(var i=3;i<arguments.length;i++)if(arguments[i])e.appendChild(arguments[i]);return e}
function pct(a,b){return b?Math.round(a/b*100):0}
function num(n){return n>=10?Math.round(n).toLocaleString():String(Math.round(n*10)/10)}
function sec(h,s){var e=el('section');e.appendChild(el('h2','',h));if(s)e.appendChild(el('p','sub',s));return e}
function bar(l,v,max,t,w){var r=el('div','row'),b=el('div','bar'),i=el('i');i.style.width=(max?Math.min(100,v/max*100):0)+'%';if(!v)i.style.minWidth=0;b.appendChild(i);r.appendChild(el('span','',l));r.appendChild(b);r.appendChild(el('span','',t));if(w)r.style.setProperty('--c',w);return r}
function group(s,p){return Object.keys(s).filter(function(k){return k.indexOf(p+':')===0}).map(function(k){return{k:k.slice(p.length+1),n:s[k]}}).sort(function(a,b){return b.n-a.n})}
var HIT={still:'Things standing still',log:'Rolling log',swing:'Swinging pinecone',duck:'Duck'},AD={energy:'More energy',double:'Double acorns',revive:'Keep sliding',streak:'Double daily gift',spin:'Extra spin',acorns:'Free acorns',other:'Other'},
 CAT={sleds:'Sled',hats:'Hat',scarves:'Scarf',trails:'Trail',power:'Power-up',upg:'Upgrade',energy:'Energy'};
var cap=function(x){return x.charAt(0).toUpperCase()+x.slice(1).replace(/_/g,' ')};
function where(b){return b<2?'near the start':b<4?'in the first half':b<6?'around the middle':b<8?'in the second half':'close to the finish'}
function levels(s){var L={};Object.keys(s).forEach(function(k){var p=k.split(':'),l=+p[1];if(!/^(start|win|crash|quit)$/.test(p[0]))return;var o=L[l]=L[l]||{l:l,start:0,win:0,crash:0,quit:0,at:[0,0,0,0,0,0,0,0,0,0]};o[p[0]]+=s[k];if(p[0]==='crash')o.at[+p[2]]+=s[k]});
 return Object.keys(L).map(function(l){return L[l]}).sort(function(a,b){return a.l-b.l})}
function draw(d){
 var s=d.sum,g=function(k){return s[k]||0},out=$('out');out.textContent='';var dau=g('dau'),i0=d.daily.findIndex(function(x){return x.dau}),span=d.days-Math.max(0,i0),L=levels(s),runs=L.reduce(function(a,o){return a+o.start},0);
 if(!dau){out.appendChild(sec('Nothing here yet',src==='live'?'Numbers appear once players have an App Store version with statistics in it.':'Numbers appear a few minutes after a tester plays a version with statistics in it.'));return}
 var tiles=el('div','tiles');[['Players a day',num(dau/span)],['New players',num(g('new'))],['Minutes per player a day',num(g('secs')/60/dau)],['Runs per player a day',num(runs/dau)]].forEach(function(t){tiles.appendChild(el('div','tile','',el('span','',t[0]),el('b','',t[1])))});
 // what stands out
 var tips=[],hard=L.filter(function(o){return o.start>=MIN}).sort(function(a,b){return a.win/a.start-b.win/b.start})[0];
 if(hard)tips.push('Level '+hard.l+' is the hardest: '+Math.min(100,pct(hard.win,hard.start))+'% of tries reach the finish, and most crashes are '+where(hard.at.indexOf(Math.max.apply(null,hard.at)))+'.');
 var reach=[];for(var i=1;i<=200&&s['reach:'+i];i++)reach.push(s['reach:'+i]);
 var dl=0,dp=0;for(i=1;i<reach.length;i++)if(reach[i-1]>=MIN&&1-reach[i]/reach[i-1]>dp){dp=1-reach[i]/reach[i-1];dl=i}
 if(dl)tips.push('The biggest drop is at level '+dl+': '+Math.round(dp*100)+'% of the new players who reach it have not finished it.');
 var b1=d.back[0];if(b1.of>=MIN)tips.push(pct(b1.came,b1.of)+'% of new players come back the next day.');
 if(dau>=MIN)tips.push('For every 10 players, energy runs out '+num(g('empty')/dau*10)+' times a day. '+(g('empty')/dau<.1?'Energy is hardly limiting anyone.':''));
 if(dau>=MIN&&g('earn'))tips.push('Players earn '+num(g('earn')/dau)+' acorns a day each in runs and spend '+num(g('spend')/dau)+'.');
 var t=sec('What stands out');if(tips.length){var ul=el('ul');tips.forEach(function(x){ul.appendChild(el('li','',x))});t.appendChild(ul)}else t.appendChild(el('p','sub','Not enough play yet to say anything reliable. The numbers below can jump around until more people play.'));
 out.appendChild(t);out.appendChild(tiles);
 if(d.days>1){var ds=sec('Players each day'),tip=el('p','','Tap a bar to see its day.');tip.id='tip';ds.appendChild(tip);var w=el('div','days'),mx=Math.max.apply(null,d.daily.map(function(x){return x.dau}).concat(1));
  d.daily.forEach(function(x){var c=el('div'),i=el('i');i.style.height=x.dau/mx*100+'%';var say=x.d+': '+x.dau+' players, '+x.new+' new';c.title=say;c.onclick=c.onmouseenter=function(){tip.textContent=say};c.appendChild(i);w.appendChild(c)});ds.appendChild(w);
  ds.appendChild(el('div','ends','',el('span','',d.daily[0].d),el('span','','Today')));out.appendChild(ds)}
 var r=sec('Do they come back?','Share of new players who played again that many days after their first day.');d.back.forEach(function(b){r.appendChild(b.of?bar('After '+b.n+(b.n>1?' days':' day'),b.came,b.of,pct(b.came,b.of)+'%'):el('div','row','',el('span','','After '+b.n+(b.n>1?' days':' day')),el('span','sub','Too early to tell'),el('span')))});out.appendChild(r);
 if(reach.length){var f=sec('Where do they stop?','How many new players got to each level.');reach.slice(0,25).forEach(function(n,i){f.appendChild(bar('Level '+(i+1),n,reach[0],num(n)))});f.appendChild(el('p','note','Later levels are always lower, because newer players are still on their way.'));out.appendChild(f)}
 if(L.length){var c=sec('Where do they crash?','Each strip is the track from start to finish. Darker means more crashes.');L.slice(0,30).forEach(function(o){var x=el('div','lv');x.appendChild(el('div','top','',el('b','','Level '+o.l),el('span','',num(o.start)+(o.start===1?' try, ':' tries, ')+Math.min(100,pct(o.win,o.start))+'% finish'+(o.quit?', '+o.quit+' closed the app mid-run':''))));
  var h=el('div','heat'),m=Math.max.apply(null,o.at);h.setAttribute('role','img');h.setAttribute('aria-label','Crashes from start to finish: '+o.at.join(', '));o.at.forEach(function(n,i){var q=el('i');q.title=i*10+' to '+(i+1)*10+'% of the track: '+n+' crashes';if(n)q.style.background='rgba(var(--h),'+(.2+.8*n/m)+')';h.appendChild(q)});x.appendChild(h);c.appendChild(x)});c.appendChild(el('div','ends','',el('span','','Start'),el('span','','Finish')));out.appendChild(c)}
 function list(title,sub,rows,name){if(!rows.length)return;var e=sec(title,sub);rows.slice(0,12).forEach(function(q){e.appendChild(bar(name(q.k),q.n,rows[0].n,num(q.n),'150px'))});out.appendChild(e)}
 list('What do they hit?','Crashes by obstacle.',group(s,'hit'),function(k){return HIT[k]||cap(k)});
 var en=sec('Energy, acorns and online races');[['Ran out of energy',g('empty')],['Acorns earned in runs',g('earn')],['Acorns spent',g('spend')],['Online races played',g('race')]].forEach(function(q){var z=el('div','row','',el('span','',q[0]),el('span'),el('span','',num(q[1])));z.style.gridTemplateColumns='1fr 0 auto';en.appendChild(z)});out.appendChild(en);
 list('What do they buy with acorns?','Real-money purchases are in App Store Connect.',group(s,'buy'),function(k){var p=k.split(':');return(CAT[p[0]]||cap(p[0]))+': '+cap(p[1])});
 list('Which bonus videos do they watch?','Videos watched to the end.',group(s,'ad'),function(k){return AD[k]||cap(k)});
 out.appendChild(el('p','note','These are anonymous totals. Players who switched statistics off are not included.'));
}
function msg(h,p){$('out').textContent='';$('out').appendChild(sec(h,p))}
function load(){
 document.querySelectorAll('#src button').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.v===src)});document.querySelectorAll('#days button').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.v===days)});
 var me=++ask;fetch('/stats/data?src='+src+'&days='+days,{headers:{'x-stats-key':key}}).then(function(r){if(r.status===403)throw 'key';if(!r.ok)throw 'down';return r.json()}).then(function(d){if(me===ask)draw(d)}).catch(function(e){if(me!==ask)return;
  if(e==='key')msg('This link is not complete','Open the full private link again, including everything after the # sign.');else msg('Could not load the numbers','Check your connection and try again in a minute.')})}
['src','days'].forEach(function(i){$(i).onclick=function(e){var b=e.target.closest('button');if(!b)return;if(i==='src')src=b.dataset.v;else days=b.dataset.v;store(i,b.dataset.v);load()}});
load();
})();
</script></body></html>`;

async function rpc(fn: string, args: any) {
  if (fn === "turn") return turn(args || {});
  if (fn === "check_name") { const id = String(args?.p_device || ""); return { why: locked.has(id) ? "locked" : nameProblem(args?.p_name, NAME_MAX) }; }
  if (!db) throw new Error("leaderboards are off");
  if (fn === "submit_score") return submitScore(args || {});
  if (fn === "get_board") return getBoard(args || {});
  throw new Error("unknown function");
}

// ---- channels
type WSData = { chans: Map<string, string>; tokens: number; last: number };
type Sock = import("bun").ServerWebSocket<WSData>;
const channels = new Map<string, { members: Map<Sock, string>; meta: Map<string, any> }>();
const okName = (n: any) => typeof n === "string" && /^nm:(room:[A-Z]{4,9}|quick:\d+)$/.test(n);
const send = (ws: Sock, m: any) => { try { ws.send(JSON.stringify(m)); } catch {} };
function presence(name: string) {
  const c = channels.get(name); if (!c) return;
  const state: Record<string, any[]> = {}; for (const [k, m] of c.meta) state[k] = [m];
  const out = JSON.stringify({ t: "pres", ch: name, state });
  for (const ws of c.members.keys()) { try { ws.send(out); } catch {} }
}
function leave(ws: Sock, name: string) {
  const c = channels.get(name); if (!c || !c.members.has(ws)) return;
  const key = c.members.get(ws)!; c.members.delete(ws); ws.data.chans.delete(name);
  if (![...c.members.values()].includes(key)) c.meta.delete(key);
  if (!c.members.size) channels.delete(name); else presence(name);
}

// ---- the pages that shared links land on: /r/CODE (race room), /c/SCORE (endless run), /l/LEVEL/ACORNS (a level) ----
// The big button opens the app through its own address (acornrush://...). Friends without the game get the store for their phone.
// On an iPhone, Safari also shows Apple's own banner, which knows whether the game is installed.
// Android: set the variable GOOGLE_PLAY_URL once the game is live on Google Play. Until then the page says it is coming.
const APPLE_ID = "6850758250", APP_STORE = "https://apps.apple.com/app/id" + APPLE_ID, PLAY = Bun.env.GOOGLE_PLAY_URL || "";
const SHARE_PIC = "https://raw.githubusercontent.com/sanadalhyari/acorn-rush/main/art/share/challenge.jpg";
type Share = { ar: boolean; ua: string };
function shareOf(req: Request, url: URL): Share {
  const l = url.searchParams.get("l");
  return { ar: l ? l === "ar" : /^ar\b/i.test(req.headers.get("accept-language") || ""), ua: req.headers.get("user-agent") || "" };
}
function sharePage(s: Share, p: { title: string; text: string; head: string; intro: string; big: string; open: string; app: string; help?: string }) {
  const t = (en: string, ar: string) => s.ar ? ar : en, android = /android/i.test(s.ua), apple = /iphone|ipad|ipod/i.test(s.ua);
  const ios = `<a class="b s" href="${APP_STORE}">${t("Get it on the App Store", "حمّلها من App Store")}</a>`;
  const play = PLAY ? `<a class="b s" href="${PLAY}">${t("Get it on Google Play", "حمّلها من Google Play")}</a>` : `<p><small>${t("Coming soon to Android.", "قريبًا على أندرويد.")}</small></p>`;
  return `<!doctype html><html lang="${t("en", "ar")}" dir="${t("ltr", "rtl")}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${p.title}</title><meta property="og:title" content="${p.title}"><meta property="og:description" content="${p.text}"><meta property="og:site_name" content="Acorn Rush">
<meta property="og:image" content="${SHARE_PIC}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<meta name="apple-itunes-app" content="app-id=${APPLE_ID}, app-argument=${p.app}"><meta name="theme-color" content="#7fb6e0">
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(#7fb6e0,#f6c27a);font-family:system-ui,-apple-system,sans-serif;color:#3a2410}
.c{background:#fff8ec;border-radius:24px;overflow:hidden;width:100%;max-width:360px;margin:16px;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.18)}.c img{display:block;width:100%;aspect-ratio:1200/630;object-fit:cover;background:#7fb6e0}.i{padding:18px 22px 22px}
h1{margin:0 0 6px;font-size:26px;color:#c23f16}p{margin:8px 0;line-height:1.45}.code{font-size:38px;font-weight:800;background:#f3e3c8;border-radius:14px;padding:8px 0;margin:12px 0}
a.b{display:block;margin:12px 0;padding:14px;border-radius:16px;background:#5a45b4;color:#fff;font-weight:700;font-size:18px;text-decoration:none}a.s{background:#e9d8bb;color:#3a2410}hr{border:0;border-top:2px solid #f1e2c8;margin:18px 0 12px}small{font-size:14px;color:#6b4a2a}</style></head>
<body><div class="c"><img src="${SHARE_PIC}" alt=""><div class="i"><h1>${p.head}</h1><p>${p.intro}</p><div class="code" dir="ltr">${p.big}</div>
<a class="b" href="${p.app}">${p.open}</a>${p.help ? `<p><small>${p.help}</small></p>` : ""}
<hr><p><b>${t("Don't have the game yet?", "ليست عندك اللعبة بعد؟")}</b></p>${android ? "" : ios}${apple ? "" : play}
${android && !PLAY ? "" : `<p><small>${t("After installing, come back to this page and tap the purple button.", "بعد التحميل، ارجع إلى هذه الصفحة واضغط الزر البنفسجي.")}</small></p>`}
</div></div></body></html>`;
}
function invitePage(s: Share, code: string) {
  return sharePage(s, s.ar
    ? { title: "سابقني في Acorn Rush! 🐿️", text: `اضغط لتنضم إلى سباقي. رمز الغرفة ${code}.`, head: "🐿️ سابقني!", intro: "صديقك ينتظرك في سباق زلاجات في <b>Acorn Rush</b>.", big: code, open: "افتح Acorn Rush", app: "acornrush://race/" + code,
        help: "إذا لم يعمل الزر، افتح اللعبة واضغط <b>سباق أونلاين</b> ثم <b>انضم برمز</b> واكتب الرمز أعلاه." }
    : { title: "Race me in Acorn Rush! 🐿️", text: `Tap to join my sled race. Room code ${code}.`, head: "🐿️ Race me!", intro: "Your friend is waiting in an <b>Acorn Rush</b> sled race.", big: code, open: "Open Acorn Rush", app: "acornrush://race/" + code,
        help: "If the button does nothing, open the game, tap <b>Online race</b>, then <b>Join with code</b> and type the code above." });
}
// level 0 = an endless run
function challengePage(s: Share, score: number, level = 0) {
  const n = score.toLocaleString("en-US"), app = level ? `acornrush://level/${level}/${score}` : `acornrush://endless/${score}`;
  return sharePage(s, s.ar
    ? { title: `هل تستطيع التغلّب على ${n}؟ 🐿️`, text: level ? `نتيجتي في المستوى ${level} من Acorn Rush. اضغط لتخوض التحدي.` : "نتيجتي في جولة بلا نهاية في Acorn Rush. اضغط لتخوض التحدي.", head: "🐿️ هل تتغلّب عليّ؟",
        intro: level ? `البلوط الذي جمعه صديقك في المستوى ${level} من <b>Acorn Rush</b>:` : "نتيجة صديقك في جولة بلا نهاية في <b>Acorn Rush</b>:", big: (level ? "🌰 " : "") + n, open: "اقبل التحدي", app }
    : { title: `Can you beat ${n}? 🐿️`, text: level ? `My acorns on level ${level} of Acorn Rush. Tap to take the challenge.` : "My score in an endless run in Acorn Rush. Tap to take the challenge.", head: "🐿️ Can you beat me?",
        intro: level ? `Your friend's acorns on level ${level} of <b>Acorn Rush</b>:` : "Your friend's score in an <b>Acorn Rush</b> endless run:", big: (level ? "🌰 " : "") + n, open: "Take the challenge", app });
}

Bun.serve<WSData, {}>({
  port: PORT,
  fetch(req, server) {
    const url = new URL(req.url);
    const ip = () => req.headers.get("x-real-ip") || server.requestIP(req)?.address || "?"; // only for the upload limit, never stored
    if (url.pathname === "/stats" && req.method === "POST") return addStats(req, ip());
    if (url.pathname === "/stats/data") return readStats(req, url, ip());
    if (url.pathname === "/stats") return new Response(STATS_PAGE, { headers: { "content-type": "text/html; charset=utf-8", "referrer-policy": "no-referrer", "x-robots-tag": "noindex", "x-frame-options": "DENY",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'" } });
    if (url.pathname === "/health") return new Response("ok " + channels.size);
    const page = (html: string) => new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
    const inv = url.pathname.match(/^\/r\/([A-Za-z]{4})\/?$/);
    if (inv) return page(invitePage(shareOf(req, url), inv[1].toUpperCase()));
    const dare = url.pathname.match(/^\/c\/([1-9]\d{0,5})\/?$/);
    if (dare) return page(challengePage(shareOf(req, url), Number(dare[1])));
    const lvl = url.pathname.match(/^\/l\/([1-9]\d{0,2})\/([1-9]\d{0,5})\/?$/);
    if (lvl) return page(challengePage(shareOf(req, url), Number(lvl[2]), Number(lvl[1])));
    if (server.upgrade(req, { data: { chans: new Map(), tokens: RATE, last: Date.now() } })) return;
    return new Response("Nutmeg's Leaf Slide game server", { status: 200 });
  },
  websocket: {
    maxPayloadLength: MAX_MSG,
    idleTimeout: 60,   // Bun pings idle sockets; dead ones close and leave their rooms
    sendPings: true,
    async message(ws, raw) {
      const d = ws.data, now = Date.now();
      d.tokens = Math.min(RATE, d.tokens + (now - d.last) / 1000 * RATE); d.last = now;
      if (d.tokens < 1) return; d.tokens--;
      let m: any; try { m = JSON.parse(String(raw)); } catch { return; }
      if (!m || typeof m !== "object") return;
      const name = m.ch;
      switch (m.t) {
        case "join": {
          if (!okName(name) || !UUID_RE.test(String(m.key))) return send(ws, { t: "err", ch: name, error: "bad channel" });
          if (d.chans.size >= MAX_CHANNELS && !d.chans.has(name)) return send(ws, { t: "err", ch: name, error: "too many channels" });
          let c = channels.get(name); if (!c) { c = { members: new Map(), meta: new Map() }; channels.set(name, c); }
          if (c.members.size >= MAX_PER_CHANNEL && !c.members.has(ws)) return send(ws, { t: "err", ch: name, error: "full" });
          c.members.set(ws, m.key); d.chans.set(name, m.key);
          send(ws, { t: "joined", ch: name }); presence(name); return;
        }
        case "track": case "untrack": {
          const c = channels.get(name); if (!c || !c.members.has(ws)) return;
          const key = c.members.get(ws)!;
          if (m.t === "track" && m.meta && typeof m.meta === "object") {
            const pid = UUID_RE.test(String(m.meta.pid)) ? String(m.meta.pid) : key;
            c.meta.set(key, { ...m.meta, name: nameFor(m.meta.name, pid) });   // everyone in the room gets the same, checked name
          } else c.meta.delete(key);
          presence(name); return;
        }
        case "leave": return leave(ws, name);
        case "b": {
          const c = channels.get(name); if (!c || !c.members.has(ws) || typeof m.event !== "string") return;
          const out = JSON.stringify({ t: "b", ch: name, event: m.event, payload: m.payload });
          for (const other of c.members.keys()) if (other !== ws) { try { other.send(out); } catch {} }
          return;
        }
        case "rpc": {
          try { send(ws, { t: "rpc", id: m.id, data: await rpc(m.fn, m.args) }); }
          catch (e) { send(ws, { t: "rpc", id: m.id, error: { message: String((e as Error).message || e).slice(0, 200) } }); }
          return;
        }
      }
    },
    close(ws) { for (const name of [...ws.data.chans.keys()]) leave(ws, name); },
  },
});
console.log("listening on", PORT);
