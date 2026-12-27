/*
 * Byte City – zeichnet die Landstraßen im Umland (Verlauf in umland-karte.js) samt Bäumen, Schildern, Laternen und Verkehr. Die Straßen
 * liegen auf dem Gelände des Planeten, darum holt sich jeder Punkt die Bodenhöhe. Gerechnet wird flach in Kartenfeldern, gebogen erst im
 * Shader. Werkzeug (Netze, Farben, Fahrzeuge) kommt als K aus map3d.js.
 */
import * as THREE from 'three';
import { dirAt, toPlanet } from './planet-gelaende.js';
import { ROADS, PLACES, HALF, umlandDist } from './umland-karte.js';
import { laneDist } from './dorf-karte.js';
import { countryDist } from './port-karte.js';
import { createRoads } from './dorf-strasse.js';
import { lightPoints } from './planet-licht.js';

const WIDE = .32, EDGE = .42, ROADBED = .038, GRAVEL = '#b9ad98';
// Wer unterwegs ist: Straße, Fahrzeug, Farbe, Tempo in Feldern je Sekunde
const TRAFFIC = [['nordring', 'kombi', '#2f6fd6', 1.3], ['nordring', 'tractor', '#3aa365', .7], ['nordring', 'truck', '#f4f4f4', 1], ['nordring', 'compact', '#e8473f', 1.3], ['ostweg', 'van', '#f4f4f4', 1.2], ['ostweg', 'bus', '#f2c14e', 1], ['suedweg', 'sedan', '#8e9aa6', 1.3], ['hafenblick', 'pickup', '#e8473f', 1.2], ['apfelweg', 'tractor', '#e8473f', .7], ['waldweg', 'compact', '#3aa365', 1.2]];
export function createUmland(K) {
  const { P, hxy, shade } = K;
  let still = null, live = null, points = null, cars = [];
  // Netz, das alles um y anhebt: Schilder und Bäume rechnen sonst ab Höhe null
  const lifted = (M, y) => { const t = (p) => [p[0], p[1] + y, p[2]]; return { tri: (a, b, c, col) => M.tri(t(a), t(b), t(c), col), quad: (a, b, c, d, col) => M.quad(t(a), t(b), t(c), t(d), col) }; };
  const quer = (W, i) => { const a = W[Math.max(0, i - 1)], b = W[Math.min(W.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }; // zeigt nach rechts, in Fahrtrichtung gesehen
  function surface(G, { way, from, to }, H) {
    const N = way.length, at = (i, o, h) => { const n = quer(way, i); return [way[i][0] + n[0] * o, H[i] + h, way[i][1] + n[1] * o]; };
    // Streifen von links nach rechts, jede Kante mit eigener Höhe
    const strip = (i, l, hl, r, hr, col) => G.quad(at(i, l, hl), at(i, r, hr), at(i + 1, r, hr), at(i + 1, l, hl), col);
    let run = 0;
    for (let i = 0; i < N - 1; i++) {
      strip(i, -WIDE, ROADBED, WIDE, ROADBED, P.road);
      strip(i, -EDGE, ROADBED - .006, -WIDE, ROADBED - .006, GRAVEL); strip(i, WIDE, ROADBED - .006, EDGE, ROADBED - .006, GRAVEL); // tiefer als die Fahrbahn, so bleibt jede Einmündung frei
      strip(i, -EDGE - .06, -.04, -EDGE, ROADBED - .006, shade(GRAVEL, .92)); strip(i, EDGE, ROADBED - .006, EDGE + .06, -.04, shade(GRAVEL, .92));
      const [a, b] = [way[i], way[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = quer(way, i), dot = (k, s) => [a[0] + (b[0] - a[0]) * k + n[0] * s, H[i] + (H[i + 1] - H[i]) * k + ROADBED + .003, a[1] + (b[1] - a[1]) * k + n[1] * s];
      for (let k = Math.ceil((run - .22) / .5) * .5; k < run + l; k += .5) {
        const u = Math.max(0, (k - run) / l), v = Math.min(1, (k + .22 - run) / l); if (v - u < .03 || (from && i < 1) || (to && i > N - 3)) continue;
        G.quad(dot(u, -.0175), dot(u, .0175), dot(v, .0175), dot(v, -.0175), P.line);
      }
      run += l;
    }
    for (const [i, s, open] of [[0, 1, !from], [N - 1, -1, !to]]) if (open) { // Straßenende im Dorf: läuft flach aus
      const n = quer(way, i), q = (o, k, h) => [way[i][0] + n[0] * o - n[1] * k * s, H[i] + h, way[i][1] + n[1] * o + n[0] * k * s], [a, b] = s > 0 ? [-EDGE, EDGE] : [EDGE, -EDGE];
      G.quad(q(a, -.25, -.03), q(b, -.25, -.03), q(b, 0, ROADBED - .006), q(a, 0, ROADBED - .006), GRAVEL);
    }
  }
  function roadside(S, R, H, tools) {
    const { way, stops } = R, beside = (i, o) => { const n = quer(way, i), s = Math.sign(o); return [way[i][0] + n[0] * o, way[i][1] + n[1] * o, n[0] * s, n[1] * s]; };
    // Ortseingang: gelbes Schild und Laterne auf der rechten Seite, von beiden Richtungen
    for (const name of stops) for (const s of [-1, 1]) {
      const x = PLACES[name][0] + s * (HALF + 1), y = PLACES[name][1], i = way.reduce((m, p, j) => (Math.hypot(p[0] - x, p[1] - y) < Math.hypot(way[m][0] - x, way[m][1] - y) ? j : m), 0);
      if (Math.hypot(way[i][0] - x, way[i][1] - y) > .8) continue; // dahinter geht es nicht weiter
      const M = lifted(S, H[i]); tools.roadSign(M, beside(i, .62 * s), .4, .16, .19, [[.09, .28], [.035, .18]]); tools.streetLamp(M, beside(i, -.56 * s));
    }
    for (let i = 3; i < way.length - 3; i += 2) for (const s of [1, -1]) {
      const r = (k) => hxy(Math.round(way[i][0] * 3), Math.round(way[i][1] * 3) + s, k), [x, z] = beside(i, s * (.95 + r(1) * .5)); if (r(2) < .55) continue;
      if (umlandDist(x, z, 2) < .85 || laneDist(x, z, 3) < 2 || countryDist(x, z) < 2 || stops.some((n) => Math.hypot(PLACES[n][0] - x, PLACES[n][1] - z) < 7)) continue;
      K.tree(K.frame(lifted(S, H[i]), x, z, 0, 1.3, -.03), 0, 0, (k) => r(20 + k), r(3) < .25 ? 'bush' : 'round');
    }
  }
  return {
    // quiet: ruhende Ebene, moving: bewegte Ebene, mid: Kartenmitte, height: Bodenhöhe an einer Richtung
    build(quiet, moving, mid, height) {
      this.drop(); const S = new K.Mesher(false), G = new K.Mesher(false), lamps = [], tools = createRoads({ ...K, lamp: (p) => lamps.push(p) }), ground = ([x, y]) => { const w = dirAt(x - mid.x, y - mid.y); return height(toPlanet(w), w); };
      still = new THREE.Group(); live = new THREE.Group(); const lights = [], routes = new Map();
      for (const R of ROADS) {
        const H = R.way.map(ground); surface(G, R, H); roadside(S, R, H, tools); routes.set(R.id, { ...R, H });
        for (const p of lamps.splice(0)) lights.push(p[0], p[1] + ground([p[0], p[2]]), p[2], 0);
      }
      for (const M of [G, S]) { const m = K.mesh(M); m.receiveShadow = true; m.castShadow = M === S; still.add(m); }
      cars = TRAFFIC.map(([id, kind, col, v], i) => { const mesh = K.vehicle(col, kind); live.add(mesh); return { mesh, R: routes.get(id), v, t0: i * 37 }; });
      quiet.add(still); moving.add(live, points = lightPoints(lights)); this.step(0, 9, true);
    },
    // px: Bildpunkte je Feld
    show(px) { if (still) still.visible = px > .4; },
    // Hin und zurück, jeder auf seiner Seite. Am Ende der Fahrt verschwindet das Auto kurz auf einem Hof
    step(t, px, moving) {
      if (!live) return; live.visible = px > 2; if (!live.visible || !moving) return;
      for (const c of cars) {
        const { way, H, len } = c.R, turn = len + 12, k = (t * c.v + c.t0) % (2 * turn), back = k >= turn, d = k % turn; c.mesh.visible = d < len; if (d >= len) continue;
        const e = (back ? len - d : d) / len * (way.length - 1), i = Math.min(way.length - 2, Math.floor(e)), f = e - i, a = quer(way, i), b = quer(way, i + 1), nx = a[0] + (b[0] - a[0]) * f, nz = a[1] + (b[1] - a[1]) * f, s = back ? -1 : 1, grow = Math.min(1, d, len - d), o = .16 * s;
        c.mesh.position.set(way[i][0] + (way[i + 1][0] - way[i][0]) * f + nx * o, H[i] + (H[i + 1] - H[i]) * f + ROADBED, way[i][1] + (way[i + 1][1] - way[i][1]) * f + nz * o);
        c.mesh.rotation.y = Math.atan2(nz * s, -nx * s); c.mesh.scale.setScalar(Math.max(.01, grow));
      }
    },
    drop() { for (const o of [still, live, points]) K.dispose(o); still = live = points = null; cars = []; },
  };
}
