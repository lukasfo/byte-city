/*
 * Byte City – Planet: Regionen, Gelände und Sichtbarkeit. Reine Mathematik ohne three.js, damit Tests sie ohne Browser
 * prüfen können. Gezeichnet wird in planet.js, gebogen in kugel.js, der Überblick steht in docs/PLANET.md.
 * Richtungen sind Einheitsvektoren [x, y, z] vom Mittelpunkt aus, y zeigt zum Nordpol. Eine Einheit = ein Kartenfeld.
 */
export const R = 400; // Radius in Kartenfeldern
export const LAND = .16; // Geländewert, auf den Regionen eingeebnet werden
export const MAX_H = 20; // kein Berg ist höher

// Alle Regionen des Planeten. Eine neue Region: Status auf „offen“ setzen und eine Karte dazu liefern.
// „frei“ hält den Platz frei: Das Gelände ist dort schon eben und trocken, gebaut ist nichts.
export const REGIONS = [
  { id: 'byte-city', name: 'Byte City', lat: 40, lon: 10, w: 80, h: 64, status: 'offen' },
  { id: 'frei-1', name: 'Freie Fläche 1', lat: 12, lon: 42, w: 80, h: 64, status: 'frei' },
  { id: 'frei-2', name: 'Freie Fläche 2', lat: 8, lon: -30, w: 80, h: 64, status: 'frei' },
  { id: 'frei-3', name: 'Freie Fläche 3', lat: 38, lon: -88, w: 80, h: 64, status: 'frei' },
  { id: 'frei-4', name: 'Freie Fläche 4', lat: -28, lon: 118, w: 80, h: 64, status: 'frei' },
  { id: 'frei-5', name: 'Freie Fläche 5', lat: -34, lon: -140, w: 80, h: 64, status: 'frei' },
];

const RAD = Math.PI / 180;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const mix = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
export const dirOf = (lat, lon) => { const c = Math.cos(lat * RAD); return [c * Math.sin(lon * RAD), Math.sin(lat * RAD), c * Math.cos(lon * RAD)]; };
export const latLon = (d) => ({ lat: Math.asin(clamp(d[1], -1, 1)) / RAD, lon: Math.atan2(d[0], d[2]) / RAD });
export const wrapLon = (l) => ((l + 540) % 360 + 360) % 360 - 180;
// Osten und Norden an einem Punkt der Kugel
export function axes(lat, lon) {
  const a = lat * RAD, o = lon * RAD;
  return { up: dirOf(lat, lon), east: [Math.cos(o), 0, -Math.sin(o)], north: [-Math.sin(a) * Math.sin(o), Math.cos(a), -Math.sin(a) * Math.cos(o)] };
}

/* ---------- Gelände ---------- */
const cell = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z);
  const row = (j, k) => mix(cell(X, j, k), cell(X + 1, j, k), u);
  return mix(mix(row(Y, Z), row(Y + 1, Z), v), mix(row(Y, Z + 1), row(Y + 1, Z + 1), v), w) * 2 - 1;
}
function fbm(d, f, n) { let s = 0, a = .55; for (let i = 0; i < n; i++) { s += a * noise(d[0] * f + 7.3 * i, d[1] * f - 3.1 * i, d[2] * f + 1.7 * i); f *= 2.1; a *= .5; } return s; }

const spots = REGIONS.map((r) => ({ d: dirOf(r.lat, r.lon), rad: Math.hypot(r.w, r.h) / 2 }));
// Geländewert: unter 0 Meer, darüber Land. Rund um jede Region wird er auf LAND gezogen, dort ist es eben.
export function terrain(d) {
  let t = fbm(d, 2.1, 6) * 1.25 - .04;
  for (const s of spots) {
    const c = dot(d, s.d); if (c < .8) continue;
    const dist = Math.acos(Math.min(1, c)) * R, k = 1 - smooth(s.rad * 1.5, s.rad * 2.4, dist);
    t = mix(t, LAND, k);
  }
  return t;
}
// 1 mitten in einer Region, 0 weit weg: dort bleibt die Wiese ruhig, ohne Wald
export function nearRegion(d) {
  let k = 0;
  for (const s of spots) { const c = dot(d, s.d); if (c > .8) k = Math.max(k, 1 - smooth(s.rad * 1.3, s.rad * 1.7, Math.acos(Math.min(1, c)) * R)); }
  return k;
}
export const elevation = (t) => (t <= 0 ? 0 : Math.min(MAX_H - 5, .5 * Math.min(1, t / .04) + Math.max(0, t - LAND) ** 1.5 * 34));
// Felsen: Grate und Rinnen im Bergland, etwa -1 bis 1, im Flachland 0. t ist der Geländewert an dieser Stelle.
export function crag(d, t) {
  if (t < .32) return 0;
  const ridge = (f, o) => 1 - 2.6 * Math.abs(noise(d[0] * f + o, d[1] * f - o, d[2] * f + o));
  return smooth(.32, .5, t) * (ridge(19, 5.3) * .55 + ridge(48, 3.7) * .25 + ridge(110, 8.1) * .13 + ridge(260, 1.9) * .07);
}
export const CRAG = 4.5; // so viele Felder ragen die Grate höchstens heraus
export const GROUND = R + elevation(LAND); // Höhe des Bodens in jeder Region

