/*
 * Byte City – Dörfer im Umland, die man ans Glasfasernetz anschließen kann. Reine Daten und Rechnung ohne three.js: Der Server
 * setzt danach die Kunden und rechnet Bauzeit und Anfahrt, die Karte zeichnet danach. Felder zählen im Raster der Stadt weiter.
 * gate = Straßenkachel am Stadtrand, an der Straße und Leitung beginnen, lots = Grundstücke der Kunden.
 * Die ersten sechs liegen gleich neben der Stadt (dorf-wege.js), die übrigen am Straßennetz im Umland (far, umland-karte.js).
 */
import { GATES, COUNTRY } from './port-karte.js';
import { NEAR, laneDist, lengthOf } from './dorf-wege.js';
import { ROADS, PLACES } from './umland-karte.js';

export { laneDist };
// Kürzester Weg auf den Straßen vom Stadtrand zu jedem Straßenpunkt
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const nodes = new Map(); // je Straße ihre Punkte: { p, near: [[Nachbar, Abstand]], d: Weg bis zum Stadtrand, prev }
const join = (a, b) => { const l = gap(a.p, b.p); a.near.push([b, l]); b.near.push([a, l]); };
const closest = (N, p) => N.reduce((m, n) => (gap(n.p, p) < gap(m.p, p) ? n : m));
function addRoad(id, way) { const N = way.map((p) => ({ p, near: [], d: Infinity, prev: null })); N.slice(1).forEach((n, i) => join(N[i], n)); nodes.set(id, N); return N; }
{
  const gates = [['landstrasse', GATES[0], COUNTRY], ...NEAR.filter((v) => v.lane).map((v) => [v.id, v.gate, v.road])].map(([id, gate, way]) => addRoad(id, [gate, ...way])[0]);
  for (const R of ROADS) { const N = addRoad(R.id, R.way); if (R.from) join(N[0], closest(nodes.get(R.from), N[0].p)); if (R.to) join(N[N.length - 1], closest(nodes.get(R.to), N[N.length - 1].p)); }
  for (const g of gates) g.d = 0;
  const open = new Set(gates);
  while (open.size) { let n = null; for (const m of open) if (!n || m.d < n.d) n = m; open.delete(n); for (const [m, l] of n.near) if (n.d + l < m.d) { m.d = n.d + l; m.prev = n; open.add(m); } }
}
export const ROW = 1.1; // so weit stehen die Häuser an den Straßen im Umland von deren Mitte entfernt
const SPOTS = [[-3, -1], [-1, 1], [1, -1], [3, 1]]; // Kunden: Felder neben der Dorfmitte und Straßenseite
const key = (name) => name.toLowerCase().replaceAll('ä', 'ae').replaceAll('ö', 'oe').replaceAll('ü', 'ue');
const FAR = Object.entries(PLACES).map(([name, [px, main]]) => {
  const x = Math.round(px), lots = SPOTS.map(([a, s]) => [x + a, Math.round((main + s * ROW) * 10) / 10]), N = nodes.get(ROADS.find((r) => r.stops.includes(name)).id);
  let n = lots.map((l) => closest(N, [l[0], main])).reduce((a, b) => (b.d > a.d ? b : a)); const line = []; // bis zum letzten Grundstück
  for (; n; n = n.prev) line.unshift(n.p);
  return { id: key(name), name, far: true, gate: line[0], lots, line, road: line, len: Math.round(lengthOf(line)), x, y: main, main, dir: 1, from: x - 5, to: x + 5, tiles: Array.from({ length: 11 }, (_, i) => [x - 5 + i, main]) };
});
export const VILLAGES = [...NEAR, ...FAR];
// Übergänge aus der Stadt hinaus: von Kachel a über die Straße way auf Kachel b, dir = Richtung aus der Stadt
export const LINKS = [{ a: GATES[0], b: GATES[1], way: COUNTRY, dir: [0, 1] }, ...NEAR.filter((v) => v.lane).map((v) => ({ a: v.gate, b: v.tiles[0], way: v.way, dir: [v.dir, 0], id: v.id }))];
export const villageOf = (id) => VILLAGES.find((v) => v.id === id) || null;
