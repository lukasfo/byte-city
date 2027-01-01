// HTTP-Schnittstelle des Spiels. Alle Antworten sind JSON.
import crypto from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { pool } from './db.js';
import { config, opsWarnings } from './config.js';
import {
  COOKIE, ADMIN_COOKIE, adminCookie, ADMIN_SESSION_DAYS, hashPassword, checkPassword, createSession, deleteSession, deleteOtherSessions, userFromToken, parseCookies, sessionCookie,
  touchUser, tooManyAttempts, noteFailedAttempt, accountLocked, noteFailedLogin, hit, over, unhit, PW_MAX,
} from './auth.js';
import * as store from './game/store.js';
import { act, testAction, view, tvView, financeView, catalog, GameError, cleanName, adminInsight, announce, openAnnounces, unannounce, renameFirm, removeFirmLogo, grantMoney, currentEvent, seasonsAt } from './game/world.js';
import { SPEEDS, MONTHS } from './game/data.js';
import { logError, listErrors, clearErrors } from './errlog.js';
import { RELEASES, VERSION, unseenReleases } from './releases.js';
import { cleanReport, addReport, listReports, setDone, removeReport } from './bugs.js';
import * as assistant from './assistant.js';
import { clientBuild } from './assets.js';
import { trackPlay, playStats } from './playtime.js';
import { decodeLogo, LogoError, LOGO_HASH, LOGO_MAX_BYTES } from './logo.js';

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

