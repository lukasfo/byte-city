/*
 * Byte City – die Dörfer mit Kunden zeichnen: eigene Landstraßen vom Stadtrand, Häuser an der Dorfstraße, Felder ringsum und die
 * Glasfaserleitung, die beim Verlegen Stück für Stück am Straßenrand entsteht. Grundriss in dorf-karte.js. Die beiden Dörfer an der
 * Landstraße nach Salzhaven zeichnet port.js, ihre Leitung kommt von hier. Gerechnet wird wie in der Stadt flach in Kartenfeldern.
 */
import { HAUS } from './bauweise.js';
import { VILLAGES, laneDist } from './dorf-karte.js';
import { COUNTRY, inPort } from './port-karte.js';
import { smooth } from './planet-gelaende.js';
import { createRoads } from './dorf-strasse.js';

const HOMES = [['house', 22], ['farmhouse', 18], ['timber', 16], ['lhouse', 10], ['bungalow', 8], ['barn', 8], ['duplex', 5], ['shop', 4]];
export function createHamlets(K) {
  const { hxy, pick, shade, B } = K, { streetLamp, roadSign, ribbon } = createRoads(K), lanes = VILLAGES.filter((v) => v.lane);

  /* ---------- Straße, Häuser, Felder ---------- */
  function fill(S, G) { for (const v of lanes) { lands(S, G, v); hamlet(S, G, v); lane(S, G, v); } }
  // Wiesen und Felder links und rechts der Straße, außen taucht der Rasen ins Gelände ein.
  function lands(S, G, v) {
    const xs = v.road.map((p) => p[0]), ys = v.road.map((p) => p[1]), inside = new Map(), is = (x, y) => inside.has(x + ',' + y), land = (x, y) => is(x, y) || K.inCity(x, y);
    for (let y = Math.floor(Math.min(...ys)) - 9; y <= Math.max(...ys) + 9; y++) for (let x = Math.floor(Math.min(...xs)) - 9; x <= Math.max(...xs) + 9; x++) {
      if (K.inCity(x, y) || inPort(x, y)) continue;
      const d = laneDist(x, y), core = Math.abs(y - v.main) < 5 && (x - v.from) * v.dir > -2 && (x - v.to) * v.dir < 3;
      if (core || d < 6 + Math.sin(x * .7 + y * .3) * 1.5 + Math.sin(y * .9 - x * .4) * 1.3) inside.set(x + ',' + y, d);
    }
    const lo = Math.min(v.from, v.to), hi = Math.max(v.from, v.to);
    for (const [k, d] of inside) {
      const [x, y] = k.split(',').map(Number), r = (q) => hxy(x, y, q); if (Math.abs(y - v.main) <= 2 && x >= lo && x <= hi) continue; // zeichnet hamlet()
      const h = (cx, cy) => ([[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([a, b]) => !land(cx + a, cy + b)) ? -.05 : laneDist(cx - .5, cy - .5) < 1 && (cx < lo || cx > hi + 1) ? -.03 : 0); // am Dorfrand bündig, unter der Straße etwas tiefer
      const edge = [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => !land(x + a, y + b)));
      if (edge || d < 1.6 || r(5) < smooth(4, 8, d) * .7) {
        G.quad([x - .5, h(x, y + 1), y + .5], [x + .5, h(x + 1, y + 1), y + .5], [x + .5, h(x + 1, y), y - .5], [x - .5, h(x, y), y - .5], K.grass(x, y));
        if (d > 1.6 && r(8) < (edge ? .4 : .12)) K.trees(S, x, y, 1, (q) => r(40 + q));
      } else K.lot(G, S, x, y, K.weighted([['meadow', 30], ['grove', 14], ['crop', 16], ['pasture', 9], ['orchard', 7], ['hay', 6], ['allot', 2]], r(9)));
    }
  }
  function hamlet(S, G, v) {
    const lots = new Set(v.lots.map(String)), r0 = (k) => hxy(v.from, v.main, k), spots = v.tiles.slice(3, -2).flatMap(([x, y]) => [[x, -1], [x, 1]].filter(([, s]) => v.lots.every((p) => p[1] !== y + s || Math.abs(p[0] - x) > 1))), [church, up] = pick(spots, r0(1)); // neben keinem Kunden
    const yard = (x, y, s = 1) => {
      const col = shade(K.grass(x, y), 1.02 + hxy(x, y, 7) * .05), a = s / 2, h = .004;
      if (s > 1) G.quad([x - a, h, y + a], [x + a, h, y + a], [x + a, h, y - a], [x - a, h, y - a], col); else K.frame(G, x, y).box(0, -.05, 0, 1, .05, 1, col);
    };
    for (const [x, y] of v.tiles) {
      K.road(K.frame(G, x, y), x, y);
      for (const s of [-1, 1]) {
        const r = (k) => hxy(x, y + s, 300 + k), rot = s < 0 ? 0 : Math.PI, atChurch = s === up && Math.abs(x - church) < 2;
        if (!lots.has([x, y + s] + '')) {
          yard(x, y + s);
          const near = v.lots.some((p) => p[1] === y + s && Math.abs(p[0] - x) === 1), last = x === v.to;
          if (atChurch || last || r(1) < (near ? .5 : .12)) K.trees(S, x, y + s, atChurch ? 1 : 2, (k) => r(20 + k)); // Garten, neben Kunden bleibt es luftig
          else (B[K.weighted(HOMES, r(2))] || B.house)(K.frame(S, x, y + s, rot, HAUS), (k) => r(40 + k));
        }
        // zweite Reihe: Kirche mit Dorfplatz, Höfe und Felder
        const y2 = y + s * 2; if (atChurch) { if (x === church) { yard(x, y2, 2.9); B.church(K.frame(S, x, y2, 0, 1.5), (k) => r(500 + k)); const F = K.frame(G, x + 1, y2); F.cyl(0, 0, 0, .16, .07, '#cfc6b4', 10, '#6cc7ee'); F.cyl(0, .07, 0, .02, .1, '#cfc6b4', 6); } continue; }
        if (r(3) < .3) { yard(x, y2); (B[pick(['farmhouse', 'barn', 'stable', 'barn'], r(4))] || B.barn)(K.frame(S, x, y2, rot, HAUS), (k) => r(600 + k)); }
        else K.lot(G, S, x, y2, K.weighted([['crop', 30], ['orchard', 18], ['pasture', 14], ['allot', 12], ['meadow', 12], ['hay', 8]], r(5)));
      }
    }
  }
  function lane(S, G, v) {
    const at = ribbon(G, v.way, [v.dir, 0]), n = v.way.length, side = (i, s, o) => { const p = at(i, 0, 0), q = at(i, -s, 0), nx = q[0] - p[0], nz = q[2] - p[2]; return [p[0] + nx * o, p[2] + nz * o, nx, nz]; };
    for (const i of [2, n - 3]) streetLamp(S, side(i, 1, .44));
    for (const [i, s] of [[4, 1], [n - 4, -1]]) roadSign(S, side(i, s, .78), .4, .16, .19, [[.09, .28], [.035, .18]]);
    for (let i = 3; i < n - 4; i += 2) for (const s of [1, -1]) {
      const p = at(i, s * (.95 + hxy(i, s + 3, 4) * .15), 0); if (i < 7 || hxy(i, s + v.main, 9) < .4) continue;
      K.tree(K.frame(S, p[0], p[2], 0, 1.3, -.03), 0, 0, (k) => hxy(i, s * 3 + k + v.main, 81), 'round');
    }
  }

  /* ---------- Glasfaser: Leitungskanal am Straßenrand mit Verteilerkästen, wächst mit dem Bau ---------- */
  const lines = new Map(); let home = null, moving = null;
  const PIPE = '#f08a24', SAND = '#b89f78', OFF = .56;
  // Verlauf neben der Straße: Punkte mit Abstand zur Mitte. Die zweite Leitung an der Landstraße liegt auf der anderen Seite
  function route(v) {
    const end = v.line[v.line.length - 1], way = v.lane ? [...v.way, ...v.tiles.filter((t) => (t[0] - end[0]) * v.dir <= 1)] : [[v.gate[0], v.gate[1] + .5], ...COUNTRY.slice(0, COUNTRY.findIndex((p) => p[1] > end[1]) + 1)], s = v.id === 'kruemelbach' ? -1 : 1, out = [];
    way.forEach((p, i) => { const a = way[Math.max(0, i - 1)], b = way[Math.min(way.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; out.push([p[0] - (b[1] - a[1]) / l * OFF * s, p[1] + (b[0] - a[0]) / l * OFF * s]); });
    return out;
  }
  function build(v, st) {
    const M = new K.Mesher(false), P = route(v), marks = [], F0 = K.frame(M, 0, 0);
    const strip = (a, b, w, y0, y1, col) => { // flacher Kasten von a nach b
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * w / 2, nz = (b[0] - a[0]) / l * w / 2, p = (q, s, y) => [q[0] + nx * s, y, q[1] + nz * s];
      M.quad(p(a, -1, y1), p(a, 1, y1), p(b, 1, y1), p(b, -1, y1), col); for (const s of [-1, 1]) { const q = [p(a, s, y0), p(b, s, y0), p(b, s, y1), p(a, s, y1)]; if (s > 0) M.quad(...q, shade(col, .82)); else M.quad(q[1], q[0], q[3], q[2], shade(col, .82)); }
    };
    let run = 0, box = 2;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i]; strip(a, b, .15, -.06, .012, SAND); strip(a, b, .05, .012, .04, PIPE);
      run += Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (run >= box) { box += 5; F0.box(b[0], -.03, b[1], .13, .22, .13, '#c3c9cf', '#e4e8ec'); F0.box(b[0], .19, b[1], .14, .025, .14, st.color || '#8a929b'); }
      marks.push([run, M.n, b, [b[0] - a[0], b[1] - a[1]]]);
    }
    // Hausanschlüsse zu den Grundstücken, liegen erst am Schluss
    for (const [x, y] of v.lots) {
      let k = 0; P.forEach((p, i) => { if (Math.hypot(p[0] - x, p[1] - y) < Math.hypot(P[k][0] - x, P[k][1] - y)) k = i; });
      const p = v.lane ? [x, P[k][1]] : P[k], l = Math.hypot(x - p[0], y - p[1]), e = [p[0] + (x - p[0]) * (l - .47) / l, p[1] + (y - p[1]) * (l - .47) / l]; if (l < .55) continue;
      const on = (d) => [p[0] + (x - p[0]) * d / l, p[1] + (y - p[1]) * d / l], over = l > 1.1; // liegt gegenüber: unter der Straße durch, im Asphalt bleibt ein Flicken
      if (over) strip(on(OFF - .355), on(OFF + .355), .11, .005, .0125, '#403c37');
      if (!over || l - .47 > OFF * 2) strip(over ? on(OFF * 2) : p, e, .045, -.02, .034, PIPE);
    }
    const mesh = K.mesh(M); mesh.receiveShadow = true; mesh.frustumCulled = false; return { mesh, marks, len: run, all: M.n, shown: -1, sig: '' };
  }
  function digger() { // Minibagger mit Absperrung
    const M = new K.Mesher(false), F = K.frame(M, 0, 0, 0, 1);
    for (const x of [-.1, .1]) F.box(x, 0, -.32, .06, .07, .34, '#3a3f47'); F.box(0, .07, -.32, .22, .09, .24, '#f2b632'); F.box(-.03, .16, -.35, .13, .13, .14, '#f2b632', '#fff'); F.box(-.03, .18, -.275, .1, .08, .01, '#9fd0e0');
    F.box(.07, .14, -.12, .04, .16, .05, '#e0a21f'); F.box(.07, .27, -.02, .04, .04, .22, '#e0a21f'); F.box(.07, .08, .08, .035, .2, .04, '#e0a21f'); F.box(.07, .02, .08, .1, .07, .08, '#5c6066');
    F.box(0, -.02, .16, .2, .06, .16, '#8b6a3e'); F.cyl(-.24, 0, -.1, .1, .1, PIPE, 10, '#3a3f47');
    for (const z of [.34, -.62]) { F.box(0, .1, z, .34, .06, .015, '#ffffff'); for (const x of [-.12, 0, .12]) F.box(x, .1, z + .002, .05, .06, .016, '#d9382c'); for (const x of [-.14, .14]) F.box(x, 0, z, .02, .1, .02, '#5c6066'); }
    return K.mesh(M);
  }
  const drop = (L) => { for (const m of [L.mesh, L.dig]) if (m) K.dispose(m); };
  return {
    fill,
    // Stand der Leitungen aus der Ansicht, still = ruhende Ebene, live = bewegte Ebene
    sync(list, still, live) {
      home = still; moving = live;
      for (const st of list || []) {
        const v = VILLAGES.find((q) => q.id === st.id), old = lines.get(st.id), sig = [st.state, st.color, st.start, st.end].join(); if (!v || old?.sig === sig) continue;
        if (old) { drop(old); lines.delete(st.id); } if (st.state === 'open') continue;
        const L = Object.assign(build(v, st), { st, sig }); L.mesh.geometry.setDrawRange(0, 0); home.add(L.mesh); lines.set(st.id, L);
        if (st.state === 'build') moving.add(L.dig = digger());
      }
    },
    // t: Spielzeit. Gibt true zurück, wenn das ruhende Bild neu gezeichnet werden muss
    step(t, now) {
      let dirty = false;
      for (const L of lines.values()) {
        const k = L.st.state === 'done' ? 1 : Math.max(0, Math.min(1, (t - L.st.start) / (L.st.end - L.st.start))), d = k * L.len; let i = L.marks.findIndex((m) => m[0] >= d); if (i < 0) i = L.marks.length - 1;
        const n = L.st.state === 'done' ? L.all : L.marks[i][1];
        if (n !== L.shown) { L.shown = n; L.mesh.geometry.setDrawRange(0, n); dirty = true; }
        if (L.dig) { const [run, , p, dir] = L.marks[i], b = Math.max(0, Math.min(1, 1 - (run - d) / Math.hypot(...dir))); L.dig.position.set(p[0] - dir[0] * (1 - b), .01, p[1] - dir[1] * (1 - b)); L.dig.rotation.y = Math.atan2(dir[0], dir[1]) + Math.sin(now / 900) * .06; }
      }
      return dirty;
    },
  };
}
