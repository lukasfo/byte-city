/*
 * Byte City – der Planet hinter der Anmeldung. Läuft nur, solange die Anmeldung zu sehen ist, und braucht kein three.js.
 * Oberfläche, Wolken und Stadtlichter werden einmal auf der Grafikkarte in zwei Bilder gerechnet, danach kostet ein
 * Bild fast nichts mehr. Ohne WebGL 2 oder bis alles fertig ist, steht das Standbild img/planet-*.webp an derselben Stelle.
 */
(() => {
  'use strict';
  const HEAD = '#version 300 es\nprecision highp float; precision highp int;\n';
  const QUAD = `${HEAD}void main() { gl_Position = vec4( vec2( gl_VertexID & 1, gl_VertexID >> 1 ) * 4.0 - 1.0, 0.0, 1.0 ); }`;
  const HASH = 'vec3 hash( ivec3 p ) { uvec3 v = uvec3( p ) * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3( v >> 8u ) / 16777216.0; }\n';

  // Einmal rechnen: Bild 1 Farbe und Meer, Bild 2 Hangneigung (Ost, Nord), Lichter, Wolken
  const BAKE = `${HEAD}${HASH}uniform vec2 uSize; layout( location = 0 ) out vec4 oA; layout( location = 1 ) out vec4 oB;
    float noise( vec3 p ) { ivec3 i = ivec3( floor( p ) ); vec3 f = fract( p ), u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
      #define C( x, y, z ) dot( hash( i + ivec3( x, y, z ) ) * 2.0 - 1.0, f - vec3( x, y, z ) )
      return 1.5 * mix( mix( mix( C( 0, 0, 0 ), C( 1, 0, 0 ), u.x ), mix( C( 0, 1, 0 ), C( 1, 1, 0 ), u.x ), u.y ), mix( mix( C( 0, 0, 1 ), C( 1, 0, 1 ), u.x ), mix( C( 0, 1, 1 ), C( 1, 1, 1 ), u.x ), u.y ), u.z ); }
    float fbm( vec3 p, int n ) { float s = 0.0, a = 0.5; for ( int i = 0; i < n; i++ ) { s += a * noise( p ); p = p * 2.03 + 11.7; a *= 0.5; } return s; }
    float ridge( vec3 p, int n ) { float s = 0.0, a = 0.5, w = 1.0; for ( int i = 0; i < n; i++ ) { float r = 1.0 - abs( noise( p ) ) * 1.7; r *= r * w; w = clamp( r * 1.6, 0.0, 1.0 ); s += a * r; p = p * 2.07 + 5.3; a *= 0.5; } return s; }
    float land( vec3 d ) { vec3 w = vec3( fbm( d * 2.1 + 3.0, 4 ), fbm( d * 2.1 + 19.0, 4 ), fbm( d * 2.1 + 41.0, 4 ) ); return fbm( d * 1.45 + w * 0.55 + 7.0, 8 ) + 0.035; }
    float belt( vec3 d ) { return smoothstep( 0.02, 0.32, fbm( d * 1.9 + 60.0, 3 ) + 0.1 ); }
    float height( vec3 d ) { float l = land( d ); return l < 0.0 ? 0.0 : l * 0.35 + smoothstep( 0.0, 0.12, l ) * ( belt( d ) * ridge( d * 5.0, 7 ) * 0.5 + 0.05 * fbm( d * 22.0, 4 ) ); }
    void main() {
      float lon = gl_FragCoord.x / uSize.x * 6.2831853, lat = ( gl_FragCoord.y / uSize.y - 0.5 ) * 3.14159265, cl = cos( lat );
      vec3 d = vec3( cl * sin( lon ), sin( lat ), cl * cos( lon ) ), E = vec3( cos( lon ), 0.0, -sin( lon ) ), N = cross( d, E );
      float l = land( d ), h = height( d ), e = 0.0022;
      vec2 g = l < 0.0 ? vec2( 0.0 ) : vec2( height( normalize( d + E * e ) ) - h, height( normalize( d + N * e ) ) - h ) / e;
      float al = abs( d.y ), v = fbm( d * 3.4 + 30.0, 5 ), fine = fbm( d * 34.0, 4 ), wet = smoothstep( -0.22, 0.2, v + 0.07 + ( al - 0.40 ) * 0.5 );
      float cold = smoothstep( 0.9, 0.96, al + v * 0.16 + fine * 0.04 + h * 0.16 );
      vec3 sea = mix( vec3( 0.03, 0.36, 0.46 ), vec3( 0.004, 0.055, 0.17 ), smoothstep( 0.0, 0.17, -l ) );
      sea = mix( sea, vec3( 0.12, 0.62, 0.62 ), smoothstep( 0.022, 0.0, -l ) * ( 1.0 - cold ) );
      vec3 grass = mix( vec3( 0.13, 0.36, 0.06 ), vec3( 0.035, 0.17, 0.045 ), smoothstep( -0.1, 0.25, v + fine * 0.5 ) );
      vec3 dry = mix( vec3( 0.62, 0.40, 0.17 ), vec3( 0.46, 0.25, 0.11 ), smoothstep( -0.2, 0.25, fbm( d * 9.0, 4 ) ) );
      vec3 c = mix( dry, grass, smoothstep( 0.25, 0.7, wet + fine * 0.5 ) );
      c = mix( vec3( 0.66, 0.52, 0.30 ), c, smoothstep( 0.0, 0.012, l ) );
      c = mix( c, vec3( 0.19, 0.15, 0.125 ) * ( 1.0 + fine ), smoothstep( 0.2, 0.33, h + fine * 0.08 ) );
      c = mix( c, vec3( 0.86, 0.91, 0.97 ), smoothstep( 0.35, 0.41, h + fine * 0.07 + al * 0.05 ) );
      float ocean = l < 0.0 ? 1.0 : 0.0; c = mix( mix( c, sea, ocean ), vec3( 0.80, 0.88, 0.95 ), cold );
      // Städte: dichte Punkte in Ballungsräumen, dazwischen feine Straßen
      float town = smoothstep( 0.02, 0.3, fbm( d * 5.5 + 80.0, 4 ) + 0.06 ) * smoothstep( 0.004, 0.02, l ) * ( 1.0 - cold ) * smoothstep( 0.3, 0.16, h ), glow = 0.0;
      if ( town > 0.0 ) {
        for ( int k = 0; k < 2; k++ ) { float f = k == 0 ? 85.0 : 190.0; ivec3 q = ivec3( floor( d * f ) );
          for ( int i = 0; i < 27; i++ ) { ivec3 o = q + ivec3( i % 3 - 1, ( i / 3 ) % 3 - 1, i / 9 - 1 ); vec3 r = hash( o ); float s = length( d * f - vec3( o ) - r ); glow += exp( -s * s * 9.0 ) * step( 1.0 - town * 0.75, r.x ) * ( 0.35 + r.y ); } }
        float road = min( abs( noise( d * 15.0 ) ), abs( noise( d * 15.0 + 40.0 ) ) ); glow = glow * 0.7 + smoothstep( 0.022, 0.0, road ) * town * 0.4 + town * town * 0.12;
      }
      vec3 sw = d + vec3( fbm( d * 2.2 + 5.0, 4 ), fbm( d * 2.2 + 25.0, 4 ), fbm( d * 2.2 + 45.0, 4 ) ) * vec3( 0.7, 0.25, 0.7 );
      float cloud = smoothstep( 0.05, 0.5, fbm( sw * vec3( 2.6, 4.2, 2.6 ) + 90.0, 8 ) + 0.10 + 0.07 * cos( lat * 7.0 ) );
      oA = vec4( sqrt( c ), ocean * ( 1.0 - cold ) ); oB = vec4( clamp( g * 0.14 + 0.5, 0.0, 1.0 ), clamp( glow, 0.0, 1.0 ), cloud );
    }`;

  const SCENE = `${HEAD}${HASH}uniform sampler2D uA, uB; uniform vec2 uC, uRes; uniform float uR, uT, uStars, uPx; uniform mat3 uM; uniform vec3 uSun; out vec4 o;
    vec2 at( vec3 d ) { return vec2( atan( d.x, d.z ) / 6.2831853, asin( clamp( d.y, -1.0, 1.0 ) ) / 3.14159265 + 0.5 ); }
    vec2 slope( vec2 g ) { return g - vec2( round( g.x ), 0.0 ); } // Naht bei 180 Grad
    void main() {
      vec2 p = ( gl_FragCoord.xy - uC ) / uR; float r = length( p ), day2 = dot( p / max( r, 1e-3 ), normalize( uSun.xy ) );
      // Sterne, Lufthülle und Sonnenaufgang am Rand
      vec3 sky = vec3( 0.0 );
      if ( uStars > 0.0 && r > 0.99 ) {
        for ( int k = 0; k < 2; k++ ) { float s = ( k == 0 ? 34.0 : 90.0 ) * uPx; vec2 g = gl_FragCoord.xy / s, f = floor( g ); vec3 h = hash( ivec3( f, k ) );
          float l = length( fract( g ) - 0.2 - h.xy * 0.6 ) * s / uPx, m = h.z * h.z; m *= 0.75 + 0.25 * sin( uT * ( 0.6 + h.x * 2.0 ) + h.y * 40.0 );
          sky += mix( vec3( 0.7, 0.82, 1.0 ), vec3( 1.0, 0.86, 0.7 ), h.y ) * ( exp( -l * l * ( k == 0 ? 2.2 : 0.7 ) ) + ( k == 1 ? 0.12 * exp( -l * 0.5 ) : 0.0 ) ) * m; }
        // ab und zu eine Sternschnuppe
        float n = floor( uT / 7.0 ), a = fract( uT / 7.0 ) * 7.0; vec3 h = hash( ivec3( int( n ), 7, 3 ) ); vec2 w = vec2( -0.86, -0.51 ), q = ( gl_FragCoord.xy - uRes * vec2( 0.25 + h.x * 0.75, 0.62 + h.y * 0.4 ) ) / uPx - w * a * 900.0;
        float along = dot( q, -w ); sky += vec3( 0.85, 0.93, 1.0 ) * exp( -abs( q.x * w.y - q.y * w.x ) * 1.1 ) * smoothstep( 0.0, 6.0, along ) * exp( -along / 70.0 ) * smoothstep( 0.9, 0.2, a );
      }
      float out1 = max( r - 1.0, 0.0 ), lit = smoothstep( -0.75, 0.75, day2 );
      sky += vec3( 0.10, 0.34, 1.0 ) * ( exp( -out1 * 26.0 ) * 0.95 + exp( -out1 * 9.0 ) * 0.16 ) * ( 0.10 + lit );
      sky += vec3( 0.55, 0.80, 1.0 ) * exp( -out1 * 95.0 ) * lit * 0.8;
      vec3 col = vec3( 0.0 ); float cover = smoothstep( 1.0 + 0.75 / uR, 1.0 - 0.75 / uR, r );
      if ( cover > 0.0 ) {
        vec3 n = vec3( p, 0.0 ); if ( r > 0.9995 ) n.xy *= 0.9995 / r; n.z = sqrt( 1.0 - dot( n.xy, n.xy ) );
        vec3 d = uM * n; vec2 t = at( d ), gx = slope( dFdx( t ) ), gy = slope( dFdy( t ) );
        vec4 A = textureGrad( uA, t, gx, gy ), B = textureGrad( uB, t, gx, gy );
        vec3 E = normalize( vec3( d.z, 0.0, -d.x ) + 1e-5 ), N = cross( d, E );
        vec3 sd = uM * uSun; vec2 g = ( B.rg - 0.5 ) / 0.14; vec3 nn = normalize( d - ( E * g.x + N * g.y ) * 0.33 );
        float s0 = dot( d, sd ), dif = max( 0.0, dot( nn, sd ) ) * smoothstep( -0.05, 0.12, s0 ), night = smoothstep( 0.10, -0.12, s0 );
        vec2 wind = vec2( uT * 0.00035, 0.0 );
        float cl = textureGrad( uB, t + wind, gx, gy ).a, sh = textureGrad( uB, at( normalize( d + ( sd - d * s0 ) * 0.022 ) ) + wind, gx, gy ).a;
        vec3 sunC = mix( vec3( 1.0, 0.42, 0.16 ), vec3( 1.0, 0.96, 0.9 ), smoothstep( -0.02, 0.38, s0 ) ) * 1.75;
        vec3 alb = A.rgb * A.rgb; float l = dot( alb, vec3( 0.3, 0.6, 0.1 ) ); alb = max( vec3( 0.0 ), mix( vec3( l ), alb, 1.18 ) );
        col = alb * ( sunC * dif * ( 1.0 - 0.62 * sh ) + vec3( 0.010, 0.018, 0.04 ) );
        vec3 hv = normalize( sd + uM * vec3( 0.0, 0.0, 1.0 ) ); float sp = max( 0.0, dot( d, hv ) );
        col += sunC * A.a * ( pow( sp, 260.0 ) * 0.9 + pow( sp, 34.0 ) * 0.16 ) * ( 1.0 - cl ) * smoothstep( 0.0, 0.1, s0 );
        col += ( vec3( 1.0, 0.45, 0.10 ) * B.b * 1.5 + vec3( 1.0, 0.78, 0.45 ) * B.b * B.b * 2.0 ) * night * ( 1.0 - cl * 0.8 );
        float cs = smoothstep( -0.08, 0.5, s0 ); col = mix( col, sunC * 0.95 * cs * ( 0.66 + 0.34 * smoothstep( 1.0, 0.2, sh ) ) + vec3( 0.012, 0.018, 0.035 ), cl * 0.92 );
        float rim = 1.0 - n.z; col += vec3( 0.16, 0.46, 1.0 ) * ( pow( rim, 2.6 ) * 1.05 + 0.035 ) * smoothstep( -0.25, 0.5, s0 );
        col += vec3( 1.0, 0.35, 0.12 ) * pow( rim, 3.0 ) * 0.5 * smoothstep( -0.22, 0.0, s0 ) * smoothstep( 0.25, 0.0, s0 ); col += vec3( 0.03, 0.08, 0.22 ) * pow( rim, 3.0 );
      }
      col = mix( sky, col, cover ); col = pow( 1.0 - exp( -col * 1.55 ), vec3( 1.0 / 2.2 ) );
      o = vec4( col, max( cover, max( col.r, max( col.g, col.b ) ) ) );
    }`;

  // Leuchtende Bahnen: Datenleitungen von Stadt zu Stadt und zwei Satelliten. uM dreht aus der Welt in den Blick.
  const LINE_V = `${HEAD}layout( location = 0 ) in vec3 aP; layout( location = 1 ) in vec3 aQ; layout( location = 2 ) in vec4 aI; uniform mat3 uV; uniform vec2 uC, uRes; uniform float uR, uW; out vec3 vP; out vec4 vI; out float vS;
    void main() { vec3 a = uV * aP, b = uV * aQ; vec2 d = b.xy - a.xy; d = length( d ) > 1e-6 ? normalize( d ) : vec2( 1.0, 0.0 ); vP = a; vI = aI; vS = aI.y;
      gl_Position = vec4( ( uC + a.xy * uR + vec2( -d.y, d.x ) * aI.y * uW ) / uRes * 2.0 - 1.0, 0.0, 1.0 ); }`;
  const LINE_F = `${HEAD}in vec3 vP; in vec4 vI; in float vS; uniform float uT, uFade; uniform vec3 uSun; out vec4 o;
    void main() { if ( vP.z < 0.0 && length( vP.xy ) < 1.0 ) discard; float core = exp( -vS * vS * 5.0 ), t = vI.x; vec3 c; float k;
      if ( vI.w > 0.5 ) { float back = fract( uT * vI.z - t ); k = ( exp( -back * 9.0 ) * 0.75 + 0.05 ) * ( length( vP.xy ) < 1.0 ? 0.45 : 1.0 ); c = vec3( 0.75, 0.9, 1.0 ); }
      else { float back = fract( uT * 0.16 + vI.z - t * 0.5 ) * 2.0; k = 0.22 + 1.6 * exp( -back * 11.0 ); k *= 0.4 + 0.6 * smoothstep( 0.35, -0.15, dot( normalize( vP ), uSun ) ); c = mix( vec3( 1.0, 0.48, 0.12 ), vec3( 0.25, 0.85, 1.0 ), step( 0.42, fract( vI.z * 7.3 ) ) ); }
      k *= core * uFade; o = vec4( c * k, k * 0.5 ); }`;

  const TILT = .2, SPIN = 2 * Math.PI / 260, START = 2.4; // Achse, Tempo, Anblick beim Laden
  const norm = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };
  const SUN = norm([.66, .46, .36]);
  // Drehung vom Blick in die Welt des Planeten, spaltenweise
  function turn(a, tilt, roll) {
    const [c, s, ct, st, cr, sr] = [Math.cos(a), Math.sin(a), Math.cos(tilt), Math.sin(tilt), Math.cos(roll), Math.sin(roll)];
    const f = ([x, y, z]) => { [x, y] = [x * cr + y * sr, -x * sr + y * cr]; [y, z] = [y * ct + z * st, -y * st + z * ct]; return [x * c + z * s, y, -x * s + z * c]; };
    return [...f([1, 0, 0]), ...f([0, 1, 0]), ...f([0, 0, 1])];
  }
  const flip = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];

  function start(host, box, done) {
    const cv = document.createElement('canvas'); cv.className = 'planetgl';
    const gl = cv.getContext('webgl2', { alpha: true, antialias: false, depth: false, powerPreference: 'high-performance' }); if (!gl) return null;
    const programs = [];
    const program = (vs, fs) => {
      const p = gl.createProgram();
      for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
      gl.linkProgram(p); programs.push(p); const u = {}; return { p, u: (n) => (n in u ? u[n] : (u[n] = gl.getUniformLocation(p, n))) };
    };
    const bake = program(QUAD, BAKE), scene = program(QUAD, SCENE), line = program(LINE_V, LINE_F);
    const calm = matchMedia('(prefers-reduced-motion: reduce)'), empty = gl.createVertexArray(), lines = gl.createVertexArray();
    let dead = false, count = 0, dens = Math.min(2, window.devicePixelRatio || 1), t0 = 0, last = 0, slow = 0, dirty = true, strip = 0, aim = 0, look = 0, shown = 0;
    const place = () => { const b = box.getBoundingClientRect(), h = host.getBoundingClientRect(); return { w: h.width, h: h.height, x: b.left - h.left + b.width / 2, y: b.top - h.top + b.height / 2, r: b.width * .4 }; };
    const size = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), place().r * dens > 480 ? 4096 : 2048), aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const tex = [0, 1].map(() => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, Math.log2(size) + 1, gl.RGBA8, size, size / 2); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t; });
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    tex.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);

    // In Streifen rechnen, damit schwache Geräte beim Tippen nicht hängen
    const STRIPS = size / 128;
    function bakeStrip() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.useProgram(bake.p); gl.bindVertexArray(empty); gl.uniform2f(bake.u('uSize'), size, size / 2);
      gl.viewport(0, 0, size, size / 2); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, strip * 64, size, 64); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
      if (++strip < STRIPS) return;
      network(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb);
      for (const t of tex) { gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); }
    }
    // Leitungen zwischen Städten an Land und zwei Umlaufbahnen
    function network() {
      const px = new Uint8Array(4), hubs = [], V = [], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; gl.readBuffer(gl.COLOR_ATTACHMENT0);
      for (let i = 0; i < 260 && hubs.length < 34; i++) {
        const n = i * 97 % 260, y = 1 - 2 * (n + .5) / 260, a = n * 2.39996, r = Math.sqrt(1 - y * y), d = [r * Math.sin(a), y, r * Math.cos(a)]; if (Math.abs(y) > .8 || hubs.some((h) => dot(h, d) > .96)) continue;
        gl.readPixels(Math.floor(((a / 6.2831853) % 1) * size), Math.floor((Math.asin(y) / Math.PI + .5) * size / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (px[3] < 90) hubs.push(d);
      }
      const ribbon = (at, n, z, w) => { for (let i = 0; i < n; i++) { const a = at(i / n), b = at((i + 1) / n), c = at((i + 2) / n), v = (p, q, t, s) => V.push(...p, ...q, t, s, z, w), t0 = i / n, t1 = (i + 1) / n; v(a, b, t0, -1); v(a, b, t0, 1); v(b, c, t1, -1); v(b, c, t1, -1); v(a, b, t0, 1); v(b, c, t1, 1); } };
      hubs.forEach((A, i) => hubs.map((B, j) => [Math.acos(Math.min(1, dot(A, B))), B, j]).filter(([w, , j]) => j > i && w > .2 && w < 1.15).sort((p, q) => p[0] - q[0]).slice(0, 3).forEach(([w, B], k) => ribbon((t) => { const s = Math.sin(w), u = Math.sin((1 - t) * w) / s, v = Math.sin(t * w) / s, h = 1.004 + 4 * t * (1 - t) * w * .13; return [0, 1, 2].map((n) => (A[n] * u + B[n] * v) * h); }, 40, (i * .37 + k * .21) % 1, 0)));
      count = V.length / 10;
      for (const [tilt, roll, r, speed] of [[.5, .5, 1.17, .045], [-.9, -.35, 1.24, -.034]]) { const m = turn(0, tilt, roll); ribbon((t) => { const a = t * 6.2831853 * Math.sign(speed), x = Math.cos(a) * r, z = Math.sin(a) * r; return [0, 1, 2].map((n) => m[n] * x + m[6 + n] * z); }, 160, Math.abs(speed), 1); }
      lines.all = V.length / 10;
      gl.bindVertexArray(lines); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW);
      [3, 3, 4].forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, i * 12); });
    }
    function draw(t, { w, h, x, y, r }, stars, d = dens) {
      const W = Math.round(w * d), H = Math.round(h * d); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const M = turn(START + t * SPIN + look, TILT, -.3), common = (q) => { gl.useProgram(q.p); gl.uniform2f(q.u('uC'), x * d, H - y * d); gl.uniform2f(q.u('uRes'), W, H); gl.uniform1f(q.u('uR'), r * d); gl.uniform1f(q.u('uT'), t); gl.uniform3fv(q.u('uSun'), SUN); };
      gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); common(scene); gl.uniformMatrix3fv(scene.u('uM'), false, M); gl.uniform1f(scene.u('uStars'), stars); gl.uniform1f(scene.u('uPx'), d);
      tex.forEach((q, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, q); }); gl.uniform1i(scene.u('uA'), 0); gl.uniform1i(scene.u('uB'), 1);
      gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); common(line); gl.bindVertexArray(lines); gl.uniform1f(line.u('uFade'), 1); gl.uniform1f(line.u('uW'), Math.max(1.6, r * .0062) * d);
      gl.uniformMatrix3fv(line.u('uV'), false, flip(M)); gl.drawArrays(gl.TRIANGLES, 0, count);
      if (stars) { gl.uniformMatrix3fv(line.u('uV'), false, [1, 0, 0, 0, 1, 0, 0, 0, 1]); gl.drawArrays(gl.TRIANGLES, count, lines.all - count); }
    }
    function frame(now) {
      if (dead) return; requestAnimationFrame(frame);
      if (document.hidden) { last = 0; return; }
      if (strip < STRIPS) { bakeStrip(); return; }
      if (calm.matches && !dirty) return;
      if (!t0) { t0 = now; if (!programs.every((p) => gl.getProgramParameter(p, gl.LINK_STATUS))) { stop(); return; } }
      // Zu langsam: gröber zeichnen
      const gap = now - last; if (last && gap < 400) { slow = slow * .95 + gap * .05; if (now - t0 > 3000 && slow > 28 && dens > .8) { dens = Math.max(.75, dens * .75); slow = 16; } } last = now;
      look += (aim - look) * .04; dirty = false; draw(calm.matches ? 0 : (now - t0) / 1000, place(), 1);
      if (!shown) { shown = 1; host.append(cv); requestAnimationFrame(() => { cv.classList.add('an'); done(); }); }
    }
    const move = (e) => { if (e.pointerType === 'mouse') aim = (e.clientX / innerWidth - .5) * -.22; }, redo = () => { dirty = true; };
    function stop() { dead = true; removeEventListener('pointermove', move); removeEventListener('resize', redo); cv.remove(); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
    cv.addEventListener('webglcontextlost', () => { if (!dead) stop(); });
    addEventListener('pointermove', move, { passive: true }); addEventListener('resize', redo); requestAnimationFrame(frame);
    // picture: Planet allein auf durchsichtigem Grund, daraus sind img/planet-*.webp entstanden
    return { stop, picture(px) { dens = 1; look = 0; const p = { w: px, h: px, x: px / 2, y: px / 2, r: px * .4 }; draw(0, p, 0, 1); return cv.toDataURL('image/webp', .86); } };
  }

  const auth = document.getElementById('auth'), host = auth.querySelector('.authbg'), box = host.querySelector('.planetbox'); let run = null;
  function check() {
    if (!auth.hidden && !run) { try { run = start(host, box, () => host.classList.add('live')); } catch { run = null; } }
    else if (auth.hidden && run) { run.stop(); run = null; host.classList.remove('live'); }
    window.BCLogin = run;
  }
  new MutationObserver(check).observe(auth, { attributes: true, attributeFilter: ['hidden'] }); check();
})();
