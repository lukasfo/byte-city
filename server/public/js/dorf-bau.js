/*
 * Byte City – die Dörfer mit Kunden zeichnen: eigene Landstraßen vom Stadtrand, Häuser an der Dorfstraße, Felder ringsum und die
 * Baustelle, die beim Verlegen der Glasfaser am Straßenrand entlangwandert. Grundriss in dorf-karte.js. Die beiden Dörfer an der
 * Landstraße nach Salzhafen zeichnet port.js, die Straßen im Umland umland.js, ihre Baustellen und Verteilerkästen kommen von hier. Gerechnet wird wie in der Stadt flach in Kartenfeldern.
 */
import { HAUS } from './bauweise.js';
import { VILLAGES, ROW, laneDist } from './dorf-karte.js';
import { COUNTRY, inPort } from './port-karte.js';
import { umlandDist } from './umland-karte.js';
import { smooth } from './planet-gelaende.js';
import { createRoads } from './dorf-strasse.js';

const HOMES = [['house', 22], ['farmhouse', 18], ['timber', 16], ['lhouse', 10], ['bungalow', 8], ['barn', 8], ['duplex', 5], ['shop', 4]];
export function createHamlets(K) {
  const { hxy, pick, shade, B } = K, { streetLamp, roadSign, ribbon } = createRoads(K), lanes = VILLAGES.filter((v) => v.lane);

  /* ---------- Straße, Häuser, Felder ---------- */
  function fill(S, G) { for (const v of lanes) { lands(S, G, v); hamlet(S, G, v); lane(S, G, v); } for (const v of VILLAGES) if (v.far) hamlet(S, G, v); }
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
      const h = (cx, cy) => ([[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([a, b]) => !land(cx + a, cy + b)) ? -.05 : Math.min(laneDist(cx - .5, cy - .5), umlandDist(cx - .5, cy - .5, 2)) < .88 && (cx < lo || cx > hi + 1) ? -.03 : 0); // am Dorfrand bündig, unter der Straße etwas tiefer
      const edge = [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => !land(x + a, y + b)));
      const road = umlandDist(x, y, 2) < 1.5;
      if (edge || road || d < 1.6 || r(5) < smooth(4, 8, d) * .7) {
        G.quad([x - .5, h(x, y + 1), y + .5], [x + .5, h(x + 1, y + 1), y + .5], [x + .5, h(x + 1, y), y - .5], [x - .5, h(x, y), y - .5], K.grass(x, y));
        if (d > 1.6 && !road && r(8) < (edge ? .4 : .12)) K.trees(S, x, y, 1, (q) => r(40 + q));
      } else K.lot(G, S, x, y, K.weighted([['meadow', 30], ['grove', 14], ['crop', 16], ['pasture', 9], ['orchard', 7], ['hay', 6], ['allot', 2]], r(9)));
    }
  }
  function hamlet(S, G, v) {
    const row = (s, k = 1) => (v.far ? Math.round((v.main + s * (k - 1 + ROW)) * 10) / 10 : v.main + s * k); // im Umland liegt die Dorfmitte nicht auf ganzen Feldern
    const lots = new Set(v.lots.map(String)), pads = new Set(v.pads.map(([x, y]) => [x, y] + '')), r0 = (k) => hxy(v.from, v.main, k), spots = v.tiles.slice(3, -2).flatMap(([x]) => [[x, -1], [x, 1]].filter(([, s]) => v.lots.every((p) => p[1] !== row(s) || Math.abs(p[0] - x) > 1))), [church, up] = pick(spots, r0(1)); // neben keinem Kunden
    const yard = (x, y, s = 1) => {
      const col = shade(K.grass(x, y), 1.02 + hxy(x, y, 7) * .05), a = s / 2, h = .004;
      if (s > 1) G.quad([x - a, h, y + a], [x + a, h, y + a], [x + a, h, y - a], [x - a, h, y - a], col); else K.frame(G, x, y).box(0, -.05, 0, 1, .05, 1, col);
    };
    for (const [x, y] of v.tiles) {
      if (!v.far) K.road(K.frame(G, x, y), x, y);
      else if (Math.abs(x - v.x) % 3 === 0 && Math.abs(x - v.x) < 4) { const s = x === v.x ? -1 : 1; streetLamp(S, [x + .5, y + s * .56, 0, s]); }
      for (const s of [-1, 1]) {
        const y1 = row(s), r = (k) => hxy(x, y1, 300 + k), rot = s < 0 ? 0 : Math.PI, atChurch = s === up && Math.abs(x - church) < 2;
        if (!lots.has([x, y1] + '') && !(v.far && umlandDist(x, y1, 2) < .95)) { // am Ortsrand biegt die Straße manchmal schon ab
          yard(x, y1); if (pads.has([x, y1] + '')) continue; // Bauplatz für einen Stützpunkt
          const near = v.lots.some((p) => p[1] === y1 && Math.abs(p[0] - x) === 1), last = x === v.to;
          if (atChurch || last || r(1) < (near ? .5 : .12)) K.trees(S, x, y1, atChurch ? 1 : 2, (k) => r(20 + k)); // Garten, neben Kunden bleibt es luftig
          else (B[K.weighted(HOMES, r(2))] || B.house)(K.frame(S, x, y1, rot, HAUS), (k) => r(40 + k));
        }
        // zweite Reihe: Kirche mit Dorfplatz, Höfe und Felder
        const y2 = row(s, 2); if (atChurch) { if (x === church) { yard(x, y2, 2.9); B.church(K.frame(S, x, y2, 0, 1.5), (k) => r(500 + k)); const F = K.frame(G, x + 1, y2); F.cyl(0, 0, 0, .16, .07, '#cfc6b4', 10, '#6cc7ee'); F.cyl(0, .07, 0, .02, .1, '#cfc6b4', 6); } continue; }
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
      const p = at(i, s * (.95 + hxy(i, s + 3, 4) * .15), 0); if (i < 7 || hxy(i, s + v.main, 9) < .4 || umlandDist(p[0], p[2], 2) < .9) continue;
      K.tree(K.frame(S, p[0], p[2], 0, 1.3, -.03), 0, 0, (k) => hxy(i, s * 3 + k + v.main, 81), 'round');
    }
  }

  /* ---------- Glasfaser: Baustelle am Straßenrand, die mit dem Bau weiterwandert ---------- */
  // Vorn gräbt der Bagger, dahinter liegt das Leerrohr im offenen Graben, dann ist er zugeschüttet, und zuletzt wächst Gras darüber.
  // Ist das Dorf angeschlossen, bleibt nur der Verteilerkasten am Ortseingang. Die Leitung liegt dann unter der Erde.
  const lines = new Map(); let home = null, moving = null, fresh = false;
  const PIPE = '#f08a24', SOIL = '#8f6b45', DARK = '#4d3826', OFF = .6, STEP = .25, OPEN = 2.5, FILLED = 4, GREEN = 4;
  // Verlauf neben der Straße in gleichen Schritten: Punkt, Richtung quer dazu und Seite. Die zweite Leitung an der Landstraße liegt gegenüber
  function route(v) {
    const end = v.line[v.line.length - 1], way = v.far ? v.line : v.lane ? [...v.way, ...v.tiles.filter((t) => (t[0] - end[0]) * v.dir <= 1)] : [[v.gate[0], v.gate[1] + .5], ...COUNTRY.slice(0, COUNTRY.findIndex((p) => p[1] > end[1]) + 1)], s = v.id === 'kruemelbach' ? -1 : 1, P = [way[0]];
    let left = STEP;
    for (let i = 1; i < way.length; i++) { const a = way[i - 1], b = way[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let d = left; for (; d <= l; d += STEP) P.push([a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l]); left = d - l; }
    return P.map((p, i) => { const a = P[Math.max(0, i - 2)], b = P[Math.min(P.length - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; return { p: [p[0] + n[0] * OFF * s, p[1] + n[1] * OFF * s], n, s, dir: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }; });
  }
  // Drei Netze über den ganzen Weg: offener Graben, frische Erde, erstes Gras. Gezeigt wird davon nur das Stück an der Baustelle.
  function build(v) {
    const R = route(v), rough = (i, k) => hxy(i, k, 57), at = (i, o, y) => { const q = R[i]; return [q.p[0] + q.n[0] * o * q.s, y, q.p[1] + q.n[1] * o * q.s]; };
    const layer = (draw) => {
      const M = new K.Mesher(false), marks = [0], F0 = K.frame(M, 0, 0);
      const band = (i, o, y0, u, y1, col) => (R[i].s > 0 ? M.quad(at(i, o, y0), at(i, u, y1), at(i + 1, u, y1), at(i + 1, o, y0), col) : M.quad(at(i, u, y1), at(i, o, y0), at(i + 1, o, y0), at(i + 1, u, y1), col));
      for (let i = 0; i < R.length - 1; i++) { draw(i, band, M, F0); marks.push(M.n); }
      const mesh = K.mesh(M); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.geometry.setDrawRange(0, 0); return { mesh, marks };
    };
    const near = (i) => v.lots.some((l) => Math.hypot(l[0] - R[i].p[0], l[1] - R[i].p[1]) < 1.6) || (v.lane && (R[i].p[0] - v.from) * v.dir > -.8), high = (i) => .025 + rough(i, 1) ** 1.5 * .11, wide = (i) => .22 + rough(i, 9) * .08;
    const open = layer((i, band, M) => {
      band(i, -.07, .007, .07, .007, DARK); band(i, -.075, .012, -.055, .007, shade(DARK, 1.35)); band(i, .055, .007, .075, .012, shade(DARK, 1.35));
      band(i, -.02, .009, 0, .024, shade(PIPE, .9)); band(i, 0, .024, .02, .009, PIPE);
      if (near(i)) return; // im Dorf ist kein Platz für den Aushub
      // Erdhaufen an Erdhaufen: zwischen zwei Schritten eine Kuppe, an den Schritten flach
      const top = at(i, .17, 0).map((c, k) => (c + at(i + 1, .17, 0)[k]) / 2), foot = [at(i, .1, .003), at(i, .17, .02), at(i, wide(i), .003), at(i + 1, wide(i + 1), .003), at(i + 1, .17, .02), at(i + 1, .1, .003)]; top[1] = high(i);
      foot.forEach((a, k) => { const b = foot[(k + 1) % 6], col = shade(SOIL, .94 + rough(i, 20 + k) * .14); if (R[i].s > 0) M.tri(a, b, top, col); else M.tri(b, a, top, col); });
    });
    const soil = layer((i, band) => { band(i, -.08, .004, 0, .02, SOIL); band(i, 0, .02, .08 + rough(i, 2) * .03, .004, shade(SOIL, 1.08)); });
    // Büschel, dazwischen noch etwas Erde
    const green = layer((i, band, M, F0) => { if (rough(i, 3) < .7) band(i, -.05 - rough(i, 4) * .03, .006, .05 + rough(i, 5) * .03, .006, '#8c8a45'); for (let k = 0; k < 2; k++) { const p = at(i, (rough(i, 6 + k) - .5) * .13, 0); F0.box(p[0], 0, p[2], .03, .02 + rough(i, 8 + k) * .025, .03, '#79a83a'); } });
    return { R, parts: [open, soil, green], len: (R.length - 1) * STEP, shown: -1 };
  }
  function site(color) { // Minibagger, der Oberwagen schwenkt zwischen Graben und Aushub. +z zeigt zum Graben
    const M = new K.Mesher(false), F = K.frame(M, 0, 0), U = new K.Mesher(false), T = K.frame(U, 0, 0);
    for (const x of [-.09, .09]) { F.box(x, 0, 0, .055, .06, .32, '#3a3f47'); F.box(x, .06, 0, .04, .012, .26, '#5c6066'); } F.box(0, .03, 0, .13, .04, .16, '#5c6066'); F.box(0, .015, .2, .22, .05, .02, '#e0a21f');
    // Rolle mit Leerrohr in Firmenfarbe, davor und seitlich die Absperrung
    F.box(0, 0, -.42, .17, .02, .17, '#5c6066'); F.cyl(0, .02, -.42, .11, .018, color, 12); F.cyl(0, .038, -.42, .08, .085, PIPE, 12); F.cyl(0, .123, -.42, .11, .018, color, 12, color); F.cyl(0, .141, -.42, .03, .006, '#3a3f47', 8);
    F.box(0, .1, -.66, .3, .055, .015, '#ffffff'); for (const x of [-.1, 0, .1]) F.box(x, .1, -.66, .045, .055, .017, '#d9382c'); for (const x of [-.13, .13]) F.box(x, 0, -.66, .018, .15, .018, '#5c6066');
    for (const [x, z] of [[.17, -.5], [.17, -.2]]) { F.box(x, 0, z, .055, .01, .055, '#3a3f47'); F.box(x, .01, z, .034, .035, .034, '#f0672c'); F.box(x, .045, z, .024, .018, .024, '#ffffff'); F.box(x, .063, z, .016, .022, .016, '#f0672c'); }
    T.box(0, .075, -.03, .2, .075, .22, '#f2b632'); T.box(0, .08, -.15, .18, .09, .05, '#3a3f47'); T.box(-.045, .15, 0, .1, .13, .13, '#f2b632'); T.box(-.045, .175, .067, .08, .08, .006, '#9fd0e0'); T.box(-.097, .175, 0, .006, .08, .1, '#9fd0e0'); T.box(-.045, .28, 0, .115, .014, .15, '#3a3f47');
    T.box(.05, .13, .1, .035, .13, .045, '#e0a21f'); T.box(.05, .24, .19, .035, .035, .2, '#e0a21f'); T.box(.05, .07, .28, .03, .19, .035, '#e0a21f'); T.box(.05, .01, .28, .1, .07, .075, '#5c6066');
    const g = K.mesh(M), top = K.mesh(U); g.add(top); return { g, top };
  }
  // Verteilerkasten am Ortseingang, Dach und Streifen in der Farbe der Firma, die das Dorf angeschlossen hat
  function cabinet(v, color, slot = 0) { // slot: weitere Netze stehen ein Stück weiter an der Straße
    const M = new K.Mesher(false), R = route(v), x0 = v.lane ? v.from - v.dir * 1.5 : 0;
    let k = 0; if (v.lane) while (k < R.length - 1 && (R[k].p[0] - x0) * v.dir < 0) k++; else { while (k < R.length - 1 && !v.lots.some((l) => Math.hypot(l[0] - R[k].p[0], l[1] - R[k].p[1]) < 1.8)) k++; }
    const [x, z] = R[Math.min(R.length - 1, k + Math.round(slot * .42 / STEP))].p, F = K.frame(M, x, z, 0, HAUS);
    F.box(0, -.03, 0, .24, .05, .17, '#b9b4a8'); F.box(0, .02, 0, .2, .2, .12, '#d5dade', '#e4e8ec'); F.box(0, .22, 0, .22, .025, .14, color); F.box(0, .155, 0, .203, .03, .123, color);
    for (const s of [-1, 1]) { F.box(0, .03, s * .061, .005, .12, .003, '#8a929b'); for (const q of [-.05, .05]) F.box(q, .05, s * .061, .06, .006, .003, '#8a929b'); F.box(.018, .1, s * .062, .008, .025, .004, '#4a4f58'); }
    const mesh = K.mesh(M); mesh.receiveShadow = true; return mesh;
  }
  const drop = (L) => { for (const m of [L.box, L.dig?.top, L.dig?.g, ...(L.parts || []).map((p) => p.mesh)]) if (m) K.dispose(m); };
  return {
    fill,
    // Stand der Leitungen aus der Ansicht, still = ruhende Ebene, live = bewegte Ebene
    sync(list, still, live) {
      home = still; moving = live;
      for (const [id, L] of lines) if (!(list || []).some((st) => st.id === id)) { drop(L); lines.delete(id); fresh = true; }
      for (const st of list || []) {
        const v = VILLAGES.find((q) => q.id === st.v), old = lines.get(st.id), sig = [st.state, st.color, st.start, st.end, st.slot].join(); if (!v || old?.sig === sig) continue;
        if (old) { drop(old); lines.delete(st.id); } if (st.state === 'open') continue;
        const color = st.color || '#8a929b', L = { st, sig }; lines.set(st.id, L); fresh = true;
        if (st.state === 'done') { home.add(L.box = cabinet(v, color, st.slot)); continue; }
        Object.assign(L, build(v)); for (const p of L.parts) home.add(p.mesh); moving.add((L.dig = site(color)).g);
      }
    },
    // t: Spielzeit. Gibt true zurück, wenn das ruhende Bild neu gezeichnet werden muss
    step(t, now) {
      let dirty = fresh; fresh = false;
      for (const L of lines.values()) {
        if (!L.dig) continue;
        const d = Math.max(0, Math.min(1, (t - L.st.start) / (L.st.end - L.st.start))) * L.len, n = Math.min(L.R.length - 1, Math.round(d / STEP));
        if (n !== L.shown) {
          L.shown = n; dirty = true; let to = n;
          [OPEN, FILLED, GREEN].forEach((l, k) => { const from = Math.max(0, to - Math.round(l / STEP)), { mesh, marks } = L.parts[k]; mesh.geometry.setDrawRange(marks[from], marks[to] - marks[from]); to = from; });
        }
        const i = Math.min(L.R.length - 2, Math.floor(d / STEP)), q = L.R[i], e = L.R[i + 1], f = Math.min(1, d / STEP - i), swing = Math.sin(now / 1400);
        L.dig.g.position.set(q.p[0] + (e.p[0] - q.p[0]) * f + q.dir[0] * .3, .008, q.p[1] + (e.p[1] - q.p[1]) * f + q.dir[1] * .3); L.dig.g.rotation.y = Math.atan2(-q.dir[0], -q.dir[1]);
        L.dig.top.rotation.y = q.s * smooth(-.6, .6, swing) * 1.1;
      }
      return dirty;
    },
  };
}
