/*
 * Byte City – Licht auf dem Planeten: An jedem Ort gilt das Licht der Uhrzeit, die dort gerade ist. Gerechnet wird beim Zeichnen
 * von Stadt und Gelände selbst, nicht als Bild darüber. So sieht derselbe Ort aus jeder Entfernung gleich aus.
 * Dazu die Lichtpunkte: jedes erleuchtete Fenster und jede Laterne der Karte an ihrem echten Platz, sobald sie für die
 * Netze zu klein werden. Wo nichts steht, leuchtet nichts.
 */
import * as THREE from 'three';
import { BALL, sunAt, toWorld } from './planet-gelaende.js';
import { bendUniform } from './kugel.js';

const N = 128, NORTH = new THREE.Vector3(...toWorld([0, 1, 0]));
// Tafel: Licht je Sonnenstand (links Nacht, rechts Mittag), Zeile 0 vormittags, Zeile 1 nachmittags. RGB Helligkeit am Boden, A Anteil heller Fenster
const table = new THREE.DataTexture(new Uint16Array(N * 2 * 4), N, 2, THREE.RGBAFormat, THREE.HalfFloatType);
table.minFilter = table.magFilter = THREE.LinearFilter;
export const LU = { uDay: { value: table }, uRef: { value: new THREE.Vector3(1, 1, 1) }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uEve: { value: new THREE.Vector3(1, 0, 0) } };
const NOON = 12.6;
let row = [[], []];
// at(h): [r, g, b, Fenster] über Funkelfurt zur Stunde h. key ändert sich, wenn sich diese Werte ändern (Jahreszeit)
let known = '';
export function setLight(hour, lean, key, at) {
  if (key !== known) {
    known = key;
    row = [0, 1].map((e) => Array.from({ length: N }, (_, i) => {
      const s = (i + .5) / N * 2 - 1; let a = 0, b = 12; // Stunden nach Mitternacht bzw. nach Mittag
      for (let k = 0; k < 14; k++) { const m = (a + b) / 2, h = e ? NOON + m : NOON - 12 + m, up = sunAt(h, lean)[1] > s; if (up === !!e) a = m; else b = m; }
      return at((e ? NOON + a : NOON - 12 + a) % 24);
    }));
    row.flat(2).forEach((v, i) => { table.image.data[i] = THREE.DataUtils.toHalfFloat(v); }); table.needsUpdate = true;
  }
  const s = LU.uSunD.value.set(...sunAt(hour, lean)); LU.uEve.value.crossVectors(NORTH, s).normalize();
  // Bezug ist die Kartenmitte: Dort bleibt das Licht genau so, wie es die Szene ohnehin hat
  const x = Math.max(0, Math.min(N - 1.001, (s.y * .5 + .5) * N - .5)), i = Math.floor(x), k = x - i, e = THREE.MathUtils.smoothstep(LU.uEve.value.y, -.12, .12);
  const get = (r, c) => row[r][i][c] * (1 - k) + row[r][i + 1][c] * k;
  LU.uRef.value.set(...[0, 1, 2].map((c) => get(0, c) * (1 - e) + get(1, c) * e));
}
// Licht am Ort d (Richtung in der Welt). Weit weg von der Stadt ist die Grenze zwischen Tag und Nacht unregelmäßig.
export const LIGHT = `uniform sampler2D uDay; uniform vec3 uRef, uSunD, uEve;
  float bcSun( vec3 d ) { float n = sin( d.x * 7.0 + 2.0 * sin( d.z * 5.0 + 1.0 ) ) * 0.5 + sin( d.y * 11.0 + 2.0 * sin( d.x * 9.0 ) ) * 0.3 + sin( d.z * 19.0 + 3.0 * sin( d.y * 13.0 ) ) * 0.2;
    return dot( d, uSunD ) + n * 0.075 * smoothstep( 0.96, 0.88, d.y ); }
  // An den Polen steht die Sonne immer am Horizont. Statt Dauer-Abendrot liegt dort ein kühles Dämmerlicht
  vec4 bcLight( vec3 d ) { float x = bcSun( d ) * 0.5 + 0.5; vec4 c = mix( texture2D( uDay, vec2( x, 0.25 ) ), texture2D( uDay, vec2( x, 0.75 ) ), smoothstep( -0.12, 0.12, dot( d, uEve ) ) );
    c.rgb = mix( c.rgb, dot( c.rgb, vec3( 0.3, 0.5, 0.2 ) ) * vec3( 1.08, 1.14, 1.22 ), 0.85 * smoothstep( 0.86, 0.96, abs( dot( d, vec3( ${[NORTH.x, NORTH.y, NORTH.z].map((v) => v.toFixed(5)).join(', ')} ) ) ) ) ); return c; }`;

