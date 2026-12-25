/*
 * Byte City – Dörfer im Umland, die man ans Glasfasernetz anschließen kann. Reine Daten und Rechnung ohne three.js: Der Server
 * setzt danach die Kunden und rechnet Bauzeit und Anfahrt, die Karte zeichnet danach. Felder zählen im Raster der Stadt weiter.
 * gate = Straßenkachel am Stadtrand, an der Straße und Leitung beginnen, lots = Grundstücke der Kunden.
 */
import { GATES, COUNTRY, STOPS } from './port-karte.js';
import { ROAD } from './raumfahrt-karte.js';

// Eigene Landstraßen: Stützpunkte vom Stadtrand bis hinter das Dorf. Im Dorf (from bis to) verlaufen sie gerade auf ganzer Höhe.
const LANES = [
  { id: 'kuhglockental', name: 'Kuhglockental', gate: [0, 20], knots: [[1, 20], [-1, 20], [-6, 20.2], [-12, 21.6], [-16, 22], [-18, 22], [-26, 22], [-33, 22], [-35, 22]], from: -20, to: -32, y: 22,
    lots: [[-22, 21], [-25, 23], [-27, 21], [-30, 23]] },
  { id: 'hinterholzen', name: 'Hinterholzen', gate: [0, 52], knots: [[1, 52], [-1, 52], [-6, 52.5], [-10.5, 55], [-14.5, 59], [-18.5, 61.6], [-22, 62], [-30, 62], [-37, 62], [-39, 62]], from: -24, to: -36, y: 62,
    lots: [[-26, 63], [-28, 61], [-31, 63], [-34, 61]] },
  { id: 'moosbergen', name: 'Moosbergen', gate: [79, 60], knots: [[78, 60], [80, 60], [85, 60.7], [89.5, 64], [93, 68.4], [96.5, 71.4], [99.5, 72], [106, 72], [113, 72], [115, 72]], from: 100, to: 112, y: 72,
    lots: [[102, 71], [105, 73], [107, 71], [110, 73]] },
  { id: 'brezelheim', name: 'Brezelheim', gate: [79, 7], knots: [[78, 7], [80, 7], [87, 7.3], [93, 8.6], [98, 10.8], [101.5, 11.8], [105, 12], [112, 12], [119, 12], [121, 12]], from: 106, to: 118, y: 12,
    lots: [[108, 13], [110, 11], [113, 13], [116, 11]] },
];
const curve = (K) => { // weiche Kurve durch die Stützpunkte, der erste und der letzte geben nur die Richtung vor
  const out = [];
  for (let i = 1; i < K.length - 2; i++) {
    const [a, b, c, d] = [K[i - 1], K[i], K[i + 1], K[i + 2]], n = Math.max(4, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) * 1.6));
    for (let k = 0; k < n; k++) { const t = k / n; out.push([0, 1].map((j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); }
  }
  out.push([...K[K.length - 2]]); return out;
};
const lengthOf = (P) => P.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0), 0);
// road: der Weg vom Stadtrand durch das Dorf, line: so weit liegt die Leitung (bis zum letzten Grundstück)
const village = (v, road, end) => { let n = road.findIndex(end); if (n < 0) n = road.length - 1; const line = [v.gate, ...road.slice(0, n + 1)]; return { ...v, road, line, len: Math.round(lengthOf(line)), x: v.lots.reduce((a, p) => a + p[0], 0) / v.lots.length, y: v.lots.reduce((a, p) => a + p[1], 0) / v.lots.length }; };
export const VILLAGES = [
  village({ id: 'kuckucksried', name: STOPS[0].name, gate: GATES[0], lots: [[50, 76], [48, 77], [48, 79], [50, 81]] }, COUNTRY, (p) => p[1] > 81),
  village({ id: 'kruemelbach', name: STOPS[1].name, gate: GATES[0], lots: [[34, 91], [31, 92], [31, 94], [34, 95]] }, COUNTRY, (p) => p[1] > 95),
  // tiles: Straße im Dorf als gewöhnliche Straßenkacheln, way: die Landstraße dazwischen, von Kachelrand zu Kachelrand
  ...LANES.map((v) => {
    const dir = Math.sign(v.to - v.from), road = curve(v.knots), a = v.gate[0] + dir * .49, b = v.from - dir * .49;
    const way = [[a, v.gate[1]], ...road.filter((p) => (p[0] - a) * dir > .3 && (b - p[0]) * dir > .3), [b, v.y]], tiles = Array.from({ length: Math.abs(v.to - v.from) + 1 }, (_, i) => [v.from + i * dir, v.y]);
    return { ...village(v, road, (p) => (p[0] - v.to) * dir >= -2), lane: true, main: v.y, dir, way, tiles };
  }),
];
// Übergänge aus der Stadt hinaus: von Kachel a über die Straße way auf Kachel b, dir = Richtung aus der Stadt
export const LINKS = [{ a: GATES[0], b: GATES[1], way: COUNTRY, dir: [0, 1] }, ...VILLAGES.filter((v) => v.lane).map((v) => ({ a: v.gate, b: v.tiles[0], way: v.way, dir: [v.dir, 0], id: v.id }))];
export const villageOf = (id) => VILLAGES.find((v) => v.id === id) || null;
// Abstand zur nächsten Dorfstraße oder zur Zufahrt von Space-Z (ohne die Landstraße zum Hafen) in Feldern
const LEGS = [...VILLAGES.filter((v) => v.lane), { road: ROAD }].map((v) => ({ legs: v.road.slice(1).map(([bx, by], i) => { const [ax, ay] = v.road[i], ux = bx - ax, uy = by - ay; return [ax, ay, ux, uy, ux * ux + uy * uy]; }),
  box: [Math.min(...v.road.map((p) => p[0])), Math.min(...v.road.map((p) => p[1])), Math.max(...v.road.map((p) => p[0])), Math.max(...v.road.map((p) => p[1]))] }));
export function laneDist(x, y, max = 20) {
  let d = max * max;
  for (const { legs, box } of LEGS) {
    if (x < box[0] - max || x > box[2] + max || y < box[1] - max || y > box[3] + max) continue;
    for (const [ax, ay, ux, uy, l] of legs) { const t = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / l)), p = x - ax - ux * t, q = y - ay - uy * t; d = Math.min(d, p * p + q * q); }
  }
  return d >= max * max ? Infinity : Math.sqrt(d);
}
