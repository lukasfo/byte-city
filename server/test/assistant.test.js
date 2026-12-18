// KI-Assistent: Eingaben säubern, Antworten prüfen, Spielstand ohne verdeckte Werte. Ohne API-Schlüssel bleibt er aus.
import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, view } from '../src/game/world.js';
import { freshWorld } from './helpers.js';
import { AI, TARGETS, cleanQuestion, cleanAnswer, stateSummary, ask, AssistantError } from '../src/assistant.js';

test('Fragen werden gesäubert und begrenzt', () => {
  assert.equal(cleanQuestion('  Wie stelle ich\u0007 ein?  ').q, 'Wie stelle ich  ein?');
  assert.ok(cleanQuestion('   ').error);
  assert.ok(cleanQuestion('x'.repeat(501)).error);
  assert.ok(cleanQuestion({}).error);
});

test('Antwort lässt nur bekannte und freigeschaltete Menüs durch', () => {
  const raw = JSON.stringify({ antwort: 'Schau bei den Bewerbern.', ziele: ['team.apps', 'soft', 'admin', 'handbook', '__proto__', 'team.apps'], spiel: true });
  const a = cleanAnswer(raw, ['tenders', 'team', 'firm']);
  assert.deepEqual(a.goals, ['team.apps', 'handbook']);
  assert.equal(a.game, true);
  assert.equal(cleanAnswer('kein JSON', []), null);
  assert.equal(cleanAnswer(JSON.stringify({ antwort: '', ziele: [] }), []), null);
  assert.ok(cleanAnswer(JSON.stringify({ antwort: 'x'.repeat(3000), ziele: [], spiel: true }), []).text.length <= 1500);
  assert.ok(TARGETS.length > 20);
});

test('Spielstand für den Assistenten enthält nur Sichtbares', () => {
  const { W, C } = freshWorld();
  advance(W, 24 * 2);
  const s = stateSummary(view(W, C.id, {}), ['tenders', 'team']);
  assert.match(s, /Kontostand/);
  assert.match(s, /Freigeschaltete Bereiche: tenders, team/);
  assert.doesNotMatch(s, /skill|undefined|NaN/i);
});

test('ohne API-Schlüssel ist der Assistent aus', async () => {
  if (AI.on) return;
  const { W, C } = freshWorld();
  await assert.rejects(ask(1, 'Hallo?', view(W, C.id, {}), []), (e) => e instanceof AssistantError && e.code === 503);
});
