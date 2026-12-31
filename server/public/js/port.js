/*
 * Byte City – Salzhafen zeichnen: Kaimauern, Grachtenhäuser, Speicher, Fischerhütten, Containerhafen, Wahrzeichen und alles, was
 * sich dort bewegt. Der Grundriss steht in port-karte.js. Werkzeug (Netze, Fenster, Farben) kommt als K aus map3d.js, gerechnet wird
 * wie in der Stadt flach in Kartenfeldern. Das Meer selbst ist das Gelände des Planeten, siehe shore() in planet-gelaende.js.
 */
import * as THREE from 'three';
import { PORT, ringAt, portRim, LIGHT, WHEEL, CRANES, COUNTRY, GATES, STOPS, portTiles, portAt, portCorner, isPortRoad, isPortWater, portDistrict, portOut, countryDist } from './port-karte.js';
import { terrainAt, smooth } from './planet-gelaende.js';
import { HAUS } from './bauweise.js';
import { createRoads } from './dorf-strasse.js';
import { VILLAGES } from './dorf-karte.js';
import { umlandDist } from './umland-karte.js';

export const SEA = -.16; // Höhe des Wassers, der Kai liegt auf 0
// Fahrplan im Hafen in Sekunden: alle CYC ein Schiff, IN einlaufen, STAY am Kai, PORT insgesamt. Den Rest der Zeit ist es auf See
export const SHIP = { CYC: 210, IN: 55, STAY: 85, PORT: 195, T0: 40 };
const D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], BOX = ['#d9483b', '#2f6fd6', '#f2a531', '#3aa365', '#e8e4da', '#7a4fd1', '#1f9aa8'];

