// Automatik für Kundenprojekte und für die eigene Software sind getrennt einstellbar
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, view } from '../src/game/world.js';
import { planStaff } from '../src/game/world/staff.js';
import { SOFT_HOLD } from '../src/game/world/core.js';
import { freshWorld } from './helpers.js';

// Firma mit Produkt in Arbeit und einem Entwickler, auf Wunsch mit einem Kundenprojekt für ihn
function setup(pol) {
  const { W, C } = freshWorld({ bots: 0 });
  advance(W, 0.1);
  C.lvl = 40; C.cash = 1e6; C.soft = { lvl: 2 }; C.pol = { ...C.pol, autoHire: false, ...pol };
  C.prod = { k: 'kanzlei', name: 'Test', ver: [1, 0], feat: 1, feats: [], wishes: {}, revs: [], bugs: 5, tempo: 'normal', pct: 100, reps: [], since: 0, launched: W.t - 100, lastRel: W.t, job: { kind: 'minor', work: 1e5, done: 0, qs: 0, qh: 0 } };
  const e = { ...structuredClone(C.staff[0]), id: 9001, name: 'Dev', role: 'dev', skill: 5, mot: 90, pid: 0, auto: false, trait: null, sickUntil: 0, trainUntil: 0, busyUntil: 0 };
  C.staff = [e]; C.projects = []; W.tickets = [];
  const job = () => { const P = { id: 77, c: W.customers[0].id, s: 'web', price: 3000, work: 1e4, done: 0, due: W.t + 200, start: W.t }; C.projects.push(P); return P; };
  const run = (h) => { for (let i = 0; i < h; i++) { e.sickUntil = 0; e.mot = 90; W.tickets = []; advance(W, 1); } };
  return { W, C, e, job, run, set: (policy) => act(W, C.id, { type: 'policy', policy }), pull: () => act(W, C.id, { type: 'prodAssign', employeeId: e.id, on: false }) };
}

test('Nur Software aus: niemand kommt automatisch ans Produkt, Projekte werden weiter besetzt', () => {
  const { e, job, run } = setup({ autoAssign: true, autoSoft: false });
  run(3); assert.equal(e.pid, 0);
  const P = job(); run(2); assert.equal(e.pid, P.id);
});

test('Nur Software an: Entwickler kommen ans Produkt, Projekte bleiben Handarbeit', () => {
  const { e, job, run } = setup({ autoAssign: false, autoSoft: true });
  run(2); assert.equal(e.pid, -1);
  job(); run(3); assert.equal(e.pid, -1, 'kein automatischer Wechsel zum Kunden');
});

test('Beide an: Kundenprojekte gehen vor, danach zurück an die Software', () => {
  const { C, e, job, run } = setup({ autoAssign: true, autoSoft: true });
  run(2); assert.equal(e.pid, -1);
  const P = job(); run(2); assert.equal(e.pid, P.id);
  C.projects = []; e.pid = 0; run(2); assert.equal(e.pid, -1);
});

test('Software ausschalten: wer dort arbeitet, bleibt, auch wenn ein Projekt kommt', () => {
  const { W, C, e, job, run, set } = setup({ autoAssign: true, autoSoft: true });
  run(2); assert.equal(e.pid, -1);
  set({ autoSoft: false }); job(); planStaff(C, W, true); run(3);
  assert.equal(e.pid, -1);
});

test('Von Hand abgezogen: die Automatik wartet einen Spieltag, Projekte dürfen ihn haben', () => {
  const { W, C, e, job, run, pull } = setup({ autoAssign: true, autoSoft: true });
  run(2); pull(); run(3);
  assert.equal(e.pid, 0, 'nicht sofort zurückgeholt');
  assert.ok(view(W, C.id).me.staff[0].softHold > W.t);
  const P = job(); run(1); assert.equal(e.pid, P.id);
  C.projects = []; e.pid = 0; run(3); assert.equal(e.pid, 0);
  run(SOFT_HOLD); assert.equal(e.pid, -1, 'danach wieder dabei'); assert.equal(view(W, C.id).me.staff[0].softHold, null);
  pull(); act(W, C.id, { type: 'prodAssign', employeeId: e.id, on: true }); assert.equal(e.softHold, undefined, 'selbst wieder eingeteilt');
});

test('Alte Firmen: bisheriger Schalter gilt für beides, bis man etwas ändert', () => {
  for (const on of [true, false]) {
    const { W, C, set } = setup({ autoAssign: on }); delete C.pol.autoSoft;
    assert.equal(view(W, C.id).me.pol.autoSoft, on);
    set({ autoAssign: !on }); assert.equal(view(W, C.id).me.pol.autoSoft, on, 'Software bleibt, wie sie war'); assert.equal(C.pol.autoAssign, !on);
  }
});
