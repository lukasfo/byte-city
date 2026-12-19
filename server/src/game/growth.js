// Neubaugebiet: Wenn in der Stadt viel gearbeitet wird, wächst sie. Auf einer Wiese entsteht eine neue
// Stichstraße mit Baustellen, ein paar Spieltage später ziehen dort neue Betriebe ein.
import { districtAt, MAP_W, MAP_H } from './city.js';

export const BOOM_NEED = 60; // fertige Projekte in der ganzen Stadt bis zum ersten Neubaugebiet
export const BUILD_HOURS = [48, 72];
const MAX_AREAS = 6; // irgendwann ist die Insel voll
const PREFER = ['vorstadt', 'dorf', 'weiler', 'altstadt', 'stadt', 'gewerbe', 'technologiepark', 'industrie', 'seeufer', 'innenstadt', 'ausflug'];
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Wie viele fertige Projekte das nächste Neubaugebiet braucht (wird jedes Mal etwas mehr)
export const boomNeed = (W) => Math.round(BOOM_NEED * (1 + (W.nbgCount || 0) * 0.5));

// Sucht einen Platz für eine Stichstraße (5 bis 7 Felder) mit mindestens 3 Bauplätzen daneben
export function findSite(W, rnd, busyList) {
  const road = new Set((W.map.roads || []).map(([x, y]) => `${x},${y}`)), water = new Set((W.map.water || []).map(([x, y]) => `${x},${y}`));
  const w = W.map.w || MAP_W, h = W.map.h || MAP_H;
  const near = (x, y, r) => busyList.some(([bx, by, br]) => Math.max(Math.abs(bx - x), Math.abs(by - y)) < Math.max(r, br));
  const inside = (x, y) => x >= 1 && y >= 1 && x < w - 1 && y < h - 1;
  const open = (x, y) => inside(x, y) && !road.has(`${x},${y}`) && !water.has(`${x},${y}`);
  const found = [];
  for (const k of road) {
    const [rx, ry] = k.split(',').map(Number);
    for (const [dx, dy] of DIRS) {
      const d = districtAt(rx + dx, ry + dy), len = 5 + Math.floor(rnd() * 3), px = -dy, py = dx; // px/py: quer zur Straße
      const tiles = [];
      let ok = true;
      for (let i = 1; i <= len && ok; i++) {
        const x = rx + dx * i, y = ry + dy * i;
        // Straße und beide Seitenstreifen frei, alles im selben Stadtteil, kein Gebäude zu nah
        if (!open(x, y) || districtAt(x, y) !== d || near(x, y, 2)) ok = false;
        for (const s of [-1, 1, -2, 2]) if (ok && (!open(x + px * s, y + py * s) || districtAt(x + px * s, y + py * s) !== d)) ok = false;
        tiles.push([x, y]);
      }
      const ex = rx + dx * (len + 1), ey = ry + dy * (len + 1);
      if (!ok || !open(ex, ey) || road.has(`${ex},${ey}`)) continue;
      const lots = [];
      for (let i = 2; i <= len; i += 2) for (const s of [-1, 1]) {
        const x = rx + dx * i + px * s, y = ry + dy * i + py * s;
        if (!near(x, y, 2) && lots.every(([lx, ly]) => Math.max(Math.abs(lx - x), Math.abs(ly - y)) >= 2)) lots.push([x, y]);
      }
      if (lots.length >= 3) found.push({ d, road: tiles, lots: lots.slice(0, 5) });
    }
  }
  if (!found.length) return null;
  const rank = (s) => PREFER.indexOf(s.d) + rnd() * 4;
  return found.sort((a, b) => rank(a) - rank(b))[0];
}

// Einmal pro Simulationsschritt. H: { rnd, ri, busy, newBusiness, worldLog, districtName }
export function step(W, H) {
  if (W.nbg) {
    if (W.t < W.nbg.until) return;
    const N = W.nbg, made = [];
    for (const [x, y] of N.lots) { const cu = H.newBusiness(W, N.d, x, y); W.customers.push(cu); made.push(cu.name); }
    W.map.sites = (W.map.sites || []).filter(([x, y]) => !N.lots.some(([lx, ly]) => lx === x && ly === y));
    if (!W.map.sites.length) delete W.map.sites;
    W.nbg = null;
    H.worldLog(W, `🏘️ Das Neubaugebiet ${N.name} ist fertig. Neu eingezogen: ${made.join(', ')}. Die brauchen bestimmt bald IT.`, 'growth');
    return;
  }
  if ((W.boom || 0) < boomNeed(W) || (W.nbgCount || 0) >= MAX_AREAS) return;
  const site = findSite(W, H.rnd, H.busy(W));
  W.boom = 0; // auch ohne Platz von vorn zählen, sonst wird jeden Schritt gesucht
  if (!site) return;
  W.map.roads = [...W.map.roads, ...site.road];
  const clear = [...site.road, ...site.lots];
  if (W.map.trees) W.map.trees = W.map.trees.filter(([tx, ty]) => !clear.some(([x, y]) => Math.round(tx) === x && Math.round(ty) === y));
  W.map.sites = [...(W.map.sites || []), ...site.lots];
  W.nbgCount = (W.nbgCount || 0) + 1;
  const name = H.areaName(W, site.d);
  W.nbg = { d: site.d, lots: site.lots, until: W.t + H.ri(BUILD_HOURS[0], BUILD_HOURS[1]), name };
  H.worldLog(W, `🏗️ ${H.districtName(site.d)} wächst: Am Rand entsteht das Neubaugebiet ${name} mit ${site.lots.length} Bauplätzen. In ein paar Spieltagen ziehen dort neue Betriebe ein.`, 'growth');
}