async function readBody(req, max = 20000) {
  // Nur JSON annehmen: Fremde Webseiten können so keine Formulare im Namen eines Spielers abschicken
  if (!String(req.headers['content-type'] || '').startsWith('application/json')) throw new HttpError(415, 'Bitte JSON senden');
  let size = 0;
  const chunks = [];
  for await (const c of req) { size += c.length; if (size > max) throw new HttpError(413, 'Anfrage zu groß'); chunks.push(c); }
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
const adminToken = (req) => parseCookies(req.headers.cookie)[ADMIN_COOKIE];

const SLOW = 'Zu viele Anfragen. Bitte warte kurz.';
async function requireUser(req) {
  const u = await userFromToken(token(req));
  // Admin-Konten haben keine Firma und können nicht mitspielen
  if (!u || u.role !== 'player') throw new HttpError(401, 'Bitte melde dich an.');
  // Pro Konto höchstens 100 Anfragen in 10 Sekunden (das Spiel selbst fragt etwa alle 2 Sekunden)
  if (hit(`user:${u.id}`, 100, 10000)) throw new HttpError(429, SLOW);
  touchUser(u.id);
  return u;
}
// Die Verwaltung unter /admin: nur mit eigenem Admin-Konto und dem Admin-Cookie, nie mit einem Spielerkonto
async function requireAdmin(req) {
  const u = await userFromToken(adminToken(req));
  if (!u || u.role !== 'admin') throw new HttpError(401, 'Bitte melde dich als Admin an.');
  if (hit(`user:${u.id}`, 100, 10000)) throw new HttpError(429, SLOW);
  touchUser(u.id);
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

const playerCount = async () => Number((await pool.query("select count(*)::int as n from users where role = 'player'")).rows[0].n);
const adminCount = async () => Number((await pool.query("select count(*)::int as n from users where role = 'admin'")).rows[0].n);
// Testfirma markieren (Rolle Tester): spielt außer Konkurrenz. Auch nach Firmen-Reset oder neuer Welt wieder richtig.
const firmOf = (u) => { const C = store.ensureCompany(u.id); if (!!C.test !== !!u.tester) { if (u.tester) C.test = true; else delete C.test; store.markDirty(); } return C; };
const publicUser = (u) => ({ id: Number(u.id), username: u.username, displayName: u.display_name, ...(u.tester ? { tester: true } : {}) });

// Einrichtungscode für das erste Admin-Konto. Gibt es noch keins, steht er beim Start im Server-Log.
// Damit kann nur jemand mit Zugriff auf den Server das Admin-Konto anlegen.
let setupCode = null;
export async function announceSetup() {
  if (await adminCount()) { setupCode = null; return; }
  setupCode = newInvite();
  console.log(`[admin] Es gibt noch kein Admin-Konto. Unter /admin einrichten, Einrichtungscode: ${setupCode}`);
}
// Wer darf das erste Admin-Konto anlegen? Auf einem leeren Server jeder (wie früher der erste Spieler),
// auf einem bestehenden Server ein bisheriger Admin-Spieler (angemeldet im selben Browser) oder wer den Code aus dem Log hat.
async function setupMode(req) {
  if (await adminCount()) return null;
  if (!(await playerCount())) return { how: 'fresh' };
  const u = await userFromToken(token(req));
  if (u && u.role === 'player' && u.is_admin) return { how: 'legacy', user: u };
  return { how: 'code' };
}
const ADMIN_PW_MIN = 10;

function validName(username) {
  return /^[\p{L}\p{N}._-]{3,24}$/u.test(username);
}

// Zustand des Servers für die Verwaltung
async function serverStats() {
  const m = process.memoryUsage();
  let dbBytes = null;
  try { dbBytes = Number((await pool.query('select pg_database_size(current_database()) as n')).rows[0].n); } catch { /* nicht so wichtig */ }
  return { version: config.version, build: config.build, warnings: opsWarnings(), assistant: assistant.stats(), node: process.version, uptime: Math.round(process.uptime()), rss: m.rss, heap: m.heapUsed, dbBytes, ...store.perfStats() };
}

const routes = {
  'GET /api/session': async (req) => {
    const u = await userFromToken(token(req));
    // Noch kein Admin-Konto und keine Spieler: Der Server muss erst unter /admin eingerichtet werden
    const setup = !(await adminCount()) && !(await playerCount());
    return { user: u && u.role === 'player' ? publicUser(u) : null, setup, needsInvite: !!(await store.getSetting('invite_code')), ...(config.demo ? { demo: true } : {}) };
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
    if (!(await adminCount()) && !(await playerCount())) throw new HttpError(403, 'Dieser Server ist noch nicht eingerichtet. Zuerst unter /admin das Admin-Konto anlegen.');
    const invite = await store.getSetting('invite_code');
    if (invite && !sameInvite(b.invite || '', invite)) {
      noteFailedAttempt(ip(req));
      throw new HttpError(403, 'Der Einladungscode stimmt nicht. Frag den Admin nach dem aktuellen Code.');
    }
    const nameTaken = () => firmName && Object.values(store.world().companies).some((c) => c.name.toLowerCase() === firmName.toLowerCase());
    if (nameTaken()) throw new HttpError(409, 'Diesen Firmennamen gibt es schon.');
    // Platz im Stundenlimit sofort belegen: Sonst kämen viele gleichzeitige Anfragen alle an der Prüfung oben vorbei
    if (hit(`regok:${addr}`, 3, 60 * 60000)) throw new HttpError(429, 'Von hier wurden gerade schon mehrere Konten angelegt. Bitte versuch es später noch mal.');
    let row;
    const hash = await hashPassword(password);
    try {
      ({ rows: [row] } = await pool.query(
        // Neue Spieler müssen keine alten Neuigkeiten nachlesen
        "insert into users (username, display_name, password_hash, role, notes_seen) values ($1, $2, $3, 'player', $4) returning id, username, display_name",
        [username, displayName, hash, VERSION],
      ));
    } catch (err) {
      unhit(`regok:${addr}`);
      if (err.code === '23505') throw new HttpError(409, 'Diesen Benutzernamen gibt es schon.');
      throw err;
    }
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
    if (u.role !== 'player') throw new HttpError(403, 'Das ist ein Admin-Konto ohne Firma. Die Verwaltung findest du unter /admin.');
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
    trackPlay(u.id, new URL(req.url, 'http://localhost').searchParams.has('bg')); // bg: Tab ist im Hintergrund
    const C = firmOf(u);
    const news = unseenReleases(u.notes_seen);
    return withMapKey(req, { user: publicUser(u), version: VERSION, client: await clientBuild(), news: news.length ? news : null, announces: openAnnounces(store.world(), +u.announce_seen), logoUpload: store.logosEnabled(), ...view(store.world(), C.id, store.userNames()) });
  },

  // Neuigkeiten gelesen: bis zur aktuellen Version nicht mehr zeigen
  'POST /api/news/seen': async (req) => {
    const u = await requireUser(req);
    await pool.query('update users set notes_seen = $1 where id = $2', [VERSION, u.id]);
    return { ok: true };
  },

  // Ankündigungen bestätigt: alle bis zu diesem Zeitpunkt nicht mehr zeigen
  'POST /api/announce/seen': async (req) => {
    const u = await requireUser(req);
    const { at } = await readBody(req);
    if (!Number.isFinite(at) || at <= 0) throw new HttpError(400, 'Ungültiger Zeitpunkt.');
    await pool.query('update users set announce_seen = greatest(announce_seen, $1::timestamptz) where id = $2', [new Date(Math.min(at, Date.now())).toISOString(), u.id]);
    return { ok: true };
  },

  // Alle Versionen zum Nachlesen (Konto-Fenster "Was ist neu?")
  'GET /api/releases': async () => ({ version: VERSION, releases: RELEASES }),

  'POST /api/action': async (req) => {
    const u = await requireUser(req);
    const b = await readBody(req);
    const C = firmOf(u);
    const msg = act(store.world(), C.id, b);
    if (b.type === 'hack' || b.type === 'hackMove') {
      store.markDirty();
      return { ok: true, run: msg };
    }
    // Symbol statt Bild gewählt: Das gespeicherte Bild gilt dann nicht mehr (auch nicht in der nächsten Welt)
    // (nur wenn eigene Logos an sind: sonst fehlt das Bild ja nur, weil die Verwaltung sie abgeschaltet hat)
    if (b.type === 'profile' && b.logo && store.logosEnabled() && !C.logo?.img && store.userLogo(u.id)) {
      await pool.query('delete from logos where user_id = $1', [u.id]);
      store.setUserLogo(u.id, null);
    }
    store.markDirty();
    return { ok: true, msg, ...view(store.world(), C.id, store.userNames()), user: publicUser(u) };
  },

  // Eigenes Firmenlogo hochladen ({ data: PNG als Base64 }) oder entfernen ({ remove: true }).
  // Der Browser verkleinert das Bild vorher, der Server prüft es und speichert es ohne Zusatzdaten.
  // Höchstens 10 Uploads in 10 Minuten pro Konto.
  'POST /api/logo': async (req) => {
    const u = await requireUser(req);
    const b = await readBody(req, Math.ceil(LOGO_MAX_BYTES / 3) * 4 + 1000);
    const C = firmOf(u);
    if (b.remove === true) {
      await pool.query('delete from logos where user_id = $1', [u.id]);
      store.setUserLogo(u.id, null);
      store.markDirty();
      return { ok: true, msg: 'Eigenes Logo entfernt', ...view(store.world(), C.id, store.userNames()), user: publicUser(u) };
    }
    if (!store.logosEnabled()) throw new HttpError(403, 'Eigene Logos sind auf diesem Server gerade abgeschaltet.');
    if (hit(`logo:${u.id}`, 10, 10 * 60000)) throw new HttpError(429, 'Du hast gerade schon einige Logos hochgeladen. Bitte warte ein paar Minuten.');
    let img;
    try { img = decodeLogo(b.data); } catch (err) { if (err instanceof LogoError) throw new HttpError(400, err.message); throw err; }
    await pool.query(
      'insert into logos (user_id, hash, data, updated_at) values ($1, $2, $3, now()) on conflict (user_id) do update set hash = excluded.hash, data = excluded.data, updated_at = now()',
      [u.id, img.hash, img.png],
    );
    store.setUserLogo(u.id, { hash: img.hash, ar: img.w / img.h });
    store.markDirty();
    console.log(`[logo] ${u.username} hat ein eigenes Logo hochgeladen (${img.w}×${img.h}, ${img.png.length} Bytes)`);
    return { ok: true, msg: 'Logo gespeichert', ...view(store.world(), C.id, store.userNames()), user: publicUser(u) };
  },

  // Test-Werkzeuge: nur für Konten mit der Rolle "Tester" (vergibt der Admin) oder für alle im Demo-Modus (TEST_TOOLS=1).
  // Die erweiterten Werkzeuge gibt es nur im Demo-Modus, auch für Tester im Live-Spiel nicht.
  'POST /api/test': async (req) => {
    const u = await requireUser(req);
    if (!u.tester && !config.demo) throw new HttpError(403, 'Die Test-Werkzeuge gibt es nur für Testkonten.');
    // Höchstens 30 pro Minute, damit Testklicks das Hintergrund-Protokoll der Verwaltung nicht fluten
    if (hit(`test:${u.id}`, 30, 60000)) throw new HttpError(429, SLOW);
    const b = await readBody(req);
    if (b?.type === 'reset') {
      // Firma von vorne: wie „Firma zurücksetzen“ in der Verwaltung, nur für die eigene Firma
      if (!config.demo) throw new HttpError(403, 'Dieses Werkzeug gibt es nur im Demo-Modus.');
      if (b.confirm !== true) throw new HttpError(400, 'Bitte bestätigen');
      if (!store.resetUserCompany(u.id)) throw new HttpError(400, 'Du hast noch keine Firma.');
      await store.save();
      console.log(`[test] ${u.username}: reset`);
      const N = firmOf(u);
      return { ok: true, msg: 'Deine Firma startet von vorne.', ...view(store.world(), N.id, store.userNames()), user: publicUser(u) };
    }
    const C = firmOf(u);
    const msg = testAction(store.world(), C, b, config.demo);
    store.markDirty();
    console.log(`[test] ${u.username}: ${b.type}`);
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

  // "Fehler melden": Text vom Spieler, Firma, Version und Spielzeit setzt der Server selbst dazu.
  // Höchstens 3 Berichte in 10 Minuten und 15 am Tag pro Konto.
  'POST /api/bugreport': async (req) => {
    const u = await requireUser(req);
    const b = await readBody(req);
    const r = cleanReport(b);
    if (r.error) throw new HttpError(400, r.error);
    if (over(`bug:${u.id}`, 3) || over(`bugday:${u.id}`, 15)) throw new HttpError(429, 'Du hast gerade schon einige Fehler gemeldet. Danke! Bitte versuch es später noch mal.');
    hit(`bug:${u.id}`, 3, 10 * 60000); hit(`bugday:${u.id}`, 15, 24 * 3600000);
    const W = store.world();
    await addReport(u, store.companyOf(u.id)?.name, VERSION, W.t, r);
    console.log(`[fehlerbericht] von ${u.username}`);
    return { ok: true, msg: 'Danke! Dein Bericht ist angekommen.' };
  },

  // KI-Assistent: Fragen zum Spiel. Er sieht nur die eigene Spieleransicht und kann nichts im Spiel tun.
  // Gegen Spam (in assistant.js): eine Frage alle 5 Sekunden, höchstens 10 pro Stunde und ASSISTANT_PER_DAY pro Tag und Konto.
  'GET /api/assistant': async (req) => {
    const u = await requireUser(req);
    return { on: assistant.AI.on, ...assistant.usage(u.id), qMax: assistant.Q_MAX };
  },
  'POST /api/assistant': async (req) => {
    const u = await requireUser(req);
    const b = await readBody(req);
    const c = assistant.cleanQuestion(b.text);
    if (c.error) throw new HttpError(400, c.error);
    const tabs = (Array.isArray(b.tabs) ? b.tabs : []).filter((k) => typeof k === 'string' && assistant.TABS.includes(k));
    const C = firmOf(u), v = view(store.world(), C.id, store.userNames());
    // Probelauf auf einer Kopie der Welt: Der Knopf erscheint nur, wenn die Aktion jetzt wirklich klappen würde
    const check = (a) => {
      try { act(structuredClone(store.world()), C.id, a); return null; } catch (err) { if (err instanceof GameError) return err.message; throw err; }
    };
    try {
      return await assistant.ask(u.id, c.q, v, tabs, { check, facts: assistant.seatFacts(C) });
    } catch (err) {
      if (!(err instanceof assistant.AssistantError)) throw err;
      if (err.log) { console.error('[assistent]', err.log); logError('server', { message: err.log }); }
      throw new HttpError(err.code, err.message);
    }
  },
  'POST /api/assistant/reset': async (req) => {
    const u = await requireUser(req);
    assistant.resetTalk(u.id);
    return { ok: true };
  },

  /* ---------- Verwaltung (/admin) ---------- */
  'GET /api/admin/session': async (req) => {
    const u = await userFromToken(adminToken(req));
    const demo = config.demo ? { demo: true } : {};
    if (u && u.role === 'admin') return { admin: publicUser(u), ...demo };
    const m = await setupMode(req);
    return { admin: null, setup: m ? { how: m.how, player: m.user ? m.user.display_name : null } : null, ...demo };
  },

  'POST /api/admin/setup': async (req, res) => {
    const addr = ip(req);
    if (tooManyAttempts(addr) || hit(`setup:${addr}`, 20, 10 * 60000)) throw new HttpError(429, 'Zu viele Versuche. Bitte warte ein paar Minuten.');
    const b = await readBody(req);
    const m = await setupMode(req);
    if (!m) throw new HttpError(409, 'Es gibt schon ein Admin-Konto. Bitte melde dich an.');
    if (m.how === 'code' && (!setupCode || !sameInvite(b.code || '', setupCode))) {
      noteFailedAttempt(addr);
      throw new HttpError(403, 'Der Einrichtungscode stimmt nicht. Er steht im Server-Log (docker compose logs app).');
    }
    const username = String(b.username || '').trim();
    const password = String(b.password || '');
    const displayName = cleanName(b.displayName || username, 24);
    if (!validName(username)) throw new HttpError(400, 'Der Benutzername braucht 3 bis 24 Zeichen (Buchstaben, Ziffern, Punkt, Strich).');
    if (password.length < ADMIN_PW_MIN) throw new HttpError(400, `Das Admin-Passwort braucht mindestens ${ADMIN_PW_MIN} Zeichen.`);
    if (password.length > PW_MAX) throw new HttpError(400, `Das Passwort darf höchstens ${PW_MAX} Zeichen haben.`);
    const hash = await hashPassword(password);
    const db = await pool.connect();
    let row;
    try {
      await db.query('begin');
      // Sperre: Zwei gleichzeitige Einrichtungen dürfen nicht beide durchkommen
      await db.query('select pg_advisory_xact_lock(424243)');
      if (Number((await db.query("select count(*)::int as n from users where role = 'admin'")).rows[0].n)) throw new HttpError(409, 'Gerade wurde schon ein Admin-Konto angelegt. Bitte melde dich an.');
      ({ rows: [row] } = await db.query("insert into users (username, display_name, password_hash, role) values ($1, $2, $3, 'admin') returning id, username, display_name", [username, displayName, hash]));
      // Ab jetzt sind alle Spielerkonten ganz normale Spieler
      await db.query('update users set is_admin = false where is_admin');
      await db.query('commit');
    } catch (err) {
      await db.query('rollback').catch(() => {});
      if (err.code === '23505') throw new HttpError(409, 'Diesen Benutzernamen gibt es schon (auch Spieler zählen mit).');
      throw err;
    } finally {
      db.release();
    }
    setupCode = null;
    // Auf einem frischen Server gleich einen Einladungscode für die Spieler anlegen
    if (m.how === 'fresh' && !(await store.getSetting('invite_code'))) await store.setSetting('invite_code', newInvite());
    console.log(`[admin] Admin-Konto ${row.username} eingerichtet`);
    const t = await createSession(row.id, ADMIN_SESSION_DAYS);
    res.setHeader('set-cookie', adminCookie(t, req));
    return { admin: publicUser(row) };
  },

  'POST /api/admin/login': async (req, res) => {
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
    if (u.role !== 'admin') throw new HttpError(403, 'Das ist ein Spielerkonto. Die Verwaltung geht nur mit einem Admin-Konto.');
    const t = await createSession(u.id, ADMIN_SESSION_DAYS);
    res.setHeader('set-cookie', adminCookie(t, req));
    return { admin: publicUser(u) };
  },

  'POST /api/admin/logout': async (req, res) => {
    await deleteSession(adminToken(req));
    res.setHeader('set-cookie', adminCookie(null, req));
    return { ok: true };
  },

  'GET /api/admin': async (req) => {
    const me = await requireAdmin(req);
    const { rows } = await pool.query('select id, username, display_name, role, tester, created_at, last_login, coalesce(last_seen, last_login) as last_seen, notes_seen, announce_seen from users order by id');
    const W = store.world();
    const rank = store.currentRanking();
    const place = Object.fromEntries(rank.map((f, i) => [String(f.userId), { place: i + 1, value: f.value, stage: f.stage, staff: f.staff, contracts: f.contracts, color: f.color }]));
    const players = rows.filter((r) => r.role === 'player');
    const play = await playStats();
    return {
      me: publicUser(me),
      users: players.map((r) => ({ ...publicUser(r), createdAt: r.created_at, lastLogin: r.last_login, lastSeen: r.last_seen, play: play.users[String(r.id)] || null, firm: store.companyOf(r.id)?.name || null, ...(place[String(r.id)] || {}) })),
      playSince: play.since,
      admins: rows.filter((r) => r.role === 'admin').map((r) => ({ ...publicUser(r), createdAt: r.created_at, lastLogin: r.last_login, lastSeen: r.last_seen })),
      invite: await store.getSetting('invite_code'),
      tvKey: await store.getSetting('tv_key'),
      logos: { on: store.logosEnabled(), count: Number((await pool.query('select count(*)::int as n from logos')).rows[0].n) },
      speed: W.speed,
      bots: Object.values(W.companies).filter((c) => c.bot).length,
      firms: rank.length,
      // Ganze Rangliste mit Computer-Firmen, damit die Plätze lückenlos sind
      ranking: rank.map((f, i) => ({ place: i + 1, name: f.name, owner: f.owner, bot: !!f.bot, value: f.value, color: f.color })),
      generation: W.generation,
      day: Math.floor((W.t || 0) / 24) + 1,
      // Spieldatum wie im Spiel: ein Monat dauert eine Spielwoche, ein Jahr zwölf Monate
      date: { day: Math.floor(((W.t || 0) % 168) / 24) + 1, month: MONTHS[Math.floor((W.t || 0) / 168) % 12], year: Math.floor((W.t || 0) / (168 * 12)) + 1 },
      speeds: Object.fromEntries(Object.entries(SPEEDS).map(([k, v]) => [k, v.name])),
      snapshots: await store.listSnapshots(),
      errors: await listErrors(),
      bugs: await listReports(),
      // Was gerade in der Welt los ist
      event: (() => { const ev = currentEvent(W); return ev ? { name: ev.name, text: ev.text, good: !!ev.good } : null; })(),
      announces: (W.announces || []).map((a) => {
        const to = players.filter((r) => +r.created_at < a.at); // wer später dazukam, bekommt sie nicht
        return { id: a.id, at: new Date(a.at).toISOString(), text: a.text, seen: to.filter((r) => +r.announce_seen >= a.at).length, players: to.length };
      }),
      seasons: seasonsAt(W.t || 0).map((S) => ({ name: S.name, icon: S.icon })),
      server: await serverStats(),
      assistant: assistant.adminView(),
      // Wie viele Spieler die Neuigkeiten der aktuellen Version schon bestätigt haben
      news: { version: VERSION, title: RELEASES[0].title, date: RELEASES[0].date, seen: players.filter((r) => r.notes_seen === VERSION).length, players: players.length },
    };
  },

  // Hintergrund: was die Spiellogik entschieden hat (eigener Abruf, nur wenn der Bereich offen ist)
  'GET /api/admin/insight': async (req) => {
    await requireAdmin(req);
    return adminInsight(store.world(), store.userNames());
  },

  'POST /api/admin': async (req) => {
    const me = await requireAdmin(req);
    const b = await readBody(req);
    const W = store.world();
    const player = async (id) => {
      if (!Number.isFinite(id)) throw new HttpError(400, 'Ungültiger Spieler');
      const { rows: [r] } = await pool.query("select id, username from users where id = $1 and role = 'player'", [id]);
      if (!r) throw new HttpError(400, 'Diesen Spieler gibt es nicht.');
      return r;
    };
    switch (b.type) {
      case 'speed':
        if (!Object.hasOwn(SPEEDS, String(b.speed))) throw new HttpError(400, 'Unbekanntes Tempo');
        W.speed = b.speed; await store.setSetting('speed', b.speed); store.markDirty();
        return { ok: true, msg: 'Tempo geändert' };
      case 'bots': {
        if (!Number.isFinite(Number(b.bots))) throw new HttpError(400, 'Ungültige Anzahl');
        const n = Math.max(0, Math.min(3, Math.round(Number(b.bots))));
        store.setBotCount(n); await store.setSetting('bots', n);
        return { ok: true, msg: `${n} Computer-Firmen` };
      }
      case 'invite': {
        const code = b.code === 'neu' ? newInvite() : String(b.code || '').trim().slice(0, 32);
        if (code && code.length < 8) throw new HttpError(400, 'Ein eigener Einladungscode braucht mindestens 8 Zeichen.');
        await store.setSetting('invite_code', code);
        return { ok: true, msg: code ? 'Neuer Einladungscode erstellt' : 'Registrierung ist jetzt ohne Code offen' };
      }
      case 'tv': {
        // Eigener Schlüssel (z. B. den alten Link wiederherstellen): ganze Adresse oder nur der Teil nach # geht beide
        if (b.key != null) {
          const key = String(b.key).trim().split('#').pop();
          if (!/^[A-Za-z0-9_-]{16,100}$/.test(key)) throw new HttpError(400, 'Der Schlüssel braucht 16 bis 100 Zeichen aus Buchstaben, Ziffern, - und _. Du kannst auch den ganzen alten Link einfügen.');
          await store.setSetting('tv_key', key);
          return { ok: true, msg: 'Infoscreen-Link gesetzt. Der vorherige gilt nicht mehr.' };
        }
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
      case 'announce': {
        const t = announce(W, b.text); store.markDirty();
        console.log(`[admin] Ankündigung von ${me.username}: ${t}`);
        return { ok: true, msg: 'Ankündigung gesendet. Alle Spieler sehen sie als Fenster, bis sie auf „Alles klar“ drücken.' };
      }
      case 'unannounce': {
        const t = unannounce(W, b.id); store.markDirty();
        console.log(`[admin] Ankündigung gelöscht von ${me.username}: ${t}`);
        return { ok: true, msg: 'Ankündigung gelöscht' };
      }
      case 'renameFirm': {
        const r = await player(Number(b.userId));
        const C = store.companyOf(r.id);
        if (!C) throw new HttpError(400, 'Dieser Spieler hat keine Firma.');
        const old = renameFirm(W, C, b.name); store.markDirty();
        console.log(`[admin] Firma ${old} umbenannt in ${C.name} von ${me.username}`);
        return { ok: true, msg: `${old} heißt jetzt ${C.name}` };
      }
      // Eigene Logos ein- oder ausschalten. Aus: Alle Firmen zeigen wieder ihr Symbol, die Bilder bleiben gespeichert.
      case 'logos': {
        await store.setLogosOn(b.on === true);
        console.log(`[admin] Eigene Logos ${b.on === true ? 'eingeschaltet' : 'abgeschaltet'} von ${me.username}`);
        return { ok: true, msg: b.on === true ? 'Eigene Logos sind eingeschaltet' : 'Eigene Logos sind abgeschaltet, alle Firmen zeigen wieder ihr Symbol' };
      }
      case 'removeLogo': {
        const r = await player(Number(b.userId));
        const C = store.companyOf(r.id);
        const had = !!store.userLogo(r.id);
        await pool.query('delete from logos where user_id = $1', [r.id]);
        const told = !!C && removeFirmLogo(store.world(), C);
        store.setUserLogo(r.id, null);
        if (!had && !told) throw new HttpError(400, 'Diese Firma hat kein eigenes Logo.');
        store.markDirty();
        console.log(`[admin] Logo von ${C.name} entfernt von ${me.username}`);
        return { ok: true, msg: `Logo von ${C.name} entfernt, der Spieler bekommt eine Nachricht` };
      }
      case 'grant': {
        const r = await player(Number(b.userId));
        const C = store.companyOf(r.id);
        if (!C) throw new HttpError(400, 'Dieser Spieler hat keine Firma.');
        const a = grantMoney(W, C, b.amount, b.reason); store.markDirty();
        console.log(`[admin] ${a > 0 ? 'Gutschrift' : 'Abzug'} ${a} € für ${C.name} von ${me.username}`);
        return { ok: true, msg: a > 0 ? `${C.name} hat die Gutschrift erhalten` : `Betrag bei ${C.name} abgebucht` };
      }
      // KI-Assistent: Zähler eines Spielers (oder aller) zurücksetzen
      case 'aiReset': {
        if (b.all === true) { assistant.resetUsage(null); console.log(`[admin] KI-Assistent: alle Zähler zurückgesetzt von ${me.username}`); return { ok: true, msg: 'Alle Zähler des Assistenten sind zurückgesetzt' }; }
        const uid = Number(b.userId);
        if (!Number.isFinite(uid) || !assistant.resetUsage(uid)) throw new HttpError(400, 'Für diesen Spieler gibt es nichts zurückzusetzen.');
        return { ok: true, msg: 'Zähler zurückgesetzt, der Spieler kann wieder fragen' };
      }
      case 'bugDone': {
        const id = Number(b.id);
        if (!Number.isFinite(id)) throw new HttpError(400, 'Ungültiger Bericht');
        if (!(await setDone(id, b.done === true))) throw new HttpError(400, 'Diesen Bericht gibt es nicht mehr.');
        return { ok: true, msg: b.done === true ? 'Als erledigt markiert' : 'Wieder offen' };
      }
      case 'bugDelete': {
        const id = Number(b.id);
        if (!Number.isFinite(id)) throw new HttpError(400, 'Ungültiger Bericht');
        if (!(await removeReport(id))) throw new HttpError(400, 'Diesen Bericht gibt es nicht mehr.');
        return { ok: true, msg: 'Bericht gelöscht' };
      }
      case 'clearErrors':
        await clearErrors();
        return { ok: true, msg: 'Fehlerprotokoll geleert' };
      case 'removeUser': {
        const r = await player(Number(b.userId));
        if (b.confirm !== true) throw new HttpError(400, 'Bitte bestätigen');
        await pool.query('delete from users where id = $1', [r.id]);
        store.removeUserCompany(r.id);
        await store.save();
        console.log(`[admin] Spieler ${r.username} entfernt von ${me.username}`);
        return { ok: true, msg: 'Spieler entfernt' };
      }
      case 'resetCompany': {
        const r = await player(Number(b.userId));
        if (b.confirm !== true) throw new HttpError(400, 'Bitte bestätigen');
        const C = store.resetUserCompany(r.id);
        if (!C) throw new HttpError(400, 'Dieser Spieler hat keine Firma.');
        await store.save();
        console.log(`[admin] Firma ${C.name} zurückgesetzt von ${me.username}`);
        return { ok: true, msg: `${C.name} startet von vorne.` };
      }
      case 'tester': {
        const r = await player(Number(b.userId));
        const on = b.on === true;
        await pool.query('update users set tester = $1 where id = $2', [on, r.id]);
        const TC = store.companyOf(r.id);
        if (TC) { if (on) TC.test = true; else delete TC.test; store.markDirty(); }
        console.log(`[admin] ${r.username} ist ${on ? 'jetzt' : 'nicht mehr'} Tester (von ${me.username})`);
        return { ok: true, msg: on ? `${r.username} ist jetzt Tester. Im Spiel erscheint oben neben dem Konto-Knopf ein Knopf mit den Test-Werkzeugen.` : `${r.username} ist wieder ein normaler Spieler.` };
      }
      case 'resetPassword': {
        const r = await player(Number(b.userId));
        const pw = crypto.randomBytes(9).toString('base64url');
        await pool.query('update users set password_hash = $1 where id = $2', [await hashPassword(pw), r.id]);
        await pool.query('delete from sessions where user_id = $1', [r.id]);
        return { ok: true, msg: 'Neues Passwort erstellt', password: pw, for: r.username };
      }
      case 'addAdmin': {
        const username = String(b.username || '').trim();
        const password = String(b.password || '');
        if (!validName(username)) throw new HttpError(400, 'Der Benutzername braucht 3 bis 24 Zeichen (Buchstaben, Ziffern, Punkt, Strich).');
        if (password.length < ADMIN_PW_MIN) throw new HttpError(400, `Das Admin-Passwort braucht mindestens ${ADMIN_PW_MIN} Zeichen.`);
        if (password.length > PW_MAX) throw new HttpError(400, `Das Passwort darf höchstens ${PW_MAX} Zeichen haben.`);
        try {
          await pool.query("insert into users (username, display_name, password_hash, role) values ($1, $2, $3, 'admin')", [username, cleanName(b.displayName || username, 24), await hashPassword(password)]);
        } catch (err) {
          if (err.code === '23505') throw new HttpError(409, 'Diesen Benutzernamen gibt es schon (auch Spieler zählen mit).');
          throw err;
        }
        console.log(`[admin] Admin-Konto ${username} angelegt von ${me.username}`);
        return { ok: true, msg: `Admin-Konto ${username} angelegt` };
      }
      case 'removeAdmin': {
        const id = Number(b.userId);
        if (!Number.isFinite(id)) throw new HttpError(400, 'Ungültiges Konto');
        if (id === Number(me.id)) throw new HttpError(400, 'Du kannst dein eigenes Admin-Konto nicht entfernen.');
        if (b.confirm !== true) throw new HttpError(400, 'Bitte bestätigen');
        const r = await pool.query("delete from users where id = $1 and role = 'admin'", [id]);
        if (!r.rowCount) throw new HttpError(400, 'Dieses Admin-Konto gibt es nicht.');
        return { ok: true, msg: 'Admin-Konto entfernt' };
      }
      case 'password': {
        if (accountLocked(me.username)) throw new HttpError(429, 'Zu viele falsche Passwörter. Bitte warte eine Viertelstunde.');
        const { rows: [row] } = await pool.query('select password_hash from users where id = $1', [me.id]);
        if (!(await checkPassword(String(b.old || ''), row.password_hash))) { noteFailedLogin(me.username); throw new HttpError(403, 'Das alte Passwort stimmt nicht.'); }
        const pw = String(b.new || '');
        if (pw.length < ADMIN_PW_MIN) throw new HttpError(400, `Das Admin-Passwort braucht mindestens ${ADMIN_PW_MIN} Zeichen.`);
        if (pw.length > PW_MAX) throw new HttpError(400, `Das Passwort darf höchstens ${PW_MAX} Zeichen haben.`);
        await pool.query('update users set password_hash = $1 where id = $2', [await hashPassword(pw), me.id]);
        await deleteOtherSessions(me.id, adminToken(req));
        return { ok: true, msg: 'Passwort geändert, andere Geräte sind abgemeldet' };
      }
      default:
        throw new HttpError(400, 'Unbekannte Admin-Aktion');
    }
  },
};

// Eigene Firmenlogos als Bild. Öffentlich wie die Karte selbst (auch der Infoscreen braucht sie), der Hash ist nicht zu erraten.
// Die Adresse ändert sich mit jedem neuen Bild, darum darf der Browser es lange zwischenspeichern.
async function serveLogo(req, res, hash) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Methode nicht erlaubt' });
  const { rows: [row] } = await pool.query('select data from logos where hash = $1 limit 1', [hash]);
  if (!row) return json(res, 404, { error: 'Dieses Logo gibt es nicht (mehr).' });
  res.writeHead(200, {
    'content-type': 'image/png', 'content-length': row.data.length, 'cache-control': 'public, max-age=31536000, immutable',
    'content-security-policy': "default-src 'none'; sandbox", 'cross-origin-resource-policy': 'same-origin',
  });
  return res.end(req.method === 'HEAD' ? undefined : row.data);
}

export async function handleApi(req, res) {
  const path = new URL(req.url, 'http://localhost').pathname;
  const lg = /^\/api\/logo\/([0-9a-f]+)\.png$/.exec(path);
  if (lg) {
    if (!LOGO_HASH.test(lg[1])) return json(res, 404, { error: 'Dieses Logo gibt es nicht (mehr).' });
    try { return await serveLogo(req, res, lg[1]); } catch (err) { console.error('[api]', err); logError('server', err); return json(res, 500, { error: 'Interner Fehler' }); }
  }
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
