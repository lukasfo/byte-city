/*
 * Byte City – Landstraßen außerhalb der Städte: Fahrbahn, Bordstein, Gehweg und Mittellinie folgen einer Kurve, in denselben Maßen wie
 * die Straßen in der Stadt. Dazu Laternen und Schilder am Rand. Werkzeug (Netze, Farben) kommt als K aus map3d.js.
 */
import { umlandDist } from './umland-karte.js';

export function createRoads(K) {
  const { P, glow } = K;
  // Quer zur Straße ausgerichtet bauen: (nx, nz) zeigt von der Fahrbahn weg und wird zu +x. frame() kann nur in Vierteldrehungen.
  function turned(S, [x, z, nx, nz]) {
    const t = (p) => [x + p[0] * nx - p[2] * nz, p[1], z + p[0] * nz + p[2] * nx], M = { tri: (a, b, c, col) => S.tri(t(a), t(b), t(c), col), quad: (a, b, c, d, col) => S.quad(t(a), t(b), t(c), t(d), col) };
    return { F: K.frame(M, 0, 0), t };
  }
  function streetLamp(S, at) {
    const { F, t } = turned(S, at); F.cyl(0, .02, 0, .012, .36, '#4a4f58', 5); F.box(-.05, .38, 0, .12, .02, .03, '#4a4f58');
    glow(1 / 255, () => F.box(-.09, .365, 0, .04, .015, .04, '#fff3b0')); K.lamp(t([-.12, .3, 0]));
  }
  // Schild neben dem Gehweg, quer zur Straße und von beiden Seiten lesbar
  function roadSign(S, at, w, h, y, lines) {
    const { F } = turned(S, at); for (const x of [-w * .38, w * .38]) F.box(x, -.02, 0, .016, y + .06, .016, '#8a929b');
    F.box(0, y, 0, w, h, .016, '#f2c14e'); for (const [ly, lw] of lines) for (const s of [1, -1]) F.box(0, y + ly, s * .01, lw, .027, .004, '#2a2e35');
  }
  // way: Punkte der Straße, ends: Richtung, in der sie an beiden Enden gerade anschließt (sonst folgt sie der Kurve).
  // Gibt at(i, o, h) zurück: Stelle am Punkt i, o Felder neben der Mitte, auf Höhe h
  function ribbon(G, way, ends) {
    const N = way.length;
    const at = (i, o, h) => { const end = (i <= 0 && ends) || (i >= N - 1 && ends), a = end ? [0, 0] : way[Math.max(0, i - 1)], b = end ? ends : way[Math.min(N - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), p = way[i]; return [p[0] - (b[1] - a[1]) / l * o, h, p[1] + (b[0] - a[0]) / l * o]; };
    // Maße wie bei den Straßen in der Stadt: Fahrbahn, Bordstein, Gehweg, gestrichelte Mitte
    const strip = (i, j, o0, o1, h, col, h1 = h) => G.quad(at(i, o1, h1), at(i, o0, h), at(j, o0, h), at(j, o1, h1), col);
    // An beiden Enden läuft die Fahrbahn flach auf die Straßenkachel der Stadt aus. Stieße sie nur an, schiene durch den Absatz die Wiese
    const lap = (i, s) => { const [a, b, c] = [at(i, .36, .008), at(i, -.36, .008), at(i, 0, 0)], q = at(i, 1, 0), dx = (q[2] - c[2]) * .12 * s, dz = (c[0] - q[0]) * .12 * s, d = (p) => [p[0] + dx, .001, p[2] + dz], [f, g] = s > 0 ? [a, b] : [b, a]; G.quad(f, d(f), d(g), g, P.road); };
    lap(0, -1); lap(N - 1, 1);
    let run = 0;
    for (let i = 0; i < N - 1; i++) {
      const j = i + 1; strip(i, j, .36, -.36, .008, P.road);
      for (const s of [1, -1]) {
        const p0 = at(i, .43 * s, 0), p1 = at(j, .43 * s, 0); if (umlandDist((p0[0] + p1[0]) / 2, (p0[2] + p1[2]) / 2, 1) < .42) continue; // hier mündet eine Straße ein
        const o = (a, b) => (s > 0 ? [b, a] : [-a, -b]), band = (a, b, h0, h1, col) => { const [p, q] = o(a, b); strip(i, j, p, q, s > 0 ? h1 : h0, col, s > 0 ? h0 : h1); };
        band(.349, .36, .03, .03, P.curb); band(.348, .349, 0, .03, P.curb); band(.36, .5, .025, .025, P.walk); band(.5, .501, .025, -.05, P.walk);
      }
      const l = Math.hypot(way[j][0] - way[i][0], way[j][1] - way[i][1]), mid = (k) => { const p = at(i, 0, 0), q = at(j, 0, 0); return [p[0] + (q[0] - p[0]) * k, p[2] + (q[2] - p[2]) * k]; };
      for (let k = Math.ceil((run - .11) / .5) * .5; k < run + l; k += .5) { // Striche folgen der Kurve
        const p = mid(Math.max(0, (k - run) / l)), q = mid(Math.min(1, (k + .22 - run) / l)), d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < .02 || k + .22 <= run) continue;
        const nx = -(q[1] - p[1]) / d * .0175, nz = (q[0] - p[0]) / d * .0175; G.quad([p[0] - nx, .0105, p[1] - nz], [p[0] + nx, .0105, p[1] + nz], [q[0] + nx, .0105, q[1] + nz], [q[0] - nx, .0105, q[1] - nz], P.line);
      }
      run += l;
    }
    return at;
  }
  return { turned, streetLamp, roadSign, ribbon };
}
