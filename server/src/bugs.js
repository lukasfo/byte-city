// Fehlerberichte von Spielern ("Fehler melden" im Spiel). Der Admin sieht sie in der Verwaltung unter "Meldungen".
import { pool } from './db.js';

export const BUG_MIN = 10;
export const BUG_MAX = 2000;
const MAX_ROWS = 500; // ältere erledigte Berichte fallen zuerst weg

// Steuerzeichen raus, Zeilenumbrüche bleiben, Länge begrenzen
const clip = (s, n) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').slice(0, n);

// Prüft und säubert, was der Browser schickt. Gibt { error } oder die sauberen Felder zurück.
export function cleanReport(b = {}) {
  const text = clip(b.text, BUG_MAX + 200).replace(/\n{3,}/g, '\n\n').trim();
  if (text.length < BUG_MIN) return { error: `Bitte beschreib den Fehler etwas genauer (mindestens ${BUG_MIN} Zeichen).` };
  if (text.length > BUG_MAX) return { error: `Der Bericht darf höchstens ${BUG_MAX} Zeichen haben.` };
  return {
    text,
    area: clip(b.area, 40).replace(/\n/g, ' ').trim(),
    browser: clip(b.browser, 300).replace(/\n/g, ' ').trim(),
    screen: /^\d{2,5}x\d{2,5}( @\d(\.\d{1,2})?x)?$/.test(String(b.screen || '')) ? String(b.screen) : '',
  };
}

export async function addReport(user, firm, version, gameTime, r) {
  await pool.query(
    'insert into bug_reports (user_id, username, firm, text, version, game_time, area, browser, screen) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)',
    [user.id, String(user.username || ''), String(firm || '').slice(0, 60), r.text, String(version || ''), Number.isFinite(gameTime) ? gameTime : null, r.area, r.browser, r.screen]);
  await pool.query('delete from bug_reports where id in (select id from bug_reports order by done asc, created_at desc offset $1)', [MAX_ROWS])
    .catch(() => {});
}

export async function listReports(limit = 200) {
  const { rows } = await pool.query(
    `select b.*, u.display_name from bug_reports b left join users u on u.id = b.user_id
     order by b.done asc, b.created_at desc limit $1`, [limit]);
  return rows.map((r) => ({
    id: Number(r.id), userId: r.user_id == null ? null : Number(r.user_id), user: r.display_name || r.username || null, username: r.username,
    firm: r.firm, text: r.text, version: r.version, t: r.game_time, area: r.area, browser: r.browser, screen: r.screen,
    done: r.done, at: r.created_at, doneAt: r.done_at,
  }));
}

export async function setDone(id, done) {
  const r = await pool.query('update bug_reports set done = $2, done_at = case when $2 then now() else null end where id = $1', [id, !!done]);
  return r.rowCount > 0;
}

export async function removeReport(id) {
  const r = await pool.query('delete from bug_reports where id = $1', [id]);
  return r.rowCount > 0;
}
