// Glasfaser: mehrere Netze je Dorf, Schutzzeit, Tarife, Ausbau und Mitnutzen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, act, view, removeCompany } from '../src/game/world.js';
import { FIBER } from '../src/game/data.js';
import { stepFiber, moveFiber, fiberIncome, fiberCost, fiberTeam, netMax, homesOf } from '../src/game/world/fiber.js';
import { offGrid } from '../src/game/world/core.js';
import { VILLAGES } from '../public/js/dorf-karte.js';
import { freshWorld, finiteNumbers } from './helpers.js';

const v = VILLAGES[1], H = homesOf(v), DAY = 24;
// n Firmen, die alle Leitungen legen dürfen
function firms(n = 3) {
  const { W, C } = freshWorld({ bots: n - 1 }), list = [C, ...Object.values(W.companies).filter((x) => x !== C)].slice(0, n);
  for (const X of list) { X.lvl = 35; X.cash = 3e5; X.isp = true; (X.staff[0].certs ||= []).push('net1', 'fiber1'); }
  return { W, list };
}
const go = (W, C, type, o = {}) => act(W, C.id, { type, village: v.id, ...o });
const finish = (W) => { const N = W.fiber[v.id].nets.find((x) => !x.done); W.t = N.end; stepFiber(W, .01); };
const pass = (W, d) => { for (let i = 0; i < d; i++) { W.t += DAY; stepFiber(W, DAY); } };
const homes = (W, C) => { const F = W.fiber[v.id]; return [...F.nets, ...F.rents].find((x) => x.co === C.id)?.n || 0; };
const total = (W) => { const F = W.fiber[v.id]; return [...F.nets, ...F.rents].reduce((a, x) => a + x.n, 0); };

test('Der Erste ist geschützt, danach dürfen bis zu drei bauen', () => {
  const { W, list: [A, B, D] } = firms(3);
  go(W, A, 'fiber');
  assert.throws(() => go(W, B, 'fiber'), /schon eine Leitung/);
  finish(W);
  assert.equal(homes(W, A), H);
  assert.throws(() => go(W, B, 'fiber'), /geschützt/); assert.throws(() => go(W, B, 'fiberrent'), /Schutzzeit/);
  pass(W, FIBER.guard / DAY + 1);
  const cash = B.cash; go(W, B, 'fiber'); assert.equal(cash - B.cash, fiberCost(v, W.fiber[v.id])); assert.ok(cash - B.cash < fiberCost(v), 'weitere Leitungen sind günstiger');
  assert.equal(homes(W, B), 0); finish(W); go(W, D, 'fiber'); finish(W);
  const E = { ...B, id: 999999, staff: B.staff }; W.companies[E.id] = E;
  assert.throws(() => go(W, E, 'fiber'), /schon 3 Netze/);
  delete W.companies[E.id];
  pass(W, 40);
  for (const X of [A, B, D]) assert.ok(Math.abs(homes(W, X) - H / 3) < 1, 'gleich gute Netze teilen sich das Dorf');
  assert.ok(total(W) <= H + .01);
});

test('Haushalte ziehen nach und nach um, nicht auf einen Schlag', () => {
  const { W, list: [A, B] } = firms(2);
  go(W, A, 'fiber'); finish(W); W.fiber[v.id].guard = 0; go(W, B, 'fiber'); finish(W);
  pass(W, 1); assert.ok(homes(W, B) > 1 && homes(W, B) < H * .25, `nach einem Tag ${homes(W, B)}`);
  pass(W, 6); assert.ok(homes(W, B) > H * .35, `nach einer Woche ${homes(W, B)}`);
});

test('Tarif: günstig zieht an, teuer schreckt ab, ändern geht nicht ständig', () => {
  const { W, list: [A, B] } = firms(2);
  go(W, A, 'fiber'); finish(W);
  const alone = fiberIncome(W, A);
  assert.throws(() => go(W, B, 'fiberprice', { price: 'low' }), /noch kein Internet/); assert.throws(() => go(W, A, 'fiberprice', { price: 'gratis' }), /gibt es nicht/); assert.throws(() => go(W, A, 'fiberprice', { price: 'constructor' }), /gibt es nicht/);
  go(W, A, 'fiberprice', { price: 'high' }); assert.throws(() => go(W, A, 'fiberprice', { price: 'mid' }), /alle zwei Tage/);
  pass(W, 40); assert.ok(homes(W, A) < H * .8); assert.ok(fiberIncome(W, A) < alone, 'allein lohnt sich ein teurer Tarif auf Dauer nicht');
  go(W, A, 'fiberprice', { price: 'mid' }); W.fiber[v.id].guard = 0; go(W, B, 'fiber'); finish(W); go(W, B, 'fiberprice', { price: 'low' });
  pass(W, 40); assert.ok(homes(W, B) > homes(W, A));
  const low = fiberIncome(W, B); go(W, B, 'fiberprice', { price: 'mid' }); pass(W, 40);
  assert.ok(Math.abs(fiberIncome(W, B) - low) / low < .25, 'kein Tarif ist immer der beste');
});

