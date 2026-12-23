// Nutmeg's Leaf Slide: game server (Railway Function, Bun).
// One WebSocket per player. It relays lobby presence and messages between players in the same channel
// (rooms, quick-match lobby, WebRTC signalling) and serves the leaderboards from Postgres.
// Positions and voice normally go phone to phone; this server only relays positions when a direct link fails.
import { SQL } from "bun";
import { createHmac } from "node:crypto";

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
`;
const NAME_RE = /^[A-Z][a-z]{2,9} [A-Z][a-z]{2,9} [0-9]{1,2}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

if (db) { try { await db.unsafe(SCHEMA); console.log("schema ready"); } catch (e) { console.error("schema failed", (e as Error).message); } }
else console.warn("No DATABASE_URL: leaderboards are off");

function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  return y + "-W" + String(Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7)).padStart(2, "0");
}

async function submitScore(a: any) {
  const device = String(a.p_device || ""), name = String(a.p_name || ""), kind = String(a.p_kind || "");
  let value = Number(a.p_value) | 0;
  if (!UUID_RE.test(device) || !NAME_RE.test(name)) throw new Error("bad player");
  if (kind !== "run" && kind !== "wins") throw new Error("bad kind");
  if (kind === "run" && (value < 1 || value > 1500)) throw new Error("bad value");
  if (kind === "wins") value = 1;
  const w = isoWeek();
  const [p] = await db!`insert into players (device, name) values (${device}, ${name})
    on conflict (device) do update set name = excluded.name returning last_submit`;
  if (new Date(p.last_submit).getTime() > Date.now() - 15000) return { ok: false, reason: "too_fast" };
  await db!`update players set last_submit = now() where device = ${device}`;
  for (const period of [w, "all"]) {
    if (kind === "run")
      await db!`insert into scores (device, kind, period, value) values (${device}, 'run', ${period}, ${value})
        on conflict (device, kind, period) do update set value = greatest(scores.value, excluded.value),
        updated_at = case when excluded.value > scores.value then now() else scores.updated_at end`;
    else
      await db!`insert into scores (device, kind, period, value) values (${device}, 'wins', ${period}, 1)
        on conflict (device, kind, period) do update set value = scores.value + 1, updated_at = now()`;
  }
  return { ok: true };
}

async function getBoard(a: any) {
  const kind = a.p_kind === "wins" ? "wins" : "run";
  const period = a.p_period === "week" ? isoWeek() : "all";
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
  return { top: top.map((r: any) => ({ rank: Number(r.rk), name: r.name, value: r.value, me: r.device === device })), me, week: isoWeek() };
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

async function rpc(fn: string, args: any) {
  if (fn === "turn") return turn(args || {});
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

// The page a shared invite link lands on. Tapping the button opens the app (acornrush://race/CODE);
// people without the app get the room code and how to get the game. Optional env TESTFLIGHT_URL adds a "Get the beta" button.
function invitePage(code: string) {
  const app = "acornrush://race/" + code, tf = Bun.env.TESTFLIGHT_URL || "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Race me in Acorn Rush!</title><meta property="og:title" content="Race me in Acorn Rush! 🐿️">
<meta property="og:description" content="Tap to join my sled race. Room code ${code}."><meta name="theme-color" content="#7fb6e0">
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:linear-gradient(#7fb6e0,#f6c27a);font-family:system-ui,-apple-system,sans-serif;color:#3a2410}
.c{background:#fff8ec;border-radius:24px;padding:28px 24px;max-width:340px;margin:16px;text-align:center;box-shadow:0 10px 30px rgba(0,0,0,.18)}
h1{margin:0 0 6px;font-size:26px;color:#d2481c}p{margin:8px 0;line-height:1.4}.code{font-size:34px;font-weight:800;letter-spacing:6px;background:#f3e3c8;border-radius:14px;padding:8px 0;margin:12px 0}
a.b{display:block;margin:12px 0;padding:14px;border-radius:16px;background:#3a7bd5;color:#fff;font-weight:700;font-size:18px;text-decoration:none}a.s{background:#e9d8bb;color:#3a2410}small{opacity:.75}</style></head>
<body><div class="c"><h1>🐿️ Race me!</h1><p>Your friend is waiting in an <b>Acorn Rush</b> sled race.</p>
<a class="b" href="${app}">Open Acorn Rush</a><div class="code">${code}</div>
<p><small>If the button does nothing, open the game, tap <b>Online race</b>, then <b>Join with code</b> and type the code above.</small></p>
${tf ? `<a class="b s" href="${tf}">Don't have it? Get the game</a>` : `<p><small>Don't have the game yet? It's in testing on iPhone: ask your friend to invite you as a tester, then open this link again.</small></p>`}
</div></body></html>`;
}

Bun.serve<WSData, {}>({
  port: PORT,
  fetch(req, server) {
    const url = new URL(req.url);
    if (url.pathname === "/health") return new Response("ok " + channels.size);
    // friend invite links: /r/CODE opens the game straight into that room (or explains how to get it)
    const inv = url.pathname.match(/^\/r\/([A-Za-z]{4})\/?$/);
    if (inv) return new Response(invitePage(inv[1].toUpperCase()), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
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
          if (m.t === "track" && m.meta && typeof m.meta === "object") c.meta.set(key, m.meta); else c.meta.delete(key);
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
