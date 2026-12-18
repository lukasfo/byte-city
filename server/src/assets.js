import { stat, readdir } from 'node:fs/promises';
import path from 'node:path';
import { config } from './config.js';

// Kennung für den Stand der Browser-Skripte (public/js): ändert sich, sobald sich eine Datei ändert. index.html hängt
// sie als ?v=… an die Skripte, und /api/state schickt sie mit. So merkt ein offenes Spiel nach einem Update, dass es
// noch altes JavaScript hat, und lädt sich neu. Höchstens alle 10 Sekunden neu berechnet (im Container ändert sich
// ohnehin nichts, beim Entwickeln reicht das).
let cached = null, at = 0;
async function compute() {
  const dir = path.join(config.publicDir, 'js');
  const parts = await Promise.all((await readdir(dir)).map(async (n) => { const s = await stat(path.join(dir, n)); return `${n}:${s.size}:${s.mtimeMs}`; }));
  let h = 0; for (const ch of parts.sort().join('|')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h.toString(36);
}
export async function clientBuild() {
  if (cached && Date.now() - at < 10000) return cached;
  cached = await compute(); at = Date.now();
  return cached;
}
