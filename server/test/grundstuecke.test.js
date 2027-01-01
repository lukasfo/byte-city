// Grundstücke für Firmen: Kein Stadtteil ist je voll, Entwicklerhäuser stehen extra
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, addCompany, view, financeView } from '../src/game/world.js';
import { BRANCH, DISTRICTS, branchMax } from '../src/game/data.js';
import { freePlotList, dailyCost, maxStaff, value, baseFor } from '../src/game/world/core.js';
import { footTiles, districtAt } from '../src/game/city.js';
import { freshWorld } from './helpers.js';

const AREAS = Object.keys(DISTRICTS).filter((d) => d !== 'doerfer');
const free = (W, d) => freePlotList(W).filter((p) => p.d === d).length;
const firm = (W, lvl = 65) => { const C = addCompany(W, { userId: 1e6 + W.nid, name: `Firma ${W.nid}` }); Object.assign(C, { lvl, cash: 1e7 }); return C; };
// Nichts steht aufeinander, auf der Straße oder im Wasser
function tidy(W) {
  const road = new Set(W.map.roads.map(String)), wet = new Set((W.map.water || []).map(String)), seen = new Map();
  const add = (x, y, n) => { const k = `${x},${y}`; assert.ok(!seen.has(k), `${n} steht auf ${seen.get(k)} (${k})`); seen.set(k, n); };
  for (const c of W.customers) for (const [x, y] of footTiles(c)) add(x, y, c.name);
  for (const p of W.plots) { add(p.x, p.y, 'Grundstück'); assert.ok(!road.has(`${p.x},${p.y}`) && !wet.has(`${p.x},${p.y}`)); assert.equal(districtAt(p.x, p.y), p.d); }
  for (const C of Object.values(W.companies)) for (const q of [C.soft, C.rz]) if (q?.x != null && !W.plots.some((p) => p.x === q.x && p.y === q.y)) add(q.x, q.y, `${C.name} Neubau`);
}

test('In jedem Stadtteil ist immer etwas frei, auch in alten vollen Welten', () => {
  const { W } = freshWorld();
  advance(W, 0.2);
  const taken = freePlotList(W); // alles auf einmal belegt
  Object.values(W.companies)[0].branches = taken.map((p) => ({ x: p.x, y: p.y, d: p.d, until: 0 }));
  assert.equal(freePlotList(W).length, 0);
  advance(W, 0.2);
  for (const d of AREAS) assert.ok(free(W, d) >= (d === 'dorf' ? 2 : 1), d);
  const n = W.plots.length; advance(W, 5); assert.equal(W.plots.length, n, 'ohne Bedarf kommt nichts dazu');
  assert.ok(W.log.some((l) => /Neue Grundstücke/.test(JSON.stringify(l))));
  tidy(W);
});

test('Zwölf Firmen bekommen alle ihre Niederlassung im selben Stadtteil, auch direkt nacheinander', () => {
  const { W } = freshWorld();
  advance(W, 0.2);
  const firms = Array.from({ length: 12 }, () => { advance(W, 0.1); return firm(W); });
  for (const d of ['technologiepark', 'seeufer', 'innenstadt', 'gewerbe', 'industrie']) {
    for (let i = 0; i < 12; i++) { act(W, firms[i].id, { type: 'branch', d }); }
  }
  advance(W, 0.2);
  tidy(W);
});

test('Hafen: Platz für mehr Firmen als bisher', () => {
  const { W } = freshWorld();
  advance(W, 0.2);
  const firms = Array.from({ length: 6 }, () => firm(W));
  for (const d of ['grachten', 'moewenkai', 'speicher', 'container']) {
    let n = 0;
    for (const C of firms) { try { act(W, C.id, { type: 'branch', d }); n++; } catch (e) { assert.match(e.message, /kein Grundstück/); } }
    assert.ok(n > 3, `${d}: ${n}`);
  }
  tidy(W);
});

test('Entwicklerhaus nimmt keiner Niederlassung den Platz weg', () => {
  const { W } = freshWorld();
  advance(W, 0.2);
  const before = free(W, 'technologiepark');
  for (let i = 0; i < 5; i++) {
    const C = firm(W); C.soft = { lvl: 1, build: null };
    act(W, C.id, { type: 'softBuild' });
    assert.equal(C.soft.d, 'technologiepark');
    assert.ok(!W.map.trees.some(([x, y]) => x === C.soft.x && y === C.soft.y));
  }
  assert.equal(free(W, 'technologiepark'), before);
  advance(W, 24); tidy(W);
});

test('Neue Firmen starten immer im Dorf', () => {
  const { W } = freshWorld();
  for (let i = 0; i < 20; i++) { advance(W, 0.1); assert.equal(firm(W, 1).d, 'dorf'); }
  advance(W, 0.1); tidy(W);
});

