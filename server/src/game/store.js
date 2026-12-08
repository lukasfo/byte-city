// Hält die eine Spielwelt im Speicher, lässt sie im Takt weiterlaufen und sichert sie in PostgreSQL.
import { pool } from '../db.js';
import { createWorld, tick, addCompany, removeCompany, setBots, ranking, WORLD_VERSION } from './world.js';

let W = null;
let dirty = false;
let names = {}; // userId -> Anzeigename
let timer = null;

export const world = () => W;
export const userNames = () => names;
export const markDirty = () => { dirty = true; };

export async function loadNames() {
  const { rows } = await pool.query('select id, display_name from users');
  names = Object.fromEntries(rows.map((r) => [String(r.id), r.display_name]));
}

export async function getSetting(key, fallback = '') {
  const { rows } = await pool.query('select value from settings where key = $1', [key]);
  return rows[0]?.value ?? fallback;
}
export async function setSetting(key, value) {
  await pool.query('insert into settings (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value', [key, String(value)]);
}

export async function loadWorld() {
  await loadNames();
  const { rows } = await pool.query('select state from world where id = 1');
  if (rows[0]) {
    W = rows[0].state;
    const away = (Date.now() - W.lastReal) / 3600000;
    console.log(`[welt] Welt ${W.generation} geladen, Server war ${away.toFixed(1)} Std. aus, wird nachgeholt (höchstens 72 Spielstunden)`);
  } else {
    W = createWorld({ generation: 1, speed: await getSetting('speed', 'normal'), bots: Number(await getSetting('bots', '3')) });
    await save();
    console.log('[welt] Neue Welt angelegt');
  }
  // Neue Kartenversion: alte Welt in die Ruhmeshalle, alle starten in der neuen Stadt neu
  if (W.v !== WORLD_VERSION) {
    console.log(`[welt] Spielstand hat alte Version ${W.v}, starte eine neue Stadt (Version ${WORLD_VERSION})`);
    await resetWorld();
  }
  // Konten ohne Firma (z. B. nach Datenverlust) bekommen eine
  for (const id of Object.keys(names)) ensureCompany(id);
  tick(W);
  await save();
}

export function companyOf(userId) {
  return Object.values(W.companies).find((c) => String(c.userId) === String(userId)) || null;
}

export function ensureCompany(userId, firmName) {
  let C = companyOf(userId);
  if (!C) {
    C = addCompany(W, { userId: Number(userId), name: firmName || `${names[userId] || 'Neue'}s IT`.slice(0, 28) });
    dirty = true;
  }
  return C;
}

export async function save() {
  if (!W) return;
  await pool.query(
    'insert into world (id, generation, state, saved_at) values (1, $1, $2, now()) on conflict (id) do update set generation = excluded.generation, state = excluded.state, saved_at = now()',
    [W.generation, JSON.stringify(W)],
  );
  dirty = false;
}

export function start() {
  let n = 0;
  timer = setInterval(async () => {
    try {
      tick(W);
      // Alle 15 Sekunden sichern, oder sofort, wenn ein Spieler etwas geändert hat (höchstens jede Sekunde)
      if (dirty || ++n % 15 === 0) await save();
    } catch (err) {
      console.error('[welt] Fehler im Takt:', err);
    }
  }, 1000);
}

export async function stop() {
  clearInterval(timer);
  await save().catch((e) => console.error('[welt] Sichern beim Beenden fehlgeschlagen:', e.message));
}

export async function resetWorld() {
  const old = W;
  const rank = ranking(old, names);
  await pool.query('insert into world_history (generation, ranking) values ($1, $2) on conflict (generation) do update set ranking = excluded.ranking, ended_at = now()', [old.generation, JSON.stringify(rank)]);
  const bots = Object.values(old.companies).filter((c) => c.bot).length;
  W = createWorld({ generation: old.generation + 1, speed: old.speed, bots });
  // Alle Spieler starten mit ihrem Firmennamen und ihrer Farbe neu
  for (const C of Object.values(old.companies)) {
    if (C.bot || !names[C.userId]) continue;
    addCompany(W, { userId: C.userId, name: C.name, color: C.color });
  }
  await save();
}

export async function history() {
  const { rows } = await pool.query('select generation, ended_at, ranking from world_history order by generation desc limit 20');
  return rows;
}

export function removeUserCompany(userId) {
  const C = companyOf(userId);
  if (C) removeCompany(W, C.id);
  delete names[userId];
  dirty = true;
}

// Eine Firma von vorne starten lassen (Admin): gleicher Name und gleiche Farbe, alles andere neu
export function resetUserCompany(userId) {
  const C = companyOf(userId);
  if (!C) return null;
  const { name, color } = C;
  removeCompany(W, C.id);
  const N = addCompany(W, { userId: C.userId, name, color });
  dirty = true;
  return N;
}

export function setBotCount(n) { setBots(W, n); dirty = true; }