/* ---------- Lichtpunkte ---------- */
const PU = { uPx: { value: 1 }, uPr: { value: 1 }, uBias: { value: 0 } };
function material(flach) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { ...LU, ...PU }, defines: flach ? { FLACH: '' } : {},
    vertexShader: `#include <common>
      ${LIGHT}
      attribute float glow; uniform float uPx, uPr, uBias; varying vec3 vC;
      void main() {
        vec3 transformed = position;
        #include <project_vertex>
        #ifdef FLACH
          vec3 w = ( modelMatrix * vec4( position, 1.0 ) ).xyz - vec3( bcMid.x, ${(-BALL).toFixed(4)}, bcMid.y );
        #else
          vec3 w = bcP.xyz - vec3( bcMid.x, ${(-BALL).toFixed(4)}, bcMid.y );
        #endif
        float L = bcLight( normalize( w ) ).a, lamp = step( glow, 0.0 );
        float on = mix( step( glow, L ), min( 1.0, L * 1.8 ), lamp );
        vec3 c = lamp > 0.5 ? vec3( 1.0, 0.62, 0.26 ) : fract( glow * 37.0 ) > 0.8 ? vec3( 0.72, 0.86, 1.0 ) : vec3( 1.0, 0.72, 0.36 );
        // Aus der Nähe leuchten die Fenster selbst. Aus der Ferne drängen sich viele Punkte auf wenige Bildpunkte, jeder ist dann schwächer.
        vC = c * on * smoothstep( 30.0, 9.0, uPx ) * mix( 0.55, 0.6, lamp ) * min( 1.0, pow( uPx / 7.0, 0.85 ) );
        gl_PointSize = uPr * max( mix( 1.7, 3.2, lamp ), uPx * mix( 0.2, 0.5, lamp ) );
        gl_Position.z -= uBias; if ( on <= 0.0 || uPx > 30.0 ) gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 );
      }`,
    fragmentShader: 'varying vec3 vC; void main() { float r = length( gl_PointCoord - 0.5 ) * 2.0; gl_FragColor = vec4( vC * smoothstep( 1.0, 0.1, r ), 1.0 ); }',
  });
  m.onBeforeCompile = bendUniform; return m;
}
const mats = {};
// list: [x, y, z, glow, …], glow 0 = Laterne, sonst der Wert, ab dem das Fenster hell ist. flach: Punkte liegen schon auf der Kugel
export function lightPoints(list, flach = false) {
  const g = new THREE.BufferGeometry(), n = list.length / 4, p = new Float32Array(n * 3), w = new Float32Array(n);
  for (let i = 0; i < n; i++) { p.set([list[i * 4], list[i * 4 + 1], list[i * 4 + 2]], i * 3); w[i] = list[i * 4 + 3]; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('glow', new THREE.BufferAttribute(w, 1));
  const o = new THREE.Points(g, mats[flach] ||= material(flach)); o.frustumCulled = false; o.renderOrder = 2; return o;
}
// Fenster aus einem fertigen Netz sammeln: Jedes Fenster hat seinen eigenen Leuchtwert
export function windowsOf(pos, glow, out) {
  const seen = new Map();
  for (let i = 0; i < glow.length; i++) {
    const g = glow[i]; if (g < .04 || g >= .994) continue;
    let q = seen.get(g); if (!q) seen.set(g, q = [0, 0, 0, 0]);
    q[0] += pos[i * 3]; q[1] += pos[i * 3 + 1]; q[2] += pos[i * 3 + 2]; q[3]++;
  }
  for (const [g, q] of seen) out.push(q[0] / q[3], q[1] / q[3], q[2] / q[3], g);
  return out;
}
export function lightView(px, pr, depth) { PU.uPx.value = px; PU.uPr.value = pr; PU.uBias.value = 3 / depth; }
