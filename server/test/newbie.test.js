// Neulinge: Bonus läuft langsam aus, Computer-Firmen halten sich zurück, volle Firmen bekommen weniger Direktanfragen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newbieBonus, newTender } from '../src/game/world/market.js';
import { advance } from '../src/game/world.js';
import { freshWorld } from './helpers.js';

test('Neulingsbonus: voll bis 3 Aufträge, dann langsam weniger, ab 8 weg', () => {
  const b = (done) => newbieBonus({ done });
  assert.equal(b(0), b(3));
  assert.ok(b(4) < b(3) && b(4) > b(7));
  assert.ok(b(7) > 0);
  assert.equal(b(8), 0);
});

test('Ausgelastete Firma: Stammkunden fragen oft offen an', () => {
  const { W, C } = freshWorld({ bots: 0 });
  const cu = W.customers.find((c) => c.d === 'dorf');
  const s = cu.services.find((x) => x === 'stoerung') || cu.services[0];
  W.contracts[cu.id] = { co: C.id, fee: 50, sat: 95, since: W.t, care: W.t };
  const count = () => { let n = 0; for (let i = 0; i < 200; i++) { W.tenders = []; if (newTender(W, cu, s).direct === C.id) n++; } return n; };
  const free = count();
  for (const e of C.staff) e.pid = 999; // alle beschäftigt
  const busy = count();
  assert.ok(free > 190, `frei: ${free}`);
  assert.ok(busy < 120, `ausgelastet: ${busy}`);
});

test('Computer-Firmen bieten seltener, wenn eine junge Spielerfirma mitbietet', () => {
  const run = (withPlayer) => {
    const { W, C } = freshWorld({ bots: 3 });
    let n = 0, tot = 0;
    for (let i = 0; i < 40; i++) {
      for (const T of W.tenders) if (withPlayer && !T.bids[C.id]) T.bids[C.id] = { pct: 90 };
      const before = W.tenders.map((T) => [T, Object.keys(T.bids).length]);
      advance(W, 0.5);
      for (const [T, k] of before) { tot++; n += Object.keys(T.bids).length - k; }
    }
    return n / Math.max(1, tot);
  };
  assert.ok(run(true) < run(false) * 0.7);
});
