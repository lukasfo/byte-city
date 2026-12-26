/*
 * Byte City – Space-Z zeichnen: Montagehalle, Startrampen, Kontrollzentrum, Antennen, Tanks und die Raketen, die dort starten.
 * Grundriss und Startplan stehen in raumfahrt-karte.js. Werkzeug (Netze, Fenster, Farben) kommt als K aus map3d.js.
 */
import * as THREE from 'three';
import { HAUS } from './bauweise.js';
import { smooth } from './planet-gelaende.js';
import { createRoads } from './dorf-strasse.js';
import { SPACE, HALL, PADS, WAY, DRIVE, PLAN, launchAt, countdown, rollAt, flightAt } from './raumfahrt-karte.js';

const NAVY = '#1b2f5c', ORANGE = '#f0672c', WHITE = '#f3f5f7', STEEL = '#8a929b', DARK = '#3a3f47', SLAB = '#c9c6bd', TRACK = '#a59f92', PAD = .16;
const FONT = { S: '111100111001111', P: '111101111100100', A: '111101111101101', C: '111100100100111', E: '111100111100111', '-': '000000111000000' };
export function createSpace(K) {
  const { hxy, shade, glow, windows, door } = K, { ribbon, streetLamp, roadSign } = createRoads(K);

  /* ---------- Logo: ein Z, um das ein Satellit kreist. Immer auf der Vorderseite (+z) des Rahmens ---------- */
  function emblem(F, x, y, z, r) {
    const p = (u, v, h) => F.T(x + u * r, y + v * r, z + h), q = (P, h, col) => F.M.quad(...P.map(([u, v]) => p(u, v, h)), col), N = 24;
    for (let i = 0; i < N; i++) { const a = i / N * 6.2832, b = (i + 1) / N * 6.2832; F.M.tri(p(0, 0, .004), p(Math.cos(a), Math.sin(a), .004), p(Math.cos(b), Math.sin(b), .004), NAVY); }
    q([[-.46, .3], [.46, .3], [.46, .52], [-.46, .52]], .008, WHITE); q([[-.46, -.52], [.46, -.52], [.46, -.3], [-.46, -.3]], .008, WHITE); q([[-.46, -.32], [-.14, -.32], [.46, .32], [.14, .32]], .008, WHITE);
    // Bahn: schräge Ellipse, hinter dem Z unterbrochen
    const e = (a, k) => { const u = Math.cos(a) * .86 * k, v = Math.sin(a) * .3 * k; return [u * .9 - v * .44, u * .44 + v * .9]; };
    for (let i = 0; i < N; i++) { const a = i / N * 6.2832, b = (i + 1) / N * 6.2832; if (a > .75 && a < 2.4) continue; q([e(a, .9), e(a, 1.04), e(b, 1.04), e(b, .9)], .012, ORANGE); }
    const [u, v] = e(.62, .97); q([[u - .11, v], [u, v - .11], [u + .11, v], [u, v + .11]], .014, '#ffd166');
  }
  // Schriftzug aus kleinen Feldern, x = Mitte, h = Höhe
  function lettering(F, x, y, z, h, col = NAVY) {
    const c = h / 5, text = 'SPACE-Z', w = text.length * 4 * c - c;
    [...text].forEach((ch, i) => {
      if (ch === 'Z') { const u = x - w / 2 + i * 4 * c, q = (P) => F.M.quad(...P.map(([a, b]) => F.T(u + a * c, y + b * c, z + .005)), ORANGE); q([[0, 4], [3, 4], [3, 5], [0, 5]]); q([[0, 0], [3, 0], [3, 1], [0, 1]]); q([[0, 1], [1.25, 1], [3, 4], [1.75, 4]]); return; }
      for (let r = 0; r < 5; r++) for (let k = 0; k < 3; k++) if (FONT[ch][r * 3 + k] === '1') { const u = x - w / 2 + (i * 4 + k) * c, v = y + (4 - r) * c; F.M.quad(F.T(u, v, z + .005), F.T(u + c, v, z + .005), F.T(u + c, v + c, z + .005), F.T(u, v + c, z + .005), ch === '-' ? ORANGE : col); }
    });
  }

  // Anzeigetafeln an der Halle: Rahmen, Mitte, Breite der Ziffern. BY, BH: Unterkante und Höhe
  const BY = .86, BH = .56, BOARDS = (F, E) => [[F, .72, 1.2], [E, 0, 1.5]];
  const SEG = [[.5, 1, 1], [1, .75, 0], [1, .25, 0], [.5, 0, 1], [0, .25, 0], [0, .75, 0], [.5, .5, 1]], LIT = ['012345', '12', '01643', '01623', '5612', '05623', '054326', '012', '0123456', '650123'];

  /* ---------- Gebäude ---------- */
  function hall(S) {
    const { w, d, h } = HALL, F = K.frame(S, HALL.x, HALL.y), E = K.frame(S, HALL.x, HALL.y, Math.PI / 2), hz = d / 2;
    F.box(0, -.05, 0, w, h + .05, d, WHITE, '#d5dade'); F.box(0, 0, 0, w + .03, .12, d + .03, STEEL);
    for (const x of [-w / 2, w / 2]) for (const z of [-hz, hz]) F.box(x * .985, 0, z * .985, .16, h + .02, .16, NAVY);
    F.box(0, h - .02, 0, w + .06, .1, d + .06, NAVY, '#c3c9cf'); for (const [x, z] of [[-1, -.6], [-.2, -.6], [.7, -.5], [1.1, .5]]) F.box(x, h + .08, z, .4, .14, .32, '#b9c0c7'); F.cyl(1.35, h + .08, -1, .015, .8, STEEL, 5); glow(1 / 255, () => F.blob(1.35, h + .9, -1, .035, '#ff5a4a'));
    // Tor mit Lamellen, hoch genug für eine Rakete
    F.box(HALL.door, 0, hz, 1.16, 3.95, .05, '#5c6670'); F.box(HALL.door, 0, hz + .01, .98, 3.85, .05, '#2a2f38'); for (const s of [-1, 1]) for (let i = 0; i < 9; i++) F.box(HALL.door + s * .4, .02 + i * .425, hz + .03, .17, .4, .03, i % 2 ? '#aab2ba' : '#b9c0c7');
    emblem(F, .72, 3.3, hz, .62); lettering(F, .72, 2.25, hz, .22); F.box(.72, 1.95, hz, 1.2, .04, .01, ORANGE);
    emblem(E, 0, 3.2, w / 2, .7); lettering(E, 0, 1.95, w / 2, .36); E.box(0, 1.72, w / 2, d - .4, .05, .012, ORANGE);
    for (const [G, x, w1] of BOARDS(F, E)) { G.box(x, BY - .08, (G === F ? hz : w / 2) + .03, w1 + .16, BH + .16, .06, '#14181f', '#2a2f38'); G.box(x, BY + BH + .08, (G === F ? hz : w / 2) + .04, w1 + .2, .03, .1, NAVY); }
    // Anbau mit Büros
    const A = K.frame(S, HALL.x + w / 2 + .55, HALL.y + .5, 0, HAUS); A.box(0, -.03, 0, .8, .41, 1.05, '#e4e8ec', '#b9c0c7'); A.box(0, .36, 0, .84, .03, 1.09, NAVY, '#b9c0c7'); for (const y of [.05, .22]) { windows(A, .8, 1.05, y, 3, 'f', { skip: (i) => y < .1 && i === 1 }); windows(A, .8, 1.05, y, 4, 'r'); } door(A, 0, .525, NAVY, .1, .16);
  }
  function control(S) { // Kontrollzentrum: drei Stockwerke, oben die Leitwarte mit Rundumblick
    const F = K.frame(S, -49.4, 13.4, 0, HAUS), w = 1.9, d = .8, fh = .18;
    F.box(0, -.03, 0, w, 2 * fh + .05, d, '#e9edf0', '#b9c0c7'); F.box(0, 0, 0, w + .02, .04, d + .02, STEEL);
    for (const y of [.05, .05 + fh]) { windows(F, w, d, y, 8, 'f', { skip: (i) => y < .1 && (i === 3 || i === 4) }); for (const s of ['l', 'r']) windows(F, w, d, y, 3, s); windows(F, w, d, y, 8, 'b'); }
    F.box(0, 2 * fh + .02, 0, w + .05, .03, d + .05, NAVY, '#c3c9cf'); F.box(0, .2, d / 2 + .08, .5, .02, .18, NAVY); for (const x of [-.2, .2]) F.box(x, 0, d / 2 + .14, .02, .2, .02, STEEL); door(F, 0, d / 2, NAVY, .16, .16);
    const y = 2 * fh + .05; F.cyl(-.35, y, 0, .33, .05, '#d5dade', 14); for (let i = 0; i < 14; i++) glow(.1 + hxy(i, 5, 8) * .8, () => { const a = i / 14 * 6.2832, b = (i + .86) / 14 * 6.2832, p = (q, v) => F.T(-.35 + Math.cos(q) * .32, v, Math.sin(q) * .32); F.M.quad(p(b, y + .05), p(a, y + .05), p(a, y + .19), p(b, y + .19), K.P.win); });
    F.cyl(-.35, y + .19, 0, .37, .035, NAVY, 14, '#e9edf0'); F.cyl(-.35, y + .22, 0, .012, .5, STEEL, 5); glow(1 / 255, () => F.blob(-.35, y + .74, 0, .022, '#ff5a4a'));
    lettering(F, .5, y + .02, .3, .16); F.box(.5, y - .02, .28, .95, .24, .02, WHITE); for (const x of [.15, .75]) F.box(x, y, -.2, .22, .1, .2, '#b9c0c7');
  }
  function dish(S, x, z, r, turn) {
    const F = K.frame(S, x, z), c = Math.cos(turn), s = Math.sin(turn), t = .62, h = r * 1.15; // Schüssel, schräg in den Himmel gerichtet
    F.box(0, -.04, 0, r * 1.3, .06, r * 1.3, SLAB); F.cyl(0, .02, 0, r * .3, h * .55, '#dfe3e7', 8, '#c3c9cf', r * .2); F.box(0, h * .5, 0, r * .3, r * .45, r * .3, STEEL);
    const p = (a, q, up) => { const u = Math.cos(a) * q, v = Math.sin(a) * q, y = u * Math.cos(t) + up * Math.sin(t), f = -u * Math.sin(t) + up * Math.cos(t); return F.T(f * c - v * s, h + y, f * s + v * c); };
    const N = 14, ring = [[0, 0], [.55, .1], [1, .34]].map(([q, u]) => [q * r, u * r]);
    for (let i = 0; i < N; i++) for (let k = 1; k < 3; k++) { const a = i / N * 6.2832, b = (i + 1) / N * 6.2832, A = p(a, ...ring[k - 1]), B = p(b, ...ring[k - 1]), C = p(b, ...ring[k]), D = p(a, ...ring[k]); S.quad(A, B, C, D, i % 2 ? '#ffffff' : '#eef1f4'); S.quad(D, C, B, A, '#b9c0c7'); }
    for (const a of [.5, 2.6, 4.7]) { const A = p(a, r * .7, r * .16), B = p(a + .08, r * .7, r * .16), C = p(0, 0, r * .85); S.tri(A, B, C, STEEL); S.tri(B, A, C, STEEL); } const q = p(0, 0, r * .85); S.tri([q[0] - .04, q[1], q[2]], [q[0] + .04, q[1], q[2] + .02], [q[0], q[1] + .07, q[2]], ORANGE);
  }
  function pad(S, P, i) {
    const F = K.frame(S, P.x, P.y), s = i ? -1 : 1; // Zufahrt bei der zweiten Rampe von Norden
    for (let a = 0; a < 3; a++) F.cyl(0, -.06, 0, 2.1 - a * .14, .11 + a * .055, a % 2 ? '#bdb9af' : SLAB, 12);
    F.box(-1.25, PAD, 0, 1.3, .012, .5, '#4a4742'); F.box(1.1, PAD, 0, .9, .012, .5, '#4a4742'); // Flammengraben
    F.box(0, PAD, 0, .96, .1, .96, STEEL, '#6b727a'); F.box(0, PAD + .1, 0, .5, .006, .5, '#2a2f38'); for (const x of [-.4, .4]) for (const z of [-.4, .4]) F.box(x, PAD + .1, z, .08, .1, .08, ORANGE);
    // Startturm hinter der Rakete, mit Aufzug, Bühnen und zwei Armen
    const T = K.frame(S, P.x - .62, P.y - .62), h = 3.75; for (const x of [-.17, .17]) for (const z of [-.17, .17]) T.box(x, PAD, z, .045, h, .045, NAVY); T.box(0, PAD, 0, .13, h, .13, '#aab2ba');
    for (let k = 1; k <= 9; k++) { const y = PAD + k * h / 9; T.box(0, y, 0, .42, .025, .42, k % 3 ? STEEL : ORANGE); if (k < 9) for (const q of [-.17, .17]) T.box(0, y + .18, q, .34, .02, .02, NAVY); }
    T.cyl(0, PAD + h, 0, .012, .55, STEEL, 5); glow(1 / 255, () => T.blob(0, PAD + h + .58, 0, .03, '#ff5a4a')); T.box(.12, PAD + h + .02, .12, .5, .05, .06, ORANGE);
    for (const y of [1.45, 2.5]) { const a = T.T(.17, y, .1), b = T.T(.46, y, .4); S.quad([a[0], a[1], a[2]], [b[0], b[1], b[2]], [b[0], b[1] + .1, b[2]], [a[0], a[1] + .1, a[2]], WHITE); S.quad([a[0] + .07, a[1] + .1, a[2] - .07], [a[0], a[1] + .1, a[2]], [b[0], b[1] + .1, b[2]], [b[0] + .07, b[1] + .1, b[2] - .07], '#c3c9cf'); }
    for (const [x, z] of [[-1.6, 1], [1.45, -1.3]]) { F.cyl(x, .1, z, .05, 4.1, WHITE, 6, WHITE, .02); F.cyl(x, 4.2, z, .01, .4, STEEL, 4); } // Blitzableiter
    for (const [x, z] of [[1.5, 1.35 * s], [-1.5, -1.5 * s]]) flood(S, P.x + x, P.y + z);
    // Tanks neben der Rampe
    const Q = K.frame(S, P.x + 3.4, P.y - .5 * s); Q.box(0, -.04, 0, 1.9, .06, 1.7, SLAB);
    for (const [x, z, c] of [[-.45, -.35, '#ffffff'], [.45, -.35, '#dfe9f2']]) { for (const a of [-.2, .2]) for (const b of [-.2, .2]) Q.box(x + a, 0, z + b, .03, .3, .03, STEEL); ball(Q, x, .48, z, .34, c); }
    for (const x of [-.55, 0, .55]) { Q.cyl(x, .02, .5, .17, .72, WHITE, 10, '#dfe3e7'); Q.cyl(x, .5, .5, .175, .06, x ? NAVY : ORANGE, 10); } for (let k = 0; k < 3; k++) Q.box(-1.6 + k * .1, .02 + k * .001, -.1 + k * .14, 1.5, .03, .03, k ? STEEL : ORANGE);
  }
  function ball(F, x, y, z, r, col, N = 10) { for (let j = 0; j < 6; j++) for (let i = 0; i < N; i++) { const p = (a, b) => { const v = -1.5708 + b / 6 * 3.1416, u = a / N * 6.2832; return F.T(x + Math.cos(u) * Math.cos(v) * r, y + Math.sin(v) * r, z + Math.sin(u) * Math.cos(v) * r); }; F.M.quad(p(i + 1, j), p(i, j), p(i, j + 1), p(i + 1, j + 1), j === 3 ? shade(col, .9) : col); } }
  function flood(S, x, z) { // Lichtmast
    const F = K.frame(S, x, z); F.cyl(0, -.02, 0, .022, 1.15, STEEL, 5); F.box(0, 1.12, 0, .26, .07, .05, DARK); glow(1 / 255, () => { for (const q of [-.08, 0, .08]) F.box(q, 1.13, .028, .055, .05, .008, '#fff3b0'); }); K.lamp([x, .02, z + .15]);
  }
  function water(S) { // Wasserturm für die Rampen
    const F = K.frame(S, -64.4, 9.2); F.box(0, -.04, 0, .9, .06, .9, SLAB); F.cyl(0, 0, 0, .16, 1.7, WHITE, 8, WHITE, .1); ball(F, 0, 2, 0, .46, '#ffffff', 12); F.cyl(0, 1.95, 0, .468, .1, NAVY, 12);
  }

  /* ---------- Gelände ---------- */
  function fill(S, G) {
    const slab = (x, z, w, d, col = SLAB, y = 0) => K.frame(G, x, z).box(0, -.06, 0, w, .06 + .008 + y, d, col), { x0, y0, w, h } = SPACE, dx = HALL.x + HALL.door;
    slab(HALL.x + .3, HALL.y + .5, 5.8, 4.4); slab(-49.4, 13.45, 3.6, 2.7); slab(-46.2, 13.43, 1.8, 3.14, '#6b6862');
    // Raupenweg mit zwei Kiesspuren
    const track = (x, z, w1, d1) => { slab(x, z, w1, d1, TRACK, .004); for (const s of [-.3, .3]) K.frame(G, x, z).box(w1 > d1 ? 0 : s, .01, w1 > d1 ? s : 0, w1 > d1 ? w1 : .2, .008, w1 > d1 ? .2 : d1, '#8f887a'); };
    track(dx, (HALL.y + 1.5 + WAY + .55) / 2, 1.1, WAY + .55 - HALL.y - 1.5); track((dx - .55 + PADS[0].x - .55) / 2, WAY, dx - PADS[0].x, 1.1); track(PADS[0].x, (PADS[0].y + 1.7 + WAY - .55) / 2, 1.1, WAY - .55 - PADS[0].y - 1.7); track(PADS[0].x, (PADS[1].y - 1.7 + WAY + .55) / 2, 1.1, PADS[1].y - 1.7 - WAY - .55);
    // Werksstraße vom Tor zum Kontrollzentrum und zur Halle
    // in denselben Maßen wie jede Straße: Fahrbahn, Bordstein, Gehweg, Mittellinie
    const { P } = K, edge = (x0, z0, x1, z1, dx, dz) => { const along = !dx, w1 = along ? Math.abs(x1 - x0) : .14, d1 = along ? .14 : Math.abs(z1 - z0), F = K.frame(G, (x0 + x1) / 2, (z0 + z1) / 2); F.box(dx * .43, -.05, dz * .43, w1, .075, d1, P.walk); F.box(dx * .355, -.05, dz * .355, along ? w1 : .012, .08, along ? .012 : d1, P.curb); };
    slab(-46.8, 11.5, 4.6, .72, P.road); slab(-48.74, 8.96, .72, 4.36, P.road); edge(-44.5, 11.5, -48.38, 11.5, 0, -1); edge(-47.1, 11.5, -49.24, 11.5, 0, 1); edge(-44.5, 11.5, -45.3, 11.5, 0, 1); edge(-48.74, 6.78, -48.74, 11.14, 1, 0); edge(-48.74, 6.78, -48.74, 11.93, -1, 0);
    for (let i = 0; i < 7; i++) K.frame(G, -44.85 - i * .5, 11.5).box(0, 0, 0, .22, .0105, .035, P.line); for (let i = 0; i < 8; i++) K.frame(G, -48.74, 7.1 + i * .5).box(0, 0, 0, .035, .0105, .22, P.line);
    hall(S); control(S); PADS.forEach((P, i) => pad(S, P, i)); water(S);
    dish(S, -55.4, 17.4, 1.05, .45); dish(S, -52.6, 17.9, .62, .45); dish(S, -51, 17.9, .62, .45);
    for (const [x, z] of [[-53.4, 7.8], [-55.8, 10.2], [-46.4, 10.6], [-50.8, 15.4]]) flood(S, x, z);
    // Parkplatz und Solarfeld
    for (let i = 0; i < 6; i++) { K.frame(G, -46.2, 11.9 + i * .5).box(.35, .01, 0, .7, .004, .02, '#e8e4da'); if (hxy(i, 3, 71) < .7) { const F = K.frame(S, -45.85, 12.15 + i * .5), c = ['#d9483b', '#2f6fd6', '#f3f5f7', '#3aa365'][Math.floor(hxy(i, 4, 71) * 4)]; F.box(0, .03, 0, .22, .05, .11, c); F.box(-.01, .08, 0, .12, .045, .1, '#9fd0e0', c); } }
    for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) { const F = K.frame(S, -48.6 + i * .95, 17 + k * .75), T = F.T; F.box(0, -.03, 0, .04, .16, .04, STEEL); S.quad(T(-.4, .05, .22), T(.4, .05, .22), T(.4, .24, -.18), T(-.4, .24, -.18), '#27457f'); S.quad(T(.4, .05, .22), T(-.4, .05, .22), T(-.4, .24, -.18), T(.4, .24, -.18), STEEL); }
    // Alte Rakete als Ausstellungsstück neben dem Tor, davor das Schild
    const M = K.frame(S, -45.6, 9.7); M.cyl(0, -.04, 0, .5, .08, SLAB, 12); rocket(K.frame(S, -45.6, 9.7, 0, .42, .04), ORANGE);
    const Z = K.frame(S, -43.4, 12.75); Z.box(0, -.03, 0, 1.5, .62, .1, WHITE); Z.box(0, .57, 0, 1.56, .04, .14, NAVY); emblem(Z, -.53, .3, .05, .19); lettering(Z, .19, .22, .05, .17); 
    // Zaun rundherum, am Tor offen
    const post = (x, z) => K.frame(S, x, z).box(0, -.05, 0, .03, .3, .03, STEEL), rail = (x, z, a, b) => { for (const y of [.08, .2]) K.frame(S, x, z).box(0, y, 0, a, .012, b, '#b9c0c7'); }, L = x0 + .5, Rr = x0 + w - .4, U = y0 + .4, D = y0 + h - .4;
    for (let x = L; x < Rr - .5; x += 1) for (const z of [U, D]) { post(x, z); rail(x + .5, z, 1, .012); } for (let z = U; z < D - .1; z += .96) for (const x of [L, Rr]) { if (x === Rr && Math.abs(z + .48 - 11.5) < .9) { post(x, z); continue; } post(x, z); rail(x, z + .48, .012, .96); } post(Rr, D);
    for (let i = 0; i < 26; i++) { const x = x0 + 1 + hxy(i, 1, 72) * (w - 2), z = i % 2 ? y0 + .9 + hxy(i, 2, 72) * .8 : y0 + h - 1.1 - hxy(i, 2, 72) * .5; if (x > -57 && x < -44 && i % 2 === 0) continue; K.tree(K.frame(S, x, z, 0, 1.2, -.03), 0, 0, (k) => hxy(i, k, 73), hxy(i, 5, 72) < .5 ? 'bush' : 'round'); }
    // Zufahrt
    const at = ribbon(G, DRIVE, [-1, 0]), side = (i, s, o) => { const p = at(i, 0, 0), q = at(i, -s, 0), nx = q[0] - p[0], nz = q[2] - p[2]; return [p[0] + nx * o, p[2] + nz * o, nx, nz]; };
    for (const [i, s] of [[20, 1], [39, -1], [59, 1]]) streetLamp(S, side(i, s, .44)); roadSign(S, side(10, -1, .78), .4, .16, .19, [[.09, .28], [.035, .18]]);
  }

  /* ---------- Rakete ---------- */
  function rocket(F, col) { // Fuß auf 0, 3,3 hoch, col = Farbe der Firma, der sie gehört
    F.cone(0, .16, 0, .15, -.16, DARK, 10); for (const [x, z] of [[.28, 0], [-.28, 0], [0, .28], [0, -.28]]) { F.cone(x, .1, z, .08, -.1, DARK, 8); F.cyl(x, .1, z, .1, 1.05, WHITE, 8); F.cyl(x, .92, z, .103, .1, col, 8); F.cone(x, 1.15, z, .1, .28, col, 8); }
    F.cyl(0, .12, 0, .2, 1.75, WHITE, 14); F.cyl(0, .5, 0, .204, .07, NAVY, 14); F.cyl(0, 1.62, 0, .204, .2, col, 14); F.cyl(0, 1.87, 0, .19, .1, DARK, 14); F.cyl(0, 1.97, 0, .2, .5, WHITE, 14); F.cyl(0, 2.38, 0, .204, .05, col, 14);
    F.cyl(0, 2.47, 0, .2, .1, WHITE, 14, WHITE, .24); F.cyl(0, 2.57, 0, .24, .32, WHITE, 14); F.cyl(0, 2.89, 0, .24, .24, WHITE, 14, WHITE, .14); F.cone(0, 3.13, 0, .14, .18, col, 14);
    for (const rot of [0, Math.PI / 2]) emblem(K.sub ? K.frame(F.M, F.T(0, 0, 0)[0], F.T(0, 0, 0)[2], rot, F.s, F.T(0, 0, 0)[1]) : F, 0, 2.2, .202, .12);
  }
  function crawler(F) { for (const x of [-.3, .3]) for (const z of [-.3, .3]) { F.box(x, .012, z, .2, .1, .3, DARK); F.box(x, .03, z, .21, .05, .22, '#6b727a'); } F.box(0, .1, 0, .84, .06, .84, ORANGE, STEEL); F.box(.34, .16, .34, .12, .12, .12, WHITE); }

  /* ---------- Starts ---------- */
  let L = null; const PUFFS = 46, TRAIL = 64, STEAM = 8;
  const mesh = (fn) => { const M = new K.Mesher(false); fn(K.frame(M, 0, 0), M); const m = K.mesh(M); m.visible = false; m.castShadow = false; return m; };
  const O = new THREE.Object3D();
  // Logo der betreuenden Firma, ringsum auf dem Rumpf
  function sticker(m, map) {
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, s = new THREE.Mesh(new THREE.PlaneGeometry(.34, .34), new THREE.MeshBasicMaterial({ map, toneMapped: false })); s.position.set(Math.sin(a) * .207, 1.36, Math.cos(a) * .207); s.rotation.y = a; m.add(s); }
  }
  function puff(i, x, y, z, s) { O.position.set(x, y, z); O.rotation.set(i * 1.7, i * 2.3, i); O.scale.set(s, s * (.72 + i % 3 * .12), s * (.85 + i % 4 * .08)); O.updateMatrix(); L.smoke.setMatrixAt(i, O.matrix); }
  // Leuchtziffern auf beiden Tafeln, waagrechte und senkrechte Striche wie bei einem Wecker
  function show(text) {
    let n = 0; const F = K.frame({}, HALL.x, HALL.y), E = K.frame({}, HALL.x, HALL.y, Math.PI / 2);
    for (const [G, cx, w] of BOARDS(F, E)) {
      const z = (G === F ? HALL.d : HALL.w) / 2 + .062, dw = w * .17, bar = (x, y, sx, sy) => { const p = G.T(x, y, z); O.position.set(...p); O.rotation.set(0, G.rot, 0); O.scale.set(sx, sy, .012); O.updateMatrix(); L.digit.setMatrixAt(n++, O.matrix); };
      [...text].forEach((c, i) => { const x0 = cx + w * [-.47, -.24, .07, .3][i]; for (const q of LIT[c]) { const [u, v, flat] = SEG[q]; bar(x0 + u * dw, BY + v * BH, flat ? dw * .8 : .055, flat ? .055 : BH * .4); } });
      for (const v of [.3, .7]) bar(cx, BY + v * BH, .06, .06);
    }
    L.digit.count = n; L.digit.instanceMatrix.needsUpdate = true;
  }
  return {
    fill,
    build(scene) {
      this.drop(); const g = new THREE.Group(), add = (m) => { g.add(m); return m; }; L = { g, look: '', rocket: null, seen: -1 };
      L.crawler = add(mesh(crawler)); const f = add(mesh((F) => { F.cone(0, 0, 0, .17, -1.5, '#ffb347', 10); F.cone(0, 0, 0, .11, -.95, '#fff6d0', 8); for (const [x, z] of [[.28, 0], [-.28, 0], [0, .28], [0, -.28]]) F.cone(x, 0, z, .09, -1, '#ffd166', 7); })); f.material = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }); L.flame = f;
      L.smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), PUFFS + TRAIL + STEAM); L.smoke.frustumCulled = false; L.smoke.visible = false; add(L.smoke);
      const digit = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#ffa53a', toneMapped: false }), 60); digit.frustumCulled = false; L.digit = add(digit);
      scene.add(g);
    },
    // t: Sekunden der echten Uhr, px: Bildpunkte je Feld, owner: Firma mit dem Wartungsvertrag { key, color, map }, booked: gebuchte Starts
    step(t, px, owner, booked) {
      if (!L) return; const q = launchAt(t, booked), mine = !q.co && owner, look = mine ? mine.key : q.color, { T } = q, P = PADS[q.pad], live = T > -PLAN.OUT, big = Math.max(1, 5 / px);
      L.digit.visible = px > 1.5; const text = countdown(T); if (L.digit.visible && text !== L.text) { L.text = text; show(text); }
      if (live && (L.look !== look || !L.rocket)) { if (L.rocket) K.dispose(L.rocket); L.g.add(L.rocket = mesh((F) => rocket(F, mine ? mine.color : q.color))); if (mine) sticker(L.rocket, mine.map); L.look = look; }
      const near = px > 1.5, up = PAD + .1;
      // Raupe bringt die Rakete hinaus und fährt leer zurück
      const s0 = T + PLAN.OUT, k = s0 / PLAN.ROLL, back = (s0 - PLAN.ROLL - 8) / PLAN.ROLL, [cx, cz] = rollAt(back > 0 ? 1 - back : k, q.pad), climb = back > 0 ? 1 - back : k; L.crawler.visible = near && live && back < 1; L.crawler.position.set(cx, PAD * smooth(.86, .93, climb), cz);
      if (L.rocket) {
        L.rocket.visible = live && (near || T > 0);
        if (T <= 0) { const [x, z] = rollAt(k, q.pad), r = smooth(1, 1 + 6 / PLAN.ROLL, k); L.rocket.position.set(x, Math.max(PAD * smooth(.86, .93, k) + .16, r * up), z); L.rocket.rotation.set(0, 0, 0); L.rocket.scale.setScalar(1); }
        else { const f = flightAt(T), s = 1 + (big - 1) * smooth(1, 14, f.y); L.rocket.position.set(P.x + f.x, up + f.y, P.y); L.rocket.rotation.set(0, 0, f.tilt); L.rocket.scale.setScalar(s * (1 - smooth(PLAN.GONE - 9, PLAN.GONE, T))); }
      }
      const burn = T > -1.2; L.flame.visible = burn;
      if (burn) { const s = L.rocket.scale.x, j = 1 + Math.sin(t * 47) * .12 + Math.sin(t * 31) * .08; L.flame.position.copy(L.rocket.position); L.flame.rotation.copy(L.rocket.rotation); L.flame.scale.set(s, s * j * smooth(-1.2, 1.5, T) * (.45 + .55 * smooth(0, 3, T)), s); }
      // Dampf vor dem Start, Rauch an der Rampe, dann die Spur am Himmel
      L.smoke.visible = T > -30 && T < 40; if (!L.smoke.visible) return;
      for (let i = 0; i < STEAM; i++) { const a = (t * .35 + i / STEAM) % 1, h = hxy(i, 1, 74); puff(PUFFS + TRAIL + i, P.x + .24 + a * .5, up + 1.1 + (i % 2) * .95 - a * .25, P.y + .1 + (h - .5) * .3, T < -.5 ? .1 * Math.sin(a * 3.1416) : 0); }
      for (let i = 0; i < PUFFS; i++) {
        const a = T + 1.4 - i * .16, h = hxy(i, 2, 74), g = hxy(i, 6, 74), w = (i % 2 ? 0 : 3.1416) + (hxy(i, 5, 74) - .5) * (i % 4 ? 1.5 : 4), r = (.9 + h * 3) * (1 - Math.exp(-Math.max(0, a) * .6));
        puff(i, P.x + Math.cos(w) * r, .15 + a * .06 + g * .35, P.y + Math.sin(w) * r, a < 0 ? 0 : (.34 + g * .42) * smooth(0, 1.6, a) * (1 - smooth(7 + g * 6, 14 + h * 8, a)));
      }
      for (let i = 0; i < TRAIL; i++) { const b = .5 + i * .22 + i * i * .0035, a = T - b, f = flightAt(b), h = hxy(i, 3, 74), s = 1 + (big - 1) * smooth(1, 14, f.y); puff(PUFFS + i, P.x + f.x + (h - .5) * .35 * s, up + f.y - .3 * s, P.y + (hxy(i, 4, 74) - .5) * .35 * s, a < 0 ? 0 : (.3 + h * .22 + a * .045 + b * .02) * s * smooth(0, .4, a) * (1 - smooth(5, 14, a))); }
      L.smoke.instanceMatrix.needsUpdate = true;
    },
    drop() { if (L) { K.dispose(L.g); L.smoke.dispose(); } L = null; },
  };
}
