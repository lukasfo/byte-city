/*
 * Byte City – der Planet rund um die Stadt: Gelände, Wälder, freie Flächen und Weltraum. map3d.js zeichnet die Stadt
 * und ruft vor jedem Bild der stillen Ebene update() auf. Gebaut und gezeichnet wird nur, was im Blickfeld und vor dem
 * Horizont liegt, nah fein und fern grob. Überblick: docs/PLANET.md.
 */
import * as THREE from 'three';
import { R, GROUND, BALL, LIFT, MAX_H, MAX_LEVEL, REGIONS, nearRegion, clamp, mix, smooth, noise, terrain, elevation, iceland, crag, CRAG, placer, norm, dirOf, toWorld, toPlanet, mapAt,
  faceDir, makeTile, selectTiles, behindHorizon, sunAt, moonAt, portLift, atVillage } from './planet-gelaende.js';
import { SEEWAYS } from './planet-routen.js';
import { portOut } from './port-karte.js';
import { mid, tone, haze, HAZE } from './kugel.js';
import { LU, LIGHT } from './planet-licht.js';
import { createSky } from './planet-himmel.js';

const EDGES = [0, .03, .42, .6]; // Geländewerte von Küste, Ende des Strands, Fels und Schnee
const CACHE = 1600, CACHE_SMALL = 900, SPOTS = 9; // Kacheln im Speicher (auf kleinen Geräten), Baumplätze je feinster Kachel und Richtung
const THIN = .4, BORN = .45, SLOTS = 8; // Anteil der Bäume auf groben Kacheln, Sekunden zum Einblenden, so viele Gruppen gleichzeitig
const rnd = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + k * 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const pick = (l, r) => l[Math.floor(r * l.length) % l.length];
const blend = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const COL = { deep: '#3592d6', water: '#41b0ea', shore: '#7fd6f2', sand: '#e9d7a6', grass: '#97d158', grass2: '#8dcf55', wood: '#6fb446', dry: '#c9c56a', rock: '#ab9a86', cliff: '#82705f', snow: '#e9f2ff', ice: '#bfe4f5', firn: '#dcebf8', moss: '#a3a873' };

