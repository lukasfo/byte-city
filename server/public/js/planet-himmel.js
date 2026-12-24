/*
 * Byte City – der Himmel über dem Planeten: Wolken mit Schatten, Spiegelung im Meer und die Lufthülle. Tag und Nacht kommen aus
 * planet-licht.js. Das liegt als eine Fläche über dem fertigen Bild und wird nur gezeichnet, wenn man weit weg ist.
 * Dahinter der Weltraum mit Sternen, Milchstraße, Sonne und Mond: eine Himmelskugel, die sich mit dem Blick dreht.
 * Wolken und Unregelmäßigkeiten entstehen einmal auf der Grafikkarte als Bild, danach kostet das Zeichnen wenig.
 */
import * as THREE from 'three';
import { R, BALL, clamp, smooth, dirOf, terrain, toPlanet } from './planet-gelaende.js';
import { mid } from './kugel.js';

const MW = 512, MH = 256, STRIPS = 32; // Größe der Landkarte für das Meer, Streifen beim Berechnen
const QUAD = 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

const HASH = `precision highp int;
  vec3 hash( ivec3 p ) { uvec3 v = uvec3( p ) * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3( v >> 8u ) / 16777216.0; }`;

/* ---------- Himmelskugel ----------
   FOV: Weitwinkel. Was 90 Grad neben der Blickrichtung steht, liegt FOV Kugelradien neben der Mitte des Planeten. */
const FOV = 1.75, SUN_R = .062, MOON_R = .1;
const AXIS = 'const vec3 POLE = vec3( 0.48, 0.62, 0.62 ), CORE = vec3( 0.79, -0.44, -0.17 );'; // Lage der Milchstraße
const STARS = `${HASH}
  // Bildpunkt p (in Kugelradien ab Mitte) nach Richtung im Blick
  vec3 skyDir( vec2 p ) { vec2 q = p / ${FOV.toFixed(2)}; float l = dot( q, q ); return vec3( 2.0 * q, l - 1.0 ) / ( 1.0 + l ); }
  // Sterne auf einem Würfelnetz mit N Feldern je Seite, höchstens einer je Feld. ang: Winkel je Bildpunkt.
  // Gibt Farbe und Zufallswert zurück; fill: Anteil der Felder mit Stern, size: Radius in Bildpunkten
  vec4 stars( vec3 d, float N, float ang, float fill, float size ) {
    vec3 a = abs( d ); int ax = a.x > a.y && a.x > a.z ? 0 : a.y > a.z ? 1 : 2; float m = ax == 0 ? d.x : ax == 1 ? d.y : d.z;
    vec2 uv = ( ax == 0 ? d.yz : ax == 1 ? d.zx : d.xy ) / abs( m ), g = floor( ( uv * 0.5 + 0.5 ) * N );
    vec3 h = hash( ivec3( ivec2( g ), int( N ) * 8 + ax * 2 + ( m > 0.0 ? 1 : 0 ) ) ), k = hash( ivec3( ivec2( g ) + 911, int( N ) + ax ) );
    if ( h.z > fill ) return vec4( 0.0 );
    vec2 c = ( ( g + 0.25 + h.xy * 0.5 ) / N * 2.0 - 1.0 ); float s = sign( m );
    vec3 e = normalize( ax == 0 ? vec3( s, c ) : ax == 1 ? vec3( c.y, s, c.x ) : vec3( c, s ) );
    float l = length( d - e ) / ang, b = 0.12 + 0.88 * k.x * k.x * k.x, w = size * ( 0.7 + 0.6 * b );
    vec3 tint = k.y < 0.3 ? vec3( 0.62, 0.76, 1.0 ) : k.y < 0.72 ? vec3( 1.0 ) : k.y < 0.9 ? vec3( 1.0, 0.87, 0.66 ) : vec3( 1.0, 0.66, 0.46 );
    return vec4( tint * b * ( exp( -l * l / ( w * w ) ) + 0.1 * b * exp( -l / ( w * 2.2 ) ) ), k.z );
  }`;
