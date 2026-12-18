// Hält die eine Spielwelt im Speicher, lässt sie im Takt weiterlaufen und sichert sie in PostgreSQL.
import { gzipSync, gunzipSync } from 'node:zlib';
import { pool } from '../db.js';
import { logError } from '../errlog.js';
import { createWorld, tick, addCompany, removeCompany, setBots, ranking, WORLD_VERSION } from './world.js';
import { setLogoImage, logoBase } from './awards.js';

let W = null;
let dirty = false;
let names = {}; // userId -> Anzeigename
let timer = null;
// Eigene Logos: userId -> { hash, ar }. Die Tabelle logos ist maßgeblich: Gibt es dort ein Bild, trägt die Firma es,
// auch nach einer neuen Welt, einem Firmen-Reset oder dem Wiederherstellen einer Sicherung.
let logos = {};
let logosOn = true; // Verwaltung kann eigene Logos abschalten (Einstellung logo_upload = 0), die Bilder bleiben gespeichert

export const world = () => W;
export const userNames = () => names;
export const markDirty = () => { dirty = true; };
export const currentRanking = () => ranking(W, names).filter((f) => !f.test); // ohne Testfirmen

export async function loadNames() {
  // Nur Spieler: Admin-Konten haben keine Firma
  const { rows } = await pool.query("select id, display_name from users where role = 'player'");
  names = Object.fromEntries(rows.map((r) => [String(r.id), r.display_name]));
}

export async function getSetting(key, fallback = '') {
  const { rows } = await pool.query('select value from settings where key = $1', [key]);
  return rows[0]?.value ?? fallback;
}
export async function setSetting(key, value) {
  await pool.query('insert into settings (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value', [key, String(value)]);
}

// Breite und Höhe stehen im Kopf jeder PNG-Datei (Byte 16 bis 23)
export async function loadLogos() {
  const { rows } = await pool.query('select user_id, hash, substring(data from 17 for 8) as dim from logos');
  logos = Object.fromEntries(rows.map((r) => [String(r.user_id), { hash: r.hash, ar: r.dim.length === 8 ? r.dim.readUInt32BE(0) / Math.max(1, r.dim.readUInt32BE(4)) : 1 }]));
  logosOn = (await getSetting('logo_upload', '1')) !== '0';
}
export const logosEnabled = () => logosOn;
export const userLogo = (userId) => logos[String(userId)] || null;
function applyLogo(C) {
  if (!C || C.bot) return;
  const L = logosOn ? logos[String(C.userId)] : null;
  if (L) { if (C.logo?.img !== L.hash) { setLogoImage(C, L.hash, L.ar); dirty = true; } } else if (C.logo?.img) { setLogoImage(C, null); dirty = true; }
}
const syncLogos = () => { if (W) for (const C of Object.values(W.companies)) applyLogo(C); };
// Neues oder entferntes Bild eines Spielers (null = entfernt)
export function setUserLogo(userId, L) {
  if (L) logos[String(userId)] = { hash: L.hash, ar: L.ar || 1 }; else delete logos[String(userId)];
  applyLogo(companyOf(userId));
}
export async function setLogosOn(on) {
  logosOn = !!on;
  await setSetting('logo_upload', on ? '1' : '0');
  syncLogos();
}

export async function loadWorld() {
  await loadNames();
  await loadLogos();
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
  syncLogos();
  tick(W);
  await save();
  await loadLastSnap();
}

export function companyOf(userId) {
  return Object.values(W.companies).find((c) => String(c.userId) === String(userId)) || null;
}

export function ensureCompany(userId, firmName) {
  let C = companyOf(userId);
  if (!C) {
    C = addCompany(W, { userId: Number(userId), name: firmName || `${names[userId] || 'Neue'}s IT`.slice(0, 28) });
    applyLogo(C);
    dirty = true;
  }
  return C;
}

export async function save() {
  if (!W) return;
  const state = JSON.stringify(W);
  perf.bytes = state.length; perf.savedAt = new Date().toISOString();
  await pool.query(
    'insert into world (id, generation, state, saved_at) values (1, $1, $2, now()) on conflict (id) do update set generation = excluded.generation, state = excluded.state, saved_at = now()',
    [W.generation, state],
  );
  dirty = false;
}

// Laufzeitwerte für die Verwaltung: gleitender Mittelwert von Takt und Speichern
const perf = { tickMs: 0, tickMax: 0, saveMs: 0, bytes: 0, savedAt: null, startedAt: new Date().toISOString() };
export const perfStats = () => ({ ...perf, tickMs: Math.round(perf.tickMs * 10) / 10, saveMs: Math.round(perf.saveMs) });

