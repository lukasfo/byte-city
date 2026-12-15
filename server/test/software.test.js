// Softwaresparte: Bude, Software-Aufträge, Entwicklerhaus und eigenes Produkt
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, view, lockReason, GameError, maxStaff } from '../src/game/world.js';
import { newTender } from '../src/game/world/market.js';
import { freshWorld, finiteNumbers } from './helpers.js';

const soft = (W) => W.customers.find((cu) => cu.kind === 'workshop' && cu.d === 'dorf');

test('Softwarebude ab Stufe 1, Software-Aufträge erst danach', () => {
  const { W, C } = freshWorld();
  const cu = soft(W);
  const T = newTender(W, cu, 'web');
  assert.match(lockReason(C, W, T), /Softwarebude/);
  C.cash = 10000;
  const seats = maxStaff(C);
  act(W, C.id, { type: 'softBuild' });
  assert.equal(C.cash, 5000);
  assert.throws(() => act(W, C.id, { type: 'softBuild' }), GameError);
  advance(W, 5);
  assert.equal(C.soft.lvl, 1);
  assert.equal(maxStaff(C), seats + 2);
  assert.equal(lockReason(C, W, T), '');
  // Entwicklerhaus erst ab Stufe 3
  assert.throws(() => act(W, C.id, { type: 'softBuild' }), /stufe 3/i);
  assert.throws(() => act(W, C.id, { type: 'prodStart', k: 'termin' }), /Entwicklerhaus/);
});

test('Entwickler nur mit Softwarebude einstellbar', () => {
  const { W, C } = freshWorld();
  const a = { id: 999001, name: 'Test Dev', role: 'dev', skill: 4, claimed: 4, sal: 400, mot: 85, xp: 0, pid: 0, until: W.t + 50 };
  W.apps.push(a);
  assert.throws(() => act(W, C.id, { type: 'hire', appId: a.id }), /Softwarebude/);
  C.soft = { lvl: 1 };
  act(W, C.id, { type: 'hire', appId: a.id });
  assert.ok(C.staff.some((e) => e.role === 'dev'));
});

test('Eigenes Produkt: entwickeln, veröffentlichen, Nutzer, Einnahmen', () => {
  const { W, C } = freshWorld({ bots: 1 });
  C.lvl = 3; C.cash = 500000; C.rep = 500; C.soft = { lvl: 1 };
  act(W, C.id, { type: 'softBuild' });
  advance(W, 13);
  assert.equal(C.soft.lvl, 2);
  assert.ok(C.soft.x != null);
  for (let i = 0; i < 3; i++) {
    const a = { id: 999100 + i, name: `Dev ${i}`, role: 'dev', skill: 5, claimed: 5, sal: 400, mot: 85, xp: 0, pid: 0, until: W.t + 50 };
    W.apps.push(a); act(W, C.id, { type: 'hire', appId: a.id });
  }
  assert.throws(() => act(W, C.id, { type: 'prodStart', k: 'constructor' }), GameError);
  act(W, C.id, { type: 'prodStart', k: 'termin', name: '  Termin<Fix>  ' });
  assert.equal(C.prod.name, 'TerminFix');
  act(W, C.id, { type: 'prodTempo', tempo: 'fast' });
  act(W, C.id, { type: 'prodPrice', pct: 'abc' === 1 ? 0 : 999 });
  assert.equal(C.prod.pct, 150);
  act(W, C.id, { type: 'prodPrice', pct: 90 });
  // Richtlinie setzt freie Entwickler ans Produkt
  for (let i = 0; i < 80 && !C.prod.launched; i++) advance(W, 1);
  assert.ok(C.prod.launched, 'Version 1.0 fertig');
  assert.equal(view(W, C.id).me.soft.prod.ver, '1.0');
  const cash = C.cash;
  for (let i = 0; i < 240; i++) advance(W, 1);
  const users = Object.values(W.subs || {}).filter((x) => x.co === C.id).length;
  assert.ok(users > 0, 'nach 10 Spieltagen gibt es Nutzer');
  assert.ok(C.fin.days.some(([, b]) => b.soft > 0) || C.fin.cur.soft > 0, 'Abo-Einnahmen gebucht');
  assert.ok(Number.isFinite(cash));
  assert.deepEqual(finiteNumbers(C), []);
  assert.deepEqual(finiteNumbers(W.subs), []);
  // Neue Version planen
  if (!C.prod.job) act(W, C.id, { type: 'prodVersion', kind: 'minor' });
  assert.throws(() => act(W, C.id, { type: 'prodVersion', kind: 'minor' }), GameError);
  const v = view(W, C.id);
  assert.ok(v.customers.some((c) => c.app?.co === C.id));
  // Eine Computer-Firma zieht nach
  for (let i = 0; i < 200 && !W.botProd; i++) advance(W, 1);
  assert.ok(W.botProd, 'Computer-Firma startet ein Produkt');
});

test('Produkt-Aktionen ohne Produkt oder mit Unsinn', () => {
  const { W, C } = freshWorld();
  for (const type of ['prodVersion', 'prodTempo', 'prodPrice', 'prodAssign']) assert.throws(() => act(W, C.id, { type, kind: 'x', tempo: '__proto__', pct: 100, employeeId: 1 }), GameError);
  C.soft = { lvl: 2 };
  act(W, C.id, { type: 'prodStart', k: 'schule' });
  assert.throws(() => act(W, C.id, { type: 'prodTempo', tempo: 'toString' }), GameError);
  const founder = C.staff[0];
  assert.throws(() => act(W, C.id, { type: 'prodAssign', employeeId: founder.id, on: true }), /Entwickler/);
});
