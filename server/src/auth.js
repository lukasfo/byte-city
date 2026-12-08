// Konten und Sitzungen: Passwörter mit scrypt, Sitzungen als zufälliges Token im HttpOnly-Cookie.
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { pool } from './db.js';

const scrypt = promisify(crypto.scrypt);
const SESSION_DAYS = 60;
export const COOKIE = 'bc_session';

export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}

export async function checkPassword(pw, stored) {
  const [kind, salt, hash] = String(stored).split('$');
  if (kind !== 'scrypt') return false;
  const key = await scrypt(pw, Buffer.from(salt, 'base64'), 64);
  const want = Buffer.from(hash, 'base64');
  return want.length === key.length && crypto.timingSafeEqual(want, key);
}

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

export async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  await pool.query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + $3 * interval '1 day')", [sha(token), userId, SESSION_DAYS]);
  await pool.query('update users set last_login = now() where id = $1', [userId]);
  return token;
}

export async function deleteOtherSessions(userId, token) {
  await pool.query('delete from sessions where user_id = $1 and token_hash <> $2', [userId, sha(token || '')]);
}

export async function deleteSession(token) {
  if (token) await pool.query('delete from sessions where token_hash = $1', [sha(token)]);
}

export async function userFromToken(token) {
  if (!token) return null;
  const { rows } = await pool.query(
    'select u.id, u.username, u.display_name, u.is_admin from sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()',
    [sha(token)],
  );
  return rows[0] || null;
}

export function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function sessionCookie(token, req) {
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  if (!token) return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
  return `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`;
}

// Einfacher Schutz gegen Passwort-Raten: höchstens 10 Fehlversuche pro IP in 10 Minuten
const attempts = new Map();
export function tooManyAttempts(ip) {
  const now = Date.now();
  const list = (attempts.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  attempts.set(ip, list);
  return list.length >= 10;
}
export function noteFailedAttempt(ip) {
  attempts.set(ip, [...(attempts.get(ip) || []), Date.now()]);
}
// Alte Einträge regelmäßig wegräumen, damit die Liste nicht endlos wächst
setInterval(() => {
  const now = Date.now();
  for (const [k, list] of attempts) if (!list.some((t) => now - t < 10 * 60 * 1000)) attempts.delete(k);
}, 10 * 60 * 1000).unref();

export async function cleanupSessions() {
  await pool.query('delete from sessions where expires_at < now()');
}
