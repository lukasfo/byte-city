/*
 * Byte City – Planet (Konzept, siehe docs/PLANET.md). Eigene Seite /planet, das Spiel selbst benutzt sie noch nicht.
 * Gebaut und gezeichnet wird nur, was im Blickfeld und vor dem Horizont liegt, nah fein und fern grob.
 * Steht das Bild still, wird gar nichts gezeichnet. Häuser, Straßen und Bäume kommen aus der Spielkarte (map3d.js),
 * dazu gleiches Licht und nah derselbe schräge Blick, damit beides gleich aussieht.
 */
import * as THREE from 'three';
import './map3d.js';
import { R, LAND, GROUND, MAX_H, MAX_LEVEL, REGIONS, nearRegion, clamp, mix, smooth, dirOf, latLon, wrapLon, axes, noise, terrain, elevation, placer,
  faceDir, makeTile, behindHorizon, selectTiles } from './planet-gelaende.js';

const $ = (id) => document.getElementById(id);
const cv = $('planet'), CITY = REGIONS[0];
const MIN_D = 14, MAX_D = 1500, CACHE = 420, BUDGET = 7; // Abstand zur Oberfläche, Kacheln im Speicher, Bauzeit je Bild in ms
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Szene ---------- */
let gl;
try { gl = new THREE.WebGLRenderer({ canvas: cv, antialias: true }); } catch (e) { $('msg').textContent = 'Der Planet braucht 3D-Grafik (WebGL), die dieser Browser gerade nicht anbietet.'; throw e; }
gl.info.autoReset = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(42, 1, 1, 4000);
const SPACE = new THREE.Color('#0b1530'), SKY = new THREE.Color('#9fd3f2');
scene.background = new THREE.Color();
// Licht wie auf der Spielkarte am Tag
const sun = new THREE.DirectionalLight('#ffe2b4', 1.75), hemi = new THREE.HemisphereLight('#fff0d4', '#b09a6c', 1.25);
gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap; gl.shadowMap.autoUpdate = false;
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02;
scene.add(sun, sun.target, hemi);
const ground = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const starMat = new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, transparent: true, depthWrite: false });
{
  const p = []; for (let i = 0; i < 900; i++) { const z = noise(i * 3.1, .5, 0), a = i * 2.39996, y = clamp(z * 1.4, -1, 1), r = Math.sqrt(1 - y * y); p.push(r * Math.cos(a) * 3000, y * 3000, r * Math.sin(a) * 3000); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  const s = new THREE.Points(g, starMat); s.frustumCulled = false; s.renderOrder = -2; scene.add(s);
}
const air = new THREE.Mesh(new THREE.SphereGeometry(R * 1.12, 64, 40), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 1 } },
  vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(p.xyz);gl_Position=projectionMatrix*p;}',
  fragmentShader: 'uniform float k;varying vec3 n,v;void main(){float a=pow(clamp(dot(n,v)*1.9,0.,1.),3.);gl_FragColor=vec4(.42,.72,1.,a*k*.75);}',
}));
air.renderOrder = -1; scene.add(air);

/* ---------- Dreiecke mit Farbe sammeln ---------- */
const cache = new Map();
const rgb = (hex) => { let c = cache.get(hex); if (!c) { const t = new THREE.Color(hex); cache.set(hex, c = [t.r, t.g, t.b]); } return c; };
function mesh(pos, col) { // col als Uint8Array (0 bis 255) oder Zahlen von 0 bis 1
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos instanceof Float32Array ? pos : new Float32Array(pos), 3));
  g.setAttribute('color', new THREE.BufferAttribute(col instanceof Uint8Array ? col : Uint8Array.from(col, (v) => Math.min(1, v) * 255 + .5), 3, true));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, ground); m.matrixAutoUpdate = false; m.visible = false; m.receiveShadow = true; scene.add(m); return m;
}
const drop = (m) => { scene.remove(m); m.geometry.dispose(); };

