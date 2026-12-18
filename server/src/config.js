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

// Hinweise zum Betrieb für die Verwaltung (Braucht Aufmerksamkeit). Bewusst nur Warnungen und kein Startstopp:
// Ein Update soll ein laufendes Spiel nie lahmlegen. Die Datenbank ist ohnehin nur im Docker-Netz erreichbar.
export const runtime = { httpsProxy: false }; // true, sobald eine Anfrage über einen HTTPS-Proxy kam
export function opsWarnings() {
  const out = [];
  if (config.demo) out.push('Demo-Modus ist an (TEST_TOOLS in .env): Alle Spieler haben die Test-Werkzeuge. Nur für eine Testumgebung gedacht, im Live-Spiel TEST_TOOLS leer lassen.');
  if (weakDbPassword) out.push('Das Datenbank-Passwort ist noch ein Beispiel- oder Standardwert. Bitte in .env ein eigenes, langes Passwort setzen (z. B. mit openssl rand -hex 24) und die Container neu starten.');
  // APP_BIND kommt über docker-compose.yml: leer = Port von überall erreichbar. Ohne Compose ist er unbekannt, dann keine Warnung.
  const bind = process.env.APP_BIND;
  if (runtime.httpsProxy && bind !== undefined && !/^(127\.0\.0\.1|localhost|::1)$/.test(bind.trim())) {
    out.push('Das Spiel läuft hinter einem HTTPS-Proxy, ist aber zusätzlich direkt per HTTP erreichbar. So lässt sich die Verschlüsselung umgehen. In .env APP_BIND=127.0.0.1 und COOKIE_SECURE=1 setzen, dann docker compose up -d.');
  } else if (runtime.httpsProxy && !config.cookieSecure) {
    out.push('Das Spiel läuft hinter einem HTTPS-Proxy. Mit COOKIE_SECURE=1 in .env geht das Anmelde-Cookie nie unverschlüsselt raus.');
  }
  return out;
}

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
  // TEST_TOOLS=1: Demo-Modus für eine Testumgebung. Jedes Konto bekommt die Test-Werkzeuge samt erweiterten
  // (Bewerber, Anfragen, Zeit vorspulen …), und im Spiel steht dauerhaft „Demo“. Im Live-Spiel nie setzen.
  demo: /^(1|true|yes|ja)$/i.test(process.env.TEST_TOOLS || ''),
};
