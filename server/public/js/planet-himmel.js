/*
 * Byte City – der Himmel über dem Planeten: Tag und Nacht mit weicher Grenze, Lichter auf der Nachtseite, Wolken mit Schatten
 * und die Lufthülle. Alles liegt als eine Fläche über dem fertigen Bild und wird nur gezeichnet, wenn man weit weg ist.
 * Wolken, Lichter und Unregelmäßigkeiten entstehen einmal auf der Grafikkarte als Bild, danach kostet das Zeichnen wenig.
 */
import * as THREE from 'three';
import { R, BALL, REGIONS, clamp, smooth, dirOf, dot, terrain, toPlanet } from './planet-gelaende.js';
import { mid } from './kugel.js';

const MW = 512, MH = 256, STRIPS = 32; // Größe der Landkarte für die Lichter, Streifen beim Berechnen
const QUAD = 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

// Einmal rechnen: R Wolken, G Lichter, B Unregelmäßigkeit der Tag-Nacht-Grenze, A Meer
const BAKE = `precision highp int; uniform sampler2D uMap; varying vec2 vP;
  vec3 hash( ivec3 p ) { uvec3 v = uvec3( p ) * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3( v >> 8u ) / 16777216.0; }
  #define C( x, y, z ) dot( hash( i + ivec3( x, y, z ) ) * 2.0 - 1.0, f - vec3( x, y, z ) )
  float noise3( vec3 p ) { ivec3 i = ivec3( floor( p ) ); vec3 f = fract( p ), u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
    return 1.5 * mix( mix( mix( C( 0, 0, 0 ), C( 1, 0, 0 ), u.x ), mix( C( 0, 1, 0 ), C( 1, 1, 0 ), u.x ), u.y ), mix( mix( C( 0, 0, 1 ), C( 1, 0, 1 ), u.x ), mix( C( 0, 1, 1 ), C( 1, 1, 1 ), u.x ), u.y ), u.z ); }
  float fbm( vec3 p, int n ) { float s = 0.0, a = 0.5; for ( int i = 0; i < n; i ++ ) { s += a * noise3( p ); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
  void main() {
    vec2 t = vP * 0.5 + 0.5; float lon = t.x * 6.2831853, lat = ( t.y - 0.5 ) * 3.14159265, cl = cos( lat );
    vec3 d = vec3( cl * sin( lon ), sin( lat ), cl * cos( lon ) ); vec4 M = textureLod( uMap, t, 0.0 );
    float h = M.r * 2.0 - 1.0, glow = 0.0;
    // Orte: dichte Punkte in Ballungsräumen, an den Küsten mehr, dazwischen feine Straßen. M.g: 0 freie Fläche, 0.5 Land, 1 Byte City
    float town = smoothstep( -0.04, 0.34, fbm( d * 5.5 + 80.0, 4 ) + 0.10 * smoothstep( 0.16, 0.03, h ) ) * smoothstep( 0.012, 0.035, h ) * smoothstep( 0.40, 0.28, h ) * smoothstep( 0.90, 0.80, abs( d.y ) );
    town = mix( town * smoothstep( 0.0, 0.5, M.g ), 1.0, smoothstep( 0.6, 1.0, M.g ) );
    if ( town > 0.0 ) {
      for ( int k = 0; k < 2; k ++ ) { float f = k == 0 ? 85.0 : 190.0; ivec3 q = ivec3( floor( d * f ) );
        for ( int i = 0; i < 27; i ++ ) { ivec3 o = q + ivec3( i % 3 - 1, ( i / 3 ) % 3 - 1, i / 9 - 1 ); vec3 r = hash( o ); float s = length( d * f - vec3( o ) - r ); glow += exp( - s * s * 9.0 ) * step( 1.0 - town * 0.75, r.x ) * ( 0.35 + r.y ); } }
      float road = min( abs( noise3( d * 15.0 ) ), abs( noise3( d * 15.0 + 40.0 ) ) ); glow = glow * 0.7 + smoothstep( 0.022, 0.0, road ) * town * 0.4 + town * town * 0.12;
    }
    vec3 w = d + vec3( fbm( d * 2.2 + 5.0, 4 ), fbm( d * 2.2 + 25.0, 4 ), fbm( d * 2.2 + 45.0, 4 ) ) * vec3( 0.7, 0.25, 0.7 );
    float cloud = smoothstep( 0.05, 0.5, fbm( w * vec3( 2.6, 4.2, 2.6 ) + 90.0, 8 ) + 0.09 + 0.07 * cos( lat * 7.0 ) );
    gl_FragColor = vec4( cloud, clamp( glow, 0.0, 1.0 ), clamp( fbm( d * 3.3 + 130.0, 6 ) * 0.9 + 0.5, 0.0, 1.0 ), smoothstep( 0.004, - 0.004, h ) );
  }`;

