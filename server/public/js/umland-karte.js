/*
 * Byte City – Straßennetz im Umland: Landstraßen, die Dörfer rund um Funkelfurt miteinander und mit der Stadt verbinden. Reine Daten und
 * Rechnung ohne three.js, Felder zählen im Raster der Stadt weiter. Gezeichnet wird in umland.js, das Gelände hält shore() in
 * planet-gelaende.js entlang der Straßen eben und trocken. Kunden und Leitungen dieser Dörfer stehen in dorf-karte.js.
 */
import { COUNTRY } from './port-karte.js';
import { NEAR } from './dorf-wege.js';

// Mitte der angeschlossenen Dörfer. Die Plätze rechnet villages() in planet-gelaende.js aus, ein Test prüft, dass sie übereinstimmen.
export const PLACES = {
  Nebelmoor: [-24, -22], Lindwurmsau: [22, -34], Honigfelden: [66, -36], Igelsbrunn: [106, -26], Klapperbach: [125.9, -1.4], Schneckenlohe: [170.5, .9], Tannenzwick: [195.9, -15.3], 'Rübenau': [204.1, -53.3],
  Kaulquappel: [127.3, 29.5], 'Erlenflüster': [205.4, 71.4], Wolkenstieg: [-28.5, 42.1], 'Gänsewied': [74, 88], Fuchsenried: [92, 116], Apfelruh: [6, 90],
};
export const HALF = 5; // so weit läuft die Straße von der Dorfmitte aus gerade, immer von West nach Ost. Die beiden Punkte bei 70 % halten die Kurve im Dorf gerade
// Eine neue Straße: Stützpunkte [x, y] oder Dorfnamen in der Reihenfolge der Fahrt. from und to: Straße, in die sie dort einmündet,
// eine vorhandene oder eine weiter oben. Der Stützpunkt rutscht dann auf deren Mitte. west: Dörfer, die sie nach Westen durchfährt.
const PLAN = [
  { id: 'nordring', stops: ['Nebelmoor', [-8, -25.5], [5, -30], 'Lindwurmsau', [43, -35.2], 'Honigfelden', [86, -31.5], 'Igelsbrunn', [114.6, -20], [114.6, -8], 'Klapperbach', [148, -.6], 'Schneckenlohe', [183, -7], 'Tannenzwick', [204.4, -16.6], [205.2, -20.2], [201.6, -25.6], [196.8, -31], [198.4, -38], [196.2, -44], [195.4, -49.4], 'Rübenau'] },
  { id: 'moorweg', from: 'kuhglockental', to: 'nordring', stops: [[-9, 21], [-13.5, 16], [-16, 8], [-16, -8], [-13.5, -17], [-12, -24]] },
  { id: 'bachweg', from: 'brezelheim', to: 'nordring', stops: [[98.5, 11], [104, 5.8], [110, .5], [114.6, -7]] },
  { id: 'ostweg', from: 'brezelheim', stops: [[118.49, 12], [123, 13.2], [124.2, 17.2], [121, 20.8], [118.2, 24.6], 'Kaulquappel', [146, 37], [170, 53], [189, 66.5], 'Erlenflüster'] },
  { id: 'waldweg', from: 'hinterholzen', stops: [[-13, 57], [-17, 50.5], [-19.5, 44.5], 'Wolkenstieg'], west: true },
  { id: 'weidenweg', from: 'kuhglockental', to: 'waldweg', stops: [[-14, 22], [-16.6, 30], [-17, 38], [-18.8, 46]] },
  { id: 'suedweg', from: 'landstrasse', to: 'moosbergen', stops: [[46.5, 83], [53, 85], [61, 87.2], 'Gänsewied', [88.5, 80], [95, 70]] },
  { id: 'hafenblick', from: 'suedweg', stops: [[81, 87], [82.6, 95], [82.2, 104], [82.6, 112], 'Fuchsenried'] },
  { id: 'apfelweg', from: 'landstrasse', stops: [[35.5, 88.5], [28, 86.8], [20, 88], 'Apfelruh'], west: true },
];
// Gleichmäßige weiche Kurve durch alle Punkte
function smoothWay(K) {
  const Q = [K[0].map((v, j) => 2 * v - K[1][j]), ...K, K[K.length - 1].map((v, j) => 2 * v - K[K.length - 2][j])], out = [];
  for (let i = 1; i < Q.length - 2; i++) {
    const P = Q.slice(i - 1, i + 3), T = [0]; for (let j = 1; j < 4; j++) T.push(T[j - 1] + Math.sqrt(Math.hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1])));
    const n = Math.max(2, Math.ceil(Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]) * 1.5)), lerp = (a, b, s, e, t) => a.map((v, j) => v + (b[j] - v) * (t - s) / (e - s));
    for (let k = 0; k < n; k++) {
      const t = T[1] + (T[2] - T[1]) * k / n, a = lerp(P[0], P[1], T[0], T[1], t), b = lerp(P[1], P[2], T[1], T[2], t), c = lerp(P[2], P[3], T[2], T[3], t);
      out.push(lerp(lerp(a, b, T[0], T[2], t), lerp(b, c, T[1], T[3], t), T[1], T[2], t));
    }
  }
  out.push([...K[K.length - 1]]); return out;
}
// Nächste Stelle auf einem Weg: { d: Abstand, p: Punkt }
function nearest(W, x, y) {
  let best = { d: Infinity, p: W[0] };
  for (let i = 1; i < W.length; i++) { const [ax, ay] = W[i - 1], ux = W[i][0] - ax, uy = W[i][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / (ux * ux + uy * uy || 1))), p = [ax + ux * t, ay + uy * t], d = Math.hypot(p[0] - x, p[1] - y); if (d < best.d) best = { d, p }; }
  return best;
}
const known = new Map([['landstrasse', COUNTRY], ...NEAR.filter((v) => v.lane).map((v) => [v.id, v.road])]);
// Alle Straßen: way = Punkte im Abstand von höchstens einem Feld, stops = Dörfer daran
export const ROADS = PLAN.map(({ id, stops, from, to, west }) => {
  const K = stops.flatMap((s) => { if (Array.isArray(s)) return [s]; const [x, y] = PLACES[s], h = west ? -HALF : HALF; return [-1, -.7, 0, .7, 1].map((k) => [x + k * h, y]); });
  if (from) K[0] = nearest(known.get(from), ...K[0]).p; if (to) K[K.length - 1] = nearest(known.get(to), ...K[K.length - 1]).p;
  const way = smoothWay(K), len = way.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - way[i - 1][0], p[1] - way[i - 1][1]) : 0), 0);
  known.set(id, way); return { id, way, len, from, to, stops: stops.filter((s) => typeof s === 'string') };
});

