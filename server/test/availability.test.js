import test from 'node:test';
import assert from 'node:assert/strict';
import { act, addCompany, advance, catalog, view, testAction, GameError } from '../src/game/world.js';
import { disruptSite, siteView, stepSite } from '../src/game/world/availability.js';
import { compute, computeView, mirrorCost, trainingPower } from '../src/game/world/compute.js';
import { value } from '../src/game/world/core.js';
import { stepLab } from '../src/game/world/lab.js';
import { financeView } from '../src/game/world/view.js';
import { freshWorld, finiteNumbers } from './helpers.js';

function setup() {
  const { W, C } = freshWorld({ bots: 0 });
  Object.assign(C, { cash: 2e9, lvl: 100, rz: { aiLevel: 1, d: 'industrie', x: 1, y: 1, until: 0 } });
  const send = (type, data) => act(W, C.id, { type, ...data });
  const mirror = () => send('site', { op: 'mirror', price: mirrorCost(C) });
  const rack = (index, price) => send('lab', { op: 'rack', index, price });
  const skip = () => { testAction(W, C, { type: 'skip' }); advance(W, .1); };
  const research = () => send('lab', { op: 'start', field: 'voice', parent: 0, name: 'Isar', share: 50, size: 'large', serial: 0 });
  return { W, C, send, mirror, rack, skip, research };
}

test('Sechs Racks zählen erst nach Aufbau zum Firmenwert und zur Leistung', () => {
  const { W, C, rack, skip, mirror } = setup();
  const prices = catalog.LAB.racks;
  for (let i = 0; i < prices.length; i++) {
    const cash = C.cash, worth = value(C, W);
    rack(i);
    const l = C.rz.lab;
    assert.equal(l.rackBuild.until - W.t, 24 * (i + 1));
    assert.equal(value(C, W), worth - prices[i]);
    assert.throws(() => rack(i), GameError);
    assert.throws(() => mirror(), GameError);
    assert.equal(C.cash, cash - prices[i]);
    assert.equal(trainingPower(C, 0), i * 250);
    skip();
    assert.equal(trainingPower(C, 0), (i + 1) * 250);
    assert.equal(value(C, W), Math.round(C.cash + (worth - Math.round(cash)) + prices[i] * .6));
  }
  assert.equal(C.rz.lab.rackCapital, 395e6);
  assert.throws(() => rack(6), GameError);
  assert.equal(mirrorCost(C), 243240000);
});

test('Rack mitten im Takt beschleunigt nur den verbleibenden Anteil', () => {
  const { W, C, rack, research } = setup();
  research(); rack(0);
  W.t = C.rz.lab.rackBuild.until + .05;
  stepLab(C, W, .1);
  assert.ok(Math.abs(C.rz.lab.project.done - 17.5) < .001);
});

test('Reserve kostet denselben Anteil vor wie nach Erweiterungen und sperrt veraltete Angebote', () => {
  const { W, C, send, rack, skip, mirror } = setup();
  const cash = C.cash;
  assert.throws(() => send('site', { op: 'mirror', price: 1 }), GameError);
  mirror();
  assert.equal(cash - C.cash, 6240000);
  assert.throws(() => mirror(), GameError);
  assert.throws(() => rack(0), GameError);
  assert.throws(() => send('rzai', { level: 2 }), GameError);
  assert.equal(compute(C).revenue, 250000);
  C.rz = JSON.parse(JSON.stringify(C.rz));
  skip();
  assert.equal(compute(C).cost, 55000);
  assert.equal(compute(C).revenue, 280000);
  assert.equal(computeView(C).next.price, 16160000);
  assert.throws(() => mirror(), GameError);
  assert.throws(() => rack(0, 15e6), GameError);
  assert.throws(() => send('rzai', { level: 2, price: 10100000 }), GameError);
  rack(0, 24e6); send('rzai', { level: 2, price: 16160000 });
  skip();
  assert.equal(C.fin.cur.ausb, -(6240000 + 24e6 + 16160000));
  assert.equal(mirrorCost(C), .6 * (400000 + 20100000 + 15e6));
  assert.equal(view(W, C.id).me.rz.lab.rackPrice, 40e6);
});

test('KI-Last erzeugt Störung, pausiert Training und Hosting. Notdienst verkürzt genau einmal.', () => {
  const { W, C, send, research } = setup();
  research();
  W.managed = { [W.customers[0].id]: { rzhost: { co: C.id, fee: 10, sat: 90 }, backup: { co: C.id, fee: 10, sat: 90 } } };
  const event = { type: 'event', step: 'outage' };
  assert.throws(() => testAction(W, C, event), GameError);
  testAction(W, C, event, true); advance(W, .1);
  const x = C.rz.outage, done = C.rz.lab.project.done, revenue = C.fin.cur.ki;
  assert.match(x.title, /Trainingslauf|Spannungsspitze/);
  assert.equal(compute(C).revenue, 0);
  assert.equal(trainingPower(C, 50), 0);
  assert.equal(financeView(W, C.id).fix.ms, 10);
  const rush = { op: 'rush', start: x.start, price: x.fee };
  assert.throws(() => send('site', { ...rush, price: 0 }), GameError);
  send('site', rush);
  assert.throws(() => send('site', rush), GameError);
  C.rz = JSON.parse(JSON.stringify(C.rz));
  advance(W, 2);
  assert.equal(C.rz.lab.project.done, done);
  assert.equal(C.fin.cur.ki, revenue);
  assert.equal(C.rz.outage, undefined);
  assert.equal(financeView(W, C.id).fix.ms, 20);
  advance(W, .1);
  assert.ok(C.rz.lab.project.done > done);
  assert.ok(C.fin.cur.ki > revenue);
  assert.ok(C.rz.history[0].saved >= 6);
  assert.ok(!JSON.stringify(view(W, null)).includes(x.detail));
  assert.deepEqual(finiteNumbers(C), []);
});

