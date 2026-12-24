import test from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, GameError, testAction, view } from '../src/game/world.js';
import { financeView } from '../src/game/world/view.js';
import { dailyCost, value } from '../src/game/world/core.js';
import { computeView } from '../src/game/world/compute.js';
import { freshWorld } from './helpers.js';

function setup() {
  const { W, C } = freshWorld();
  C.lvl = 80;
  C.cash = 2e9;
  C.rz = { d: 'industrie', x: 1, y: 1, until: 0 };
  return { W, C, buy: level => act(W, C.id, { type: 'rzai', level }) };
}

test('KI: Bestehendes Rechenzentrum, Sperren, Preis und Doppelkäufe', () => {
  const { W, C, buy } = setup();
  const rz = C.rz;
  assert.equal(view(W, C.id).me.rz.ai.current.level, 0);
  delete C.rz;
  assert.throws(() => buy(1), GameError);
  C.rz = rz;
  rz.until = W.t + 2;
  assert.throws(() => buy(1), GameError);
  rz.until = 0;
  C.lvl = 70;
  assert.throws(() => buy(1), GameError);
  C.lvl = 80;
  C.cash = 9999999;
  assert.throws(() => buy(1), GameError);
  C.cash++;
  assert.throws(() => buy(2), GameError);
  buy(1);
  assert.equal(C.cash, 0);
  assert.equal(C.fin.cur.ausb, -10000000);
  C.cash = 2e9;
  assert.throws(() => buy(1), GameError);
  assert.throws(() => buy(2), GameError);
  assert.equal(C.cash, 2e9);
});

test('KI: Zeitanteilige Einnahmen, Betriebskosten und Weiterbetrieb beim Ausbau', () => {
  const { W, C, buy } = setup();
  const base = dailyCost(C);
  buy(1);
  assert.equal(C.rz.aiBuild.until, W.t + 24);
  advance(W, 0.1);
  assert.equal(financeView(W, C.id).fix.ki, 0);
  C.rz.aiBuild.until = W.t + 0.05;
  advance(W, 0.1);
  assert.ok(Math.abs(C.fin.cur.ki - 250000 * 0.05 / 24) < 0.001);
  assert.ok(Math.abs(C.fin.cur.kibetrieb + 50000 * 0.05 / 24) < 0.001);
  assert.equal(dailyCost(C), base + 50000);
  const old = C.fin.cur.ki;
  buy(2);
  advance(W, 0.1);
  assert.ok(Math.abs(C.fin.cur.ki - old - 250000 * 0.1 / 24) < 0.001);
  const fix = financeView(W, C.id).fix;
  assert.equal(fix.ki, 250000);
  assert.equal(fix.kibetrieb, 50000);
});

test('KI: Alle 30 Stufen, Firmenstufen, Wartezeiten und Preisentwicklung', () => {
  const { W, C, buy } = setup();
  C.lvl = 71;
  for (let i = 1; i <= 30; i++) {
    const { current, next } = computeView(C);
    if (i > 1) {
      assert.throws(() => buy(i), GameError);
      C.lvl++;
    }
    assert.ok(next.requests > current.requests);
    assert.ok(next.price > (current.price || 0));
    assert.equal(next.revenue - next.cost - current.revenue + current.cost, next.price / 50);
    buy(i);
    testAction(W, C, { type: 'skip' });
    advance(W, 0.1);
    assert.equal(computeView(C).current.level, i);
    assert.equal(view(W, null).firms.find(f => f.id === C.id).rz.aiLevel, i);
    assert.ok(Number.isFinite(value(C, W)));
  }
  const { current, next } = computeView(C);
  assert.equal(current.price, 94100000);
  assert.equal(current.capital, 1155500000);
  assert.equal(next, null);
  assert.throws(() => buy(31), GameError);
});
