// Erzrivale: wer einem am häufigsten Aufträge wegschnappt
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, archRival, view, removeCompany } from '../src/game/world.js';
import { freshWorld } from './helpers.js';

test('Erzrivale entsteht ab drei verlorenen Aufträgen an dieselbe Firma', () => {
  const { W, C } = freshWorld();
  const B = Object.values(W.companies).find((x) => x.bot);
  C.riv = { [B.id]: 2 };
  assert.equal(archRival(W, C), null);
  C.riv[B.id] = 3;
  assert.equal(archRival(W, C), B);
  assert.equal(view(W, C.id).firms.find((f) => f.mine).rival, B.id);
  removeCompany(W, B.id);
  assert.equal(archRival(W, C), null);
});

test('im Spielverlauf sammeln Firmen Rivalen ohne Fehler', () => {
  const { W } = freshWorld();
  for (let d = 0; d < 6; d++) advance(W, 24);
  view(W, Object.keys(W.companies)[0]);
});
