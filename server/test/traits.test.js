// Verdeckte Eigenschaften: jede hat Texte für den Lebenslauf und wirkt im Spiel
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRAITS, owlPace } from '../src/game/data.js';
import { CV_NOTES, CV_TRAIT_MORE } from '../src/game/texts.js';
import { advance } from '../src/game/world.js';
import { freshWorld } from './helpers.js';

test('jede Eigenschaft hat Lebenslauf-Sätze', () => {
  for (const k of Object.keys(TRAITS)) {
    assert.ok(CV_NOTES[k]?.length, `CV_NOTES.${k}`);
    assert.ok(CV_TRAIT_MORE[k]?.length, `CV_TRAIT_MORE.${k}`);
  }
});

test('Wahrscheinlichkeiten der Eigenschaften bleiben unter 1', () => {
  const sum = Object.values(TRAITS).reduce((a, t) => a + t.chance, 0);
  assert.ok(sum < 0.8, String(sum));
});

test('Nachteule: abends schneller, morgens langsamer', () => {
  assert.ok(owlPace(22) > 1);
  assert.ok(owlPace(8) < 1);
  assert.equal(owlPace(14), 1);
});

test('Mitarbeiter mit neuen Eigenschaften arbeiten ohne Fehler', () => {
  const { W } = freshWorld();
  const keys = Object.keys(TRAITS);
  let i = 0;
  for (const F of Object.values(W.companies)) for (const e of F.staff) e.trait = keys[i++ % keys.length];
  for (let d = 0; d < 5; d++) advance(W, 24);
  for (const F of Object.values(W.companies)) assert.ok(Number.isFinite(F.cash));
});
