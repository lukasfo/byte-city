// Teamevent: kostet pro Person, hebt die Motivation, höchstens einmal pro Spielwoche
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, view, GameError } from '../src/game/world.js';
import { freshWorld } from './helpers.js';

test('Teamevent hebt Motivation, kostet Geld und hat eine Abklingzeit', () => {
  const { W, C } = freshWorld();
  act(W, C.id, { type: 'hire', appId: W.apps.find((a) => a.role !== 'dev').id });
  C.staff.forEach((e) => { e.mot = 40; });
  const cash = C.cash;
  act(W, C.id, { type: 'teamevent', kind: 'bowling' });
  assert.equal(C.cash, cash - 70 * 2);
  assert.ok(C.staff.every((e) => e.mot === 58));
  assert.throws(() => act(W, C.id, { type: 'teamevent', kind: 'grill' }), GameError);
  assert.ok(view(W, C.id).me.teamEventNext > W.t);
  advance(W, 72); advance(W, 72); advance(W, 30);
  assert.doesNotThrow(() => act(W, C.id, { type: 'teamevent', kind: 'grill' }));
  assert.throws(() => act(W, C.id, { type: 'teamevent', kind: 'constructor' }), GameError);
});
