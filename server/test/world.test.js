// Grundlegende Spielregeln: Welt anlegen, Zeit laufen lassen, Ansicht bauen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, view, ranking, tvView, value, addCompany, removeCompany, setBots, GameError } from '../src/game/world.js';
import { freshWorld, finiteNumbers } from './helpers.js';

test('neue Welt hat Kunden, Anfragen, Bewerber und drei Computer-Firmen', () => {
  const { W, C } = freshWorld();
  assert.ok(W.customers.length > 20);
  assert.ok(W.tenders.length > 0);
  assert.ok(W.apps.length >= 4);
  assert.equal(Object.values(W.companies).filter((x) => x.bot).length, 3);
  assert.equal(C.cash, 8000);
  assert.equal(C.staff.length, 1);
  assert.ok(C.staff[0].founder);
});

test('zehn Spieltage laufen ohne Fehler und ohne NaN', () => {
  const { W, C } = freshWorld();
  for (let d = 0; d < 10; d++) advance(W, 24);
  assert.ok(W.t > 8 + 239);
  for (const F of Object.values(W.companies)) {
    assert.deepEqual(finiteNumbers({ cash: F.cash, rep: F.rep, staff: F.staff.map((e) => ({ mot: e.mot, sal: e.sal, skill: e.skill })) }), [], F.name);
    assert.ok(Number.isFinite(value(F, W)));
  }
  assert.ok(Object.values(W.companies).some((F) => F.bot && F.done > 0), 'Computer-Firmen schließen Projekte ab');
  view(W, C.id);
});

test('Ansicht, Rangliste und Infoscreen lassen sich bauen', () => {
  const { W, C } = freshWorld();
  advance(W, 30);
  const v = view(W, C.id, { 1: 'Tester' });
  assert.equal(v.me.id, C.id);
  assert.ok(Array.isArray(v.customers) && v.customers.length);
  const r = ranking(W, {});
  assert.equal(r.length, Object.keys(W.companies).length);
  const tv = tvView(W, {});
  assert.ok(tv && typeof tv === 'object');
  assert.doesNotThrow(() => JSON.stringify(v));
});

test('Infoscreen verrät keine verdeckten Werte', () => {
  const { W } = freshWorld();
  advance(W, 48);
  const s = JSON.stringify(tvView(W, {}));
  for (const k of ['"cash"', '"skill"', '"trait"', '"sat"', '"bids"']) assert.ok(!s.includes(k), `${k} im Infoscreen`);
});

test('Firmen anlegen und entfernen, Bots anpassen', () => {
  const { W, C } = freshWorld();
  const D = addCompany(W, { userId: 2, name: 'Zweite' });
  assert.notEqual(D.color, C.color);
  removeCompany(W, D.id);
  assert.equal(W.companies[D.id], undefined);
  setBots(W, 1);
  assert.equal(Object.values(W.companies).filter((x) => x.bot).length, 1);
});

test('volle Stadt meldet sich verständlich', () => {
  const { W } = freshWorld();
  assert.throws(() => { for (let i = 0; i < 100; i++) addCompany(W, { userId: 10 + i, name: `F${i}` }); }, (e) => e instanceof GameError && /voll/.test(e.message));
});
