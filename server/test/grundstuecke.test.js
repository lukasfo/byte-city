// Grundstücke für Firmen: Kein Stadtteil ist je voll, Entwicklerhäuser stehen extra
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, addCompany } from '../src/game/world.js';
import { DISTRICTS } from '../src/game/data.js';
import { freePlotList } from '../src/game/world/core.js';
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
