/*
 * Byte City – isometrische Stadtkarte (Diorama-Stil)
 *
 * Schnittstelle:
 *   BCMap.init(canvas, onPick)   onPick({kind:'customer', id} | {kind:'firm', id} | null)
 *   BCMap.update(view)           darf beliebig oft aufgerufen werden
 *   BCMap.fit()                  ganze Karte zeigen
 *
 * view = {
 *   map: { w, h, roads: [[x,y],...] | isRoad: (x,y)=>bool,
 *          districts: [{id, name, x0, y0, x1, y1, unlocked}], trees?: [[x,y,k],...] },
 *   customers: [{id, name, x, y, district, kind?: 'house'|'townhouse'|'office'|'school',
 *                holderColor: string|null, tender: null|{state:'open'|'bid'|'locked'}, selected: bool}],
 *   firms: [{id, name, color, x, y, level, stage?, rooms?, construction?, branch?, mine, logo?: {sym, shape}, slogan?, titles?: ['👑', ...]}],
 *   events?: [{id, type:'trip', firm, color, from:[x,y], to:[x,y], icon?, text?, mine?} | {id, type:'pop', x, y, icon, text?, color?, mine?}],
 *   activity?: { trips: [{firmId, color, from:[x,y], to:[x,y], kind:'project'|'support', mine}] }
 * }
 *
 * Alle freien Kacheln werden deterministisch (Hash der Koordinate) mit Stadt gefüllt:
 * Hochhäuser, Backsteinhäuser, Läden, Parks, Plätze mit Brunnen, Parkplätze, Teiche.
 * Bewegt: Autos, Lieferwagen, Busse, Fußgänger, Ampeln, Brunnen, Wasser, Fahnen, Rauch.
 */
