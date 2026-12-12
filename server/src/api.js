// HTTP-Schnittstelle des Spiels. Alle Antworten sind JSON.
import crypto from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { pool } from './db.js';
import {
  COOKIE, hashPassword, checkPassword, createSession, deleteSession, deleteOtherSessions, userFromToken, parseCookies, sessionCookie,
  tooManyAttempts, noteFailedAttempt, accountLocked, noteFailedLogin, hit, over, unhit, PW_MAX,
} from './auth.js';
import * as store from './game/store.js';
import { act, view, tvView, financeView, catalog, GameError, cleanName } from './game/world.js';
import { SPEEDS } from './game/data.js';
import { logError, listErrors, clearErrors } from './errlog.js';

class HttpError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

// Größere Antworten (vor allem /api/state alle 2 s) gehen gzip-komprimiert raus, etwa ein Fünftel der Größe
export function json(res, code, body, headers = {}) {
  let out = Buffer.from(JSON.stringify(body));
  const h = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', vary: 'accept-encoding', ...headers };
  if (out.length > 1024 && /\bgzip\b/.test(res.req?.headers['accept-encoding'] || '')) { out = gzipSync(out, { level: 5 }); h['content-encoding'] = 'gzip'; }
  res.writeHead(code, h);
  res.end(out);
}

// Die Karte (Straßen, Bäume, See) ändert sich selten. Kennt der Browser sie schon, lassen wir sie weg.
function withMapKey(req, v) {
  const s = JSON.stringify(v.map);
  const key = crypto.createHash('sha1').update(s).digest('base64url').slice(0, 12);
  if (new URL(req.url, 'http://localhost').searchParams.get('map') === key) delete v.map;
  v.mapKey = key;
  return v;
}

