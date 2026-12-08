import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import path from 'node:path';
import { config } from './config.js';
import { pool, redis, waitForServices } from './db.js';
import { migrate } from './migrate.js';
import { handleApi } from './api.js';
import * as store from './game/store.js';
import { cleanupSessions } from './auth.js';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon' };

function json(res, code, body) {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function health(res) {
  const out = { status: 'ok', version: config.version, db: 'ok', redis: 'ok' };
  try { await pool.query('select 1'); } catch { out.db = 'down'; out.status = 'degraded'; }
  try { await redis.ping(); } catch { out.redis = 'down'; out.status = 'degraded'; }
  json(res, out.status === 'ok' ? 200 : 503, out);
}

// Statische Dateien liegen nach dem ersten Abruf im Speicher, fertig gzip-komprimiert. Der Browser fragt jedes Mal
// kurz nach (no-cache) und bekommt per ETag ein leeres 304, solange sich nichts geändert hat. So gibt es nach
// einem Update sofort das neue JS statt bis zu einer Stunde altes aus dem Browser-Cache.
const files = new Map();
async function serveStatic(req, res) {
  const url = new URL(`http://localhost${req.url}`); // so führt auch „//“ nicht zu einem Fehler 500
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(config.publicDir, rel));
  if (!file.startsWith(path.normalize(config.publicDir))) return json(res, 400, { error: 'Ungültiger Pfad' });
  try {
    const s = await stat(file);
    if (!s.isFile()) throw new Error('kein Datei');
    let f = files.get(file);
    if (!f || f.mtime !== s.mtimeMs || f.size !== s.size) {
      const body = await readFile(file);
      const type = TYPES[path.extname(file)] || 'application/octet-stream';
      const zip = /^(text|application\/json|image\/svg)/.test(type) && body.length > 1024 ? gzipSync(body, { level: 9 }) : null;
      f = { body, zip, type, mtime: s.mtimeMs, size: s.size, etag: `"${s.size.toString(36)}-${Math.floor(s.mtimeMs).toString(36)}"` };
      files.set(file, f);
    }
    const h = { 'content-type': f.type, 'cache-control': 'no-cache', etag: f.etag, vary: 'accept-encoding' };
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
  try {
    if (req.url === '/api/health') return await health(res);
    if (req.url.startsWith('/api/')) return await handleApi(req, res);
    if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Methode nicht erlaubt' });
    return await serveStatic(req, res);
  } catch (err) {
    console.error('[http]', err);
    json(res, 500, { error: 'Interner Fehler' });
  }
});

async function main() {
  await waitForServices();
  await migrate();
  await store.loadWorld();
  store.start();
  setInterval(() => cleanupSessions().catch(() => {}), 6 * 3600 * 1000).unref();
  server.listen(config.port, () => console.log(`[start] Byte City ${config.version} läuft auf Port ${config.port}`));
}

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