/* ---------- Gelände-Kacheln ---------- */
const C = { deep: rgb('#3592d6'), water: rgb('#41b0ea'), shore: rgb('#7fd6f2'), sand: rgb('#e9d7a6'), grass: rgb('#97d158'), grass2: rgb('#8dcf55'), wood: rgb('#6fb446'), dry: rgb('#c9c56a'), rock: rgb('#a08d78'), snow: rgb('#f4f7fa') };
const blend = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
function tint(t, d) {
  const lat = Math.abs(d[1]), v = noise(d[0] * 9, d[1] * 9, d[2] * 9), cold = smooth(.86, .93, lat + v * .04);
  if (t <= 0) return blend(blend(C.shore, blend(C.water, C.deep, smooth(-.18, -.45, t)), smooth(0, -.1, t)), C.snow, cold);
  if (t < .03) return blend(C.sand, C.snow, cold);
  const calmK = nearRegion(d);
  let c = v > .15 ? blend(C.grass, C.wood, smooth(.15, .4, v)) : blend(C.grass, C.grass2, smooth(0, -.4, v));
  c = blend(c, C.dry, smooth(.35, .1, lat) * smooth(.05, .5, noise(d[0] * 4 + 9, d[1] * 4, d[2] * 4)));
  if (calmK) c = blend(c, C.grass, calmK);
  c = blend(c, C.rock, smooth(.36, .5, t));
  return blend(c, C.snow, Math.max(cold, smooth(.56, .64, t)));
}
/* Wälder: Bäume der Spielkarte auf den feinen Kacheln. Die Plätze hängen am Raster der feinsten Stufe, so stehen sie in jeder Stufe gleich. */
const KINDS = ['round', 'round', 'round', 'pine', 'pine', 'bush'].flatMap((k, i) => [0, 1, 2].map((j) => ({ k, ...BCMap.baum(k, i * 9 + j) })));
const SPOTS = 9; // Raster je feinster Kachel und Richtung
function woods(t) {
  const per = SPOTS * 2 ** (MAX_LEVEL - t.level), n = 2 ** t.level, pos = [], col = [];
  for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) {
    const gx = t.x * per + i, gy = t.y * per + j, q = (k) => rnd(gx + t.f * 7919, gy, k);
    const d = faceDir(t.f, (t.x + (i + .1 + q(1) * .8) / per) / n, (t.y + (j + .1 + q(2) * .8) / per) / n);
    const wood = smooth(.1, .3, noise(d[0] * 9, d[1] * 9, d[2] * 9));
    if (q(3) > .06 + wood * .8) continue;
    const h = terrain(d); if (h < .035 || h > .42 || Math.abs(d[1]) > .86 || nearRegion(d) > .5) continue;
    const cold = Math.abs(d[1]) > .7 || h > .3, list = KINDS.filter((x) => (cold ? x.k === 'pine' : q(4) < .3 ? x.k === 'pine' : x.k !== 'pine')), T = pick(list, q(5));
    // aufrecht stehen: zwei Achsen quer zur Richtung
    const l = Math.hypot(d[0], d[2]), ex = d[2] / l, ez = -d[0] / l, nx = -d[1] * d[0] / l, ny = l, nz = -d[1] * d[2] / l, r = R + elevation(h) - .03, s = 1.5 + q(6) * .6;
    for (let k = 0; k < T.p.length; k += 3) {
      const a = T.p[k] * s, u = r + T.p[k + 1] * s, b = -T.p[k + 2] * s;
      pos.push(d[0] * u + ex * a + nx * b, d[1] * u + ny * b, d[2] * u + ez * a + nz * b);
    }
    for (const c of T.c) col.push(c);
  }
  if (!pos.length) return null;
  const m = mesh(pos, col); m.castShadow = true; return m;
}
const N = 16;
function buildTile(t) {
  const n = 2 ** t.level, W = N + 1, D = [], T = [], P = [], pos = [], col = [];
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const d = faceDir(t.f, (t.x + i / N) / n, (t.y + j / N) / n), v = terrain(d), r = R + elevation(v);
    D.push(d); T.push(v); P.push([d[0] * r, d[1] * r, d[2] * r]);
  }
  const tri = (a, b, c) => {
    pos.push(...P[a], ...P[b], ...P[c]);
    const k = tint((T[a] + T[b] + T[c]) / 3, D[a]); col.push(...k, ...k, ...k);
  };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
    if ((i + j) % 2) { tri(a, b, d); tri(a, d, c); } else { tri(a, b, c); tri(b, d, c); }
  }
  // Schürze am Rand: verdeckt Spalten zwischen feinen und groben Nachbarn
  const low = 1 - Math.min(.05, t.size * .02 / R);
  const skirt = (a, b) => {
    const A = P[a], B = P[b], A2 = A.map((v) => v * low), B2 = B.map((v) => v * low), k = tint((T[a] + T[b]) / 2, D[a]);
    pos.push(...A, ...A2, ...B, ...B, ...A2, ...B2); for (let i = 0; i < 6; i++) col.push(...k);
  };
  for (let i = 0; i < N; i++) { skirt(i, i + 1); skirt(N * W + i + 1, N * W + i); skirt((i + 1) * W, i * W); skirt(i * W + N, (i + 1) * W + N); }
  t.mesh = mesh(pos, col); if (t.level >= MAX_LEVEL - 1) t.wood = woods(t); t.used = frameNo; built.add(t);
}
const roots = [0, 1, 2, 3, 4, 5].map((f) => makeTile(f, 0, 0, 0)), built = new Set();
function trim() {
  if (built.size <= CACHE) return;
  const old = [...built].filter((t) => t.level > 0 && t.used < frameNo).sort((a, b) => a.used - b.used);
  for (const t of old.slice(0, built.size - CACHE)) { drop(t.mesh); if (t.wood) drop(t.wood); t.mesh = t.wood = null; built.delete(t); }
}

