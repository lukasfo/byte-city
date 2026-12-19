// Bewerber: Von jeder Sparte steht immer mindestens jemand auf der Liste (fehlende Rollen kommen nach ein, zwei Spielstunden nach)
import test from 'node:test';
import assert from 'node:assert/strict';
import { advance } from '../src/game/world.js';
import { ROLES } from '../src/game/data.js';
import { freshWorld } from './helpers.js';

test('Jede Rolle ist unter den Bewerbern, auch nachdem alle Vertriebler weg sind', () => {
  const { W } = freshWorld();
  advance(W, 3);
  for (const r of Object.keys(ROLES)) assert.ok(W.apps.some((a) => a.role === r), `${ROLES[r]} fehlt`);
  W.apps = W.apps.filter((a) => a.role !== 'sales');
  advance(W, 0.2);
  assert.ok(!W.apps.some((a) => a.role === 'sales'), 'nicht sofort wieder da');
  advance(W, 3);
  assert.ok(W.apps.some((a) => a.role === 'sales'), 'nach kurzer Zeit wieder ein Vertriebler');
});
