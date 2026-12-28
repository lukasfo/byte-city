// Spielzeit für die Verwaltung: Das offene Spiel fragt regelmäßig /api/state ab, im Vordergrund alle 2 Sekunden,
// im Hintergrund etwa alle 30 bis 60. Aus den Abständen ergibt sich, wie lange es offen war.
import { pool } from './db.js';

const GAP_OPEN = 95 * 1000; // Browser bremsen Hintergrund-Tabs auf eine Abfrage pro Minute
const GAP_ACTIVE = 15 * 1000;
const FLUSH_EVERY = 60 * 1000;

const last = new Map(); // Konto → letzte Abfrage: open = egal wie, active = im Vordergrund
let pending = new Map(); // Konto|Tag → noch nicht gespeicherte Millisekunden

const dayFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' });
export const dayOf = (ms) => dayFmt.format(ms); // JJJJ-MM-TT

function add(map, key, open, active) {
  const p = map.get(key) || { open: 0, active: 0 };
  p.open += open; p.active += active;
  map.set(key, p);
}

// Größere Lücken zählen nicht: Dann war das Spiel zu oder der Rechner im Ruhezustand
export function trackPlay(userId, background = false, now = Date.now()) {
  const id = String(userId), l = last.get(id) || { open: 0, active: 0 };
  const step = (since, max) => (now > since && now - since <= max ? now - since : 0);
  const open = step(l.open, GAP_OPEN), active = background ? 0 : step(l.active, GAP_ACTIVE);
  if (open) add(pending, `${id}|${dayOf(now)}`, open, active);
  last.set(id, { open: now, active: background ? l.active : now });
}

// Gibt die offenen Zeiten in ganzen Sekunden heraus, Reste unter einer Sekunde bleiben für das nächste Mal
export function takePending(now = Date.now()) {
  const out = [], rest = new Map();
  for (const [key, p] of pending) {
    const [userId, day] = key.split('|');
    const open = Math.floor(p.open / 1000), active = Math.floor(p.active / 1000);
    if (open || active) out.push({ userId, day, open, active });
    if (day === dayOf(now)) rest.set(key, { open: p.open - open * 1000, active: p.active - active * 1000 });
  }
  pending = rest;
  return out;
}

export async function flushPlay() {
  const rows = takePending();
  if (!rows.length) return;
  try {
    // Der Join lässt Konten weg, die inzwischen gelöscht sind
    await pool.query(`insert into play_time (user_id, day, open_s, active_s)
      select u.id, x.day, x.open_s, x.active_s from unnest($1::bigint[], $2::date[], $3::int[], $4::int[]) as x(user_id, day, open_s, active_s) join users u on u.id = x.user_id
      on conflict (user_id, day) do update set open_s = play_time.open_s + excluded.open_s, active_s = play_time.active_s + excluded.active_s`,
    [rows.map((r) => r.userId), rows.map((r) => r.day), rows.map((r) => r.open), rows.map((r) => r.active)]);
  } catch (err) {
    for (const r of rows) add(pending, `${r.userId}|${r.day}`, r.open * 1000, r.active * 1000); // beim nächsten Mal wieder versuchen
    throw err;
  }
}

export function startPlay(onError) {
  setInterval(() => {
    const now = Date.now();
    for (const [id, l] of last) if (now - l.open > GAP_OPEN) last.delete(id);
    flushPlay().catch(onError);
  }, FLUSH_EVERY).unref();
}

// Sekunden je Konto: heute, letzte 7 Tage (mit heute) und insgesamt, dazu der erste erfasste Tag auf dem Server
export async function playStats() {
  const { rows } = await pool.query(`select user_id, min(day)::text as since,
      coalesce(sum(open_s) filter (where day = $1::date), 0)::int as today_open, coalesce(sum(active_s) filter (where day = $1::date), 0)::int as today_active,
      coalesce(sum(open_s) filter (where day > $1::date - 7), 0)::int as week_open, coalesce(sum(active_s) filter (where day > $1::date - 7), 0)::int as week_active,
      sum(open_s)::int as total_open, sum(active_s)::int as total_active
    from play_time group by user_id`, [dayOf(Date.now())]);
  const users = {};
  for (const r of rows) {
    users[String(r.user_id)] = {
      today: { open: r.today_open, active: r.today_active },
      week: { open: r.week_open, active: r.week_active },
      total: { open: r.total_open, active: r.total_active },
    };
  }
  return { since: rows.map((r) => r.since).sort()[0] || null, users };
}