/* ---------- Stadt: die Spielkarte, in Blöcke aus 8 × 8 Feldern zerlegt und auf die Kugel gebogen ---------- */
const BL = 8, LIFT = .25; // die Stadt liegt etwas über dem Gelände, der See ist eingelassen
const LODS = [.45, .16, 0]; // kleinste Kantenlänge, die eine Stufe noch zeigt: fern nur Häuser und Dächer, nah alles
const blocks = new Map(); let sheet = null, ring = null, model = null;
const { up: CU, east: CE, north: CN } = axes(CITY.lat, CITY.lon), CX = (CITY.w - 1) / 2, CZ = (CITY.h - 1) / 2;
// Kartenpunkt (x nach Osten, y nach oben, z nach Süden, wie in map3d.js) auf die Kugel biegen
function bend(x, y, z, out, o) {
  const u = (x - CX) / R, v = (CZ - z) / R, a = Math.hypot(u, v), s = a < 1e-6 ? 1 : Math.sin(a) / a, c = Math.cos(a), r = GROUND + LIFT + y;
  for (let i = 0; i < 3; i++) out[o + i] = (CU[i] * c + (CE[i] * u + CN[i] * v) * s) * r;
}
class Pen { // flache Vierecke in Kartenfeldern
  constructor(at) { this.at = at; this.pos = []; this.col = []; }
  p(x, y, h) { const d = this.at(x, y), r = GROUND + h; this.pos.push(d[0] * r, d[1] * r, d[2] * r); }
  flat(x0, y0, x1, y1, h, hex) {
    const k = rgb(hex); this.p(x0, y1, h); this.p(x1, y1, h); this.p(x1, y0, h); this.p(x0, y1, h); this.p(x1, y0, h); this.p(x0, y0, h);
    for (let i = 0; i < 6; i++) this.col.push(...k);
  }
}
const rnd = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + k * 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const pick = (l, r) => l[Math.floor(r * l.length) % l.length];

