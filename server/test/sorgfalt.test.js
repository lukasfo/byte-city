// Sorgfaltstraining für Katastrophen-Mitarbeiter
import test from 'node:test';
import assert from 'node:assert/strict';
import { act, view, GameError } from '../src/game/world.js';
import { CAREFUL, careFactor } from '../src/game/data.js';
import { stepCompany } from '../src/game/world/company.js';
import { freshWorld } from './helpers.js';

function setup(known = true) {
  const { W, C } = freshWorld();
  C.cash = 1e5;
  const e = { id: 9901, name: 'Kai', role: 'tech', skill: 4, sal: 120, mot: 70, trait: 'katastrophe', traitKnown: known, pid: 0, certs: [] };
  C.staff.push(e);
  return { W, C, e };
}
const finish = (W, C, e) => { e.trainUntil = W.t; W.t += 1; stepCompany(C, W, 1); };

test('Nur für bekannte Katastrophen', () => {
  const { W, C, e } = setup(false);
  assert.throws(() => act(W, C.id, { type: 'careful', employeeId: e.id }), GameError);
  assert.equal(view(W, C.id).me.staff.find((x) => x.id === e.id).care, null, 'kein Knopf, solange es keiner weiß');
  const o = setup();
  o.e.trait = 'macher';
  assert.throws(() => act(o.W, o.C.id, { type: 'careful', employeeId: o.e.id }), /braucht kein/);
});

test('Zwei Trainings senken das Risiko in Stufen, ein drittes geht nicht', () => {
  const { W, C, e } = setup();
  assert.equal(careFactor(e), 1);
  const cash = C.cash;
  act(W, C.id, { type: 'careful', employeeId: e.id });
  assert.equal(Math.round(cash - C.cash), CAREFUL.cost[0]);
  assert.ok(e.trainUntil > W.t && e.trainCare);
  assert.equal(view(W, C.id).me.staff.find((x) => x.id === e.id).trainCare, true);
  finish(W, C, e);
  assert.equal(e.care, 1); assert.equal(e.skill, 4, 'keine Stufe dazu');
  assert.equal(careFactor(e), CAREFUL.factor[1]);
  assert.match(view(W, C.id).me.staff.find((x) => x.id === e.id).trait.text, /deutlich seltener/);
  act(W, C.id, { type: 'careful', employeeId: e.id });
  finish(W, C, e);
  assert.equal(careFactor(e), CAREFUL.factor[2]);
  assert.ok(careFactor(e) > 0, 'nie ganz weg');
  assert.equal(view(W, C.id).me.staff.find((x) => x.id === e.id).care.cost, null);
  assert.throws(() => act(W, C.id, { type: 'careful', employeeId: e.id }), /schon zwei/);
});

test('Wirkt nur bei Katastrophen', () => {
  assert.equal(careFactor({ trait: 'macher', care: 2 }), 1);
});

test('Code-Review-Training: nur für bekannte Frickler, einmal, weniger Fehler und etwas langsamer', async () => {
  const { workPace } = await import('../src/game/world/company.js');
  const { W, C, e } = setup();
  e.trait = 'frickler'; e.role = 'dev';
  assert.throws(() => act(W, C.id, { type: 'careful', employeeId: e.id }), /braucht kein/);
  const before = workPace(e, W);
  assert.ok(view(W, C.id).me.staff.find((x) => x.id === e.id).review);
  act(W, C.id, { type: 'review', employeeId: e.id });
  assert.ok(e.trainReview);
  finish(W, C, e);
  assert.equal(e.review, true); assert.equal(e.skill, 4);
  assert.ok(workPace(e, W) < before, 'etwas langsamer');
  assert.ok(workPace(e, W) > before / 1.3, 'aber schneller als ohne Frickler');
  assert.equal(view(W, C.id).me.staff.find((x) => x.id === e.id).review, null);
  assert.throws(() => act(W, C.id, { type: 'review', employeeId: e.id }), /schon/);
  const o = setup(false); o.e.trait = 'frickler';
  assert.throws(() => act(o.W, o.C.id, { type: 'review', employeeId: o.e.id }), /braucht kein/);
});

test('Trainings lassen sich vormerken und starten, sobald die Person frei ist', () => {
  const { W, C, e } = setup();
  e.busyUntil = W.t + 5; // gerade unterwegs
  assert.throws(() => act(W, C.id, { type: 'careful', employeeId: e.id }), /vormerken/);
  const cash = C.cash;
  act(W, C.id, { type: 'plan', employeeId: e.id, kind: 'careful' });
  assert.equal(Math.round(cash - C.cash), CAREFUL.cost[0], 'beim Vormerken bezahlt');
  assert.equal(view(W, C.id).me.staff.find((x) => x.id === e.id).plan.kind, 'careful');
  W.t = e.busyUntil + 1; stepCompany(C, W, 1);
  assert.equal(e.plan, undefined);
  assert.ok(e.trainCare && e.trainUntil > W.t, 'läuft jetzt');
  finish(W, C, e);
  assert.equal(e.care, 1);
});

test('Vormerkung für Frickler, Abbrechen gibt das Geld zurück', () => {
  const { W, C, e } = setup();
  e.trait = 'frickler'; e.role = 'dev'; e.busyUntil = W.t + 5;
  const cash = C.cash;
  act(W, C.id, { type: 'plan', employeeId: e.id, kind: 'review' });
  act(W, C.id, { type: 'unplan', employeeId: e.id });
  assert.equal(C.cash, cash);
  assert.throws(() => act(W, C.id, { type: 'plan', employeeId: e.id, kind: 'careful' }), /braucht kein/);
});

test('Zeitmanagement-Training: nur für bekannte Gemütliche, einmal, spürbar schneller', async () => {
  const { workPace } = await import('../src/game/world/company.js');
  const { W, C, e } = setup();
  e.trait = 'gemuetlich';
  const before = workPace(e, W);
  assert.ok(view(W, C.id).me.staff.find((x) => x.id === e.id).pace);
  act(W, C.id, { type: 'tempo', employeeId: e.id });
  assert.ok(e.trainTempo);
  finish(W, C, e);
  assert.equal(e.paced, true); assert.equal(e.skill, 4);
  assert.ok(workPace(e, W) > before, 'schneller');
  assert.ok(workPace(e, W) < before / 0.7, 'aber nicht ganz normal');
  assert.match(view(W, C.id).me.staff.find((x) => x.id === e.id).trait.text, /Zeitmanagement/);
  assert.throws(() => act(W, C.id, { type: 'tempo', employeeId: e.id }), /schon/);
  const o = setup(); o.e.trait = 'gemuetlich'; o.e.busyUntil = o.W.t + 5;
  act(o.W, o.C.id, { type: 'plan', employeeId: o.e.id, kind: 'tempo' });
  assert.equal(o.e.plan.kind, 'tempo');
});

test('Abgeschlossene Trainings erscheinen als Plaketten', () => {
  const { W, C, e } = setup();
  assert.deepEqual(view(W, C.id).me.staff.find((x) => x.id === e.id).drills, []);
  e.care = 2; e.review = true; e.paced = true; e.bond = true;
  assert.deepEqual(view(W, C.id).me.staff.find((x) => x.id === e.id).drills, ['care2', 'review', 'pace', 'bond']);
});
