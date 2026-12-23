/*
 * Byte City – Planet (Konzept, siehe docs/PLANET.md). Eigene Seite /planet, das Spiel selbst benutzt sie noch nicht.
 * Gebaut und gezeichnet wird nur, was im Blickfeld und vor dem Horizont liegt, nah fein und fern grob.
 * Steht das Bild still, wird gar nichts gezeichnet.
 */
import * as THREE from 'three';
import { R, LAND, GROUND, MAX_H, MAX_LEVEL, REGIONS, clamp, mix, smooth, dirOf, latLon, wrapLon, axes, noise, terrain, elevation, placer,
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
const sun = new THREE.DirectionalLight('#fff4dc', 2.5), hemi = new THREE.HemisphereLight('#e8f4ff', '#8fa080', 1.5);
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
function mesh(pos, col) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, ground); m.matrixAutoUpdate = false; m.visible = false; scene.add(m); return m;
}
const drop = (m) => { scene.remove(m); m.geometry.dispose(); };

/* ---------- Gelände-Kacheln ---------- */
const C = { deep: rgb('#2f86c8'), water: rgb('#3f9fdc'), shore: rgb('#62bfea'), sand: rgb('#e9d7a6'), grass: rgb('#8dcf55'), grass2: rgb('#7cc24a'), wood: rgb('#5aa63f'), dry: rgb('#c9c56a'), rock: rgb('#a08d78'), snow: rgb('#f4f7fa') };
const blend = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
function tint(t, d) {
  const lat = Math.abs(d[1]), v = noise(d[0] * 9, d[1] * 9, d[2] * 9), cold = smooth(.86, .93, lat + v * .04);
  if (t <= 0) return blend(blend(C.shore, blend(C.water, C.deep, smooth(-.18, -.45, t)), smooth(0, -.1, t)), C.snow, cold);
  if (t < .03) return blend(C.sand, C.snow, cold);
  let c = v > .15 ? blend(C.grass, C.wood, smooth(.15, .4, v)) : blend(C.grass, C.grass2, smooth(0, -.4, v));
  c = blend(c, C.dry, smooth(.35, .1, lat) * smooth(.05, .5, noise(d[0] * 4 + 9, d[1] * 4, d[2] * 4)));
  c = blend(c, C.rock, smooth(.36, .5, t));
  return blend(c, C.snow, Math.max(cold, smooth(.56, .64, t)));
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
  t.mesh = mesh(pos, col); t.used = frameNo; built.add(t);
}
const roots = [0, 1, 2, 3, 4, 5].map((f) => makeTile(f, 0, 0, 0)), built = new Set();
function trim() {
  if (built.size <= CACHE) return;
  const old = [...built].filter((t) => t.level > 0 && t.used < frameNo).sort((a, b) => a.used - b.used);
  for (const t of old.slice(0, built.size - CACHE)) { drop(t.mesh); t.mesh = null; built.delete(t); }
}

/* ---------- Stadt: Blöcke aus 8 × 8 Feldern in zwei Stufen, dazu ein flaches Blatt für die Ferne ---------- */
const BL = 8, blocks = []; let map = null, sheet = null;
const PAL = {
  walls: ['#fbefd9', '#f7dfb8', '#fde7cf', '#f9d7bf', '#e9f0d8', '#fbe8a8', '#e3eef4'], roofs: ['#d9583f', '#b8432f', '#4f74a8', '#e0874a', '#c9663c', '#3f8a6a', '#7d5aa6'],
  tower: ['#f6e6cc', '#dcebf0', '#f2d7b0', '#cfe6dc', '#f0c9a0'], hall: ['#d9dde0', '#c9d6df', '#e6d9c2', '#cfd6c4'], leaf: ['#7cc24a', '#69b444', '#5aa63f', '#3f9450'],
};
// Stadtteil: [Art, Mindesthöhe, Zusatzhöhe, Anteil bebauter Felder an der Straße]
const STYLE = { dorf: ['haus', .3, .15, .4], weiler: ['haus', .28, .12, .3], vorstadt: ['haus', .32, .2, .55], altstadt: ['haus', .45, .35, .7], stadt: ['haus', .45, .4, .6], seeufer: ['haus', .4, .3, .35],
  gewerbe: ['halle', .3, .25, .45], industrie: ['halle', .35, .35, .4], technologiepark: ['turm', .6, .8, .4], innenstadt: ['turm', 1.1, 2.4, .7], ausflug: ['haus', .35, .2, .2] };
