// Zeitarbeit: Leihkräfte für ein paar Spieltage
import test from 'node:test';
import assert from 'node:assert/strict';
import { act, view, GameError } from '../src/game/world.js';
import { TEMP, SERVICES } from '../src/game/data.js';
import { tempOffers, tempRate, stepTemp } from '../src/game/world/temp.js';
import { poachMot, lockReason } from '../src/game/world/core.js';
import { freshWorld } from './helpers.js';

function setup(lvl = 20) {
  const { W, C } = freshWorld();
  C.lvl = lvl; C.cash = 1e5;
  return { W, C };
}
const rent = (W, C, days = 2) => { const o = tempOffers(C, W)[0]; act(W, C.id, { type: 'rent', offerId: o.id, days }); return C.staff.find((e) => e.id === o.id); };

test('Erst ab Stufe 15, Angebote mit bekannter Stufe und Aufschlag', () => {
  const s1 = setup(1);
  assert.equal(tempOffers(s1.C, s1.W).length, 0);
  assert.equal(view(s1.W, s1.C.id).me.temp, null);
  const { W, C } = setup();
  const o = tempOffers(C, W);
  assert.equal(o.length, TEMP.offers);
  for (const x of o) { assert.ok(TEMP.roles.includes(x.role)); assert.equal(x.rate, tempRate(x.skill)); }
  assert.equal(view(W, C.id).me.temp.offers.length, TEMP.offers);
});

test('Ausleihen: Vermittlung bezahlt, Stufe bekannt, nach Ablauf zurück', () => {
  const { W, C } = setup();
  const cash = C.cash, o = tempOffers(C, W)[0];
  const e = rent(W, C, 2);
  assert.equal(Math.round(cash - C.cash), o.rate * TEMP.fee);
  assert.equal(e.sal, o.rate); assert.equal(e.trait, null);
  assert.equal(view(W, C.id).me.staff.find((x) => x.id === e.id).skill, e.skill, 'Stufe ist bekannt');
  assert.ok(!tempOffers(C, W).some((x) => x.id === e.id), 'Angebot ist weg');
  W.t = e.temp.until; stepTemp(C, W);
  assert.ok(!C.staff.includes(e));
  assert.ok(!W.apps.some((a) => a.name === e.name), 'nicht auf dem Arbeitsmarkt');
});

test('Grenzen: Anzahl je Stufe, Dauer, keine Schulung, kein Abwerben, zählt nicht für Mindestanforderungen', () => {
  const { W, C } = setup();
  const e = rent(W, C);
  assert.throws(() => rent(W, C), /gleichzeitig/);
  assert.throws(() => act(W, C.id, { type: 'rent', offerId: tempOffers(C, W)[0].id, days: 9 }), GameError);
  assert.throws(() => act(W, C.id, { type: 'train', employeeId: e.id }), /Leihkraft/);
  assert.throws(() => act(W, C.id, { type: 'plan', employeeId: e.id }), /Leihkraft/);
  assert.ok(e.mot >= poachMot(e, C), 'nicht abwerbbar');
  const s = Object.keys(SERVICES).find((k) => SERVICES[k].roles.includes(e.role)), T = { s, c: W.customers[0].id, big: { n: 3 } };
  C.lvl = 30;
  const before = lockReason(C, W, T);
  const own = C.staff.filter((x) => !x.temp && SERVICES[s].roles.includes(x.role)).length;
  assert.ok(before.includes(`(du hast ${own})`), 'die Leihkraft wird nicht mitgezählt');
  C.staff = C.staff.filter((x) => x !== e);
  assert.equal(lockReason(C, W, T), before, 'Leihkraft ändert an der Mindestzahl nichts');
});

test('Vorzeitig zurückgeben ohne Abfindung', () => {
  const { W, C } = setup(40);
  const e = rent(W, C, 5);
  const cash = C.cash;
  act(W, C.id, { type: 'fire', employeeId: e.id });
  assert.ok(!C.staff.includes(e));
  assert.equal(C.cash, cash, 'keine Abfindung');
});

test('Mit Softwarebude ist immer ein Entwickler dabei, auch sofort nach dem Bau', () => {
  const { W, C } = setup();
  assert.ok(!tempOffers(C, W).some((o) => o.role === 'dev'), 'ohne Softwarebude kein Entwickler');
  C.soft = { ...(C.soft || {}), lvl: 1 };
  const o = tempOffers(C, W);
  assert.equal(o.filter((x) => x.role === 'dev').length, 1);
  assert.equal(o.length, TEMP.offers + 1);
});

test('Volles Büro: Ausleihen geht trotzdem, und Leihkräfte blockieren keine Plätze', async () => {
  const { seatFree, maxStaff, seated } = await import('../src/game/world/core.js');
  const { W, C } = setup();
  let id = 98000;
  while (seated(C).length < maxStaff(C)) C.staff.push({ id: id++, name: 'X', role: 'tech', skill: 3, sal: 100, mot: 70, pid: 0, certs: [] });
  assert.equal(seatFree(C, 'tech'), false, 'Büro ist voll');
  const e = rent(W, C);
  assert.ok(C.staff.includes(e), 'trotzdem ausgeliehen');
  C.staff.splice(C.staff.findIndex((x) => x.id >= 98000), 1); // ein eigener Platz wird frei, die Leihkraft bleibt
  assert.equal(seatFree(C, 'tech'), true, 'Leihkraft belegt keinen Platz');
});
