// Plaudertasche: Bindungsvereinbarung gegen Abwerben, als Vertriebler gut vernetzt
import test from 'node:test';
import assert from 'node:assert/strict';
import { act, view, GameError } from '../src/game/world.js';
import { POACH_MOT, CHATTY_MOT, CHATTY, bondCost, chatty } from '../src/game/data.js';
import { poachMot } from '../src/game/world/core.js';
import { freshWorld } from './helpers.js';

function setup(known = true) {
  const { W, C } = freshWorld();
  C.cash = 1e5;
  const e = { id: 9901, name: 'Lena', role: 'tech', skill: 4, sal: 150, mot: 55, trait: 'plaudertasche', traitKnown: known, pid: 0, certs: [] };
  C.staff.push(e);
  return { W, C, e };
}
const shown = (W, C, e) => view(W, C.id).me.staff.find((x) => x.id === e.id);

test('Ohne Vereinbarung leichter abzuwerben, mit Vereinbarung wie alle anderen', () => {
  const { W, C, e } = setup();
  assert.equal(poachMot(e, C), CHATTY_MOT);
  assert.ok(chatty(e));
  const cash = C.cash;
  act(W, C.id, { type: 'bond', employeeId: e.id });
  assert.equal(Math.round(cash - C.cash), bondCost(e));
  assert.equal(bondCost(e), 1500);
  assert.equal(poachMot(e, C), POACH_MOT);
  assert.equal(chatty(e), false);
  assert.match(shown(W, C, e).trait.text, /Bindungsvereinbarung/);
  assert.equal(shown(W, C, e).bond, null, 'kein Knopf mehr');
  assert.throws(() => act(W, C.id, { type: 'bond', employeeId: e.id }), /schon/);
});

test('Geht auch, wenn die Person unterwegs ist, aber nur bei bekannten Plaudertaschen', () => {
  const { W, C, e } = setup();
  e.busyUntil = W.t + 10;
  act(W, C.id, { type: 'bond', employeeId: e.id });
  assert.ok(e.bond);
  const o = setup(false);
  assert.equal(shown(o.W, o.C, o.e).bond, null);
  assert.throws(() => act(o.W, o.C.id, { type: 'bond', employeeId: o.e.id }), GameError);
});

test('Als Vertriebler gut vernetzt, mit und ohne Vereinbarung', () => {
  const { W, C, e } = setup();
  e.role = 'sales';
  assert.match(shown(W, C, e).trait.text, /gut vernetzt/);
  assert.ok(CHATTY.salesPause < 1);
});
