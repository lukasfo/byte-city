import http from 'node:http';
import crypto from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { config, weakDbPassword, runtime } from './config.js';
import { pool, redis, waitForServices } from './db.js';
import { migrate } from './migrate.js';
import { handleApi, announceSetup } from './api.js';
import * as store from './game/store.js';
import { cleanupSessions } from './auth.js';
import { logError } from './errlog.js';
import { clientBuild } from './assets.js';
import { planetMap } from './planet.js';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon' };

function json(res, code, body) {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function health(res) {
  const out = { status: 'ok', version: config.version, build: config.build, db: 'ok', redis: 'ok' };
  try { await pool.query('select 1'); } catch { out.db = 'down'; out.status = 'degraded'; }
  try { await redis.ping(); } catch { out.redis = 'down'; out.status = 'degraded'; }
  json(res, out.status === 'ok' ? 200 : 503, out);
}

// Statische Dateien liegen nach dem ersten Abruf im Speicher, fertig gzip-komprimiert. Der Browser fragt jedes Mal
// kurz nach (no-cache) und bekommt per ETag ein leeres 304, solange sich nichts geändert hat. So gibt es nach
// einem Update sofort das neue JS statt bis zu einer Stunde altes aus dem Browser-Cache.
const files = new Map();
// Die Skripte bekommen in index.html eine Versionsnummer angehängt (?v=…, siehe assets.js). Ändert sich eine Datei,
// ändert sich die Adresse, und kein Browser kann mehr ein altes Skript aus seinem Cache nehmen.
function cspFor(html) {
  const hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => `'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`);
  return [
    "default-src 'self'", `script-src 'self' ${hashes.join(' ')}`.trim(), "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com", "img-src 'self' data: blob:", "connect-src 'self'", "object-src 'none'",
    "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join('; ');
}
async function serveStatic(req, res) {
  const url = new URL(`http://localhost${req.url}`); // so führt auch „//“ nicht zu einem Fehler 500
  let rel;
  if (url.pathname === '/tv') url.pathname = '/tv.html'; // Infoscreen
  if (url.pathname === '/admin') url.pathname = '/admin.html'; // Verwaltung
  if (url.pathname === '/planet') url.pathname = '/planet.html'; // Konzept Planet, siehe docs/PLANET.md
  try { rel = decodeURIComponent(url.pathname); } catch { return json(res, 400, { error: 'Ungültiger Pfad' }); }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(config.publicDir, rel));
  if (!config.demo && path.basename(file).toLowerCase() === 'planet.html') return json(res, 404, { error: 'Nicht gefunden' }); // nur im Demo-Modus
  const root = path.normalize(config.publicDir + path.sep);
  if (!file.startsWith(root)) return json(res, 400, { error: 'Ungültiger Pfad' });
  try {
    const s = await stat(file);
    if (!s.isFile()) throw new Error('kein Datei');
    const isHtml = file.endsWith('.html'), v = isHtml ? await clientBuild() : '';
    let f = files.get(file);
    if (!f || f.mtime !== s.mtimeMs || f.size !== s.size || f.v !== v) {
      let body = await readFile(file);
      if (isHtml) body = Buffer.from(body.toString('utf8').replace(/(src="js\/[\w.-]+\.js)"/g, `$1?v=${v}"`));
      const type = TYPES[path.extname(file)] || 'application/octet-stream';
      const zip = /^(text|application\/json|image\/svg)/.test(type) && body.length > 1024 ? gzipSync(body, { level: 9 }) : null;
      // Content-Security-Policy: Skripte nur vom eigenen Server, die Import-Map in index.html per Hash erlaubt
      const csp = isHtml ? cspFor(body.toString('utf8')) : null;
      f = { body, zip, type, v, csp, mtime: s.mtimeMs, size: s.size, etag: `"${s.size.toString(36)}-${Math.floor(s.mtimeMs).toString(36)}${v ? '-' + v : ''}"` };
      files.set(file, f);
    }
    const h = { 'content-type': f.type, 'cache-control': 'no-cache', etag: f.etag, vary: 'accept-encoding' };
    if (f.csp) h['content-security-policy'] = f.csp;
    if (req.headers['if-none-match'] === f.etag) { res.writeHead(304, h); return res.end(); }
    const gz = f.zip && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    if (gz) h['content-encoding'] = 'gzip';
    res.writeHead(200, h);
    res.end(req.method === 'HEAD' ? undefined : gz ? f.zip : f.body);
  } catch {
    json(res, 404, { error: 'Nicht gefunden' });
  }
}

const server = http.createServer(async (req, res) => {
  // Grundschutz: keine Einbettung in fremde Seiten (Clickjacking), kein Raten von Dateitypen, keine Adressen an Fremde
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('x-frame-options', 'DENY');
  res.setHeader('cross-origin-opener-policy', 'same-origin');
  res.setHeader('permissions-policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  // HSTS nur, wenn die Seite wirklich über HTTPS kommt (hinter einem Proxy) oder ausdrücklich eingeschaltet ist
  if (config.cookieSecure || req.headers['x-forwarded-proto'] === 'https') res.setHeader('strict-transport-security', 'max-age=15552000');
  res.setHeader('referrer-policy', 'same-origin');
  if (!runtime.httpsProxy && req.headers['x-forwarded-proto'] === 'https') runtime.httpsProxy = true;
  try {
    if (req.url === '/api/health') return await health(res);
    if (req.url.startsWith('/api/')) return await handleApi(req, res);
    if (config.demo && req.method === 'GET' && req.url === '/planet/karte.json') return json(res, 200, planetMap());
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Methode nicht erlaubt' });
    return await serveStatic(req, res);
  } catch (err) {
    console.error('[http]', err);
    logError('server', err);
    json(res, 500, { error: 'Interner Fehler' });
  }
});

async function main() {
  if (weakDbPassword) console.warn('[start] ACHTUNG: Das Datenbank-Passwort ist noch der Beispielwert. Bitte in .env ein eigenes, langes Passwort setzen.');
  await waitForServices();
  await migrate();
  await store.loadWorld();
  await announceSetup();
  store.start();
  setInterval(() => cleanupSessions().catch(() => {}), 6 * 3600 * 1000).unref();
  server.listen(config.port, () => console.log(`[start] Byte City ${config.version} läuft auf Port ${config.port}`));
}

// Unerwartete Fehler ins Fehlerprotokoll schreiben statt still zu verschwinden
process.on('unhandledRejection', (err) => { console.error('[fehler]', err); logError('server', err instanceof Error ? err : { message: String(err) }); });

let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  console.log('[stop] Fahre herunter, sichere die Welt');
  setTimeout(() => process.exit(1), 10000).unref();
  server.close();
  server.closeIdleConnections();
  await store.stop();
  await Promise.allSettled([pool.end(), redis.isOpen ? redis.quit() : null]);
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

main().catch((err) => { console.error('[start] Abbruch:', err.message); process.exit(1); });