(function () {
  'use strict';
  const SRC = (document.currentScript && document.currentScript.src) || 'js/map.js';
  const TW = 32, TH = 16, RING = 3, DEPTH = 30;
  const OUT = 'rgba(40,30,30,.32)';
  const C = {
    grass: '#8fca45', grass2: '#84c03f', edge: '#97d04c', road: '#4d5561', walk: '#ebe4d2', curb: '#c7bc9f',
    lot: '#d9d2c1', plaza: '#ece3cf', park: '#86c440', park2: '#7ab83a', water: '#4fb6e3', water2: '#3d9fd1',
    soil: '#8a5a33', soil2: '#6f4626', soil3: '#5c3a20',
  };
  const WALLS = ['#f3e3b3', '#9fc3dd', '#f2d2a9', '#e8e1d3', '#c9dfa8', '#f0c2a8', '#f6d6d6'];
  const ROOFS = ['#8e3331', '#a5432f', '#7a3b4a', '#9b4a2c', '#4f6b8a'];
  const BRICK = ['#b8573f', '#c46a4a', '#9c4a3a', '#d28b5a', '#a8604a'];
  const TOWER = ['#e9e4da', '#cfd8de', '#f1d9b8', '#b9d3e6', '#e7c3b0', '#d6e3c3', '#f2efe9', '#9fb7c9'];
  const SHOP = ['#f7d488', '#9fd3c7', '#f4b6a5', '#c9b8e8', '#f2efe6', '#b5dd8b'];
  const AWN = [['#e8473f', '#fff'], ['#2f8f5b', '#fff'], ['#2f6fd6', '#fff'], ['#f2a531', '#fff'], ['#8d4bd1', '#fff']];
  const CAR = ['#e8473f', '#2f6fd6', '#f2c230', '#f4f4f0', '#3b3f47', '#3aa365', '#ff8a3d', '#7ec8e3'];
  const SHIRT = ['#e8473f', '#2f6fd6', '#f2c230', '#3aa365', '#8d4bd1', '#ff8a3d', '#ffffff', '#1f2a44'];
  const SKIN = ['#f1c9a5', '#d9a47c', '#a8714c', '#f5d7bd'];
  const RM = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  let cv, ctx, onPick = () => {}, view = null;
  let W = 16, H = 16, OX = 0, OY = 0, VW = 0, VH = 0;
  let corpYard = new Set(), waterSet = new Set(), roadSet = new Set(), blocked = new Set(), lots = new Map(), statics = [], streets = [], cars = [], people = [];
  let groundTiles = [], waterTiles = [], fountains = [], treeSet = new Set(), tileStyle = new Map(), gKey = '', pendingFocus = true;
  const cam = { k: 1, tx: 0, ty: 0, base: 1, user: false };
  let parts = [], bounce = new Map(), prevStage = null, seenEv = new Set(), trips = [], pops = [], firstEv = true, shuttles = new Map();
  let showNames = false, hits = [], hover = null, lastT = 0, sig = '', ukey = '', custNow = new Map(), firmNow = new Map();
  // Grafikqualität: 'hoch' oder 'niedrig' (spart Rechenzeit und Akku)
  let GFX = 'hoch'; try { GFX = localStorage.getItem('bc.gfx') === 'niedrig' ? 'niedrig' : 'hoch'; } catch (e) { /* egal */ }
  const low = () => GFX === 'niedrig';
  let lastDraw = 0, frameNo = 0, statDraw = 0, statN = 0, statObj = 0;

  /* ---------- Hilfen ---------- */
  const iso = (x, y) => [OX + (x - y) * TW, OY + (x + y) * TH + TH];
  const isRoad = (x, y) => roadSet.has(x + ',' + y);
  const isWater = (x, y) => waterSet.has(x + ',' + y);
  const inMap = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const up = (p, h) => [p[0], p[1] - h];
  const fq = (A, Z, u0, u1, y0, y1) => { const p = lerp(A, Z, u0), q = lerp(A, Z, u1); return [up(p, y0), up(q, y0), up(q, y1), up(p, y1)]; };
  function shade(hex, f) {
    if (hex[0] !== '#') return hex;
    const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = n >> 8 & 255, b = n & 255;
    const t = f < 0 ? 0 : 255, p = Math.abs(f);
    r = Math.round((t - r) * p + r); g = Math.round((t - g) * p + g); b = Math.round((t - b) * p + b);
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }
  function poly(pts, fill, stroke, lw) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || .8; ctx.lineJoin = 'round'; ctx.stroke(); }
  }
  function line(a, b, col, lw) { ctx.strokeStyle = col; ctx.lineWidth = lw || 1; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
  function dot(x, y, r, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); }
  function oval(x, y, rx, ry, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.2832); ctx.fill(); }
  function hxy(x, y, s) { let h = (2166136261 ^ (s || 0)) >>> 0; h = Math.imul(h ^ (x + 1000), 16777619); h = Math.imul(h ^ (y + 1000), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return (h >>> 0) / 4294967296; }
  function hashStr(s) { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
  const pick = (arr, r) => arr[Math.floor(r * arr.length) % arr.length];
  function rng(seed) { let s = Math.floor(seed) % 2147483647 || 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
  // Kachelpunkt (u,v relativ zur Kachelmitte) auf dem Boden
  const tp = (x, y, u, v) => iso(x + u, y + v);

  /* ---------- Gebäude-Bausteine ---------- */
  function block(cx, cy, hw, hh, h, c) {
    const L = [cx - hw, cy], B = [cx, cy + hh], R = [cx + hw, cy], T = [cx, cy - hh];
    poly([L, B, up(B, h), up(L, h)], c.left, OUT); poly([B, R, up(R, h), up(B, h)], c.right, OUT);
    if (c.top) poly([up(T, h), up(R, h), up(B, h), up(L, h)], c.top, OUT);
    return { L, B, R, T };
  }
  function shadow(cx, cy, w, h) { oval(cx + 9, cy + 5, w, h, 'rgba(25,55,15,.2)'); }
  function boxOn(cx, cy, hw, h, col) { block(cx, cy, hw, hw / 2, h, { left: col, right: shade(col, -.2), top: shade(col, .15) }); }
  function windows(A, Z, y0, y1, n, col, frame) {
    for (let i = 0; i < n; i++) {
      const a = (i + .22) / n, b = (i + .78) / n;
      poly(fq(A, Z, a, b, y0, y1), frame || '#f7f3ea');
      const d = (y1 - y0) * .14, e = .08 / n;
      poly(fq(A, Z, a + e, b - e, y0 + d, y1 - d), col);
    }
  }
  function roofTop(f, h, col, inset) {
    const c = [(f.L[0] + f.R[0]) / 2, (f.T[1] + f.B[1]) / 2], k = inset || .12;
    poly([f.T, f.R, f.B, f.L].map(p => up(lerp(p, c, k), h)), col);
  }
  function roofStuff(cx, cy, h, hw, seed) {
    const r = rng(seed * 997 + 3), n = 1 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const dx = (r() - .5) * hw * .9, dy = (r() - .5) * hw * .4;
      if (r() < .25) { // Wassertank
        const x = cx + dx, y = cy - h + dy; ctx.fillStyle = '#9b7a5c'; ctx.fillRect(x - 4, y - 9, 8, 9); oval(x, y - 9, 4, 2, '#b8956f'); oval(x, y, 4, 2, '#866548');
      } else boxOn(cx + dx, cy - h + dy, 3 + r() * 3, 3 + r() * 3, r() < .5 ? '#cfd3d6' : '#b9bfc4');
    }
    if (r() < .3) { const x = cx - hw * .3, y = cy - h; line([x, y], [x, y - 16], '#5b6067', 1); dot(x, y - 16, 1.4, '#e8473f'); }
  }
  function tower(cx, cy, o) {
    const hw = o.hw || 24, hh = hw / 2, h = o.h, wall = o.col;
    shadow(cx, cy, hw + 8, hh + 5);
    const f = block(cx, cy, hw, hh, h, { left: wall, right: shade(wall, -.22), top: shade(wall, -.12) });
    // Erdgeschoss mit Glas
    poly(fq(f.L, f.B, .06, .94, 1.5, 9), '#3d5a6c'); poly(fq(f.B, f.R, .06, .94, 1.5, 9), '#304a59');
    poly(fq(f.L, f.B, .06, .94, 9, 10.5), shade(wall, -.3)); poly(fq(f.B, f.R, .06, .94, 9, 10.5), shade(wall, -.4));
    const rows = Math.max(1, Math.floor((h - 18) / 8)), cols = o.cols || 4;
    [[f.L, f.B, 0], [f.B, f.R, 1]].forEach(([A, Z, dk]) => {
      if (o.style === 'glass') {
        poly(fq(A, Z, .05, .95, 13, h - 4), dk ? '#5d98b6' : '#8cc8e0');
        poly([up(lerp(A, Z, .2), 13), up(lerp(A, Z, .45), 13), up(lerp(A, Z, .75), h - 4), up(lerp(A, Z, .5), h - 4)], 'rgba(255,255,255,.18)');
        for (let u = .05; u < .96; u += .9 / cols) line(up(lerp(A, Z, u), 13), up(lerp(A, Z, u), h - 4), 'rgba(255,255,255,.45)', .7);
        for (let y = 21; y < h - 4; y += 8) line(up(lerp(A, Z, .05), y), up(lerp(A, Z, .95), y), 'rgba(25,55,75,.28)', .7);
      } else if (o.style === 'band') {
        for (let j = 0; j < rows; j++) { const y = 14 + j * 8; poly(fq(A, Z, .06, .94, y, y + 4.6), dk ? '#5f98b5' : '#9fd2e8'); }
      } else {
        for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
          const y = 14 + j * 8, u0 = (i + .22) / cols, u1 = (i + .78) / cols, lit = ((o.seed + i * 7 + j * 13 + dk * 5) % 9) === 0;
          poly(fq(A, Z, u0, u1, y, y + 5), lit ? '#ffe08a' : dk ? '#6fa6c2' : '#a8d8ec');
        }
      }
    });
    if (o.accent) { poly(fq(f.L, f.B, 0, 1, h - 7, h - 1), o.accent); poly(fq(f.B, f.R, 0, 1, h - 7, h - 1), shade(o.accent, -.2)); }
    roofTop(f, h, shade(wall, -.28), .1);
    roofStuff(cx, cy, h, hw, o.seed);
    return { h: h + hh + 4 };
  }
  function townhouse(cx, cy, o) {
    const hw = o.hw || 25, hh = hw / 2, h = o.h, wall = o.col;
    shadow(cx, cy, hw + 6, hh + 4);
    const f = block(cx, cy, hw, hh, h, { left: wall, right: shade(wall, -.2), top: '#7d716a' });
    const fl = Math.max(2, Math.floor((h - 6) / 12));
    for (let k = 0; k < fl; k++) {
      const y0 = 6 + k * 12;
      if (k === 0) { windows(f.L, f.B, y0, y0 + 8, 3, '#9fd2e8', '#f4efe4'); poly(fq(f.L, f.B, .44, .56, 0, 9), '#5b3a2a', OUT, .5); }
      else windows(f.L, f.B, y0, y0 + 8, 3, '#9fd2e8', '#f4efe4');
      windows(f.B, f.R, y0, y0 + 8, 3, '#7fb7d2', '#e6dfd2');
    }
    poly(fq(f.L, f.B, 0, 1, h - 3, h), '#efe6d4'); poly(fq(f.B, f.R, 0, 1, h - 3, h), '#d3c9b6');
    roofTop(f, h, '#968a80', .14);
    const c1 = lerp(up(f.T, h), up(f.L, h), .5); boxOn(c1[0] + 4, c1[1] + 3, 3, 8, '#a54a35');
    if (o.seed % 2) { const c2 = lerp(up(f.T, h), up(f.R, h), .5); boxOn(c2[0] - 5, c2[1] + 3, 3, 7, '#a54a35'); }
    return { h: h + hh + 8 };
  }
  function awning(A, Z, y, side, cols, d) {
    const n = 6, ox = side ? TW * d : -TW * d, oy = TH * d;
    for (let i = 0; i < n; i++) {
      const p = lerp(A, Z, .05 + .9 * i / n), q = lerp(A, Z, .05 + .9 * (i + 1) / n);
      poly([up(p, y), up(q, y), [q[0] + ox, q[1] + oy - y + 5], [p[0] + ox, p[1] + oy - y + 5]], cols[i % 2], 'rgba(0,0,0,.15)', .5);
    }
  }
  function shop(cx, cy, o) {
    const hw = 25, hh = 12.5, h = o.h || 20, wall = o.col;
    shadow(cx, cy, hw + 6, hh + 4);
    const f = block(cx, cy, hw, hh, h, { left: wall, right: shade(wall, -.2), top: '#c9c4ba' });
    poly(fq(f.L, f.B, .08, .92, 2, 12), '#7fc3df', '#f6f1e6', 1.2); poly(fq(f.B, f.R, .08, .92, 2, 12), '#5f9fbd', '#e4ddd0', 1.2);
    poly(fq(f.L, f.B, .44, .56, 0, 11), '#4b6a7b');
    awning(f.L, f.B, 15, 0, o.awn, .2); awning(f.B, f.R, 15, 1, o.awn, .2);
    roofTop(f, h, '#aaa49a', .12);
    // Schild auf dem Dach
    const s = up([cx, cy], h); poly([[s[0] - 11, s[1] - 2], [s[0] + 5, s[1] + 6], [s[0] + 5, s[1] - 3], [s[0] - 11, s[1] - 11]], o.awn[0], OUT);
    line([s[0] - 8, s[1] - 5.5], [s[0] + 2, s[1] - .5], '#fff', 1.6);
    return { h: h + hh + 12 };
  }
  function gable(cx, cy, s, h, wall, roof, o) {
    o = o || {}; const hw = 30 * s, hh = 15 * s; shadow(cx, cy, hw + 3, hh + 3);
    const f = block(cx, cy, hw, hh, h, { left: wall, right: shade(wall, -.18) });
    if (o.timber) { timberFace(f.L, f.B, 1, h - 1, 6); timberFace(f.B, f.R, 1, h - 1, 4); }
    const st = h > 34 ? 2 : 1;
    for (let k = 0; k < st; k++) {
      const y0 = 6 + k * (h - 6) / st, y1 = y0 + (h - 6) / st * .55;
      windows(f.L, f.B, y0 + 4, y1 + 4, 2, '#9fd2e8'); windows(f.B, f.R, y0 + 4, y1 + 4, k === 0 && o.garage ? 1 : 2, '#7fb7d2');
    }
    if (o.door) poly(fq(f.L, f.B, .42, .58, 0, 15), '#8a4b32', OUT);
    if (o.garage) { const g = fq(f.B, f.R, .5, .88, 0, 14); poly(g, '#e9e4d8', OUT); for (let i = 3; i < 14; i += 3) line(up(lerp(f.B, f.R, .5), i), up(lerp(f.B, f.R, .88), i), 'rgba(0,0,0,.12)'); }
    const rh = hh * 1.3 + 5, uL = up(f.L, h), uT = up(f.T, h), uR = up(f.R, h), uB = up(f.B, h);
    const rA = up(lerp(uL, uT, .5), rh), rB = up(lerp(uB, uR, .5), rh);
    poly([uT, uR, rB, rA], shade(roof, -.25), OUT);
    poly([[uL[0] - 3, uL[1] + 1], [uB[0] - 1, uB[1] + 3], rB, rA], roof, OUT);
    for (let i = 1; i < 4; i++) line(lerp([uL[0] - 3, uL[1] + 1], rA, i / 4), lerp([uB[0] - 1, uB[1] + 3], rB, i / 4), 'rgba(0,0,0,.12)', .8);
    poly([uB, uR, rB], shade(wall, -.18), OUT);
    windows(lerp(uB, uR, .34), lerp(uB, uR, .66), 2, 8, 1, '#7fb7d2');
    let chimney = null;
    if (o.chimney) { const p = lerp(rA, uL, .45); block(p[0] + 6, p[1] + 2, 3.5, 1.8, 9, { left: '#b9573f', right: '#93412e', top: '#d0d0d0' }); chimney = [p[0] + 6, p[1] - 9]; }
    return { h: h + rh + hh, chimney };
  }
  function modern(cx, cy, s, h, wall, accent, o) {
    o = o || {}; const hw = 31 * s, hh = 15.5 * s; shadow(cx, cy, hw + 3, hh + 3);
    const f = block(cx, cy, hw, hh, h, { left: wall, right: shade(wall, -.2), top: '#e9e3d6' });
    windows(f.L, f.B, 5, h * .5, o.glass ? 3 : 2, '#a8d8ec', '#5a4a44'); windows(f.B, f.R, 5, h * .5, 2, '#7fb7d2', '#5a4a44');
    roofTop(f, h, accent || '#a7c9de', .08);
    const h2 = o.h2 || h * .7, c2x = cx + hw * .18, c2y = cy - h - hh * .05;
    const g = block(c2x, c2y, hw * .62, hh * .62, h2, { left: shade(wall, .12), right: shade(wall, -.08), top: '#f3efe6' });
    windows(g.L, g.B, 5, h2 - 5, 2, '#a8d8ec', '#5a4a44'); windows(g.B, g.R, 5, h2 - 5, 2, '#7fb7d2', '#5a4a44');
    block(c2x - 4, c2y - h2 + 1, 5, 2.5, 4, { left: '#c9c4b8', right: '#b0ab9f', top: '#dedad0' });
    return { h: h + h2 + hh + 6 };
  }
  function school(cx, cy) {
    shadow(cx, cy, 36, 18);
    const f = block(cx, cy, 33, 16.5, 30, { left: '#e8b07a', right: '#c98f5c', top: '#d9d3c4' });
    windows(f.L, f.B, 6, 14, 4, '#a8d8ec', '#f4efe4'); windows(f.L, f.B, 18, 26, 4, '#a8d8ec', '#f4efe4');
    windows(f.B, f.R, 6, 14, 3, '#7fb7d2', '#f4efe4'); windows(f.B, f.R, 18, 26, 3, '#7fb7d2', '#f4efe4');
    poly(fq(f.L, f.B, .45, .6, 0, 13), '#6b4a3a', OUT);
    const p = up(lerp(f.T, f.B, .5), 30); line(p, up(p, 22), '#555', 1.2); poly([up(p, 22), [p[0] + 10, p[1] - 19], up(p, 16)], '#3d7bff');
    // Uhr
    dot(lerp(up(f.L, 27), up(f.B, 27), .5)[0], lerp(up(f.L, 27), up(f.B, 27), .5)[1] + 1, 2.4, '#fff');
    return { h: 60 };
  }

  /* ---------- Weitere Gebäude für Abwechslung ---------- */
  // Walmdach: vier Dachflächen, Spitze oder kurzer First
  function hipRoof(f, h, rh, col, ridge) {
    const c = [(f.L[0] + f.R[0]) / 2, (f.T[1] + f.B[1]) / 2], ex = p => up([c[0] + (p[0] - c[0]) * 1.1, c[1] + (p[1] - c[1]) * 1.1], h - 1);
    const L = ex(f.L), B = ex(f.B), R = ex(f.R), T = ex(f.T), r = ridge || 0;
    const A1 = up([c[0] - TW * r, c[1] - TH * r], h + rh), A2 = up([c[0] + TW * r, c[1] + TH * r], h + rh);
    poly([T, R, A2, A1], shade(col, -.3), OUT, .6);
    poly([L, B, A2, A1], col, OUT, .6);
    poly([B, R, A2], shade(col, -.2), OUT, .6);
    for (let i = 1; i < 4; i++) line(lerp(L, A1, i / 4), lerp(B, A2, i / 4), 'rgba(0,0,0,.1)', .7);
    return { L, B, R, T };
  }
  // Fachwerk auf eine Wandfläche
  function timberFace(A, Z, y0, y1, n, col) {
    const c = col || '#5b3a2a';
    line(up(A, y0), up(Z, y0), c, 1.4); line(up(A, y1), up(Z, y1), c, 1.4); line(up(A, (y0 + y1) / 2), up(Z, (y0 + y1) / 2), c, 1);
    for (let i = 0; i <= n; i++) { const u = i / n; line(up(lerp(A, Z, u), y0), up(lerp(A, Z, u), y1), c, 1.2); }
    for (let i = 0; i < n; i += 2) line(up(lerp(A, Z, i / n), y0), up(lerp(A, Z, (i + 1) / n), (y0 + y1) / 2), c, .9);
  }
  function plate(A, Z, u, y, col, txt) { // kleines Schild an der Wand
    const p = up(lerp(A, Z, u), y); ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(p[0] - 4.5, p[1] - 3, 9, 6, 1.5); ctx.fill();
    if (txt) { ctx.fillStyle = '#fff'; ctx.font = '700 5px Nunito, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(txt, p[0], p[1] + 1.8); }
  }
  // Wohnhaus mit Walmdach, optional Erker/Garage
  function hipHouse(cx, cy, o) {
    const hw = 20 * (o.s || 1), hh = hw / 2, h = o.h || 18, wall = o.wall;
    shadow(cx, cy, hw + 6, hh + 4);
    if (o.garage) { const g = block(cx + hw * .95, cy + hh * .35, hw * .45, hw * .225, 10, { left: shade(wall, -.05), right: shade(wall, -.22), top: '#b9b2a6' }); poly(fq(g.L, g.B, .15, .85, 0, 8), '#e9e4d8', OUT, .5); }
    const f = block(cx, cy, hw, hh, h, { left: wall, right: shade(wall, -.18) });
    windows(f.L, f.B, 5, 12, 2, '#9fd2e8'); windows(f.B, f.R, 5, 12, 2, '#7fb7d2');
    if (h > 22) { windows(f.L, f.B, h - 10, h - 4, 2, '#9fd2e8'); windows(f.B, f.R, h - 10, h - 4, 2, '#7fb7d2'); }
    poly(fq(f.L, f.B, .43, .57, 0, 11), o.door || '#6b4a3a', OUT, .5);
    hipRoof(f, h, hh + 6, o.roof, o.ridge || 0);
    if (o.solar) { const p = up(lerp(f.L, f.B, .5), h + 3); poly([[p[0] - 8, p[1] - 3], [p[0] + 2, p[1] + 2], [p[0] + 6, p[1] - 3], [p[0] - 4, p[1] - 8]], '#2d4a7a', '#9fb7d9', .5); }
    return { h: h + hh + 10 };
  }
  // Fachwerkhaus (Dorf)
  function timberHouse(cx, cy, o) {
    const r = gable(cx, cy, o.s || .66, o.h || 30, '#f4ead8', o.roof || '#8e3331', { door: true, chimney: o.chimney, timber: true });
    return r;
  }
  // Flachdach-Bungalow mit Carport
  function bungalow(cx, cy, o) {
    const hw = 24, hh = 12, wall = o.wall || '#f2efe9';
    shadow(cx, cy, hw + 6, hh + 4);
    const f = block(cx, cy, hw, hh, 12, { left: wall, right: shade(wall, -.15), top: '#c9c4ba' });
    poly(fq(f.L, f.B, .1, .6, 2, 10), '#8cc8e0', '#5a4a44', .8); poly(fq(f.B, f.R, .2, .45, 3, 10), '#6fa6c2', '#5a4a44', .8);
    poly(fq(f.L, f.B, .7, .82, 0, 9), o.door || '#3b3f47', OUT, .5);
    roofTop(f, 12, '#b5b0a6', .06);
    const cp = lerp(f.B, f.R, .75); line([cp[0] + 6, cp[1] + 9], up([cp[0] + 6, cp[1] + 9], 9), '#6b6f75', 1); line([cp[0] + 18, cp[1] + 3], up([cp[0] + 18, cp[1] + 3], 9), '#6b6f75', 1);
    poly([up(cp, 9.5), up([cp[0] + 6, cp[1] + 9], 9.5), up([cp[0] + 18, cp[1] + 3], 9.5), up([cp[0] + 12, cp[1] - 6], 9.5)], '#9aa1a8', OUT, .5);
    if (o.pool) { poly([[cx - hw - 4, cy + 6], [cx - hw + 6, cy + 11], [cx - hw + 14, cy + 7], [cx - hw + 4, cy + 2]], '#f2efe9'); poly([[cx - hw - 2, cy + 6], [cx - hw + 6, cy + 10], [cx - hw + 12, cy + 7], [cx - hw + 4, cy + 3]], '#4fb6e3'); }
    return { h: 12 + hh + 8 };
  }
  // Scheune (Dorf-Deko)
  function barn(cx, cy, o) {
    const wood = o.wall || '#a0522d';
    shadow(cx, cy, 30, 15);
    const f = shedHall(cx, cy, 24, 16, wood, o.roof || '#5b5f66', 14);
    for (const [A, Z] of [[f.L, f.B], [f.B, f.R]]) for (let u = .1; u < 1; u += .12) line(lerp(A, Z, u), up(lerp(A, Z, u), 16), 'rgba(0,0,0,.12)', .6);
    poly(fq(f.L, f.B, .32, .68, 0, 13), shade(wood, -.25), '#f4efe4', 1); line(lerp(f.L, f.B, .32), up(lerp(f.L, f.B, .68), 13), '#f4efe4', .9); line(lerp(f.L, f.B, .68), up(lerp(f.L, f.B, .32), 13), '#f4efe4', .9);
    hay(cx + 20, cy + 8);
    return { h: 16 + 14 + 14 };
  }
  // Reihenhäuser (Kleinstadt-Deko)
  function rowHouses(cx, cy, o) {
    const n = 3;
    for (let i = n - 1; i >= 0; i--) {
      const d = (i - 1) * 12; gable(cx + d, cy - d / 2, .38, 22 + (i % 2) * 4, WALLS[(o.seed + i * 3) % WALLS.length], ROOFS[(o.seed + i) % ROOFS.length], { door: true });
    }
    return { h: 60 };
  }
  // Ladenhaus: Geschäft unten, Wohnung oben, Satteldach
  function shopHouse(cx, cy, o) {
    const hw = 22, hh = 11, wall = o.col;
    shadow(cx, cy, hw + 6, hh + 4);
    const f = block(cx, cy, hw, hh, 28, { left: wall, right: shade(wall, -.2) });
    poly(fq(f.L, f.B, .08, .92, 2, 11), '#7fc3df', '#f6f1e6', 1.1); poly(fq(f.L, f.B, .42, .58, 0, 10.5), '#4b6a7b');
    awning(f.L, f.B, 13.5, 0, o.awn, .17);
    windows(f.L, f.B, 17, 25, 2, '#9fd2e8'); windows(f.B, f.R, 4, 11, 2, '#7fb7d2'); windows(f.B, f.R, 17, 25, 2, '#7fb7d2');
    poly(fq(f.L, f.B, .15, .85, 13.6, 16), o.awn[0]);
    const uL = up(f.L, 28), uT = up(f.T, 28), uR = up(f.R, 28), uB = up(f.B, 28), rA = up(lerp(uL, uT, .5), 15), rB = up(lerp(uB, uR, .5), 15);
    poly([uT, uR, rB, rA], shade(o.roof || '#8e3331', -.25), OUT); poly([[uL[0] - 2, uL[1] + 1], [uB[0] - 1, uB[1] + 2], rB, rA], o.roof || '#8e3331', OUT); poly([uB, uR, rB], shade(wall, -.2), OUT);
    return { h: 28 + 15 + hh + 4 };
  }
  // Praxis/Apotheke: heller Bau, Vordach, Kreuz-Schild
  function practice(cx, cy, o) {
    const hw = 23, hh = 11.5, wall = o.wall || '#f4f6f8', h = o.h || 24, col = o.sign || '#2f9e5b';
    shadow(cx, cy, hw + 6, hh + 4);
    const f = block(cx, cy, hw, hh, h, { left: wall, right: shade(wall, -.14), top: '#dfe3e6' });
    poly(fq(f.L, f.B, 0, 1, h - 5, h - 2), col); poly(fq(f.B, f.R, 0, 1, h - 5, h - 2), shade(col, -.2));
    poly(fq(f.L, f.B, .06, .5, 2, 11), '#a8d8ec', '#e9edf0', .8); windows(f.L, f.B, 13, 19, 3, '#a8d8ec', '#e9edf0'); windows(f.B, f.R, 4, 11, 2, '#7fb7d2', '#e9edf0'); windows(f.B, f.R, 13, 19, 2, '#7fb7d2', '#e9edf0');
    poly(fq(f.L, f.B, .58, .74, 0, 10), '#cfe6f0', '#7a8087', .6);
    const a = up(lerp(f.L, f.B, .54), 11), b = up(lerp(f.L, f.B, .78), 11);
    poly([a, b, [b[0] - 6, b[1] + 4], [a[0] - 6, a[1] + 4]], '#e9edf0', OUT, .5);
    roofTop(f, h, '#cfd3d6', .08);
    // Leuchtkreuz am Dach
    const p = up(lerp(f.L, f.B, .25), h + 6); ctx.fillStyle = col; ctx.fillRect(p[0] - 1.6, p[1] - 5, 3.2, 10); ctx.fillRect(p[0] - 5, p[1] - 1.6, 10, 3.2);
    line(lerp(up(f.L, h), up(f.B, h), .25), up(lerp(up(f.L, h), up(f.B, h), .25), 1), '#8d939b', 1);
    if (o.plant) { planter(cx - hw * .9, cy + 3); planter(cx - hw * .55, cy + 9); }
    return { h: h + hh + 12 };
  }
  // Kanzlei-Villa: Walmdach, Säulen am Eingang, Messingschild
  function villa(cx, cy, o) {
    const hw = 25, hh = 12.5, h = 30, wall = o.wall || '#f2ead8';
    shadow(cx, cy, hw + 6, hh + 4);
    const f = block(cx, cy, hw, hh, h, { left: wall, right: shade(wall, -.16) });
    windows(f.L, f.B, 5, 13, 3, '#9fd2e8', '#ffffff'); windows(f.L, f.B, 18, 26, 3, '#9fd2e8', '#ffffff');
    windows(f.B, f.R, 5, 13, 2, '#7fb7d2', '#f4efe4'); windows(f.B, f.R, 18, 26, 2, '#7fb7d2', '#f4efe4');
    poly(fq(f.L, f.B, 0, 1, 15, 16.5), shade(wall, -.1)); poly(fq(f.B, f.R, 0, 1, 15, 16.5), shade(wall, -.25));
    // Portikus
    const m = lerp(f.L, f.B, .5), q0 = [m[0] - 7, m[1] + 1], q1 = [m[0] + 5, m[1] + 7];
    for (const k of [0, .5, 1]) { const p = lerp(q0, q1, k); ctx.fillStyle = '#fbf8f0'; ctx.fillRect(p[0] - 1.2, p[1] - 14, 2.4, 14); }
    poly([up(q0, 14), up(q1, 14), up([q1[0] + 6, q1[1] - 3], 14), up([q0[0] + 6, q0[1] - 3], 14)], '#fbf8f0', OUT, .5);
    poly([up(q0, 14), up(q1, 14), up(lerp(q0, q1, .5), 19)], '#efe7d4', OUT, .5);
    poly(fq(f.L, f.B, .46, .56, 0, 11), '#4a2f22', OUT, .5);
    plate(f.L, f.B, .66, 8, '#c9a227');
    hipRoof(f, h, hh + 4, o.roof || '#4d5560', .4);
    return { h: h + hh + 12 };
  }
  // Gasthof: Fachwerk, Biergarten mit Schirmen, Wirtshausschild
  function inn(cx, cy, o) {
    shadow(cx, cy, 34, 17);
    parasol(cx - 30, cy + 8, '#e8473f'); parasol(cx - 18, cy + 14, '#f2f2ee');
    bench(cx - 26, cy + 14, true);
    const r = gable(cx + 3, cy - 2, .72, 30, '#f4ead8', o.roof || '#8e3331', { door: true, chimney: true, timber: true });
    const p = [cx - 18, cy - 8]; line(p, up(p, 6), '#5b3a2a', 1.2); dot(p[0] - 2, p[1] - 3, 3, '#c9a227');
    return r;
  }
  // Bürohaus (Gewerbe): Fensterbänder, Firmenschild, Vordach
  function officeBlock(cx, cy, o) {
    const hw = 27, hh = 13.5, h = o.h || 34, wall = o.wall || '#e9e6df', acc = o.accent || '#2f6fd6';
    shadow(cx, cy, hw + 7, hh + 5);
    const f = block(cx, cy, hw, hh, h, { left: wall, right: shade(wall, -.18), top: '#c9cdd1' });
    for (let y = 5; y < h - 6; y += 9) { poly(fq(f.L, f.B, .06, .94, y, y + 5), '#8cc8e0'); poly(fq(f.B, f.R, .06, .94, y, y + 5), '#5f98b5'); }
    if (o.stair) { poly(fq(f.L, f.B, .78, .9, 0, h), '#a8d8ec', OUT, .5); }
    poly(fq(f.L, f.B, .1, .5, h - 2, h + 5), acc, OUT, .5); line(lerp(up(f.L, h + 1.5), up(f.B, h + 1.5), .16), lerp(up(f.L, h + 1.5), up(f.B, h + 1.5), .44), '#fff', 1.4);
    roofTop(f, h, '#b9bfc4', .08);
    roofStuff(cx, cy, h, hw, o.seed || 1);
    return { h: h + hh + 10 };
  }
  // Autohaus/Reifen: Glasfront mit Autos, Fahnen
  function showroom(cx, cy, o) {
    const hw = 28, hh = 14, h = 20, acc = o.accent || '#e8473f';
    shadow(cx, cy, hw + 8, hh + 5);
    const f = block(cx, cy, hw, hh, h, { left: '#cfe8f5', right: '#a9cfe2', top: '#dfe3e6' });
    for (let u = .1; u < 1; u += .15) { line(lerp(f.L, f.B, u), up(lerp(f.L, f.B, u), h), 'rgba(255,255,255,.7)', .7); line(lerp(f.B, f.R, u), up(lerp(f.B, f.R, u), h), 'rgba(255,255,255,.6)', .7); }
    poly(fq(f.L, f.B, 0, 1, h - 5, h), acc); poly(fq(f.B, f.R, 0, 1, h - 5, h), shade(acc, -.2));
    roofTop(f, h, '#c9cdd1', .06);
    for (const [dx, dy, c] of [[-hw * .75, 6, CAR[(o.seed || 0) % CAR.length]], [-hw * .45, 11, CAR[((o.seed || 0) + 3) % CAR.length]]]) vehicle({ axis: 'y', dir: 1, type: 'car', col: c, fx: o.tx - .45 + dx / 64, fy: o.ty + .35 + dy / 64 });
    for (const k of [0, 1, 2]) { const p = [cx + hw * .4 + k * 6, cy + hh * .9 - k * 3]; line(p, up(p, 22), '#8d939b', .8); poly([up(p, 22), up([p[0] + 5, p[1] + 2], 21), up([p[0] + 5, p[1] + 2], 13), up(p, 14)], k % 2 ? '#fff' : acc); }
    return { h: h + hh + 26 };
  }
  // Großer Markt (Baumarkt/Möbelhaus): flache Halle, große Schrift, Parkplatz
  function bigStore(cx, cy, o) {
    const hw = 32, hh = 16, h = 18, acc = o.accent || '#f2a531';
    shadow(cx, cy, hw + 8, hh + 5);
    const f = block(cx, cy, hw, hh, h, { left: o.wall || '#e8e3d6', right: shade(o.wall || '#e8e3d6', -.2), top: '#b9bfc4' });
    poly(fq(f.L, f.B, 0, 1, 10, h), acc); poly(fq(f.B, f.R, 0, 1, 10, h), shade(acc, -.2));
    poly(fq(f.L, f.B, .36, .64, 0, 9), '#8cc8e0', '#f4f4f0', 1);
    line(lerp(up(f.L, 14), up(f.B, 14), .18), lerp(up(f.L, 14), up(f.B, 14), .82), '#fff', 2.2);
    roofTop(f, h, '#aeb4ba', .06);
    for (let i = 0; i < 4; i++) dot(cx - hw * .9 + i * 5, cy + hh * .7 + i * 2.5, 1, '#f4f4f0');
    return { h: h + hh + 8 };
  }
  // Kühlhaus: weißer Block, Kühlaggregate, Lkw-Rampen
  function coldStore(cx, cy, o) {
    const hw = 28, hh = 14, h = 26;
    shadow(cx, cy, hw + 8, hh + 5);
    const f = block(cx, cy, hw, hh, h, { left: '#f4f6f8', right: '#d9dee3', top: '#e9edf0' });
    for (const [A, Z] of [[f.L, f.B], [f.B, f.R]]) for (let y = 4; y < h; y += 5) line(up(A, y), up(Z, y), 'rgba(0,0,0,.05)', .6);
    for (const u of [.12, .4, .68]) poly(fq(f.B, f.R, u, u + .2, 0, 11), '#5b6b7a', OUT, .5);
    poly(fq(f.L, f.B, .1, .9, h - 7, h - 3), '#4fb6e3');
    roofTop(f, h, '#cfd6dc', .06);
    for (let i = 0; i < 3; i++) { const p = up([cx - 10 + i * 10, cy - 4 + i * 2], h); boxOn(p[0], p[1], 5, 4, '#b9c2ca'); oval(p[0], p[1] - 4, 3, 1.5, '#6b7680'); }
    return { h: h + hh + 10 };
  }
  // Kraftwerk / Solar: Kühlturm oder Solarfeld
  function power(cx, cy, o) {
    if (o.solar) {
      shadow(cx, cy, 30, 14);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const x = cx - 24 + i * 12 - j * 6, y = cy - 6 + i * 3 + j * 6; poly([[x, y], [x + 10, y + 3], [x + 12, y - 2], [x + 2, y - 5]], '#2d4a7a', '#9fb7d9', .5); }
      boxOn(cx + 20, cy + 8, 6, 8, '#dfe3e6');
      return { h: 30 };
    }
    shadow(cx, cy, 34, 16);
    ctx.fillStyle = '#d8d4cc'; ctx.beginPath(); ctx.moveTo(cx - 18, cy + 2); ctx.quadraticCurveTo(cx - 9, cy - 28, cx - 12, cy - 52); ctx.lineTo(cx + 12, cy - 52); ctx.quadraticCurveTo(cx + 9, cy - 28, cx + 18, cy + 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.08)'; ctx.beginPath(); ctx.moveTo(cx + 2, cy + 4); ctx.quadraticCurveTo(cx + 7, cy - 28, cx + 4, cy - 52); ctx.lineTo(cx + 12, cy - 52); ctx.quadraticCurveTo(cx + 9, cy - 28, cx + 18, cy + 2); ctx.closePath(); ctx.fill();
    oval(cx, cy - 52, 12, 4, '#b9b4aa'); oval(cx, cy + 2, 18, 6, 'rgba(0,0,0,.06)');
    const g = block(cx + 22, cy + 8, 12, 6, 14, { left: '#dcd6c9', right: '#bdb6a8', top: '#8d939b' }); void g;
    return { h: 70, chimney: [cx, cy - 56], big: 2 };
  }
  // Klinikum: großer weißer Bau, rotes Kreuz, Hubschrauberlandeplatz
  function hospital(cx, cy, o) {
    const hw = 30, hh = 15, h = 40;
    shadow(cx, cy, hw + 8, hh + 5);
    const f = block(cx, cy, hw, hh, h, { left: '#f4f6f8', right: '#d5dbe0', top: '#c9cdd1' });
    for (let y = 6; y < h - 4; y += 8) { windows(f.L, f.B, y, y + 4.5, 5, '#a8d8ec', '#f4f6f8'); windows(f.B, f.R, y, y + 4.5, 3, '#7fb7d2', '#e1e5e9'); }
    poly(fq(f.L, f.B, .4, .6, 0, 9), '#8cc8e0', '#e8473f', 1.2);
    roofTop(f, h, '#b9bfc4', .06);
    const c = up([cx, cy], h); oval(c[0], c[1], 11, 5.5, '#5b6b7a'); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(c[0], c[1], 8.5, 4.2, 0, 0, 6.2832); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = '700 7px Nunito, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('H', c[0], c[1] + 2.5);
    const p = up(lerp(f.L, f.B, .2), h - 10); ctx.fillStyle = '#e8473f'; ctx.fillRect(p[0] - 1.8, p[1] - 5, 3.6, 10); ctx.fillRect(p[0] - 5, p[1] - 1.8, 10, 3.6);
    return { h: h + hh + 8 };
  }
  // Spedition: Halle mit Rampen und Lkw
  function depot(cx, cy, o) {
    const r = warehouse(cx, cy, o);
    const tr = (fx, fy) => { const p = iso(fx, fy); boxOn(p[0], p[1], 7, 10, '#f4f4f0'); boxOn(p[0] + 8, p[1] + 4, 4, 7, o.band || '#2f6fd6'); };
    if (o.tx !== undefined) tr(o.tx - .25, o.ty + .45);
    return r;
  }

  /* ---------- See, Boote und Konzerne ---------- */
  function drawLake(x, y) {
    const [cx, cy] = iso(x, y), T = [cx, cy - TH], R = [cx + TW, cy], B = [cx, cy + TH], L = [cx - TW, cy], ctr = [cx, cy];
    const col = ((x + y) & 1) ? C.water : C.water2; poly([T, R, B, L], col, col, .7);
    // Ufer: Sandstreifen und flaches Wasser, wo Land angrenzt
    const edge = (nx, ny, A, Z) => { if (isWater(nx, ny) || !inMap(nx, ny)) return; poly([A, Z, lerp(Z, ctr, .22), lerp(A, ctr, .22)], '#e3d39c'); poly([lerp(A, ctr, .22), lerp(Z, ctr, .22), lerp(Z, ctr, .34), lerp(A, ctr, .34)], 'rgba(150,215,235,.8)'); };
    edge(x - 1, y, L, T); edge(x, y - 1, T, R); edge(x + 1, y, R, B); edge(x, y + 1, B, L);
  }
  function boat(cx, cy, k) {
    const s = k % 3 === 0, col = ['#ffffff', '#e8473f', '#2f6fd6', '#f2c230'][k % 4];
    oval(cx + 1, cy + 2, 10, 3.5, 'rgba(20,60,90,.25)');
    poly([[cx - 10, cy - 2], [cx + 8, cy + 3], [cx + 11, cy - 1], [cx - 7, cy - 5]], col, OUT, .6);
    poly([[cx - 10, cy - 2], [cx + 8, cy + 3], [cx + 7, cy + 5], [cx - 9, cy + 1]], shade(col, -.25), OUT, .5);
    if (s) { line([cx, cy - 2], [cx, cy - 24], '#6b6f75', 1); poly([[cx + .5, cy - 23], [cx + .5, cy - 4], [cx + 11, cy - 5]], '#fbfaf6', OUT, .5); poly([[cx - .5, cy - 20], [cx - .5, cy - 5], [cx - 7, cy - 6]], '#f2efe6', OUT, .5); }
    else poly([[cx - 3, cy - 3], [cx + 3, cy - 1], [cx + 3, cy - 6], [cx - 3, cy - 8]], '#f4f4f0', OUT, .5);
  }
  function jetty(x, y, ax) { // Steg ins Wasser
    const a = ax ? tp(x, y, -.5, -.08) : tp(x, y, -.08, -.5), b = ax ? tp(x, y, .5, -.08) : tp(x, y, -.08, .5), c = ax ? tp(x, y, .5, .08) : tp(x, y, .08, .5), d = ax ? tp(x, y, -.5, .08) : tp(x, y, .08, -.5);
    for (const p of [a, b, c, d]) line(p, [p[0], p[1] + 5], '#6b4a2a', 1.2);
    poly([a, b, c, d], '#a8784a', OUT, .5);
    for (let i = 1; i < 8; i++) line(lerp(a, b, i / 8), lerp(d, c, i / 8), 'rgba(0,0,0,.15)', .5);
  }
  // Bootshaus/Segelschule/Strandbad: Holzhaus mit Steg und Boot
  function boathouse(cx, cy, o) {
    shadow(cx, cy, 28, 13);
    const r = gable(cx - 4, cy - 2, .56, 18, o.wall || '#cfa77a', o.roof || '#3f5a6b', { door: true });
    poly(fq(lerp([cx - 4 - 17, cy - 2], [cx - 4, cy - 2 + 8.4], 0), lerp([cx - 4 - 17, cy - 2], [cx - 4, cy - 2 + 8.4], 1), .1, .9, 12, 15), '#fff');
    if (o.flags) for (let i = 0; i < 3; i++) { const p = [cx + 14 + i * 6, cy + 6 - i * 3]; line(p, up(p, 18), '#8d939b', .8); poly([up(p, 18), [p[0] + 6, p[1] - 16], up(p, 14)], ['#e8473f', '#f2c230', '#2f6fd6'][i]); }
    if (o.umbrellas) { parasol(cx + 16, cy + 6, '#e8473f'); parasol(cx + 24, cy + 1, '#f2c230'); parasol(cx + 8, cy + 11, '#2f6fd6'); }
    return r;
  }
  function camping(cx, cy, o) {
    shadow(cx, cy, 28, 12);
    const tent = (x, y, col) => { poly([[x - 7, y], [x, y - 9], [x + 3, y + 3]], col, OUT, .5); poly([[x, y - 9], [x + 7, y - 3], [x + 3, y + 3]], shade(col, -.25), OUT, .5); };
    tent(cx - 16, cy + 4, '#3aa365'); tent(cx - 4, cy + 10, '#f2a531'); tent(cx + 10, cy + 2, '#2f6fd6');
    const v = block(cx + 4, cy - 10, 10, 5, 9, { left: '#f4f4f0', right: '#dcdcd6', top: '#e9e9e4' }); poly(fq(v.L, v.B, .2, .8, 3, 7), '#8cc8e0');
    boxOn(cx - 14, cy - 8, 6, 8, '#a8784a'); parasol(cx + 18, cy + 10, '#e8473f');
    return { h: 30 };
  }
  // Konzerne: großer Bau über drei mal drei Kacheln
  function corpBuilding(c, cx, cy, h) {
    const n = String(c.name).toLowerCase(), look = c.look || (/möbel|einricht|wohn/.test(n) ? 'store' : /versand|logist|handel|paket/.test(n) ? 'tower' : /motor|auto|werk|chemie|stahl/.test(n) ? 'plant' : 'campus');
    const acc = c.color || ['#3aa365', '#e8473f', '#8d4bd1', '#ff8a3d', '#2f6fd6'][h % 5];
    oval(cx + 10, cy + 8, 92, 44, 'rgba(25,55,15,.18)');
    if (look === 'store') {
      const f = block(cx, cy - 6, 70, 35, 30, { left: shade(acc, .1), right: shade(acc, -.12), top: '#c9cdd1' });
      poly(fq(f.L, f.B, 0, 1, 22, 30), '#f2c230'); poly(fq(f.B, f.R, 0, 1, 22, 30), '#d9ad20');
      poly(fq(f.L, f.B, .4, .6, 0, 12), '#8cc8e0', '#fff', 1.2);
      line(lerp(up(f.L, 26), up(f.B, 26), .15), lerp(up(f.L, 26), up(f.B, 26), .85), '#fff', 3);
      roofTop(f, 30, '#aeb4ba', .05);
      for (let i = 0; i < 6; i++) vehicle({ axis: 'y', dir: 1, type: 'car', col: CAR[(h + i) % CAR.length], fx: c.x - 1.1 + (i % 3) * .3, fy: c.y + 1.1 + Math.floor(i / 3) * .35 });
      return { h: 30 + 35 + 10 };
    }
    if (look === 'tower') {
      const wf = block(cx + 30, cy + 14, 44, 22, 22, { left: '#e9e6df', right: '#cfcac0', top: '#b9bfc4' });
      for (let u = .1; u < .95; u += .16) poly(fq(wf.B, wf.R, u, u + .1, 0, 14), '#d5d9de', OUT, .5);
      poly(fq(wf.L, wf.B, 0, 1, 16, 22), acc);
      roofTop(wf, 22, '#aeb4ba', .05);
      const r = tower(cx - 22, cy - 10, { h: 150, col: '#dfe7ee', style: 'glass', seed: h, cols: 5, hw: 30, accent: acc });
      return { h: r.h + 10 };
    }
    if (look === 'plant') {
      const r = factory(cx, cy, { size: 6, wall: '#e6e2da' });
      factory(cx + 34, cy + 20, { size: 3, wall: '#dcd6c9' });
      return { h: r.h + 20, chimney: r.chimney };
    }
    // Tech-Campus: drei bunte Glasbauten um einen Platz, Dachgarten, großes Schild
    oval(cx, cy + 6, 40, 20, '#d9d3c4');
    const g1 = block(cx - 34, cy - 4, 24, 12, 44, { left: '#9fd2e8', right: '#6fa6c2', top: '#e9ecef' });
    for (let y = 8; y < 44; y += 8) { line(up(g1.L, y), up(g1.B, y), 'rgba(255,255,255,.6)', .7); line(up(g1.B, y), up(g1.R, y), 'rgba(255,255,255,.5)', .7); }
    poly(fq(g1.L, g1.B, 0, 1, 40, 44), acc);
    const g2 = block(cx + 30, cy - 18, 26, 13, 34, { left: '#f4f6f8', right: '#d5dbe0', top: '#8ac443' });
    for (let y = 6; y < 32; y += 7) { poly(fq(g2.L, g2.B, .05, .95, y, y + 4), '#8cc8e0'); poly(fq(g2.B, g2.R, .05, .95, y, y + 4), '#5f98b5'); }
    for (let i = 0; i < 4; i++) dot(cx + 22 + i * 5, cy - 52 - i * 1.5, 3, '#5aa83a');
    const g3 = block(cx + 6, cy + 22, 30, 15, 20, { left: shade(acc, .25), right: shade(acc, .05), top: '#e9ecef' });
    poly(fq(g3.L, g3.B, .08, .92, 3, 15), '#cfe8f5', '#fff', .8); poly(fq(g3.B, g3.R, .08, .92, 3, 15), '#a9cfe2', '#fff', .8);
    // bunte Buchstaben-Skulptur vor dem Eingang
    ['#e8473f', '#f2c230', '#3aa365', '#2f6fd6'].forEach((col, i) => boxOn(cx - 48 + i * 7, cy + 26 + i * 3.5, 3, 7 + (i % 2) * 3, col));
    return { h: 44 + 12 + 14 };
  }

  /* ---------- Natur und Straßenmöbel ---------- */
  function tree(cx, cy, k, t, type, sc) {
    const s = (sc || 1) * (.78 + (k % 5) * .07), sw = RM.matches ? 0 : Math.sin(t / 900 + k) * .9;
    oval(cx + 6 * s, cy + 2, 9 * s, 3.6 * s, 'rgba(25,55,15,.22)');
    if (type === 'palm') {
      const top = [cx + 3 * s + sw, cy - 26 * s];
      ctx.strokeStyle = '#8a6a48'; ctx.lineWidth = 2.4 * s; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo(cx - 2 * s, cy - 14 * s, top[0], top[1]); ctx.stroke();
      for (let i = 0; i < 7; i++) {
        const a = i / 7 * 6.283 + k, dx = Math.cos(a) * 12 * s, dy = Math.sin(a) * 5 * s;
        poly([top, [top[0] + dx * .5, top[1] + dy * .5 - 4 * s], [top[0] + dx, top[1] + dy + 3 * s], [top[0] + dx * .55, top[1] + dy * .5 + 1]], i % 2 ? '#4fa63a' : '#63bd45');
      }
      dot(top[0], top[1], 1.8 * s, '#7a5a34');
      return;
    }
    const g = k % 3 === 0 ? '#5fb23c' : k % 3 === 1 ? '#78c244' : '#4f9e3a';
    if (type === 'pine') {
      ctx.fillStyle = '#6b4630'; ctx.fillRect(cx - 1.4 * s, cy - 6 * s, 2.8 * s, 6 * s);
      for (let i = 0; i < 3; i++) {
        const y = cy - 5 * s - i * 7 * s, w = (10 - i * 2.5) * s, hgt = 12 * s, x = cx + sw * (i + 1) / 3;
        poly([[x - w, y], [x, y + 2.5 * s], [x, y - hgt]], shade(g, .12)); poly([[x, y + 2.5 * s], [x + w, y], [x, y - hgt]], shade(g, -.2));
      }
      return;
    }
    // runder Low-Poly-Baum
    const Ht = 9 * s, r = 10 * s, x = cx + sw, y = cy - Ht - r * .85;
    ctx.fillStyle = '#6b4630'; ctx.fillRect(cx - 1.5 * s, cy - Ht - 2, 3 * s, Ht + 2);
    const f = [.28, .16, -.04, -.22, -.14, .06, .22];
    for (let i = 0; i < 7; i++) {
      const a0 = -1.5708 + i / 7 * 6.2832, a1 = a0 + 6.2832 / 7;
      poly([[x, y], [x + Math.cos(a0) * r, y + Math.sin(a0) * r * .95], [x + Math.cos(a1) * r, y + Math.sin(a1) * r * .95]], shade(g, f[i]));
    }
    poly([[x - r * .25, y - r * .55], [x + r * .2, y - r * .3], [x - r * .05, y + r * .05]], shade(g, .32));
  }
  function bush(cx, cy, k) { const g = k % 2 ? '#5aa83a' : '#6cb944'; oval(cx + 2, cy + 1, 5, 2, 'rgba(25,55,15,.2)'); dot(cx - 2, cy - 2, 3.4, shade(g, -.1)); dot(cx + 2, cy - 2.5, 3.2, g); dot(cx, cy - 4.5, 2.6, shade(g, .18)); }
  function flowers(cx, cy, k) { for (let i = 0; i < 5; i++) dot(cx + ((k * 7 + i * 5) % 11) - 5, cy + ((k * 3 + i * 7) % 6) - 3, 1.1, ['#ff6b8a', '#ffd23f', '#fff', '#c77dff'][(k + i) % 4]); }
  function lamp(x, y) { line([x, y], [x, y - 17], '#4b5058', 1.2); line([x, y - 17], [x + 3, y - 18], '#4b5058', 1.2); dot(x + 3.4, y - 17.2, 1.6, '#fff4c2'); }
  function bench(x, y, alongX) { const d = alongX ? [4, 2] : [-4, 2]; line([x - d[0], y - d[1] - 2], [x + d[0], y + d[1] - 2], '#8a5a33', 2.2); line([x - d[0], y - d[1] - 4.5], [x + d[0], y + d[1] - 4.5], '#a06a3c', 1.4); }
  function trafficLight(x, y, phase) {
    line([x, y], [x, y - 19], '#3b3f47', 1.3);
    ctx.fillStyle = '#2a2d33'; ctx.fillRect(x - 2, y - 27, 4, 9);
    const on = ['#ff4b3e', '#ffc93a', '#3ddc6b'];
    for (let i = 0; i < 3; i++) dot(x, y - 25.4 + i * 2.8, 1, i === phase ? on[i] : '#555a61');
  }
  function busStop(x, y, side) {
    const s = side ? 1 : -1;
    poly([[x - 7 * s, y - 3], [x + 7 * s, y + 4], [x + 7 * s, y - 10], [x - 7 * s, y - 17]], 'rgba(190,225,240,.7)', '#5b6067', .8);
    poly([[x - 8 * s, y - 17], [x + 8 * s, y - 9], [x + 10 * s, y - 11], [x - 6 * s, y - 19]], '#2f6fd6');
    line([x + 9 * s, y + 3], [x + 9 * s, y - 14], '#3b3f47', 1); dot(x + 9 * s, y - 15, 2.4, '#f2c230');
  }
  function fenceEdge(A, Z) {
    const n = 5;
    for (let i = 0; i <= n; i++) { const p = lerp(A, Z, i / n); line(p, up(p, 5), '#f4efe4', 1); }
    line(up(A, 4), up(Z, 4), '#f4efe4', .9); line(up(A, 2), up(Z, 2), '#e2dccd', .8);
  }
  function fountain(cx, cy, t) {
    oval(cx, cy + 1, 19, 9.5, '#b9b2a2'); oval(cx, cy, 18, 9, '#d9d2c1'); oval(cx, cy - 1, 15, 7.5, '#d0c8b6'); oval(cx, cy - .5, 13.5, 6.6, C.water);
    const sh = RM.matches ? 0 : t / 400;
    ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = .8;
    for (let i = 0; i < 2; i++) { const r = ((sh + i * .5) % 1); ctx.beginPath(); ctx.ellipse(cx, cy - .5, 4 + r * 9, (4 + r * 9) / 2, 0, 0, 6.28); ctx.stroke(); }
    ctx.fillStyle = '#cfc7b4'; ctx.fillRect(cx - 2, cy - 9, 4, 9); oval(cx, cy - 9, 5, 2.4, '#e2dccd');
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * 6.283, ph = RM.matches ? .5 : ((t / 700 + i * .13) % 1);
      const px = cx + Math.cos(a) * 9 * ph, py = cy - 10 - Math.sin(ph * 3.14) * 9 + Math.sin(a) * 4 * ph + ph * 8;
      dot(px, py, 1.1, 'rgba(225,245,255,.95)');
    }
    dot(cx, cy - 13, 1.6, 'rgba(225,245,255,.95)');
  }
  function person(x, y, p, t) {
    const ph = RM.matches ? 0 : Math.sin(t / 120 + p.k), s = .9;
    line([x - 1, y], [x - 1 + ph * .8, y - 4 * s], '#2b3140', 1.2); line([x + 1, y], [x + 1 - ph * .8, y - 4 * s], '#2b3140', 1.2);
    ctx.fillStyle = p.shirt; ctx.fillRect(x - 2, y - 9 * s, 4, 5.5 * s);
    dot(x, y - 10.6 * s, 1.9, p.skin); dot(x, y - 11.6 * s, 1.4, p.hair);
  }
  function flag(x, y, col, t) {
    line([x, y], [x, y - 26], '#4b4f57', 1.5);
    const w = RM.matches ? 0 : Math.sin(t / 250 + x) * 1.6;
    poly([[x, y - 26], [x + 13, y - 22 + w], [x, y - 17]], col, OUT);
  }
  function puff(x, y, t, k, big) {
    if (RM.matches) return;
    const b = big || 1;
    for (let i = 0; i < 3 + b; i++) { const ph = ((t / 2200 + i / (3 + b) + k * .13) % 1); dot(x + ph * 6 * b, y - ph * 18 * b, (2 + ph * 4) * b, `rgba(240,240,240,${.6 * (1 - ph)})`); }
  }
  function vehicle(c) {
    if (c.type === 'fvan') { firmVan(c); return; }
    const ax = c.axis === 'x', d = c.dir, t = c.type;
    const L = t === 'bus' ? .66 : t === 'van' ? .42 : .34, Wd = t === 'bus' ? .2 : .17, hgt = t === 'bus' ? 11 : t === 'van' ? 8 : 4.5;
    const pt = (u, v) => ax ? iso(c.fx + u, c.fy + v) : iso(c.fx + v, c.fy + u);
    const cs = [pt(-L / 2, -Wd / 2), pt(L / 2, -Wd / 2), pt(L / 2, Wd / 2), pt(-L / 2, Wd / 2)];
    poly(cs.map(p => [p[0] + 2, p[1] + 2]), 'rgba(0,0,0,.2)');
    const faces = [[0, 1], [1, 2], [2, 3], [3, 0]].map(([i, j]) => ({ i, j, y: (cs[i][1] + cs[j][1]) / 2 })).sort((a, b) => a.y - b.y);
    for (const f of faces) {
      const a = cs[f.i], b = cs[f.j];
      poly([a, b, up(b, hgt), up(a, hgt)], shade(c.col, -.25), OUT, .6);
      const long = f.i === 0 || f.i === 2;
      if (t === 'bus' && long) poly([lerp(up(a, hgt * .5), up(b, hgt * .5), .06), lerp(up(a, hgt * .5), up(b, hgt * .5), .94), lerp(up(a, hgt * .88), up(b, hgt * .88), .94), lerp(up(a, hgt * .88), up(b, hgt * .88), .06)], '#bfe3f2');
      if (t === 'van' && !long) poly([lerp(up(a, hgt * .5), up(b, hgt * .5), .15), lerp(up(a, hgt * .5), up(b, hgt * .5), .85), lerp(up(a, hgt * .85), up(b, hgt * .85), .85), lerp(up(a, hgt * .85), up(b, hgt * .85), .15)], '#bfe3f2');
    }
    poly(cs.map(p => up(p, hgt)), t === 'bus' ? shade(c.col, .1) : c.col, OUT, .6);
    if (t === 'car') {
      const o = -L * .08 * d;
      poly([pt(o - L * .18, -Wd * .42), pt(o + L * .18, -Wd * .42), pt(o + L * .18, Wd * .42), pt(o - L * .18, Wd * .42)].map(p => up(p, hgt + 3.5)), '#cfe8f5', OUT, .5);
    }
    if (t === 'van') poly([pt(-L * .45 * d, -Wd * .4), pt(-L * .05 * d, -Wd * .4), pt(-L * .05 * d, Wd * .4), pt(-L * .45 * d, Wd * .4)].map(p => up(p, hgt + .5)), '#f4f4f0');
  }


  // Firmenwagen: etwas größer, in Firmenfarbe, weißes Dach mit Logo, Warnblinker beim Parken
  function firmVan(c) {
    const ax = c.axis === 'x', d = c.dir, L = .44, Wd = .19, hgt = 9;
    const pt = (u, v) => ax ? iso(c.fx + u, c.fy + v) : iso(c.fx + v, c.fy + u);
    const cs = [pt(-L / 2, -Wd / 2), pt(L / 2, -Wd / 2), pt(L / 2, Wd / 2), pt(-L / 2, Wd / 2)];
    poly(cs.map(p => [p[0] + 2, p[1] + 2]), 'rgba(0,0,0,.22)');
    const faces = [[0, 1], [1, 2], [2, 3], [3, 0]].map(([i, j]) => ({ i, j, y: (cs[i][1] + cs[j][1]) / 2 })).sort((a, b) => a.y - b.y);
    for (const f of faces) {
      const a = cs[f.i], b = cs[f.j], long = f.i === 0 || f.i === 2;
      poly([a, b, up(b, hgt), up(a, hgt)], shade(c.col, -.22), OUT, .6);
      if (long) poly([lerp(up(a, 2), up(b, 2), .04), lerp(up(a, 2), up(b, 2), .96), lerp(up(a, 4), up(b, 4), .96), lerp(up(a, 4), up(b, 4), .04)], '#fff');
      else {
        const front = (f.i === 1) === (d > 0);
        poly([lerp(up(a, hgt * .5), up(b, hgt * .5), .12), lerp(up(a, hgt * .5), up(b, hgt * .5), .88), lerp(up(a, hgt * .88), up(b, hgt * .88), .88), lerp(up(a, hgt * .88), up(b, hgt * .88), .12)], front ? '#bfe3f2' : shade(c.col, -.35));
      }
    }
    const top = cs.map(p => up(p, hgt)); poly(top, '#f7f7f4', OUT, .6);
    const ctr = up(pt(0, 0), hgt);
    if (c.logo && window.BCLogos) window.BCLogos.draw(ctx, c.logo, c.col, ctr[0], ctr[1], 9);
    else dot(ctr[0], ctr[1], 3, c.col);
    if (c.parked && !RM.matches && Math.floor(performance.now() / 450) % 2) for (const p of [cs[0], cs[1], cs[2], cs[3]]) dot(p[0], p[1] - hgt * .45, 1.3, '#ffb020');
  }

  /* ---------- Land, Gewerbe, Industrie ---------- */
  function cylinder(x, y, r, h, col, top) {
    oval(x, y, r, r / 2, shade(col, -.18)); ctx.fillStyle = shade(col, -.08); ctx.fillRect(x - r, y - h, r * 2, h);
    ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(x - r * .6, y - h, r * .35, h);
    oval(x, y - h, r, r / 2, top || shade(col, .14));
  }
  function shedHall(cx, cy, hw, h, wall, roof, rise) {
    const f = block(cx, cy, hw, hw / 2, h, { left: wall, right: shade(wall, -.2) });
    const uL = up(f.L, h), uT = up(f.T, h), uR = up(f.R, h), uB = up(f.B, h);
    const rA = up(lerp(uL, uT, .5), rise), rB = up(lerp(uB, uR, .5), rise);
    poly([uT, uR, rB, rA], shade(roof, -.22), OUT);
    poly([[uL[0] - 2, uL[1] + 1], [uB[0] - 1, uB[1] + 2], rB, rA], roof, OUT);
    poly([uB, uR, rB], shade(wall, -.2), OUT);
    return f;
  }
  function rollDoor(A, Z, u0, u1, h) {
    poly(fq(A, Z, u0, u1, 0, h), '#d5d9de', OUT, .6);
    for (let i = 2.5; i < h; i += 2.5) line(up(lerp(A, Z, u0), i), up(lerp(A, Z, u1), i), 'rgba(0,0,0,.13)', .6);
  }
  function hay(x, y) { oval(x + 2, y + 1, 4.5, 2, 'rgba(25,55,15,.2)'); cylinder(x, y, 3.6, 4.5, '#d9b54e', '#efd47a'); }
  function sheep(x, y, k) { oval(x + 1, y + 1, 4, 1.6, 'rgba(25,55,15,.2)'); line([x - 2, y], [x - 2, y - 2.5], '#333', .9); line([x + 2, y], [x + 2, y - 2.5], '#333', .9); oval(x, y - 4, 4.2, 3, '#f6f3ec'); dot(x + (k & 1 ? 4 : -4), y - 5, 1.7, '#3b3633'); }
  function cow(x, y, k) { oval(x + 1, y + 1, 5, 1.8, 'rgba(25,55,15,.2)'); line([x - 3, y], [x - 3, y - 3], '#333', 1); line([x + 3, y], [x + 3, y - 3], '#333', 1); oval(x, y - 5, 5.2, 3, '#fbfaf6'); dot(x - 1.5, y - 5.5, 1.4, '#2d2a28'); dot(x + 2, y - 4.6, 1.1, '#2d2a28'); dot(x + (k & 1 ? 5.5 : -5.5), y - 6, 1.9, '#2d2a28'); }
  function tradeOf(name) {
    const n = String(name).toLowerCase();
    return /schrein|tischler|holz|zimmer|säge/.test(n) ? 'wood' : /kfz|auto|reifen|werkstatt|landmasch|motor/.test(n) ? 'tires'
      : /dach|bau|maurer|fliesen|stein/.test(n) ? 'bricks' : /bäck|back|metzg|konditor|café|cafe/.test(n) ? 'bake' : /gärtn|garten|blume|baumschul/.test(n) ? 'garden' : 'van';
  }
  const TRADE_COL = { wood: '#8a5a33', tires: '#e8473f', bricks: '#d0782f', bake: '#f2a531', garden: '#3aa365', van: '#2f6fd6' };
  function workshop(cx, cy, o) {
    const s = o.size || 1, hw = 23 + s * 3, trade = tradeOf(o.name), sign = TRADE_COL[trade];
    shadow(cx, cy, hw + 7, hw / 2 + 4);
    const wall = trade === 'wood' ? '#d9b07a' : trade === 'bake' ? '#f6ead2' : o.wall;
    const f = shedHall(cx, cy, hw, 17, wall, trade === 'wood' ? '#7a4a2a' : '#6d737b', 8);
    rollDoor(f.B, f.R, .12, .56, 13);
    windows(lerp(f.B, f.R, .62), f.R, 5, 12, 1, '#7fb7d2');
    windows(f.L, lerp(f.L, f.B, .55), 5, 11, 2, '#9fd2e8');
    poly(fq(f.L, f.B, .64, .78, 0, 11), '#5b3a2a', OUT, .5);
    poly(fq(f.L, f.B, .1, .9, 12.5, 16.5), sign, OUT, .6);
    line(lerp(up(f.L, 14.5), up(f.B, 14.5), .22), lerp(up(f.L, 14.5), up(f.B, 14.5), .78), '#fff', 1.3);
    if (trade === 'bake') awning(lerp(f.L, f.B, .05), lerp(f.L, f.B, .58), 12, 0, ['#f2a531', '#fff'], .14);
    // Gewerk vor der Tür
    const px = cx - hw * .55, py = cy + hw * .42;
    if (trade === 'wood') for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - i; j++) { const x = px + j * 4.4 + i * 2.2, y = py - i * 3.4; oval(x, y, 2.4, 2.4, '#a06a3c'); oval(x, y, 1.3, 1.3, '#d9b07a'); }
    else if (trade === 'tires') { for (let i = 0; i < 3; i++) { oval(px, py - i * 2.2, 3.6, 1.8, '#2b2d31'); oval(px, py - i * 2.2 - .6, 1.6, .8, '#6b6f75'); } }
    else if (trade === 'bricks') { boxOn(px, py, 4, 4, '#c4623d'); boxOn(px + 7, py + 2, 4, 3, '#b4b8bd'); }
    else if (trade === 'garden') { for (let i = 0; i < 4; i++) bush(px + i * 4, py + (i % 2) * 2, i); }
    else if (trade === 'bake') bench(px, py, true);
    if (o.tx !== undefined && (trade === 'van' || trade === 'tires' || trade === 'bricks')) vehicle({ axis: 'y', dir: 1, type: trade === 'tires' ? 'car' : 'van', col: trade === 'van' ? sign : pick(CAR, (o.seed % 7) / 7), fx: o.tx + .36, fy: o.ty + .16 });
    return { h: 17 + 8 + hw / 2 + 6 };
  }
  function farm(cx, cy, o) {
    shadow(cx, cy, 36, 17);
    cylinder(cx - 21, cy - 5, 5, 30, '#c9ced3', '#9aa1a8'); oval(cx - 21, cy - 35, 5, 3.4, '#b5bcc2');
    const f = shedHall(cx - 3, cy - 3, 18, 15, '#b8463a', '#5b5f66', 11);
    const A = lerp(f.B, f.R, .3), Z = lerp(f.B, f.R, .72);
    poly(fq(f.B, f.R, .3, .72, 0, 11), '#8a3229', '#f4efe4', 1);
    line(A, up(Z, 11), '#f4efe4', 1); line(Z, up(A, 11), '#f4efe4', 1);
    gable(cx + 15, cy + 7, .4, 16, '#f3e3b3', '#8e3331', { door: true });
    hay(cx - 20, cy + 9); hay(cx - 12, cy + 12);
    return { h: 50 };
  }
  function warehouse(cx, cy, o) {
    const s = o.size || 2, hw = 22 + s * 4, h = 16 + s * 3, wall = o.col || '#dfe3e6';
    shadow(cx, cy, hw + 8, hw / 2 + 5);
    const f = block(cx, cy, hw, hw / 2, h, { left: wall, right: shade(wall, -.2), top: '#a9aeb4' });
    for (const [A, Z] of [[f.L, f.B], [f.B, f.R]]) for (let u = .1; u < 1; u += .1) line(lerp(A, Z, u), up(lerp(A, Z, u), h), 'rgba(0,0,0,.07)', .6);
    rollDoor(f.B, f.R, .08, .3, 12); rollDoor(f.B, f.R, .38, .6, 12); rollDoor(f.B, f.R, .68, .9, 12);
    poly(fq(f.L, f.B, 0, 1, h - 5, h - 2), o.band || '#2f6fd6'); poly(fq(f.B, f.R, 0, 1, h - 5, h - 2), shade(o.band || '#2f6fd6', -.2));
    windows(f.L, f.B, 4, 10, 4, '#9fd2e8', '#e9edf0'); roofTop(f, h, '#bfc4c9', .1);
    if (o.tx !== undefined) vehicle({ axis: 'x', dir: 1, type: 'van', col: '#f4f4f0', fx: o.tx + .3, fy: o.ty + .44 });
    return { h: h + hw / 2 + 6 };
  }
  function factory(cx, cy, o) {
    const s = o.size || 3, hw = 24 + s * 3, hh = hw / 2, h = 20 + s * 2, wall = o.wall || '#dcd6c9';
    shadow(cx, cy, hw + 12, hh + 7);
    const chx = cx + hw * .35, chy = cy - hh * .9;
    cylinder(chx, chy, 4.2, 66, '#b9573f', '#6d3427');
    ctx.fillStyle = '#f4efe4'; ctx.fillRect(chx - 4.2, chy - 56, 8.4, 3); ctx.fillRect(chx - 4.2, chy - 46, 8.4, 3);
    const f = block(cx, cy, hw, hh, h, { left: wall, right: shade(wall, -.2), top: '#8d939b' });
    poly(fq(f.L, f.B, .05, .95, 11, 17), '#8fc4dc'); for (let u = .15; u < .95; u += .1) line(up(lerp(f.L, f.B, u), 11), up(lerp(f.L, f.B, u), 17), 'rgba(255,255,255,.5)', .6);
    rollDoor(f.B, f.R, .1, .36, 13); rollDoor(f.B, f.R, .46, .72, 13);
    const uL = up(f.L, h), uT = up(f.T, h), uR = up(f.R, h), uB = up(f.B, h);
    for (let i = 3; i >= 0; i--) {
      const p0 = lerp(uL, uT, i / 4), p1 = lerp(uL, uT, (i + 1) / 4), q0 = lerp(uB, uR, i / 4), q1 = lerp(uB, uR, (i + 1) / 4);
      poly([p1, q1, up(q1, 8), up(p1, 8)], '#9fd2e8', OUT, .5);
      poly([p0, q0, up(q1, 8), up(p1, 8)], '#9aa1a8', OUT, .5);
    }
    cylinder(cx + hw * .85, cy + 3, 5.5, 18, '#eef0f2'); cylinder(cx + hw * .62, cy + 9, 5.5, 18, '#eef0f2');
    return { h: 80, chimney: [chx, chy - 68] };
  }
  function tanks(cx, cy) { shadow(cx, cy, 26, 12); cylinder(cx - 10, cy - 3, 9, 24, '#eef0f2'); cylinder(cx + 10, cy + 3, 8, 20, '#e2e6ea'); line([cx - 10, cy - 18], [cx + 10, cy - 14], '#8d939b', 2); }
  function containers(cx, cy, seed) {
    const r = rng(seed + 5), cols = ['#e8473f', '#2f6fd6', '#3aa365', '#f2a531', '#8d4bd1', '#7ec8e3'];
    for (const [dx, dy] of [[-12, -4], [8, -6], [-2, 4], [14, 4]]) { const n = 1 + Math.floor(r() * 3); for (let i = 0; i < n; i++) { const c = pick(cols, r()); block(cx + dx, cy + dy - i * 6, 9, 4.5, 6, { left: c, right: shade(c, -.22), top: shade(c, .15) }); } }
  }

  /* ---------- Firmengebäude: 5 Ausbaustufen ---------- */
  function dish(x, y) { line([x, y], [x, y - 5], '#7a7f86', 1.2); ctx.save(); ctx.translate(x, y - 7); ctx.rotate(-.5); oval(0, 0, 5, 3, '#f4f4f0'); oval(.6, .3, 3.6, 2, '#d7dade'); ctx.restore(); line([x, y - 7], [x + 3, y - 10], '#7a7f86', .8); }
  function antenna(x, y, h, t) { line([x, y], [x, y - h], '#5b6067', 1); line([x - 2, y - h * .6], [x + 2, y - h * .6], '#5b6067', .8); dot(x, y - h, 1.4, (RM.matches || Math.floor(t / 600) % 2) ? '#ff4b3e' : '#7a2a24'); }
  function parasol(x, y, col) { line([x, y], [x, y - 10], '#6b6f75', 1); poly([[x - 7, y - 9], [x, y - 13], [x + 7, y - 9], [x, y - 7]], col, OUT, .5); }
  function planter(x, y) { boxOn(x, y, 2.4, 2, '#8a5a33'); dot(x, y - 4, 2.6, '#5aa83a'); }
  function neon(x, y, col, t) {
    const a = RM.matches ? 1 : .75 + .25 * Math.sin(t / 300);
    line([x - 6, y], [x - 6, y - 7], '#5b6067', 1); line([x + 6, y + 3], [x + 6, y - 4], '#5b6067', 1);
    ctx.save(); ctx.globalAlpha = a; ctx.shadowColor = col; ctx.shadowBlur = 8;
    poly([[x - 10, y - 6], [x + 10, y + 4], [x + 10, y - 6], [x - 10, y - 16]], col, '#fff', 1.2); ctx.restore();
    line([x - 6, y - 9], [x + 6, y - 3], '#fff', 1.4);
  }
  function crane(cx, cy, h, t, col) {
    const x = cx, y = cy;
    line([x - 1.5, y], [x - 1.5, y - h], '#f2b530', 1.3); line([x + 1.5, y], [x + 1.5, y - h], '#f2b530', 1.3);
    for (let i = 0; i < h; i += 6) line([x - 1.5, y - i], [x + 1.5, y - i - 6], '#e0a020', .7);
    const a = RM.matches ? .6 : Math.sin(t / 3000) * .8 + .4, jx = Math.cos(a) * 46, jy = Math.sin(a) * 18;
    line([x, y - h], [x + jx, y - h + jy], '#f2b530', 2); line([x, y - h], [x - jx * .3, y - h - jy * .3], '#f2b530', 2);
    boxOn(x - jx * .3, y - h - jy * .3 + 3, 3, 4, '#8d939b');
    const hx = x + jx * .7, hy = y - h + jy * .7; line([hx, hy], [hx, hy + 30], '#3b3f47', .7); boxOn(hx, hy + 34, 3, 3, col);
    boxOn(x, y - h + 4, 3, 5, '#f2b530');
  }
  function scaffold(cx, cy, hw, h) {
    const L = [cx - hw - 3, cy], B = [cx, cy + hw / 2 + 2], R = [cx + hw + 3, cy];
    for (const [A, Z] of [[L, B], [B, R]]) {
      for (let u = 0; u <= 1.001; u += .25) line(lerp(A, Z, u), up(lerp(A, Z, u), h), '#c98a2a', .9);
      for (let y = 6; y <= h; y += 7) line(up(A, y), up(Z, y), '#c98a2a', .9);
      poly([A, Z, up(Z, h), up(A, h)], 'rgba(230,240,245,.25)');
    }
  }
  function hqBuilding(f, cx, cy, t) {
    const col = f.color, st = Math.max(1, Math.min(5, f.stage || f.level || 1)), seed = hashStr(f.id);
    let h, roof, rw = 14, hw = 25;
    if (f.branch) {
      if (st >= 2) { const r = shop(cx, cy, { h: 18, col: '#f7f4ee', awn: [col, '#fff'] }); return { h: r.h, roof: null, hw }; }
      const r = gable(cx, cy, .55, 17, '#f5efe2', shade(col, -.1), { door: true }); return { h: r.h, roof: null, hw: 18 };
    }
    if (st === 1) {
      const r = gable(cx, cy, .66, 20, '#f5efe2', shade(col, -.15), { garage: true }); h = r.h; roof = [cx + 8, cy - 26]; rw = 6; hw = 20;
    } else if (st === 2) {
      hw = 25; const H2 = 24; shadow(cx, cy, hw + 6, 16);
      const g = block(cx, cy, hw, hw / 2, H2, { left: '#f7f4ee', right: '#dcd6cb', top: '#c9c4ba' });
      poly(fq(g.L, g.B, .08, .92, 2, 13), '#7fc3df', '#f6f1e6', 1.2); poly(fq(g.L, g.B, .46, .58, 0, 12), '#3d5a6c');
      windows(g.B, g.R, 4, 12, 2, '#5f9fbd', '#e4ddd0'); windows(g.B, g.R, 15, 21, 2, '#5f9fbd', '#e4ddd0'); windows(lerp(g.L, g.B, 0), g.B, 17, 22, 3, '#9fd2e8');
      awning(g.L, g.B, 15, 0, [col, '#fff'], .16);
      poly(fq(g.B, g.R, 0, 1, H2 - 3, H2), col); roofTop(g, H2, '#aaa49a', .12);
      h = H2 + 20; roof = [cx, cy - H2]; rw = 12;
    } else if (st === 3) {
      hw = 27; const H3 = 42; shadow(cx, cy, hw + 7, 17);
      const g = block(cx, cy, hw, hw / 2, H3, { left: '#f4f2ee', right: '#d8d4cc', top: '#b9b4aa' });
      poly(fq(g.L, g.B, .06, .94, 2, 11), '#5d8fa8');
      for (let k = 0; k < 3; k++) { const y = 14 + k * 9; poly(fq(g.L, g.B, .06, .86, y, y + 6), '#9fd2e8'); poly(fq(g.B, g.R, .06, .94, y, y + 6), '#6fa6c2'); }
      poly(fq(g.L, g.B, .88, 1, 0, H3 + 3), col); poly(fq(g.B, g.R, 0, .06, 0, H3 + 3), shade(col, -.2));
      const e0 = lerp(g.L, g.B, .3), e1 = lerp(g.L, g.B, .6);
      poly([up(e0, 11), up(e1, 11), [e1[0] - 6, e1[1] + 3 - 10], [e0[0] - 6, e0[1] + 3 - 10]], shade(col, .1), OUT, .5);
      roofTop(g, H3, '#9a958c', .1);
      h = H3 + 20; roof = [cx, cy - H3]; rw = 14;
    } else if (st >= 4 && styleAt(f.x, f.y) === 'rural') {
      // Im Dorf keine Hochhäuser: flache Firmenzentrale bzw. Campus im Grünen
      hw = 30; const HH = 28; shadow(cx, cy, hw + 8, 18);
      if (st === 5) {
        shadow(cx - 26, cy + 11, 22, 10);
      }
      const g = block(cx, cy, hw, hw / 2, HH, { left: '#d9b07a', right: '#b88d58', top: '#7ab83a' });
      for (const [A, Z, c] of [[g.L, g.B, '#9fd2e8'], [g.B, g.R, '#6fa6c2']]) {
        poly(fq(A, Z, .04, .96, 3, 12), c); poly(fq(A, Z, .04, .96, 16, 25), c);
        for (let u = .12; u < .96; u += .12) line(up(lerp(A, Z, u), 3), up(lerp(A, Z, u), 25), 'rgba(120,80,40,.6)', .8);
      }
      poly(fq(g.L, g.B, 0, 1, HH - 2, HH), col); poly(fq(g.B, g.R, 0, 1, HH - 2, HH), shade(col, -.2));
      const e0 = lerp(g.L, g.B, .38), e1 = lerp(g.L, g.B, .62);
      poly([up(e0, 12), up(e1, 12), [e1[0] - 7, e1[1] - 9], [e0[0] - 7, e0[1] - 9]], col, OUT, .5);
      // Solardach
      const uT = up(g.T, HH), uR = up(g.R, HH), uB = up(g.B, HH), uL = up(g.L, HH);
      for (let i = 0; i < 3; i++) {
        const a0 = .12 + i * .26, a1 = a0 + .2;
        poly([lerp(lerp(uT, uL, .15), lerp(uR, uB, .15), a0), lerp(lerp(uT, uL, .15), lerp(uR, uB, .15), a1), lerp(lerp(uT, uL, .55), lerp(uR, uB, .55), a1), lerp(lerp(uT, uL, .55), lerp(uR, uB, .55), a0)], '#2c4f7c', 'rgba(255,255,255,.35)', .5);
      }
      let top = HH;
      if (st === 5) {
        const pv = block(cx + 8, cy - HH + 6, 12, 6, 12, { left: '#9fd2e8', right: '#6fa6c2', top: '#eef2f5' });
        poly(fq(pv.L, pv.B, 0, 1, 10, 12), col); poly(fq(pv.B, pv.R, 0, 1, 10, 12), shade(col, -.2));
        const lit = RM.matches ? 1 : .6 + .4 * Math.sin(t / 500);
        ctx.save(); ctx.globalAlpha = lit; ctx.shadowColor = col; ctx.shadowBlur = 8; line(up(g.L, HH + 1), up(g.B, HH + 1), col, 2); line(up(g.B, HH + 1), up(g.R, HH + 1), col, 2); ctx.restore();
        // Nebengebäude mit Dachgarten und E-Ladesäulen
        const a = block(cx - 26, cy + 11, 18, 9, 16, { left: '#dfe9ef', right: '#bccbd5', top: '#7ab83a' });
        poly(fq(a.L, a.B, .05, .95, 3, 13), '#8cc8e0'); poly(fq(a.B, a.R, .05, .95, 3, 13), '#5d98b6');
        bush(cx - 30, cy - 6, 1); bush(cx - 22, cy - 4, 2);
        for (let i = 0; i < 3; i++) { const x = cx + 22 + i * 6, y = cy + 14 - i * 3; boxOn(x, y, 1.6, 6, '#3aa365'); dot(x, y - 4, .9, '#bfffd0'); }
        top = HH + 12;
      }
      const lp = [cx - 8, cy - HH + 2]; poly([[lp[0] - 8, lp[1] - 1], [lp[0] + 3, lp[1] + 4], [lp[0] + 3, lp[1] - 8], [lp[0] - 8, lp[1] - 13]], col, '#fff', 1.1); dot(lp[0] - 2.5, lp[1] - 4.5, 2.2, '#fff');
      h = top + 26; roof = [cx + 14, cy - HH + 4]; rw = 10;
    } else if (st === 4) {
      hw = 27; const r = tower(cx, cy, { h: 96, col: '#eef2f5', style: 'glass', seed, accent: col, hw, cols: 5 });
      const p = [cx, cy - 96]; poly([[p[0] - 9, p[1] - 2], [p[0] + 3, p[1] + 4], [p[0] + 3, p[1] - 10], [p[0] - 9, p[1] - 16]], col, '#fff', 1.2);
      dot(p[0] - 3, p[1] - 6, 2.6, '#fff');
      h = r.h + 10; roof = [cx + 6, cy - 96]; rw = 14;
    } else {
      hw = 28; const TOP = 150, tx = cx + 6, ty = cy - 5;
      const r = tower(tx, ty, { h: TOP, col: '#eaf1f6', style: 'glass', seed, accent: col, hw: 24, cols: 6 });
      // Nebengebäude mit Dachgarten
      shadow(cx - 22, cy + 10, 26, 12);
      const a = block(cx - 22, cy + 10, 20, 10, 22, { left: '#dfe9ef', right: '#bccbd5', top: '#7ab83a' });
      poly(fq(a.L, a.B, .05, .95, 3, 19), '#8cc8e0'); poly(fq(a.B, a.R, .05, .95, 3, 19), '#5d98b6');
      for (let u = .2; u < .95; u += .2) line(up(lerp(a.L, a.B, u), 3), up(lerp(a.L, a.B, u), 19), 'rgba(255,255,255,.5)', .6);
      bush(cx - 26, cy - 13, 1); bush(cx - 16, cy - 10, 2); bush(cx - 22, cy - 16, 3);
      poly(fq(a.L, a.B, 0, 1, 19, 22), col);
      // Helipad
      const hp = [tx, ty - TOP]; oval(hp[0], hp[1], 13, 6.5, '#4b5058'); ctx.strokeStyle = '#f2c230'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(hp[0], hp[1], 9, 4.5, 0, 0, 6.2832); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '700 7px Nunito, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('H', hp[0], hp[1] + 2.5);
      // Leuchtring
      const lit = RM.matches ? 1 : .6 + .4 * Math.sin(t / 500);
      ctx.save(); ctx.globalAlpha = lit; ctx.shadowColor = col; ctx.shadowBlur = 10;
      const tL = [tx - 24, ty - TOP + 14], tB = [tx, ty + 12 - TOP + 14], tR = [tx + 24, ty - TOP + 14];
      line(tL, tB, col, 2.5); line(tB, tR, col, 2.5); ctx.restore();
      h = r.h + 8; roof = [tx - 12, ty - TOP + 4]; rw = 8;
    }
    // Räume als sichtbare Details
    const rooms = new Set(f.rooms || []);
    if (roof) {
      if (rooms.has('serverraum')) { dish(roof[0] - rw * .6, roof[1] + 2); antenna(roof[0] + rw * .5, roof[1] - 1, 14, t); }
      if (rooms.has('lounge')) { parasol(roof[0] + rw * .1, roof[1] + 4, col); planter(roof[0] - rw * .2, roof[1] + 6); planter(roof[0] + rw * .7, roof[1] + 3); }
      if (rooms.has('vertrieb')) neon(roof[0] - 2, roof[1] - (st >= 4 ? 4 : 2), col, t);
    }
    if (rooms.has('kueche')) { parasol(cx - hw - 4, cy + 10, '#f4f4f0'); bench(cx - hw + 4, cy + 14, true); }
    if (rooms.has('schulung')) {
      const a = block(cx + hw + 8, cy + 6, 12, 6, 14, { left: '#f4f2ee', right: '#d8d4cc', top: '#b9b4aa' });
      windows(a.L, a.B, 4, 11, 2, '#9fd2e8'); windows(a.B, a.R, 4, 11, 2, '#6fa6c2'); poly(fq(a.B, a.R, 0, 1, 11, 14), col);
    }
    if (f.construction) { scaffold(cx, cy, hw, Math.min(h - 8, 60)); crane(cx - hw - 10, cy - 8, Math.max(80, h + 20), t, col); h = Math.max(h, 100); }
    return { h, roof, hw };
  }

  /* ---------- Bodenkacheln ---------- */
  const isCross = (x, y) => isRoad(x, y) && (isRoad(x - 1, y) || isRoad(x + 1, y)) && (isRoad(x, y - 1) || isRoad(x, y + 1));
  function drawRoad(x, y) {
    const [cx, cy] = iso(x, y), T = [cx, cy - TH], R = [cx + TW, cy], B = [cx, cy + TH], L = [cx - TW, cy];
    poly([T, R, B, L], C.road, C.road, .6);
    if (isCross(x, y)) return;
    const ex = isRoad(x - 1, y) || isRoad(x + 1, y);
    if (ex) line(tp(x, y, -.22, 0), tp(x, y, .22, 0), '#f4f4f0', 1.4); else line(tp(x, y, 0, -.22), tp(x, y, 0, .22), '#f4f4f0', 1.4);
    // Zebrastreifen neben Kreuzungen
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!isCross(x + dx, y + dy)) continue;
      for (let k = -.36; k <= .37; k += .145) {
        const q = dx ? [[.3 * dx, k - .04], [.46 * dx, k - .04], [.46 * dx, k + .04], [.3 * dx, k + .04]] : [[k - .04, .3 * dy], [k - .04, .46 * dy], [k + .04, .46 * dy], [k + .04, .3 * dy]];
        poly(q.map(([u, v]) => tp(x, y, u, v)), '#f2f2ee');
      }
    }
  }
  function drawLotGround(x, y, lot) {
    const [cx, cy] = iso(x, y), T = [cx, cy - TH], R = [cx + TW, cy], B = [cx, cy + TH], L = [cx - TW, cy], ctr = [cx, cy];
    const t = lot ? lot.type : 'yard';
    const st = styleAt(x, y), green = /park|grove|field|gable|house|meadow|orchard|pasture|hay|pond|timber|hip|bungalow|barn/.test(t) && t !== 'shophouse';
    const base = green ? (st === 'rural' ? (((x + y) & 1) ? '#93cc48' : '#8ac443') : ((x + y) & 1) ? C.park : C.park2)
      : t === 'parking' ? '#5f6873' : t === 'plaza' ? C.plaza : t === 'gravel' || t === 'containers' || t === 'tanks' ? '#cbc3b1'
      : t === 'crop' ? ['#e6c45a', '#86c04a', '#b98a58'][lot.crop] : t === 'yard' && st === 'rural' ? '#d6cbb0' : C.lot;
    poly([T, R, B, L], base, base, .7);
    if (t === 'crop') {
      const dark = ['#cfa944', '#6aa63a', '#a07548'][lot.crop], ax = (lot.seed & 1) === 1;
      for (let v = -.4; v <= .41; v += .1) line(ax ? tp(x, y, -.46, v) : tp(x, y, v, -.46), ax ? tp(x, y, .46, v) : tp(x, y, v, .46), dark, 1.6);
    }
    if (t === 'gravel' || t === 'containers' || t === 'tanks') for (let i = 0; i < 9; i++) dot(cx + (hxy(x, y, 30 + i) - .5) * 36, cy + (hxy(x, y, 40 + i) - .5) * 16, .8, 'rgba(120,105,80,.35)');
    if (t === 'meadow' && hxy(x, y, 21) < .35) for (let i = 0; i < 4; i++) dot(cx + (hxy(x, y, 50 + i) - .5) * 30, cy + (hxy(x, y, 60 + i) - .5) * 14, 1, ['#fff', '#ffd23f', '#ff8fab'][i % 3]);
    if (t === 'plaza') for (let i = 1; i < 4; i++) { line(lerp(T, L, i / 4), lerp(R, B, i / 4), 'rgba(160,140,110,.25)', .6); line(lerp(T, R, i / 4), lerp(L, B, i / 4), 'rgba(160,140,110,.25)', .6); }
    if (t === 'parking') for (let i = 1; i < 5; i++) line(tp(x, y, -.25 + i * .1 - .2, -.3), tp(x, y, -.25 + i * .1 - .2, .05), '#f4f4f0', .8);
    if (t === 'field') {
      poly([T, R, B, L].map(p => lerp(p, ctr, .12)), '#6dbb45', '#f4f4f0', 1.2);
      line(lerp(lerp(T, L, .5), ctr, .12), lerp(lerp(R, B, .5), ctr, .12), '#f4f4f0', 1); ctx.strokeStyle = '#f4f4f0'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(cx, cy, 7, 3.5, 0, 0, 6.2832); ctx.stroke();
    }
    if (t === 'pond') { poly([T, R, B, L].map(p => lerp(p, ctr, .25)), '#c9b98f'); poly([T, R, B, L].map(p => lerp(p, ctr, .32)), C.water); }
    if (t === 'park') { line(lerp(L, ctr, .2), lerp(R, ctr, .2), 'rgba(235,225,200,.9)', 2.5); }
    // Gehweg an Straßen
    const side = (nx, ny, A, Z) => {
      if (!isRoad(nx, ny)) return;
      if (st === 'rural' || st === 'industry') { line(lerp(A, ctr, .1), lerp(Z, ctr, .1), 'rgba(90,120,40,.35)', 1.2); return; }
      const A2 = lerp(A, ctr, .36), Z2 = lerp(Z, ctr, .36);
      poly([A, Z, Z2, A2], C.walk); line(A, Z, C.curb, 1.2);
      for (let i = 1; i < 4; i++) line(lerp(A, Z, i / 4), lerp(A2, Z2, i / 4), 'rgba(170,155,120,.35)', .5);
    };
    side(x - 1, y, L, T); side(x, y - 1, T, R); side(x + 1, y, R, B); side(x, y + 1, B, L);
  }
  function drawRing(x, y) {
    const [cx, cy] = iso(x, y), T = [cx, cy - TH], R = [cx + TW, cy], B = [cx, cy + TH], L = [cx - TW, cy];
    if (y >= H + 1) {
      poly([T, R, B, L], ((x + y) & 1) ? C.water : C.water2, ((x + y) & 1) ? C.water : C.water2, .7);
      return;
    }
    const g = y === H ? '#d8c690' : (((x + y) & 1) ? C.edge : C.grass2);
    poly([T, R, B, L], g, g, .7);
  }
  function drawPlate() {
    const R0 = RING, l = iso(-R0, H + R0 - 1), b = iso(W + R0 - 1, H + R0 - 1), r = iso(W + R0 - 1, -R0);
    const Lc = [l[0] - TW, l[1]], Bc = [b[0], b[1] + TH], Rc = [r[0] + TW, r[1]];
    poly([Lc, Bc, up(Bc, -DEPTH), up(Lc, -DEPTH)], C.soil); poly([Bc, Rc, up(Rc, -DEPTH), up(Bc, -DEPTH)], C.soil2);
    for (const [A, Z, col] of [[Lc, Bc, C.soil2], [Bc, Rc, C.soil3]]) {
      line(up(A, -11), up(Z, -11), col, 1.2); line(up(A, -21), up(Z, -21), col, 1);
      for (let i = 1; i < 14; i++) { const p = lerp(A, Z, i / 14 + .02); dot(p[0], p[1] + 15 + (i % 3) * 4, 1.6, col); }
    }
    // Wasser auf der linken Kante, Gras auf der rechten
    poly([Lc, Bc, up(Bc, -6), up(Lc, -6)], 'rgba(79,182,227,.85)');
    const wy = (H + 1 + R0) / (H + 2 * R0), Wp = lerp(Bc, Rc, 1 - (R0 - 1) / (H + 2 * R0));
    poly([Bc, Wp, up(Wp, -6), up(Bc, -6)], 'rgba(61,159,209,.85)');
    poly([Wp, Rc, up(Rc, -4), up(Wp, -4)], '#6fae3a');
    void wy;
  }

  /* ---------- Aufbau aus view ---------- */
  function districtIndex(x, y) {
    const ds = view.map.districts || [];
    for (let i = 0; i < ds.length; i++) { const d = ds[i]; if (x >= d.x0 && x <= d.x1 && y >= d.y0 && y <= d.y1) return i; }
    return -1;
  }
  function districtStyle(di) {
    const d = (view.map.districts || [])[di]; if (!d) return 'rural';
    if (d.style) return d.style;
    const s = (d.id + ' ' + d.name).toLowerCase();
    return /dorf|land|rural|feld/.test(s) ? 'rural' : /schul|campus|school/.test(s) ? 'campus' : /industr|gewerbe|hafen/.test(s) ? 'industry'
      : /business|zentrum|city|innen/.test(s) ? 'city' : 'town';
  }
  const styleAt = (x, y) => tileStyle.get(x + ',' + y) || 'rural';
  // Deko bewusst sparsam: Kunden und Firmen sollen klar herausstechen
  const LOTS = {
    rural: [['meadow', 46], ['crop', 22], ['grove', 16], ['orchard', 5], ['pasture', 4], ['pond', 1], ['gable', 2], ['hay', 2], ['barn', 2], ['timber', 2], ['hip', 1]],
    town: [['meadow', 40], ['gable', 6], ['hip', 4], ['bungalow', 3], ['rowhouses', 3], ['timber', 2], ['townhouse', 3], ['shop', 2], ['shophouse', 3], ['park', 12], ['grove', 14], ['plaza', 3], ['pond', 3], ['orchard', 6], ['crop', 7]],
    campus: [['meadow', 40], ['park', 22], ['field', 10], ['grove', 16], ['modern', 4], ['townhouse', 3], ['bungalow', 2], ['plaza', 5]],
    industry: [['meadow', 44], ['gravel', 8], ['warehouse', 4], ['tanks', 3], ['containers', 3], ['parking', 5], ['grove', 22], ['crop', 8], ['pond', 1]],
    lake: [['meadow', 40], ['grove', 18], ['park', 8], ['bungalow', 5], ['hip', 4], ['timber', 2], ['orchard', 3]],
    city: [['tower', 12], ['townhouse', 6], ['shop', 4], ['shophouse', 4], ['rowhouses', 3], ['park', 16], ['plaza', 6], ['parking', 6], ['meadow', 30], ['grove', 19]],
  };
  function weighted(list, r) { let t = 0; for (const e of list) t += e[1]; let a = r * t; for (const e of list) { a -= e[1]; if (a < 0) return e[0]; } return list[0][0]; }
  function chooseLot(x, y) {
    const r = hxy(x, y, 1), r2 = hxy(x, y, 2), di = districtIndex(x, y), seed = Math.floor(hxy(x, y, 3) * 1e6), style = districtStyle(di);
    const front = [[-1, 0], [0, -1], [-1, -1]].some(([dx, dy]) => blocked.has((x + dx) + ',' + (y + dy)));
    const nearRoad = isRoad(x - 1, y) || isRoad(x + 1, y) || isRoad(x, y - 1) || isRoad(x, y + 1);
    let type;
    if (front) type = style === 'rural' || style === 'industry' ? 'meadow' : r < .6 ? 'park' : 'meadow';
    else if (treeSet.has(x + ',' + y) && hxy(x, y, 8) < .5) type = style === 'rural' ? (hxy(x, y, 9) < .7 ? 'grove' : 'orchard') : hxy(x, y, 9) < .5 ? 'park' : 'grove';
    else type = weighted(LOTS[style] || LOTS.town, r);
    if ((type === 'shop' || type === 'shophouse') && !nearRoad) type = 'meadow';
    // Rund um Kunden und Firmen bleibt es niedrig
    const near = [[-1, 0], [0, -1], [-1, -1], [1, 0], [0, 1], [1, 1], [1, -1], [-1, 1]].some(([dx, dy]) => blocked.has((x + dx) + ',' + (y + dy)));
    if (near && /tower|townhouse|warehouse|tanks|modern|rowhouses|shophouse|barn/.test(type)) type = style === 'city' || style === 'town' ? 'park' : 'meadow';
    const lot = { type, seed, r2 };
    if (type === 'tower') {
      const d = (view.map.districts || [])[di], mx = d ? (d.x0 + d.x1) / 2 : W / 2, my = d ? (d.y0 + d.y1) / 2 : H / 2;
      const center = 1 - Math.min(1, Math.hypot(x - mx, y - my) / 8);
      lot.h = Math.round(46 + r2 * 46 + center * 50); lot.col = pick(TOWER, hxy(x, y, 4)); lot.style = pick(['grid', 'grid', 'glass', 'band'], hxy(x, y, 5));
      lot.cols = 3 + Math.floor(hxy(x, y, 6) * 3); lot.hw = 22 + Math.floor(hxy(x, y, 7) * 5);
    } else if (type === 'townhouse') { lot.h = 30 + Math.round(r2 * 3) * 12; lot.col = pick(BRICK, hxy(x, y, 4)); }
    else if (type === 'shop') { lot.col = pick(SHOP, hxy(x, y, 4)); lot.awn = pick(AWN, hxy(x, y, 5)); lot.h = 19 + Math.round(r2 * 6); }
    else if (type === 'gable') { lot.h = r2 < .5 ? 22 : 30; lot.wall = pick(WALLS, hxy(x, y, 4)); lot.roof = pick(ROOFS, hxy(x, y, 5)); }
    else if (type === 'warehouse') { lot.col = pick(['#dfe3e6', '#e9e1cf', '#c9d6df', '#e6d3c0'], hxy(x, y, 4)); lot.band = pick(['#2f6fd6', '#e8473f', '#3aa365', '#f2a531'], hxy(x, y, 5)); }
    else if (type === 'timber' || type === 'hip') { lot.h = type === 'timber' ? 26 + Math.round(r2 * 8) : 16 + Math.round(r2 * 8); lot.wall = pick(WALLS, hxy(x, y, 4)); lot.roof = pick(ROOFS, hxy(x, y, 5)); }
    else if (type === 'bungalow') lot.wall = pick(['#f2efe9', '#e9eef2', '#f3e3b3', '#f6d6d6'], hxy(x, y, 4));
    else if (type === 'barn') lot.wall = pick(['#a0522d', '#8e3b2e', '#7a5a3a', '#b5653a'], hxy(x, y, 4));
    else if (type === 'shophouse') { lot.col = pick(SHOP, hxy(x, y, 4)); lot.awn = pick(AWN, hxy(x, y, 5)); lot.roof = pick(ROOFS, hxy(x, y, 6)); }
    else if (type === 'crop') lot.crop = Math.floor(hxy(x, y, 4) * 3);
    else if (type === 'modern') { lot.h = 24 + Math.round(r2 * 10); lot.wall = pick(['#e9e6df', '#b5574a', '#f2e6cf', '#d7e4ea'], hxy(x, y, 4)); }
    return lot;
  }
  function rebuild() {
    const m = view.map; W = m.w; H = m.h;
    OX = (H + 2 * RING) * TW + 40; OY = 2 * RING * TH + 190;
    VW = OX + (W + 2 * RING) * TW + 40; VH = OY + (W + H + 2 * RING) * TH + DEPTH + 40;
    roadSet = new Set();
    if (typeof m.isRoad === 'function') { for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m.isRoad(x, y)) roadSet.add(x + ',' + y); }
    else for (const [x, y] of (m.roads || [])) roadSet.add(x + ',' + y);
    waterSet = new Set((m.water || []).map(([x, y]) => x + ',' + y));
    blocked = new Set([...view.customers.map(c => c.x + ',' + c.y), ...view.firms.map(f => f.x + ',' + f.y)]);
    // Konzerne brauchen Platz: drumherum nur Platz/Parkplatz
    corpYard = new Set(); for (const c of view.customers) if (c.kind === 'corp') for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) corpYard.add((c.x + dx) + ',' + (c.y + dy));
    treeSet = new Set((m.trees || []).map(t => Math.round(t[0]) + ',' + Math.round(t[1])));
    lots = new Map(); statics = []; fountains = []; groundTiles = []; tileStyle = new Map();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) tileStyle.set(x + ',' + y, districtStyle(districtIndex(x, y)));
    const S = (x, y, k, extra) => statics.push(Object.assign({ x, y, k }, extra));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (isRoad(x, y) || blocked.has(x + ',' + y)) continue;
      if (isWater(x, y)) {
        const k = hxy(x, y, 31);
        const shore = [[1, 0], [0, 1], [-1, 0], [0, -1]].find(([dx, dy]) => inMap(x + dx, y + dy) && !isWater(x + dx, y + dy) && !isRoad(x + dx, y + dy));
        if (shore && k < .12) S(x, y, 'jetty', { ax: shore[0] !== 0 });
        else if (!shore && k < .09) S(x + (hxy(x, y, 32) - .5) * .5, y + (hxy(x, y, 33) - .5) * .5, 'boat', { v: Math.floor(k * 1000) });
        continue;
      }
      if (corpYard.has(x + ',' + y)) { lots.set(x + ',' + y, { type: 'plaza', seed: 1, r2: 0 }); continue; }
      const lot = chooseLot(x, y); lots.set(x + ',' + y, lot);
      const r = rng(lot.seed + 1);
      if (lot.type === 'park' || lot.type === 'grove') {
        const n = lot.type === 'grove' ? 4 : 2 + Math.floor(r() * 2);
        for (let i = 0; i < n; i++) S(x + (r() - .5) * .62, y + (r() - .5) * .62, 'tree', { v: Math.floor(r() * 100), t: r() < .25 ? 'pine' : 'round' });
        if (lot.type === 'park') { S(x + .15, y - .05, 'bench', { ax: r() < .5 }); for (let i = 0; i < 2; i++) S(x + (r() - .5) * .6, y + (r() - .5) * .6, 'bush', { v: Math.floor(r() * 9) }); S(x - .1, y + .2, 'flowers', { v: Math.floor(r() * 9) }); }
        if (lot.type === 'park') S(x, y, 'fence', {});
      } else if (lot.type === 'plaza') {
        S(x, y, 'fountain', {}); fountains.push([x, y]);
        S(x - .38, y - .38, 'tree', { v: 3, t: 'palm', s: .8 }); S(x + .38, y + .38, 'tree', { v: 7, t: 'palm', s: .8 });
      } else if (lot.type === 'parking') {
        const ax = r() < .5;
        for (let i = 0; i < 3; i++) if (r() < .8) S(x - .25 + i * .22, y - .1 + (ax ? 0 : .2), 'veh', { c: { axis: 'y', dir: 1, type: r() < .2 ? 'van' : 'car', col: pick(CAR, r()), fx: x - .25 + i * .22, fy: y - .1 } });
      } else if (lot.type === 'field') {
        S(x - .28, y - .28, 'goal', {}); S(x + .28, y + .28, 'goal', {});
        for (let i = 0; i < 4; i++) S(x + (r() - .5) * .5, y + (r() - .5) * .5, 'kid', { p: { k: r() * 10, shirt: i % 2 ? '#e8473f' : '#2f6fd6', skin: pick(SKIN, r()), hair: '#3a2a1e' } });
      } else if (lot.type === 'pond') {
        S(x - .36, y + .1, 'tree', { v: 2, t: 'round', s: .8 }); S(x + .3, y - .36, 'bush', { v: 1 });
      } else if (lot.type === 'meadow') {
        const h = r();
        if (h < .22) S(x + (r() - .5) * .5, y + (r() - .5) * .5, 'tree', { v: Math.floor(r() * 100), t: r() < .3 ? 'pine' : 'round' });
        else if (h < .5) S(x + (r() - .5) * .5, y + (r() - .5) * .5, 'bush', { v: Math.floor(r() * 9) });
      } else if (lot.type === 'orchard') {
        for (const [u, v] of [[-.22, -.22], [.22, -.22], [-.22, .22], [.22, .22]]) S(x + u, y + v, 'tree', { v: 1 + Math.floor(r() * 3) * 3, t: 'round', s: .62 });
      } else if (lot.type === 'pasture') {
        S(x, y, 'fence', {});
        const n = 2 + Math.floor(r() * 3), cow = r() < .5;
        for (let i = 0; i < n; i++) S(x + (r() - .5) * .6, y + (r() - .5) * .6, cow ? 'cow' : 'sheep', { v: Math.floor(r() * 9) });
      } else if (lot.type === 'hay') {
        for (let i = 0; i < 3; i++) S(x + (r() - .5) * .6, y + (r() - .5) * .6, 'hay', {});
      } else if (lot.type === 'crop') {
        if (r() < .2) S(x + .3, y + .3, 'hay', {});
      } else if (lot.type === 'gravel') {
        if (r() < .6) S(x, y, 'veh', { c: { axis: r() < .5 ? 'x' : 'y', dir: 1, type: 'van', col: pick(['#f4f4f0', '#ff8a3d', '#3b3f47'], r()), fx: x, fy: y } });
      } else {
        S(x, y, 'lot', { lot });
        if (lot.type === 'gable' && r() < .6) S(x + .38, y - .3, 'tree', { v: Math.floor(r() * 100), t: 'round', s: .8 });
      }
    }
    // Straßenmöbel an Gehwegen
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (isRoad(x, y)) continue;
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        if (!isRoad(x + dx, y + dy)) continue;
        const h = hxy(x * 4 + dx + 5, y * 4 + dy + 5, 9), st = styleAt(x, y);
        if (st === 'rural' || st === 'industry') { if (h < .12) S(x + dx * .46, y + dy * .46, 'lamp', {}); else if (h > .97) S(x + dx * .42, y + dy * .42, 'bus', { side: dx !== 0 }); continue; }
        if (h < .38) S(x + dx * .46 + (dy ? .3 : 0), y + dy * .46 + (dx ? .3 : 0), 'lamp', {});
        else if (h > .93) S(x + dx * .42, y + dy * .42, 'bus', { side: dx !== 0 });
        else if (h > .8) S(x + dx * .42 - (dy ? .25 : 0), y + dy * .42 - (dx ? .25 : 0), 'tree', { v: Math.floor(h * 100), t: h > .87 ? 'palm' : 'round', s: .62 });
      }
    }
    // Ampeln an Kreuzungsecken
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (isCross(x, y)) {
      if (styleAt(x, y) === 'rural') continue;
      for (const [dx, dy] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) if (inMap(x + dx, y + dy) && !isRoad(x + dx, y + dy)) S(x + dx * .58, y + dy * .58, 'light', { ph: (dx === dy ? 0 : 1) });
    }
    // Randbereich: Bäume am Ufer und auf der Wiese
    for (let y = -RING; y < H + RING; y++) for (let x = -RING; x < W + RING; x++) {
      if (inMap(x, y) || y >= H + 1) continue;
      const h = hxy(x, y, 11);
      if (y === H) { if (h < .5) S(x + (h - .25), y - .1, 'tree', { v: Math.floor(h * 99), t: 'palm', s: .9 }); continue; }
      if (h < .55) S(x + (hxy(x, y, 12) - .5) * .5, y + (hxy(x, y, 13) - .5) * .5, 'tree', { v: Math.floor(h * 99), t: h < .2 ? 'pine' : 'round' });
      if (h > .75) S(x + .2, y + .2, 'bush', { v: Math.floor(h * 9) });
    }
    view.customers.forEach(c => S(c.x, c.y, 'cust', { c }));
    view.firms.forEach(f => S(f.x, f.y, 'hq', { f }));
    statics.forEach(o => { o.d = o.x + o.y; const p = iso(o.x, o.y); o.sx = p[0]; o.sy = p[1]; });
    statics.sort((p, q) => p.d - q.d || p.x - q.x);
    for (let y = -RING; y < H + RING; y++) for (let x = -RING; x < W + RING; x++) groundTiles.push([x, y]);

    // Straßenzüge für Verkehr und Fußgänger
    streets = [];
    for (let y = 0; y < H; y++) { let s = -1; for (let x = 0; x <= W; x++) { const r = x < W && isRoad(x, y) && (isRoad(x - 1, y) || isRoad(x + 1, y)); if (r && s < 0) s = x; if (!r && s >= 0) { if (x - s >= 3) streets.push({ axis: 'x', c: y, a: s, b: x - 1 }); s = -1; } } }
    for (let x = 0; x < W; x++) { let s = -1; for (let y = 0; y <= H; y++) { const r = y < H && isRoad(x, y) && (isRoad(x, y - 1) || isRoad(x, y + 1)); if (r && s < 0) s = y; if (!r && s >= 0) { if (y - s >= 3) streets.push({ axis: 'y', c: x, a: s, b: y - 1 }); s = -1; } } }
    const r = rng(W * 7 + H * 3 + streets.length + 1);
    cars = []; people = [];
    const n = Math.min(8, Math.round(streets.length * .5));
    for (let i = 0; i < n && streets.length; i++) {
      const st = streets[i % streets.length], q = r(), type = q < .12 ? 'bus' : q < .32 ? 'van' : 'car';
      cars.push({ st, p: st.a + r() * (st.b - st.a), dir: r() < .5 ? 1 : -1, v: (type === 'bus' ? .45 : .6) + r() * .5, type, col: type === 'bus' ? pick(['#f2c230', '#2f6fd6', '#e8473f'], r()) : type === 'van' ? pick(['#f4f4f0', '#e9e4d8', '#3b3f47', '#ff8a3d'], r()) : pick(CAR, r()), axis: st.axis, fx: 0, fy: 0 });
    }
    const np = Math.min(45, Math.round(streets.length * 2.4));
    for (let i = 0; i < np && streets.length; i++) {
      const st = streets[Math.floor(r() * streets.length)], side = r() < .5 ? -.6 : .6;
      const oc = st.c + Math.sign(side); if (st.axis === 'x' ? !inMap(0, oc) : !inMap(oc, 0)) continue;
      const mid = Math.round((st.a + st.b) / 2), ms = st.axis === 'x' ? styleAt(mid, st.c) : styleAt(st.c, mid);
      if ((ms === 'rural' || ms === 'industry') && r() < .75) continue;
      people.push({ st, side, p: st.a - .4 + r() * (st.b - st.a + .8), dir: r() < .5 ? 1 : -1, v: .12 + r() * .1, k: r() * 10, shirt: pick(SHIRT, r()), skin: pick(SKIN, r()), hair: pick(['#3a2a1e', '#1f1a17', '#c99a4c', '#7a4a2a', '#d9d4cc'], r()), fx: 0, fy: 0 });
    }
    for (const [fx, fy] of fountains) for (let i = 0; i < 3; i++) people.push({ circle: [fx, fy], a: r() * 6.28, rad: .36 + r() * .06, v: (r() < .5 ? -1 : 1) * (.15 + r() * .15), k: r() * 10, shirt: pick(SHIRT, r()), skin: pick(SKIN, r()), hair: pick(['#3a2a1e', '#1f1a17', '#c99a4c'], r()), fx: 0, fy: 0 });
    waterTiles = groundTiles.filter(([x, y]) => y >= H + 1 || isWater(x, y));
    resetChunks(); indexStatics();
    if (!cam.user) fit();
  }

  function moveAll(dt) {
    const still = RM.matches;
    for (const c of cars) {
      if (!still) c.p += c.dir * c.v * dt;
      if (c.p > c.st.b + .45) { c.p = c.st.b + .45; c.dir = -1; }
      if (c.p < c.st.a - .45) { c.p = c.st.a - .45; c.dir = 1; }
      const lane = c.dir > 0 ? .2 : -.2;
      if (c.axis === 'x') { c.fx = c.p; c.fy = c.st.c + lane; } else { c.fx = c.st.c - lane; c.fy = c.p; }
    }
    for (const p of people) {
      if (p.circle) { if (!still) p.a += p.v * dt; p.fx = p.circle[0] + Math.cos(p.a) * p.rad; p.fy = p.circle[1] + Math.sin(p.a) * p.rad; continue; }
      if (!still) p.p += p.dir * p.v * dt;
      if (p.p > p.st.b + .5) { p.p = p.st.b + .5; p.dir = -1; }
      if (p.p < p.st.a - .5) { p.p = p.st.a - .5; p.dir = 1; }
      if (p.st.axis === 'x') { p.fx = p.p; p.fy = p.st.c + p.side; } else { p.fx = p.st.c + p.side; p.fy = p.p; }
    }
  }

  /* ---------- Zeichnen ---------- */
  // Kundengebäude: zuerst nach Branche im Namen, sonst nach Art; Varianten aus dem Namen gestreut
  function customerBuilding(c, cx, cy) {
    const st = styleAt(c.x, c.y), h = hashStr(c.id + c.name), v = h % 4, n = String(c.name).toLowerCase();
    const o = { name: c.name, size: c.size, seed: h, tx: c.x, ty: c.y };
    const kind = c.kind || { rural: h % 3 ? 'workshop' : 'farm', town: 'house', campus: 'school', industry: 'factory', city: 'office', lake: 'house' }[st] || 'house';
    const P = (list, k) => list[(h >>> (k || 0)) % list.length];
    if (kind === 'corp') return corpBuilding(c, cx, cy, h);
    if (/segel|boots(?!werft)|tauch|strandbad|kiosk|ruderclub|yacht|fischerei/.test(n)) return boathouse(cx, cy, { flags: /segel|yacht|ruder/.test(n), umbrellas: /strand|kiosk/.test(n), wall: P(['#cfa77a', '#e9e1cf', '#b9d3e6']), roof: P(['#3f5a6b', '#8e3331', '#4f6b8a'], 2) });
    if (/camping/.test(n)) return camping(cx, cy, o);
    if (/restaurant|terrassen|räucherei/.test(n)) return inn(cx, cy, { roof: P(ROOFS, 2) });
    if (/seehotel|wellnesshotel|kurhaus/.test(n)) return villa(cx, cy, { wall: P(['#f2ead8', '#e9eef2', '#f6efe4'], 2), roof: P(['#4d5560', '#8e3331'], 3) });
    if (/schule|gymnas/.test(n) && !/fahrschule|tanzschule|musikschule|segelschule|tauchschule/.test(n)) return school(cx, cy);
    if (/apothek/.test(n)) return practice(cx, cy, { sign: '#2f9e5b', plant: v % 2, h: 22 + (v > 1 ? 8 : 0), wall: P(['#f4f6f8', '#f6efe4', '#eef4ea'], 3) });
    if (/praxis|physio|augenzentrum|hörakustik|optiker|kosmetik|friseur/.test(n)) {
      const sign = /tier/.test(n) ? '#8d4bd1' : /zahn/.test(n) ? '#3d8bff' : /optik|augen|hör/.test(n) ? '#f2a531' : /kosmetik|friseur/.test(n) ? '#e85a9b' : /kinder/.test(n) ? '#ff8a3d' : '#2f6fd6';
      if (/optiker|kosmetik|friseur/.test(n) && v % 2) return shopHouse(cx, cy, { col: P(SHOP), awn: [sign, '#fff'], roof: P(ROOFS, 2) });
      return practice(cx, cy, { sign, plant: v > 1, h: 22 + (v % 2) * 8, wall: P(['#f4f6f8', '#f6efe4', '#eef4ea', '#f3eef8'], 3) });
    }
    if (/klinikum|privatklinik/.test(n)) return hospital(cx, cy, o);
    if (st === 'city' && /bankhaus|hotel|versicherung|agentur|stadtverwaltung|börse/.test(n) && v < 3)
      return tower(cx, cy, { h: 64 + (h % 5) * 10, col: P(TOWER, 2), style: P(['glass', 'grid', 'band'], 3), seed: h, cols: 3 + (h % 3), hw: 22 + (h % 4) });
    if (/werft/.test(n)) { const r = warehouse(cx, cy, Object.assign(o, { col: '#d7dde2', band: '#2f6fd6' })); crane(cx + 26, cy + 6, 46, 0, '#f2a531'); return { h: Math.max(r.h, 60) }; }
    if (/kraftwerk/.test(n)) return power(cx, cy, o);
    if (/solar/.test(n)) return power(cx, cy, { solar: true });
    if (/kühlhaus/.test(n)) return coldStore(cx, cy, o);
    if (/kanzlei|notariat|steuer|rechtsanw|architekt|immobilien/.test(n))
      return v % 2 ? villa(cx, cy, { wall: P(['#f2ead8', '#e9eef2', '#f3e1d3', '#ecebe4'], 2), roof: P(['#4d5560', '#6b4a3a', '#3f5a6b'], 4) }) : townhouse(cx, cy, { h: 30 + (v > 1 ? 12 : 0), col: P(BRICK, 2), seed: h });
    if (/gasthof|hofcafé|gasthaus|wirtshaus/.test(n)) return inn(cx, cy, { roof: P(ROOFS, 2) });
    if (/café|wein|buchhand|bioladen|blumen|reisebüro|fahrschule|musikschule/.test(n))
      return v % 2 ? shopHouse(cx, cy, { col: P(SHOP), awn: P(AWN, 2), roof: P(ROOFS, 4) }) : shop(cx, cy, { h: 19 + v * 2, col: P(SHOP), awn: P(AWN, 2) });
    if (/spedition|logistik|großhandel|getränkehandel|baustoff|getreidelager|containerdienst|schiffsausrüster/.test(n)) return depot(cx, cy, Object.assign(o, { col: P(['#dfe3e6', '#e9e1cf', '#c9d6df', '#e6d3c0']), band: P(['#2f6fd6', '#e8473f', '#3aa365', '#f2a531'], 2) }));
    if (/autohaus|reifen/.test(n)) return showroom(cx, cy, Object.assign(o, { accent: P(['#e8473f', '#2f6fd6', '#3b3f47', '#3aa365'], 2) }));
    if (/baumarkt|möbelhaus|fliesenwelt|küchenstudio|kaufhaus|getränkemarkt/.test(n)) return bigStore(cx, cy, { accent: P(['#f2a531', '#e8473f', '#2f6fd6', '#3aa365'], 2), wall: P(['#e8e3d6', '#dfe3e6'], 3) });
    if (/verlag|ingenieur|versicherung|gewerbehof|werbetechnik|fitness|stadtbücherei/.test(n) || kind === 'office')
      return v === 3 ? modern(cx, cy, .84, 28, h % 2 ? '#b5574a' : '#e9e6df', P(['#a7c9de', '#c9a27e', '#9fb8c9']), { glass: h % 2 === 0 })
        : officeBlock(cx, cy, { h: 26 + v * 6, wall: P(['#e9e6df', '#dfe6ea', '#f2e6cf', '#d8d2c8'], 2), accent: P(['#2f6fd6', '#e8473f', '#3aa365', '#8d4bd1', '#f2a531'], 3), stair: v === 1, seed: h });
    const k2 = /biohof|hofkäserei|hofladen|gärtnerei|baumschule|imkerei|reiterhof|mosterei|landmaschinen|landtechnik/.test(n) ? 'farm'
      : /werkstatt|kfz|schreinerei|tischlerei|elektro |sanitär|malerbetrieb|dachdeck|zimmerei|heizungsbau|fliesenleger|sägewerk/.test(n) && st === 'rural' ? 'workshop'
      : /bäckerei|metzgerei|dorfladen|blumen/.test(n) ? 'shop' : kind;
    if (k2 !== kind) return customerBuilding(Object.assign({}, c, { kind: k2 }), cx, cy);
    if (kind === 'workshop') return workshop(cx, cy, Object.assign(o, { wall: pick(['#efe9dc', '#e6eef2', '#f3e3b3', '#e8e1d3'], (h % 97) / 97) }));
    if (kind === 'farm') {
      if (v % 2) return farm(cx, cy, o);
      const r = barn(cx - 6, cy - 4, { wall: P(['#a0522d', '#8e3b2e', '#7a5a3a']) }); timberHouse(cx + 16, cy + 8, { s: .4, h: 18, roof: P(ROOFS, 2) });
      if (/käse|hof|bio/.test(n)) { cow(cx - 26, cy + 10, h); cow(cx - 18, cy + 15, h + 1); }
      return r;
    }
    if (kind === 'warehouse') return warehouse(cx, cy, Object.assign(o, { col: pick(['#dfe3e6', '#e9e1cf', '#c9d6df'], (h % 89) / 89), band: pick(['#2f6fd6', '#e8473f', '#3aa365', '#f2a531'], (h % 83) / 83) }));
    if (kind === 'factory') {
      if (/chemie|kunststoff|pharma/.test(n) && v % 2) { tanks(cx + 22, cy + 10); }
      return factory(cx, cy, Object.assign(o, { wall: P(['#dcd6c9', '#d7dde2', '#e6dccb', '#cfd6cf'], 2) }));
    }
    if (kind === 'shop') return st === 'rural' && v % 2 ? shopHouse(cx, cy, { col: P(SHOP), awn: P(AWN, 2), roof: P(ROOFS, 4) }) : v === 3 ? shopHouse(cx, cy, { col: P(SHOP), awn: P(AWN, 2), roof: P(ROOFS, 4) }) : shop(cx, cy, { h: 19 + v * 2, col: P(SHOP), awn: P(AWN, 2) });
    if (kind === 'townhouse') return v === 1 ? villa(cx, cy, { wall: P(['#f2ead8', '#e9eef2', '#f3e1d3'], 2) }) : townhouse(cx, cy, { h: 30 + (v > 1 ? 12 : 0), col: P(BRICK, 2), seed: h });
    if (kind === 'house') {
      if (v === 1) return hipHouse(cx, cy, { wall: P(WALLS, 2), roof: P(ROOFS, 4), h: 18 + (h % 3) * 5, garage: true, solar: h % 2 === 0, s: 1.1 });
      if (v === 2 && st === 'rural') return timberHouse(cx, cy, { h: 30, roof: P(ROOFS, 4), chimney: true });
      if (v === 2) return bungalow(cx, cy, { wall: P(['#f2efe9', '#e9eef2', '#f3e3b3']), pool: h % 3 === 0 });
      return gable(cx, cy, .72, h % 2 ? 30 : 22, WALLS[h % WALLS.length], ROOFS[h % ROOFS.length], { door: true, chimney: h % 3 === 0, garage: v === 3 });
    }
    if (st === 'city' && h % 3 === 0) return tower(cx, cy, { h: 70 + (h % 4) * 12, col: TOWER[h % TOWER.length], style: h % 2 ? 'glass' : 'grid', seed: h, cols: 4 });
    return modern(cx, cy, .84, 28, h % 2 ? '#b5574a' : '#e9e6df', ['#a7c9de', '#c9a27e', '#9fb8c9'][h % 3], { glass: h % 2 === 0 });
  }
  function hq(f, cx, cy, t) { return hqBuilding(f, cx, cy, t || 0); }
  function drawObj(o, now, marks) {
    const cx = o.sx, cy = o.sy;
    switch (o.k) {
      case 'tree': tree(cx, cy, o.v, now, o.t, o.s); return;
      case 'bush': bush(cx, cy, o.v); return;
      case 'flowers': flowers(cx, cy, o.v); return;
      case 'bench': bench(cx, cy, o.ax); return;
      case 'lamp': lamp(cx, cy); return;
      case 'bus': busStop(cx, cy, o.side); return;
      case 'light': { const cyc = (now / 1000 + o.ph * 4) % 8; trafficLight(cx, cy, RM.matches ? 2 : cyc < 3.4 ? 2 : cyc < 4 ? 1 : 0); return; }
      case 'goal': line([cx - 5, cy + 2], [cx - 5, cy - 6], '#fff', 1.2); line([cx + 5, cy - 2], [cx + 5, cy - 10], '#fff', 1.2); line([cx - 5, cy - 6], [cx + 5, cy - 10], '#fff', 1.2); return;
      case 'kid': person(cx, cy, o.p, now); return;
      case 'sheep': sheep(cx, cy, o.v); return;
      case 'cow': cow(cx, cy, o.v); return;
      case 'hay': hay(cx, cy); return;
      case 'boat': boat(cx, cy, o.v); return;
      case 'jetty': jetty(o.x, o.y, o.ax); return;
      case 'fountain': fountain(cx, cy, now); return;
      case 'veh': o.c.fx = o.x; o.c.fy = o.y; vehicle(o.c); return;
      case 'fence': {
        const x = o.x, y = o.y, T = tp(x, y, -.47, -.47), R = tp(x, y, .47, -.47), B = tp(x, y, .47, .47), L = tp(x, y, -.47, .47);
        if (!isRoad(x - 1, y)) fenceEdge(L, T);
        if (!isRoad(x, y - 1)) fenceEdge(T, R);
        if (!isRoad(x + 1, y)) fenceEdge(R, B);
        if (!isRoad(x, y + 1)) fenceEdge(B, L);
        return;
      }
      case 'lot': {
        const l = o.lot;
        if (l.type === 'tower') tower(cx, cy, { h: l.h, col: l.col, style: l.style, seed: l.seed, cols: l.cols, hw: l.hw });
        else if (l.type === 'townhouse') townhouse(cx, cy, { h: l.h, col: l.col, seed: l.seed });
        else if (l.type === 'shop') shop(cx, cy, { h: l.h, col: l.col, awn: l.awn });
        else if (l.type === 'gable') { const r = gable(cx, cy, .62, l.h, l.wall, l.roof, { door: true, chimney: l.seed % 3 === 0 }); if (r.chimney) marks.smoke.push([r.chimney, l.seed]); }
        else if (l.type === 'warehouse') warehouse(cx, cy, { col: l.col, band: l.band, size: 2 });
        else if (l.type === 'tanks') tanks(cx, cy);
        else if (l.type === 'containers') containers(cx, cy, l.seed);
        else if (l.type === 'modern') modern(cx, cy, .78, l.h, l.wall, '#a7c9de', { glass: l.seed % 2 === 0 });
        else if (l.type === 'timber') { const r = timberHouse(cx, cy, { h: l.h, roof: l.roof, chimney: l.seed % 2 === 0, s: .6 }); if (r.chimney) marks.smoke.push([r.chimney, l.seed]); }
        else if (l.type === 'hip') hipHouse(cx, cy, { wall: l.wall, roof: l.roof, h: l.h, garage: l.seed % 3 === 0, solar: l.seed % 4 === 1, ridge: l.seed % 2 ? .3 : 0 });
        else if (l.type === 'bungalow') bungalow(cx, cy, { wall: l.wall, pool: l.seed % 3 === 0 });
        else if (l.type === 'barn') barn(cx, cy, { wall: l.wall });
        else if (l.type === 'rowhouses') rowHouses(cx, cy, { seed: l.seed });
        else if (l.type === 'shophouse') shopHouse(cx, cy, { col: l.col, awn: l.awn, roof: l.roof });
        return;
      }
      case 'hq': {
        const f = (o.f.branch ? o.f : firmNow.get(o.f.id)) || o.f, isHover = hover && hover.kind === 'firm' && hover.id === f.id;
        if (f.mine || isHover) { ctx.strokeStyle = f.mine ? f.color : 'rgba(255,255,255,.95)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(cx, cy, 33, 16.5, 0, 0, 6.2832); ctx.stroke(); }
        const bk = f.id + (f.branch ? '@' + f.x + ',' + f.y : ''), bt = bounce.get(bk), bp = bt ? (now - bt) / 900 : 1;
        if (bp < 1) { const k = Math.sin(bp * Math.PI * 3) * (1 - bp) * .12; ctx.save(); ctx.translate(cx, cy); ctx.scale(1 - k * .6, 1 + k); ctx.translate(-cx, -cy); }
        const r = hq(f, cx, cy, now); o.bh = r.h || 60;
        if (bp < 1) ctx.restore(); else if (bt) bounce.delete(bk);
        if (r.roof) marks.flags.push([r.roof[0] + 4, r.roof[1] + 2, f.color]); else marks.flags.push([cx + 16, cy - r.h + 12, f.color]);
        // Firmenlogo: Schild auf dem Dach, bei Garage und Niederlassung auf einem Pfosten im Hof
        if (window.BCLogos && f.logo) {
          if (r.roof && !f.branch) { const lx = r.roof[0] - 10, ly = r.roof[1] - 10; line([lx - 4, ly + 8], [lx - 4, ly + 13], '#5b6067', 1.2); line([lx + 4, ly + 8], [lx + 4, ly + 13], '#5b6067', 1.2); window.BCLogos.draw(ctx, f.logo, f.color, lx, ly, 16); }
          else { const lx = cx - (r.hw || 20) - 2, ly = cy + 4; line([lx, ly + 10], [lx, ly - 4], '#5b6067', 1.4); window.BCLogos.draw(ctx, f.logo, f.color, lx, ly - 10, 13); }
        }
        if (f.titles && f.titles.length && !f.branch) marks.titles.push([cx, cy - r.h - 6, f.titles, f.color]);
        if (f.construction) marks.bars.push([cx, cy - r.h - 8, f.construction.progress || 0, f.color]);
        if (!f.branch || isHover) marks.labels.push([f.name + (f.branch ? ' (Niederlassung)' : ''), f.color, cx, cy, f.mine, f.logo, isHover ? f.slogan : '']);
        hits.push({ kind: 'firm', id: f.id, x0: cx - 30, y0: cy - r.h, x1: cx + 30, y1: cy + 30 });
        return;
      }
      case 'cust': {
        const c = custNow.get(o.c.id) || o.c, isHover = hover && hover.kind === 'customer' && hover.id === c.id;
        if (!c.selected && !isHover) { ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.ellipse(cx, cy, 31, 15.5, 0, 0, 6.2832); ctx.stroke(); ctx.setLineDash([]); }
        if (c.selected || isHover) {
          ctx.strokeStyle = c.selected ? youCol() : 'rgba(255,255,255,.95)'; ctx.lineWidth = 3;
          const pr = c.selected && !RM.matches ? 2 * Math.sin(now / 250) : 0;
          ctx.beginPath(); ctx.ellipse(cx, cy, 31 + pr, 15.5 + pr / 2, 0, 0, 6.2832); ctx.stroke();
        }
        const r = custSprite(c, cx, cy, o); o.bh = r.h || 40;
        if (r.chimney) marks.smoke.push([r.chimney, hashStr(c.id), c.kind === 'factory' ? 2 : 1]);
        if (c.holderColor) marks.flags.push([cx + 24, cy - 2, c.holderColor]);
        // Ausschreibungen stehen unter Anfragen, nicht auf der Karte
        if (isHover || showNames) marks.labels.push([c.name, '#24452d', cx, cy, false]);
        hits.push({ kind: 'customer', id: c.id, x0: cx - 32, y0: cy - r.h - 34, x1: cx + 32, y1: cy + 18 });
      }
    }
  }


  /* ---------- Ereignisse: Firmenwagen und Hinweise ---------- */
  // Spielerfarbe aus app.js (--you), sonst Orange
  let youC = null, youT = 0;
  function youCol() { const t = performance.now(); if (!youC || t - youT > 2000) { youC = getComputedStyle(document.documentElement).getPropertyValue('--you').trim() || '#ff7a1a'; youT = t; } return youC; }
  const ICON = { trophy: ['🏆', '#f2a531'], badge: ['✦', '#8d4bd1'], bid: ['€', '#ff7a1a'], win: ['✓', '#2b9a43'], lose: ['✗', '#d64545'], project: ['⚙', '#2f6fd6'], done: ['✓', '#2b9a43'], money: ['€', '#2b9a43'],
    hire: ['+', '#2f6fd6'], won: ['€', '#2b9a43'], switch: ['⇄', '#8d4bd1'], alert: ['!', '#d64545'], levelup: ['★', '#f2c230'], quit: ['−', '#d64545'], sick: ['✚', '#d64545'], warn: ['!', '#f2a531'], build: ['▲', '#8d4bd1'], star: ['★', '#f2c230'], ticket: ['🎫', '#2f6fd6'], visit: ['☕', '#8a5a33'] };
  function nearestRoad(x, y) {
    let best = null, bd = 1e9;
    for (const k of roadSet) { const [rx, ry] = k.split(',').map(Number), d = Math.abs(rx - x) + Math.abs(ry - y); if (d < bd) { bd = d; best = [rx, ry]; } }
    return best;
  }
  function roadPath(a, b) {
    const s0 = nearestRoad(a[0], a[1]), s1 = nearestRoad(b[0], b[1]); if (!s0 || !s1) return [a, b];
    const key = p => p[0] + ',' + p[1], prev = new Map([[key(s0), null]]), q = [s0];
    while (q.length) {
      const c = q.shift(); if (c[0] === s1[0] && c[1] === s1[1]) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = [c[0] + dx, c[1] + dy], k = key(n); if (isRoad(n[0], n[1]) && !prev.has(k)) { prev.set(k, c); q.push(n); } }
    }
    if (!prev.has(key(s1))) return [a, b];
    const path = []; for (let c = s1; c; c = prev.get(key(c))) path.unshift(c);
    // nur Eckpunkte behalten
    const pts = [path[0]];
    for (let i = 1; i < path.length - 1; i++) { const p = path[i - 1], c = path[i], n = path[i + 1]; if ((c[0] - p[0]) !== (n[0] - c[0]) || (c[1] - p[1]) !== (n[1] - c[1])) pts.push(c); }
    if (path.length > 1) pts.push(path[path.length - 1]);
    return [a, ...pts, b];
  }
  function addEvents(list, now) {
    let fresh = list.filter(e => e && e.id !== undefined && !seenEv.has(e.id));
    fresh.forEach(e => seenEv.add(e.id));
    const quiet = firstEv;
    if (firstEv) { firstEv = false; fresh = fresh.slice(-6); }
    for (const e of fresh) {
      if (e.type === 'trip' && e.from && e.to && roadSet.size) {
        const { segs, len } = firmRoute(e.from, e.to, 2), speed = Math.max(2.2, len / 10), f = firmNow.get(e.firm);
        trips.push({ e, segs, len, speed, t0: now, van: { type: 'fvan', col: e.color || '#2f6fd6', logo: f && f.logo, mine: e.mine, axis: 'x', dir: 1, fx: e.from[0], fy: e.from[1] } });
      } else if (e.type === 'pop' && e.x !== undefined) pushPop(e, now, quiet);
    }
    if (seenEv.size > 2000) seenEv = new Set([...seenEv].slice(-1000));
  }
  function segsOf(pts) {
    let len = 0; const segs = [];
    for (let i = 1; i < pts.length; i++) { const l = Math.abs(pts[i][0] - pts[i - 1][0]) + Math.abs(pts[i][1] - pts[i - 1][1]); segs.push([pts[i - 1], pts[i], len, l]); len += l; }
    return { segs, len };
  }
  // Laufende Kundeneinsätze: Wagen fährt los, parkt beim Kunden, solange gearbeitet wird, und fährt danach zurück
  let firstSync = true;
  function syncShuttles(list, now) {
    const keep = new Set(), perCust = new Map();
    for (const t of list || []) {
      if (!t || !t.from || !t.to) continue;
      const k = t.firmId + '|' + t.from.join(',') + '|' + t.to.join(',') + '|' + t.kind; keep.add(k);
      const ck = t.to.join(','), slot = perCust.get(ck) || 0; perCust.set(ck, slot + 1);
      const old = shuttles.get(k);
      if (old && old.state !== 'back') { old.t = t; continue; }
      const { segs, len } = firmRoute(t.from, t.to, slot), f = firmNow.get(t.firmId);
      shuttles.set(k, { t, segs, len, state: firstSync ? 'park' : 'out', t0: now, d: firstSync ? len : 0,
        van: { type: 'fvan', col: t.color || '#2f6fd6', logo: f && f.logo, mine: t.mine, axis: 'x', dir: 1, fx: t.from[0], fy: t.from[1] } });
    }
    for (const [k, sh] of shuttles) if (!sh.ev && !keep.has(k) && sh.state !== 'back') { sh.state = 'back'; if (sh.d > sh.len) sh.d = sh.len; }
    if (list) firstSync = false;
  }
  function placeVan(v, segs, d, rev) {
    const sg = segs.find(g => d >= g[2] && d <= g[2] + g[3]) || segs[segs.length - 1]; if (!sg) return;
    const u = sg[3] ? (d - sg[2]) / sg[3] : 1, a = sg[0], b = sg[1], dx = b[0] - a[0], dy = b[1] - a[1];
    v.axis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y'; v.dir = ((v.axis === 'x' ? dx : dy) >= 0 ? 1 : -1) * (rev ? -1 : 1);
    const lane = sg[4] === false ? 0 : v.dir > 0 ? .2 : -.2;
    v.fx = a[0] + dx * u + (v.axis === 'y' ? -lane : 0); v.fy = a[1] + dy * u + (v.axis === 'x' ? lane : 0);
  }
  // Weg eines Firmenwagens: aus der Hofeinfahrt des Firmensitzes über die Straßen bis vor die Tür des Kunden
  function firmRoute(from, to, slot) {
    const pts = roadPath(from, to);
    if (pts.length < 3) return segsOf(pts);
    const n = pts.length, side = ((slot || 0) % 3 - 1) * .18;
    pts[0] = lerp(from, pts[1], .32);
    const park = lerp(pts[n - 2], to, .34), ax = Math.abs(to[0] - pts[n - 2][0]) >= Math.abs(to[1] - pts[n - 2][1]);
    pts[n - 1] = ax ? [park[0], park[1] + side] : [park[0] + side, park[1]];
    const r = segsOf(pts); r.segs.forEach((g, i) => { g[4] = i > 0 && i < r.segs.length - 1; });
    return r;
  }
  const SOUND_OF = { trophy: 'levelup', badge: 'levelup', won: 'win', win: 'win', money: 'coin', done: 'done', build: 'build', levelup: 'levelup', star: 'levelup', alert: 'alert', warn: 'alert', sick: 'alert', hire: 'hire', lose: 'lose', quit: 'lose', switch: 'lose', bid: 'click', project: 'notify', ticket: 'notify', visit: 'click' };
  const sfx = n => { if (window.BCSound && n) window.BCSound.play(n); };
  function burst(x, y, kind, n, col) {
    if (RM.matches || low()) return;
    const [sx, sy] = iso(x, y), cols = ['#ff7a1a', '#2f6fd6', '#3aa365', '#f2c230', '#e8473f', '#8d4bd1'];
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - .5) * (kind === 'coin' ? 1.4 : 2.4), v = 90 + Math.random() * 120;
      parts.push({ x: sx + (Math.random() - .5) * 20, y: sy - 40, vx: Math.cos(a) * v * .6, vy: Math.sin(a) * v, life: 0, max: 1.1 + Math.random() * .7, kind, col: kind === 'confetti' ? (Math.random() < .35 && col ? col : pick(cols, Math.random())) : col, rot: Math.random() * 6, vr: (Math.random() - .5) * 12 });
    }
    if (parts.length > 400) parts.splice(0, parts.length - 400);
  }
  function effectFor(e, quiet) {
    const ic = e.icon;
    if (e.mine && !quiet) sfx(SOUND_OF[ic]);
    if (quiet) return;
    if (ic === 'money' || ic === 'won' || ic === 'win') burst(e.x, e.y, 'coin', e.mine ? 14 : 5, '#f2c230');
    else if (ic === 'trophy' || ic === 'badge') burst(e.x, e.y, ic === 'trophy' ? 'confetti' : 'star', e.mine ? 36 : 10, e.color);
    else if (ic === 'build' || ic === 'levelup') burst(e.x, e.y, ic === 'build' ? 'confetti' : 'star', e.mine ? 40 : 14, e.color);
    else if (ic === 'done') burst(e.x, e.y, 'star', e.mine ? 10 : 4, '#3aa365');
  }
  function stepParts(dt) {
    parts = parts.filter(p => { p.life += dt; p.vy += 260 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .99; p.rot += p.vr * dt; return p.life < p.max; });
  }
  function drawParts() {
    for (const p of parts) {
      const a = Math.min(1, (p.max - p.life) / .35);
      ctx.save(); ctx.globalAlpha = a; ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      if (p.kind === 'coin') { const w = Math.abs(Math.cos(p.rot * 1.5)) * 4 + .8; ctx.fillStyle = '#e0a520'; ctx.beginPath(); ctx.ellipse(0, 0, w, 4.4, 0, 0, 6.2832); ctx.fill(); ctx.fillStyle = '#ffd95a'; ctx.beginPath(); ctx.ellipse(0, 0, w * .7, 3.2, 0, 0, 6.2832); ctx.fill(); }
      else if (p.kind === 'star') { ctx.fillStyle = p.col || '#f2c230'; ctx.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 1.6 : 4, an = i * Math.PI / 5; ctx.lineTo(Math.cos(an) * r, Math.sin(an) * r); } ctx.closePath(); ctx.fill(); }
      else { ctx.fillStyle = p.col; ctx.fillRect(-2.5, -1.4, 5, 2.8); }
      ctx.restore();
    }
  }
  function pushPop(e, now, quiet) {
    effectFor(e, quiet);
    const used = new Set(pops.filter(p => p.e.x === e.x && p.e.y === e.y).map(p => p.slot));
    let slot = 0; while (used.has(slot)) slot++;
    if (slot < 4) pops.push({ e, t0: now, slot });
  }
  function moveTrips(now) {
    const dts = Math.min(.1, (now - (moveTrips.last || now)) / 1000); moveTrips.last = now;
    for (const [k, sh] of shuttles) {
      const sp = 1.8 * (RM.matches ? 99 : 1);
      sh.visible = true;
      if (sh.state === 'out') { sh.d += sp * dts; if (sh.d >= sh.len) { sh.d = sh.len; sh.state = 'park'; } placeVan(sh.van, sh.segs, sh.d); }
      else if (sh.state === 'park') { placeVan(sh.van, sh.segs, sh.len); if (sh.until && now > sh.until) sh.state = 'back'; }
      else {
        sh.d -= sp * dts; if (sh.d <= 0) { shuttles.delete(k); continue; }
        placeVan(sh.van, sh.segs, sh.d, true);
      }
      sh.van.parked = sh.state === 'park';
    }
    trips = trips.filter(t => {
      const d = RM.matches ? t.len : (now - t.t0) / 1000 * t.speed;
      if (d >= t.len) {
        pushPop({ x: t.e.to[0], y: t.e.to[1], icon: t.e.icon || 'bid', text: t.e.text, color: t.e.color, mine: t.e.mine }, now, false);
        if (!RM.matches) shuttles.set('ev' + t.e.id, { t: { kind: t.e.kind || 'visit', color: t.e.color, mine: false }, segs: t.segs, len: t.len, state: 'park', d: t.len, until: now + 2500, van: t.van, ev: true });
        return false;
      }
      placeVan(t.van, t.segs, d);
      return true;
    });
    pops = pops.filter(p => now - p.t0 < 4500);
  }
  function drawPops(now, marks) {
    for (const t of trips) { const p = iso(t.van.fx, t.van.fy); marks.tripIcons.push([p[0], p[1] - 22, t.e.icon || 'bid', t.e.color, t.e.mine]); }
    for (const sh of shuttles.values()) if (sh.visible && sh.t.kind === 'support') {
      const p = iso(sh.van.fx, sh.van.fy), on = RM.matches || Math.floor(now / 250) % 2;
      ctx.save(); ctx.shadowColor = '#3d8bff'; ctx.shadowBlur = on ? 10 : 0; dot(p[0], p[1] - TH * 0 - 12, 2.2, on ? '#5aa0ff' : '#1d3f8a'); ctx.restore();
    } else if (sh.visible && sh.t.mine && sh.state === 'park') {
      const p = iso(sh.van.fx, sh.van.fy), y = p[1] - 24 + (RM.matches ? 0 : Math.sin(now / 350) * 1.5);
      ctx.fillStyle = '#fff'; ctx.strokeStyle = sh.t.color || '#2f6fd6'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(p[0], y, 6.5, 0, 6.2832); ctx.fill(); ctx.stroke();
      ctx.font = '8px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#000'; ctx.fillText('🔧', p[0], y + 3);
    }
    for (const [x, y, icon, col, mine] of marks.tripIcons) {
      const ic = ICON[icon] || ICON.star, r = mine ? 7 : 5.5;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = col || ic[1]; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ic[1]; ctx.font = `700 ${r * 1.4}px Nunito, sans-serif`; ctx.textAlign = 'center'; ctx.fillText(ic[0], x, y + r * .5);
    }
    for (const p of pops) {
      const e = p.e, a = (now - p.t0) / 4500, ic = ICON[e.icon] || ICON.star, [cx, cy] = iso(e.x, e.y);
      const sc = Math.min(1, 1.5 / cam.k), y = cy - (70 + p.slot * 36 + (RM.matches ? 0 : a * 30)) * sc, alpha = a < .1 ? a / .1 : a > .75 ? (1 - a) / .25 : 1, r = e.mine ? 13 : 10;
      ctx.save(); ctx.globalAlpha = Math.max(0, alpha);
      if (sc < 1) { ctx.translate(cx, y); ctx.scale(sc, sc); ctx.translate(-cx, -y); } // beim nahen Reinzoomen nicht riesig
      ctx.fillStyle = '#fff'; ctx.strokeStyle = e.color || ic[1]; ctx.lineWidth = e.mine ? 3 : 2; ctx.beginPath(); ctx.arc(cx, y, r, 0, 6.2832); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ic[1]; ctx.font = `700 ${r * 1.3}px Nunito, sans-serif`; ctx.textAlign = 'center'; ctx.fillText(ic[0], cx, y + r * .45);
      if (e.text) {
        ctx.font = '700 11px Nunito, sans-serif'; const tw = ctx.measureText(e.text).width + 12;
        ctx.fillStyle = e.mine ? (e.color || '#24452d') : 'rgba(255,255,255,.95)'; ctx.beginPath(); ctx.roundRect(cx - tw / 2, y + r + 3, tw, 17, 8.5); ctx.fill();
        ctx.fillStyle = e.mine ? '#fff' : '#24452d'; ctx.fillText(e.text, cx, y + r + 15);
      }
      ctx.restore();
    }
  }

  /* ---------- Zwischenspeicher: unbewegte Objekte als Bild ---------- */
  const BOX = { boat: [-14, 16, -28, 8], jetty: [-36, 36, -20, 24], tree: [-24, 26, -52, 12], bush: [-10, 12, -12, 6], flowers: [-8, 8, -6, 6], bench: [-8, 8, -10, 6], lamp: [-4, 8, -22, 3], bus: [-14, 14, -22, 8],
    veh: [-24, 24, -20, 14], fence: [-34, 34, -24, 20], goal: [-8, 8, -14, 6], sheep: [-9, 9, -10, 4], cow: [-10, 10, -11, 4], hay: [-6, 8, -12, 5] };
  let built = 0;
  function boxOf(o) {
    if (o.k !== 'lot') return BOX[o.k];
    const l = o.lot, top = l.type === 'tower' ? l.h + l.hw / 2 + 36 : l.type === 'townhouse' ? l.h + 34 : l.type === 'modern' ? l.h * 1.7 + 36 : l.type === 'gable' || l.type === 'timber' ? l.h + 40 : l.type === 'warehouse' ? 56 : 64;
    return [-44, 54, -top, 22];
  }
  function drawCached(o, now, marks, step) {
    const b = boxOf(o);
    if (!b || step > 4) { drawObj(o, now, marks); return; }
    if (!o.spr || o.spr.s !== step) {
      // zu viel auf einmal: altes Bild der vorigen Zoomstufe nehmen, sonst direkt zeichnen
      if (built > 24) { built++; if (o.spr) ctx.drawImage(o.spr.c, o.sx + b[0], o.sy + b[2], b[1] - b[0], b[3] - b[2]); else if (built < 80) drawObj(o, now, marks); return; }
      built++;
      const c = o.spr && o.spr.c || document.createElement('canvas'), w = Math.ceil((b[1] - b[0]) * step), h = Math.ceil((b[3] - b[2]) * step);
      c.width = w; c.height = h;
      const keep = ctx; ctx = c.getContext('2d');
      ctx.setTransform(step, 0, 0, step, -(o.sx + b[0]) * step, -(o.sy + b[2]) * step);
      const m = { flags: [], bubbles: [], labels: [], smoke: [], bars: [] };
      drawObj(o, 0, m); ctx = keep;
      o.spr = { s: step, c, smoke: m.smoke };
    }
    ctx.drawImage(o.spr.c, o.sx + b[0], o.sy + b[2], b[1] - b[0], b[3] - b[2]);
    for (const sm of o.spr.smoke) marks.smoke.push(sm);
  }
  // Kundengebäude ändern sich nie, werden aber jedes Bild neu gemalt (sie liegen über den Kacheln), und alles,
  // was davor steht, muss danach erneut drüber. Weit draußen sind alle Kunden gleichzeitig zu sehen, das waren
  // über 2000 Zeichenaufrufe je Bild. Darum dann: Gebäude samt Bäumen und Häusern davor als ein fertiges Bild.
  let custSpr = new Map(), custStep = 1;
  const CUST_SPR_MAX = 1.5;
  function custSprite(c, cx, cy, o) {
    if (custStep > CUST_SPR_MAX) return customerBuilding(c, cx, cy);
    const corp = c.kind === 'corp', bx = corp ? 120 : 70, top = corp ? 300 : 200, bot = corp ? 70 : 40;
    const key = c.id + '|' + c.name + '|' + c.kind + '|' + c.look + '|' + c.x + ',' + c.y;
    let e = custSpr.get(key);
    if (!e || e.s !== custStep) {
      if (custSpr.size > 400) custSpr.clear();
      const cvs = e && e.c || document.createElement('canvas'), sc = custStep;
      cvs.width = Math.ceil(2 * bx * sc); cvs.height = Math.ceil((top + bot) * sc);
      const keep = ctx; ctx = cvs.getContext('2d');
      let r;
      try {
        ctx.setTransform(sc, 0, 0, sc, bx * sc, top * sc);
        r = customerBuilding(c, 0, 0);
        // was davor steht, wie beim Zeichnen mit Verdeckung
        const front = [], d = c.x + c.y, hh = (r.h || 40) + 12;
        queryStatics(o.sx - 36, o.sx + 36, o.sy - hh, o.sy + 18, s => { if (s.d > d || (s.d === d && s.x > c.x)) front.push(s); });
        front.sort((a, b) => a.d - b.d || a.x - b.x);
        ctx.setTransform(sc, 0, 0, sc, (bx - o.sx) * sc, (top - o.sy) * sc);
        const junk = { flags: [], bubbles: [], labels: [], smoke: [], bars: [], titles: [] };
        for (const s of front) drawObj(s, 0, junk);
      } finally { ctx = keep; }
      e = { s: custStep, c: cvs, r: { ...r, chimney: r.chimney ? [r.chimney[0], r.chimney[1]] : null } };
      custSpr.set(key, e);
    }
    ctx.drawImage(e.c, cx - bx, cy - top, 2 * bx, top + bot);
    return { ...e.r, chimney: e.r.chimney ? [cx + e.r.chimney[0], cy + e.r.chimney[1]] : null };
  }
  function shimmer(x, y, now) {
    const [cx, cy] = iso(x, y), ph = (now / 1600 + hxy(x, y)) % 1;
    line([cx - 8 + ph * 6, cy - 2 + ph * 3], [cx + 2 + ph * 6, cy + 3 + ph * 3], `rgba(255,255,255,${.5 * Math.sin(ph * 3.14)})`, 1.2);
  }
  /* ---------- Kacheln: Boden und unbewegte Objekte als fertige Bilder ----------
     Die Karte wird in Kacheln zu 512 Bildpunkten je Zoomstufe vorgezeichnet. Pro Bild werden
     nur noch die sichtbaren Kacheln kopiert, darüber kommen Bewegtes, Kunden und Firmensitze.
     Was vor etwas Bewegtem steht, wird danach noch einmal drübergemalt (Verdeckung). */
  const CHUNK = 512, PAD = 2, LOWS = Math.pow(1.5, -2), GC = 64;
  // je Kachel rund 1 MB Grafikspeicher: am Handy weniger aufheben, damit iOS die Seite nicht neu lädt
  const MAXCH = (navigator.deviceMemory && navigator.deviceMemory <= 4) || Math.min(screen.width, screen.height) < 820 ? 40 : 96;
  let bgC = null, bgKey = '', bgPrev = '', gen = 0;
  let chunks = new Map(), jobs = [], grid = new Map(), liveStatics = [], smokeOf = new Map(), lastFull = 0;
  function resetChunks() { gen++; chunks = new Map(); jobs = []; lastFull = 0; smokeOf = new Map(); }
  function indexStatics() {
    grid = new Map(); liveStatics = []; custSpr = new Map();
    statics.forEach((o, i) => {
      o.i = i; o.stamp = 0;
      const b = boxOf(o);
      if (!b) { liveStatics.push(o); return; }
      o.bx0 = o.sx + b[0]; o.bx1 = o.sx + b[1]; o.by0 = o.sy + b[2]; o.by1 = o.sy + b[3];
      for (let gx = Math.floor(o.bx0 / GC); gx <= Math.floor(o.bx1 / GC); gx++) for (let gy = Math.floor(o.by0 / GC); gy <= Math.floor(o.by1 / GC); gy++) {
        const k = gx * 4096 + gy; let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(o);
      }
    });
  }
  function queryStatics(x0, x1, y0, y1, fn) {
    for (let gx = Math.floor(x0 / GC); gx <= Math.floor(x1 / GC); gx++) for (let gy = Math.floor(y0 / GC); gy <= Math.floor(y1 / GC); gy++) {
      const l = grid.get(gx * 4096 + gy); if (!l) continue;
      for (const o of l) if (o.bx1 > x0 && o.bx0 < x1 && o.by1 > y0 && o.by0 < y1) fn(o);
    }
  }
  function makeJob(s, i, j) {
    const cw = CHUNK / s, x0 = i * cw - PAD / s, y0 = j * cw - PAD / s, x1 = x0 + (CHUNK + 2 * PAD) / s, y1 = y0 + (CHUNK + 2 * PAD) / s;
    const ops = ['plate'];
    for (const t of groundTiles) { const p = iso(t[0], t[1]); if (p[0] + TW + 2 > x0 && p[0] - TW - 2 < x1 && p[1] + TH + 2 > y0 && p[1] - TH - 2 < y1) ops.push(t); }
    ops.push('dist');
    const st = new Set(); queryStatics(x0, x1, y0, y1, o => st.add(o));
    for (const o of [...st].sort((p, q) => p.i - q.i)) ops.push(o);
    const c = document.createElement('canvas'); c.width = c.height = CHUNK + 2 * PAD;
    return { s, i, j, x0, y0, ops, n: 0, c, cx: c.getContext('2d'), ready: false, used: 0 };
  }
  function runJob(jb, until) {
    const keep = ctx; ctx = jb.cx; ctx.setTransform(jb.s, 0, 0, jb.s, -jb.x0 * jb.s, -jb.y0 * jb.s);
    const m = { flags: [], bubbles: [], labels: [], smoke: [], bars: [], titles: [] };
    try {
      while (jb.n < jb.ops.length) {
        const op = jb.ops[jb.n++];
        if (op === 'plate') drawPlate();
        else if (op === 'dist') { for (const ds of view.map.districts || []) if (ds.unlocked === false) { const p = iso(ds.x0, ds.y0), q = iso(ds.x1, ds.y0), r2 = iso(ds.x1, ds.y1), s2 = iso(ds.x0, ds.y1); poly([[p[0], p[1] - TH], [q[0] + TW, q[1]], [r2[0], r2[1] + TH], [s2[0] - TW, s2[1]]], 'rgba(40,60,40,.13)'); } }
        else if (Array.isArray(op)) { const [x, y] = op; if (!inMap(x, y)) drawRing(x, y); else if (isWater(x, y)) drawLake(x, y); else if (isRoad(x, y)) drawRoad(x, y); else drawLotGround(x, y, lots.get(x + ',' + y)); }
        else { m.smoke.length = 0; drawObj(op, 0, m); if (m.smoke.length) smokeOf.set(op, m.smoke.slice()); }
        if ((jb.n & 7) === 0 && performance.now() > until) break;
      }
    } finally { ctx = keep; }
    if (jb.n >= jb.ops.length) { jb.ready = true; jb.ops = null; gen++; }
  }
  // sichtbare Kacheln einer Stufe; fehlende werden (falls gewünscht) in Auftrag gegeben
  function layer(s, r, drawIt, want) {
    const cw = CHUNK / s, i0 = Math.max(0, Math.floor(r[0] / cw)), i1 = Math.min(Math.floor(VW / cw), Math.floor(r[1] / cw));
    const j0 = Math.max(0, Math.floor(r[2] / cw)), j1 = Math.min(Math.floor(VH / cw), Math.floor(r[3] / cw));
    let miss = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const key = s + '|' + i + '|' + j; let ch = chunks.get(key);
      if (ch && ch.ready) { ch.used = frameNo; if (drawIt) ctx.drawImage(ch.c, ch.x0, ch.y0, (CHUNK + 2 * PAD) / s, (CHUNK + 2 * PAD) / s); continue; }
      miss++;
      if (want && !ch) { ch = makeJob(s, i, j); chunks.set(key, ch); jobs.push(ch); }
      if (ch) ch.used = frameNo;
    }
    return miss;
  }
  function work(step, budget) {
    const until = performance.now() + budget;
    // veraltete Aufträge anderer Zoomstufen verwerfen, Übersicht zuerst
    jobs = jobs.filter(jb => { if (jb.s === step || jb.s === LOWS) return true; chunks.delete(jb.s + '|' + jb.i + '|' + jb.j); return false; });
    jobs.sort((a, b) => (a.s === LOWS ? 0 : 1) - (b.s === LOWS ? 0 : 1));
    while (jobs.length && performance.now() < until) { runJob(jobs[0], until); if (jobs[0].ready) jobs.shift(); }
    if (chunks.size > MAXCH) {
      const old = [...chunks.entries()].filter(([, c]) => c.ready && c.s !== LOWS && c.used < frameNo).sort((a, b) => a[1].used - b[1].used);
      for (let k = 0; k < old.length && chunks.size > MAXCH; k++) chunks.delete(old[k][0]);
    }
  }

  const LIVEBOX = { car: [-26, 26, -26, 14], ped: [-6, 6, -22, 4], kid: [-6, 6, -22, 4], light: [-8, 8, -34, 4], fountain: [-24, 24, -34, 12], cust: [-50, 56, -150, 24], hq: [-70, 70, -240, 34] };
  const all_n = (a, b) => a.length + b.length;
  function draw(now) {
    requestAnimationFrame(draw);
    if (!view || !cv || document.hidden) return;
    if (now - lastDraw < 1000 / (low() ? 30 : 60) - 2) return;
    const t0 = performance.now(); lastDraw = now; frameNo++;
    const dt = Math.min(.1, (now - (lastT || now)) / 1000); lastT = now; moveAll(dt); moveTrips(now); stepParts(dt);
    const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
    const dpr = low() ? 1 : Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const base = Math.min(w / VW, h / VH); if (Math.abs(base - cam.base) > 1e-6) { cam.base = base; if (!cam.user) fit(); }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(dpr * cam.k, 0, 0, dpr * cam.k, dpr * cam.tx, dpr * cam.ty);
    // sichtbarer Ausschnitt in Kartenkoordinaten
    const wx0 = -cam.tx / cam.k, wx1 = (w - cam.tx) / cam.k, wy0 = -cam.ty / cam.k, wy1 = (h - cam.ty) / cam.k;
    const vx0 = wx0 - 70, vx1 = wx1 + 70, vy0 = wy0 - 40, vy1 = wy1 + 230;
    const vis = (sx, sy) => sx > vx0 && sx < vx1 && sy > vy0 && sy < vy1;

    const step = Math.pow(1.5, Math.ceil(Math.log(cam.k * dpr) / Math.log(1.5) - 1e-9)), zf = Math.max(1, cam.k / cam.base);
    if (pendingFocus) {
      pendingFocus = false;
      const me = view.firms.find(f => f.mine && !f.branch);
      if (me && !cam.user) { const p = iso(me.x, me.y); cam.k = Math.min(maxK(), Math.max(cam.base * 2.4, .85)); cam.tx = w / 2 - p[0] * cam.k; cam.ty = h / 2 - (p[1] - 30) * cam.k; cam.user = true; clampCam(); }
      ctx.setTransform(dpr * cam.k, 0, 0, dpr * cam.k, dpr * cam.tx, dpr * cam.ty); return;
    }
    // Hintergrund aus Kacheln: grobe Übersicht nur, solange scharfe Kacheln fehlen
    const R = [wx0, wx1, wy0, wy1];
    const lowMiss = layer(LOWS, [0, VW, 0, VH], false, true);
    const miss = step === LOWS ? lowMiss : layer(step, R, false, true);
    work(step, lowMiss ? 60 : low() ? 4 : 7);
    // steht die Kamera still und ist alles fertig, wird der Hintergrund als ein einziges Bild wiederverwendet
    const key = [cam.k, cam.tx, cam.ty, dpr, cv.width, cv.height, gen].join();
    if (!miss && key === bgKey && bgC) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bgC, 0, 0); ctx.setTransform(dpr * cam.k, 0, 0, dpr * cam.k, dpr * cam.tx, dpr * cam.ty); }
    else {
      const still = !miss && key === bgPrev, keep = ctx;
      if (still) { bgC = bgC || document.createElement('canvas'); if (bgC.width !== cv.width || bgC.height !== cv.height) { bgC.width = cv.width; bgC.height = cv.height; } ctx = bgC.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, bgC.width, bgC.height); ctx.setTransform(dpr * cam.k, 0, 0, dpr * cam.k, dpr * cam.tx, dpr * cam.ty); }
      if (miss) {
        if (step !== LOWS) layer(LOWS, R, true, false);
        if (lastFull && lastFull !== step && lastFull !== LOWS) layer(lastFull, R, true, false);
      }
      if (layer(step, R, true, false) === 0) lastFull = step;
      if (still) { ctx = keep; bgKey = key; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(bgC, 0, 0); ctx.setTransform(dpr * cam.k, 0, 0, dpr * cam.k, dpr * cam.tx, dpr * cam.ty); }
    }
    bgPrev = key;
    if (!RM.matches && !low()) for (const [x, y] of waterTiles) { const p = iso(x, y); if (vis(p[0], p[1])) shimmer(x, y, now); }
    if (!RM.matches && !low()) {
      // Wolkenschatten nur auf der Kartenfläche, nicht über dem Himmel daneben
      const R0 = RING, t = iso(-R0, -R0), l = iso(-R0, H + R0 - 1), b = iso(W + R0 - 1, H + R0 - 1), r = iso(W + R0 - 1, -R0);
      ctx.save(); ctx.beginPath(); ctx.moveTo(t[0], t[1] - TH); ctx.lineTo(r[0] + TW, r[1]); ctx.lineTo(b[0], b[1] + TH); ctx.lineTo(l[0] - TW, l[1]); ctx.closePath(); ctx.clip();
      for (let i = 0; i < 3; i++) {
        const span = VW + 400, x = ((now / 60 + i * span / 3) % span) - 200, y = OY + 120 + i * ((H + W) * TH / 3);
        oval(x, y, 150, 55, 'rgba(20,50,20,.06)');
      }
      ctx.restore();
    }

    // Bewegtes, Kunden und Firmensitze nach Tiefe sortiert zeichnen
    hits = []; const marks = { flags: [], bubbles: [], labels: [], smoke: [], bars: [], tripIcons: [], titles: [] };
    built = 0; showNames = zf >= 1.8; custStep = step;
    const live = [], skip = low() ? 2 : 1;
    const add = (k, ref, fx, fy, box) => { const p = iso(fx, fy); if (vis(p[0], p[1])) live.push({ k, ref, d: fx + fy, x: fx, sx: p[0], sy: p[1], b: box, occ: false }); };
    cars.forEach((c, i) => { if (i % skip === 0) add('car', c, c.fx, c.fy, LIVEBOX.car); });
    people.forEach((p, i) => { if (i % skip === 0) add('ped', p, p.fx, p.fy, LIVEBOX.ped); });
    for (const t of trips) add('car', t.van, t.van.fx, t.van.fy, LIVEBOX.car);
    for (const sh of shuttles.values()) if (sh.visible) add('car', sh.van, sh.van.fx, sh.van.fy, LIVEBOX.car);
    for (const o of liveStatics) add('st', o, o.x, o.y, o.k === 'cust' || o.k === 'hq' ? [-36, 36, -(o.bh || 60) - (o.k === 'hq' ? 30 : 12), 18] : LIVEBOX[o.k]);
    // was davor steht und überlappt, wird erneut gezeichnet
    const occ = [];
    const dynOcc = !low() && zf >= 1.4;
    for (const L of live) {
      if (!dynOcc && (L.k !== 'st' || L.ref.k === 'light' || L.ref.k === 'kid' || L.ref.k === 'fountain')) continue;
      if (L.k === 'st' && L.ref.k === 'cust' && step <= CUST_SPR_MAX) continue; // steckt schon im fertigen Bild
      const b = L.b;
      queryStatics(L.sx + b[0], L.sx + b[1], L.sy + b[2], L.sy + b[3], o => {
        if (o.stamp === frameNo || !(o.d > L.d || (o.d === L.d && o.x > L.x))) return;
        o.stamp = frameNo; occ.push({ k: 'occ', ref: o, d: o.d, x: o.x, occ: true });
      });
    }
    statObj += all_n(live, occ);
    const all = live.concat(occ).sort((a, b) => a.d - b.d || a.x - b.x || (a.occ ? 1 : 0) - (b.occ ? 1 : 0));
    const junk = { flags: [], bubbles: [], labels: [], smoke: [], bars: [], titles: [] };
    for (const o of all) {
      if (o.k === 'car') vehicle(o.ref);
      else if (o.k === 'ped') person(o.sx, o.sy, o.ref, now);
      else if (o.k === 'st') drawObj(o.ref, now, marks);
      else { junk.smoke.length = 0; drawCached(o.ref, now, junk, step); }
    }
    for (const [o, sm] of smokeOf) if (vis(o.sx, o.sy)) for (const x of sm) marks.smoke.push(x);

    // Markierungen immer obenauf
    for (const [p, k, big] of marks.smoke) puff(p[0], p[1], now, k, big);
    for (const [x, y, col] of marks.flags) flag(x, y, col, now);
    const bob = RM.matches ? 0 : Math.sin(now / 400) * 2.5;
    for (const [cx, y, state] of marks.bubbles) {
      const by = y + bob, st = state === 'bid' ? '#2b9a43' : state === 'locked' ? '#9aa3a8' : youCol();
      ctx.fillStyle = '#fff'; ctx.strokeStyle = st; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(cx, by, 12, 0, 6.2832); ctx.fill(); ctx.stroke();
      poly([[cx - 4, by + 10], [cx + 4, by + 10], [cx, by + 17]], '#fff');
      ctx.fillStyle = st; ctx.font = '600 14px Fredoka, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(state === 'bid' ? '✓' : '€', cx, by + 5);
    }
    for (const [cx, y, pr, col] of marks.bars) {
      ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.beginPath(); ctx.roundRect(cx - 22, y - 5, 44, 10, 5); ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(cx - 20, y - 3, 40 * Math.max(.05, Math.min(1, pr)), 6, 3); ctx.fill();
    }
    for (const [cx, y, list] of marks.titles) {
      const n = list.length, w = 15, x0 = cx - (n - 1) * w / 2, bobT = RM.matches ? 0 : Math.sin(now / 600 + cx) * 1.5;
      list.forEach((ic, i) => {
        const x = x0 + i * w, yy = y - 8 + bobT;
        ctx.fillStyle = '#fff6d6'; ctx.strokeStyle = '#e0a520'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, yy, 7, 0, 6.2832); ctx.fill(); ctx.stroke();
        ctx.font = '9px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#000'; ctx.fillText(ic, x, yy + 3.2);
      });
    }
    drawPops(now, marks);
    drawParts();
    ctx.textAlign = 'center';
    for (const ds of view.map.districts || []) {
      const p = iso((ds.x0 + ds.x1) / 2, (ds.y0 + ds.y1) / 2);
      const dz = Math.max(14, Math.min(26, 22 * Math.sqrt(cam.k * .46))) / cam.k;
      ctx.font = `600 ${dz}px Fredoka, sans-serif`; ctx.lineWidth = dz * .18; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.fillStyle = '#24452d';
      ctx.strokeText(ds.name, p[0], p[1] - 40); ctx.fillText(ds.name, p[0], p[1] - 40);
      if (ds.unlocked === false) { ctx.font = `700 ${dz * .6}px Nunito, sans-serif`; ctx.fillStyle = '#4d6655'; ctx.strokeText('noch gesperrt', p[0], p[1] - 40 + dz * .85); ctx.fillText('noch gesperrt', p[0], p[1] - 40 + dz * .85); }
    }
    const fz = Math.max(8.5, Math.min(14, 12 * Math.sqrt(cam.k * .46))) / cam.k; ctx.font = `700 ${fz}px Nunito, sans-serif`;
    for (const [n, col, cx, cy, mine, logo, slogan] of marks.labels) {
      ctx.font = `700 ${fz}px Nunito, sans-serif`;
      const ls = logo && window.BCLogos ? fz * 1.3 : 0, tw = ctx.measureText(n).width + fz * 1.2 + (ls ? ls + fz * .3 : 0), x0 = cx - tw / 2;
      ctx.fillStyle = mine ? col : 'rgba(255,255,255,.95)'; ctx.beginPath(); ctx.roundRect(x0, cy + 12, tw, fz * 1.6, fz * .8); ctx.fill();
      if (ls) window.BCLogos.draw(ctx, logo, col, x0 + fz * .2 + ls / 2, cy + 12 + fz * .8, ls);
      ctx.fillStyle = mine ? '#fff' : col; ctx.textAlign = 'left'; ctx.fillText(n, x0 + fz * .6 + (ls ? ls + fz * .1 : 0), cy + 12 + fz * 1.15); ctx.textAlign = 'center';
      if (slogan) {
        ctx.font = `italic 600 ${fz * .9}px Nunito, sans-serif`; const sw = ctx.measureText(`„${slogan}“`).width + fz;
        ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.beginPath(); ctx.roundRect(cx - sw / 2, cy + 14 + fz * 1.6, sw, fz * 1.4, fz * .7); ctx.fill();
        ctx.fillStyle = '#3b4a40'; ctx.fillText(`„${slogan}“`, cx, cy + 14 + fz * 2.6);
      }
    }
    statDraw += performance.now() - t0; statN++;
  }

  /* ---------- Zoomen und Verschieben ---------- */
  // Reinzoomen: relativ zur Kartengröße, aber mindestens 3-fach, damit es auch am Handy nah rangeht
  const ZMIN = .6, ZMAX = 5, maxK = () => Math.max(cam.base * ZMAX, 3);
  function fit() { const w = cv.clientWidth, h = cv.clientHeight; cam.base = Math.min(w / VW, h / VH) || 1; cam.k = cam.base; cam.tx = (w - VW * cam.k) / 2; cam.ty = (h - VH * cam.k) / 2; cam.user = false; }
  function clampCam() {
    const w = cv.clientWidth, h = cv.clientHeight, mw = VW * cam.k, mh = VH * cam.k, m = 80;
    cam.tx = mw < w ? Math.min(Math.max(cam.tx, -m), w - mw + m) : Math.min(Math.max(cam.tx, w - mw - m), m);
    cam.ty = mh < h ? Math.min(Math.max(cam.ty, -m), h - mh + m) : Math.min(Math.max(cam.ty, h - mh - m), m);
  }
  function zoomAt(sx, sy, f) {
    const nk = Math.min(Math.max(cam.k * f, cam.base * ZMIN), maxK()), r = nk / cam.k;
    cam.tx = sx - (sx - cam.tx) * r; cam.ty = sy - (sy - cam.ty) * r; cam.k = nk; cam.user = true; clampCam();
  }
  function pickAt(e) {
    const r = cv.getBoundingClientRect(), x = (e.clientX - r.left - cam.tx) / cam.k, y = (e.clientY - r.top - cam.ty) / cam.k;
    for (let i = hits.length - 1; i >= 0; i--) { const h = hits[i]; if (x >= h.x0 && x <= h.x1 && y >= h.y0 && y <= h.y1) return { kind: h.kind, id: h.id }; }
    return null;
  }
  function bind() {
    const ptrs = new Map(); let moved = 0, pinch = 0;
    cv.style.touchAction = 'none'; cv.style.cursor = 'grab';
    cv.addEventListener('wheel', e => { e.preventDefault(); const r = cv.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * .0015)); }, { passive: false });
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); moved = 0;
      if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); }
    });
    cv.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) { const p = pickAt(e); hover = p; cv.style.cursor = p ? 'pointer' : 'grab'; return; }
      const prev = ptrs.get(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = cv.getBoundingClientRect();
        if (pinch) zoomAt((a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top, d / pinch); pinch = d; moved = 99; return;
      }
      const dx = e.clientX - prev[0], dy = e.clientY - prev[1]; moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 6) { cam.tx += dx; cam.ty += dy; cam.user = true; clampCam(); cv.style.cursor = 'grabbing'; }
    });
    const end = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = 0; cv.style.cursor = 'grab'; };
    cv.addEventListener('pointerup', e => { const tap = moved <= 6 && ptrs.size === 1; end(e); if (tap) onPick(pickAt(e)); });
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('pointerleave', () => { hover = null; });
    const box = document.createElement('div');
    box.className = 'bcmap-zoom';
    box.innerHTML = '<button type="button" data-z="in" aria-label="Hineinzoomen">+</button><button type="button" data-z="out" aria-label="Herauszoomen">−</button><button type="button" data-z="fit" aria-label="Ganze Karte zeigen">Alles</button>';
    box.addEventListener('click', e => {
      const z = e.target.closest('button'); if (!z) return; const w = cv.clientWidth / 2, h = cv.clientHeight / 2;
      if (z.dataset.z === 'in') zoomAt(w, h, 1.35); else if (z.dataset.z === 'out') zoomAt(w, h, 1 / 1.35); else fit();
    });
    document.documentElement.classList.toggle('bc-gfx-low', low());
    const st = document.createElement('style');
    st.textContent = 'html.bc-gfx-low *{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}.bcmap-zoom{position:absolute;right:12px;top:12px;display:flex;flex-direction:column;gap:6px;z-index:2}.bcmap-zoom button{width:44px;height:44px;border-radius:12px;border:1px solid rgba(0,0,0,.12);background:#fff;color:#1c2a21;font:700 20px Nunito,system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 6px rgba(0,0,0,.12)}.bcmap-zoom button[data-z=fit]{font-size:12px}.bcmap-zoom button:focus-visible{outline:3px solid #4dabf7;outline-offset:2px}';
    document.head.appendChild(st);
    const parent = cv.parentElement; if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
    parent.appendChild(box);
    const mountSound = () => window.BCSound && window.BCSound.mount(box);
    if (window.BCSound) mountSound();
    else { const sc = document.createElement('script'); sc.src = SRC.replace(/map\.js(\?.*)?$/, 'sound.js$1'); sc.onload = mountSound; document.head.appendChild(sc); }
  }

  window.BCMap = {
    init(canvas, pickHandler) { cv = canvas; ctx = cv.getContext('2d'); onPick = pickHandler || (() => {}); bind(); requestAnimationFrame(draw); },
    update(v) {
      const ds = (v.map.districts || []).map(d => [d.x0, d.y0, d.x1, d.y1].join(','));
      const s = JSON.stringify([v.map.w, v.map.h, v.map.roads || '', typeof v.map.isRoad, ds, v.map.trees ? v.map.trees.length : 0, v.customers.map(c => c.x + ',' + c.y), v.firms.map(f => f.x + ',' + f.y)]);
      view = v; custNow = new Map(v.customers.map(c => [c.id, c])); firmNow = new Map(v.firms.filter(f => !f.branch).map(f => [f.id, f]));
      const uk = (v.map.districts || []).map(d => d.unlocked === false ? 0 : 1).join(''); if (s !== sig) { sig = s; ukey = uk; rebuild(); } else if (uk !== ukey) { ukey = uk; resetChunks(); }
      if (v.events) addEvents(v.events, performance.now());
      const ps = new Map(v.firms.map(f => [f.id + (f.branch ? '@' + f.x + ',' + f.y : ''), [f.stage || f.level || 1, !!f.construction]]));
      if (prevStage) for (const f of v.firms) {
        const k = f.id + (f.branch ? '@' + f.x + ',' + f.y : ''), old = prevStage.get(k), cur = ps.get(k);
        if (old && cur[0] > old[0]) { bounce.set(k, performance.now()); burst(f.x, f.y, 'confetti', f.mine ? 50 : 16, f.color); if (f.mine) sfx('build'); }
        else if (old && cur[1] && !old[1]) { bounce.set(k, performance.now()); if (f.mine) sfx('notify'); }
      }
      prevStage = ps;
      if (v.activity) syncShuttles(v.activity.trips, performance.now());
    },
    fit() { if (cv) { fit(); pendingFocus = true; } },
    // Kamera auf eine Kachel richten (z. B. Kunde in der Liste angetippt)
    // offX/offY: Mitte nach links/oben verschieben, wenn ein Panel einen Teil der Karte verdeckt
    focus(x, y, zoom, offX = 0, offY = 0) { if (!cv || !VW) return; const p = iso(x, y); cam.k = Math.min(maxK(), Math.max(1.2, cam.base * (zoom || 3))); cam.tx = cv.clientWidth / 2 - offX - p[0] * cam.k; cam.ty = cv.clientHeight / 2 - offY - (p[1] - 20) * cam.k; cam.user = true; clampCam(); },
    get quality() { return GFX; },
    setQuality(q) { GFX = q === 'niedrig' ? 'niedrig' : 'hoch'; document.documentElement.classList.toggle('bc-gfx-low', low()); try { localStorage.setItem('bc.gfx', GFX); } catch (e) { /* egal */ } resetChunks(); if (low()) parts = []; },
    stats() { const r = { ms: statN ? +(statDraw / statN).toFixed(2) : 0, frames: statN, objs: statN ? Math.round(statObj / statN) : 0, chunks: chunks.size, jobs: jobs.length }; statDraw = 0; statN = 0; statObj = 0; return r; },
  };
})();
