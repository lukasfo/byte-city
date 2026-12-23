/*
 * Byte City – der Planet rund um die Stadt: Gelände, Wälder, freie Flächen, Wolken und Weltraum. map3d.js zeichnet die Stadt
 * und ruft vor jedem Bild der stillen Ebene update() auf. Gebaut und gezeichnet wird nur, was im Blickfeld und vor dem
 * Horizont liegt, nah fein und fern grob. Überblick: docs/PLANET.md.
 */
import * as THREE from 'three';
import { R, GROUND, BALL, LIFT, MAX_H, MAX_LEVEL, REGIONS, nearRegion, clamp, mix, smooth, noise, terrain, elevation, crag, CRAG, placer, norm, dirOf, toWorld, toPlanet, mapAt,
  faceDir, makeTile, selectTiles, behindHorizon } from './planet-gelaende.js';
import { mid, tone, haze, HAZE } from './kugel.js';

const EDGES = [0, .03, .42, .6]; // Geländewerte von Küste, Ende des Strands, Fels und Schnee
const CACHE = 420, SPOTS = 9; // Kacheln im Speicher, Baumplätze je feinster Kachel und Richtung
const rnd = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + k * 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const pick = (l, r) => l[Math.floor(r * l.length) % l.length];
const blend = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
const COL = { deep: '#3592d6', water: '#41b0ea', shore: '#7fd6f2', sand: '#e9d7a6', grass: '#97d158', grass2: '#8dcf55', wood: '#6fb446', dry: '#c9c56a', rock: '#ab9a86', cliff: '#82705f', snow: '#e9f2ff' };

