// Erzeugt eine neue Stadt: Straßen, Stadtteile, Kunden-Gebäude, freie Grundstücke für Firmen und Bäume.
// Die Karte ist bewusst locker bebaut, damit jedes Gebäude gut zu sehen und anzuklicken ist.
import { PORT_RECTS, PORT_DISTRICTS, portDistrict, portTiles, isPortRoad } from '../../public/js/port-karte.js';
import { DISTRICTS, NAME_PARTS, SURNAMES, PLACES, FIRST_NAMES, SERVICES, SCALE, tier } from './data.js';

export const MAP_W = 80;
export const MAP_H = 64;
const HALF = 20, OLD = 40; // die ersten vier Stadtteile liegen in 0..39, die Erweiterung (2026-12) außen herum
const OW = 64, EAST = 64; // bis 1.5.x war die Karte 64 breit, seit 1.5.9 kommt rechts ein Streifen mit Altstadt und Ausflugsgebiet dazu
const OLD_TOWN = 24; // Altstadt oben (y 0..23), darunter das Ausflugsgebiet

// Innen vier Viertel wie bisher: Kleinstadt, Gewerbegebiet, Dorf (Start), Industrie.
// Außen herum: rechts Innenstadt und Technologiepark, unten Weiler, Vorstadt und das Seeufer mit einem See.
export function districtAt(x, y) {
  const port = portDistrict(x, y); if (port) return port;
  if (x >= EAST) return y < OLD_TOWN ? 'altstadt' : 'ausflug';
  if (x >= OLD) return y < HALF ? 'innenstadt' : y < OLD ? 'technologiepark' : 'seeufer';
  if (y >= OLD) return x < HALF ? 'weiler' : 'vorstadt';
  if (x < HALF) return y < HALF ? 'stadt' : 'dorf';
  return y < HALF ? 'gewerbe' : 'industrie';
}
export const NEW_DISTRICTS = ['innenstadt', 'technologiepark', 'weiler', 'vorstadt', 'seeufer'];
// Bauplätze in der Hafenstadt: Land direkt an einer Straße
export const portLots = (d) => portTiles('.').filter(([x, y]) => portDistrict(x, y) === d && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => isPortRoad(x + dx, y + dy)));
export const EAST_DISTRICTS = ['altstadt', 'ausflug'];

export function districtRects() {
  return {
    stadt: { x0: 0, y0: 0, x1: HALF - 1, y1: HALF - 1 },
    gewerbe: { x0: HALF, y0: 0, x1: OLD - 1, y1: HALF - 1 },
    dorf: { x0: 0, y0: HALF, x1: HALF - 1, y1: OLD - 1 },
    industrie: { x0: HALF, y0: HALF, x1: OLD - 1, y1: OLD - 1 },
    innenstadt: { x0: OLD, y0: 0, x1: OW - 1, y1: HALF - 1 },
    technologiepark: { x0: OLD, y0: HALF, x1: OW - 1, y1: OLD - 1 },
    weiler: { x0: 0, y0: OLD, x1: HALF - 1, y1: MAP_H - 1 },
    vorstadt: { x0: HALF, y0: OLD, x1: OLD - 1, y1: MAP_H - 1 },
    seeufer: { x0: OLD, y0: OLD, x1: OW - 1, y1: MAP_H - 1 },
    altstadt: { x0: EAST, y0: 0, x1: MAP_W - 1, y1: OLD_TOWN - 1 },
    ausflug: { x0: EAST, y0: OLD_TOWN, x1: MAP_W - 1, y1: MAP_H - 1 },
    ...PORT_RECTS,
  };
}

