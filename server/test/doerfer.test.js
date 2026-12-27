// Dörfer im Umland: Glasfaser verlegen, danach fragen dort Betriebe an, mit längerer Anfahrt. Dazu der Schwerpunkt Internetanbieter.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, act, view, removeCompany } from '../src/game/world.js';
import { AREAS, AREA_OF, SERVICES, SPECS, CERTS, FIRM_CERTS, FIBER, DISTRICTS } from '../src/game/data.js';
import { roadTiles, MAP_W, MAP_H } from '../src/game/city.js';
import { atVillage, offGrid, areaClosed } from '../src/game/world/core.js';
import { newTender, resolveTender } from '../src/game/world/market.js';
import { patience, newTicket } from '../src/game/world/company.js';
import { driveHours, fiberCost, fiberHours, stepFiber, homesOf } from '../src/game/world/fiber.js';
import { stepCustomerLife } from '../src/game/world/customers.js';
import { financeView } from '../src/game/world/view.js';
import { VILLAGES, laneDist, villageOf } from '../public/js/dorf-karte.js';
import { countryDist, inPort } from '../public/js/port-karte.js';
import { umlandDist } from '../public/js/umland-karte.js';
import { freshWorld, finiteNumbers } from './helpers.js';

// Firma, die Leitungen legen darf
function isp(o) {
  const w = freshWorld(o), { C } = w; C.lvl = 30; C.cash = 2e5; C.isp = true;
  (C.staff[0].certs ||= []).push('net1', 'fiber1'); return w;
}
const done = (W, C, id) => { W.fiber[id] = { done: true, guard: 0, nets: W.companies[C.id] ? [{ co: C.id, start: 0, end: 0, paid: 0, done: true, n: 40, price: 'mid', lvl: 1 }] : [], rents: [] }; };

test('Karte: Dorfstraßen beginnen an einer Straße der Stadt und haben keine Lücken, Grundstücke liegen daneben', () => {
  const roads = new Set(roadTiles().map(String)), seen = new Set();
  for (const v of VILLAGES) {
    assert.ok(roads.has(String(v.gate)), v.id); assert.ok(v.len > 10 && v.lots.length === 4, v.id);
    for (let i = 1; i < v.road.length; i++) assert.ok(Math.hypot(v.road[i][0] - v.road[i - 1][0], v.road[i][1] - v.road[i - 1][1]) < 1.3, `${v.id}: ohne Lücke`);
    for (const [x, y] of v.lots) {
      const d = v.far ? umlandDist(x, y) : v.lane ? laneDist(x, y) : countryDist(x, y);
      assert.ok(d >= .95 && d < 1.7, `${v.id} ${x},${y}: ${d}`);
      assert.ok(!inPort(x, y) && (x < 0 || y >= MAP_H || x >= MAP_W || y < 0)); assert.ok(!seen.has(`${x},${y}`)); seen.add(`${x},${y}`);
    }
  }
});

test('neue Welt: alle Dörfer haben Betriebe, ohne Leitung fragt niemand an', () => {
  const { W, C } = freshWorld({ bots: 1 });
  const list = W.customers.filter(atVillage);
  assert.equal(list.length, VILLAGES.length * 4);
  for (const c of list) { assert.ok(villageOf(c.v)); assert.ok(Number.isFinite(patience(W, c))); assert.ok(c.services.every((s) => SERVICES[s]), c.name); }
  const ids = new Set(list.map((c) => c.id));
  for (let i = 0; i < 150; i++) { C.cash = 1e5; C.lvl = 40; advance(W, 1); assert.ok(!W.tenders.some((T) => ids.has(T.c))); }
  assert.deepEqual(finiteNumbers(W.companies), []);
});

test('eine alte Welt bekommt die Dörfer einmal dazu, alles Alte bleibt', () => {
  const { W, C } = freshWorld(); advance(W, .1);
  delete W.villages; delete W.fiber; delete W.svc5; W.customers = W.customers.filter((c) => !atVillage(c)); C.pol.areas = ['netz'];
  const old = W.customers.map((c) => `${c.id}:${c.name}:${c.x},${c.y}`);
  advance(W, .1);
  assert.deepEqual(W.customers.slice(0, old.length).map((c) => `${c.id}:${c.name}:${c.x},${c.y}`), old);
  const n = W.customers.filter(atVillage).length; assert.equal(n, VILLAGES.length * 4);
  assert.equal(new Set(W.customers.map((c) => c.id)).size, W.customers.length, 'keine doppelten Nummern');
  assert.deepEqual(C.pol.areas, ['netz', 'isp'], 'automatische Angebote laufen weiter');
  advance(W, .1); assert.equal(W.customers.filter(atVillage).length, n); assert.deepEqual(C.pol.areas, ['netz', 'isp']);
});