// G: was die Stadtkarte beisteuert – baum(kind, seed), grass(x, z), season(hex, art), snow(), low(), size() und onIsland(x, z)
export function createPlanet(still, moving, G) {
  /* ---------- Farbe und Netze ---------- */
  const U = { uHaze: haze, uTone: tone };
  const ground = new THREE.MeshLambertMaterial({ vertexColors: true }); ground.defines = { FLACH: '' };
  // Zum Horizont hin wird das Land dunstig
  ground.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vEdge;')
      .replace('#include <project_vertex>', `#include <project_vertex>\nvEdge = ( viewMatrix * vec4( normalize( vec3( position.x, position.y + ${BALL.toFixed(4)}, position.z ) ), 0.0 ) ).z;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vEdge; uniform vec3 uHaze; uniform vec3 uTone;')
      .replace('#include <opaque_fragment>', `${HAZE}\n#include <opaque_fragment>`);
  };
  const cache = new Map(), C = {};
  const rgb = (hex) => { let c = cache.get(hex); if (!c) { const t = new THREE.Color(hex); cache.set(hex, c = [t.r, t.g, t.b]); } return c; };
  const at = (d, r, out) => { out.push(d[0] * r, d[1] * r - BALL, d[2] * r); }; // Ort relativ zur Kartenmitte
  // Netz aus Dreiecken. Die Flächenrichtung wird auf „oben ist oben“ zurückgedreht, so ist das Licht überall auf dem
  // Planeten dasselbe wie in der Stadt.
  const up = new THREE.Vector3(0, 1, 0), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion();
  function mesh(pos, col, snow = 0) {
    const P = new Float32Array(pos), nor = new Int8Array(P.length), c8 = new Uint8Array(P.length);
    for (let i = 0; i < P.length; i += 9) {
      a.set(P[i + 3] - P[i], P[i + 4] - P[i + 1], P[i + 5] - P[i + 2]); b.set(P[i + 6] - P[i], P[i + 7] - P[i + 1], P[i + 8] - P[i + 2]);
      n.set(P[i], P[i + 1] + BALL, P[i + 2]).normalize(); q.setFromUnitVectors(n, up); n.crossVectors(a, b).normalize().applyQuaternion(q);
      const w = snow * smooth(.3, .8, n.y) * .85;
      for (let k = 0; k < 9; k += 3) {
        nor[i + k] = n.x * 127; nor[i + k + 1] = n.y * 127; nor[i + k + 2] = n.z * 127;
        for (let j = 0; j < 3; j++) c8[i + k + j] = Math.min(1, mix(col[i + k + j], [.9, .94, 1][j], w)) * 255 + .5;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true)); g.setAttribute('color', new THREE.BufferAttribute(c8, 3, true));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, ground); m.position.set(mid.value.x, 0, mid.value.y); m.updateMatrixWorld(); m.matrixAutoUpdate = false; m.visible = false; still.add(m); return m;
  }
  const drop = (m) => { if (m) { still.remove(m); m.geometry.dispose(); } };

  /* ---------- Gelände ---------- */
  // Übergang zur Stadt. w: Richtung in der Welt. dist: Abstand zur Kartenmitte, out: Felder außerhalb des Spielfelds
  function edge(w) { const [x, z] = mapAt(w), [a, b] = G.size(); return { x: x + mid.value.x, z: z + mid.value.y, dist: Math.hypot(x, z), out: Math.max(Math.abs(x) - a / 2, Math.abs(z) - b / 2) }; }
  // Rund um die Stadt hebt sich das Gelände bis knapp unter ihren Wiesenrand und läuft erst weit draußen wieder aus.
  // Unter dem Spielfeld bleibt es tief, dort ist der See eingelassen.
  function rise(w) { if (w[1] < .85) return 0; const e = edge(w); return (LIFT - .03) * smooth(0, 3, e.out) * (1 - smooth(110, 200, e.dist)); }
  let lawnC = new Map(); // Farbe der Stadtwiese je Feld, gilt für eine Jahreszeit
  function lawn(e) { const x = Math.round(e.x), z = Math.round(e.z), key = x * 4096 + z; let c = lawnC.get(key); if (!c) lawnC.set(key, c = rgb(G.season(G.grass(x, z), 'ground'))); return c; }
  function tint(t, d) {
    const lat = Math.abs(d[1]), v = noise(d[0] * 9, d[1] * 9, d[2] * 9), cold = smooth(.86, .93, lat + v * .04);
    if (t <= 0) return blend(blend(C.shore, blend(C.water, C.deep, smooth(-.18, -.45, t)), smooth(0, -.1, t)), C.snow, cold);
    if (t < .03) return blend(C.sand, C.snow, cold);
    // Nah an der Stadt hat die Wiese genau deren Farbe. Der Rand ruhiger Flächen ist ausgefranst, sonst sieht man einen Kreis.
    let base = blend(C.grass, C.grass2, smooth(0, -.4, v)); const w = toWorld(d);
    if (w[1] > .8) { const e = edge(w); if (e.dist < 240) base = blend(base, lawn(e), 1 - smooth(100, 240, e.dist)); }
    let c = blend(base, C.wood, smooth(.15, .4, v));
    c = blend(c, C.dry, smooth(.35, .1, lat) * smooth(.05, .5, noise(d[0] * 4 + 9, d[1] * 4, d[2] * 4)));
    const calm = nearRegion(d); if (calm) c = blend(c, base, smooth(.2, .8, calm + noise(d[0] * 26, d[1] * 26, d[2] * 26) * .5));
    // Bergwiese, Fels und Schnee haben klare Kanten. Der Fels wechselt in Schichten zwischen hell und dunkel.
    if (t > .6) return C.snow;
    if (t > .42) c = blend(C.rock, C.cliff, clamp(.5 + noise(d[0] * 70, d[1] * 70, d[2] * 70) * .9 + Math.sin(t * 90) * .3, 0, 1)); else c = blend(c, C.dry, smooth(.34, .42, t) * .35);
    return blend(c, C.snow, cold);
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
    const per = SPOTS * 2 ** (MAX_LEVEL - t.level), num = 2 ** t.level, pos = [], col = [], fine = t.level === MAX_LEVEL && !G.low(), thin = t.level < MAX_LEVEL - 1 ? .4 : 1, set = fine ? kinds : simple, needle = set.filter((x) => x.k === 'pine'), leaf = set.filter((x) => x.k !== 'pine');
    for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) {
      const gx = t.x * per + i, gy = t.y * per + j, r = (k) => rnd(gx + t.f * 7919, gy, k), r3 = r(3); if (r3 > .76) continue; // dichter wird es nirgends
      const d = faceDir(t.f, (t.x + (i + .1 + r(1) * .8) / per) / num, (t.y + (j + .1 + r(2) * .8) / per) / num);
      // Am Stadtrand stehen die Bäume so dicht wie auf der Stadtwiese und werden nach draußen weniger
      const w = toWorld(d), e = w[1] > .8 ? edge(w) : null, town = e ? 1 - smooth(6, 48, e.out) : 0;
      if (r(7) > mix(thin, 1, town)) continue;
      if (r3 > Math.max(.06 + smooth(.1, .3, noise(d[0] * 9, d[1] * 9, d[2] * 9)) * .7, town * (.42 + noise(d[0] * 40, d[1] * 40, d[2] * 40) * .3))) continue;
      const h = terrain(d); if (h < .035 || h > .42 || Math.abs(d[1]) > .86) continue;
      if (e && e.dist < 200 ? G.onIsland(e.x, e.z, -.4) : nearRegion(d) > .5) continue;
      const pine = r(4) < Math.max(mix(.32, 1, smooth(.66, .86, Math.abs(d[1]))), smooth(.26, .34, h)), T = pick(pine ? needle : leaf, r(5));
      n.set(...w); q.setFromUnitVectors(up, n); const s = 1.1 + r(6) * .5, base = R + elevation(h) + crag(d, h) * CRAG + rise(w) - .03;
      for (let k = 0; k < T.p.length; k += 3) { a.set(T.p[k] * s, T.p[k + 1] * s, T.p[k + 2] * s).applyQuaternion(q).addScaledVector(n, base); pos.push(a.x, a.y - BALL, a.z); }
      for (const c of T.c) col.push(c);
    }
    return pos.length ? mesh(pos, col, G.snow()) : null;
  }
  function buildTile(t) {
    // Felder je Kachel: Was aus der Ferne stehen bleibt (Stufe 3 und 4), ist doppelt so fein, nah auch das Bergland. Die groben sind nur Platzhalter.
    const high = () => { for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if (terrain(faceDir(t.f, (t.x + i / 4) / 2 ** t.level, (t.y + j / 4) / 2 ** t.level)) > .34) return true; return false; };
    const N = !G.low() && t.level > 2 && (t.level < 5 || high()) ? 32 : 16, num = 2 ** t.level, W = N + 1, D = [], T = [], P = [], L = [], pos = [], col = [], low = 1 - Math.min(.05, t.size * .02 / R);
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const d = faceDir(t.f, (t.x + i / N) / num, (t.y + j / N) / num), v = terrain(d), w = toWorld(d), rough = crag(d, v), r = R + elevation(v) + rough * CRAG + rise(w), p = [], l = [];
      at(w, r, p); at(w, r * low, l); D.push(d); T.push(v + rough * .05); P.push(p); L.push(l);
    }
    const put = (A, B, E, d) => { pos.push(...A.p, ...B.p, ...E.p); const c = tint((A.t + B.t + E.t) / 3, d); col.push(...c, ...c, ...c); };
    // Dreiecke genau an der Küste und am Rand des Strands zerschneiden, sonst wird die Linie zackig
    const cut = (A, B, E, d, e) => {
      if (e === EDGES.length) { put(A, B, E, d); return; }
      const v = EDGES[e], a1 = A.t > v, b1 = B.t > v, e1 = E.t > v;
      if (a1 === b1 && b1 === e1) { cut(A, B, E, d, e + 1); return; }
      const [o, l, r] = b1 === e1 ? [A, B, E] : a1 === e1 ? [B, E, A] : [E, A, B]; // o liegt allein auf seiner Seite
      const on = (q) => { const k = (v - o.t) / (q.t - o.t); return { t: v, p: o.p.map((x, i) => mix(x, q.p[i], k)) }; }, L1 = on(l), R1 = on(r);
      cut(o, L1, R1, d, e + 1); cut(L1, l, r, d, e + 1); cut(L1, r, R1, d, e + 1);
    };
    const tri = (i, j, k) => cut({ t: T[i], p: P[i] }, { t: T[j], p: P[j] }, { t: T[k], p: P[k] }, norm([0, 1, 2].map((n) => D[i][n] + D[j][n] + D[k][n])), 0);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const e = j * W + i, f = e + 1, g = e + W, h = g + 1;
      if ((i + j) % 2) { tri(e, f, h); tri(e, h, g); } else { tri(e, f, g); tri(f, h, g); }
    }
    // Schürze am Rand: verdeckt Spalten zwischen feinen und groben Nachbarn
    const skirt = (i, j) => { const c = tint((T[i] + T[j]) / 2, D[i]); pos.push(...P[i], ...L[i], ...P[j], ...P[j], ...L[i], ...L[j]); for (let k = 0; k < 6; k++) col.push(...c); };
    for (let i = 0; i < N; i++) { skirt(i, i + 1); skirt(N * W + i + 1, N * W + i); skirt((i + 1) * W, i * W); skirt(i * W + N, (i + 1) * W + N); }
    t.mesh = mesh(pos, col); t.wood = t.level >= MAX_LEVEL - 2 ? woods(t) : null; t.dense = N > 16 && t.level === 4 ? 1.5 : 1; t.used = turn; built.add(t);
  }
  const free = (t) => { drop(t.mesh); drop(t.wood); t.mesh = t.wood = null; built.delete(t); };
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
      return { m: mesh(pos, col), mid: dirOf(r.lat, r.lon), ang: Math.hypot(r.w, r.h) / 2 / R };
    });
  }

  /* ---------- Wolken und Weltraum: nur aus der Ferne ---------- */
  const sky = new THREE.Group(), cloudMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0 }); cloudMat.defines = { FLACH: '' };
  {
    const ico = new THREE.IcosahedronGeometry(1, 0).attributes.position.array, pos = [], col = [];
    for (let i = 0; i < 30; i++) {
      const d = dirOf(Math.asin(rnd(i, 1, 1) * 1.7 - .85) * 180 / Math.PI, rnd(i, 2, 1) * 360); n.set(...d); q.setFromUnitVectors(up, n);
      for (let k = 0; k < 5; k++) {
        const s = 4 + rnd(i, k, 3) * 6, ox = (k - 2) * 7, oz = (rnd(i, k, 4) - .5) * 9;
        for (let v = 0; v < ico.length; v += 9) {
          const light = .86 + .14 * clamp((ico[v + 1] + ico[v + 4] + ico[v + 7]) / 1.6, -1, 1);
          for (let e = v; e < v + 9; e += 3) { a.set(ox + ico[e] * s * 1.3, ico[e + 1] * s * .55, oz + ico[e + 2] * s).applyQuaternion(q).addScaledVector(n, R + 26); pos.push(a.x, a.y, a.z); col.push(light, light, light + .02); }
        }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, cloudMat); m.frustumCulled = false; sky.add(m); sky.visible = false; moving.add(sky);
  }
  const space = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { uK: { value: 0 }, uHalf: { value: new THREE.Vector2() }, uC: { value: 0 }, uAir: { value: new THREE.Color('#6fc0ff') } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4( position.xy, 0.9999, 1.0 ); }',
    fragmentShader: `uniform float uK; uniform vec2 uHalf; uniform float uC; uniform vec3 uAir; varying vec2 vP;
      void main() {
        vec2 p = vP * uHalf; float d = max( 0.0, length( p - vec2( 0.0, uC ) ) - ${R.toFixed(1)} );
        vec2 g = p / 26.0, c = floor( g ), h = fract( sin( vec2( dot( c, vec2( 12.9898, 78.233 ) ), dot( c, vec2( 39.346, 11.135 ) ) ) ) * 43758.5453 );
        float star = smoothstep( 0.05, 0.0, length( fract( g ) - 0.2 - h * 0.6 ) ) * step( 0.45, h.x ) * ( 0.3 + 0.7 * h.y );
        vec3 col = vec3( 0.0033, 0.0075, 0.03 ) + star + uAir * ( 0.55 * exp( -d / 9.0 ) + 0.22 * exp( -d / 45.0 ) );
        gl_FragColor = vec4( col * uK, uK );
      }`,
  }));
  space.frustumCulled = false; space.renderOrder = -100; space.visible = false; still.add(space);

  /* ---------- Auswahl je Bild ---------- */
  const fr = new THREE.Frustum(), M4 = new THREE.Matrix4(), ball = new THREE.Sphere(), stat = { tiles: 0, built: 0 };
  let bright = 1; const FAR_TONE = new THREE.Color(1.04, 1.13, 1.32); // aus der Ferne neutraleres Licht, sonst wirken Meer und Schnee sandig
  return {
    stat, regions: REGIONS.map((r) => ({ ...r, dir: toWorld(dirOf(r.lat, r.lon)) })),
    // Neue Jahreszeit oder andere Kartengröße: alles neu bauen
    reset() { for (const t of [...built]) free(t); for (const k in COL) C[k] = rgb(k === 'snow' || k === 'rock' || k === 'cliff' ? COL[k] : G.season(COL[k], 'ground')); makeTrees(); makeFrames(); sky.position.set(mid.value.x, -BALL, mid.value.y); },
    // Licht der Tageszeit: Dunst am Horizont, Rand der Lufthülle, Helligkeit der Wolken
    light(air, day) { haze.value.set(air); bright = mix(.32, 1, day); cloudMat.color.setRGB(bright, bright, mix(.45, 1, day)); space.material.uniforms.uAir.value.set('#6fc0ff').multiplyScalar(mix(.35, 1, day)); },
    step(dt) { if (sky.visible) sky.rotation.y += dt * .006; },
    // axis: Richtung zur Kamera, far: 0 Stadt bis 1 ganze Kugel, center: Höhe der Kugelmitte im Bild, ms: Zeit zum Bauen.
    // Gibt true zurück, solange noch etwas fehlt.
    update(cam, axis, far, center, ms) {
      const start = performance.now(), viewH = cam.top - cam.bottom, ax = toPlanet([axis.x, axis.y, axis.z]); turn++;
      fr.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      const inView = (t) => {
        if (!t.w) { t.w = toWorld(t.mid); t.r = R + elevation(terrain(t.mid)); }
        ball.center.set(mid.value.x + t.w[0] * t.r, t.w[1] * t.r - BALL, mid.value.y + t.w[2] * t.r); ball.radius = t.ang * R + Math.min(MAX_H, 1 + t.size * .4);
        return fr.intersectsSphere(ball);
      };
      const choose = () => selectTiles(roots, ax, inView, (t) => !!t.mesh, clamp(viewH * (G.low() ? .5 : .22), 10, 100));
      let s = choose(), open = false;
      while (s.want.length && !open) {
        for (const t of s.want) { if (t.level > 0 && performance.now() - start > ms) { open = true; break; } buildTile(t); }
        s = choose();
      }
      for (const t of built) { t.mesh.visible = false; if (t.wood) t.wood.visible = false; }
      for (const t of s.draw) { t.mesh.visible = true; if (t.wood) t.wood.visible = true; }
      for (const t of s.used) t.used = turn;
      for (const f of frames) f.m.visible = !behindHorizon(ax, f.mid, f.ang, 1);
      if (built.size > CACHE) [...built].filter((t) => t.level > 0 && t.used < turn).sort((p, o) => p.used - o.used).slice(0, built.size - CACHE).forEach(free);
      const u = space.material.uniforms; space.visible = far > 0; u.uK.value = smooth(0, .6, far); u.uHalf.value.set((cam.right - cam.left) / 2, viewH / 2); u.uC.value = center;
      tone.value.setRGB(1, 1, 1).lerp(FAR_TONE, far * smooth(.35, 1, bright));
      cloudMat.opacity = smooth(.35, .8, far) * .92; sky.visible = cloudMat.opacity > 0;
      stat.tiles = s.draw.length; stat.built = built.size;
      return open;
    },
  };
}
