// Kleinere Spielerfirmen holen auf: Bonus bei Anfragen und kleinere Aufträge in Stufe-2-Stadtteilen nur für kleinere Firmen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addCompany } from '../src/game/world.js';
import { updateBotPush, catchUpOf, CATCH_UP } from '../src/game/world/boss.js';
import { lockReason, SMALL_LOCK_LVL } from '../src/game/world/core.js';
import { SERVICES, DISTRICTS, tier } from '../src/game/data.js';
import { freshWorld } from './helpers.js';

test('Aufhol-Bonus: voll weit hinten, weg ab der Hälfte, nie für die größte Firma und nie für Computer-Firmen', () => {
  const { W, C } = freshWorld({ bots: 1 });
  const big = addCompany(W, { userId: 2, name: 'Großfirma' });
  const mid = addCompany(W, { userId: 3, name: 'Mittelfirma' });
  const bot = Object.values(W.companies).find((x) => x.bot);
  big.cash = 1000000; mid.cash = 600000; C.cash = 20000; bot.cash = 20000;
  updateBotPush(W);
  assert.equal(catchUpOf(big), 0);
  assert.equal(catchUpOf(mid), 0);
  assert.equal(catchUpOf(C), CATCH_UP.max);
  assert.equal(catchUpOf(bot), 0);
  mid.cash = 300000; updateBotPush(W);
  assert.ok(catchUpOf(mid) > 0 && catchUpOf(mid) < CATCH_UP.max);
});

test('Aufhol-Bonus erst, wenn die größte Firma schon richtig groß ist', () => {
  const { W, C } = freshWorld({ bots: 0 });
  const other = addCompany(W, { userId: 2, name: 'Andere' });
  other.cash = 50000; C.cash = 1000;
  updateBotPush(W);
  assert.equal(catchUpOf(C), 0);
});

test('Kleinere Aufträge in Stadtteilen wie der Altstadt: gesperrt ab Stufe 50, offen bis Stufe 49', () => {
  const { W, C } = freshWorld({ bots: 0 });
  const cu = W.customers.find((c) => tier(DISTRICTS[c.d].lvl) === 2 && c.corp == null && c.kind !== 'cityhall' && c.services.some((s) => SERVICES[s].lvl <= 20 && !SERVICES[s].room && !SERVICES[s].soft));
  const s = cu.services.find((x) => SERVICES[x].lvl <= 20 && !SERVICES[x].room && !SERVICES[x].soft);
  const T = { c: cu.id, s, bids: {} };
  C.lvl = SMALL_LOCK_LVL;
  assert.match(lockReason(C, W, T), /kleineren Firmen vorbehalten/);
  assert.match(lockReason(C, W, { c: cu.id, s: 'wartung', bids: {} }), /kleineren Firmen vorbehalten/);
  assert.doesNotMatch(lockReason(C, W, { ...T, big: { n: 1 } }), /kleineren Firmen vorbehalten/);
  C.lvl = SMALL_LOCK_LVL - 1;
  assert.doesNotMatch(lockReason(C, W, T), /kleineren Firmen vorbehalten/);
});
