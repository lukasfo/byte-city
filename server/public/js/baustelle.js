/*
 * Byte City – Großbaustelle: Hier entsteht die nächste Stadt, Ährenfeld. Kulisse auf einer Region mit dem Status 'bau', Kunden gibt es
 * noch nicht. Alles steht in einem eigenen Raster um die Mitte der Region, stretch() setzt es an seinen Ort auf dem Planeten.
 * Werkzeug (Netze, Häuser, Farben) kommt als K aus map3d.js.
 */
import * as THREE from 'three';
import { BALL, REGIONS, SITE_R, dirOf, toWorld, mapAt } from './planet-gelaende.js';
import { HAUS } from './bauweise.js';
import { windowsOf, lightPoints } from './planet-licht.js';

const REGION = REGIONS.find((r) => r.status === 'bau');
const DIR = dirOf(REGION.lat, REGION.lon), [OX, OZ] = mapAt(toWorld(DIR));
// Mitte der Baustelle in Feldern der Stadtkarte
export const SITE = { name: REGION.name, x: OX + (REGIONS[0].w - 1) / 2, y: OZ + (REGIONS[0].h - 1) / 2 };

const STEEL = '#8a929b', DARK = '#3a3f47', YELLOW = '#f2b632', ORANGE = '#f0672c', WHITE = '#f3f5f7', SOIL = '#a98660', CONCRETE = '#c9c6bd', BRICK = '#b8694a', WOOD = '#b98257', GRAVEL = '#b9ad98';
const FONT = { H: '101101111101101', I: '111010010010111', E: '111100111100111', R: '110101110101101', N: '110101101101101', T: '111010010010010', S: '111100111001111', F: '111100110100100', L: '100100100100111', D: '110101101101110', Ä: '101010101111101' };
// Halbe Breite und Tiefe der Baustelle
const WX = 11, WZ = 8;
const STREETS = [[-WX - 5, 3, 0, 0], [0, 0, -6, 6], [-6, -6, 0, 5]]; // fertige Straßen: x von, x bis, z von, z bis
const TRACKS = [[4, 9, 0, 0], [6, 6, -5, 0]]; // nur geschottert
const HOUSES = [[-8, -1.1], [-4.6, -1.1], [-3.1, -1.1], [-7.2, 2, 1], [-4.8, 3.6, 3]]; // schon bezogen: x, z, Vierteldrehungen
const SHELLS = [[-1.5, -1.2, 2], [1.4, -1.2, 2], [1.4, 1.4, 1], [2.9, 1.4, 2], [-1.6, 3.4, 1], [1.4, 4.2, 1]]; // Rohbauten: x, z, Stockwerke
const PITS = [[3.6, -2.2], [7.6, -2], [7.6, -4], [4.4, 2.6]]; // Baugruben mit Fundament
const CRANES = [{ x: 2.9, z: -.75, h: 2.7, r: 2.3, turn: .4, speed: .11 }, { x: -.8, z: 5.1, h: 2.2, r: 1.9, turn: 2.4, speed: -.09 }];
const DIG = [6.9, -3], LANE = [-WX - 4, 2.4]; // Bagger, Strecke der Kipper

// Setzt ein flaches Netz an die Stelle x, z der Karte: quer zur Kartenmitte dehnen, das Biegen staucht es wieder zurück (wie doerfer.js)
function stretch(mid, y) {
  const a = Math.hypot(OX, OZ) / BALL, k = a / Math.sin(a), u = OX / a / BALL, t = OZ / a / BALL;
  return new THREE.Matrix4().makeTranslation(mid.x + OX, y, mid.y + OZ).multiply(new THREE.Matrix4().set(u * u + k * t * t, 0, u * t * (1 - k), 0, 0, 1, 0, 0, u * t * (1 - k), 0, t * t + k * u * u, 0, 0, 0, 0, 1));
}