function blockAt(x, z) {
  const bx = Math.floor((x + .5) / BL), bz = Math.floor((z + .5) / BL), k = bx + ',' + bz; let b = blocks.get(k);
  if (!b) {
    const m = [0, 0, 0]; bend((bx + .5) * BL - .5, 0, (bz + .5) * BL - .5, m, 0); const c = new THREE.Vector3(...m);
    blocks.set(k, b = { mid: c.clone().normalize().toArray(), ball: new THREE.Sphere(c, BL * .75 + 2.5), n: 0, p: new Float32Array(9 * 2048), c: new Uint8Array(3 * 2048), lod: [null, null, null], used: 0 });
  }
  return b;
}
function put(a, b, c, r, g, bl) { // Dreieck einsortieren; lange werden geteilt, sonst versinken sie in der Krümmung
  const L = [[a, b, c], [b, c, a], [c, a, b]].map((t) => [Math.hypot(t[0][0] - t[1][0], t[0][1] - t[1][1], t[0][2] - t[1][2]), t]).sort((x, y) => y[0] - x[0])[0];
  if (L[0] > 2.2) { const [p, q, o] = L[1], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]; put(p, m, o, r, g, bl); put(m, q, o, r, g, bl); return; }
  const B = blockAt((a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3), o = B.n * 9;
  if (o + 9 > B.p.length) { const p = new Float32Array(B.p.length * 2), k = new Uint8Array(B.c.length * 2); p.set(B.p); k.set(B.c); B.p = p; B.c = k; }
  B.p.set(a, o); B.p.set(b, o + 3); B.p.set(c, o + 6); B.c[B.n * 3] = r; B.c[B.n * 3 + 1] = g; B.c[B.n * 3 + 2] = bl; B.n++;
}
function* loadModel(v) {
  for (const { p, c } of BCMap.modell(v)) {
    for (let i = 0; i < p.length; i += 9) {
      put([p[i], p[i + 1], p[i + 2]], [p[i + 3], p[i + 4], p[i + 5]], [p[i + 6], p[i + 7], p[i + 8]], Math.min(1, c[i]) * 255 + .5, Math.min(1, c[i + 1]) * 255 + .5, Math.min(1, c[i + 2]) * 255 + .5);
      if (i % 9000 === 0) yield;
    }
    yield;
  }
}
function buildBlock(b, lod) {
  const min = LODS[lod], P = b.p, pos = new Float32Array(b.n * 9), col = new Uint8Array(b.n * 9); let n = 0;
  for (let t = 0; t < b.n; t++) {
    const o = t * 9;
    if (min && Math.max(Math.hypot(P[o] - P[o + 3], P[o + 1] - P[o + 4], P[o + 2] - P[o + 5]), Math.hypot(P[o + 3] - P[o + 6], P[o + 4] - P[o + 7], P[o + 5] - P[o + 8]), Math.hypot(P[o] - P[o + 6], P[o + 1] - P[o + 7], P[o + 2] - P[o + 8])) < min) continue;
    for (let i = 0; i < 9; i += 3) { bend(P[o + i], P[o + i + 1], P[o + i + 2], pos, n + i); col[n + i] = b.c[t * 3]; col[n + i + 1] = b.c[t * 3 + 1]; col[n + i + 2] = b.c[t * 3 + 2]; }
    n += 9;
  }
  const m = mesh(pos.slice(0, n), col.slice(0, n)); m.castShadow = true; return m;
}
function setupCity(v) {
  // Flaches Blatt für die Ferne und solange die Häuser noch entstehen
  const m = v.map, set = (l) => new Set(l.map(([x, y]) => x + ',' + y)), road = set(m.roads), water = set(m.water), P = new Pen(placer(CITY));
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const k = x + ',' + y, h = LIFT - .03; P.flat(x, y, x + 1, y + 1, h, water.has(k) ? '#58c2ef' : road.has(k) ? '#585b63' : BCMap.grassAt(x, y));
    if (!road.has(k) && !water.has(k) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => road.has((x + a) + ',' + (y + b))) && rnd(x, y, 9) < .6) P.flat(x + .15, y + .15, x + .85, y + .85, h + .01, pick(['#d9583f', '#b8432f', '#4f74a8', '#e0874a', '#d9dde0', '#f2d7b0'], rnd(x, y, 8)));
  }
  sheet = mesh(P.pos, P.col);
  const steps = 160, out = [], pos = [], col = [], push = (q, hex) => { for (const [x, y, z] of q) { const o = [0, 0, 0]; bend(x, y, z, o, 0); pos.push(...o); col.push(...rgb(hex)); } };
  model = loadModel(v); model.next(); // danach kennt map3d.js die Größe der Karte
  // Wiesenrand um das Spielfeld bis dorthin, wo auf der Spielkarte die Insel endet, dann sanft ins Gelände
  for (let i = 0; i <= steps; i++) {
    const a = i / steps * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), at = (r) => [CX + c * r, CZ + s * r];
    const r0 = Math.min(m.w / 2 / Math.max(Math.abs(c), 1e-9), m.h / 2 / Math.max(Math.abs(s), 1e-9)); let r1 = r0; while (BCMap.onIsland(...at(r1 + .5))) r1 += .5;
    const row = []; for (let k = 0; k <= 12; k++) { const [x, z] = at(mix(r0 - (k ? 0 : .8), r1, k / 12)); row.push([x, k ? 0 : -.04, z]); }
    const [x, z] = at(r1 + 4); row.push([x, -LIFT - .05, z]); out.push(row);
  }
  for (let i = 0; i < steps; i++) for (let k = 0; k < 13; k++) {
    const a = out[i][k], b = out[i + 1][k], c = out[i + 1][k + 1], d = out[i][k + 1], hex = BCMap.grassAt(Math.round(a[0]), Math.round(a[2]));
    push([a, b, c, a, c, d], hex);
  }
  ring = mesh(pos, col);
}

/* ---------- Freie Flächen: nur ein Rahmen und ein Schild ---------- */
const frames = REGIONS.filter((r) => r.status === 'frei').map((r) => {
  const at = placer(r), P = new Pen(at), k = '#ffffff';
  const dash = (x0, y0, x1, y1) => P.flat(x0, y0, x1, y1, .12, k);
  for (let x = 0; x < r.w; x += 4) { dash(x, 0, x + 2, .6); dash(x, r.h - .6, x + 2, r.h); }
  for (let y = 0; y < r.h; y += 4) { dash(0, y, .6, y + 2); dash(r.w - .6, y, r.w, y + 2); }
  return { m: mesh(P.pos, P.col), mid: dirOf(r.lat, r.lon), ang: Math.hypot(r.w, r.h) / 2 / R };
});

