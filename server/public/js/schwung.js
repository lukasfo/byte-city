/*
 * Byte City – Schwung: verbiegt die flache Karte ein wenig, damit Straßen in Kurven laufen und keine Stadt wie ein Schachbrett
 * aussieht. Spielstände, Verkehr und Klicks rechnen weiter im geraden Raster. Verschoben wird erst, wenn aus einem Kartenfeld ein
 * Ort auf der Kugel wird: in dirAt() und mapAt() (planet-gelaende.js) und mit derselben Formel im Shader (kugel.js).
 * u, v: Felder ab der Kartenmitte. Die Landebahn im Norden bleibt gerade, weit draußen läuft alles auf null aus.
 */
const WX = [[2.7, 0, .083, 2.2], [1, .05, .19, .4]], WY = [[2.6, .078, 0, 2.6], [1, .17, -.06, 5.1]]; // Ausschlag, Wellen je Feld in u und v, Versatz
const NORTH = [-35, -14], OUT = [78, 135], MID = 45; // ab hier nach Süden voller Schwung, Auslauf nach außen, Mitte des Auslaufs
const step = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
export function sway(u, v) {
  const r = Math.hypot(u, v - MID); if (r > OUT[1] || v < NORTH[0]) return [0, 0];
  const k = step(...NORTH, v) * (1 - step(...OUT, r)), sum = (W) => W.reduce((s, [a, p, q, o]) => s + a * Math.sin(p * u + q * v + o), 0) * k;
  return [sum(WX), sum(WY)];
}
export function unsway(u, v) { // Umkehrung: welches Kartenfeld liegt nach dem Verbiegen hier
  if (Math.hypot(u, v - MID) > OUT[1] + 5 || v < NORTH[0]) return [u, v];
  let a = u, b = v; for (let i = 0; i < 24; i++) { const d = sway(a, b), p = u - d[0], q = v - d[1], e = Math.abs(p - a) + Math.abs(q - b); a = p; b = q; if (e < 1e-5) break; }
  return [a, b];
}
const f = (n) => n.toFixed(4), wave = (W) => W.map(([a, p, q, o]) => `${f(a)} * sin( ${f(p)} * p.x + ${f(q)} * p.y + ${f(o)} )`).join(' + ');
export const SWAY = `
vec2 bcSway( vec2 p ) {
  float k = smoothstep( ${f(NORTH[0])}, ${f(NORTH[1])}, p.y ) * ( 1.0 - smoothstep( ${f(OUT[0])}, ${f(OUT[1])}, length( p - vec2( 0.0, ${f(MID)} ) ) ) );
  return k * vec2( ${wave(WX)}, ${wave(WY)} );
}`;