// Weltraum: ruhiger Teil des Himmels, wird nur neu gezeichnet, wenn sich der Blick oder die Uhrzeit ändert
const SPACE = `uniform sampler2D uTex; uniform float uFine, uPr; uniform vec2 uHalf, uCen; uniform mat3 uM; uniform vec3 uSun, uSunP, uMoonP; uniform float uSpace, uNear; varying vec2 vP;
  ${STARS} ${AXIS}
  float vn( vec3 p ) { ivec3 i = ivec3( floor( p ) ); vec3 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
    #define H( X, Y, Z ) hash( i + ivec3( X, Y, Z ) ).x
    return mix( mix( mix( H( 0, 0, 0 ), H( 1, 0, 0 ), f.x ), mix( H( 0, 1, 0 ), H( 1, 1, 0 ), f.x ), f.y ), mix( mix( H( 0, 0, 1 ), H( 1, 0, 1 ), f.x ), mix( H( 0, 1, 1 ), H( 1, 1, 1 ), f.x ), f.y ), f.z ); }
  float fbm( vec3 p, int n ) { float s = 0.0, a = 0.5; for ( int i = 0; i < n; i ++ ) { s += a * vn( p ); p = p * 2.07 + 7.3; a *= 0.5; } return s; }
  void main() {
    vec2 p = ( vP * uHalf - uCen ) / ${R.toFixed(1)}; float r = length( p ), px = fwidth( p.x );
    if ( r < 0.985 ) { gl_FragColor = vec4( vec3( 0.0033, 0.0075, 0.03 ) * uSpace, uSpace ); return; } // dahinter ist der Planet
    vec3 v = skyDir( p ), d = uM * v; float ang = px * uPr * ( 1.0 - v.z ) / ${FOV.toFixed(2)};
    // Milchstraße und zarte Farbnebel kommen aus dem fertigen Bild, zur Mitte der Milchstraße hin wird es wärmer
    vec4 A = textureLod( uTex, vec2( atan( d.x, d.z ) / 6.2831853, asin( clamp( d.y, -1.0, 1.0 ) ) / 3.14159265 + 0.5 ), 0.0 ) * uFine;
    float mid = 0.5 + 0.5 * dot( d, CORE ), milk = A.g, neb = smoothstep( 0.55, 0.95, A.b );
    vec3 col = vec3( 0.0026, 0.0055, 0.021 ) + mix( vec3( 0.12, 0.27, 0.95 ), vec3( 0.95, 0.42, 0.62 ), mid * mid * 0.62 ) * milk * 0.11
      + mix( vec3( 0.32, 0.12, 0.62 ), vec3( 0.06, 0.38, 0.6 ), 0.5 + 0.5 * sin( d.x * 3.0 + d.y * 2.0 ) ) * neb * 0.05;
    vec3 st = stars( d, 34.0, ang, 0.5, 1.0 ).rgb * 0.9 + stars( d, 90.0, ang, 0.14 + milk * 0.6, 0.75 ).rgb * 0.5 + stars( d, 210.0, ang, milk * 1.1, 0.65 ).rgb * 0.24;
    float a = uSpace;
    // Sonne: Scheibe, Strahlenkranz und weiter Schein. In ihrer Nähe verblassen die Sterne
    vec2 q = p - uSunP.xy; float l = length( q ), an = atan( q.y, q.x ), sr = ${SUN_R};
    float ray = 0.82 + 0.10 * sin( an * 7.0 + 0.6 ) + 0.08 * sin( an * 12.0 + 2.1 );
    float disc = smoothstep( sr + px, sr - px, l ), o = max( l - sr, 0.0 );
    col += st * smoothstep( 0.05, 0.75, l + 1.0 - uSunP.z ); col *= uSpace;
    vec3 sun = mix( vec3( 1.0, 0.72, 0.34 ), vec3( 1.0, 0.95, 0.78 ), smoothstep( sr, sr * 0.35, l ) ) * disc * 2.2
      + vec3( 1.0, 0.74, 0.36 ) * exp( -o * 42.0 ) * 0.95 + vec3( 1.0, 0.56, 0.24 ) * exp( -o * 12.0 / ray ) * 0.30 + vec3( 1.0, 0.45, 0.22 ) * exp( -o * 3.6 / ray ) * 0.055;
    sun *= uSunP.z; col += sun; a = max( a, min( 1.0, max( sun.r, sun.g ) ) );
    // Mond: Kugel mit Meeren und Kratern, von derselben Sonne beschienen wie der Planet
    vec2 w = ( p - uMoonP.xy ) / ${MOON_R}; float ml = length( w ), mp = px / ${MOON_R};
    if ( uMoonP.z > 0.0 && ml < 4.0 ) {
      float full = 0.5 + 0.5 * uSun.z, on = smoothstep( 1.0 + mp, 1.0 - mp, ml ) * uMoonP.z;
      col += vec3( 0.34, 0.46, 0.8 ) * exp( -max( ml - 1.0, 0.0 ) * 2.6 ) * 0.055 * full * uMoonP.z * uSpace;
      vec3 n = vec3( w, sqrt( max( 0.0, 1.0 - ml * ml ) ) ), t = n, c = vec3( 0.0 ); float rimm = 0.0;
      for ( int i = 0; i < 16; i ++ ) { vec3 h = hash( ivec3( i, 5, 77 ) ), k = normalize( h * 2.0 - 1.0 + vec3( 0.0, 0.0, 0.75 ) ); float cr = 0.07 + 0.15 * fract( h.x * 13.7 ) * fract( h.y * 7.3 ), e = length( n - k ) / cr;
        t += ( k - n ) * smoothstep( 1.0, 0.75, e ) * smoothstep( 0.2, 0.8, e ) * -2.2; rimm += smoothstep( 0.3, 0.0, abs( e - 1.0 ) ) * 0.10 - smoothstep( 1.0, 0.7, e ) * 0.08; }
      float mare = smoothstep( 0.44, 0.60, fbm( n * 1.9 + 12.6, 4 ) ), lit = smoothstep( -0.04, 0.5, dot( normalize( t ), uSun ) ) * smoothstep( -0.05, 0.10, dot( n, uSun ) );
      vec3 base = mix( vec3( 0.80, 0.78, 0.72 ), vec3( 0.40, 0.42, 0.47 ), mare * 0.85 ) * ( 0.9 + rimm + 0.22 * ( fbm( n * 9.0, 3 ) - 0.45 ) );
      col = mix( col, base * ( lit * 1.05 + vec3( 0.03, 0.042, 0.075 ) ), on ); a = max( a, on );
    }
    a *= uNear; gl_FragColor = vec4( col * uNear, a );
  }`;