/* ---------- Wolken: nur aus der Ferne ---------- */
const puff = new THREE.IcosahedronGeometry(1, 0), cloudMat = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: .3, flatShading: true });
const clouds = Array.from({ length: 34 }, (_, i) => {
  const mid = dirOf(Math.asin(rnd(i, 1, 1) * 1.7 - .85) * 180 / Math.PI, rnd(i, 2, 1) * 360), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...mid));
  const m = new THREE.InstancedMesh(puff, cloudMat, 5), M = new THREE.Matrix4(), base = new THREE.Vector3(...mid).multiplyScalar(R + 24);
  for (let k = 0; k < 5; k++) {
    const s = 4 + rnd(i, k, 3) * 6, o = new THREE.Vector3((k - 2) * 7, 0, (rnd(i, k, 4) - .5) * 9).applyQuaternion(q);
    m.setMatrixAt(k, M.compose(base.clone().add(o), q, new THREE.Vector3(s * 1.3, s * .55, s)));
  }
  m.computeBoundingSphere(); m.visible = false; scene.add(m);
  return { m, mid, ang: 22 / R };
});

/* ---------- Kamera: ein Punkt auf der Kugel, Abstand und Drehung. Nah kippt der Blick wie auf der Stadtkarte. ---------- */
const view = { lat: 26, lon: 4, d: 1080, turn: 0 };
let goal = view.d, anchor = null, spin = null, flight = null;
const v3 = (a, k = 1) => new THREE.Vector3(a[0] * k, a[1] * k, a[2] * k);
const NEAR_FOV = .56; // nah schaut die Kamera mit engerem Winkel von weiter weg, fast wie die Spielkarte ohne Fluchtpunkt
let baseFov = 42, lens = 1;
const tan = (deg) => Math.tan(deg * Math.PI / 360);
const tiltAt = (d) => mix(54, 0, smooth(45, 420, d)) * Math.PI / 180;
function place(c = cam) {
  view.lat = clamp(view.lat, -84, 84); view.lon = wrapLon(view.lon); view.d = clamp(view.d, MIN_D, MAX_D);
  const { up, east, north } = axes(view.lat, view.lon), near = 1 - smooth(45, 420, view.d), t = tiltAt(view.d), U = v3(up), h = view.turn - near * Math.PI / 4; // nah steht die Karte auf der Ecke wie im Spiel
  c.fov = baseFov * mix(1, NEAR_FOV, near); lens = tan(c.fov) / tan(baseFov); const far = view.d / lens;
  const fwd = v3(north, Math.cos(h)).add(v3(east, Math.sin(h)));
  c.position.copy(U).multiplyScalar(GROUND).addScaledVector(U, Math.cos(t) * far).addScaledVector(fwd, -Math.sin(t) * far);
  c.up.copy(fwd).multiplyScalar(Math.cos(t)).addScaledVector(U, Math.sin(t));
  c.lookAt(U.multiplyScalar(GROUND));
  const l = c.position.length(); c.near = Math.max(.5, (l - R - MAX_H) * .3); c.far = Math.sqrt(l * l - R * R) + 260;
  if (view.d > 200) c.far = 4600;
  c.updateProjectionMatrix(); c.updateMatrixWorld();
}
const ray = new THREE.Raycaster(), ball = new THREE.Sphere(new THREE.Vector3(), GROUND), hit = new THREE.Vector3();
function under(px, py) { // Ort auf der Kugel unter dem Zeiger
  ray.setFromCamera(new THREE.Vector2(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2), cam);
  return ray.ray.intersectSphere(ball, hit) ? latLon(hit.clone().normalize().toArray()) : null;
}
function pull(a) { // dreht den Planeten so, dass der gegriffene Ort wieder unter dem Zeiger liegt
  for (let i = 0; i < 3; i++) {
    const now = under(a.x, a.y); if (!now) return;
    view.lat += clamp(a.lat - now.lat, -12, 12); view.lon += clamp(wrapLon(a.lon - now.lon), -25, 25); place();
  }
}
function zoomAt(f, x = innerWidth / 2, y = innerHeight / 2) {
  flight = spin = null; goal = clamp(goal * f, MIN_D, MAX_D);
  const p = under(x, y); anchor = p && { ...p, x, y }; wake();
}
function fly(lat, lon, d) {
  spin = anchor = null; goal = d;
  const dl = wrapLon(lon - view.lon), way = Math.hypot(lat - view.lat, dl);
  if (calm) { Object.assign(view, { lat, lon, d, turn: 0 }); wake(); return; }
  flight = { t: 0, len: clamp(900 + way * 14, 1200, 2800), a: { ...view }, lat, dl, d, hop: Math.max(0, way * 7 - Math.max(view.d, d)) }; wake();
}
function step(dt) { // true, solange sich etwas bewegt
  if (flight) {
    const f = flight; f.t = Math.min(1, f.t + dt / f.len); const k = smooth(0, 1, f.t);
    view.lat = mix(f.a.lat, f.lat, k); view.lon = f.a.lon + f.dl * k; view.turn = f.a.turn * (1 - k);
    view.d = Math.exp(mix(Math.log(f.a.d), Math.log(f.d), k)) + f.hop * Math.sin(Math.PI * k);
    if (f.t >= 1) flight = null;
    return true;
  }
  let on = false;
  if (Math.abs(goal / view.d - 1) > .002) { view.d *= (goal / view.d) ** (1 - Math.exp(-dt / 90)); place(); if (anchor) pull(anchor); on = true; } else if (view.d !== goal) { view.d = goal; anchor = null; on = true; }
  if (spin) { view.lat += spin.lat * dt; view.lon += spin.lon * dt; const k = Math.exp(-dt / 260); spin.lat *= k; spin.lon *= k; if (Math.hypot(spin.lat, spin.lon) * R < view.d * .00004) spin = null; on = true; }
  return on;
}

