/*
 * Byte City – die Karte auf der Kugel. map3d.js baut und bewegt alles weiter in flachen Kartenfeldern (x nach Osten, y nach oben,
 * z nach Süden). Gebogen wird erst im Vertex-Shader, für alle Materialien auf einmal. So bleiben Verkehr, Tiere, Schilder,
 * Schatten und Licht, wie sie sind: Schatten und Flächenrichtung rechnen flach, nur der Ort auf dem Bildschirm ist gebogen.
 * Netze, die schon auf der Kugel liegen (das Gelände aus planet.js), tragen am Material defines = { FLACH: '' }.
 */
import * as THREE from 'three';
import { BALL, dirAt } from './planet-gelaende.js';

export const mid = { value: new THREE.Vector2() }; // Kartenmitte, dort berührt die flache Karte die Kugel
const flat = THREE.ShaderChunk.project_vertex, B = BALL.toFixed(4);
THREE.ShaderChunk.common += '\nuniform vec2 bcMid;';
THREE.ShaderChunk.project_vertex = `${flat}
#ifndef FLACH
  vec4 bcP = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    bcP = instanceMatrix * bcP;
  #endif
  bcP = modelMatrix * bcP;
  vec2 bcQ = ( bcP.xz - bcMid ) / ${B};
  float bcA = length( bcQ ), bcS = bcA < 1e-4 ? 1.0 : sin( bcA ) / bcA, bcH = sin( bcA * 0.5 );
  bcP.xyz = vec3( bcMid.x + bcQ.x * bcS * ( ${B} + bcP.y ), bcP.y * cos( bcA ) - 2.0 * ${B} * bcH * bcH, bcMid.y + bcQ.y * bcS * ( ${B} + bcP.y ) );
  gl_Position = projectionMatrix * viewMatrix * bcP;
#endif`;
// Der Schatten wird flach berechnet und flach nachgeschlagen, sonst müsste er bei jeder Kamerabewegung neu gerechnet werden
THREE.ShaderLib.depth.vertexShader = THREE.ShaderLib.depth.vertexShader.replace('#include <project_vertex>', flat);
export const haze = { value: new THREE.Color('#cbe8f7') }; // Dunst am Horizont
// Ferne und Tageszeit am Ort, siehe planet-licht.js. Danach steht in bcL.a, wie viele Fenster hier hell sind.
export const HAZE = `vec3 bcD = normalize( vDir ); vec4 bcL = bcLight( bcD );
  outgoingLight = mix( outgoingLight * mix( vec3( 1.0 ), uTone, smoothstep( 0.0, 0.4, dot( bcD, uSunD ) ) ), uHaze, 0.8 * pow( 1.0 - clamp( vEdge / 0.42, 0.0, 1.0 ), 2.0 ) ) * bcL.rgb / uRef;`;
export const tone = { value: new THREE.Color(1, 1, 1) }; // Lichtfarbe der Tagseite aus der Ferne, für Stadt und Gelände gleich
export function bendUniform(sh) { sh.uniforms.bcMid = mid; }
THREE.Material.prototype.onBeforeCompile = bendUniform;

// Kartenpunkt auf die Kugel biegen, wie im Shader
export function bend(x, y, z, out) {
  const d = dirAt(x - mid.value.x, z - mid.value.y), a = Math.hypot(x - mid.value.x, z - mid.value.y) / BALL, h = Math.sin(a / 2);
  return out.set(mid.value.x + d[0] * (BALL + y), y * d[1] - 2 * BALL * h * h, mid.value.y + d[2] * (BALL + y));
}
const axis = new THREE.Vector3(0, 1, 0), rel = new THREE.Vector3();
export function setAxis(v) { axis.copy(v); } // vom Mittelpunkt zur Kamera
// Verdeckt die Kugel diesen (gebogenen) Punkt? r: so weit ragt das Ding hervor
export function hidden(p, r = 0) {
  rel.set(p.x - mid.value.x, p.y + BALL, p.z - mid.value.y);
  const k = rel.dot(axis); if (k + r > 0) return false;
  return rel.lengthSq() - k * k < (BALL - r - .3) ** 2;
}
// Blickfeld: Was gebogen gezeichnet wird, muss auch gebogen geprüft werden. Der Schatten prüft flach.
const ball = new THREE.Sphere(), test = THREE.Frustum.prototype.intersectsObject;
let shadow = null;
export function setShadow(light) { shadow = light.shadow.getFrustum(); }
export function ballInView(fr, b) { ball.radius = b.radius * 1.03; bend(b.center.x, b.center.y, b.center.z, ball.center); return !hidden(ball.center, ball.radius) && fr.intersectsSphere(ball); }
const own = new THREE.Sphere();
THREE.Frustum.prototype.intersectsObject = function (o) {
  if (this === shadow || o.material?.defines?.FLACH !== undefined) return test.call(this, o);
  const of = o.boundingSphere !== undefined ? o : o.geometry; if (!of.boundingSphere) of.computeBoundingSphere();
  return ballInView(this, own.copy(of.boundingSphere).applyMatrix4(o.matrixWorld));
};