const AXLE = 1.27; // Achshöhe des Riesenrads
// Gerader Balken in der Ebene z von a nach b ([x, y]), w breit und d tief
function bar(F, a, b, z, w, d, col) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = -(b[1] - a[1]) / l * w / 2, ny = (b[0] - a[0]) / l * w / 2, p = (q, s, e) => F.T(q[0] + nx * s, q[1] + ny * s, z + e * d / 2);
  F.M.quad(p(a, -1, 1), p(b, -1, 1), p(b, 1, 1), p(a, 1, 1), col); F.M.quad(p(a, 1, -1), p(b, 1, -1), p(b, -1, -1), p(a, -1, -1), col);
  F.M.quad(p(a, 1, 1), p(b, 1, 1), p(b, 1, -1), p(a, 1, -1), col); F.M.quad(p(a, -1, -1), p(b, -1, -1), p(b, -1, 1), p(a, -1, 1), col);
}
// Reifen (r0 > 0) oder Scheibe um die Achse in Höhe y, von z0 bis z1
function hoop(F, r0, r1, z0, z1, col, seg, y = 0) {
  const p = (i, r, z) => F.T(Math.cos(i / seg * 2 * Math.PI) * r, y + Math.sin(i / seg * 2 * Math.PI) * r, z);
  for (let i = 0; i < seg; i++) {
    const j = i + 1; F.M.quad(p(i, r0, z1), p(i, r1, z1), p(j, r1, z1), p(j, r0, z1), col); F.M.quad(p(j, r0, z0), p(j, r1, z0), p(i, r1, z0), p(i, r0, z0), col);
    F.M.quad(p(i, r1, z1), p(i, r1, z0), p(j, r1, z0), p(j, r1, z1), col); if (r0) F.M.quad(p(j, r0, z1), p(j, r0, z0), p(i, r0, z0), p(i, r0, z1), col);
  }
}
export function createPort(K) {
  const { hxy, pick, shade, glow, windows, door, B, P } = K, { ribbon, streetLamp, roadSign } = createRoads(K);

  /* ---------- Häuser: lokal, vorn = +z, Grundstück -.5 bis .5 ---------- */
  // Giebeldach mit First von vorn nach hinten, dazu ein Giebel aus Stufen, Glocke oder Hals
  function canalHouse(F, x, w, h, col, kind, r) {
    const d = .5, z = -.02, zf = z + d / 2, roof = pick(['#5b4a44', '#6b4038', '#4a5058'], r(1)), T = F.T, M = F.M, x0 = x - w / 2, x1 = x + w / 2, rh = w * .62, trim = '#f7f1e4';
    F.box(x, 0, z, w, h, d, col); F.box(x, 0, z, w + .008, .04, d + .008, shade(col, .7));
    M.quad(T(x1, h, zf - .02), T(x1, h, z - d / 2), T(x, h + rh, z - d / 2), T(x, h + rh, zf - .02), roof); M.quad(T(x0, h, z - d / 2), T(x0, h, zf - .02), T(x, h + rh, zf - .02), T(x, h + rh, z - d / 2), shade(roof, .9));
    M.tri(T(x1, h, z - d / 2), T(x0, h, z - d / 2), T(x, h + rh, z - d / 2), col);
    const zg = zf - .015;
    if (kind === 0) for (let i = 0; i < 4; i++) { const ww = w * (1 - i * .24), hh = rh / 3.4; F.box(x, h + i * hh, zg, ww, hh, .035, col); F.box(x, h + (i + 1) * hh - .008, zg, ww + .012, .014, .045, trim); }
    else if (kind === 1) { F.box(x, h, zg, w, rh * .3, .035, col); F.box(x, h + rh * .3, zg, w * .56, rh * .85, .035, col); for (const s of [-1, 1]) F.box(x + s * w * .36, h + rh * .3, zg, w * .16, rh * .34, .04, trim); F.box(x, h + rh * 1.15, zg, w * .64, .025, .05, trim); }
    else { F.box(x, h, zg, w, rh * .55, .035, col); F.box(x, h + rh * .55, zg, w * .7, rh * .35, .035, col); F.cyl(x, h + rh * .9, zg, w * .2, .035, trim, 8); F.box(x, h + rh * .52, zg, w + .012, .016, .045, trim); }
    F.box(x, h + rh * .72, zf + .04, .014, .014, .1, '#6b4a33'); // Balken mit Haken für den Flaschenzug
    const n = Math.max(2, Math.round(h / .17)), q = T(x, 0, z), S = K.frame(M, q[0], q[2], F.rot, F.s, q[1]);
    for (let i = 1; i < n; i++) windows(S, w, d, .04 + i * (h - .04) / n, 2, 'f', { w: w * .25, h: .1, col: P.win, sillCol: trim });
    for (let i = 0; i < n; i++) windows(S, w, d, .05 + i * (h - .04) / n, 2, 'b', { w: w * .24, h: .095, col: P.win, sillCol: trim });
    for (let i = 1; i < n; i += 2) { windows(S, w, d, .04 + i * (h - .04) / n, 2, 'r', { w: .07, h: .095 }); }
    windows(S, w, d - .03, h + rh * .2, 1, 'f', { w: w * .24, h: .07, cross: false });
    door(F, x - w * .18, zf, pick(['#1f5a4a', '#7a2b2b', '#24406b', '#c9a24a'], r(2)), .085, .16);
    windows(S, w * .5, d, .05, 1, 'f', { w: .075, h: .095 });
    F.box(x - w * .18, 0, zf + .04, .11, .025, .07, '#b9b2a4');
  }
  const BRICK = ['#a8503c', '#c4694a', '#8c3f35', '#d9a066', '#e8c9a0', '#7f8f8a', '#e7ded0', '#5f7f8f', '#c98f8f'];
  function gracht(F, r) {
    const W = .74 / 2, k0 = Math.floor(r(4) * BRICK.length); // zwei Häuser füllen das Grundstück
    for (let i = 0; i < 2; i++) canalHouse(F, -.37 + W * (i + .5), W - .005, .36 + Math.floor(r(10 + i) * 3) * .085, BRICK[(k0 + i * 2 + Math.floor(r(14 + i) * 2)) % BRICK.length], Math.floor(r(20 + i) * 3), (k) => r(30 + i * 5 + k));
  }
  function speicher(F, r, o = {}) {
    const w = .72, d = .52, fh = .155, floors = o.floors || 4 + Math.floor(r(1) * 2), h = floors * fh + .03, col = o.col || pick(['#8e3f33', '#9c4a3a', '#7d382f', '#a5553f'], r(2)), cop = pick(['#5fa08c', '#4f8f7e', '#5c6670'], r(3)), z = -.03, zf = z + d / 2;
    F.box(0, 0, z, w, h, d, col); F.box(0, 0, z, w + .012, .05, d + .012, '#6f6a62');
    const S = K.sub(F, 0, z, 1);
    for (let i = 0; i < floors; i++) {
      windows(S, w, d, .05 + i * fh, 5, 'f', { w: .062, h: .1, skip: (k) => k === 2, cross: false, sillCol: '#d9c3a0', frame: '#e9dcc3' }); for (const [face, m] of [['r', 3], ['b', 5]]) windows(S, w, d, .05 + i * fh, m, face, { w: .062, h: .1, cross: false, sillCol: '#d9c3a0', frame: '#e9dcc3' });
      F.box(0, .045 + i * fh, zf + .004, .1, .115, .012, i ? '#3f6b5c' : '#4a3a30'); if (i) F.box(0, .04 + i * fh, zf + .02, .12, .01, .04, '#5c4a3c');
      F.box(0, .04 + i * fh - .008, z, w + .01, .01, d + .01, shade(col, 1.18));
    }
    F.gable(0, h, z, w + .04, d + .06, .2, cop, col);
    F.box(0, h, zf - .05, .22, .15, .12, col); F.box(0, h + .15, zf - .04, .25, .03, .16, cop); F.box(0, h + .1, zf + .05, .018, .018, .1, '#3b332c'); // Lukenhaus mit Seilwinde
    F.cyl(0, h - .1, zf + .09, .002, .2, '#3b332c', 3); F.box(0, h - .16, zf + .09, .06, .06, .06, '#b98257');
    if (r(5) < .5) F.box(.3, h + .1, z - .06, .06, .16, .06, shade(col, .8));
  }
  function fischer(F, r, o = {}) {
    const w = .5, d = .38, h = .25, z = -.06, col = o.col || pick(['#b8322a', '#2f6f9f', '#e8b23a', '#f1ece0', '#3f8a6a', '#d9764a'], r(1)), roof = pick(['#4a5058', '#6b4038', '#3f5a6b'], r(2)), S = K.sub(F, 0, z, 1), trim = '#ffffff';
    F.box(0, 0, z, w, h, d, col); for (const [x, q] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) F.box(x * w / 2, 0, z + q * d / 2, .022, h, .022, trim);
    F.gable(0, h, z, w + .07, d + .07, .2, roof, col); windows(S, w, d, .08, 2, 'f', { skip: (i) => !i, w: .085, h: .1 }); windows(S, w, d, .08, 2, 'r', { w: .07, h: .08 }); windows(S, w, d, h + .05, 1, 'r', { w: .06, h: .06 });
    door(F, -w / 4, z + d / 2, pick(['#ffffff', '#24406b', '#7a2b2b'], r(3)), .09, .16, roof); K.chimney(F, .1, h + .08, z - .05, h + .26);
    const k = r(4);
    if (k < .35) { for (const x of [-.36, -.1, .16]) F.box(x, 0, .36, .014, .17, .014, '#8a6a4a'); F.box(-.1, .16, .36, .54, .01, .01, '#8a6a4a'); for (let i = 0; i < 8; i++) F.box(-.33 + i * .062, .09, .36, .03, .065, .006, i % 3 ? '#b9c6cf' : '#d9b49a'); } // Fische zum Trocknen
    else if (k < .7) { F.box(.1, .015, .33, .34, .05, .12, pick(['#2f6fd6', '#d9483b', '#f1ece0'], r(5)), '#e9dcc3'); F.box(.1, .05, .33, .26, .016, .07, '#a8714e'); F.box(.29, .02, .33, .06, .04, .06, '#e9dcc3'); } // Ruderboot
    else { for (let i = 0; i < 4; i++) F.box(-.3 + (i % 2) * .1, (i >> 1) * .06, .34, .085, .055, .085, pick(['#c99a5b', '#a8714e'], r(6 + i))); F.cyl(.2, 0, .34, .05, .09, '#e8762c', 7); }
  }
  function stack(F, r, dense) { // Containerstapel, je Platz etwa gleich hoch und oft von einer Reederei
    const top = dense ? 1.3 + r(90) * 2.4 : 1 + r(90) * 1.4, line = Math.floor(r(91) * BOX.length);
    for (let z = 0; z < 3; z++) for (let x = 0; x < 2; x++) { const n = Math.floor(top + r(z * 3 + x) * 1.2); for (let l = 0; l < n; l++) { const q = r(20 + z * 11 + x * 5 + l * 3), c = BOX[q < .62 ? line : Math.floor((q - .62) / .381 * BOX.length)]; F.box(-.22 + x * .45, l * .11, -.3 + z * .3, .42, .106, .17, c, shade(c, 1.1)); if (!K.low()) F.box(-.22 + x * .45, l * .11 + .02, -.3 + z * .3 + .087, .36, .065, .004, shade(c, .84)); } }
  }
  function mast(F, x, z) { F.cyl(x, 0, z, .02, 1, '#8a929b', 5, null, .01); F.box(x, .98, z, .2, .03, .05, '#4a4f58'); glow(1 / 255, () => { for (const k of [-.07, 0, .07]) F.box(x + k, .965, z, .045, .018, .04, '#fff3b0'); }); K.lamp(F.T(x, .96, z)); }

  /* ---------- Kunden am Hafen: gleiche Bauart wie die Nachbarschaft, aber größer und mit Schild ---------- */
  function customer(F, c, r) {
    const n = String(c.name).toLowerCase(), S = F, board = (w, y, z, col) => { F.box(0, y, z, w, .09, .02, col); F.box(0, y + .03, z + .012, w * .72, .03, .005, '#ffffff'); }, bright = pick(['#d9483b', '#2f6fd6', '#1f9aa8', '#7a4fd1', '#f2a531'], r(61));
    if (/schule/.test(n)) { B.school(F, r); return; }
    if (c.district === 'grachten') {
      const col = pick(['#c4694a', '#e8c9a0', '#8c3f35', '#5f7f8f'], r(62)), big = /hotel|museum|reederei/.test(n);
      for (let i = 0; i < 2; i++) canalHouse(S, -.2 + i * .4, .39, big ? .56 : .42 + i * .06, i ? shade(col, 1.12) : col, Math.floor(r(63 + i) * 3), (k) => r(70 + i * 5 + k));
      if (c.kind === 'shop') { K.awning(F, .2, .19, .235, .3, [bright, '#ffffff']); }
      board(.5, .24, .245, bright);
    } else if (c.district === 'speicher') { speicher(F, r, { floors: 5, col: '#a5492f' }); board(.44, .6, .245, bright); }
    else if (c.district === 'moewenkai') {
      if (/werft/.test(n)) B.shipyard(F, r);
      else if (/pension|leuchtturm|kneipe/.test(n)) { fischer(K.sub(F, -.03, .03, 1.2), r, { col: pick(['#f1ece0', '#2f6f9f', '#b8322a'], r(64)) }); board(.4, .3, .25, bright); }
      else { fischer(K.sub(F, -.12, 0, .95), r); F.box(.29, 0, .12, .24, .2, .22, '#f7f1e4', bright); K.awning(F, .29, .2, .232, .26, [bright, '#ffffff']); glow(.02 + r(65) * .3 + .1, () => F.box(.29, .08, .234, .18, .08, .006, P.win)); F.cyl(.1, 0, .4, .04, .05, '#ffffff', 7); F.cyl(.1, .05, .4, .005, .1, '#999', 4); F.cone(.1, .14, .4, .1, .05, bright, 8); }
    } else {
      if (/dock|schiff|schlepper/.test(n)) B.shipyard(F, r);
      else if (/kühl/.test(n)) B.coldstore(F, r);
      else if (c.kind === 'office' || /meisterei|lotsen/.test(n)) { F.box(0, 0, -.05, .5, .16, .4, '#e8e4da', '#cfc9bc'); F.box(-.08, .16, -.08, .2, .5, .2, '#f4f4f4'); const q = K.sub(F, -.08, -.08, 1); windows(q, .2, .2, .26, 1, 'f'); windows(q, .2, .2, .42, 1, 'f'); windows(q, .2, .2, .34, 1, 'r'); F.box(-.08, .66, -.08, .32, .12, .32, '#9fd0e0', bright); glow(.3, () => { F.box(-.08, .69, .084, .28, .06, .006, P.win); F.box(.084, .69, -.08, .006, .06, .28, P.win); }); F.cyl(-.08, .78, -.08, .008, .22, '#9aa3ab', 4); glow(.012, () => F.box(-.08, 1, -.08, .03, .03, .03, '#e8473f')); board(.34, .1, .16, bright); }
      else { F.box(-.05, 0, -.1, .72, .26, .46, '#c9cdd2', '#aeb6bd'); for (let i = 0; i < 9; i++) F.box(-.37 + i * .08, 0, .132, .012, .26, .004, '#aeb6bd'); for (let i = 0; i < 3; i++) F.box(-.28 + i * .2, 0, .134, .13, .15, .008, i % 2 ? '#f2a531' : '#4a5058'); board(.5, .19, .14, bright); const q = K.sub(F, -.05, -.1, 1); windows(q, .72, .46, .12, 3, 'r', { sill: false }); stack(K.sub(F, .1, .36, .42), r, false); }
    }
  }

  /* ---------- Landmarken ---------- */
  function lighthouse(F) {
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; F.blob(Math.cos(a) * .46, -.08, Math.sin(a) * .46, .15 + (i % 3) * .03, i % 2 ? '#8f8a80' : '#a59f93', i * 7, .8); }
    F.cyl(0, 0, 0, .34, .06, '#c9c2b4', 12); F.box(.36, 0, .2, .3, .17, .24, '#f7f1e4'); F.gable(.36, .17, .2, .35, .29, .1, '#b8322a', '#f7f1e4'); windows(K.sub(F, .36, .2, 1), .3, .24, .06, 2, 'f');
    const h = .3, rad = (i) => .23 - i * .022; for (let i = 0; i < 5; i++) F.cyl(0, .06 + i * h, 0, rad(i), h, i % 2 ? '#ffffff' : '#d9382c', 14, null, rad(i + 1));
    for (let i = 0; i < 3; i++) glow(.05 + i * .1, () => F.box(.02, .3 + i * .42, .2 - i * .03, .05, .08, .03, P.win));
    F.cyl(0, 1.56, 0, .2, .03, '#3a3f47', 14); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; F.box(Math.cos(a) * .185, 1.59, Math.sin(a) * .185, .008, .07, .008, '#e8e4da'); }
    glow(.007, () => F.cyl(0, 1.59, 0, .09, .15, '#fff3b0', 10)); F.cone(0, 1.74, 0, .14, .14, '#d9382c', 12); F.cyl(0, 1.86, 0, .006, .12, '#3a3f47', 4);
    door(F, 0, .235, '#24406b', .08, .15); K.lamp(F.T(0, 1.66, 0));
  }
  function crane(F, C) { // Portalkran, Ausleger nach -x über das Wasser
    const col = ['#d9483b', '#2f6fd6', '#f2a531', '#3aa365'][C.k], s = C.west ? -1 : 1, leg = (x, z) => F.box(x, 0, z, .05, 1.05, .05, col);
    leg(-.25, -.42); leg(.25, -.42); leg(-.25, .42); leg(.25, .42);
    for (const z of [-.42, .42]) { F.box(0, .5, z, .5, .045, .045, col); F.box(0, .05, z, .6, .05, .07, '#3a3f47'); }
    for (const x of [-.25, .25]) F.box(x, 1.02, 0, .06, .06, .9, col);
    for (const z of [-.09, .09]) F.box(s * .75, 1.08, z, 2.5, .05, .04, col); for (let i = 0; i < 9; i++) F.box(s * (-.4 + i * .28), 1.085, 0, .025, .03, .18, shade(col, .85));
    F.box(-s * .32, 1.08, 0, .3, .17, .26, '#e8e4da', '#aeb6bd'); F.box(0, 1.1, 0, .05, .5, .05, col);
    const M = F.M, T = F.T, stay = (x) => { const a = T(0, 1.6, .012), b = T(0, 1.6, -.012), c = T(x, 1.12, -.012), d = T(x, 1.12, .012); M.quad(a, b, c, d, '#4a4f58'); M.quad(d, c, b, a, '#4a4f58'); }; stay(s * 1.95); stay(s * 1); stay(-s * .42);
    glow(.012, () => { F.box(0, 1.6, 0, .04, .04, .04, '#e8473f'); F.box(s * 1.99, 1.13, 0, .035, .035, .035, '#e8473f'); }); glow(1 / 255, () => F.box(s * .5, 1.055, 0, .07, .02, .12, '#fff3b0')); K.lamp(T(s * .5, 1.05, 0));
  }
  function houseboat(F, r) {
    const c = pick(['#2f5f7f', '#7a3b34', '#3f6b5c', '#4a5058'], r(1)), h = pick(['#e8b23a', '#d9764a', '#f1ece0', '#6fae9a', '#c98f8f'], r(2));
    F.box(0, SEA - .03, 0, .72, .075, .25, c, '#c9a77c'); F.box(0, SEA + .045, 0, .72, .012, .26, '#f4f4f4'); F.box(-.03, SEA + .05, 0, .46, .13, .19, h, shade(h, .7));
    glow(.1 + r(3) * .6, () => { for (let i = 0; i < 3; i++) F.box(-.18 + i * .15, SEA + .09, .097, .07, .055, .005, P.win); }); glow(.2 + r(4) * .5, () => F.box(.202, SEA + .09, 0, .005, .055, .08, P.win));
    for (let i = 0; i < 3; i++) F.blob(.27, SEA + .075, -.07 + i * .07, .028, pick(['#7cc24a', '#e8473f', '#c58bf0'], r(5 + i)), i); F.cyl(-.2, SEA + .18, -.05, .012, .06, '#4a4f58', 5);
  }
  function drawbridge(F) { // Klappbrücke mit weißem Balken, quer zur Straße (Straße läuft entlang z)
    for (const x of [-.44, .44]) { F.box(x, -.1, 0, .06, .72, .06, '#ffffff'); F.box(x, .6, -.06, .035, .035, 1.05, '#ffffff'); for (const z of [-.55, .44]) F.cyl(x, 0, z, .004, .62, '#6b6f76', 3); }
    F.box(0, .56, 0, .94, .05, .05, '#ffffff'); F.box(0, .58, -.56, .94, .07, .07, '#d9382c');
  }
  function beachChair(F, x, z, col) { F.box(x, 0, z, .11, .05, .08, '#e9dcc3'); F.box(x, .05, z - .03, .11, .09, .03, col); F.box(x, .13, z, .12, .015, .09, col); }

  /* ---------- Unbewegtes ---------- */
  // busy: Felder mit Kunden und Firmen, die zeichnet map3d.js selbst
  function fill(S, G, busy) {
    const SC = 1.02, wall = '#a39a8c', wall2 = '#8b8377';
    const base = { gracht: '#cdb79c', speicher: '#bfae98', fischer: '#d9cbb0', container: '#a9a79f' }, style = { grachten: 'gracht', speicher: 'speicher', moewenkai: 'fischer', container: 'container' };
    for (const [x, y] of portTiles('#=.,spg')) {
      const c = portAt(x, y), T = K.frame(G, x, y), r = (k) => hxy(x, y, k), st = style[portDistrict(x, y)], wet = D4.filter(([dx, dy]) => isPortWater(x + dx, y + dy) || (y + dy >= PORT.y0 + PORT.h && portRim(x + dx, y + dy) < -1)).filter(([dx, dy]) => { const q = portCorner(x + dx, y + dy); return !q || (dx ? q[0] !== -dx : q[1] !== -dy); }).filter(() => x !== LIGHT.x || y < LIGHT.y - 1);
      if (c === '=') {
        K.road(T, x, y, true);
        const alongX = isPortRoad(x + 1, y) && isPortRoad(x - 1, y), F = K.frame(S, x, y, alongX ? Math.PI / 2 : 0);
        for (const s of [-.48, .48]) { F.box(s, -.03, 0, .045, .05, 1, '#c9b79c'); for (let i = 0; i < 4; i++) F.box(s, .02, -.375 + i * .25, .02, .09, .02, '#e8e4da'); F.box(s, .105, 0, .026, .018, 1, '#e8e4da'); }
        if ((x === PORT.x0 + 12 && y === PORT.y0 + 5) || (x === PORT.x0 + 5 && y === PORT.y0 + 11)) drawbridge(F);
        continue;
      }
      if (c === 's') { // Strand fällt zum Wasser ab
        const P = [[-.5, .5], [.5, .5], [.5, -.5], [-.5, -.5]].map(([a, b]) => sandCorner(x + a, y + b));
        G.quad(...P, r(1) < .5 ? '#ecdcae' : '#e7d5a4');
        const h = P.reduce((q, p) => q + p[1], 0) / 4; if (r(2) < .6 && h > -.12) beachChair(K.frame(S, x, y, 0, 1, h - .01), (r(3) - .5) * .6, (r(4) - .5) * .4, pick(['#d9483b', '#2f6fd6', '#f2c14e', '#3aa365'], r(5)));
        continue;
      }
      // Kaimauer zum Wasser: zwei Lagen Stein und oben eine helle Kante
      for (const [dx, dy] of wet) {
        const p = (u, v, h) => [x + dx * .5 + dy * u + dx * v, h, y + dy * .5 - dx * u + dy * v];
        G.quad(p(-.5, 0, SEA - .12), p(.5, 0, SEA - .12), p(.5, 0, -.02), p(-.5, 0, -.02), (x + y) % 2 ? wall : shade(wall, .95)); G.quad(p(-.5, .004, SEA - .02), p(.5, .004, SEA - .02), p(.5, .004, SEA + .025), p(-.5, .004, SEA + .025), wall2);
      }
      const busyHere = busy.has(x + ',' + y), pave = (col) => T.box(0, -.02, 0, 1, .02, 1, col);
      if (c === '#') { K.road(T, x, y); if (y === PORT.y0 && portAt(x, y - 1) === null && !isPortRoad(x, y - 1)) T.box(0, -.08, -.5, 1, .06, .02, wall); }
      // Grundstücke wie in der Stadt: Wiese bis an den Rand, gepflastert nur unter den Häusern
      const plot = () => {
        if (busyHere) { pave(K.grass(x, y)); return; }
        const nearRoad = D4.some(([dx, dy]) => isPortRoad(x + dx, y + dy)), nearBusy = D4.some(([dx, dy]) => busy.has((x + dx) + ',' + (y + dy))), F = K.frame(S, x, y, K.facing(x, y), SC), H = K.frame(S, x, y, K.facing(x, y), HAUS), q = (k) => r(100 + k), g = r(6);
        const green = () => K.lot(G, S, x, y, K.weighted([['park', 5], ['grove', 4], ['meadow', 5], ['allot', 1.5], ['orchard', 1], ['playground', .5]], r(7)));
        if (!nearRoad || (nearBusy && g < .3)) { if (st === 'container') { pave(base[st]); stack(F, q, true); } else green(); return; }
        if (st === 'gracht') { if (g < .9) { pave(base[st]); if (g < .8) gracht(H, q); else market(F, q); } else green(); }
        else if (st === 'speicher') { if (g >= .8 && g < .9) { green(); return; } pave(base[st]); if (g < .68) speicher(H, q); else if (g < .8) crates(F, q); else gracht(H, q); }
        else if (st === 'fischer') { if (g < .74) { pave(K.grass(x, y)); fischer(H, q); } else green(); }
        else { pave(base[st]); if (g < .74) stack(F, q, true); else if (g < .87) mast(F, 0, 0); else B.warehouse(H, q); }
      };
      if (c === 'p') { // Marktplatz: Pflaster, in der Mitte ein Brunnen, ringsum Stände
        pave((x + y) % 2 ? '#d8c6a4' : '#d1be9b'); const F = K.frame(S, x, y), q = (k) => r(100 + k);
        if (portAt(x - 1, y) === 'p' && portAt(x + 1, y) === 'p' && portAt(x, y - 1) === 'p' && portAt(x, y + 1) === 'p') { F.cyl(0, 0, 0, .34, .07, '#cfc6b4', 12, '#6cc7ee'); F.cyl(0, .07, 0, .05, .2, '#cfc6b4', 8); F.cyl(0, .26, 0, .13, .03, '#cfc6b4', 10, '#6cc7ee'); } else if (r(1) < .7) market(F, q); else K.trees(S, x, y, 1, q);
      } else if (c === 'g') K.lot(G, S, x, y, 'park'); else if (c === ',') pave('#b9b2a4'); else if (c === '.') plot();
      for (const [dx, dy] of wet) {
        T.box(dx * .47, 0, dy * .47, dx ? .06 : 1, .018, dy ? .06 : 1, '#d9d2c3');
        if (c !== '#' && r(20 + dx + 2 * dy) < .4) { const F = K.frame(S, x, y); F.cyl(dx * .4, 0, dy * .4, .025, .05, '#3a3f47', 6); } // Poller
        if (st === 'gracht' && c !== '#' && r(30 + dx + 2 * dy) < .3) { const F = K.frame(S, x, y), lx = dx * .4 + (dy ? .3 : 0), lz = dy * .4 + (dx ? .3 : 0); F.cyl(lx, 0, lz, .011, .3, '#24433a', 5); glow(1 / 255, () => F.box(lx, .3, lz, .045, .055, .045, '#fff3b0')); F.cone(lx, .355, lz, .04, .035, '#24433a', 4); K.lamp(F.T(lx, .3, lz)); }
      }
    }
    // Schräge Ufer: Wo zwei Kaimauern im Winkel zusammenstoßen, füllt ein Dreieck die Ecke
    for (const [x, y] of portTiles('~')) {
      // Einspringende Ecken am Strand mit Sand füllen, damit das Ufer nicht zackig wird
      { const w = portAt(x - 1, y), e = portAt(x + 1, y), n = portAt(x, y - 1), o = portAt(x, y + 1), dry = (c) => c && c !== '~', dx = dry(e) ? 1 : -1, dy = dry(o) ? 1 : -1;
        if (portAt(x, y) === '~' && dry(w) !== dry(e) && dry(n) !== dry(o) && [w, e, n, o].includes('s')) {
          const a = sandCorner(x + dx * .5, y + dy * .5), b = sandCorner(x + dx * .5, y - dy * .5), c = sandCorner(x - dx * .5, y + dy * .5); G.tri(...(dx * dy > 0 ? [a, b, c] : [a, c, b]), '#e7d5a4'); continue;
        } }
      const q = portCorner(x, y); if (!q) continue; const [dx, dy] = q, st = style[portDistrict(x, y)], a = [x + dx * .5, y - dy * .5], b = [x - dx * .5, y + dy * .5], c = [x + dx * .5, y + dy * .5], o = dx * dy > 0;
      const tri = (h, col, A = a, B = b, C = c) => { const p = [A, B, C].map(([u, v]) => [u, h, v]); if (o) G.tri(p[0], p[1], p[2], col); else G.tri(p[1], p[0], p[2], col); }, wallAt = (h0, h1, k, col) => { const A = [a[0] - dx * k, a[1] - dy * k], B = [b[0] - dx * k, b[1] - dy * k], [L, R] = o ? [B, A] : [A, B]; G.quad([L[0], h0, L[1]], [R[0], h0, R[1]], [R[0], h1, R[1]], [L[0], h1, L[1]], col); G.quad([R[0], h0, R[1]], [L[0], h0, L[1]], [L[0], h1, L[1]], [R[0], h1, R[1]], col); };
      tri(0, st === 'container' ? base[st] : K.grass(x, y)); wallAt(SEA - .12, .018, 0, wall); wallAt(SEA - .02, SEA + .025, .003, wall2);
      const e = .045, A2 = [a[0], a[1] + dy * e * 1.4], B2 = [b[0] + dx * e * 1.4, b[1]]; { const P4 = [a, b, B2, A2].map(([u, v]) => [u, .018, v]); G.quad(...(o ? P4 : P4.reverse()), '#d9d2c3'); }
      const m = [x + dx * .25, y + dy * .25]; if (st !== 'container' && hxy(x, y, 61) < .55) K.tree(K.frame(S, m[0], m[1], 0, 1), 0, 0, (k) => hxy(x, y, 62 + k), hxy(x, y, 60) < .4 ? 'bush' : 'round');
    }
    // Wahrzeichen
    { const F = K.frame(S, LIGHT.x, LIGHT.y); F.cyl(0, SEA - .12, 0, 1.56, .16, wall2, 18, wall2, 1.48); F.cyl(0, SEA - .1, 0, 1.45, .106 - SEA, wall, 18, '#b9b2a4'); } // runde Mole
    lighthouse(K.frame(S, LIGHT.x, LIGHT.y, 0, 1.25));
    for (const C of CRANES) crane(K.frame(S, C.x, C.y, 0, 1.15), C);
    for (const [x, y] of portTiles(',')) if (portDistrict(x, y) === 'container' || x === PORT.x0 + 30) for (const s of [-.29, .29]) K.frame(G, x, y).box(s, 0, 0, .03, .006, 1, '#5c6066');
    { // Riesenrad: zwei Böcke mit Achse und Podest, das Rad selbst dreht sich in animate()
      const F = K.frame(S, WHEEL.x, WHEEL.y - .3, 0, 1);
      for (const z of [-.24, .24]) { for (const q of [-1, 1]) { bar(F, [q * .56, 0], [0, AXLE], z, .06, .05, '#f4f1ea'); F.box(q * .56, 0, z, .16, .035, .14, '#8a929b'); } bar(F, [-.33, .5], [.33, .5], z, .035, .035, '#e8e4da'); }
      hoop(F, 0, .075, -.28, .28, '#d9382c', 12, AXLE);
      F.box(0, 0, 0, .5, .05, .3, '#a8714e'); F.box(0, 0, .5, .4, .16, .12, '#2f6fd6', '#ffffff');
    }
    // Hausboote liegen am Ring, wo keine Brücke ist
    let n = 0;
    for (const [x, y] of portTiles('~')) {
      if (n >= 13 || hxy(x, y, 3) > .5 || x > PORT.x0 + 26 || y > PORT.y0 + 17 || y < PORT.y0 + 5) continue;
      const side = D4.find(([dx, dy]) => portAt(x + dx, y + dy) === '.' && portAt(x + dy, y + dx) === '~' && portAt(x - dy, y - dx) === '~'); if (!side || (Math.abs(x - PORT.x0 - 9) < 1)) continue;
      const [dx, dy] = side; houseboat(K.frame(S, x + dx * .33, y + dy * .33, dx ? Math.PI / 2 : 0, 1), (k) => hxy(x, y, 50 + k)); n++;
    }
    // Fischkutter am Möwenkai
    for (const [x, y, rot] of [[8.6, 24, 0], [8.6, 27, 0], [21.4, 26.5, 0], [21.4, 29, 0]]) cutter(K.frame(S, PORT.x0 + x, PORT.y0 + y, rot), (k) => hxy(x * 10, y, k));
    fields(S, G); country(S, G);
  }
  function market(F, r) { F.box(0, 0, 0, .96, .006, .96, '#dcc9a6'); for (let i = 0; i < 4; i++) { const x = i % 2 ? .23 : -.23, z = i < 2 ? -.23 : .23, c = pick(['#d9483b', '#2f6fd6', '#f2a531', '#3aa365'], r(i)); F.box(x, 0, z, .26, .09, .15, '#a8714e'); for (let k = 0; k < 4; k++) F.box(x - .09 + k * .06, .09, z, .045, .025, .11, pick(['#e8473f', '#f2c14e', '#ff9fc0', '#ffffff', '#c58bf0'], r(10 + i * 4 + k))); for (const s of [-.12, .12]) F.box(x + s, 0, z + .07, .012, .24, .012, '#e8e4da'); F.box(x, .24, z, .3, .02, .22, c, c); F.box(x, .262, z, .1, .004, .222, '#ffffff'); } }
  function crates(F, r) { for (let i = 0; i < 7; i++) { const h = .09 + r(i) * .05, x = -.32 + (i % 4) * .21, z = i < 4 ? -.2 : .12; F.box(x, 0, z, .15, h, .15, pick(['#c99a5b', '#b98257', '#a8714e'], r(10 + i))); if (r(20 + i) < .4) F.box(x + .01, h, z, .11, .08, .11, '#c99a5b'); } F.cyl(.36, 0, .2, .06, .11, '#7a5236', 8, '#c99a5b'); F.cyl(.28, 0, .33, .06, .11, '#7a5236', 8, '#c99a5b'); }
  function cutter(F, r) { const c = pick(['#2f6fd6', '#d9483b', '#3f8a6a', '#24406b'], r(1)); F.box(0, SEA - .02, 0, .26, .1, .62, c, '#c9a77c'); F.box(0, SEA, .35, .16, .09, .1, c, '#c9a77c'); F.box(0, SEA + .08, -.14, .17, .15, .18, '#ffffff', '#d9764a'); glow(.4, () => F.box(0, SEA + .15, -.048, .13, .05, .005, P.win)); F.cyl(0, SEA + .08, .1, .012, .42, '#c9a77c', 4); F.box(0, SEA + .34, .16, .012, .012, .24, '#c9a77c'); F.cyl(0, SEA + .23, -.14, .01, .16, '#8a929b', 4); }

  /* ---------- Landstraße nach Funkelfurt ---------- */
  // Stelle neben der Landstraße auf Höhe y im Abstand o zur Mitte (s = Seite: 1 Osten, -1 Westen)
  function beside(y, s, o) {
    const i = Math.max(1, COUNTRY.findIndex((p) => p[1] >= y)), a = COUNTRY[i - 1], b = COUNTRY[i], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), k = (y - a[1]) / dz, nx = dz / l * s, nz = -dx / l * s;
    return [a[0] + dx * k + nx * o, y + nz * o, nx, nz];
  }
  const WALK = .44; // Mitte des Gehwegs
  function country(S, G) {
    const y0 = GATES[0][1] + .48, y1 = GATES[1][1] - .48, way = [[GATES[0][0], y0], ...COUNTRY.filter((p) => p[1] > y0 + .3 && p[1] < y1 - .3), [GATES[1][0], y1]], N = way.length;
    const at = ribbon(G, way, [0, 1]);
    const SIGNS = [[4, 1], [N - 5, -1]]; // Wegweiser an den Stadttoren, rechts für alle, die ankommen
    // Allee, Kilometersteine und Laternen an den Ortsausgängen
    for (let i = 3; i < N - 2; i += 2) for (const s of [1, -1]) {
      const p = at(i, s * (.85 + hxy(i, s + 3, 4) * .12), 0); if (hxy(i, s + 5, 9) < .12 || umlandDist(p[0], p[2], 2) < .9 || SIGNS.some(([j, q]) => Math.abs(i - j) < 2 && q === -s) || STOPS.some((v) => p[2] > v.y0 - .6 && p[2] < v.y1 + .6)) continue;
      K.tree(K.frame(S, p[0], p[2], 0, 1.35, -.03), 0, 0, (k) => hxy(i, s * 3 + k + 9, 81), 'round');
    }
    STOPS.forEach((v, i) => roadside(S, G, v, i));
    for (let i = 8; i < N - 4; i += 16) { const p = at(i, -.62, -.03); if (STOPS.some((v) => p[2] > v.y0 - 1.2 && p[2] < v.y1 + 1.2)) continue; const F = K.frame(S, p[0], p[2], 0, 1, -.03); F.box(0, 0, 0, .07, .13, .05, '#f1ece0'); F.box(0, .1, 0, .075, .035, .055, '#d9382c'); }
    const next = (i, s, o) => { const p = at(i, 0, 0), q = at(i, -s, 0), nx = q[0] - p[0], nz = q[2] - p[2]; return [p[0] + nx * o, p[2] + nz * o, nx, nz]; };
    for (const i of [2, 6, N - 3, N - 7]) streetLamp(S, next(i, 1, WALK));
    for (const [i, s] of SIGNS) roadSign(S, next(i, s, .78), .42, .18, .2, [[.1, .3], [.04, .2]]);
  }
  // Eckpunkt eines Strandfelds: zum Wasser hin fällt der Sand ab und schwingt unregelmäßig hinaus, an Land schließt er bündig an
  function sandCorner(x, y) {
    let u = 0, v = 0, land = false; for (const a of [-.5, .5]) for (const b of [-.5, .5]) { const c = portAt(x + a, y + b); if (!c || c === '~') { u += a; v += b; } else if (c !== 's') land = true; }
    const l = Math.hypot(u, v); if (land || !l) return [x, land ? -.012 : -.05, y];
    const k = (.3 + .25 * hxy(Math.round(x + .5), Math.round(y + .5), 77)) / l; return [x + u * k, SEA - .05, y + v * k];
  }
  /* ---------- Umland: Wiesen, Felder und Gehölze rund um Hafen und Landstraße, mit den Bausteinen der Stadt ---------- */
  function fields(S, G) {
    const near = (x, y) => Math.min(portOut(x, y), countryDist(x, y)), inside = new Map(), is = (x, y) => inside.has(x + ',' + y);
    for (let y = 64; y < PORT.y0 + PORT.h + 12; y++) for (let x = PORT.x0 - 14; x < PORT.x0 + PORT.w + 14; x++) {
      if (portAt(x, y) !== null || K.inCity(x, y)) continue;
      const d = near(x, y); if (d < 9.5 + Math.sin(x * .7 + y * .3) * 1.6 + Math.sin(y * .9 - x * .4) * 1.4 && terrainAt(x, y) > .03) inside.set(x + ',' + y, d);
    }
    for (const [k, d] of inside) {
      const [x, y] = k.split(',').map(Number), r = (q) => hxy(x, y, q), road = Math.min(countryDist(x, y), umlandDist(x, y, 2)), village = STOPS.some((v) => y > v.y0 - 1.5 && y < v.y1 + 1.5) && road < 6;
      const edge = [-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => !is(x + dx, y + dy) && portAt(x + dx, y + dy) === null && !K.inCity(x + dx, y + dy)));
      if (edge || village || road < 1.6 || r(5) < smooth(5, 10, d) * .7) {
        // Rasen, am äußeren Rand taucht er ins Gelände ein
        const h = (cx, cy) => ([[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([dx, dy]) => !is(cx + dx, cy + dy) && portAt(cx + dx, cy + dy) === null && !K.inCity(cx + dx, cy + dy)) ? -.05 : Math.min(countryDist(cx - .5, cy - .5), umlandDist(cx - .5, cy - .5, 2)) < .88 ? -.03 : 0);
        G.quad([x - .5, h(x, y + 1), y + .5], [x + .5, h(x + 1, y + 1), y + .5], [x + .5, h(x + 1, y), y - .5], [x - .5, h(x, y), y - .5], K.grass(x, y));
        if (edge && r(8) < .4 && umlandDist(x, y, 2) > 1.5) K.trees(S, x, y, 1, (q) => r(40 + q)); continue;
      }
      K.lot(G, S, x, y, K.weighted([['meadow', 34], ['grove', 18], ['crop', 9], ['pasture', 6], ['orchard', 5], ['hay', 4], ['park', portOut(x, y) < 3 ? 10 : 0], ['allot', 2], ['farmhouse', 1.2], ['house', 1.5]], r(9)));
    }
  }
  // Straßendorf: Häuser zu beiden Seiten der Landstraße, dahinter Kirche, Höfe und Felder
  function roadside(S, G, v, no) {
    const seg = (y) => { const i = COUNTRY.findIndex((p) => p[1] >= y); return [COUNTRY[i - 1], COUNTRY[i]]; }, roadX = (y) => { const [a, b] = seg(y); return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]); }, wide = (y) => { const [a, b] = seg(y); return Math.min(2.4, Math.hypot(1, (b[0] - a[0]) / (b[1] - a[1]))); }, r = (k) => hxy(no + 3, k, 141), homes = ['house', 'farmhouse', 'timber', 'cafe', 'lhouse', 'house', 'barn', 'timber'];
    const homesAt = []; let n = 0; const { lots, pads } = VILLAGES.find((q) => q.name === v.name), free = (x, y, d = 1.2) => [...lots, ...pads].every(([a, b]) => Math.hypot(a - x, b - y) > d);
    for (const [x, y] of [...lots, ...pads]) homesAt.push([x, y]);
    for (let y = v.y0; y < v.y1; y += 1.28) for (const s of [-1, 1]) {
      const k = n++, x = roadX(y) + s * (1.2 * wide(y)); if (!free(x, y)) continue; homesAt.push([x, y]); const F = K.frame(S, x, y, s < 0 ? Math.PI / 2 : -Math.PI / 2, HAUS), g = K.frame(G, x, y); g.box(0, -.05, 0, 1.12, .055, 1.1, shade(K.grass(40, 40), 1.02 + r(k) * .06));
      const kind = k === 4 ? 'inn' : k === 7 ? 'shop' : pick(homes, r(20 + k)); (B[kind] || B.house)(F, (j) => r(100 + k * 31 + j));
      if (k % 3 === 0) streetLamp(S, beside(y + .64, s, WALK));
      if (r(60 + k) < .75) { // zweite Reihe: Höfe und Felder
        const x2 = x + s * 1.45, h = K.frame(G, x2, y); if (k === 5 || !free(x2 + s * .5, y, 1.7) || (s > 0 && Math.abs(y - v.y0 - 3.2) < 1.6)) continue; // neben der Kirche bleibt es frei
        if (r(80 + k) < .4) { h.box(0, -.05, 0, 1.12, .055, 1.1, shade(K.grass(40, 40), 1.04)); (B[pick(['farmhouse', 'barn', 'stable', 'house'], r(90 + k))] || B.house)(K.frame(S, x2, y, 0, HAUS), (j) => r(900 + k * 17 + j)); }
        else { const c = pick(['#e9c46a', '#9fc76b', '#d9c27a', '#7fb552'], r(95 + k)); h.box(s * .5, -.05, 0, 2.2, .06, 1.1, '#8b6a3e'); for (let j = 0; j < 7; j++) h.box(s * .5, .01, -.48 + j * .16, 2.1, .045, .085, c); }
      }
    }
    const y = v.y0 + 3.2, x = roadX(y) + 1.65 + 1.2 * wide(y); K.frame(G, x, y).box(0, -.05, 0, 1.5, .055, 1.5, shade(K.grass(40, 40), 1.05)); B.church(K.frame(S, x, y, 0, 1.5), (j) => r(700 + j));
    // Ortsschilder: so weit vor dem Dorf, dass sie frei vor keinem Haus stehen
    for (const [start, s] of [[v.y0 - .6, -1], [v.y1 + .6, 1]]) {
      let y = start, p = beside(y, s, .74); while (homesAt.some(([hx, hy]) => Math.hypot(hx - p[0], hy - p[1]) < 1.35) || umlandDist(p[0], p[1], 2) < .8) { y += s * .1; p = beside(y, s, .74); }
      roadSign(S, p, .36, .13, .16, [[.05, .24]]);
    }
    for (let i = 0; i < 14; i++) { const yy = v.y0 + r(300 + i) * (v.y1 - v.y0), s = i % 2 ? 1 : -1; K.trees(S, roadX(yy) + s * (4.4 + r(320 + i) * 1.4), yy, 1, (j) => r(400 + i * 40 + j)); }
  }

  /* ---------- Bewegtes ---------- */
  let L = null;
  const geo = (fn) => { const M = new K.Mesher(), F = K.frame(M, 0, 0); fn(F, M); return K.mesh(M); };
  // Containerschiff: Rumpf und eine Reihe Container. Dieselben Schiffe fahren in planet-reise.js über die Meere
  function hull(F) {
    F.box(0, SEA - .04, -.2, .92, .26, 5.2, '#24406b', '#8c3f35'); F.box(0, SEA - .04, 2.55, .62, .28, .4, '#24406b', '#8c3f35'); F.box(0, SEA - .02, 2.82, .3, .3, .25, '#24406b', '#8c3f35'); F.box(0, SEA - .035, -.2, .93, .05, 5.21, '#b8322a');
    F.box(0, .06, -2.3, .84, .62, .42, '#ffffff', '#e8e4da'); for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) glow(.08 + hxy(i, k, 5) * .85, () => { F.box(-.33 + k * .13, .14 + i * .13, -2.086, .07, .06, .005, P.win); if (k < 3) F.box(.423, .14 + i * .13, -2.42 + k * .12, .005, .06, .06, P.win); });
    F.box(0, .68, -2.3, .96, .06, .2, '#ffffff'); F.cyl(0, .68, -2.42, .09, .22, '#d9483b', 8); F.cyl(0, .06, 2.7, .015, .4, '#ffffff', 4); glow(.012, () => F.box(0, .46, 2.7, .03, .03, .03, '#e8473f')); glow(.005, () => F.box(0, .78, -2.18, .04, .04, .04, '#fff3b0'));
  }
  function deckRow(F, z, no, oz = 0) { for (let x = 0; x < 4; x++) { const n = 1 + Math.floor(hxy(x, z + no * 9, 8) * 3.4); for (let l = 0; l < n; l++) { const c = BOX[Math.floor(hxy(x, (z + no * 9) * 5 + l, 11) * BOX.length)]; F.box(-.315 + x * .21, .06 + l * .115, oz, .2, .11, .42, c, shade(c, 1.1)); } } }
  const cargo = (F, no) => { hull(F); for (let z = 0; z < 9; z++) deckRow(F, z, no, -1.8 + z * .46); };
  function animate(scene) {
    K.dispose(L?.g); const g = new THREE.Group(); L = { g, sails: [], cranes: [], cabins: [] };
    // Leuchtfeuer: zwei Lichtkegel, die nachts um den Turm laufen
    const beam = new THREE.BufferGeometry(), pos = [], a = [];
    for (const s of [1, -1]) for (const [w, h] of [[.8, 0], [0, .5]]) for (const e of [1, -1]) { // zu den Rändern und nach außen hin weich
      const at = (d, k) => [s * d, h * k * d / 9, w * k * d / 9], add = (...l) => { for (const [d, k, v] of l) { pos.push(...at(d, k)); a.push(v); } };
      add([0, 0, 1], [3, e, 0], [3, 0, .45]); add([3, 0, .45], [3, e, 0], [9, e, 0]); add([3, 0, .45], [9, e, 0], [9, 0, 0]);
    }
    beam.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); beam.setAttribute('color', new THREE.Float32BufferAttribute(a.flatMap((v) => [1, .93, .7, v]), 4));
    L.beam = new THREE.Mesh(beam, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    L.beam.position.set(LIGHT.x, 1.66 * 1.25, LIGHT.y); L.beam.renderOrder = 5; g.add(L.beam);
    // Riesenrad
    L.wheel = geo((F) => {
      for (const z of [-.12, .12]) { hoop(F, .975, 1.015, z - .014, z + .014, '#ffffff', 48); hoop(F, .565, .59, z - .01, z + .01, '#e8e4da', 36); hoop(F, 0, .11, z - .02, z + .02, '#d9382c', 12); }
      for (let i = 0; i < 12; i++) {
        const b = i / 12 * 6.283, at = (r) => [Math.cos(b) * r, Math.sin(b) * r], [x, y] = at(1);
        for (const z of [-.12, .12]) bar(F, at(.09), at(.985), z, .02, .016, i % 2 ? '#e8e4da' : '#d9382c');
        F.box(x, y - .01, 0, .02, .02, .24, '#8a929b'); glow(.1 + (i % 4) * .1, () => F.box(x, y - .022, .139, .045, .045, .01, '#fff3b0'));
      }
    });
    L.wheel.position.set(WHEEL.x, AXLE, WHEEL.y - .3); g.add(L.wheel);
    for (let i = 0; i < 12; i++) { const c = BOX[i % BOX.length], m = geo((F) => { F.box(0, -.17, 0, .13, .1, .15, c, '#ffffff'); F.box(0, -.07, 0, .015, .07, .015, '#8a929b'); glow(.15 + (i % 3) * .1, () => F.box(0, -.12, .077, .09, .04, .004, P.win)); }); g.add(m); L.cabins.push(m); }
    // Containerschiff
    L.ship = geo(hull);
    L.load = []; for (let z = 0; z < 9; z++) { const m = geo((F) => deckRow(F, z, 0)); m.position.set(0, 0, -1.8 + z * .46); L.ship.add(m); L.load.push(m); }
    g.add(L.ship); 
    // Kranläufer mit Container
    for (const C of CRANES) { const c = BOX[(C.k * 2 + 1) % BOX.length], m = geo((F) => { F.box(0, 1.17, 0, .14, .06, .2, '#3a3f47'); }), box = geo((F) => { F.box(0, 0, 0, .2, .11, .44, c, shade(c, 1.1)); F.box(0, .11, 0, .16, .03, .3, '#f2c14e'); }), rope = geo((F) => { for (const z of [-.08, .08]) F.box(0, 0, z, .008, 1, .008, '#2a2e35'); }); g.add(m, box, rope); L.cranes.push({ C, m, box, rope }); }
    // Rundfahrtboote auf dem Ring, flach genug für die Brücken, dazu Segler draußen
    L.tours = [0, 1].map((i) => { const m = geo((F) => { F.box(0, SEA - .02, 0, .2, .055, .56, i ? '#d9483b' : '#24406b', '#c9a77c'); F.box(0, SEA + .035, -.02, .16, .055, .42, '#9fd0e0', '#e8f4f8'); glow(.05, () => { F.box(.081, SEA + .045, -.02, .004, .03, .36, P.win); F.box(-.081, SEA + .045, -.02, .004, .03, .36, P.win); }); }); g.add(m); return { m, u: i * .5 }; });
    L.ring = Array.from({ length: 160 }, (_, i) => { const [x, y] = ringAt(i / 160 * 2 * Math.PI); return [PORT.x0 + x, PORT.y0 + y]; });
    for (let i = 0; i < 5; i++) { const m = K.boat(i); m.scale.setScalar(2.2); g.add(m); L.sails.push({ m, c: [[34, 147], [44, 152], [22, 134], [20, 122], [54, 146]][i], r: [5, 6, 3.5, 3, 4][i], w: .05 + i * .006, o: i * 1.7 }); }
    L.gulls = new THREE.InstancedMesh(K.birdGeo(), new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide, flatShading: true }), 14); L.gulls.frustumCulled = false; g.add(L.gulls);
    scene.add(g); step(performance.now() / 1000, 0, 0, true);
  }
  // Weg des Schiffs: vom offenen Meer durch das Hafenbecken an den Kai und wieder hinaus
  const berth = { x: PORT.x0 + 38.2, z: PORT.y0 + 27.5 }, wayIn = new THREE.CatmullRomCurve3([[66, 171], [66, 158], [65, 148], [64.6, 140], [berth.x, 137], [berth.x, berth.z]].map(([x, z]) => new THREE.Vector3(x, 0, z))), O = new THREE.Object3D(), V = new THREE.Vector3(), U = new THREE.Vector3();
  const soft = (k) => k * k * (3 - 2 * k), { CYC, IN, STAY } = SHIP;
  function step(t, dt, lights, seen) {
    if (!L) return; L.g.visible = seen; if (!seen) return;
    L.beam.material.opacity = Math.min(1, lights * 1.8) * .3; L.beam.visible = lights > .02; L.beam.rotation.y = -t * .7;
    L.wheel.rotation.z = t * .12; L.cabins.forEach((m, i) => { const a = i / 12 * 6.283 + t * .12; m.position.set(WHEEL.x + Math.cos(a), AXLE + Math.sin(a), WHEEL.y - .3); });
    // Schiff: einlaufen (Bug voran), löschen und laden, rückwärts wieder hinaus
    const u = (t + SHIP.T0) % CYC, k = u < IN ? soft(u / IN) : u < IN + STAY ? 1 : 1 - soft(Math.min(1, (u - IN - STAY) / IN)); L.ship.visible = u < SHIP.PORT;
    wayIn.getPoint(k, V); wayIn.getTangent(k, U); L.ship.position.set(V.x, Math.sin(t * .9) * .006, V.z); L.ship.rotation.y = Math.atan2(U.x, U.z);
    const docked = u > IN && u < IN + STAY, done = docked ? (u - IN) / STAY : u <= IN ? 0 : 1; L.load.forEach((m, i) => { const f = i / 9 * .45; m.visible = !(done > f && done < f + .5); });
    for (const { C, m, box, rope } of L.cranes) {
      const s = C.west ? -1 : 1, q = (t * .085 + C.k * .27) % 1, busy = C.k === 3 ? 1 : docked ? 1 : 0, out = busy ? .5 - .5 * Math.cos(q * 6.283) : .1, low = busy ? Math.pow(Math.abs(Math.cos(q * 6.283)), 10) : 0;
      const x = C.x + s * 1.15 * (.15 + out * 1.5), top = 1.32, y = .95 - low * (.95 - (out > .5 ? .35 : .02)); m.position.set(x, .17, C.y); box.position.set(x, y, C.y); rope.position.set(x, y + .12, C.y); rope.scale.y = Math.max(.01, top - y - .12);
    }
    for (const b of L.tours) { b.u = (b.u + dt * .0085) % 1; const f = b.u * 160, i = Math.floor(f), w = f - i, p = L.ring[i % 160], q = L.ring[(i + 1) % 160], n = L.ring[(i + 5) % 160], l = L.ring[(i + 156) % 160]; b.m.position.set(p[0] + (q[0] - p[0]) * w, 0, p[1] + (q[1] - p[1]) * w); b.m.rotation.y = Math.atan2(n[0] - l[0], n[1] - l[1]); }
    for (const S of L.sails) { const a = S.o + t * S.w; S.m.position.set(S.c[0] + Math.cos(a) * S.r, SEA + .06 + Math.sin(t + S.o) * .01, S.c[1] + Math.sin(a) * S.r * .6); S.m.rotation.set(0, Math.atan2(-Math.sin(a) * S.r, Math.cos(a) * S.r * .6), Math.sin(t * .8 + S.o) * .06); }
    for (let i = 0; i < 14; i++) { const c = i < 7 ? [LIGHT.x, LIGHT.y - 1] : [PORT.x0 + 17, PORT.y0 + 26], a = t * (.35 + (i % 4) * .06) + i * 2.1, r = 1.2 + (i % 5) * .55; O.position.set(c[0] + Math.cos(a) * r, 1.3 + (i % 3) * .35 + Math.sin(t * .6 + i) * .15, c[1] + Math.sin(a) * r); O.rotation.set(0, -a, .25); O.scale.set(.8, .8 * (.4 + Math.sin(t * 7 + i) * .9), .8); O.updateMatrix(); L.gulls.setMatrixAt(i, O.matrix); }
    L.gulls.instanceMatrix.needsUpdate = true;
  }
  return { fill, customer, cargo, animate, step, drop() { K.dispose(L?.g); L = null; } };
}