/* ---------- Auswahl und Bild ---------- */
let frameNo = 0, frozen = null, busy = true, running = false, last = 0;
const eye = new THREE.PerspectiveCamera(), fr = new THREE.Frustum(), M4 = new THREE.Matrix4(), tmpBall = new THREE.Sphere(), stat = {};
function choose() {
  const start = performance.now(), left = () => performance.now() - start < BUDGET;
  eye.copy(cam); fr.setFromProjectionMatrix(M4.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse));
  const c = eye.position.toArray(), sees = (o) => !behindHorizon(c, o.mid, o.ang) && fr.intersectsSphere(o.m.boundingSphere || o.m.geometry.boundingSphere);
  const inView = (t) => { tmpBall.center.set(...t.mid).multiplyScalar(R + 4); tmpBall.radius = t.ang * R + MAX_H; return fr.intersectsSphere(tmpBall); };
  const pickNow = () => selectTiles(roots, c, inView, (t) => !!t.mesh, lens);
  let s = pickNow(), open = false;
  while (s.want.length) {
    for (const t of s.want) { if (t.level > 0 && !left()) { open = true; break; } buildTile(t); }
    if (open) break;
    s = pickNow();
  }
  if (open) s = pickNow();
  for (const t of built) { t.mesh.visible = false; if (t.wood) t.wood.visible = false; }
  for (const t of s.draw) { t.mesh.visible = true; if (t.wood) t.wood.visible = view.d < 220; t.used = frameNo; }
  // Stadt: fern ein flaches Blatt, sonst nur die Blöcke im Blick
  let nb = 0;
  if (sheet) {
    const o = CU, dist = eye.position.distanceTo(tmpBall.center.set(...o).multiplyScalar(GROUND)) * lens, far = dist > 700, on = sees({ m: ring, mid: o, ang: 75 / R });
    ring.visible = on; sheet.visible = on && (far || !!model);
    for (const b of blocks.values()) {
      for (const m of b.lod) if (m) m.visible = false;
      if (far || model || behindHorizon(c, b.mid, .02, 4) || !fr.intersectsSphere(b.ball)) continue;
      const near = eye.position.distanceTo(b.ball.center) * lens, want = near < 75 ? 2 : near < 230 ? 1 : 0;
      if (!b.lod[want]) { if (left()) b.lod[want] = buildBlock(b, want); else open = true; }
      const m = b.lod[want] || b.lod.find(Boolean); b.used = frameNo;
      if (m) { m.visible = true; nb++; } else sheet.visible = true; // bis der Block fertig ist, liegt dort das flache Blatt
    }
    for (const b of blocks.values()) if (frameNo - b.used > 240) for (const i of [1, 2]) if (b.lod[i]) { drop(b.lod[i]); b.lod[i] = null; }
  }
  for (const f of frames) f.m.visible = sees(f);
  for (const f of clouds) f.m.visible = view.d > 330 && sees(f);
  trim(); busy = open;
  Object.assign(stat, { tiles: s.draw.length, blocks: nb });
}
// Sonne und Schatten: Richtung wie auf der Spielkarte (von Südwesten). Die Schattenkarte deckt nur die Umgebung ab und wird nur
// neu berechnet, wenn man ein Stück weiter ist oder andere Teile im Bild sind. Aus der Ferne gibt es keine Schatten.
const tint2 = new THREE.Color();
let shade = { x: 0, y: 0, z: 0, ext: 0, sig: '' };
function light(up, east, north) {
  const on = view.d < 330, c = v3(up, GROUND), city = c.distanceTo(tmpBall.center.set(...CU).multiplyScalar(GROUND)) < 90;
  const ext = view.d < 45 ? 45 : view.d < 110 ? 90 : 170, old = shade; let sig = '';
  if (on) scene.children.forEach((o) => { if (o.visible && o.castShadow && o.isMesh) sig += o.id + ','; });
  if (on && ext === old.ext && sig === old.sig && Math.hypot(c.x - old.x, c.y - old.y, c.z - old.z) < ext * .15) return;
  shade = { x: c.x, y: c.y, z: c.z, ext: on ? ext : 0, sig };
  const [U, E, N2] = city ? [CU, CE, CN] : [up, east, north];
  sun.target.position.copy(c); sun.position.copy(c).addScaledVector(v3(U), 120).addScaledVector(v3(E), -60).addScaledVector(v3(N2), -84); sun.target.updateMatrixWorld();
  sun.shadow.intensity = 1 - smooth(230, 330, view.d);
  if (!on) return;
  Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 420 }); sun.shadow.camera.updateProjectionMatrix();
  gl.shadowMap.needsUpdate = true;
}
function draw() {
  const k = smooth(60, 420, view.d); scene.background.copy(SKY).lerp(SPACE, k); starMat.opacity = k; air.material.uniforms.k.value = k; air.visible = k > 0;
  const { up, east, north } = axes(view.lat, view.lon);
  // Aus der Ferne neutraleres Licht, sonst wirken Schnee und Wolken sandig
  const w = smooth(150, 600, view.d); sun.color.set('#ffe2b4').lerp(tint2.set('#fff6e8'), w); sun.intensity = mix(1.75, 2.1, w); hemi.color.set('#fff0d4').lerp(tint2.set('#eef5ff'), w); hemi.intensity = mix(1.25, 1.5, w);
  hemi.position.copy(v3(up)); light(up, east, north);
  gl.info.reset(); gl.render(scene, cam);
}
const now0 = () => performance.now();
function wake() { if (running || document.hidden) return; running = true; last = performance.now(); requestAnimationFrame(loop); }
function loop(now) {
  if (document.hidden) { running = false; return; }
  const dt = Math.min(60, Math.max(1, now - last)); last = now; frameNo++;
  const t0 = performance.now(), moves = step(dt); place();
  if (model) { const end = now0() + (moves ? 6 : 24); while (now0() < end) if (model.next().done) { model = null; break; } } // Häuser nach und nach übernehmen
  if (!frozen) choose(); else busy = false;
  if (model) busy = true;
  draw(); stat.ms = performance.now() - t0; labels(); if ($('tech').open) report(moves || busy);
  if (moves || busy || ptr.size) requestAnimationFrame(loop); else { running = false; if ($('tech').open) report(false); }
}

