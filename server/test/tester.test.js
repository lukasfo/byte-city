// Test-Werkzeuge für Testkonten: Wartezeiten überspringen, Ruf, Geld, Stufe
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, testAction, addCompany, ranking, GameError } from '../src/game/world.js';
import { SERVICES, CERTS } from '../src/game/data.js';
import { hackBlock } from '../src/game/world/hack.js';
import { freshWorld } from './helpers.js';

test('Überspringen beendet Ausbau und Schulungen im nächsten Takt', () => {
  const { W, C } = freshWorld();
  C.lvl = 20; C.cash = 1e6;
  act(W, C.id, { type: 'upgrade' });
  assert.ok(C.build);
  const stage = C.build.stage;
  C.staff[0].trainUntil = W.t + 40;
  testAction(W, C, { type: 'skip' });
  advance(W, 0.1);
  assert.equal(C.build, null);
  assert.equal(C.stage, stage);
  assert.ok(C.staff[0].trainUntil <= W.t);
});

test('Ruf, Geld, Stufe und Projekte', () => {
  const { W, C } = freshWorld();
  const rep = C.rep, cash = C.cash;
  testAction(W, C, { type: 'rep', step: 1 });
  assert.equal(C.rep, rep + 500);
  testAction(W, C, { type: 'money', step: 0 });
  assert.equal(C.cash, cash + 10000);
  testAction(W, C, { type: 'level' });
  assert.equal(C.lvl, 2);
  testAction(W, C, { type: 'level', step: 1 });
  assert.equal(C.lvl, 10);
  C.projects.push({ id: 99999, c: W.customers[0].id, s: 'stoerung', price: 300, work: 10, done: 0, due: W.t + 20, start: W.t });
  testAction(W, C, { type: 'projects' });
  assert.ok(C.projects.every((P) => P.done >= P.work));
  assert.throws(() => testAction(W, C, { type: 'quatsch' }), GameError);
  C.lvl = 97;
  for (const lvl of [98, 99, 100]) {
    testAction(W, C, { type: 'level' });
    assert.equal(C.lvl, lvl);
  }
  assert.throws(() => testAction(W, C, { type: 'level' }), GameError);
});

test('Softwareprodukt sofort fertig', () => {
  const { W, C } = freshWorld();
  assert.throws(() => testAction(W, C, { type: 'product' }), GameError);
  C.lvl = 30; C.cash = 1e6; C.soft = { lvl: 2 };
  act(W, C.id, { type: 'prodStart', k: 'kanzlei', name: 'Testprodukt' });
  assert.ok(C.prod?.job);
  testAction(W, C, { type: 'product' });
  assert.equal(C.prod.job, null);
  assert.deepEqual(C.prod.ver, [1, 0]);
});

test('Testfirmen spielen außer Konkurrenz', () => {
  const { W, C } = freshWorld();
  const R = addCompany(W, { userId: 2, name: 'Echte Firma' });
  C.test = true;
  assert.ok(!ranking(W).some((f) => f.test && f.id !== C.id) && ranking(W).find((f) => f.id === C.id).test);
  // Ausschreibung: echter Spieler und Testfirma bieten, Testfirma bietet viel billiger
  const T = W.tenders.find((x) => !x.direct && !SERVICES[x.s].contract && !W.contracts[x.c]);
  W.tenders.filter((x) => x !== T).forEach((x) => { x.bids = {}; });
  T.bids = { [C.id]: { pct: 60, keep: true }, [R.id]: { pct: 150, keep: true } };
  T.end = W.t; advance(W, 0.1);
  assert.ok(R.projects.some((P) => P.c === T.c));
  assert.ok(!C.projects.some((P) => P.c === T.c));
});

test('Testfirmen dürfen echten Spielern nichts wegnehmen', () => {
  const { W, C } = freshWorld();
  const R = addCompany(W, { userId: 2, name: 'Echte Firma' });
  C.test = true; C.lvl = 50; R.created = -1000;
  const cu = W.customers.find((x) => !W.contracts[x.id]);
  W.contracts[cu.id] = { co: R.id, fee: 100, sat: 10, since: 0, reviewAfter: 999 };
  assert.throws(() => act(W, C.id, { type: 'poach', customerId: cu.id }), /Testfirmen/);
  assert.match(hackBlock(C, W, R), /Testfirmen/);
  R.staff.push({ id: 777777, name: 'Wechselwillig', role: 'tech', skill: 5, sal: 300, mot: 5, xp: 0, pid: 0 });
  assert.throws(() => act(W, C.id, { type: 'poachEmployee', employeeId: 777777, offer: 400 }), /Testfirmen/);
});

