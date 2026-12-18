// Richtlinie „Automatisch Bewerber einstellen“: Grenze gilt für alle Gehälter zusammen, Grund steht im Zustand
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshWorld } from './helpers.js';
import { autoHirePick } from '../src/game/world/company.js';
import { payroll } from '../src/game/world/core.js';
import { view } from '../src/game/world.js';

test('Automatisch einstellen: Grenze erreicht wird als Grund gemeldet', () => {
  const { W, C } = freshWorld();
  C.pol.autoHire = true; C.pol.hireRoles = ['tech'];
  W.apps = [{ id: 9001, name: 'Testi', role: 'tech', skill: 3, claimed: 3, sal: 500, until: W.t + 50 }];
  C.pol.maxPayroll = payroll(C) + 400;
  let r = autoHirePick(C, W);
  assert.equal(r.a, null);
  assert.equal(r.why, 'budget');
  assert.equal(r.need, payroll(C) + 500);
  C.pol.maxPayroll = payroll(C) + 500;
  r = autoHirePick(C, W);
  assert.equal(r.a?.id, 9001);
  W.apps = [];
  assert.equal(autoHirePick(C, W).why, 'none');
  const v = view(W, C.id);
  assert.equal(v.me.autoHire.why, 'none');
  assert.equal(v.me.autoHire.pay, payroll(C));
});
