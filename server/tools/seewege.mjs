// Schiffsrouten berechnen: sucht auf dem Planeten Wege übers offene Meer und schreibt public/js/seewege.js. Aufruf: node tools/seewege.mjs
// Nötig, wenn sich die Geländeformel ändert oder ein Hafen dazukommt. Ob alle Wege im Wasser liegen, prüft test/reise.test.js.
import { writeFileSync } from 'node:fs';
import { terrain, dirOf, dot, latLon, toPlanet, dirAt, norm, REGIONS } from '../public/js/planet-gelaende.js';

const STEP = 1.5, NX = 360 / STEP, NY = 180 / STEP, DEEP = -.03, c = REGIONS[0];
const wet = new Uint8Array(NX * NY), at = (i, j) => dirOf(-90 + (j + .5) * STEP, -180 + (i + .5) * STEP), dirs = [];
for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const d = at(i, j); dirs.push(d); wet[j * NX + i] = terrain(d) < DEEP ? 1 : 0; }
// Abstand zum Land: 0 an Land, 1 direkt davor, 2 im freien Wasser
const near = (n, i, j) => { const out = [], w = Math.min(NX / 2, Math.ceil(n / Math.max(.05, Math.cos((-90 + (j + .5) * STEP) * Math.PI / 180)))); for (let b = -n; b <= n; b++) for (let a = -w; a <= w; a++) if (j + b >= 0 && j + b < NY) out.push((j + b) * NX + (i + a + NX) % NX); return out; };
const free = wet.map((v, k) => (!v ? 0 : near(1, k % NX, Math.floor(k / NX)).every((q) => wet[q]) ? 2 : 1));
const cellOf = (d) => { const { lat, lon } = latLon(d); return Math.min(NY - 1, Math.floor((lat + 90) / STEP)) * NX + Math.floor((lon + 180) / STEP) % NX; };
const arc = (a, b) => Math.acos(Math.min(1, dot(a, b)));
function search(from, to) {
  const s = cellOf(from), t = cellOf(to), cost = new Float64Array(NX * NY).fill(Infinity), prev = new Int32Array(NX * NY).fill(-1), open = new Map([[s, 0]]); cost[s] = 0;
  while (open.size) {
    let k = -1, m = Infinity; for (const [q, v] of open) if (v < m) { m = v; k = q; } open.delete(k); if (k === t) break;
    for (const q of near(1, k % NX, Math.floor(k / NX))) { if (!free[q] && q !== t) continue; const v = cost[k] + arc(dirs[k], dirs[q]) * (free[q] === 2 ? 1 : 12); if (v < cost[q] - 1e-9) { cost[q] = v; prev[q] = k; open.set(q, v + arc(dirs[q], dirs[t])); } }
  }
  if (cost[t] === Infinity) throw new Error(`kein Seeweg von ${deg(from)} nach ${deg(to)} (${free[s]}, ${free[t]})`);
  const out = [to]; for (let k = prev[t]; k !== s && k >= 0; k = prev[k]) out.unshift(dirs[k]); return [from, ...out];
}
const clear = (a, b) => { const n = Math.ceil(arc(a, b) / .012); for (let i = 1; i < n; i++) { const d = norm(a.map((v, k) => v + (b[k] - v) * i / n)); if (free[cellOf(d)] < 2) return false; } return arc(a, b) < .5; };
function straighten(P) { const out = [P[0]]; let i = 0; while (i < P.length - 1) { let j = Math.min(P.length - 1, i + 60); while (j > i + 1 && !clear(P[i], P[j])) j--; out.push(P[j]); i = j; } return out; }

const map = (x, y) => toPlanet(dirAt(x - (c.w - 1) / 2, y - (c.h - 1) / 2)), g = ([lat, lon]) => { const d = dirOf(lat, lon); return dirs.reduce((a, b, k) => (free[k] === 2 && dot(b, d) > dot(a, d) ? b : a), d.map((v) => -v)); }; // nächste Stelle im freien Wasser
// Vor Salzhafen übernimmt port.js: Dort endet jede Hafenroute am Punkt SEE, mit gerader Zufahrt von Süden
const SEE = [66, 171], gate = [map(...SEE), map(66, 184)];
const HAFEN = { suedmeer: [[-3, 12], [-6, -5], [-4, -41], [16, -60], [20, -78], [16, -95], [4, -96], [7, -74], [-5, -39]], westmeer: [[2, 14], [-6, -5], [-4, -41], [14, -66], [10, -100], [-4, -115], [6, -128], [13, -96], [12, -60]] };
const RUND = { ostmeer: [[30, 92], [6, 88], [-8, 118], [2, 136], [24, 120], [46, 114], [60, 106], [60, 90], [45, 90]], nordmeer: [[70, 0], [70, 60], [70, 120], [70, 180], [70, -120], [70, -60]], eismeer: [[-70, 0], [-70, 60], [-70, 120], [-70, 180], [-70, -120], [-70, -60]], fernmeer: [[5, 175], [-10, -175], [30, -165], [45, 178]] };
const deg = (d) => { const { lat, lon } = latLon(d); return [+lat.toFixed(2), +lon.toFixed(2)]; }, leg = (P) => { const out = []; for (let i = 1; i < P.length; i++) out.push(...straighten(search(P[i - 1], P[i])).slice(i > 1 ? 1 : 0)); return out; };
const res = { hafen: {}, rund: {} };
for (const [k, P] of Object.entries(HAFEN)) res.hafen[k] = [gate[0], ...leg([gate[1], ...P.map(g), gate[1]]), gate[0]].map(deg);
for (const [k, P] of Object.entries(RUND)) res.rund[k] = leg([...P, P[0]].map(g)).slice(0, -1).map(deg);
const show = (o) => Object.entries(o).map(([k, P]) => `  ${k}: ${JSON.stringify(P).replace(/,/g, ', ')},`).join('\n');
writeFileSync(new URL('../public/js/seewege.js', import.meta.url), `// Berechnet von tools/seewege.mjs, nicht von Hand ändern. Punkte: [Breite, Länge] in Grad.
// HAFEN: Rundreisen von Salzhafen übers Meer und zurück, RUND: geschlossene Wege weit draußen
export const HAFEN = {\n${show(res.hafen)}\n};\nexport const RUND = {\n${show(res.rund)}\n};\n`);
