/*
 * Byte City – Reisewege rund um den Planeten, reine Mathematik ohne three.js (test/reise.test.js). Gezeichnet wird in planet-reise.js.
 * Ein neuer Flughafen: in AIRPORTS eintragen und in FLIGHTS anfliegen. Ein neuer Hafen: in tools/seewege.mjs als Ziel eintragen und
 * das Werkzeug laufen lassen, es sucht den Weg übers Wasser.
 */
import { BALL, REGIONS, axes, clamp, dirAt, dirOf, dot, latLon, norm, toPlanet, toWorld } from './planet-gelaende.js';
import { unsway } from './schwung.js';
import { HAFEN, RUND } from './seewege.js';

const c = REGIONS[0], ll = ([lat, lon]) => dirOf(lat, lon);
export const ofMap = (x, y) => toPlanet(dirAt(x - (c.w - 1) / 2, y - (c.h - 1) / 2)); // Kartenfeld -> Richtung
const arc = (a, b) => Math.acos(clamp(dot(a, b), -1, 1));
// Weicher Weg über die Kugel durch alle Punkte. Rückgabe: Länge in Feldern und at(s) -> { d: Ort, t: Fahrtrichtung }
export function track(P, closed = false) {
  const Q = closed ? [...P, P[0]] : P, STEP = .035; let pts = [Q[0]];
  for (let i = 1; i < Q.length; i++) { const n = Math.max(1, Math.round(arc(Q[i - 1], Q[i]) / STEP)); for (let k = 1; k <= n; k++) { const w = arc(Q[i - 1], Q[i]) || 1e-9, u = k / n, a = Math.sin((1 - u) * w) / Math.sin(w), b = Math.sin(u * w) / Math.sin(w); pts.push(norm(Q[i - 1].map((v, m) => v * a + Q[i][m] * b))); } }
  if (closed) pts.pop(); const N = pts.length, get = (i) => pts[closed ? (i + N) % N : clamp(i, 0, N - 1)];
  for (let r = 0; r < 9; r++) pts = pts.map((p, i) => (!closed && (i < 2 || i > N - 3) ? p : norm(p.map((v, m) => v * .5 + (get(i - 1)[m] + get(i + 1)[m]) * .25)))); // Ecken runden
  const M = closed ? N : N - 1, len = [0]; for (let i = 0; i < M; i++) len.push(len[i] + arc(get(i), get(i + 1)) * BALL);
  const total = len[M];
  const pos = (s) => {
    s = closed ? ((s % total) + total) % total : clamp(s, 0, total); let lo = 0, hi = M; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (len[m] <= s) lo = m; else hi = m; }
    const u = (s - len[lo]) / (len[lo + 1] - len[lo] || 1), B = get(lo), C = get(lo + 1), A = !closed && lo === 0 ? B.map((b, m) => 2 * b - C[m]) : get(lo - 1), D = !closed && lo === M - 1 ? C.map((v, m) => 2 * v - B[m]) : get(lo + 2);
    return norm(B.map((b, m) => b + .5 * u * (C[m] - A[m] + u * (2 * A[m] - 5 * b + 4 * C[m] - D[m] + u * (3 * (b - C[m]) + D[m] - A[m])))));
  };
  return { len: total, at(s) { const d = pos(s), e = closed ? .5 : Math.min(.5, total / 4), a = pos(s - e), b = pos(s + e); return { d, t: norm(b.map((v, m) => v - a[m])) }; } };
}
// Kreis um einen Ort, r in Feldern
export function circle(d, r) {
  const { lat, lon } = latLon(d), { up, east, north } = axes(lat, lon), at = (w) => norm(up.map((v, m) => v + (east[m] * Math.cos(w) + north[m] * Math.sin(w)) * r / BALL)), N = 24, total = r * 2 * Math.PI;
  return { len: total, at(s) { const w = s / r, a = at(w - 1 / N), b = at(w + 1 / N); return { d: at(w), t: norm(b.map((v, m) => v - a[m])) }; } };
}
// Platz auf der flachen Karte: Verschiebung zur Kartenmitte, Drehung und Dehnung, die das Biegen im Shader wieder ausgleicht. Ganz am
// Gegenpol geht das nicht, dort steht null.
export function onMap(d, t) {
  const w = toWorld(d), h = toWorld(t), r = Math.hypot(w[0], w[2]), a = Math.atan2(r, w[1]); if (a > 3.08) return null;
  const u = r < 1e-6 ? 1 : w[0] / r, v = r < 1e-6 ? 0 : w[2] / r, p = h[0] * u * w[1] - h[1] * r + h[2] * v * w[1], q = h[2] * u - h[0] * v;
  const [x, z] = unsway(a * BALL * u, a * BALL * v);
  return { x, z, u, v, k: a < .02 ? 1 : a / Math.sin(a), turn: Math.atan2(p * u - q * v, p * v + q * u) };
}

/* ---------- Luft ---------- */
export const AIRPORTS = [{ id: 'funkelfurt', region: 'byte-city' }]; // die Landebahn selbst zeichnet map3d.js
const reg = (id) => { const r = REGIONS.find((q) => q.id === id); return [r.lat, r.lon]; };
// Rundflüge ab Funkelfurt: Start nach Osten, Landung aus Westen. from, to: Punkte [x, y] der Karte, an denen der Steigflug endet und der Anflug beginnt
const FLIGHTS = [[reg('frei-1'), reg('frei-4'), reg('frei-5'), reg('frei-3')], [[55, 80], [10, 130], reg('frei-4'), [-50, 50], [-30, 0], reg('frei-2')], [[50, 60], [62, 140], [30, -160], reg('frei-3')], [reg('frei-1'), [-20, 60], [-58, 20], [-30, -50], reg('frei-2')]];
export const flights = (from, to) => FLIGHTS.map((F) => track([ofMap(...from), ofMap(from[0] + 30, from[1]), ...F.map(ll), ofMap(to[0] - 30, to[1]), ofMap(...to)]));
// Flieger, die nur vorbeiziehen, und Zugvögel
export const passing = () => [[reg('frei-3'), [60, -30], [58, 60], [20, 100], [0, 10], reg('frei-2')], [reg('frei-4'), [0, 170], reg('frei-5'), [-60, -60], [-45, 60]], [[75, -100], [40, -20], reg('frei-1'), [30, 140], [60, 170]]].map((P) => track(P.map(ll), true));
export const birds = () => [[[33, 4], [43, 20], [50, 12], [44, -2]], [[20, 36], [2, 44], [-10, 30], [5, 25]], [[45, -80], [30, -95], [35, -110]], [[-20, 110], [-35, 125], [-40, 100]], [[28, 12], [24, 18], [30, 24], [36, 17]]].map((P) => track(P.map(ll), true));

/* ---------- Wasser ---------- */
export const SEEWAYS = () => ({ hafen: Object.values(HAFEN).map((P) => track(P.map(ll))), rund: Object.values(RUND).map((P) => track(P.map(ll), true)) });
// Wo Wale auftauchen: vor Salzhafen und auf den Weltmeeren
export const WHALES = [ofMap(8, 168), ofMap(34, 184), ...[[10, 5], [18, -70], [-8, -112], [0, -118], [20, 92], [0, 125], [20, 165], [72, 62], [64, -30], [-52, -20], [-48, 160]].map(ll)];