// Farben sind schon Bildschirmfarben, die Deckkraft dunkelt ab, was darunter liegt
const SKY = `uniform sampler2D uTex; uniform vec2 uHalf, uCen; uniform mat3 uM; uniform vec3 uSun; uniform float uK, uFar, uAir, uFine, uT; varying vec2 vP;
  vec2 at( vec3 d ) { return vec2( atan( d.x, d.z ) / 6.2831853, asin( clamp( d.y, -1.0, 1.0 ) ) / 3.14159265 + 0.5 ); }
  vec2 slope( vec2 g ) { return g - vec2( round( g.x ), 0.0 ); } // Naht bei 180 Grad
  void main() {
    vec2 p = ( vP * uHalf - uCen ) / ${R.toFixed(1)}; float r = length( p ), px = fwidth( r );
    vec3 n = vec3( p, 0.0 ); if ( r > 0.9995 ) n.xy *= 0.9995 / r; n.z = sqrt( 1.0 - dot( n.xy, n.xy ) );
    vec3 d = uM * n; vec2 t = at( d ), gx = slope( dFdx( t ) ), gy = slope( dFdy( t ) );
    vec4 A = textureGrad( uTex, t, gx, gy );
    float s0 = dot( n, uSun ), s1 = s0 + ( A.b - 0.5 ) * 0.34 * uFine, dark = smoothstep( 0.17, -0.15, s1 );
    float inside = smoothstep( 1.0 + px, 1.0 - px, r ), rim = 1.0 - n.z;
    // Nacht: bläulich und dunkel, davor ein schmaler Streifen Abendrot
    float a = 0.86 * dark; vec3 col = vec3( 0.012, 0.028, 0.085 ) * dark;
    float dusk = smoothstep( -0.13, 0.03, s1 ) * smoothstep( 0.24, 0.05, s1 ); a = mix( a, 1.0, dusk * 0.16 ); col += vec3( 1.0, 0.42, 0.16 ) * dusk * 0.17;
    // Lichter der Orte, nur von weit weg: nah sieht man, dass dort noch nichts steht
    float night = smoothstep( 0.02, -0.14, s1 ) * uFine * uFar;
    col += ( vec3( 1.0, 0.55, 0.18 ) * sqrt( A.g ) * 0.62 + vec3( 1.0, 0.85, 0.6 ) * A.g * 0.6 ) * night;
    // Sonne spiegelt sich im Meer
    vec3 hv = normalize( uSun + vec3( 0.0, 0.0, 1.0 ) ); float sp = max( 0.0, dot( n, hv ) );
    col += vec3( 1.0, 0.93, 0.78 ) * A.a * ( pow( sp, 220.0 ) * 0.42 + pow( sp, 36.0 ) * 0.13 ) * smoothstep( 0.0, 0.15, s0 ) * uFar;
    // Wolken ziehen langsam nach Osten und werfen Schatten
    vec2 wind = vec2( - uT, 0.0 ); float cl = textureGrad( uTex, t + wind, gx, gy ).r * uFine * uFar;
    float sh = textureGrad( uTex, at( uM * normalize( n + ( uSun - n * s0 ) * 0.022 ) ) + wind, gx, gy ).r * uFine * uFar;
    float shade = sh * 0.34 * ( 1.0 - dark ); col *= 1.0 - shade; a = 1.0 - ( 1.0 - a ) * ( 1.0 - shade );
    float lit = smoothstep( -0.14, 0.22, s1 ); vec3 cc = mix( vec3( 0.075, 0.095, 0.17 ), mix( vec3( 1.0, 0.66, 0.46 ), vec3( 1.0 ), smoothstep( 0.02, 0.34, s1 ) ) * ( 0.84 + 0.16 * smoothstep( 1.0, 0.25, sh ) ), lit );
    float ca = cl * mix( 0.62, 0.9, lit ); col = mix( col, cc, ca ); a = mix( a, 1.0, ca );
    // Lufthülle: am Rand bläulich, auf der Sonnenseite hell, an der Grenze warm
    float day = smoothstep( -0.3, 0.45, s0 );
    col += ( vec3( 0.22, 0.52, 1.0 ) * ( pow( rim, 2.4 ) * 0.46 + 0.02 ) * day + vec3( 1.0, 0.42, 0.16 ) * pow( rim, 3.0 ) * 0.4 * smoothstep( -0.24, -0.02, s0 ) * smoothstep( 0.26, 0.0, s0 ) + vec3( 0.05, 0.11, 0.26 ) * pow( rim, 3.0 ) ) * uAir;
    // Draußen: Schein um die Kugel. Berge am Rand ragen hinein, darum läuft die Nacht dort erst nach und nach aus.
    float o = max( r - 1.0, 0.0 ); vec2 rd = p / max( r, 1e-3 ); float side = smoothstep( -0.55, 0.6, dot( rd, uSun.xy ) );
    vec3 halo = ( vec3( 0.20, 0.50, 1.0 ) * ( exp( -o * 26.0 ) * 0.62 + exp( -o * 8.0 ) * 0.16 ) * ( 0.10 + side ) + vec3( 0.6, 0.82, 1.0 ) * exp( -o * 95.0 ) * side * 0.4 ) * uAir;
    float na = 0.86 * dark * smoothstep( 0.07, 0.05, o );
    gl_FragColor = vec4( mix( halo + vec3( 0.043, 0.083, 0.19 ) * na, col, inside ), mix( na, a, inside ) ) * uK;
  }`;