// Straßen als Linien [x0, y0, x1, y1] (waagrecht oder senkrecht)
const ROAD_LINES = [
  // Landstraßen, die alle Stadtteile verbinden
  [HALF, 0, HALF, MAP_H - 1], [0, HALF, OW - 1, HALF],
  // Dorf: eine Dorfstraße mit zwei Abzweigen
  [0, 30, HALF - 1, 30], [8, HALF + 1, 8, MAP_H - 1], [14, 30, 14, 37],
  // Kleinstadt: kleines Raster
  [6, 0, 6, HALF - 1], [13, 0, 13, HALF - 1], [0, 7, HALF - 1, 7], [0, 14, HALF - 1, 14],
  // Gewerbegebiet: zwei Erschließungsstraßen
  [HALF + 1, 9, OW - 1, 9], [30, 0, 30, HALF - 1],
  // Industriegebiet: breite Abstände für große Hallen
  [29, HALF + 1, 29, OLD - 1], [HALF + 1, 31, OLD - 1, 31],
  // Erweiterung: Ringstraßen zu den neuen Stadtteilen
  [OLD, 0, OLD, MAP_H - 1], [0, OLD, OW - 1, OLD],
  // Innenstadt: enges Raster
  [46, 0, 46, HALF - 1], [52, 0, 52, HALF - 1], [58, 0, 58, HALF - 1], [OLD + 1, 4, OW - 1, 4], [OLD + 1, 14, OW - 1, 14],
  // Technologiepark: eine Allee mit Querstraße
  [OLD + 1, 29, OW - 1, 29], [51, HALF + 1, 51, OLD - 1],
  // Weiler: Feldweg (die Dorfstraße x=8 läuft weiter nach unten)
  [0, 52, HALF - 1, 52],
  // Vorstadt: Wohnstraßen
  [27, OLD + 1, 27, MAP_H - 1], [33, OLD + 1, 33, MAP_H - 1], [HALF + 1, 47, OLD - 1, 47], [HALF + 1, 55, OLD - 1, 55],
  // Seeufer: Uferstraßen im Süden und Osten des Sees
  [OLD + 1, 60, OW - 1, 60], [60, OLD + 1, 60, 59],
  // Erweiterung 1.5.9 rechts: Ringstraße, die Landstraße läuft weiter
  [EAST, 0, EAST, MAP_H - 1], [EAST + 1, HALF, MAP_W - 1, HALF],
  // Altstadt: verwinkelte Gassen
  [70, 0, 70, HALF - 1], [EAST + 1, 7, MAP_W - 1, 7], [75, 8, 75, HALF - 1], [EAST + 1, 13, 69, 13],
  // Ausflugsgebiet: Allee aus dem Technologiepark, Uferstraße vom See, dazwischen viel Platz für große Freizeitanlagen
  [EAST + 1, 29, MAP_W - 1, 29], [EAST + 1, 60, MAP_W - 1, 60], [71, 30, 71, 44], [EAST + 1, 45, MAP_W - 1, 45],
];

// Der See im Seeufer: Wasserkacheln (keine Gebäude, keine Bäume)
export function lakeTiles() {
  const out = [];
  for (let y = OLD + 1; y < MAP_H; y++) for (let x = OLD + 1; x < MAP_W; x++) {
    const dx = (x - 50) / 7.6, dy = (y - 50) / 6.4, wob = 0.08 * Math.sin(x * 1.7 + y * 0.9);
    if (dx * dx + dy * dy < 1 + wob) out.push([x, y]);
  }
  return out;
}

export function gridTiles() { // das Raster, wie es bis 2.0.13 gebaut wurde
  const set = new Set();
  for (const [x0, y0, x1, y1] of ROAD_LINES) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) set.add(`${x},${y}`);
  }
  return [...set].map((k) => k.split(',').map(Number));
}

/* Straßenplan: wenige Hauptstraßen vom Kern zu den Toren, dazwischen Nebenstraßen, die meist an einer anderen Straße enden, statt sie
   zu kreuzen. Blöcke verschieden groß, die Ecken der Karte bleiben frei. Bewusst ruhig: gerade Stücke, eine Kurve nur, wo sie Sinn hat.
   Wo eine Straße bis an den Kartenrand reicht, wächst die Stadt dahinter weiter: ARMS in map3d.js. */
