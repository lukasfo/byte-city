// Zwei eigene Produkte verknüpfen: Zusatzmodule, Einnahmen, Ende der Verknüpfung
import test from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, view } from '../src/game/world.js';
import { LINK } from '../src/game/data.js';
import { modFee, prodFee, prodIncome, prodTarget } from '../src/game/world/core.js';
import { finishJob, hostTotal, stepSoftware, twin } from '../src/game/world/software.js';
import { freshWorld, finiteNumbers } from './helpers.js';

const prod = (W, k, name) => ({ k, name, ver: [2, 0], feat: 2, feats: ['api'], wishes: {}, revs: [], bugs: 5, tempo: 'normal', pct: 100, reps: [], since: 0, launched: W.t - 500, lastRel: W.t, job: null });
const setup = () => {
  const { W, C } = freshWorld();
  C.lvl = 60; C.cash = 1e5; C.rep = 5000; C.soft = { lvl: 3 }; C.decisions = [];
  C.prod = prod(W, 'kanzlei', 'Akte'); C.prod2 = prod(W, 'gastro', 'Kasse');
  const a = W.customers.filter((cu) => prodTarget('kanzlei', cu)).slice(0, 4), b = W.customers.filter((cu) => prodTarget('gastro', cu) && !a.includes(cu)).slice(0, 4);
  W.subs = {};
  for (const cu of a) W.subs[cu.id] = { co: C.id, sat: 85, since: 0 };
  for (const cu of b) W.subs[cu.id] = { co: C.id, sat: 85, since: 0, s: 2 };
  return { W, C, a, b };
};
const link = (W, C) => { act(W, C.id, { type: 'prodLink' }); C.prod.job.done = LINK.work; finishJob(C, W); };

test('Verknüpfen braucht zwei fertige Produkte mit Schnittstelle', () => {
  const { W, C } = setup();
  C.prod2.feats = [];
  assert.throws(() => act(W, C.id, { type: 'prodLink' }), /Kasse die Funktion/);
  C.prod2.feats = ['api']; C.prod2.launched = null;
  assert.throws(() => act(W, C.id, { type: 'prodLink' }), /Version 1.0 von Kasse/);
  C.prod2.launched = 1;
  link(W, C);
  assert.ok(C.linked);
  assert.throws(() => act(W, C.id, { type: 'prodLink' }), /schon verknüpft/);
  const P2 = C.prod2; C.prod2 = null; C.linked = null;
  assert.throws(() => act(W, C.id, { type: 'prodLink' }), /zwei eigene/);
  C.prod2 = P2;
});

test('Verknüpfen geht auch vom zweiten Produkt aus', () => {
  const { W, C } = setup();
  act(W, C.id, { type: 'prodLink', slot: 2 });
  assert.equal(C.prod2.job.kind, 'link');
  C.prod2.job.done = LINK.work; finishJob(twin(C), W);
  assert.ok(C.linked); assert.equal(C.prod2.job, null);
});

test('Zusatzmodul: Preis vom jeweils anderen Produkt, Einnahmen und Hosting zählen mit', () => {
  const { W, C, a, b } = setup();
  link(W, C);
  const inc = prodIncome(W, C), host = hostTotal(W, C);
  W.subs[a[0].id].mod = true; W.subs[b[0].id].mod = true;
  const share = (k, cu) => (prodTarget(k, cu) ? LINK.fit : LINK.part);
  const fa = Math.round(prodFee(twin(C), a[0]) * share('gastro', a[0])), fb = Math.round(prodFee(C, b[0]) * share('kanzlei', b[0]));
  assert.equal(modFee(C, a[0], W.subs[a[0].id]), fa);
  assert.equal(modFee(twin(C), b[0], W.subs[b[0].id]), fb, 'auch über den Stellvertreter richtig');
  assert.equal(prodIncome(W, C), inc + fa + fb);
  assert.ok(hostTotal(W, C) > host);
  const L = view(W, C.id).me.soft.link;
  assert.equal(L.n, 2); assert.equal(L.income, fa + fb);
  assert.equal(view(W, C.id).customers.find((c) => c.id === a[0].id).app.mod, 'Kasse');
  assert.equal(view(W, C.id).customers.find((c) => c.id === b[0].id).app.mod, 'Akte');
});

test('Zufriedene Nutzer beider Produkte nehmen Module dazu, unzufriedene bestellen ab', () => {
  const { W, C, a, b } = setup();
  link(W, C);
  for (let i = 0; i < 1500; i++) { for (const x of Object.values(W.subs)) x.sat = 85; C.prod.bugs = C.prod2.bugs = 3; stepSoftware(W, 1); }
  assert.ok(a.some((cu) => W.subs[cu.id]?.mod) && b.some((cu) => W.subs[cu.id]?.mod));
  const cu = a.find((x) => W.subs[x.id]?.mod);
  for (let i = 0; i < 2000 && W.subs[cu.id]?.mod; i++) { W.subs[cu.id].sat = 35; stepSoftware(W, 1); if (!W.subs[cu.id]) break; }
  assert.ok(!W.subs[cu.id]?.mod);
});

test('Fällt ein Produkt weg, enden Verknüpfung und Module', () => {
  for (const slot of [1, 2]) {
    const { W, C, a, b } = setup();
    link(W, C);
    for (const cu of [...a, ...b]) W.subs[cu.id].mod = true;
    act(W, C.id, { type: 'prodDrop', slot, name: slot === 2 ? 'Kasse' : 'Akte' });
    assert.equal(C.linked, null);
    assert.ok(Object.values(W.subs).every((x) => !x.mod));
    assert.equal(C.prod.name, slot === 2 ? 'Akte' : 'Kasse'); assert.equal(C.prod2, null);
    advance(W, 5);
    assert.deepEqual(finiteNumbers(view(W, C.id)), []);
  }
});

test('Produkt weg, während noch verknüpft wird: Arbeit wird abgebrochen', () => {
  const { W, C } = setup();
  act(W, C.id, { type: 'prodLink' });
  act(W, C.id, { type: 'prodDrop', slot: 2, name: 'Kasse' });
  assert.equal(C.prod.job, null);
});