/* ---------- Schilder und Anzeige ---------- */
const signs = REGIONS.map((r) => {
  const b = document.createElement('button'); b.textContent = r.status === 'frei' ? 'Frei für später' : r.name; if (r.status === 'frei') b.className = 'free';
  b.hidden = true; b.title = r.name; b.onclick = () => fly(r.lat, r.lon, r.status === 'frei' ? 150 : 90); $('labels').append(b);
  return { r, b, mid: dirOf(r.lat, r.lon) };
});
function labels() {
  const c = cam.position.toArray();
  for (const s of signs) {
    const p = v3(s.mid, GROUND + (s.r.status === 'frei' ? 1 : 5)).project(cam), on = !behindHorizon(c, s.mid, 0, .01) && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1 && !(s.r === CITY && view.d < 60);
    s.b.hidden = !on; if (on) s.b.style.transform = `translate(${((p.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - p.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,${s.r === CITY ? -190 : -50}%)`;
  }
}
const nf = new Intl.NumberFormat('de-DE');
function report(active) {
  const rows = [['Geländekacheln', nf.format(stat.tiles)], ['Stadtblöcke', `${stat.blocks} von ${blocks.size}`], ['Dreiecke', nf.format(gl.info.render.triangles)], ['Kacheln im Speicher', nf.format(built.size)], ['Zustand', frozen ? 'eingefroren' : active ? 'zeichnet' : 'ruht']];
  $('stats').innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}