test('Erweiterte Werkzeuge nur im Demo-Modus', () => {
  const { W, C } = freshWorld();
  for (const type of ['apps', 'tenders', 'time', 'set', 'event']) assert.throws(() => testAction(W, C, { type, step: 0 }), /Demo-Modus/);
});

test('Demo: Bewerber, Anfragen, Zeit, Werte, Zertifikat, Ereignisse', () => {
  const { W, C } = freshWorld();
  const apps = W.apps.length;
  testAction(W, C, { type: 'apps', step: 1 }, true);
  assert.equal(W.apps.length, apps + 3);
  assert.ok(W.apps.slice(-3).every((a) => a.skill >= 5 && a.trait !== 'katastrophe'));
  const tenders = W.tenders.length;
  testAction(W, C, { type: 'tenders', step: 0 }, true);
  assert.ok(W.tenders.length > tenders);
  const t = W.t;
  testAction(W, C, { type: 'time', step: 0 }, true);
  assert.ok(Math.abs(W.t - t - 24) < 0.01);
  testAction(W, C, { type: 'set', cash: '50000', rep: 300, lvl: 40 }, true);
  assert.deepEqual([C.cash, C.rep, C.lvl], [50000, 300, 40]);
  assert.throws(() => testAction(W, C, { type: 'set', cash: 1e10 }), GameError);
  testAction(W, C, { type: 'set', cash: '10000000001' }, true);
  assert.equal(C.cash, 10_000_000_000);
  assert.throws(() => testAction(W, C, { type: 'set', cash: 'abc' }, true), GameError);
  testAction(W, C, { type: 'set', lvl: 999 }, true);
  assert.equal(C.lvl, 100);
  const e = C.staff[0];
  const cert = Object.entries(CERTS).find(([k, c]) => c.roles.includes(e.role) && !(e.certs || []).includes(k))[0];
  testAction(W, C, { type: 'cert', emp: e.id, cert }, true);
  assert.ok(e.certs.includes(cert));
  assert.throws(() => testAction(W, C, { type: 'cert', emp: e.id, cert: '__proto__' }, true), GameError);
  testAction(W, C, { type: 'event', step: 'wave' }, true);
  assert.equal(W.nextWave, W.t);
  assert.throws(() => testAction(W, C, { type: 'event', step: 'quatsch' }, true), GameError);
});

test('Demo: Bewerber mit fester Rolle', () => {
  const { W, C } = freshWorld();
  testAction(W, C, { type: 'apps', step: 0, role: 'sales' }, true);
  assert.ok(W.apps.slice(-3).every((a) => a.role === 'sales'));
  assert.throws(() => testAction(W, C, { type: 'apps', role: '__proto__' }, true), GameError);
});

test('Demo: alle passenden Zertifikate auf einmal', () => {
  const { W, C } = freshWorld();
  const e = C.staff[0];
  testAction(W, C, { type: 'cert', emp: e.id, cert: 'all' }, true);
  const want = Object.keys(CERTS).filter((k) => CERTS[k].roles.includes(e.role));
  assert.ok(want.every((k) => e.certs.includes(k)));
  assert.throws(() => testAction(W, C, { type: 'cert', emp: e.id, cert: 'all' }, true), GameError);
});

test('Softwareprodukt fertig: auch das zweite Produkt', () => {
  const { W, C } = freshWorld();
  C.lvl = 60; C.cash = 1e7; C.soft = { lvl: 3 };
  act(W, C.id, { type: 'prodStart', k: 'kanzlei', name: 'Eins' });
  act(W, C.id, { type: 'prodStart', k: 'gastro', name: 'Zwei' });
  assert.ok(C.prod.job && C.prod2.job);
  testAction(W, C, { type: 'product' });
  assert.equal(C.prod.job, null);
  assert.equal(C.prod2.job, null);
  assert.deepEqual(C.prod2.ver, [1, 0]);
});
