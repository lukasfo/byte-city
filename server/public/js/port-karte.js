/*
 * Byte City – Salzhafen, die Hafenstadt am Meer südlich von Funkelfurt. Reine Daten und Rechnung ohne three.js: Der Server setzt
 * danach Kunden und Grundstücke, die Karte zeichnet danach. Felder zählen im selben Raster weiter wie in Funkelfurt, die
 * Hafenstadt liegt also einfach weiter unten (y ab 104). Dazwischen verläuft die Landstraße.
 */
export const PORT = { name: 'Salzhafen', x0: 28, y0: 104, w: 48, h: 36 };
export const PORT_RECTS = { // Stadtteile, zusammen lückenlos
  grachten: { x0: 28, y0: 104, x1: 55, y1: 122 },
  speicher: { x0: 56, y0: 104, x1: 75, y1: 119 },
  moewenkai: { x0: 28, y0: 123, x1: 55, y1: 139 },
  container: { x0: 56, y0: 120, x1: 75, y1: 139 },
};
export const PORT_DISTRICTS = Object.keys(PORT_RECTS);
export const inPort = (x, y, m = 0) => x >= PORT.x0 - m && y >= PORT.y0 - m && x < PORT.x0 + PORT.w + m && y < PORT.y0 + PORT.h + m;
export const portOut = (x, y) => Math.max(PORT.x0 - x, x - PORT.x0 - PORT.w, PORT.y0 - y, y - PORT.y0 - PORT.h); // Felder außerhalb
export function portDistrict(x, y) {
  if (!inPort(x, y)) return null;
  return x < 56 ? (y < 123 ? 'grachten' : 'moewenkai') : y < 120 ? 'speicher' : 'container';
}

/* ---------- Grundriss: '~' Wasser, '#' Straße, '=' Brücke, '.' Bauland, ',' frei gehaltenes Land (Wahrzeichen, Kräne), 's' Strand ---------- */
const G = Array.from({ length: PORT.h }, () => Array(PORT.w).fill('~'));
const fill = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (G[y]?.[x]) G[y][x] = c; };
const street = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) G[y][x] = G[y][x] === '~' || G[y][x] === '=' ? '=' : '#'; };
fill(2, 0, 47, 20, '.'); fill(3, 19, 7, 31, '.'); fill(22, 19, 30, 33, '.'); fill(40, 16, 47, 35, '.');
// Grachten: ein Ring um die Altstadt, nach Westen zum Meer und nach Süden in den Fischerhafen offen
export const RING = { x: 12, y: 10, r: 6 };
for (let y = 0; y < PORT.h; y++) for (let x = 0; x < PORT.w; x++) {
  const a = Math.abs(x - RING.x), b = Math.abs(y - RING.y);
  if (Math.round(Math.max(a, b, (a + b) * .72)) === RING.r) G[y][x] = '~';
}
fill(2, 10, 6, 10, '~'); fill(9, 15, 9, 20, '~');
// Fleete der Speicherstadt
fill(24, 6, 24, 20, '~'); fill(24, 6, 40, 6, '~'); fill(24, 13, 40, 13, '~'); fill(40, 6, 40, 13, '~'); fill(36, 13, 36, 21, '~'); fill(21, 20, 24, 20, '~');
street(12, 0, 12, 20); street(4, 2, 21, 2); street(4, 2, 4, 20); street(21, 2, 21, 18); street(12, 10, 45, 10); street(4, 18, 44, 18);
street(5, 20, 5, 30); G[19][4] = '#'; G[20][4] = '#';
street(21, 3, 44, 3); street(44, 3, 44, 34); street(32, 3, 32, 18);
street(28, 18, 28, 31); street(24, 25, 28, 25); street(24, 25, 24, 30);
// Wahrzeichen und Kräne
export const LIGHT = { x: PORT.x0 + 5, y: PORT.y0 + 33 }, WHEEL = { x: PORT.x0 + 25.5, y: PORT.y0 + 32 };
fill(5, 31, 5, 33, ','); fill(4, 33, 6, 34, ','); fill(24, 31, 27, 32, ','); fill(22, 33, 30, 34, 's'); fill(22, 32, 23, 32, 's');
fill(40, 21, 41, 34, ','); fill(30, 21, 30, 31, ',');
export const CRANES = [[40, 23, 0], [40, 27, 1], [40, 31, 2], [30, 24, 3]].map(([x, y, k]) => ({ x: PORT.x0 + x, y: PORT.y0 + y, west: x === 40, k }));

export const portAt = (x, y) => G[y - PORT.y0]?.[x - PORT.x0] ?? null;
export const isPortRoad = (x, y) => { const c = portAt(x, y); return c === '#' || c === '='; };
export const isPortWater = (x, y) => { const c = portAt(x, y); return c === '~' || c === '='; };
// Ecke eines Wasserfelds, in der zwei Ufer zusammenstoßen: [dx, dy] zeigt aufs Land. Dort läuft die Kaimauer schräg statt im Winkel
export function portCorner(x, y) {
  if (portAt(x, y) !== '~') return null; const land = (dx, dy) => '.,#'.includes(portAt(x + dx, y + dy) ?? '~'), w = land(-1, 0), e = land(1, 0), n = land(0, -1), s = land(0, 1);
  return (w !== e) && (n !== s) ? [e ? 1 : -1, s ? 1 : -1] : null;
}
export const portTiles = (chars) => { const out = []; G.forEach((row, y) => row.forEach((c, x) => { if (chars.includes(c)) out.push([x + PORT.x0, y + PORT.y0]); })); return out; };
export const portText = () => G.map((r) => r.join('')).join('\n');

/* ---------- Landstraße von Funkelfurt zum Hafen: weiche Kurve durch Stützpunkte ---------- */
const KNOTS = [[40, 61], [40, 64], [41.5, 69], [48, 74.5], [48.5, 81], [40, 85.5], [33, 90], [33, 96], [39, 100], [40, 104], [40, 107]];
export const GATES = [[40, 63], [40, 104]]; // letzte Straßenkachel auf jeder Seite
export const COUNTRY = (() => {
  const out = [];
  for (let i = 1; i < KNOTS.length - 2; i++) for (let k = 0; k < 14; k++) {
    const [a, b, c, d] = [KNOTS[i - 1], KNOTS[i], KNOTS[i + 1], KNOTS[i + 2]], t = k / 14;
    out.push([0, 1].map((j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
  }
  return out.filter(([, y]) => y > 63.5 && y < 103.5);
})();
export const STOPS = [{ name: 'Kuckucksried', y0: 74.6, y1: 82.6, at: 48.4 }, { name: 'Krümelbach', y0: 89.4, y1: 97.2, at: 33 }]; // Dörfer an der Landstraße
const LEGS = COUNTRY.slice(1).map(([bx, by], i) => { const [ax, ay] = COUNTRY[i], ux = bx - ax, uy = by - ay; return [ax, ay, ux, uy, ux * ux + uy * uy]; });
export function countryDist(x, y) { // Abstand zur Landstraße in Feldern
  let d = Infinity;
  for (const [ax, ay, ux, uy, l] of LEGS) {
    const t = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / l)), p = x - ax - ux * t, q = y - ay - uy * t;
    d = Math.min(d, p * p + q * q);
  }
  return Math.sqrt(d);
}
