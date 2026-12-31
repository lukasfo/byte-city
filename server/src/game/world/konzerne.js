// Konzerne mit festem Standort (CORPS mit site): Sie werden nicht ausgelost, sondern stehen in jeder Welt. Gebaut wird auf
// 3×3 Feldern an der Straße. In bestehenden Welten ziehen kleine Kunden und freie Grundstücke dafür ein paar Felder weiter.
import { CORPS, DISTRICTS, OPEN } from '../data.js';
import { PERSONAS } from '../texts.js';
import { footTiles, seatsFor, portLots, freeAreas, districtAt } from '../city.js';
import { ownBranches, rnd, pick, worldLog, news } from './core.js';

const near = (p, x, y, r = 1) => Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) <= r;

// Setzt alle Konzerne einer Gruppe, die es in dieser Welt noch nicht gibt. Gibt die Zahl der neuen zurück.
export function placeFixed(W, group) {
  let n = 0, last = '';
  CORPS.forEach((K, i) => {
    if (K.group !== group || W.customers.some((c) => c.corp === i)) return;
    const at = clearSite(W, K);
    if (!at) return;
    const id = Math.max(0, ...W.customers.map((c) => c.id)) + 1;
    W.customers.push({ id, name: K.name, d: K.d[0], x: at[0], y: at[1], kind: 'corp', look: K.look, services: [...K.services], size: 3, scale: K.scale || 5.5, seats: seatsFor(K.scale || 5.5, rnd()), corp: i, persona: pick(Object.keys(PERSONAS)), since: W.t });
    worldLog(W, `${K.icon} ${K.name} ${K.place ? `sucht ab jetzt IT-Partner für den ${K.place}` : `eröffnet einen Standort im Stadtteil ${DISTRICTS[K.d[0]].name}`}. Konzerne arbeiten nur mit großen Systemhäusern (ab Stufe ${K.lvl || Math.max(OPEN.corp, DISTRICTS[K.d[0]].lvl)}).`, 'city');
    n++; last = K.name;
  });
  if (n) news(W, n > 1 ? 'corps' : 'corp1', { n, c: last });
  return n;
}

// In Funkelfurt gibt es keine festen Plätze: alle 3×3 Felder an einer Straße, die ganz im Stadtteil liegen, die nächsten zur Mitte zuerst
function citySites(W, d) {
  const all = freeAreas(W.map, W.map.sites || []).filter((a) => a.d === d && [-1, 1].every((q) => districtAt(a.x + q, a.y) === d && districtAt(a.x, a.y + q) === d)), n = all.length || 1;
  const mx = all.reduce((s, a) => s + a.x, 0) / n, my = all.reduce((s, a) => s + a.y, 0) / n;
  return all.map((a) => [a.x, a.y]).sort((a, b) => Math.hypot(a[0] - mx, a[1] - my) - Math.hypot(b[0] - mx, b[1] - my));
}
// Freie Felder an einer Straße, auf die ein kleiner Kunde ausweichen kann
function cityLots(W, d) {
  const road = new Set(W.map.roads.map(String)), wet = new Set([...(W.map.water || []), ...(W.map.sites || [])].map(String)), out = [];
  for (let y = 0; y < W.map.h; y++) for (let x = 0; x < W.map.w; x++) {
    const k = `${x},${y}`;
    if (districtAt(x, y) === d && !road.has(k) && !wet.has(k) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => road.has(`${x + a},${y + b}`))) out.push([x, y]);
  }
  return out;
}

// Bester Bauplatz: keine Firma darauf, möglichst wenig im Weg. Was im Weg steht, zieht im selben Stadtteil um.
function clearSite(W, K) {
  const firms = Object.values(W.companies).flatMap((C) => [C, ...ownBranches(C), C.rz, C.soft]).concat(W.landmarks || []).filter((p) => p && p.x != null);
  const big = W.customers.filter((c) => footTiles(c).length > 1);
  const spots = K.site === 'frei' ? citySites(W, K.d[0]) : K.site;
  const sites = spots.filter(([x, y]) => !firms.some((p) => near(p, x, y)) && !big.some((c) => footTiles(c).some(([a, b]) => near({ x: a, y: b }, x, y))));
  const inWay = ([x, y]) => [...W.customers, ...W.plots].filter((p) => near(p, x, y));
  for (const at of sites.sort((a, b) => inWay(a).length - inWay(b).length)) {
    const move = inWay(at), used = new Set([...W.customers, ...W.plots].flatMap((p) => footTiles(p)).concat(firms.map((p) => [p.x, p.y])).map(String));
    const lots = (K.site === 'frei' ? cityLots(W, K.d[0]) : portLots(K.d[0])).filter(([x, y]) => !used.has(`${x},${y}`) && !near({ x, y }, at[0], at[1]));
    if (lots.length < move.length) continue;
    for (const p of move) {
      lots.sort((a, b) => Math.hypot(a[0] - p.x, a[1] - p.y) - Math.hypot(b[0] - p.x, b[1] - p.y));
      [p.x, p.y] = lots.shift();
    }
    if (W.map.trees) W.map.trees = W.map.trees.filter(([x, y]) => !near({ x, y }, at[0], at[1]));
    return at;
  }
  return null;
}
