// Ausbildungsbetrieb: Azubis nur mit Zertifikat, günstig, lernen schneller, bleiben nach der Ausbildung
import test from 'node:test';
import assert from 'node:assert/strict';
import { act } from '../src/game/world.js';
import { AZUBI } from '../src/game/data.js';
import { fcOn, SAL_BASE, SAL_STEP } from '../src/game/world/core.js';
import { fcGranted } from '../src/game/world/audit.js';
import { staffWork } from '../src/game/world/company.js';
import { azubiOffers, azubiMax, azubiSal, stepAzubis } from '../src/game/world/azubi.js';
import { freshWorld } from './helpers.js';

const trainer = () => ({ id: 95000, name: 'T', role: 'berater', skill: 5, sal: 500, mot: 80, pid: 0, certs: ['trainer'], worked: 100 });
const ready = () => {
  const { W, C } = freshWorld();
  C.lvl = 2; C.stage = 3; C.cash = 1e5; C.staff.push(trainer());
  C.ausb = true; fcGranted(C, W, 'ausb');
  return { W, C };
};

test('Ohne Ausbildungsbetrieb keine Azubis, das Audit braucht einen Trainer', () => {
  const { W, C } = freshWorld();
  C.lvl = 2; C.cash = 1e5;
  assert.deepEqual(azubiOffers(C, W), []);
  assert.throws(() => act(W, C.id, { type: 'azubi', offerId: 1 }), /Ausbildungsbetrieb/);
  assert.throws(() => act(W, C.id, { type: 'audit', cert: 'ausb' }), /Zertifikat/);
  C.staff.push(trainer());
  act(W, C.id, { type: 'audit', cert: 'ausb' });
  assert.ok(C.auditA);
});

test('Azubis sind günstig, starten bei Stufe 1 und sind begrenzt', () => {
  const { W, C } = ready();
  assert.ok(fcOn(C, 'ausb'));
  const offers = azubiOffers(C, W);
  assert.equal(offers.length, AZUBI.offers);
  for (const o of offers) { assert.equal(o.skill, AZUBI.skill); assert.equal(o.sal, azubiSal()); assert.ok(o.sal < SAL_BASE); }
  for (let i = 0; i < azubiMax(C); i++) {
    if (!azubiOffers(C, W).length) { C.azubiAt = W.t; azubiOffers(C, W); }
    act(W, C.id, { type: 'azubi', offerId: azubiOffers(C, W)[0].id });
  }
  assert.equal(C.staff.filter((e) => e.azubi).length, azubiMax(C));
  C.azubiAt = W.t;
  assert.throws(() => act(W, C.id, { type: 'azubi', offerId: azubiOffers(C, W)[0].id }), /gleichzeitig/);
});

test('Azubis lernen schneller und haben nach der Ausbildung ein normales Gehalt', () => {
  const { W, C } = ready();
  const e = act(W, C.id, { type: 'azubi', offerId: azubiOffers(C, W)[0].id }) && C.staff.find((x) => x.azubi);
  const n = { ...e, id: 95001, xp: 0, azubi: undefined };
  e.xp = 0;
  staffWork(C, W, e, 1, false); staffWork(C, W, n, 1, false);
  assert.ok(Math.abs(e.xp - n.xp * AZUBI.xp) < 1e-9);
  e.xp = 999; staffWork(C, W, e, 1, false);
  assert.equal(e.skill, AZUBI.skill + 1);
  assert.equal(e.sal, azubiSal(), 'Ausbildungsgehalt bleibt');
  W.t = e.azubi.until;
  stepAzubis(C, W);
  assert.equal(e.azubi, undefined);
  assert.equal(e.sal, Math.round((SAL_BASE + e.skill * SAL_STEP) / 10) * 10);
  assert.ok(C.log.some((l) => /Ausbildung abgeschlossen/.test(l.text)));
});
