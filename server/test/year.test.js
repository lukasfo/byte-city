// Jahresabschluss: Bericht für jede Spielerfirma und ein Jahrespokal
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, view, addCompany } from '../src/game/world.js';
import { YEAR } from '../src/game/year.js';
import { freshWorld } from './helpers.js';

test('nach einem Spieljahr gibt es Jahresberichte und einen Pokal', () => {
  const { W, C } = freshWorld();
  const D = addCompany(W, { userId: 2, name: 'Zweite' });
  advance(W, 1);
  // kurz vor den Jahreswechsel springen und dann weiterlaufen lassen
  W.t = YEAR - 2;
  C.cash += 50000;
  advance(W, 4);
  assert.equal(C.years?.length, 1);
  assert.equal(D.years?.length, 1);
  const y = C.years[0];
  assert.equal(y.year, 1);
  assert.ok(y.cup, 'die Firma mit +50.000 € holt den Pokal');
  assert.equal(C.cups, 1);
  assert.equal(view(W, C.id).year.years.length, 1);
  assert.equal(view(W, C.id).firms.find((f) => f.mine).cups, 1);
  // Das neue Jahr läuft weiter, ohne zweiten Bericht
  advance(W, 24);
  assert.equal(C.years.length, 1);
});
