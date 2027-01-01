/*
 * Byte City – Stadtkarte als Low-Poly-Diorama mit three.js. Schnittstelle für app.js:
 *   BCMap.init(canvas, onPick), BCMap.update(view), BCMap.fit(), BCMap.focus(x, y, zoom, offX, offY),
 *   BCMap.quality, BCMap.setQuality('hoch'|'niedrig'), BCMap.stats()
 * Unbewegtes (Boden, Straßen, Füllbebauung) ist ein großes Netz, Kunden und Firmen ein zweites, das bei
 * Änderungen neu gebaut wird. Der Schatten wird nur nach einem Umbau neu berechnet.
 * Hier ist alles flach in Kartenfeldern gerechnet. Auf die Kugel gebogen wird erst beim Zeichnen (kugel.js), das Land
 * rund um die Stadt kommt aus planet.js. Weit herausgezoomt sieht man den ganzen Planeten.
 */
import * as THREE from 'three';
import { mid, bend, hidden, setAxis, setShadow, ballInView, bendUniform, tone, haze, HAZE } from './kugel.js';
import { HAUS } from './bauweise.js';
import { LU, LIGHT, setLight, lightPoints, windowsOf, lightView } from './planet-licht.js';
import { BALL, dirAt, mapAt, smooth, elevation, terrain, toPlanet } from './planet-gelaende.js';
import { createPlanet } from './planet.js';
import { PORT, GATES, COUNTRY, countryDist, inPort, portTiles } from './port-karte.js';
import { VILLAGES, LINKS, laneDist, landWay } from './dorf-karte.js';
import { createHamlets } from './dorf-bau.js';
import { umlandDist } from './umland-karte.js';
import { createUmland } from './umland.js';
import { createSpace } from './raumfahrt.js';
import { createSite, SITE, inSite } from './baustelle.js';
import { SPACE, JOINT, DRIVE, spaceOut } from './raumfahrt-karte.js';
import { createTravel } from './planet-reise.js';
import { createPort } from './port.js';
import { createCorps } from './konzern-bau.js';
import { createVillages } from './doerfer.js';

let cv = null;
let LOW = (() => { try { return localStorage.getItem('bc.gfx') === 'niedrig'; } catch (e) { return false; } })();

/* ---------- Zufall und Farben ---------- */
const hxy = (x, y, k = 0) => { let h = (x * 374761393 + y * 668265263 + k * 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const hashStr = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };
const pick = (list, r) => list[Math.floor(r * list.length) % list.length];
const tmp = new THREE.Color();
const shade = (hex, f) => { tmp.set(hex); const hsl = {}; tmp.getHSL(hsl); tmp.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l * f))); return '#' + tmp.getHexString(); };

const P = {
  grass: '#8dcf55', grass2: '#94d35b', grassDark: '#6fb446', soil: '#9a6440', soil2: '#7a4b2f',
  road: '#585b63', walk: '#eadfc8', curb: '#d2c5aa', line: '#fff8e6',
  water: '#4fb3e8', waterDeep: '#3b97d6', sand: '#e9d7a6',
  walls: ['#fbefd9', '#f7dfb8', '#fde7cf', '#f9d7bf', '#e9f0d8', '#fbe8a8', '#f3d3bd', '#e3eef4'],
  roofs: ['#d9583f', '#b8432f', '#4f74a8', '#e0874a', '#c9663c', '#3f8a6a', '#7d5aa6'],
  brick: ['#e08a5c', '#d0704f', '#f0aa6e', '#f2c27e', '#c66a4c'],
  shop: ['#f6bd4e', '#7fd0cf', '#f29572', '#a8d06d', '#f7e3bf', '#f4a3b8'],
  awn: [['#e8473f', '#fff'], ['#2f6fd6', '#fff'], ['#2b9a43', '#fff'], ['#f2a531', '#fff'], ['#7a4fd1', '#fff']],
  doors: ['#7a5236', '#6b4a33', '#3f5a6b', '#3f8a6a', '#8e3331', '#4d5f7a'],
  glass: '#3f86a8', glass2: '#78c2dc', win: '#3d6788', frame: '#ffffff',
  tower: ['#f6e6cc', '#dcebf0', '#f2d7b0', '#fbefdc', '#cfe6dc', '#f0c9a0'],
  leaf: ['#7cc24a', '#69b444', '#97cf52', '#5aa63f', '#b0d45a', '#e0b84a'], pine: ['#3f9450', '#348648', '#4fa257'], trunk: '#8a5a38',
  car: ['#e8473f', '#2f6fd6', '#f2c14e', '#f4f4f4', '#3aa365', '#353b45', '#ff8a3d', '#8e9aa6'],
  skin: ['#f1c8a5', '#d9a77f', '#a8714e', '#7a4f32'], shirt: ['#e8473f', '#2f6fd6', '#f2a531', '#3aa365', '#7a4fd1', '#f4f4f4', '#353b45'],
};

/* ---------- Spielzeit: Tageszeit und Jahreszeit ----------
   Die Spielzeit kommt mit jedem Update (t in Spielstunden, 1 Spieltag = 24, 1 Monat = 1 Spielwoche = 168).
   Dazwischen läuft die Uhr hier weiter, damit das Licht weich wechselt. */
const SEC_PER_HOUR = { normal: 3600, taeglich: 86400 / 168, schnell: 60, test: 10 };
let clock = null, clockFix = null;
function gameTime() {
  if (!clock) return 8;
  return clock.t + (performance.now() - clock.at) / 1000 / (SEC_PER_HOUR[clock.speed] || 3600);
}
const hourNow = () => (clockFix && clockFix.hour != null ? clockFix.hour : ((gameTime() % 24) + 24) % 24);
const monthNow = () => (clockFix && clockFix.month != null ? clockFix.month : Math.floor(gameTime() / 168) % 12);
// Tag im Monat (0 bis 6, ein Monat ist eine Spielwoche)
const dayNow = () => (clockFix && clockFix.day != null ? clockFix.day : Math.floor(gameTime() / 24) % 7);
// Jahreszeit mit Stärke: im Hochwinter liegt mehr Schnee als im Dezember, der Oktober ist am buntesten
const SEASON_OF = [['winter', 1], ['winter', .75], ['spring', .6], ['spring', 1], ['spring', .7], ['summer', 1], ['summer', 1], ['summer', 1], ['autumn', .5], ['autumn', 1], ['autumn', .8], ['winter', .7]];
let SEASON = 'summer', SEASON_K = 1;
const seasonCache = new Map();
const isGreen = (hsl) => hsl.h > .15 && hsl.h < .45 && hsl.s > .25 && hsl.l > .18 && hsl.l < .8;
function seasonCol(col, mode, rnd = null) {
  if (SEASON === 'summer' || !mode) return col;
  const q = rnd == null ? -1 : Math.floor(rnd * 40), key = mode + col + q; let out = seasonCache.get(key); if (out) return out;
  tmp.set(col); const hsl = {}; tmp.getHSL(hsl); const k = SEASON_K, h = q >= 0 ? (q + .5) / 40 : hashStr(col) % 100 / 100, c2 = new THREE.Color();
  out = col;
  if (mode === 'leaf' && (isGreen(hsl) || (hsl.h > .1 && hsl.h <= .15 && hsl.s > .4))) {
    if (SEASON === 'autumn') out = h < .25 * (2 - k) ? col : pick(['#e0a03a', '#d9702e', '#c9452f', '#e8c14a', '#b8562a', '#f0b23e'], h * 7 % 1);
    else if (SEASON === 'winter' || SEASON === 'bare') out = h < .3 ? '#4f7f52' : pick(['#9c8a74', '#8b7b68', '#a39484'], h * 5 % 1);
    else if (SEASON === 'spring') out = h < .3 * k ? pick(['#f7c6d9', '#fbe9ef', '#f4b0c8'], h * 5 % 1) : '#' + c2.set(col).lerp(new THREE.Color('#9fdc5c'), .35).getHexString();
    if (out !== col && SEASON !== 'spring') out = '#' + c2.set(col).lerp(new THREE.Color(out), Math.min(1, .35 + .65 * k)).getHexString();
  } else if (mode === 'pine' && (SEASON === 'winter' || SEASON === 'bare')) out = shade(col, .88);
  else if (mode === 'ground' && SEASON === 'winter' && !isGreen(hsl) && hsl.h < .17 && hsl.s > .2) out = '#' + c2.set(col).lerp(new THREE.Color('#e8eef2'), .5 * k).getHexString(); // Felder und Erde: angezuckert
  else if (mode === 'flat' && SEASON === 'winter' && hsl.h > .48 && hsl.h < .58 && hsl.s > .5 && hsl.l > .5) out = '#' + c2.set(col).lerp(new THREE.Color(h < .5 ? '#dbe9f0' : '#cfe2ec'), .5 + .4 * k).getHexString(); // Teiche und Becken: zugefroren
  else if ((mode === 'ground' || mode === 'flat') && isGreen(hsl)) {
    // Gras: im Winter verschneit (leicht fleckig), im Herbst etwas gelblicher, im Frühling frischer
    if (SEASON === 'winter') out = '#' + c2.set(col).lerp(new THREE.Color(h < .5 ? '#eef3f7' : '#e4ecf1'), .55 + .38 * k).getHexString();
    else if (SEASON === 'bare') out = '#' + c2.set(col).lerp(new THREE.Color('#a4a98a'), .68).getHexString();
    else if (SEASON === 'autumn') out = '#' + c2.set(col).lerp(new THREE.Color('#b4bd55'), .35 * k).getHexString();
    else if (SEASON === 'spring') out = '#' + c2.set(col).lerp(new THREE.Color('#97da5a'), .25 * k).getHexString();
  }
  seasonCache.set(key, out); return out;
}
// Winter: Nur der Januar ist ganz verschneit. Im Dezember fällt erst ab der Wochenmitte Schnee, im Februar taut er
// zur Wochenmitte weg. Dazwischen „kahl“: graues Wintergras, kahle Bäume, kein Schnee.
const DEC_SNOW = [0, 0, 0, .45, .6, .75, .8], FEB_SNOW = [.85, .7, .55, 0, 0, 0, 0];
function setSeason(m, d = 0) {
  m = ((m % 12) + 12) % 12;
  let [s, k] = SEASON_OF[m];
  if (m === 11 || m === 1) { k = (m === 11 ? DEC_SNOW : FEB_SNOW)[d] || 0; if (!k) { s = 'bare'; k = 1; } }
  if (s === SEASON && k === SEASON_K) return false; SEASON = s; SEASON_K = k; seasonCache.clear(); return true; }

/* ---------- Netz-Baukasten: Dreiecke mit Farbe sammeln, am Ende ein Netz ---------- */
// Im Spiel dreht sich die Kamera nie (nur der Infoscreen kreist, dort bleibt alles drin): Flächen, die von der Kamera weg und zugleich zur Sonne zeigen, sieht man nie und
// sie werfen auch keinen Schatten (der Schatten nutzt die sonnenabgewandten Flächen). Die lassen wir weg.
const VIEW = [1, 1.02, 1], SUNV = [-30, 60, 42];
// GLOW: Leuchtwert der nächsten Flächen (0 = leuchtet nie, sonst geht das Licht an, sobald die Nacht diesen Wert erreicht)
// PAINT: was gerade gezeichnet wird ('leaf' Laub, 'pine' Nadelbaum), damit die Jahreszeit die Farbe anpassen kann
// NOSNOW: fester Leuchtwert für Tiere. Er leuchtet nie, der Shader lässt dort aber den Schnee weg
let GLOW = 0, PAINT = '';
const NOSNOW = 254 / 255;
function noSnow(fn) { const g = GLOW; GLOW = NOSNOW; fn(); GLOW = g; }
// Farbe als drei Bytes, jede nur einmal umgerechnet
const byteCols = new Map();
function bytesOf(col) {
  let b = byteCols.get(col); if (b) return b;
  tmp.set(col); b = [tmp.r, tmp.g, tmp.b].map((v) => Math.round(Math.min(1, v) * 255)); if (typeof col === 'string') byteCols.set(col, b); return b;
}
// Sammelt Dreiecke in Zahlenfeldern, die bei Bedarf wachsen. n: Zahl der Ecken
class Mesher {
  constructor(cull, ground) { this.n = 0; this.P = new Float32Array(900); this.C = new Uint8Array(900); this.G = new Float32Array(300); this.cull = !!cull; this.ground = !!ground; }
  get p() { return this.P.subarray(0, this.n * 3); }
  get c() { return this.C.subarray(0, this.n * 3); }
  get g() { return this.G.subarray(0, this.n); }
  add(a, b, c, r, g, l, glow) {
    if (this.n + 3 > this.G.length) for (const k of ['P', 'C', 'G']) { const o = this[k]; this[k] = new o.constructor(o.length * 2); this[k].set(o); }
    const { P, C, G, n } = this, i = n * 3;
    P[i] = a[0]; P[i + 1] = a[1]; P[i + 2] = a[2]; P[i + 3] = b[0]; P[i + 4] = b[1]; P[i + 5] = b[2]; P[i + 6] = c[0]; P[i + 7] = c[1]; P[i + 8] = c[2];
    C[i] = C[i + 3] = C[i + 6] = r; C[i + 1] = C[i + 4] = C[i + 7] = g; C[i + 2] = C[i + 5] = C[i + 8] = l;
    G[n] = G[n + 1] = G[n + 2] = glow; this.n = n + 3;
  }
  tri(a, b, c, col) {
    // Beim Bau eines Kundenhauses: Dachflächen (für die Schüssel) und Fensterscheiben (für den Serverraum) merken, Laub zählt nicht
    if (this.rec && !PAINT && GLOW !== NOSNOW) { this.rec.push(a, b, c); if (GLOW >= .04 && GLOW < .998) this.win.push(a, b, c); }
    if (this.cull && !TV) { // Infoscreen: Kamera kreist, da braucht es alle Seiten
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * VIEW[0] + ny * VIEW[1] + nz * VIEW[2] <= 0 && nx * SUNV[0] + ny * SUNV[1] + nz * SUNV[2] >= 0) return;
    }
    // Flache Flächen knapp über dem Boden (Rasen auf Grundstücken, Teiche, Becken) liegen unter der Schneegrenze des Shaders: die färbt die Jahreszeit hier
    const flat = !PAINT && GLOW !== NOSNOW && !this.ground && SEASON !== 'summer' && a[1] === b[1] && a[1] === c[1] && a[1] < .06;
    const k = bytesOf(seasonCol(col, PAINT || (this.ground ? 'ground' : flat ? 'flat' : ''))); this.add(a, b, c, k[0], k[1], k[2], GLOW);
  }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  mesh(mat) { return geoMesh(this.p.slice(), this.c.slice(), mat, this.g); }
  // In Kacheln (size × size Felder) aufteilen: was außerhalb des Bildes liegt, zeichnet die GPU nicht. In jeder Kachel stehen
  // große Dreiecke vorn und kleine hinten, damit setDetail() die kleinen aus der Ferne weglassen kann.
  chunks(mat, size = 12) {
    const n0 = this.n, parts = new Map(), L = 2.2;
    // Lange Dreiecke teilen, sonst schneiden sie durch die Krümmung der Kugel. Die Teile kommen hinten an die Felder.
    const split = (v, r, g, l, w) => {
      const d = [0, 1, 2].map((i) => { const j = (i + 1) % 3; return Math.hypot(v[i][0] - v[j][0], v[i][2] - v[j][2]); }), i = d.indexOf(Math.max(...d));
      if (d[i] <= L) { this.add(v[0], v[1], v[2], r, g, l, w); return; }
      const x = v[i], y = v[(i + 1) % 3], z = v[(i + 2) % 3], m = x.map((k, n) => (k + y[n]) / 2); split([x, m, z], r, g, l, w); split([m, y, z], r, g, l, w);
    };
    const e2 = (P, i, j) => (P[i] - P[j]) ** 2 + (P[i + 1] - P[j + 1]) ** 2 + (P[i + 2] - P[j + 2]) ** 2;
    // Erst zählen: slot sagt für jedes Dreieck, in welche Kachel und Größe es gehört (-1: wurde geteilt)
    const list = []; let slot = new Int32Array(n0 / 3 + 1024);
    for (let q = 0; q * 3 < this.n; q++) {
      const P = this.P, t = q * 9, e = q * 3 < n0 ? Math.max(e2(P, t, t + 3), e2(P, t + 3, t + 6), e2(P, t + 6, t)) : L * L;
      if (q >= slot.length) { const o = slot; slot = new Int32Array(o.length * 2); slot.set(o); }
      if (e > L * L) { slot[q] = -1; const at = (i) => [P[t + i], P[t + i + 1], P[t + i + 2]]; split([at(0), at(3), at(6)], this.C[t], this.C[t + 1], this.C[t + 2], this.G[q * 3]); continue; }
      const k = (Math.floor((P[t] + P[t + 3] + P[t + 6]) / 3 / size) + 512) * 1024 + Math.floor((P[t + 2] + P[t + 5] + P[t + 8]) / 3 / size) + 512;
      let id = parts.get(k); if (id === undefined) { parts.set(k, id = list.length); list.push([0, 0, 0]); }
      const o = e >= DETAIL[0] ** 2 ? 0 : e >= DETAIL[1] ** 2 ? 1 : 2; list[id][o]++; slot[q] = id * 3 + o;
    }
    // Dann an die richtige Stelle schreiben
    const { P, C, G } = this, out = list.map(([a, b, c]) => { const m = (a + b + c) * 3; return { p: new Float32Array(m * 3), c: new Uint8Array(m * 3), g: new Float32Array(m), at: [0, a, a + b], lod: [a * 3, (a + b) * 3, Infinity] }; });
    for (let q = 0; q * 3 < this.n; q++) {
      if (slot[q] < 0) continue; const o = out[slot[q] / 3 | 0], i = o.at[slot[q] % 3]++, t = q * 9, u = i * 9;
      for (let k = 0; k < 9; k++) { o.p[u + k] = P[t + k]; o.c[u + k] = C[t + k]; }
      o.g[i * 3] = o.g[i * 3 + 1] = o.g[i * 3 + 2] = G[q * 3];
    }
    this.n = n0;
    const g = new THREE.Group();
    for (const o of out) { const m = geoMesh(o.p, o.c, mat, o.g); m.userData.lod = o.lod; g.add(m); }
    return g;
  }
}
const DETAIL = [.45, .16]; // Kantenlängen, ab denen ein Dreieck in Stufe 0 und 1 noch gezeichnet wird. Stufe 2 zeigt alles.
let detail = 2;
function setDetail(k) {
  if (k === detail) return; detail = k;
  for (const g of [staticGroup, dynGroup]) g?.traverse((o) => { if (o.userData.lod) o.geometry.setDrawRange(0, o.userData.lod[k]); });
}
// pos: Ecken, col: Farben als Bytes, glow: Leuchten je Ecke. Jedes Dreieck ist flach, alle drei Ecken zeigen in dieselbe Richtung.
function geoMesh(pos, col, mat, glow) {
  const g = new THREE.BufferGeometry(), nor = new Int8Array(pos.length);
  for (let i = 0; i < pos.length; i += 9) {
    const ax = pos[i], ay = pos[i + 1], az = pos[i + 2], ux = pos[i + 3] - ax, uy = pos[i + 4] - ay, uz = pos[i + 5] - az, vx = pos[i + 6] - ax, vy = pos[i + 7] - ay, vz = pos[i + 8] - az;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = 127 / (Math.sqrt(x * x + y * y + z * z) || 1);
    nor[i] = nor[i + 3] = nor[i + 6] = Math.round(x * l); nor[i + 1] = nor[i + 4] = nor[i + 7] = Math.round(y * l); nor[i + 2] = nor[i + 5] = nor[i + 8] = Math.round(z * l);
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
  if (glow && glow.some((v) => v > 0)) { const g8 = new Uint8Array(glow.length); for (let i = 0; i < glow.length; i++) g8[i] = Math.round(glow[i] * 255); g.setAttribute('glow', new THREE.BufferAttribute(g8, 1, true)); }
  g.computeBoundingSphere();
  return new THREE.Mesh(g, mat);
}
// Netze wirklich freigeben (sonst wächst der Grafikspeicher bei jedem Neubau)
function dispose(o) {
  if (!o) return; if (o.parent) o.parent.remove(o);
  o.traverse((x) => { if (x.geometry && x.geometry !== brakeGeo) x.geometry.dispose(); if (x.material && x.material !== mat && x.material !== brakeMat) { const ms = Array.isArray(x.material) ? x.material : [x.material]; for (const m of ms) m.dispose(); } });
}

// Ein Rahmen: lokale Koordinaten (lx nach rechts, lz nach vorn zur Straße), gedreht in 90°-Schritten
// y0 hebt den Rahmen an (Gebäude auf Grundstücksplatten stehen auf der Platte, nicht in ihr)
function frame(M, ox, oz, rot = 0, s = 1, y0 = 0) {
  const c = Math.round(Math.cos(rot)), sn = Math.round(Math.sin(rot));
  const T = (x, y, z) => [ox + (x * c + z * sn) * s, y0 + y * s, oz + (-x * sn + z * c) * s];
  const F = {
    M, T, s, rot,
    // skip: Seite, die an einer Wand anliegt und nie zu sehen ist ('f' = +z, 'b' = -z, 'r' = +x, 'l' = -x)
    box(x, y, z, sx, sy, sz, col, top, skip) {
      const x0 = x - sx / 2, x1 = x + sx / 2, z0 = z - sz / 2, z1 = z + sz / 2, y1 = y + sy;
      const a = T(x0, y, z1), b = T(x1, y, z1), cc = T(x1, y, z0), d = T(x0, y, z0), e = T(x0, y1, z1), f = T(x1, y1, z1), g = T(x1, y1, z0), h = T(x0, y1, z0);
      M.quad(e, f, g, h, top || col); if (skip !== 'f') M.quad(a, b, f, e, col); if (skip !== 'r') M.quad(b, cc, g, f, col); if (skip !== 'b') M.quad(cc, d, h, g, col); if (skip !== 'l') M.quad(d, a, e, h, col);
    },
    // Satteldach, First entlang x. sx/sz sind die Außenmaße mit Überstand; die Giebelwand sitzt um den Überstand
    // eingerückt auf der Hauswand, die Traufe liegt tiefer als die Wandkrone (kein Spalt), Dachkante mit Stirnbrett und First
    gable(x, y, z, sx, sz, h, col, side, o = {}) {
      const ox = o.ox ?? Math.min(.035, sx * .07), oz = o.oz ?? Math.min(.02, sz * .045), hz = sz / 2 - oz, k = h / hz, ye = y - k * oz, t = o.t ?? .016, yr = y + h;
      const x0 = x - sx / 2, x1 = x + sx / 2, z0 = z - sz / 2, z1 = z + sz / 2, edge = shade(col, .72);
      M.quad(T(x0, ye, z1), T(x1, ye, z1), T(x1, yr, z), T(x0, yr, z), col); M.quad(T(x1, ye, z0), T(x0, ye, z0), T(x0, yr, z), T(x1, yr, z), shade(col, .92));
      if (!LOW && !o.flat) {
        M.quad(T(x0, ye - t, z1), T(x1, ye - t, z1), T(x1, ye, z1), T(x0, ye, z1), edge); M.quad(T(x1, ye - t, z0), T(x0, ye - t, z0), T(x0, ye, z0), T(x1, ye, z0), edge);
        M.quad(T(x1, ye - t, z1), T(x1, yr - t, z), T(x1, yr, z), T(x1, ye, z1), edge); M.quad(T(x1, yr - t, z), T(x1, ye - t, z0), T(x1, ye, z0), T(x1, yr, z), edge);
        M.quad(T(x0, yr - t, z), T(x0, ye - t, z1), T(x0, ye, z1), T(x0, yr, z), edge); M.quad(T(x0, ye - t, z0), T(x0, yr - t, z), T(x0, yr, z), T(x0, ye, z0), edge);
        if (!o.noRidge) F.box(x, yr - .012, z, sx + .006, .02, .024, shade(col, .78));
      }
      const xa = x0 + ox, xb = x1 - ox, s2 = side || col;
      M.tri(T(xb, y, z + hz), T(xb, y, z - hz), T(xb, yr, z), s2); M.tri(T(xa, y, z - hz), T(xa, y, z + hz), T(xa, yr, z), s2);
    },
    // Walmdach mit Stirnbrett
    hip(x, y, z, sx, sz, h, col) {
      const x0 = x - sx / 2, x1 = x + sx / 2, z0 = z - sz / 2, z1 = z + sz / 2, k = Math.min(sx, sz) / 2;
      const a = T(x0, y, z1), b = T(x1, y, z1), cc = T(x1, y, z0), d = T(x0, y, z0);
      const r0 = T(sx >= sz ? x0 + k : x, y + h, sx >= sz ? z : z0 + k), r1 = T(sx >= sz ? x1 - k : x, y + h, sx >= sz ? z : z1 - k);
      if (sx >= sz) { M.quad(a, b, r1, r0, col); M.quad(cc, d, r0, r1, shade(col, .92)); M.tri(b, cc, r1, col); M.tri(d, a, r0, shade(col, .96)); }
      else { M.tri(a, b, r1, col); M.quad(b, cc, r0, r1, col); M.tri(cc, d, r0, shade(col, .92)); M.quad(d, a, r1, r0, shade(col, .96)); }
      if (!LOW) { const t = .016, e = shade(col, .72), a2 = T(x0, y - t, z1), b2 = T(x1, y - t, z1), c2 = T(x1, y - t, z0), d2 = T(x0, y - t, z0); M.quad(a2, b2, b, a, e); M.quad(b2, c2, cc, b, e); M.quad(c2, d2, d, cc, e); M.quad(d2, a2, a, d, e); }
    },
    cyl(x, y, z, r, h, col, seg = 8, top, r2) {
      const rt = r2 ?? r;
      for (let i = 0; i < seg; i++) {
        const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832;
        const p0 = T(x + Math.cos(a0) * r, y, z + Math.sin(a0) * r), p1 = T(x + Math.cos(a1) * r, y, z + Math.sin(a1) * r);
        const q0 = T(x + Math.cos(a0) * rt, y + h, z + Math.sin(a0) * rt), q1 = T(x + Math.cos(a1) * rt, y + h, z + Math.sin(a1) * rt);
        M.quad(p1, p0, q0, q1, col); if (rt > 0) M.tri(T(x, y + h, z), q1, q0, top || col);
      }
    },
    cone(x, y, z, r, h, col, seg = 7) {
      for (let i = 0; i < seg; i++) {
        const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832;
        M.tri(T(x + Math.cos(a1) * r, y, z + Math.sin(a1) * r), T(x + Math.cos(a0) * r, y, z + Math.sin(a0) * r), T(x, y + h, z), i % 2 ? col : shade(col, 1.06));
      }
    },
    // Low-Poly-Kugel (Ikosaeder, leicht verbeult)
    blob(x, y, z, r, col, seed = 0, sy = 1) {
      const t = (1 + Math.sqrt(5)) / 2, V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
      const Fc = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
      const P2 = V.map((v, i) => { const l = Math.hypot(...v), j = 1 + (hxy(seed, i, 7) - .5) * .22; return T(x + v[0] / l * r * j, y + v[1] / l * r * sy * j, z + v[2] / l * r * j); });
      // Grüne Kugeln sind Laub: die Jahreszeit färbt sie um (pro Kugel gewürfelt, damit nicht alle Bäume gleich sind)
      const prev = PAINT, mine = PAINT || 'leaf';
      const cc = seasonCol(col, mine, mine === 'leaf' ? hxy(Math.round(x * 97), Math.round(z * 89), Math.round(seed * 13)) : null);
      PAINT = 'fertig';
      Fc.forEach(([a, b, c], i) => M.tri(P2[a], P2[b], P2[c], i % 3 === 0 ? shade(cc, 1.07) : i % 3 === 1 ? cc : shade(cc, .95)));
      PAINT = prev;
    },
  };
  return F;
}

/* ---------- Fassaden ---------- */
// Fensterreihe auf einer Seite: face 'f' (vorn, +z), 'r' (rechts, +x), 'l', 'b'
let winSeed = 0;
function windows(F, w, d, y, n, face, o = {}) {
  const ww = o.w || .07, wh = o.h || .09, col = o.col || P.win, fr = o.frame || P.frame;
  const len = face === 'f' || face === 'b' ? w : d, back = { f: 'b', b: 'f', r: 'l', l: 'r' }[face];
  for (let i = 0; i < n; i++) {
    if (o.skip && o.skip(i)) continue;
    const t = -len / 2 + len * (i + .5) / n;
    const [x, z, sx, sz] = face === 'f' ? [t, d / 2, ww, .015] : face === 'b' ? [t, -d / 2, ww, .015] : face === 'r' ? [w / 2, t, .015, ww] : [-w / 2, t, .015, ww];
    F.box(x, y - .012, z, sx + (sx > .02 ? .024 : 0), wh + .024, sz + (sz > .02 ? .024 : 0), fr, null, back);
    GLOW = .04 + hxy(++winSeed, 0, 77) * .95;
    F.box(x + (face === 'r' ? .004 : face === 'l' ? -.004 : 0), y, z + (face === 'f' ? .004 : face === 'b' ? -.004 : 0), sx, wh, sz, col, null, back);
    GLOW = 0;
    // Fensterbank und Sprosse (nicht bei Grafik niedrig, nicht bei Glasfassaden)
    if (!LOW && o.sill !== false) {
      const out = face === 'f' ? [0, .012] : face === 'b' ? [0, -.012] : face === 'r' ? [.012, 0] : [-.012, 0];
      F.box(x + out[0], y - .022, z + out[1], sx > .02 ? ww + .03 : .026, .01, sz > .02 ? ww + .03 : .026, o.sillCol || '#e7e2d8', null, back);
      if (o.cross !== false && wh >= .08) { F.box(x + out[0] * 1.1, y, z + out[1] * 1.1, sx > .02 ? .008 : .006, wh, sz > .02 ? .008 : .006, fr, null, back); }
    }
    if (o.balcony) { const bx = face === 'f' ? [x, z + .04, ww + .06, .07] : [x + .04, z, .07, ww + .06]; F.box(bx[0], y - .03, bx[1], bx[2], .015, bx[3], '#d9d4c8'); F.box(bx[0] + (face === 'f' ? 0 : .035), y - .015, bx[1] + (face === 'f' ? .035 : 0), face === 'f' ? ww + .06 : .01, .045, face === 'f' ? .01 : ww + .06, o.balcony); }
  }
}
function door(F, x, z, col = '#7a5236', w = .09, h = .16, canopy) {
  F.box(x, 0, z + .006, w + .02, h + .02, .014, '#ffffff', null, 'b'); F.box(x, 0, z + .012, w, h, .012, col, null, 'b');
  if (LOW) return;
  F.box(x, 0, z + .032, w + .05, .014, .045, '#d6d0c4'); // Stufe
  if (canopy) F.box(x, h + .035, z + .04, w + .07, .014, .065, canopy); // Vordach
}
// Schornstein mit Kopf; steht im Dach (y0 unter der Dachhaut), top = Oberkante
function chimney(F, x, y0, z, top, col = '#9e5a45') { F.box(x, y0, z, .055, top - y0, .055, col); if (!LOW) F.box(x, top, z, .072, .014, .072, shade(col, .7)); }
// Hauswand mit dunklerem Sockel
function walls(F, x, z, w, h, d, col, top) { F.box(x, 0, z, w, h, d, col, top); if (!LOW) F.box(x, 0, z, w + .012, .035, d + .012, shade(col, .78)); }
function awning(F, x, y, z, w, cols) {
  const n = Math.max(3, Math.round(w / .07));
  for (let i = 0; i < n; i++) { const a = F.T(x - w / 2 + i * w / n, y, z), b = F.T(x - w / 2 + (i + 1) * w / n, y, z), c = F.T(x - w / 2 + (i + 1) * w / n, y - .07, z + .11), d = F.T(x - w / 2 + i * w / n, y - .07, z + .11); F.M.quad(a, b, c, d, cols[i % 2]); }
  F.box(x, y - .095, z + .11, w, .025, .01, cols[0]);
}
function sign(F, x, y, z, w, col, txt = '#ffffff') { F.box(x, y, z, w, .08, .02, col); F.box(x, y + .025, z + .012, w * .7, .03, .005, txt); }
// Unter-Rahmen: verschoben und skaliert, gleiche Drehung
function sub(F, x, z, k) { const q = F.T(x, 0, z); return frame(F.M, q[0], q[2], F.rot, F.s * k, q[1]); }
function roofUnits(F, w, d, y, seed) { const r = (k) => hxy(seed, k, 3); for (let i = 0; i < 2 + Math.floor(r(1) * 2); i++) F.box((r(i + 2) - .5) * w * .6, y, (r(i + 5) - .5) * d * .6, .08 + r(i + 8) * .06, .05, .07, i % 2 ? '#c9cdd2' : '#dfe2e5'); }
function parapet(F, w, d, y, col) { const t = .025; F.box(0, y, d / 2 - t / 2, w, .04, t, col); F.box(0, y, -d / 2 + t / 2, w, .04, t, col); F.box(w / 2 - t / 2, y, 0, t, .04, d, col); F.box(-w / 2 + t / 2, y, 0, t, .04, d, col); }

/* ---------- Gebäude (lokal: vorn = +z, Grundstück -0.5..0.5) ---------- */
// Dachaufbauten auf der vorderen Dachfläche eines Satteldachs (First entlang x bei z0): Gaube oder Solarmodule
function roofExtras(F, w, z0, d, h, rh, roof, r, o = {}) {
  if (LOW || o.plain) return;
  const at = (u) => [z0 + u * d / 2, h + rh * (1 - u)]; // u = 0 am First, 1 an der Wand
  const k = r(12);
  if (k < .22 && w > .5) { // Solarmodule
    const [za, ya] = at(.2), [zb, yb] = at(.85), x0 = -w * .38, x1 = w * .12, lift = .012;
    F.M.quad(F.T(x0, yb + lift, zb), F.T(x1, yb + lift, zb), F.T(x1, ya + lift, za), F.T(x0, ya + lift, za), '#2a4f7a');
    F.M.quad(F.T(x0, yb, zb + .004), F.T(x1, yb, zb + .004), F.T(x1, yb + lift, zb), F.T(x0, yb + lift, zb), '#c9cdd2');
    for (let i = 1; i < 3; i++) { const xm = x0 + (x1 - x0) * i / 3; F.M.quad(F.T(xm - .003, yb + lift + .001, zb), F.T(xm + .003, yb + lift + .001, zb), F.T(xm + .003, ya + lift + .001, za), F.T(xm - .003, ya + lift + .001, za), '#6f8fb0'); }
  } else if (k < .5 && h > .3 && rh > .18) { // Gaube
    const xd = -w * .12, [zf, yf] = at(.78), [zb] = at(.2), dw = .12, top = yf + .085, wall = o.wall || '#f4f0e8';
    F.box(xd, yf - .03, (zf + zb) / 2, dw, top - yf + .03, zf - zb, wall);
    const q = F.T(xd, 0, (zf + zb) / 2), G = frame(F.M, q[0], q[2], F.rot + Math.PI / 2, F.s, q[1]);
    G.gable(0, top, 0, zf - zb + .03, dw + .04, .05, roof, wall, { noRidge: true });
    GLOW = .04 + hxy(++winSeed, 0, 77) * .95; F.box(xd, yf + .012, zf + .004, .06, .055, .01, P.win); GLOW = 0;
  }
}
const B = {
  house(F, r, o = {}) {
    const w = .5 + r(1) * .12, d = .38 + r(2) * .06, h = o.h || (r(3) < .5 ? .26 : .36), wall = o.wall || pick(P.walls, r(4)), roof = o.roof || pick(P.roofs, r(5));
    const z0 = -.02, rh = .17 + r(10) * .07, S = sub(F, 0, z0, 1);
    walls(F, 0, z0, w, h, d, wall);
    F.gable(0, h, z0, w + .08, d + .1, rh, roof, wall);
    windows(S, w, d, h * .55, 2, 'f', { skip: (i) => i === 0 && h < .3 });
    windows(S, w, d, h * .55, 2, 'r'); windows(S, w, d, h * .55, 2, 'b'); windows(S, w, d, h * .55, 1, 'l');
    if (h > .3) windows(S, w, d, h * .55 - .14, 1, 'r');
    windows(S, w, d, h + rh * .3, 1, 'l', { w: .05, h: .055, sill: false }); // Giebelfenster unterm Dach
    door(F, -w / 4, z0 + d / 2, pick(P.doors, r(11)), .09, .16, shade(roof, .9));
    if (r(6) < .6) chimney(F, w / 4, h + rh * .4, z0 - d * .2, h + rh + .07);
    roofExtras(F, w, z0, d, h, rh, roof, r, o);
    // Vorgarten: Hecke und Weg
    { const px = -w / 4, l = px - .07, rr0 = px + .07; F.box((-.3 + l) / 2, 0, .3, l + .3, .05, .05, '#4e9e3f'); F.box((rr0 + .34) / 2, 0, .3, .34 - rr0, .05, .05, '#4e9e3f'); F.box(px, 0, .29, .1, .012, .2, '#e6dfcf'); }
    if (r(7) < .5) F.blob(.3, .07, .25, .06, pick(P.leaf, r(8)), r(9) * 1e3);
    return { w, d, h, z0, rh };
  },
  timber(F, r) { // Fachwerkhaus: Balken auf Vorder- und Giebelseite
    const { w, d, h, z0 } = B.house(F, r, { h: .36, wall: '#f4ead8', roof: pick(['#8e3331', '#4d5f7a', '#5c6670'], r(5)), plain: true });
    const beam = '#6b4a33', zf = z0 + d / 2 + .004, xr = w / 2 + .004;
    for (const y of [.035, .18, h - .012]) { F.box(0, y, zf, w, .016, .008, beam); F.box(xr, y, z0, .008, .016, d, beam); }
    for (const x of [-w / 2 + .008, -w / 8, w / 8, w / 2 - .008]) F.box(x, .035, zf, .016, h - .035, .008, beam);
    for (const z of [-d / 2 + .008, 0, d / 2 - .008]) F.box(xr, .035, z0 + z, .008, h - .035, .016, beam);
  },
  shop(F, r, o = {}) {
    const w = .62, d = .5, h = .3, col = o.col || pick(P.shop, r(1)), aw = o.awn || pick(P.awn, r(2));
    F.box(0, 0, 0, w, h, d, col, shade(col, 1.08));
    parapet(F, w, d, h, shade(col, .85));
    F.box(0, .02, d / 2 + .004, w * .8, .14, .012, P.glass2); F.box(0, .02, d / 2 + .009, .02, .14, .006, '#fff');
    awning(F, 0, .2, d / 2, w * .9, aw);
    sign(F, 0, h + .02, d / 2 - .02, w * .6, aw[0]);
    windows(F, w, d, .17, 2, 'r');
    roofUnits(F, w, d, h, r(3) * 1e3);
    F.box(0, 0, .32, .7, .008, .16, '#e9e1cf');
    for (let i = 0; i < 2; i++) { F.cyl(-.25 + i * .5, 0, .4, .04, .05, '#ffffff', 6); F.cyl(-.25 + i * .5, .05, .4, .006, .12, '#888', 4); F.cone(-.25 + i * .5, .17, .4, .09, .04, aw[0], 6); }
  },
  apartment(F, r, o = {}) {
    const floors = o.floors || 2 + Math.floor(r(1) * 3), fh = .2, h = floors * fh + .04, w = .7, d = .56, col = o.col || pick(P.brick, r(2));
    F.box(0, 0, 0, w, .12, d, shade(col, .9));
    F.box(0, .12, 0, w, h - .12, d, col, shade(col, 1.1));
    for (let f = 0; f < floors; f++) { const y = .16 + f * fh; windows(F, w, d, y, 3, 'f', { balcony: f > 0 && r(3) < .7 ? '#ffffff' : null }); windows(F, w, d, y, 3, 'r'); windows(F, w, d, y, 3, 'b'); windows(F, w, d, y, 3, 'l'); }
    F.box(0, .02, d / 2 + .004, .16, .09, .012, P.glass2);
    parapet(F, w, d, h, shade(col, .8));
    roofUnits(F, w, d, h, r(4) * 1e3);
    if (r(5) < .5) awning(F, .2, .11, d / 2, .22, pick(P.awn, r(6)));
  },
  tower(F, r, o = {}) {
    const floors = o.floors || 5 + Math.floor(r(1) * 6), fh = .16, w = .72, d = .72, h = floors * fh + .1, col = o.col || pick(P.tower, r(2)), glass = r(3) < .4;
    F.box(0, 0, 0, w + .04, .1, d + .04, shade(col, .85));
    if (glass) {
      F.box(0, .1, 0, w, h - .1, d, P.glass, shade(col, 1.05));
      for (let f = 0; f <= floors; f++) F.box(0, .1 + f * fh - .012, 0, w + .01, .024, d + .01, col);
      for (let i = 1; i < 4; i++) { F.box(-w / 2 + i * w / 4, .1, d / 2 + .003, .02, h - .1, .006, col); F.box(w / 2 + .003, .1, -d / 2 + i * d / 4, .006, h - .1, .02, col); }
    } else {
      F.box(0, .1, 0, w, h - .1, d, col, shade(col, 1.08));
      for (let f = 0; f < floors; f++) for (const fc of ['f', 'r', 'b', 'l']) windows(F, w, d, .16 + f * fh, 4, fc, { w: .1, h: .09, col: P.glass, sill: false });
    }
    F.box(0, .01, d / 2 + .02, .26, .12, .03, P.glass2);
    parapet(F, w, d, h, shade(col, .8));
    F.box(-.1, h, -.1, .26, .1, .22, '#dfe2e5'); roofUnits(F, w, d, h, r(4) * 1e3);
    if (r(5) < .3) { F.cyl(.2, h, .18, .05, .1, '#c9cdd2', 8); }
  },
  workshop(F, r, o = {}) {
    const w = .7, d = .5, h = .28, col = o.col || pick(['#dfe3e6', '#e9e1cf', '#c9d6df', '#f2e2c4'], r(1)), roof = pick(['#5c6670', '#4d5f7a', '#8e3331'], r(2));
    F.box(-.05, 0, 0, w, h, d, col);
    F.gable(-.05, h, 0, w + .06, d + .08, .1, roof, col);
    F.box(-.12, 0, d / 2 + .006, .28, .2, .012, '#9aa3ab'); for (let i = 1; i < 6; i++) F.box(-.12, i * .034, d / 2 + .014, .28, .006, .004, '#7f878e');
    F.box(.21, 0, d / 2 + .006, .1, .15, .012, '#7a5236'); windows(sub(F, -.05, 0, 1), w, d, .19, 2, 'r');
    sign(F, .1, .2, d / 2 + .01, .2, pick(['#2f6fd6', '#e8473f', '#2b9a43', '#f2a531'], r(3)));
    F.box(0, 0, .32, .7, .008, .16, '#cfcac0');
    if (r(4) < .7) van(F, -.2, .33, pick(P.car, r(5)));
    F.cyl(.35, 0, -.15, .035, .07, '#5c5f66', 6); F.cyl(.4, 0, -.08, .035, .07, '#2f6fd6', 6);
  },
  barn(F, r) {
    const w = .46, d = .62, h = .3, col = pick(['#a0522d', '#8e3b2e', '#b5653a'], r(1));
    F.box(-.15, 0, 0, w, h, d, col);
    F.gable(-.15, h, 0, w + .06, d + .08, .2, '#5c5f66', col); // Giebel zeigt nach vorn: First entlang x
    F.box(-.15, 0, d / 2 + .006, .18, .2, .012, '#f4ead8'); F.box(-.15, .1, d / 2 + .014, .18, .012, .004, col);
    F.cyl(.25, 0, -.1, .1, .5, '#d9d4c8', 10); F.cone(.25, .5, -.1, .11, .1, '#8e9aa6', 10);
    for (let i = 0; i < 3; i++) F.cyl(.2 + (i % 2) * .1, 0, .3 - i * .07, .05, .06, '#e9c46a', 8);
  },
  farm(F, r) { B.barn(F, r); },
  factory(F, r, o = {}) {
    const w = .68, d = .52, h = .28, col = o.col || pick(['#dfe3e6', '#e6dccf', '#c9d6df'], r(1)), n = 3;
    F.box(-.04, 0, -.02, w, h, d, col);
    // Sheddach: echte Zacken mit Glasseite
    for (let i = 0; i < n; i++) {
      const z0 = -d / 2 - .02 + i * d / n, z1 = z0 + d / n, x0 = -w / 2 - .04, x1 = w / 2 - .04;
      const a = F.T(x0, h, z1), b = F.T(x1, h, z1), c = F.T(x1, h + .13, z0), e = F.T(x0, h + .13, z0), bb = F.T(x1, h, z0), aa = F.T(x0, h, z0);
      F.M.quad(a, b, c, e, '#8e9aa6'); F.M.quad(aa, bb, c, e, P.glass2); F.M.tri(b, bb, c, col); F.M.tri(aa, a, e, col);
    }
    for (let i = 0; i < 3; i++) F.box(-w / 2 + .06 + i * .2, .16, d / 2 - .01, .14, .07, .012, P.glass2);
    F.box(.2, 0, d / 2 - .01, .18, .2, .012, '#9aa3ab');
    F.cyl(.33, 0, -.28, .05, .7, '#b5654a', 8); for (let i = 0; i < 3; i++) F.cyl(.33, .2 + i * .18, -.28, .063, .05, '#f4f4f4', 8);
    for (const [x, z, R, h] of [[.3, .28, .065, .2], [.16, .3, .055, .16]]) { F.cyl(x, 0, z, R, h, '#e9eef2', 12, '#dfe4e8'); F.cyl(x, h * .7, z, R + .003, .02, '#2f6fd6', 12); F.cone(x, h, z, R, .035, '#b5bcc2', 12); }
  },
  // Halle: Form, Farbe, Dach und Hof jedes Mal anders
  warehouse(F, r, o = {}) {
    const w = o.w || .5 + r(1) * .32, d = o.d || .4 + r(2) * .16, h = o.h || .2 + r(3) * .14, z0 = -.06;
    const col = o.col || pick(['#dfe3e6', '#e9e1cf', '#c9d6df', '#b7c4cf', '#d9c3a5', '#a9b7a0', '#c98f6b', '#8fa3b8', '#efe9dc'], r(4));
    const band = o.band || pick(['#2f6fd6', '#e8473f', '#3aa365', '#f2a531', '#8d4bd1', '#1f8a8a', '#353b45'], r(5));
    const roofKind = o.roof ?? Math.floor(r(6) * 4), roofCol = pick(['#9aa3ab', '#7d868f', '#5c6670', '#8e3331', '#4d5f7a', '#b5bcc2'], r(7));
    F.box(0, 0, z0, w, h, d, col);
    for (let i = 1; i < 6 && r(8) < .6; i++) F.box(-w / 2 + i * w / 6, 0, z0 + d / 2 + .002, .006, h, .003, shade(col, .9)); // Wellblech-Rippen
    if (roofKind === 0) F.hip(0, h, z0, w + .02, d + .02, .06, roofCol);
    else if (roofKind === 1) { F.box(0, h, z0, w, .012, d, shade(col, .85)); parapet(sub(F, 0, z0, 1), w, d, h, shade(col, .8)); roofUnits(F, w * .8, d * .7, h, r(9) * 1e3); }
    else if (roofKind === 2) { const n = 6; for (let k = 0; k < n; k++) { const a0 = k / n * Math.PI, a1 = (k + 1) / n * Math.PI, R = d / 2; const p = (a, x) => F.T(x, h + Math.sin(a) * R * .45, z0 + Math.cos(a) * R); F.M.quad(p(a0, -w / 2 - .01), p(a0, w / 2 + .01), p(a1, w / 2 + .01), p(a1, -w / 2 - .01), shade(roofCol, .9 + k * .03)); }
      for (const sx of [-1, 1]) for (let k = 0; k < n; k++) { const a0 = k / n * Math.PI, a1 = (k + 1) / n * Math.PI, R = d / 2, x = sx * w / 2; const t = (a) => F.T(x, h + Math.sin(a) * R * .45, z0 + Math.cos(a) * R); sx > 0 ? F.M.tri(t(a1), t(a0), F.T(x, h, z0), col) : F.M.tri(t(a0), t(a1), F.T(x, h, z0), col); } }
    else F.gable(0, h, z0, w + .04, d + .04, .08, roofCol, col);
    F.box(0, h - .05, z0 + d / 2 + .003, w + .004, .03, .004, band); if (r(10) < .5) F.box(w / 2 + .002, h - .05, z0, .004, .03, d, band);
    const nd = Math.max(1, Math.floor(w / .2)); for (let i = 0; i < nd; i++) F.box(-w / 2 + (i + .5) * w / nd, 0, z0 + d / 2 + .006, Math.min(.13, w / nd - .04), .13, .012, pick(['#8e979e', '#c9cdd2', band], r(11)));
    if (r(12) < .35) { F.box(-w / 2 + .1, 0, z0 + d / 2 + .04, .18, .16, .08, '#f4f4f4'); F.box(-w / 2 + .1, .05, z0 + d / 2 + .081, .16, .07, .004, P.glass2); }
    const yard = r(13); F.box(0, 0, .33, .9, .006, .26, '#bdb7ab');
    if (yard < .35) for (let i = 0; i < 2; i++) F.box(-.18 + i * .22, 0, .34, .2, .08, .1, pick(['#e8473f', '#2f6fd6', '#f2a531', '#3aa365', '#e0e0e0'], r(14 + i)));
    else if (yard < .6) truck(F, -.12, .34, pick(['#ffffff', band, '#e9e1cf'], r(16)), pick(P.car, r(17)));
    else if (yard < .8) for (let i = 0; i < 3; i++) pallets(F, -.3 + i * .14, .34, r(18 + i));
    else van(F, .1, .34, pick(P.car, r(21)));
  },
  spedition(F, r) {
    const band = pick(['#e8473f', '#2f6fd6', '#f2a531', '#2b9a43'], r(1));
    B.warehouse(F, r, { w: .8, d: .38, h: .22, roof: 1, band, col: pick(['#e9e1cf', '#dfe3e6', '#f4f0e8'], r(2)) });
    F.box(0, 0, .14 + .006, .8, .02, .03, '#7d868f'); for (let i = 0; i < 3; i++) if (r(3 + i) < .75) truck(F, -.28 + i * .28, .36, pick(['#ffffff', band], r(6 + i)), band, true);
    sign(F, .3, .22, .135, .18, band);
  },
  lumber(F, r) { // Schreinerei / Sägewerk
    const wood = pick(['#a8714e', '#b98257', '#8b5e3c'], r(1));
    walls(F, -.12, -.15, .52, .24, .38, wood); F.gable(-.12, .24, -.15, .58, .44, .12, pick(['#5c5f66', '#8e3331', '#4d5f7a'], r(2)), wood);
    for (let i = 0; i < 5; i++) F.box(-.36 + i * .12, 0, .04 + .002, .006, .24, .004, shade(wood, .85));
    F.box(-.12, 0, .04 + .006, .18, .16, .012, '#6b4a33');
    for (let l = 0; l < 3; l++) for (let i = 0; i < 4 - l; i++) { const x = .14 + (i + l * .5) * .065, y = .03 + l * .052; F.box(x, y - .026, .25, .05, .05, .3, '#9b6a44', '#e0b98a'); }
    for (let i = 0; i < 3; i++) F.box(-.3, i * .025, .3, .3, .02, .12, i % 2 ? '#e0b98a' : '#d4a979');
    F.cyl(.36, 0, -.3, .03, .4, '#9aa3ab', 6);
  },
  crane(F, r) { // Lager mit Portalkran
    const col = pick(['#f2a531', '#e8473f', '#2f6fd6'], r(1));
    F.box(0, 0, 0, .94, .006, .94, '#bdb7ab');
    for (let i = 0; i < 6; i++) for (let l = 0; l < (r(2 + i) < .5 ? 2 : 1); l++) F.box(-.24 + (i % 3) * .24, l * .09, i < 3 ? -.15 : .12, .2, .09, .11, pick(['#e8473f', '#2f6fd6', '#f2a531', '#3aa365', '#e0e0e0', '#8d4bd1'], r(10 + i * 2 + l)));
    for (const x of [-.42, .42]) { for (const z of [-.36, .36]) F.box(x, 0, z, .04, .5, .04, col); F.box(x, .02, 0, .06, .03, .78, shade(col, .8)); }
    F.box(0, .5, -.36, .9, .05, .05, col); F.box(0, .5, .36, .9, .05, .05, col);
    const cx = -.2 + r(30) * .4; F.box(cx, .5, 0, .1, .05, .76, shade(col, .9)); F.box(cx, .46, .05, .1, .06, .1, '#353b45'); F.box(cx, .2, .05, .005, .26, .005, '#222'); F.box(cx, .16, .05, .2, .05, .1, pick(['#2f6fd6', '#3aa365'], r(31)));
  },
  recycling(F, r) {
    F.box(0, 0, 0, .94, .006, .94, '#b9b4a8');
    const piles = [['#8e939b', -.25, -.22], ['#a8714e', .12, -.25], ['#6aa84f', -.2, .15], ['#d9d4c8', .2, .1]];
    for (const [c, x, z] of piles) if (r(x * 9 + 5) < .85) F.cone(x, 0, z, .14 + r(z * 7 + 3) * .05, .12 + r(x * 3 + 9) * .06, c, 7);
    for (let i = 0; i < 3; i++) { const c = pick(['#2f6fd6', '#2b9a43', '#f2a531', '#e8473f'], r(20 + i)); F.box(-.3 + i * .25, 0, .38, .18, .08, .1, c); F.box(-.3 + i * .25, .08, .38, .16, .004, .08, shade(c, .7)); }
    F.box(.32, 0, -.32, .2, .14, .16, '#e9e1cf'); F.box(.32, .14, -.32, .22, .02, .18, '#3aa365');
  },
  silo(F, r) {
    const col = pick(['#e9eef2', '#d9d4c8', '#c9d6df'], r(1)), n = 2 + Math.floor(r(2) * 2);
    for (let i = 0; i < n; i++) { F.cyl(-.25 + i * .2, 0, -.15, .09, .55 + (i % 2) * .08, col, 10, shade(col, .95)); F.cone(-.25 + i * .2, .55 + (i % 2) * .08, -.15, .09, .05, shade(col, .85), 10); }
    F.box(.32, 0, -.1, .16, .78, .16, '#9aa3ab'); F.box(.32, .78, -.1, .18, .06, .18, '#e8473f');
    { const a = F.T(.25, .66, -.1), b = F.T(.25, .7, -.1), c = F.T(-.25, .58, -.15), d = F.T(-.25, .54, -.15); F.M.quad(a, b, c, d, '#7d868f'); F.M.quad(d, c, b, a, '#7d868f'); }
    F.box(0, 0, .3, .9, .006, .3, '#bdb7ab'); truck(F, 0, .3, '#f2c14e', '#e8473f');
  },
  coldstore(F, r) {
    F.box(-.05, 0, -.12, .72, .4, .44, '#f4f6f8'); F.box(-.05, .4, -.12, .73, .02, .45, '#dfe4e8'); F.box(-.05, .33, .1 + .004, .72, .04, .006, '#4f8fd0');
    for (let i = 0; i < 3; i++) F.box(-.3 + i * .22, 0, .1 + .006, .14, .14, .012, '#9aa3ab');
    roofUnits(F, .6, .3, .4, r(2) * 1e3); F.box(0, 0, .33, .9, .006, .26, '#bdb7ab'); truck(F, .05, .34, '#ffffff', '#4f8fd0');
  },
  autoshop(F, r) {
    B.workshop(F, r, { col: pick(['#f4f0e8', '#e3eef4', '#f2e2c4'], r(7)) });
    for (let i = 0; i < 4; i++) F.cyl(.36, i * .025, .12, .035, .022, '#222', 8, '#444');
    car(F, .22, .34, pick(P.car, r(8))); if (r(9) < .6) car(F, .36, .34, pick(P.car, r(10)));
  },
  officehall(F, r) {
    const glass = pick([P.glass2, '#7fb6c9', '#8fb0c9'], r(1));
    B.warehouse(sub(F, .1, -.05, .85), r, { w: .6, d: .5, roof: Math.floor(r(2) * 3) });
    const ox = -.28, oz = .12; F.box(ox, 0, oz, .32, .32, .26, glass, '#f4f4f4'); for (let i = 1; i < 4; i++) F.box(ox, i * .08, oz, .33, .012, .27, '#f4f4f4');
    F.box(ox, .32, oz, .34, .025, .28, pick(['#353b45', '#e8473f', '#2f6fd6'], r(3)));
  },
  baustoff(F, r) {
    F.box(0, 0, 0, .94, .006, .94, '#c9c2b4');
    walls(F, -.25, -.25, .34, .18, .3, '#e9e1cf'); F.gable(-.25, .18, -.25, .38, .34, .08, '#e0874a', '#e9e1cf'); sign(F, -.25, .1, -.1, .2, '#e0874a');
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const px = .05 + i * .14, pz = -.25 + j * .18; F.box(px, 0, pz, .11, .025, .11, '#c8a272'); F.box(px, .025, pz, .1, .08, .1, pick(['#b8432f', '#c96f4a', '#d9d4c8', '#9aa3ab'], r(10 + i * 2 + j))); }
    F.cone(-.2, 0, .25, .16, .1, '#d9c79a', 8); F.cone(.15, 0, .26, .14, .09, '#9aa3ab', 8);
  },
  school(F, r) {
    const col = pick(['#f2e2c4', '#e8d1c0', '#e9eef2'], r(1));
    F.box(-.08, 0, -.05, .7, .36, .42, col); F.box(.24, 0, .12, .3, .28, .5, shade(col, .95));
    parapet(F, .7, .42, .36, shade(col, .8));
    { const S = sub(F, -.08, -.05, 1); windows(S, .7, .42, .24, 4, 'f'); windows(S, .7, .42, .1, 4, 'f', { skip: (i) => i === 1 }); }
    F.box(-.08, .3, .17, .5, .02, .01, '#c0503f');
    F.cyl(-.38, 0, .38, .008, .5, '#999', 4); F.box(-.33, .42, .38, .1, .06, .005, '#e8473f');
    F.box(0, 0, .33, .7, .008, .14, '#d9b48a');
  },
  bungalow(F, r) {
    const wall = pick(['#fbefd9', '#e3eef4', '#fde7cf', '#f4f0e8'], r(1)), roof = pick(['#5c6670', '#c9663c', '#4f74a8', '#8e3331'], r(2));
    walls(F, -.06, -.04, .56, .17, .36, wall); F.hip(-.06, .17, -.04, .64, .44, .09, roof); if (r(4) < .5) chimney(F, -.22, .2, -.1, .32);
    F.box(-.12, .03, .14 + .004, .2, .1, .012, P.glass2); door(F, .1, .14, '#5c6670', .07, .13);
    F.box(.32, 0, .02, .2, .14, .26, '#d2c5aa'); F.box(.32, .14, .02, .24, .015, .3, '#9a9fa6'); car(F, .32, .04, pick(P.car, r(3)));
    F.box(-.06, 0, .3, .6, .006, .12, '#e6dfcf');
  },
  villa(F, r) {
    const wall = pick(['#fbefd9', '#f4f0e8', '#f9e3c6', '#e9f0d8'], r(1)), roof = pick(['#b8432f', '#4f5a66', '#c9663c'], r(2));
    walls(F, -.08, -.08, .46, .34, .36, wall); F.hip(-.08, .34, -.08, .54, .44, .14, roof);
    walls(F, .2, .06, .26, .24, .3, shade(wall, .96)); F.hip(.2, .24, .06, .32, .36, .1, roof);
    { const S = sub(F, -.08, -.08, 1); windows(S, .46, .36, .24, 2, 'f', { w: .08, h: .1 }); windows(S, .46, .36, .07, 2, 'f', { skip: (i) => i === 1, w: .08, h: .1 }); windows(S, .46, .36, .24, 2, 'l', { w: .08, h: .1 }); windows(S, .46, .36, .07, 2, 'l', { w: .08, h: .1 }); }
    windows(sub(F, .2, .06, 1), .26, .3, .1, 1, 'r', { w: .08, h: .1 }); chimney(F, -.2, .4, -.16, .56);
    F.box(-.08, .17, .12, .3, .012, .08, '#ffffff'); F.box(-.08, .182, .155, .3, .04, .008, '#ffffff');
    door(F, .2, .21, '#6b4a33', .08, .15);
    if (r(3) < .5) { F.box(-.26, 0, .3, .2, .012, .12, '#ffffff'); F.box(-.26, .004, .3, .17, .012, .09, '#5fd0f2'); }
    for (let i = 0; i < 7; i++) F.box(-.35 + i * .11, 0, .37, .012, .06, .012, '#ffffff'); F.box(0, .045, .37, .72, .012, .008, '#ffffff');
  },
  modern(F, r) {
    const c1 = pick(['#f7f4ee', '#ececec', '#f2e6cf'], r(1));
    F.box(-.06, 0, -.04, .5, .2, .4, c1); F.box(.04, .2, -.08, .44, .18, .32, shade(c1, .96));
    F.box(-.06, .03, .16 + .004, .32, .13, .012, P.glass2); F.box(.04, .23, .08 + .004, .3, .11, .012, P.glass2);
    F.box(.27, 0, -.04, .012, .2, .4, '#b07a4a'); F.box(.26, .2, -.08, .012, .18, .32, '#b07a4a');
    parapet(F, .44, .32, .38, '#d8d4cc'); F.box(-.18, 0, .3, .2, .012, .14, '#d6d0c2');
    if (r(2) < .6) F.box(.25, 0, .28, .16, .012, .1, '#5fd0f2');
  },
  rowhouses(F, r) {
    const roof = pick(['#b8432f', '#5c6670', '#c9663c'], r(9));
    for (let i = 0; i < 3; i++) {
      const x = -.24 + i * .24, wall = pick(P.walls, r(1 + i)), S = sub(F, x, -.04, 1);
      walls(F, x, -.04, .24, .3, .36, wall);
      windows(S, .24, .36, .2, 1, 'f', { w: .07 }); windows(sub(F, x + .055, .14, 1), 0, 0, .06, 1, 'f', { w: .06, h: .07 });
      door(F, x - .05, .14, pick(['#6b4a33', '#2f6fd6', '#3f8a6a', '#b8432f'], r(5 + i)), .06, .13, shade(roof, .9));
      F.box(x, 0, .27, .2, .03, .14, '#4e9e3f');
      if (r(12 + i) < .5) chimney(F, x + .06, .36, -.14, .5);
    }
    windows(sub(F, -.24, -.04, 1), .24, .36, .2, 1, 'l', { w: .07 }); windows(sub(F, .24, -.04, 1), .24, .36, .2, 1, 'r', { w: .07 });
    F.gable(0, .3, -.04, .78, .46, .16, roof, '#f4ead8');
    for (const x of [-.12, .12]) F.gable(x, .312, -.04, .022, .46, .16, shade(roof, .8), '#e6e1d6', { flat: true });
  },
  altbau(F, r) {
    const col = pick(['#f2d7b0', '#f7e3bf', '#e9c8a8', '#dfe8d5', '#f4c9b5'], r(1)), w = .66, d = .5, h = .64;
    F.box(0, 0, 0, w, .17, d, shade(col, .9)); F.box(0, .17, 0, w, h - .17, d, col);
    for (let f = 0; f < 2; f++) { windows(F, w, d, .27 + f * .19, 4, 'f', { w: .07, h: .11, balcony: f === 1 && r(2) < .6 ? '#4a4f58' : null }); windows(F, w, d, .27 + f * .19, 3, 'r', { w: .07, h: .11 }); windows(F, w, d, .27 + f * .19, 4, 'b', { w: .07, h: .11 }); windows(F, w, d, .27 + f * .19, 3, 'l', { w: .07, h: .11 }); F.box(0, .22 + f * .19, d / 2 + .006, w, .015, .012, '#ffffff'); }
    F.box(0, .02, d / 2 + .004, w * .75, .12, .012, P.glass2); awning(F, 0, .16, d / 2, w * .8, pick(P.awn, r(3)));
    F.hip(0, h, 0, w + .04, d + .04, .16, pick(['#5c6670', '#8e3331', '#4d5f7a'], r(4)));
    F.box(-.18, h + .03, .06, .06, .1, .06, '#9e5a45'); F.box(.2, h + .02, .14, .09, .07, .06, col); F.gable(.2, h + .09, .14, .1, .09, .04, '#5c6670', col);
  },
  cafe(F, r) {
    const col = pick(['#f6bd4e', '#f4a3b8', '#7fd0cf', '#f7e3bf'], r(1)), aw = pick(P.awn, r(2));
    F.box(0, 0, -.14, .5, .26, .3, col); parapet(F, .5, .3, .26, shade(col, .85)); F.box(0, 0, -.14, .5, .26, .3, col);
    F.box(0, .02, .01 + .004, .36, .14, .012, P.glass2); awning(F, 0, .2, .01, .48, aw); sign(F, 0, .27, .0, .3, aw[0]);
    F.box(0, 0, .25, .9, .008, .44, '#eadcc0');
    for (const [tx, tz] of [[-.26, .2], [0, .3], [.26, .2]]) { F.cyl(tx, 0, tz, .05, .045, '#ffffff', 8); F.cyl(tx, .045, tz, .005, .1, '#999', 4); F.cone(tx, .145, tz, .1, .04, aw[0], 8); for (const dx of [-.07, .07]) F.box(tx + dx, 0, tz, .03, .03, .03, '#7a5236'); }
  },
  kiosk(F, r) {
    const col = pick(['#f6bd4e', '#7fd0cf', '#e8473f', '#a8d06d'], r(1));
    F.box(0, 0, 0, .26, .2, .2, col); F.box(0, .2, 0, .3, .02, .24, '#ffffff'); awning(F, 0, .17, .1, .26, ['#ffffff', col]);
    F.box(0, .05, .105, .2, .07, .01, P.glass2); F.cyl(.2, 0, .14, .03, .07, '#2b9a43', 6); F.box(-.2, 0, .12, .06, .1, .04, '#e8473f');
    F.box(0, 0, .2, .6, .006, .2, '#e6dfcf');
  },
  farmhouse(F, r) {
    const wall = pick(['#fbefd9', '#f7dfb8', '#f4f0e8'], r(1)), roof = pick(['#b8432f', '#8e3331', '#5c6670'], r(2));
    walls(F, -.14, 0, .36, .3, .34, wall); F.gable(-.14, .3, 0, .42, .42, .18, roof, wall);
    { const S = sub(F, -.14, 0, 1); windows(S, .36, .34, .17, 2, 'f', { skip: (i) => i === 1 }); windows(S, .36, .34, .17, 2, 'l'); windows(S, .36, .34, .33, 1, 'l', { w: .05, h: .055, sill: false }); } door(F, -.06, .17, pick(P.doors, r(5)), .08, .15, shade(roof, .9)); chimney(F, -.22, .38, -.06, .55);
    walls(F, .22, -.04, .36, .26, .3, '#a0522d'); F.gable(.22, .26, -.04, .4, .38, .14, '#5c5f66', '#a0522d');
    F.box(.22, 0, .11 + .004, .16, .18, .012, '#f4ead8');
    for (let i = 0; i < 2; i++) F.cyl(.32 - i * .12, 0, .34, .05, .06, '#e9c46a', 8);
  },
  // ---------- weitere Gebäude ----------
  gas(F, r) {
    const col = pick(['#e8473f', '#2b9a43', '#2f6fd6', '#f2a531'], r(1));
    F.box(0, 0, .02, .9, .006, .9, '#8e939b');
    for (const dx of [-.22, .22]) F.box(dx, 0, .12, .03, .26, .03, '#f4f4f4');
    F.box(0, .26, .12, .62, .05, .34, '#f4f4f4'); F.box(0, .26, .29 + .002, .62, .03, .005, col);
    for (const dx of [-.12, .12]) { F.box(dx, 0, .12, .06, .12, .05, '#f4f4f4'); F.box(dx, .08, .146, .04, .03, .003, col); }
    F.box(0, 0, -.3, .44, .2, .22, '#f7f4ee'); F.box(0, .02, -.19 + .002, .2, .12, .006, P.glass2); F.box(0, .2, -.3, .46, .03, .24, col);
    F.cyl(.38, 0, .38, .012, .4, '#888', 4); F.box(.38, .34, .38, .1, .14, .02, col); F.box(.38, .36, .391, .06, .03, .003, '#fff');
    if (r(2) < .7) car(F, -.22, .3, pick(P.car, r(3)));
  },
  church(F, r) {
    const wall = pick(['#f7f4ee', '#f4ead8', '#ece7dd'], r(1)), roof = pick(['#8e3331', '#5c6670'], r(2));
    F.box(.06, 0, -.06, .32, .34, .62, wall); 
    const Fz = F; // Kirchenschiff: First entlang z
    const a = Fz.T(-.1, .34, .25), b = Fz.T(.22, .34, .25), c = Fz.T(.22, .34, -.37), d = Fz.T(-.1, .34, -.37), r0 = Fz.T(.06, .52, .25), r1 = Fz.T(.06, .52, -.37);
    F.M.quad(a, r0, r1, d, roof); F.M.quad(b, c, r1, r0, shade(roof, .9)); F.M.tri(a, b, r0, wall); F.M.tri(c, d, r1, wall);
    for (let i = 0; i < 3; i++) F.box(.22, .12, -.26 + i * .2, .012, .14, .06, P.glass2);
    F.box(-.22, 0, .18, .18, .62, .18, wall); F.box(-.22, .44, .18 + .092, .06, .08, .01, '#3d6788');
    F.cone(-.22, .62, .18, .14, .34, roof, 4); F.cyl(-.22, .96, .18, .006, .08, '#c9a24a', 4); F.box(-.22, .99, .18, .05, .01, .01, '#c9a24a');
    F.box(-.22, .5, .18 + .092, .05, .05, .006, '#f4f4f4'); door(F, .06, .25, '#6b4a33', .08, .16);
    for (let i = 0; i < 3; i++) F.box(-.38 + i * .06, 0, -.32, .03, .07, .015, '#a9a59c');
  },
  firestation(F, r) {
    F.box(-.06, 0, -.06, .6, .34, .44, '#c0392b', '#d9d4c8'); parapet(F, .6, .44, .34, '#9e2d22');
    for (let i = 0; i < 3; i++) { F.box(-.26 + i * .2, 0, .16 + .004, .16, .22, .012, '#ececec'); for (let j = 1; j < 6; j++) F.box(-.26 + i * .2, j * .036, .16 + .012, .16, .004, .004, '#c9c9c9'); }
    F.box(.32, 0, -.16, .14, .62, .14, '#c0392b'); F.box(.32, .62, -.16, .16, .03, .16, '#9e2d22');
    sign(F, -.06, .26, .16, .3, '#ffffff', '#c0392b');
    F.box(-.06, 0, .32, .7, .008, .3, '#9aa3ab'); van(F, -.1, .34, '#e8473f');
  },
  police(F, r) { B.clinic(F, r, { wall: '#eef3f6', cross: '#2f6fd6' }); F.box(.0, .31, .14, .28, .06, .02, '#2f6fd6'); F.box(0, .325, .152, .2, .025, .004, '#fff'); car(F, .3, .34, '#ffffff'); F.box(.3, .1, .34, .1, .01, .05, '#2f6fd6'); },
  post(F, r) { B.shop(F, r, { col: '#f6d04d', awn: ['#353b45', '#f6d04d'] }); F.box(-.36, 0, .36, .08, .16, .06, '#f6d04d'); F.box(-.36, .16, .36, .09, .02, .07, '#353b45'); },
  supermarket(F, r) {
    const col = pick(['#2b9a43', '#e8473f', '#2f6fd6', '#f2a531'], r(1));
    F.box(0, 0, -.18, .9, .3, .5, '#f4f0e8'); F.box(0, .3, -.18, .92, .03, .52, col);
    F.box(-.15, .02, .07 + .003, .44, .2, .01, P.glass2); F.box(-.15, .24, .07 + .004, .5, .04, .008, col); sign(F, .25, .2, .08, .24, col);
    F.box(0, 0, .28, .92, .006, .4, '#8e939b'); for (let i = 0; i < 5; i++) F.box(-.4 + i * .2, .006, .28, .012, .002, .3, P.line);
    for (let i = 0; i < 4; i++) if (r(2 + i) < .6) car(F, -.3 + i * .2, .28, pick(P.car, r(6 + i)));
    F.box(.38, 0, .1, .1, .08, .06, '#9aa3ab');
  },
  windmill(F, r) {
    F.cyl(0, 0, 0, .18, .5, '#f4ead8', 8, '#f4ead8', .11); F.box(0, .5, 0, .2, .05, .2, '#6b4a33'); F.gable(0, .55, 0, .26, .26, .13, '#8e3331', '#6b4a33');
    const L = .4;
    if (animOn()) anims.push({ kind: 'mill', p: F.T(0, .5, .16), rot: F.rot, s: F.s, a: r(9) * 6 });
    else for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .4, ex = Math.cos(a) * L, ey = Math.sin(a) * L, px = -Math.sin(a) * .1, py = Math.cos(a) * .1;
      const p0 = F.T(0, .5, .16), p1 = F.T(ex, .5 + ey, .17), p2 = F.T(ex + px, .5 + ey + py, .17), p3 = F.T(px * .3, .5 + py * .3, .16);
      F.M.quad(p0, p1, p2, p3, '#f4f4f4'); F.M.quad(p3, p2, p1, p0, '#e6e1d6'); }
    F.box(0, .48, .14, .05, .05, .05, '#6b4a33'); door(F, 0, .17, '#6b4a33', .07, .13);
  },
  greenhouse(F, r) {
    for (let i = 0; i < 2; i++) { const z = -.2 + i * .38; walls(F, 0, z, .8, .12, .3, '#cfeef6'); F.gable(0, .12, z, .8, .3, .1, '#bfe6f2', '#cfeef6', { ox: 0, oz: 0, flat: true }); for (let j = 0; j < 5; j++) F.box(-.36 + j * .18, 0, z + .152, .012, .2, .004, '#ffffff'); }
    for (let j = 0; j < 6; j++) F.box(-.3 + j * .12, 0, .42, .06, .04, .06, pick(['#e8473f', '#f2c14e', '#c58bf0', '#ff9fc0'], r(j)));
  },
  stable(F, r) {
    walls(F, -.12, -.2, .6, .24, .3, '#a0522d'); F.gable(-.12, .24, -.2, .66, .38, .12, '#5c5f66', '#a0522d');
    for (let i = 0; i < 4; i++) F.box(-.36 + i * .16, 0, -.05 + .004, .1, .14, .01, '#6b4a33');
    for (let i = 0; i < 6; i++) { F.box(-.42 + i * .17, 0, .42, .015, .08, .015, '#ffffff'); F.box(.44, 0, -.0 + i * .08, .015, .08, .015, '#ffffff'); }
    F.box(0, .05, .42, .86, .012, .008, '#ffffff'); F.box(.44, .05, .2, .008, .012, .42, '#ffffff');
    for (let i = 0; i < 2; i++) { const hx = -.2 + i * .3, hz = .2 + i * .05, col = pick(['#7a4f32', '#3b2a1e', '#e9e1cf'], r(i)); noSnow(() => { F.box(hx, .06, hz, .16, .07, .05, col); F.box(hx + .09, .1, hz, .05, .05, .04, col); for (const dx of [-.06, .06]) F.box(hx + dx, 0, hz, .02, .06, .03, col); }); }
  },
  vineyard(F, r) { for (let i = 0; i < 6; i++) { F.box(-.4 + i * .16, 0, .05, .04, .1, .8, '#5aa63f'); F.box(-.4 + i * .16, 0, .05, .06, .006, .82, '#8b5e3c'); } { B.house(sub(F, -.28, -.3, .55), r, { wall: '#f7dfb8', roof: '#b8432f' }); } },
  sports(F, r) {
    F.box(0, 0, 0, .94, .008, .7, '#5aa63f'); for (let i = 0; i < 4; i++) F.box(-.35 + i * .23, .008, 0, .11, .002, .7, '#62b047');
    F.box(0, .01, .34, .9, .002, .012, '#fff'); F.box(0, .01, -.34, .9, .002, .012, '#fff'); F.box(-.45, .01, 0, .012, .002, .7, '#fff'); F.box(.45, .01, 0, .012, .002, .7, '#fff'); F.box(0, .01, 0, .012, .002, .7, '#fff');
    for (const sx of [-1, 1]) { const gx = sx * .44; F.box(gx, 0, -.09, .012, .08, .012, '#fff'); F.box(gx, 0, .09, .012, .08, .012, '#fff'); F.box(gx, .08, 0, .012, .012, .19, '#fff'); F.box(gx + sx * .04, .0, 0, .06, .002, .19, '#d9d9d9'); }
    F.box(0, 0, .44, .5, .06, .08, '#9aa3ab'); for (let i = 0; i < 6; i++) F.box(-.2 + i * .08, .06, .44, .03, .04, .03, pick(P.shirt, r(i)));
  },
  tennis(F, r) {
    F.box(0, 0, 0, .9, .01, .6, '#c8643c'); F.box(0, .01, 0, .8, .002, .5, '#d97a4f');
    for (const z of [-.25, .25]) F.box(0, .012, z, .8, .002, .01, '#fff'); for (const x of [-.4, .4]) F.box(x, .012, 0, .01, .002, .5, '#fff');
    F.box(0, 0, 0, .012, .05, .56, '#ffffff'); for (const [x, z] of [[-.45, -.3], [.45, -.3], [-.45, .3], [.45, .3]]) F.box(x, 0, z, .012, .18, .012, '#3f8a6a');
    F.box(0, .1, -.3, .9, .08, .004, '#3f8a6a');
  },
  pool(F, r) {
    F.box(0, 0, 0, .94, .01, .94, '#e9eef2'); F.box(-.1, .01, -.05, .6, .012, .5, '#5fd0f2'); for (let i = 1; i < 4; i++) F.box(-.1, .023, -.3 + i * .125, .6, .002, .008, '#ffffff');
    F.box(.36, 0, -.3, .12, .2, .2, '#f4ead8'); F.box(.36, .2, -.3, .14, .02, .22, '#2f6fd6');
    for (let i = 0; i < 3; i++) { F.box(-.3 + i * .2, .01, .36, .1, .02, .05, '#f4f4f4'); F.cone(-.3 + i * .2, .14, .4, .08, .03, pick(['#e8473f', '#f2a531', '#2f6fd6'], r(i)), 8); F.cyl(-.3 + i * .2, 0, .4, .005, .14, '#999', 4); }
    F.box(.1, .03, .2, .1, .14, .01, '#ffffff');
  },
  parkhaus(F, r) {
    const col = pick(['#c9cdd2', '#d8d2c4'], r(1));
    for (let f = 0; f < 3; f++) { const y = f * .17; F.box(0, y, 0, .8, .035, .7, col); F.box(0, y + .035, .35, .8, .045, .012, '#2f6fd6'); F.box(0, y + .035, -.35, .8, .045, .012, '#2f6fd6'); F.box(.4, y + .035, 0, .012, .045, .7, '#2f6fd6');
      for (const [x, z] of [[-.38, -.33], [.38, -.33], [-.38, .33], [.38, .33], [0, .33], [0, -.33]]) F.box(x, y, z, .04, .17, .04, col);
      for (let i = 0; i < 4; i++) if (r(f * 4 + i) < .65) { const c = pick(P.car, r(20 + f * 4 + i)); F.box(-.28 + i * .19, y + .045, .12, .1, .05, .17, c, shade(c, 1.1)); } }
    F.box(0, .51, 0, .82, .03, .72, shade(col, .9)); F.box(-.42, 0, .25, .03, .54, .14, '#2f6fd6'); F.box(-.437, .4, .25, .004, .09, .09, '#ffffff');
  },
  bank(F, r) {
    const wall = '#f4f0e8';
    F.box(0, 0, -.06, .68, .06, .5, '#d9d4c8'); F.box(0, .06, -.1, .62, .34, .4, wall);
    for (let i = 0; i < 5; i++) F.cyl(-.24 + i * .12, .06, .15, .025, .32, '#ffffff', 8);
    { const a = F.T(-.31, .4, .19), b = F.T(.31, .4, .19), t = F.T(0, .52, .19); F.M.tri(a, b, t, '#ffffff'); }
    F.box(0, .38, .02, .66, .04, .36, '#ece7dd'); F.gable(0, .42, -.1, .66, .44, .1, pick(['#3f8a6a', '#5c6670', '#4f74a8'], r(1)), '#ffffff');
    door(F, 0, .1, '#6b4a33', .09, .18); F.box(0, 0, .26, .4, .03, .08, '#d9d4c8');
  },
  kita(F, r) {
    const cols = ['#f6bd4e', '#7fd0cf', '#f4a3b8', '#a8d06d'];
    F.box(-.1, 0, -.18, .6, .22, .3, cols[Math.floor(r(1) * 4)]); F.gable(-.1, .22, -.18, .66, .38, .12, '#e8473f', '#fff');
    windows(sub(F, -.1, -.18, 1), .6, .3, .12, 3, 'f', { w: .08, h: .08 }); door(F, .1, -.03, '#2f6fd6', .07, .13);
    F.box(0, 0, .26, .9, .006, .4, '#e9c98f'); F.box(-.25, 0, .25, .2, .03, .2, '#d9b070');
    F.box(.2, 0, .25, .08, .14, .08, '#2f6fd6'); { const a = F.T(.16, .14, .29), b = F.T(.24, .14, .29), c = F.T(.24, 0, .44), d = F.T(.16, 0, .44); F.M.quad(a, b, c, d, '#f2c14e'); }
    for (let i = 0; i < 8; i++) F.box(-.44 + i * .125, 0, .46, .012, .07, .012, '#ffffff');
  },
  library(F, r) { B.bank(F, r); F.box(.0, .22, .2, .2, .04, .01, '#3d6788'); },
  carwash(F, r) { F.box(0, 0, .02, .9, .006, .9, '#8e939b'); F.box(0, 0, -.1, .5, .26, .4, '#e3eef4'); F.box(0, 0, .1 + .004, .3, .2, .01, '#2f6fd6'); for (let i = 0; i < 4; i++) F.box(-.1 + i * .07, .04, .12, .03, .12, .01, pick(['#e8473f', '#2f6fd6', '#f2c14e'], i / 4)); sign(F, 0, .26, .1, .3, '#2f6fd6'); car(F, -.25, .32, pick(P.car, r(2))); },
  solar(F, r) { for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const x = -.3 + j * .4, z = -.32 + i * .2; F.box(x, 0, z, .02, .06, .02, '#888'); const a = F.T(x - .17, .05, z - .06), b = F.T(x + .17, .05, z - .06), c = F.T(x + .17, .12, z + .06), d = F.T(x - .17, .12, z + .06); F.M.quad(a, b, c, d, '#2a4f7a'); F.M.quad(d, c, b, a, '#2a4f7a'); } },
  turbine(F, r) {
    F.cyl(0, 0, 0, .05, 1.1, '#f4f4f4', 8, '#f4f4f4', .03); F.box(0, 1.08, .02, .06, .06, .14, '#f4f4f4');
    if (animOn()) { anims.push({ kind: 'turbine', p: F.T(0, 1.11, .1), rot: F.rot, s: F.s, a: r(9) * 6 }); return; }
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + .3, ex = Math.cos(a) * .5, ey = Math.sin(a) * .5; const p0 = F.T(0, 1.11, .1), p1 = F.T(ex, 1.11 + ey, .1), p2 = F.T(ex * .3 - Math.sin(a) * .04, 1.11 + ey * .3 + Math.cos(a) * .04, .1); F.M.tri(p0, p1, p2, '#ffffff'); F.M.tri(p2, p1, p0, '#e9eef2'); }
  },
  watertower(F, r) { for (const [x, z] of [[-.08, -.08], [.08, -.08], [-.08, .08], [.08, .08]]) F.box(x, 0, z, .03, .5, .03, '#9aa3ab'); F.cyl(0, .46, 0, .16, .28, '#e9eef2', 10, '#5c6670'); F.cyl(0, .58, 0, .162, .04, '#4f8fd0', 10); F.cone(0, .741, 0, .17, .1, '#5c6670', 10); },
  camping(F, r) { for (let i = 0; i < 4; i++) { const tx = -.3 + (i % 2) * .5, tz = -.2 + Math.floor(i / 2) * .4, col = pick(['#e8473f', '#2f6fd6', '#f2a531', '#3aa365'], r(i)); F.cone(tx, 0, tz, .12, .14, col, 4); } F.box(.25, 0, .3, .26, .12, .12, '#ffffff'); F.box(.25, .02, .36 + .002, .1, .05, .004, P.glass2); F.cyl(-.05, 0, .05, .04, .02, '#6b4a33', 6); },
  boathouse(F, r) {
    const col = pick(['#cfa77a', '#e9e1cf', '#b9d3e6'], r(1));
    walls(F, 0, -.15, .52, .24, .34, col); F.gable(0, .24, -.15, .58, .42, .12, pick(['#3f5a6b', '#8e3331', '#4f6b8a'], r(2)), col);
    F.box(0, 0, .02 + .004, .24, .16, .01, '#6b4a33'); F.box(0, 0, .26, .7, .02, .28, '#a8714e');
    for (let i = 0; i < 3; i++) { F.box(-.2 + i * .2, .02, .32, .07, .04, .16, pick(['#ffffff', '#e8473f', '#2f6fd6'], r(3 + i))); }
    F.cyl(.3, 0, -.38, .006, .4, '#999', 4); F.box(.33, .34, -.38, .06, .04, .005, '#2f6fd6');
  },
  powerplant(F, r) { // Kraftwerk: alles innerhalb des Grundstücks (±.37 bei SC 1.3)
    F.box(0, 0, 0, .74, .008, .74, '#c9c2b4');
    // Kühlturm mit hyperbolischer Form aus Kegelstümpfen
    const tx = -.17, tz = -.17, H = .56, prof = (t) => .085 * Math.sqrt(1 + Math.pow((t - .7) / .32, 2));
    for (let k = 0; k < 7; k++) { const t0 = k / 7, t1 = (k + 1) / 7; F.cyl(tx, .008 + t0 * H, tz, prof(t0) * 1.15, (t1 - t0) * H, shade('#e3ddd0', .93 + k * .015), 14, '#8e8a80', prof(t1) * 1.15); }
    F.cyl(tx, .008 + H, tz, prof(1) * 1.15 - .012, .004, '#6f6a60', 14);
    smoke(F, tx, H + .03, tz, .1, () => { for (let k = 0; k < 3; k++) F.blob(tx + (k - 1) * .03, H + .1 + k * .08, tz - k * .02, .1 - k * .015, '#ffffff', 11 + k, .75); });
    // Maschinenhaus mit Fensterband und Schornstein
    F.box(.16, 0, -.06, .36, .28, .46, '#dfe3e6'); F.box(.16, .28, -.06, .37, .02, .47, '#9aa3ab');
    F.box(.16, .19, .17 + .004, .36, .05, .006, P.glass2); F.box(.16, .19, -.06, .004 + .36, .05, .47, P.glass2, '#9aa3ab');
    F.box(.06, 0, .17 + .006, .12, .14, .012, '#9aa3ab'); F.box(.16, .12, .17 + .006, .36, .02, .008, '#f2a531');
    F.cyl(.28, .3, -.22, .035, .44, '#f4f4f4', 8); for (let k = 0; k < 2; k++) F.cyl(.28, .5 + k * .16, -.22, .04, .04, '#e8473f', 8);
    // Umspannwerk vorn
    F.box(-.17, 0, .22, .34, .006, .24, '#a9a59c');
    for (let i = 0; i < 3; i++) { F.box(-.27 + i * .1, 0, .2, .06, .07, .05, '#7d868f'); F.cyl(-.27 + i * .1, .07, .2, .01, .04, '#d9d9d9', 5); }
    for (const x of [-.32, -.02]) { F.box(x, 0, .32, .015, .22, .015, '#9aa3ab'); } F.box(-.17, .2, .32, .32, .012, .012, '#9aa3ab');
    for (let i = 0; i < 8; i++) F.box(-.36 + i * .1, 0, .37, .008, .06, .008, '#9aa3ab'); F.box(0, .05, .37, .74, .006, .006, '#9aa3ab');
  },

  tanks(F, r) { // Tanklager: Tanks mit Dachkegel, Ringen, Leiter, Rohrleitung, Pumpenhaus und Zaun
    const col = pick(['#e9eef2', '#f4f0e8', '#dfe4e8'], r(1)), band = pick(['#e8473f', '#2f6fd6', '#3aa365', '#f2a531'], r(2)), n = 2 + Math.floor(r(3) * 2);
    F.box(0, 0, 0, .74, .006, .74, '#bdb7ab');
    const spots = n === 2 ? [[-.16, -.12, .15], [.16, .08, .13]] : [[-.2, -.18, .12], [.14, -.16, .11], [-.06, .14, .12]];
    for (const [x, z, R] of spots) {
      const h = .2 + R;
      F.cyl(x, .006, z, R + .025, .03, '#9a958a', 14, '#a9a59c'); // Auffangwanne
      F.cyl(x, .036, z, R, h, col, 14, shade(col, .9)); F.cyl(x, .036 + h * .72, z, R + .003, .03, band, 14, band);
      for (let k = 1; k < 3; k++) F.cyl(x, .036 + h * k * .3, z, R + .002, .006, shade(col, .85), 14);
      F.cone(x, .036 + h, z, R, .05, shade(col, .82), 14);
      F.box(x + R * .7, .036, z + R * .7, .012, h + .02, .012, '#7d868f'); F.box(x + R * .7, .036 + h + .02, z + R * .7, .05, .006, .05, '#7d868f');
    }
    F.box(0, .06, .3, .62, .02, .02, '#7d868f'); for (const [x] of spots) F.box(x, .06, .17, .02, .02, .26, '#7d868f');
    F.box(.27, 0, .27, .14, .12, .12, '#e9e1cf'); F.box(.27, .12, .27, .16, .015, .14, band);
    for (let i = 0; i < 8; i++) F.box(-.36 + i * .1, 0, .37, .008, .07, .008, '#9aa3ab'); F.box(0, .06, .37, .74, .006, .006, '#9aa3ab');
  },
  // ---------- noch mehr Branchen ----------
  shipyard(F, r) { // Bootswerft
    const col = pick(['#c9d6df', '#e9e1cf', '#b7c4cf'], r(1));
    walls(F, 0, -.2, .7, .32, .4, col); F.gable(0, .32, -.2, .76, .46, .12, pick(['#4d5f7a', '#8e3331'], r(2)), col); F.box(0, 0, 0 + .004, .4, .28, .012, '#353b45');
    F.box(0, 0, .26, .3, .015, .44, '#a8714e'); F.box(0, .04, .22, .14, .1, .34, '#ffffff', '#e9e1cf'); F.box(0, .14, .18, .08, .06, .12, '#f4f4f4'); F.cyl(0, .14, .26, .006, .3, '#999', 4);
    for (const dx of [-.09, .09]) F.box(dx, 0, .22, .02, .05, .3, '#6b4a33');
  },
  fishery(F, r) {
    F.box(0, 0, 0, .94, .006, .94, P.sand);
    for (let i = 0; i < 3; i++) { const x = -.28 + i * .28; F.box(x, 0, .12, .22, .012, .5, '#c9b27e'); F.box(x, .008, .12, .18, .008, .46, '#3fb6f2'); }
    walls(F, -.1, -.32, .4, .2, .2, '#a8714e'); F.gable(-.1, .2, -.32, .44, .26, .08, '#3f5a6b', '#a8714e'); F.box(.3, 0, -.32, .14, .1, .12, '#e9eef2');
    F.box(.3, .1, -.32, .1, .004, .02, '#2f6fd6');
  },
  steelworks(F, r) { // Stahlwerk
    F.box(0, 0, 0, .94, .006, .94, '#9a958a');
    walls(F, .12, -.2, .6, .32, .36, '#7d868f'); F.gable(.12, .32, -.2, .64, .4, .08, '#5c6670', '#7d868f');
    F.cyl(-.28, 0, -.12, .12, .62, '#5c5f66', 10, '#444', .08); F.cyl(-.28, .62, -.12, .05, .12, '#b5654a', 8);
    F.box(-.28, .1, .06, .03, .03, .3, '#353b45');
    for (let i = 0; i < 2; i++) { F.cyl(.3 - i * .18, .32, -.32, .035, .4, '#b5654a', 8); F.cyl(.3 - i * .18, .62, -.32, .042, .04, '#f4f4f4', 8); }
    F.box(0, .02, .3, .3, .05, .14, '#e86a2a', '#ffb347'); F.box(.32, 0, .3, .18, .08, .14, '#353b45');
  },
  chemical(F, r) {
    F.box(0, 0, 0, .94, .006, .94, '#b9b4a8');
    for (let i = 0; i < 3; i++) { const x = -.3 + i * .14, h = .5 + (i % 2) * .2; F.cyl(x, 0, -.22, .045, h, '#e9eef2', 8); for (let k = 1; k < 4; k++) F.cyl(x, k * h / 4, -.22, .052, .015, '#9aa3ab', 8); }
    F.blob(.22, .13, -.2, .13, '#f4f4f4', 7, 1); for (const [x, z] of [[.14, -.28], [.3, -.28], [.14, -.12], [.3, -.12]]) F.box(x, 0, z, .02, .1, .02, '#9aa3ab');
    F.box(0, .2, 0, .7, .025, .025, '#e8473f'); F.box(0, .25, .04, .7, .025, .025, '#f2a531'); F.box(-.35, 0, 0, .025, .22, .025, '#9aa3ab'); F.box(.35, 0, 0, .025, .27, .025, '#9aa3ab');
    F.box(-.1, 0, .28, .5, .2, .24, '#e9e1cf'); F.box(-.1, .2, .28, .52, .02, .26, '#1f8a8a'); windows(sub(F, -.1, .28, 1), .5, .24, .12, 4, 'f');
  },
  papermill(F, r) {
    B.warehouse(sub(F, -.08, -.08, .9), r, { w: .8, d: .5, h: .3, roof: 2, col: '#e9e1cf' });
    F.cyl(.38, 0, -.35, .05, .8, '#e9eef2', 8); smoke(F, .38, .82, -.35, .07, () => { F.blob(.38, .9, -.35, .08, '#ffffff', 3, .8); F.blob(.42, 1, -.33, .06, '#ffffff', 4, .8); });
    for (let i = 0; i < 4; i++) F.cyl(-.3 + i * .14, 0, .38, .05, .1, '#f7f4ee', 10, '#e9e1cf');
  },
  printshop(F, r) {
    F.box(0, 0, -.1, .76, .26, .46, '#f4f0e8'); parapet(sub(F, 0, -.1, 1), .76, .46, .26, '#d9d4c8');
    ['#29b6e8', '#e8358f', '#f6d02f', '#353b45'].forEach((c, i) => F.box(-.27 + i * .18, .14, .13 + .004, .18, .06, .008, c));
    F.box(-.2, 0, .13 + .006, .2, .12, .012, P.glass2); F.box(.2, 0, .13 + .006, .16, .14, .012, '#9aa3ab'); roofUnits(F, .6, .3, .26, r(3) * 1e3);
    F.box(0, 0, .34, .9, .006, .22, '#bdb7ab'); for (let i = 0; i < 3; i++) pallets(F, -.3 + i * .14, .34, r(4 + i));
  },
  hightech(F, r) { // Maschinenbau, Robotik, Medizintechnik
    const accent = pick(['#2f6fd6', '#1f8a8a', '#e8473f', '#8d4bd1', '#f2a531'], r(1)), col = pick(['#eef1f4', '#dfe4e8', '#f4f0e8'], r(2));
    F.box(.08, 0, -.14, .66, .26, .44, col); F.box(.08, .26, -.14, .67, .02, .45, shade(col, .9));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const x = -.1 + i * .18, z = -.26 + j * .2, a = F.T(x - .07, .28, z - .06), b = F.T(x + .07, .28, z - .06), c = F.T(x + .07, .33, z + .06), d = F.T(x - .07, .33, z + .06); F.M.quad(a, b, c, d, '#2a4f7a'); }
    F.box(-.3, 0, .1, .26, .34, .22, P.glass2, '#f4f4f4'); F.box(-.3, .34, .1, .28, .03, .24, accent); for (let i = 1; i < 4; i++) F.box(-.3, i * .085, .1, .265, .01, .225, '#ffffff');
    F.box(.08, .18, .08 + .004, .66, .04, .006, accent); F.box(.25, 0, .08 + .006, .18, .14, .012, '#9aa3ab');
    F.box(0, 0, .34, .9, .006, .2, '#bdb7ab'); for (let i = 0; i < 3; i++) if (r(5 + i) < .7) car(F, -.05 + i * .16, .34, pick(P.car, r(9 + i)));
  },
  pharma(F, r) {
    const accent = pick(['#3aa365', '#2f6fd6', '#1f8a8a'], r(1));
    F.box(-.18, 0, -.15, .44, .42, .34, '#f7f9fb'); F.box(.26, 0, -.05, .34, .26, .5, '#eef3f6');
    for (let i = 0; i < 4; i++) F.box(-.18, .08 + i * .09, .02 + .004, .44, .04, .006, P.glass2); F.box(.26, .12, .2 + .004, .34, .05, .006, P.glass2);
    F.box(-.18, .42, -.15, .45, .02, .35, accent); F.box(.04, .2, -.12, .1, .06, .12, '#dfe4e8');
    roofUnits(F, .3, .4, .26, r(2) * 1e3); F.box(-.2, 0, .32, .5, .006, .2, '#e6e1d6'); F.cyl(-.36, 0, .34, .008, .4, '#bbb', 4); F.box(-.33, .32, .34, .06, .05, .006, accent);
  },
  townhall(F, r) { // Rathaus
    const wall = pick(['#f4ead8', '#f7dfb8', '#efe0c8'], r(1)), roof = pick(['#8e3331', '#5c6670', '#b8432f'], r(2));
    walls(F, 0, -.1, .76, .34, .4, wall); F.gable(0, .34, -.1, .82, .48, .16, roof, wall);
    { const S = sub(F, 0, -.1, 1); windows(S, .76, .4, .24, 6, 'f', { w: .06, h: .08 }); } windows(sub(F, 0, -.1, 1), .76, .4, .1, 6, 'f', { w: .06, h: .07, skip: (i) => i === 2 || i === 3 });
    F.box(0, 0, .1 + .002, .2, .2, .02, '#d9d4c8'); door(F, 0, .1, '#6b4a33', .1, .16);
    F.box(0, .34, -.02, .16, .36, .16, wall); F.box(0, .58, .061, .09, .09, .005, '#ffffff'); F.box(0, .62, .064, .006, .04, .003, '#353b45');
    F.cone(0, .7, -.02, .12, .22, roof, 4); F.cyl(.26, 0, .32, .008, .5, '#999', 4); F.box(.29, .42, .32, .07, .05, .005, '#2f6fd6');
    F.box(0, 0, .3, .76, .006, .24, '#d9d0bd'); F.cyl(-.2, 0, .3, .07, .04, '#cfc8b8', 10, '#5fd0f2');
  },
  boutique(F, r, o = {}) { // kleiner Laden mit Wohnung darüber
    const wall = o.wall || pick(P.shop.concat(['#f4f0e8', '#e3eef4']), r(1)), aw = o.awn || pick(P.awn, r(2));
    F.box(0, 0, -.06, .5, .44, .4, wall); F.box(0, .44, -.06, .52, .03, .42, shade(wall, .85));
    F.box(0, .02, .14 + .004, .36, .16, .01, P.glass2); F.box(0, .2, .2, .42, .015, .1, aw[0]); for (let i = 0; i < 4; i++) F.box(-.16 + i * .1, .2, .2, .05, .016, .101, aw[1]);
    windows(sub(F, 0, -.06, 1), .5, .4, .32, 2, 'f'); windows(sub(F, 0, -.06, 1), .5, .4, .32, 2, 'r'); sign(F, 0, .24, .15, .3, o.sign || pick(['#353b45', '#c9a24a', '#e8473f', '#2f6fd6', '#8d4bd1'], r(3)));
    if (r(4) < .6) for (let i = 0; i < 2; i++) F.blob(-.2 + i * .4, .05, .3, .045, '#5aa63f', i * 9, 1);
  },
  dairy(F, r) { // Hofkäserei, Molkerei
    B.farmhouse(F, r); F.cyl(.4, 0, -.3, .08, .26, '#e9eef2', 10, '#dfe4e8'); F.box(.4, .26, -.3, .1, .02, .1, '#9aa3ab');
    for (let i = 0; i < 2; i++) { const x = -.3 + i * .18, z = .34; F.box(x, .05, z, .14, .07, .06, '#ffffff'); F.box(x - .03, .07, z + .001, .04, .04, .062, '#353b45'); F.box(x + .08, .08, z, .05, .05, .045, '#ffffff'); for (const dx of [-.05, .05]) F.box(x + dx, 0, z, .02, .05, .03, '#ffffff'); }
  },
  forestry(F, r) {
    F.box(0, 0, 0, .94, .006, .94, '#b9a27e'); B.lumber(sub(F, .05, -.05, .9), r);
    for (let i = 0; i < 4; i++) tree(F, -.4 + i * .27, -.42, (k) => r(20 + i * 3 + k), 'pine');
  },
  forge(F, r) { // Schmiede
    const stone = pick(['#bdb7a8', '#a9a59c', '#c9c2b4'], r(1));
    walls(F, -.06, -.08, .48, .26, .36, stone); F.gable(-.06, .26, -.08, .54, .42, .12, '#5c5f66', stone);
    F.box(-.06, 0, .1 + .006, .16, .16, .012, '#e86a2a'); F.box(.12, .1, .1 + .004, .08, .06, .01, P.win);
    F.box(.12, .26, -.18, .08, .26, .08, '#8e8a80'); smoke(F, .12, .53, -.18, .045, () => F.blob(.12, .58, -.18, .05, '#d9d9d9', 5, .8), '#d9d9d9');
    F.box(.3, 0, .26, .12, .08, .06, '#353b45'); F.box(.3, .08, .26, .16, .02, .05, '#353b45');
  },
  datacenter(F, r) { // Rechenzentrum: flacher grauer Block, Kühlgeräte auf dem Dach, Notstrom, Zaun, nachts blaues Lichtband
    const wall = pick(['#d9dde2', '#cfd4da', '#e2e4e6'], r(1)), acc = pick(['#2f6fd6', '#1f8a8a', '#7a4fd1'], r(2));
    F.box(-.04, 0, -.04, .62, .26, .5, wall, '#b8bec6'); F.box(-.04, .26, -.04, .63, .015, .51, '#9aa3ab');
    F.box(-.04, .19, .21 + .004, .62, .012, .006, acc);
    GLOW = .03; for (let i = 0; i < 5; i++) F.box(-.3 + i * .13, .1, .21 + .006, .08, .05, .006, '#3d6788'); GLOW = 0;
    door(F, .2, .21, '#6b7280', .08, .14);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const x = -.26 + i * .2, z = -.18 + j * .2; F.box(x, .275, z, .13, .05, .13, '#eef0f2'); F.cyl(x, .325, z, .045, .006, '#4a4f58', 10); }
    F.box(.36, 0, -.2, .1, .12, .2, '#dfe4e8'); F.box(.36, .12, -.13, .025, .06, .025, '#4a4f58'); // Notstromaggregat
    for (const x of [-.38, .38]) F.box(x, 0, .02, .006, .1, .74, '#9aa3ab'); F.box(0, 0, -.36, .76, .1, .006, '#9aa3ab'); // Zaun
  },
  radiomast(F, r) { // Funkmast: Gittermast mit Antennen und rotem Licht
    F.box(0, 0, 0, .3, .008, .3, '#c9c2b4'); F.box(.1, 0, .1, .08, .08, .06, '#dfe4e8');
    const H = 1.25, legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]], w = (y) => .07 * (1 - y / H) + .015;
    for (const [sx, sz] of legs) { const a = F.T(sx * w(0), 0, sz * w(0)), b = F.T(sx * w(H), H, sz * w(H)), a2 = F.T(sx * w(0) + .012, 0, sz * w(0)), b2 = F.T(sx * w(H) + .012, H, sz * w(H)); F.M.quad(a, a2, b2, b, '#c7ccd2'); F.M.quad(b, b2, a2, a, '#aab1b9'); }
    for (let k = 1; k < 6; k++) { const y = k * H / 6; F.box(0, y, 0, w(y) * 2 + .012, .008, w(y) * 2 + .012, '#b8bec6'); }
    for (const [sx, sz] of legs) F.box(sx * .03, H * .78, sz * .03, sx ? .015 : .015, .12, .015, '#f4f6f8');
    F.cyl(0, H, 0, .006, .15, '#9aa3ab', 4); GLOW = .012; F.box(0, H + .15, 0, .03, .03, .03, '#e8473f'); GLOW = 0;
    F.blob(.05, H * .6, .04, .04, '#f4f6f8', 3, .45);
  },
  research(F, r) { // Labor, Forschungsinstitut
    const col = pick(['#f4f6f8', '#e3eef4', '#f4f0e8'], r(1)), accent = pick(['#2f6fd6', '#1f8a8a', '#8d4bd1'], r(2));
    F.box(-.08, 0, -.08, .62, .3, .4, col); for (let i = 0; i < 3; i++) F.box(-.08, .06 + i * .08, .12 + .004, .62, .04, .006, P.glass2);
    F.box(-.08, .3, -.08, .63, .02, .41, accent); F.cyl(.12, .32, -.12, .12, .06, '#dfe4e8', 12); F.blob(.12, .38, -.12, .12, '#f4f6f8', 2, .8); F.box(.12, .42, -.02, .04, .1, .04, '#353b45');
    F.box(-.3, .32, -.16, .03, .3, .03, '#9aa3ab'); F.box(-.3, .6, -.16, .14, .01, .006, '#9aa3ab');
    F.box(0, 0, .3, .9, .006, .24, '#d9d4c8'); tree(F, -.35, .32, (k) => r(10 + k), 'round'); tree(F, .35, .32, (k) => r(20 + k), 'round');
  },
  restaurant(F, r) { // Seerestaurant mit Terrasse
    const wall = pick(['#f4ead8', '#e3eef4', '#cfa77a'], r(1));
    walls(F, -.1, -.18, .5, .26, .34, wall); F.gable(-.1, .26, -.18, .56, .42, .12, pick(['#3f5a6b', '#8e3331', '#3f8a6a'], r(2)), wall);
    F.box(-.1, .04, -.01 + .004, .4, .14, .01, P.glass2);
    F.box(0, 0, .24, .9, .03, .4, '#a8714e'); for (let i = 0; i < 3; i++) { const x = -.3 + i * .3; F.box(x, .03, .24, .1, .05, .1, '#ffffff'); F.cyl(x, .03, .24, .006, .18, '#999', 4); F.cone(x, .2, .24, .1, .04, pick(['#e8473f', '#f2a531', '#2f6fd6', '#ffffff'], r(3 + i)), 8); }
    for (let i = 0; i < 9; i++) F.box(-.44 + i * .11, .03, .44, .012, .06, .012, '#ffffff');
  },
  contractor(F, r) { // Bauunternehmen, Lohnunternehmen
    const col = pick(['#f2c14e', '#e8473f', '#3aa365'], r(1));
    F.box(0, 0, 0, .94, .006, .94, '#b9a27e');
    F.box(-.18, 0, -.24, .5, .24, .34, '#c9cdd2'); F.box(-.18, .24, -.24, .54, .03, .38, col); F.box(-.18, 0, -.07 + .006, .38, .2, .012, '#353b45');
    // Bagger
    const x = .25, z = .2; F.box(x, 0, z, .14, .04, .2, '#353b45'); F.box(x, .04, z, .14, .1, .14, col); F.box(x + .03, .14, z + .02, .07, .06, .07, P.glass);
    { const a = F.T(x - .02, .12, z + .07), b = F.T(x + .02, .12, z + .07), c = F.T(x + .02, .2, z + .25), d = F.T(x - .02, .2, z + .25); F.M.quad(a, b, c, d, col); F.M.quad(d, c, b, a, col); } F.box(x, .06, z + .27, .08, .08, .06, '#555');
    F.cone(-.25, 0, .25, .15, .1, '#d9c79a', 8); F.box(.3, 0, -.3, .2, .1, .14, '#e9e1cf');
  },
  fitness(F, r) {
    const accent = pick(['#e8473f', '#f2a531', '#8d4bd1', '#1f8a8a'], r(1));
    F.box(0, 0, -.1, .7, .3, .44, '#353b45'); F.box(0, .03, .12 + .004, .62, .2, .01, P.glass2); F.box(0, .25, .12 + .006, .7, .05, .008, accent);
    for (let i = 0; i < 4; i++) F.box(-.24 + i * .16, .04, .14, .06, .1, .01, '#f4f4f4'); F.box(0, .3, -.1, .71, .02, .45, accent);
    F.box(0, 0, .34, .9, .006, .22, '#8e939b'); for (let i = 0; i < 3; i++) if (r(2 + i) < .7) car(F, -.2 + i * .2, .34, pick(P.car, r(6 + i)));
  },
  holiday(F, r) { // Ferienwohnungen: kleine Holzhäuschen
    for (let i = 0; i < 3; i++) { const x = -.3 + i * .3, z = -.12 + (i % 2) * .2, wood = pick(['#cfa77a', '#b98257', '#e9e1cf', '#9ec3d6'], r(i));
      F.box(x, 0, z, .2, .14, .2, wood); F.gable(x, .14, z, .24, .24, .1, pick(['#3f5a6b', '#8e3331', '#3f8a6a'], r(5 + i)), wood); F.box(x, 0, z + .1 + .004, .06, .1, .01, '#6b4a33'); F.box(x, 0, z + .16, .2, .02, .1, '#a8714e'); }
    F.cyl(.3, 0, .34, .1, .012, '#e9eef2', 12, '#5fd0f2'); tree(F, -.38, .34, (k) => r(20 + k), 'round');
  },
  lhouse(F, r) { // Haus mit Anbau: der Anbau steht vorn quer vor dem Haupthaus, sein Dach läuft unter dem Hauptdach aus
    const wall = pick(P.walls, r(1)), roof = pick(P.roofs, r(2)), h = .3, w = .6, d = .3, z0 = -.13, rh = .17;
    walls(F, 0, z0, w, h, d, wall); F.gable(0, h, z0, w + .07, d + .1, rh, roof, wall);
    const wx = .14, ww = .22, wz0 = z0 - .02, wz1 = .2, wl = wz1 - wz0, wzc = (wz0 + wz1) / 2, wh = .24;
    walls(F, wx, wzc, ww, wh, wl, wall);
    const q = F.T(wx, 0, wzc), S2 = frame(F.M, q[0], q[2], F.rot + Math.PI / 2, F.s, q[1]);
    S2.gable(0, wh, 0, wl + .05, ww + .08, .12, roof, wall);
    const S = sub(F, 0, z0, 1), zf = z0 + d / 2;
    windows(sub(F, -.2, zf, 1), 0, 0, .17, 1, 'f', { w: .07 }); door(F, -.06, zf, pick(P.doors, r(7)), .08, .16, shade(roof, .9));
    windows(S, w, d, .17, 3, 'b'); windows(S, w, d, .17, 1, 'l'); windows(S, w, d, h + .05, 1, 'l', { w: .05, h: .055, sill: false });
    windows(sub(F, wx, wz1, 1), 0, 0, .13, 1, 'f', { w: .09 }); windows(sub(F, wx, wzc + .04, 1), ww, wl - .08, .13, 1, 'r', { w: .07 });
    windows(sub(F, wx, wz1, 1), 0, 0, wh + .018, 1, 'f', { w: .04, h: .038, sill: false });
    if (r(3) < .7) chimney(F, -.18, h + .05, z0 - .06, h + rh + .07);
    F.box(-.06, 0, .27, .1, .006, .22, '#e6dfcf'); F.blob(-.3, .06, .27, .06, '#5aa63f', r(4) * 99, 1); if (r(5) < .5) F.blob(.33, .05, .3, .05, pick(P.leaf, r(6)), r(8) * 99, 1);
  },
  duplex(F, r) { // Doppelhaus, zwei Farben, Brandwand auf dem First
    const roof = pick(P.roofs, r(1));
    for (const sx of [-1, 1]) { const wall = pick(P.walls, r(sx + 3)); walls(F, sx * .15, -.04, .3, .32, .38, wall); const S = sub(F, sx * .15, -.04, 1); windows(S, .3, .38, .2, 2, 'f', { w: .06 }); windows(S, .3, .38, .2, 1, sx > 0 ? 'r' : 'l', { w: .06 }); door(F, sx * .2, .15, pick(P.doors, r(sx + 7)), .08, .15, shade(roof, .9)); F.box(sx * .2, 0, .3, .08, .006, .2, '#e6dfcf'); }
    F.gable(0, .32, -.04, .66, .46, .18, roof, '#f4f0e8');
    F.gable(0, .335, -.04, .03, .46, .18, shade(roof, .8), '#e6e1d6', { flat: true });
    chimney(F, -.22, .38, -.12, .56); if (r(2) < .6) chimney(F, .22, .38, -.12, .56);
    F.box(-.38, 0, .38, .01, .05, .14, '#4e9e3f'); F.box(0, 0, .38, .01, .05, .14, '#4e9e3f'); F.box(.38, 0, .38, .01, .05, .14, '#4e9e3f');
  },

  // Praxis: weißes Haus mit Leuchtkreuz
  clinic(F, r, o = {}) {
    const wall = o.wall || pick(['#f7f8fa', '#f4f0e8', '#eef6ef'], r(1)), cross = o.cross || '#2f9e5b';
    F.box(0, 0, -.04, .56, .3, .4, wall); parapet(F, .56, .4, .3, '#d9dde2');
    { const S = sub(F, 0, -.04, 1); windows(S, .56, .4, .19, 3, 'f', { skip: (i) => i === 1 }); windows(S, .56, .4, .19, 2, 'r'); windows(S, .56, .4, .19, 2, 'l'); }
    F.box(0, .02, .16 + .004, .14, .15, .012, P.glass2); F.box(0, .17, .2, .22, .014, .1, '#ffffff');
    // Kreuz an der Fassade
    F.box(.19, .2, .165, .1, .03, .02, cross); F.box(.19, .2 - .035, .165, .03, .1, .02, cross);
    F.box(0, 0, .3, .5, .006, .2, '#e6dfcf'); for (const dx of [-.22, .22]) F.blob(dx, .06, .3, .06, '#5aa63f', dx * 99, .9);
  },
  kanzlei(F, r) { B.villa(F, r); F.box(.33, .02, .2, .1, .07, .012, '#c9a24a'); F.box(.33, .02, .207, .07, .045, .004, '#3b3020'); },
  inn(F, r) {
    const wall = '#fbefd9', roof = pick(['#8e3331', '#b8432f'], r(1));
    walls(F, -.06, -.06, .6, .36, .38, wall); F.gable(-.06, .36, -.06, .68, .48, .22, roof, wall);
    F.box(-.06, .17, .13 + .004, .6, .014, .01, '#6b4a33'); F.box(-.36 + .004, .17, -.06, .01, .014, .38, '#6b4a33');
    for (let i = 0; i < 4; i++) { F.box(-.33 + i * .18, .17, .13 + .004, .012, .19, .01, '#6b4a33'); }
    { const S = sub(F, -.06, -.06, 1); windows(S, .6, .38, .25, 3, 'f', { col: '#3d6788' }); windows(S, .6, .38, .08, 3, 'f', { skip: (i) => i === 1 }); windows(S, .6, .38, .25, 2, 'l'); } door(F, -.06, .13, '#6b4a33', .09, .16, shade(roof, .9)); chimney(F, .12, .45, -.14, .66);
    F.cyl(.3, .25, .14, .006, .1, '#4a4f58', 4); F.box(.33, .25, .14, .06, .07, .01, '#c9a24a');
    // Biergarten mit Kastanie
    F.box(.05, 0, .3, .82, .006, .18, '#e6d6b8');
    for (const tx of [-.2, .05, .3]) { F.box(tx, .05, .3, .14, .012, .06, '#a8714e'); F.box(tx, 0, .3, .02, .05, .02, '#6b4a33'); F.box(tx, .03, .26, .14, .01, .02, '#a8714e'); F.box(tx, .03, .34, .14, .01, .02, '#a8714e'); }
    F.cyl(-.38, 0, .3, .02, .14, P.trunk, 5); F.blob(-.38, .24, .3, .12, '#5aa63f', 7, 1);
  },
  showroom(F, r) {
    const col = pick(['#e8473f', '#2f6fd6', '#2b9a43'], r(1));
    F.box(0, 0, -.06, .64, .26, .42, P.glass2, '#f4f4f4'); F.box(0, .26, -.06, .66, .04, .44, '#f4f4f4');
    for (let i = 0; i < 5; i++) F.box(-.32 + i * .16, 0, .15, .015, .26, .01, '#f4f4f4');
    F.box(0, .3, .16, .4, .07, .02, col); F.box(0, .32, .172, .26, .03, .005, '#ffffff');
    car(F, -.15, -.06, pick(P.car, r(2))); car(F, .15, -.06, pick(P.car, r(3)));
    F.box(0, 0, .32, .9, .008, .22, '#8e939b'); for (let i = 0; i < 3; i++) car(F, -.25 + i * .25, .32, pick(P.car, r(4 + i)));
    for (const dx of [-.42, .42]) { F.cyl(dx, 0, .42, .008, .4, '#bbb', 4); F.box(dx + .03, .3, .42, .05, .1, .005, col); }
  },
  bigstore(F, r, o = {}) {
    const col = o.col || pick(['#f2c27e', '#dfe3e6', '#f7e3bf', '#e9c8a8'], r(1)), band = o.band || pick(['#e8473f', '#2f6fd6', '#2b9a43', '#f2a531'], r(2));
    F.box(0, 0, -.1, .8, .3, .52, col); F.box(0, .22, .16 + .004, .8, .08, .012, band);
    F.box(0, .02, .16 + .004, .3, .16, .012, P.glass2); F.box(0, .18, .2, .34, .015, .1, band);
    sign(F, 0, .3, .14, .44, band); roofUnits(F, .8, .52, .3, r(3) * 1e3);
    F.box(0, 0, .32, .9, .008, .26, '#8e939b'); for (let i = 0; i < 3; i++) if (r(5 + i) < .7) car(F, -.3 + i * .3, .34, pick(P.car, r(8 + i)));
  },
  hospital(F, r) {
    F.box(-.05, 0, -.05, .7, .5, .5, '#f7f8fa'); F.box(.22, 0, .18, .28, .26, .22, '#eef3f6');
    for (let f = 0; f < 3; f++) for (const fc of ['f', 'r', 'l', 'b']) windows(sub(F, -.05, -.05, 1), .7, .5, .1 + f * .14, 4, fc, { w: .08, h: .07, col: P.glass, sill: false });
    parapet(F, .7, .5, .5, '#d9dde2'); F.cyl(-.05, .5, -.05, .18, .01, '#5c6670', 12, '#5c6670'); F.box(-.05, .512, -.05, .14, .003, .03, '#ffffff'); F.box(-.05, .512, -.05, .03, .003, .14, '#ffffff');
    F.box(.22, .2, .295, .1, .03, .01, '#e8473f'); F.box(.22, .2 - .035, .295, .03, .1, .01, '#e8473f');
  },
  hotel(F, r) { B.apartment(F, r, { floors: 4, col: pick(['#f7e3bf', '#f2d7b0', '#e3eef4'], r(1)) }); F.box(0, .02, .32, .3, .012, .1, '#b8432f'); F.box(0, .14, .31, .32, .015, .12, '#c9a24a'); },
  practice(F, r) { B.shop(F, r, { col: '#f4f6f8', awn: ['#2f9e5b', '#ffffff'] }); },
};
function truck(F, x, z, box, cab = '#e8473f', side) { // Lkw, Fahrtrichtung entlang x
  const L = .26; F.box(x - .04, .03, z, L, .11, .1, box, shade(box, 1.05)); F.box(x + L / 2 + .01, .025, z, .08, .09, .1, cab); F.box(x + L / 2 + .052, .06, z, .004, .035, .08, P.glass);
  if (side) F.box(x - .04, .07, z + .051, L * .7, .03, .003, cab);
  for (const dx of [-.12, .02, .14]) for (const dz of [-.05, .05]) F.cyl(x + dx, 0, z + dz, .022, .03, '#222', 6);
}
function pallets(F, x, z, r) { F.box(x, 0, z, .11, .025, .11, '#c8a272'); F.box(x, .025, z, .1, .04 + r * .05, .1, pick(['#e9e1cf', '#c9d6df', '#b9d3a0', '#e3c9a0'], r)); }
function van(F, x, z, col) { F.box(x, .025, z, .2, .1, .11, col, shade(col, 1.1)); F.box(x + .06, .05, z, .07, .05, .112, P.glass); for (const dx of [-.06, .06]) for (const dz of [-.055, .055]) F.cyl(x + dx, 0, z + dz, .025, .03, '#222', 6); }

/* ---------- Bäume ---------- */
function tree(F, x, z, r, kind) {
  const s = .75 + r(1) * .5;
  if (kind === 'pine') { F.cyl(x, 0, z, .025 * s, .1 * s, P.trunk, 5); const c = pick(P.pine, r(2)); PAINT = 'pine'; F.cone(x, .07 * s, z, .14 * s, .2 * s, c); F.cone(x, .18 * s, z, .1 * s, .18 * s, shade(c, 1.08)); PAINT = ''; }
  else if (kind === 'bush') F.blob(x, .05 * s, z, .07 * s, pick(P.leaf, r(2)), r(3) * 1e3, .8);
  else { F.cyl(x, 0, z, .025 * s, .16 * s, P.trunk, 5); F.blob(x, .25 * s, z, .14 * s, pick(P.leaf, r(2)), r(3) * 1e3, 1.1); }
}

/* Füll-Bäume dürfen nicht ineinander wachsen: jeder gesetzte Baum (und Hindernisse wie Brunnen, Bänke) merkt sich
   Platz und Kronenradius in Weltkoordinaten. plantTree nimmt den ersten freien Platz aus einer Kandidatenliste,
   ist keiner frei, fällt der Baum weg. Wird bei jedem build() geleert. */
let treeGrid = new Map();
function blockSpot(F, x, z, rad) { const p = F.T(x, 0, z), k = Math.floor(p[0]) + ',' + Math.floor(p[2]); let l = treeGrid.get(k); if (!l) treeGrid.set(k, l = []); l.push([p[0], p[2], rad * F.s]); }
function spotFree(F, x, z, rad) {
  const p = F.T(x, 0, z), cx = Math.floor(p[0]), cz = Math.floor(p[2]); rad *= F.s;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) for (const q of treeGrid.get((cx + dx) + ',' + (cz + dz)) || []) if (Math.hypot(p[0] - q[0], p[2] - q[1]) < (rad + q[2]) * .9) return false;
  return true;
}
function plantTree(F, cands, r, kind) {
  const rad = (kind === 'bush' ? .07 : .14) * (.75 + r(1) * .5);
  for (const [x, z] of cands) if (spotFree(F, x, z, rad)) { blockSpot(F, x, z, rad); tree(F, x, z, r, kind); return true; }
  return false;
}
// Kandidaten: a = 0 ist der ursprüngliche Platz, danach Ausweichplätze
const tries = (f, n = 6) => Array.from({ length: n }, (_, a) => f(a));

/* ---------- Bewegte Kleinigkeiten: Rotoren, Rauch, Glitzern auf dem Wasser ----------
   Beim Bauen merken wir uns nur, wo sie sind. Gezeichnet werden sie in der bewegten Ebene, je Art ein Netz
   mit vielen Kopien (ein Zeichenaufruf). Bei Grafik „niedrig“ bleibt alles wie früher stehen. */
let anims = [], animGroup = null;
// NO_ANIM: beim Bau von Kunden und Firmen bleiben Rotoren und Rauch fest im Netz (die bewegte Ebene kennt nur die Füllbebauung)
let NO_ANIM = false;
const animOn = () => !LOW && !NO_ANIM;
function smoke(F, x, y, z, r, still, col = '#ffffff') { if (animOn()) anims.push({ kind: 'smoke', p: F.T(x, y, z), s: F.s, r, col }); else still(); }
function rotorGeo(kind) {
  const M = new Mesher();
  if (kind === 'turbine') for (let i = 0; i < 3; i++) { const a = i * 2.094 + .3, ex = Math.cos(a) * .5, ey = Math.sin(a) * .5; const p0 = [0, 0, 0], p1 = [ex, ey, 0], p2 = [ex * .3 - Math.sin(a) * .04, ey * .3 + Math.cos(a) * .04, 0]; M.tri(p0, p1, p2, '#ffffff'); M.tri(p2, p1, p0, '#e9eef2'); }
  else for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .4, ex = Math.cos(a) * .4, ey = Math.sin(a) * .4, px = -Math.sin(a) * .1, py = Math.cos(a) * .1;
    const p0 = [0, 0, 0], p1 = [ex, ey, .01], p2 = [ex + px, ey + py, .01], p3 = [px * .3, py * .3, 0]; M.quad(p0, p1, p2, p3, '#f4f4f4'); M.quad(p3, p2, p1, p0, '#e6e1d6'); }
  return M.mesh(mat).geometry;
}
function buildAnims() {
  dispose(animGroup); animGroup = null;
  if (!animOn()) return;
  animGroup = new THREE.Group(); const U0 = animGroup.userData;
  const inst = (geo, m, n) => { const im = new THREE.InstancedMesh(geo, m, Math.max(1, n)); im.count = n; im.frustumCulled = false; animGroup.add(im); return im; };
  for (const kind of ['turbine', 'mill']) { const list = anims.filter((a) => a.kind === kind); if (list.length) animGroup.userData[kind] = { im: inst(rotorGeo(kind), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }), list.length), list }; }
  const sm = anims.filter((a) => a.kind === 'smoke');
  for (const c of view.customers) if (c.kind === 'zoo') sm.push({ p: [c.x - 2, .47, c.y - .1], s: .6, r: .13 }); // der kleine Vulkan raucht
  if (sm.length) { const M = new Mesher(), F = frame(M, 0, 0); F.blob(0, 0, 0, 1, '#ffffff', 3, .8); animGroup.userData.smoke = { im: inst(M.mesh(mat).geometry, new THREE.MeshLambertMaterial({ color: '#f4f4f4', flatShading: true }), sm.length * 4), list: sm }; }
  // Glitzern: kleine helle Striche auf zufälligen Wasserfeldern
  const wt = [...water].map((k) => k.split(',').map(Number)).filter((_, i) => hxy(i, 3, 61) < .35).slice(0, 80);
  if (wt.length) {
    const g = new THREE.PlaneGeometry(.12, .025); g.rotateX(-Math.PI / 2);
    animGroup.userData.glint = { im: inst(g, new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), wt.length), list: wt.map(([x, y], i) => ({ x: x + (hxy(x, y, 62) - .5) * .7, z: y + (hxy(x, y, 63) - .5) * .7, ph: hxy(x, y, 64) * 30, f: .6 + hxy(x, y, 65) * .8, i })) };
  }
  // Segelboote: ziehen langsam über den See, immer mit Abstand zum Ufer
  const deep = [...wDist].filter(([, d]) => d >= 2).map(([k]) => k.split(',').map(Number));
  const nb = Math.min(6, Math.floor(deep.length / 30));
  U0.boats = [];
  for (let i = 0; i < nb; i++) {
    const [x, y] = deep[Math.floor(hxy(i, 7, 71) * deep.length)], m = makeBoat(i);
    m.scale.setScalar(1.5); animGroup.add(m); U0.boats.push({ m, x, z: y, tx: x, tz: y, wait: hxy(i, 8, 71) * 8, deep });
  }
  // Vogelschwarm: ab und zu einer, quer über die Insel
  U0.birds = { im: inst(birdGeo(), new THREE.MeshLambertMaterial({ color: '#3d4350', side: THREE.DoubleSide, flatShading: true }), 7), next: performance.now() / 1000 + 20 + Math.random() * 30, fly: null };
  U0.birds.im.count = 0;
  // Tierpark: der Dino stapft durch sein Gehege, die übrigen Tiere und die Besucher stecken in buildZooLife. Freizeitpark: der Achterbahnzug fährt seine Runden.
  U0.dinos = []; U0.trains = []; U0.zoos = [];
  for (const c of view.customers) {
    if (c.kind === 'zoo') {
      const g = new THREE.Group(), M = new Mesher(); noSnow(() => dinoParts(frame(M, 0, 0), false)); g.add(M.mesh(mat));
      const legs = [-1, 1].map((sx) => { const L = new Mesher(); noSnow(() => dinoLeg(frame(L, 0, 0), sx, -.16)); const m = L.mesh(mat); m.position.y = .16; g.add(m); return m; });
      g.scale.setScalar(1.15); animGroup.add(g);
      // Gehege in Weltkoordinaten (wie in zoo()), mit Abstand zum Zaun
      const box = { x0: c.x - 2.05, x1: c.x - .1, z0: c.y - 2.05, z1: c.y - .6 };
      U0.dinos.push({ g, legs, box, x: c.x - 1, z: c.y - .9, tx: c.x - 1, tz: c.y - .9, wait: 1, ph: 0, roar: 0 });
      U0.zoos.push(buildZooLife(c, inst));
    }
    if (c.kind === 'park') {
      const { pts, ups, lift } = coasterTrack(c), len = [0];
      for (let i = 1; i <= pts.length; i++) { const a = pts[i - 1], b = pts[i % pts.length]; len.push(len[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])); }
      const top = Math.max(...pts.map((p) => p[1])), cars = [];
      for (let k = 0; k < 4; k++) {
        const M = new Mesher(), F = frame(M, 0, 0), col = k ? pick(['#2f6fd6', '#3aa365', '#7a4fd1'], k / 3 - .01) : '#f2c14e';
        F.box(0, 0, 0, .11, .05, .13, col); F.box(0, .05, -.03, .09, .025, .03, '#353b45'); F.box(0, .045, .04, .08, .02, .02, '#353b45');
        for (const sx of [-.025, .025]) { F.box(sx, .05, .005, .018, .02, .018, pick(P.shirt, hxy(k, sx > 0 ? 1 : 2, 81))); F.box(sx, .07, .005, .016, .016, .016, pick(P.skin, hxy(k, sx > 0 ? 3 : 4, 81))); }
        const m = M.mesh(mat); animGroup.add(m); cars.push(m);
      }
      U0.trains.push({ pts, ups, lift, len, total: len[len.length - 1], top, cars, s: 0, v: .3 });
    }
  }
  scene.add(animGroup);
}
function makeBoat(i) {
  const M = new Mesher(), F = frame(M, 0, 0), sail = pick(['#ffffff', '#ffffff', '#e8473f', '#2f6fd6', '#f2c14e'], hxy(i, 1, 72));
  F.box(0, -.05, 0, .09, .04, .26, '#ffffff', '#e9e1cf'); F.box(0, -.05, .14, .05, .04, .04, '#ffffff');
  F.cyl(0, -.01, -.01, .005, .32, '#8a8f98', 4);
  const two = (p, q, r, c) => { M.tri(p, q, r, c); M.tri(p, r, q, c); };
  two([0, .3, -.01], [0, .03, -.01], [0, .03, -.13], sail); two([0, .25, 0], [0, .03, .12], [0, .03, 0], shade(sail, .94));
  return M.mesh(mat);
}
function birdGeo() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .05, -.22, .12, -.03, 0, 0, -.06, 0, 0, .05, 0, 0, -.06, .22, .12, -.03], 3));
  g.computeVertexNormals(); return g;
}
function stepBoats(U, t, dt) {
  for (const b of U.boats || []) {
    if (b.wait > 0) { b.wait -= dt; }
    else {
      const dx = b.tx - b.x, dz = b.tz - b.z, l = Math.hypot(dx, dz);
      if (l < .05) {
        // neues Ziel: ein tiefes Feld, das auf gerader Linie nur über Wasser erreichbar ist
        for (let k = 0; k < 8; k++) { const [x, y] = b.deep[Math.floor(Math.random() * b.deep.length)], L = Math.hypot(x - b.x, y - b.z);
          let ok = L > 3; for (let u = 0; ok && u <= 1; u += .5 / L) ok = (wDist.get(Math.round(b.x + (x - b.x) * u) + ',' + Math.round(b.z + (y - b.z) * u)) || 0) >= 2;
          if (ok) { b.tx = x; b.tz = y; break; } }
        b.wait = 2 + Math.random() * 6;
      } else { const v = Math.min(l, dt * .22); b.x += dx / l * v; b.z += dz / l * v; b.m.rotation.y += (((Math.atan2(dx, dz) - b.m.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 2); }
    }
    b.m.position.set(b.x, Math.sin(t * 1.7 + b.tx) * .006, b.z); b.m.rotation.z = Math.sin(t * 1.3 + b.tz) * .04;
  }
}
function stepBirds(B, t) {
  if (!B) return;
  if (!B.fly && t > B.next) {
    const a = Math.random() * 6.283, c = (W - 1) / 2, cz = (H - 1) / 2, R = Math.max(W, H) * .8, off = (Math.random() - .5) * W * .5;
    B.fly = { x0: c + Math.cos(a) * R - Math.sin(a) * off, z0: cz + Math.sin(a) * R + Math.cos(a) * off, dx: -Math.cos(a), dz: -Math.sin(a), t0: t, len: R * 2, y: 3 + Math.random() * 2, n: 5 + Math.floor(Math.random() * 3) };
  }
  if (!B.fly) return;
  const f = B.fly, d = (t - f.t0) * 1.6;
  if (d > f.len) { B.fly = null; B.im.count = 0; B.next = t + 40 + Math.random() * 60; return; }
  B.im.count = f.n;
  for (let i = 0; i < f.n; i++) {
    const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1, back = row * .35, lat = i ? side * row * .3 : 0;
    aO.position.set(f.x0 + f.dx * (d - back) - f.dz * lat, f.y + Math.sin(t * 1.1 + i) * .05, f.z0 + f.dz * (d - back) + f.dx * lat);
    aO.rotation.set(0, Math.atan2(f.dx, f.dz), 0); const fl = Math.sin(t * 9 + i * 1.3); aO.scale.set(1, .25 + .9 * Math.abs(fl), 1); aO.updateMatrix(); B.im.setMatrixAt(i, aO.matrix);
  }
  B.im.instanceMatrix.needsUpdate = true;
}
// Dino: läuft gemächlich zu zufälligen Punkten im Gehege, bleibt stehen, schaut sich um und wippt beim Gehen
function stepDinos(list, t, dt) {
  for (const d of list || []) {
    const dx = d.tx - d.x, dz = d.tz - d.z, l = Math.hypot(dx, dz);
    let walk = 0;
    if (d.wait > 0) { d.wait -= dt; if (d.wait <= 0) { d.tx = d.box.x0 + Math.random() * (d.box.x1 - d.box.x0); d.tz = d.box.z0 + Math.random() * (d.box.z1 - d.box.z0); } }
    else if (l < .05) d.wait = 1.5 + Math.random() * 4;
    else {
      const want = Math.atan2(dx, dz); let a = want - d.g.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a));
      d.g.rotation.y += a * Math.min(1, dt * 2.5);
      if (Math.abs(a) < .6) { const v = Math.min(l, dt * .28); d.x += dx / l * v; d.z += dz / l * v; walk = 1; }
    }
    if (d.roar > 0) { d.roar -= dt; walk = 0; } // brüllt: bleibt stehen
    d.ph += dt * 7 * walk;
    d.g.position.set(d.x, Math.abs(Math.sin(d.ph)) * .02 * walk, d.z);
    d.g.rotation.z = Math.sin(d.ph) * .04 * walk;
    d.legs[0].rotation.x = Math.sin(d.ph) * .5 * walk; d.legs[1].rotation.x = -Math.sin(d.ph) * .5 * walk;
    if (d.roar > 0) { const k = Math.sin(Math.min(1, (1.8 - d.roar) / .25) * Math.PI / 2) * Math.min(1, d.roar / .3); d.g.rotation.x = -.32 * k; d.g.rotation.z = Math.sin(t * 40) * .025 * k; d.g.position.y = .03 * k; }
    else { d.g.rotation.x = 0; if (!walk) d.g.rotation.y += Math.sin(t * .9) * dt * .25; } // im Stehen den Kopf ein bisschen hin und her
  }
}
// Achterbahn: Tempo aus der Höhe (oben langsam, unten schnell), die Wagen folgen der Strecke mit Abstand
function trackAt(T, s) {
  s = ((s % T.total) + T.total) % T.total;
  let i = 0; while (T.len[i + 1] < s) i++;
  const n = T.pts.length, j = (i + 1) % n, a = T.pts[i], b = T.pts[j], u = (s - T.len[i]) / ((T.len[i + 1] - T.len[i]) || 1), ua = T.ups[i], ub = T.ups[j];
  return { p: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u], f: [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    up: [ua[0] + (ub[0] - ua[0]) * u, ua[1] + (ub[1] - ua[1]) * u, ua[2] + (ub[2] - ua[2]) * u], lift: T.lift[i] };
}
// Tierpark, alles außer dem Dino: Elefanten, Giraffen, Pinguine und Besucher. Koordinaten relativ zur Mitte des Tierparks.
// pen = erlaubter Bereich, avoid = Kreise [x, z, Radius], spots = besondere Stellen [x, z, Blickrichtung, was dort passiert]
const PENS = {
  elephant: { pen: [.88, -2.03, 2.02, -1.07], avoid: [[1.9, -1.95, .4]], spots: [[1.46, -1.95, Math.PI / 2, 'drink'], [1.9, -1.5, Math.PI, 'drink']], act: 'up' },
  giraffe: { pen: [.78, -.2, 2.12, .92], avoid: [[2.05, -.1, .3]], spots: [[1.72, .0, 1.87, 'leaf'], [2.0, .24, 2.98, 'leaf']], act: 'graze' },
  penguin: { pen: [-2.2, .68, -.9, 1.47], avoid: [], spots: [], act: 'flap' },
};
// Wege der Besucher: Punkte [x, z, Blickrichtungen auf Gehege oder Kasse] und Verbindungen
const ZOO_WAY = [[0, 2.34], [0, 1.75], [-1.3, 1.78, Math.PI], [-2.1, 1.82, Math.PI], [1.0, 1.42, Math.PI], [2.0, 1.4, Math.PI], [.1, .95], [.4, .34], [-.6, .36, Math.PI], [-1.9, .35, Math.PI, 0],
  [.4, -.6], [1.4, -.6, Math.PI, 0], [2.2, -.6, Math.PI, 0], [.4, -1.5, Math.PI / 2, -Math.PI / 2], [.4, -2.2, Math.PI / 2, -Math.PI / 2], [1.3, 2.32, Math.PI]];
const ZOO_LINKS = ZOO_WAY.map(() => []);
for (const [a, b] of [[0, 1], [0, 15], [1, 2], [2, 3], [1, 4], [4, 5], [1, 6], [6, 7], [7, 8], [8, 9], [7, 10], [10, 11], [11, 12], [10, 13], [13, 14]]) { ZOO_LINKS[a].push(b); ZOO_LINKS[b].push(a); }
function buildZooLife(c, inst) {
  const Z = { c, g: new THREE.Group(), elephants: [], giraffes: [], penguins: [], people: [], ball: new THREE.Sphere(new THREE.Vector3(c.x, 0, c.y), 3.7) };
  Z.g.position.set(c.x, 0, c.y); animGroup.add(Z.g);
  const part = (parent, fn, y = 0, z = 0) => { const M = new Mesher(); noSnow(() => fn(frame(M, 0, 0))); const m = M.mesh(mat); m.position.set(0, y, z); parent.add(m); return m; };
  const walker = (kind, x, z, s, v, r) => ({ kind, x, z, s, v, r, tx: x, tz: z, a: Math.random() * 6.283, ph: Math.random() * 6, wait: Math.random() * 3, act: '', up: 0, k: 0, spot: null });
  for (const [x, z, s] of ZOO_ELEPHANTS) {
    const g = new THREE.Group(), w = walker('elephant', x, z, s, s < 1 ? .17 : .13, .24 * s); w.g = g; g.scale.setScalar(s); Z.g.add(g);
    part(g, elephantBody); w.ears = part(g, elephantEars); w.trunk = part(g, elephantTrunk, .14, .23); w.legs = [0, 1].map((d) => part(g, (F) => elephantLegs(F, d, -.09), .09)); Z.elephants.push(w);
  }
  for (const [x, z] of ZOO_GIRAFFES) {
    const g = new THREE.Group(), w = walker('giraffe', x, z, 1, .16, .17); w.g = g; Z.g.add(g);
    part(g, giraffeBody); w.neck = part(g, giraffeNeck, .22, .09); w.legs = [0, 1].map((d) => part(g, (F) => giraffeLegs(F, d, -.16), .16)); Z.giraffes.push(w);
  }
  // Pinguine und Besucher: viele kleine Figuren, je Sorte ein Zeichenaufruf
  const geo = (fn) => { const M = new Mesher(); noSnow(() => fn(frame(M, 0, 0))); return M.mesh(mat).geometry; };
  for (let i = 0; i < 8; i++) { const w = walker('penguin', -2.1 + hxy(i, 1, 91) * 1.1, .72 + hxy(i, 2, 91) * .7, i > 5 ? .7 : 1.1, .1 + hxy(i, 3, 91) * .04, .04); w.lie = 0; Z.penguins.push(w); }
  Z.pengIm = inst(geo(penguin), mat, Z.penguins.length);
  for (let i = 0; i < 16; i++) {
    const at = Math.floor(hxy(i, 1, 92) * ZOO_WAY.length), to = ZOO_LINKS[at][0], [x, z] = ZOO_WAY[at];
    Z.people.push({ at, to, x, z, a: 0, off: (hxy(i, 2, 92) - .5) * .12, v: .14 + hxy(i, 3, 92) * .1, s: i % 4 === 3 ? .72 : 1, wait: hxy(i, 4, 92) * 6, look: null, ph: i });
  }
  Z.bodyIm = inst(geo((F) => F.box(0, 0, 0, .025, .045, .02, '#ffffff')), mat, Z.people.length); Z.headIm = inst(geo((F) => F.box(0, .045, 0, .018, .018, .018, '#ffffff')), mat, Z.people.length);
  Z.people.forEach((p, i) => { Z.bodyIm.setColorAt(i, new THREE.Color(pick(P.shirt, hxy(i, 5, 92)))); Z.headIm.setColorAt(i, new THREE.Color(pick(P.skin, hxy(i, 6, 92)))); });
  for (const im of [Z.pengIm, Z.bodyIm, Z.headIm]) Z.g.add(im);
  return Z;
}
// Kürzester Abstand des Punkts p zur Strecke a-b
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(px - ax - dx * u, pz - az - dz * u);
}
// Neues Ziel: manchmal eine besondere Stelle, sonst irgendwo im Gehege. Der Weg dorthin muss frei sein
function pickWalk(w, herd) {
  const P0 = PENS[w.kind], [x0, z0, x1, z1] = P0.pen, lead = w.kind === 'elephant' && w.s < 1 ? herd[0] : null; // der kleine Elefant bleibt beim großen
  for (let i = 0; i < 14; i++) {
    const spot = !lead && i < 2 && P0.spots.length && Math.random() < .4 ? pick(P0.spots, Math.random()) : null;
    const x = spot ? spot[0] : x0 + Math.random() * (x1 - x0), z = spot ? spot[1] : z0 + Math.random() * (z1 - z0);
    if (lead && i < 8 && Math.hypot(x - lead.x, z - lead.z) > .65) continue;
    if (Math.hypot(x - w.x, z - w.z) < .12 || P0.avoid.some(([ax, az, r]) => segDist(ax, az, w.x, w.z, x, z) < r)) continue;
    // Nicht durch andere hindurch; wer schon dicht beieinander steht, darf sich nur nicht noch näher kommen
    if (herd.some((o) => o !== w && segDist(o.x, o.z, w.x, w.z, x, z) < Math.min((o.r + w.r) * .85, Math.hypot(o.x - w.x, o.z - w.z) - .001))) continue;
    w.tx = x; w.tz = z; w.spot = spot; return;
  }
  w.wait = 1; // gerade kein Weg frei
}
// Ein Schritt: drehen, gehen, am Ziel stehen bleiben und etwas tun. Gibt zurück, ob das Tier gerade geht
function stepWalk(w, herd, dt, speed = w.v) {
  if (w.up > 0) { w.up -= dt; return 0; }
  if (w.wait > 0) { w.wait -= dt; if (w.spot) w.a += wrapAngle(w.spot[2] - w.a) * Math.min(1, dt * 2); if (w.wait <= 0) { w.act = ''; w.spot = null; pickWalk(w, herd); } return 0; }
  const dx = w.tx - w.x, dz = w.tz - w.z, l = Math.hypot(dx, dz);
  if (l < .02) { w.act = w.spot ? w.spot[3] : Math.random() < .45 ? PENS[w.kind].act : ''; w.wait = (w.act ? 3 : 1.5) + Math.random() * 4; return 0; }
  const turn = wrapAngle(Math.atan2(dx, dz) - w.a); w.a += turn * Math.min(1, dt * 3);
  if (Math.abs(turn) > .5) return 0;
  // Steht ein anderes Tier im Weg: kurz warten und ein neues Ziel suchen
  if (herd.some((o) => o !== w && Math.hypot(o.x - w.x, o.z - w.z) < o.r + w.r && (o.x - w.x) * dx + (o.z - w.z) * dz > 0)) { w.tx = w.x; w.tz = w.z; w.spot = null; w.wait = .5 + Math.random(); return 0; }
  const v = Math.min(l, dt * speed); w.x += dx / l * v; w.z += dz / l * v; w.ph += v * 42 / w.s; return 1;
}
const zooFr = new THREE.Frustum(), zooM4 = new THREE.Matrix4();
function stepZoos(list, t, dt) {
  if (!list?.length) return;
  zooFr.setFromProjectionMatrix(zooM4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  for (const Z of list) {
    Z.g.visible = ballInView(zooFr, Z.ball); if (!Z.g.visible) continue; // nicht im Bild: nichts rechnen
    const ease = Math.min(1, dt * 4);
    const place = (w, walk) => {
      w.k += (walk - w.k) * Math.min(1, dt * 8); const sw = Math.sin(w.ph) * w.k;
      w.g.position.set(w.x, .024 + Math.abs(sw) * .006, w.z); w.g.rotation.set(0, w.a, sw * .025);
      w.legs[0].rotation.x = sw * .4; w.legs[1].rotation.x = -sw * .4;
    };
    for (const w of Z.elephants) {
      place(w, stepWalk(w, Z.elephants, dt));
      // Rüssel: pendelt, trinkt am Wasser (runter, dann zum Maul) oder reckt sich hoch
      const want = w.up > 0 || w.act === 'up' ? -2.1 + Math.sin(t * 5) * .12 : w.act === 'drink' ? (Math.sin(t * 1.6) > 0 ? -.45 : .35) : Math.sin(t * 1.3 + w.s * 9) * .22 - .1;
      w.trunk.rotation.x += (want - w.trunk.rotation.x) * ease;
      w.ears.scale.x = 1 + .22 * Math.max(0, Math.sin(t * 2.1 + w.s * 5)); // Ohren wedeln
    }
    for (const w of Z.giraffes) {
      place(w, stepWalk(w, Z.giraffes, dt));
      const want = w.act === 'graze' ? 1.75 + Math.sin(t * 3) * .06 : w.act === 'leaf' ? .3 + Math.sin(t * 4) * .07 : Math.sin(w.ph) * .06 * w.k + Math.sin(t * .8 + w.r + w.v) * .04;
      w.neck.rotation.x += (want - w.neck.rotation.x) * Math.min(1, dt * 2.2);
    }
    // Pinguine watscheln, im Becken schwimmen sie. Ist es zugefroren, rutschen sie auf dem Bauch darüber
    const ice = SEASON === 'winter';
    Z.penguins.forEach((w, i) => {
      const wet = Math.abs(w.x + 1.55) < .53 && Math.abs(w.z - 1.1) < .28, walk = stepWalk(w, Z.penguins, dt, wet ? .34 : w.v);
      if (wet && w.wait > .3) w.wait = .3; // im Becken wird nicht herumgestanden
      w.lie += ((wet ? 1 : 0) - w.lie) * Math.min(1, dt * 6); w.k += (walk - w.k) * Math.min(1, dt * 8);
      const flap = w.act === 'flap' && w.wait > 0 ? Math.abs(Math.sin(t * 9 + i)) * .012 : 0;
      aO.position.set(w.x, .024 + flap + w.lie * (ice ? .026 : .012 + Math.sin(t * 3 + i) * .003), w.z);
      aO.rotation.set(w.lie * 1.45, w.a, Math.sin(w.ph * 1.6) * .22 * w.k * (1 - w.lie), 'YXZ'); aO.scale.setScalar(w.s); aO.updateMatrix(); Z.pengIm.setMatrixAt(i, aO.matrix);
    });
    Z.pengIm.instanceMatrix.needsUpdate = true;
    // Besucher schlendern über die Wege, bleiben an den Gehegen stehen und schauen
    Z.people.forEach((p, i) => {
      let walk = 0;
      if (p.wait > 0) { p.wait -= dt; if (p.look != null) p.a += wrapAngle(p.look - p.a) * Math.min(1, dt * 5); }
      else {
        const [nx, nz] = ZOO_WAY[p.to], dx = nx + p.off - p.x, dz = nz + p.off - p.z, l = Math.hypot(dx, dz);
        if (l < .02) {
          const from = p.at, views = ZOO_WAY[p.to].slice(2), next = ZOO_LINKS[p.to].filter((n) => n !== from); p.at = p.to; p.to = next.length ? pick(next, Math.random()) : from;
          p.look = views.length ? pick(views, Math.random()) : null; p.wait = views.length ? 2 + Math.random() * 7 : 0;
        } else { const v = Math.min(l, dt * p.v); p.x += dx / l * v; p.z += dz / l * v; p.a += wrapAngle(Math.atan2(dx, dz) - p.a) * Math.min(1, dt * 8); p.ph += v * 60; walk = 1; }
      }
      aO.position.set(p.x, .012 + Math.abs(Math.sin(p.ph)) * .006 * walk, p.z); aO.rotation.set(0, p.a, Math.sin(p.ph) * .06 * walk, 'YXZ'); aO.scale.setScalar(p.s); aO.updateMatrix();
      Z.bodyIm.setMatrixAt(i, aO.matrix); Z.headIm.setMatrixAt(i, aO.matrix);
    });
    Z.bodyIm.instanceMatrix.needsUpdate = Z.headIm.instanceMatrix.needsUpdate = true;
  }
}
// Antippen des Tierparks: der Dino bleibt stehen, reckt den Kopf und brüllt (Ton kommt aus sound.js)
function roarDino() {
  for (const d of animGroup?.userData.dinos || []) if (!(d.roar > 0)) d.roar = 1.8;
  for (const Z of animGroup?.userData.zoos || []) for (const w of Z.elephants) w.up = 1.8; // die Elefanten antworten mit erhobenem Rüssel
}
const tvF = new THREE.Vector3(), tvU = new THREE.Vector3(), tvR = new THREE.Vector3(), tM4 = new THREE.Matrix4();
function stepTrains(list, dt) {
  for (const T of list || []) {
    const h = trackAt(T, T.s);
    // Kettenlift: gleichmäßig hoch. Sonst Tempo aus der Höhe: oben (und oben im Looping) langsam, unten schnell
    const want = h.lift ? .3 : .34 + 1.7 * Math.sqrt(Math.max(0, T.top + .02 - h.p[1]));
    T.v += (want - T.v) * Math.min(1, dt * 3); T.s += dt * T.v;
    T.cars.forEach((m, k) => {
      const q = trackAt(T, T.s - k * .14);
      tvF.set(...q.f).normalize(); tvU.set(...q.up); tvR.crossVectors(tvU, tvF).normalize(); tvU.crossVectors(tvF, tvR);
      tM4.makeBasis(tvR, tvU, tvF); m.quaternion.setFromRotationMatrix(tM4);
      m.position.set(q.p[0] + tvU.x * .005, q.p[1] + tvU.y * .005, q.p[2] + tvU.z * .005);
    });
  }
}
const aO = new THREE.Object3D();
function stepAnims(now) {
  if (!animGroup) return;
  const t = now / 1000, U = animGroup.userData, dt = Math.min(.1, t - (U.last || t)); U.last = t;
  stepBoats(U, t, dt); stepBirds(U.birds, t); stepDinos(U.dinos, t, dt); stepZoos(U.zoos, t, dt); stepTrains(U.trains, dt);
  for (const kind of ['turbine', 'mill']) {
    const A = U[kind]; if (!A) continue;
    A.list.forEach((a, i) => { aO.position.set(a.p[0], a.p[1], a.p[2]); aO.rotation.set(0, a.rot, a.a - t * (kind === 'turbine' ? .9 : .35), 'YXZ'); aO.scale.setScalar(a.s); aO.updateMatrix(); A.im.setMatrixAt(i, aO.matrix); });
    A.im.instanceMatrix.needsUpdate = true;
  }
  if (U.smoke) {
    const A = U.smoke; let n = 0;
    for (const a of A.list) for (let k = 0; k < 4; k++) {
      const u = (t * .12 + k / 4 + a.p[0] * .13) % 1, grow = a.r * a.s * (.55 + u * 1.1) * (u > .75 ? (1 - u) / .25 : 1);
      aO.position.set(a.p[0] + u * .25 * a.s, a.p[1] + u * .55 * a.s, a.p[2] - u * .1 * a.s); aO.rotation.set(0, u * 2, 0); aO.scale.set(grow, grow * .8, grow); aO.updateMatrix(); A.im.setMatrixAt(n++, aO.matrix);
    }
    A.im.instanceMatrix.needsUpdate = true;
  }
  if (U.glint) {
    const A = U.glint;
    for (const g of A.list) { const v = Math.pow(Math.max(0, Math.sin(t * g.f + g.ph)), 12); aO.position.set(g.x, -.046, g.z); aO.rotation.set(0, 0, 0); aO.scale.setScalar(v < .02 ? 0 : v); aO.updateMatrix(); A.im.setMatrixAt(g.i, aO.matrix); }
    A.im.instanceMatrix.needsUpdate = true;
  }
}

/* ---------- Wasser: Flachwasser am Ufer, tiefe Mitte, schräge Ufer statt Treppenstufen ---------- */
let wDist = new Map();
function waterDepth() {
  // Abstand jedes Wasserfelds zum nächsten Land (in Feldern)
  wDist = new Map(); let front = [];
  for (const k of water) { const [x, y] = k.split(',').map(Number); if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !isWater(x + dx, y + dy))) { wDist.set(k, 1); front.push([x, y]); } }
  for (let d = 2; front.length; d++) { const nx = []; for (const [x, y] of front) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (x + dx) + ',' + (y + dy); if (water.has(k) && !wDist.has(k)) { wDist.set(k, d); nx.push([x + dx, y + dy]); } } front = nx; }
}
const WCOL = ['#7fd6f2', '#58c2ef', '#41b0ea', '#3a9fe0', '#3592d6'];
const wd = (x, y) => (isWater(x, y) ? wDist.get(x + ',' + y) || 4 : 0);
function waterTile(T, x, y) {
  // 2 × 2 Teilflächen, jede mit dem Mittel aus eigener Tiefe und der des Nachbarn in ihrer Richtung: weicher Verlauf
  const d0 = wd(x, y);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const dd = (d0 * 2 + Math.max(.4, wd(x + sx, y)) + Math.max(.4, wd(x, y + sz))) / 4, c = WCOL[Math.max(0, Math.min(4, Math.round(dd * 1.25 - 1)))];
    T.box(sx * .25, -.12, sz * .25, .5, .07, .5, c);
  }
  // Ecken mit Land auf beiden Seiten werden schräg abgeschnitten (durch die Kantenmitten): Aus Treppenstufen wird
  // so eine glatte schräge Uferlinie
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) if (!isWater(x + sx, y) && !isWater(x, y + sz)) shoreCut(T.M, x, y, sx, sz);
}
function shoreCut(M, x, y, sx, sz) {
  const top = 0, bot = -.06, c = [x + sx * .5, top, y + sz * .5], p = [x, top, y + sz * .5], q = [x + sx * .5, top, y];
  M.tri(c, p, q, P.sand); M.tri(c, q, p, P.sand);
  const pb = [p[0], bot, p[2]], qb = [q[0], bot, q[2]], w = shade(P.sand, .9);
  M.quad(p, q, qb, pb, w); M.quad(pb, qb, q, p, w);
}

/* ---------- Am hinteren Inselrand: Flughafen ----------
   Liegt außerhalb des Spielfelds auf dem Grasrand der Insel. Die Flugzeuge bewegen sich in der bewegten Ebene. */
let AP = null, rimExit = new Set(), rimSkip = new Set();
function rimLayout() {
  // Startbahn mittig zum Flughafen (der Server setzt ihn 3 Felder links der Kartenmitte; ältere Welten hatten eine schmalere Karte)
  const ap0 = (view?.customers || []).find((c) => c.kind === 'airport'), cx = ap0 ? ap0.x + 3 : Math.round((W - 1) / 2);
  // Startbahn so lang, wie der Rand es hergibt. Das Terminal steht dort, wo der Server den Flughafen-Kunden hinsetzt.
  let half = 12; while (half > 6 && !(onIsland(cx - half - 1, -6) && onIsland(cx + half + 1, -6))) half--;
  const ac = (view?.customers || []).find((c) => c.kind === 'airport'), tx = ac ? ac.x : cx - 3, zA = ac ? ac.y + .4 : -2.6;
  AP = { x0: cx - half, x1: cx + half, zR: -5.2, zT: -4, gx: tx - 3.1, zA, tx, route: null };
  rimExit = new Set(); rimSkip = new Set();
  // Zufahrt: eine Straße, die geradeaus aus der Karte läuft, möglichst nah am Terminal
  let rx = null; for (let x = 1; x < W - 1; x++) if (isRoad(x, 0) && isRoad(x, 1) && !isRoad(x - 1, 0) && !isRoad(x + 1, 0) && x >= AP.x0 && x <= AP.x1 && (rx == null || Math.abs(x - tx) < Math.abs(rx - tx))) rx = x;
  if (rx != null && Math.abs(rx - tx) <= 6) {
    const px = Math.abs(rx - tx - .2) <= 1.2 ? rx : tx + .2, pz = zA + 1.1, pts = Math.abs(rx - px) <= .7 ? [[rx, -.5], [rx, pz + .3]] : [[rx, -.5], [rx, -1], [px + Math.sign(rx - px) * .5, -1]];
    AP.px = px; AP.road = pts; AP.route = [...pts.slice(1), [px, pz]]; AP.rx = rx; rimExit.add(rx + ',0');
    for (let z = -1; z >= Math.round(pz); z--) rimSkip.add(rx + ',' + z);
  }
}
const inRim = (x, y) => rimSkip.has(x + ',' + y) || (AP && y <= -1 && y >= -6 && x >= AP.x0 - 1 && x <= AP.x1 + 1);
// Zufahrtsstraße außerhalb der Karte: Asphalt wie in der Stadt, gestrichelte Mittellinie, Punkte achsenparallel
function lane(g, pts) {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], hor = Math.abs(bx - ax) > Math.abs(bz - az), L = Math.abs(hor ? bx - ax : bz - az), e0 = i ? .355 : 0, e1 = .355;
    const s0 = Math.sign(hor ? bx - ax : bz - az), c = (hor ? ax : az) + s0 * (L + e1 - e0) / 2, w = L + e0 + e1;
    if (hor) g.box(c, 0, az, w, .01, .71, P.road); else g.box(ax, 0, c, .71, .01, w, P.road);
    for (let d = .3; d < L - .2; d += .5) { const p = (hor ? ax : az) + s0 * d; if (hor) g.box(p, .01, az, .22, .003, .035, P.line); else g.box(ax, .01, p, .035, .003, .22, P.line); }
  }
}
function airport(G, S) {
  const A = AP, g = frame(G, 0, 0), f = frame(S, 0, 0), len = A.x1 - A.x0 + 1, mx = (A.x0 + A.x1) / 2;
  g.box(mx, 0, A.zR, len, .012, .9, '#4a4d55'); // Startbahn
  for (let x = A.x0 + 1.2; x < A.x1 - 1; x += .8) g.box(x, .012, A.zR, .4, .003, .04, '#f4f1e6');
  for (const e of [A.x0 + .35, A.x1 - .35]) for (let i = 0; i < 6; i++) g.box(e, .012, A.zR - .32 + i * .13, .4, .003, .06, '#f4f1e6');
  GLOW = 1 / 255; for (let x = A.x0; x <= A.x1; x += 1) for (const dz of [-.47, .47]) g.box(x, .012, A.zR + dz, .035, .02, .035, '#fff3b0'); GLOW = 0;
  g.box(mx, 0, A.zT, len - 1, .01, .42, '#55585f'); g.box(mx, .01, A.zT, len - 1, .003, .025, '#f2c14e'); // Rollweg mit gelber Linie
  for (const x of [A.x0 + .5, A.x1 - .5]) g.box(x, 0, (A.zR + A.zT) / 2, .42, .01, A.zT - A.zR, '#55585f');
  g.box(A.gx - 1.2, 0, (A.zT + A.zA) / 2 - .2, .42, .01, A.zA - A.zT, '#55585f'); // Rollweg vom Gate gerade nach hinten
  g.box(A.gx, 0, A.zA, 4.2, .011, 1.5, '#8a8d93'); // Vorfeld
  for (const d of [-1.2, 1.1]) g.box(A.gx + d, .011, A.zA, .025, .003, 1.2, '#f2c14e');
  // Terminal mit Glasfront, Tower, Hangar
  const tx = A.gx + 3.1, T = frame(S, tx, A.zA + .25);
  T.box(0, 0, 0, 1.6, .3, .8, '#e9ecef', '#cfd4da'); T.box(0, .3, 0, 1.64, .03, .84, '#9aa3ab');
  GLOW = .5; T.box(0, .06, .4 + .004, 1.5, .18, .008, P.glass2); T.box(-.8 - .004, .06, 0, .008, .18, .7, P.glass2); GLOW = 0;
  T.box(0, .22, .41, .6, .06, .01, '#2f6fd6');
  for (let i = 0; i < 2; i++) { T.box(-.85 - .25, .12, -.2 + i * .4, .5, .08, .1, '#cfd4da'); }
  const TW = frame(S, A.gx - 2.9, A.zA + .1);
  TW.cyl(0, 0, 0, .09, .9, '#e9ecef', 8, null, .07); TW.cyl(0, .9, 0, .16, .03, '#9aa3ab', 8); GLOW = .6; TW.cyl(0, .93, 0, .15, .1, P.glass2, 8); GLOW = 0; TW.cyl(0, 1.03, 0, .17, .03, '#9aa3ab', 8); TW.cyl(0, 1.06, 0, .005, .12, '#9aa3ab', 4);
  const HG = frame(S, A.x1 - 3, A.zA + .4);
  HG.box(0, 0, 0, 1.6, .28, .9, '#cfd4da'); for (let i = 0; i < 6; i++) { const a0 = i / 6 * Math.PI, a1 = (i + 1) / 6 * Math.PI; HG.M.quad(HG.T(-.8, .28 + Math.sin(a0) * .16, Math.cos(a0) * .45), HG.T(.8, .28 + Math.sin(a0) * .16, Math.cos(a0) * .45), HG.T(.8, .28 + Math.sin(a1) * .16, Math.cos(a1) * .45), HG.T(-.8, .28 + Math.sin(a1) * .16, Math.cos(a1) * .45), i % 2 ? '#b8bec6' : '#c4c9cf'); }
  HG.box(0, 0, .45 + .004, 1.2, .24, .008, '#7d848c');
  // Ein Flugzeug steht immer am Gate
  plane(frame(S, A.gx + 1.1, A.zA + .15, Math.PI, 1.4), '#e8473f');
  // Parkplatz und Zufahrt
  const px = A.px ?? tx + .2; g.box(px, 0, A.zA + 1.1, 1.8, .01, .7, '#6b6e75'); for (let i = 0; i < 5; i++) car(frame(S, px - .7 + i * .35, A.zA + 1.1), 0, 0, pick(P.car, hxy(i, 3, 91)), true);
  if (A.road) lane(g, A.road);
  void f;
}
// Flugzeug: Rumpf entlang +z (Nase vorn), Flügel quer. Auch für die bewegten Flieger.
function plane(F, col) {
  F.box(0, .08, 0, .13, .13, .95, '#f4f6f8', '#ffffff'); F.box(0, .08, .5, .1, .1, .08, '#e9eef2'); F.box(0, .1, .55, .07, .07, .04, '#e1e6ea');
  F.box(0, .12, .44, .09, .03, .03, '#3d6788'); // Cockpit
  GLOW = .5; for (let i = 0; i < 9; i++) F.box(.066, .12, .3 - i * .08, .004, .025, .035, '#3d6788'), F.box(-.066, .12, .3 - i * .08, .004, .025, .035, '#3d6788'); GLOW = 0;
  F.box(0, .065, .02, 1.05, .022, .22, '#e9eef2'); F.box(0, .065, -.1, .9, .02, .06, '#dfe4e8');
  for (const sx of [-.27, .27]) F.cyl(sx, .02, .06, .04, .07, '#cfd4da', 8);
  F.box(0, .2, -.4, .018, .22, .16, col); F.box(0, .1, -.42, .38, .015, .1, '#e9eef2');
  F.box(0, .045, 0, .135, .02, .9, col);
  for (const z of [.35, -.05]) F.box(0, 0, z, .03, .04, .03, '#353b45');
  GLOW = .012; F.box(-.53, .07, .02, .02, .02, .02, '#e8473f'); GLOW = .03; F.box(.53, .07, .02, .02, .02, .02, '#3aa365'); GLOW = 0;
}

/* ---------- Wiesen: Farbflecken, Blumen, Trampelpfade ---------- */
// Blumen je nach Jahreszeit: im Frühling am meisten, im Winter keine
const BLOOM = () => (SEASON === 'spring' ? 1.5 : SEASON === 'summer' ? 1 : SEASON === 'autumn' ? .35 : 0);
function meadowDetail(T, x, y, grass, rr) {
  // Flecken mit dunklerem und hellerem Gras, damit große Wiesen nicht einfarbig wirken
  for (let i = 0; i < 2 + Math.floor(rr(120) * 3); i++) {
    const w = .14 + rr(121 + i) * .22, d = .1 + rr(126 + i) * .2;
    T.box((rr(131 + i) - .5) * (.9 - w), 0, (rr(136 + i) - .5) * (.9 - d), w, .004, d, shade(grass, rr(141 + i) < .5 ? .86 : 1.1));
  }
  // Wildblumen-Teppich: viele kleine Tupfer in einer Farbe
  if (rr(150) < .18 * BLOOM()) {
    const col = pick(['#ffffff', '#f2c14e', '#c58bf0', '#ff9fc0', '#7fb4ff'], rr(151)), cx = (rr(152) - .5) * .4, cz = (rr(153) - .5) * .4;
    for (let i = 0; i < 14; i++) T.box(cx + (rr(160 + i) - .5) * .4, 0, cz + (rr(180 + i) - .5) * .3, .02, .012, .02, col);
  }
  // Trampelpfad: von einer Straße quer über die Wiese, leicht geschlängelt
  const rd = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => isRoad(x + dx, y + dy));
  if (rd && rr(155) < .25) {
    const [dx, dy] = rd, wob = (rr(156) - .5) * .3, len = .55 + rr(157) * .45;
    for (let i = 0; i < 8; i++) {
      const u = .5 - i / 7 * len, side = wob * Math.sin(i * .9) + (rr(158) - .5) * .2;
      const px = dx ? dx * u : side, pz = dy ? dy * u : side;
      T.box(px, 0, pz, dx ? .13 : .09, .005, dx ? .09 : .13, i % 2 ? '#c9b07a' : '#d1b985');
    }
  }
}

/* ---------- Karte bauen ---------- */
let view = null, W = 64, H = 64, roads = new Set(), water = new Set(), styleOf = () => 'rural', districts = [];
// Gras: sanfte großflächige Farbwechsel statt Schachbrett
const grassAt = (x, y) => { const n = Math.sin(x * .31 + y * .17) * .5 + Math.sin(x * .13 - y * .29 + 1.7) * .5; tmp.set('#8dcf55').lerp(new THREE.Color('#a3d45c'), (n + 1) / 2 * .8 + hxy(x, y, 99) * .06); return '#' + tmp.getHexString(); };
const roadGap = (x, y) => { for (let r = 1; r < 5; r++) for (let i = -r; i <= r; i++) if (isRoad(x + i, y - r) || isRoad(x + i, y + r) || isRoad(x - r, y + i) || isRoad(x + r, y + i)) return r; return 5; }; // Abstand zur nächsten Straße, höchstens 5
const isRoad = (x, y) => roads.has(x + ',' + y), isWater = (x, y) => water.has(x + ',' + y), inMap = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
const LOTS = {
  homes: [['house', 9], ['bungalow', 6], ['rowhouses', 6], ['duplex', 5], ['modern', 5], ['lhouse', 4], ['villa', 3], ['apartment', 5], ['timber', 3], ['shop', 2], ['cafe', 1.5], ['kita', .8], ['playground', 3], ['park', 6], ['allot', 5], ['grove', 5], ['meadow', 5]],
  rural: [['radiomast', .8], ['meadow', 30], ['crop', 22], ['grove', 14], ['orchard', 7], ['pasture', 7], ['hay', 6], ['house', 3], ['farmhouse', 3], ['barn', 3], ['timber', 2], ['bungalow', 1], ['allot', 1], ['lhouse', 2], ['dairy', 1], ['forestry', .8], ['forge', .5], ['contractor', .5], ['windmill', 1], ['greenhouse', 1], ['stable', 1], ['vineyard', 1], ['church', .6], ['turbine', .8], ['watertower', .4], ['solar', .6], ['camping', .4]],
  town: [['radiomast', .4], ['meadow', 26], ['park', 12], ['grove', 12], ['allot', 5], ['playground', 3], ['square', 3], ['orchard', 4], ['house', 4], ['lhouse', 2], ['duplex', 2], ['villa', 3], ['bungalow', 3], ['boutique', 2], ['townhall', .4], ['fitness', .5], ['forge', .3], ['modern', 2], ['rowhouses', 3], ['timber', 2], ['apartment', 3], ['altbau', 3], ['shop', 3], ['cafe', 2], ['kiosk', 1], ['gas', .8], ['church', .8], ['firestation', .6], ['police', .4], ['post', .6], ['supermarket', 1], ['bank', .6], ['kita', 1], ['library', .4], ['sports', .8], ['tennis', .6], ['pool', .4], ['carwash', .4]],
  campus: [['datacenter', 1.2], ['meadow', 22], ['park', 18], ['grove', 14], ['playground', 6], ['square', 5], ['apartment', 4], ['modern', 4], ['villa', 3], ['bungalow', 3], ['tower', 3], ['cafe', 2], ['research', 2], ['hightech', 2], ['pharma', 1], ['fitness', 1], ['kita', 1], ['sports', 1], ['tennis', 1], ['library', 1], ['solar', .6]],
  industry: [['datacenter', 2.5], ['radiomast', .8], ['meadow', 20], ['grove', 18], ['crop', 6], ['warehouse', 5], ['parking', 4], ['tanks', 1.5], ['containers', 2.5], ['workshop', 2.5], ['factory', 1.5], ['hightech', 1.5], ['printshop', 1], ['chemical', .8], ['papermill', .6], ['steelworks', .5], ['contractor', 1], ['spedition', 2], ['lumber', 2], ['crane', 1.2], ['recycling', 1.2], ['silo', 1.2], ['coldstore', 1.2], ['autoshop', 2], ['officehall', 2], ['baustoff', 1.5], ['bigstore', 1], ['kiosk', 1], ['solar', 1.5], ['turbine', 1.2], ['powerplant', .6], ['gas', 1], ['carwash', 1], ['watertower', .6], ['firestation', .5]],
  lake: [['meadow', 24], ['grove', 14], ['park', 12], ['house', 6], ['villa', 5], ['bungalow', 5], ['modern', 3], ['timber', 2], ['cafe', 2], ['playground', 3], ['allot', 2], ['square', 1], ['holiday', 1.5], ['restaurant', 1], ['fishery', .8], ['shipyard', .6], ['lhouse', 2], ['duplex', 1], ['camping', 1.5], ['boathouse', 1.5], ['pool', 1], ['church', .6], ['tennis', .6]],
  oldtown: [['timber', 12], ['altbau', 6], ['rowhouses', 4], ['square', 6], ['cafe', 4], ['restaurant', 2], ['boutique', 4], ['shop', 4], ['kiosk', 1], ['church', 1.2], ['townhall', .5], ['hotel', 1], ['bank', .5], ['post', .5], ['library', .6], ['park', 7], ['grove', 4], ['meadow', 6], ['playground', 1], ['allot', 1]],
  leisure: [['meadow', 26], ['grove', 22], ['park', 8], ['pasture', 6], ['orchard', 5], ['hay', 3], ['playground', 4], ['camping', 3], ['holiday', 2], ['stable', 2], ['tennis', 1.5], ['sports', 1], ['pool', 1], ['restaurant', 1], ['cafe', 1], ['bungalow', 1], ['timber', 1]],
  city: [['tower', 14], ['apartment', 9], ['altbau', 8], ['shop', 7], ['cafe', 5], ['park', 14], ['square', 10], ['parking', 5], ['grove', 8], ['meadow', 6], ['kiosk', 2], ['boutique', 5], ['townhall', .6], ['fitness', 1], ['restaurant', 1], ['parkhaus', 1.5], ['bank', 1.5], ['post', 1], ['police', .8], ['supermarket', 1], ['church', 1], ['hotel', 1], ['library', .6]],
};
const NATURE = /^(meadow|crop|grove|park|pasture|hay|orchard|allot|square|playground)$/, NEEDS_ROAD = /shop|tower|cafe|kiosk|altbau|gas|supermarket|parkhaus|carwash|post|bank|police|firestation|spedition|bigstore|autoshop/;
const weighted = (list, r) => { let t = 0; for (const e of list) t += e[1]; let a = r * t; for (const e of list) { a -= e[1]; if (a < 0) return e[0]; } return list[0][0]; };
function facing(x, y) {
  // vorn = Richtung zur nächsten Straße (bevorzugt die zur Kamera)
  for (const [dx, dy, rot] of [[0, 1, 0], [1, 0, Math.PI / 2], [0, -1, Math.PI], [-1, 0, -Math.PI / 2]]) if (isRoad(x + dx, y + dy)) return rot;
  return hxy(x, y, 11) < .5 ? 0 : Math.PI / 2;
}

const SC = HAUS; // Gebäude füllen ihr Grundstück
const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
// Gemeinsame Werte für Tageszeit und Jahreszeit: uLights = wie viele Fenster leuchten (0 = keins, 1 = alle), uSnow = Schnee auf Dächern
const SKYU = { uLights: { value: 0 }, uSnow: { value: 0 }, uTime: { value: 0 } };
mat.onBeforeCompile = (sh) => {
  bendUniform(sh); Object.assign(sh.uniforms, SKYU, LU, { uTone: tone, uHaze: haze });
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow; varying vec3 vWPos; varying float vEdge; varying vec3 vDir;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvGlow = glow; vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvDir = normalize(vec3(bcP.x - bcMid.x, bcP.y + ' + BALL.toFixed(4) + ', bcP.z - bcMid.y)); vEdge = (viewMatrix * vec4(vDir, 0.0)).z;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float uLights; uniform float uSnow; uniform float uTime; uniform vec3 uTone; uniform vec3 uHaze; varying float vEdge; varying vec3 vDir; varying float vGlow; varying vec3 vWPos;\n' + LIGHT)
    // Schnee: nur auf nach oben zeigenden Flächen über dem Boden (Dächer, Baumkronen, Mauern), Straßen bleiben frei
    .replace('#include <color_fragment>', `#include <color_fragment>
      if (uSnow > 0.0 && !(vGlow > 0.994 && vGlow < 0.998)) { // Tiere (NOSNOW) bleiben frei
        vec3 wn = normalize(cross(dFdx(vWPos), dFdy(vWPos)));
        float sn = uSnow * smoothstep(0.45, 0.8, abs(wn.y)) * step(0.012, vWPos.y) * (0.85 + 0.15 * fract(sin(dot(floor(vWPos.xz * 9.0), vec2(12.9898, 78.233))) * 43758.5453));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.94, 1.0), sn * 0.8);
      }`)
    // Fenster und Laternen leuchten nachts (vGlow > 0); je später es ist, desto weniger Fenster sind noch hell
    // Serverschrank-Lämpchen (glow = 1) blinken immer, jedes in eigenem Takt; nachts heller
    .replace('#include <opaque_fragment>', `${HAZE}
      if (vGlow > 0.998) { float ph = fract(sin(dot(floor(vWPos * 60.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453); float on = step(0.35, fract(uTime * (0.6 + ph * 1.4) + ph)); outgoingLight = mix(outgoingLight, vec3(0.3, 0.62, 1.0) * (1.0 + bcL.a * 1.5), 0.35 + 0.65 * on); }
      else if (vGlow > 0.0 && vGlow < 0.994 && vGlow <= bcL.a) outgoingLight = vGlow < 0.008 ? vec3(1.0, 0.93, 0.7) : vGlow < 0.02 ? vec3(1.0, 0.12, 0.08) : vGlow < 0.04 ? vec3(0.35, 0.65, 1.0) : fract(vGlow * 37.0) > 0.8 ? vec3(0.75, 0.88, 1.0) : vec3(1.0, 0.8, 0.45);
      #include <opaque_fragment>`);
};
let staticGroup = null, dynGroup = null, labels = [], picks = [];

// Alles Unbewegte der Karte in zwei Netze zeichnen: S = Gebäude und Bäume, G = Boden
function fillStatic(S, G) {
  const M = (x, y, rot, s) => frame(S, x, y, rot, s);
  winSeed = 0; lampSpots = []; anims = []; treeGrid = new Map();
  const R = Math.ceil((Math.max(W, H) / 2 * Math.SQRT2 + 3.2) / Math.pow(.5, -.25) - Math.min(W, H) / 2) + 1; // Rand um die Karte (onIsland schneidet zu)
  const busy = new Set([...view.customers.flatMap(custTiles), ...view.firms.map((f) => f.x + ',' + f.y), ...(view.map.sites || []).map(([x, y]) => x + ',' + y)]);
  const treeSet = new Set((view.map.trees || []).map((t) => Math.round(t[0]) + ',' + Math.round(t[1])));
  const placed = new Map();

  for (let y = -R; y < H + R; y++) for (let x = -R; x < W + R; x++) {
    const T = frame(G, x, y), rr = (k) => hxy(x, y, k);
    const arm = inMap(x, y) ? 9 : armGap(x, y);
    if (!inMap(x, y) && arm === 0) { road(frame(G, x, y, 0, 1, .008), x, y); continue; }
    if (!inMap(x, y) && !(arm < 3 && onIsland(x, y) && !dirt.has(x + ',' + y))) { if (!onIsland(x, y) || inRim(x, y) || (y >= H && country(x, y) < 1.4) || laneDist(x, y, 2) < 1.5 || umlandDist(x, y, 2) < 1.5) continue; if (dirt.has(x + ',' + y)) { dirtPath(T, dirt.get(x + ',' + y), x, y); continue; } const out = Math.max(-x, -y, x - W + 1, y - H + 1);
      // vereinzelt Höfe und Häuschen auch außerhalb, damit die Bebauung ausfranst
      if (out <= 8 && rr(46) < .09 - out * .01) { lot(T, M, x, y, pick(['crop', 'crop', 'hay', 'pasture'], rr(47)), 'rural', rr); continue; }
      if (out <= 7 && rr(40) < .06 - out * .007) { const st = styleOf(Math.max(0, Math.min(W - 1, x)), Math.max(0, Math.min(H - 1, y))), kind = st === 'industry' ? 'warehouse' : st === 'city' ? 'apartment' : pick(['house', 'farmhouse', 'barn', 'bungalow', 'timber'], rr(41)); T.box(0, 0, 0, .94, .008, .94, shade(grassAt(x, y), 1.05)); B[kind](M(x, y, rr(42) < .5 ? 0 : Math.PI / 2, SC), (k) => rr(43 + k)); continue; }
      if (rr(6) < .7 - out * .045 + .2 * Math.sin(x * .4 + y * .3)) plantTree(M(x, y), tries((a) => a ? [(rr(300 + a) - .5) * .7, (rr(310 + a) - .5) * .7] : [(rr(13) - .5) * .7, (rr(14) - .5) * .7]), (k) => rr(30 + k), rr(15) < .3 ? 'pine' : rr(15) < .45 ? 'bush' : 'round'); if (rr(2) < .5 - out * .03) plantTree(M(x, y), tries((a) => a ? [(rr(320 + a) - .5) * .7, (rr(330 + a) - .5) * .7] : [(rr(3) - .5) * .6, (rr(4) - .5) * .6]), (k) => rr(10 + k), rr(5) < .4 ? 'pine' : 'round'); continue; }
    if (isWater(x, y)) {
      waterTile(T, x, y);
      if (rr(2) < .25) T.box((rr(3) - .5) * .5, -.049, (rr(4) - .5) * .5, .14 + rr(5) * .1, .002, .012, '#bfe6f7');
      if (rr(6) < .04) { const B2 = frame(T.M, x + (rr(7) - .5) * .4, y + (rr(8) - .5) * .4, rr(9) < .5 ? 0 : Math.PI / 2); B2.box(0, -.07, 0, .1, .05, .24, '#ffffff', '#e9e1cf'); B2.box(0, -.02, -.02, .07, .04, .08, '#f4f4f4'); if (rr(10) < .6) { B2.cyl(0, -.02, .03, .006, .3, '#999', 4); const a = B2.T(0, .26, .03), b = B2.T(0, .01, .03), c = B2.T(0, .01, .13); T.M.tri(a, b, c, '#ffffff'); } }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!isWater(x + dx, y + dy)) {
        T.box(dx * .45, -.06, dy * .45, dx ? .1 : 1, .06, dy ? .1 : 1, P.sand);
        if (hxy(x, y, 40 + dx + 2 * dy) < .12) { const F2 = frame(T.M, x, y, dx ? (dx > 0 ? Math.PI / 2 : -Math.PI / 2) : (dy > 0 ? 0 : Math.PI)); F2.box(0, -.03, .22, .14, .02, .5, '#a8714e'); for (const sx of [-.06, .06]) for (const sz of [.05, .4]) F2.box(sx, -.12, sz, .02, .1, .02, '#6b4a33'); }
      }
      continue;
    }
    if (isRoad(x, y)) { road(T, x, y); continue; }
    if (dirt.has(x + ',' + y)) { T.box(0, -.02, 0, 1, .02, 1, grassAt(x, y)); dirtPath(T, dirt.get(x + ',' + y), x, y); continue; }
    const style = x >= 74 && armGap(x, y) < 3 ? 'homes' : styleOf(Math.max(0, Math.min(W - 1, x)), Math.max(0, Math.min(H - 1, y)));
    if (busy.has(x + ',' + y)) { T.box(0, -.02, 0, 1, .02, 1, grassAt(x, y)); continue; }
    let type = treeSet.has(x + ',' + y) && rr(8) < .6 ? (style === 'rural' ? 'grove' : 'park') : weighted(LOTS[style] || LOTS.town, rr(1));
    const nearRoad = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => isRoad(x + dx, y + dy));
    const nearBusy = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([dx, dy]) => busy.has((x + dx) + ',' + (y + dy)));
    if (type === 'parking' && !nearRoad) type = style === 'industry' ? 'warehouse' : 'park';
    // Zum Inselrand hin läuft die Bebauung in Wiese und Wald aus, damit keine harte Kante entsteht
    const edge = armGap(x, y) < 3 ? 9 : Math.min(x, y, W - 1 - x, H - 1 - y);
    const fr = 3.2 + 2.2 * Math.sin(x * .37 + y * .23) + 1.2 * Math.sin(x * .11 - y * .41 + 2);
    if (edge < fr && rr(77) > edge / fr + .05) type = rr(78) < .55 ? 'grove' : 'meadow';
    // Häuser stehen an Straßen. Weiter weg werden es weniger, dort liegen Gärten, Parks, Felder und Wald, und die Stadt franst von selbst aus
    const far = roadGap(x, y), core = style === 'city' || style === 'oldtown';
    if (far > 1 && rr(79) < (far === 2 && style === 'homes' ? .1 : far === 2 ? .35 : far === 3 ? .75 : .95)) type = far > 3 && edge < 14 ? pick(['grove', 'grove', 'meadow', 'crop', 'pasture', 'hay'], rr(80)) : pick(core ? ['park', 'park', 'grove', 'allot'] : ['meadow', 'grove', 'orchard', 'allot', 'park', 'crop'], rr(80));
    if (NEEDS_ROAD.test(type) && !nearRoad) type = style === 'city' ? 'apartment' : style === 'industry' ? 'warehouse' : 'house';
    // Rund um Kunden und Firmen bleibt es frei, damit sie herausstechen
    if (nearBusy && !/meadow|crop|grove|park|pasture|hay|orchard|allot/.test(type)) type = style === 'rural' || style === 'industry' ? 'meadow' : 'park';
    // Gleiche Gebäude nicht direkt nebeneinander: neu würfeln
    const same = (t) => [[-1, 0], [0, -1], [-1, -1], [1, -1], [-2, 0], [0, -2]].some(([dx, dy]) => placed.get((x + dx) + ',' + (y + dy)) === t);
    for (let i = 0; i < 6 && !NATURE.test(type) && same(type); i++) { const t2 = weighted(LOTS[style] || LOTS.town, rr(200 + i)); if (NATURE.test(t2) || (NEEDS_ROAD.test(t2) && !nearRoad) || (t2 === 'parking' && !nearRoad)) continue; type = t2; }
    if (!NATURE.test(type)) placed.set(x + ',' + y, type);
    lot(T, M, x, y, type, style, rr);
  }

  airport(G, S);
  port.fill(S, G, busy); hamlets.fill(S, G); space.fill(S, G);
}
// Zeichner der Hafenstadt mit dem Werkzeug dieser Datei
const kit = { hxy, pick, shade, windows, door, sign, scaffold, truck, car, chimney, awning, B, P, frame, sub, road, facing, tree, Mesher, dispose, boat: (i) => makeBoat(i), birdGeo: () => birdGeo(), low: () => LOW, grass: (x, y) => grassAt(x, y), mesh: (M) => M.mesh(mat),
  // Fenster brauchen je Haus einen eigenen Wert, sonst fielen sie in der Ferne zu einem Lichtpunkt zusammen
  glow(v, fn) { GLOW = v >= .04 ? v + (++winSeed % 1e4) * 1e-7 : v; fn(); GLOW = 0; },
  lamp: (p) => lampSpots.push(p), vehicle: (col, kind) => makeCar(col, kind), weighted, inCity: (x, y) => inMap(x, y) || onIsland(x, y),
  lot: (G, S, x, y, type) => lot(frame(G, x, y), (a, b, rot, s) => frame(S, a, b, rot, s), x, y, type, 'rural', (k) => hxy(x, y, k)),
  trees(S, x, y, n, r) { const F = frame(S, x, y); for (let i = 0; i < n; i++) plantTree(F, tries((a) => [(r(i * 20 + a) - .5) * .7, (r(i * 20 + 10 + a) - .5) * .7]), (k) => r(90 + i * 5 + k), r(80 + i) < .2 ? 'bush' : 'round'); } };
const port = createPort(kit), corps = createCorps(kit), towns = createVillages(kit), hamlets = createHamlets(kit), umland = createUmland(kit), space = createSpace(kit), site = createSite(kit), travel = createTravel({ ...kit, plane: (F, col) => plane(F, col), cargo: port.cargo });
const SPACE_SIGN = { name: SPACE.name, x: SPACE.x0 + 10, y: SPACE.y0 + 6, h: 0 };
const country = (x, y) => (y >= H - .5 && y <= PORT.y0 ? countryDist(x, y) : Infinity); // Abstand zur Landstraße
function build() {
  const S = new Mesher(true), G = new Mesher(true, true);
  meadow(G); fillStatic(S, G);
  const sm = S.chunks(mat), gm = G.chunks(mat);
  sm.traverse((o) => { o.castShadow = true; o.receiveShadow = true; }); gm.traverse((o) => { o.receiveShadow = true; });
  dispose(staticGroup);
  staticGroup = new THREE.Group(); staticGroup.add(gm, sm, lampPools()); sceneS.add(staticGroup); dirty = true; detail = -1;
  winLights(0, S); buildAnims(); if (animOn()) { port.animate(scene); travel.build(scene, AP, mid.value, planet.height); space.build(scene); } else { port.drop(); travel.drop(); space.drop(); }
  towns.build(sceneS, scene, mat, mid.value, planet.height); site.build(sceneS, scene, mid.value, planet.height); umland.build(sceneS, scene, mid.value, planet.height);
  stats.tris = (S.p.length + G.p.length) / 9;
  renderer.shadowMap.needsUpdate = true;
}

// Fenster und Laternen als Punkte für die Ferne: 0 = Füllbebauung, 1 = Kunden und Firmen
const winPoints = [null, null];
function winLights(k, S) {
  const l = windowsOf(S.p, S.g, []); if (!k) for (const p of lampSpots) l.push(p[0], Math.max(.3, p[1]), p[2], 0);
  dispose(winPoints[k]); scene.add(winPoints[k] = lightPoints(l));
}

/* ---------- Ausfransen: Straßen enden nicht alle auf einer Linie ----------
   Straßen, die bis an den Kartenrand laufen, enden unterschiedlich: manche hören früher auf und gehen als
   Feldweg weiter, andere laufen als Feldweg noch ein Stück auf die Insel hinaus. */
/* Stadtteile, die über den Kartenrand hinauswachsen, damit die Stadt nicht am Rechteck aufhört: Straßen und Häuser als Kulisse.
   Der erste Punkt ist die letzte Straßenkachel auf der Karte. Endet dort keine Straße, entfällt der Zug. Züge, die draußen beginnen, müssen einen früheren kreuzen. */
const ARMS = [
  [[79, 29], [88, 29]], [[79, 38], [88, 38]], [[84, 25], [84, 42]], [[84, 34], [88, 34]], // neues Wohnviertel im Osten
  [[33, 63], [33, 69]], [[33, 67], [26, 67]], // Vorstadt nach Süden
  [[0, 30], [-8, 30]], // das Dorf zieht sich an seiner Straße nach Westen
];
let arms = new Set();
const armGap = (x, y) => { for (let r = 0; r < 4; r++) for (let i = -r; i <= r; i++) for (const k of [[x + i, y - r], [x + i, y + r], [x - r, y + i], [x + r, y + i]]) if (arms.has(k + '')) return r; return 9; };
function growArms() {
  arms = new Set();
  for (const [a, ...rest] of ARMS) {
    let [x, y] = a; const way = [a + '']; for (const [u, v] of rest) while (x !== u || y !== v) { x += Math.sign(u - x); y += Math.sign(v - y); way.push(x + ',' + y); }
    if (inMap(...a) ? !isRoad(...a) : !way.some((k) => arms.has(k))) continue; // hinge in der Luft
    if (inMap(...a)) rimExit.add(way.shift()); for (const k of way) arms.add(k);
  }
}
let dirt = new Map(), thin = new Map(); // "x,y" -> Achse ('x' oder 'y') und Breite des Feldwegs
// An Straßen, an denen Kunden oder Firmen liegen, wird nicht gekürzt
// Konzerne und Stadion belegen 3×3 Kacheln, alle anderen Kunden eine
// Tierpark und Freizeitpark belegen 5×5 Kacheln
const footR = (c) => (c.kind === 'zoo' || c.kind === 'park' ? 2 : c.kind === 'corp' || c.kind === 'stadium' ? 1 : 0);
const bigKind = (c) => footR(c) > 0;
const custTiles = (c) => { const r = footR(c), out = []; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) out.push((c.x + dx) + ',' + (c.y + dy)); return out; };
let busyTiles = new Set();
const nearBusyTile = (x, y) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (busyTiles.has((x + dx) + ',' + (y + dy))) return true; return false; };
function fray() {
  dirt = new Map(); thin = new Map();
  const edges = [];
  for (let i = 0; i < W; i++) { edges.push([i, 0, 0, 1]); edges.push([i, H - 1, 0, -1]); }
  for (let j = 0; j < H; j++) { edges.push([0, j, 1, 0]); edges.push([W - 1, j, -1, 0]); }
  for (const [x0, y0, dx, dy] of edges) {
    if (!isRoad(x0, y0) || !isRoad(x0 + dx, y0 + dy) || rimExit.has(x0 + ',' + y0)) continue;
    const axis = dx ? 'x' : 'y', h = hxy(x0, y0, 501);
    // kürzen: bis zu 5 Felder, nur gerade Stücke ohne Abzweig
    const cut = Math.floor(h * 6);
    let k = 0;
    for (; k < cut; k++) {
      const x = x0 + dx * k, y = y0 + dy * k;
      const side = dx ? isRoad(x, y - 1) || isRoad(x, y + 1) : isRoad(x - 1, y) || isRoad(x + 1, y);
      if (side || nearBusyTile(x, y)) break;
    }
    for (let i = 0; i < k; i++) { const x = x0 + dx * i, y = y0 + dy * i; roads.delete(x + ',' + y); if (hxy(x, y, 502) < .85 || i > 0) dirt.set(x + ',' + y, axis); }
    // nach außen als Feldweg verlängern
    // und dort schmaler werden lassen, bis nur noch Wiese da ist
    const ext = 3 + Math.floor(hxy(x0, y0, 503) * 6), way = [];
    for (let i = 1; i <= ext; i++) { const x = x0 - dx * i, y = y0 - dy * i; if (!onIsland(x, y)) break; way.push(x + ',' + y); }
    way.forEach((q, i) => { dirt.set(q, axis); thin.set(q, Math.min(1, (way.length - i) / 4)); });
  }
}
function dirtPath(T, axis, x, y) {
  const F2 = frame(T.M, x, y, axis === 'x' ? Math.PI / 2 : 0);
  const w = thin.get(x + ',' + y) ?? 1, sand = '#' + new THREE.Color(grassAt(x, y)).lerp(new THREE.Color('#cbb38a'), .35 + .65 * w).getHexString();
  if (w > .8) F2.box(0, 0, 0, .34, .006, 1, sand);
  const rut = w > .8 ? '#b39a72' : sand; F2.box(-.09, .006, 0, .06, .003, w > .3 ? 1 : .6, rut); F2.box(.09, .006, 0, .06, .003, w > .3 ? 1 : .6, rut);
  if (hxy(x, y, 504) < .4) F2.blob(.3, .04, (hxy(x, y, 505) - .5) * .6, .05, '#7cc24a', x * 7 + y, .8);
}

/* ---------- Umland: abgerundeter Wiesenrand um das Spielfeld, der ins Gelände des Planeten übergeht ---------- */
function islandR(a) {
  // rundliches Rechteck (Superellipse), so groß, dass auch die Ecken des Spielfelds sicher draufliegen.
  // Breite und Höhe getrennt, denn die Karte ist seit 1.5.9 breiter als hoch.
  const c = Math.abs(Math.cos(a)), s2 = Math.abs(Math.sin(a)), e = 4, k = Math.pow(.5, -1 / e);
  const wob = 1 + Math.sin(a * 5 + 1.3) * .015 + Math.sin(a * 11 + .4) * .01;
  const ax = (W / 2 * Math.SQRT2 + 3.2) / k, ay = (H / 2 * Math.SQRT2 + 3.2) / k;
  return Math.pow(Math.pow(c / ax, e) + Math.pow(s2 / ay, e), -1 / e) * wob;
}
function onIsland(x, y, add = -.8) { const cx = (W - 1) / 2, cy = (H - 1) / 2, dx = x - cx, dy = y - cy; return Math.hypot(dx, dy) < islandR(Math.atan2(dy, dx)) + add; }
function meadow(G) {
  const cx = (W - 1) / 2, cz = (H - 1) / 2, hw = W / 2, hh = H / 2, steps = 12;
  // Winkel: gleichmäßig plus genau die vier Ecken des Spielfelds, damit der Grasrand lückenlos anschließt
  const A = []; for (let i = 0; i < 156; i++) A.push(i / 156 * 6.2832); const ca = Math.atan2(hh, hw); A.push(ca, Math.PI - ca, Math.PI + ca, 2 * Math.PI - ca);
  A.sort((p, q) => p - q);
  const rows = A.map((a) => {
    const c = Math.cos(a), s2 = Math.sin(a), r0 = Math.min(hw / Math.max(Math.abs(c), 1e-9), hh / Math.max(Math.abs(s2), 1e-9)), r1 = islandR(a), out = [];
    for (let k = 0; k <= steps; k++) { const d = r0 + (r1 - r0) * k / steps; out.push([cx + c * d, 0, cz + s2 * d]); }
    out.push([cx + c * (r1 + 3), -.06, cz + s2 * (r1 + 3)]); return out; // taucht ins Gelände ein
  });
  for (let i = 0; i < rows.length; i++) { const a = rows[i], b = rows[(i + 1) % rows.length]; for (let k = 0; k <= steps; k++) G.quad(a[k], b[k], b[k + 1], a[k + 1], grassAt(Math.round(a[k][0]), Math.round(a[k][2]))); }
}

// Hier geht eine Landstraße ab: Kachel -> [Verbindung, Richtung nach draußen, bin ich am Stadtende?]
const exits = new Map(LINKS.flatMap((l) => [[l.a + '', [l, l.dir, true]], [l.b + '', [l, l.dir.map((k) => -k), false]]]));
const exitTo = (x, y, dx, dy) => { if (dx < 0 && x === JOINT[0] && y === JOINT[1]) return true; const e = exits.get(x + ',' + y); return !!e && e[1][0] === dx && e[1][1] === dy; };
// Kurven und Straßenenden sind rund. Alles um den Punkt (cx, cz), Winkel a0 bis a1, r0/r1 = innerer und äußerer Radius, h = Höhe
function arc(T, cx, cz, a0, a1, r0, r1, h, col, seg = 7) {
  const p = (r, a, y = h) => T.T(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r);
  for (let i = 0; i < seg; i++) {
    const a = a0 + (a1 - a0) * i / seg, b = a0 + (a1 - a0) * (i + 1) / seg;
    if (r0 > 0) T.M.quad(p(r0, b), p(r1, b), p(r1, a), p(r0, a), col); else T.M.tri(p(0, a), p(r1, b), p(r1, a), col);
    if (h > .01) { T.M.quad(p(r1, a), p(r1, b), p(r1, b, -.02), p(r1, a, -.02), col); if (r0 > 0) T.M.quad(p(r0, b), p(r0, a), p(r0, a, -.02), p(r0, b, -.02), col); }
  }
}
// Zwickel zwischen dem runden Gehweg und der Ecke des Felds
function nook(T, cx, cz, a0, r, col, seg = 7) {
  const s = Math.sign(Math.cos(a0 + Math.PI / 4)), u = Math.sign(Math.sin(a0 + Math.PI / 4)), c = T.T(cx + s * r, 0, cz + u * r), p = (a) => T.T(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r);
  for (let i = 0; i < seg; i++) T.M.tri(c, p(a0 + Math.PI / 2 * i / seg), p(a0 + Math.PI / 2 * (i + 1) / seg), col);
}
// Geht es am Dorfende auf einer Straße im Umland weiter?
const goesOn = (x, y, dx) => laneTiles.has(x + ',' + y) && umlandDist(x + dx * .7, y, 1) < .2;
function road(T, x, y, square) {
  const ex = rimExit.has(x + ',' + y), n = { e: isRoad(x + 1, y) || exitTo(x, y, 1, 0) || goesOn(x, y, 1), w: isRoad(x - 1, y) || exitTo(x, y, -1, 0) || goesOn(x, y, -1), s: isRoad(x, y + 1) || exitTo(x, y, 0, 1), nn: isRoad(x, y - 1) || (ex && y === 0) || exitTo(x, y, 0, -1) }, cnt = n.e + n.w + n.s + n.nn;
  // Gehweg an den Seiten ohne Straße, Bordstein
  const wild = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => dirt.has((x + dx) + ',' + (y + dy))), sx = n.e ? 1 : -1, sz = n.s ? 1 : -1, Q = Math.PI / 2;
  if (!square && !wild && cnt === 2 && n.e !== n.w && n.s !== n.nn) { // Kurve um die innere Ecke
    const cx = sx * .5, cz = sz * .5, a0 = sx > 0 ? (sz > 0 ? Math.PI : Q) : sz > 0 ? -Q : 0, ring = (r0, r1, h, col) => arc(T, cx, cz, a0, a0 + Q, r0, r1, h, col);
    ring(.145, .855, 0, P.road); ring(0, .14, .025, P.walk); ring(.14, .15, .03, P.curb); ring(.85, .86, .03, P.curb); ring(.86, 1, .025, P.walk); nook(T, cx, cz, a0, 1, grassAt(x, y));
    for (const k of [.2, .7]) arc(T, cx, cz, a0 + Q * k - .11, a0 + Q * k + .22, .4825, .5175, .002, P.line, 2);
    if (hxy(x, y, 21) < .35) { const w = a0 + Q / 2, lx = cx + Math.cos(w) * .93, lz = cz + Math.sin(w) * .93, ix = cx + Math.cos(w) * .86, iz = cz + Math.sin(w) * .86; T.cyl(lx, 0, lz, .012, .36, '#4a4f58', 5); T.box((lx + ix) / 2, .36, (lz + iz) / 2, .07, .02, .07, '#4a4f58'); GLOW = 1 / 255; T.box(ix, .345, iz, .04, .015, .04, '#fff3b0'); GLOW = 0; lampSpots.push(T.T(ix, 0, iz)); }
    return;
  }
  if (!square && !wild && cnt === 1) { // Straßenende: halbrund
    const a = n.e ? 0 : n.s ? Q : n.w ? Math.PI : -Q, F = frame(T.M, x, y, -a);
    F.box(.25, -.02, 0, .5, .02, .72, P.road); for (const s of [-1, 1]) { F.box(.25, -.02, s * .43, .5, .045, .14, P.walk); F.box(.25, -.02, s * .355, .5, .05, .012, P.curb); }
    arc(F, 0, 0, Q, 3 * Q, 0, .355, 0, P.road, 10); arc(F, 0, 0, Q, 3 * Q, .35, .362, .03, P.curb, 10); arc(F, 0, 0, Q, 3 * Q, .36, .5, .025, P.walk, 10); nook(F, 0, 0, Q, .5, grassAt(x, y)); nook(F, 0, 0, Math.PI, .5, grassAt(x, y));
    return;
  }
  T.box(0, -.02, 0, 1, .02, 1, P.road);
  const side = (dx, dz, along) => { T.box(dx * .43, -.02, dz * .43, along ? 1 : .14, .045, along ? .14 : 1, P.walk); T.box(dx * .355, -.02, dz * .355, along ? 1 : .012, .05, along ? .012 : 1, P.curb); };
  const way = (dx, dy) => dirt.has((x + dx) + ',' + (y + dy)); // hier geht ein Feldweg weiter, ohne Bordstein
  if (!n.e && !way(1, 0)) side(1, 0, false); if (!n.w && !way(-1, 0)) side(-1, 0, false); if (!n.s && !way(0, 1)) side(0, 1, true); if (!n.nn && !way(0, -1)) side(0, -1, true);
  // Ecken der Gehwege bei Kreuzungen
  for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if ((dx > 0 ? n.e : n.w) && (dy > 0 ? n.s : n.nn) && !isRoad(x + dx, y + dy)) T.box(dx * .43, -.02, dy * .43, .14, .045, .14, P.walk);
  if (cnt === 2 && n.e && n.w) for (let i = 0; i < 2; i++) T.box(-.25 + i * .5, -.002, 0, .22, .004, .035, P.line);
  else if (cnt === 2 && n.s && n.nn) for (let i = 0; i < 2; i++) T.box(0, -.002, -.25 + i * .5, .035, .004, .22, P.line);
  // Zebrastreifen vor Kreuzungen
  const cross = (ax, ay) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => isRoad(ax + dx, ay + dy)).length >= 3;
  if (cnt === 2 && n.e && n.w) for (const dx of [1, -1]) if (cross(x + dx, y)) for (let i = 0; i < 5; i++) T.box(dx * .38, -.002, -.28 + i * .14, .14, .004, .07, P.line);
  if (cnt === 2 && n.s && n.nn) for (const dy of [1, -1]) if (cross(x, y + dy)) for (let i = 0; i < 5; i++) T.box(-.28 + i * .14, -.002, dy * .38, .07, .004, .14, P.line);
  if (cnt >= 3 && hasLight(x, y)) drawSignals(T, x, y);
  // Laternen
  if (cnt === 2 && hxy(x, y, 21) < .35) {
    const [lx, lz] = n.e ? [0, .43] : [.43, 0];
    T.cyl(lx, 0, lz, .012, .36, '#4a4f58', 5); T.box(lx - (n.e ? 0 : .04), .36, lz - (n.e ? .04 : 0), n.e ? .03 : .1, .02, n.e ? .1 : .03, '#4a4f58');
    GLOW = 1 / 255; T.box(lx - (n.e ? 0 : .07), .345, lz - (n.e ? .07 : 0), .04, .015, .04, '#fff3b0'); GLOW = 0;
    lampSpots.push(T.T(lx - (n.e ? 0 : .12), 0, lz - (n.e ? .12 : 0)));
  }
}

// Kunden und Firmen zeigen ihre Vorderseite immer zur Kamera, damit man sie erkennt
const faceCam = (x, y) => isRoad(x + 1, y) && !isRoad(x, y + 1) ? Math.PI / 2 : 0;
function lot(T, M, x, y, type, style, rr) {
  const grass = grassAt(x, y);
  const rot = facing(x, y), F = M(x, y, rot), r = (k) => rr(30 + k);
  const base = (col) => T.box(0, -.02, 0, 1, .02, 1, col);
  switch (type) {
    case 'crop': {
      base('#8b6a3e'); const c = pick(['#e9c46a', '#9fc76b', '#c9a35a'], rr(3)), ax = rr(4) < .5;
      for (let i = 0; i < 6; i++) T.box(ax ? -.4 + i * .16 : 0, 0, ax ? 0 : -.4 + i * .16, ax ? .09 : .9, .05, ax ? .9 : .09, c);
      return;
    }
    case 'pasture': {
      base(grass); for (let i = 0; i < 4; i++) { T.box(-.45 + i * .3, 0, .45, .02, .08, .02, '#fff'); T.box(-.45 + i * .3, 0, -.45, .02, .08, .02, '#fff'); }
      T.box(0, .05, .45, .92, .015, .01, '#fff'); T.box(0, .05, -.45, .92, .015, .01, '#fff');
      for (let i = 0; i < 2; i++) { const sx = (rr(5 + i) - .5) * .5, sz = (rr(7 + i) - .5) * .5; noSnow(() => { T.box(sx, .04, sz, .12, .07, .07, '#f4f4f4'); T.box(sx + .07, .07, sz, .04, .04, .04, '#353b45'); }); }
      return;
    }
    case 'grove': base(grass); for (let i = 0; i < 4; i++) plantTree(M(x, y), tries((a) => a ? [(rr(300 + i * 10 + a) - .5) * .7, (rr(350 + i * 10 + a) - .5) * .7] : [(rr(10 + i) - .5) * .7, (rr(20 + i) - .5) * .7]), (k) => rr(40 + i * 5 + k), rr(50 + i) < (style === 'rural' ? .45 : .2) ? 'pine' : 'round'); return;
    case 'park': {
      base(grass);
      const ax = rr(3) < .5, F2 = M(x, y, ax ? 0 : Math.PI / 2);
      F2.box(0, 0, 0, .16, .006, 1, '#e6dfcf');
      // Bank und Brunnen/Beet freihalten, Bäume links und rechts vom Weg
      blockSpot(F2, .14, .1, .09); blockSpot(F2, -.22, -.2, .1);
      for (let i = 0; i < 2 + Math.floor(rr(4) * 2); i++) {
        const spot = (side, off, along) => { const a = side * (.22 + off * .15), b = (along - .5) * .7; return ax ? [a, b] : [b, a]; };
        plantTree(M(x, y), tries((a) => a ? spot(rr(400 + i * 10 + a) < .5 ? -1 : 1, rr(450 + i * 10 + a), rr(500 + i * 10 + a)) : spot(rr((ax ? 10 : 20) + i) < .5 ? -1 : 1, rr((ax ? 15 : 17) + i), rr(25 + i))), (k) => rr(40 + i * 5 + k), rr(30 + i) < .2 ? 'pine' : 'round');
      }
      F2.box(.14, 0, .1, .04, .045, .14, '#7a5236'); F2.box(.15, .045, .1, .06, .012, .16, '#a8714e');
      if (rr(5) < .35) { F2.cyl(-.22, 0, -.2, .1, .035, '#d9d4c8', 10, '#5cc0ec'); F2.cyl(-.22, .035, -.2, .012, .07, '#d9d4c8', 5); }
      else if (rr(5) < .7) { F2.cyl(-.22, 0, -.2, .1, .03, '#7a5236', 8); for (let i = 0; i < 5; i++) F2.box(-.22 + (rr(60 + i) - .5) * .12, .03, -.2 + (rr(65 + i) - .5) * .12, .025, .02, .025, pick(['#e8473f', '#f2c14e', '#fff', '#c58bf0'], rr(70 + i))); }
      return;
    }
    case 'playground': {
      base(grass); T.box(0, 0, 0, .86, .01, .86, '#e9c98f');
      T.box(-.2, 0, -.2, .26, .03, .26, '#d9b070'); T.box(-.2, .03, -.2, .22, .005, .22, '#f2dc9e'); // Sandkasten
      for (const dx of [-.06, .2]) { F.cyl(dx + .1, 0, .15, .01, .22, '#e8473f', 4); } F.box(.18, .22, .15, .3, .015, .015, '#e8473f'); F.box(.12, .08, .15, .06, .008, .03, '#2f6fd6'); F.box(.24, .08, .15, .06, .008, .03, '#f2c14e');
      F.box(.22, 0, -.22, .08, .16, .08, '#2f6fd6'); { const a = F.T(.18, .16, -.18), b2 = F.T(.26, .16, -.18), c = F.T(.26, 0, .02), d = F.T(.18, 0, .02); F.M.quad(a, b2, c, d, '#f2c14e'); }
      plantTree(M(x, y), [[-.36, .34], [-.38, .1]], (k) => rr(60 + k), 'round');
      return;
    }
    case 'orchard': base(shade(grass, .97)); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const R2 = (k) => rr(80 + i * 3 + j + k); const tx = -.3 + i * .3, tz = -.3 + j * .3; F.cyl(tx, 0, tz, .015, .08, P.trunk, 5); F.blob(tx, .13, tz, .08, pick(['#7cc24a', '#69b444', '#97cf52'], R2(1)), R2(2) * 99); if (R2(3) < .6) F.box(tx + .04, .14, tz + .05, .02, .02, .02, pick(['#e8473f', '#f2c14e'], R2(4))); } return;
    case 'hay': base('#d9c27a'); for (let i = 0; i < 6; i++) T.box(-.4 + i * .16, 0, 0, .07, .004, .9, '#cdb26a'); for (let i = 0; i < 3 + Math.floor(rr(3) * 3); i++) { const hx = (rr(10 + i) - .5) * .7, hz = (rr(20 + i) - .5) * .7; const H2 = frame(T.M, x + hx, y + hz, 0); H2.cyl(0, 0, 0, .07, .09, '#e9c46a', 9, '#f2d27a'); } return;
    case 'allot': {
      base(grass); for (let i = 0; i < 4; i++) { const qx = i % 2 ? .22 : -.22, qz = i < 2 ? -.22 : .22; T.box(qx, 0, qz, .36, .02, .36, '#8b5e3c'); for (let j = 0; j < 4; j++) T.box(qx - .12 + j * .08, .02, qz, .04, .03, .3, pick(['#6fbf4f', '#9fc76b', '#e8473f', '#f2c14e'], rr(30 + i * 4 + j))); }
      T.box(.3, 0, -.3, .14, .12, .12, '#a8714e'); T.gable(.3, .12, -.3, .17, .15, .07, '#d9583f', '#a8714e');
      for (let i = 0; i < 6; i++) { T.box(-.46, 0, -.46 + i * .18, .015, .06, .015, '#fff'); T.box(.46, 0, -.46 + i * .18, .015, .06, .015, '#fff'); } T.box(-.46, .04, 0, .01, .01, .92, '#fff'); T.box(.46, .04, 0, .01, .01, .92, '#fff');
      return;
    }
    case 'square': {
      base('#e6d6b8'); for (let i = 0; i < 4; i++) T.box(-.375 + i * .25, 0, 0, .23, .006, .96, i % 2 ? '#eadcc0' : '#dcc9a6');
      T.cyl(0, 0, 0, .16, .05, '#d2c5aa', 12, '#6cc7ee'); T.cyl(0, .05, 0, .02, .1, '#d2c5aa', 6); T.cyl(0, .15, 0, .05, .015, '#d2c5aa', 8, '#6cc7ee');
      for (const [tx, tz] of [[-.3, -.3], [.3, -.3], [-.3, .3], [.3, .3]]) { if (rr(40 + tx * 10 + tz) < .55) { T.cyl(tx, 0, tz, .05, .04, '#ffffff', 8); T.cyl(tx, .04, tz, .005, .1, '#999', 4); T.cone(tx, .14, tz, .1, .04, pick(['#e8473f', '#f2a531', '#2f6fd6', '#3aa365'], rr(50 + tx + tz)), 8); } else plantTree(M(x, y), [[tx, tz]], (k) => rr(60 + tx * 7 + tz * 3 + k), 'round'); }
      return;
    }
    case 'containers': base('#c9c2b4'); for (let i = 0; i < 5; i++) for (let l = 0; l < (rr(30 + i) < .5 ? 2 : 1); l++) T.box(-.3 + (i % 3) * .3, l * .1, i < 3 ? -.18 : .18, .26, .1, .12, pick(['#e8473f', '#2f6fd6', '#f2a531', '#3aa365', '#e0e0e0'], rr(40 + i * 2 + l))); return;
    case 'parking': {
      // Parkplatz zur Straße hin: Bordstein, vier Buchten hinten, Fahrgasse vorn mit Einfahrt
      base(grass);
      F.box(0, 0, 0, .96, .012, .96, '#7d8189'); F.box(0, .012, -.475, .96, .03, .02, P.curb); F.box(-.475, .012, 0, .02, .03, .96, P.curb); F.box(.475, .012, 0, .02, .03, .96, P.curb);
      for (let i = 0; i < 5; i++) F.box(-.4 + i * .2, .012, -.2, .015, .003, .38, P.line);
      F.box(0, .012, -.015, .8, .003, .015, P.line);
      for (let i = 0; i < 4; i++) if (rr(5 + i) < .7) car(F, -.3 + i * .2, -.2, pick(P.car, rr(8 + i)), true);
      F.box(.3, .012, .25, .012, .003, .12, P.line); F.box(-.3, .012, .25, .012, .003, .12, P.line); // Pfeile/Fahrspur angedeutet
      if (rr(12) < .6) { F.cyl(-.44, 0, .4, .01, .3, '#4a4f58', 5); F.box(-.44, .3, .4, .1, .08, .015, '#2f6fd6'); F.box(-.44, .32, .409, .04, .04, .003, '#fff'); }
      return;
    }
    case 'tanks': base('#b9b4a8'); B.tanks(M(x, y, rot, SC), r); return;
    case 'meadow': {
      base(grass);
      meadowDetail(T, x, y, grass, rr);
      if (rr(5) < .55) plantTree(M(x, y), tries((a) => a ? [(rr(300 + a) - .5) * .6, (rr(310 + a) - .5) * .6] : [(rr(6) - .5) * .6, (rr(7) - .5) * .6]), (k) => rr(60 + k), 'bush');
      if (rr(14) < .3 * BLOOM()) { const fx = (rr(15) - .5) * .5, fz = (rr(16) - .5) * .5; for (let i = 0; i < 6; i++) T.box(fx + (rr(90 + i) - .5) * .18, 0, fz + (rr(96 + i) - .5) * .18, .025, .025, .025, pick(['#fff', '#f2c14e', '#e8473f', '#c58bf0', '#ff9fc0'], rr(102 + i))); }
      if (rr(17) < .08) T.blob((rr(18) - .5) * .6, .02, (rr(19) - .5) * .6, .04, '#a9a59c', rr(20) * 99, .6);
      if (rr(8) < .3) plantTree(M(x, y), tries((a) => a ? [(rr(320 + a) - .5) * .6, (rr(330 + a) - .5) * .6] : [(rr(9) - .5) * .6, (rr(10) - .5) * .6]), (k) => rr(70 + k), rr(11) < .4 ? 'pine' : 'round');
      if (rr(12) < .4 * BLOOM()) for (let i = 0; i < 3; i++) T.box((rr(13 + i) - .5) * .7, 0, (rr(16 + i) - .5) * .7, .03, .02, .03, pick(['#fff', '#f2c14e', '#e8473f', '#c58bf0'], rr(19 + i)));
      return;
    }
    default: {
      // Grundstück mit Rasenplatte bzw. Pflaster
      const paved = /datacenter|shop|tower|apartment|warehouse|altbau|cafe|kiosk|spedition|coldstore|officehall|autoshop|silo|gas|supermarket|parkhaus|carwash|post|bank|police|firestation|library|hotel/.test(type);
      base(paved ? '#d6d0c2' : grass);
      if (!paved) T.box(0, 0, 0, .94, .008, .94, shade(grass, 1.05));
      (B[type] || B.house)(M(x, y, rot, SC), r);
    }
  }
}

// Wer Space-Z betreut, fliegt mit Farbe und Logo auf der Rakete mit
let spaceOwner = null;
function customer(M, G, c) {
  if (c.look === 'space') { // Raumhafen: das Gelände zeichnet raumfahrt.js, hier nur die Fahne vor dem Kontrollzentrum
    const f = c.holderColor ? view.firms.find((q) => q.id === c.holder && !q.branch) : null; spaceOwner = f ? { key: f.id + f.color + JSON.stringify(f.logo || 0), color: f.color, map: logoTexture(f) } : null;
    if (c.holderColor) { const F = M(c.x + 1.35, c.y + 1.2, 0, 1); F.cyl(0, 0, 0, .014, .9, '#9aa3ab', 5); F.box(.13, .72, 0, .25, .17, .012, c.holderColor); }
    picks.push({ kind: 'customer', id: c.id, x: c.x - .4, y: c.y + .4, h: .5, big: true, name: c.name });
    return;
  }
  // Flughafen: Terminal und Startbahn zeichnet airport(); hier nur die Fahne des Vertragspartners auf dem Terminaldach
  if (c.kind === 'airport') {
    const z = AP ? AP.zA + .25 : c.y + .65, x = AP ? AP.tx : c.x;
    if (c.holderColor) { const F = M(x + .62, z - .2, 0, 1); F.cyl(0, .33, 0, .008, .42, '#9aa3ab', 4); F.box(.05, .67, 0, .1, .07, .008, c.holderColor); }
    picks.push({ kind: 'customer', id: c.id, x, y: z, h: .45, big: true, name: c.name });
    return;
  }
  // Größe wächst mit den Arbeitsplätzen leicht mit
  const grow = bigKind(c) ? 1 : Math.max(.92, Math.min(1.18, .9 + Math.log10(1 + (c.seats || 5)) * .12));
  const atPort = inPort(c.x, c.y), F = M(c.x, c.y, faceCam(c.x, c.y), SC * grow), r = (k) => hxy(hashStr(c.id + c.name), k, 5), n = String(c.name).toLowerCase();
  const T = frame(G, c.x, c.y);
  T.box(0, -.02, 0, 1, .02, 1, '#d9d2c0'); if (!bigKind(c)) T.box(0, 0, 0, .96, PLATE, .96, '#e9e3d4');
  if (c.it) { F.M.rec = []; F.M.win = []; }
  if (c.kind === 'corp') corp(F.M, c, r);
  else if (c.kind === 'stadium') stadium(F.M, c, r);
  else if (c.kind === 'zoo') zoo(F.M, c, r);
  else if (c.kind === 'park') park(F.M, c, r);
  else if (c.kind === 'cityhall') cityhall(F, r);
  else if (atPort) port.customer(F, c, r);
  else if (/klinik|krankenhaus/.test(n)) B.hospital(F, r);
  else if (/praxis|physio|apothek|pflege|zahnarzt|tierarzt/.test(n)) B.clinic(F, r, { cross: /apothek/.test(n) ? '#e8473f' : '#2f9e5b' });
  else if (/kanzlei|steuer|notar|anwält|versicherung/.test(n)) B.kanzlei(F, r);
  else if (/gasthof|gasthaus|wirt|brauerei|(?<!see)restaurant/.test(n)) B.inn(F, r);
  else if (/hotel|kurhaus|wellness/.test(n)) B.hotel(F, r);
  else if (/autohaus|fahrrad/.test(n)) B.showroom(F, r);
  else if (/möbelhaus|baumarkt|kaufhaus|getränkemarkt|großhandel/.test(n)) B.bigstore(F, r);
  else if (/bäckerei|metzgerei|café|cafe|konditor/.test(n)) B.cafe(F, r);
  else if (/gärtnerei|blumen/.test(n)) B.greenhouse(F, r);
  else if (/reiterhof|reitstall|pferde/.test(n)) B.stable(F, r);
  else if (/weingut|winzer/.test(n)) B.vineyard(F, r);
  else if (/kraftwerk|stadtwerk|energie/.test(n)) B.powerplant(F, r);
  else if (/segel|boot(?!swerft)|tauch|strandbad|yacht/.test(n)) (/strandbad/.test(n) ? B.pool : B.boathouse)(F, r);
  else if (/ferienhof|camping/.test(n)) (r(9) < .5 ? B.camping : B.farmhouse)(F, r);
  else if (/bücherei|bibliothek|archiv/.test(n)) B.library(F, r);
  else if (/verlag|bank|sparkasse/.test(n)) B.bank(F, r);
  else if (/werft/.test(n)) B.shipyard(F, r);
  else if (/fischerei|fischzucht/.test(n)) B.fishery(F, r);
  else if (/stahlwerk|gießerei|hütte/.test(n)) B.steelworks(F, r);
  else if (/chemie/.test(n)) B.chemical(F, r);
  else if (/papier/.test(n)) B.papermill(F, r);
  else if (/druckerei|verpackung/.test(n)) B.printshop(F, r);
  else if (/pharma/.test(n)) B.pharma(F, r);
  else if (/maschinenbau|robotik|medizintechnik|präzision|antriebs|elektrotechnik|metallbau|kunststoff|automobil/.test(n)) B.hightech(F, r);
  else if (/stadtverwaltung|rathaus|gemeinde/.test(n)) B.townhall(F, r);
  else if (/labor|forschung|institut|hochschul/.test(n)) B.research(F, r);
  else if (/seerestaurant|restaurant/.test(n)) B.restaurant(F, r);
  else if (/hofkäserei|molkerei|käse/.test(n)) B.dairy(F, r);
  else if (/forst/.test(n)) B.forestry(F, r);
  else if (/schmiede/.test(n)) B.forge(F, r);
  else if (/bauunternehm|lohnunternehm/.test(n)) B.contractor(F, r);
  else if (/fitness/.test(n)) B.fitness(F, r);
  else if (/ferienwohnung/.test(n)) B.holiday(F, r);
  else if (/juwelier|optiker|friseur|kosmetik|fahrschule|blumen|yoga|reisebüro|buchhand|boutique/.test(n)) B.boutique(F, r);
  else if (/logistik|spedition|transport|kurier/.test(n)) B.spedition(F, r);
  else if (/lager|hafen|umschlag/.test(n)) B.crane(F, r);
  else if (/schreiner|tischler|zimmerei|sägewerk|holz/.test(n)) B.lumber(F, r);
  else if (/kfz|autowerkstatt|reifen|karosserie/.test(n)) B.autoshop(F, r);
  else if (/baustoff|dachdecker|bauunternehm|beton/.test(n)) B.baustoff(F, r);
  else if (/recycling|entsorg|schrott/.test(n)) B.recycling(F, r);
  else if (/mühle|agrar|futter|landhandel/.test(n)) B.silo(F, r);
  else if (/kühlhaus|tiefkühl|frische|molkerei/.test(n)) B.coldstore(F, r);
  else if (/tankstelle/.test(n)) B.gas(F, r);
  else if (/supermarkt|markt/.test(n)) B.supermarket(F, r);
  else if (/kita|kindergarten/.test(n)) B.kita(F, r);
  else if (/feuerwehr/.test(n)) B.firestation(F, r);
  else if (/coworking|start-up|startup|labor|yoga|studio|agentur/.test(n)) B.modern(F, r);
  else if (c.kind === 'farm') (r(9) < .5 ? B.farmhouse : B.barn)(F, r);
  else if (c.kind === 'workshop') B.workshop(F, r);
  else if (c.kind === 'factory') B.factory(F, r);
  else if (c.kind === 'school') B.school(F, r);
  else if (c.kind === 'office') (r(1) < .4 ? B.tower : r(1) < .7 ? B.altbau : B.apartment)(F, r, { floors: 3 + Math.floor(r(2) * 4) });
  else if (c.kind === 'townhouse') (r(1) < .5 ? B.altbau : B.apartment)(F, r);
  else if (c.kind === 'shop') B.shop(F, r);
  else B.house(F, r);
  const roof = F.M.rec, wins = F.M.win; F.M.rec = F.M.win = null;
  // Markierung: Fahne in der Farbe des Vertragspartners
  if (c.holderColor) { F.cyl(.36, 0, .36, .008, .45, '#9aa3ab', 4); F.box(.4, .38, .36, .08, .06, .008, c.holderColor); }
  if (c.it && !bigKind(c)) itGear(F, c.it, roof, wins);
  // Nutzt ein Software-Produkt: kleines Handy-Schild am Weg, Bildschirm in der Farbe der Herstellerfirma
  if (c.app && !bigKind(c)) { F.cyl(.24, 0, .42, .008, .2, '#9aa3ab', 4); F.box(.24, .17, .42, .1, .16, .014, '#2a2f36'); F.box(.24, .19, .428, .08, .12, .004, c.app); }
  picks.push({ kind: 'customer', id: c.id, x: c.x, y: c.y, h: bigKind(c) ? 1 : .3, big: bigKind(c), r: footR(c), zoo: c.kind === 'zoo', name: c.name });
}

// Sichtbare IT bei betreuten Kunden: hinter einem Fenster im Erdgeschoss steht der Serverraum (dunkle Scheibe mit
// blau blinkenden Lämpchen, nachts blau beleuchtet), ab einem Zusatzdienst eine Satellitenschüssel auf dem Dach,
// ab drei Diensten ein Funkmast mit rotem Licht.
function itGear(F, lvl, roof, wins) {
  if (wins && wins.length) serverWindow(F.M, wins, F.s);
  if (lvl >= 2) dish(F, roof);
  if (lvl >= 4) { F.cyl(-.38, 0, .2, .02, .7, '#b8bec6', 4, null, .006); F.box(-.38, .62, .2, .05, .02, .02, '#9aa3ab'); GLOW = .012; F.box(-.38, .7, .2, .025, .025, .025, '#e8473f'); GLOW = 0; }
}

// Serverraum-Fenster: unter den Scheiben, die zur Kamera zeigen, die unterste (Erdgeschoss), bei gleicher Höhe die vorderste.
// Davor kommt eine dunkle Scheibe mit Rack-Streifen und Lämpchen (GLOW = 1: blinkt, siehe Shader).
function serverWindow(M, w, s) {
  let best = null;
  for (let t = 0; t < w.length; t += 3) {
    const a = w[t], b = w[t + 1], c = w[t + 2], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
    if (Math.abs(ny) / l > .1) continue;
    const ax = nx / l > .95 ? 'x' : nz / l > .95 ? 'z' : null; if (!ax) continue; // nur Scheiben zur Kamera (+x oder +z)
    const x0 = Math.min(a[0], b[0], c[0]), x1 = Math.max(a[0], b[0], c[0]), y0 = Math.min(a[1], b[1], c[1]), y1 = Math.max(a[1], b[1], c[1]), z0 = Math.min(a[2], b[2], c[2]), z1 = Math.max(a[2], b[2], c[2]);
    const wd = ax === 'x' ? z1 - z0 : x1 - x0, ht = y1 - y0; if (wd < .04 || ht < .04 || wd > .25) continue; // keine Schaufenster
    const k = y0 * 10 - (x0 + z0); if (!best || k < best.k) best = { k, ax, x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: y0, w: wd, h: ht, p: ax === 'x' ? x1 : z1 };
  }
  if (!best) return;
  const { ax, w: wd, h } = best, o = .0015 * s;
  // Scheibe in Weltkoordinaten: q(u, v, d) = u entlang der Wand, v nach oben, d aus der Wand heraus
  const q = (u, v, d) => ax === 'x' ? [best.p + o + d, best.y + v, best.z - u] : [best.x + u, best.y + v, best.p + o + d];
  const rect = (u0, v0, u1, v1, d, col) => M.quad(q(u0, v0, d), q(u1, v0, d), q(u1, v1, d), q(u0, v1, d), col);
  GLOW = .03; rect(-wd / 2, 0, wd / 2, h, 0, '#141a22'); GLOW = 0;
  const rows = LOW ? 2 : 3, rw = wd * .32;
  for (const cx of [-wd * .22, wd * .22]) {
    rect(cx - rw / 2, h * .08, cx + rw / 2, h * .92, .0006 * s, '#262d37');
    GLOW = 1; for (let i = 0; i < rows; i++) { const v = h * (.22 + i * (.6 / Math.max(1, rows - 1))); rect(cx - rw * .35, v, cx + rw * .1, v + h * .07, .0012 * s, '#5aa8ff'); } GLOW = 0;
  }
}

// Höchster Punkt der gemerkten Dachflächen auf einem Raster über dem Grundstück (Weltkoordinaten). Dünne Teile
// (Masten, Laternen, Kamine) zählen nicht, nur nach oben zeigende Flächen.
function roofSpot(F, rec) {
  const o = F.T(0, 0, 0), N = 16, st = .9 / (N - 1), x0 = o[0] - .45, z0 = o[2] - .45, h = new Float32Array(N * N);
  for (let t = 0; t < rec.length; t += 3) {
    const a = rec[t], b = rec[t + 1], c = rec[t + 2];
    const ux = b[0] - a[0], uz = b[2] - a[2], vx = c[0] - a[0], vz = c[2] - a[2], den = ux * vz - uz * vx;
    if (Math.abs(den) < 1e-6) continue; // senkrechte Wand
    const nx = Math.min(a[0], b[0], c[0]), mx = Math.max(a[0], b[0], c[0]), nz = Math.min(a[2], b[2], c[2]), mz = Math.max(a[2], b[2], c[2]);
    if (mx - nx < .05 || mz - nz < .05) continue;
    for (let j = Math.max(0, Math.ceil((nz - z0) / st)); j < N && z0 + j * st <= mz; j++) for (let i = Math.max(0, Math.ceil((nx - x0) / st)); i < N && x0 + i * st <= mx; i++) {
      const px = x0 + i * st - a[0], pz = z0 + j * st - a[2], u = (px * vz - pz * vx) / den, v = (ux * pz - uz * px) / den;
      if (u < -1e-4 || v < -1e-4 || u + v > 1 + 1e-4) continue;
      const y = a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]); if (y > h[j * N + i]) h[j * N + i] = y;
    }
  }
  let top = 0; for (const y of h) top = Math.max(top, y);
  if (top < .12) return null;
  // Auf der Kameraseite (große x + z) des Daches, aber mit Dach dahinter, damit die Halterung nicht in der Luft hängt
  let best = null, lim = Math.max(.12, top * .62);
  for (let j = 1; j < N; j++) for (let i = 1; i < N; i++) {
    const y = h[j * N + i]; if (y < lim || h[(j - 1) * N + i - 1] < lim || h[j * N + i - 1] < lim || h[(j - 1) * N + i] < lim) continue;
    const k = i + j - y * 4; if (!best || k > best.k) best = { k, x: x0 + (i - .5) * st, z: z0 + (j - .5) * st, y: Math.min(y, h[(j - 1) * N + i - 1]) };
  }
  return best;
}

// Satellitenschüssel: kurzer Mast auf dem Dach, Schale schräg nach oben zur Kamera, Arm mit LNB. Ohne passendes Dach an einem Pfosten neben dem Haus.
function dish(F, rec) {
  const at = rec && roofSpot(F, rec), s = F.s, M = F.M;
  const p = at || (() => { const q = F.T(-.22, 0, .38); return { x: q[0], z: q[2], y: q[1] + .1 * s }; })();
  if (at) { const Fd = frame(M, p.x, p.z, 0, s, p.y - .01 * s); Fd.box(0, 0, 0, .03, .006, .03, '#7a828c'); Fd.cyl(0, 0, 0, .006, .075, '#8a929c', 4); p.y += .065 * s; }
  else { const q = F.T(-.22, 0, .38); frame(M, q[0], q[2], 0, s, q[1]).cyl(0, 0, 0, .008, .1, '#9aa3ab', 4); }
  const ax = [.62, .48, .62], l = Math.hypot(...ax); ax[0] /= l; ax[1] /= l; ax[2] /= l;
  let u = [ax[2], 0, -ax[0]]; const lu = Math.hypot(...u); u = u.map((x) => x / lu);
  const v = [ax[1] * u[2] - ax[2] * u[1], ax[2] * u[0] - ax[0] * u[2], ax[0] * u[1] - ax[1] * u[0]];
  const R = .062 * s, d = .022 * s, C = [p.x + ax[0] * (d + .004 * s), p.y + ax[1] * (d + .004 * s), p.z + ax[2] * (d + .004 * s)];
  const pt = (r, k, a) => [C[0] + u[0] * Math.cos(a) * r + v[0] * Math.sin(a) * r + ax[0] * k, C[1] + u[1] * Math.cos(a) * r + v[1] * Math.sin(a) * r + ax[1] * k, C[2] + u[2] * Math.cos(a) * r + v[2] * Math.sin(a) * r + ax[2] * k];
  const seg = LOW ? 8 : 14, rings = LOW ? [[0, -d], [R, 0]] : [[0, -d], [R * .55, -d * .7], [R, 0]], cols = ['#f4f6f8', '#e6eaee'];
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832;
    for (let k = 1; k < rings.length; k++) {
      const [r0, k0] = rings[k - 1], [r1, k1] = rings[k], A = pt(r0, k0, a0), B2 = pt(r0, k0, a1), Cc = pt(r1, k1, a1), D = pt(r1, k1, a0), col = cols[k - 1];
      if (r0 === 0) { M.tri(A, D, Cc, col); M.tri(A, Cc, D, '#b8bec6'); } else { M.quad(A, D, Cc, B2, col); M.quad(A, B2, Cc, D, '#b8bec6'); }
    }
  }
  // Arm vom unteren Rand zum LNB im Brennpunkt
  const lo = pt(R * .95, 0, -Math.PI / 2), fo = pt(0, .05 * s, 0), w = .004 * s;
  const beam = (a, b, o) => { const a1 = [a[0] + o[0], a[1] + o[1], a[2] + o[2]], b1 = [b[0] + o[0], b[1] + o[1], b[2] + o[2]], a2 = [a[0] - o[0], a[1] - o[1], a[2] - o[2]], b2 = [b[0] - o[0], b[1] - o[1], b[2] - o[2]]; M.quad(a2, a1, b1, b2, '#8a929c'); M.quad(a2, b2, b1, a1, '#8a929c'); };
  beam(lo, fo, u.map((x) => x * w)); beam(lo, fo, [0, w, 0]);
  frame(M, fo[0], fo[2], 0, s, fo[1] - .012 * s).box(0, 0, 0, .022, .024, .022, '#6b7280', '#7a828c');
}

// Fußballstadion über 3×3 Kacheln: hohe Tribünen hinten und links, niedrige vorn und rechts, damit man aufs Spielfeld sieht
// Rathaus: Sandsteinbau mit Säulen, Freitreppe, Walmdach und Uhrturm, davor Stadtfahnen
function cityhall(F, r) {
  const stone = '#efe2c4', stone2 = '#ddc9a2', w = .66, d = .4, z0 = -.1, h = .34, zf = z0 + d / 2;
  lot0(F, 0, .3, .8, .16, '#e6dfcf');
  walls(F, 0, z0, w, h, d, stone, stone2);
  const Wf = sub(F, 0, z0, 1); windows(Wf, w, d, .07, 5, 'f', { skip: (i) => i === 2 }); windows(Wf, w, d, .2, 5, 'f'); windows(Wf, w, d, .12, 3, 'r'); windows(Wf, w, d, .12, 3, 'l');
  F.hip(0, h, z0, w + .04, d + .04, .14, '#5f7f9a');
  // Säulenvorbau mit Giebel
  F.box(0, 0, zf + .05, .3, .02, .1, stone2); F.box(0, .02, zf + .05, .26, .015, .08, stone2);
  for (let i = 0; i < 4; i++) F.cyl(-.105 + i * .07, .035, zf + .07, .014, .22, '#f7efdc', 8);
  F.box(0, .255, zf + .05, .3, .03, .1, stone2); F.gable(0, .285, zf + .05, .3, .1, .06, stone, stone, { flat: true });
  door(F, 0, zf, '#6b4a33', .07, .14);
  // Uhrturm
  F.box(0, h, z0, .14, .3, .14, stone, stone2); F.cone(0, h + .3, z0, .11, .16, '#5f7f9a', 4);
  F.cyl(0, h + .2, z0 + .072, .04, .006, '#ffffff', 12); if (!LOW) { F.box(0, h + .2, z0 + .078, .004, .03, .002, '#2a2f36'); F.box(.01, h + .21, z0 + .078, .02, .004, .002, '#2a2f36'); }
  for (const [x, c2] of [[-.3, '#e8473f'], [-.22, '#ffffff'], [.3, '#2f6fd6']]) flag(F, x, .38, .42, c2);
  if (!LOW) { planter(F, -.16, .3, r(3)); planter(F, .16, .3, r(4)); bench(F, .24, .26); }
}

function stadium(M, c, r) {
  const F = frame(M, c.x, c.y, 0, 1), red = '#d63a3a', red2 = '#b92f30', wall = '#e6e1d6', wall2 = '#cfc8b8';
  F.box(0, 0, 0, 2.9, .012, 2.9, '#d6d0c2');
  // Spielfeld mit Mähstreifen, Linien und Toren
  F.box(0, .012, 0, 1.72, .012, 1.12, '#4f9a3a');
  for (let i = 0; i < 8; i++) F.box(-.7 + i * .2, .024, 0, .1, .002, 1, i % 2 ? '#5aa63f' : '#62b047');
  const line = (x, z, w, d) => F.box(x, .027, z, w, .002, d, '#ffffff');
  line(0, -.48, 1.6, .012); line(0, .48, 1.6, .012); line(-.8, 0, .012, .97); line(.8, 0, .012, .97); line(0, 0, .012, .97);
  F.cyl(0, .026, 0, .13, .002, '#ffffff', 18); F.cyl(0, .027, 0, .118, .002, '#5aa63f', 18);
  for (const sx of [-1, 1]) {
    line(sx * .68, 0, .012, .44); line(sx * .74, -.22, .12, .012); line(sx * .74, .22, .12, .012);
    const gx = sx * .81; F.box(gx, .024, -.09, .012, .07, .012, '#fff'); F.box(gx, .024, .09, .012, .07, .012, '#fff'); F.box(gx, .094, 0, .012, .012, .19, '#fff'); F.box(gx + sx * .03, .024, 0, .05, .002, .18, '#dfe4e8');
  }
  // Ein paar Spieler in zwei Trikotfarben und ein Ball
  for (let i = 0; i < 10; i++) { const px = (r(20 + i) - .5) * 1.4, pz = (r(40 + i) - .5) * .8, col = i < 5 ? red : '#2f6fd6'; F.box(px, .024, pz, .025, .05, .02, col); F.box(px, .074, pz, .018, .018, .018, '#f1c7a3'); }
  F.box((r(60) - .5) * .6, .024, (r(61) - .5) * .4, .015, .015, .015, '#ffffff');
  // Tribüne: Stufen mit Sitzreihen (abwechselnd Vereinsfarben) und Zuschauern
  const crowd = (x, y, z, w, d, k) => { const n = Math.round(Math.max(w, d) / .09); for (let i = 0; i < n; i++) if (r(k + i) < .55) { const t = -.5 + (i + .5) / n; F.box(x + (w > d ? t * w : 0), y, z + (w > d ? 0 : t * d), .022, .035, .022, pick(P.shirt, r(k + 50 + i))); } };
  const stand = (n, h0, dh, step, len, axis, dir, k) => {
    for (let i = 0; i < n; i++) {
      const o = (axis === 'z' ? .58 : .9) + step * (i + .5), h = h0 + i * dh, top = i % 2 ? red : red2;
      if (axis === 'z') { F.box(0, 0, dir * o, len, h, step, wall, top); crowd(0, h, dir * o, len - .1, 0, k + i * 40); }
      else { F.box(dir * o, 0, 0, step, h, len, wall, top); crowd(dir * o, h, 0, 0, len - .1, k + i * 40); }
    }
  };
  stand(5, .08, .09, .15, 2.85, 'z', -1, 100); // hinten, hoch
  stand(3, .08, .09, .15, 1.15, 'x', -1, 400); // links, hoch
  stand(2, .05, .06, .16, 2.85, 'z', 1, 700); // vorn, niedrig
  stand(2, .05, .06, .16, 1.15, 'x', 1, 900); // rechts, niedrig
  // Rückwand und Dach der Haupttribüne
  F.box(0, 0, -1.37, 2.9, .62, .06, wall2); F.box(-1.39, 0, 0, .06, .4, 1.2, wall2);
  F.box(0, .62, -1.22, 2.95, .03, .38, '#f4f6f8'); F.box(0, .6, -1.03, 2.95, .02, .02, red);
  for (let i = 0; i < 5; i++) F.box(-1.2 + i * .6, .4, -1.33, .03, .22, .03, '#9aa3ab');
  // Anzeigetafel auf der linken Tribüne
  F.box(-1.3, .4, -.2, .04, .1, .04, '#7a828c'); F.box(-1.28, .5, -.2, .03, .18, .42, '#2a2f3a');
  GLOW = .05; F.box(-1.262, .52, -.2, .005, .14, .38, '#59c3ff'); GLOW = 0;
  // Flutlichtmasten in den Ecken
  for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.25], [1.3, 1.25]]) {
    F.cyl(x, 0, z, .025, 1.15, '#9aa3ab', 6, '#9aa3ab', .018); F.box(x, 1.1, z, .22, .14, .04, '#7a828c');
    GLOW = .03; F.box(x, 1.12, z + (z < 0 ? .025 : -.025), .18, .1, .01, '#fff6c8'); GLOW = 0;
  }
  // Eingang mit Schild und Vereinsfahnen
  F.box(0, 0, 1.33, .6, .22, .12, wall, red); sign(F, 0, .24, 1.39, .5, red);
  for (const x of [-.5, .5]) { F.cyl(x, 0, 1.4, .008, .4, '#9aa3ab', 4); F.box(x + .05, .3, 1.4, .1, .07, .008, x < 0 ? red : '#ffffff'); }
  for (let i = 0; i < 6; i++) car(F, .75 + (i % 3) * .14, 1.33 + Math.floor(i / 3) * .2 - .1, pick(P.car, r(80 + i)));
}

/* ---------- Tierpark und Freizeitpark (5×5 Kacheln) ----------
   Die Tiere, die Besucher im Tierpark und der Achterbahnzug bewegen sich in der bewegten Ebene (buildAnims). Bei Grafik „niedrig“ stehen sie still. */
// Dino in lokalen Koordinaten, Blick nach +z. legs = false: Beine nicht mitbauen (die bewegt die Animation selbst)
function dinoParts(F, legs = true) {
  const g = '#5fae4e', g2 = '#4c9440', belly = '#cfe39a';
  F.box(0, .15, 0, .17, .16, .3, g, g2); F.box(0, .14, .02, .13, .03, .24, belly); // Rumpf mit hellem Bauch
  F.box(0, .19, -.22, .12, .1, .16, g); F.box(0, .2, -.36, .08, .07, .14, g); F.box(0, .21, -.48, .05, .05, .12, g2); // Schwanz
  F.box(0, .27, .14, .11, .13, .11, g); // Hals
  F.box(0, .35, .23, .13, .1, .2, g, g2); F.box(0, .33, .29, .11, .03, .14, belly); // Kopf mit Unterkiefer
  for (const sx of [-1, 1]) { F.box(sx * .066, .4, .24, .012, .03, .03, '#ffffff'); F.box(sx * .072, .405, .245, .006, .016, .016, '#202428'); } // Augen
  for (const sx of [-1, 1]) F.box(sx * .06, .22, .18, .025, .025, .07, g2); // kleine Arme
  for (let i = 0; i < 5; i++) F.box(0, .31 - i * .03 + (i ? 0 : .02), .1 - i * .11, .02, .05, .05, '#e0874a'); // Zacken auf dem Rücken
  if (legs) for (const sx of [-1, 1]) dinoLeg(F, sx);
}
function dinoLeg(F, sx, y0 = 0) { F.box(sx * .065, y0, -.02, .06, .16, .09, '#4c9440'); F.box(sx * .065, y0, .03, .065, .025, .06, '#3f7f36'); }
// Elefant, Giraffe und Pinguin, Blick nach +z, Füße auf y = 0. Beine (je ein schräg gegenüberliegendes Paar), Rüssel, Ohren und
// Hals sind eigene Teile; y0/z0 = Drehpunkt, damit die Animation sie um 0,0 bauen und selbst bewegen kann.
const ZOO_ELEPHANTS = [[1.1, -1.4, 1], [1.5, -1.15, .7]], ZOO_GIRAFFES = [[1.2, .3], [1.8, .6]];
function elephantBody(F) {
  F.box(0, .08, 0, .14, .14, .26, '#9aa3ab'); F.box(0, .13, .16, .12, .12, .09, '#8a939b'); F.box(0, .1, -.137, .012, .08, .012, '#8a939b');
  for (const sx of [-1, 1]) { F.box(sx * .06, .19, .185, .006, .014, .014, '#202428'); F.box(sx * .04, .125, .215, .014, .014, .05, '#f4efe2'); } // Augen, Stoßzähne
}
function elephantEars(F) { for (const sx of [-1, 1]) F.box(sx * .075, .14, .15, .015, .1, .08, '#a7afb6'); }
function elephantTrunk(F, y0 = 0, z0 = 0) { F.box(0, y0 - .06, z0, .04, .075, .04, '#8a939b'); F.box(0, y0 - .11, z0 + .004, .03, .05, .03, '#8a939b'); }
function elephantLegs(F, pair, y0 = 0) { for (const sz of [-1, 1]) F.box((pair ? sz : -sz) * .045, y0, sz * .08, .04, .09, .04, '#8a939b'); }
function giraffeBody(F) { F.box(0, .16, 0, .1, .08, .18, '#f2c14e'); F.box(0, .2, .02, .102, .02, .06, '#b8742f'); F.box(0, .18, -.05, .102, .025, .04, '#b8742f'); F.box(0, .13, -.095, .01, .09, .01, '#b8742f'); }
function giraffeNeck(F, y0 = 0, z0 = 0) {
  const y = '#f2c14e', b = '#b8742f';
  F.box(0, y0 - .03, z0, .045, .29, .045, y); F.box(0, y0 + .04, z0 + .005, .047, .03, .047, b); F.box(0, y0 + .13, z0 + .005, .047, .03, .047, b);
  F.box(0, y0 + .24, z0 + .03, .06, .05, .1, y); for (const sx of [-1, 1]) { F.box(sx * .015, y0 + .29, z0 + .01, .01, .03, .01, b); F.box(sx * .031, y0 + .265, z0 + .04, .004, .012, .012, '#202428'); }
}
function giraffeLegs(F, pair, y0 = 0) { for (const sz of [-1, 1]) F.box((pair ? sz : -sz) * .035, y0, sz * .06, .022, .16, .022, '#f2c14e'); }
function penguin(F) {
  F.box(0, 0, 0, .035, .06, .03, '#262a31'); F.box(0, .006, .016, .022, .04, .004, '#ffffff'); F.box(0, .04, .018, .01, .006, .012, '#f2a531');
  for (const sx of [-1, 1]) { F.box(sx * .02, .018, 0, .006, .03, .018, '#262a31'); F.box(sx * .009, 0, .014, .012, .005, .016, '#f2a531'); }
}
// Achterbahn: Bahnhof vorn, Kettenlift hoch, Steilkurve hinunter, hinten ein Looping, dann eine Kuppe und zurück.
// Gebaut wie mit einem Stift, der fährt (gerade, Kurve, Looping). Liefert Punkte, „oben“-Richtung und Lift-Abschnitte in Weltkoordinaten.
function coasterTrack(c) {
  const pts = [], ups = [], lift = []; let x = -1, z = .35, y = .15, yaw = 0;
  const add = (up, l) => { pts.push([c.x + x, y, c.y + z]); ups.push(up); lift.push(!!l); };
  const ease = (t) => .5 - .5 * Math.cos(Math.PI * t), norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((k) => k / l); };
  const straight = (len, y1, l, hump = 0) => {
    const n = Math.max(2, Math.round(len / .06)), dx = Math.cos(yaw), dz = Math.sin(yaw), y0 = y;
    for (let i = 1; i <= n; i++) { const t = i / n; x += dx * len / n; z += dz * len / n; y = y0 + (y1 - y0) * (l ? t : ease(t)) + hump * Math.sin(Math.PI * t); add([0, 1, 0], l); }
  };
  const turn = (ang, R, y1, hump = 0, bank = .45) => {
    const n = Math.max(6, Math.round(Math.abs(ang) * R / .06)), sg = Math.sign(ang), y0 = y, yw0 = yaw;
    const cx = x - Math.sin(yaw) * R * sg, cz = z + Math.cos(yaw) * R * sg;
    for (let i = 1; i <= n; i++) {
      const t = i / n; yaw = yw0 + ang * t; const nx = -Math.sin(yaw) * sg, nz = Math.cos(yaw) * sg; // nx/nz: zur Kurvenmitte
      x = cx - nx * R; z = cz - nz * R; y = y0 + (y1 - y0) * ease(t) + hump * Math.sin(Math.PI * t);
      const b = Math.sin(Math.PI * t) * bank; add(norm([nx * Math.sin(b), Math.cos(b), nz * Math.sin(b)]));
    }
  };
  const loop = (R, adv, shift) => {
    const n = Math.round(6.2832 * R / .045), dx = Math.cos(yaw), dz = Math.sin(yaw), sx = -dz, sz = dx, x0 = x, y0 = y, z0 = z;
    for (let i = 1; i <= n; i++) {
      const th = i / n * 6.2832, f = R * Math.sin(th) + adv * th / 6.2832, h = R * (1 - Math.cos(th)), sd = shift * (.5 - .5 * Math.cos(th / 2));
      x = x0 + dx * f + sx * sd; z = z0 + dz * f + sz * sd; y = y0 + h;
      add([-dx * Math.sin(th), Math.cos(th), -dz * Math.sin(th)]);
    }
    y = y0;
  };
  add([0, 1, 0]);
  straight(.5, .15); // Bahnhof
  straight(1.5, 1.55, true); // Kettenlift
  turn(-Math.PI, 1.2, .2); // Steilkurve hinunter nach hinten
  straight(.3, .2);
  loop(.42, .3, -.16); // Looping, leicht versetzt
  straight(1.4, .3, false, .38); // Kuppe
  turn(-Math.PI, (.35 - (z)) / 2, .15, .3); // zurück nach vorn zum Bahnhof
  pts.pop(); ups.pop(); lift.pop(); // letzter Punkt = erster Punkt
  return { pts, ups, lift };
}
function zoo(M, c, r) {
  const F = frame(M, c.x, c.y, 0, 1), path = '#e4d6b6', fence = '#8a6a45', sand = '#e2c98f';
  F.box(0, 0, 0, 4.9, .012, 4.9, path);
  const pen = (x0, z0, x1, z1, ground) => { // Gehege mit Boden und Zaun (vorn offen gelassen ist nichts: rundum Pfosten)
    F.box((x0 + x1) / 2, .012, (z0 + z1) / 2, x1 - x0, .012, z1 - z0, ground);
    for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, z1]]) {
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.round(L / .22));
      for (let i = 0; i <= n; i++) F.box(ax + (bx - ax) * i / n, .012, az + (bz - az) * i / n, .025, .11, .025, fence);
      F.box((ax + bx) / 2, .085, (az + bz) / 2, Math.max(.012, Math.abs(bx - ax)), .012, Math.max(.012, Math.abs(bz - az)), fence);
    }
  };
  // Dino-Gehege hinten links: Urwald mit Farnen, Felsen und einem Tümpel
  pen(-2.35, -2.35, .25, .15, '#79b54a');
  F.box(-1.75, .024, -1.7, .7, .008, .5, '#58b8e6');
  for (let i = 0; i < 26; i++) {
    const x = -2.2 + r(200 + i) * 2.3, z = -2.2 + r(220 + i) * 2.2; if (Math.hypot(x + .95, z + .9) < .6 || Math.hypot(x + 1.75, z + 1.7) < .4) continue;
    if (i % 5 === 0) F.blob(x, .03, z, .08, '#9aa3ab', i * 7, .7);
    else if (i % 3 === 0) F.blob(x, .04, z, .07, '#4f9a3a', i * 3, .6); // Farn
    else tree(F, x, z, (k) => r(240 + i * 5 + k), i % 2 ? 'pine' : 'round');
  }
  F.cone(-2.0, .012, -.1, .3, .5, '#8c8478', 7); F.cyl(-2.0, .4, -.1, .07, .04, '#e8473f', 6, '#f2a531'); // kleiner Vulkan mit Glut
  sign(F, -.6, .14, .19, .5, '#2f7d3a');
  if (LOW) noSnow(() => dinoParts(frame(M, c.x - 1, c.y - .9, 0, 1)));
  // Elefanten hinten rechts auf Sand
  pen(.55, -2.35, 2.35, -.75, sand);
  F.box(1.9, .024, -1.95, .55, .008, .4, '#58b8e6');
  if (LOW) for (const [x, z, s] of ZOO_ELEPHANTS) { const E = frame(M, c.x + x, c.y + z, 0, s, .024); noSnow(() => { elephantBody(E); elephantEars(E); elephantTrunk(E, .14, .23); for (const d of [0, 1]) elephantLegs(E, d); }); }
  // Giraffen vorn rechts
  pen(.55, -.45, 2.35, 1.15, '#a7cf62');
  if (LOW) for (const [x, z] of ZOO_GIRAFFES) { const E = frame(M, c.x + x, c.y + z, 0, 1, .024); noSnow(() => { giraffeBody(E); giraffeNeck(E, .22, .09); for (const d of [0, 1]) giraffeLegs(E, d); }); }
  tree(F, 2.05, -.1, (k) => r(300 + k), 'round');
  // Pinguine vorn links
  pen(-2.35, .55, -.75, 1.6, '#dfe7ea');
  F.box(-1.55, .024, 1.1, 1.1, .006, .6, '#4fb3e8');
  if (LOW) for (let i = 0; i < 6; i++) noSnow(() => penguin(frame(M, c.x - 2.15 + r(320 + i) * 1.25, c.y + .7 + r(330 + i) * .75, 0, 1, .024)));
  // Eingang vorn mit Torbogen, Kasse und Besuchern auf den Wegen
  F.box(-.35, .012, 2.05, .2, .38, .2, '#6b8f3a'); F.box(.35, .012, 2.05, .2, .38, .2, '#6b8f3a'); F.box(0, .39, 2.05, .95, .12, .22, '#6b8f3a', '#5a7c2f');
  sign(F, 0, .41, 2.17, .7, '#2f7d3a');
  F.box(1.3, .012, 2.0, .45, .22, .3, '#f7e3bf'); F.gable(1.3, .23, 2.0, .52, .36, .12, '#c9663c');
  if (LOW) for (let i = 0; i < 14; i++) { const x = (r(400 + i) - .5) * 4.2, z = r(420 + i) < .5 ? .35 + (r(430 + i) - .5) * .25 : 1.85 + (r(440 + i) - .5) * .3; F.box(x, .012, z, .025, .045, .02, pick(P.shirt, r(450 + i))); F.box(x, .057, z, .018, .018, .018, pick(P.skin, r(460 + i))); }
}
function park(M, c, r) {
  const F = frame(M, c.x, c.y, 0, 1), pave = '#e9dcc3';
  F.box(0, 0, 0, 4.9, .012, 4.9, pave);
  F.box(0, .012, -.95, 4.5, .008, 2.7, '#8dcf55'); // Wiese unter der Achterbahn
  // Achterbahn: Stützen und zwei Schienen als schmale Bänder, beidseitig sichtbar
  const { pts, ups } = coasterTrack(c), n = pts.length, rail = '#e8473f', two = (a, b, cc, d, col) => { M.quad(a, b, cc, d, col); M.quad(d, cc, b, a, col); };
  const side = (i) => { const p = pts[(i + n - 1) % n], q = pts[(i + 1) % n], f = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], u = ups[i]; const r = [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]], l = Math.hypot(...r) || 1; return r.map((k) => k / l); };
  const off = (p, r, u, a, b) => [p[0] + r[0] * a + u[0] * b, p[1] + r[1] * a + u[1] * b, p[2] + r[2] * a + u[2] * b];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, p = pts[i], q = pts[j], rp = side(i), rq = side(j), up = ups[i], uq = ups[j];
    for (const o of [-.055, .055]) two(off(p, rp, up, o - .012, 0), off(q, rq, uq, o - .012, 0), off(q, rq, uq, o + .012, 0), off(p, rp, up, o + .012, 0), rail);
    two(off(p, rp, up, 0, -.005), off(q, rq, uq, 0, -.005), off(q, rq, uq, 0, -.05), off(p, rp, up, 0, -.05), '#b92f30');
    if (i % 3 === 0) two(off(p, rp, up, -.065, -.004), off(p, rp, up, .065, -.004), off(p, rp, up, .065, -.012), off(p, rp, up, -.065, -.012), '#7a828c'); // Schwellen
    if (i % 5 === 0 && up[1] > .8 && p[1] > .12) F.cyl(p[0] - c.x, 0, p[2] - c.y, .014, p[1] - .045, '#9aa3ab', 4);
  }
  // Bahnhof mit Dach am Anfang der Strecke, und bei Grafik niedrig steht der Zug dort
  F.box(-.75, .012, .35, .55, .1, .2, '#f4f6f8'); for (const x of [-1, -.5]) for (const z of [.22, .48]) F.box(x, .012, z, .02, .32, .02, '#9aa3ab'); F.box(-.75, .33, .35, .62, .03, .34, '#2f6fd6');
  if (LOW) for (let k = 0; k < 4; k++) frame(M, c.x - .6 - k * .15, c.y + .35, Math.PI / 2, 1, .16).box(0, 0, 0, .1, .06, .13, k ? '#2f6fd6' : '#f2c14e');
  // Riesenrad vorn rechts (in der Ebene x/y, beidseitig)
  const wx = c.x + 1.45, wz = c.y + 1.15, wy = .62, R = .46, ring = [];
  for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832; ring.push([wx + Math.cos(a) * R, wy + Math.sin(a) * R, wz]); }
  for (let i = 0; i < 16; i++) {
    const a = ring[i], b = ring[(i + 1) % 16], t = .022;
    two([a[0], a[1], a[2] - t], [b[0], b[1], b[2] - t], [b[0], b[1], b[2] + t], [a[0], a[1], a[2] + t], '#f4f6f8');
    if (i % 2 === 0) { two([wx, wy - .008, wz], [a[0], a[1] - .008, wz], [a[0], a[1] + .008, wz], [wx, wy + .008, wz], '#cfd4da'); frame(M, a[0], a[2], 0, 1, a[1] - .1).box(0, 0, 0, .07, .07, .07, pick(['#e8473f', '#2f6fd6', '#f2c14e', '#3aa365'], i / 2 % 4 / 4 + .01)); }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) two([wx, wy, wz + sz * .03], [wx + sx * .3, 0, wz + sz * .16], [wx + sx * .34, 0, wz + sz * .16], [wx + sx * .02, wy, wz + sz * .03], '#9aa3ab');
  // Karussell vorn links
  F.cyl(-1.35, .012, 1.15, .34, .05, '#f7e3bf', 12); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832, x = -1.35 + Math.cos(a) * .25, z = 1.15 + Math.sin(a) * .25; F.cyl(x, .06, z, .006, .22, '#f2c14e', 4); F.box(x, .1, z, .03, .04, .07, i % 2 ? '#ffffff' : '#c9663c'); }
  F.cyl(-1.35, .06, 1.15, .05, .24, '#f4a3b8', 6); F.cone(-1.35, .29, 1.15, .4, .22, '#e8473f', 12);
  // Freifallturm in der Mitte der Achterbahn, mit Gondel und Ring
  F.cyl(.1, .012, -1.0, .05, 1.35, '#f4f6f8', 6, '#e8473f'); F.cyl(.1, .65, -1.0, .13, .06, '#f2c14e', 10); F.cyl(.1, .012, -1.0, .2, .03, '#cfd4da', 10);
  for (const [x, z] of [[-.7, -.6], [.9, -1.4], [-.9, -1.6], [1.2, -.5]]) tree(F, x, z, (k) => r(700 + x * 10 + z + k), 'round');
  F.box(-.35, .02, -1.35, .45, .006, .3, '#58b8e6');
  // Buden, Bäume, Eingang und Besucher
  for (const [x, col] of [[-.45, '#f29572'], [.2, '#7fd0cf'], [.6, '#a8d06d']]) { F.box(x, .012, .75, .26, .18, .2, '#fbefd9'); F.box(x, .19, .78, .3, .03, .26, col); }
  for (const [x, z] of [[-2.2, .6], [2.25, .45], [-.1, 1.4], [.4, 2.2], [-2.2, 2.2]]) tree(F, x, z, (k) => r(500 + x * 10 + z + k), 'round');
  for (const x of [-.4, .4]) F.cyl(x, .012, 2.25, .06, .42, '#7a4fd1', 6, '#f2c14e');
  F.box(0, .42, 2.25, 1.0, .1, .08, '#7a4fd1'); sign(F, 0, .3, 2.3, .6, '#e8473f');
  for (let i = 0; i < 18; i++) { const x = (r(600 + i) - .5) * 4.2, z = .45 + r(620 + i) * 1.75; if (Math.hypot(x + 1.35, z - 1.15) < .42 || Math.hypot(x - 1.45, z - 1.15) < .35) continue; F.box(x, .012, z, .025, .045, .02, pick(P.shirt, r(650 + i))); F.box(x, .057, z, .018, .018, .018, pick(P.skin, r(660 + i))); }
}

function corp(M, c, r) {
  const look = c.look || 'tower', F = frame(M, c.x, c.y, 0, 1);
  if (corps.has(look)) { corps.build(look, F, r); return; }
  if (look === 'store') {
    F.box(0, 0, -.3, 2.4, .7, 1.7, '#e8e1d2'); F.box(0, .5, .56, 2.4, .2, .02, '#e0874a'); F.box(0, .7, -.3, 2.42, .04, 1.72, '#d2c5aa');
    F.box(0, .05, .56, .8, .4, .02, P.glass2); sign(frame(M, c.x, c.y, 0, 3), 0, .25, .19, .5, '#3f8a6a');
    F.box(0, 0, 1.15, 2.6, .01, .6, '#8e939b'); for (let i = 0; i < 8; i++) if (r(i) < .7) car(F, -1.05 + i * .3, 1.15, pick(P.car, r(10 + i)));
  } else if (look === 'campus') {
    F.box(0, 0, 0, 2.7, .01, 2.7, '#8dcf55');
    for (const [x, z, w, d, h] of [[-.6, -.6, 1, .8, .55], [.7, -.5, .9, 1, .4], [-.5, .7, 1.1, .7, .35]]) { F.box(x, 0, z, w, h, d, P.glass2, '#f4f4f4'); F.box(x, h, z, w + .04, .04, d + .04, '#f4f4f4'); for (let i = 1; i < 4; i++) F.box(x, i * h / 4, z, w + .01, .02, d + .01, '#ffffff'); }
    F.cyl(.6, 0, .6, .4, .02, '#d9d4c8', 16, '#5fd0f2'); for (let i = 0; i < 6; i++) tree(F, -1.2 + i * .45, 1.2, (k) => hxy(i, k, 33), 'round');
    sign(F, 0, 0, 1.3, .6, '#e8473f');
  } else if (look === 'plant') {
    B.factory(frame(M, c.x, c.y, 0, 2 * SC), r);
  } else {
    const B2 = frame(M, c.x, c.y, 0, 1.9); B.tower(B2, r, { floors: 11, col: '#e9e1d2' });
    F.box(0, 0, 1.15, 2.4, .01, .5, '#e6d6b8'); F.cyl(0, 0, 1.15, .2, .04, '#d2c5aa', 12, '#6cc7ee');
  }
}

/* ---------- Firmensitze ----------
   Garage, Ladenbüro, Bürohaus, Firmenzentrale, Tech-Campus, dazu Niederlassung und Entwicklerhaus. Die Firmenfarbe sitzt
   als Akzent an Tor, Markise, Treppenhaus oder Krone, damit man die Firma von weitem erkennt. Feine Details nur bei Grafik hoch.
   Lokal: vorn = +z; Seiten werden links und rechts gleich behandelt, weil gedrehte Grundstücke die linke Seite zeigen. */
// Fensterscheibe, die nachts zufällig leuchtet
function pane(F, x, y, z, sx, sy, sz, col = P.glass2) { GLOW = .04 + hxy(++winSeed, 0, 77) * .95; F.box(x, y, z, sx, sy, sz, col); GLOW = 0; }
// Glasfassade: Geschossbänder, Pfosten und einzeln leuchtende Scheiben auf Vorderseite und beiden Seiten
function curtain(F, x, y, z, w, h, d, floors, band, o = {}) {
  const glass = o.glass || P.glass, fh = h / floors;
  F.box(x, y, z, w, h, d, glass, o.top || band);
  for (let f = 1; f <= floors; f++) F.box(x, y + f * fh - .014, z, w + .008, .014, d + .008, band);
  if (LOW) return;
  const nx = Math.max(2, Math.round(w / .085)), nz = Math.max(2, Math.round(d / .085));
  for (let f = 0; f < floors; f++) {
    const y0 = y + f * fh + .008, ph = fh - .03;
    for (let i = 0; i < nx; i++) pane(F, x - w / 2 + (i + .5) * w / nx, y0, z + d / 2 + .002, w / nx - .012, ph, .004, o.pane);
    for (let i = 0; i < nz; i++) for (const s of [-1, 1]) pane(F, x + s * (w / 2 + .002), y0, z - d / 2 + (i + .5) * d / nz, .004, ph, d / nz - .012, o.pane);
  }
}
// Fensterband (modernes Bürohaus): durchgehende Scheibe mit Pfosten
function ribbon(F, x, y, z, len, h, face, frame = '#5c6670') {
  const n = Math.max(2, Math.round(len / .08)), along = face === 'f';
  F.box(x, y - .006, z, along ? len + .012 : .01, h + .012, along ? .01 : len + .012, frame);
  for (let i = 0; i < n; i++) { const t = -len / 2 + (i + .5) * len / n; pane(F, x + (along ? t : 0), y, z + (along ? 0 : t), along ? len / n - .008 : .014, h, along ? .014 : len / n - .008); }
}
// Firmenschild: Tafel in Firmenfarbe mit hellem Signet und Schriftzug
function plate(F, x, y, z, w, col, face = 'f') {
  const f = face === 'f', h = Math.min(.08, w * .4);
  F.box(x, y, z, f ? w : .012, h, f ? .012 : w, col);
  if (LOW) return;
  const k = f ? [1, 0] : [0, 1], o = face === 'f' ? [0, .008] : face === 'r' ? [.008, 0] : [-.008, 0];
  F.box(x - k[0] * w * .3 + o[0], y + h * .22, z - k[1] * w * .3 + o[1], f ? h * .56 : .006, h * .56, f ? .006 : h * .56, '#ffffff');
  F.box(x + k[0] * w * .12 + o[0], y + h * .38, z + k[1] * w * .12 + o[1], f ? w * .5 : .006, h * .24, f ? .006 : w * .5, '#ffffff');
}
// Leuchtendes Firmenlogo an der Fassade (Bürohaus, Firmenzentrale, Campus): echtes Logo als Bild statt des gemalten Schilds.
// Sammelt nur die Ecken, die Bild-Flächen baut buildDyn danach in einem Rutsch. Gibt false zurück, wenn gerade keine Firma gebaut wird.
let SIGN = null, signs = [];
function logoSign(F, x, y, z, s, maxW = s * 1.8) {
  if (!SIGN) return false;
  // Breites Logo: Schild in die Breite ziehen (höchstens maxW, damit es an die Fassade passt), unten bündig
  const ar = window.BCLogos?.wide?.(SIGN.logo) || 0, w = ar ? Math.min(maxW, s * ar) : s, h = ar ? Math.max(s * .35, (w / ar) * 1.14) : s;
  F.box(x, y - .012, z - .006, w + .024, h + .024, .008, '#ffffff'); // weißer Rahmen
  const a = F.T(x - w / 2, y, z), b = F.T(x + w / 2, y, z), c = F.T(x + w / 2, y + h, z), d = F.T(x - w / 2, y + h, z);
  signs.push({ f: SIGN, ar: ar ? w / h : 0, p: [a, b, c, d] });
  return true;
}
function signMeshes() {
  const g = new THREE.Group();
  for (const { f, ar, p } of signs) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([...p[0], ...p[1], ...p[2], ...p[0], ...p[2], ...p[3]], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: signTexture(f, ar), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.castShadow = false; m.receiveShadow = false; g.add(m);
  }
  return g;
}
function flag(F, x, z, h, col) { F.cyl(x, 0, z, .008, h, '#c9cdd2', 4); F.box(x + .045, h - .075, z, .085, .06, .006, col); }
function planter(F, x, z, r) { F.box(x, 0, z, .07, .05, .07, '#b8b2a6'); F.blob(x, .1, z, .05, pick(P.leaf, r), r * 99, 1.1); }
function bike(F, x, z, col) { if (LOW) return; for (const dz of [-.025, .025]) F.cyl(x, .026, z + dz, .022, .004, '#353b45', 8); F.box(x, .03, z, .006, .03, .05, col); F.box(x, .06, z - .01, .012, .004, .02, '#353b45'); }
function bench(F, x, z, along = true) { F.box(x, .025, z, along ? .1 : .03, .012, along ? .03 : .1, '#a8714e'); for (const d of [-.035, .035]) F.box(x + (along ? d : 0), 0, z + (along ? 0 : d), .008, .025, .008, '#4a4f58'); }
function hvac(F, x, y, z) { F.box(x, y, z, .09, .05, .07, '#dfe2e5', '#eef0f2'); if (!LOW) F.cyl(x, y + .05, z, .025, .004, '#4a4f58', 8); }
function solar(F, x, y, z, w, d) { // aufgeständerte Module auf dem Flachdach
  if (LOW) return;
  for (let i = 0; i < Math.max(1, Math.round(d / .06)); i++) { const zz = z - d / 2 + .03 + i * .06; F.M.quad(F.T(x - w / 2, y + .008, zz + .022), F.T(x + w / 2, y + .008, zz + .022), F.T(x + w / 2, y + .03, zz - .02), F.T(x - w / 2, y + .03, zz - .02), '#2a4f7a'); }
}
function lot0(F, x, z, w, d, col = '#e6e1d6') { F.box(x, 0, z, w, .006, d, col); }

const HQ = {
  // Stufe 1: Wohnhaus mit angebauter Garage, Rolltor in Firmenfarbe halb offen, drinnen leuchtet der erste Arbeitsplatz
  garage(F, r, col) {
    const wall = '#fbefd9', roof = '#8e5a45';
    lot0(F, .2, .27, .3, .2, '#d9d2c4'); lot0(F, -.14, .2, .08, .2, '#e6dfcf');
    walls(F, -.14, -.07, .38, .28, .34, wall); F.gable(-.14, .28, -.07, .46, .44, .17, roof, wall);
    { const S = sub(F, -.14, -.07, 1); windows(S, .38, .34, .17, 2, 'f', { skip: (i) => i === 0 }); windows(S, .38, .34, .17, 2, 'l'); windows(S, .38, .34, .17, 2, 'r'); windows(S, .38, .34, .32, 1, 'l', { w: .05, h: .055, sill: false }); }
    door(F, -.24, .1, '#3f5a6b', .08, .16, shade(roof, .9)); chimney(F, -.25, .36, -.14, .5);
    // Garage mit Flachdach und Rolltor
    const gx = .2, gz = -.04, gw = .28, gd = .38, gh = .21, fz = gz + gd / 2;
    walls(F, gx, gz, gw, gh, gd, '#efe8da'); F.box(gx, gh, gz, gw + .03, .025, gd + .03, '#9aa3ab');
    F.box(gx, 0, fz + .004, gw - .06, .17, .01, '#2a2f36'); // Garagenöffnung
    GLOW = .02; F.box(gx + .04, .05, fz - .04, .07, .045, .008, '#7fd0ff'); GLOW = 0; F.box(gx + .04, 0, fz - .03, .12, .05, .05, '#a8714e'); // Schreibtisch mit Bildschirm
    F.box(gx, .09, fz + .012, gw - .06, .08, .01, col); // Rolltor halb oben
    if (!LOW) { for (let i = 1; i < 4; i++) F.box(gx, .09 + i * .02, fz + .018, gw - .06, .004, .004, shade(col, .78)); F.box(gx, .09, fz + .02, gw - .05, .008, .008, shade(col, .7)); }
    plate(F, gx, gh - .028, fz + .012, .16, col); // Schild über dem Tor
    windows(sub(F, gx, gz, 1), gw, gd, .1, 1, 'r', { w: .09, h: .07 });
    car(F, gx, .32, col);
    if (!LOW) {
      // WLAN-Antenne, Kartons mit neuer Hardware, Briefkasten, Mülltonnen
      F.cyl(gx + .08, gh + .025, gz - .1, .005, .1, '#9aa3ab', 4); F.box(gx + .08, gh + .1, gz - .1, .02, .02, .02, '#e8e8e8');
      F.box(.36, 0, .1, .06, .06, .06, '#c8a272'); F.box(.36, 0, .17, .05, .05, .05, '#d4b07e'); F.box(.36, .06, .11, .045, .045, .045, '#d4b07e');
      F.cyl(-.04, 0, .3, .006, .07, '#4a4f58', 4); F.box(-.04, .07, .3, .04, .03, .025, col);
      F.box(-.36, 0, .06, .05, .07, .05, '#3f6b4a'); F.box(-.36, 0, .13, .05, .07, .05, '#4a4f58');
      F.blob(-.3, .05, .3, .05, '#5aa63f', r(4) * 99, 1);
    }
  },
  // Stufe 2: Ladenbüro im Wohn- und Geschäftshaus, Schaufenster mit Bildschirmen, Markise und Steckschild in Firmenfarbe
  shop(F, r, col) {
    const wall = '#f4ece0', roof = '#5c6670', w = .62, d = .44, z0 = -.08, h = .38, zf = z0 + d / 2;
    lot0(F, 0, .26, .74, .2, '#e6dfcf');
    walls(F, 0, z0, w, h, d, wall); F.box(0, 0, z0, w + .014, .2, d + .014, '#ebe5da');
    F.box(0, .2, z0, w + .02, .014, d + .02, '#d2c5aa'); // Gesims zwischen Laden und Wohnung
    F.gable(0, h, z0, w + .08, d + .1, .16, roof, wall);
    // Schaufenster links und rechts, Ladentür in der Mitte
    for (const x of [-.18, .18]) { F.box(x, .03, zf + .004, .2, .13, .012, '#4a4f58'); F.box(x, .036, zf + .008, .185, .118, .006, P.glass2); }
    if (!LOW) for (const x of [-.22, -.14, .14, .22]) { F.box(x, .045, zf - .01, .05, .004, .02, '#4a4f58'); GLOW = .02; F.box(x, .055, zf - .004, .045, .035, .006, '#7fd0ff'); GLOW = 0; }
    F.box(0, 0, zf + .006, .1, .17, .012, '#ffffff'); F.box(0, 0, zf + .01, .08, .155, .006, P.glass);
    awning(F, -.18, .19, zf, .22, [col, '#ffffff']); awning(F, .18, .19, zf, .22, [col, '#ffffff']);
    plate(F, 0, .17, zf + .012, .1, col);
    { const S = sub(F, 0, z0, 1); windows(S, w, d, .26, 3, 'f', { w: .07 }); windows(S, w, d, .26, 2, 'r'); windows(S, w, d, .26, 2, 'l'); windows(S, w, d, .08, 1, 'r', { w: .1, h: .09 }); windows(S, w, d, .08, 1, 'l', { w: .1, h: .09 }); }
    chimney(F, .18, h + .06, z0 - .1, h + .26);
    if (!LOW) {
      // Steckschild an der Ecke, Kundenstopper, Fahrradständer, Blumenkästen, Sat-Schüssel
      for (const s of [-1, 1]) { F.box(s * (w / 2 + .04), .25, zf - .04, .07, .004, .004, '#4a4f58'); F.box(s * (w / 2 + .06), .19, zf - .04, .008, .07, .07, col); F.box(s * (w / 2 + .065), .21, zf - .04, .004, .03, .03, '#ffffff'); }
      { const x = .12, z = .3; const a = F.T(x - .03, 0, z - .02), b = F.T(x + .03, 0, z - .02), c = F.T(x + .03, .08, z), d2 = F.T(x - .03, .08, z); F.M.quad(a, b, c, d2, '#2a2f36'); F.M.quad(F.T(x + .03, 0, z + .02), F.T(x - .03, 0, z + .02), d2, c, '#2a2f36'); F.box(x, .045, z + .008, .04, .012, .004, col); }
      bike(F, -.28, .3, '#2f6fd6'); bike(F, -.22, .3, col); F.box(-.25, 0, .3, .14, .004, .004, '#9aa3ab');
      for (const x of [-.18, 0, .18]) F.box(x, .245, zf + .02, .08, .02, .025, '#a8714e'); for (const x of [-.18, .18]) F.blob(x, .27, zf + .02, .03, '#e8473f', x * 9, .6);
      bench(F, .28, .32);
      F.cyl(-.2, h + .05, z0 - .08, .004, .05, '#9aa3ab', 4); F.cyl(-.2, h + .1, z0 - .08, .03, .01, '#e8e8e8', 8);
    }
  },
  // Stufe 3: modernes Bürohaus mit Fensterbändern, Treppenhaus in Firmenfarbe mit Logo, Dachtechnik und Firmenparkplatz
  office(F, r, col) {
    const wall = '#f2f2ee', w = .58, d = .42, x0 = -.05, z0 = -.1, fl = 3, fh = .15, h = fl * fh + .04, zf = z0 + d / 2;
    lot0(F, 0, .25, .74, .22, '#e3ddd0');
    F.box(x0, 0, z0, w, h, d, wall, '#dcdcd6'); if (!LOW) F.box(x0, 0, z0, w + .012, .03, d + .012, '#9aa3ab');
    for (let f = 0; f < fl; f++) { const y = .05 + f * fh; ribbon(F, x0 - .06, y, zf + .006, w - .2, .08, 'f'); for (const s of [-1, 1]) ribbon(F, x0 + s * (w / 2 + .006), y, z0, d - .1, .08, 's'); }
    // Treppenhaus in Firmenfarbe vorn rechts, höher als das Dach, mit Logo
    // Treppenhaus steht seitlich etwas vor: bündig mit der Hauswand würde die Fläche flimmern
    const tx = x0 + w / 2 - .05; F.box(tx, 0, zf - .03, .14, h + .1, .12, col, shade(col, 1.1)); parapet(sub(F, tx, zf - .03, 1), .14, .12, h + .1, shade(col, .8));
    if (!logoSign(F, tx, h - .11, zf + .036, .09, .12)) { plate(F, tx, h - .06, zf + .034, .1, '#ffffff'); if (!LOW) F.box(tx, h - .045, zf + .044, .04, .04, .004, col); }
    if (!LOW) for (let f = 0; f < fl; f++) pane(F, tx, .07 + f * fh, zf + .032, .03, .08, .004);
    // Eingang: Glaskasten mit Vordach
    F.box(x0 - .1, 0, zf + .03, .16, .13, .06, P.glass, '#dcdcd6'); F.box(x0 - .1, .13, zf + .05, .22, .012, .12, '#4a4f58');
    if (!LOW) { F.box(x0 - .1, 0, zf + .062, .05, .11, .004, '#2a2f36'); for (const x of [-.2, -.0]) F.cyl(x0 + x, 0, zf + .1, .005, .13, '#9aa3ab', 4); }
    parapet(sub(F, x0, z0, 1), w, d, h, '#c9cdd2');
    hvac(F, x0 - .15, h, z0 - .05); hvac(F, x0 - .15, h, z0 + .08); solar(F, x0 + .06, h, z0 - .02, .16, .22);
    // Parkplatz mit Firmenwagen
    F.box(.16, 0, .3, .36, .007, .16, '#8e939b'); if (!LOW) for (let i = 0; i < 4; i++) F.box(.01 + i * .1, .007, .3, .006, .002, .14, '#f4f4f4');
    car(F, .06, .3, col); car(F, .26, .3, pick(P.car, r(5)));
    if (!LOW) { F.box(-.3, 0, .3, .12, .045, .045, '#4e9e3f'); planter(F, -.18, .32, r(6)); bike(F, x0 - .24, zf + .05, col); bike(F, x0 - .2, zf + .05, '#3aa365'); }
  },
  // Stufe 4: Firmenzentrale, Glasturm auf verglastem Sockel, Kante und Krone in Firmenfarbe, Vorplatz mit Fahnen und Brunnen
  tower(F, r, col) {
    const pw = .68, pd = .5, ph = .14, z0 = -.1, tw = .5, td = .4, tz = -.12, fl = 7, fh = .12, th = fl * fh, top = ph + th, zf = z0 + pd / 2;
    lot0(F, 0, .26, .76, .24, '#e9e3d6'); if (!LOW) for (let i = 0; i < 6; i++) F.box(-.3 + i * .12, .006, .26, .004, .001, .22, '#d8d1c2');
    // Sockel: Lobby rundum verglast, Band in Firmenfarbe
    curtain(F, 0, 0, z0, pw, ph, pd, 1, '#e8e8e4', { pane: '#9bd3e6', top: '#d9dcd8' }); F.box(0, ph - .03, z0, pw + .012, .03, pd + .012, col, '#d9dcd8');
    F.box(0, ph, zf + .03, .3, .012, .08, '#e8e8e4'); if (!LOW) F.box(0, 0, zf + .006, .08, .1, .006, '#2a2f36');
    // Turm mit Glasfassade, Eckfinne in Firmenfarbe und abgesetzter Krone
    curtain(F, 0, ph, tz, tw, th, td, fl, '#e8e8e4', { glass: '#3f86a8', pane: '#5aa7c9' });
    for (const s of [-1, 1]) F.box(s * (tw / 2 - .02), ph, tz + td / 2 - .02, .05, th + .08, .05, col);
    F.box(0, top, tz, tw - .06, .08, td - .06, '#e8e8e4', '#d6d8d4'); F.box(0, top + .06, tz, tw - .04, .02, td - .04, col, '#c9cdd2');
    if (!logoSign(F, 0, top - .17, tz + td / 2 + .014, .15, .36)) plate(F, 0, top - .05, tz + td / 2 + .012, .18, col);
    if (!LOW) {
      // Dach: Hubschrauber-Landeplatz und Antenne mit rotem Licht
      F.cyl(-.05, top + .08, tz, .1, .008, '#5c6670', 12); F.box(-.05, top + .089, tz, .07, .002, .012, '#f4f4f4'); F.box(-.08, top + .089, tz, .012, .002, .06, '#f4f4f4'); F.box(-.02, top + .089, tz, .012, .002, .06, '#f4f4f4');
      F.cyl(.14, top + .08, tz - .08, .006, .2, '#9aa3ab', 4); GLOW = .012; F.box(.14, top + .28, tz - .08, .02, .02, .02, '#e8473f'); GLOW = 0;
      hvac(F, .14, top + .08, tz + .06);
      // Vorplatz: drei Fahnen, Brunnen, Bänke, Pflanzkübel
      flag(F, -.28, .3, .36, col); flag(F, -.2, .32, .36, '#ffffff'); flag(F, -.12, .34, .36, col);
      F.cyl(.18, 0, .28, .08, .03, '#c9c2b4', 12, '#6cc7ee'); F.cyl(.18, .03, .28, .012, .05, '#e8e8e8', 6);
      bench(F, .06, .35); bench(F, .3, .35); planter(F, -.3, .16, r(7)); planter(F, .3, .17, r(8));
    }
  },
  // Stufe 5: Tech-Campus mit Glasbauten, Brücke, rundem Forum mit Gründach, Teich, Wegen und kleinem Rechenzentrum
  campus(F, r, col) {
    F.box(0, 0, 0, .76, .006, .76, '#8dcf55');
    if (!LOW) { F.box(0, .006, .1, .1, .002, .5, '#e6dfcf'); F.box(-.06, .006, .3, .6, .002, .08, '#e6dfcf'); }
    // Hauptgebäude hinten links, Flügel rechts, verbunden mit Glasbrücke
    curtain(F, -.13, 0, -.2, .44, .62, .3, 5, '#e8e8e4', { glass: '#3f86a8', pane: '#6db6d4', top: '#d9dcd8' }); parapet(sub(F, -.13, -.2, 1), .45, .31, .62, col);
    curtain(F, .22, 0, -.06, .22, .38, .42, 3, '#e8e8e4', { glass: '#4b93b3', pane: '#78c2dc', top: '#cfd6cf' });
    F.box(.05, .26, -.16, .14, .08, .08, P.glass2, '#e8e8e4'); F.box(.05, .26, -.16, .145, .012, .085, col); F.box(.05, .33, -.16, .145, .012, .085, col);
    // Forum: rundes Glashaus mit Gründach vorn links
    F.cyl(-.2, 0, .14, .13, .16, P.glass2, 14, '#7fbf4d'); F.cyl(-.2, .16, .14, .135, .02, col, 14, '#7fbf4d');
    if (!LOW) { for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28; F.box(-.2 + Math.cos(a) * .13, 0, .14 + Math.sin(a) * .13, .008, .16, .008, '#e8e8e4'); } F.blob(-.22, .19, .12, .05, '#5aa63f', 3, .5); F.blob(-.16, .19, .18, .035, '#69b444', 4, .5); }
    // Dachgarten und Solar
    if (!LOW) { for (const [x, z] of [[-.26, -.24], [-.06, -.26], [-.2, -.14]]) F.blob(x, .65, z, .04, pick(P.leaf, r(x * 9 + 20)), x * 99, .8); solar(F, .22, .38, -.06, .16, .3); F.box(-.12, .63, -.22, .02, .05, .02, col); }
    if (!logoSign(F, -.13, .44, -.05 + .004, .13, .34)) plate(F, -.13, .5, -.05 + .002, .16, col);
    // Teich mit Steg, Logo-Stele, Bäume, Fahrräder, kleines Rechenzentrum mit blinkenden Lämpchen
    F.cyl(.18, 0, .26, .12, .012, '#d9d4c8', 14, '#5fd0f2');
    if (!LOW) {
      F.box(.1, .012, .26, .08, .008, .03, '#a8714e');
      F.box(.02, 0, .34, .04, .2, .04, col); F.box(.02, .14, .362, .028, .028, .004, '#ffffff');
      for (const [x, z] of [[.35, .37]]) tree(F, x, z, (k) => r(40 + x * 10 + k), 'round');
      for (let i = 0; i < 3; i++) bike(F, -.04 + i * .04, .2, i === 1 ? col : '#353b45');
      bench(F, -.06, .3); bench(F, .3, .22, false);
    }
    F.box(-.32, 0, -.32 + .02, .1, .12, .08, '#cfd4da', '#9aa3ab'); GLOW = 1; if (!LOW) for (let i = 0; i < 3; i++) F.box(-.29, .03 + i * .03, -.27, .012, .008, .004, '#59c3ff'); GLOW = 0;
  },
  // Niederlassung: zweistöckiges Büro mit Glas-Erdgeschoss, Eingangsband in Firmenfarbe und eigenem Parkplatz
  branch(F, r, col) {
    const w = .5, d = .36, z0 = -.08, h = .32, zf = z0 + d / 2;
    lot0(F, 0, .27, .7, .2, '#e3ddd0');
    F.box(0, 0, z0, w, h, d, '#f4f4f0', '#dcdcd6');
    F.box(0, .01, zf + .004, w - .04, .12, .01, '#4a4f58'); if (!LOW) for (let i = 0; i < 5; i++) pane(F, -.18 + i * .09, .016, zf + .01, .08, .108, .004, '#9bd3e6');
    ribbon(F, 0, .19, zf + .006, w - .1, .08, 'f'); for (const s of [-1, 1]) { ribbon(F, s * (w / 2 + .006), .19, z0, d - .1, .08, 's'); ribbon(F, s * (w / 2 + .006), .03, z0, d - .1, .08, 's'); }
    F.box(-.14, 0, zf + .01, .1, h + .03, .03, col); plate(F, -.14, h - .07, zf + .03, .07, '#ffffff');
    parapet(sub(F, 0, z0, 1), w, d, h, '#c9cdd2'); hvac(F, .1, h, z0 - .04);
    F.box(.12, 0, .3, .3, .007, .14, '#8e939b'); car(F, .06, .3, col); if (!LOW) { car(F, .2, .3, pick(P.car, r(5))); planter(F, -.04, .3, r(6)); }
  },
  // Stützpunkt auf dem Land: kleines Haus, daneben die Garage mit Tor in Firmenfarbe, davor steht der Wagen
  post(F, r, col) {
    const wall = pick(['#f4ead8', '#efe3cf', '#e9e4d8'], r(1)), roof = pick(['#8e3331', '#5c6670', '#7a4b35'], r(2)), hx = -.17, hz = -.05, hw = .34, hd = .38, h = .26;
    lot0(F, .19, .25, .32, .24, '#d9d2c4'); lot0(F, -.25, .22, .08, .2, '#e6dfcf');
    walls(F, hx, hz, hw, h, hd, wall); F.gable(hx, h, hz, hw + .07, hd + .09, .18, roof, wall);
    { const S = sub(F, hx, hz, 1); windows(S, hw, hd, .14, 2, 'f', { skip: (i) => i === 0 }); windows(S, hw, hd, .14, 2, 'l'); windows(S, hw, hd, .14, 2, 'b'); windows(S, hw, hd, .3, 1, 'l', { w: .05, h: .055, sill: false }); }
    door(F, hx - .08, hz + hd / 2, col, .09, .16, shade(roof, .9)); chimney(F, hx + .08, h + .06, hz - .08, h + .24);
    // Garage: breites Tor in Firmenfarbe, Schild darüber
    const gx = .19, gz = -.03, gw = .32, gd = .42, gh = .22, fz = gz + gd / 2;
    walls(F, gx, gz, gw, gh, gd, '#e4e0d6'); F.gable(gx, gh, gz, gw + .05, gd + .07, .09, shade(roof, .92), '#e4e0d6');
    F.box(gx, 0, fz + .004, gw - .07, .16, .01, col); if (!LOW) for (let i = 1; i < 5; i++) F.box(gx, i * .032, fz + .01, gw - .07, .005, .004, shade(col, .75));
    plate(F, gx, gh - .035, fz + .012, .17, col);
    car(F, gx, .33, col);
    if (!LOW) { F.box(-.36, 0, .06, .05, .07, .05, '#3f6b4a'); F.box(-.36, 0, .13, .05, .07, .05, '#4a4f58'); for (let i = 0; i < 5; i++) F.box(-.17 + i * .045, 0, .33, .014, .06, .012, '#b98257'); F.box(-.08, .035, .33, .2, .012, .01, '#a8714e'); F.blob(-.1, .05, .26, .05, '#5aa63f', r(4) * 99, 1); }
  },
  // Eigenes Rechenzentrum (Stufe 6): flache Halle mit Band in Firmenfarbe, Kühlgeräte auf dem Dach, Notstrom-Container,
  // Zaun und blinkende Lämpchen an der Fassade
  rz(F, r, col, level = 0) {
    const w = .62, d = .42, z0 = -.06, h = .24, zf = z0 + d / 2;
    lot0(F, 0, 0, .9, .9, '#d6d3cc');
    F.box(0, 0, z0, w, h, d, '#dfe3e8', '#c9ced6');
    F.box(0, h - .05, zf + .004, w, .035, .006, col); F.box(w / 2 + .004, h - .05, z0, .006, .035, d, col); F.box(-w / 2 - .004, h - .05, z0, .006, .035, d, col);
    F.box(-.2, 0, zf + .006, .09, .13, .008, '#4a4f58'); plate(F, .05, .1, zf + .008, .14, col);
    GLOW = 1; for (let i = 0; i < 6; i++) F.box(.14 + (i % 3) * .05, .05 + Math.floor(i / 3) * .05, zf + .008, .02, .008, .003, i % 2 ? '#59c3ff' : '#7dff9a'); GLOW = 0;
    // KI-Ausbau: Technik bleibt auf dem Grundstück, die Lüfter wandern mit dem Dach.
    const floors = Math.floor(level / 10), roof = h + floors * .14;
    if (level > 0) {
      F.box(0, .145, zf + .009, .58, .03, .012, '#152e43');
      GLOW = .65;
      F.box(-.27 + .009 * level, .154, zf + .017, .018 * level, .012, .004, '#54eeff');
      GLOW = 0;
    }
    // Erst ein Kühlblock hinten links, dann ein zweiter an der Rückseite.
    for (const side of [-1, 1]) {
      if (level < (side < 0 ? 5 : 15)) continue;
      const x = side * .17;
      F.box(x, 0, -.355, .25, .31, .135, '#46596b', '#a8bdca');
      for (const dx of [-.06, .06]) {
        F.cyl(x + dx, .31, -.355, .055, .065, '#c6d6e0', LOW ? 6 : 12);
        F.cyl(x + dx, .375, -.355, .042, .006, '#304456', LOW ? 6 : 12);
      }
    }
    for (let k = 0; k < floors; k++) {
      const y = h + k * .14;
      F.box(0, y, z0, w, .14, d, '#223a50', '#a4b8c5');
      F.box(0, y + .118, z0, w + .02, .022, d + .02, col, '#d4e4eb');
      GLOW = .38;
      F.box(0, y + .042, zf + .003, .56, .046, .006, '#58d9f5');
      for (const side of [-1, 1]) F.box(side * .313, y + .042, z0, .006, .046, .35, '#58d9f5');
      GLOW = 0;
      if (!LOW) for (let n = -3; n <= 3; n++) F.box(n * .075, y, zf + .008, .016, .118, .012, '#314558');
    }
    if (level >= 25) {
      F.cyl(0, roof, z0, .012, .19, '#8195a5', 6);
      GLOW = .9;
      F.cyl(0, roof + .19, z0, .017, .025, '#ff715f', 6);
      GLOW = 0;
    }
    if (level === 30) {
      // Leuchtkranz auf vier Stützen über den Dachlüftern.
      for (const x of [-.29, .29]) for (const z of [-.19, .19]) F.box(x, roof, z0 + z, .02, .11, .02, '#395064');
      GLOW = .7;
      for (const side of [-1, 1]) {
        F.box(0, roof + .11, z0 + side * .19, .6, .018, .02, '#7effee');
        F.box(side * .29, roof + .11, z0, .02, .018, .36, '#7effee');
      }
      GLOW = 0;
    }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const x = -.2 + i * .2, z = z0 - .1 + j * .2; F.box(x, roof, z, .14, .05, .12, '#eef0f2', '#dfe2e5'); if (!LOW) F.cyl(x, roof + .05, z, .045, .005, '#4a4f58', 10); }
    F.box(.38, 0, -.3, .1, .1, .2, '#7a828c', '#6a727c'); F.box(.38, .1, -.36, .02, .06, .02, '#4a4f58');
    if (!LOW) {
      for (const s of [-1, 1]) F.box(s * .43, 0, .05, .006, .07, .78, '#9aa3ab'); F.box(0, 0, .43, .86, .07, .006, '#9aa3ab');
      F.cyl(-.36, 0, .33, .008, .45, '#9aa3ab', 4); F.box(-.33, .38, .33, .07, .05, .008, col);
      car(F, .22, .33, col);
    }
    return Math.max(level >= 5 ? .39 : .31, roof + (level >= 25 ? .22 : .06));
  },
  // Entwicklerhaus im Technologiepark: Glaswürfel mit Holzrahmen, Dachterrasse mit Sonnenschirm und Code-Klammern an der Fassade
  dev(F, r, col, big) {
    const w = .52, d = .4, z0 = -.08, h = .36, zf = z0 + d / 2;
    lot0(F, 0, .28, .7, .18, '#d9d4c8');
    // Software-Zentrale (Stufe 6): höherer zweiter Flügel hinter dem Entwicklerhaus
    if (big) { curtain(F, .16, 0, -.3, .3, .6, .24, 3, '#8f6648', { glass: P.glass, pane: '#8fd0e6', top: '#cfc6b8' }); F.box(.16, .59, -.3, .33, .025, .27, col, '#cfc6b8'); }
    curtain(F, 0, 0, z0, w, h, d, 2, '#b98257', { glass: P.glass, pane: '#8fd0e6', top: '#cfc6b8' });
    F.box(0, h - .01, z0, w + .03, .025, d + .03, col, '#cfc6b8');
    // </> an der Fassade
    F.box(0, .14, zf + .01, .2, .08, .008, '#2a2f36');
    if (!LOW) { GLOW = .03; F.box(-.06, .17, zf + .016, .03, .03, .004, col); F.box(.06, .17, zf + .016, .03, .03, .004, col); F.box(0, .16, zf + .016, .012, .05, .004, '#ffffff'); GLOW = 0; }
    door(F, -.18, zf, col, .08, .12);
    // Dachterrasse mit Geländer, Sonnenschirm, Hochbeet
    if (!LOW) {
      for (const s of [-1, 1]) F.box(s * (w / 2 - .01), h + .015, z0, .006, .04, d, '#e8e8e8'); F.box(0, h + .015, zf - .01, w, .04, .006, '#e8e8e8');
      F.cyl(.1, h + .015, z0 + .06, .004, .1, '#9aa3ab', 4); F.cone(.1, h + .1, z0 + .06, .09, .035, col, 8);
      F.box(-.12, h + .015, z0 - .08, .16, .04, .06, '#a8714e'); F.blob(-.12, h + .07, z0 - .08, .05, '#5aa63f', 7, .6);
      bike(F, .26, .26, col); bench(F, -.24, .3);
    }
    car(F, .14, .3, col);
  },
};

// Wahrzeichen (Stufe 6): stehen für immer auf der Karte, in der Farbe der Firma, die sie gebaut hat
function landmark(F, k, col, r) {
  lot0(F, 0, 0, .9, .9, '#e3ddd0');
  if (k === 'inselwlan') { // Funkturm: Fachwerk-Mast mit Bändern in Firmenfarbe, Antennen und Warnlicht
    F.box(0, 0, 0, .3, .04, .3, '#c9cdd2');
    F.cyl(0, .04, 0, .09, 1.5, '#d9dde2', 4, '#d9dde2', .03);
    for (let i = 0; i < 4; i++) F.cyl(0, .25 + i * .32, 0, .08 - i * .013, .05, i % 2 ? '#ffffff' : col, 4, col);
    F.cyl(0, 1.12, 0, .06, .08, '#eef0f2', 8, '#eef0f2');
    if (!LOW) for (const [x, z] of [[.07, 0], [-.07, 0], [0, .07]]) F.box(x, 1.2, z, .025, .09, .012, '#ffffff');
    GLOW = 1; F.box(0, 1.54, 0, .025, .025, .025, '#ff4a3d'); GLOW = 0;
    if (!LOW) { F.box(.25, 0, .2, .14, .1, .12, '#e6e1d6', col); bench(F, -.25, .3); }
  } else if (k === 'glasfaserring') { // Glasfaser-Knoten: runder Bau mit Glaskuppel, leuchtender Ring in Firmenfarbe
    F.cyl(0, 0, 0, .3, .2, '#eef0f2', 16, '#dfe2e5');
    F.cyl(0, .2, 0, .24, .16, P.glass2, 14, '#9bd3e6', .08);
    GLOW = .6; F.cyl(0, .12, 0, .305, .03, col, 18, col); GLOW = 0;
    if (!LOW) {
      GLOW = .8; for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28 + .4; F.box(Math.cos(a) * .38, .005, Math.sin(a) * .38, .16, .006, .02, col); } GLOW = 0;
      F.box(0, .02, .31, .09, .12, .01, '#4a4f58'); tree(F, .34, .32, (q) => r(20 + q), 'round'); tree(F, -.34, -.3, (q) => r(30 + q), 'round');
    }
  } else { // Leitstelle: Glasbau mit Bildschirmwand, Hubschrauberlandeplatz auf dem Dach, Feuerwehr und Rettungswagen davor
    curtain(F, 0, 0, -.12, .6, .36, .4, 3, '#eceae4', { glass: '#3f86a8', pane: '#6db6d4', top: '#d9dcd8' });
    F.box(0, .36, -.12, .62, .02, .42, col);
    F.cyl(0, .38, -.12, .14, .006, '#4a4f58', 14); if (!LOW) { F.box(0, .387, -.12, .1, .002, .016, '#ffffff'); F.box(-.04, .387, -.12, .016, .002, .08, '#ffffff'); F.box(.04, .387, -.12, .016, .002, .08, '#ffffff'); }
    GLOW = .5; F.box(0, .1, .085, .4, .12, .006, '#59c3ff'); GLOW = 0;
    F.box(-.16, .01, .27, .2, .09, .1, '#e8473f', '#d33a32'); F.box(-.08, .01, .27, .05, .07, .102, P.glass);
    F.box(.16, .01, .27, .17, .09, .1, '#ffffff', '#f2f2f2'); F.box(.16, .06, .27, .172, .02, .102, '#f2a531');
    GLOW = 1; F.box(-.16, .1, .27, .03, .012, .03, '#4aa3ff'); F.box(.16, .1, .27, .03, .012, .03, '#4aa3ff'); GLOW = 0;
    F.cyl(.36, 0, .36, .008, .5, '#9aa3ab', 4); F.box(.39, .42, .36, .07, .05, .008, col);
  }
}
// Campus-Extras (Stufe 6) auf dem Tech-Campus: Solardach, Kantine mit Sonnenschirmen, Kita-Spielplatz, Fitnessraum
function campusExtras(F, list, col, r) {
  const has = (k) => list.includes(k);
  if (has('solar') && !LOW) { solar(F, -.13, .64, -.2, .36, .22); solar(F, -.2, .19, .14, .12, .1); }
  if (has('kantine')) {
    F.box(.42, 0, .06, .1, .1, .14, '#f4efe6', col); F.box(.42, .025, .132, .08, .05, .004, P.glass2); F.box(.42, .1, .06, .11, .014, .15, col);
    if (!LOW) for (const [x, z] of [[.39, .19], [.45, .19]]) { F.cyl(x, 0, z, .004, .07, '#9aa3ab', 4); F.cone(x, .07, z, .035, .016, col, 6); }
  }
  if (has('kita')) {
    F.box(-.32, .006, .33, .12, .006, .1, '#e9d7a6');
    if (!LOW) { F.box(-.35, 0, .3, .012, .07, .012, '#e8473f'); F.box(-.31, .035, .3, .07, .008, .03, '#f2a531'); F.box(-.29, 0, .36, .04, .02, .04, '#2f6fd6'); F.blob(-.36, .02, .37, .015, '#e8473f', 3, 1); }
  }
  if (has('fitness')) { F.box(.41, 0, -.36, .12, .11, .1, P.glass2, '#e8e8e4'); F.box(.41, .11, -.36, .124, .014, .104, col); }
}

function firm(M, G, f) {
  const pad = f.post && VILLAGES.flatMap((v) => v.pads).find((p) => p[0] === f.x && p[1] === f.y); // Stützpunkte stehen auf festen Bauplätzen im Dorf
  const F = M(f.x, f.y, pad ? pad[2] : faceCam(f.x, f.y), SC), r = (k) => hxy(f.id, k, 9), col = f.color || '#ff7a1a', st = f.stage || 1;
  const T = frame(G, f.x, f.y); T.box(0, -.02, 0, 1, .02, 1, '#d9d2c0');
  T.box(0, 0, 0, .98, PLATE, .98, shade(col, 1.5));
  if (f.lm) { landmark(F, f.lm, col, r); picks.push({ kind: 'firm', id: f.id, x: f.x, y: f.y, h: .4, name: `${f.lmName || 'Wahrzeichen'} (gebaut von ${f.name})` }); labels.push({ x: f.x, y: f.y, h: f.lm === 'inselwlan' ? 1.65 : .6, name: f.name, color: col, logo: f.logo, mine: f.mine, titles: [], branch: true, building: false }); return; }
  if (f.rz) {
    const height = HQ.rz(F, r, col, f.aiLevel);
    const suffix = f.aiLevel ? ' · KI-Stufe ' + f.aiLevel : '';
    picks.push({ kind: 'firm', id: f.id, x: f.x, y: f.y, h: height, name: f.name + ' (Rechenzentrum' + suffix + ')' });
    labels.push({ x: f.x, y: f.y, h: height + .19, name: f.name, color: col, logo: f.logo, mine: f.mine, titles: [], branch: true, building: !!f.construction });
    if (f.construction) scaffold(F, r);
    return;
  }
  if (f.dev) { HQ.dev(F, r, col, f.big); picks.push({ kind: 'firm', id: f.id, x: f.x, y: f.y, h: .3, name: f.name + ' (Entwicklerhaus)' }); labels.push({ x: f.x, y: f.y, h: .6, name: f.name, color: col, logo: f.logo, mine: f.mine, titles: [], branch: true, building: !!f.construction }); if (f.construction) scaffold(F, r); return; }
  if (f.post) { HQ.post(F, (k) => hxy(f.x, f.y, k), col); picks.push({ kind: 'firm', id: f.id, x: f.x, y: f.y, h: .3, name: f.name + ' (Stützpunkt)' }); labels.push({ x: f.x, y: f.y, h: .62, name: f.name, color: col, logo: f.logo, mine: f.mine, titles: [], branch: true, building: !!f.construction }); if (f.construction) scaffold(F, r); return; }
  if (f.branch) { HQ.branch(F, r, col); F.cyl(-.36, 0, .36, .01, .55, '#9aa3ab', 4); F.box(-.31, .46, .36, .1, .07, .01, col); picks.push({ kind: 'firm', id: f.id, x: f.x, y: f.y, h: .3, name: f.name + ' (Niederlassung)' }); labels.push({ x: f.x, y: f.y, h: .55, name: f.name, color: col, logo: f.logo, mine: f.mine, titles: [], branch: true, building: !!f.construction }); if (f.construction) scaffold(F, r); return; }
  // Mit Softwarebude rückt der Firmensitz etwas zusammen, damit der Container hinten rechts auf das Grundstück passt
  const H = f.bude ? sub(F, -.06, .06, .84) : F;
  SIGN = f; HQ[['garage', 'shop', 'office', 'tower', 'campus'][Math.min(5, Math.max(1, st)) - 1]](H, r, col); SIGN = null;
  if (st !== 4) { F.cyl(-.36, 0, .36, .01, .55, '#9aa3ab', 4); F.box(-.31, .46, .36, .1, .07, .01, col); }
  if (f.bude) softBude(F, col, f.bude === 2);
  if (st === 5 && f.extras?.length) campusExtras(H, f.extras, col, r);
  if (f.construction) scaffold(F, r);
  picks.push({ kind: 'firm', id: f.id, x: f.x, y: f.y, h: .35, name: f.name });
  labels.push({ x: f.x, y: f.y, h: [.8, .8, .9, 1.45, 1.05][Math.min(5, Math.max(1, st)) - 1], name: f.name, color: col, logo: f.logo, mine: f.mine, titles: f.titles || [] });
}

// Softwarebude: Bürocontainer hinten rechts auf dem Firmengelände (ganz auf dem Grundstück), Fenster und Tür zum Hof,
// Streifen in Firmenfarbe, Klimagerät, Antenne und Kabel ins Haupthaus. Im Aufbau: Pylonen und Absperrband
function softBude(F, col, building) {
  const x = .2, z = -.315, w = .28, d = .12, h = .13, y = .02, fz = z + d / 2, ex = x + w / 2, rail = shade(col, .85), t = .012;
  F.box(x + .01, 0, z, w + .05, .01, d + .03, '#bdb7ab'); // Schotterbett
  for (const dx of [-.1, .1]) F.box(x + dx, .01, z, .03, y - .01, d, '#4a525c'); // Kufen
  F.box(x, y, z, w, h, d, '#f4f6f8', '#dde2e7');
  for (let i = 0; i < 8; i++) F.box(x - w / 2 + .035 + i * .03, y + .014, fz + .002, .006, h - .028, .004, '#dfe4ea'); // Sicken
  // Rahmen in Firmenfarbe: Eckpfosten, Sockel und Dachkante
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) F.box(x + dx * (w / 2 - .006), y, z + dz * (d / 2 - .006), .015, h + .006, .015, rail);
  F.box(x, y, z, w + .006, t, d + .006, rail);
  F.box(x, y + h - t + .006, fz - .003, w + .006, t, .012, rail); F.box(x, y + h - t + .006, z - d / 2 + .003, w + .006, t, .012, rail);
  F.box(x - w / 2 + .003, y + h - t + .006, z, .012, t, d, rail); F.box(ex - .003, y + h - t + .006, z, .012, t, d, rail);
  // Fenster zum Hof, Tür mit Stufen an der Stirnseite
  GLOW = .02; for (const dx of [-.08, .01]) F.box(x + dx, y + .045, fz + .006, .06, .045, .006, P.glass2); F.box(ex + .006, y + .05, z - .03, .006, .045, .04, P.glass2); GLOW = 0;
  F.box(ex + .006, y + t, z + .03, .006, .1, .042, '#5c6a78'); F.box(ex + .01, y + .06, z + .015, .004, .006, .006, '#e8e8e8');
  F.box(ex + .02, 0, z + .03, .03, .012, .06, '#9aa3ab'); F.box(ex + .012, .012, z + .03, .015, .01, .06, '#9aa3ab');
  // Schild mit Code-Klammern, Klimagerät, Antenne und Kabel Richtung Haus
  F.box(x + .08, y + .05, fz + .006, .06, .04, .006, '#2a2f36'); GLOW = .03; F.box(x + .08, y + .065, fz + .01, .04, .01, .004, col); GLOW = 0;
  F.box(x - .08, y + h, z - .015, .06, .03, .05, '#c9cdd2'); F.box(x - .08, y + h + .03, z - .015, .045, .004, .035, '#9aa3ab');
  F.cyl(x + .09, y + h, z - .02, .004, .09, '#9aa3ab', 4); F.box(x + .09, y + h + .07, z - .02, .03, .004, .004, '#9aa3ab');
  F.box(x - w / 2 - .02, y + .1, z, .04, .006, .006, '#353b45');
  if (building) {
    for (const [px, pz] of [[x - .13, fz + .06], [x + .13, fz + .06], [x - .17, z]]) F.cone(px, 0, pz, .022, .06, '#ff7a1a', 6);
    F.box(x, .045, fz + .06, .26, .008, .004, '#e8473f');
  }
}

/* ---------- Autos und Leute ---------- */
function car(F, x, z, col, parked) {
  F.box(x, .02, z, .1, .05, .18, col, shade(col, 1.1)); F.box(x, .07, z - .01, .085, .04, .09, P.glass, shade(col, 1.05));
  for (const dz of [-.055, .055]) for (const dx of [-.05, .05]) F.box(x + dx, 0, z + dz, .012, .035, .035, '#222');
}
const movers = []; // Fußgänger
const brakeMat = new THREE.MeshBasicMaterial({ color: '#ff2a1a' }), brakeGeo = new THREE.BoxGeometry(1, 1, 1);
// Bremslichter: zwei rote Punkte hinten, leuchten beim Bremsen und Stehen
function brakeLights(len, h, w) {
  const g = new THREE.Group();
  for (const dx of [-w, w]) { const b = new THREE.Mesh(brakeGeo, brakeMat); b.scale.set(.02, .014, .006); b.position.set(dx, h, -len); g.add(b); }
  g.visible = false; return g;
}
// Fahrzeugtypen: Länge (für Abstand und Haltelinie), Höchsttempo, Farben, je Stadtteil unterschiedlich häufig
const CAR_KINDS = {
  compact: { len: .17, v: 1.3 }, sedan: { len: .2, v: 1.4 }, kombi: { len: .22, v: 1.4 }, suv: { len: .22, v: 1.4 },
  taxi: { len: .2, v: 1.4, col: ['#f2c14e'] }, pickup: { len: .23, v: 1.3 }, van: { len: .23, v: 1.2, col: ['#f4f4f4', '#f4f4f4', '#2f6fd6', '#e8473f', '#8e9aa6'] },
  bus: { len: .42, v: .95, col: ['#e8473f', '#2f6fd6', '#f2c14e', '#3aa365'] }, truck: { len: .38, v: 1, col: ['#e8473f', '#2f6fd6', '#f4f4f4', '#353b45', '#ff8a3d'] },
  tractor: { len: .2, v: .6, col: ['#3aa365', '#3aa365', '#e8473f', '#2f6fd6'] },
};
const CAR_MIX = {
  rural: [['compact', 3], ['kombi', 3], ['suv', 2], ['pickup', 2], ['tractor', 2], ['sedan', 1], ['van', 1]],
  town: [['compact', 3], ['sedan', 3], ['kombi', 3], ['suv', 2], ['van', 1], ['bus', 1]],
  city: [['compact', 3], ['sedan', 3], ['taxi', 2], ['suv', 1], ['van', 1], ['bus', 1.5]],
  industry: [['truck', 3], ['van', 3], ['pickup', 2], ['sedan', 1], ['kombi', 1]],
  campus: [['sedan', 3], ['suv', 2], ['compact', 2], ['kombi', 2], ['van', 1], ['bus', .7]],
  lake: [['compact', 2], ['kombi', 3], ['suv', 2], ['sedan', 2], ['van', 1]],
};
function wheels(F, zs, w, r = .04) { for (const dz of zs) for (const dx of [-w, w]) F.box(dx, 0, dz, .014, r, r, '#222'); }
function lamps(F, z, w, h) { GLOW = 1 / 255; for (const dx of [-w, w]) F.box(dx, h, z, .022, .014, .006, '#f4f1e0'); GLOW = 0; }
function makeCar(col, kind) {
  const M = new Mesher(), F = frame(M, 0, 0), K = CAR_KINDS[kind] || CAR_KINDS.sedan, hl = K.len / 2, top = shade(col, 1.1);
  switch (kind) {
    case 'compact':
      F.box(0, .025, 0, .09, .045, .16, col, top); F.box(0, .07, -.01, .08, .04, .095, P.glass, top);
      wheels(F, [-.05, .05], .047); lamps(F, .081, .028, .042); break;
    case 'kombi':
      F.box(0, .025, 0, .1, .05, .22, col, top); F.box(0, .075, -.025, .086, .04, .14, P.glass, top);
      F.box(-.04, .116, -.025, .006, .006, .12, '#3a3f47'); F.box(.04, .116, -.025, .006, .006, .12, '#3a3f47');
      wheels(F, [-.07, .07], .052); lamps(F, .111, .032, .045); break;
    case 'suv':
      F.box(0, .03, 0, .11, .065, .22, col, top); F.box(0, .095, -.015, .1, .045, .13, P.glass, top);
      F.box(0, .06, -.112, .05, .05, .01, '#3a3f47'); // Reserverad
      wheels(F, [-.068, .068], .057, .05); lamps(F, .111, .036, .06); break;
    case 'taxi':
      F.box(0, .025, 0, .1, .05, .2, col, top); F.box(0, .075, -.01, .086, .04, .1, P.glass, top);
      F.box(0, .115, -.01, .04, .018, .02, '#ffffff'); F.box(-.051, .04, 0, .002, .012, .12, '#353b45'); F.box(.051, .04, 0, .002, .012, .12, '#353b45');
      wheels(F, [-.06, .06], .052); lamps(F, .101, .032, .045); break;
    case 'pickup':
      F.box(0, .025, 0, .1, .05, .23, col, top); F.box(0, .075, .035, .09, .05, .08, P.glass, top); F.box(0, .122, .035, .09, .006, .08, col);
      F.box(0, .075, -.06, .09, .006, .1, '#3a3f47'); for (const dx of [-.045, .045]) F.box(dx, .075, -.06, .006, .02, .1, col);
      if (Math.random() < .5) F.box(0, .075, -.07, .06, .03, .05, pick(['#b98257', '#8e9aa6', '#e9e1cf'], Math.random()));
      wheels(F, [-.075, .075], .052, .045); lamps(F, .116, .032, .05); break;
    case 'van':
      F.box(0, .025, 0, .12, .11, .23, col, '#ffffff'); F.box(0, .06, .09, .122, .05, .05, P.glass); F.box(0, .136, -.02, .1, .01, .1, col);
      wheels(F, [-.07, .07], .057); lamps(F, .116, .036, .05); break;
    case 'bus':
      F.box(0, .03, 0, .13, .13, .42, col, '#f4f4f4');
      GLOW = .02; F.box(0, .09, -.01, .132, .045, .36, P.glass); F.box(0, .08, .2, .11, .06, .022, P.glass); GLOW = 0;
      F.box(0, .16, -.08, .1, .02, .14, '#d9dde2');
      wheels(F, [-.13, .14], .062, .05); lamps(F, .211, .045, .05); break;
    case 'truck':
      F.box(0, .03, .135, .13, .12, .1, col, top); F.box(0, .09, .181, .122, .045, .012, P.glass); F.box(0, .15, .14, .1, .02, .08, shade(col, .9));
      F.box(0, .03, -.06, .14, .17, .27, pick(['#ffffff', '#e9e1cf', '#c9cdd2', col], Math.random()), '#f4f4f4');
      wheels(F, [-.15, -.1, .13], .066, .055); lamps(F, .186, .045, .05); break;
    case 'tractor':
      F.box(0, .045, .04, .07, .05, .12, col, top); F.box(0, .045, -.04, .09, .04, .07, col);
      F.box(0, .085, -.04, .08, .07, .07, P.glass, '#353b45'); F.box(0, .155, -.04, .09, .008, .08, col);
      F.cyl(.025, .09, .07, .006, .07, '#353b45', 4);
      for (const dx of [-.055, .055]) { F.box(dx, 0, -.05, .025, .09, .09, '#222'); F.box(dx, 0, .07, .018, .05, .05, '#222'); }
      lamps(F, .101, .02, .07); break;
    default:
      F.box(0, .025, 0, .1, .05, .19, col, top); F.box(0, .075, -.01, .086, .04, .1, P.glass, shade(col, 1.05));
      wheels(F, [-.06, .06], .052); lamps(F, .096, .032, .045);
  }
  F.box(0, .001, 0, (kind === 'bus' || kind === 'truck' ? .17 : .14), .002, K.len + .05, '#3a3f47');
  const m = M.mesh(mat), bl = brakeLights(hl + .002, kind === 'bus' || kind === 'truck' ? .07 : .05, kind === 'bus' || kind === 'truck' ? .05 : .036); m.add(bl); m.userData.brake = bl;
  scene.add(m); return m;
}
function makePerson(r) {
  const M = new Mesher(), F = frame(M, 0, 0);
  F.box(0, 0, 0, .025, .045, .02, '#353b45'); F.box(0, .045, 0, .035, .045, .024, pick(P.shirt, r(1))); F.blob(0, .108, 0, .018, pick(P.skin, r(2)), r(3) * 99);
  const m = M.mesh(mat); scene.add(m); return m;
}
function spawn() {
  for (const m of movers) dispose(m.mesh);
  movers.length = 0;
  for (const v of cars) dispose(v.mesh);
  cars.length = 0;
  buildJunctions();
  const list = [...roads].map((k) => k.split(',').map(Number));
  if (!list.length) return;
  // Autos: die Hälfte startet in Stadt und Kleinstadt, damit an den Ampeln auch mal jemand steht
  const urban = list.filter(([x, y]) => /^(city|town|oldtown)$/.test(styleOf(x, y)) && !junctions.has(x + ',' + y)), used = new Set();
  const nCar = Math.min(LOW ? 5 : 8, Math.round(list.length / 60)), nPed = LOW ? 20 : 45; // Lukas: wenig Verkehr
  for (let i = 0; i < nCar; i++) {
    const r = (k) => hxy(i, k, 77), pool = i % 2 && urban.length > 4 ? urban : list;
    let t = pool[Math.floor(r(1) * pool.length)];
    for (let k = 0; k < 20 && (used.has(t + '') || junctions.has(t + '')); k++) t = pool[Math.floor(hxy(i, 40 + k, 77) * pool.length)];
    used.add(t + '');
    const nb = D4.map(([dx, dy]) => [t[0] + dx, t[1] + dy]).filter(([a, b]) => isRoad(a, b));
    if (!nb.length) continue;
    const kind = weighted(CAR_MIX[styleOf(t[0], t[1])] || CAR_MIX.town, r(3)), K = CAR_KINDS[kind];
    const v = newVehicle(makeCar(pick(K.col || P.car, r(2)), kind), [t, nb[Math.floor(r(6) * nb.length)]], K.v * (.9 + r(4) * .25), { half: K.len / 2 });
    v.roam = true; extendRoam(v); pose(v); cars.push(v);
  }
  // Auf der Landstraße ist immer jemand zwischen den Städten unterwegs
  for (let i = 0; i < (LOW ? 2 : 4); i++) {
    const kind = ['kombi', 'truck', 'bus', 'compact'][i], K = CAR_KINDS[kind], way = i % 2 ? [...COUNTRY].reverse() : COUNTRY, from = Math.floor((.1 + i * .23) * way.length);
    const v = newVehicle(makeCar(pick(K.col || P.car, hxy(i, 9, 78)), kind), [...way.slice(from), GATES[i % 2 ? 0 : 1]], K.v * 1.1, { half: K.len / 2 });
    v.roam = true; pose(v); cars.push(v);
  }
  for (let i = 0; i < nPed; i++) {
    const r = (k) => hxy(i + nCar, k, 77), t = list[Math.floor(r(1) * list.length)];
    movers.push({ mesh: makePerson(r), x: t[0], y: t[1], px: t[0], py: t[1], d: 0, speed: .25 + r(4) * .1, side: r(5) < .5 ? 1 : -1 });
  }
  buildSignals();
}
// Gehweg oder Fahrbahn? Fußgänger gehen am Rand der Straßenkacheln; Fahrbahn ist alles, wo kein Gehweg liegt
function walkable(X, Z) {
  const x = Math.round(X), y = Math.round(Z); if (!isRoad(x, y)) return true;
  const lx = X - x, ly = Z - y, e = .34;
  if (lx > e && !isRoad(x + 1, y) || lx < -e && !isRoad(x - 1, y) || ly > e && !isRoad(x, y + 1) || ly < -e && !isRoad(x, y - 1)) return true;
  return Math.abs(lx) > e && Math.abs(ly) > e && !isRoad(x + Math.sign(lx), y + Math.sign(ly));
}
// Kommt ein Auto auf diese Stelle zu?
function carNear(X, Z) {
  const near = (v) => { const rx = X - v.X, rz = Z - v.Z, d = Math.hypot(rx, rz); return d < 1.1 && (d < .35 || (rx * v.hx + rz * v.hz) > -.1) && (v.v > .05 || d < .45); };
  if (cars.some(near)) return true;
  for (const sh of shuttles.values()) if (sh.state !== 'park' && near(sh)) return true;
  return false;
}
function stepMovers(dt) {
  for (const m of movers) {
    const pos = m.mesh.position;
    if (!m.init) { m.init = true; m.road = false; }
    // Vor dem Betreten der Fahrbahn schauen, ob ein Auto kommt; wer schon drauf ist, geht zügig weiter
    const t = pedTarget(m, m.d + dt * m.speed), gap = Math.hypot(t[0] - pos.x, t[1] - pos.z), crossing = !walkable(t[0], t[1]) || gap > .15;
    if (crossing && !m.road && m.placed && carNear(pos.x, pos.z)) continue;
    if (crossing && !m.road && m.placed && carNear(t[0], t[1])) continue;
    m.d += dt * m.speed;
    if (m.d >= 1 || m.nx === undefined) {
      m.d = m.nx === undefined ? 0 : m.d - 1; if (m.nx !== undefined) { m.px = m.x; m.py = m.y; m.x = m.nx; m.y = m.ny; }
      const opts = D4.map(([dx, dy]) => [m.x + dx, m.y + dy]).filter(([a, b]) => isRoad(a, b) && !(a === m.px && b === m.py));
      const o = opts.length ? opts[Math.floor(Math.random() * opts.length)] : [m.px, m.py];
      m.nx = o[0]; m.ny = o[1];
    }
    const T = pedTarget(m, m.d), rx = T[0] - pos.x, rz = T[1] - pos.z, l = Math.hypot(rx, rz), st = dt * .75;
    if (!m.placed || l <= st) pos.set(T[0], 0, T[1]); else pos.set(pos.x + rx / l * st, 0, pos.z + rz / l * st);
    if (l > .02) m.mesh.rotation.y = Math.atan2(rx, rz);
    m.placed = true; m.road = !walkable(pos.x, pos.z);
  }
}
function pedTarget(m, d) {
  if (m.nx === undefined) return [m.x, m.y];
  const dx = m.nx - m.x, dy = m.ny - m.y, off = .43 * m.side; d = Math.min(1, d);
  return [m.x + dx * d - dy * off, m.y + dy * d + dx * off];
}

/* ---------- Verkehr: Abstand halten, Rechts vor links, Ampeln ----------
   Jedes Fahrzeug fährt eine Punktliste ab (Kachelmitten der Straßen, beim Firmenwagen dazu Hof und Parkplatz),
   rechts auf der eigenen Spur, in Kurven auf einem Bogen. Vor Kreuzungen hält es an der Haltelinie, bis es fahren darf:
   bei Grün, sonst wenn niemand von rechts kommt und beim Linksabbiegen kein Gegenverkehr. In der Kreuzung ist immer nur
   eine Richtung unterwegs (bei Grün auch der Gegenverkehr). Wer vor sich ein Fahrzeug hat, bremst und hält Abstand. */
const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const LANE = .17, STOP = .85, SIG_G = 6, SIG_Y = 1.6, SIG_R = 1.2, CYCLE = 2 * (SIG_G + SIG_Y + SIG_R);
const cars = []; let junctions = new Map(), trafficT = 0;
const roadDeg = (x, y) => D4.filter(([dx, dy]) => isRoad(x + dx, y + dy)).length;
// Ampeln: in der Innenstadt an jeder Kreuzung, in Kleinstadt und Technologiepark an den großen Kreuzungen
function hasLight(x, y) {
  const n = roadDeg(x, y); if (n < 3) return false;
  const s = styleOf(x, y); return s === 'city' || (n === 4 && (s === 'town' || s === 'campus' || s === 'oldtown'));
}
function buildJunctions() {
  junctions = new Map();
  for (const k of roads) { const [x, y] = k.split(',').map(Number); if (roadDeg(x, y) >= 3) junctions.set(k, { x, y, light: hasLight(x, y), off: hxy(x, y, 91) * CYCLE, occ: new Map(), app: [] }); }
}
// Ampelphase für Fahrzeuge, die entlang x (alongX) oder y in die Kreuzung fahren: 'g', 'y' oder 'r'
function signal(j, alongX) {
  const u = (trafficT + j.off) % CYCLE, h = CYCLE / 2;
  if (alongX ? u >= h : u < h) return 'r';
  const w = u % h; return w < SIG_G ? 'g' : w < SIG_G + SIG_Y ? 'y' : 'r';
}
const axisDir = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1]; return Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]; };
const unitDir = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
const same = (a, b) => a[0] === b[0] && a[1] === b[1], opp = (a, b) => a[0] === -b[0] && a[1] === -b[1];
const leftTurn = (din, dout) => dout[0] === din[1] && dout[1] === -din[0];
const segLen = (P, i) => Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
const lanePt = (p, d, s) => [p[0] + d[0] * s - d[1] * LANE, p[1] + d[1] * s + d[0] * LANE];
const junctionAt = (p) => p && junctions.get(p[0] + ',' + p[1]);
function newVehicle(mesh, pts, vmax, extra) { return { mesh, pts, i: 0, d: 0, v: 0, vmax, wait: 0, half: .13, held: [], X: 0, Z: 0, hx: 0, hz: 1, ...extra }; }
// Zufallsfahrt: immer ein paar Kacheln im Voraus planen (damit man vor der Kreuzung weiß, wohin es geht)
function extendRoam(v) {
  const P = v.pts;
  while (P.length - v.i < 5) {
    const cur = P[P.length - 1], prev = P[P.length - 2], g = exits.get(cur + '');
    // am Stadtrand geht es über die Landstraße in die andere Stadt oder ab und zu ins Dorf, von dort immer zurück
    if (g && isRoad(prev[0], prev[1]) && (!g[0].id || !g[2] || Math.random() < .5)) { P.push(...(g[2] ? g[0].way : [...g[0].way].reverse()), g[2] ? g[0].b : g[0].a); continue; }
    const opts = D4.map(([dx, dy]) => [cur[0] + dx, cur[1] + dy]).filter(([a, b]) => isRoad(a, b) && !(a === prev[0] && b === prev[1]));
    P.push(opts.length ? opts[Math.floor(Math.random() * opts.length)] : prev);
  }
  if (v.i > 6) { P.splice(0, 4); v.i -= 4; for (const h of v.held) h.idx -= 4; }
}
// Kurve an Punkt k: nur zwischen zwei achsparallelen Stücken, die lang genug sind
function corner(P, k) {
  if (k <= 0 || k >= P.length - 1 || segLen(P, k - 1) < .5 || segLen(P, k) < .5) return null;
  const din = unitDir(P[k - 1], P[k]), dout = unitDir(P[k], P[k + 1]);
  if ((din[0] && din[1]) || (dout[0] && dout[1]) || same(din, dout)) return null;
  return [din, dout];
}
function curvePos(v, C, din, dout, u) {
  const p0 = lanePt(C, din, -.5), p3 = lanePt(C, dout, .5), w = 1 - u;
  let x, z, tx, tz;
  if (din[0] * dout[0] + din[1] * dout[1] > -.5) { // abbiegen: Bogen über den Schnittpunkt der beiden Spuren
    const k = [C[0] - (din[1] + dout[1]) * LANE, C[1] + (din[0] + dout[0]) * LANE];
    x = w * w * p0[0] + 2 * u * w * k[0] + u * u * p3[0]; z = w * w * p0[1] + 2 * u * w * k[1] + u * u * p3[1];
    tx = w * (k[0] - p0[0]) + u * (p3[0] - k[0]); tz = w * (k[1] - p0[1]) + u * (p3[1] - k[1]);
  } else { // wenden (Sackgasse)
    const p1 = lanePt(C, din, .3), p2 = lanePt(C, dout, -.3);
    x = w * w * w * p0[0] + 3 * w * w * u * p1[0] + 3 * w * u * u * p2[0] + u * u * u * p3[0];
    z = w * w * w * p0[1] + 3 * w * w * u * p1[1] + 3 * w * u * u * p2[1] + u * u * u * p3[1];
    tx = w * w * (p1[0] - p0[0]) + 2 * w * u * (p2[0] - p1[0]) + u * u * (p3[0] - p2[0]); tz = w * w * (p1[1] - p0[1]) + 2 * w * u * (p2[1] - p1[1]) + u * u * (p3[1] - p2[1]);
  }
  const l = Math.hypot(tx, tz) || 1; v.X = x; v.Z = z; v.hx = tx / l; v.hz = tz / l; v.curve = true;
}
function pose(v) {
  const P = v.pts, i = Math.min(v.i, P.length - 2), L = segLen(P, i);
  let c; v.curve = false;
  if (v.d > L - .5 && (c = corner(P, i + 1))) curvePos(v, P[i + 1], c[0], c[1], v.d - (L - .5));
  else if (v.d < .5 && (c = corner(P, i))) curvePos(v, P[i], c[0], c[1], .5 + v.d);
  else { const d = unitDir(P[i], P[i + 1]), p = lanePt(P[i], d, v.d); v.X = p[0]; v.Z = p[1]; v.hx = d[0]; v.hz = d[1]; }
  v.mesh.position.set(v.X, 0, v.Z); v.mesh.rotation.y = Math.atan2(v.hx, v.hz);
  // Firmenwagen kommen aus dem Hof heraus (wachsen kurz auf) und verschwinden dort wieder
  if (v.grow != null) { const k = Math.min(1, Math.max(0, v.grow)); v.mesh.scale.setScalar(.2 + .8 * k * k * (3 - 2 * k)); v.mesh.visible = k > 0 && !v.hidden; }
}
function advance(v, s) {
  v.d += s;
  for (;;) {
    const L = segLen(v.pts, v.i);
    if (v.d < L) break;
    if (v.i >= v.pts.length - 2) { v.d = L; v.done = true; break; }
    v.d -= L; v.i++; if (v.roam) extendRoam(v);
  }
}
// erstes Stück führt von außerhalb (Hof, Parkplatz) auf eine Straßenkachel
const P0road = (v) => v.pts.length > 2 && !isRoad(Math.round(v.pts[0][0]), Math.round(v.pts[0][1])) && isRoad(v.pts[1][0], v.pts[1][1]);
const isHeld = (v, j) => v.held.some((h) => h.j === j);
function release(v, h) { h.j.occ.delete(v); v.held.splice(v.held.indexOf(h), 1); }
function releaseAll(v) { for (const h of [...v.held]) release(v, h); }
// Darf v jetzt in die Kreuzung j einfahren?
function mayEnter(v, j, din, dout, rem) {
  const left = leftTurn(din, dout);
  if (j.light && rem > .5 && signal(j, din[0] !== 0) !== 'g' && v.wait < 60) return false;
  for (const [o, e] of j.occ) {
    if (o === v || same(e.din, din)) continue;
    if (j.light && opp(e.din, din) && !left && !leftTurn(e.din, e.dout)) continue;
    return false;
  }
  if (v.wait > 4 || rem < .5) return true; // wartet schon lange (alle vier Seiten besetzt): dann vorsichtig fahren
  for (const o of j.app) {
    if (o === v || o.rem > 1.4) continue;
    if (!j.light && o.jdin[0] === din[1] && o.jdin[1] === -din[0]) return false; // rechts vor links
    if (left && opp(o.jdin, din) && !leftTurn(o.jdin, o.jdout) && (!j.light || signal(j, din[0] !== 0) === 'g')) return false; // Gegenverkehr
  }
  return true;
}
// all: alle Fahrzeuge auf der Straße (auch stehende), move: die davon, die gerade fahren dürfen
function stepTraffic(dt, all, move) {
  trafficT += dt;
  for (const j of junctions.values()) j.app.length = 0;
  for (const v of move) {
    // Kreuzungen, die hinter dem Fahrzeug liegen, freigeben
    for (const h of [...v.held]) if (v.i > h.idx || (v.i === h.idx && v.d >= .55)) release(v, h);
    const P = v.pts, nxt = P[v.i + 1], j = junctionAt(nxt);
    v.nj = null;
    if (j && !isHeld(v, j)) {
      v.rem = segLen(P, v.i) - v.d;
      if (v.rem < 1.6) { v.nj = j; v.jdin = axisDir(P[v.i], nxt); v.jdout = P[v.i + 2] ? axisDir(nxt, P[v.i + 2]) : v.jdin; j.app.push(v); }
    }
    // wer fährt direkt vor mir auf meiner Spur?
    v.ahead = null; v.gap = 9;
    for (const o of all) {
      if (o === v) continue;
      const rx = o.X - v.X, rz = o.Z - v.Z, al = rx * v.hx + rz * v.hz;
      if (al <= 0 || al >= Math.min(v.gap, 1)) continue;
      const lat = Math.abs(rx * v.hz - rz * v.hx);
      if (lat > (al < .3 ? .2 : .12) || (o.hx * v.hx + o.hz * v.hz < -.3 && al > .3)) continue;
      v.ahead = o; v.gap = al; v.need = v.half + o.half + .08;
    }
    for (const m of movers) {
      if (!m.road) continue;
      const rx = m.mesh.position.x - v.X, rz = m.mesh.position.z - v.Z, al = rx * v.hx + rz * v.hz;
      if (al <= 0 || al >= Math.min(v.gap, .9) || Math.abs(rx * v.hz - rz * v.hx) > .28) continue;
      v.ahead = m; v.gap = al; v.need = v.half + .2;
    }
  }
  for (const v of move) {
    let limit = 1e9;
    if (v.nj) {
      const j = v.nj;
      // Kreuzungen direkt hintereinander nur zusammen befahren, sonst blockieren sich zwei Wagen gegenseitig
      const P = v.pts, chain = [{ j, idx: v.i + 1, din: v.jdin, dout: v.jdout, rem: v.rem }];
      for (let k = v.i + 2, nj; k < P.length - 1 && segLen(P, k - 1) <= 1.01 && (nj = junctionAt(P[k])) && chain.length < 4; k++) {
        if (chain.some((c) => c.j === nj)) break;
        chain.push({ j: nj, idx: k, din: axisDir(P[k - 1], P[k]), dout: axisDir(P[k], P[k + 1]), rem: v.rem + k - v.i - 1 });
      }
      if (v.rem < STOP + .45 && (!v.ahead || (v.ahead.held && isHeld(v.ahead, j)) || v.gap > 1) && chain.every((c) => isHeld(v, c.j) || mayEnter(v, c.j, c.din, c.dout, c.rem))) {
        for (const c of chain) if (!isHeld(v, c.j)) { v.held.push({ j: c.j, idx: c.idx }); c.j.occ.set(v, { din: c.din, dout: c.dout }); }
      } else limit = Math.max(0, v.rem - STOP - Math.max(0, v.half - .11));
    }
    // Aus Hof oder Parkplatz auf die Straße: erst, wenn dort gerade niemand fährt
    if (v.i === 0 && !v.merged && P0road(v)) {
      const e = v.pts[1], rem = segLen(v.pts, 0) - v.d;
      const busy = all.some((o) => o !== v && Math.hypot(o.X - e[0], o.Z - e[1]) < .85 && (o.v > .05 || Math.hypot(o.X - e[0], o.Z - e[1]) < .4));
      if (busy && rem > .3) limit = Math.min(limit, Math.max(0, rem - .45)); else if (rem <= .45 || !busy) v.merged = rem <= .45;
    }
    const P = v.pts, L = segLen(P, v.i), turning = v.curve || (v.d > L - .9 && corner(P, v.i + 1));
    let tv = v.vmax * (turning ? .55 : 1);
    if (v.ahead) { tv = Math.min(tv, Math.max(0, (v.gap - v.need) * 3.5)); if (v.wait > 8 && v.gap > .2 && v.ahead.held) tv = Math.max(tv, .3); }
    if (limit < 1e9) tv = Math.min(tv, Math.sqrt(6 * limit));
    v.v += Math.max(-7 * dt, Math.min(2.5 * dt, tv - v.v));
    let s = Math.max(0, Math.min(v.v * dt, limit));
    if (v.ahead && !(v.wait > 8 && v.gap > .2 && v.ahead.held)) s = Math.min(s, Math.max(0, v.gap - v.need + .03));
    advance(v, s); pose(v);
    v.wait = s < dt * .05 ? v.wait + dt : 0;
    const bl = v.mesh.userData.brake; if (bl) bl.visible = tv < v.v - .05 || s < dt * .05;
  }
}
// Für die Ampeln: Kreuzungen, auf die eine Zufahrt zuläuft
let sigMesh = null, haloMesh = null, sigPoles = [];
const SIG_COL = { r: new THREE.Color('#ff3b2f'), y: new THREE.Color('#ffc21a'), g: new THREE.Color('#38e06a') };
function signalPoles(j) {
  const out = [];
  for (const [ax, ay] of D4) if (isRoad(j.x - ax, j.y - ay)) {
    const rx = -ay, ry = ax, px = j.x - ax * .74 + rx * .43, pz = j.y - ay * .74 + ry * .43;
    out.push({ j, alongX: ax !== 0, ax, ay, px, pz });
  }
  return out;
}
// Mast und Gehäuse gehören zur stillen Karte, die leuchtende Lampe kommt in jedem Bild neu dazu
function drawSignals(T, x, y) {
  const j = { x, y };
  for (const p of signalPoles(j)) {
    // Lampen nur auf der Vorderseite, die zum wartenden Auto zeigt; von hinten sieht man nur das Gehäuse
    const lx = p.px - x, lz = p.pz - y, wx = p.ax ? .006 : .028, wz = p.ax ? .028 : .006, fx = lx - p.ax * .025, fz = lz - p.ay * .025;
    T.cyl(lx, 0, lz, .012, .3, '#4a4f58', 5);
    T.box(lx, .3, lz, .046, .14, .046, '#2a2e35');
    for (const [h, c] of [[.403, '#5a2420'], [.362, '#5a4a1c'], [.321, '#1f4a2a']]) T.box(fx, h, fz, wx, .028, wz, c);
  }
}
function buildSignals() {
  for (const m of [sigMesh, haloMesh]) if (m) { scene.remove(m); m.geometry.dispose(); if (m.material !== brakeMat) m.material.dispose(); }
  sigMesh = haloMesh = null; sigPoles = [];
  for (const j of junctions.values()) if (j.light) sigPoles.push(...signalPoles(j));
  if (!sigPoles.length) return;
  sigMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), sigPoles.length);
  sigMesh.frustumCulled = false; scene.add(sigMesh);
  if (!LOW) {
    // nachts: Lichtschein um die Lampe, zur Kamera gedreht
    const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32);
    const geo = new THREE.PlaneGeometry(.2, .2); geo.lookAt(new THREE.Vector3(...VIEW));
    haloMesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), sigPoles.length);
    haloMesh.frustumCulled = false; haloMesh.renderOrder = 4; haloMesh.material.opacity = Math.min(1, SKYU.uLights.value * 1.6) * .9; scene.add(haloMesh);
  }
  for (const p of sigPoles) p.state = '';
  stepSignals(true);
}
const sigObj = new THREE.Object3D();
function stepSignals(force) {
  if (!sigMesh) return;
  let changed = false;
  sigPoles.forEach((p, i) => {
    const s = signal(p.j, p.alongX); if (s === p.state && !force) return; p.state = s; changed = true;
    const h = s === 'r' ? .403 : s === 'y' ? .362 : .321;
    sigObj.position.set(p.px - p.ax * .027, h + .014, p.pz - p.ay * .027); sigObj.scale.set(p.ax ? .008 : .03, .03, p.ax ? .03 : .008); sigObj.updateMatrix();
    sigMesh.setMatrixAt(i, sigObj.matrix); sigMesh.setColorAt(i, SIG_COL[s]);
    // Lichtschein nur, wenn die Kamera auf die leuchtende Seite schaut
    if (haloMesh) { const seen = p.ax < 0 || p.ay < 0; sigObj.position.set(p.px - p.ax * .04 + .02, h + .03, p.pz - p.ay * .04 + .02); sigObj.scale.setScalar(seen ? 1 : 0); sigObj.updateMatrix(); haloMesh.setMatrixAt(i, sigObj.matrix); haloMesh.setColorAt(i, SIG_COL[s]); }
  });
  if (!changed) return;
  for (const m of [sigMesh, haloMesh]) if (m) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}

/* ---------- Baustelle: Gerüst, Planen und ein kleiner Kran ---------- */
function scaffold(F, r) {
  const col = '#c9cdd2';
  for (const [x, z] of [[-.38, -.32], [.38, -.32], [-.38, .26], [.38, .26]]) F.box(x, 0, z, .02, .5, .02, col);
  for (let i = 1; i < 4; i++) { F.box(0, i * .14, .26, .78, .012, .04, '#b98257'); F.box(.38, i * .14, -.03, .04, .012, .6, '#b98257'); }
  F.box(-.2, .1, .27, .22, .26, .004, '#3aa365'); F.box(.381, .1, .1, .004, .22, .2, '#f2a531');
  F.box(-.3, 0, .4, .05, .7, .05, '#f2c14e'); F.box(-.12, .7, .4, .5, .04, .04, '#f2c14e'); F.box(-.4, .66, .4, .1, .06, .06, '#5c6670'); F.box(.08, .45, .4, .004, .25, .004, '#333');
  F.box(.2, 0, .42, .12, .06, .08, '#e8473f');
}

const PLATE = .012;
/* ---------- Kunden und Firmen: eigenes Netz, wird bei Änderungen neu gebaut ---------- */
function fillDyn(S, G) {
  winSeed = 5e5;
  // Kunden und Firmen stehen auf einer 0,012 hohen Grundstücksplatte: Rahmen darauf anheben, sonst flimmern flache Teile (Wege, Rasen) mit der Platte
  const M = (x, y, rot, s) => frame(S, x, y, rot, s, PLATE);
  labels = []; picks = []; signs = [];
  NO_ANIM = true;
  for (const c of view.customers) customer(M, G, c);
  for (const f of view.firms) firm(M, G, f);
  // Neubaugebiet: Baustellen mit Bauzaun, Gerüst und Kran
  for (const [x, y] of view.map.sites || []) {
    const F = M(x, y, faceCam(x, y), .85), T = frame(G, x, y);
    T.box(0, 0, 0, .9, PLATE, .9, '#b9a27e'); F.box(-.1, 0, -.08, .5, .08, .44, '#cfc6b6');
    for (const [fx, fz, w, d] of [[0, -.42, .84, .02], [0, .42, .84, .02], [-.42, 0, .02, .84], [.42, 0, .02, .84]]) F.box(fx, 0, fz, w, .12, d, '#f2a531');
    scaffold(F, () => 0);
  }
  NO_ANIM = false;
}
function buildDyn() {
  const S = new Mesher(true), G = new Mesher(true, true);
  fillDyn(S, G);
  const sm = S.chunks(mat), gm = G.chunks(mat);
  sm.traverse((o) => { o.castShadow = true; o.receiveShadow = true; }); gm.traverse((o) => { o.receiveShadow = true; });
  dispose(dynGroup);
  dynGroup = new THREE.Group(); dynGroup.add(gm, sm, signMeshes()); sceneS.add(dynGroup); dirty = true; detail = -1;
  winLights(1, S);
  stats.dynTris = (S.p.length + G.p.length) / 9; overlayDirty = true;
  renderer.shadowMap.needsUpdate = true;
}
// Gesperrte Stadtteile: leicht abgedunkelt, zum Kartenrand hin auslaufend, damit im Gras keine Kante entsteht
let lockGroup = null;
function buildLocks() {
  dispose(lockGroup);
  lockGroup = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: '#28402c', vertexColors: true, transparent: true, opacity: .16, depthWrite: false });
  for (const d of districts) if (d.unlocked === false) {
    const w = d.x1 - d.x0 + 1, h = d.y1 - d.y0 + 1, g = new THREE.PlaneGeometry(w, h, Math.ceil(w / 2), Math.ceil(h / 2)); g.rotateX(-Math.PI / 2);
    const P = g.attributes.position, c = new Float32Array(P.count * 4).fill(1);
    for (let i = 0; i < P.count; i++) { const x = P.getX(i) + (d.x0 + d.x1) / 2 + .5, y = P.getZ(i) + (d.y0 + d.y1) / 2 + .5; c[i * 4 + 3] = Math.max(0, Math.min(1, (inPort(d.x0, d.y0) ? Math.min(x - PORT.x0, y - PORT.y0, PORT.x0 + PORT.w - x, PORT.y0 + PORT.h - y) - 1 : Math.min(x, y, W - x, H - y)) / 8)); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 4));
    const p = new THREE.Mesh(g, m); p.position.set((d.x0 + d.x1) / 2, .9, (d.y0 + d.y1) / 2); p.renderOrder = 2; lockGroup.add(p);
  }
  sceneS.add(lockGroup); dirty = true;
}
// Auswahlring in der Firmenfarbe des Spielers
let rings = [];
function youColor() { try { return getComputedStyle(document.documentElement).getPropertyValue('--you').trim() || '#ff7a1a'; } catch (e) { return '#ff7a1a'; } }
function buildRings() {
  for (const r of rings) dispose(r); rings = [];
  const col = youColor();
  for (const c of view.customers) if (c.selected) {
    const big = footR(c) > 1 ? 2.55 : bigKind(c) || c.kind === 'airport' ? 1.55 : 0, g = new THREE.RingGeometry(big || .56, big ? big + .17 : .66, 40); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .95, depthWrite: false }));
    m.position.set(c.x, .03, c.y); m.renderOrder = 3; scene.add(m); rings.push(m);
  }
}

/* ---------- Revier-Ansicht: wer betreut welchen Kunden? Stadt wird blass, Kunden leuchten in der Farbe ihrer Firma ---------- */
let revOn = false, revGroup = null, revMats = [], revFade = 0, revBox = null, revLegend = null;
try { revOn = localStorage.getItem('bc.revier') === '1'; } catch (e) { /* egal */ }
const FREE_COL = '#9aa3ab';
// abgerundetes Quadrat (Seitenlänge s, Ecke r), optional mit Loch für einen Rand
function roundSq(s, r) { const h = s / 2, sh = new THREE.Shape(); sh.moveTo(-h + r, -h); sh.lineTo(h - r, -h); sh.quadraticCurveTo(h, -h, h, -h + r); sh.lineTo(h, h - r); sh.quadraticCurveTo(h, h, h - r, h); sh.lineTo(-h + r, h); sh.quadraticCurveTo(-h, h, -h, h - r); sh.lineTo(-h, -h + r); sh.quadraticCurveTo(-h, -h, -h + r, -h); return sh; }
function plateGeo(s, ring) {
  const sh = roundSq(s, s * .16);
  if (ring) { const inner = roundSq(s - ring * 2, s * .12); sh.holes.push(new THREE.Path(inner.getPoints(6).reverse())); }
  const g = new THREE.ShapeGeometry(sh, 6); g.rotateX(-Math.PI / 2); return g;
}
function revierTiles() {
  const out = [];
  for (const c of view.customers) {
    out.push({ x: c.x, y: c.y, s: footR(c) ? footR(c) * 2 + .9 : .94, col: c.holderColor || FREE_COL, own: !!c.holderColor });
  }
  for (const f of view.firms) out.push({ x: f.x, y: f.y, s: .94, col: f.color || '#2f6fd6', own: true, hq: true });
  return out;
}
// weicher Hof um das Grundstück: innen voll, nach außen ausblendend (eine Textur für alle Farben)
let revHaloTex = null;
function revHaloTexture() {
  if (revHaloTex) return revHaloTex;
  const n = 64, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), img = x.createImageData(n, n), core = REV_CORE / 2, r = .12;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    // Abstand vom abgerundeten Quadrat des Grundstücks (in Anteilen der Hof-Breite)
    const u = Math.abs((i + .5) / n - .5), v = Math.abs((j + .5) / n - .5);
    const qx = Math.max(u - (core - r), 0), qy = Math.max(v - (core - r), 0), d = Math.max(0, Math.hypot(qx, qy) - r);
    const t = Math.min(1, d / (.5 - core)), a = 1 - t * t * (3 - 2 * t);
    const o = (j * n + i) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; img.data[o + 3] = Math.round(a * 255);
  }
  x.putImageData(img, 0, 0); revHaloTex = new THREE.CanvasTexture(c); return revHaloTex;
}
const REV_CORE = .55; // Anteil des Grundstücks an der Hof-Breite: Hof ist knapp doppelt so breit wie das Grundstück
function buildRevier() {
  dispose(revGroup); revGroup = null; revMats = [];
  if (!view || (!revOn && revFade <= 0)) return;
  revGroup = new THREE.Group();
  // Eine Instanz-Gruppe je Farbe und Größe: wenige Zeichenaufrufe, auch auf dem Handy
  const groups = new Map();
  for (const t of revierTiles()) { const k = t.col + '|' + t.s + '|' + (t.hq ? 1 : 0); if (!groups.has(k)) groups.set(k, { col: t.col, s: t.s, hq: t.hq, ts: [] }); groups.get(k).ts.push(t); }
  const mats = new Map(), geos = new Map();
  const geo = (s, ring) => { const k = s + ':' + ring; if (!geos.has(k)) geos.set(k, plateGeo(s, ring)); return geos.get(k); };
  const halo = new THREE.PlaneGeometry(1, 1); halo.rotateX(-Math.PI / 2); geos.set('halo', halo);
  const matsFor = (col) => {
    if (mats.has(col)) return mats.get(col);
    const free = col === FREE_COL;
    const glow = new THREE.MeshBasicMaterial({ color: col, alphaMap: revHaloTexture(), transparent: true, opacity: 0, depthWrite: false });
    const fill = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, depthWrite: false });
    const edge = new THREE.MeshBasicMaterial({ color: shade(col, .78), transparent: true, opacity: 0, depthWrite: false });
    glow.userData.max = free ? .22 : .6; fill.userData.max = free ? .32 : .7; edge.userData.max = free ? .5 : .95; revMats.push(glow, fill, edge);
    const m = { glow, fill, edge }; mats.set(col, m); return m;
  };
  const M = new THREE.Matrix4(), inst = (g, m, ts, y, sc, order) => {
    const im = new THREE.InstancedMesh(g, m, ts.length);
    ts.forEach((t, i) => { M.makeScale(sc, 1, sc).setPosition(t.x, y, t.y); im.setMatrixAt(i, M); });
    im.renderOrder = order; im.frustumCulled = false; revGroup.add(im);
  };
  for (const { col, s, hq, ts } of groups.values()) {
    const m = matsFor(col);
    inst(halo, m.glow, ts, .04, s / REV_CORE, 2);
    inst(geo(s, 0), m.fill, ts, .045, 1, 3);
    inst(geo(s, hq ? .11 : .06), m.edge, ts, .05, 1, 3);
  }
  scene.add(revGroup); setRevOpacity(); overlayDirty = true;
  renderLegend();
}
function setRevOpacity() {
  const k = revFade * revFade * (3 - 2 * revFade);
  for (const m of revMats) m.opacity = m.userData.max * k;
  if (comp) comp.material.uniforms.uGrey.value = .8 * k;
}
function stepRevier(dt) {
  const goal = revOn ? 1 : 0; if (revFade === goal) return;
  revFade = goal > revFade ? Math.min(1, revFade + dt * 3.5) : Math.max(0, revFade - dt * 3.5);
  if (!revGroup && revFade > 0) buildRevier();
  setRevOpacity(); dirty = true; overlayDirty = true;
  if (revFade === 0) { dispose(revGroup); revGroup = null; revMats = []; }
}
function setRevier(on) {
  revOn = !!on; try { localStorage.setItem('bc.revier', revOn ? '1' : '0'); } catch (e) { /* egal */ }
  if (revBox) revBox.setAttribute('aria-pressed', revOn ? 'true' : 'false');
  if (revLegend) revLegend.classList.toggle('on', revOn);
  if (revOn) buildRevier();
}
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }
function renderLegend() {
  if (!revLegend || !view) return;
  const n = new Map(); let free = 0;
  for (const c of view.customers) if (c.holderColor) { const k = c.holder ?? c.holderColor; n.set(k, (n.get(k) || 0) + 1); } else if (districts.find((d) => d.id === c.district)?.unlocked !== false) free++;
  const firms = []; const seen = new Set();
  for (const f of view.firms) if (!f.branch && !f.dev && !seen.has(f.id)) { seen.add(f.id); firms.push({ name: f.name, col: f.color || '#2f6fd6', mine: f.mine, n: n.get(f.id) ?? n.get(f.color) ?? 0 }); }
  firms.sort((a, b) => b.mine - a.mine || b.n - a.n);
  const total = view.customers.length || 1, row = (col, name, k, mine) => `<li${mine ? ' class="me"' : ''}><i style="background:${esc(col)}"></i><span>${esc(name)}</span><b>${k}</b><u style="--w:${Math.round(k / total * 100)}%;--c:${esc(col)}"></u></li>`;
  revLegend.innerHTML = '<h4>🗺️ Reviere</h4><ul>' + firms.slice(0, 8).map((f) => row(f.col, f.name, f.n, f.mine)).join('')
    + (firms.length > 8 ? `<li class="more">+ ${firms.length - 8} weitere</li>` : '') + row(FREE_COL, 'Noch frei', free, false) + '</ul>';
}

/* ---------- Firmenwagen: fahren vom Firmensitz über die Straßen zum Kunden, parken dort, fahren zurück ---------- */
const shuttles = new Map(); let firstSync = true;
const logoTex = new Map();
function paintLogo(x, f) {
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 64, 64);
  if (f && window.BCLogos) window.BCLogos.draw(x, f.logo, f.color, 32, 32, 50); else { x.fillStyle = f ? f.color : '#2f6fd6'; x.beginPath(); x.arc(32, 32, 22, 0, 6.3); x.fill(); }
}
function logoTexture(f) {
  const key = f ? f.id + JSON.stringify(f.logo || {}) + f.color : 'x';
  if (logoTex.has(key)) return logoTex.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  paintLogo(x, f);
  if (logoTex.size > 400) { for (const t of logoTex.values()) t.dispose(); logoTex.clear(); sigDyn = ''; } // Gebäude-Schilder danach neu bauen
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData = { f, x, paint: paintLogo }; logoTex.set(key, t); return t;
}
// Fassadenschild: breite eigene Logos im Breitformat (nur das Bild auf Weiß), sonst wie der Aufkleber auf dem Firmenwagen
function signTexture(f, ar) {
  if (!ar) return logoTexture(f);
  const key = 'S' + f.id + JSON.stringify(f.logo);
  if (logoTex.has(key)) return logoTex.get(key);
  const c = document.createElement('canvas'); c.width = 256; c.height = Math.round(256 / ar); const x = c.getContext('2d');
  const paint = (cx, F) => {
    cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, c.width, c.height);
    const la = Math.min(window.BCLogos.wide(F.logo) || 1, 3.2), hh = Math.min(c.height * .86, c.width * .9 / la); // mittig, mit etwas Rand
    window.BCLogos.drawWide(cx, F.logo, (c.width - hh * la) / 2, c.height / 2, hh);
  };
  paint(x, f);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData = { f, x, paint }; logoTex.set(key, t); return t;
}
// Eigene Logos kommen erst nach dem Laden des Bildes: dann Wagen-Aufkleber und Beschriftungen neu zeichnen
window.BCLogos?.onImage?.((hash) => {
  for (const t of logoTex.values()) if (t.userData?.f?.logo?.img === hash) { t.userData.paint(t.userData.x, t.userData.f); t.needsUpdate = true; }
  overlayDirty = true; dirty = true;
});
function makeVan(col, f) {
  const M = new Mesher(), F = frame(M, 0, 0);
  F.box(0, .03, 0, .13, .12, .25, col, shade(col, 1.1)); F.box(0, .07, .1, .132, .05, .06, P.glass);
  for (const dz of [-.08, .07]) for (const dx of [-.06, .06]) F.box(dx, 0, dz, .014, .045, .045, '#222');
  F.box(0, .001, 0, .17, .002, .3, '#3a3f47');
  GLOW = 1 / 255; for (const dx of [-.04, .04]) F.box(dx, .06, .126, .026, .016, .006, '#f4f1e0'); GLOW = 0;
  const g = new THREE.Group(), body = M.mesh(mat); body.castShadow = false; g.add(body);
  const lg = new THREE.PlaneGeometry(.11, .11); lg.rotateX(-Math.PI / 2);
  const logo = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ map: logoTexture(f) })); logo.position.set(0, .152, -.02); g.add(logo);
  const bl = brakeLights(.127, .06, .045); g.add(bl); g.userData.brake = bl;
  scene.add(g); return g;
}
function roadNear(x, y) {
  x = Math.round(x); y = Math.round(y);
  if (y < 0 && AP?.route) return [AP.rx, 0];
  let best = null, bd = 1e9;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (isRoad(x + dx, y + dy)) { const d = Math.abs(dx) + Math.abs(dy) + (dy > 0 || dx > 0 ? -.1 : 0); if (d < bd) { bd = d; best = [x + dx, y + dy]; } }
  return best;
}
// Über welche Landstraße liegt diese Straßenkachel? null = in der Stadt
const laneTiles = new Map(VILLAGES.filter((v) => v.lane).flatMap((v) => v.tiles.map((t) => [t + '', LINKS.find((l) => l.id === v.id)])));
const linkOf = (p) => (inPort(p[0], p[1]) ? LINKS[0] : laneTiles.get(p + '') || null);
const farAt = ([x, y]) => VILLAGES.find((v) => v.far && Math.hypot(v.x - x, v.y - y) < 7);
const landWays = new Map(), inVillage = ([x, y]) => VILLAGES.some((v) => Math.hypot(v.x - x, v.y - y) < 8);
function roadPath(a, b) {
  // Zum Raumhafen: bis Kuhglockental, dann über die Zufahrt durchs Tor
  if (spaceOut(...a) === 0) return spaceOut(...b) === 0 ? [a, b] : roadPath(b, a).reverse();
  if (spaceOut(...b) === 0) return [...roadPath(a, JOINT), ...DRIVE.filter((_, i) => i % 6 === 0), [-48.74, 11.5]];
  // Vom Stützpunkt in ein Dorf: auf der Landstraße bleiben
  if (inVillage(a) && inVillage(b)) { const k = a + '|' + b; if (!landWays.has(k)) landWays.set(k, landWay(a, b)); if (landWays.get(k)) return landWays.get(k).map((p) => [...p]); }
  // In ein Dorf am Straßennetz im Umland: zum passenden Stadtrand und von dort immer der Landstraße nach
  if (farAt(a)) return farAt(b) ? [a, b] : roadPath(b, a).reverse();
  if (farAt(b)) {
    const { gate, line } = farAt(b), k = line.reduce((m, p, i) => (Math.hypot(p[0] - b[0], p[1] - b[1]) < Math.hypot(line[m][0] - b[0], line[m][1] - b[1]) ? i : m), 0), out = roadPath(a, gate).slice(0, -1), at = new Map(out.map((p, i) => [p + '', i]));
    const j = line.slice(0, k).findLastIndex((p) => at.has(p + '')); // aus Salzhafen kommend unterwegs abbiegen, nicht erst in die Stadt
    return [...(j < 0 ? out : out.slice(0, at.get(line[j] + ''))), ...line.slice(Math.max(0, j), k + 1), b];
  }
  const s = roadNear(a[0], a[1]), t = roadNear(b[0], b[1]);
  if (!s && t && country(a[0], a[1]) < 3) return roadPath(b, a).reverse(); // Rückweg
  // Ziel in einem Dorf direkt an der Landstraße: dort anhalten, wo es am nächsten ist
  if (s && !t && country(b[0], b[1]) < 3) {
    const near = (p) => Math.hypot(p[0] - b[0], p[1] - b[1]), k = COUNTRY.reduce((m, p, i) => (near(p) < near(COUNTRY[m]) ? i : m), 0), south = inPort(s[0], s[1]);
    return [...roadPath(a, GATES[south ? 1 : 0]).slice(0, -1), ...(south ? COUNTRY.slice(k).reverse() : COUNTRY.slice(0, k + 1)), b];
  }
  if (!s || !t) return [a, b];
  // In die andere Stadt oder in ein Dorf: bis zum Stadtrand, über die Landstraße und von dort weiter
  const ps = linkOf(s), pt = linkOf(t);
  if (ps !== pt) return ps ? [...roadPath(a, ps.b).slice(0, -1), ...[...ps.way].reverse(), ...roadPath(ps.a, b).slice(1)] : [...roadPath(a, pt.a).slice(0, -1), ...pt.way, ...roadPath(pt.b, b).slice(1)];
  // Zum Flughafen: über die Zufahrt bis auf den Parkplatz
  if (b[1] < 0 && AP?.route) { const r = roadPath(a, [AP.rx, 0]); return [...r.slice(0, -1), [AP.rx, 0], ...AP.route]; }
  const key = (p) => p[0] + ',' + p[1], prev = new Map([[key(s), null]]), q = [s];
  for (let i = 0; i < q.length && i < 6000; i++) {
    const p = q[i]; if (p[0] === t[0] && p[1] === t[1]) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = [p[0] + dx, p[1] + dy], k = key(n); if (!prev.has(k) && isRoad(n[0], n[1])) { prev.set(k, p); q.push(n); } }
  }
  if (!prev.has(key(t))) return [a, s, t, b];
  const pts = []; for (let p = t; p; p = prev.get(key(p))) pts.unshift(p);
  return [a, ...pts, b];
}
function routeOf(from, to, slot) {
  const pts = roadPath(from, to), n = pts.length;
  // vom Hof auf die Straße, am Ende halb vor die Tür des Kunden (mehrere Wagen versetzt)
  pts[0] = [from[0] + (pts[1][0] - from[0]) * .35, from[1] + (pts[1][1] - from[1]) * .35];
  const last = pts[n - 2], side = ((slot || 0) % 3 - 1) * .2, ax = Math.abs(to[0] - last[0]) >= Math.abs(to[1] - last[1]);
  const park = [last[0] + (to[0] - last[0]) * .42, last[1] + (to[1] - last[1]) * .42];
  pts[n - 1] = ax ? [park[0], park[1] + side] : [park[0] + side, park[1]];
  // doppelte Punkte (Hof liegt direkt an der Straße) würden Stücke der Länge 0 ergeben
  const out = [pts[0]]; for (let i = 1; i < pts.length; i++) if (Math.hypot(pts[i][0] - out[out.length - 1][0], pts[i][1] - out[out.length - 1][1]) > .01) out.push(pts[i]);
  if (out.length < 2) out.push([out[0][0] + .01, out[0][1]]);
  let len = 0; for (let i = 0; i < out.length - 1; i++) len += segLen(out, i);
  return { pts: out, len };
}
// Stück und Stelle zu einer Strecke ab Start
function seekTo(v, dist) {
  v.i = 0; v.d = 0;
  while (v.i < v.pts.length - 2 && dist > segLen(v.pts, v.i)) { dist -= segLen(v.pts, v.i); v.i++; }
  v.d = Math.min(dist, segLen(v.pts, v.i)); v.done = false;
}
function newVan(R, col, f, extra) {
  const sh = newVehicle(makeVan(col, f), R.pts, 1.7, { len: R.len, grow: 0, ...extra });
  if (sh.state === 'park') seekTo(sh, R.len); pose(sh); return sh;
}
function dropVan(k, sh) { releaseAll(sh); dispose(sh.mesh); shuttles.delete(k); }
// Rückfahrt: dieselbe Strecke rückwärts, ab der Stelle, an der der Wagen gerade ist
function turnBack(sh) {
  releaseAll(sh);
  const n = sh.pts.length, i = Math.min(sh.i, n - 2), L = segLen(sh.pts, i);
  sh.pts = sh.pts.slice().reverse(); sh.merged = false; sh.i = n - 2 - i; sh.d = Math.max(0, L - sh.d); sh.done = false; sh.v = 0; sh.state = 'back';
}
function syncShuttles(list) {
  const keep = new Set(), perCust = new Map(), firmBy = new Map(view.firms.filter((f) => !f.branch && !f.dev).map((f) => [f.id, f]));
  for (const t of list || []) {
    if (!t || !t.from || !t.to) continue;
    const k = t.firmId + '|' + t.from.join(',') + '|' + t.to.join(',') + '|' + t.kind; keep.add(k);
    const ck = t.to.join(','), slot = perCust.get(ck) || 0; perCust.set(ck, slot + 1);
    const old = shuttles.get(k); if (old && old.state !== 'back') continue;
    if (old) dropVan(k, old);
    const f = firmBy.get(t.firmId);
    shuttles.set(k, newVan(routeOf(t.from, t.to, slot), t.color || (f && f.color) || '#2f6fd6', f, { state: firstSync ? 'park' : 'out', mine: t.mine, grow: firstSync ? 1 : 0 }));
  }
  // Symbole von Fahrten, deren Wagen schon unterwegs ist oder steht
  for (const [pk, pop] of pendingPops) {
    const sh = [...shuttles.entries()].find(([k, x]) => k.startsWith(pk + '|') && x.state !== 'back');
    if (sh && sh[1].state === 'out') sh[1].pop = pop; else pops.push({ ...pop, t0: performance.now() });
  }
  pendingPops.clear();
  for (const [k, sh] of shuttles) if (!sh.once && !keep.has(k) && sh.state !== 'back') turnBack(sh);
  if (list) firstSync = false;
}
function stepShuttles(dt) {
  const all = [...cars], move = [...cars];
  for (const sh of shuttles.values()) {
    if (sh.state === 'park') continue;
    if (sh.state === 'out' && sh.hold > 0) { sh.hold -= dt; all.push(sh); continue; }
    if (sh.state === 'back' && sh.pause > 0) { sh.pause -= dt; continue; }
    all.push(sh); move.push(sh);
  }
  stepTraffic(dt, all, move);
  for (const [k, sh] of shuttles) {
    if (sh.state === 'gone') { sh.grow -= dt * 2.5; pose(sh); if (sh.grow <= 0) dropVan(k, sh); continue; }
    if (sh.grow < 1 && sh.state !== 'park') { sh.grow = Math.min(1, sh.grow + dt * 2.5); pose(sh); }
    if (!sh.done || sh.state === 'park') continue;
    if (sh.state === 'back') { releaseAll(sh); sh.state = 'gone'; continue; }
    // begleiteter Wagen ist angekommen: weg damit und den geparkten Wagen der Fahrt wieder zeigen
    if (sh.stay) { dropVan(k, sh); if (sh.parked) { sh.parked.hidden = false; sh.parked.mesh.visible = true; } if (follow && follow.key === k) endFollow(); continue; }
    if (sh.pop) { pops.push({ ...sh.pop, t0: performance.now() }); sh.pop = null; }
    releaseAll(sh);
    if (sh.once) { turnBack(sh); sh.pause = 1.5; } else { sh.state = 'park'; sh.v = 0; }
  }
  stepSignals(false);
}

/* ---------- Ereignisse: kurze Fahrten und aufsteigende Symbole ---------- */
const seenEv = new Set(); let firstEv = true; const pops = [], pendingPops = new Map();
const sfx = (n) => { if (window.BCSound && n) window.BCSound.play(n); };
function addEvents(list, now) {
  for (const e of list || []) {
    if (!e || e.id == null || seenEv.has(e.id)) continue; seenEv.add(e.id);
    if (firstEv) continue;
    if (e.type === 'trip' && e.from && e.to) {
      const f = view.firms.find((x) => x.id === e.firm && !x.branch && !x.dev), R = routeOf(e.from, e.to, 0);
      // das Symbol erscheint, sobald der Wagen ankommt (er wartet unterwegs auch mal an Ampeln)
      const pop = e.icon ? { x: e.to[0], y: e.to[1], icon: e.icon, text: e.text || '', color: e.color, mine: e.mine } : null;
      // Fährt für diese Fahrt ohnehin ein Wagen los (Projekt beim Kunden), keinen zweiten schicken: das Symbol hängt dann an ihm
      const same = (t) => t && t.firmId === e.firm && t.from && t.to && t.from.join(',') === e.from.join(',') && t.to.join(',') === e.to.join(',');
      if (view.activity && (view.activity.trips || []).some(same)) { if (pop) pendingPops.set(e.firm + '|' + e.from.join(',') + '|' + e.to.join(','), pop); continue; }
      shuttles.set('ev' + e.id, newVan(R, e.color || (f && f.color) || '#2f6fd6', f, { state: 'out', once: true, pop }));
    } else if (e.type === 'pop') pops.push({ x: e.x, y: e.y, icon: e.icon, text: e.text || '', color: e.color, t0: now, mine: e.mine, to: Array.isArray(e.to) ? e.to : null });
  }
  firstEv = false;
  if (seenEv.size > 4000) { const a = [...seenEv].slice(-2000); seenEv.clear(); a.forEach((x) => seenEv.add(x)); }
}

/* ---------- Szene, Licht, Kamera ---------- */
let renderer = null, scene = null, sceneS = null, planet = null, hemi = null, sun = null, cam = null, ov = null, octx = null, tip = null;
// Zwei Ebenen: Stillstehendes (Boden, Gebäude, Schatten) wird nur neu gezeichnet, wenn sich Kamera oder Karte ändern,
// und als fertiges Bild samt Tiefe wiederverwendet. Pro Bild kommen nur Autos, Leute, Firmenwagen, Wolken und Ringe dazu.
let rt = null, comp = null, compScene = null, compCam = null, dirty = true, overlayDirty = true, sizeKey = '';
const DIR = new THREE.Vector3(1, 1.02, 1).normalize();
// yaw/pitch: Blickrichtung (Standard ist die feste Schrägansicht des Spiels, nur der Infoscreen ändert sie)
const YAW0 = Math.atan2(DIR.x, DIR.z), PITCH0 = Math.atan2(DIR.y, Math.hypot(DIR.x, DIR.z));
const state = { tx: 32, tz: 32, zoom: 1, yaw: YAW0, pitch: PITCH0, turn: 0 }; // turn: zusätzliche Drehung auf dem Planeten
const stats = { tris: 0, dynTris: 0 }, still = { tris: 0, calls: 0 };
let fitZoom = 1;

// Infoscreen: Die Karte ist dort weit herausgezoomt und ständig in Bewegung. Feine Linien (Feldreihen, Bordsteine, Zäune,
// Fensterreihen) sind dann schmaler als ein Bildpunkt und flimmern beim Schwenken. Darum zeichnet der Infoscreen feiner, als der
// Bildschirm zeigt (bis doppelt, höchstens etwa 8 Mio. Bildpunkte), und der Browser rechnet es sauber herunter.
// Wird es dabei zu langsam, geht er von selbst stufenweise zurück. Spiel und Handy bleiben wie bisher.
let tvSS = 2, tvSlow = 0, tvSince = 0;
function pixelRatio() {
  const dpr = window.devicePixelRatio || 1;
  if (LOW) return Math.min(1, dpr);
  // In der Stadt sieht 1,5 kaum anders aus als volle Dichte und kostet viel weniger. Von weiter weg zählt jeder Bildpunkt,
  // dort ist auch wenig zu zeichnen. Auf dem Handy erst weit draußen.
  const touch = matchMedia('(pointer: coarse)').matches;
  if (!TV) return Math.min((!touch && state.zoom < 1.6 && outside(20)) || state.zoom < fitZoom * (touch ? .8 : 1.05) * (renderer.getPixelRatio() > 1.5 ? 1.15 : 1) ? 2 : 1.5, dpr);
  const px = Math.max(1, (cv.clientWidth || 1) * (cv.clientHeight || 1));
  return Math.max(Math.min(1, dpr), Math.floor(Math.min(tvSS, Math.sqrt(8.3e6 / px)) * 4) / 4);
}
// Einmal pro Sekunde: Schafft der Infoscreen die gewünschte Bildrate mehrere Sekunden lang nicht, eine Stufe gröber zeichnen
function tvPace(now, fps, gap) {
  if (!TV || LOW || tvSS <= 1 || now - tvSince < 15000) { tvSlow = 0; return; }
  const want = 1000 / (gap + 2);
  tvSlow = fps < want * .75 ? tvSlow + 1 : 0;
  if (tvSlow >= 4) { tvSlow = 0; tvSince = now; tvSS = Math.max(1, tvSS - .5); resize(); }
}
function applyQuality() {
  if (!renderer) return;
  renderer.setPixelRatio(pixelRatio());
  sun.shadow.mapSize.set(2048, 2048);
  // Niedrig: ganz ohne Schatten, das spart auf dem Handy und Notebook am meisten
  if (renderer.shadowMap.enabled === LOW) { renderer.shadowMap.enabled = !LOW; mat.needsUpdate = true; }
  if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  renderer.shadowMap.needsUpdate = true;
  document.documentElement.classList.toggle('bc-gfx-low', LOW);
  resize();
}
const FARS = VILLAGES.filter((v) => v.far).map((v) => [v.x, 0, v.y]);
let townBtn = null, sunHome = null; // Der Schatten gilt für die Gegend, die man gerade ansieht: Stadt, Hafen oder die Dörfer links und rechts
const atSpace = () => state.tx < -38 && state.tz < 40; // Space-Z im Blick
const sunSpot = () => (inSite(state.tx, state.tz) ? [SITE.x, 0, SITE.y] : FARS.find((p) => Math.hypot(p[0] - state.tx, p[2] - state.tz) < 16) || atSpace() ? [-46, 0, 14] : atHarbour() ? [PORT.x0 + PORT.w / 2, 0, PORT.y0 + PORT.h / 2] : [state.tx < -8 ? -14 : state.tx > W + 8 ? W + 14 : W / 2, 0, H / 2]);
function placeSun() {
  const c = sunHome = new THREE.Vector3(...sunSpot()), ext = Math.max(W, H) * .78;
  sun.position.set(c.x - 30, 60, c.z + 42); sun.target.position.copy(c);
  Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 200 });
  sun.shadow.camera.updateProjectionMatrix(); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02;
}
function resize() {
  if (TV) { const p = pixelRatio(); if (p !== renderer.getPixelRatio()) renderer.setPixelRatio(p); }
  const w = cv.clientWidth || 1, h = cv.clientHeight || 1, pr = Math.min(2, window.devicePixelRatio || 1), key = w + 'x' + h + '@' + renderer.getPixelRatio();
  // Größe nur bei echter Änderung setzen: sonst legt der Browser bei jedem Verschieben die Zeichenflächen neu an
  if (key !== sizeKey) {
    sizeKey = key; renderer.setSize(w, h, false); ov.width = w * pr; ov.height = h * pr; octx.setTransform(pr, 0, 0, pr, 0, 0);
    const b = renderer.getDrawingBufferSize(new THREE.Vector2()); rt.setSize(b.x, b.y); if (ao) { ao.raw.setSize(b.x, b.y); ao.blur.setSize(b.x, b.y); }
  }
  dirty = true; overlayDirty = true;
  const viewH = 70 / state.zoom, a = w / h;
  Object.assign(cam, { left: -viewH * a / 2, right: viewH * a / 2, top: viewH / 2, bottom: -viewH / 2 }); cam.updateProjectionMatrix();
  // „Alles“: die ganze Stadt passt ins Bild
  const span = Math.max(W, H);
  fitZoom = Math.min(70 * a / (span * 1.8), 70 / (span * 1.3));
}
// Vom Stadtblick zum Planeten: 0 = schräg auf die Stadt wie immer, 1 = ganze Kugel in der Bildmitte
const aspect = () => (cv.clientWidth || 1) / (cv.clientHeight || 1);
const globeZoom = () => 70 * Math.min(1, aspect()) / (BALL * 2.26);
const farK = () => smooth(Math.log(fitZoom * .72), Math.log(globeZoom() * 1.2), Math.log(state.zoom));
const UP = new THREE.Vector3(0, 1, 0), camN = new THREE.Vector3(), camT = new THREE.Vector3(), camQ = new THREE.Quaternion(), camU = new THREE.Vector3(), camS = new THREE.Quaternion();
let far = 0, lift = 0;
// Höhe des Geländes am Blickpunkt, gemittelt über ein paar Felder. Darauf zielt die Kamera, sonst läge beim Heranzoomen statt des Bergs der Fuß im Bild
function groundAt(x, z, wide) {
  const k = 1 - far, out = k > 0 ? smooth(4, 40, awayFrom()) : 0; if (!out) return 0;
  const h = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].reduce((s, [a, b]) => s + elevation(terrain(toPlanet(dirAt(x + a * wide, z + b * wide)))), 0) / 5;
  return Math.max(0, h) * k * out;
}
function place() {
  resize(); far = farK();
  const p = state.pitch + (1.24 - state.pitch) * far, x = state.tx - mid.value.x, z = state.tz - mid.value.y;
  // Auf dem Planeten darf man beliebig verdreht stehen, zur Stadt hin richtet sich der Blick wieder gerade aus
  const free = Math.max(smooth(0, .35, far), smooth(120, 260, Math.hypot(x, z)));
  state.turn = free < 1 ? Math.max(-Math.PI * free, Math.min(Math.PI * free, state.turn)) : wrapAngle(state.turn);
  camN.set(...dirAt(x, z)); camQ.setFromUnitVectors(UP, camN).multiply(camS.setFromAxisAngle(UP, state.turn)); // camN: oben am Blickpunkt
  DIR.set(Math.sin(state.yaw) * Math.cos(p), Math.sin(p), Math.cos(state.yaw) * Math.cos(p)).applyQuaternion(camQ);
  camU.copy(camN).addScaledVector(DIR, -camN.dot(DIR)).normalize();
  lift = groundAt(x, z, Math.min(6, 12 / state.zoom)); bend(state.tx, lift, state.tz, camT).addScaledVector(camU, -BALL * Math.cos(p) * far);
  cam.position.copy(camT).addScaledVector(DIR, 120); cam.up.copy(camN); cam.lookAt(camT);
  cam.near = 70 - BALL * (1 - Math.sin(p)); cam.far = 170 + BALL * Math.sin(p); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); setAxis(DIR);
  skyMix = smooth(0, .45, far);
  sun.shadow.intensity = 1 - smooth(0, .5, far); // aus der Ferne wären es nur noch dunkle Punkte
}
// Nächste Stelle der gebauten Karte: Stadt, Hafenstadt, Landstraße oder Dorf. m: so weit darf man daneben liegen
const boxed = (x, y, x0, y0, w, h, m) => [Math.max(x0 - m, Math.min(x0 + w + m, x)), Math.max(y0 - m, Math.min(y0 + h + m, y))];
const WAYS = [...COUNTRY, ...VILLAGES.filter((v) => v.lane).flatMap((v) => v.road)];
function nearPlace(x, y, m) {
  const c = WAYS.reduce((a, b) => (Math.hypot(b[0] - x, b[1] - y) < Math.hypot(a[0] - x, a[1] - y) ? b : a)), l = Math.hypot(x - c[0], y - c[1]), k = Math.min(1, (m + 4) / Math.max(l, 1e-6)), d = (p) => Math.hypot(p[0] - x, p[1] - y);
  return [boxed(x, y, 0, 0, W, H, m), boxed(x, y, PORT.x0, PORT.y0, PORT.w, PORT.h, m), [c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k]].reduce((a, b) => (d(b) < d(a) ? b : a));
}
const awayFrom = (m = 0) => { const p = nearPlace(state.tx, state.tz, m); return Math.hypot(p[0] - state.tx, p[1] - state.tz); }; // Abstand dorthin
const outside = (m = 4) => awayFrom(m) > .01;
const atHarbour = () => state.tz > (H + PORT.y0) / 2;
function clampZoom(z) { return Math.max(globeZoom(), Math.min(14, z)); }
function goTo(x, z, zoom) { cine = null; state.tx = x; state.tz = z; if (zoom) state.zoom = clampZoom(zoom); place(); }
// Bildschirm-Verschiebung in Welt-Verschiebung umrechnen (Panel-Versatz)
function panPx(dx, dy) {
  const u = (cam.top - cam.bottom) / (cv.clientHeight || 1);
  const right = new THREE.Vector3(Math.cos(state.yaw), 0, -Math.sin(state.yaw)), fwd = new THREE.Vector3(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
  const kk = 1 / Math.sin(state.pitch);
  state.tx += -dx * u * right.x + dy * u * kk * fwd.x; state.tz += -dx * u * right.z + dy * u * kk * fwd.z;
}
// Ort auf der Kugel unter einem Bildpunkt (Richtung vom Mittelpunkt aus) oder null, wenn dort Himmel ist
function under(sx, sy) {
  const p = new THREE.Vector3(sx / cv.clientWidth * 2 - 1, 1 - sy / cv.clientHeight * 2, -1).unproject(cam); p.x -= mid.value.x; p.y += BALL; p.z -= mid.value.y;
  const b = p.dot(DIR), q = b * b - p.lengthSq() + (BALL + lift) ** 2; if (q < 0) return null;
  return p.addScaledVector(DIR, Math.sqrt(q) - b).normalize();
}
// Kamera um den Planeten drehen (r: Drehung in der Welt), ohne feste Pole und ohne Grenze
const camV = new THREE.Vector3();
function orbit(r) {
  const q = r.clone().multiply(camQ); camV.copy(UP).applyQuaternion(q).normalize();
  const s = camS.setFromUnitVectors(UP, camV).invert().multiply(q), [x, z] = mapAt(camV.toArray());
  state.tx = mid.value.x + x; state.tz = mid.value.y + z; state.turn += wrapAngle(2 * Math.atan2(s.y, s.w) - state.turn);
  place();
}
// Planet um eine Strecke auf dem Bildschirm weiterdrehen, egal wo der Zeiger steht
function spin(dx, dy) {
  const l = Math.hypot(dx, dy); if (!l) return;
  const m = camV.setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar(dx / l).addScaledVector(new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1), -dy / l);
  orbit(new THREE.Quaternion().setFromAxisAngle(m.cross(DIR).normalize(), l * (cam.top - cam.bottom) / (cv.clientHeight || 1) / BALL));
}
// Dreht den Planeten so, dass der gegriffene Ort wieder unter dem Zeiger liegt
function pull(grab, sx, sy) {
  const r = new THREE.Quaternion(), one = new THREE.Quaternion();
  for (let i = 0; i < 4; i++) {
    const now = under(sx, sy); if (!now) return;
    const w = now.angleTo(grab); if (w < 1e-6) return;
    r.setFromUnitVectors(now, grab); if (w > .25) r.slerp(one, 1 - .25 / w);
    orbit(r);
  }
}
function zoomAt(sx, sy, f, tox = sx, toy = sy) {
  // Punkt unter dem Finger bleibt stehen
  const nz = clampZoom(state.zoom * f), grab = under(sx, sy); cine = null;
  state.zoom = nz; place();
  if (far < .5) { if (grab) pull(grab, tox, toy); } else { if (grab) pull(grab, sx, sy); spin(tox - sx, toy - sy); }
}
function fit() { if (!cv) return; resize(); goTo((W - 1) / 2, (H - 1) / 2 + 2, fitZoom); }
// Knopf „Alles“: erst die ganze Stadt, von dort aus der ganze Planet
function flyTo(o) {
  const to = { ...state, ...o };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { Object.assign(state, to); place(); return; }
  const path = zoomPath({ ...state }, to); markInput();
  cine = { path, t0: performance.now(), ms: Math.max(700, Math.min(1900, 500 + path.S * 330)), drift: null, v0: [0, 0, 0], k: 0, ramp: 0, off: [0, 0], a: { ...state }, b: to, to };
}
const spaceView = () => ({ tx: SPACE.x0 + SPACE.w / 2 + 1, tz: SPACE.y0 + SPACE.h / 2 - 1, zoom: Math.min(3.4, 3.4 * aspect()), turn: 0 });
const siteView = () => ({ tx: SITE.x, tz: SITE.y, zoom: Math.min(2.6, 2.6 * aspect()), turn: 0 });
const cityView = (harbour = false) => (harbour ? { tx: PORT.x0 + PORT.w / 2 - .5, tz: PORT.y0 + PORT.h / 2 + 1, zoom: fitZoom * 1.45, turn: 0 } : { tx: (W - 1) / 2, tz: (H - 1) / 2 + 2, zoom: fitZoom, turn: 0 });
function flyAll() {
  const c = cityView(atHarbour()), there = Math.hypot(state.tx - c.tx, state.tz - c.tz) < 1 && Math.abs(state.zoom / c.zoom - 1) < .02;
  flyTo(there ? { zoom: globeZoom() } : c);
}
const v3 = new THREE.Vector3();
function toScreen(x, y, z) {
  bend(x, y, z, v3); if (hidden(v3)) return [-9999, -9999, 2];
  v3.project(cam); return [(v3.x + 1) / 2 * cv.clientWidth, (1 - v3.y) / 2 * cv.clientHeight, v3.z];
}
const FAR = .3; // ab hier stehen statt der Firmen nur noch die Regionen auf der Karte
function pickAt(sx, sy) {
  if (far > FAR) {
    const near = [false, true].map((harbour) => { const v = cityView(harbour), y = harbour ? v.tz : v.tz - 2, [px, py] = toScreen(v.tx, 0, y); return { kind: 'city', harbour, x: v.tx, y, h: 0, name: harbour ? 'Zum Hafen' : 'Zur Stadt', d: Math.hypot(px - sx, py + (harbour ? 14 : -14) - sy) }; });
    { const v = spaceView(), [px, py] = toScreen(v.tx, 0, v.tz); if (spaceSign()) near.push({ kind: 'city', space: true, x: v.tx, y: v.tz, h: 0, name: 'Zu Space-Z', d: Math.hypot(px - sx, py - 14 - sy) }); }
    { const [px, py] = toScreen(SITE.x, 0, SITE.y); near.push({ kind: 'city', site: true, x: SITE.x, y: SITE.y, h: 0, name: `Zur Baustelle ${SITE.name}`, d: Math.hypot(px - sx, py - 14 - sy) }); } near.sort((a, b) => a.d - b.d);
    return near[0].d < Math.max(48, 40 * cv.clientHeight * state.zoom / 70) ? near[0] : null;
  }
  let best = null, bd = Infinity;
  const tilePx = cv.clientHeight / (70 / state.zoom); // Bildpunkte je Kachel
  for (const p of picks) {
    const [px, py] = toScreen(p.x, p.h, p.y), rad = Math.max(22, tilePx * (p.r > 1 ? 2.4 : p.big ? 1.4 : .55)), d = Math.hypot(px - sx, py - sy);
    if (d < rad && d / rad < bd) { bd = d / rad; best = p; }
  }
  return best;
}

/* ---------- Beschriftungen und Symbole (2D-Ebene über der Karte) ---------- */
const ICON = { trophy: ['🏆', '#f2a531'], badge: ['✦', '#8d4bd1'], bid: ['€', '#ff7a1a'], win: ['✓', '#2b9a43'], lose: ['✗', '#d64545'], project: ['⚙', '#2f6fd6'], done: ['✓', '#2b9a43'], money: ['€', '#2b9a43'],
  hire: ['+', '#2f6fd6'], won: ['€', '#2b9a43'], switch: ['⇄', '#8d4bd1'], alert: ['!', '#d64545'], levelup: ['★', '#f2c230'], quit: ['−', '#d64545'], sick: ['✚', '#d64545'], warn: ['!', '#f2a531'], build: ['▲', '#8d4bd1'], star: ['★', '#f2c230'], ticket: ['🎫', '#2f6fd6'], tip: ['💬', '#2b9a43'], grill: ['🍖', '#e8590c'], visit: ['☕', '#8a5a33'], sales: ['💼', '#8a5a33'], party: ['🎉', '#f2a531'], crane: ['🏗️', '#f2a531'], police: ['🚓', '#2f6fd6'] };
// Niederlassung: nur ein kleiner Stecker mit Firmenlogo, der Name klein daneben, damit der Hauptsitz klar wichtiger wirkt
function branchLabel(l, x, y, K, w, h, compact) { // compact: weit herausgezoomt nur das Logo
  if (x < -60 || x > w + 60 || y < -30 || y > h + 30) return;
  const R = 7 * K;
  octx.globalAlpha = l.building ? .55 : .9;
  octx.beginPath(); octx.moveTo(x - 3.5 * K, y + R - 1); octx.lineTo(x + 3.5 * K, y + R - 1); octx.lineTo(x, y + R + 4 * K); octx.closePath(); octx.fillStyle = l.color; octx.fill();
  octx.beginPath(); octx.arc(x, y, R, 0, 6.2832); octx.fillStyle = '#ffffff'; octx.fill(); octx.lineWidth = 1.5 * K; octx.strokeStyle = l.color; octx.stroke();
  if (window.BCLogos) window.BCLogos.draw(octx, l.logo, l.color, x, y, R * 1.5);
  if (!compact) {
    octx.textAlign = 'left'; octx.font = `700 ${9 * K}px Nunito, system-ui, sans-serif`; octx.lineWidth = 2.5 * K; octx.strokeStyle = 'rgba(255,255,255,.85)'; octx.fillStyle = '#33453a';
    octx.strokeText(l.name, x + R + 3 * K, y + .5); octx.fillText(l.name, x + R + 3 * K, y + .5); octx.textAlign = 'center';
  }
  octx.globalAlpha = 1;
}

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
// Namensschild mit Spitze, up = 1 über dem Punkt, -1 darunter
function bubble(name, x, y0, K, up, col) {
  if (x < -200) return;
  octx.font = `800 ${15 * K}px Nunito, system-ui, sans-serif`;
  const bw = octx.measureText(name).width + 26 * K, bh = 28 * K, y = y0 - 34 * K * up, e = y + bh / 2 * up;
  octx.fillStyle = 'rgba(255,255,255,.95)'; rr(octx, x - bw / 2, y - bh / 2, bw, bh, bh / 2); octx.fill(); octx.lineWidth = 2.5; octx.strokeStyle = col; octx.stroke();
  octx.beginPath(); octx.moveTo(x - 6 * K, e - up); octx.lineTo(x + 6 * K, e - up); octx.lineTo(x, e + 7 * K * up); octx.closePath(); octx.fillStyle = col; octx.fill();
  octx.fillStyle = '#1c2a21'; octx.fillText(name, x, y + .5);
}
// Aus der Ferne: Schilder der Städte und von Space-Z, wenn der Platz neben dem Schild von Funkelfurt reicht
const spaceSign = () => { const a = toScreen((W - 1) / 2, 0, (H - 1) / 2), b = toScreen(SPACE_SIGN.x, 0, SPACE_SIGN.y); return b[0] > -200 && Math.hypot(a[0] - b[0], a[1] - b[1]) > 105; };
function drawRegions(K) {
  if (far > FAR) { octx.globalAlpha = smooth(FAR, FAR + .04, far); const v = cityView(true); bubble(PORT.name, ...toScreen(v.tx, 0, v.tz).slice(0, 2), K, -1, '#2f6fd6'); if (spaceSign()) bubble(SPACE.name, ...toScreen(SPACE_SIGN.x, 0, SPACE_SIGN.y).slice(0, 2), K, 1, '#1b2f5c'); const s = toScreen(SITE.x, 0, SITE.y); if (s[0] > -200) bubble(`${SITE.name} (im Bau)`, s[0], s[1], K, 1, '#e0a21f'); octx.globalAlpha = 1; }
  for (const g of planet.regions) {
    if (far <= FAR) continue;
    octx.globalAlpha = smooth(FAR, FAR + .04, far);
    const [u, v] = mapAt(g.dir), [x, y0] = toScreen(mid.value.x + u, 0, mid.value.y + v); if (x < -200) continue;
    octx.font = `800 ${15 * K}px Nunito, system-ui, sans-serif`;
    bubble(g.name, x, y0, K, 1, ringCol || '#ff7a1a');
  }
  octx.globalAlpha = 1;
}
function drawOverlay(now) {
  const w = cv.clientWidth, h = cv.clientHeight; octx.clearRect(0, 0, w, h);
  octx.textAlign = 'center'; octx.textBaseline = 'middle';
  const tilePx = h / (70 / state.zoom), small = tilePx < 14, K = TV ? Math.max(1.2, h / 800) : 1; // Infoscreen: größere Schrift für den Abstand
  drawRegions(K); if (far > FAR) return;
  // Namen der Dörfer, klein und nur in mittlerer Entfernung
  if (tilePx > 7 && tilePx < 60 && far < .05) for (const v of towns.names()) {
    const [x, y] = toScreen(v.x, v.h, v.y); if (x < -60 || x > w + 60 || y < -20 || y > h + 20) continue;
    octx.font = `700 ${11 * K}px Nunito, system-ui, sans-serif`; octx.lineWidth = 3 * K; octx.strokeStyle = 'rgba(255,255,255,.8)'; octx.fillStyle = '#4d6655'; octx.strokeText(v.name, x, y); octx.fillText(v.name, x, y);
  }
  // gesperrte Stadtteile
  if (far < .05) for (const d of districts) if (d.unlocked === false) {
    const [x, y] = toScreen((d.x0 + d.x1) / 2, 1, (d.y0 + d.y1) / 2); if (x < -80 || x > w + 80 || y < -40 || y > h + 40) continue;
    octx.font = `800 ${Math.max(11, Math.min(18, tilePx * .5))}px Nunito, system-ui, sans-serif`; octx.lineWidth = 4; octx.strokeStyle = 'rgba(255,255,255,.85)'; octx.fillStyle = '#4d6655';
    const fs = Math.max(11, Math.min(18, tilePx * .5)), lk = window.BCIcons?.image('lock', '#4d6655'), tw = octx.measureText('noch gesperrt').width, tx = lk ? x + fs * .6 : x;
    octx.strokeText('noch gesperrt', tx, y); octx.fillText('noch gesperrt', tx, y);
    if (lk) octx.drawImage(lk, tx - tw / 2 - fs * 1.25, y - fs * .55, fs * 1.1, fs * 1.1); else overlayDirty = true;
  }
  // Revier-Ansicht: farbige Stecknadeln über den Kunden
  if (revFade > 0 && view) {
    octx.globalAlpha = revFade * revFade * (3 - 2 * revFade);
    const R = Math.max(4.5, Math.min(9, tilePx * .2)) * K;
    for (const c of view.customers) {
      const big = bigKind(c);
      const [x, y] = toScreen(c.x, big ? 1.3 : c.kind === 'airport' ? .9 : .62, c.y); if (x < -20 || x > w + 20 || y < -20 || y > h + 20) continue;
      if (!c.holderColor && districts.find((d) => d.id === c.district)?.unlocked === false) continue; // gesperrte Stadtteile: freie Kunden nicht markieren
      const r = (big ? R * 1.35 : R) * (c.holderColor ? 1 : .9);
      octx.beginPath(); octx.arc(x, y, r, 0, 6.2832);
      if (c.holderColor) { octx.fillStyle = c.holderColor; octx.fill(); octx.lineWidth = Math.max(1.5, r * .32); octx.strokeStyle = '#fff'; octx.stroke(); }
      else { octx.fillStyle = 'rgba(255,255,255,.9)'; octx.fill(); octx.lineWidth = Math.max(1.2, r * .28); octx.strokeStyle = FREE_COL; octx.stroke(); }
    }
    octx.globalAlpha = 1;
  }
  // Firmennamen mit Logo
  // Reihenfolge: Niederlassungen unten, Firmensitze darüber, eigene Firma ganz oben
  const rank = (l) => (l.branch ? 0 : 2) + (l.mine ? 1 : 0);
  const ls = labels.map((l) => [l, toScreen(l.x, l.h, l.y)]).sort((a, b) => rank(a[0]) - rank(b[0]));
  for (const [l, [x, y0]] of ls) {
    if (small && !l.mine && !TV) continue;
    if (l.branch) { branchLabel(l, x, y0 - 8 * K, K, w, h, small); continue; }
    const y = y0 - 18 * K; if (x < -100 || x > w + 100 || y < -30 || y > h + 30) continue;
    octx.font = `${l.mine ? 800 : 700} ${(l.mine ? 13 : 12) * K}px Nunito, system-ui, sans-serif`;
    // Wochentitel als eigene Symbole hinter dem Namen, tw ist die Breite von Name und Symbolen zusammen
    const icons = l.titles.filter((e) => window.BCIcons?.isIcon(e)), is = 14 * K, step = is + 2 * K;
    const nw = octx.measureText(l.name).width, tw = nw + (icons.length ? 3 * K + icons.length * step : 0), bh = 22 * K;
    // Breites eigenes Logo: ohne Rahmen links im Schild, das Schild wird entsprechend länger
    const wa = window.BCLogos?.wide?.(l.logo) || 0, lw = wa ? 14 * K * Math.min(wa, 3.2) : 0, bw = wa ? tw + lw + 22 * K : tw + 30 * K;
    octx.fillStyle = 'rgba(255,255,255,.93)'; rr(octx, x - bw / 2, y - bh / 2, bw, bh, bh / 2); octx.fill();
    octx.lineWidth = (l.mine ? 2.5 : 1.5) * (TV ? 1.6 : 1); octx.strokeStyle = l.color; octx.stroke();
    if (wa) window.BCLogos.drawWide(octx, l.logo, x - bw / 2 + 9 * K, y, 14 * K);
    else if (window.BCLogos) window.BCLogos.draw(octx, l.logo, l.color, x - bw / 2 + 12 * K, y, 15 * K);
    const tx = wa ? x - bw / 2 + 9 * K + lw + 5 * K : x + 8 * K - tw / 2;
    octx.fillStyle = '#1c2a21'; octx.fillText(l.name, tx + nw / 2, y + .5);
    icons.forEach((e, i) => { const im = window.BCIcons.image(e); if (im) octx.drawImage(im, tx + nw + 5 * K + i * step, y - is / 2, is, is); else overlayDirty = true; });
  }
  // Hinweise über eigenen Kunden
  for (const f of cflags) {
    const [x, y0] = toScreen(f.x, f.h, f.y), y = y0 - 14 * K; if (x < -30 || x > w + 30 || y < -30 || y > h + 30) continue;
    const ic = FLAG[f.flag] || FLAG.ticket, R = (small ? 8 : 10) * K;
    octx.beginPath(); octx.arc(x, y, R, 0, 6.2832); octx.fillStyle = '#ffffff'; octx.fill(); octx.lineWidth = 2; octx.strokeStyle = ic[1]; octx.stroke();
    const im = window.BCIcons?.image(ic[0], ic[1]); // einheitliche Symbole statt Emojis
    if (im) octx.drawImage(im, x - R * .62, y - R * .62, R * 1.24, R * 1.24); else overlayDirty = true;
  }
  // aufsteigende Symbole
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i], age = (now - p.t0) / 2600; if (age < 0) continue; if (age > 1) { pops.splice(i, 1); overlayDirty = true; continue; }
    // mit Ziel (Mundpropaganda): fliegt im Bogen von Haus zu Haus statt aufzusteigen
    const fly = p.to ? Math.min(1, age / .75) : 0, ease = fly * fly * (3 - 2 * fly);
    const [x, y0] = p.to ? toScreen(p.x + (p.to[0] - p.x) * ease, .6, p.y + (p.to[1] - p.y) * ease) : toScreen(p.x, .6, p.y);
    const y = p.to ? y0 - (24 + Math.sin(ease * Math.PI) * 60) * K : y0 - (20 + age * 46) * K, a = age < .15 ? age / .15 : 1 - Math.max(0, age - .6) / .4;
    const ic = ICON[p.icon] || [p.icon || '✦', p.color || '#2f6fd6'], R = (p.mine || TV ? 14 : 11) * K, emoji = /\p{Extended_Pictographic}/u.test(ic[0]);
    octx.globalAlpha = a; octx.beginPath(); octx.arc(x, y, R, 0, 6.2832); octx.fillStyle = emoji ? '#ffffff' : ic[1]; octx.fill(); octx.lineWidth = 2.5; octx.strokeStyle = emoji ? ic[1] : '#ffffff'; octx.stroke();
    const im = emoji && window.BCIcons?.image(ic[0], ic[1]);
    if (im) octx.drawImage(im, x - R * .65, y - R * .65, R * 1.3, R * 1.3);
    else if (!emoji || !window.BCIcons?.isIcon(ic[0])) { octx.fillStyle = '#ffffff'; octx.font = `800 ${R * 1.25}px Nunito, system-ui, sans-serif`; octx.fillText(ic[0], x, y + 1); }
    if (p.text && (p.mine || TV) && !small) { octx.font = `800 ${12 * K}px Nunito, system-ui, sans-serif`; octx.lineWidth = 3 * K; octx.strokeStyle = '#fff'; octx.fillStyle = p.color || '#1c2a21'; octx.strokeText(p.text, x, y + 24 * K); octx.fillText(p.text, x, y + 24 * K); }
    octx.globalAlpha = 1;
  }
  // Infoscreen: Namensschild über dem verfolgten Firmenwagen
  const fsh = follow && shuttles.get(follow.key);
  if (fsh && follow.label) {
    const p = fsh.mesh.position, [x, y0] = toScreen(p.x, .35, p.z), y = y0 - 26 * K;
    octx.font = `800 ${13 * K}px Nunito, system-ui, sans-serif`;
    const tw = octx.measureText(follow.label).width, bw = tw + 22 * K, bh = 24 * K;
    octx.fillStyle = 'rgba(255,255,255,.95)'; rr(octx, x - bw / 2, y - bh / 2, bw, bh, bh / 2); octx.fill();
    octx.lineWidth = 2.5; octx.strokeStyle = follow.color; octx.stroke();
    octx.beginPath(); octx.moveTo(x - 6 * K, y + bh / 2 - 1); octx.lineTo(x + 6 * K, y + bh / 2 - 1); octx.lineTo(x, y + bh / 2 + 7 * K); octx.closePath(); octx.fillStyle = follow.color; octx.fill();
    octx.fillStyle = '#1c2a21'; octx.fillText(follow.label, x, y + .5);
  }
  // Auswahlring pulsiert leicht
}

/* ---------- Steuerung ---------- */
function bind() {
  const ptrs = new Map(); let moved = 0, down = null, grab = null;
  const spot = (e) => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  for (const ev of ['pointerdown', 'pointermove', 'wheel', 'keydown']) window.addEventListener(ev, markInput, { passive: true });
  cv.style.touchAction = 'none';
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); cine = null; grab = ptrs.size === 1 ? under(...spot(e)) : null; if (ptrs.size === 1) { moved = 0; down = [e.clientX, e.clientY]; } });
  const end = (e) => { ptrs.delete(e.pointerId); grab = null; if (ptrs.size === 1) { const [[x, y]] = ptrs.values(), b = cv.getBoundingClientRect(); grab = under(x - b.left, y - b.top); } };
  cv.addEventListener('pointerup', (e) => {
    const tap = moved <= 6 && ptrs.size === 1; end(e);
    if (tap) { const b = cv.getBoundingClientRect(), p = pickAt(e.clientX - b.left, e.clientY - b.top); if (p) sfx(p.zoo ? 'roar' : 'click'); if (p?.kind === 'city') { flyTo(p.site ? siteView() : p.space ? spaceView() : cityView(p.harbour)); return; } if (p?.zoo) roarDino(); onPick(p ? { kind: p.kind, id: p.id } : null); }
  });
  cv.addEventListener('pointercancel', end);
  cv.addEventListener('pointerleave', () => { if (tip) tip.style.display = 'none'; });
  cv.addEventListener('pointermove', (e) => {
    const b = cv.getBoundingClientRect(), sx = e.clientX - b.left, sy = e.clientY - b.top;
    const p0 = ptrs.get(e.pointerId);
    if (!p0) { hover(sx, sy); return; }
    if (ptrs.size === 2) { const [a, c] = [...ptrs.values()], d0 = Math.hypot(a[0] - c[0], a[1] - c[1]); ptrs.set(e.pointerId, [e.clientX, e.clientY]); const [a2, c2] = [...ptrs.values()], d1 = Math.hypot(a2[0] - c2[0], a2[1] - c2[1]); if (d0 > 0) zoomAt((a[0] + c[0]) / 2 - b.left, (a[1] + c[1]) / 2 - b.top, d1 / d0, (a2[0] + c2[0]) / 2 - b.left, (a2[1] + c2[1]) / 2 - b.top); moved = 99; return; }
    const dx = e.clientX - p0[0], dy = e.clientY - p0[1]; ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (down) moved = Math.max(moved, Math.hypot(e.clientX - down[0], e.clientY - down[1]));
    if (moved > 6) { if (far < .5 && grab && under(sx, sy)) pull(grab, sx, sy); else { spin(dx, dy); grab = under(sx, sy); } if (tip) tip.style.display = 'none'; }
  });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); const b = cv.getBoundingClientRect(); zoomAt(e.clientX - b.left, e.clientY - b.top, Math.exp(-e.deltaY * .0015)); }, { passive: false });
  if (window.ResizeObserver) new ResizeObserver(() => place()).observe(cv); else window.addEventListener('resize', place);
}
function hover(sx, sy) {
  const p = pickAt(sx, sy); cv.style.cursor = p ? 'pointer' : 'grab';
  if (!p) { tip.style.display = 'none'; return; }
  const [x, y] = toScreen(p.x, p.h + .4, p.y);
  tip.textContent = p.name; tip.style.display = 'block'; tip.style.left = x + 'px'; tip.style.top = y - 34 + 'px';
}
function ui() {
  const parent = cv.parentElement; if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
  ov = document.createElement('canvas'); ov.className = 'bcmap3d-ov'; parent.appendChild(ov); octx = ov.getContext('2d');
  tip = document.createElement('div'); tip.className = 'bcmap3d-tip'; parent.appendChild(tip);
  const box = document.createElement('div'); box.className = 'bcmap-zoom';
  box.innerHTML = '<button type="button" data-z="in" aria-label="Hineinzoomen">+</button><button type="button" data-z="out" aria-label="Herauszoomen">−</button><button type="button" data-z="fit" aria-label="Ganze Stadt zeigen, noch einmal: ganzer Planet" title="Ganze Stadt, noch einmal: ganzer Planet">Alles</button><button type="button" data-z="town" aria-label="Zur anderen Stadt" title="Zwischen Funkelfurt und Salzhafen wechseln">⚓</button><button type="button" data-z="rev" aria-label="Revier-Ansicht: wer betreut welchen Kunden" title="Revier-Ansicht (V)" aria-pressed="false">🗺️</button>';
  // Zahnrad und Einstellungen liegen auch in der Leiste: nur Knöpfe mit data-z zoomen
  box.addEventListener('click', (e) => { const z = e.target.closest('button[data-z]'); if (!z) return; const w = cv.clientWidth / 2, h = cv.clientHeight / 2; const f = state.zoom < fitZoom * .95 ? 1.8 : 1.35; if (z.dataset.z === 'in') zoomAt(w, h, f); else if (z.dataset.z === 'out') zoomAt(w, h, 1 / f); else if (z.dataset.z === 'town') flyTo(cityView(!atHarbour())); else if (z.dataset.z === 'rev') { if (!(revOn && popWasOpen)) setRevier(!revOn); } else flyAll(); });
  // War das Einstellungsmenü offen, verdeckt es die Legende nur: dann den Klick aufs Revier nicht als Ausschalten werten
  let popWasOpen = false;
  box.addEventListener('pointerdown', () => { popWasOpen = !!box.querySelector('.bcsound-pop:not([hidden])'); }, true);
  box.addEventListener('keydown', () => { popWasOpen = false; }, true);
  const st = document.createElement('style');
  st.textContent = 'html.bc-gfx-low *{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}'
    + '.bcmap-zoom{position:absolute;right:12px;top:12px;display:flex;flex-direction:column;gap:6px;z-index:2}.bcmap-zoom>button{width:44px;height:44px;border-radius:12px;border:1px solid rgba(0,0,0,.12);background:#fff;color:#1c2a21;font:700 20px Nunito,system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,.12)}.bcmap-zoom button[data-z=fit]{font-size:12px}.bcmap-zoom>button:focus-visible{outline:3px solid #4dabf7;outline-offset:2px}'
    + '.bcmap-zoom button:is([data-z=rev],[data-z=town]){font-size:19px}.bcmap-zoom button[aria-pressed=true]{outline:3px solid var(--you,#ff7a1a);outline-offset:-3px}'
    + '.bcmap-rev{position:absolute;right:82px;bottom:22px;z-index:2;min-width:210px;max-width:260px;padding:12px 14px 10px;border-radius:16px;background:rgba(255,255,255,.88);backdrop-filter:blur(14px) saturate(1.4);-webkit-backdrop-filter:blur(14px) saturate(1.4);box-shadow:0 6px 24px rgba(0,0,0,.14);font:600 13px Nunito,system-ui,sans-serif;color:#1c2a21;opacity:0;transform:translateY(10px) scale(.97);transform-origin:bottom right;pointer-events:none;transition:opacity .3s ease,transform .3s ease}'
    + '.bcmap-rev:empty{display:none}.bcmap-rev.on{opacity:1;transform:none;pointer-events:auto}.bcmap-rev h4{margin:0 0 8px;font:800 14px Nunito,system-ui,sans-serif}.bcmap-rev ul{list-style:none;margin:0;padding:0;display:grid;gap:7px}'
    + '.bcmap-rev li{display:grid;grid-template-columns:14px 1fr auto;align-items:center;gap:8px;row-gap:3px}.bcmap-rev li i{width:14px;height:14px;border-radius:5px;box-shadow:inset 0 0 0 1.5px rgba(0,0,0,.15)}.bcmap-rev li span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bcmap-rev li b{font-weight:800;font-variant-numeric:tabular-nums}'
    + '.bcmap-rev li u{grid-column:2/4;height:4px;border-radius:3px;background:rgba(0,0,0,.07);position:relative;overflow:hidden;text-decoration:none}.bcmap-rev li u::after{content:"";position:absolute;inset:0 auto 0 0;width:var(--w);background:var(--c);border-radius:3px}.bcmap-rev li.me span{font-weight:800}.bcmap-rev li.more{display:block;color:#6b7a70;font-size:12px}'
    + '@media (prefers-color-scheme:dark){.bcmap-rev{background:rgba(30,36,40,.88);color:#eef2ef}.bcmap-rev li u{background:rgba(255,255,255,.1)}}'
    + '.bcmap3d-ov{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1}'
    + '.bcmap3d-tip{position:absolute;display:none;transform:translateX(-50%);pointer-events:none;background:rgba(255,255,255,.95);border-radius:10px;padding:4px 10px;font:700 13px Nunito,system-ui,sans-serif;color:#1c2a21;box-shadow:0 2px 8px rgba(0,0,0,.15);white-space:nowrap;z-index:2}';
  document.head.appendChild(st);
  // Himmel hinter dem Horizont
  cv.style.background = 'linear-gradient(180deg,#9fd3f2 0%,#cbe8f7 55%,#f7ead6 100%)';
  if (TV) { revOn = false; return; } // Infoscreen: keine Knöpfe, kein Ton
  parent.appendChild(box);
  townBtn = box.querySelector('[data-z=town]'); revBox = box.querySelector('[data-z=rev]'); revLegend = document.createElement('div'); revLegend.className = 'bcmap-rev'; parent.appendChild(revLegend);
  setRevier(revOn);
  const mountSound = () => window.BCSound && window.BCSound.mount(box);
  if (window.BCSound) mountSound();
  else { const sc = document.createElement('script'); sc.src = SRC.replace(/map3d\.js(\?.*)?$/, 'sound.js$1'); sc.onload = mountSound; document.head.appendChild(sc); }
}
const SRC = import.meta.url;

/* ---------- Tageszeit: Licht, Himmel, Laternen ----------
   Stützpunkte über den Tag, dazwischen wird weich übergeblendet. Die Sonne bleibt am selben Platz (Schatten und
   weggelassene Rückseiten passen dann weiter), nur Farbe und Helligkeit ändern sich. */
const NIGHT = { sun: '#9fb2ff', si: .45, sky: '#6f82c8', gnd: '#2c3358', hi: .78, bg: ['#0f1b3a', '#1e3160', '#3a4c80'] };
const DAYK = [
  [0, { ...NIGHT, L: .6 }],
  [4.5, { ...NIGHT, L: .25 }],
  [6, { sun: '#ffb98f', si: 1.2, sky: '#ffd9c2', gnd: '#8c7a6e', hi: 1.05, bg: ['#f0b49c', '#f8d4c2', '#f7ead6'], L: .12 }],
  [7.5, { sun: '#ffe2b4', si: 1.75, sky: '#fff0d4', gnd: '#b09a6c', hi: 1.25, bg: ['#9fd3f2', '#cbe8f7', '#f7ead6'], L: 0 }],
  [17, { sun: '#ffe2b4', si: 1.75, sky: '#fff0d4', gnd: '#b09a6c', hi: 1.25, bg: ['#9fd3f2', '#cbe8f7', '#f7ead6'], L: 0 }],
  [18.6, { sun: '#ff9f55', si: 1.6, sky: '#ffd0a4', gnd: '#9c7656', hi: 1.1, bg: ['#f4b088', '#f9d3b0', '#f7ead6'], L: .15 }],
  [19.8, { sun: '#b4a2ff', si: .8, sky: '#9494d2', gnd: '#423f64', hi: .92, bg: ['#36437e', '#6c69a6', '#d6988a'], L: .7 }],
  [21, { ...NIGHT, L: .8 }],
  [24, { ...NIGHT, L: .6 }],
];
let lampSpots = [], lampMat = null, lights2 = null, skyKey = '', skyAt = 0, skyMix = 0; // skyMix: wie stark Wolken und Lufthülle zu sehen sind
const cA = new THREE.Color(), cB = new THREE.Color();
const mixC = (a, b, k) => cA.set(a).lerp(cB.set(b), k).clone();
function skyAtHour(h) {
  let i = 0; while (i < DAYK.length - 2 && DAYK[i + 1][0] <= h) i++;
  const [h0, A] = DAYK[i], [h1, B] = DAYK[i + 1], k0 = Math.min(1, Math.max(0, (h - h0) / (h1 - h0))), k = k0 * k0 * (3 - 2 * k0);
  return { sun: mixC(A.sun, B.sun, k), si: A.si + (B.si - A.si) * k, sky: mixC(A.sky, B.sky, k), gnd: mixC(A.gnd, B.gnd, k), hi: A.hi + (B.hi - A.hi) * k,
    bg: A.bg.map((c, j) => '#' + mixC(c, B.bg[j], k).getHexString()), L: A.L + (B.L - A.L) * k };
}
// Licht zu einer Stunde samt Jahreszeit. Im Winter ist es kühler, sonst wirkt der Schnee sandig
function lightAt(h) {
  const S = skyAtHour(h), wk = SEASON === 'winter' ? SEASON_K : SEASON === 'bare' ? .35 : 0, dayK = Math.min(1, Math.max(0, (S.si - .5) / 1.25)) * wk;
  if (wk) { S.sun.lerp(cB.set('#f4f6ff'), .6 * dayK); S.sky.lerp(cB.set('#eef3ff'), .6 * dayK); S.gnd.lerp(cB.set('#9aa6b8'), .5 * dayK); S.hi += .15 * dayK; }
  return S;
}
function applySky(force) {
  if (!renderer) return;
  const h = hourNow(), S = lightAt(h), key = (Math.round(h * 20) / 20).toFixed(2) + SEASON + SEASON_K;
  if (!force && key === skyKey) return; skyKey = key;
  for (const [hm, sn] of [[hemi, sun], lights2]) { sn.color.copy(S.sun); sn.intensity = S.si; hm.color.copy(S.sky); hm.groundColor.copy(S.gnd); hm.intensity = S.hi; }
  // Anderswo auf dem Planeten ist es früher oder später am Tag: dort gilt das Licht dieser Stunde
  const lean = SEASON === 'summer' ? 8 : SEASON === 'winter' ? -8 : 0, up = SUNV[1] / Math.hypot(...SUNV);
  setLight(h, lean, SEASON + SEASON_K, (t) => { const D = lightAt(t); return [...['r', 'g', 'b'].map((c) => D.sun[c] * D.si * up + D.sky[c] * D.hi), D.L]; });
  SKYU.uLights.value = S.L; SKYU.uSnow.value = SEASON === 'winter' ? SEASON_K : 0;
  if (lampMat) lampMat.opacity = Math.min(1, S.L * 1.6) * .4;
  if (haloMesh) haloMesh.material.opacity = Math.min(1, S.L * 1.6) * .9;
  planet.light(S.bg[1], h, lean, clockFix?.day ?? Math.max(0, gameTime() / 24));
  if (cv) cv.style.background = `linear-gradient(180deg,${S.bg[0]} 0%,${S.bg[1]} 55%,${S.bg[2]} 100%)`;
  dirty = true;
}
// Lichtkegel der Laternen auf dem Boden: ein Netz für alle, nachts eingeblendet
function lampPools() {
  if (!lampMat) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,190,90,1)'); g.addColorStop(.45, 'rgba(255,170,70,.4)'); g.addColorStop(1, 'rgba(255,160,60,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    lampMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      polygonOffset: true, polygonOffsetUnits: -1500 }); // knapp über dem Boden, sonst bekommt der Lichtkreis Flecken
  }
  const geo = new THREE.PlaneGeometry(.7, .7); geo.rotateX(-Math.PI / 2);
  const m = new THREE.InstancedMesh(geo, lampMat, Math.max(1, lampSpots.length)), o = new THREE.Object3D();
  lampSpots.forEach((p, i) => { o.position.set(p[0], p[1] > .5 ? -9 : .034, p[2]); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.count = lampSpots.length; m.frustumCulled = false; m.renderOrder = 1;
  return m;
}

/* ---------- Weiche Schatten am Boden (Ambient Occlusion) ----------
   Aus dem Tiefenbild der stillen Ebene: Wo nah um einen Punkt herum etwas aufragt (Hauswand, Baum, Zaun),
   wird er etwas dunkler. Gerechnet wird nur, wenn die stille Ebene neu gezeichnet wird, nicht in jedem Bild. */
let ao = null, AO_ON = true, loading = false;
function initAO() {
  const opt = { type: THREE.HalfFloatType, depthBuffer: false };
  const quad = (frag, uniforms) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: frag })); m.frustumCulled = false; const sc = new THREE.Scene(); sc.add(m); return { sc, m }; };
  const raw = new THREE.WebGLRenderTarget(1, 1, opt), blur = new THREE.WebGLRenderTarget(1, 1, opt);
  const pass = quad(`
    uniform sampler2D tDepth; uniform vec2 uRes; uniform vec4 uFrust; uniform vec2 uNF; uniform float uRad; uniform float uStr; varying vec2 vUv;
    vec3 pos(vec2 uv) { float d = texture2D(tDepth, uv).r; return vec3(uFrust.x + uv.x * uFrust.y, uFrust.z + uv.y * uFrust.w, -(uNF.x + d * (uNF.y - uNF.x))); }
    void main() {
      float d = texture2D(tDepth, vUv).r; if (d >= 1.0) { gl_FragColor = vec4(1.0); return; }
      vec2 px = 1.0 / uRes; vec3 P = pos(vUv);
      vec3 r1 = pos(vUv + vec2(px.x, 0.0)) - P, l1 = P - pos(vUv - vec2(px.x, 0.0)), u1 = pos(vUv + vec2(0.0, px.y)) - P, d1 = P - pos(vUv - vec2(0.0, px.y));
      vec3 N = normalize(cross(abs(r1.z) < abs(l1.z) ? r1 : l1, abs(u1.z) < abs(d1.z) ? u1 : d1));
      float rp = uRad / (uFrust.w / uRes.y); // Radius in Bildpunkten
      float a0 = 6.2831 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), occ = 0.0;
      for (int i = 0; i < 16; i++) {
        float f = (float(i) + 0.5) / 16.0, a = a0 + float(i) * 2.39996;
        vec2 o = vec2(cos(a), sin(a)) * sqrt(f) * rp * px;
        vec3 v = pos(vUv + o) - P; float l = length(v);
        occ += max(0.0, dot(N, v) / (l + 1e-4) - 0.12) * (1.0 - smoothstep(uRad * 0.6, uRad * 1.6, l));
      }
      gl_FragColor = vec4(vec3(clamp(1.0 - uStr * occ / 16.0, 0.0, 1.0)), 1.0);
    }`, { tDepth: { value: rt.depthTexture }, uRes: { value: new THREE.Vector2() }, uFrust: { value: new THREE.Vector4() }, uNF: { value: new THREE.Vector2() }, uRad: { value: .3 }, uStr: { value: 2.6 } });
  // Weichzeichnen (4 × 4), damit kein Rauschen bleibt
  const bl = quad(`
    uniform sampler2D tAO; uniform vec2 uRes; varying vec2 vUv;
    void main() { float s = 0.0; for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) s += texture2D(tAO, vUv + (vec2(float(x), float(y)) + 0.5) / uRes).r; gl_FragColor = vec4(vec3(s / 16.0), 1.0); }`,
  { tAO: { value: raw.texture }, uRes: { value: new THREE.Vector2() } });
  ao = { raw, blur, pass, bl };
  comp.material.uniforms.tAO.value = blur.texture;
}
function renderAO() {
  const on = AO_ON && !LOW && !!ao && far < .5; comp.material.uniforms.uAO.value = on ? 1 : 0; if (!on) return;
  const U = ao.pass.m.material.uniforms, w = ao.raw.width, h = ao.raw.height;
  U.uRes.value.set(w, h); U.uFrust.value.set(cam.left, cam.right - cam.left, cam.bottom, cam.top - cam.bottom); U.uNF.value.set(cam.near, cam.far);
  ao.bl.m.material.uniforms.uRes.value.set(w, h);
  renderer.setRenderTarget(ao.raw); renderer.render(ao.pass.sc, compCam);
  renderer.setRenderTarget(ao.blur); renderer.render(ao.bl.sc, compCam);
}

/* ---------- Schleife ---------- */
let last = performance.now(), frames = 0, fpsT = last, slow = 0, fps = 0, cpu = 0, ringCol = '';
// Bildrate: beim Ziehen/Zoomen bis 60, sonst 30, nach einer Minute ohne Eingabe oder ohne Fokus 15 (niedrig: 30/20/10)
let lastInput = 0;
const markInput = () => { lastInput = performance.now(); };
/* ---------- Silvester-Feuerwerk ----------
   Zum Jahreswechsel (ab Jahr 2) ein paar Stunden Spielzeit rund um Mitternacht, Raketen über dem sichtbaren Teil der Karte.
   Nur Punkte mit additiver Mischung, eine Geometrie, keine Schatten. BCMap.fireworks(Sekunden) zum Ausprobieren. */
const FW_N = 1600, YEAR_H = 12 * 168;
const fw = { pts: null, p: [], nextAt: 0, until: 0 };
function fireworksOn(now) {
  if (now < fw.until) return true;
  if (TV && !clock) return false;
  const t = gameTime(), y = Math.round(t / YEAR_H);
  return y >= 1 && Math.abs(t - y * YEAR_H) < 3;
}
function fwInit() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(FW_N * 3), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(FW_N * 4), 4)); // mit Alpha zum Ausblenden
  // Runder, weicher Funke statt eckiger Punkte
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.PointsMaterial({ size: (LOW ? 8 : 11) * renderer.getPixelRatio(), sizeAttenuation: false, map: tex, vertexColors: true, transparent: true, depthWrite: false });
  fw.pts = new THREE.Points(g, m); fw.pts.frustumCulled = false; fw.pts.renderOrder = 10; scene.add(fw.pts);
}
const FW_COLS = ['#ff4d4d', '#ffd23f', '#4dd2ff', '#7cff6b', '#ff7ad9', '#ffffff', '#ffa53f'];
function stepFireworks(now, dt) {
  const on = fireworksOn(now);
  if (!on && !fw.p.length) { if (fw.pts) fw.pts.visible = false; return; }
  if (!fw.pts) fwInit();
  fw.pts.visible = true; fw.pts.material.size = (LOW ? 8 : 11) * renderer.getPixelRatio(); // Auflösung kann sich ändern (Infoscreen)
  if (on && now >= fw.nextAt && fw.p.length < FW_N - 120) {
    fw.nextAt = now + 200 + Math.random() * 500;
    const span = 70 / state.zoom * .3, x = state.tx + (Math.random() - .5) * span * 1.6, z = state.tz + (Math.random() - .5) * span;
    fw.p.push({ x, y: 0, z, vx: 0, vy: 5 + Math.random() * 1.2, vz: 0, life: .75 + Math.random() * .25, age: 0, rocket: true, col: new THREE.Color(FW_COLS[Math.floor(Math.random() * FW_COLS.length)]) });
  }
  const born = [];
  for (const q of fw.p) {
    q.age += dt;
    if (q.rocket && q.age >= q.life) {
      q.dead = true;
      const n = LOW ? 60 : 110, sp = 2.8 + Math.random() * 1.2;
      for (let i = 0; i < n; i++) {
        const u = Math.random() * 2 - 1, a = Math.random() * 6.2832, r = Math.sqrt(1 - u * u), v = sp * (.85 + Math.random() * .3);
        born.push({ x: q.x, y: q.y, z: q.z, vx: r * Math.cos(a) * v, vy: u * v, vz: r * Math.sin(a) * v, life: 1.4 + Math.random() * .6, age: 0, col: Math.random() < .2 ? new THREE.Color('#ffffff') : q.col });
      }
      continue;
    }
    if (q.age >= q.life) { q.dead = true; continue; }
    const drag = q.rocket ? 1 : Math.exp(-1.6 * dt);
    q.vx *= drag; q.vz *= drag; q.vy = q.vy * drag - (q.rocket ? 2 : 1.6) * dt;
    q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
  }
  fw.p = fw.p.filter((q) => !q.dead).concat(born).slice(0, FW_N);
  const P = fw.pts.geometry.attributes.position, C = fw.pts.geometry.attributes.color;
  fw.p.forEach((q, i) => {
    P.array[i * 3] = q.x; P.array[i * 3 + 1] = q.y; P.array[i * 3 + 2] = q.z;
    const k = q.rocket ? .9 : Math.pow(1 - q.age / q.life, 1.4) * (.75 + .25 * Math.sin(q.age * 40 + i));
    C.array[i * 4] = q.col.r; C.array[i * 4 + 1] = q.col.g; C.array[i * 4 + 2] = q.col.b; C.array[i * 4 + 3] = k;
  });
  fw.pts.geometry.setDrawRange(0, fw.p.length);
  P.needsUpdate = true; C.needsUpdate = true;
}
function frameGap(now) {
  if (fw.p.length) return 1000 / (LOW ? 30 : 45) - 2; // Feuerwerk braucht flüssige Bilder
  if (loading) return 1000 / (LOW ? 30 : 60) - 2; // Gelände entsteht noch: zügig fertig werden
  if (TV) return 1000 / ((cine && cine.k < 1) || follow ? (LOW ? 30 : 60) : (LOW ? 20 : 30)) - 2; // Infoscreen: Flüge flüssig, sonst 30 Bilder
  const active = now - lastInput < 1500 || cine, idle = now - lastInput > 60000 || !document.hasFocus();
  return 1000 / (active ? (LOW ? 30 : 60) : idle ? (LOW ? 10 : 15) : (LOW ? 20 : 30)) - 2;
}
// Leerlauf nutzen: Gelände und Wälder für die nächsten Zoomstufen und den Bildrand bauen, bevor man sie braucht
let foreKey = '', foreViews = null, foreAt = 0, warming = true;
function prepareFar(now) {
  const moving = now - lastInput < 200, ms = moving ? 1.5 : LOW ? 4 : 8;
  if (warming) { warming = planet.warm(renderer, cam, rt); if (warming && !moving) return; }
  const key = [Math.round(state.tx / 6), Math.round(state.tz / 6), Math.round(Math.log(state.zoom) * 4), Math.round(state.turn * 6), cam.right].join();
  if (key !== foreKey) { if (now - foreAt < 300) return; foreAt = now; foreKey = key; foreViews = foresee(); }
  if (foreViews && !planet.ahead(foreViews, ms)) foreViews = null;
}
function foresee() {
  const keep = { ...state }, d = [dirty, overlayDirty], shot = (grow) => { const c = cam.clone(); c.matrixWorldInverse.copy(cam.matrixWorldInverse); return { cam: c, axis: DIR.clone(), grow }; };
  const out = [shot(1.35)], end = globeZoom();
  for (let z = state.zoom / 1.35; z > end * 1.05; z /= 1.35) { state.zoom = z; place(); out.push(shot(1.1)); }
  state.zoom = end; place(); out.push(shot(1)); Object.assign(state, keep); place(); [dirty, overlayDirty] = d; return out;
}
function loop(now) {
  requestAnimationFrame(loop);
  if (document.hidden || !view) { fpsT = now; frames = 0; slow = 0; return; } // unsichtbar: Bildrate neu messen
  if (now - last < frameGap(now)) return;
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  if (now - skyAt > 400) { skyAt = now; applySky(); }
  SKYU.uTime.value = (now / 1000) % 1000;
  if (cine) stepCine(now, dt);
  stepMovers(dt); stepShuttles(dt); stepAnims(now); stepFireworks(now, dt); stepRevier(dt);
  if (follow) stepFollow(now, dt);
  if (sunHome && sunHome.distanceToSquared(new THREE.Vector3(...sunSpot())) > 1) { // andere Gegend im Blick
    placeSun(); renderer.shadowMap.needsUpdate = true; if (townBtn) townBtn.textContent = atHarbour() ? '🏙️' : '⚓';
  }
  if (hamlets.step(gameTime(), now)) dirty = true;
  travel.step(now / 1000, dt, cv.clientHeight * state.zoom / 70);
  space.step(Date.now() / 1000 + (window.__spaceT || 0), cv.clientHeight * state.zoom / 70, spaceOwner);
  site.step(now / 1000, cv.clientHeight * state.zoom / 70, inSite(state.tx, state.tz) || far > 0, animOn());
  umland.step(now / 1000, cv.clientHeight * state.zoom / 70, animOn());
  port.step(now / 1000, dt, SKYU.uLights.value, far < .9 && Math.hypot(state.tx - PORT.x0 - PORT.w / 2, state.tz - PORT.y0 - PORT.h / 2) < 40 + 70 / state.zoom * Math.max(1, aspect()));
  // Schärfe erst umstellen, wenn die Karte ruht: Dabei entstehen alle Zeichenflächen neu, das ruckelt mitten im Zoomen
  if (!TV && now - lastInput > 250 && !cine && pixelRatio() !== renderer.getPixelRatio()) { renderer.setPixelRatio(pixelRatio()); resize(); } // erst hier, sonst blitzt es kurz leer
  for (const r of rings) { const k = 1 + Math.sin(now / 260) * .05; r.scale.set(k, 1, k); }
  const t0 = performance.now();
  if (dirty || renderer.shadowMap.needsUpdate) { dirty = planet.update(cam, DIR, far, now - lastInput < 200 || cine ? 4 : 10);
    // Kleinteile unter einem Bildpunkt weglassen, nur für den Schatten sind immer alle dabei
    const px = cv.clientHeight * Math.min(1.5, renderer.getPixelRatio()) * state.zoom / 70, small = renderer.shadowMap.enabled && renderer.shadowMap.needsUpdate;
    towns.show(px); site.show(px); umland.show(px); setDetail(small || DETAIL[1] * px > 1.2 ? 2 : DETAIL[0] * px > 1.2 ? 1 : 0); loading = dirty; if (small) dirty = true;
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sceneS, cam); still.tris = renderer.info.render.triangles; still.calls = renderer.info.render.calls; renderAO(); renderer.setRenderTarget(null); }
  if (planet.sky(renderer, cam, skyMix, far, dt)) dirty = true; lightView(cv.clientHeight * state.zoom / 70, renderer.getPixelRatio(), cam.far - cam.near);
  renderer.render(compScene, compCam);
  renderer.autoClear = false; renderer.render(scene, cam); renderer.autoClear = true;
  if (overlayDirty || pops.length) { overlayDirty = false; drawOverlay(now); }
  if (!dirty && !cine && !follow) prepareFar(now);
  slow += performance.now() - t0;
  frames++; if (now - fpsT > 1000) { tvPace(now, frames * 1000 / (now - fpsT), frameGap(now)); fps = frames; cpu = +(slow / frames).toFixed(2); frames = 0; slow = 0; fpsT = now; const yc = youColor(); if (yc !== ringCol) { ringCol = yc; buildRings(); } }
}

/* ---------- Schnittstelle ---------- */
/* ---------- Kamerafahrt (Infoscreen) ---------- */
// Sanft zu einem Punkt gleiten, bei weiten Wegen unterwegs etwas herauszoomen, danach langsam weitertreiben
let TV = false, cine = null;
// offX/offY: Bildpunkte, um die das Ziel aus der Mitte rückt (z. B. wegen einer Seitenleiste)
// look = { yaw, pitch } in Bogenmaß: aus welcher Richtung und wie steil die Kamera schaut; drift[3] = Kreisen pro Sekunde
function glide(x, z, zoom, ms = 6000, drift = null, offX = 0, offY = 0, look = null) {
  if (!cv || !renderer) return;
  endFollow(); resize();
  const from = { ...state };
  if (look) { state.yaw = from.yaw + wrapAngle((look.yaw ?? from.yaw) - from.yaw); state.pitch = look.pitch ?? from.pitch; }
  if (zoom === 'fit') { state.tx = (W - 1) / 2; state.tz = (H - 1) / 2 + 2; state.zoom = fitZoom; } else { state.tx = x; state.tz = z; state.zoom = clampZoom(Math.max(fitZoom, .7) * zoom); }
  place(); panPx(-offX, -offY);
  const to = { ...state };
  Object.assign(state, from); place();
  return startCine(to, ms, drift);
}
// Weicher Kameraflug nach van Wijk und Nuij (wie d3.interpolateZoom): bei weiten Wegen erst herauszoomen, dann
// gleiten, dann wieder hinein, mit gleichmäßig wirkender Geschwindigkeit. w = sichtbare Höhe in Kacheln (70 / zoom).
function zoomPath(a, b, rho = 1.25) {
  const w0 = 70 / a.zoom, w1 = 70 / b.zoom, dx = b.tx - a.tx, dz = b.tz - a.tz, d2 = dx * dx + dz * dz, r2 = rho * rho, r4 = r2 * r2;
  if (d2 < 1e-6) { const S = Math.log(w1 / w0) / rho; return { S: Math.abs(S), at: (t) => ({ tx: a.tx + t * dx, tz: a.tz + t * dz, zoom: 70 / (w0 * Math.exp(rho * t * S)) }) }; }
  const d1 = Math.sqrt(d2), b0 = (w1 * w1 - w0 * w0 + r4 * d2) / (2 * w0 * r2 * d1), b1 = (w1 * w1 - w0 * w0 - r4 * d2) / (2 * w1 * r2 * d1);
  const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1), S = (r1 - r0) / rho;
  return { S, at: (t) => { const s = t * S, u = w0 / (r2 * d1) * (Math.cosh(r0) * Math.tanh(rho * s + r0) - Math.sinh(r0)); return { tx: a.tx + u * dx, tz: a.tz + u * dz, zoom: 70 / (w0 * Math.cosh(r0) / Math.cosh(rho * s + r0)) }; } };
}
// Startet einen Flug; Dauer richtet sich nach der Weglänge (mindestens ms). Gibt die Dauer zurück.
function startCine(to, ms = 6000, drift = null) {
  const path = zoomPath({ ...state }, to), dur = Math.max(ms, Math.min(10000, 2200 + path.S * 1500));
  // Restschwung der vorherigen Drift läuft sanft aus, statt abrupt zu stoppen
  const v0 = cine && cine.drift && cine.k >= 1 ? cine.drift.map((x) => x * (cine.ramp ?? 1)) : [0, 0, 0];
  // Drehen braucht auch Zeit: eine halbe Runde mindestens etwa 6 Sekunden
  const turn = Math.abs((to.yaw ?? state.yaw) - state.yaw), dur2 = Math.max(dur, Math.min(11000, turn * 2000));
  if (cine && cine.drift && cine.k >= 1) v0[3] = (cine.drift[3] || 0) * (cine.ramp ?? 1);
  cine = { path, t0: performance.now(), ms: dur2, drift, v0, k: 0, ramp: 0, off: [0, 0], a: { yaw: state.yaw, pitch: state.pitch }, b: { yaw: to.yaw ?? state.yaw, pitch: to.pitch ?? state.pitch } };
  return dur2;
  return dur;
}
const ease = (k) => 0.5 - 0.5 * Math.cos(Math.PI * k);
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a)); // kürzester Weg um den Kreis
function stepCine(now, dt) {
  const c = cine, k = Math.min(1, (now - c.t0) / c.ms); c.k = k;
  if (k < 1) {
    // Restschwung: Versatz wächst und kommt zur Ruhe (Zeitkonstante 0,9 s)
    const t = (now - c.t0) / 1000, carry = 0.9 * (1 - Math.exp(-t / 0.9));
    const p = c.path.at(ease(k));
    c.off = [c.v0[0] * carry, c.v0[1] * carry];
    state.tx = p.tx + c.off[0]; state.tz = p.tz + c.off[1]; state.zoom = p.zoom;
    const e = ease(k);
    state.yaw = c.a.yaw + (c.b.yaw - c.a.yaw) * e + (c.v0[3] || 0) * carry; state.pitch = c.a.pitch + (c.b.pitch - c.a.pitch) * e;
    if (c.a.turn) state.turn = c.a.turn + (c.b.turn - c.a.turn) * e;
  } else if (c.drift) {
    // Nach der Ankunft langsam in die Drift übergehen
    c.ramp = Math.min(1, c.ramp + dt / 2.5); const r = c.ramp * c.ramp * (3 - 2 * c.ramp);
    state.tx += c.drift[0] * r * dt; state.tz += c.drift[1] * r * dt; state.zoom *= 1 + (c.drift[2] || 0) * r * dt; state.yaw += (c.drift[3] || 0) * r * dt;
  } else { cine = null; if (c.to) Object.assign(state, c.to); }
  place();
}

// Einen Firmenwagen ein Stück begleiten: Wagen startet kurz vor dem Ziel, Kamera fährt erst hin und folgt ihm dann
let follow = null;
function camTarget(x, z, zoom, offX, look = null) {
  const from = { ...state }; state.tx = x; state.tz = z; state.zoom = zoom; if (look) { state.yaw = look.yaw; state.pitch = look.pitch; } place(); panPx(-offX, 0);
  const to = { ...state }; Object.assign(state, from); place(); return to;
}
function followTrip(t, o = {}) {
  if (!cv || !renderer || !view || !t || !t.from || !t.to) return 0;
  const f = view.firms.find((x) => x.id === t.firmId && !x.branch && !x.dev), R = routeOf(t.from, t.to, 0);
  if (R.len < 2) return 0;
  // Infoscreen: Wagen startet im Hof des Firmensitzes und parkt sichtbar aus, sobald die Kamera da ist
  const d0 = TV ? 0 : Math.max(0, R.len - (o.dist || 20)), key = 'tv' + performance.now();
  // Der Wagen dieser Fahrt steht schon beim Kunden: solange verstecken, bis der begleitete Wagen dort ankommt
  endFollow();
  const parked = shuttles.get(t.firmId + '|' + t.from.join(',') + '|' + t.to.join(',') + '|' + (t.kind || 'project'));
  if (parked) { parked.hidden = true; parked.mesh.visible = false; }
  endFollow();
  const sh = newVan(R, t.color || (f && f.color) || '#2f6fd6', f, { state: 'out', once: true, stay: true, hold: 0, grow: d0 > 0 ? 1 : 0, parked });
  seekTo(sh, d0); pose(sh); shuttles.set(key, sh);
  const zoom = clampZoom(Math.max(fitZoom, .7) * (o.zoom || 7)), offX = o.offX || 0;
  // Blickrichtung kommt vom Infoscreen (nur leicht anders als die gewohnte Ansicht), die Kamera dreht nicht mit dem Wagen
  const chase = null;
  const look = TV && o.yaw != null ? { yaw: state.yaw + wrapAngle(o.yaw - state.yaw), pitch: o.pitch ?? state.pitch } : null;
  const p = sh.mesh.position, T = camTarget(p.x, p.z, zoom, offX, look);
  // Der Wagen fährt los, während die Kamera die letzten Meter heranschwebt, damit niemand lange auf ein stehendes Auto schaut
  const lead = startCine(T, o.lead || 4500, null); sh.hold = lead * 0.75 / 1000;
  follow = { key, parked, zoom, offX, chase, pitch: look?.pitch, label: o.label || '', color: t.color || (f && f.color) || '#2f6fd6', start: performance.now() + lead * 0.75 };
  // Lange Fahrten nur ein Stück begleiten, danach übernimmt die nächste Einstellung
  return lead + Math.min((R.len - d0) / 1.7 * 1000, o.maxMs || 16000);
}
// Verfolgung beenden: begleiteten Wagen entfernen, versteckten Wagen beim Kunden wieder zeigen
// Nur die Kamera lässt los: Der Wagen fährt zu Ende und verschwindet erst beim Kunden (dort wird der geparkte
// Wagen wieder sichtbar), damit nichts vor laufender Kamera verschwindet.
function endFollow() {
  if (!follow) return;
  follow = null; overlayDirty = true;
}
function stepFollow(now, dt) {
  const sh = shuttles.get(follow.key);
  if (!sh) { endFollow(); return; }
  overlayDirty = true;
  if (now < follow.start) return;
  cine = null;
  // Richtung dreht nur langsam mit, damit Kurven nicht ruckeln
  if (TV && follow.chase) { const want = follow.chase(sh.mesh.rotation.y); state.yaw += wrapAngle(want - state.yaw) * Math.min(1, dt * 0.7); }
  const p = sh.mesh.position, T = camTarget(p.x, p.z, follow.zoom, follow.offX), k = Math.min(1, dt * 2.5 * Math.min(1, (now - follow.start) / 1500 + 0.15));
  state.tx += (T.tx - state.tx) * k; state.tz += (T.tz - state.tz) * k; state.zoom += (T.zoom - state.zoom) * k;
  place();
}

let onPick = () => {}, sigStatic = '', sigPlanet = '', sigDyn = '', sigLock = '', sigSel = '', prevStage = null, pendingFocus = true;
function init(canvas, pickHandler, opts = {}) {
  cv = canvas; onPick = pickHandler || (() => {}); TV = !!opts.tv;
  try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { renderer = null; if (window.BCMapHint) window.BCMapHint(); return; }
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  sceneS = new THREE.Scene(); scene = new THREE.Scene();
  planet = createPlanet(sceneS, scene, { baum, grass: grassAt, season: seasonCol, snow: () => (SEASON === 'winter' ? SEASON_K : 0), low: () => LOW, onIsland, keepFree: (x, y) => inPort(x, y, 9) || country(x, y) < 9 || laneDist(x, y, 9) < 8 || umlandDist(x, y, 3) < 1.7 || spaceOut(x, y) < 1.5, small: matchMedia('(pointer: coarse)').matches, size: () => [W, H] });
  hemi = new THREE.HemisphereLight('#fff0d4', '#b09a6c', 1.25); sceneS.add(hemi);
  sun = new THREE.DirectionalLight('#ffe2b4', 1.75); sun.castShadow = true; sceneS.add(sun); sceneS.add(sun.target); setShadow(sun);
  // gleiches Licht für die bewegte Ebene, ohne Schatten
  const hemi2 = new THREE.HemisphereLight('#fff0d4', '#b09a6c', 1.25); scene.add(hemi2); const sun2 = new THREE.DirectionalLight('#ffe2b4', 1.75); sun2.position.set(-30, 60, 42); scene.add(sun2);
  lights2 = [hemi2, sun2];
  rt = new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1) });
  compCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); compScene = new THREE.Scene();
  comp = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { tColor: { value: rt.texture }, tDepth: { value: rt.depthTexture }, tAO: { value: null }, uAO: { value: 0 }, uGrey: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D tColor; uniform sampler2D tDepth; uniform sampler2D tAO; uniform float uAO; uniform float uGrey; varying vec2 vUv; void main() { gl_FragColor = texture2D(tColor, vUv); if (uAO > 0.5) gl_FragColor.rgb *= texture2D(tAO, vUv).r; if (uGrey > 0.0) { float l = dot(gl_FragColor.rgb, vec3(.299, .587, .114)); gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(l) * .9 + .1, uGrey); } gl_FragDepth = texture2D(tDepth, vUv).r;\n#include <colorspace_fragment>\n}',
    depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth, blending: THREE.NoBlending, toneMapped: false,
  }));
  comp.frustumCulled = false; compScene.add(comp);
  initAO();
  cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -200, 400);
  ui();
  if (TV) { if (window.ResizeObserver) new ResizeObserver(() => place()).observe(cv); else window.addEventListener('resize', place); } else bind();
  tvSince = performance.now(); applyQuality();
  requestAnimationFrame(loop);
}
let cflags = [], sigFlag = '';
const FLAG = { ticket: ['🎫', '#2f6fd6'], tip: ['💬', '#2b9a43'], grill: ['🍖', '#e8590c'], angry: ['😠', '#d64545'], bug: ['🐞', '#d64545'] };
// Straßen, Wasser, Stadtteile und Rand aus der Ansicht übernehmen
function layout(v) {
  W = v.map.w; H = v.map.h; mid.value.set((W - 1) / 2, (H - 1) / 2); districts = v.map.districts || [];
  roads = new Set((v.map.roads || []).map(([x, y]) => x + ',' + y));
  water = new Set((v.map.water || []).map(([x, y]) => x + ',' + y)); waterDepth();
  busyTiles = new Set([...v.customers.flatMap(custTiles), ...v.firms.map((f) => f.x + ',' + f.y), ...(v.map.sites || []).map(([x, y]) => x + ',' + y)]);
  rimLayout(); for (const l of LINKS) rimExit.add(l.a + ''); growArms(); fray();
  for (const k of arms) { roads.add(k); dirt.delete(k); }
  for (const [x, y] of portTiles('#=')) roads.add(x + ',' + y);
  for (const k of laneTiles.keys()) roads.add(k);
  const styleAt = new Map(); for (const d of districts) for (let y = d.y0; y <= d.y1; y++) for (let x = d.x0; x <= d.x1; x++) styleAt.set(x + ',' + y, d.style);
  styleOf = (x, y) => styleAt.get(x + ',' + y) || 'rural';
}
// Ein einzelner Baum wie auf der Karte, für die Wälder des Planeten
function baum(kind, seed) { const M = new Mesher(); tree(frame(M, 0, 0), 0, 0, (k) => hxy(seed, k, 71), kind); return { p: M.p.slice(), c: Float32Array.from(M.c, (v) => v / 255) }; }
function update(v) {
  if (!renderer || !v || !v.map) return;
  if (v.clock && (!clock || v.clock.t !== clock.t)) clock = { t: v.clock.t, speed: v.clock.speed, at: performance.now() };
  setSeason(monthNow(), dayNow());
  const sStatic = SEASON + SEASON_K + JSON.stringify([v.map.w, v.map.h, v.map.roads || '', v.map.water || '', (v.map.districts || []).map((d) => [d.x0, d.y0, d.x1, d.y1, d.style]), v.map.trees ? v.map.trees.length : 0, v.map.sites || [], v.customers.map((c) => c.x + ',' + c.y), v.firms.map((f) => f.x + ',' + f.y)]);
  const sDyn = SEASON + SEASON_K + JSON.stringify([v.customers.map((c) => [c.id, c.name, c.kind, c.look, c.holderColor, c.seats, c.scale, c.it, c.app]), v.firms.map((f) => [f.id, f.name, f.color, f.stage, f.branch, f.dev, f.big, f.rz, f.aiLevel, f.lm, (f.extras || []).join(), f.bude, !!f.construction, f.mine, f.logo, f.titles]), v.map.sites || []]);
  const sLock = (v.map.districts || []).map((d) => (d.unlocked === false ? 0 : 1)).join('');
  const sSel = v.customers.filter((c) => c.selected).map((c) => c.id).join(',');
  // Kleine Hinweise über eigenen Kunden (offenes Ticket, verärgert), bleiben stehen bis das Problem weg ist
  const fl = v.customers.filter((c) => c.flag), sFlag = fl.map((c) => c.id + c.flag).join(',');
  if (sFlag !== sigFlag) { sigFlag = sFlag; cflags = fl.map((c) => ({ x: c.x, y: c.y, flag: c.flag, h: bigKind(c) ? 1.5 : c.kind === 'airport' ? 1 : .75 })); overlayDirty = true; }
  view = v;
  if (sStatic !== sigStatic) {
    sigStatic = sStatic;
    layout(v);
    placeSun();
    const t0 = performance.now(), sPlanet = [SEASON, SEASON_K, W, H, LOW].join();
    // Das Gelände ringsum hängt nicht an Kunden und Firmen, es bleibt stehen, wenn nur jemand dazukommt
    if (sPlanet !== sigPlanet) { sigPlanet = sPlanet; planet.reset(); foreKey = ''; foreViews = null; }
    build(); spawn(); stats.buildMs = Math.round(performance.now() - t0);
    sigDyn = ''; sigLock = ''; sigSel = '';
    for (const [k, sh] of shuttles) dropVan(k, sh); firstSync = true;
    applySky(true);
  }
  if (sDyn !== sigDyn) { sigDyn = sDyn; buildDyn(); if (revGroup) buildRevier(); }
  else districts = v.map.districts || districts;
  if (sLock !== sigLock) { sigLock = sLock; districts = v.map.districts || []; buildLocks(); }
  if (sSel !== sigSel) { sigSel = sSel; buildRings(); }
  hamlets.sync(v.villages, sceneS, scene);
  if (v.events) addEvents(v.events, performance.now());
  // Firmensitz ausgebaut: kurz feiern
  const ps = new Map(v.firms.map((f) => [f.id + (f.branch || f.dev ? '@' + f.x + ',' + f.y : ''), [f.stage || 1, !!f.construction, f]]));
  if (prevStage) for (const [k, cur] of ps) { const old = prevStage.get(k); if (old && cur[0] > old[0]) { pops.push({ x: cur[2].x, y: cur[2].y, icon: 'party', text: cur[2].mine ? 'Ausgebaut!' : '', t0: performance.now(), mine: cur[2].mine }); if (cur[2].mine) sfx('build'); } else if (old && cur[1] && !old[1] && cur[2].mine) { pops.push({ x: cur[2].x, y: cur[2].y, icon: 'crane', text: '', t0: performance.now(), mine: true }); sfx('notify'); } }
  prevStage = ps;
  if (v.activity) syncShuttles(v.activity.trips);
  if (pendingFocus) { focusMine(); if (TV) { state.zoom = fitZoom * .8; state.tz += 3; place(); } }
}
function focusMine() {
  pendingFocus = false; resize();
  const me = view.firms.find((f) => f.mine && !f.branch && !f.dev); if (me) goTo(me.x, me.y + 1, Math.max(fitZoom, .7) * 4); else fit();
}
window.BCMap = {
  init, update,
  // wie die 2D-Karte: nach dem Einpassen auf die eigene Firma schauen
  fit() { if (!cv) return; fit(); pendingFocus = true; if (view) focusMine(); },
  // Kamera auf eine Kachel richten; offX/offY: Mitte verschieben, wenn ein Panel einen Teil der Karte verdeckt
  focus(x, y, zoom, offX = 0, offY = 0) { if (!cv) return; cine = null; resize(); state.tx = x; state.tz = y; state.zoom = clampZoom(Math.max(fitZoom, .7) * 1.8 * Math.max(1.2, zoom || 3)); place(); panPx(-offX, -offY); place(); },
  // Infoscreen: Kamerafahrt zu x/y mit Zoom (Zahl wie bei focus oder 'fit'), drift = [x, y, zoom] pro Sekunde, offX/offY wie bei focus
  glide,
  // Infoscreen: Firmenwagen zu einer Fahrt (firmId, from, to, color) verfolgen; gibt die Dauer in ms zurück (0 = geht nicht)
  follow: followTrip,
  get quality() { return LOW ? 'niedrig' : 'hoch'; },
  setQuality(q) { LOW = q === 'niedrig'; try { localStorage.setItem('bc.gfx', LOW ? 'niedrig' : 'hoch'); } catch (e) { /* egal */ } applyQuality(); if (view) { sigStatic = ''; sigDyn = ''; update(view); spawn(); } },
  setAO(on) { AO_ON = !!on; dirty = true; },
  // Revier-Ansicht an/aus (ohne Wert: umschalten)
  revier(on) { setRevier(on === undefined ? !revOn : on); },
  // Zum Ausprobieren: Uhrzeit und Monat festhalten, z. B. BCMap.setClock({ hour: 21, month: 0 }); setClock(null) = wieder Spielzeit
  fireworks(sec = 20) { fw.until = performance.now() + sec * 1000; },
  setClock(o) { clockFix = o || null; if (view) { sigStatic = ''; sigDyn = ''; update(view); } applySky(true); },
  stats() { return { fps, ms: cpu, tris: stats.tris + stats.dynTris, calls: renderer ? renderer.info.render.calls : 0, drawn: renderer ? renderer.info.render.triangles : 0, geos: renderer ? renderer.info.memory.geometries : 0, texs: renderer ? renderer.info.memory.textures : 0, buildMs: stats.buildMs, detail, tiles: planet?.stat.tiles, late: planet?.stat.late, ahead: planet?.stat.ahead, built: planet?.stat.built, preparing: !!foreViews || warming, open: dirty, view: { ...state, far }, still: still.tris, stillCalls: still.calls, shuttles: shuttles.size, anims: anims.length }; },
};
window.__goTo = (x, z, zoom) => goTo(x, z, zoom);
window.dispatchEvent(new Event('bcmap-ready'));