test('Ausbau: schneller, mehr Haushalte, mehr Geld, höchstens drei Stufen', () => {
  const { W, list: [A, B] } = firms(2);
  go(W, A, 'fiber'); finish(W); W.fiber[v.id].guard = 0; go(W, B, 'fiber'); finish(W); pass(W, 40);
  const before = fiberIncome(W, B);
  go(W, B, 'fiberspeed'); assert.throws(() => go(W, B, 'fiberspeed'), /schon ausgebaut/); pass(W, 42);
  assert.ok(fiberIncome(W, B) > before * 1.2); assert.ok(homes(W, B) > homes(W, A));
  go(W, B, 'fiberspeed'); pass(W, 3); assert.throws(() => go(W, B, 'fiberspeed'), /Schneller geht es nicht/);
  assert.throws(() => act(W, A.id, { type: 'fiberspeed', village: VILLAGES[0].id }), /kein eigenes Netz/);
});

test('Mitnutzen: günstig, mit Miete für den Besitzer, später eigenes Netz mit denselben Haushalten', () => {
  const { W, list: [A, B, D] } = firms(3); B.lvl = 19; B.isp = false; D.lvl = 25;
  assert.throws(() => go(W, B, 'fiberrent'), /noch kein Netz/);
  go(W, A, 'fiber'); finish(W); W.fiber[v.id].guard = 0;
  assert.throws(() => go(W, B, 'fiberrent'), /ab Stufe 20/); B.lvl = 22; go(W, B, 'fiberrent');
  assert.throws(() => go(W, B, 'fiberrent'), /schon ein Netz mit/); assert.throws(() => go(W, A, 'fiberrent'), /selbst/);
  pass(W, 40);
  const n = homes(W, B), x = n * FIBER.prices.mid.fee;
  assert.ok(n > 5 && n < homes(W, A), 'kleiner als das eigentliche Netz');
  assert.equal(Math.round(fiberIncome(W, B)), Math.round(x * (1 - FIBER.rent.cut)));
  assert.equal(Math.round(fiberIncome(W, A)), Math.round(homes(W, A) * FIBER.prices.mid.fee + x * FIBER.rent.cut));
  const cash = B.cash; stepFiber(W, DAY); assert.ok(B.cash > cash);
  B.lvl = 30; B.isp = true; const had = homes(W, B); go(W, B, 'fiber'); finish(W);
  assert.equal(W.fiber[v.id].rents.length, 0); assert.ok(Math.abs(homes(W, B) - had) < 1, 'Haushalte kommen mit');
  for (const q of [VILLAGES[0], VILLAGES[2], VILLAGES[3]]) W.fiber[q.id] = { done: true, guard: 0, nets: [{ co: A.id, start: 0, end: 0, paid: 0, done: true, n: 40, price: 'mid', lvl: 1 }], rents: [] };
  act(W, D.id, { type: 'fiberrent', village: VILLAGES[0].id }); act(W, D.id, { type: 'fiberrent', village: VILLAGES[2].id });
  assert.throws(() => act(W, D.id, { type: 'fiberrent', village: VILLAGES[3].id }), /höchstens 2/);
});