test('Leitung legen: Voraussetzungen, Bau, Netzentgelt', () => {
  const { W, C } = isp(), v = VILLAGES[2], go = () => act(W, C.id, { type: 'fiber', village: v.id });
  C.isp = false; assert.throws(go, /Netzbetreiber/); C.isp = true;
  C.lvl = 28; assert.throws(go, /ab Stufe 29/); C.lvl = 30;
  C.cash = 100; assert.throws(go, /kostet/); C.cash = 1e5;
  assert.throws(() => act(W, C.id, { type: 'fiber', village: 'nirgendwo' }), /gibt es nicht/);
  assert.throws(() => act(W, C.id, { type: 'fiber' }), /gibt es nicht/);
  go(); assert.equal(C.cash, 1e5 - fiberCost(v));
  assert.throws(go, /schon eine Leitung/); assert.throws(() => act(W, C.id, { type: 'fiber', village: VILLAGES[3].id }), /unterwegs/);
  assert.equal(view(W, C.id).villages.find((x) => x.id === v.id).state, 'build');
  const cu = W.customers.find((c) => c.v === v.id); assert.ok(offGrid(W, cu));
  W.t = W.fiber[v.id].nets[0].end; stepFiber(W, .1);
  assert.ok(W.fiber[v.id].done); assert.ok(!areaClosed(W, cu)); assert.throws(go, /schon ein Netz/);
  const cash = C.cash, day = homesOf(v) * FIBER.prices.mid.fee; stepFiber(W, 24); assert.equal(Math.round(C.cash - cash), day, 'allein im Dorf: alle Haushalte');
  assert.equal(Math.round(financeView(W, C.id).fix.netz), day);
  const seen = view(W, C.id).villages.find((x) => x.id === v.id); assert.equal(seen.state, 'done'); assert.equal(seen.nets[0].co, C.id); assert.ok(seen.guard > W.t);
  C.spec = 'isp'; assert.ok(fiberHours(C, v) < fiberHours({ spec: null }, v));
});

test('eine Welt mit sechs Dörfern bekommt die neuen dazu, Kunden und Netze bleiben', () => {
  const { W, C } = freshWorld(); advance(W, .1); const near = new Set(VILLAGES.filter((v) => !v.far).map((v) => v.id));
  W.villages = true; W.customers = W.customers.filter((c) => !atVillage(c) || near.has(c.v)); done(W, C, VILLAGES[0].id);
  const old = JSON.stringify(W.customers.map((c) => [c.id, c.name, c.x, c.y])), n = W.customers.length;
  advance(W, .1); assert.equal(W.customers.length, n + (VILLAGES.length - near.size) * 4);
  assert.equal(JSON.stringify(W.customers.slice(0, n).map((c) => [c.id, c.name, c.x, c.y])), old); assert.ok(W.fiber[VILLAGES[0].id].done);
  advance(W, .1); assert.equal(W.customers.length, n + (VILLAGES.length - near.size) * 4, 'nur einmal');
});

test('Leitungen in weite Dörfer führen ohne Lücke vom Stadtrand bis ins Dorf', () => {
  for (const v of VILLAGES.filter((q) => q.far)) {
    v.line.slice(1).forEach((p, i) => assert.ok(Math.hypot(p[0] - v.line[i][0], p[1] - v.line[i][1]) < 1.3, `${v.id}: Lücke bei ${p}`));
    const end = v.line[v.line.length - 1]; assert.ok(v.lots.every(([x, y]) => Math.hypot(x - end[0], y - end[1]) < 8), v.id);
    assert.ok(FIBER.homes[v.id] > 30, v.id); assert.ok(fiberCost(v) / homesOf(v) / FIBER.prices.mid.fee < 70, `${v.id} rechnet sich`);
  }
});

