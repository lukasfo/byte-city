// Alle Ansichten einmal aufrufen: fehlt irgendwo ein Name, fällt das hier auf und nicht erst beim Spieler.
import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, view, tvView, ranking, financeView, catalog, CARE_KINDS } from '../src/game/world.js';
import { freshWorld } from './helpers.js';

test('Spieler-Ansicht, Finanzen, Rangliste und Infoscreen laufen ohne Fehler', () => {
  const { W, C } = freshWorld();
  advance(W, 24 * 3);
  assert.ok(view(W, C.id, {}));
  const f = financeView(W, C.id);
  assert.ok(f && typeof f === 'object');
  assert.ok(Array.isArray(ranking(W, {})));
  assert.ok(tvView(W, {}));
  assert.ok(catalog && CARE_KINDS);
});

test('Das Projektteam zeigt automatische Zuweisungen nur bei laufender Projektarbeit', () => {
  const { W, C } = freshWorld({ bots: 0 });
  const e = C.staff[0];
  const auto = () => view(W, C.id, {}).me.staff.find((s) => s.id === e.id).auto;
  e.auto = true;
  e.pid = 0;
  assert.equal(auto(), false);
  e.pid = -1;
  assert.equal(auto(), false);
  e.pid = 42;
  assert.equal(auto(), true);
  e.auto = false;
  assert.equal(auto(), false);
});
