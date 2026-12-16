// Test-Werkzeuge für Testkonten: Wartezeiten überspringen, Ruf, Geld, Stufe
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, testAction, GameError } from '../src/game/world.js';
import { freshWorld } from './helpers.js';

test('Überspringen beendet Ausbau und Schulungen im nächsten Takt', () => {
  const { W, C } = freshWorld();
  C.lvl = 2; C.cash = 1e6;
  act(W, C.id, { type: 'upgrade' });
  assert.ok(C.build);
  const stage = C.build.stage;
  C.staff[0].trainUntil = W.t + 40;
  testAction(W, C, { type: 'skip' });
  advance(W, 0.1);
  assert.equal(C.build, null);
  assert.equal(C.stage, stage);
  assert.ok(C.staff[0].trainUntil <= W.t);
});

test('Ruf, Geld, Stufe und Projekte', () => {
  const { W, C } = freshWorld();
  const rep = C.rep, cash = C.cash;
  testAction(W, C, { type: 'rep', step: 1 });
  assert.equal(C.rep, rep + 500);
  testAction(W, C, { type: 'money', step: 0 });
  assert.equal(C.cash, cash + 10000);
  testAction(W, C, { type: 'level' });
  assert.equal(C.lvl, 2);
  C.projects.push({ id: 99999, c: W.customers[0].id, s: 'stoerung', price: 300, work: 10, done: 0, due: W.t + 20, start: W.t });
  testAction(W, C, { type: 'projects' });
  assert.ok(C.projects.every((P) => P.done >= P.work));
  assert.throws(() => testAction(W, C, { type: 'quatsch' }), GameError);
  C.lvl = 5;
  assert.throws(() => testAction(W, C, { type: 'level' }), GameError);
});
