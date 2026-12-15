// Eröffnungs-Anfragen: neue Spielerfirmen bekommen in den ersten Tagen garantiert 2 bis 3 Direktanfragen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, view } from '../src/game/world.js';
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