export function start() {
  let n = 0;
  timer = setInterval(async () => {
    try {
      const t0 = performance.now();
      tick(W);
      const dt = performance.now() - t0;
      perf.tickMs = perf.tickMs ? perf.tickMs * 0.95 + dt * 0.05 : dt; perf.tickMax = Math.max(perf.tickMax * 0.999, dt);
      // Alle 15 Sekunden sichern, oder sofort, wenn ein Spieler etwas geändert hat (höchstens jede Sekunde)
      if (dirty || ++n % 15 === 0) { const s0 = performance.now(); await save(); perf.saveMs = perf.saveMs ? perf.saveMs * 0.9 + (performance.now() - s0) * 0.1 : performance.now() - s0; }
      if (Date.now() - lastSnap > SNAP_EVERY && !snapping) { snapping = true; snapshot('Automatisch').catch((e) => logError('server', e)).finally(() => { snapping = false; }); }
    } catch (err) {
      console.error('[welt] Fehler im Takt:', err);
      logError('server', err);
    }
  }, 1000);
}

export async function stop() {
  clearInterval(timer);
  await save().catch((e) => console.error('[welt] Sichern beim Beenden fehlgeschlagen:', e.message));
}

/* ---------- Sicherungen: alle 6 Stunden ein Abbild der Welt, die letzten 28 bleiben (also etwa eine Woche) ---------- */
const SNAP_EVERY = 6 * 3600 * 1000, SNAP_KEEP = 28;
let lastSnap = 0, snapping = false;

export async function snapshot(note = '') {
  if (!W) return null;
  const buf = gzipSync(Buffer.from(JSON.stringify(W)), { level: 6 });
  const { rows } = await pool.query('insert into world_snapshots (generation, game_t, note, state) values ($1, $2, $3, $4) returning id', [W.generation, W.t || 0, String(note).slice(0, 80), buf]);
  await pool.query('delete from world_snapshots where id not in (select id from world_snapshots order by taken_at desc limit $1)', [SNAP_KEEP]);
  lastSnap = Date.now();
  return Number(rows[0].id);
}

export async function listSnapshots() {
  const { rows } = await pool.query('select id, generation, game_t, note, octet_length(state) as bytes, taken_at from world_snapshots order by taken_at desc');
  return rows.map((r) => ({ id: Number(r.id), generation: r.generation, t: r.game_t, note: r.note, bytes: Number(r.bytes), at: r.taken_at }));
}

async function loadLastSnap() {
  const { rows } = await pool.query('select max(taken_at) as at from world_snapshots');
  lastSnap = rows[0]?.at ? new Date(rows[0].at).getTime() : 0;
}

// Welt aus einer Sicherung zurückholen. Vorher wird der jetzige Stand selbst gesichert, so lässt sich alles rückgängig machen.
export async function restoreSnapshot(id) {
  const { rows } = await pool.query('select state from world_snapshots where id = $1', [id]);
  if (!rows[0]) return { error: 'Diese Sicherung gibt es nicht mehr.' };
  let S;
  try { S = JSON.parse(gunzipSync(rows[0].state).toString('utf8')); } catch { return { error: 'Die Sicherung ist beschädigt.' }; }
  if (!S || typeof S !== 'object' || !S.companies) return { error: 'Die Sicherung ist beschädigt.' };
  if (S.v !== WORLD_VERSION) return { error: 'Die Sicherung stammt von einer älteren Spielversion und passt nicht mehr.' };
  await snapshot('Vor dem Wiederherstellen');
  await loadNames();
  W = S;
  W.lastReal = Date.now(); // die Zeit seit der Sicherung nicht nachholen
  // Spieler, die es nicht mehr gibt, verschwinden; neue Spieler bekommen eine Firma
  for (const C of Object.values(W.companies)) if (!C.bot && !names[C.userId]) removeCompany(W, C.id);
  for (const uid of Object.keys(names)) ensureCompany(uid);
  syncLogos();
  await save();
  return { ok: true };
}

export async function resetWorld() {
  const old = W;
  await snapshot('Vor dem Zurücksetzen').catch((e) => logError('server', e));
  const rank = ranking(old, names).filter((f) => !f.test);
  await pool.query('insert into world_history (generation, ranking) values ($1, $2) on conflict (generation) do update set ranking = excluded.ranking, ended_at = now()', [old.generation, JSON.stringify(rank)]);
  const bots = Object.values(old.companies).filter((c) => c.bot).length;
  W = createWorld({ generation: old.generation + 1, speed: old.speed, bots });
  // Alle Spieler starten mit ihrem Firmennamen, ihrer Farbe und ihrem Logo neu
  for (const C of Object.values(old.companies)) {
    if (C.bot || !names[C.userId]) continue;
    const N = addCompany(W, { userId: C.userId, name: C.name, color: C.color });
    if (C.logo) N.logo = logoBase(C.logo);
    if (C.slogan) N.slogan = C.slogan;
  }
  syncLogos();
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
  const { name, color, logo, slogan } = C;
  removeCompany(W, C.id);
  const N = addCompany(W, { userId: C.userId, name, color });
  if (logo) N.logo = logoBase(logo);
  if (slogan) N.slogan = slogan;
  applyLogo(N);
  dirty = true;
  return N;
}

export function setBotCount(n) { setBots(W, n); dirty = true; }
