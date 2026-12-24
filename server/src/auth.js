// Konten und Sitzungen: Passwörter mit scrypt, Sitzungen als zufälliges Token im HttpOnly-Cookie.
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { pool } from './db.js';
import { config } from './config.js';

const scrypt = promisify(crypto.scrypt);
const SESSION_DAYS = 60;
export const COOKIE = 'bc_session';
// Admin-Sitzungen haben ein eigenes Cookie, das der Browser nur an /api/admin schickt. So kann man im selben
// Browser gleichzeitig als Spieler spielen und als Admin verwalten, und das Spiel bekommt das Admin-Cookie nie zu sehen.
export const ADMIN_COOKIE = 'bc_admin';
const ADMIN_DAYS = 7;

export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

export const PW_MAX = 128;
export async function checkPassword(pw, stored) {
  if (String(pw).length > PW_MAX) return false; // überlange Passwörter gar nicht erst rechnen
  const [kind, salt, hash] = String(stored).split('$');
  if (kind !== 'scrypt') return false;
  const key = await scrypt(pw, Buffer.from(salt, 'base64'), 64);
  const want = Buffer.from(hash, 'base64');
  return want.length === key.length && crypto.timingSafeEqual(want, key);
}

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

export async function createSession(userId, days = SESSION_DAYS) {
  const token = crypto.randomBytes(32).toString('base64url');
  await pool.query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + $3 * interval '1 day')", [sha(token), userId, days]);
  await pool.query('update users set last_login = now(), last_seen = now() where id = $1', [userId]);
  seen.set(String(userId), Date.now());
  return token;
}

export async function deleteOtherSessions(userId, token) {
  await pool.query('delete from sessions where user_id = $1 and token_hash <> $2', [userId, sha(token || '')]);
}

export async function deleteSession(token) {
  if (token) await pool.query('delete from sessions where token_hash = $1', [sha(token)]);
}

// "Zuletzt aktiv" höchstens jede Minute pro Konto in die Datenbank schreiben (das Spiel fragt alle 2 Sekunden)
const seen = new Map();
export function touchUser(userId) {
  const k = String(userId), now = Date.now();
  if (now - (seen.get(k) || 0) < 60000) return;
  seen.set(k, now);
  pool.query('update users set last_seen = now() where id = $1', [userId]).catch(() => {});
}

export async function userFromToken(token) {
  if (!token) return null;
  const { rows } = await pool.query(
    'select u.id, u.username, u.display_name, u.is_admin, u.role, u.tester, u.notes_seen, u.announce_seen from sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()',
    [sha(token)],
  );
  return rows[0] || null;
}

export function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    // Kaputt kodierte Cookies (z. B. von anderen Seiten auf derselben Domain) dürfen keinen Fehler 500 auslösen
    try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); } catch { /* ignorieren */ }
  }
  return out;
}

export function sessionCookie(token, req) {
  const secure = config.cookieSecure || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  if (!token) return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`;
}

export const ADMIN_SESSION_DAYS = ADMIN_DAYS;
export function adminCookie(token, req) {
  const secure = config.cookieSecure || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  const base = `${ADMIN_COOKIE}=${token ? encodeURIComponent(token) : ''}; Path=/api/admin; HttpOnly; SameSite=Strict`;
  return `${base}; Max-Age=${token ? ADMIN_DAYS * 86400 : 0}${secure}`;
}

// Zähler pro Zeitfenster gegen Spam und Passwort-Raten. Liegen im Speicher, das reicht für einen Server.
const buckets = new Map();
const MIN = 60 * 1000;
// Zählt einen Treffer und meldet, ob das Limit damit überschritten ist
export function hit(key, max, ms) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.reset <= now) { b = { n: 0, reset: now + ms }; buckets.set(key, b); }
  b.n++;
  return b.n > max;
}
// Nimmt einen Treffer zurück (z. B. wenn die Aktion danach doch gescheitert ist)
export function unhit(key) {
  const b = buckets.get(key);
  if (b && b.n > 0) b.n--;
}
// Prüft nur, ohne zu zählen
export function over(key, max) {
  const b = buckets.get(key);
  return !!b && b.reset > Date.now() && b.n >= max;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k);
}, 5 * MIN).unref();

// Höchstens 10 Fehlversuche pro IP in 10 Minuten
export const tooManyAttempts = (ip) => over(`fail:${ip}`, 10);
export const noteFailedAttempt = (ip) => hit(`fail:${ip}`, 10, 10 * MIN);
// Höchstens 10 falsche Passwörter pro Konto in 15 Minuten, egal von welcher IP
export const accountLocked = (name) => over(`acct:${name.toLowerCase()}`, 10);
export const noteFailedLogin = (name) => hit(`acct:${name.toLowerCase()}`, 10, 15 * MIN);

export async function cleanupSessions() {
  await pool.query('delete from sessions where expires_at < now()');
}
