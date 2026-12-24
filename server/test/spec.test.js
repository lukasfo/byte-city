// Spezialisierung (leichte Variante): Wahl ab Stufe 30, Wechsel mit Kosten und Sperrfrist,
// kleiner Vorteil und etwas mehr Tempo im Schwerpunkt, keine Nachteile anderswo
import test from 'node:test';
import assert from 'node:assert/strict';
import { act } from '../src/game/world.js';
import { SPEC, SPECS, AREA_OF } from '../src/game/data.js';
import { specBid, specWork, botSpec } from '../src/game/world/spec.js';
import { freshWorld } from './helpers.js';

test('Alle Bereiche der Spezialisierungen gibt es, Texte sind da', () => {
  const areas = new Set(Object.values(AREA_OF));
  for (const [k, S] of Object.entries(SPECS)) {
    for (const a of S.strong) assert.ok(areas.has(a), `${k}: Bereich ${a} unbekannt`);
    assert.ok(S.plus && S.text && S.name && S.icon, `${k}: Texte fehlen`);
  }
});

test('Wahl erst ab Stufe 30, erste Wahl kostenlos', () => {
  const { W, C } = freshWorld();
  assert.throws(() => act(W, C.id, { type: 'spec', spec: 'security' }), /ab Stufe 30/);
  C.lvl = 30; const cash = C.cash;
  act(W, C.id, { type: 'spec', spec: 'security' });
  assert.equal(C.spec, 'security'); assert.equal(C.cash, cash);
  assert.throws(() => act(W, C.id, { type: 'spec', spec: 'security' }), /schon/);
  assert.throws(() => act(W, C.id, { type: 'spec', spec: 'quatsch' }), /Unbekannt/);
});

test('Wechsel: Sperrfrist und Kosten', () => {
  const { W, C } = freshWorld();
  C.lvl = 30; C.cash = 100000;
  act(W, C.id, { type: 'spec', spec: 'msp' });
  assert.throws(() => act(W, C.id, { type: 'spec', spec: 'software' }), /Spieltagen/);
  W.t += SPEC.switchCool;
  C.cash = SPEC.switchPrice - 1;
  assert.throws(() => act(W, C.id, { type: 'spec', spec: 'software' }), /kostet/);
  C.cash = 100000;
  act(W, C.id, { type: 'spec', spec: 'software' });
  assert.equal(C.spec, 'software'); assert.equal(C.cash, 100000 - SPEC.switchPrice);
});

test('Wirkung: kleiner Vorteil nur im Schwerpunkt, nirgends ein Nachteil', () => {
  const { C } = freshWorld();
  assert.equal(specBid(C, 'security'), 0);
  C.spec = 'security';
  assert.equal(specBid(C, 'security'), SPEC.bid);
  assert.ok(SPEC.bid <= 0.03, 'bewusst klein');
  assert.ok(specWork(C, 'mfa') > 1); assert.equal(specWork(C, 'drucker'), 1);
  for (const k of Object.keys(SPECS)) {
    C.spec = k;
    for (const s of Object.keys(AREA_OF)) assert.ok(specBid(C, s) >= 0 && specWork(C, s) >= 1, `${k}/${s}: kein Nachteil`);
  }
});

test('Computer-Firmen spezialisieren sich ab Stufe 30 selbst und bleiben dabei', () => {
  const { W } = freshWorld();
  const bots = Object.values(W.companies).filter((x) => x.bot);
  for (const B of bots) { B.lvl = 20; botSpec(B); assert.equal(B.spec, undefined); B.lvl = 30; botSpec(B); assert.ok(SPECS[B.spec]); }
  const first = bots[0].spec; botSpec(bots[0]); assert.equal(bots[0].spec, first);
});
