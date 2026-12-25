// Balancing spätes Spiel: guter Name ab Stufe 61, und kleine Firmen kommen neben großen an Wartungskunden
import test from 'node:test';
import assert from 'node:assert/strict';
import { fame, SERVICES, LEVELS, STAY } from '../src/game/data.js';
import { fameFor, openingTender, placeBid } from '../src/game/world/market.js';
import { stayChance } from '../src/game/world/wechsel.js';
import { updateBotPush } from '../src/game/world/boss.js';
import { addCompany } from '../src/game/world.js';
import { freshWorld } from './helpers.js';

test('Der Aufschlag wächst ab Stufe 61 langsam bis Stufe 100', () => {
  assert.equal(fame(1), 1);
  assert.equal(fame(60), 1);
  assert.equal(fame(61), 1.01);
  assert.equal(fame(100), 1.4);
});

test('Kein Aufschlag bei Software und im Rathaus', () => {
  const C = { lvl: 100 }, soft = Object.keys(SERVICES).find((k) => SERVICES[k].soft);
  assert.equal(fameFor(C, { s: 'netz' }), 1.4);
  assert.equal(fameFor(C, { s: soft }), 1);
  assert.equal(fameFor(C, { s: 'ratsnetz', pub: true }), 1);
});

test('Für Stufe 40 reichen fünf Wartungsverträge', () => {
  assert.equal(LEVELS[31].contracts, 1);
  assert.equal(LEVELS[40].contracts, 5);
});

test('Kunden einer großen Firma wechseln leichter zu einer viel kleineren', () => {
  const { W, C } = freshWorld({ bots: 0 });
  const big = addCompany(W, { userId: 99, name: 'Riese' });
  C.lvl = 34; big.lvl = 80; big.cash = 10000000;
  const ct = { co: big.id, sat: 100 };
  updateBotPush(W);
  assert.equal(stayChance(W, C, ct), STAY.max * (1 - STAY.small));
  C.cash = big.cash;
  updateBotPush(W);
  assert.equal(stayChance(W, C, ct), STAY.max);
  // Komplettkunden bleiben wie bisher
  assert.equal(stayChance(W, C, { ...ct, full: true }), 1);
});

test('Kunden warten auf junge Firmen länger und entscheiden nach dem Angebot bald', () => {
  const { W, C } = freshWorld({ bots: 0 });
  delete C.opening;
  assert.ok(openingTender(W, C, true));
  const T = W.tenders.find((x) => x.starter && x.direct === C.id);
  assert.ok(T.end - W.t >= 40);
  placeBid(W, C, T, 90);
  assert.ok(T.end - W.t <= 6);
});