/* ---------- Region auf der Kugel: Kartenfeld (x, y) nach Richtung ---------- */
export function placer(r) {
  const { up, east, north } = axes(r.lat, r.lon);
  return (x, y) => {
    const u = (x - r.w / 2) / R, v = -(y - r.h / 2) / R, a = Math.hypot(u, v), s = a < 1e-9 ? 1 : Math.sin(a) / a, c = Math.cos(a);
    return [0, 1, 2].map((i) => up[i] * c + (east[i] * u + north[i] * v) * s);
  };
}

/* ---------- Kacheln: Würfel, auf die Kugel gewölbt, jede Seite ein Baum aus Vierteln ---------- */
const FACES = [ // Mitte, u, v mit u × v = Mitte, so zeigen alle Dreiecke nach außen
  [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
];
export const MAX_LEVEL = 6;
export function faceDir(f, u, v) { // u, v von 0 bis 1
  const [c, a, b] = FACES[f], s = Math.tan((u - .5) * Math.PI / 2), t = Math.tan((v - .5) * Math.PI / 2);
  return norm([0, 1, 2].map((i) => c[i] + a[i] * s + b[i] * t));
}
export function makeTile(f, level, x, y) {
  const n = 2 ** level, at = (i, j) => faceDir(f, (x + i) / n, (y + j) / n), mid = at(.5, .5);
  const ang = Math.max(...[[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => Math.acos(clamp(dot(mid, at(i, j)), -1, 1))));
  return { f, level, x, y, mid, ang, size: R * Math.PI / 2 / n, kids: null };
}
export const kidsOf = (t) => t.kids || (t.kids = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => makeTile(t.f, t.level + 1, t.x * 2 + i, t.y * 2 + j)));

// Liegt ein Fleck (Richtung, Winkelradius) hinter dem Horizont? axis zeigt vom Mittelpunkt zur Kamera. Die Karte hat
// keinen Fluchtpunkt, darum sieht man immer genau die zugewandte Hälfte. h ist die größte Höhe auf dem Fleck.
export function behindHorizon(axis, dir, ang, h = MAX_H) {
  return Math.acos(clamp(dot(axis, dir), -1, 1)) - ang > Math.PI / 2 + Math.acos(R / (R + h));
}
// Kacheln für diese Kamera auswählen: so fein, dass keine größer als size ist (dense: schon feiner unterteilt, darf größer sein). inView prüft das Blickfeld, ready ob eine
// Kachel fertig gebaut ist. Fehlen Unterkacheln, bleibt so lange die gröbere stehen, und die fehlenden kommen auf die Bauliste.
// used sind alle Kacheln, die dafür im Speicher bleiben müssen.
export function selectTiles(roots, axis, inView, ready, size) {
  const draw = [], want = [], used = [];
  const seen = (t) => !behindHorizon(axis, t.mid, t.ang) && inView(t);
  const visit = (t) => {
    used.push(t);
    if (t.level < MAX_LEVEL && t.size > size * (t.dense || 1)) {
      const kids = kidsOf(t).filter(seen), miss = kids.filter((k) => !ready(k));
      if (!miss.length) { kids.forEach(visit); return; }
      want.push(...miss); used.push(...kids);
    }
    if (ready(t)) draw.push(t); else want.push(t);
  };
  roots.filter(seen).forEach(visit);
  want.sort((a, b) => a.level - b.level);
  return { draw, want, used };
}

/* ---------- Karte auf der Kugel ----------
   Das Spiel rechnet weiter flach in Kartenfeldern. Erst beim Zeichnen wird gebogen: Der Abstand zur Kartenmitte wird zum
   Winkel auf der Kugel. Eine „Richtung in der Welt“ hat y nach oben über der Kartenmitte, x nach Osten, z nach Süden. */
export const LIFT = .25; // die Stadt liegt etwas über dem Gelände, der See ist eingelassen
export const BALL = GROUND + LIFT; // Abstand der Straßen vom Mittelpunkt
export function dirAt(u, v) { // u, v: Felder ab Kartenmitte
  const a = Math.hypot(u, v) / BALL, s = a < 1e-9 ? 1 / BALL : Math.sin(a) / a / BALL;
  return [u * s, Math.cos(a), v * s];
}
export function mapAt(d) {
  const l = Math.hypot(d[0], d[2]), a = Math.atan2(l, d[1]), s = l < 1e-12 ? 1 : a / l;
  return [d[0] * s * BALL, d[2] * s * BALL];
}
const { up: CU, east: CE, north: CN } = axes(REGIONS[0].lat, REGIONS[0].lon);
export const toPlanet = (d) => [0, 1, 2].map((i) => CU[i] * d[1] + CE[i] * d[0] - CN[i] * d[2]);
export const toWorld = (d) => [dot(d, CE), dot(d, CU), -dot(d, CN)];

/* ---------- Sonne ----------
   Richtung zur Sonne in der Welt für eine Uhrzeit in Byte City. Sie läuft um die Achse des Planeten, dort ist es also auch
   auf der Kugel Tag oder Nacht wie auf der Spieluhr. lean: Grad, um die sie im Sommer höher und im Winter tiefer steht. */
const RISE = 6, SET = 19.2;
export function sunAt(hour, lean = 0) {
  const len = SET - RISE, h = ((hour - RISE) % 24 + 24) % 24, a = h < len ? h / len * 180 - 90 : 90 + (h - len) / (24 - len) * 180;
  return toWorld(dirOf(lean, REGIONS[0].lon - a));
}
