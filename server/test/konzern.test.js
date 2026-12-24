// Konzerne: Wartung nur mit genug Technikern, Vor-Ort-Einsätze, Ärger bei verpasster Frist
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, view, lockReason } from '../src/game/world.js';
import { ONSITE } from '../src/game/data.js';
import { CORP_FEE, CORP_FEE_OLD } from '../src/game/world/core.js';
import { stepOnsite } from '../src/game/world/onsite.js';
import { freshWorld, finiteNumbers } from './helpers.js';

const techs = (C, n) => { for (let i = 0; i < n; i++) C.staff.push({ id: 950000 + i, name: `Technik ${i}`, role: 'tech', skill: 6, sal: 300, mot: 90, xp: 0, pid: 0 }); };
const corpOf = (W) => W.customers.find((c) => c.corp != null);
const job = (W, C, cu, extra = {}) => { (W.onsite ||= []).push({ id: 1, c: cu.id, co: C.id, need: 3, work: 18, left: 18, at: W.t, due: W.t + ONSITE.wait, late: 0, who: [], txt: 'Test', ...extra }); };

test('Wartungsvertrag mit einem Konzern nur mit genug Technikern', () => {
  const { W, C } = freshWorld();
  advance(W, 0.2);
  C.lvl = 40;
  const cu = corpOf(W), T = { id: 1, c: cu.id, s: 'wartung', bids: {} };
  assert.match(lockReason(C, W, T), /Techniker/);
  techs(C, ONSITE.minTech);
  assert.doesNotMatch(lockReason(C, W, T), /Techniker/);
});

test('Vor-Ort-Einsatz: freie Techniker fahren hin, erledigen ihn und der Konzern zahlt', () => {
  const { W, C } = freshWorld();
  advance(W, 0.2);
  const cu = corpOf(W);
  techs(C, 3);
  W.contracts[cu.id] = { co: C.id, fee: 2000, sat: 70, since: W.t };
  job(W, C, cu);
  const cash = C.cash;
  stepOnsite(W, 0.5);
  assert.equal(W.onsite[0].who.length, 3);
  const me = view(W, C.id).me;
  assert.equal(me.onsite.length, 1);
  assert.ok(me.staff.some((e) => e.onsite?.c === cu.id));
  for (let i = 0; i < 40 && W.onsite.length; i++) stepOnsite(W, 0.5);
  assert.equal(W.onsite.length, 0, 'Einsatz sollte erledigt sein');
  assert.ok(C.cash > cash, 'Einsatz wird bezahlt');
  assert.ok(W.contracts[cu.id].sat > 70);
  assert.ok(C.staff.filter((e) => e.role === 'tech').every((e) => !(e.busyUntil > W.t)), 'alle wieder frei');
  assert.deepEqual(finiteNumbers(C), []);
});

test('ohne Techniker verpasst man die Frist und der Konzern wird sauer', () => {
  const { W, C } = freshWorld();
  advance(W, 0.2);
  const cu = corpOf(W);
  W.contracts[cu.id] = { co: C.id, fee: 2000, sat: 80, since: W.t };
  C.staff.forEach((e) => { e.role = 'admin'; });
  job(W, C, cu, { due: W.t - 0.1 });
  stepOnsite(W, 0.5);
  assert.equal(W.onsite[0].late, 1);
  assert.equal(W.contracts[cu.id].sat, 80 - ONSITE.miss);
});

test('bestehende Konzernverträge werden einmal angehoben', () => {
  const { W, C } = freshWorld();
  advance(W, 0.2);
  const cu = corpOf(W);
  W.contracts[cu.id] = { co: C.id, fee: 1000, sat: 80, since: W.t };
  delete W.corp2;
  advance(W, 0.2);
  assert.equal(W.contracts[cu.id].fee, Math.round((1000 * CORP_FEE / CORP_FEE_OLD) / 5) * 5);
  advance(W, 0.2);
  assert.equal(W.contracts[cu.id].fee, Math.round((1000 * CORP_FEE / CORP_FEE_OLD) / 5) * 5, 'nur einmal');
});