// Einmal rechnen: R Wolken, G Milchstraße, B Unregelmäßigkeit der Tag-Nacht-Grenze, A Meer
const BAKE = `uniform sampler2D uMap; varying vec2 vP; ${HASH} ${AXIS}
  #define C( x, y, z ) dot( hash( i + ivec3( x, y, z ) ) * 2.0 - 1.0, f - vec3( x, y, z ) )
  float noise3( vec3 p ) { ivec3 i = ivec3( floor( p ) ); vec3 f = fract( p ), u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
    return 1.5 * mix( mix( mix( C( 0, 0, 0 ), C( 1, 0, 0 ), u.x ), mix( C( 0, 1, 0 ), C( 1, 1, 0 ), u.x ), u.y ), mix( mix( C( 0, 0, 1 ), C( 1, 0, 1 ), u.x ), mix( C( 0, 1, 1 ), C( 1, 1, 1 ), u.x ), u.y ), u.z ); }
  float fbm( vec3 p, int n ) { float s = 0.0, a = 0.5; for ( int i = 0; i < n; i ++ ) { s += a * noise3( p ); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
  void main() {
    vec2 t = vP * 0.5 + 0.5; float lon = t.x * 6.2831853, lat = ( t.y - 0.5 ) * 3.14159265, cl = cos( lat );
    vec3 d = vec3( cl * sin( lon ), sin( lat ), cl * cos( lon ) ); vec4 M = textureLod( uMap, t, 0.0 );
    float h = M.r * 2.0 - 1.0;
    vec3 w = d + vec3( fbm( d * 2.2 + 5.0, 4 ), fbm( d * 2.2 + 25.0, 4 ), fbm( d * 2.2 + 45.0, 4 ) ) * vec3( 0.7, 0.25, 0.7 );
    float cloud = smoothstep( 0.05, 0.5, fbm( w * vec3( 2.6, 4.2, 2.6 ) + 90.0, 8 ) + 0.09 + 0.07 * cos( lat * 7.0 ) );
    // Milchstraße: helles Band mit dunklen Staubwolken, zur Mitte hin breiter
    float b = dot( d, POLE ) + fbm( d * 2.6 + 3.0, 3 ) * 0.14, mid = 0.5 + 0.5 * dot( d, CORE ), band = exp( -b * b * mix( 34.0, 15.0, mid ) );
    float puff = 0.48 + 0.4 * fbm( d * 5.0 + 20.0, 6 ), dust = smoothstep( 0.02, 0.42, fbm( d * 6.0 + 60.0, 6 ) ) * exp( -b * b * 70.0 );
    float milk = band * ( 0.25 + puff * puff * 2.4 ) * ( 1.0 - 0.8 * dust ) * ( 0.35 + 0.65 * mid );
    gl_FragColor = vec4( cloud, clamp( milk, 0.0, 1.0 ), clamp( fbm( d * 3.3 + 130.0, 6 ) * 0.9 + 0.5, 0.0, 1.0 ), smoothstep( 0.004, - 0.004, h ) );
  }`;