test('Mitnutzen kündigen: Platz sofort frei, Haushalte gehen zurück, kein Geld zurück', () => {
  const { W, list: [A, B, D] } = firms(3), E = { ...D, id: 999999 }; W.companies[E.id] = E;
  go(W, A, 'fiber'); finish(W); W.fiber[v.id].guard = 0;
  assert.throws(() => go(W, B, 'fiberleave'), /kein Netz mit/); assert.throws(() => go(W, A, 'fiberleave'), /kein Netz mit/);
  go(W, B, 'fiberrent'); go(W, D, 'fiberrent'); assert.throws(() => go(W, E, 'fiberrent'), /alle Plätze/);
  pass(W, 20); const cash = B.cash, kept = homes(W, D); go(W, B, 'fiberleave');
  assert.equal(B.cash, cash); assert.equal(fiberIncome(W, B), 0); assert.equal(homes(W, D), kept, 'andere Mitnutzer bleiben');
  assert.equal(view(W, B.id).villages.find((q) => q.id === v.id).mine, null);
  go(W, E, 'fiberrent'); go(W, E, 'fiberleave'); go(W, D, 'fiberleave');
  pass(W, 60); assert.ok(homes(W, A) > H * .95, 'das Dorf geht nach und nach an den Besitzer zurück');
});

test('Alte Spielstände: Leitung, Haushalte und Einnahmen bleiben, die Schutzzeit beginnt mit dem Update', () => {
  const { W, list: [A, B] } = firms(2);
  W.fiber = { [VILLAGES[0].id]: { co: A.id, start: 0, end: 5, paid: 9, done: true }, [VILLAGES[1].id]: { co: A.id, start: W.t, end: W.t + 50, paid: 9 }, [VILLAGES[2].id]: { co: null, start: 0, end: 5, paid: 9, done: true } };
  delete W.fiber2; assert.ok(view(W, A.id).villages.length, 'Ansicht geht auch vor dem Umbau');
  advance(W, .1);
  assert.equal(Math.round(fiberIncome(W, A)), homesOf(VILLAGES[0]) * 10);
  assert.ok(W.fiber[VILLAGES[0].id].guard > W.t + FIBER.guard - 2);
  assert.equal(W.fiber[VILLAGES[1].id].nets[0].done, false);
  assert.ok(!offGrid(W, W.customers.find((c) => c.v === VILLAGES[2].id)));
  act(W, B.id, { type: 'fiber', village: VILLAGES[2].id });
  const now = JSON.stringify(W.fiber); moveFiber(W); assert.equal(JSON.stringify(W.fiber), now, 'ein zweites Mal ändert nichts');
  assert.deepEqual(finiteNumbers(W.fiber), []);
});

test('Geht der Besitzer, bleibt das Dorf am Netz und Mitnutzer verlieren nichts', () => {
  const { W, list: [A, B] } = firms(2); B.lvl = 25;
  go(W, A, 'fiber'); finish(W); W.fiber[v.id].guard = 0; go(W, B, 'fiberrent'); pass(W, 10);
  removeCompany(W, A.id); stepFiber(W, DAY); pass(W, 40);
  assert.ok(W.fiber[v.id].done); assert.ok(homes(W, B) > H * .9); assert.equal(Math.round(fiberIncome(W, B)), Math.round(homes(W, B) * 10));
});

test('Ansicht: Anteile und Tarife ja, Zugkraft nein', () => {
  const { W, list: [A, B] } = firms(2);
  go(W, A, 'fiber'); finish(W); W.fiber[v.id].guard = 0; go(W, B, 'fiber');
  const x = view(W, B.id).villages.find((q) => q.id === v.id), y = view(W, A.id).villages.find((q) => q.id === v.id);
  assert.equal(x.nets.length, 2); assert.equal(x.mine, null); assert.equal(y.mine.income, H * 10); assert.equal(y.mine.next.cost, FIBER.speeds[1].cost);
  assert.doesNotMatch(JSON.stringify([x, y, view(W, A.id).const?.FIBER || '']), /pull/);
});

test('Eigene Netze: Obergrenze nach Firmenstufe, jedes weitere kostet mehr, vorhandene bleiben', () => {
  const { W, list: [A] } = firms(1); A.cash = 1e7;
  const give = (n) => { W.fiber = {}; for (const q of VILLAGES.slice(2, 2 + n)) W.fiber[q.id] = { done: true, guard: 0, nets: [{ co: A.id, start: 0, end: 0, paid: 0, done: true, n: 40, price: 'mid', lvl: 1 }], rents: [] }; };
  assert.deepEqual([29, 39, 40, 50, 60, 75, 90, 100].map(netMax), [3, 3, 4, 5, 6, 7, 8, 8]);
  give(3); assert.throws(() => go(W, A, 'fiber'), /Mehr als 3 eigene Netze.*Ab Stufe 40 sind es 4/);
  A.lvl = 40; const seen = view(W, A.id).villages.find((q) => q.id === v.id), cash = A.cash; go(W, A, 'fiber');
  assert.equal(cash - A.cash, fiberCost(v, null, 3)); assert.equal(seen.cost, fiberCost(v, null, 3)); assert.ok(Math.abs(fiberCost(v, null, 3) / fiberCost(v) - 1.6) < .01);
  give(8); const had = fiberIncome(W, A); pass(W, 1); assert.ok(had > 0 && fiberIncome(W, A) >= had - 1, 'wer schon mehr hat, behält alle'); assert.equal(fiberTeam(W, A).own, 8);
});

