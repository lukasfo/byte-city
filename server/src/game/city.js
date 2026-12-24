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

/* Aufgelockert: '-' nimmt ein Straßenstück weg, '+' baut eins dazu. Lange Linien brechen ab und gehen versetzt weiter, am Stadtrand
   enden Straßen verschieden früh. Reihenfolge zählt, jeder Schritt wird nur gemacht, wenn dabei nichts abgeschnitten wird. */
const LOOSE = [
  // Verbindungen, die versetzt zu den alten Linien liegen
  ['+', 10, 8, 10, 13], ['+', 16, 15, 16, 19], ['+', 17, 1, 17, 6], ['+', 25, 10, 25, 19], ['+', 35, 10, 35, 19], ['+', 25, 3, 25, 8], ['+', 21, 3, 25, 3], ['+', 36, 4, 39, 4], ['+', 36, 5, 36, 8],
  ['+', 43, 5, 43, 8], ['+', 49, 15, 49, 19], ['+', 55, 10, 55, 13], ['+', 49, 5, 49, 8], ['+', 61, 5, 61, 8], ['+', 67, 21, 67, 28], ['+', 67, 8, 67, 12], ['+', 72, 14, 72, 19], ['+', 71, 14, 71, 14],
  ['+', 4, 21, 4, 29], ['+', 11, 31, 11, 35], ['+', 9, 35, 10, 35], ['+', 17, 31, 17, 39], ['+', 24, 21, 24, 30], ['+', 35, 32, 35, 39], ['+', 24, 32, 24, 36], ['+', 25, 36, 28, 36],
  ['+', 45, 21, 45, 28], ['+', 57, 30, 57, 39], ['+', 46, 30, 46, 34], ['+', 47, 34, 50, 34], ['+', 58, 24, 63, 24], ['+', 58, 25, 58, 28],
  ['+', 12, 41, 12, 46], ['+', 9, 46, 11, 46], ['+', 4, 45, 4, 51], ['+', 5, 45, 7, 45], ['+', 14, 53, 14, 57], ['+', 15, 57, 19, 57], ['+', 30, 48, 30, 54], ['+', 36, 41, 36, 46], ['+', 23, 48, 23, 54],
  ['+', 68, 46, 68, 52], ['+', 69, 52, 74, 52], ['+', 74, 53, 74, 59], ['+', 75, 30, 75, 36], ['+', 72, 36, 74, 36], ['+', 65, 38, 70, 38],
  // lange Linien unterbrechen
  ['-', 6, 8, 6, 13], ['-', 13, 15, 13, 19], ['-', 14, 7, 16, 7], ['-', 30, 10, 30, 19], ['-', 20, 10, 20, 13], ['-', 26, 9, 29, 9], ['-', 40, 10, 40, 13], ['-', 41, 14, 45, 14], ['-', 52, 5, 52, 8], ['-', 46, 15, 46, 19],
  ['-', 50, 20, 51, 20], ['-', 58, 10, 58, 13], ['-', 62, 9, 63, 9], ['-', 64, 8, 64, 12], ['-', 70, 14, 70, 19], ['-', 73, 20, 74, 20], ['-', 9, 30, 10, 30], ['-', 8, 21, 8, 29], ['-', 20, 21, 20, 29], ['-', 25, 31, 28, 31],
  ['-', 40, 32, 40, 38], ['-', 51, 21, 51, 28], ['-', 46, 29, 50, 29], ['-', 58, 40, 63, 40], ['-', 64, 30, 64, 37], ['-', 14, 40, 16, 40], ['-', 20, 41, 20, 46], ['-', 28, 40, 32, 40], ['-', 27, 48, 27, 54], ['-', 31, 47, 32, 47], ['-', 34, 55, 39, 55],
  ['-', 9, 52, 11, 52], ['-', 64, 46, 64, 59], ['-', 65, 45, 67, 45], ['-', 65, 29, 66, 29],
  // Stadtrand: Enden verschieden weit zurücknehmen
  ['-', 6, 0, 6, 4], ['-', 13, 0, 13, 2], ['-', 20, 0, 20, 2], ['-', 30, 0, 30, 5], ['-', 40, 0, 40, 1], ['-', 46, 0, 46, 3], ['-', 52, 0, 52, 1], ['-', 58, 0, 58, 3], ['-', 64, 0, 64, 2], ['-', 70, 0, 70, 3],
  ['-', 0, 7, 4, 7], ['-', 0, 14, 2, 14], ['-', 0, 30, 3, 30], ['-', 0, 40, 5, 40], ['-', 8, 58, 8, 63], ['-', 20, 60, 20, 63], ['-', 27, 59, 27, 63], ['-', 33, 58, 33, 63], ['-', 64, 61, 64, 63],
  ['-', 76, 20, 79, 20], ['-', 77, 29, 79, 29], ['-', 76, 45, 79, 45],
];
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function parts(set) { // in wie viele Teile zerfällt das Straßennetz
  const seen = new Set(); let n = 0;
  for (const k of set) { if (seen.has(k)) continue; n++; seen.add(k); const todo = [k]; while (todo.length) { const [x, y] = todo.pop().split(',').map(Number); for (const [dx, dy] of SIDES) { const q = `${x + dx},${y + dy}`; if (set.has(q) && !seen.has(q)) { seen.add(q); todo.push(q); } } } }
  return n;
}
// places: was schon steht, [{ x, y, r }]. Niemand verliert seine letzte Straße, und gebaut wird nur auf freien Feldern
export function loosen(roads, places = []) {
  let set = new Set(roads.map(String)); const taken = new Set([...lakeTiles().map(String), ...places.flatMap((p) => { const out = []; for (let y = -p.r; y <= p.r; y++) for (let x = -p.r; x <= p.r; x++) out.push(`${p.x + x},${p.y + y}`); return out; })]);
  const near = (S, p) => { for (let i = -p.r; i <= p.r; i++) for (const d of [-p.r - 1, p.r + 1]) if (S.has(`${p.x + i},${p.y + d}`) || S.has(`${p.x + d},${p.y + i}`)) return true; return false; };
  const served = places.filter((p) => near(set, p)); let n = parts(set);
  for (const [op, x0, y0, x1, y1] of LOOSE) {
    const next = new Set(set); let ok = true;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = `${x},${y}`; if (op === '-') next.delete(k); else if (taken.has(k)) ok = false; else next.add(k); }
    if (!ok) continue; const m = parts(next); if (m > n || !served.every((p) => near(next, p))) continue;
    set = next; n = m;
  }
  return [...set].map((k) => k.split(',').map(Number));
}
let town = null;
export const roadTiles = () => (town ||= loosen(gridTiles())).map((p) => [...p]);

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
