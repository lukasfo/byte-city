// Mundpropaganda: sehr zufriedene Kunden empfehlen ihren Dienstleister in der Nachbarschaft
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, view } from '../src/game/world.js';
import { freshWorld } from './helpers.js';

test('Empfehlungen führen zu Direktanfragen bei der empfohlenen Firma', () => {
  const { W, C } = freshWorld({ bots: 0 });
  // Alle Dorfkunden ohne Vertrag bekommen einen sehr zufriedenen Nachbarn bei der Testfirma
  Object.assign(C, { lvl: 40, rep: 5000, iso: true, refs: { stadt: 9, gewerbe: 9, industrie: 9 } });
  for (const role of ['tech', 'admin', 'sec', 'berater', 'desk', 'tech', 'admin', 'sec', 'berater']) C.staff.push({ id: W.nid++, name: `T${W.nid}`, role, skill: 6, sal: 300, mot: 90, xp: 0, pid: 0 });
  C.stage = 4;
  W.customers.forEach((c, i) => { if (i % 2) W.contracts[c.id] = { co: C.id, fee: 50, sat: 95, since: W.t, care: W.t }; });
  W.tenders = [];
  let tip = null;
  for (let i = 0; i < 96 && !tip; i++) { advance(W, 1); tip = W.tenders.find((T) => T.tip); }
  assert.ok(tip, 'in 96 Spielstunden keine Empfehlung');
  assert.equal(tip.direct, C.id);
  const v = view(W, C.id).tenders.find((T) => T.id === tip.id);
  assert.ok(v.tip);
  assert.ok(v.fair);
});