const STREETS = [
  // Hauptstraßen: Kuhglockental - Innenstadt - Brezelheim, Flughafen - Hafen, Innenstadt - Moosbergen, Hinterholzen
  [[0, 20], [46, 20], [46, 14], [64, 14], [64, 7], [79, 7]], [[40, 0], [40, 63]],
  [[79, 60], [60, 60], [60, 40], [51, 40], [51, 29], [58, 29], [58, 14]], [[0, 52], [20, 52], [20, 40], [51, 40]], [[40, 60], [60, 60]],
  // Kleinstadt und Gewerbe
  [[6, 20], [6, 7], [20, 7], [20, 20]], [[13, 3], [13, 14], [20, 14]], [[20, 7], [20, 4]], [[20, 9], [46, 9]], [[30, 9], [30, 20]],
  // Innenstadt und Altstadt
  [[46, 14], [46, 4], [64, 4], [64, 7]], [[52, 4], [52, 20], [64, 20]], [[58, 4], [58, 14]], [[64, 14], [64, 29]], [[70, 7], [70, 13], [75, 13], [75, 20], [64, 20]],
  // Dorf und Industrie
  [[8, 20], [8, 40], [20, 40]], [[0, 30], [20, 30]], [[14, 30], [14, 36]], [[20, 20], [20, 40]], [[29, 20], [29, 40]], [[29, 31], [40, 31]],
  // Technologiepark und Ausflugsgebiet
  [[40, 29], [51, 29]], [[58, 29], [79, 29]], [[71, 38], [79, 38]], [[71, 29], [71, 45], [60, 45]],
  // Weiler und Vorstadt
  [[8, 40], [8, 58]], [[27, 40], [27, 55], [20, 55], [20, 52]], [[27, 47], [40, 47]], [[33, 47], [33, 63]], [[27, 55], [33, 55]],
];
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const key = (x, y) => y * MAP_W + x, onMap = (x, y) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;
// Günstigster Weg von from (Felder) bis goal(x, y). Bestehende Straßen werden gern genutzt, dicht daneben wird ungern gebaut
function route(road, taken, from, goal) {
  const best = new Map(), open = [], push = (c, x, y, d, p) => { const k = key(x, y) * 5 + d; if ((best.get(k)?.c ?? Infinity) <= c) return; best.set(k, { c, p }); let i = open.length; open.push([c, x, y, d]); while (i) { const q = (i - 1) >> 1; if (open[q][0] <= open[i][0]) break; [open[q], open[i]] = [open[i], open[q]]; i = q; } };
  const pop = () => { const top = open[0], last = open.pop(); if (open.length) { open[0] = last; for (let i = 0; ;) { let m = i; for (const q of [2 * i + 1, 2 * i + 2]) if (q < open.length && open[q][0] < open[m][0]) m = q; if (m === i) break; [open[m], open[i]] = [open[i], open[m]]; i = m; } } return top; };
  const cost = (x, y) => { if (road.has(key(x, y))) return .8; let n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (onMap(x + a, y + b) && road.has(key(x + a, y + b))) n++; return 1 + Math.max(0, n - 1) * .6; };
  for (const [x, y] of from) if (onMap(x, y) && !taken.has(key(x, y))) push(cost(x, y), x, y, 4, null);
  while (open.length) {
    const [c, x, y, d] = pop(), k = key(x, y) * 5 + d; if (best.get(k).c < c) continue;
    if (goal(x, y)) { const out = []; for (let q = k; q != null; q = best.get(q).p) { const t = Math.floor(q / 5); out.push([t % MAP_W, Math.floor(t / MAP_W)]); } return out; }
    SIDES.forEach(([a, b], e) => { const u = x + a, v = y + b; if (onMap(u, v) && !taken.has(key(u, v))) push(c + cost(u, v) + (d !== 4 && d !== e ? 4 : 0), u, v, e, k); });
  }
  return null;
}
// places: was schon steht, [{ x, y, r }]: Straßen gehen drum herum, und jeder bekommt eine Zufahrt. extra: Straßen, die bleiben
// (Neubaugebiete). Gibt null zurück, wenn jemand keine Straße bekäme.
export function growTown(places = [], extra = []) {
  const road = new Set(extra.map(([x, y]) => key(x, y))), taken = new Set(lakeTiles().map(([x, y]) => key(x, y)));
  for (const p of places) for (let y = p.y - p.r; y <= p.y + p.r; y++) for (let x = p.x - p.r; x <= p.x + p.r; x++) if (onMap(x, y)) taken.add(key(x, y));
  const lay = (way) => { for (const [x, y] of way) road.add(key(x, y)); };
  const free = ([x, y]) => { for (let r = 0; r < 5; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (onMap(x + a, y + b) && !taken.has(key(x + a, y + b))) return [x + a, y + b]; return [x, y]; };
  for (const way of STREETS) { const P = way.map(free); for (let i = 1; i < P.length; i++) { const w = route(road, taken, [P[i - 1]], (x, y) => x === P[i][0] && y === P[i][1]); if (w) lay(w); } }
  // Alles, was nicht am Netz hängt, bekommt den kürzesten Anschluss
  const [gx, gy] = STREETS[0][0], main = new Set(), spread = (k) => { const todo = [k]; main.add(k); while (todo.length) { const q = todo.pop(), x = q % MAP_W, y = Math.floor(q / MAP_W); for (const [a, b] of SIDES) { const n = key(x + a, y + b); if (onMap(x + a, y + b) && road.has(n) && !main.has(n)) { main.add(n); todo.push(n); } } } };
  spread(key(gx, gy)); const join = (from) => { const w = route(road, taken, from, (x, y) => main.has(key(x, y))); if (!w) return false; lay(w); for (const [x, y] of w) if (!main.has(key(x, y))) spread(key(x, y)); return true; };
  for (const k of [...road]) if (!main.has(k) && !join([[k % MAP_W, Math.floor(k / MAP_W)]])) return null;
  for (const p of places) {
    const doors = []; for (let i = -p.r; i <= p.r; i++) doors.push([p.x + i, p.y - p.r - 1], [p.x + i, p.y + p.r + 1], [p.x - p.r - 1, p.y + i], [p.x + p.r + 1, p.y + i]);
    if (!doors.some(([x, y]) => onMap(x, y) && main.has(key(x, y))) && !join(doors)) return null;
  }
  return [...road].map((k) => [k % MAP_W, Math.floor(k / MAP_W)]);
}
let town = null;
export const roadTiles = () => (town ||= growTown()).map((p) => [...p]);

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CUSTOMERS = { dorf: 7, stadt: 8, gewerbe: 6, industrie: 6, weiler: 6, vorstadt: 8, technologiepark: 6, seeufer: 6, innenstadt: 9, altstadt: 8, ausflug: 6, grachten: 8, moewenkai: 6, speicher: 7, container: 6 };
const PLOTS = { dorf: 8, stadt: 6, gewerbe: 3, industrie: 3, weiler: 5, vorstadt: 4, technologiepark: 3, seeufer: 2, innenstadt: 3, altstadt: 3, ausflug: 2, grachten: 3, moewenkai: 2, speicher: 3, container: 2 };
const SPACING = { dorf: 3, stadt: 2, gewerbe: 3, industrie: 3, weiler: 3, vorstadt: 2, technologiepark: 3, seeufer: 3, innenstadt: 2, altstadt: 2, ausflug: 3, grachten: 2, moewenkai: 2, speicher: 2, container: 3 }; // Mindestabstand zwischen Gebäuden in Kacheln
const TREES = { dorf: 0.22, stadt: 0.06, gewerbe: 0.07, industrie: 0.05, weiler: 0.24, vorstadt: 0.08, technologiepark: 0.12, seeufer: 0.14, innenstadt: 0.04, altstadt: 0.05, ausflug: 0.2 };
// Arbeitsplätze beim Kunden, grob aus der Größe (nur als Eindruck sichtbar)
export const seatsFor = (scale, r) => Math.max(3, Math.round(6 * Math.pow(2.6, scale - 1) * (0.8 + r * 0.4)));
const SIZE = { dorf: 1, stadt: 1, gewerbe: 2, industrie: 3, weiler: 1, vorstadt: 1, technologiepark: 2, seeufer: 2, innenstadt: 2, altstadt: 1, ausflug: 2, grachten: 1, moewenkai: 1, speicher: 2, container: 3 };

// Abwechslungsreiche Kundennamen: Nachnamen, Ortsbezüge, Vornamen, Kürzel und fertige Namen. Keine doppelten Namen
// und kein Nachname zweimal in einer Welt (solange die Liste reicht).
export function customerName(d, rnd, names, surnames, kind) {
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const sur = () => { const free = SURNAMES.filter((x) => !surnames.has(x)); const n = pick(free.length ? free : SURNAMES); surnames.add(n); return n; };
  const gen = (x) => (/[sxzß]$/.test(x) ? `${x}'` : `${x}s`);
  const abbr = () => Array.from({ length: 2 + Math.floor(rnd() * 2) }, () => 'ABDEFGHKLMNPRSTW'[Math.floor(rnd() * 16)]).join('');
  let part, name;
  for (let i = 0; i < 40; i++) {
    const pool = kind ? NAME_PARTS[d].filter((x) => x[2] === kind && !x[3]) : NAME_PARTS[d];
    part = pick(pool.length ? pool : NAME_PARTS[d]);
    const [b, m] = part, key = `#${m === 'N' ? 'N' : b}`;
    if (i < 25 && m !== 'N' && names.has(key)) continue; // gleiche Branche möglichst nicht doppelt
    if (m === 'N') { const free = b.filter((x) => !names.has(x)); if (!free.length) continue; name = pick(free); }
    else if (m === 'O') name = `${b} ${pick(PLACES)}`;
    else if (m === 'V') name = `${gen(pick(FIRST_NAMES))} ${b}`;
    else if (m === 'K') name = `${abbr()} ${b}`;
    else if (m === 'PP') { const a = sur(), c = sur(); name = `${a} & ${c} ${b}`; }
    else name = null;
    if (m === 'P') { const n = pick(SURNAMES.filter((x) => !surnames.has(x)).concat(surnames.size >= SURNAMES.length ? SURNAMES : [])); name = `${b} ${n}`; if (!names.has(name)) surnames.add(n); }
    if (name && !names.has(name)) break;
  }
  names.add(name); if (part[1] !== 'N') names.add(`#${part[0]}`);
  return { part, name };
}

// only: nur diese Stadtteile erzeugen (Erweiterung bestehender Welten); keep: schon belegte Felder, Namen und Startnummer
export function generateCity(seed, only, keep) {
  const rnd = mulberry32(seed);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  const roads = roadTiles(), water = lakeTiles();
  const roadSet = new Set(roads.map(([x, y]) => `${x},${y}`)), waterSet = new Set(water.map(([x, y]) => `${x},${y}`));
  const isRoad = (x, y) => roadSet.has(`${x},${y}`) || waterSet.has(`${x},${y}`);

  // Bauplätze: keine Straße, aber direkt an einer Straße, nicht am Kartenrand
  const cand = Object.fromEntries(Object.keys(DISTRICTS).map((d) => [d, []]));
  for (let y = 1; y < MAP_H - 1; y++) for (let x = 1; x < MAP_W - 1; x++) {
    if (isRoad(x, y)) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => roadSet.has(`${x + dx},${y + dy}`))) cand[districtAt(x, y)].push([x, y]);
  }
  for (const d of PORT_DISTRICTS) cand[d] = portLots(d);
  const used = keep ? [...keep.used] : [];
  const free = (x, y, sp) => used.every(([ux, uy]) => Math.max(Math.abs(ux - x), Math.abs(uy - y)) >= sp);
  const take = (list, n, sp) => {
    const out = [];
    for (const [x, y] of list) { if (out.length >= n) break; if (free(x, y, sp)) { used.push([x, y]); out.push([x, y]); } }
    return out;
  };

  const customers = [];
  const plots = [];
  const names = keep ? keep.names : new Set(), surnames = keep ? keep.surnames : new Set();
  let id = keep ? keep.nextId : 1;
  for (const d of Object.keys(DISTRICTS)) {
    if (!CUSTOMERS[d] || (only && !only.includes(d))) continue; // die Dörfer im Umland kommen extra dazu (fiber.js)
    const list = shuffle(cand[d]);
    // Grundstücke für Firmen brauchen Platz für große Gebäude
    for (const [x, y] of take(list, PLOTS[d], Math.max(3, SPACING[d]))) plots.push({ x, y, d });
    for (const [x, y] of take(list, CUSTOMERS[d], SPACING[d])) {
      const { part, name } = customerName(d, rnd, names, surnames);
      const pool = shuffle([...(part[3] || DISTRICTS[d].services)]);
      // Jeder Kunde hat mindestens eine Leistung, die man mit der Freischaltstufe des Stadtteils anbieten kann
      const easy = pool.filter((s) => tier(SERVICES[s].lvl) <= tier(DISTRICTS[d].lvl));
      const services = [...new Set([easy[0] || pool[0], ...pool.slice(0, 2 + Math.floor(rnd() * 2))])];
      const scale = pick(SCALE[d]);
      customers.push({ id: id++, name, d, x, y, kind: part[2], services, size: SIZE[d], scale, seats: seatsFor(scale, rnd()) });
    }
  }

  const trees = [];
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    if (isRoad(x, y) || !free(x, y, 2)) continue;
    if (only && !only.includes(districtAt(x, y))) continue;
    const v = rnd();
    if (v < TREES[districtAt(x, y)]) trees.push([x, y, Math.floor(v * 1000) % 100]);
  }
  return { customers, plots, trees, roads, water };
}