async function readBody(req) {
  // Nur JSON annehmen: Fremde Webseiten können so keine Formulare im Namen eines Spielers abschicken
  if (!String(req.headers['content-type'] || '').startsWith('application/json')) throw new HttpError(415, 'Bitte JSON senden');
  let size = 0;
  const chunks = [];
  for await (const c of req) { size += c.length; if (size > 20000) throw new HttpError(413, 'Anfrage zu groß'); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { throw new HttpError(400, 'Ungültiges JSON'); }
}

// X-Forwarded-For nur glauben, wenn die Anfrage von einem Proxy im eigenen Netz kommt (z. B. Caddy im Docker-Netz).
// Sonst könnte jeder den Header selbst setzen und so die Sperre gegen Passwort-Raten umgehen.
const privateAddr = (a = '') => /^(::1|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|f[cd][0-9a-f]{2}:)/i.test(a.replace(/^::ffff:/i, ''));
const ip = (req) => {
  const peer = req.socket.remoteAddress || '';
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
  return privateAddr(peer) && fwd.length ? fwd[fwd.length - 1] : peer;
};
const token = (req) => parseCookies(req.headers.cookie)[COOKIE];

const SLOW = 'Zu viele Anfragen. Bitte warte kurz.';
async function requireUser(req) {
  const u = await userFromToken(token(req));
  if (!u) throw new HttpError(401, 'Bitte melde dich an.');
  // Pro Konto höchstens 100 Anfragen in 10 Sekunden (das Spiel selbst fragt etwa alle 2 Sekunden)
  if (hit(`user:${u.id}`, 100, 10000)) throw new HttpError(429, SLOW);
  return u;
}
async function requireAdmin(req) {
  const u = await requireUser(req);
  if (!u.is_admin) throw new HttpError(403, 'Nur für Admins.');
  return u;
}

// 64 Bit Zufall, in Vierergruppen gut abzutippen (z. B. 3F9A-07C2-B1E4-5D80)
// Infoscreen: geheimer Schlüssel (128 Bit), damit ein Bürobildschirm ohne Konto zuschauen kann. Nur lesen, keine Aktionen.
// Startzeit des Servers: ändert sich bei jedem Update, dann lädt sich der Infoscreen selbst neu
const BOOT = Date.now().toString(36);
const newTvKey = () => crypto.randomBytes(16).toString('base64url');
const sameKey = (a, b) => {
  const x = crypto.createHash('sha256').update(String(a)).digest(), y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
};

const newInvite = () => crypto.randomBytes(8).toString('hex').toUpperCase().match(/.{4}/g).join('-');
const sameInvite = (a, b) => String(a).replace(/[\s-]/g, '').toUpperCase() === String(b).replace(/[\s-]/g, '').toUpperCase();

const userCount = async () => Number((await pool.query('select count(*)::int as n from users')).rows[0].n);
const publicUser = (u) => ({ id: Number(u.id), username: u.username, displayName: u.display_name, isAdmin: u.is_admin });

function validName(username) {
  return /^[\p{L}\p{N}._-]{3,24}$/u.test(username);
}

const routes = {
  'GET /api/session': async (req) => {
    const u = await userFromToken(token(req));
    const n = await userCount();
    return { user: u ? publicUser(u) : null, firstUser: n === 0, needsInvite: n > 0 && !!(await store.getSetting('invite_code')) };
  },

  'GET /api/catalog': async () => catalog,

  'POST /api/register': async (req, res) => {
    const addr = ip(req);
    if (tooManyAttempts(addr) || hit(`reg:${addr}`, 20, 10 * 60000)) throw new HttpError(429, 'Zu viele Versuche. Bitte warte ein paar Minuten.');
    // Höchstens 3 neue Konten pro IP und Stunde
    if (over(`regok:${addr}`, 3)) throw new HttpError(429, 'Von hier wurden gerade schon mehrere Konten angelegt. Bitte versuch es später noch mal.');
    const b = await readBody(req);
    const username = String(b.username || '').trim();
    const displayName = cleanName(b.displayName || username, 24);
    const password = String(b.password || '');
    const firmName = cleanName(b.firmName, 28);
    if (!validName(username)) throw new HttpError(400, 'Der Benutzername braucht 3 bis 24 Zeichen (Buchstaben, Ziffern, Punkt, Strich).');
    if (password.length < 8) throw new HttpError(400, 'Das Passwort braucht mindestens 8 Zeichen.');
    if (password.length > PW_MAX) throw new HttpError(400, `Das Passwort darf höchstens ${PW_MAX} Zeichen haben.`);
    if (displayName.length < 2) throw new HttpError(400, 'Der Anzeigename braucht mindestens 2 Zeichen.');
    if (firmName && firmName.length < 2) throw new HttpError(400, 'Der Firmenname braucht mindestens 2 Zeichen.');
    const first = (await userCount()) === 0;
    const invite = await store.getSetting('invite_code');
    if (!first && invite && !sameInvite(b.invite || '', invite)) {
      noteFailedAttempt(ip(req));
      throw new HttpError(403, 'Der Einladungscode stimmt nicht. Frag den Admin nach dem aktuellen Code.');
    }
    const nameTaken = () => firmName && Object.values(store.world().companies).some((c) => c.name.toLowerCase() === firmName.toLowerCase());
    if (nameTaken()) throw new HttpError(409, 'Diesen Firmennamen gibt es schon.');
    // Platz im Stundenlimit sofort belegen: Sonst kämen viele gleichzeitige Anfragen alle an der Prüfung oben vorbei
    if (hit(`regok:${addr}`, 3, 60 * 60000)) throw new HttpError(429, 'Von hier wurden gerade schon mehrere Konten angelegt. Bitte versuch es später noch mal.');
    let row;
    const hash = await hashPassword(password);
    const db = await pool.connect();
    try {
      await db.query('begin');
      await db.query('select pg_advisory_xact_lock(424242)');
      // Ob jemand der erste Spieler ist, entscheidet erst die Datenbank unter der Sperre
      ({ rows: [row] } = await db.query(
        'insert into users (username, display_name, password_hash, is_admin) select $1, $2, $3, not exists (select 1 from users) returning id, username, display_name, is_admin',
        [username, displayName, hash],
      ));
      // Wer sich ohne Einladungscode als vermeintlich Erster angemeldet hat, aber nicht Erster war, kommt nicht rein
      if (first && !row.is_admin) throw new HttpError(409, 'Gerade hat sich schon jemand als Erster angemeldet. Frag nach dem Einladungscode.');
      await db.query('commit');
    } catch (err) {
      await db.query('rollback').catch(() => {});
      unhit(`regok:${addr}`);
      if (err.code === '23505') throw new HttpError(409, 'Diesen Benutzernamen gibt es schon.');
      throw err;
    } finally {
      db.release();
    }
    // Der erste Spieler wird Admin; für alle weiteren wird ein Einladungscode angelegt
    if (row.is_admin) await store.setSetting('invite_code', newInvite());
    await store.loadNames();
    try {
      // Noch einmal prüfen: Während des Wartens auf die Datenbank kann jemand anderes den Namen genommen haben
      if (nameTaken()) throw new HttpError(409, 'Diesen Firmennamen gibt es schon.');
      store.ensureCompany(row.id, firmName || `${displayName}s IT`);
    } catch (err) {
      unhit(`regok:${addr}`);
      await pool.query('delete from users where id = $1', [row.id]);
      await store.loadNames();
      throw err;
    }
    await store.save();
    const t = await createSession(row.id);
    res.setHeader('set-cookie', sessionCookie(t, req));
    return { user: publicUser(row) };
  },

  'POST /api/login': async (req, res) => {
    const addr = ip(req);
    if (tooManyAttempts(addr) || hit(`login:${addr}`, 30, 10 * 60000)) throw new HttpError(429, 'Zu viele Fehlversuche. Bitte warte ein paar Minuten.');
    const b = await readBody(req);
    const name = String(b.username || '').trim().slice(0, 64);
    if (accountLocked(name)) throw new HttpError(429, 'Für dieses Konto gab es zu viele falsche Passwörter. Bitte warte eine Viertelstunde.');
    const { rows: [u] } = await pool.query('select * from users where lower(username) = lower($1)', [name]);
    if (!u || !(await checkPassword(String(b.password || ''), u.password_hash))) {
      noteFailedAttempt(addr);
      if (u) noteFailedLogin(name);
      throw new HttpError(401, 'Benutzername oder Passwort falsch.');
    }
    store.ensureCompany(u.id);
    const t = await createSession(u.id);
    res.setHeader('set-cookie', sessionCookie(t, req));
    return { user: publicUser(u) };
  },

  'POST /api/logout': async (req, res) => {
    await deleteSession(token(req));
    res.setHeader('set-cookie', sessionCookie(null, req));
    return { ok: true };
  },

  'POST /api/password': async (req) => {
    const u = await requireUser(req);
    const b = await readBody(req);
    if (accountLocked(u.username)) throw new HttpError(429, 'Zu viele falsche Passwörter. Bitte warte eine Viertelstunde.');
    const { rows: [row] } = await pool.query('select password_hash from users where id = $1', [u.id]);
    if (!(await checkPassword(String(b.old || ''), row.password_hash))) { noteFailedLogin(u.username); throw new HttpError(403, 'Das alte Passwort stimmt nicht.'); }
    if (String(b.new || '').length < 8) throw new HttpError(400, 'Das neue Passwort braucht mindestens 8 Zeichen.');
    if (String(b.new).length > PW_MAX) throw new HttpError(400, `Das Passwort darf höchstens ${PW_MAX} Zeichen haben.`);
    await pool.query('update users set password_hash = $1 where id = $2', [await hashPassword(String(b.new)), u.id]);
    await deleteOtherSessions(u.id, token(req)); // andere Geräte abmelden
    return { ok: true, msg: 'Passwort geändert' };
  },

  'GET /api/state': async (req) => {
    const u = await requireUser(req);
    const C = store.ensureCompany(u.id);
    return withMapKey(req, { user: publicUser(u), ...view(store.world(), C.id, store.userNames()) });
  },

  'POST /api/action': async (req) => {
    const u = await requireUser(req);
    const b = await readBody(req);
    const C = store.ensureCompany(u.id);
    const msg = act(store.world(), C.id, b);
    store.markDirty();
    return { ok: true, msg, ...view(store.world(), C.id, store.userNames()), user: publicUser(u) };
  },

  // Der Schlüssel kommt im Header statt in der Adresse, damit er nicht in Protokollen von Proxys landet
  'GET /api/tv': async (req) => {
    const addr = ip(req);
    if (over(`tvfail:${addr}`, 20)) throw new HttpError(429, 'Zu viele falsche Schlüssel. Bitte warte ein paar Minuten.');
    if (hit(`tv:${addr}`, 60, 10000)) throw new HttpError(429, SLOW);
    const want = await store.getSetting('tv_key');
    const got = String(req.headers['x-tv-key'] || '').slice(0, 100);
    if (!want || !got || !sameKey(got, want)) {
      hit(`tvfail:${addr}`, 20, 10 * 60000);
      throw new HttpError(403, want ? 'Dieser Infoscreen-Link gilt nicht mehr.' : 'Der Infoscreen ist ausgeschaltet.');
    }
    return withMapKey(req, { ...tvView(store.world(), store.userNames()), boot: BOOT });
  },

  'GET /api/finance': async (req) => {
    const u = await requireUser(req);
    const C = store.ensureCompany(u.id);
    return financeView(store.world(), C.id);
  },

  'GET /api/history': async (req) => {
    await requireUser(req);
    return { history: await store.history() };
  },

  // Fehler aus dem Browser fürs Fehlerprotokoll (höchstens 10 pro Minute und Konto)
  'POST /api/clienterror': async (req) => {
    const u = await requireUser(req);
    const b = await readBody(req);
    if (hit(`err:${u.id}`, 10, 60000)) return { ok: true };
    const where = String(b.where || '').slice(0, 200);
    await logError('browser', { message: b.message, detail: [where, String(b.stack || '')].filter(Boolean).join('\n') }, u.id);
    return { ok: true };
  },

  'GET /api/admin': async (req) => {
    await requireAdmin(req);
    const { rows } = await pool.query('select id, username, display_name, is_admin, created_at, last_login from users order by id');
    const W = store.world();
    return {
      users: rows.map((r) => ({ ...publicUser(r), createdAt: r.created_at, lastLogin: r.last_login, firm: store.companyOf(r.id)?.name || null })),
      invite: await store.getSetting('invite_code'),
      tvKey: await store.getSetting('tv_key'),
      speed: W.speed,
      bots: Object.values(W.companies).filter((c) => c.bot).length,
      generation: W.generation,
      speeds: Object.fromEntries(Object.entries(SPEEDS).map(([k, v]) => [k, v.name])),
      snapshots: await store.listSnapshots(),
      errors: await listErrors(),
    };
  },

  'POST /api/admin': async (req) => {
    const me = await requireAdmin(req);
    const b = await readBody(req);
    const W = store.world();
    switch (b.type) {
      case 'speed':
        if (!Object.hasOwn(SPEEDS, String(b.speed))) throw new HttpError(400, 'Unbekanntes Tempo');
        W.speed = b.speed; await store.setSetting('speed', b.speed); store.markDirty();
        return { ok: true, msg: 'Tempo geändert' };
      case 'bots': {
        const n = Math.max(0, Math.min(3, Number(b.bots) || 0));
        store.setBotCount(n); await store.setSetting('bots', n);
        return { ok: true, msg: `${n} Computer-Firmen` };
      }
      case 'invite': {
        const code = b.code === 'neu' ? newInvite() : String(b.code || '').trim().slice(0, 32);
        if (code && code.length < 8) throw new HttpError(400, 'Ein eigener Einladungscode braucht mindestens 8 Zeichen.');
        await store.setSetting('invite_code', code);
        return { ok: true, msg: code ? `Einladungscode: ${code}` : 'Registrierung ist jetzt ohne Code offen' };
      }
      case 'tv': {
        const key = b.on ? newTvKey() : '';
        await store.setSetting('tv_key', key);
        return { ok: true, msg: key ? 'Neuer Infoscreen-Link erstellt. Der alte gilt nicht mehr.' : 'Infoscreen ausgeschaltet' };
      }
      case 'reset':
        if (b.confirm !== true) throw new HttpError(400, 'Bitte bestätigen');
        await store.resetWorld();
        console.log(`[admin] Welt zurückgesetzt von ${me.username}`);
        return { ok: true, msg: `Neue Welt ${store.world().generation} gestartet` };
      case 'snapshot': {
        await store.snapshot('Von Hand');
        return { ok: true, msg: 'Welt gesichert' };
      }
      case 'restore': {
        const id = Number(b.id);
        if (!Number.isFinite(id)) throw new HttpError(400, 'Ungültige Sicherung');
        if (b.confirm !== true) throw new HttpError(400, 'Bitte bestätigen');
        const r = await store.restoreSnapshot(id);
        if (r.error) throw new HttpError(400, r.error);
        console.log(`[admin] Sicherung ${id} wiederhergestellt von ${me.username}`);
        return { ok: true, msg: 'Sicherung wiederhergestellt. Der Stand davor ist ebenfalls gesichert.' };
      }
      case 'clearErrors':
        await clearErrors();
        return { ok: true, msg: 'Fehlerprotokoll geleert' };
      case 'removeUser': {
        const id = Number(b.userId);
        if (id === Number(me.id)) throw new HttpError(400, 'Du kannst dich nicht selbst entfernen.');
        await pool.query('delete from users where id = $1', [id]);
        store.removeUserCompany(id);
        await store.save();
        return { ok: true, msg: 'Spieler entfernt' };
      }
      case 'resetCompany': {
        const id = Number(b.userId);
        if (!Number.isFinite(id)) throw new HttpError(400, 'Ungültiger Spieler');
        const C = store.resetUserCompany(id);
        if (!C) throw new HttpError(400, 'Dieser Spieler hat keine Firma.');
        await store.save();
        console.log(`[admin] Firma ${C.name} zurückgesetzt von ${me.username}`);
        return { ok: true, msg: `${C.name} startet von vorne.` };
      }
      case 'setAdmin': {
        const id = Number(b.userId);
        if (id === Number(me.id) && !b.admin) throw new HttpError(400, 'Du kannst dir die Admin-Rechte nicht selbst nehmen.');
        await pool.query('update users set is_admin = $1 where id = $2', [!!b.admin, id]);
        return { ok: true, msg: b.admin ? 'Ist jetzt Admin' : 'Ist kein Admin mehr' };
      }
      case 'resetPassword': {
        const pw = crypto.randomBytes(6).toString('base64url');
        await pool.query('update users set password_hash = $1 where id = $2', [await hashPassword(pw), Number(b.userId)]);
        await pool.query('delete from sessions where user_id = $1', [Number(b.userId)]);
        return { ok: true, msg: `Neues Passwort: ${pw}`, password: pw };
      }
      default:
        throw new HttpError(400, 'Unbekannte Admin-Aktion');
    }
  },
};

export async function handleApi(req, res) {
  const path = new URL(req.url, 'http://localhost').pathname;
  const fn = routes[`${req.method} ${path}`];
  if (!fn) return json(res, 404, { error: 'Diese Schnittstelle gibt es nicht' });
  try {
    const out = await fn(req, res);
    json(res, 200, out);
  } catch (err) {
    if (err instanceof HttpError) return json(res, err.code, { error: err.message });
    if (err instanceof GameError) return json(res, 400, { error: err.message });
    console.error('[api]', err);
    logError('server', err);
    json(res, 500, { error: 'Interner Fehler' });
  }
}
