/*
 * Byte City – unterwegs auf dem Planeten: Flugzeuge, Schiffe, Heißluftballons, Zugvögel, Wale und Rehe. Wege aus planet-routen.js.
 * Alles steht auf der bewegten Ebene und folgt allein aus der Uhr. Von weit oben werden Flieger und Schiffe nach und nach
 * größer gezeichnet, sonst wären sie kleiner als ein Bildpunkt. Werkzeug (Netze, Farben) kommt als K aus map3d.js.
 */
import * as THREE from 'three';
import { AIRPORTS, SEEWAYS, WHALES, birds, circle, flights, ofMap, onMap, passing } from './planet-routen.js';
import { mapAt, smooth, terrain, toWorld, villages } from './planet-gelaende.js';
import { umlandDist } from './umland-karte.js';
import { SEA, SHIP } from './port.js';

const PLANES = 4, SHIPS = 10, COLORS = ['#2f6fd6', '#d9483b', '#3aa365', '#f2a541', '#7a4fd1', '#1f9ea8', '#e86f9a'];
export function createTravel(K) {
  const { hxy, pick, shade, glow, P } = K; let L = null;
  const mesh = (fn, s = 1) => { const M = new K.Mesher(); fn(K.frame(M, 0, 0, 0, s), M); const m = K.mesh(M); m.matrixAutoUpdate = false; m.visible = false; return m; };

  /* ---------- Formen, Nase immer nach +z ---------- */
  function balloon(F, i) {
    const a = COLORS[i % COLORS.length], b = pick(['#ffffff', '#f6e27a', '#f4efe2'], hxy(i, 1, 3)), N = 12, RINGS = [[.12, .55], [.42, .85], [.72, 1.25], [.8, 1.6], [.68, 1.98], [.36, 2.25], [0, 2.34]];
    for (let r = 1; r < RINGS.length; r++) for (let k = 0; k < N; k++) {
      const p = (q, j) => F.T(Math.cos(j / N * 6.2832) * q[0], q[1], Math.sin(j / N * 6.2832) * q[0]), q0 = RINGS[r - 1], q1 = RINGS[r], c = i % 3 === 1 ? (r % 2 ? a : b) : k % 2 ? a : b;
      if (q1[0]) F.M.quad(p(q0, k + 1), p(q0, k), p(q1, k), p(q1, k + 1), c); else F.M.tri(p(q0, k + 1), p(q0, k), p(q1, k), c);
    }
    F.box(0, 0, 0, .26, .19, .26, '#8a5a34', '#5e3c22'); F.box(0, .17, 0, .28, .03, .28, '#a8714e'); for (const x of [-.11, .11]) for (const z of [-.11, .11]) F.box(x, .19, z, .012, .38, .012, '#5c5f66');
    for (const x of [-.05, .06]) { F.box(x, .16, 0, .06, .14, .06, pick(P.shirt, hxy(i, x > 0 ? 5 : 6, 2))); F.box(x, .3, 0, .05, .05, .05, pick(P.skin, hxy(i, x > 0 ? 7 : 8, 2))); }
  }
  function liner(F) { // Kreuzfahrtschiff
    F.box(0, SEA - .06, 0, .8, .3, 4.2, '#ffffff', '#e8dcc2'); F.box(0, SEA - .06, 2.3, .5, .32, .5, '#ffffff', '#e8dcc2'); F.box(0, SEA - .055, 0, .81, .07, 4.21, '#24406b');
    for (let d = 0; d < 3; d++) { F.box(0, .08 + d * .15, -.15 - d * .1, .7 - d * .06, .14, 3.3 - d * .5, '#ffffff', '#e4e8ec'); for (let k = 0; k < 12 - d * 2; k++) for (const s of [-1, 1]) glow(.08 + hxy(k, d * 2 + s, 6) * .85, () => F.box(s * (.351 - d * .03), .12 + d * .15, -1.5 + d * .15 + k * .25, .005, .06, .14, P.win)); }
    F.box(0, .53, .9, .5, .012, .5, '#5cc0ec'); F.cyl(0, .53, -.9, .13, .3, '#2f6fd6', 8, '#24406b'); F.cyl(0, .53, -.45, .13, .3, '#2f6fd6', 8, '#24406b');
  }
  function whale(F) {
    const S = [[-.95, .05, .1], [-.7, .1, .13], [-.35, .2, .22], [.05, .29, .3], [.4, .29, .28], [.7, .2, .2], [.86, .06, .08]], N = 8, col = '#3d5a78'; // Schnitte: z, Radius, Höhe
    const p = (s, k) => F.T(Math.cos(k / N * 6.2832) * s[1], s[2] + Math.sin(k / N * 6.2832) * s[1] * .85 - .1, s[0]);
    for (let i = 1; i < S.length; i++) for (let k = 0; k < N; k++) F.M.quad(p(S[i - 1], k), p(S[i - 1], k + 1), p(S[i], k + 1), p(S[i], k), k >= N / 2 ? '#c9d6df' : k % 2 ? col : shade(col, 1.08));
    for (let k = 0; k < N; k++) F.M.tri(p(S[6], k), p(S[6], k + 1), F.T(0, -.02, .9), col);
    for (const s of [-1, 1]) { const a = F.T(0, .02, -.9), b = F.T(s * .34, .1, -1.2), c = F.T(s * .06, .04, -1.06), d = F.T(s * .24, .02, .3), e = F.T(s * .56, -.12, .02), f = F.T(s * .24, 0, .08); for (const [x, y, z] of [[a, b, c], [d, e, f]]) { F.M.tri(x, y, z, col); F.M.tri(x, z, y, col); } }
    F.box(0, .26, -.4, .03, .12, .14, col);
  }
  function deer(F, x, z, r, i) {
    const c = pick(['#a8714e', '#9a6440', '#b98458'], r(i)), a = r(i + 20) * 6.28, D = K.frame(F.M, x, z, a), eat = r(i + 40) < .5;
    D.box(0, .13, 0, .09, .09, .22, c); for (const [u, v] of [[-.03, -.08], [.03, -.08], [-.03, .08], [.03, .08]]) D.box(u, 0, v, .02, .14, .02, shade(c, .8)); D.box(0, .17, -.115, .04, .04, .02, '#ffffff');
    if (eat) { D.box(0, .08, .13, .04, .1, .05, c); D.box(0, .02, .16, .05, .06, .08, c); } else { D.box(0, .18, .11, .04, .13, .045, c); D.box(0, .28, .14, .05, .06, .09, c); if (i % 3 === 0) for (const s of [-1, 1]) { D.box(s * .03, .34, .12, .012, .1, .012, '#6b4a30'); D.box(s * .05, .4, .13, .012, .06, .05, '#6b4a30'); } }
  }
  function flock() {
    const pos = []; for (let i = 0; i < 9; i++) { const s = i % 2 ? 1 : -1, n = Math.ceil(i / 2), x = s * n * .34, z = -n * .3; for (const [a, b, c] of [[0, 0, .1], [-.2, .1, -.02], [0, 0, -.1], [0, 0, .1], [0, 0, -.1], [.2, .1, -.02]]) pos.push(x + a, b, z + c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: '#f1efe8', side: THREE.DoubleSide })); m.matrixAutoUpdate = false; return m;
  }

  /* ---------- Hinstellen ---------- */
  const T = new THREE.Matrix4(), S = new THREE.Matrix4(), E = new THREE.Matrix4(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3();
  function set(m, x, y, z, turn, s = 1, pitch = 0, roll = 0, sy = 1) { m.visible = true; E.makeRotationFromEuler(eu.set(pitch, turn, roll)).scale(V.set(s, s * sy, s)); m.matrix.makeTranslation(x, y, z).multiply(E); m.matrixWorldNeedsUpdate = true; }
  function put(m, d, t, y, s, pitch = 0, roll = 0, sy = 1) {
    const o = onMap(d, t); if (!o) { m.visible = false; return; }
    const { u, v, k } = o; set(m, 0, 0, 0, o.turn, s, pitch, roll, sy);
    S.set(u * u + k * v * v, 0, u * v * (1 - k), 0, 0, 1, 0, 0, u * v * (1 - k), 0, v * v + k * u * u, 0, 0, 0, 0, 1); m.matrix.premultiply(S).premultiply(T.makeTranslation(L.mid.x + o.x, y, L.mid.y + o.z));
  }
  const ground = (d) => L.height(d, toWorld(d));

  /* ---------- Flughafen: rollen, starten, landen ---------- */
  // Wegpunkte [x, y, z, Tempo], dazwischen geht das Tempo weich über
  function taxi(P) {
    const seg = []; let T0 = 0;
    for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), dv = b[3] - a[3], T1 = Math.abs(dv) < 1e-6 ? l / a[3] : l * Math.log(b[3] / a[3]) / dv; seg.push({ a, b, l, dv, t0: T0, T: T1 }); T0 += T1; }
    return { T: T0, at(t) { const g = seg.find((q) => t < q.t0 + q.T) || seg[seg.length - 1], w = Math.max(0, Math.min(g.T, t - g.t0)), u = Math.min(1, Math.abs(g.dv) < 1e-6 ? w * g.a[3] / g.l : g.a[3] * (Math.exp(g.dv * w / g.l) - 1) / g.dv), p = [0, 1, 2].map((i) => g.a[i] + (g.b[i] - g.a[i]) * u), dx = g.b[0] - g.a[0], dz = g.b[2] - g.a[2]; return { p, turn: Math.atan2(dx, dz), pitch: -Math.atan2(g.b[1] - g.a[1], Math.hypot(dx, dz)) * .8 }; } };
  }
  function airport(A) {
    const G = [A.gx - 1.2, 0, A.zA, .9], len = A.x1 - A.x0, E0 = [A.x1 + 45, 8, A.zR, 3.6], W0 = [A.x0 - 45, 8, A.zR, 3.6];
    const out = taxi([G, [A.gx - 1.2, 0, A.zT, .7], [A.x0 + .5, 0, A.zT, .9], [A.x0 + .5, 0, A.zR, .7], [A.x0 + 1.2, 0, A.zR, .5], [A.x0 + len * .55, 0, A.zR, 3], [A.x1 + 6, 2.2, A.zR, 3.4], E0]);
    const back = taxi([W0, [A.x0 - 6, 1.4, A.zR, 3], [A.x0 + 2, 0, A.zR, 2.6], [A.x1 - .5, 0, A.zR, .9], [A.x1 - .5, 0, A.zT, .9], [A.gx - 1.2, 0, A.zT, .7], G]);
    return { G, out, back, C: Math.max(150, out.T + back.T + 25), tours: flights([E0[0], E0[2]], [W0[0], W0[2]]) };
  }
  // Ein Takt je Flugzeug: landen, am Gate stehen, starten, dann einmal um die Welt. So ist die Bahn immer nur für eines da
  function stepPlanes(t, dt, px) {
    const A = L.air, big = Math.max(1, 9 / px), size = (y) => 1 + (big - 1) * smooth(.5, 7, y), all = PLANES * A.C, leave = A.C - 8;
    L.planes.forEach((m, j) => {
      const w = (t + 60 + j * A.C) % all, Tour = A.tours[j % A.tours.length];
      if (w < leave) {
        const o = w < A.back.T ? A.back.at(w) : A.out.at(Math.max(0, w - (leave - A.out.T))), a = m.userData, stay = w >= A.back.T && w < leave - A.out.T;
        if (a.turn === undefined || dt > .5) a.turn = o.turn; else if (!stay) { const q = o.turn - a.turn; a.turn += Math.atan2(Math.sin(q), Math.cos(q)) * Math.min(1, dt * 4); }
        set(m, o.p[0], o.p[1], o.p[2], a.turn, size(o.p[1]), stay ? 0 : o.pitch); return;
      }
      const T1 = all - leave, u = (w - leave) / T1, r = Math.min(1, 3.6 * T1 / Tour.len), s = (u - (1 - r) * Math.sin(u * 6.2832) / 6.2832) * Tour.len, o = Tour.at(s), y = 8 + 16 * smooth(0, 160, Math.min(s, Tour.len - s)); m.userData.turn = Math.PI / 2;
      put(m, o.d, o.t, y, size(y));
    });
  }

  /* ---------- Schiffe: Takt der Rundreise passt zum Containerschiff, das port.js im Hafen zeigt ---------- */
  function stepShips(t, px) {
    const s = Math.max(1, 2 / px), sail = Math.sin(t * .7) * .012, all = SHIPS * SHIP.CYC;
    L.cargo.forEach((m, j) => {
      const w = (((t + SHIP.T0 - j * SHIP.CYC) % all) + all) % all, R = L.sea.hafen[j % L.sea.hafen.length]; if (w < SHIP.PORT) { m.visible = false; return; }
      const v = w - SHIP.PORT, o = R.at(v / (all - SHIP.PORT) * R.len); put(m, o.d, o.t, ground(o.d) - SEA * s, s, 0, sail);
      if (v < 14) { E.makeRotationY(Math.PI * (1 - smooth(0, 14, v))); m.matrix.multiply(E); } // kommt rückwärts aus dem Hafen und wendet
    });
    L.round.forEach(({ m, R, o: f, v }) => { const o = R.at(f * R.len + t * v); put(m, o.d, o.t, ground(o.d) - SEA * s, s, 0, sail); });
  }
  function stepRest(t, px) {
    for (const [i, m] of L.pass.entries()) { const R = L.passing[i % L.passing.length], o = R.at((i * .47 % 1) * R.len + t * 6); put(m, o.d, o.t, 25, Math.max(1, 9 / px)); }
    for (const [i, b] of L.balloons.entries()) { const o = b.R.at(b.o * b.R.len + t * .3); put(b.m, o.d, o.t, b.y + ground(o.d) + Math.sin(t * .13 + i * 2) * .9, Math.max(1, 3.5 / px), Math.sin(t * .5 + i) * .02, Math.sin(t * .4 + i * 3) * .02); }
    for (const [i, m] of L.flocks.entries()) { const R = L.birds[i], o = R.at(t * 1.6 + i * 50), on = px > 1.4; if (!on) m.visible = false; else put(m, o.d, o.t, 7, Math.max(1, 4 / px), 0, 0, Math.sin(t * 6.5 + i)); }
    for (const q of L.whales) {
      if (px < 1.6) { q.m.visible = q.f.visible = false; continue; }
      const c = (t / 13 + q.o) % 1, o = q.R.at(q.o * q.R.len + t * .28), y = ground(o.d), up = Math.sin(c * 6.2832), s = q.s * Math.max(1, 6 / px);
      if (up < -.75) q.m.visible = false; else put(q.m, o.d, o.t, y + (up * .42 - .22) * s, s, -Math.cos(c * 6.2832) * .24);
      const b = (c - .13) / .16; if (b < 0 || b > 1) q.f.visible = false; else { const h = Math.sin(b * Math.PI); put(q.f, o.d, o.t, y + (up * .42 + .1) * s, s * (.5 + b * .6), 0, 0, .3 + h); }
    }
    for (const h of L.herds) { if (px < 4) { h.m.visible = false; continue; } const o = h.R.at(h.o + t * .035); put(h.m, o.d, o.t, h.y, 1.35); }
  }
  return {
    // A: Rollfeld des Flughafens aus map3d.js, height: Bodenhöhe an einer Richtung, mid: Kartenmitte
    build(scene, A, mid, height) {
      this.drop(); const g = new THREE.Group(), add = (m) => { g.add(m); return m; }, ring = (x, y, r) => circle(ofMap(x, y), r);
      L = { g, mid, height, sea: SEEWAYS(), passing: passing(), birds: birds(), air: A && AIRPORTS.length ? airport(A) : null };
      L.planes = L.air ? Array.from({ length: PLANES }, (_, i) => add(mesh((F) => K.plane(F, COLORS[i]), 1.4))) : [];
      L.pass = Array.from({ length: 5 }, (_, i) => add(mesh((F) => K.plane(F, COLORS[(i + 3) % COLORS.length]), 1.4)));
      L.cargo = Array.from({ length: SHIPS }, (_, i) => add(mesh((F) => K.cargo(F, i + 1))));
      L.round = L.sea.rund.flatMap((R, i) => [0, 1, 2].map((k) => ({ R, o: k / 3 + i * .1, v: 1.1, m: add(mesh((F) => ((i + k) % 3 === 0 ? liner(F) : K.cargo(F, 20 + i * 3 + k)))) })));
      const V0 = villages(), far = [3, 9, 15, 22, 30, 38].map((i) => V0[i % V0.length].d);
      L.balloons = [ring(-22, 42, 9), ring(98, 38, 10), ring(20, 92, 8), ring(112, 24, 7), ...far.map((d) => circle(d, 14))].map((R, i) => ({ R, o: hxy(i, 4, 9), y: 4.5 + hxy(i, 5, 9) * 3, m: add(mesh((F) => balloon(F, i), 1.15)) }));
      L.flocks = L.birds.map(() => add(flock()));
      L.whales = WHALES.flatMap((d, i) => { const R = circle(d, 9); return Array.from({ length: 2 + (i % 2) }, (_, k) => ({ R, o: k * .045 + hxy(i, 1, 5) * .3, s: k ? 1 + .4 * hxy(i, k, 6) : 1.7, m: add(mesh(whale)), f: add(mesh((F) => { for (const [x, z] of [[0, 0], [-.05, .03], [.05, -.03]]) F.cone(x, .5, z, .07, -.5, '#eaf6fb', 5); F.cyl(0, .4, 0, .02, .16, '#ffffff', 5, '#ffffff', .11); })) })); });
      const meadow = (d) => { const t = terrain(d), [x, y] = mapAt(toWorld(d)); return t > .06 && t < .3 && umlandDist(x + mid.x, y + mid.y) > 4.3; }; // Rehe laufen im Kreis und sollen auf keine Straße geraten
      L.herds = [...[[-11, 34], [-24, 47], [92, 45], [96, 22], [22, 82], [62, 95], [40, -22], [-22, 6]].map(([x, y]) => ofMap(x, y)), ...V0.filter((_, i) => i % 5 === 2).map((v) => ofMapNear(v.d))].filter(meadow).map((d, i) => { const r = (k) => hxy(i, k, 57); return { R: circle(d, 2.2), o: r(1) * 9, y: height(d, toWorld(d)), m: add(mesh((F) => { for (let k = 0; k < 4 + Math.floor(r(2) * 4); k++) deer(F, (k % 3 - 1 + (r(60 + k) - .5) * .5) * .75, (Math.floor(k / 3) - .8 + (r(80 + k) - .5) * .5) * .75, r, k); })) }; });
      scene.add(g);
    },
    // px: Bildpunkte je Feld
    step(t, dt, px) { if (!L) return; if (L.air) stepPlanes(t, dt, px); stepShips(t, px); stepRest(t, px); },
    drop() { K.dispose(L?.g); L = null; },
  };
}
// Ein Stück neben einem Dorf, damit die Rehe nicht zwischen den Häusern stehen
function ofMapNear(d) { const p = [d[0] + .025, d[1], d[2] + .012], l = Math.hypot(...p); return p.map((v) => v / l); }
