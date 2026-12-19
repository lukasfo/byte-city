// Wochenbericht: Zum Wochenwechsel bekommt jede Spielerfirma eine Kurzfassung ihrer Woche
import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, view } from '../src/game/world.js';
import { WEEK } from '../src/game/awards.js';
import { freshWorld } from './helpers.js';

// Kurz vor den Wochenwechsel springen und eine Spielstunde laufen lassen (eine ganze Woche durchzurechnen dauert zu lange)
const until = (W, t) => { W.t = Math.max(W.t, t - 0.5); advance(W, 1); };

test('Nach einer Spielwoche gibt es einen Wochenbericht mit Kontostand und Logbuch-Eintrag', () => {
  const { W, C } = freshWorld();
  advance(W, 2);
  assert.equal(view(W, C.id, {}).me.weekRep, null, 'vor dem ersten Wochenwechsel noch keiner');
  const start = Math.round(C.cash);
  until(W, WEEK + 1);
  const R = view(W, C.id, {}).me.weekRep;
  assert.ok(R, 'Bericht da');
  assert.equal(R.week, 1);
  for (const k of ['earned', 'cash', 'won', 'lost', 'done', 'contracts', 'dContracts', 'staff', 'dStaff']) assert.ok(Number.isFinite(R[k]), `${k} ist eine Zahl`);
  assert.ok(Math.abs(R.cash - (Math.round(C.cash) - start)) < 2000, 'Kontoveränderung passt grob zum Konto');
  assert.ok(C.log.some((l) => /Deine Woche 1/.test(l.text)), 'Eintrag im Logbuch');
  for (const B of Object.values(W.companies).filter((x) => x.bot)) assert.equal(B.weekRep, undefined, 'Computer-Firmen bekommen keinen Bericht');
  until(W, 2 * WEEK + 1);
  assert.equal(view(W, C.id, {}).me.weekRep.week, 2, 'nächste Woche ersetzt den Bericht');
});
