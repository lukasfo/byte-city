import { fileURLToPath } from 'node:url';
import { VERSION } from './releases.js';

// Alle Einstellungen kommen aus Umgebungsvariablen (siehe .env.example im Hauptordner).
// Aus den einzelnen POSTGRES_*-Werten gebaut, damit Sonderzeichen im Passwort (@, /, : …) die Adresse nicht kaputt machen
function dbUrl() {
  const e = process.env;
  if (e.POSTGRES_PASSWORD && e.POSTGRES_USER) {
    const enc = encodeURIComponent;
    return `postgres://${enc(e.POSTGRES_USER)}:${enc(e.POSTGRES_PASSWORD)}@${e.POSTGRES_HOST || 'db'}:${e.POSTGRES_PORT || 5432}/${enc(e.POSTGRES_DB || e.POSTGRES_USER)}`;
  }
  return e.DATABASE_URL || 'postgres://bytecity:bytecity@localhost:5432/bytecity';
}
export const weakDbPassword = ['bitte-aendern', 'bytecity', 'postgres', 'password', ''].includes(process.env.POSTGRES_PASSWORD ?? 'x')
  || /:(bitte-aendern|bytecity)@/.test(process.env.DATABASE_URL || '');

export const config = {
  port: Number(process.env.PORT || 3000),
  databaseUrl: dbUrl(),
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  publicDir: process.env.PUBLIC_DIR || fileURLToPath(new URL('../public', import.meta.url)), // nicht .pathname: kaputt unter Windows und bei Leer- oder Sonderzeichen im Pfad
  // Versionsnummer aus releases.js, dazu der Build (Datum und Commit), den GitHub ins Image schreibt
  version: VERSION,
  build: process.env.APP_VERSION || 'dev',
  // COOKIE_SECURE=1: Sitzungs-Cookie immer nur über HTTPS senden (empfohlen, sobald das Spiel nur noch per HTTPS erreichbar ist)
  cookieSecure: /^(1|true|yes|ja)$/i.test(process.env.COOKIE_SECURE || ''),
};