test('Bauen und Ausbauen bindet jemanden mit Glasfaser-Zertifikat, alte Baustellen laufen weiter', () => {
  const { W, list: [A] } = firms(1), e = A.staff[0]; A.staff = [e]; const me = () => view(W, A.id).me.staff.find((x) => x.id === e.id);
  e.certs = ['net1']; e.pid = 0; assert.throws(() => go(W, A, 'fiber'), /Netzbetreiber/, 'ohne die Fachkraft ruht das Firmenzertifikat');
  e.certs = ['net1', 'fiber1']; e.pid = 77; assert.throws(() => go(W, A, 'fiber'), /gerade beschäftigt/, 'von Hand eingeteilt bleibt beim Projekt');
  e.auto = true; go(W, A, 'fiber'); const N = W.fiber[v.id].nets[0];
  assert.equal(e.pid, 0); assert.equal(e.busyUntil, N.end); assert.equal(me().fiber.name, v.name); assert.equal(fiberTeam(W, A).free, 0);
  finish(W); W.t += .01; assert.equal(me().fiber, null); assert.equal(fiberTeam(W, A).free, 1);
  e.trainUntil = W.t + 5; assert.throws(() => go(W, A, 'fiberspeed'), /gerade beschäftigt/); assert.match(view(W, A.id).villages.find((q) => q.id === v.id).mine.next.block, /gerade beschäftigt/); delete e.trainUntil;
  go(W, A, 'fiberspeed'); assert.equal(me().fiber.up, true); assert.ok(e.busyUntil > W.t);
  // Baustelle von früher, ohne zugeteilte Person: wird fertig, auch wenn niemand mehr das Zertifikat hat
  const q = VILLAGES[3]; W.fiber[q.id] = { done: false, guard: 0, nets: [{ co: A.id, start: W.t, end: W.t + 9, paid: 1, done: false, n: 0, price: 'mid', lvl: 1 }], rents: [] };
  e.certs = []; W.t += 40; stepFiber(W, 40); assert.ok(W.fiber[q.id].done); assert.equal(W.fiber[v.id].nets[0].lvl, 2);
});

test('Techniker auf der Baustelle austauschen: nur mit Zertifikat und Zeit, der Bau läuft unverändert weiter', () => {
  const { W, list: [A] } = firms(1), a = A.staff[0], b = { ...a, id: 777777, name: 'Zweite Kraft', founder: false, certs: [], pid: 0 }, swap = (id) => go(W, A, 'fiberswap', { employeeId: id });
  A.staff = [a, b];
  assert.throws(() => swap(b.id), /niemand von dir/);
  a.pid = 0; go(W, A, 'fiber'); const N = W.fiber[v.id].nets[0], end = N.end, cash = A.cash;
  assert.throws(() => swap(a.id), /schon/); assert.throws(() => swap(-5), /nicht gefunden/);
  assert.throws(() => swap(b.id), /Zertifikat/); (b.certs ||= []).push('net1', 'fiber1');
  b.sickUntil = W.t + 5; assert.throws(() => swap(b.id), /krank/); delete b.sickUntil;
  b.trainUntil = W.t + 5; assert.throws(() => swap(b.id), /Schulung/); delete b.trainUntil;
  b.busyUntil = W.t + 5; assert.throws(() => swap(b.id), /nicht im Büro/); delete b.busyUntil;
  b.pid = 77; swap(b.id);
  const seen = (e) => view(W, A.id).me.staff.find((x) => x.id === e.id);
  assert.equal(b.pid, 0); assert.equal(b.busyUntil, end); assert.equal(seen(b).fiber.v, v.id);
  assert.equal(seen(a).fiber, null); assert.equal(seen(a).away, false);
  assert.equal(N.end, end); assert.equal(A.cash, cash);
  finish(W); W.t += .01; assert.ok(N.done); assert.equal(seen(b).fiber, null);
});
