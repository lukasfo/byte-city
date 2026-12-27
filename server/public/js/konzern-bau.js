/*
 * Byte City – eigene Gebäude für Konzerne mit festem Standort (look in CORPS). Werkzeug (Netze, Fenster, Farben) kommt als K aus
 * map3d.js. Jeder Bau steht auf 3×3 Feldern: lokal von -1.5 bis 1.5, vorn = +z. Türen und Fenster kommen aus dem gemeinsamen
 * Maßstab: Häuserteile stehen in Rahmen mit HAUS, siehe docs/BAUWEISE.md.
 */
import { HAUS } from './bauweise.js';

const BOX = ['#d9483b', '#2f6fd6', '#f2a531', '#3aa365', '#e8e4da', '#7a4fd1', '#1f9aa8'];

export function createCorps(K) {
  const { pick, shade, glow, windows, door, sign, sub, tree, truck, car, P } = K;
  // Rahmen im Häusermaßstab an einer Stelle des Grundstücks
  const at = (F, x, z) => sub(F, x, z, HAUS);
  const yard = (F, col) => F.box(0, 0, 0, 2.86, .012, 2.86, col);
  // Haus mit Fenstern auf allen Seiten, Maße in Hauseinheiten
  function block(H, w, d, floors, col, o = {}) {
    const fh = .17, h = floors * fh + .04, n = Math.max(2, Math.round(w / .16)), m = Math.max(2, Math.round(d / .16));
    H.box(0, 0, 0, w, h, d, col, o.top); H.box(0, 0, 0, w + .01, .035, d + .01, shade(col, .75));
    for (let i = 0; i < floors; i++) { windows(H, w, d, .055 + i * fh, n, 'f', { skip: (k) => !i && o.door && k === Math.floor(n / 2) }); for (const s of ['r', 'l']) windows(H, w, d, .055 + i * fh, m, s); if (!K.low()) windows(H, w, d, .055 + i * fh, n, 'b'); }
    return h;
  }

  // Reederei: Verwaltung wie eine Schiffsbrücke, sie sitzt auf einem Stapel aus Containern
  function reederei(F, r) {
    yard(F, '#a9a79f');
    const cols = 5, w = .42, h = .15, d = .2;
    for (let lv = 0; lv < 3; lv++) for (let i = 0; i < cols; i++) for (let j = 0; j < 4; j++) {
      if (lv === 2 && (i === 0 || i === cols - 1) && r(lv * 40 + i * 4 + j) < .5) continue;
      const x = (i - (cols - 1) / 2) * (w + .015), z = -1.02 + j * (d + .015), col = pick(BOX, r(100 + lv * 40 + i * 4 + j));
      F.box(x, .012 + lv * (h + .004), z, w, h, d, col, shade(col, 1.08)); if (!K.low() && j === 3) for (let k = 1; k < 5; k++) F.box(x - w / 2 + k * w / 5, .02 + lv * (h + .004), z + d / 2 + .002, .008, h - .015, .003, shade(col, .82));
    }
    // Brücke: weißer Aufbau mit umlaufendem Fensterband und breiten Nocken
    const y = .012 + 3 * (h + .004), z = -.7;
    F.box(0, y, z, 1.5, .2, .62, '#f7f5ef'); F.box(0, y + .2, z, 1.06, .2, .5, '#f7f5ef'); F.box(0, y + .4, z, 1.72, .05, .4, '#e3ded2');
    const Q = sub(F, 0, z, 1);
    for (let i = 0; i < 9; i++) { glow(.04 + r(300 + i) * .95, () => F.box(-.6 + i * .15, y + .06, z + .312, .1, .09, .006, P.win)); glow(.04 + r(320 + i) * .95, () => F.box(-.46 + i * .115, y + .25, z + .252, .085, .1, .006, P.win)); }
    F.box(0, y + .45, z, 1.72, .13, .4, '#2b3a4a', '#f7f5ef'); for (let i = 0; i < 13; i++) glow(.3 + r(340 + i) * .7, () => F.box(-.79 + i * .1315, y + .475, z + .202, .1, .085, .006, P.glass2)); F.box(0, y + .58, z, 1.76, .03, .44, '#f7f5ef');
    // Schornstein mit Krone, Mast und Radar
    Q.cyl(-.3, y + .61, -.05, .12, .36, '#d9483b', 12, '#3a3f47'); Q.cyl(-.3, y + .74, -.05, .124, .1, '#f2c14e', 12);
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832; Q.cone(-.3 + Math.cos(a) * .1, y + .84, -.05 + Math.sin(a) * .1, .03, .07, '#f2c14e', 4); }
    F.cyl(.35, y + .61, z, .018, .5, '#e3ded2', 6); F.box(.35, y + .95, z, .32, .02, .03, '#e3ded2'); F.box(.35, y + 1.05, z, .16, .035, .04, '#d9483b');
    // Empfang am Boden, Kran-Anhänger und Anker
    const H = at(F, 0, .32); const hh = block(H, .8, .34, 1, '#f7f5ef', { door: true }); door(H, .08, .17, '#24406b', .1, .16, '#d9483b'); H.box(0, hh, 0, .84, .02, .38, '#d9483b'); sign(H, 0, hh + .02, .17, .5, '#24406b', '#f2c14e');
    F.cyl(-1.05, 0, .75, .03, .5, '#3a3f47', 6); F.box(-1.05, .42, .75, .26, .04, .04, '#3a3f47'); F.box(-1.05, .04, .75, .4, .05, .05, '#3a3f47'); for (const s of [-1, 1]) F.cone(-1.05 + s * .2, .05, .75, .05, .12, '#3a3f47', 4);
    truck(F, .55, 1.02, pick(BOX, r(4)), '#f7f5ef'); truck(F, -.35, 1.2, pick(BOX, r(5)), '#2f6fd6');
  }

  // Windkraft: Leitstelle mit rundem Kontrollraum, daneben ein echtes Windrad und Flügel, die auf den Versand warten
  function wind(F, r) {
    yard(F, '#b8b9b2'); F.box(-.7, .012, -.55, 1.3, .006, 1.4, '#8dcf55');
    const H = at(F, .5, -.35), h = block(H, 1.1, .5, 2, '#f1f4f5', { door: true, top: '#cfd8dc' }); door(H, .08, .25, '#1f8a8a', .1, .16, '#1f8a8a'); H.box(0, h, 0, 1.12, .025, .52, '#1f8a8a');
    H.cyl(-.3, h, 0, .2, .13, '#dfe9ec', 14, '#f1f4f5'); for (let i = 0; i < 14; i++) { const a = (i + .5) / 14 * 6.2832; glow(.3 + r(20 + i) * .7, () => H.box(-.3 + Math.cos(a) * .197, h + .035, Math.sin(a) * .197, .055, .065, .055, P.glass2)); } H.cyl(-.3, h + .13, 0, .22, .02, '#1f8a8a', 14);
    for (let i = 0; i < 3; i++) H.box(.12 + i * .16, h + .03, 0, .12, .012, .34, '#27476b', '#2f5f96'); sign(H, .22, h + .025, .25, .42, '#1f8a8a');
    // Windrad: hoch genug, dass man es von weitem sieht
    const x = -.75, z = -.6, top = 2.15; F.cyl(x, 0, z, .16, .05, '#a9a79f', 12); F.cyl(x, .05, z, .075, top, '#f7f8f8', 10, '#f7f8f8', .04); F.cyl(x, .35, z, .073, .06, '#d9483b', 10); F.box(x, top + .03, z - .02, .1, .1, .26, '#f7f8f8'); F.cyl(x, top + .035, z + .13, .001, .09, '#d9483b', 8, '#d9483b', .045);
    for (let k = 0; k < 3; k++) { // Flügel als schmale Dreiecke in der Ebene x/y
      const a = .5 + k * 2.0944, L = .95, c = Math.cos(a), s = Math.sin(a), y0 = top + .08, zf = z + .15, p = (u, v, e) => F.T(x + c * u - s * v, y0 + s * u + c * v, zf + e);
      F.M.quad(p(.02, -.035, 0), p(L * .3, -.06, 0), p(L * .3, .03, 0), p(.02, .03, 0), '#ffffff'); F.M.quad(p(L * .3, -.06, 0), p(L, -.012, 0), p(L, .012, 0), p(L * .3, .03, 0), '#f4f6f6');
      F.M.quad(p(.02, .03, -.012), p(L * .3, .03, -.012), p(L * .3, -.06, -.012), p(.02, -.035, -.012), '#e3e7e8'); F.M.quad(p(L * .3, .03, -.012), p(L, .012, -.012), p(L, -.012, -.012), p(L * .3, -.06, -.012), '#e3e7e8');
    }
    for (let i = 0; i < 3; i++) { F.box(-.1, .05 + i * .001, .62 + i * .2, 1.9, .05, .1, i % 2 ? '#ffffff' : '#f1f4f5'); F.box(.86, .05, .62 + i * .2, .12, .07, .12, '#d9483b'); for (const q of [-.7, .1, .7]) F.box(q, .012, .62 + i * .2, .06, .045, .16, '#8a6a4a'); }
    F.box(1.15, 0, .5, .3, .28, .24, '#9aa3ab'); for (let i = 0; i < 3; i++) F.cyl(1.06 + i * .09, .28, .5, .02, .1, '#c98f6b', 6); // Trafo
    car(F, .1, 1.3, pick(P.car, r(6))); car(F, .5, 1.3, pick(P.car, r(7)));
  }

  // Fischfabrik: lange Kühlhalle, Schornstein, Silos und auf dem Dach der größte Fisch der Stadt
  function fisch(F, r) {
    yard(F, '#cfcabd');
    const w = 2.5, d = 1.25, h = .5, z = -.6; F.box(0, 0, z, w, h, d, '#eaf3f7', '#cfdde4'); F.box(0, h - .14, z, w + .01, .1, d + .01, '#2f7fc4'); F.box(0, 0, z, w + .01, .05, d + .01, '#8fa7b3');
    if (!K.low()) for (let i = 1; i < 16; i++) F.box(-w / 2 + i * w / 16, .05, z + d / 2 + .002, .008, h - .2, .003, '#d3e2e9');
    for (let i = 0; i < 4; i++) { F.box(-1 + i * .42, .01, z + d / 2 + .008, .26, .24, .014, '#9fb4bf'); F.box(-1 + i * .42, .25, z + d / 2 + .05, .3, .02, .1, '#f2c14e'); }
    for (let i = 0; i < 5; i++) F.box(-1 + i * .3, h, z - .42, .16, .08, .14, '#b5c4cc');
    // Fisch: Bauch, Rücken, Schwanz und Flosse, dazu eine Kapitänsmütze
    const y = h + .34, fz = z + .1, blue = '#3f9bd8'; for (const s of [-.35, .35]) F.cyl(s, h, fz, .025, .16, '#8fa7b3', 6);
const ring = [[-.44, .03], [-.3, .12], [-.1, .21], [.12, .25], [.32, .22], [.46, .13], [.54, .02]], N = 10; // Körper aus Ringen
    const P3 = (i, k) => { const [u, q] = ring[i], a = k / N * 6.2832; return F.T(u, y + Math.sin(a) * q, fz + Math.cos(a) * q * .8); };
    for (let i = 0; i < ring.length - 1; i++) for (let k = 0; k < N; k++) F.M.quad(P3(i, k), P3(i + 1, k), P3(i + 1, k + 1), P3(i, k + 1), k < 5 ? (i === 4 ? '#6fbdea' : blue) : '#dcecf5');
    F.M.tri(F.T(-.42, y, fz), F.T(-.82, y + .24, fz), F.T(-.82, y - .24, fz), '#2f7fc4'); F.M.tri(F.T(-.42, y, fz), F.T(-.82, y - .24, fz), F.T(-.82, y + .24, fz), '#2f7fc4');
    F.M.tri(F.T(-.16, y + .16, fz), F.T(.14, y + .23, fz), F.T(-.14, y + .4, fz), '#2f7fc4'); F.M.tri(F.T(.14, y + .23, fz), F.T(-.16, y + .16, fz), F.T(-.14, y + .4, fz), '#2f7fc4');
    F.box(.36, y + .03, fz + .165, .085, .085, .03, '#ffffff'); F.box(.38, y + .05, fz + .182, .04, .045, .01, '#1d2430');
    F.cyl(.3, y + .19, fz, .13, .06, '#24406b', 12); F.cyl(.3, y + .25, fz, .155, .06, '#ffffff', 12); F.box(.42, y + .19, fz, .12, .015, .2, '#1d2430');
    F.cyl(1.12, 0, -1.05, .09, 1.35, '#c4694a', 10, '#3a3f47'); for (const q of [.5, .85, 1.15]) F.cyl(1.12, q, -1.05, .094, .06, '#f7f5ef', 10);
    const H = at(F, .85, .32), hh = block(H, .5, .36, 2, '#f7f5ef', { door: true }); door(H, .08, .18, '#2f7fc4', .1, .16, '#f2c14e'); H.hip(0, hh, 0, .54, .4, .09, '#2f7fc4'); sign(F, -.35, h - .13, z + d / 2 + .02, .8, '#24406b', '#f2c14e');
    for (const [x, zz] of [[-1.22, .5], [-.95, .5]]) { F.cyl(x, 0, zz, .12, .42, '#e9eef2', 12, '#dfe4e8'); F.cone(x, .42, zz, .12, .06, '#b5bcc2', 12); F.cyl(x, .2, zz, .122, .03, '#2f7fc4', 12); }
    truck(F, -.35, .75, '#eaf3f7', '#2f7fc4'); truck(F, -.5, 1.05, '#eaf3f7', '#f2a531'); for (let i = 0; i < 4; i++) F.box(.35 + (i % 2) * .12, .012 + (i > 1) * .07, 1.12, .1, .065, .1, '#c9a06a');
  }

  // Handelshaus: drei Backsteinspeicher mit Treppengiebeln, in der Mitte ein Turm mit Kupferhaube und goldenem Schiff
  function handel(F, r) {
    yard(F, '#bfae98'); const brick = ['#a8503c', '#8c3f35', '#b5654a'];
    for (let i = 0; i < 3; i++) {
      const H = at(F, (i - 1) * .86, -.45), w = .64, d = 1, fl = i === 1 ? 4 : 5, col = brick[i], h = block(H, w, d, fl, col, { door: true }), zf = d / 2;
      H.gable(0, h, 0, .001, .001, .001, col, col, { flat: true });
      const rh = .3, T = H.T, x0 = -w / 2, x1 = w / 2; // First von vorn nach hinten
      H.M.quad(T(x1, h, zf - .02), T(x1, h, -zf), T(0, h + rh, -zf), T(0, h + rh, zf - .02), '#5b4a44'); H.M.quad(T(x0, h, -zf), T(x0, h, zf - .02), T(0, h + rh, zf - .02), T(0, h + rh, -zf), '#51423d'); H.M.tri(T(x1, h, -zf), T(x0, h, -zf), T(0, h + rh, -zf), col);
      for (let k = 0; k < 4; k++) { const ww = w * (1 - k * .24), hh = rh / 3.4; H.box(0, h + k * hh, zf - .015, ww, hh, .04, col); H.box(0, h + (k + 1) * hh - .008, zf - .015, ww + .014, .014, .05, '#e8dcc0'); }
      windows(H, w * .6, d, h + rh * .25, 2, 'f', { cross: false }); H.box(0, h + rh * .82, zf + .05, .016, .016, .12, '#6b4a33'); H.box(0, h + rh * .3, zf + .1, .004, rh * .5, .004, '#3a3f47'); // Kranbalken
      for (let k = 1; k < fl; k++) H.box(0, .05 + k * .17, zf + .012, .1, .11, .01, '#4d7a5a'); // grüne Luken übereinander
      door(H, 0, zf, '#3f6b4c', .12, .17); H.box(0, .1 + fl * .085, zf + .002, w + .006, .012, .006, '#e8dcc0');
    }
    const y = .95; F.box(0, y, -.55, .42, .5, .42, '#b5654a'); for (const [dx, dz] of [[0, .213], [.213, 0], [-.213, 0]]) { F.cyl(dx, y + .3, -.55 + dz, .001, .001, '#f7f1e4', 3); F.box(dx, y + .26, -.55 + dz, dz ? .17 : .008, .17, dz ? .008 : .17, '#f7f1e4'); F.box(dx * 1.03, y + .34, -.55 + dz * 1.03, dz ? .012 : .008, .07, dz ? .008 : .012, '#1d2430'); }
    F.box(0, y + .5, -.55, .48, .04, .48, '#e8dcc0'); F.hip(0, y + .54, -.55, .46, .46, .3, '#5fa58f'); F.cyl(0, y + .8, -.55, .015, .28, '#c9a24a', 5); F.box(0, y + .98, -.55, .2, .035, .03, '#e0b94f'); F.box(0, y + 1.02, -.55, .012, .12, .012, '#e0b94f'); F.box(.035, y + 1.04, -.55, .06, .08, .006, '#f4d77a');
    sign(F, 0, .3, .24, .7, '#24433a', '#e0b94f');
    // Hof mit Säcken, Fässern und Kisten
    for (let i = 0; i < 7; i++) { const x = -1.15 + r(40 + i) * .8, z = .55 + r(50 + i) * .6; F.blob(x, .05, z, .065, pick(['#d9c3a5', '#c9a06a', '#e0cda9'], r(60 + i)), i, .8); }
    for (let i = 0; i < 5; i++) { const x = .45 + r(70 + i) * .75, z = .55 + r(80 + i) * .55; F.cyl(x, .012, z, .05, .11, '#8a5a3a', 8, '#a9754c'); } for (let i = 0; i < 3; i++) F.box(-.1 + i * .13, .012, .72, .11, .1, .11, '#c9a06a');
    truck(F, .1, 1.18, '#e8dcc0', '#24433a'); for (const x of [-1.25, 1.25]) tree(F, x, 1.2, (k) => r(90 + x * 3 + k), 'round');
  }

  // Bank: Säulenhalle mit Giebel, davor eine goldene Münze, dahinter ein Turm, an dem ein riesiger gefüllter Sparstrumpf hängt
  function bank(F, r) {
    yard(F, '#d9d2c2'); const stone = '#efe8d8', gold = '#e0b94f', green = '#24594a';
    const T = at(F, -.35, -.75), h = block(T, 1.2, .62, 8, '#e4dcc9', {}); T.box(0, h, 0, 1.24, .04, .66, green); T.box(0, h + .04, 0, .9, .1, .44, '#cfc6b2'); T.box(0, h + .14, 0, .94, .025, .48, gold); for (const x of [-.6, -.2, .2, .6]) T.box(x, .02, .318, .035, h - .02, .02, stone);
    // Halle: Stufen, Säulen, Gebälk, Giebel
    const z0 = .2; for (let i = 0; i < 3; i++) F.box(-.35, .012 + i * .03, z0 + .02, 1.9 - i * .07, .03, .95 - i * .07, '#d6cdb9'); F.box(-.35, .1, z0 - .1, 1.6, .5, .5, stone);
    const D = at(F, -.35, z0 - .1); door(D, 0, .193, green, .14, .18, gold); windows(D, 1, .386, .16, 6, 'f', { skip: (i) => i === 2 || i === 3 });
    for (let i = 0; i < 6; i++) { const x = -1.13 + i * .312; F.cyl(x, .1, z0 + .3, .05, .5, '#fbf7ec', 10, '#fbf7ec', .042); F.box(x, .1, z0 + .3, .13, .03, .13, stone); F.box(x, .57, z0 + .3, .13, .03, .13, stone); }
    F.box(-.35, .6, z0 + .02, 1.78, .09, .8, stone); F.box(-.35, .69, z0 + .02, 1.84, .03, .86, gold);
    const y = .72, a = -1.27, b = .57, zf = z0 + .44, zb = z0 - .4, top = [-.35, y + .3]; F.M.tri(F.T(a, y, zf), F.T(b, y, zf), F.T(top[0], top[1], zf), '#fbf7ec'); F.M.tri(F.T(b, y, zb), F.T(a, y, zb), F.T(top[0], top[1], zb), stone);
    F.M.quad(F.T(b, y, zf), F.T(b, y, zb), F.T(top[0], top[1], zb), F.T(top[0], top[1], zf), green); F.M.quad(F.T(a, y, zb), F.T(a, y, zf), F.T(top[0], top[1], zf), F.T(top[0], top[1], zb), shade(green, .85));
    disc(F, -.35, y + .12, zf + .01, .085, gold);
    // Sparstrumpf am Mast: gestreift, dick gefüllt, oben schauen Münzen heraus
    const sx = .98, sz = -.62, red = '#d9483b', wh = '#fbf7ec', k0 = .42; F.box(sx, .012, sz + .1, .7, .08, .9, stone); F.cyl(sx, .09, sz - .3, .035, 2.05, '#8a929b', 8); F.box(sx, 2.08, sz - .13, .05, .05, .4, '#8a929b');
    // Schlauch aus Ringen: Bein nach unten, Ferse, Fuß nach vorn, so sieht man ihn von weitem als Strumpf
    const way = [[0, 2.02, .2], [0, 1.88, .2], [0, 1.74, .17], [0, 1.6, .18], [0, 1.46, .2], [0, 1.32, .22], [0, 1.18, .235], [.02, 1.04, .25], [.07, .9, .27], [.17, .78, .275], [.3, .7, .26], [.44, .65, .245], [.58, .62, .23], [.7, .61, .19], [.77, .61, .1], [.79, .61, .01]].map(([z, y0, q]) => [z, y0 - k0 * .5, q]), M2 = 14;
    const dir = way.map((_, i) => { const [p, q] = [way[Math.max(0, i - 1)], way[Math.min(way.length - 1, i + 1)]], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; });
    const S3 = (i, k) => { const u = k / M2 * 6.2832, [z, y1, q] = way[i], [dz, dy] = dir[i]; return F.T(sx + Math.cos(u) * q, y1 + Math.sin(u) * q * dz, sz + z - Math.sin(u) * q * dy); };
    for (let i = 0; i < way.length - 1; i++) for (let k = 0; k < M2; k++) F.M.quad(S3(i, k), S3(i, k + 1), S3(i + 1, k + 1), S3(i + 1, k), i === 0 || i > 11 ? wh : i === 8 ? gold : i % 2 ? red : wh);
    for (let i = 0; i < 7; i++) { const q = i / 6 * 6.2832, o = i === 6 ? 0 : .1; F.cyl(sx + Math.cos(q) * o, 2.02 - k0 * .5 + (i % 3) * .02, sz + Math.sin(q) * o, .075, .03, gold, 10, '#f4d77a'); }
    // Vorplatz mit Münze, Bäumen, Wagen
    F.box(.95, .012, .65, .3, .1, .16, stone); disc(F, .95, .36, .66, .24, gold); disc(F, .95, .36, .668, .19, '#f4d77a'); F.box(.95, .27, .675, .05, .18, .01, '#a9822f'); F.box(.95, .36, .676, .13, .03, .01, '#a9822f');
    for (const x of [-1.25, -.85, .15, .55]) tree(F, x, 1.2, (k) => r(20 + x * 9 + k), 'round'); car(F, 1.05, 1.18, '#1d2430'); car(F, -.35, 1.22, '#24594a');
  }

  // Pharma: zwei weiße Laborflügel mit Glasgang, auf dem Dach eine riesige Kapsel, dazu Tanks und ein Kräutergarten
  function pharma(F, r) {
    yard(F, '#8dcf55'); F.box(0, .013, .55, 2.86, .006, .5, '#d9d4c8'); F.box(0, .013, .95, .5, .006, 1, '#d9d4c8'); const teal = '#12a594';
    const A = at(F, -.68, -.5), h = block(A, .86, 1, 3, '#fbfcfc', { top: '#dfe7e8' }); A.box(0, h, 0, .88, .03, 1.02, teal); const C = at(F, .72, -.62), h2 = block(C, .8, .8, 2, '#fbfcfc', { top: '#dfe7e8' }); C.box(0, h2, 0, .82, .03, .82, teal);
    const G = at(F, .02, -.25); G.box(0, 0, 0, .3, .4, .34, P.glass, '#dfe7e8'); for (let i = 0; i < 3; i++) G.box(0, .1 + i * .12, 0, .305, .012, .345, '#fbfcfc'); door(G, 0, .17, teal, .12, .17, teal);
    sign(at(F, -.68, -.5), 0, h - .12, .505, .5, teal);
    // Kapsel: liegt schräg auf zwei Stützen, halb rot, halb weiß
    const y = (h + .03) * HAUS, L = .52, R = .2, N = 12, q = .35, cx = -.68, cz = -.5, cy = y + .42, K3 = (u, a, R1) => F.T(cx + u * Math.cos(q) - Math.sin(a) * R1 * Math.sin(q), cy + u * Math.sin(q) + Math.sin(a) * R1 * Math.cos(q), cz + Math.cos(a) * R1);
    const prof = [[-L, .01], [-L + .06, .12], [-L + .16, .185], [-L + .26, R], [0, R], [.001, R + .008], [L - .26, R + .008], [L - .16, .19], [L - .06, .125], [L, .01]];
    for (let i = 0; i < prof.length - 1; i++) for (let k = 0; k < N; k++) { const a = k / N * 6.2832, b = (k + 1) / N * 6.2832, [u, s] = prof[i], [v, t] = prof[i + 1]; F.M.quad(K3(u, a, s), K3(v, a, t), K3(v, b, t), K3(u, b, s), i < 4 ? '#ffffff' : '#e8473f'); }
    for (const [u, z] of [[-.22, .1], [-.22, -.1], [.26, .1], [.26, -.1]]) F.cyl(cx + u, y, cz + z, .025, .3 + u * .25, '#9aa3ab', 6);
    // Lüftung, Tanks und Gewächshaus mit Heilkräutern
    for (let i = 0; i < 4; i++) C.cyl(-.24 + i * .16, h2 + .03, -.2, .035, .16, '#c3ced1', 8); C.box(.1, h2 + .03, .15, .4, .08, .2, '#c3ced1');
    for (let i = 0; i < 3; i++) { F.cyl(-1.2 + i * .27, .012, .35, .1, .4, '#eef3f4', 12, '#dfe7e8'); F.cyl(-1.2 + i * .27, .22, .35, .103, .05, [teal, '#e8473f', '#f2a531'][i], 12); F.cone(-1.2 + i * .27, .412, .35, .1, .05, '#c3ced1', 12); }
    F.box(.85, .012, 1.0, .9, .03, .6, '#a9835c'); for (let i = 0; i < 5; i++) for (let k = 0; k < 3; k++) F.blob(.5 + i * .17, .07, .8 + k * .19, .055, ['#4fae4a', '#7cc35a', '#b58be0', '#f2c14e'][Math.floor(r(30 + i * 3 + k) * 4)], i + k, .9);
    for (const x of [.4, .7, 1, 1.3]) { for (const z of [.7, 1.3]) F.box(x, .02, z, .014, .3, .014, '#ffffff'); F.box(x, .31, 1, .014, .012, .6, '#ffffff'); } F.box(.85, .31, 1, .92, .012, .012, '#e6eef0'); for (const z of [.7, 1.3]) F.box(.85, .31, z, .92, .012, .012, '#ffffff');
    tree(F, -1.1, 1.15, (k) => r(60 + k), 'round'); tree(F, -.6, 1.2, (k) => r(70 + k), 'round'); car(F, .3, .55, '#fbfcfc'); car(F, -.4, .55, teal);
  }

  // Streaming: dunkle Rechnerhalle als Riesenfernseher, auf dem Dach ein Sofa mit Popcorn, daneben Kühlung und Antennen
  function stream(F, r) {
    yard(F, '#b8b4c2'); const dark = '#2b2440', vio = '#7a4fd1', w = 2.3, d = 1.2, h = 1.12, z = -.62;
    F.box(0, 0, z, w, h, d, dark, '#3d3558'); F.box(0, 0, z, w + .01, .05, d + .01, '#1a1628');
    // Bildschirm mit laufendem Programm: Sonnenuntergang aus Streifen, abends leuchtet er
    const zf = z + d / 2; F.box(-.1, .16, zf, 1.86, .88, .04, '#14101f'); const sky = ['#2f2a78', '#5a3aa0', '#a04aa8', '#e0608a', '#f59a5c', '#f7c86a'];
    sky.forEach((c, i) => F.box(-.1, .92 - i * .1, zf + .022, 1.74, .1, .004, c)); glow(1 / 255, () => disc(F, .22, .5, zf + .03, .16, '#fff0b8')); F.box(-.1, .22, zf + .034, 1.74, .22, .004, '#27204f'); for (let i = 0; i < 9; i++) F.box(-.84 + i * .185, .44, zf + .034, .12, .04 + r(i) * .2, .004, '#27204f'); F.box(.05, .27, zf + .04, 1.3, .02, .004, '#6b6390');
    glow(1 / 255, () => { F.box(-.32, .27, zf + .044, .56, .02, .004, '#4fe0c8'); for (let i = 0; i < 9; i++) for (let k = 0; k < 2; k++) if (r(120 + i * 2 + k) < .6) F.box(-.87 + i * .185 + k * .05, .3 + (i % 3) * .05, zf + .038, .025, .03, .004, '#ffe9a8'); });
    if (!K.low()) for (let i = 0; i < 9; i++) glow(.2 + r(20 + i) * .8, () => F.box(1.02, .2 + i * .09, zf + .004, .1, .03, .004, i % 3 ? '#4fe0c8' : vio));
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) F.box(s * (w / 2 + .004), .2, z - .44 + i * .22, .008, .7, .1, '#3d3558');
    // Sofa auf dem Dach
    const y = h, sx = -.25, sz = z + .1, so = '#e0608a', S = (x, y0, z0, a, b, c, col) => F.box(sx + x, y + y0, sz + z0, a, b, c, col, shade(col, 1.1)); for (const x of [-.4, .4]) for (const q of [-.15, .15]) S(x, 0, q, .05, .06, .05, '#6b4a33');
    S(0, .06, 0, 1, .14, .44, shade(so, .85)); S(-.21, .2, .04, .39, .09, .34, so); S(.21, .2, .04, .39, .09, .34, so); S(0, .06, -.2, 1, .46, .13, so); S(-.5, .06, 0, .13, .32, .46, so); S(.5, .06, 0, .13, .32, .46, so); S(-.3, .29, -.08, .2, .18, .07, '#4fe0c8');
    const px = sx + .78; F.cyl(px, y, sz, .1, .24, '#f7f5ef', 10, '#f7f5ef', .14); for (let i = 0; i < 5; i++) F.box(px + Math.cos(i * 1.257) * .115, y + .02, sz + Math.sin(i * 1.257) * .115, .03, .2, .03, '#d9483b'); for (let i = 0; i < 7; i++) F.blob(px + Math.cos(i * .9) * .08, y + .26 + (i % 2) * .04, sz + Math.sin(i * .9) * .08, .05, i % 2 ? '#fff6d8' : '#f7e3a0', i, .9);
    // Kühlgeräte, Notstrom und Antenne
    for (let i = 0; i < 4; i++) { F.box(-1.1 + i * .34, .012, .35, .28, .2, .26, '#d7dbe0'); F.cyl(-1.1 + i * .34, .212, .35, .1, .02, '#5c6670', 10, '#3a3f47'); } F.box(.5, .012, .35, .5, .22, .26, vio); F.box(.7, .23, .35, .05, .12, .05, '#5c6670');
    F.cyl(1.2, 0, .3, .025, 1.3, '#d7dbe0', 6); for (const [k, a] of [[.7, .3], [.95, -.4]]) F.cyl(1.2 + a * .2, k, .36, .1, .03, '#f7f5ef', 10); glow(1 / 255, () => F.blob(1.2, 1.33, .3, .025, '#ff5a4a'));
    const H = at(F, -.75, .85), hh = block(H, .7, .34, 1, '#efeaf7', { door: true }); door(H, 0, .17, vio, .1, .16, vio); H.box(0, hh, 0, .74, .025, .38, vio); sign(H, .1, hh + .02, .16, .34, vio, '#4fe0c8');
    for (let i = 0; i < 4; i++) if (r(80 + i) < .8) car(F, .1 + i * .3, 1.05, pick(P.car, r(90 + i))); tree(F, 1.2, 1.2, (k) => r(95 + k), 'round');
  }
  // Runde Scheibe auf einer Fläche nach vorn
  function disc(F, x, y, z, R, col, N = 18) { for (let i = 0; i < N; i++) { const a = i / N * 6.2832, b = (i + 1) / N * 6.2832; F.M.tri(F.T(x, y, z), F.T(x + Math.cos(a) * R, y + Math.sin(a) * R, z), F.T(x + Math.cos(b) * R, y + Math.sin(b) * R, z), col); } }

  const LOOKS = { reederei, wind, fisch, handel, bank, pharma, stream };
  return { has: (look) => !!LOOKS[look], build: (look, F, r) => LOOKS[look](F, r) };
}