/* ---------- Bedienung ---------- */
const ptr = new Map(); let pinch = null, moved = null;
const release = () => { cv.classList.remove('drag'); };
cv.addEventListener('pointerdown', (e) => {
  cv.setPointerCapture(e.pointerId); flight = spin = null; goal = view.d; ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, turn: e.button === 2 || e.shiftKey });
  const p = under(e.clientX, e.clientY); anchor = p && ptr.size === 1 ? { ...p, x: e.clientX, y: e.clientY } : null; pinch = null; moved = null; cv.classList.add('drag'); wake();
});
cv.addEventListener('pointermove', (e) => {
  const p = ptr.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
  if (ptr.size === 2) {
    const [a, b] = [...ptr.values()], len = Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), ang = Math.atan2(b.y - a.y, b.x - a.x), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
    if (pinch) {
      place(); view.d = goal = clamp(view.d * pinch.len / len, MIN_D, MAX_D); const t = ang - pinch.ang; view.turn -= Math.atan2(Math.sin(t), Math.cos(t)); place();
      if (pinch.at) pull({ ...pinch.at, x, y });
    }
    pinch = { len, ang, at: pinch ? pinch.at : under(x, y) };
  } else if (p.turn) { view.turn += dx * .006; anchor = null; } else {
    const old = { ...view }, now = performance.now();
    if (anchor && under(e.clientX, e.clientY)) { anchor.x = e.clientX; anchor.y = e.clientY; pull(anchor); } else {
      const k = Math.min(.25, view.d * .0012), c = Math.cos(view.turn), s = Math.sin(view.turn); anchor = null;
      view.lon -= (dx * c - dy * s) * k; view.lat += (dy * c + dx * s) * k;
    }
    const dt = Math.max(4, now - (moved ? moved.t : now - 16)), m = moved || { lat: 0, lon: 0 };
    moved = { t: now, lat: mix(m.lat, (view.lat - old.lat) / dt, .5), lon: mix(m.lon, wrapLon(view.lon - old.lon) / dt, .5) };
  }
  wake();
});
const end = (e) => {
  if (!ptr.delete(e.pointerId)) return;
  if (!ptr.size) { if (moved && !calm && performance.now() - moved.t < 60) spin = { lat: clamp(moved.lat, -.15, .15), lon: clamp(moved.lon, -.25, .25) }; release(); }
  anchor = pinch = moved = null;
  if (ptr.size === 1) { const [p] = ptr.values(), q = under(p.x, p.y); anchor = q && { ...q, x: p.x, y: p.y }; }
  wake();
};
cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * (e.ctrlKey ? .008 : .0016)), e.clientX, e.clientY); }, { passive: false });
cv.addEventListener('dblclick', (e) => zoomAt(.4, e.clientX, e.clientY));
cv.addEventListener('keydown', (e) => {
  const s = clamp(view.d * .02, .3, 12), go = { ArrowLeft: [0, -s], ArrowRight: [0, s], ArrowUp: [s, 0], ArrowDown: [-s, 0] }[e.key];
  if (go) { flight = spin = null; goal = view.d; view.lat += go[0]; view.lon += go[1]; wake(); } else if (e.key === '+') zoomAt(.7); else if (e.key === '-') zoomAt(1.4); else return;
  e.preventDefault();
});
$('zin').onclick = () => zoomAt(.6); $('zout').onclick = () => zoomAt(1.7);
$('tocity').onclick = () => fly(CITY.lat, CITY.lon, 90); $('toall').onclick = () => fly(clamp(view.lat, -30, 30), view.lon, 1080);
$('tech').ontoggle = wake;
$('freeze').onclick = () => { frozen = frozen ? null : true; $('freeze').setAttribute('aria-pressed', !!frozen); $('freeze').textContent = frozen ? 'Wieder mitlaufen lassen' : 'Ausschnitt einfrieren'; wake(); };
function size() { gl.setPixelRatio(Math.min(2, devicePixelRatio)); gl.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; baseFov = innerWidth < innerHeight ? 58 : 42; wake(); }
addEventListener('resize', size); document.addEventListener('visibilitychange', wake);

// Für Tests und zum Ausprobieren in der Konsole
window.BCPlanet = { fly, view, set(o) { flight = spin = anchor = null; Object.assign(view, o); goal = view.d; wake(); }, stats: () => ({ ...stat, blocksTotal: blocks.size, loading: !!model, triangles: gl.info.render.triangles, calls: gl.info.render.calls, cached: built.size, geometries: gl.info.memory.geometries, frames: frameNo, running, maxLevel: MAX_LEVEL, land: LAND }) };

size();
fetch('planet/karte.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((m) => { setupCity(m); $('msg').hidden = true; wake(); })
  .catch(() => { $('msg').textContent = 'Die Stadt konnte nicht geladen werden. Bitte die Seite neu laden.'; });