// G: was die Stadtkarte beisteuert – small (kleines Gerät), baum(kind, seed), grass(x, z), season(hex, art), snow(), low(), size() und onIsland(x, z)
export function createPlanet(still, moving, G) {
  /* ---------- Farbe und Netze ---------- */
  const U = { uHaze: haze, uTone: tone, ...LU };
  // fade: Bäume, die gerade ein- oder ausblenden. Punkt für Punkt verteilt, so braucht es keine durchsichtigen Flächen.
  const land = (fade) => {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.defines = { FLACH: '' }; if (fade) { m.defines.FADE = ''; m.userData.fade = fade; }
  // Zum Horizont hin wird das Land dunstig
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, fade);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vEdge; varying vec3 vDir;\n#ifdef FADE\nattribute float extra; varying float vExtra;\n#endif')
      .replace('#include <project_vertex>', `#include <project_vertex>\nvDir = normalize( vec3( position.x, position.y + ${BALL.toFixed(4)}, position.z ) ); vEdge = ( viewMatrix * vec4( vDir, 0.0 ) ).z;\n#ifdef FADE\nvExtra = extra;\n#endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vEdge; varying vec3 vDir; uniform vec3 uHaze; uniform vec3 uTone;\n#ifdef FADE\nvarying float vExtra; uniform vec2 uFade; uniform float uGrow;\n#endif\n${LIGHT}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n#ifdef FADE\nif ( uGrow * ( vExtra > 0.5 ? uFade.y : uFade.x ) <= fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) ) discard;\n#endif`)
      .replace('#include <opaque_fragment>', `${HAZE}\n#include <opaque_fragment>`);
  };
  return m;
  };
  const ground = land(), shown = { value: new THREE.Vector2(1, 1) }; // shown: Deckkraft der Bäume aus dieser Entfernung (alle, zusätzliche)
  const slots = Array.from({ length: SLOTS }, () => ({ t0: -1e9, mat: land({ uFade: shown, uGrow: { value: 1 } }) })), far1 = land({ uFade: shown, uGrow: { value: 1 } });
  const cache = new Map(), C = {};
  const rgb = (hex) => { let c = cache.get(hex); if (!c) { const t = new THREE.Color(hex); cache.set(hex, c = [t.r, t.g, t.b]); } return c; };
  const at = (d, r, out) => { out.push(d[0] * r, d[1] * r - BALL, d[2] * r); }; // Ort relativ zur Kartenmitte
  // Netz aus Dreiecken. Die Flächenrichtung wird auf „oben ist oben“ zurückgedreht, so ist das Licht überall auf dem
  // Planeten dasselbe wie in der Stadt.
  const up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), a = new THREE.Vector3(), q = new THREE.Quaternion();
  // Ecken und Farben sammeln, erst am Ende in passender Größe ablegen. Ein Speicher für alle Netze, der bei Bedarf wächst.
  let bp = new Float32Array(3 << 16), bc = new Float32Array(3 << 16), bn = 0;
  function room(k) { if (bn + k <= bp.length) return; const p = bp, c = bc, l = Math.max(bp.length * 2, bn + k); bp = new Float32Array(l); bc = new Float32Array(l); bp.set(p); bc.set(c); }
  function tri3(A, B, E, c) {
    room(9); const i = bn; bn += 9;
    bp[i] = A[0]; bp[i + 1] = A[1]; bp[i + 2] = A[2]; bp[i + 3] = B[0]; bp[i + 4] = B[1]; bp[i + 5] = B[2]; bp[i + 6] = E[0]; bp[i + 7] = E[1]; bp[i + 8] = E[2];
    bc[i] = bc[i + 3] = bc[i + 6] = c[0]; bc[i + 1] = bc[i + 4] = bc[i + 7] = c[1]; bc[i + 2] = bc[i + 5] = bc[i + 8] = c[2];
  }
  function meshOf(pos, col) { bn = 0; room(pos.length); bp.set(pos); bc.set(col); bn = pos.length; return mesh(); }
  function mesh(snow = 0, extra = null) {
    const P = bp.slice(0, bn), nor = new Int8Array(bn), c8 = new Uint8Array(bn);
    for (let i = 0; i < bn; i += 9) {
      const ax = P[i], ay = P[i + 1], az = P[i + 2], ux = P[i + 3] - ax, uy = P[i + 4] - ay, uz = P[i + 5] - az, wx = P[i + 6] - ax, wy = P[i + 7] - ay, wz = P[i + 8] - az;
      let vx = uy * wz - uz * wy, vy = uz * wx - ux * wz, vz = ux * wy - uy * wx; const l = 1 / (Math.hypot(vx, vy, vz) || 1); vx *= l; vy *= l; vz *= l;
      // Drehung, die hier „oben“ nach (0, 1, 0) bringt
      const ol = 1 / Math.hypot(ax, ay + BALL, az), ox = ax * ol, oy = (ay + BALL) * ol, oz = az * ol, k = oy > -.9999 ? (ox * vz - oz * vx) / (1 + oy) : 0;
      const X = oy * vx - ox * vy - oz * k, Y = ox * vx + oy * vy + oz * vz, Z = oy * vz - oz * vy + ox * k, w = snow ? snow * smooth(.3, .8, Y) * .85 : 0;
      for (let j = i; j < i + 9; j += 3) {
        nor[j] = X * 127; nor[j + 1] = Y * 127; nor[j + 2] = Z * 127;
        c8[j] = Math.min(1, mix(bc[j], .9, w)) * 255 + .5; c8[j + 1] = Math.min(1, mix(bc[j + 1], .94, w)) * 255 + .5; c8[j + 2] = Math.min(1, mix(bc[j + 2], 1, w)) * 255 + .5;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true)); g.setAttribute('color', new THREE.BufferAttribute(c8, 3, true));
    if (extra) g.setAttribute('extra', new THREE.BufferAttribute(extra, 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, ground); m.position.set(mid.value.x, 0, mid.value.y); m.updateMatrixWorld(); m.matrixAutoUpdate = false; m.visible = false; still.add(m); return m;
  }
  const drop = (m) => { if (m) { still.remove(m); m.geometry.dispose(); } };

  /* ---------- Gelände ---------- */
  // Übergang zur Stadt. w: Richtung in der Welt. dist: Abstand zur Kartenmitte, out: Felder außerhalb des Spielfelds
  function edge(w) { const [x, z] = mapAt(w), [a, b] = G.size(); return { x: x + mid.value.x, z: z + mid.value.y, dist: Math.hypot(x, z), out: Math.max(Math.abs(x) - a / 2, Math.abs(z) - b / 2) }; }
  // Rund um die Stadt hebt sich das Gelände bis knapp unter ihren Wiesenrand und läuft erst weit draußen wieder aus.
  // Unter dem Spielfeld bleibt es tief, dort ist der See eingelassen.
  function rise(w, t, d) {
    if (w[1] < .84) return 0; const e = edge(w), h = (LIFT - .03) * smooth(0, 3, e.out) * (1 - smooth(110, 200, e.dist)), p = portLift(d, t);
    return p ? mix(h, p[1], p[0]) : h;
  }
  let lawnC = new Map(); // Farbe der Stadtwiese je Feld, gilt für eine Jahreszeit
  function lawn(e) { const x = Math.round(e.x), z = Math.round(e.z), key = x * 4096 + z; let c = lawnC.get(key); if (!c) lawnC.set(key, c = rgb(G.season(G.grass(x, z), 'ground'))); return c; }
  function tint(t, d) {
    const lat = Math.abs(d[1]), v = noise(d[0] * 9, d[1] * 9, d[2] * 9), ice = t > 0 ? iceland(d) : null; if (ice !== null && ice > -12) return glacier(t, d, ice);
    if (t <= 0) return blend(C.shore, blend(C.water, C.deep, smooth(-.18, -.45, t)), smooth(0, -.1, t));
    if (t < .03) return C.sand;
    // Nah an der Stadt hat die Wiese genau deren Farbe. Der Rand ruhiger Flächen ist ausgefranst, sonst sieht man einen Kreis.
    let base = blend(C.grass, C.grass2, smooth(0, -.4, v)); const w = toWorld(d);
    if (w[1] > .8) { const e = edge(w); if (e.dist < 240) base = blend(base, lawn(e), 1 - smooth(100, 240, e.dist)); }
    let c = blend(base, C.wood, smooth(.15, .4, v));
    c = blend(c, C.dry, smooth(.35, .1, lat) * smooth(.05, .5, noise(d[0] * 4 + 9, d[1] * 4, d[2] * 4)));
    const calm = nearRegion(d); if (calm) c = blend(c, base, smooth(.2, .8, calm + noise(d[0] * 26, d[1] * 26, d[2] * 26) * .5));
    // Bergwiese, Fels und Schnee haben klare Kanten. Der Fels wechselt in Schichten zwischen hell und dunkel.
    if (t > .6) return C.snow;
    if (t > .42) c = blend(C.rock, C.cliff, clamp(.5 + noise(d[0] * 70, d[1] * 70, d[2] * 70) * .9 + Math.sin(t * 90) * .3, 0, 1)); else c = blend(c, C.dry, smooth(.34, .42, t) * .35);
    return blend(c, C.moss, smooth(.76, .87, lat) * .45); // nach Norden und Süden wird die Wiese karg
  }
  // Eisinsel: blaue Abbruchkante, darüber Firn mit Spalten, an der Küste stellenweise Moos und Geröll, im Inneren nackter Fels
  function glacier(t, d, ice) {
    const v = noise(d[0] * 24, d[1] * 24, d[2] * 24), w = noise(d[0] * 80, d[1] * 80, d[2] * 80);
    if (t > .42 && t < .6) return blend(C.rock, C.cliff, clamp(.5 + w * .9, 0, 1));
    if (t > .6) return C.snow;
    if (v > .22 && ice < 15 + w * 5) return blend(C.moss, C.rock, smooth(-.2, .5, w));
    if (ice < 2.4) return C.ice;
    return blend(blend(C.snow, C.firn, smooth(-.25, .3, v)), C.ice, smooth(.2, .5, noise(d[0] * 40 + 6, d[1] * 40, d[2] * 40)) * smooth(-.3, .3, w) * .8);
  }
  // Eisschollen und ein paar Eisberge treiben rund um die Inseln. Auf den Schiffswegen bleibt das Wasser frei.
  let floes = [], lanes = null;
  function makeFloes() {
    for (const f of floes) drop(f.m);
    if (!lanes) { lanes = []; const { hafen, rund } = SEEWAYS(); for (const W of [...hafen, ...rund]) for (let s = 0; s < W.len; s += 5) { const d = W.at(s).d; if (Math.abs(d[1]) > .85) lanes.push(d); } }
    floes = [1, -1].map((pole, p) => {
      const pos = [], col = [], add = (A, B, E, c) => { pos.push(...A, ...E, ...B); for (let i = 0; i < 3; i++) col.push(...c); };
      for (let i = 0; i < 1500; i++) {
        const r = (k) => rnd(i, p + 3, k), a = r(1) * 6.2832, q = 45 + r(2) ** 1.3 * 115, d = norm([Math.cos(a) * Math.sin(q / R), pole * Math.cos(q / R), Math.sin(a) * Math.sin(q / R)]);
        const c = iceland(d); if (c > -4 || terrain(d) > -.015 || noise(d[0] * 26, d[1] * 26, d[2] * 26 + p * 7) < -.12 - c * .006) continue; // treiben in Feldern, nach draußen seltener
        const berg = r(3) < .035, size = berg ? 1.6 + r(4) * 1.8 : .5 + r(4) ** 3 * 3.6; if (lanes.some((l) => l[0] * d[0] + l[1] * d[1] + l[2] * d[2] > Math.cos((size + 6) / R))) continue;
        const e = norm([d[2], 0, -d[0]]), m = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]], n = 6 + Math.floor(r(5) * 3), top = berg ? 1 + r(6) * 1.4 : .16 + size * .05;
        const ring = (k, h, dx = 0) => Array.from({ length: n }, (_, j) => { const w = -(j + (r(10 + j) - .5) * .5) / n * 6.2832, s = size * k * (.75 + r(20 + j) * .4), x = Math.cos(w) * s + dx, y = Math.sin(w) * s, o = []; at(toWorld(norm(d.map((v, z) => v + (e[z] * x + m[z] * y) / R))), R + h, o); return o; });
        const low = ring(1.1, -.1), rim = ring(1, top), side = berg ? blend(C.ice, C.shore, .35) : C.ice;
        const skin = (A, B, cc) => { for (let j = 0; j < n; j++) { const k = (j + 1) % n; add(A[j], A[k], B[k], cc); add(A[j], B[k], B[j], cc); } };
        skin(low, rim, side); let last = rim;
        if (berg) { last = ring(.42, top + 1.4 + r(7) * 2.6, size * .2); skin(rim, last, C.firn); }
        for (let j = 1; j < n - 1; j++) add(last[0], last[j], last[j + 1], C.snow);
      }
      return { m: meshOf(pos, col), mid: [0, pole, 0], ang: 165 / R };
    });
  }
  /* Wälder: aus der Nähe die Bäume der Stadtkarte, weiter weg einfache Kegel und Kugeln an denselben Plätzen. */
  let kinds = [], simple = [];
  const oct = (h, r, y) => { const p = []; for (let i = 0; i < 5; i++) { const s = (k) => [Math.cos(k / 5 * 6.2832) * r, y, Math.sin(k / 5 * 6.2832) * r], A = s(i), B = s(i + 1); p.push(...B, ...A, 0, y + h, 0); if (y > .12) p.push(...A, ...B, 0, y - .16, 0); } return p; };
  function makeTrees() {
    lawnC = new Map();
    kinds = ['round', 'round', 'round', 'pine', 'pine', 'bush'].flatMap((k, i) => [0, 1, 2].map((j) => ({ k, ...G.baum(k, i * 9 + j) })));
    // einfache Bäume in der mittleren Farbe ihres Vorbilds
    simple = kinds.map((T) => {
      const p = T.k === 'pine' ? oct(.62, .2, .08) : T.k === 'bush' ? oct(.16, .13, .02) : oct(.3, .22, .24), c = [0, 0, 0], m = T.c.length / 3;
      let top = 0; for (let i = 1; i < T.p.length; i += 3) top = Math.max(top, T.p[i]);
      let k = 0; for (let i = 0; i < m; i++) if (T.p[i * 3 + 1] > top * .5) { k++; for (let j = 0; j < 3; j++) c[j] += T.c[i * 3 + j]; }
      return { k: T.k, p, c: Array.from({ length: p.length }, (_, i) => c[i % 3] / Math.max(1, k)) };
    });
  }
  function woods(t) {
    bn = 0; const per = SPOTS * 2 ** (MAX_LEVEL - t.level), num = 2 ** t.level, coarse = t.level < MAX_LEVEL - 1, more = [], fine = t.level === MAX_LEVEL && !G.low(), set = fine ? kinds : simple, needle = set.filter((x) => x.k === 'pine'), leaf = set.filter((x) => x.k !== 'pine');
    for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) {
      const gx = t.x * per + i, gy = t.y * per + j, r = (k) => rnd(gx + t.f * 7919, gy, k), r3 = r(3); if (r3 > .76) continue; // dichter wird es nirgends
      const d = faceDir(t.f, (t.x + (i + .1 + r(1) * .8) / per) / num, (t.y + (j + .1 + r(2) * .8) / per) / num);
      // Am Stadtrand stehen die Bäume so dicht wie auf der Stadtwiese und werden nach draußen weniger
      const w = toWorld(d), e = w[1] > .8 ? edge(w) : null, town = e ? Math.max(1 - smooth(6, 48, e.out), 1 - smooth(4, 40, portOut(e.x, e.z))) : 0;
      const extra = r(7) > mix(THIN, 1, town); if (extra && coarse) continue; // aus der Ferne stehen weniger da
      if (r3 > Math.max(.06 + smooth(.1, .3, noise(d[0] * 9, d[1] * 9, d[2] * 9)) * .7, town * (.42 + noise(d[0] * 40, d[1] * 40, d[2] * 40) * .3))) continue;
      if ((e && G.keepFree(e.x, e.z)) || atVillage(d)) continue;
      const h = terrain(d); if (h < .035 || h > .42 || Math.abs(d[1]) > .86) continue;
      if (e && e.dist < 200 ? G.onIsland(e.x, e.z, -.4) : nearRegion(d) > .5) continue;
      const pine = r(4) < Math.max(mix(.32, 1, smooth(.66, .86, Math.abs(d[1]))), smooth(.26, .34, h)), T = pick(pine ? needle : leaf, r(5));
      n.set(...w); q.setFromUnitVectors(up, n); const s = 1.1 + r(6) * .5, base = R + elevation(h) + crag(d, h) * CRAG + rise(w, h, d) - .03;
      room(T.p.length); bc.set(T.c, bn); more.push([T.p.length / 3, extra]);
      for (let k = 0; k < T.p.length; k += 3) { a.set(T.p[k] * s, T.p[k + 1] * s, T.p[k + 2] * s).applyQuaternion(q).addScaledVector(n, base); bp[bn++] = a.x; bp[bn++] = a.y - BALL; bp[bn++] = a.z; }
    }
    if (!bn) return null;
    const x = new Uint8Array(bn / 3); let o = 0; for (const [c, e] of more) { if (e) x.fill(1, o, o + c); o += c; }
    return mesh(G.snow(), x);
  }
  function buildTile(t) {
    // Felder je Kachel: Was aus der Ferne stehen bleibt (Stufe 3 und 4), ist doppelt so fein, nah auch das Bergland. Die groben sind nur Platzhalter.
    const high = () => { for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if (terrain(faceDir(t.f, (t.x + i / 4) / 2 ** t.level, (t.y + j / 4) / 2 ** t.level)) > .34) return true; return false; };
    const N = !G.low() && t.level > 2 && (t.level < 5 || high()) ? 32 : 16, num = 2 ** t.level, W = N + 1, D = [], T = [], P = [], L = [], low = 1 - Math.min(.05, t.size * .02 / R);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const d = faceDir(t.f, (t.x + i / N) / num, (t.y + j / N) / num), v = terrain(d), w = toWorld(d), rough = crag(d, v), r = R + elevation(v) + rough * CRAG + rise(w, v, d), p = [], l = [];
      at(w, r, p); at(w, r * low, l); D.push(d); T.push(v + rough * .05); P.push(p); L.push(l);
    }
    bn = 0; const put = (A, B, E, d) => tri3(A.p, B.p, E.p, tint((A.t + B.t + E.t) / 3, d)), zone = (v) => (v > EDGES[1] ? (v > EDGES[3] ? 4 : v > EDGES[2] ? 3 : 2) : v > EDGES[0] ? 1 : 0), Q = T.map(zone);
    // Dreiecke genau an der Küste und am Rand des Strands zerschneiden, sonst wird die Linie zackig
    const cut = (A, B, E, d, e) => {
      if (e === EDGES.length) { put(A, B, E, d); return; }
      const v = EDGES[e], a1 = A.t > v, b1 = B.t > v, e1 = E.t > v;
      if (a1 === b1 && b1 === e1) { cut(A, B, E, d, e + 1); return; }
      const [o, l, r] = b1 === e1 ? [A, B, E] : a1 === e1 ? [B, E, A] : [E, A, B]; // o liegt allein auf seiner Seite
      const on = (q) => { const k = (v - o.t) / (q.t - o.t); return { t: v, p: o.p.map((x, i) => mix(x, q.p[i], k)) }; }, L1 = on(l), R1 = on(r);
      cut(o, L1, R1, d, e + 1); cut(L1, l, r, d, e + 1); cut(L1, r, R1, d, e + 1);
    };
    const tri = (i, j, k) => {
      const A = D[i], B = D[j], E = D[k], d = norm([A[0] + B[0] + E[0], A[1] + B[1] + E[1], A[2] + B[2] + E[2]]);
      if (Q[i] === Q[j] && Q[j] === Q[k]) tri3(P[i], P[j], P[k], tint((T[i] + T[j] + T[k]) / 3, d)); else cut({ t: T[i], p: P[i] }, { t: T[j], p: P[j] }, { t: T[k], p: P[k] }, d, 0);
    };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const e = j * W + i, f = e + 1, g = e + W, h = g + 1;
      if ((i + j) % 2) { tri(e, f, h); tri(e, h, g); } else { tri(e, f, g); tri(f, h, g); }
    }
    // Schürze am Rand: verdeckt Spalten zwischen feinen und groben Nachbarn
    const skirt = (i, j) => { const c = tint((T[i] + T[j]) / 2, D[i]); tri3(P[i], L[i], P[j], c); tri3(P[j], L[i], L[j], c); };
    for (let i = 0; i < N; i++) { skirt(i, i + 1); skirt(N * W + i + 1, N * W + i); skirt((i + 1) * W, i * W); skirt(i * W + N, (i + 1) * W + N); }
    t.mesh = mesh(); t.wood = t.level >= MAX_LEVEL - 2 ? woods(t) : null; t.dense = N > 16 && t.level === 4 ? 1.5 : 1; t.used = turn; built.add(t);
  }
  const free = (t) => { drop(t.mesh); drop(t.wood); t.mesh = t.wood = null; t.slot = null; built.delete(t); };
  const roots = [0, 1, 2, 3, 4, 5].map((f) => makeTile(f, 0, 0, 0)), built = new Set();
  let turn = 0, frames = [];

  /* ---------- Freie Flächen: ein Rahmen, bis dort gebaut wird ---------- */
  function makeFrames() {
    for (const f of frames) drop(f.m);
    frames = REGIONS.filter((r) => r.status === 'frei').map((r) => {
      const place = placer(r), pos = [], col = [];
      const dash = (x0, y0, x1, y1) => { for (const [x, y] of [[x0, y1], [x1, y1], [x1, y0], [x0, y1], [x1, y0], [x0, y0]]) { at(toWorld(place(x, y)), GROUND + .12, pos); col.push(1, 1, 1); } };
      for (let x = 0; x < r.w; x += 4) { dash(x, 0, x + 2, .6); dash(x, r.h - .6, x + 2, r.h); }
      for (let y = 0; y < r.h; y += 4) { dash(0, y, .6, y + 2); dash(r.w - .6, y, r.w, y + 2); }
      return { m: meshOf(pos, col), mid: dirOf(r.lat, r.lon), ang: Math.hypot(r.w, r.h) / 2 / R };
    });
  }

  /* ---------- Himmel und Weltraum: nur aus der Ferne ---------- */
  const sky = createSky(moving, still), space = sky.space; let sun = sunAt(12), moon = moonAt(12, 0), ready = false;

  /* ---------- Auswahl je Bild ---------- */
  const fr = new THREE.Frustum(), M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), ball = new THREE.Sphere(), stat = { tiles: 0, built: 0, late: 0, ahead: 0 };
  const sizeOf = (viewH) => clamp(viewH * (G.low() ? .5 : .22), 10, 100);
  // Kacheln für eine Kamera aussuchen. grow: so viel größer als das Bild
  function chooser(cam, ax, size, grow = 1) {
    M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (grow !== 1) M4.premultiply(M5.makeScale(1 / grow, 1 / grow, 1));
    const inView = (t) => {
      if (!t.w) { t.w = toWorld(t.mid); t.r = R + elevation(terrain(t.mid)); }
      ball.center.set(mid.value.x + t.w[0] * t.r, t.w[1] * t.r - BALL, mid.value.y + t.w[2] * t.r); ball.radius = t.ang * R + Math.min(MAX_H, 1 + t.size * .4);
      return fr.intersectsSphere(ball);
    };
    fr.setFromProjectionMatrix(M4); return () => selectTiles(roots, ax, inView, (t) => !!t.mesh, size);
  }
  function tidy() {
    const max = G.low() || G.small ? CACHE_SMALL : CACHE;
    if (built.size > max) [...built].filter((t) => t.level > 0 && t.used < turn).sort((p, o) => p.used - o.used).slice(0, built.size - max).forEach(free);
  }
  const FAR_TONE = new THREE.Color(1.04, 1.13, 1.32); // aus der Ferne neutraleres Licht, sonst wirken Meer und Schnee sandig
  return {
    stat, regions: REGIONS.map((r) => ({ ...r, dir: toWorld(dirOf(r.lat, r.lon)) })),
    height: (d, w) => { const t = terrain(d); return R + elevation(t) + rise(w, t, d) - BALL; }, // Bodenhöhe auf der flachen Karte
    // Neue Jahreszeit oder andere Kartengröße: alles neu bauen
    reset() { for (const t of [...built]) free(t); for (const k in COL) C[k] = rgb(/^(snow|rock|cliff|ice|firn)$/.test(k) ? COL[k] : G.season(COL[k], 'ground')); makeTrees(); makeFrames(); makeFloes(); },
    // Tageszeit: Dunst am Horizont, Stand von Sonne und Mond. day: Spieltage seit Beginn
    light(air, hour, lean, day) { haze.value.set(air); sun = sunAt(hour, lean); moon = moonAt(hour, day); },
    // Wolken und Lufthülle, vor jedem Bild. k: wie stark (0 über der Stadt)
    sky(renderer, cam, k, far, dt) { return sky.update(renderer, cam, sun, moon, k, far, dt, G.low() || G.small); },
    // Im Voraus bauen, solange nichts anderes zu tun ist: Kacheln für Blicke, die als Nächstes kommen können (weiter weg, zur Seite).
    // views: [{ cam, axis, grow }], das Wahrscheinlichste zuerst. Gibt true zurück, solange noch etwas fehlt.
    ahead(views, ms) {
      const start = performance.now(), max = G.low() || G.small ? CACHE_SMALL : CACHE;
      while (views.length) {
        const v = views[0], choose = chooser(v.cam, toPlanet([v.axis.x, v.axis.y, v.axis.z]), sizeOf(v.cam.top - v.cam.bottom), v.grow); let s = choose();
        while (s.want.length) {
          for (const t of s.want) { if (performance.now() - start > ms) return true; if (built.size >= max) return false; buildTile(t); stat.ahead++; }
          s = choose();
        }
        for (const t of s.used) t.used = turn;
        views.shift(); if (performance.now() - start > ms) return true;
      }
      return false;
    },
    // Shader für die Ferne schon im Hintergrund übersetzen und die Wolken vorbereiten, sonst stockt es beim ersten Herauszoomen
    warm(renderer, cam, target) {
      if (!ready) {
        ready = true; const g = new THREE.Group(), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
        g.add(new THREE.Mesh(geo, far1), new THREE.Mesh(space.geometry, space.material)); renderer.setRenderTarget(target); renderer.compileAsync(g, cam, still).catch(() => {}); renderer.setRenderTarget(null);
      }
      return sky.warm(renderer, G.low() || G.small);
    },
    // axis: Richtung zur Kamera, far: 0 Stadt bis 1 ganze Kugel, ms: Zeit zum Bauen.
    // Gibt true zurück, solange noch etwas fehlt.
    update(cam, axis, far, ms) {
      const start = performance.now(), viewH = cam.top - cam.bottom, ax = toPlanet([axis.x, axis.y, axis.z]), size = sizeOf(viewH); turn++;
      const choose = chooser(cam, ax, size), slot = slots.reduce((p, o) => (o.t0 < p.t0 ? o : p)); let s = choose(), open = false, late = false;
      while (s.want.length && !open) {
        for (const t of s.want) {
          if (t.level > 0 && performance.now() - start > ms) { open = true; break; }
          buildTile(t); stat.late++; if (t.wood && !(t.up && t.up.wood && t.up.wood.visible)) { t.slot = slot; late = true; } // zu spät fertig: weich einblenden
        }
        s = choose();
      }
      if (late) slot.t0 = start;
      // Bäume blenden mit der Entfernung aus, bevor die gröberen Kacheln ohne sie übernehmen
      shown.value.set(1 - smooth(60, 77, size), 1 - smooth(17, 25.5, size));
      for (const o of slots) { const k = (start - o.t0) / 1000 / BORN; o.mat.userData.fade.uGrow.value = clamp(k, 0, 1); o.done = k >= 1; if (!o.done) open = true; }
      const all = shown.value.y >= 1;
      for (const t of built) { t.mesh.visible = false; if (t.wood) t.wood.visible = false; }
      for (const t of s.draw) {
        t.mesh.visible = true; if (!t.wood) continue;
        if (t.slot && t.slot.done) t.slot = null;
        t.wood.visible = shown.value.x > 0; t.wood.material = t.slot ? t.slot.mat : all ? ground : far1;
      }
      for (const t of s.used) t.used = turn;
      for (const f of [...frames, ...floes]) f.m.visible = !behindHorizon(ax, f.mid, f.ang, 1);
      tidy();
      sky.behind(cam, sun, moon, far);
      tone.value.setRGB(1, 1, 1).lerp(FAR_TONE, far);
      stat.tiles = s.draw.length; stat.built = built.size;
      return open;
    },
  };
}
