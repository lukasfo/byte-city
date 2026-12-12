// Fehlerprotokoll für Admins: Fehler vom Server und aus den Browsern der Spieler landen in der Tabelle error_log.
// Gleiche Meldungen werden zusammengefasst (Zähler), damit ein Fehler im Takt nicht die Tabelle flutet.
import { pool } from './db.js';

const MAX_ROWS = 200;
let recent = []; // Zeitpunkte der letzten Einträge, höchstens 30 pro Minute

const clip = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').slice(0, n);

export function cleanError(source, message, detail = '') {
  return { source: source === 'browser' ? 'browser' : 'server', message: clip(message, 300).trim() || 'Unbekannter Fehler', detail: clip(detail, 2000) };
}

export async function logError(source, err, userId = null) {
  try {
    const now = Date.now();
    recent = recent.filter((t) => now - t < 60000);
    if (recent.length >= 30) return;
    recent.push(now);
    const e = cleanError(source, err?.message ?? err, err?.stack ?? err?.detail ?? '');
    const uid = Number.isFinite(Number(userId)) && userId !== null ? Number(userId) : null;
    const up = await pool.query(
      'update error_log set count = count + 1, last_at = now(), detail = $3, user_id = coalesce($4, user_id) where id = (select id from error_log where source = $1 and message = $2 order by last_at desc limit 1) returning id',
      [e.source, e.message, e.detail, uid]);
    if (!up.rowCount) {
      await pool.query('insert into error_log (source, message, detail, user_id) values ($1, $2, $3, $4)', [e.source, e.message, e.detail, uid]);
      await pool.query('delete from error_log where id not in (select id from error_log order by last_at desc limit $1)', [MAX_ROWS]);
    }
  } catch (e2) {
    console.error('[fehlerprotokoll] konnte nicht schreiben:', e2.message);
  }
}

export async function listErrors(limit = 60) {
  const { rows } = await pool.query(
    'select e.id, e.source, e.message, e.detail, e.count, e.first_at, e.last_at, u.username from error_log e left join users u on u.id = e.user_id order by e.last_at desc limit $1', [limit]);
  return rows.map((r) => ({ id: Number(r.id), source: r.source, message: r.message, detail: r.detail, count: r.count, firstAt: r.first_at, lastAt: r.last_at, user: r.username || null }));
}

export async function clearErrors() { await pool.query('delete from error_log'); }