const rnd = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + k * 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const pick = (l, r) => l[Math.floor(r * l.length) % l.length];

class Pen { // zeichnet in Kartenfeldern (x nach Osten, y nach Süden, h nach oben) und wölbt alles auf die Kugel
  constructor(at) { this.at = at; this.pos = []; this.col = []; }
  p([x, y, h]) { const d = this.at(x, y), r = GROUND + h; this.pos.push(d[0] * r, d[1] * r, d[2] * r); }
  tri(a, b, c, k) { this.p(a); this.p(b); this.p(c); this.col.push(...k, ...k, ...k); }
  quad(a, b, c, d, k) { this.tri(a, b, c, k); this.tri(a, c, d, k); }
  flat(x0, y0, x1, y1, h, hex) { this.quad([x0, y1, h], [x1, y1, h], [x1, y0, h], [x0, y0, h], rgb(hex)); }
  ring(x, y, w, d) { return [[x - w, y + d], [x + w, y + d], [x + w, y - d], [x - w, y - d]]; }
  box(x, y, w, d, h0, h1, wall, roof) {
    const q = this.ring(x, y, w, d), k = rgb(wall);
    q.forEach((a, i) => { const b = q[(i + 1) % 4]; this.quad([...a, h0], [...b, h0], [...b, h1], [...a, h1], k); });
    this.flat(x - w, y - d, x + w, y + d, h1, roof);
  }
  gable(x, y, w, d, h0, h1, roof, wall) { // First von Westen nach Osten
    const r = rgb(roof), k = rgb(wall), W = w + .04, D = d + .04, a = [x - W, y, h1], b = [x + W, y, h1];
    this.quad([x - W, y + D, h0], [x + W, y + D, h0], b, a, r); this.quad([x + W, y - D, h0], [x - W, y - D, h0], a, b, r);
    this.tri([x + W, y + D, h0], [x + W, y - D, h0], b, k); this.tri([x - W, y - D, h0], [x - W, y + D, h0], a, k);
  }
  cone(x, y, r, h0, h1, hex) { const k = rgb(hex); for (let i = 0; i < 5; i++) { const a = -i * 1.2566, b = a - 1.2566; this.tri([x + Math.cos(a) * r, y + Math.sin(a) * r, h0], [x + Math.cos(b) * r, y + Math.sin(b) * r, h0], [x, y, h1], k); } }
}
const key = (x, y) => y * map.w + x;
function tileColor(x, y) { return map.water.has(key(x, y)) ? '#4fb3e8' : map.roads.has(key(x, y)) ? '#585b63' : (x + y) % 2 ? '#8dcf55' : '#92d259'; }
function house(P, x, y, scale, big, fine) {
  const [kind, lo, more] = STYLE[map.districts[map.field[key(x, y)]]] || STYLE.dorf, r = (k) => rnd(x, y, k);
  const s = big ? big + .4 : kind === 'halle' ? .42 : .24 + r(1) * .1, h = lo + more * r(2) + (scale ? scale * .08 : 0), wall = pick(kind === 'turm' ? PAL.tower : kind === 'halle' ? PAL.hall : PAL.walls, r(3)), roof = pick(PAL.roofs, r(4));
  const d = s * (.75 + r(5) * .25);
  if (kind === 'haus' && !big) {
    if (!fine) { P.box(x + .5, y + .5, s, d, 0, h + .1, wall, roof); return; }
    P.box(x + .5, y + .5, s, d, 0, h, wall, wall); P.gable(x + .5, y + .5, s, d, h, h + .22, roof, wall);
  } else P.box(x + .5, y + .5, s, d, 0, h, wall, kind === 'halle' ? roof : '#c9cdd2');
  if (!fine) return;
  // Fensterbänder rundum, Tür nach Süden, auf hohen Dächern etwas Technik
  for (let z = .16; z < h - .1; z += .24) P.box(x + .5, y + .5, s + .006, d + .006, z, z + .09, '#5c90ab', '#5c90ab');
  P.box(x + .5, y + .5 + d, .05, .015, 0, .15, '#7a5236', '#7a5236');
  if (kind !== 'haus') { P.box(x + .5 - s * .4, y + .5, s * .2, d * .25, h, h + .1, '#9aa3ab', '#b9c1c8'); P.box(x + .5 + s * .35, y + .5 + d * .3, s * .15, d * .15, h, h + .07, '#9aa3ab', '#b9c1c8'); }
}
function buildBlock(b, fine) {
  const P = new Pen(b.at);
  for (let y = b.y; y < b.y + BL; y++) for (let x = b.x; x < b.x + BL; x++) {
    const k = key(x, y); P.flat(x, y, x + 1, y + 1, .06, tileColor(x, y));
    if (map.roads.has(k)) {
      if (!fine) continue;
      const we = map.roads.has(key(x - 1, y)) && map.roads.has(key(x + 1, y)), ns = map.roads.has(k - map.w) && map.roads.has(k + map.w);
      if (we !== ns) { if (we) P.flat(x + .25, y + .47, x + .75, y + .53, .075, '#fff8e6'); else P.flat(x + .47, y + .25, x + .53, y + .75, .075, '#fff8e6'); }
      continue;
    }
    const h = map.houses.get(k);
    if (h) house(P, x, y, h[2], h[3], fine);
    else if (map.fill.has(k)) house(P, x, y, 0, 0, fine);
    else if (map.trees.has(k)) for (let i = 0; i < (fine ? 3 : 1); i++) {
      const tx = x + .2 + rnd(x, y, 10 + i) * .6, ty = y + .2 + rnd(x, y, 20 + i) * .6, s = .7 + rnd(x, y, 30 + i) * .5;
      if (fine) P.box(tx, ty, .025, .025, 0, .14, '#8a5a38', '#8a5a38');
      P.cone(tx, ty, .16 * s, .1, .1 + .5 * s, pick(PAL.leaf, rnd(x, y, 40 + i)));
    }
  }
  return mesh(P.pos, P.col);
}
function setupCity(m) {
  const set = (l) => new Set(l.map(([x, y]) => y * m.w + x));
  map = { ...m, roads: set(m.roads), water: set(m.water), trees: set(m.trees), houses: new Map(m.houses.map((h) => [h[1] * m.w + h[0], h])), fill: new Set() };
  // Kleine Häuser füllen die Straßenränder auf, Firmengrundstücke bleiben frei
  const busy = set(m.plots); for (const [x, y, , r] of m.houses) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) busy.add((y + j) * m.w + x + i);
  for (let y = 1; y < m.h - 1; y++) for (let x = 1; x < m.w - 1; x++) {
    const k = key(x, y); if (busy.has(k)) { map.trees.delete(k); continue; }
    if (map.roads.has(k) || map.water.has(k)) continue;
    if ([1, -1, m.w, -m.w].some((o) => map.roads.has(k + o)) && rnd(x, y, 9) < (STYLE[m.districts[m.field[k]]] || STYLE.dorf)[3]) map.fill.add(k);
  }
  const at = placer(CITY), P = new Pen(at);
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) P.flat(x, y, x + 1, y + 1, .03, map.fill.has(key(x, y)) || map.houses.has(key(x, y)) ? '#cf8f6c' : tileColor(x, y));
  sheet = mesh(P.pos, P.col);
  for (let y = 0; y < m.h; y += BL) for (let x = 0; x < m.w; x += BL) {
    const mid = at(x + BL / 2, y + BL / 2);
    blocks.push({ x, y, at, mid, ball: new THREE.Sphere(new THREE.Vector3(...mid).multiplyScalar(GROUND + 1.5), BL * .75 + 1.5), lod: [null, null], used: 0 });
  }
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
const puff = new THREE.IcosahedronGeometry(1, 0), cloudMat = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true });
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
const tiltAt = (d) => mix(54, 0, smooth(45, 420, d)) * Math.PI / 180;
function place(c = cam) {
  view.lat = clamp(view.lat, -84, 84); view.lon = wrapLon(view.lon); view.d = clamp(view.d, MIN_D, MAX_D);
  const { up, east, north } = axes(view.lat, view.lon), t = tiltAt(view.d), U = v3(up), h = view.turn;
  const fwd = v3(north, Math.cos(h)).add(v3(east, Math.sin(h)));
  c.position.copy(U).multiplyScalar(GROUND).addScaledVector(U, Math.cos(t) * view.d).addScaledVector(fwd, -Math.sin(t) * view.d);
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
  const pickNow = () => selectTiles(roots, c, inView, (t) => !!t.mesh);
  let s = pickNow(), open = false;
  while (s.want.length) {
    for (const t of s.want) { if (t.level > 0 && !left()) { open = true; break; } buildTile(t); }
    if (open) break;
    s = pickNow();
  }
  if (open) s = pickNow();
  for (const t of built) t.mesh.visible = false;
  for (const t of s.draw) { t.mesh.visible = true; t.used = frameNo; }
  // Stadt: fern ein flaches Blatt, sonst nur die Blöcke im Blick
  let nb = 0;
  if (map) {
    const o = dirOf(CITY.lat, CITY.lon), far = eye.position.distanceTo(tmpBall.center.set(...o).multiplyScalar(GROUND)) > 460;
    sheet.visible = far && sees({ m: sheet, mid: o, ang: 55 / R });
    for (const b of blocks) {
      for (const m of b.lod) if (m) m.visible = false;
      if (far || behindHorizon(c, b.mid, .02, 4) || !fr.intersectsSphere(b.ball)) continue;
      const want = eye.position.distanceTo(b.ball.center) < 75 ? 1 : 0, other = b.lod[1 - want];
      if (!b.lod[want]) { if (left()) b.lod[want] = buildBlock(b, want === 1); else open = true; }
      const m = b.lod[want] || other; b.used = frameNo;
      if (m) { m.visible = true; nb++; } else sheet.visible = true; // bis der Block fertig ist, liegt dort das flache Blatt
    }
    for (const b of blocks) if (frameNo - b.used > 240 && b.lod[1]) { drop(b.lod[1]); b.lod[1] = null; }
  }
  for (const f of frames) f.m.visible = sees(f);
  for (const f of clouds) f.m.visible = view.d > 330 && sees(f);
  trim(); busy = open;
  Object.assign(stat, { tiles: s.draw.length, blocks: nb });
}
function draw() {
  const k = smooth(60, 420, view.d); scene.background.copy(SKY).lerp(SPACE, k); starMat.opacity = k; air.material.uniforms.k.value = k; air.visible = k > 0;
  const { up, east, north } = axes(view.lat, view.lon);
  sun.position.copy(v3(up, .75)).addScaledVector(v3(east), -.55).addScaledVector(v3(north), .25); hemi.position.copy(v3(up));
  gl.info.reset(); gl.render(scene, cam);
}
function wake() { if (running || document.hidden) return; running = true; last = performance.now(); requestAnimationFrame(loop); }
function loop(now) {
  if (document.hidden) { running = false; return; }
  const dt = Math.min(60, Math.max(1, now - last)); last = now; frameNo++;
  const t0 = performance.now(), moves = step(dt); place();
  if (!frozen) choose(); else busy = false;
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
  const rows = [['Geländekacheln', nf.format(stat.tiles)], ['Stadtblöcke', `${stat.blocks} von ${blocks.length}`], ['Dreiecke', nf.format(gl.info.render.triangles)], ['Kacheln im Speicher', nf.format(built.size)], ['Zustand', frozen ? 'eingefroren' : active ? 'zeichnet' : 'ruht']];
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
function size() { gl.setPixelRatio(Math.min(2, devicePixelRatio)); gl.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = innerWidth < innerHeight ? 58 : 42; wake(); }
addEventListener('resize', size); document.addEventListener('visibilitychange', wake);

// Für Tests und zum Ausprobieren in der Konsole
window.BCPlanet = { fly, view, set(o) { flight = spin = anchor = null; Object.assign(view, o); goal = view.d; wake(); }, stats: () => ({ ...stat, blocksTotal: blocks.length, triangles: gl.info.render.triangles, calls: gl.info.render.calls, cached: built.size, geometries: gl.info.memory.geometries, frames: frameNo, running, maxLevel: MAX_LEVEL, land: LAND }) };

size();
fetch('planet/karte.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((m) => { setupCity(m); $('msg').hidden = true; wake(); })
  .catch(() => { $('msg').textContent = 'Die Stadt konnte nicht geladen werden. Bitte die Seite neu laden.'; });
