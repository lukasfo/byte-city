// Hackerangriffe auf andere Firmen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, view, catalog } from '../src/game/world.js';
import { HACK } from '../src/game/data.js';
import { hackBlock, hackGuard, stepHackCases } from '../src/game/world/hack.js';
import { freshWorld, finiteNumbers } from './helpers.js';

// Spielerfirma auf Stufe 2 mit einer Security-Person, das Ziel ist ein Bot ohne Schutz
function setup() {
  const { W, C } = freshWorld();
  const B = Object.values(W.companies).find((x) => x.bot);
  W.t += 100; C.lvl = 2; C.cash = 50000; B.cash = 40000;
  C.staff.push({ id: 9001, name: 'Mallory', role: 'sec', skill: 8, mot: 80, sal: 200, certs: ['security'] });
  B.staff = B.staff.filter((e) => e.role !== 'sec' && e.role !== 'admin');
  B.staff.forEach((e) => { e.certs = []; });
  delete B.iso;
  return { W, C, B };
}

test('Angriff braucht Stufe, Security im Team und hält Schutzregeln ein', () => {
  const { W, C, B } = setup();
  assert.equal(hackBlock(C, W, B), '');
  assert.match(hackBlock(C, W, C), /eigene Firma/);
  C.lvl = 1; assert.match(hackBlock(C, W, B), /Stufe/); C.lvl = 2;
  const sec = C.staff.pop(); assert.match(hackBlock(C, W, B), /Security/); C.staff.push(sec);
  sec.sickUntil = W.t + 5; assert.match(hackBlock(C, W, B), /nicht im Büro/); delete sec.sickUntil;
  const created = B.created; B.created = W.t - 1; assert.match(hackBlock(C, W, B), /geschützt/); B.created = created;
  assert.throws(() => act(W, C.id, { type: 'hack', firmId: B.id, hack: 'nuke' }), /Unbekannter Angriff/);
  assert.throws(() => act(W, C.id, { type: 'hack', firmId: B.id, hack: '__proto__' }), /Unbekannter Angriff/);
  C.cash = 100; assert.throws(() => act(W, C.id, { type: 'hack', firmId: B.id, hack: 'phish' }), /kostet/);
});

test('nach einem Angriff greifen Abklingzeit und Alarmbereitschaft', () => {
  const { W, C, B } = setup();
  act(W, C.id, { type: 'hack', firmId: B.id, hack: 'deface' });
  assert.match(hackBlock(C, W, B), /gerade erst/);
  C.hackAt -= HACK.cool;
  assert.match(hackBlock(C, W, B), /Alarmbereitschaft/);
  W.hackShield[B.id] = 0;
  assert.equal(hackBlock(C, W, B), '');
  assert.ok(W.adminLog.some((l) => l.k === 'hack' && l.f.includes(C.id) && l.f.includes(B.id)));
});

test('offline-Spieler werden bis zum nächsten Besuch nur einmal getroffen', () => {
  const { W, C } = setup();
  const D = Object.values(W.companies).find((x) => x.bot);
  D.bot = false; D.seen = { t: W.t - 10 }; D.hackHits = [W.t - 1];
  assert.match(hackBlock(C, W, D), /nichts zu holen/);
  D.lastAct = W.t;
  assert.equal(hackBlock(C, W, D), '');
});

test('Phishing bringt Geld, die Beute ist gedeckelt, und die Polizei holt sie zurück', () => {
  let won = 0, busted = 0;
  for (let i = 0; i < 60; i++) {
    const { W, C, B } = setup();
    const before = C.cash, bBefore = B.cash;
    act(W, C.id, { type: 'hack', firmId: B.id, hack: 'phish' });
    const loot = C.cash - before + 1500;
    assert.ok(loot <= 1500 + 1000 * B.lvl);
    assert.equal(bBefore - B.cash, loot);
    if (loot > 0) won++;
    if (W.hackCases?.length) {
      busted++;
      W.t = W.hackCases[0].at; const rep = C.rep = 50;
      stepHackCases(W);
      assert.equal(C.cash, before - 1500 - (HACK.fine + HACK.fineLvl * C.lvl));
      assert.equal(B.cash, bBefore);
      assert.equal(C.rep, rep - HACK.rep);
      assert.ok(C.chron.some((c) => c.icon === '🚓'));
      assert.ok(W.log.some((l) => l.text.includes('🚓')));
    }
    assert.deepEqual(finiteNumbers(C), []);
  }
  assert.ok(won > 20, `zu selten erfolgreich: ${won}`);
  assert.ok(busted > 0, 'nie aufgeflogen');
});

test('Schutz: Security, Firewall-Wissen und ISO 27001 machen eine Firma sicherer', () => {
  const { W, B } = setup();
  const g0 = hackGuard(B, W);
  B.staff.push({ id: 9002, name: 'Blue', role: 'sec', skill: 6, mot: 80, sal: 200, certs: ['secbase', 'security', 'fw1', 'fw2'] });
  const g1 = hackGuard(B, W);
  B.iso = true;
  assert.ok(hackGuard(B, W) > g1 && g1 > g0);
});

test('Ansicht und Katalog zeigen Angriffe, Spielverlauf bleibt stabil', () => {
  const { W, C, B } = setup();
  assert.ok(catalog.HACKS.phish);
  const v = view(W, C.id);
  const f = v.firms.find((x) => x.id === B.id);
  assert.equal(f.hack.block, '');
  assert.equal(typeof f.hack.guard, 'string');
  assert.equal(v.firms.find((x) => x.mine).hack, null);
  assert.ok(v.me.hack.fine > 0);
  act(W, C.id, { type: 'hack', firmId: B.id, hack: 'ddos' });
  advance(W, 48);
  assert.ok(!W.hackCases?.length);
  assert.deepEqual(finiteNumbers(W.companies), []);
});