test('Büro mieten: billiger Einstieg, höhere Miete, gleicher Vorteil, kein Grundstück belegt', () => {
  const { W } = freshWorld();
  advance(W, 0.2);
  const C = firm(W), d = 'technologiepark', cost = dailyCost(C), seats = maxStaff(C), worth = value(C, W), n = free(W, d), cash = C.cash;
  act(W, C.id, { type: 'branch', d, office: true });
  assert.equal(cash - C.cash, BRANCH.office.price); assert.equal(dailyCost(C) - cost, BRANCH.office.rent);
  assert.equal(worth - value(C, W), BRANCH.office.price, 'zählt nicht zum Firmenwert'); assert.equal(free(W, d), n);
  assert.throws(() => act(W, C.id, { type: 'branch', d, office: true }), /schon vertreten/);
  C.branches[0].until = W.t; advance(W, 0.1);
  assert.equal(C.branches[0].until, 0); assert.equal(maxStaff(C), seats + BRANCH.max);
  const cu = W.customers.find((c) => c.d === d); assert.deepEqual(baseFor(C, cu), [C.branches[0].x, C.branches[0].y]);
  const seen = view(W, C.id); assert.equal(seen.firms.find((f) => f.id === C.id).branches.length, 0, 'kein eigenes Gebäude auf der Karte'); assert.equal(seen.me.branches.length, 1);
  assert.equal(financeView(W, C.id).fix.filiale, BRANCH.office.rent);
  // Später ein eigenes Haus: ersetzt das gemietete Büro, auch wenn alle Niederlassungen vergeben sind
  C.lvl = 30; act(W, C.id, { type: 'branch', d });
  assert.equal(C.branches.length, 1); assert.ok(!C.branches[0].rent); assert.throws(() => act(W, C.id, { type: 'branch', d }), /höchstens 1|vertreten/);
  assert.throws(() => act(W, C.id, { type: 'branch', d: 'stadt', office: true }), /höchstens 1/);
  C.cash = 100; C.lvl = 65; assert.throws(() => act(W, C.id, { type: 'branch', d: 'stadt', office: true }), /kostet am Anfang/);
});

test('Schließen: Geld zum Teil zurück, Platz wird frei, niemand verliert den Schreibtisch', () => {
  const { W } = freshWorld();
  advance(W, 0.2);
  const C = firm(W);
  assert.throws(() => act(W, C.id, { type: 'branchclose', d: 'stadt' }), /keine Niederlassung/); assert.throws(() => act(W, C.id, { type: 'branchclose', d: 'constructor' }), /keine Niederlassung/);
  act(W, C.id, { type: 'branch', d: 'stadt' }); C.branches[0].until = 0;
  const one = C.staff[0] || Object.values(W.companies).flatMap((x) => x.staff)[0];
  C.staff = Array.from({ length: maxStaff(C) }, (_, i) => ({ ...structuredClone(one), id: 9e5 + i, role: 'tech' }));
  assert.throws(() => act(W, C.id, { type: 'branchclose', d: 'stadt' }), /2 Leute keinen Schreibtisch/);
  C.staff.pop(); assert.throws(() => act(W, C.id, { type: 'branchclose', d: 'stadt' }), /eine Person/);
  C.staff.pop(); const cash = C.cash, n = free(W, 'stadt'); act(W, C.id, { type: 'branchclose', d: 'stadt' });
  assert.equal(C.cash - cash, BRANCH.price * BRANCH.back); assert.equal(free(W, 'stadt'), n + 1); assert.equal(C.branches.length, 0);
  assert.ok(C.staff.length <= maxStaff(C));
  act(W, C.id, { type: 'branch', d: 'dorf' === C.d ? 'stadt' : 'dorf', office: true });
  const c2 = C.cash; act(W, C.id, { type: 'branchclose', d: C.branches[0].d }); assert.equal(C.cash, c2, 'gemietet: kein Geld zurück');
});

test('Bis zu acht Niederlassungen, ab der sechsten wird es teurer', () => {
  assert.deepEqual([65, 71, 72, 80, 90, 100].map(branchMax), [5, 5, 6, 7, 8, 8]);
  const { W } = freshWorld(); advance(W, 0.2);
  const C = firm(W, 100), areas = AREAS.filter((d) => d !== C.d), paid = [];
  C.cash = 1e6;
  for (const d of areas.slice(0, 8)) { const c = C.cash, v = value(C, W); act(W, C.id, { type: 'branch', d }); paid.push(c - C.cash); assert.equal(value(C, W), v - Math.round(paid.at(-1) * 0.4)); }
  assert.deepEqual(paid, [20000, 20000, 20000, 20000, 20000, 40000, 60000, 80000]);
  assert.throws(() => act(W, C.id, { type: 'branch', d: areas[8] }), /höchstens 8/);
  let c = C.cash; act(W, C.id, { type: 'branchclose', d: areas[7] }); assert.equal(C.cash - c, 80000 * BRANCH.back);
  // Mieten: der Einstieg steigt genauso, der Umbau zählt nur die eigenen Häuser
  c = C.cash; act(W, C.id, { type: 'branch', d: areas[8], office: true }); assert.equal(c - C.cash, BRANCH.office.price * 4);
  c = C.cash; act(W, C.id, { type: 'branch', d: areas[8] }); assert.equal(c - C.cash, 80000);
  // Alte Häuser ohne gemerkten Preis zählen wie bisher
  delete C.branches[0].paid; c = C.cash; act(W, C.id, { type: 'branchclose', d: areas[0] }); assert.equal(C.cash - c, BRANCH.price * BRANCH.back);
});