export function createSky(moving) {
  const U = { uTex: { value: null }, uHalf: { value: new THREE.Vector2() }, uCen: { value: new THREE.Vector2() }, uM: { value: new THREE.Matrix3() }, uSun: { value: new THREE.Vector3(0, 0, 1) },
    uK: { value: 0 }, uFar: { value: 0 }, uAir: { value: 0 }, uFine: { value: 0 }, uT: { value: 0 } };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: U, vertexShader: QUAD, fragmentShader: SKY, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }));
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 1; moving.add(mesh);

  /* ---------- Einmal berechnen, verteilt auf viele Bilder ---------- */
  const spots = REGIONS.map((r) => ({ d: dirOf(r.lat, r.lon), rad: Math.hypot(r.w, r.h) / 2, open: r.status === 'offen' }));
  const map = new THREE.DataTexture(new Uint8Array(MW * MH * 4), MW, MH), data = map.image.data; map.wrapS = THREE.RepeatWrapping; map.minFilter = map.magFilter = THREE.LinearFilter;
  let row = 0, strip = 0, rt = null, warm = 0; // warm: 1 Shader werden übersetzt, 2 fertig
  const bake = new THREE.Mesh(mesh.geometry, new THREE.ShaderMaterial({ uniforms: { uMap: { value: map } }, vertexShader: QUAD, fragmentShader: BAKE, depthTest: false, depthWrite: false, blending: THREE.NoBlending })); bake.frustumCulled = false;
  function rows(ms) {
    const start = performance.now();
    for (; row < MH && performance.now() - start < ms; row++) for (let i = 0; i < MW; i++) {
      const d = dirOf(((row + .5) / MH - .5) * 180, (i + .5) / MW * 360), k = (row * MW + i) * 4; let g = .5;
      for (const s of spots) { const c = dot(d, s.d); if (c < .8) continue; const a = Math.acos(Math.min(1, c)) * R; g += ((s.open ? 1 : 0) - g) * (1 - smooth(s.rad * .55, s.rad * (s.open ? 1 : 1.5), a)); }
      data[k] = clamp(terrain(d) * .5 + .5, 0, 1) * 255; data[k + 1] = g * 255; data[k + 3] = 255;
    }
  }
  function prepare(renderer, small) {
    if (row < MH) { rows(3); map.needsUpdate = row === MH; return; }
    if (warm < 2) return;
    if (!rt) {
      const w = small ? 2048 : 4096;
      rt = new THREE.WebGLRenderTarget(w, w / 2, { depthBuffer: false, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4 });
    }
    const h = rt.height / STRIPS, auto = renderer.autoClear; rt.scissorTest = true; rt.scissor.set(0, strip * h, rt.width, h); renderer.autoClear = false;
    renderer.setRenderTarget(rt); renderer.render(bake, still); renderer.setRenderTarget(null); renderer.autoClear = auto;
    if (++strip === STRIPS) { U.uTex.value = rt.texture; bake.material.dispose(); map.dispose(); }
  }
  const still = new THREE.Camera(), ex = [1, 0, 0], v = new THREE.Vector3();
  return {
    mesh,
    // sun: Richtung zur Sonne in der Welt, k: Stärke, far: 0 Stadt bis 1 ganze Kugel. Gibt true zurück, solange noch gerechnet wird.
    update(renderer, cam, sun, k, far, dt, small) {
      // Shader schon vorab im Hintergrund übersetzen, sonst stockt es beim ersten Herauszoomen
      if (!warm) { warm = 1; const both = new THREE.Scene(), m = mesh.clone(); m.visible = true; both.add(m, bake); renderer.compileAsync(both, still).catch(() => {}).then(() => { warm = 2; }); }
      mesh.visible = k > 0 && warm === 2; if (!mesh.visible) return false;
      if (strip < STRIPS) prepare(renderer, small); else U.uFine.value = Math.min(1, U.uFine.value + dt * 1.4);
      U.uK.value = k; U.uFar.value = smooth(.25, .75, far); U.uAir.value = smooth(.1, .6, far); U.uT.value = (U.uT.value + dt * .0007) % 1;
      U.uHalf.value.set((cam.right - cam.left) / 2, (cam.top - cam.bottom) / 2);
      v.set(mid.value.x, -BALL, mid.value.y).applyMatrix4(cam.matrixWorldInverse); U.uCen.value.set(v.x, v.y);
      U.uSun.value.set(...sun).transformDirection(cam.matrixWorldInverse);
      // Drehung vom Blick auf den Planeten: Spalten sind rechts, oben und zur Kamera
      const e = cam.matrixWorld.elements, c = [0, 4, 8].map((i) => { ex[0] = e[i]; ex[1] = e[i + 1]; ex[2] = e[i + 2]; return toPlanet([...ex]); });
      U.uM.value.fromArray(c.flat());
      return strip < STRIPS;
    },
  };
}
