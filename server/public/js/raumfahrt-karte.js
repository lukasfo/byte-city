/*
 * Byte City – Space-Z, der Raumhafen an der Bucht westlich von Funkelfurt: Grundriss und Startplan. Reine Daten und Rechnung ohne
 * three.js, gezeichnet wird in raumfahrt.js. Felder zählen im Raster der Stadt weiter.
 */
export const SPACE = { id: 'space-z', name: 'Space-Z', x0: -66, y0: 0, w: 22, h: 20 };
export const HALL = { x: -51, y: 4.2, w: 3.4, d: 2.8, h: 4.4, door: -.75 }; // Montagehalle, das Tor zeigt nach Süden
export const PADS = [{ x: -61, y: 4.4 }, { x: -61, y: 14.2 }]; // Startrampen
export const WAY = 9.2; // auf dieser Höhe fährt die Rakete von der Halle zu den Rampen
// Zufahrt vom Ende der Dorfstraße in Kuhglockental bis zum Tor
export const JOINT = [-32, 22]; // letzte Straßenkachel von Kuhglockental, dort geht die Zufahrt nach Westen weiter
const course = (n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t, b = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; return [[-32.5, 22], [-39.5, 22], [-37.5, 11.5], [-44.5, 11.5]].reduce((a, p, k) => [a[0] + p[0] * b[k], a[1] + p[1] * b[k]], [0, 0]); });
export const ROAD = course(22), DRIVE = course(72); // grob zum Rechnen, fein zum Zeichnen
// Felder außerhalb des Geländes, innen 0
export const spaceOut = (x, y) => Math.hypot(Math.max(SPACE.x0 - x, x - SPACE.x0 - SPACE.w, 0), Math.max(SPACE.y0 - y, y - SPACE.y0 - SPACE.h, 0));

/* ---------- Startplan: Alle TAKT Sekunden startet Space-Z selbst, zur vollen Stunde. Alle Spieler sehen denselben Start. ---------- */
export const TAKT = 3600;
// Sekunden: so lange vor dem Start rollt die Rakete los (OUT), so lange fährt sie (ROLL), so lange ist sie nach dem Abheben zu sehen (GONE)
export const PLAN = { OUT: 1200, ROLL: 90, GONE: 47 };
const COLORS = ['#f0672c', '#2f6fd6', '#3aa365', '#7a4fd1', '#d9483b', '#1f9ea8'];
// Der laufende oder nächste Start. booked: zusätzliche Starts, die Spieler später kaufen können, [{ at, color, co }] mit at = Startzeit in
// Sekunden, color = Farbe der Rakete, co = Firma. T: Sekunden seit dem Abheben, davor negativ
export function launchAt(t, booked = []) {
  const n = Math.ceil((t - PLAN.GONE) / TAKT), k = COLORS.length, own = booked.filter((b) => b.at > t - PLAN.GONE && b.at < n * TAKT).sort((a, b) => a.at - b.at)[0];
  return own ? { at: own.at, T: t - own.at, pad: Math.abs(n + 1) % PADS.length, color: own.color, co: own.co ?? null } : { at: n * TAKT, T: t - n * TAKT, pad: Math.abs(n) % PADS.length, color: COLORS[((n % k) + k) % k], co: null };
}
// Was die Anzeigetafel zeigt: Minuten und Sekunden bis zum Start, vier Ziffern
export function countdown(T) { const s = Math.max(0, Math.ceil(-T)); return String(Math.min(99, Math.floor(s / 60))).padStart(2, '0') + String(s % 60).padStart(2, '0'); }
// Weg der Rakete von der Halle zur Rampe, k von 0 bis 1
export function rollAt(k, pad) {
  const P = PADS[pad], x = HALL.x + HALL.door, way = [[x, HALL.y + .3], [x, WAY], [P.x, WAY], [P.x, P.y]], L = way.slice(1).map((p, i) => Math.hypot(p[0] - way[i][0], p[1] - way[i][1])); let d = Math.max(0, Math.min(1, k)) * L.reduce((a, b) => a + b);
  for (let i = 0; i < L.length; i++) { if (d <= L[i] || i === L.length - 1) { const f = Math.min(1, d / L[i]); return [way[i][0] + (way[i + 1][0] - way[i][0]) * f, way[i][1] + (way[i + 1][1] - way[i][1]) * f]; } d -= L[i]; }
  return way[3];
}
// Flug: t Sekunden nach dem Abheben. Höhe, Strecke nach Westen übers Meer und Neigung
export const flightAt = (t) => (t <= 0 ? { y: 0, x: 0, tilt: 0 } : { y: .16 * t * t, x: -.0025 * t ** 3, tilt: Math.atan(.0075 * t / .32) });
