/*
 * Byte City – Dörfer auf dem ganzen Planeten: bewohnte Landschaft zwischen den Städten. Wo eines steht, rechnet villages() in
 * planet-gelaende.js aus. Gezeichnet werden wenige Bauformen, die sich alle Dörfer teilen, das spart Speicher. Jedes Dorf wird so
 * gedreht und gedehnt, dass es nach dem Biegen (kugel.js) auf der Kugel seine echte Form hat.
 * Dörfer am Straßennetz (umland-karte.js) stehen längs zur Straße. Kunden
 * gibt es hier nicht, nur in den Dörfern aus dorf-karte.js. Die stehen neben der Stadt und haben eigene Straßen.
 */
import * as THREE from 'three';
import { BALL, toWorld, mapAt, villages } from './planet-gelaende.js';
import { HAUS } from './bauweise.js';
import { STOPS } from './port-karte.js';
import { VILLAGES } from './dorf-karte.js';
import { PLACES } from './umland-karte.js';
import { windowsOf, lightPoints } from './planet-licht.js';

const FORMS = 7;
export function createVillages(K) {
  const { hxy, pick, shade, B, frame } = K;
  function plan(seed) {
    const M = new K.Mesher(), G = frame(M, 0, 0), r = (k) => hxy(seed, k, 131), lamps = [], F = (x, z, rot = 0, s = HAUS) => frame(M, x, z, rot, s), grass = K.grass(39, 40);
    const len = 3.4 + r(1) * 1.5, side = (r(2) - .5) * 3, lane = '#cdb58a';
    G.box(0, -.02, 0, len * 2, .032, .42, lane); G.box(side, -.02, 1.9, .36, .03, 3.6, lane);
    const yard = (x, z) => G.box(x, -.02, z, 1.06, .028, 1.02, shade(grass, 1.04 + r(Math.round(x * 7 + z * 3 + 60)) * .06));
    const homes = ['house', 'farmhouse', 'timber', 'house', 'lhouse', 'barn', 'bungalow', 'farmhouse', 'timber'];
    let n = 0;
    for (const q of [-1, 1]) for (let x = -len + .6; x < len - .3; x += 1.2) {
      const k = 20 + n++ * 3, z = q * .85; if (r(k) < .16 || (q > 0 && Math.abs(x - side) < .85)) { K.trees(M, x, z, 2, (j) => r(400 + k * 9 + j)); continue; }
      yard(x, z); (B[n === 3 ? 'inn' : pick(homes, r(k + 1))] || B.house)(F(x, z, q < 0 ? 0 : Math.PI), (j) => r(200 + k * 7 + j));
    }
    for (const [x, z, rot] of [[side + .8, 2, -Math.PI / 2], [side - .8, 2.3, Math.PI / 2], [side + .8, 3.2, -Math.PI / 2]]) { yard(x, z); (B[pick(['farmhouse', 'barn', 'house', 'stable'], r(90 + x * 3))] || B.house)(F(x, z, rot), (j) => r(700 + Math.round(x * 5 + z) + j)); }
    // Kirche etwas abseits, davor der Dorfplatz mit Brunnen
    const cx = -side * .6; yard(cx, -2.05); B.church(F(cx, -2.05, 0, 1.35), (j) => r(900 + j)); G.box(cx, -.02, -1.35, .3, .03, .6, lane);
    G.cyl(cx + .8, 0, -1.75, .13, .06, '#cfc6b4', 10, '#6cc7ee');
    // Felder rundherum
    for (let i = 0; i < 6; i++) {
      const left = i % 2 ? 1 : -1, x = left * (1.6 + r(120 + i) * (len - 1.2)) + (left > 0 && i > 3 ? .8 : 0), z = i < 4 ? -2.3 - Math.floor(i / 2) * 1.35 : 3.1 + r(130 + i) * .6; if (Math.abs(x - cx) < 1.5 && i < 2) continue; if (i > 3 && Math.abs(x - side) < 2.2) continue;
      const w = 1.6 + r(140 + i) * .5, d = 1.1, c = pick(['#e9c46a', '#9fc76b', '#c9a35a', '#d9c27a', '#7fb552'], r(150 + i)); G.box(x, -.02, z, w, .03, d, '#8b6a3e'); for (let j = 0; j < 7; j++) G.box(x, .01, z - d / 2 + (j + .5) * d / 7, w * .96, .04, .085, c);
    }
    for (let i = 0; i < 9; i++) { const a = r(160 + i) * 6.28, q = 3.4 + r(170 + i) * 1.6; if (Math.abs(Math.sin(a) * q) < 1) continue; K.trees(M, Math.cos(a) * (len + .4) * q / 4, Math.sin(a) * q, 1, (j) => r(1100 + i * 40 + j)); }
    for (const x of [-len * .6, side + .3, len * .55]) { G.cyl(x, 0, -.3, .012, .34, '#4a4f58', 5); K.glow(1 / 255, () => G.box(x, .33, -.27, .05, .018, .08, '#fff3b0')); lamps.push(x, .3, -.25, 0); }
    return { geo: K.mesh(M).geometry, lights: windowsOf(M.p, M.g, []).concat(lamps) };
  }
  let group = null, points = null, forms = [], names = [];
  const V = new THREE.Vector3();
  return {
    // height: Bodenhöhe an einer Richtung, mid: Kartenmitte
    build(still, moving, mat, mid, height) {
      this.drop(); forms = Array.from({ length: FORMS }, (_, i) => plan(i + 1)); group = new THREE.Group(); const out = [];
      names = STOPS.map((v) => ({ name: v.name, x: v.at, y: (v.y0 + v.y1) / 2, h: 1.6 }));
      villages().forEach((v, i) => {
        const own = VILLAGES.find((q) => q.name === v.name); if (own) { names.push({ name: v.name, x: own.x, y: own.main, h: 1.6 }); return; } // zeichnet dorf-bau.js
        const w = toWorld(v.d), [x, z] = mapAt(w), a = Math.hypot(x, z) / BALL, k = a < .02 ? 1 : a / Math.sin(a), u = a < .02 ? 1 : x / a / BALL, t = a < .02 ? 0 : z / a / BALL, f = forms[i % FORMS], m = new THREE.Mesh(f.geo, mat);
        // quer zur Kartenmitte dehnen, das Biegen staucht es wieder zurück
        const S = new THREE.Matrix4().set(u * u + k * t * t, 0, u * t * (1 - k), 0, 0, 1, 0, 0, u * t * (1 - k), 0, t * t + k * u * u, 0, 0, 0, 0, 1);
        m.matrix.makeTranslation(mid.x + x, height(v.d, w) + .005, mid.y + z).multiply(S).multiply(new THREE.Matrix4().makeRotationY(PLACES[v.name] ? (hxy(i, 1, 9) < .5 ? 0 : Math.PI) : hxy(i, 1, 9) * 6.283)); m.matrixAutoUpdate = false; m.receiveShadow = true; group.add(m); names.push({ name: v.name, x: mid.x + x, y: mid.y + z, h: height(v.d, w) + 1.6 });
        for (let j = 0; j < f.lights.length; j += 4) { V.set(f.lights[j], f.lights[j + 1], f.lights[j + 2]).applyMatrix4(m.matrix); out.push(V.x, V.y, V.z, f.lights[j + 3]); }
      });
      still.add(group); moving.add(points = lightPoints(out));
    },
    // px: Bildpunkte je Feld. Ganz aus der Ferne sieht man die Häuser nicht mehr, dann bleiben nachts nur die Lichter
    show(px) { if (group) group.visible = px > .55; },
    names: () => names,
    drop() { for (const o of [group, points]) K.dispose(o); group = points = null; },
  };
}
