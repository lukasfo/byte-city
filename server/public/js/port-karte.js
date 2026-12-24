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

/* ---------- Grundriss: '~' Wasser, '#' Straße, '=' Brücke, '.' Bauland, ',' frei gehaltenes Land (Wahrzeichen, Kräne), 's' Strand,
   'p' Platz, 'g' Park, ' ' Umland. Alles in Feldern ab der Ecke der Hafenstadt. ---------- */
const G = Array.from({ length: PORT.h }, () => Array(PORT.w).fill('~'));
const fill = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (G[y]?.[x]) G[y][x] = c; };
// Gewachsener Stadtrand: so weit reicht das Umland von Norden und Osten herein, positiv = Umland
export const portRim = (x, y) => { const u = x - PORT.x0, v = y - PORT.y0; return Math.max(1.6 + 1.7 * Math.sin(u * .27 + 1.9) + 1.1 * Math.sin(u * .61) - v - 1.1 * Math.max(0, Math.min(5, 5.5 - u)), u - 45 - 1.8 * Math.sin(v * .24 + .4) - .9 * Math.sin(v * .57)); };
const wave = (t, a, b, c) => a * Math.sin(t * b + c) + a * .5 * Math.sin(t * b * 2.3 + c * 2);
const shape = (x, y) => { // Land der Stadt: Altstadt und Speicher im Norden, drei Landzungen nach Süden
  const west = 2.4 + wave(y, 1.3, .3, .6), south = 20 + wave(x, .9, .34, 2.2);
  if (y <= south && x >= west) return true;
  if (y > 18 && y < 32 && x >= 3.2 + wave(y, 1.1, .33, 3.4) - Math.max(0, y - 26) * .25 && x <= 8.2 + wave(y, 1, .42, 1) - Math.max(0, y - 24) * .28) return true;
  if (y > 18 && y < 34 && x >= 21.4 + wave(y, 1.5, .37, 2.6) && x <= 30) return true;
  return x >= 40 && y > 15;
};
fill(0, 0, 47, 35, '~'); G.forEach((row, y) => row.forEach((_, x) => { if (shape(x, y)) row[x] = portRim(x + PORT.x0, y + PORT.y0) > 0 ? ' ' : '.'; }));
// Kanäle: alle Felder nah an einem Linienzug
const canal = (way, w = .72) => { for (let y = 0; y < PORT.h; y++) for (let x = 0; x < PORT.w; x++) for (let i = 1; i < way.length; i++) {
  const [ax, ay] = way[i - 1], dx = way[i][0] - ax, dy = way[i][1] - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  if (Math.hypot(x - ax - dx * t, y - ay - dy * t) < w) G[y][x] = '~';
} };
export const RING = { x: 13, y: 11, r: 6 };
export const ringAt = (a) => { const r = RING.r + .7 * Math.sin(2 * a + .6) + .5 * Math.sin(3 * a); return [RING.x + Math.cos(a) * r * 1.12, RING.y + Math.sin(a) * r * .95]; }; // Mitte des Kanals um die Altstadt
canal(Array.from({ length: 33 }, (_, i) => ringAt(i / 32 * 2 * Math.PI)), .62);
canal([[7, 12], [4, 13], [0, 13]]); canal([[11, 16], [10, 18], [10, 23]]);
canal([[22, 22], [23, 18], [24, 13], [27, 9], [32, 7], [37, 8], [40, 11], [39, 15], [36, 18], [36, 23]]);
// Straßen: kurze Stücke, die sich versetzt treffen, statt langer Linien
const street = (...way) => { for (let i = 1; i < way.length; i++) { const [a, b] = way[i - 1], [c, d] = way[i]; for (let y = Math.min(b, d); y <= Math.max(b, d); y++) for (let x = Math.min(a, c); x <= Math.max(a, c); x++) G[y][x] = G[y][x] === '~' || G[y][x] === '=' ? '=' : '#'; } };
fill(12, 9, 14, 11, 'p');
street([12, 0], [12, 8]); street([11, 8], [15, 8], [15, 12], [11, 12], [11, 8]); // Marktplatz mit Straße ringsum
street([15, 10], [22, 10], [22, 12], [28, 12]); street([11, 11], [4, 11], [4, 7], [7, 7], [7, 3], [12, 3]);
street([13, 12], [13, 19], [6, 19], [6, 24], [5, 24], [5, 30]); street([13, 19], [19, 19], [19, 17], [28, 17]);
street([12, 4], [18, 4], [18, 6], [21, 6], [21, 10]); street([21, 6], [26, 6], [26, 4], [34, 4], [34, 3], [40, 3], [40, 5], [43, 5]);
street([28, 12], [28, 17]); street([28, 14], [33, 14], [33, 10], [28, 10], [28, 12]); street([33, 11], [36, 11], [36, 13]); street([33, 10], [33, 4]);
street([43, 5], [43, 14], [44, 14], [44, 24], [43, 24], [43, 33]); street([28, 17], [32, 17], [32, 18], [44, 18]);
street([28, 17], [28, 26], [27, 26], [27, 31]); street([28, 23], [24, 23], [24, 29]); street([24, 27], [27, 27]);
fill(16, 13, 17, 14, 'g'); fill(9, 5, 10, 6, 'g'); fill(37, 5, 38, 6, 'g'); fill(24, 20, 26, 21, 'g');
// Wahrzeichen und Kräne
export const LIGHT = { x: PORT.x0 + 5, y: PORT.y0 + 34 }, WHEEL = { x: PORT.x0 + 25.5, y: PORT.y0 + 32 };
fill(5, 31, 5, 34, ','); fill(24, 31, 27, 32, ','); fill(20, 33, 29, 33, 's'); fill(22, 34, 27, 34, 's'); fill(21, 32, 23, 32, 's'); fill(30, 33, 30, 34, '~');
fill(40, 21, 41, 34, ','); fill(30, 21, 30, 31, ',');
fill(40, 35, 42, 35, '~'); fill(40, 34, 40, 34, '~');
// Naturstrand: Ufer zum offenen Meer und an der Bucht, wo keine Straße läuft
{ const at = (x, y) => G[y]?.[x] ?? '~', shoreline = [];
  for (let y = 6; y < 33; y++) for (let x = 0; x < 24; x++) if (at(x, y) === '.' && (x < 5 || (x > 18 && y > 22)) && at(x - 1, y) === '~' && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => !'#='.includes(at(x + a, y + b)))) shoreline.push([x, y]);
  for (const [x, y] of shoreline) G[y][x] = 's'; }
export const CRANES = [[40, 23, 0], [40, 27, 1], [40, 31, 2], [30, 24, 3]].map(([x, y, k]) => ({ x: PORT.x0 + x, y: PORT.y0 + y, west: x === 40, k }));

export const portAt = (x, y) => { const c = G[y - PORT.y0]?.[x - PORT.x0]; return !c || c === ' ' ? null : c; };
export const isPortRoad = (x, y) => { const c = portAt(x, y); return c === '#' || c === '='; };
export const isPortWater = (x, y) => { const c = portAt(x, y); return c === '~' || c === '='; };
// Ecke eines Wasserfelds, in der zwei Ufer zusammenstoßen: [dx, dy] zeigt aufs Land. Dort läuft die Kaimauer schräg statt im Winkel
export function portCorner(x, y) {
  if (portAt(x, y) !== '~') return null; const land = (dx, dy) => '.,#pg'.includes(portAt(x + dx, y + dy) ?? '~'), w = land(-1, 0), e = land(1, 0), n = land(0, -1), s = land(0, 1);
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