test('DDoS im Spiel trifft nur bei Erfolg. Die Reserve schaltet nach einer Stunde um.', () => {
  const { W, C, mirror, skip } = setup();
  mirror(); skip();
  const rival = addCompany(W, { userId: 2, name: 'Rivale' });
  function play(op) {
    const start = Date.now() - 150;
    W.breakins = { [rival.id]: { id: 'runde', target: C.id, kind: 'ddos', start, since: start, rev: 0, recent: 0, penalty: 0,
      index: 0, duration: 90000, route: ['load'], locks: [{ hits: 5 }] } };
    return act(W, rival.id, { type: 'hackMove', id: 'runde', op, rev: 0 });
  }
  assert.equal(play('quit').outcome, 'quit');
  assert.equal(C.rz.outage, undefined);
  assert.equal(play('tap').outcome, 'won');
  assert.equal(C.rz.outage.title, 'DDoS');
  assert.equal(C.rz.outage.until, W.t + 1);
  advance(W, 1);
  assert.equal(C.rz.outage, undefined);
  assert.equal(disruptSite(C, W), false);
  assert.equal(siteView(C, W).history[0].saved, 2);
  W.t += 72;
  delete C.rz.mirror;
  assert.ok(disruptSite(C, W));
  assert.equal(C.rz.outage.until, W.t + 3);
});

test('Lastprofil bleibt gebunden und liefert keine versteckten Ausfallzeitpunkte', () => {
  const { W, C, send } = setup();
  const mode = mode => send('site', { op: 'mode', mode });
  assert.throws(() => mode('constructor'), GameError);
  mode('peak');
  assert.ok(compute(C).revenue > 250000);
  assert.throws(() => mode('safe'), GameError);
  advance(W, 24.1);
  const budget = C.rz.budget;
  mode('safe');
  assert.ok(compute(C).revenue < 250000);
  assert.equal(C.rz.budget, budget);
  assert.doesNotMatch(JSON.stringify(view(W, C.id).me.rz.site), /budget|risk|shieldUntil/);
});

test('Technische Störungen vermeiden einen dritten gleichen Monatstag und dieselbe Ursache in Serie', () => {
  const { W, C } = setup();
  const z = C.rz;
  z.mode = 'peak';
  z.history = [1, 0].map(month => ({ t: month * 168 + 5 * 24 + 3, title: 'Stromversorgung' }));
  W.t = 2 * 168 + 5 * 24 + 17;
  z.budget = .01;
  stepSite(C, W, .1);
  assert.equal(z.outage, undefined);
  assert.ok(z.budget >= 48 && z.budget <= 144);
  C.rz = JSON.parse(JSON.stringify(z));
  for (let i = 0; i < 73 && !C.rz.outage; i++) {
    W.t++;
    stepSite(C, W, 1);
  }
  assert.notEqual(Math.floor(C.rz.outage.start / 24) % 7, 5);
  assert.notEqual(C.rz.outage.title, 'Stromversorgung');
});

test('Demo und Mitbewerber können auch am gleichen Monatstag eine Störung auslösen', () => {
  for (const demo of [true, false]) {
    const { W, C } = setup();
    C.rz.history = [{ t: 168 }, { t: 0 }];
    W.t = 336;
    if (demo) {
      testAction(W, C, { type: 'event', step: 'outage' }, true);
      stepSite(C, W, .1);
    } else assert.equal(disruptSite(C, W), true);
    assert.equal(C.rz.outage.start, W.t);
  }
});

test('Firmenkunden belohnen präzise, zuverlässige Großmodelle. Die API erhält keinen Größenbonus.', () => {
  const { C } = setup();
  const m = { id: 1, field: 'desk', quality: 80, trust: 80, speed: 60, size: 'large' };
  const l = C.rz.lab = { models: [m], active: 1, channel: 'business' };
  const prices = () => { m.size = 'large'; const big = compute(C).revenue; m.size = 'mid'; return [big, compute(C).revenue]; };
  const [big, mid] = prices();
  assert.ok(big > mid * 1.2);
  l.channel = 'api';
  const api = prices(); assert.equal(api[0], api[1]);
  l.channel = 'business'; m.trust = 25;
  const weak = prices(); assert.equal(weak[0], weak[1]);
});
