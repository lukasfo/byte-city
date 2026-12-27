// Eröffnungs-Anfragen: neue Spielerfirmen bekommen in den ersten Tagen garantiert 2 bis 3 Direktanfragen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, view, adminInsight } from '../src/game/world.js';
import { freshWorld } from './helpers.js';

test('Neue Firma bekommt Eröffnungs-Anfragen, auch wenn alle Kunden schon vergeben sind', () => {
  const { W, C } = freshWorld({ bots: 1 });
  const B = Object.values(W.companies).find((x) => x.bot);
  for (const cu of W.customers) W.contracts[cu.id] = { co: B.id, fee: 50, sat: 95, since: W.t, care: W.t };
  const seen = new Set();
  for (let i = 0; i < 96; i++) {
    advance(W, 1);
    for (const T of W.tenders) if (T.opening && T.direct === C.id) seen.add(T.id);
  }
  assert.ok(seen.size >= 2 && seen.size <= 3, `Eröffnungs-Anfragen: ${seen.size}`);
  assert.equal(C.opening, undefined);
});

test('Eröffnungs-Anfrage ist mit fairem Preis so gut wie sicher', () => {
  let wins = 0;
  for (let k = 0; k < 10; k++) {
    const { W, C } = freshWorld({ bots: 3 });
    let T = null;
    for (let i = 0; i < 12 && !T; i++) { advance(W, 1); T = W.tenders.find((x) => x.opening && x.direct === C.id); }
    assert.ok(T, 'keine Eröffnungs-Anfrage in 12 Stunden');
    const v = view(W, C.id).tenders.find((x) => x.id === T.id);
    assert.ok(v.opening && v.fair);
    T.bids[C.id] = { pct: 95 };
    const before = C.projects.length;
    advance(W, T.end - W.t + 0.5);
    if (C.projects.length > before) wins++;
  }
  assert.ok(wins >= 7, `gewonnen: ${wins} von 10`);
});

test('Verwaltung sieht Eröffnungs-Anfragen und Vergaben im Hintergrund-Protokoll', () => {
  const { W, C } = freshWorld({ bots: 2 });
  advance(W, 72);
  for (let i = 0; i < 5 && !adminInsight(W, {}).log.some((l) => l.k === 'auftrag'); i++) advance(W, 24); // wann der erste Auftrag vergeben wird, ist Zufall
  const I = adminInsight(W, { 1: 'Tester' });
  const me = I.firms.find((f) => f.id === C.id);
  assert.equal(me.owner, 'Tester');
  assert.ok(I.log.some((l) => l.k === 'neu' && l.f.includes(C.id)));
  assert.ok(I.log.some((l) => l.k === 'start' && l.f[0] === C.id && l.text.includes('Eröffnungs-Anfrage an')));
  assert.ok(I.log.some((l) => l.k === 'auftrag'));
  assert.ok(me.openStat?.sent >= 2);
});

test('Erste Eröffnungs-Anfrage kommt sofort nach der Gründung', () => {
  const { W, C } = freshWorld({ bots: 3 });
  advance(W, 0.1);
  assert.ok(W.tenders.some((T) => T.opening && T.direct === C.id));
});

test('Ankündigung der Verwaltung kommt bei den Spielern an', async () => {
  const { announce } = await import('../src/game/world.js');
  const { W, C } = freshWorld({ bots: 0 });
  announce(W, 'Heute Abend gibt es ein Update.');
  const v = view(W, C.id);
  assert.equal(v.announce.text, 'Heute Abend gibt es ein Update.');
  assert.ok(v.worldLog[0].text.includes('Heute Abend'));
});

test('Ankündigungen bleiben offen, bis der Spieler sie bestätigt', async () => {
  const { announce, openAnnounces, unannounce } = await import('../src/game/world.js');
  const { W } = freshWorld({ bots: 0 });
  announce(W, 'Die erste');
  announce(W, 'Die zweite');
  const [neu, alt] = W.announces;
  alt.at = Date.now() - 10 * 86400000; // auch nach vielen Tagen noch da
  assert.deepEqual(openAnnounces(W, 0).map((a) => a.text), ['Die erste', 'Die zweite']);
  assert.deepEqual(openAnnounces(W, alt.at).map((a) => a.text), ['Die zweite']);
  assert.deepEqual(openAnnounces(W, neu.at), []);
  unannounce(W, neu.id);
  assert.deepEqual(openAnnounces(W, 0).map((a) => a.text), ['Die erste']);
});

test('Ankündigung lässt sich wieder löschen', async () => {
  const { announce, unannounce } = await import('../src/game/world.js');
  const { W, C } = freshWorld({ bots: 0 });
  announce(W, 'Falsch geschrieben');
  unannounce(W, W.announces[0].id);
  const v = view(W, C.id);
  assert.equal(v.announce, null);
  assert.ok(!v.worldLog.some((l) => l.text.includes('Falsch geschrieben')));
});

test('Erste Anfrage: sofortige Zusage und schnell erledigt', async () => {
  const { act } = await import('../src/game/world.js');
  const { W, C } = freshWorld({ bots: 3 });
  advance(W, 0.1);
  const T = W.tenders.find((x) => x.quick && x.direct === C.id);
  assert.ok(T, 'keine erste Anfrage');
  assert.throws(() => act(W, C.id, { type: 'bid', tenderId: T.id, pct: 120 }));
  act(W, C.id, { type: 'bid', tenderId: T.id, pct: 100 });
  assert.ok(!W.tenders.includes(T), 'Anfrage noch offen');
  const P = C.projects.find((p) => p.c === T.c);
  assert.ok(P && P.work <= 1.5);
  advance(W, 3);
  assert.ok(C.done >= 1, 'erster Auftrag nach 3 Spielstunden nicht fertig');
});

test('Schon offene erste Anfrage wird nachträglich schnell', () => {
  const { W, C } = freshWorld({ bots: 0 });
  advance(W, 0.1);
  const T = W.tenders.find((x) => x.opening && x.direct === C.id);
  delete T.quick; T.end = W.t + 9; delete W.quickFirst;
  advance(W, 0.1);
  assert.ok(T.quick);
  assert.ok(T.end <= W.t + 4);
});
