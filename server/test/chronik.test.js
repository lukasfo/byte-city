// Firmenchronik: Meilensteine werden mitgeschrieben und sind für alle sichtbar
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, view, lockReason } from '../src/game/world.js';
import { freshWorld } from './helpers.js';

test('Chronik beginnt mit der Gründung und sammelt erste Meilensteine', () => {
  const { W, C } = freshWorld();
  assert.equal(C.chron.length, 1);
  assert.match(C.chron[0].text, /Gegründet/);
  act(W, C.id, { type: 'hire', appId: W.apps.find((a) => a.role !== 'dev').id });
  for (let i = 0; i < 30 && !C.firstWin; i++) {
    for (const T of W.tenders) if (!T.bids[C.id] && !lockReason(C, W, T)) try { act(W, C.id, { type: 'bid', tenderId: T.id, pct: 60 }); } catch {}
    advance(W, 12);
  }
  const texts = C.chron.map((c) => c.text).join(' | ');
  assert.match(texts, /Erste Einstellung/);
  if (C.firstWin) assert.match(texts, /Erster Auftrag/);
  const other = Object.values(W.companies).find((x) => x.bot);
  const v = view(W, other.id).firms.find((f) => f.id === C.id);
  assert.ok(v.chron.length >= 2);
  assert.equal(other.chron, undefined, 'Computer-Firmen schreiben keine Chronik');
});

test('Chronik bleibt begrenzt, die Gründung bleibt stehen', () => {
  const { W, C } = freshWorld();
  for (let i = 0; i < 60; i++) C.chron.push({ t: i, icon: '⭐', text: `x${i}` });
  act(W, C.id, { type: 'hire', appId: W.apps.find((a) => a.role !== 'dev').id });
  assert.ok(C.chron.length <= 40);
  assert.match(C.chron[0].text, /Gegründet/);
});
