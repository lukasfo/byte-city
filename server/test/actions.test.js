// Spieleraktionen: Eingaben vom Browser dürfen nie den Spielstand kaputt machen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, lockReason, GameError } from '../src/game/world.js';
import { freshWorld } from './helpers.js';

const bidable = (W, C) => W.tenders.find((T) => !lockReason(C, W, T));
// Nicht jede ausgewürfelte Welt hat zum Start eine passende Anfrage: so lange würfeln, bis eine dabei ist
const worldWithTender = () => { for (let i = 0; i < 200; i++) { const w = freshWorld(); if (bidable(w.W, w.C)) return w; } return freshWorld(); };

test('unbekannte Aktion und fremde Firma werden abgelehnt', () => {
  const { W, C } = freshWorld();
  assert.throws(() => act(W, 99999, { type: 'bid' }), GameError);
  assert.throws(() => act(W, C.id, { type: 'gibtsnicht' }), GameError);
});

test('Angebot abgeben, Preis wird gerundet und begrenzt', () => {
  const { W, C } = worldWithTender();
  const T = bidable(W, C);
  assert.ok(T, 'mindestens eine bietbare Anfrage zum Start');
  act(W, C.id, { type: 'bid', tenderId: T.id, pct: 12 });
  assert.equal(T.bids[C.id].pct, 60);
  act(W, C.id, { type: 'bid', tenderId: T.id, pct: 87 });
  assert.equal(T.bids[C.id].pct, 85);
  act(W, C.id, { type: 'withdraw', tenderId: T.id });
  assert.equal(T.bids[C.id], undefined);
});

test('Angebot mit ungültigem Preis wird abgelehnt', () => {
  const { W, C } = worldWithTender();
  const T = bidable(W, C);
  assert.throws(() => act(W, C.id, { type: 'bid', tenderId: T.id, pct: 'abc' }), GameError);
  assert.equal(T.bids[C.id], undefined);
});

test('Richtlinien mit Unsinn bleiben gültig', () => {
  const { W, C } = freshWorld();
  act(W, C.id, { type: 'policy', policy: { pct: 'NaN', maxBudget: 'x', maxPayroll: -5, areas: ['constructor', '__proto__'], hireRoles: ['toString', 'tech'] } });
  assert.ok(Number.isFinite(C.pol.pct));
  assert.ok(Number.isFinite(C.pol.maxBudget));
  assert.equal(C.pol.maxPayroll, 0);
  assert.deepEqual(C.pol.areas, []);
  assert.deepEqual(C.pol.hireRoles, ['tech']);
});

test('Einstellen kostet Gehalt, Gründer kann nicht entlassen werden', () => {
  const { W, C } = freshWorld();
  const ap = W.apps.find((a) => a.role !== 'dev');
  act(W, C.id, { type: 'hire', appId: ap.id });
  assert.equal(C.staff.length, 2);
  assert.ok(!W.apps.includes(ap));
  assert.throws(() => act(W, C.id, { type: 'fire', employeeId: C.staff[0].id }), GameError);
  // In der Probezeit ohne Abfindung
  const cash = C.cash;
  act(W, C.id, { type: 'fire', employeeId: C.staff[1].id });
  assert.equal(C.staff.length, 1);
  assert.equal(C.cash, cash);
});

test('Räume kaufen: Geld reicht, Stufe zählt, Unsinn wird abgelehnt', () => {
  const { W, C } = freshWorld();
  assert.throws(() => act(W, C.id, { type: 'room', room: 'constructor' }), GameError);
  assert.throws(() => act(W, C.id, { type: 'room', room: 'lounge' }), GameError);
  assert.throws(() => act(W, C.id, { type: 'room', room: 'kueche' }), GameError);
  C.lvl = 2;
  act(W, C.id, { type: 'room', room: 'kueche' });
  assert.ok(C.rooms.kueche);
  assert.equal(C.cash, 5000);
});

test('Namen werden gesäubert und dürfen nicht doppelt sein', () => {
  const { W, C } = freshWorld();
  act(W, C.id, { type: 'rename', name: '  Neue‮ <b>Firma</b>  ' });
  assert.equal(C.name, 'Neue bFirma/b');
  const bot = Object.values(W.companies).find((x) => x.bot);
  assert.throws(() => act(W, C.id, { type: 'rename', name: bot.name.toUpperCase() }), GameError);
});

test('Wartungspreis: nur eigene Kunden, ungültige Zahl abgelehnt', () => {
  const { W, C } = freshWorld();
  for (let i = 0; i < 40 && !Object.values(W.contracts).some((ct) => ct.co === C.id); i++) {
    for (const T of W.tenders) if (!T.bids[C.id] && !lockReason(C, W, T)) try { act(W, C.id, { type: 'bid', tenderId: T.id, pct: 60 }); } catch {}
    advance(W, 12);
  }
  const mine = Object.entries(W.contracts).find(([, ct]) => ct.co === C.id);
  const other = Object.entries(W.contracts).find(([, ct]) => ct.co !== C.id);
  if (other) assert.throws(() => act(W, C.id, { type: 'setFee', customerId: Number(other[0]), pct: 100 }), GameError);
  if (!mine) return; // sehr selten: in 20 Spieltagen nichts gewonnen
  const [cid, ct] = mine;
  assert.throws(() => act(W, C.id, { type: 'setFee', customerId: Number(cid), pct: 'NaN' }), GameError);
  act(W, C.id, { type: 'setFee', customerId: Number(cid), pct: 120 });
  assert.ok(Number.isFinite(ct.fee) && ct.fee > 0);
  assert.ok(Number.isFinite(C.cash));
});

test('Kredit: nur endliche Beträge', () => {
  const { W, C } = freshWorld();
  assert.throws(() => act(W, C.id, { type: 'loan', amount: 'viel' }), GameError);
  assert.ok(Number.isFinite(C.cash));
});

test('Projektteam: gemeinsam arbeiten, direkt wechseln und einzeln abziehen', () => {
  const { W, C } = freshWorld({ bots: 0 });
  const a = C.staff[0], b = { ...a, id: 9002 };
  C.staff.push(b);
  C.projects.push({ id: 801 }, { id: 802 });
  const put = (e, fromProjectId, projectId) => act(W, C.id, {
    type: projectId === 0 ? 'unassign' : 'assign', employeeId: e.id, fromProjectId, projectId,
  });
  put(a, 0, 801);
  put(b, 0, 801);
  assert.deepEqual([a.pid, b.pid], [801, 801]);
  put(b, 801, 802);
  assert.equal(b.auto, false);
  assert.throws(() => put(b, 801, 0), GameError);
  assert.throws(() => put(b, 0, 801), GameError);
  assert.throws(() => put(b, 802, Infinity), GameError);
  assert.throws(() => put(b, NaN, 0), GameError);
  assert.throws(() => put(b, 802, 999), GameError);
  assert.deepEqual([a.pid, b.pid], [801, 802]);
  put(b, 802, 0);
  assert.deepEqual([a.pid, b.pid], [801, 0]);
});
