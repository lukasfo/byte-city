// 2.0.2: alte KI-Käufe werden einmal zum neuen Preis verrechnet, KI bleibt ein Nebengeschäft
import test from 'node:test';
import assert from 'node:assert/strict';
import { advance } from '../src/game/world.js';
import { compute, hardware, activeModel } from '../src/game/world/compute.js';
import { labView } from '../src/game/world/lab.js';
import { freshWorld, finiteNumbers } from './helpers.js';

function oldWorld(rz) {
  const { W, C } = freshWorld({ bots: 0 });
  delete W.kiBal;
  C.lvl = 80; C.cash = 0; C.rep = 25000;
  C.rz = { d: 'industrie', x: 1, y: 1, until: 0, ...rz };
  return { W, C };
}
const refund = (C) => C.fin?.cur?.amt || 0;

test('Alte GPU-Käufe werden genau einmal erstattet', () => {
  const { W, C } = oldWorld({ aiLevel: 2 });
  advance(W, 0.1);
  // Früher 10 + 10,1 Mio. €, jetzt 120.000 + 128.000 €
  assert.equal(refund(C), 20100000 - 248000);
  advance(W, 0.1);
  assert.equal(refund(C), 20100000 - 248000);
});

test('Laufender Ausbau, Racks, Reserve und Forschung zählen mit', () => {
  const { W, C } = oldWorld({ aiLevel: 1, aiBuild: { start: 0, until: 99 }, mirror: true,
    lab: { models: [{ id: 1, name: 'Alt', field: 'desk', size: 'small', generation: 1, quality: 50, speed: 50, trust: 50, quirk: 0, spent: 3000000 }], active: 0, serial: 1, wins: 0, journal: [], racks: 1, rackCapital: 15000000 } });
  advance(W, 0.1);
  assert.equal(refund(C), Math.round((20100000 - 248000 + 15000000 - 100000) * 1.6) + 2950000);
  assert.equal(C.rz.lab.models[0].spent, 50000);
  assert.equal(C.rz.lab.rackCapital, 100000);
  assert.deepEqual(finiteNumbers(C), []);
});

test('Firmen ohne KI bekommen nichts', () => {
  const { W, C } = oldWorld({});
  advance(W, 0.1);
  assert.equal(refund(C), 0);
});

// Eine große Firma verdient mit normalen Aufträgen, Wartung und Managed Services rund 150.000 € am Tag.
// Selbst voll ausgebaut und bestens trainiert darf die KI das nicht überholen.
test('KI bleibt auch im Vollausbau ein Nebengeschäft', () => {
  const { W, C } = oldWorld({ aiLevel: 30 });
  W.kiBal = true;
  assert.ok(hardware(C).revenue < 60000);
  const top = { rank: 10, quality: 95, speed: 95, trust: 95 };
  C.rz.lab = { models: [{ id: 1, name: 'Meister', field: 'voice', size: 'large', generation: 1, spent: 0, quirk: 0, ...top,
    skills: { vision: { ...top }, translate: { ...top }, edge: { ...top } } }], active: 1, channel: 'business', serial: 1, wins: 0, journal: [] };
  assert.ok(activeModel(C));
  const day = compute(C), job = labView(C, W).contract;
  assert.ok(day.revenue - day.cost + job.fee / 3 < 150000, `${day.revenue - day.cost} + ${job.fee / 3}`);
});

test('Was die KI schon eingespielt hat, wird von der Erstattung abgezogen', () => {
  const { W, C } = oldWorld({ aiLevel: 2 });
  C.fin = { day: Math.floor(W.t / 24), cur: {}, days: [[0, { ki: 6000000, kibetrieb: -1000000 }, 0, 0]], pts: [] };
  advance(W, 0.1);
  assert.equal(refund(C), 20100000 - 248000 - 5000000);
  const rich = oldWorld({ aiLevel: 2 });
  rich.C.fin = { day: Math.floor(rich.W.t / 24), cur: {}, days: [[0, { ki: 90000000 }, 0, 0]], pts: [] };
  advance(rich.W, 0.1);
  assert.equal(refund(rich.C), 0);
  assert.ok(rich.C.log.some((l) => /schon selbst wieder eingespielt/.test(JSON.stringify(l))));
});
