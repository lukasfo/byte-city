// Software-Pflege und Folgeaufträge nach fertigen Software-Projekten
import test from 'node:test';
import assert from 'node:assert/strict';
import { view } from '../src/game/world.js';
import { FOLLOW, MANAGED, SERVICES } from '../src/game/data.js';
import { addCompany } from '../src/game/world/core.js';
import { msBlock, msFee, msResolve, newTender } from '../src/game/world/market.js';
import { followFor, noteSoftware, stepFollow } from '../src/game/world/pflege.js';
import { finishProject } from '../src/game/world/staff.js';
import { freshWorld } from './helpers.js';

const dev = (id) => ({ id, name: `Dev ${id}`, role: 'dev', skill: 8, sal: 500, mot: 80, pid: 0, certs: [], worked: 100 });
const setup = () => {
  const { W, C } = freshWorld();
  C.lvl = 40; C.cash = 1e5; C.soft = { lvl: 1 }; C.staff.push(dev(96001), dev(96002));
  const cu = W.customers.find((c) => c.kind === 'shop' && c.corp == null && !W.contracts[c.id]);
  W.tenders = W.tenders.filter((T) => T.c !== cu.id);
  const build = (F, s, late = false) => { const P = { id: 9000 + W.t + Math.random(), c: cu.id, s, price: 2000, pct: 100, late }; F.projects.push(P); finishProject(F, W, P); };
  return { W, C, cu, build };
};
const ready = (W, cu) => { W.busyUntil[cu.id] = 0; W.tenders = W.tenders.filter((T) => T.c !== cu.id); cu.sw.next = W.t; };
// Zufall: so oft versuchen, bis der Kunde etwas will
const follow = (W, cu) => { for (let i = 0; i < 60; i++) { ready(W, cu); stepFollow(W); const T = W.tenders.find((x) => x.c === cu.id); if (T) return T; } return null; };

test('Alle Folgeaufträge gibt es wirklich und es sind Software-Leistungen', () => {
  for (const [k, l] of Object.entries(FOLLOW)) for (const s of [k, ...l]) assert.ok(SERVICES[s]?.soft, s);
});

test('Pflege nur für selbst gebaute Software, mehr Software kostet mehr', () => {
  const { W, C, cu, build } = setup();
  W.contracts[cu.id] = { co: C.id, fee: 20, sat: 80, since: 0 };
  assert.match(msBlock(C, W, cu, 'softcare'), /gebaut/);
  assert.ok(!view(W, C.id).customers.find((c) => c.id === cu.id).msOffer.some((o) => o.s === 'softcare'), 'ohne Software gar nicht erst anzeigen');
  build(C, 'web');
  assert.equal(msBlock(C, W, cu, 'softcare'), '');
  assert.equal(W.contracts[cu.id].hint, 'softcare');
  assert.deepEqual(view(W, C.id).customers.find((c) => c.id === cu.id).sw, { co: C.id, k: ['web'] });
  const one = msFee(cu, 'softcare');
  (W.managed ||= {})[cu.id] = { softcare: { co: C.id, fee: one, sat: 80, since: W.t } };
  build(C, 'newsletter');
  assert.ok(msFee(cu, 'softcare') > one);
  assert.equal(W.managed[cu.id].softcare.fee, msFee(cu, 'softcare'), 'laufende Pflege wächst mit');
  C.staff = C.staff.filter((e) => e.role !== 'dev'); delete W.managed[cu.id];
  assert.match(msBlock(C, W, cu, 'softcare'), /Entwickler/);
  assert.ok(MANAGED.softcare.soft);
});

test('Baut eine andere Firma neu, endet die alte Pflege', () => {
  const { W, C, cu, build } = setup();
  build(C, 'web');
  (W.managed ||= {})[cu.id] = { softcare: { co: C.id, fee: 20, sat: 80, since: W.t } };
  const R = addCompany(W, { userId: 77, name: 'Rivale' });
  noteSoftware(R, W, cu, { s: 'newsletter' });
  assert.equal(W.managed[cu.id].softcare.co, C.id, 'Kunde bleibt in der Wartung: die Pflege auch');
  W.contracts[cu.id].co = R.id;
  noteSoftware(R, W, cu, { s: 'newsletter' });
  assert.equal(W.managed[cu.id].softcare, undefined);
  assert.equal(cu.sw.co, R.id);
  assert.deepEqual(cu.sw.k, ['web', 'newsletter']);
});

test('Folgeauftrag geht zuerst an den zufriedenen Ersteller und baut auf dem Vorhandenen auf', () => {
  const { W, C, cu, build } = setup();
  build(C, 'web');
  const fits = followFor(cu);
  assert.ok(fits.length && !fits.includes('web') && fits.every((k) => SERVICES[k].kinds.includes('shop')));
  const T = follow(W, cu);
  assert.ok(T.follow); assert.equal(T.direct, C.id); assert.ok(fits.includes(T.s));
  assert.ok(view(W, C.id).tenders.find((x) => x.id === T.id).follow);
});

test('Unzufriedene Kunden schreiben offen aus, zu frühe Fristen passieren nichts', () => {
  const { W, C, cu, build } = setup();
  build(C, 'web');
  W.busyUntil[cu.id] = 0; W.tenders = W.tenders.filter((x) => x.c !== cu.id);
  stepFollow(W);
  assert.ok(!W.tenders.some((x) => x.c === cu.id), 'noch zu früh');
  W.contracts[cu.id].sat = 20;
  const T = follow(W, cu);
  assert.ok(!T.follow && !T.direct);
});

test('Ersteller weg: Kunde vergisst ihn, normale Anfragen laufen weiter', () => {
  const { W, C, cu, build } = setup();
  build(C, 'web');
  delete W.companies[C.id]; delete W.contracts[cu.id];
  ready(W, cu); stepFollow(W);
  assert.equal(cu.sw, undefined);
  assert.ok(newTender(W, cu));
});

test('Offenes Pflege-Angebot verfällt, wenn inzwischen jemand anderes die Software baut', () => {
  const { W, C } = freshWorld();
  const F = Object.values(W.companies).find((X) => X !== C), cu = W.customers.find((c) => c.kind === 'shop' && c.corp == null);
  W.contracts[cu.id] = { co: C.id, fee: 50, sat: 100, since: 0 };
  cu.sw = { co: F.id, k: ['web'], ok: true };
  for (let i = 0; i < 40; i++) msResolve(W, { c: cu.id, s: 'softcare', co: C.id, pct: 60, at: W.t });
  assert.equal(W.managed?.[cu.id]?.softcare, undefined);
});
