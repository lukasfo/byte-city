// Schulung erst nach der Einarbeitung, damit die verdeckte Stufe nicht durchsickert
import test from 'node:test';
import assert from 'node:assert/strict';
import { act, view } from '../src/game/world.js';
import { freshWorld } from './helpers.js';

function setup(skill, worked) {
  const { W, C } = freshWorld();
  C.cash = 1e5;
  const e = { id: 9901, name: 'Michael', role: 'sales', skill, claimed: 9, worked, sal: 690, mot: 80, pid: 0, certs: [] };
  C.staff.push(e);
  return { W, C, e };
}
const shown = (W, C, e) => view(W, C.id).me.staff.find((x) => x.id === e.id);

test('Vor der Einarbeitung: gleiche Antwort, egal ob schon Stufe 10 oder nicht', () => {
  for (const skill of [7, 10]) {
    const { W, C, e } = setup(skill, 2);
    assert.equal(shown(W, C, e).skillKnown, false);
    assert.throws(() => act(W, C.id, { type: 'train', employeeId: e.id }), /nach der Einarbeitung/);
    e.busyUntil = W.t + 5;
    assert.throws(() => act(W, C.id, { type: 'plan', employeeId: e.id }), /nach der Einarbeitung/);
  }
});

test('Nach der Einarbeitung geht die Schulung wie gewohnt', () => {
  const { W, C, e } = setup(7, 30);
  assert.equal(shown(W, C, e).skillKnown, true);
  act(W, C.id, { type: 'train', employeeId: e.id });
  assert.ok(e.trainUntil > W.t);
  const t = setup(10, 30);
  assert.throws(() => act(t.W, t.C.id, { type: 'train', employeeId: t.e.id }), /höchste Stufe/);
});

test('Während der Schulung: kein Entlassen und kein weiteres Vormerken', () => {
  const { W, C, e } = setup(5, 30);
  act(W, C.id, { type: 'train', employeeId: e.id });
  assert.throws(() => act(W, C.id, { type: 'fire', employeeId: e.id }), /in der Schulung/);
  assert.throws(() => act(W, C.id, { type: 'plan', employeeId: e.id }), /in der Schulung/);
  assert.equal(shown(W, C, e).training, true);
  e.trainUntil = W.t - 1;
  act(W, C.id, { type: 'fire', employeeId: e.id });
  assert.ok(!C.staff.includes(e));
});

test('Vertrieb wird durch Kundenbesuche eingearbeitet, nicht nur durch Projekte', async () => {
  const { stepSales } = await import('../src/game/world/sales.js');
  const { W, C, e } = setup(6, 0);
  assert.equal(shown(W, C, e).skillKnown, false);
  for (let i = 0; i < 30; i++) { W.t += 1; stepSales(W, 1); }
  assert.ok(e.worked >= 24, `gearbeitet: ${e.worked}`);
  assert.equal(shown(W, C, e).skillKnown, true);
  act(W, C.id, { type: 'train', employeeId: e.id });
});
