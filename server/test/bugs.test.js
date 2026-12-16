// Fehlerberichte: Eingaben vom Browser werden geprüft und gesäubert
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanReport, BUG_MAX } from '../src/bugs.js';

test('zu kurze und zu lange Berichte werden abgelehnt', () => {
  assert.ok(cleanReport({ text: '   kurz   ' }).error);
  assert.ok(cleanReport({}).error);
  assert.ok(cleanReport({ text: 'x'.repeat(BUG_MAX + 1) }).error);
  assert.equal(cleanReport({ text: 'x'.repeat(BUG_MAX) }).text.length, BUG_MAX);
});

test('Steuerzeichen fliegen raus, Zeilenumbrüche bleiben', () => {
  const r = cleanReport({ text: 'Zeile eins\r\nZeile\u0000 zwei\n\n\n\n\nEnde', area: 'Team\nX', browser: 'Mozilla\u0007/5.0', screen: '1280x720 @2x' });
  assert.equal(r.text, 'Zeile eins\nZeile  zwei\n\nEnde');
  assert.equal(r.area, 'Team X');
  assert.equal(r.browser, 'Mozilla /5.0');
  assert.equal(r.screen, '1280x720 @2x');
});

test('Bildschirmgröße nur im erwarteten Format, Felder sind begrenzt', () => {
  assert.equal(cleanReport({ text: 'Ein langer Bericht', screen: '<b>' }).screen, '');
  assert.equal(cleanReport({ text: 'Ein langer Bericht', screen: '390x844 @1.33x' }).screen, '390x844 @1.33x');
  const r = cleanReport({ text: 'Ein langer Bericht', area: 'a'.repeat(500), browser: 'b'.repeat(5000), screen: { x: 1 } });
  assert.equal(r.area.length, 40);
  assert.equal(r.browser.length, 300);
  assert.equal(r.screen, '');
});