export function createSite(K) {
  const { hxy, shade, B } = K, r = (a, b) => hxy(a, b, 733);

  function ground(G) {
    const F = K.frame(G, 0, 0);
    // Offener Boden mit weichem, unruhigem Rand, in Ringen, damit er der Krümmung folgt. Außen läuft er flach ins Gras
    const N = 72, RINGS = 12, at = (i, k) => { const a = i / N * 6.2832, w = (1 + .06 * Math.sin(3 * a + 1) + .045 * Math.sin(5 * a + 2) + .025 * Math.sin(13 * a)) * Math.min(1, k / RINGS) + (k > RINGS ? .03 : 0); return F.T(Math.cos(a) * WX * w, k > RINGS ? -.05 : .01, Math.sin(a) * WZ * w); };
    for (let k = 0; k <= RINGS; k++) for (let i = 0; i < N; i++) G.quad(at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), at(i, k), shade(SOIL, .985 + r(i % N, k + 50) * .03));
    // Straßen Feld für Feld, damit sie der Krümmung folgen
    const each = ([x0, x1, z0, z1], fn) => { for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) fn(x, z, x1 > x0); };
    for (const s of STREETS) each(s, (x, z, along) => { F.box(x, -.04, z, along ? 1 : .72, .058, along ? .72 : 1, '#5b6069'); if (r(x, z) > .05) F.box(x, .018, z, along ? .3 : .035, .002, along ? .035 : .3, '#f4f1e6'); });
    for (const s of TRACKS) each(s, (x, z, along) => F.box(x, -.04, z, along ? 1 : .66, .056, along ? .66 : 1, shade(GRAVEL, .95 + r(x, z) * .1)));
    for (const [x, z] of HOUSES) F.box(x, -.04, z, 1.05, .056, 1.05, '#8fc063');
    // Kornfelder rundherum: Daher kommt der Name
    for (const [x, z, w, d] of [[-8, -9.6, 5, 2], [-1.5, -10.4, 6, 2], [6, -9.8, 5, 2], [-9, 9.6, 5, 2], [-2, 10.6, 6, 2], [6, 10, 5, 2], [13.6, -3, 2, 5], [13.8, 4, 2, 5]]) for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) {
      const px = x - (w - 1) / 2 + i, pz = z - (d - 1) / 2 + j; F.box(px, -.04, pz, 1, .055, 1, '#8b6a3e'); for (let q = 0; q < 5; q++) F.box(px, .015, pz - .4 + q * .2, 1, .05 + r(px * 3, pz * 5 + q) * .02, .13, q % 2 ? '#e9c46a' : '#dfb552');
    }
  }
  function shell(S, x, z, n) { // Rohbau: Mauerwerk mit leeren Fensteröffnungen, davor das Gerüst
    const F = K.frame(S, x, z, 0, HAUS), fh = .17, w = .56, d = .42;
    F.box(0, -.02, 0, w + .08, .04, d + .08, CONCRETE);
    for (let i = 0; i < n; i++) {
      F.box(0, .02 + i * fh, 0, w, fh - .02, d, shade(BRICK, .96 + i * .05)); F.box(0, i * fh + fh, 0, w + .03, .02, d + .03, CONCRETE);
      for (const u of [-.17, 0, .17]) F.box(u, .06 + i * fh, d / 2, .08, .09, .006, DARK); for (const v of [-.1, .1]) F.box(w / 2, .06 + i * fh, v, .006, .09, .08, DARK);
    }
    if (n > 1) for (const u of [-.24, -.08, .08, .24]) F.box(u, n * fh + .02, 0, .018, .12, .018, WOOD); // Dachstuhl
    if (n > 1) F.box(0, n * fh + .14, 0, w, .018, .02, WOOD);
    K.scaffold(F, () => 0);
  }
  function pit(S, x, z) {
    const F = K.frame(S, x, z); F.box(0, .01, 0, 1.3, .012, 1, shade(SOIL, .72)); for (const v of [-.5, .5]) F.box(0, .01, v, 1.36, .06, .08, shade(SOIL, 1.06)); for (const u of [-.66, .66]) F.box(u, .01, 0, .08, .06, 1, shade(SOIL, 1.06));
    F.box(0, .02, 0, .8, .04, .6, CONCRETE); for (let i = 0; i < 4; i++) for (const v of [-.24, .24]) F.box(-.33 + i * .22, .06, v, .014, .12, .014, BRICK);
  }
  function tower(S, C) { // Turmdrehkran, der Ausleger dreht sich und ist ein eigenes Netz
    const F = K.frame(S, C.x, C.z); F.box(0, 0, 0, .46, .07, .46, CONCRETE);
    for (const u of [-.07, .07]) for (const v of [-.07, .07]) F.box(u, .07, v, .022, C.h - .07, .022, YELLOW);
    for (let y = .2; y < C.h; y += .2) { F.box(0, y, .07, .15, .014, .014, YELLOW); F.box(0, y, -.07, .15, .014, .014, YELLOW); F.box(.07, y, 0, .014, .014, .15, YELLOW); F.box(-.07, y, 0, .014, .014, .15, YELLOW); }
  }
  function jib(F, C) {
    F.box(0, 0, 0, .2, .06, .2, STEEL); F.box(.1, .06, .1, .1, .13, .1, WHITE); F.box(0, .06, 0, .05, .34, .05, YELLOW);
    for (const v of [-.04, .04]) F.box(C.r / 2, .08, v, C.r, .02, .02, YELLOW); F.box(C.r / 2, .16, 0, C.r * .96, .018, .018, YELLOW); for (let x = .15; x < C.r; x += .22) F.box(x, .09, 0, .016, .08, .07, YELLOW);
    F.box(-.4, .08, 0, .8, .03, .1, YELLOW); F.box(-.7, -.06, 0, .22, .18, .16, STEEL);
    const q = C.r * .72, l = C.h * .42; F.box(q, .04, 0, .1, .04, .1, DARK); F.box(q, .04 - l, 0, .008, l, .008, DARK); F.box(q, -.02 - l, 0, .34, .05, .12, CONCRETE);
    K.glow(1 / 255, () => F.blob(0, .42, 0, .03, '#ff5a4a'));
  }
  function digger(F, top) { // Bagger: Fahrwerk oder schwenkender Oberwagen mit Arm nach +x
    if (!top) { for (const z of [-.13, .13]) F.box(0, .01, z, .42, .09, .09, DARK); F.box(0, .05, 0, .22, .06, .2, STEEL); return; }
    F.box(-.04, .11, 0, .34, .12, .27, YELLOW); F.box(.05, .23, .07, .15, .14, .12, '#9fd0e0', YELLOW); F.box(-.16, .23, 0, .1, .04, .2, DARK);
    F.box(.2, .2, -.04, .1, .2, .05, YELLOW); F.box(.32, .36, -.04, .28, .05, .05, YELLOW); F.box(.46, .12, -.04, .045, .26, .045, YELLOW); F.box(.44, .03, -.04, .1, .11, .14, STEEL);
  }
  function kipper(F, full) { F.box(-.05, .06, 0, .32, .035, .16, DARK); F.box(-.07, .09, 0, .29, .1, .17, ORANGE, full ? SOIL : DARK); if (full) F.blob(-.07, .18, 0, .1, SOIL, 5, .5); F.box(.16, .04, 0, .11, .15, .16, YELLOW); F.box(.216, .11, 0, .006, .06, .13, '#9fd0e0'); for (const x of [-.15, -.05, .15]) for (const z of [-.08, .08]) F.cyl(x, .01, z, .036, .06, '#222', 7); }
  function text(F, s, x, y, z, c, col) { // Schrift aus kleinen Feldern, x = Mitte, c = Größe eines Feldes
    const w = (s.length * 4 - 1) * c; [...s].forEach((ch, i) => { if (FONT[ch]) [...FONT[ch]].forEach((on, n) => { if (on === '1') F.box(x - w / 2 + (i * 4 + n % 3 + .5) * c, y + (4 - Math.floor(n / 3)) * c, z, c, c, .008, col); }); if (ch === 'Ä') for (const k of [.5, 2.5]) F.box(x - w / 2 + (i * 4 + k) * c, y + 5.5 * c, z, c, c, .008, col); });
  }
  function board(S, x, z, rot) {
    const F = K.frame(S, x, z, rot); for (const u of [-1.25, 1.25]) F.box(u, 0, -.04, .08, 1.5, .08, WOOD);
    F.box(0, .42, 0, 3, 1.12, .05, WHITE); F.box(0, .42, .026, 3, .07, .01, '#e9c46a'); text(F, 'HIER ENTSTEHT', 0, 1.2, .028, .034, '#5b6069'); text(F, 'ÄHRENFELD', 0, .62, .028, .068, '#3f7a35');
    for (const u of [-.9, .9]) { F.box(u, 1.56, .1, .05, .04, .22, DARK); K.glow(1 / 255, () => F.box(u, 1.54, .18, .1, .02, .06, '#fff3b0')); }
  }
  function yard(S, lamps) { // Lagerplatz und Bauleitung
    const F = K.frame(S, 0, 0);
    // Bürocontainer, zwei übereinander
    for (const [x, y, z, col] of [[-10, 0, 2, '#3f78b5'], [-9.2, 0, 2, WHITE], [-10, .26, 2, WHITE]]) { F.box(x, y, z, .72, .25, .4, col, shade(col, .9)); K.windows(K.frame(S, x, z, 0, 1, y), .72, .4, .09, 3, 'f'); }
    for (let i = 0; i < 3; i++) { F.box(-8.2 + i * .24, 0, 1.9, .17, .32, .17, '#4c9fd8', WHITE); F.box(-8.2 + i * .24, .03, 1.99, .1, .23, .006, '#dfeaf2'); }
    // Paletten mit Ziegeln, Rohre, Bretter, Erdhügel
    for (let i = 0; i < 6; i++) { const x = 3.4 + (i % 3) * .34, z = 4.4 + Math.floor(i / 3) * .36; F.box(x, 0, z, .26, .03, .24, WOOD); F.box(x, .03, z, .24, .1 + r(i, 2) * .1, .22, i % 2 ? BRICK : '#cf8a63'); }
    for (let i = 0; i < 5; i++) F.box(5.6, i < 3 ? .01 : .1, 4.3 + (i % 3) * .11 + (i > 2 ? .055 : 0), 1.1, .09, .09, i % 2 ? '#d9702e' : '#e58446');
    for (let i = 0; i < 4; i++) F.box(5.6, i * .04, 5.1, 1, .035, .4 - i * .06, shade('#d2a56d', .94 + i * .04));
    for (const [x, z, s] of [[8.6, .9, .62], [9.3, 1.6, .5], [8.1, 1.9, .42], [-3.4, 5.9, .5]]) F.cone(x, 0, z, s, s * .62, shade(SOIL, .86), 9);
    // Bauzaun an der Nordseite und am Ende der Straße
    for (let i = 0; i < 12; i++) { const x = -5.6 + i, z = -6.4; if (Math.abs(x) < .6) continue; F.box(x, .02, z, .9, .22, .012, '#d5dade'); F.box(x, .1, z + .008, .9, .05, .008, i % 3 ? '#d5dade' : ORANGE); for (const u of [-.45, .45]) F.box(x + u, 0, z, .03, .28, .03, STEEL); }
    for (const v of [-.24, .24]) { F.box(9.7, .12, v, .02, .1, .4, WHITE); for (const q of [-.12, .06]) F.box(9.69, .12, v + q, .024, .1, .09, '#d9382c'); F.box(9.7, 0, v, .03, .13, .03, STEEL); }
    for (const [x, z] of [[-12, .55], [-9, .55], [-5.4, .55], [-2, .55], [1, -.55], [4.4, .6], [7.2, -.8], [-.6, 2.6], [.6, -3.6]]) { F.cyl(x, 0, z, .012, .42, '#4a4f58', 5); K.glow(1 / 255, () => F.box(x, .41, z, .06, .02, .06, '#fff3b0')); lamps.push(x, .38, z, 0); }
  }

  let L = null;
  const part = (fn) => { const M = new K.Mesher(false); fn(K.frame(M, 0, 0)); const m = K.mesh(M); m.matrixAutoUpdate = false; return m; };
  const T = new THREE.Matrix4(), Q = new THREE.Matrix4();
  const put = (m, x, y, z, a = 0) => m.matrix.copy(L.at).multiply(T.makeTranslation(x, y, z)).multiply(Q.makeRotationY(a));
  function pose(t) {
    CRANES.forEach((C, i) => put(L.jibs[i], C.x, C.h, C.z, C.turn + Math.sin(t * C.speed) * 1.5));
    put(L.arm, DIG[0], 0, DIG[1], .5 + Math.sin(t * .5) * 1.1);
    // Zwei Kipper: voll hinaus, leer wieder herein, jeder auf seiner Straßenseite
    const len = LANE[1] - LANE[0], k = (t * .55) % (2 * len), out = k > len; L.trucks[0].visible = !out && L.g.visible; L.trucks[1].visible = out && L.g.visible;
    put(L.trucks[out ? 1 : 0], out ? LANE[1] - (k - len) : LANE[0] + k, .018, out ? -.17 : .17, out ? Math.PI : 0);
  }
  return {
    // still: ruhende Ebene, live: bewegte Ebene, height: Bodenhöhe an einer Richtung
    build(still, live, mid, height) {
      this.drop(); const S = new K.Mesher(false), G = new K.Mesher(false), lamps = [];
      ground(G); HOUSES.forEach(([x, z, q], i) => (B[['house', 'farmhouse', 'timber', 'bungalow', 'house'][i]] || B.house)(K.frame(S, x, z, (q || 0) * Math.PI / 2, HAUS), (k) => r(k, 60 + i)));
      for (const s of SHELLS) shell(S, ...s); for (const p of PITS) pit(S, ...p); for (const C of CRANES) tower(S, C);
      yard(S, lamps); digger(K.frame(S, ...DIG), false); board(S, -11.6, -1.5, 0); board(S, 4.6, 7.4, Math.PI / 2);
      const F = K.frame(S, 0, 0); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283 + r(i, 9) * .3; K.trees(S, Math.cos(a) * 16.4, Math.sin(a) * 13.2, 2, (k) => r(i, 200 + k)); }
      F.cyl(-10, .5, 2, .01, .5, STEEL, 5); F.box(-9.86, .86, 2, .28, .14, .01, '#e9c46a');
      const lights = windowsOf(S.p, S.g, []).concat(lamps), at = stretch(mid, height(DIR, toWorld(DIR)) + .005), V = new THREE.Vector3(), g = new THREE.Group(), move = new THREE.Group();
      for (const M of [G, S]) { const m = K.mesh(M); m.matrixAutoUpdate = false; m.matrix.copy(at); m.receiveShadow = true; m.castShadow = M === S; g.add(m); }
      for (let i = 0; i < lights.length; i += 4) { V.set(lights[i], lights[i + 1], lights[i + 2]).applyMatrix4(at); lights[i] = V.x; lights[i + 1] = V.y; lights[i + 2] = V.z; }
      L = { at, g, move, points: lightPoints(lights), jibs: CRANES.map((C) => part((f) => jib(f, C))), arm: part((f) => digger(f, true)), trucks: [part((f) => kipper(f, false)), part((f) => kipper(f, true))] };
      move.add(...L.jibs, L.arm, ...L.trucks); still.add(g); live.add(move, L.points); pose(0);
    },
    // px: Bildpunkte je Feld. Ganz aus der Ferne bleiben nachts nur die Lichter
    show(px) { if (L) L.g.visible = px > .55; },
    step(t, px, near, moving) { if (!L) return; L.move.visible = px > 2 && near; if (moving && L.move.visible) pose(t); },
    drop() { if (L) for (const o of [L.g, L.move, L.points]) K.dispose(o); L = null; },
  };
}
export const inSite = (x, y) => Math.hypot(x - SITE.x, y - SITE.y) < SITE_R;
