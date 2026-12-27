/*
 * Byte City – Planet: Regionen, Gelände und Sichtbarkeit. Reine Mathematik ohne three.js, damit Tests sie ohne Browser
 * prüfen können. Gezeichnet wird in planet.js, gebogen in kugel.js, der Überblick steht in docs/PLANET.md.
 * Richtungen sind Einheitsvektoren [x, y, z] vom Mittelpunkt aus, y zeigt zum Nordpol. Eine Einheit = ein Kartenfeld.
 */
import { PORT, inPort, portRim, countryDist } from './port-karte.js';
import { laneDist } from './dorf-karte.js';
import { umlandDist } from './umland-karte.js';
import { spaceOut } from './raumfahrt-karte.js';

export const R = 400; // Radius in Kartenfeldern
export const LAND = .16; // Geländewert, auf den Regionen eingeebnet werden
export const MAX_H = 20; // kein Berg ist höher

// Alle Regionen des Planeten. Eine neue Region: Status auf „offen“ setzen und eine Karte dazu liefern.
// „frei“ hält den Platz für später frei: Das Gelände ist dort eben und trocken, Spieler sehen nur Landschaft.
export const REGIONS = [
  { id: 'byte-city', name: 'Funkelfurt', lat: 40, lon: 10, w: 80, h: 64, status: 'offen' },
  { id: 'aehrenfeld', name: 'Ährenfeld', lat: 12, lon: 42, w: 80, h: 64, status: 'bau' },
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

const spots = REGIONS.map((r) => ({ d: dirOf(r.lat, r.lon), rad: Math.hypot(r.w, r.h) / 2, open: r.status === 'offen' }));
// Geländewert: unter 0 Meer, darüber Land. Rund um jede Region wird er auf LAND gezogen, dort ist es eben.
// wild: ohne die Straßen im Umland. So hängen die Plätze der Dörfer nicht davon ab, welche Straßen es gibt.
export function terrain(d, wild) {
  let t = fbm(d, 2.1, 6) * 1.25 - .04;
  for (const s of spots) {
    const c = dot(d, s.d); if (c < .8) continue;
    const dist = Math.acos(Math.min(1, c)) * R, k = 1 - smooth(s.rad * 1.5, s.rad * 2.4, dist);
    t = mix(t, LAND, k);
  }
  return Math.abs(d[1]) > OPEN ? polar(d, t) : shore(d, t, wild);
}
/* Eisinseln: An beiden Polen liegt offenes Meer und mittendrin eine Insel mit zerklüfteter Küste, Gletschern und Bergen. */
const OPEN = .86; // ab hier (Sinus der Breite) weicht das Land dem Polarmeer
// Felder bis zur Küste der Eisinsel, innen positiv. Weit weg von den Polen null.
export function iceland(d) {
  const y = Math.abs(d[1]); if (y < OPEN) return null; const s = d[1] > 0 ? 0 : 5.5, n = (f) => noise(d[0] * f + s, d[1] * f - s, d[2] * f + s);
  return 58 + n(7) * 34 + n(19) * 13 + n(52) * 5 - Math.acos(Math.min(1, y)) * R;
}
function polar(d, t) {
  const sea = mix(t, -.24, smooth(OPEN, .925, Math.abs(d[1]))), c = iceland(d); if (c < -30) return sea;
  if (c <= 0) return Math.max(sea, c * .008);
  const ridge = 1 - 2 * Math.abs(noise(d[0] * 16 + 2.7, d[1] * 16, d[2] * 16 - 4.1) + noise(d[0] * 47, d[1] * 47 + 3.3, d[2] * 47) * .3) + noise(d[0] * 90, d[1] * 90, d[2] * 90) * .22;
  return Math.min(.05, c * .045) + Math.min(.13, c * .008) + smooth(9, 38, c) * Math.max(0, ridge - .15) * .6;
}
// Geländewert unter einem Kartenfeld
export const terrainAt = (x, y) => terrain(toPlanet(dirAt(x - (REGIONS[0].w - 1) / 2, y - (REGIONS[0].h - 1) / 2)));
/* Salzhafen: Nördlich und östlich der Hafenstadt liegt Land, nach Süden und Westen das offene Meer. Dort und entlang der
   Landstraße ist das Gelände vorgegeben und läuft nach außen in das natürliche aus. */
const portNear = (x, y) => 1 - smooth(10, 35, Math.hypot(Math.max(PORT.x0 - x, x - PORT.x0 - PORT.w, 0), Math.max(PORT.y0 - y, y - PORT.y0 - PORT.h - 32, 0)));
function field(d) { if (dot(d, CU) < .84) return null; const [u, v] = mapAt(toWorld(d)); return [u + (REGIONS[0].w - 1) / 2, v + (REGIONS[0].h - 1) / 2]; }
function shore(d, t, wild) {
  const q = field(d); if (!q) return t; const [x, y] = q, k = portNear(x, y);
  if (k > 0) {
    const far = smooth(0, 6, Math.max(PORT.x0 - x, x - PORT.x0 - PORT.w)), f = portRim(x, y) + 1.6 + far * (Math.sin(x * .33 + 1) * 1.6 + Math.sin(y * .27 + x * .11) * 1.8);
    t = mix(t, clamp(f * .025, -.3, LAND), k);
  }
  const s = spaceOut(x, y); if (s < 7) t = mix(t, clamp(t, .06, LAND), 1 - smooth(1, 7, s)); // Space-Z liegt auf einer Landzunge in der Bucht
  const l = Math.min(laneDist(x, y), wild ? Infinity : umlandDist(x, y, 14)); if (l < 14) t = mix(t, clamp(t, .06, LAND), 1 - smooth(6, 14, l));
  if (x > 18 && x < 64 && y > 58 && y < 108) { const c = (1 - smooth(5, 14, countryDist(x, y))) * (1 - smooth(100, 104, y)); if (c > 0) t = mix(t, clamp(t, .06, LAND), c); }
  return t;
}
// Rund um die Hafenstadt liegt das Meer knapp unter der Kaimauer. Gibt [Stärke, Höhe über dem Gelände] zurück.
export function portLift(d, t) {
  const q = field(d), k = q ? portNear(q[0], q[1]) : 0; if (!k) return null;
  return [k, mix(-.16, -.03, clamp(t / .04, 0, 1)) + BALL - R - elevation(t)];
}
// 1 mitten in einer offenen Region, 0 weit weg: dort bleibt die Wiese ruhig, ohne Wald
export function nearRegion(d) {
  const q = field(d), l = q ? laneDist(q[0], q[1], 24) : Infinity; let k = 1 - smooth(11, 23, l);
  for (const s of spots) { if (!s.open) continue; const c = dot(d, s.d); if (c > .8) k = Math.max(k, 1 - smooth(s.rad * 1.3, s.rad * 1.7, Math.acos(Math.min(1, c)) * R)); }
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
export const kidsOf = (t) => t.kids || (t.kids = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => Object.assign(makeTile(t.f, t.level + 1, t.x * 2 + i, t.y * 2 + j), { up: t })));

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
   Richtung zur Sonne in der Welt für eine Uhrzeit in Funkelfurt. Sie läuft um die Achse des Planeten, dort ist es also auch
   auf der Kugel Tag oder Nacht wie auf der Spieluhr. lean: Grad, um die sie im Sommer höher und im Winter tiefer steht. */
const RISE = 6, SET = 19.2;
export function sunAt(hour, lean = 0) {
  const len = SET - RISE, h = ((hour - RISE) % 24 + 24) % 24, a = h < len ? h / len * 180 - 90 : 90 + (h - len) / (24 - len) * 180;
  return toWorld(dirOf(lean, REGIONS[0].lon - a));
}
// Der Mond braucht MONTH Spieltage um den Planeten und bleibt dabei jeden Tag etwas weiter hinter der Sonne zurück.
// Seine Bahn ist leicht gekippt, darum zieht er meistens knapp an der Sonne vorbei. Tag 0 ist zunehmender Halbmond.
export const MONTH = 28;
export function moonAt(hour, day) {
  const a = (day / MONTH + .25) % 1 * 2 * Math.PI;
  return sunAt(hour - a / (2 * Math.PI) * 24, 14 * Math.sin(a + .9));
}

// FOV: Weitwinkel des Himmels. Was 90 Grad neben der Blickrichtung steht, liegt FOV Kugelradien neben der Mitte des Planeten.
export const FOV = 1.75;
// Platz am Himmel für die Richtung s im Blick (x rechts, y oben, z zur Kamera), in Kugelradien ab der Mitte des Planeten.
// Dieselbe Abbildung wie skyDir() bei den Sternen: Sonne und Mond stehen fest zwischen ihnen und ziehen beim Drehen mit aus dem Bild.
// Dritter Wert 0: steht hinter der Kamera
export function skyPlace(s) {
  const k = FOV / Math.max(1e-3, 1 - s[2]);
  return [s[0] * k, s[1] * k, s[2] < .97 ? 1 : 0];
}

/* ---------- Dörfer ----------
   Gleichmäßig über den Planeten verteilte Plätze. Ein Dorf steht dort, wo das Land rundherum eben ist und weder eine Region noch
   Hafen oder Landstraße liegen. Rund um die beiden Städte kommen ein paar feste Plätze dazu. */
// Namen in der Reihenfolge, in der die Dörfer entstehen: Natur, Tiere, Essen und Wetter statt nur Technik
const NAMES = `Kuhglockental Hinterholzen Apfelruh Gänsewied Moosbergen Brezelheim Fuchsenried Lindwurmsau Honigfelden Igelsbrunn
  Nebelmoor Dreikäsehoch Himbeerhain Wackelstein Siebenschläfer Käuzchenried Pusteblum Quellenruh Bärlauchingen Rübenau
  Storchennest Heuwinkel Klapperbach Mondscheid Tannenzwick Schneckenlohe Zwiebelsried Birnenbronn Kaulquappel Eichelhausen
  Wolkenstieg Dachsbau Grillental Hummelsheim Kleinkleckern Großkleckern Erlenflüster Hasensprung Kirschweiler Morgentau
  Schlummerfeld Ziegenrück Wurzelbach Federsee Holunderhof Murmelshausen Knusperode Silberdistel Traumbergen Lerchengrund
  Pilzfelden Ottersbrück Rabenzahn Windbeutel Haselmaus Gurkental Funkenmühl Mückensturm Schafsnase Sonnenstich
  Kieselbronn Bibernach Donnerberg Zaunkönig Blaubeerheim Stiefelknecht Mooshütte Regenpfeif Kräuterhang Löffelstetten
  Wiesengicht Drachenruh Kürbisried Amselfang Pfefferminz Stolperstein Ährenkranz Forellengrund Zipfelmütz Uhlenbusch
  Rumpelbach Lavendeln Schmetterlingen Tröpfelbrunn Marderloch Goldammer Hirschkuh Bohnenstroh Eulenspiel Nussknack
  Flüsterwald Kranichsruh Sauerkirch Wetterhahn Kohlrabing Rosenkohl Spatzenhausen Hufeisen Pantoffeln Winterschlaf
  Grashüpfing Butterberg Seerosen Knorrenstamm Pflaumenmus Rotkehlchen Tatzelwurm Strohhut Dinkelsbach Wichtelgrund
  Ameisenberg Glühwurm Schilfrohr Hagebutten Plätscherau Bockshorn Maulwurfing Krötenstein Weidenkätz Ofenrohr
  Wildgansried Schlittenau Buchfinken Mühlsteg Frostbeul Erdbeerfeld Kaminruh Rehwinkel Zimtstern Hoppelbach
  Sternschnupp Bienenstich Trauerweid Ginsterheide Kuhfladen Mirabell Distelfink Sandmann Wachtelsberg Nachtigall
  Teichhuhn Pfeifenkopf Kastanienau Lichterloh Grünschnabel Haferbrei Spinnrad Eisvogelbach Farnkraut Mostviertel
  Schwalbennest Kletterbach Beerenfang Wanderschuh Unkenruf Rapsblüte Tauwetter Sauerampfer Lämmerhof Steinpilz`.split(/\s+/);
const HOME = [[-26, 22], [-30, 62], [6, 90], [74, 88], [106, 72], [112, 12], [92, 116], [98, 146], [22, -34], [66, -36], [106, -26], [-24, -22], [6, 112], [130, 44], [-58, 40]];
export const VILLAGE_R = 6.2;
const spread = 2600, cellOf = (d) => d.map((v) => Math.floor((v + 1) * 16)), grid = new Map();
let all = null;
export function villages() {
  if (all) return all; all = [];
  const c = REGIONS[0], put = (d) => {
    const [x, y] = mapAt(toWorld(d)).map((v, i) => v + ([c.w, c.h][i] - 1) / 2), near = dot(d, CU) > .84;
    if (Math.abs(d[1]) > .84 || dot(d, CU) < -.93 || all.some((v) => dot(v.d, d) > Math.cos(19 / R))) return;
    if (near && (Math.max(-x, -y, x - c.w, y - c.h) < 15 || inPort(x, y, 8) || spaceOut(x, y) < 10 || (y > 55 && y < 112 && countryDist(x, y) < 8))) return;
    if (spots.some((s, i) => i && dot(s.d, d) > Math.cos((s.rad + 9) / R))) return;
    const e = norm([d[2], 0, -d[0]]), n = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]];
    for (let i = 0; i < 9; i++) { const a = i / 8 * 6.283, s = i ? 7 / R : 0, t = terrain(norm([0, 1, 2].map((k) => d[k] + (e[k] * Math.cos(a) + n[k] * Math.sin(a)) * s)), true); if (t < .05 || t > .175) return; }
    const i = all.length, v = { d, name: (i < NAMES.length ? '' : 'Neu-') + NAMES[i % NAMES.length] }; all.push(v);
    const [p, q] = [-1, 1].map((k) => cellOf(d.map((o) => o + k * .02)));
    for (let x1 = p[0]; x1 <= q[0]; x1++) for (let y1 = p[1]; y1 <= q[1]; y1++) for (let z1 = p[2]; z1 <= q[2]; z1++) { const k = x1 * 1024 + y1 * 32 + z1; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(d); }
  };
  for (const [x, y] of HOME) put(norm(toPlanet(dirAt(x - (c.w - 1) / 2, y - (c.h - 1) / 2))));
  for (let i = 0; i < spread; i++) { const y = 1 - 2 * (i + .5) / spread, a = i * 2.39996 + cell(i, 3, 5) * .02, l = Math.sqrt(1 - y * y); put(norm([Math.cos(a) * l + (cell(i, 1, 1) - .5) * .05, y + (cell(i, 2, 2) - .5) * .05, Math.sin(a) * l + (cell(i, 4, 4) - .5) * .05])); }
  return all;
}
// Großbaustelle (baustelle.js): So weit rund um die Mitte einer Region mit Status 'bau' wächst kein Wald
export const SITE_R = 18;
const sites = REGIONS.filter((r) => r.status === 'bau').map((r) => dirOf(r.lat, r.lon));
export const atSite = (d) => sites.some((s) => dot(s, d) > Math.cos(SITE_R / R));
// Steht hier ein Dorf? Dort wachsen keine Bäume des Waldes
export function atVillage(d) { villages(); const [x, y, z] = cellOf(d); return !!grid.get(x * 1024 + y * 32 + z)?.some((v) => dot(v, d) > Math.cos(VILLAGE_R / R)); }
