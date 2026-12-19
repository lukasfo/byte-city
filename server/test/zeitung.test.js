// Stadtzeitung: einmal pro Spieltag eine Ausgabe aus den Stadtnachrichten des Vortags
import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, view } from '../src/game/world.js';
import { worldLog, news } from '../src/game/world/core.js';
import { makeEdition, stepPaper, PAPER } from '../src/game/world/paper.js';
import { freshWorld } from './helpers.js';

test('Ausgabe: wichtigste Meldung als Schlagzeile, Kleinkram begrenzt, nur der Vortag', () => {
  const { W } = freshWorld();
  W.log = [];
  W.t = 30; // Tag 1
  for (let i = 0; i < 6; i++) news(W, 'job', { c: `Kunde ${i}`, s: 'Backup' });
  news(W, 'level', { f: 'Testfirma', l: 'Systemhaus' });
  worldLog(W, '🐛 Zero-Day-Welle: Test', 'zeroday');
  worldLog(W, 'Ohne Art, kommt nicht rein');
  for (let i = 0; i < 3; i++) worldLog(W, `Stadtgeflüster ${i}`, 'gossip');
  W.t = 50; worldLog(W, 'Ereignis: schon der nächste Tag', 'event');
  const E = makeEdition(W, 1);
  assert.equal(E.top.k, 'zeroday', 'Zero-Day ist wichtiger als ein Aufstieg');
  assert.equal(E.items[0].k, 'level');
  assert.equal([E.top, ...E.items].filter((x) => x.k === 'job').length, PAPER.maxSmall, 'nur zwei kleine Ausschreibungen');
  assert.equal([E.top, ...E.items].filter((x) => x.k === 'gossip').length, 1, 'nur ein Stadtgeflüster');
  assert.ok(E.more >= 6, 'der Rest steht als Hinweis drin');
  assert.ok(![E.top, ...E.items].some((x) => /Ohne Art|nächste Tag/.test(x.text)), 'nichts ohne Art, nichts vom nächsten Tag');
  assert.ok(E.lage && Number.isFinite(E.lage.tenders));
});

test('Zum Tageswechsel erscheint genau eine Ausgabe, höchstens sieben bleiben', () => {
  const { W, C } = freshWorld();
  advance(W, 1);
  const n = (W.papers || []).length;
  W.t = Math.ceil(W.t / 24) * 24 - 0.5; advance(W, 1);
  assert.equal(W.papers.length, n + 1, 'eine neue Ausgabe');
  stepPaper(W, []); assert.equal(W.papers.length, n + 1, 'nicht doppelt am selben Tag');
  for (let i = 0; i < 10; i++) { W.t += 24; stepPaper(W, []); }
  assert.equal(W.papers.length, PAPER.keep);
  assert.ok(W.papers[0].no > W.papers[1].no, 'neueste zuerst');
  assert.equal(view(W, C.id, {}).papers.length, PAPER.keep, 'Spieler sehen die Ausgaben');
});