// Farben sind schon Bildschirmfarben, die Deckkraft dunkelt ab, was darunter liegt
const SKY = `uniform sampler2D uTex; uniform vec2 uHalf, uCen; uniform mat3 uM; uniform vec3 uSun, uSunP, uMoonP; uniform float uK, uFar, uAir, uFine, uT, uTime, uPr; varying vec2 vP;
  ${STARS}
  vec2 at( vec3 d ) { return vec2( atan( d.x, d.z ) / 6.2831853, asin( clamp( d.y, -1.0, 1.0 ) ) / 3.14159265 + 0.5 ); }
  vec2 slope( vec2 g ) { return g - vec2( round( g.x ), 0.0 ); } // Naht bei 180 Grad
  void main() {
    vec2 p = ( vP * uHalf - uCen ) / ${R.toFixed(1)}; float r = length( p ), px = fwidth( p.x );
    vec3 n = vec3( p, 0.0 ); if ( r > 0.9995 ) n.xy *= 0.9995 / r; n.z = sqrt( 1.0 - dot( n.xy, n.xy ) );
    vec3 d = uM * n; vec2 t = at( d ), gx = slope( dFdx( t ) ), gy = slope( dFdy( t ) );
    vec4 A = textureGrad( uTex, t, gx, gy );
    float s0 = dot( n, uSun ), s1 = s0 + ( A.b - 0.5 ) * 0.16 * uFine, dark = smoothstep( 0.17, -0.15, s1 );
    float inside = smoothstep( 1.0 + px, 1.0 - px, r ), rim = 1.0 - n.z;
    float a = 0.0; vec3 col = vec3( 0.0 );
    // Sonne spiegelt sich im Meer
    vec3 hv = normalize( uSun + vec3( 0.0, 0.0, 1.0 ) ); float sp = max( 0.0, dot( n, hv ) );
    col += vec3( 1.0, 0.93, 0.78 ) * A.a * ( pow( sp, 220.0 ) * 0.42 + pow( sp, 36.0 ) * 0.13 ) * smoothstep( 0.0, 0.15, s0 ) * uFar;
    // Wolken ziehen langsam nach Osten und werfen Schatten
    vec2 wind = vec2( - uT, 0.0 ); float cl = textureGrad( uTex, t + wind, gx, gy ).r * uFine * uFar;
    float sh = textureGrad( uTex, at( uM * normalize( n + ( uSun - n * s0 ) * 0.022 ) ) + wind, gx, gy ).r * uFine * uFar;
    float shade = sh * 0.34 * ( 1.0 - dark ); col *= 1.0 - shade; a = 1.0 - ( 1.0 - a ) * ( 1.0 - shade );
    float lit = smoothstep( -0.14, 0.22, s1 ); vec3 cc = mix( vec3( 0.15, 0.2, 0.34 ), mix( vec3( 1.0, 0.66, 0.46 ), vec3( 1.0 ), smoothstep( 0.02, 0.34, s1 ) ) * ( 0.84 + 0.16 * smoothstep( 1.0, 0.25, sh ) ), lit );
    float ca = cl * mix( 0.62, 0.9, lit ); col = mix( col, cc, ca ); a = mix( a, 1.0, ca );
    // Lufthülle: am Rand bläulich, auf der Sonnenseite hell, an der Grenze warm
    float day = smoothstep( -0.3, 0.45, s0 );
    col += ( vec3( 0.22, 0.52, 1.0 ) * ( pow( rim, 2.4 ) * 0.46 + 0.02 ) * day + vec3( 1.0, 0.42, 0.16 ) * pow( rim, 3.0 ) * 0.4 * smoothstep( -0.24, -0.02, s0 ) * smoothstep( 0.26, 0.0, s0 ) + vec3( 0.05, 0.11, 0.26 ) * pow( rim, 3.0 ) ) * uAir;
    // Draußen: Schein um die Kugel
    float o = max( r - 1.0, 0.0 ); vec2 rd = p / max( r, 1e-3 ); float side = smoothstep( -0.55, 0.6, dot( rd, uSun.xy ) );
    vec3 halo = ( vec3( 0.20, 0.50, 1.0 ) * ( exp( -o * 26.0 ) * 0.62 + exp( -o * 8.0 ) * 0.16 ) * ( 0.10 + side ) + vec3( 0.6, 0.82, 1.0 ) * exp( -o * 95.0 ) * side * 0.4 ) * uAir;
    // Die hellsten Sterne funkeln, darum stehen sie hier und nicht im ruhigen Weltraum
    if ( r > 1.03 && uFar > 0.0 ) {
      vec3 v = skyDir( p ); vec4 S = stars( uM * v, 11.0, px * uPr * ( 1.0 - v.z ) / ${FOV.toFixed(2)}, 0.8, 1.5 );
      halo += S.rgb * ( 0.72 + 0.28 * sin( uTime * ( 0.8 + S.a * 1.7 ) + S.a * 50.0 ) ) * smoothstep( 0.03, 0.08, o ) * uFar
        * smoothstep( 0.05, 0.6, length( p - uSunP.xy ) + 1.0 - uSunP.z ) * ( 1.0 - uMoonP.z * step( length( p - uMoonP.xy ), ${MOON_R} ) );
    }
    // Steht die Sonne knapp am Rand, überstrahlt sie ihn
    float gl = uSunP.z * uFar * exp( -length( p - uSunP.xy ) * 7.0 ) * smoothstep( 0.80, 1.05, length( uSunP.xy ) ); vec3 glare = vec3( 1.0, 0.70, 0.38 ) * gl * 0.42;
    halo += glare * smoothstep( 0.12, 0.0, o ); col += glare;
    gl_FragColor = vec4( mix( halo, col, inside ), a * inside ) * uK;
  }`;

