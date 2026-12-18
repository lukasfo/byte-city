// Test-Werkzeuge für Testkonten: Wartezeiten überspringen, Ruf, Geld, Stufe
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, testAction, addCompany, ranking, GameError } from '../src/game/world.js';
import { SERVICES } from '../src/game/data.js';
import { hackBlock } from '../src/game/world/hack.js';
import { freshWorld } from './helpers.js';

test('Überspringen beendet Ausbau und Schulungen im nächsten Takt', () => {
  const { W, C } = freshWorld();
  C.lvl = 2; C.cash = 1e6;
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
  C.projects.push({ id: 99999, c: W.customers[0].id, s: 'stoerung', price: 300, work: 10, done: 0, due: W.t + 20, start: W.t });
  testAction(W, C, { type: 'projects' });
  assert.ok(C.projects.every((P) => P.done >= P.work));
  assert.throws(() => testAction(W, C, { type: 'quatsch' }), GameError);
  C.lvl = 6;
  assert.throws(() => testAction(W, C, { type: 'level' }), GameError);
});

test('Softwareprodukt sofort fertig', () => {
  const { W, C } = freshWorld();
  assert.throws(() => testAction(W, C, { type: 'product' }), GameError);
  C.lvl = 3; C.cash = 1e6; C.soft = { lvl: 2 };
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
  C.test = true; C.lvl = 5; R.created = -1000;
  const cu = W.customers.find((x) => !W.contracts[x.id]);
  W.contracts[cu.id] = { co: R.id, fee: 100, sat: 10, since: 0, reviewAfter: 999 };
  assert.throws(() => act(W, C.id, { type: 'poach', customerId: cu.id }), /Testfirmen/);
  assert.match(hackBlock(C, W, R), /Testfirmen/);
  R.staff.push({ id: 777777, name: 'Wechselwillig', role: 'tech', skill: 5, sal: 300, mot: 5, xp: 0, pid: 0 });
  assert.throws(() => act(W, C.id, { type: 'poachEmployee', employeeId: 777777, offer: 400 }), /Testfirmen/);
});