// Abstand zur nächsten dieser Straßen in Feldern, ab max (höchstens CELL) unendlich. Das Gelände fragt sehr oft, darum ein Raster
const CELL = 16, cells = new Map(), keyOf = (i, j) => (i + 512) * 1024 + j + 512;
for (const { way } of ROADS) for (let i = 1; i < way.length; i++) {
  const [ax, ay] = way[i - 1], [bx, by] = way[i], ux = bx - ax, uy = by - ay, leg = [ax, ay, ux, uy, ux * ux + uy * uy || 1], c = (v) => Math.floor(v / CELL);
  for (let p = c(Math.min(ax, bx)) - 1; p <= c(Math.max(ax, bx)) + 1; p++) for (let q = c(Math.min(ay, by)) - 1; q <= c(Math.max(ay, by)) + 1; q++) { const k = keyOf(p, q); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(leg); }
}
export function umlandDist(x, y, max = CELL) {
  const legs = cells.get(keyOf(Math.floor(x / CELL), Math.floor(y / CELL))); if (!legs) return Infinity;
  let d = max * max;
  for (const [ax, ay, ux, uy, l] of legs) { const t = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / l)), p = x - ax - ux * t, q = y - ay - uy * t; d = Math.min(d, p * p + q * q); }
  return d >= max * max ? Infinity : Math.sqrt(d);
}