// Wie weit ein Kunde über seine Kachel hinausreicht: Konzerne und Stadion 3×3, Tierpark und Freizeitpark 5×5
export const footR = (p) => (p.kind === 'zoo' || p.kind === 'park' ? 2 : p.kind === 'corp' || p.kind === 'stadium' ? 1 : 0);
// Alle Kacheln, die ein Kunde oder Grundstück belegt, plus pad Felder Rand
export const footTiles = (p, pad = 0) => { const r = footR(p) ? footR(p) + pad : 0, out = []; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) out.push([p.x + dx, p.y + dy]); return out; };

// Freie Kacheln für große Bauten (z. B. Konzerne): Mitte und alle acht Nachbarn frei (keine Straße, kein See,
// kein Kunde, kein Grundstück), und die Mitte liegt höchstens zwei Kacheln von einer Straße entfernt.
export function freeAreas(map, taken, r = 1) {
  const road = new Set((map.roads || []).map(([x, y]) => `${x},${y}`)), water = new Set((map.water || []).map(([x, y]) => `${x},${y}`));
  const busy = new Set(taken.map(([x, y]) => `${x},${y}`)), w = map.w || MAP_W, h = map.h || MAP_H, out = [];
  const blocked = (x, y) => road.has(`${x},${y}`) || water.has(`${x},${y}`) || busy.has(`${x},${y}`);
  for (let y = r + 1; y < h - r - 1; y++) for (let x = r + 1; x < w - r - 1; x++) {
    let ok = true;
    for (let dy = -r; dy <= r && ok; dy++) for (let dx = -r; dx <= r && ok; dx++) if (blocked(x + dx, y + dy) || (r > 1 && districtAt(x + dx, y + dy) !== districtAt(x, y))) ok = false;
    if (!ok) continue;
    const near = [[r + 1, 0], [-r - 1, 0], [0, r + 1], [0, -r - 1]].some(([dx, dy]) => road.has(`${x + dx},${y + dy}`));
    if (near) out.push({ x, y, d: districtAt(x, y) });
  }
  return out;
}