// Platz am Himmel für die Richtung s im Blick (x rechts, y oben, z zur Kamera), in Kugelradien ab der Mitte des Planeten.
// Rückt mit dem Winkel nach außen und wartet am Bildrand. Erst weit hinter der Kamera zieht es ganz hinaus: dritter Wert 0.
// half: halbe Bildgröße, cen: Mitte der Kugel im Bild, rad: Radius der Scheibe
export function skyPlace(s, half, cen, rad) {
  const l = Math.hypot(s[0], s[1]) || 1e-6, x = s[0] / l, y = s[1] / l, far = FOV * l / Math.max(1e-3, 1 - s[2]);
  const edge = Math.min(((x > 0 ? half[0] - cen[0] : half[0] + cen[0]) / R - rad * 1.25) / Math.max(1e-6, Math.abs(x)), ((y > 0 ? half[1] - cen[1] : half[1] + cen[1]) / R - rad * 1.25) / Math.max(1e-6, Math.abs(y)));
  const out = smooth(.72, .97, s[2]), k = edge > .9 ? Math.min(far, edge) + out * rad * 14 : far;
  return [x * k, y * k, out < 1 ? 1 : 0];
}

export function createSky(moving, still) {
  const U = { uTex: { value: null }, uHalf: { value: new THREE.Vector2() }, uCen: { value: new THREE.Vector2() }, uM: { value: new THREE.Matrix3() }, uSun: { value: new THREE.Vector3(0, 0, 1) },
    uK: { value: 0 }, uFar: { value: 0 }, uAir: { value: 0 }, uFine: { value: 0 }, uT: { value: 0 },
    uSunP: { value: new THREE.Vector3() }, uMoonP: { value: new THREE.Vector3() }, uSpace: { value: 0 }, uNear: { value: 0 }, uTime: { value: 0 }, uPr: { value: 1 } }; // uPr: Bildpunkte je Pixel, damit Sterne überall gleich groß sind
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: U, vertexShader: QUAD, fragmentShader: SKY, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }));
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 1; moving.add(mesh);
  const space = new THREE.Mesh(mesh.geometry, new THREE.ShaderMaterial({ uniforms: U, depthTest: false, depthWrite: false, blending: THREE.NoBlending, fragmentShader: SPACE,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4( position.xy, 0.9999, 1.0 ); }' }));
  space.frustumCulled = false; space.renderOrder = -100; space.visible = false; still.add(space);

  /* ---------- Einmal berechnen, verteilt auf viele Bilder ---------- */
  const map = new THREE.DataTexture(new Uint8Array(MW * MH * 4), MW, MH), data = map.image.data; map.wrapS = THREE.RepeatWrapping; map.minFilter = map.magFilter = THREE.LinearFilter;
  let row = 0, strip = 0, rt = null, warm = 0; // warm: 1 Shader werden übersetzt, 2 fertig
  const bake = new THREE.Mesh(mesh.geometry, new THREE.ShaderMaterial({ uniforms: { uMap: { value: map } }, vertexShader: QUAD, fragmentShader: BAKE, depthTest: false, depthWrite: false, blending: THREE.NoBlending })); bake.frustumCulled = false;
  function rows(ms) {
    const start = performance.now();
    for (; row < MH && performance.now() - start < ms; row++) for (let i = 0; i < MW; i++) {
      const d = dirOf(((row + .5) / MH - .5) * 180, (i + .5) / MW * 360), k = (row * MW + i) * 4;
      data[k] = clamp(terrain(d) * .5 + .5, 0, 1) * 255; data[k + 3] = 255;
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
    renderer.setRenderTarget(rt); renderer.render(bake, flat); renderer.setRenderTarget(null); renderer.autoClear = auto;
    if (++strip === STRIPS) { U.uTex.value = rt.texture; bake.material.dispose(); map.dispose(); }
  }
  // Shader schon vorab im Hintergrund übersetzen, sonst stockt es beim ersten Herauszoomen
  function compile(renderer) {
    if (warm) return; warm = 1; const both = new THREE.Scene(), m = mesh.clone(); m.visible = true; both.add(m, bake); renderer.compileAsync(both, flat).catch(() => {}).then(() => { warm = 2; });
  }
  const flat = new THREE.Camera(), ex = [1, 0, 0], v = new THREE.Vector3();
  // Blick und Stand von Sonne und Mond (Richtungen in der Welt) für beide Flächen
  function aim(cam, sun, moon) {
    const half = [(cam.right - cam.left) / 2, (cam.top - cam.bottom) / 2]; U.uHalf.value.set(...half);
    v.set(mid.value.x, -BALL, mid.value.y).applyMatrix4(cam.matrixWorldInverse); const cen = [v.x, v.y]; U.uCen.value.set(v.x, v.y);
    U.uMoonP.value.set(...skyPlace(v.set(...moon).transformDirection(cam.matrixWorldInverse).toArray(), half, cen, MOON_R));
    U.uSun.value.set(...sun).transformDirection(cam.matrixWorldInverse); U.uSunP.value.set(...skyPlace(U.uSun.value.toArray(), half, cen, SUN_R));
    // Drehung vom Blick auf den Planeten: Spalten sind rechts, oben und zur Kamera
    const e = cam.matrixWorld.elements, c = [0, 4, 8].map((i) => { ex[0] = e[i]; ex[1] = e[i + 1]; ex[2] = e[i + 2]; return toPlanet([...ex]); });
    U.uM.value.fromArray(c.flat());
  }
  return {
    mesh, space,
    // Weltraum hinter dem Planeten, gehört zum ruhigen Bild. far: 0 Stadt bis 1 ganze Kugel
    behind(cam, sun, moon, far) { space.visible = far > 0; if (!space.visible) return; aim(cam, sun, moon); U.uSpace.value = smooth(0, .6, far); U.uNear.value = smooth(0, .12, far); },
    // Wolken vorbereiten, ein kleines Stück je Aufruf. Gibt true zurück, solange noch etwas fehlt.
    warm(renderer, small) { compile(renderer); if (strip < STRIPS) prepare(renderer, small); return strip < STRIPS; },
    // sun: Richtung zur Sonne in der Welt, k: Stärke, far: 0 Stadt bis 1 ganze Kugel. Gibt true zurück, wenn die Wolken einblenden oder sich die Schärfe ändert: Dann muss auch der Weltraum neu gezeichnet werden.
    update(renderer, cam, sun, moon, k, far, dt, small) {
      compile(renderer);
      mesh.visible = k > 0 && warm === 2; if (!mesh.visible) return false;
      const pr = renderer.getPixelRatio(), fade = (strip === STRIPS && U.uFine.value < 1) || pr !== U.uPr.value; U.uPr.value = pr; if (strip < STRIPS) prepare(renderer, small); else U.uFine.value = Math.min(1, U.uFine.value + dt * 1.4);
      U.uK.value = k; U.uFar.value = smooth(.25, .75, far); U.uAir.value = smooth(.1, .6, far); U.uT.value = (U.uT.value + dt * .0007) % 1;
      U.uTime.value = (U.uTime.value + dt) % 1e4; aim(cam, sun, moon);
      return fade;
    },
  };
}