test('am Netz kommen Anfragen, auch für andere Firmen', () => {
  const { W, C } = freshWorld({ bots: 0 }); for (const v of VILLAGES) done(W, { id: 'x' }, v.id);
  let seen = false;
  for (let i = 0; i < 300 && !seen; i++) { C.cash = 1e5; C.lvl = 30; advance(W, 1); seen = W.tenders.some((T) => atVillage(W.customers.find((c) => c.id === T.c))); }
  assert.ok(seen);
});

test('Anfahrt: Projekte und Tickets im Dorf dauern länger, in der Stadt ändert sich nichts', () => {
  const { W, C } = isp({ bots: 0 }), v = VILLAGES[4]; done(W, C, v.id);
  const cu = W.customers.find((c) => c.v === v.id), town = W.customers.find((c) => c.d === 'stadt'), way = driveHours(C, cu);
  assert.ok(way >= 1 && way <= 3); assert.equal(driveHours(C, town), 0);
  for (const c of [cu, town]) { const T = newTender(W, c, 'stoerung'); T.bids = { [C.id]: { pct: 80 } }; delete T.direct; resolveTender(W, T); }
  const [P, Q] = [cu, town].map((c) => C.projects.find((p) => p.c === c.id));
  assert.equal(P.way, way); assert.equal(Q.way, undefined);
  C.pol.autoAssign = false; for (const e of C.staff) e.pid = null;
  advance(W, .5); assert.equal(P.way, way, 'ohne Team fährt niemand los');
  C.staff[0].pid = P.id; C.staff[0].sickUntil = 0;
  advance(W, .5); assert.ok(P.way < way && P.done === 0, 'erst fahren');
  W.contracts[cu.id] = { co: C.id, fee: 100, sat: 70, since: W.t }; W.tickets = []; newTicket(W, C, cu);
  assert.equal(W.tickets[0].way, way); assert.ok(W.tickets[0].left > way);
});

test('verlässt der Betreiber die Stadt, bleiben fertige Leitungen liegen', () => {
  const { W, C } = isp(); done(W, C, VILLAGES[0].id); W.fiber[VILLAGES[1].id] = { done: false, guard: 0, nets: [{ co: C.id, start: 0, end: 1e6, paid: 1, done: false, n: 0, price: 'mid', lvl: 1 }], rents: [] };
  removeCompany(W, C.id);
  assert.equal(W.fiber[VILLAGES[0].id].nets.length, 0); assert.ok(W.fiber[VILLAGES[0].id].done); assert.ok(!W.fiber[VILLAGES[1].id]);
  advance(W, 1);
});

test('Betriebe im Dorf bleiben im Dorf, auch nach Pleite und Übernahme', () => {
  const { W } = freshWorld(); for (const v of VILLAGES) done(W, { id: 'x' }, v.id);
  W.customers = W.customers.filter(atVillage); for (const c of W.customers) c.since = -1e4;
  const spots = W.customers.map((c) => `${c.v}:${c.x},${c.y}`).sort();
  for (let i = 0; i < 400; i++) { W.t += 48; stepCustomerLife(W, 48); }
  assert.deepEqual(W.customers.map((c) => `${c.v}:${c.x},${c.y}`).sort(), spots);
});

test('Schwerpunkt Internetanbieter, Zertifikate und Aufträge in der Stadt passen zusammen', () => {
  assert.deepEqual(SPECS.isp.strong, ['isp']);
  for (const s of AREAS.isp.services) { assert.equal(AREA_OF[s], 'isp'); assert.ok(Object.values(CERTS).some((c) => c.topics.includes(s)), s); }
  const all = Object.values(AREAS).flatMap((a) => a.services); assert.equal(new Set(all).size, all.length, 'jede Leistung nur in einem Bereich');
  assert.equal(CERTS.fiber1.need, 'net1'); assert.equal(FIRM_CERTS.isp.staff, 'fiber1');
  for (const s of ['internet', 'hausnetz', 'richtfunk', 'standleitung']) assert.ok(Object.entries(DISTRICTS).some(([d, x]) => d !== 'doerfer' && x.services.includes(s)), s);
  const { W, C } = isp(); C.d = 'dorf'; C.lvl = 50; C.cash = 1e6;
  assert.throws(() => act(W, C.id, { type: 'branch', d: 'doerfer' }), /keine Grundstücke/);
});
