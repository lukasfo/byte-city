// Firmenstufe 6 (IT-Konzern): Aufstieg, Rechenzentrum, Campus-Extras, Rathaus und Wahrzeichen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, view, addCompany, lockReason, GameError } from '../src/game/world.js';
import { RZ, EXTRAS, LEVELS, CITYHALL } from '../src/game/data.js';
import { creditLimit } from '../src/game/world/boss.js';
import { hackFine } from '../src/game/world/hack.js';
import { autoBidCap, dailyCost, value, special } from '../src/game/world/core.js';
import { msBlock, newTender, resolveTender } from '../src/game/world/market.js';
import { checkLevel, finishProject } from '../src/game/world/staff.js';
import { freshWorld, finiteNumbers } from './helpers.js';

const hall = (W) => W.customers.find((c) => c.kind === 'cityhall');
const team = (C, W, n, role = 'admin') => { for (let i = 0; i < n; i++) C.staff.push({ id: 900000 + C.id * 100 + i, name: `Kraft ${i}`, role, skill: 6, sal: 300, mot: 90, xp: 0, pid: 0 }); };

test('das Rathaus steht nach dem ersten Takt auf der Karte', () => {
  const { W } = freshWorld();
  advance(W, 0.2);
  const H = hall(W);
  assert.ok(H, 'Rathaus fehlt');
  assert.ok(special(H));
  assert.equal(view(W, null).customers.find((c) => c.id === H.id).cityhall.icon, CITYHALL.icon);
});

test('Stufe 60 braucht Ruf, Firmenwert, ISO 27001 und einen Konzern, Computer-Firmen bleiben auf 50', () => {
  const { W, C } = freshWorld();
  advance(W, 0.2);
  C.lvl = 59; C.rep = LEVELS[60].rep; C.cash = LEVELS[60].value + 100000;
  checkLevel(C, W);
  assert.equal(C.lvl, 59, 'ohne ISO und Konzern kein Aufstieg');
  C.iso = true; C.staff[0].certs = ['secbase', 'security'];
  const corp = W.customers.find((c) => c.corp != null);
  W.contracts[corp.id] = { co: C.id, fee: 500, sat: 80, since: W.t };
  checkLevel(C, W);
  assert.equal(C.lvl, 60);
  const B = Object.values(W.companies).find((x) => x.bot);
  Object.assign(B, { lvl: 50, rep: LEVELS[60].rep, cash: LEVELS[60].value + 100000, iso: true });
  B.staff[0].certs = ['secbase', 'security'];
  const corp2 = W.customers.filter((c) => c.corp != null)[1];
  W.contracts[corp2.id] = { co: B.id, fee: 500, sat: 80, since: W.t };
  checkLevel(B, W);
  assert.equal(B.lvl, 50);
});

test('Stufe 70 braucht Ruf und Firmenwert, nur für Spielerfirmen', () => {
  const { W, C } = freshWorld();
  advance(W, 0.2);
  C.lvl = 69; C.rep = LEVELS[70].rep - 1; C.cash = LEVELS[70].value + 100000;
  checkLevel(C, W);
  assert.equal(C.lvl, 69, 'zu wenig Ruf');
  C.rep = LEVELS[70].rep; C.cash = 1000;
  checkLevel(C, W);
  assert.equal(C.lvl, 69, 'zu wenig Firmenwert');
  C.cash = LEVELS[70].value + 100000;
  checkLevel(C, W);
  assert.equal(C.lvl, 70);
  assert.ok(view(W, C.id).me);
});

test('Stufen 80 bis 100 brauchen beide Schwellen und vergeben je ein Abzeichen', () => {
  const { W, C } = freshWorld();
  C.lvl = 70;
  C.badges = { lvl7: 0 };
  for (const [lvl, name, rep, target] of [
    [80, 'Technologiekonzern', 25000, 20000000],
    [90, 'Global Player', 50000, 40000000],
    [100, 'Tech-Imperium', 100000, 80000000],
  ]) {
    assert.equal(LEVELS[lvl].name, name);
    C.lvl = lvl - 1;
    C.rep = rep - 1;
    C.cash = target;
    checkLevel(C, W);
    assert.equal(C.lvl, lvl - 1);
    C.rep = rep;
    C.cash += target - value(C, W) - 1;
    checkLevel(C, W);
    assert.equal(C.lvl, lvl - 1);
    assert.equal(C.badges['lvl' + lvl / 10], undefined);
    C.cash++;
    checkLevel(C, W);
    assert.equal(C.lvl, lvl);
    advance(W, 0.7);
    assert.ok(C.badges['lvl' + lvl / 10] > 0);
    assert.equal(C.badges.lvl7, 0);
    assert.ok(Number.isFinite(view(W, C.id).me.autoBidCap));
  }
  checkLevel(C, W);
  assert.equal(C.lvl, 100);
  assert.equal(LEVELS.length, 101);
});

test('Gebotsgrenze, Kreditrahmen und Geldstrafe steigen bis Stufe 100', () => {
  const { W, C } = freshWorld();
  C.lvl = 70;
  const base = creditLimit(C, W);
  for (const [lvl, max] of [[70, 15000], [75, 17500], [80, 20000], [90, 25000], [100, 30000]]) {
    C.lvl = lvl;
    C.pol.maxBudget = 0;
    assert.equal(autoBidCap(C), max);
    C.pol.maxBudget = 8000;
    assert.equal(autoBidCap(C), 8000);
    assert.equal(creditLimit(C, W), base + (lvl - 70) * 500);
    assert.equal(hackFine(C), 6000 + lvl * 300);
  }
});

test('eigenes Rechenzentrum: bauen, Kosten, Hosting freischalten', () => {
  const { W, C } = freshWorld();
  C.lvl = 54; C.cash = RZ.price * 2;
  assert.throws(() => act(W, C.id, { type: 'rzbuild' }), GameError);
  C.lvl = 55;
  const before = dailyCost(C), val = value(C, W);
  act(W, C.id, { type: 'rzbuild' });
  assert.ok(C.rz?.until > W.t);
  assert.throws(() => act(W, C.id, { type: 'rzbuild' }), GameError);
  const cu = W.customers.find((c) => !special(c));
  W.contracts[cu.id] = { co: C.id, fee: 50, sat: 80, since: W.t };
  assert.match(msBlock(C, W, cu, 'rzhost'), /Rechenzentrum/);
  advance(W, RZ.hours / 2); advance(W, RZ.hours / 2 + 1);
  assert.equal(C.rz.until, 0);
  assert.equal(dailyCost(C) - before, RZ.rent);
  assert.ok(value(C, W) > val - RZ.price, 'Rechenzentrum zählt zum Firmenwert');
  C.staff.push({ id: 777, name: 'Ada Admin', role: 'admin', skill: 5, sal: 300, mot: 90, xp: 0, pid: 0 });
  assert.doesNotMatch(msBlock(C, W, cu, 'rzhost'), /Rechenzentrum/);
});

test('Campus-Extras gibt es nur mit passender Stufe und Tech-Campus, Solardach spart Miete', () => {
  const { W, C } = freshWorld();
  C.cash = 1e6; C.lvl = 60; C.stage = 4;
  assert.throws(() => act(W, C.id, { type: 'extra', k: 'solar' }), GameError);
  C.stage = 5;
  assert.throws(() => act(W, C.id, { type: 'extra', k: 'toString' }), GameError);
  C.lvl = 55;
  assert.throws(() => act(W, C.id, { type: 'extra', k: 'solar' }), /ab Stufe 56/);
  C.lvl = 60;
  const before = dailyCost(C);
  act(W, C.id, { type: 'extra', k: 'solar' });
  assert.ok(dailyCost(C) < before);
  assert.throws(() => act(W, C.id, { type: 'extra', k: 'solar' }), GameError);
  for (const k of Object.keys(EXTRAS).filter((x) => x !== 'solar')) act(W, C.id, { type: 'extra', k });
  assert.equal(Object.keys(C.extras).length, Object.keys(EXTRAS).length);
});

test('Rathaus: öffentliche Ausschreibung, der günstigste zugelassene Preis gewinnt', () => {
  const { W, C } = freshWorld();
  advance(W, 0.2);
  const D = addCompany(W, { userId: 2, name: 'Zweite Firma' });
  for (const F of [C, D]) { F.lvl = 50; F.iso9 = true; F.cash = 1e6; team(F, W, 4); }
  C.rep = 5000; // besserer Ruf, aber teurer
  const H = hall(W);
  W.tenders = W.tenders.filter((T) => T.c !== H.id);
  const T = newTender(W, H, 'ratsnetz');
  assert.ok(T.pub);
  assert.equal(T.direct, undefined);
  T.bids[C.id] = { pct: 100 }; T.bids[D.id] = { pct: 85 };
  resolveTender(W, T);
  assert.ok(D.projects.some((P) => P.c === H.id), 'die günstigere Firma gewinnt');
  assert.ok(!C.projects.some((P) => P.c === H.id));
  // Ohne ISO 9001 kein Zugang
  D.iso9 = false;
  assert.match(lockReason(D, W, { c: H.id, s: 'ratsnetz' }), /ISO 9001/);
});

test('Wahrzeichen: erst ab Stufe 62, nach der Abgabe steht es für immer auf der Karte', () => {
  const { W, C } = freshWorld();
  advance(W, 0.2);
  const H = hall(W);
  C.lvl = 60; C.iso9 = true; team(C, W, 7);
  assert.match(lockReason(C, W, { c: H.id, s: 'inselwlan' }), /Stufe 62/);
  // Ein IT-Konzern auf Stufe 60 bringt das Rathaus noch nicht dazu, Wahrzeichen auszuschreiben
  W.tenders = W.tenders.filter((T) => T.c !== H.id); W.nextLandmark = 0;
  advance(W, 0.2);
  assert.ok(!W.tenders.some((x) => x.c === H.id && ['inselwlan', 'glasfaserring', 'leitstelle'].includes(x.s)));
  C.lvl = 70;
  assert.equal(lockReason(C, W, { c: H.id, s: 'inselwlan' }), '');
  // Das Rathaus schreibt ein Wahrzeichen aus, sobald es einen Digitalkonzern gibt
  W.tenders = W.tenders.filter((T) => T.c !== H.id); W.nextLandmark = 0;
  advance(W, 0.2);
  const T = W.tenders.find((x) => x.c === H.id && ['inselwlan', 'glasfaserring', 'leitstelle'].includes(x.s));
  assert.ok(T, 'Wahrzeichen-Ausschreibung fehlt');
  T.bids[C.id] = { pct: 95 };
  resolveTender(W, T);
  const P = C.projects.find((x) => x.s === T.s);
  assert.ok(P);
  finishProject(C, W, P);
  assert.equal(W.landmarks.length, 1);
  assert.equal(W.landmarks[0].co, C.id);
  assert.ok(view(W, C.id).landmarks.some((L) => L.k === T.s && L.x != null));
  // Dasselbe Wahrzeichen gibt es kein zweites Mal
  W.tenders = W.tenders.filter((x) => x.c !== H.id); W.nextLandmark = 0;
  advance(W, 0.2);
  assert.ok(!W.tenders.some((x) => x.s === T.s));
});

test('Software-Zentrale: zwei eigene Produkte ab Stufe 60', () => {
  const { W, C } = freshWorld({ bots: 1 });
  C.lvl = 50; C.cash = 2000000; C.rep = 500; C.soft = { lvl: 2, x: 1, y: 1, d: 'technologiepark' };
  for (let i = 0; i < 6; i++) {
    const a = { id: 999200 + i, name: `Dev ${i}`, role: 'dev', skill: 5, claimed: 5, sal: 400, mot: 85, xp: 0, pid: 0, until: W.t + 50 };
    W.apps.push(a); act(W, C.id, { type: 'hire', appId: a.id });
  }
  act(W, C.id, { type: 'prodStart', k: 'termin', name: 'Eins' });
  assert.throws(() => act(W, C.id, { type: 'prodStart', k: 'schule' }), /zweites geht erst/);
  assert.throws(() => act(W, C.id, { type: 'softBuild' }), /stufe 60/i);
  C.lvl = 60;
  act(W, C.id, { type: 'softBuild' });
  advance(W, 49);
  assert.equal(C.soft.lvl, 3);
  assert.throws(() => act(W, C.id, { type: 'prodStart', k: 'termin', name: 'Zwei' }), /andere Zielgruppe/);
  act(W, C.id, { type: 'prodStart', k: 'schule', name: 'Zwei' });
  assert.equal(C.prod2.name, 'Zwei');
  assert.throws(() => act(W, C.id, { type: 'prodStart', k: 'kanzlei' }), /zwei eigene/);
  // Entwickler gezielt ans zweite Produkt
  const dev = C.staff.find((e) => e.role === 'dev');
  act(W, C.id, { type: 'prodAssign', employeeId: dev.id, on: true, slot: 2 });
  assert.equal(dev.pid, -2);
  act(W, C.id, { type: 'prodTempo', tempo: 'fast', slot: 2 });
  assert.equal(C.prod2.tempo, 'fast');
  assert.equal(C.prod.tempo, 'normal');
  for (let i = 0; i < 150 && !(C.prod.launched && C.prod2.launched); i++) advance(W, 1);
  assert.ok(C.prod.launched && C.prod2.launched, 'beide Produkte veröffentlicht');
  for (let i = 0; i < 120; i++) advance(W, 1);
  const subs = Object.values(W.subs).filter((x) => x.co === C.id);
  assert.ok(subs.some((x) => x.s === 2), 'das zweite Produkt hat Nutzer');
  assert.ok(subs.some((x) => !x.s), 'das erste auch');
  const v = view(W, C.id).me.soft;
  assert.equal(v.prod.slot, 1); assert.equal(v.prod2.slot, 2);
  assert.equal(v.prod2.users, subs.filter((x) => x.s === 2).length);
  assert.deepEqual(finiteNumbers(C), []);
  // Erstes Produkt einstellen: das zweite rückt nach, mit Nutzern und Entwicklern
  const n2 = subs.filter((x) => x.s === 2).length;
  act(W, C.id, { type: 'prodDrop', name: 'Eins' });
  assert.equal(C.prod.name, 'Zwei');
  assert.equal(C.prod2, null);
  assert.equal(Object.values(W.subs).filter((x) => x.co === C.id).length, n2);
  assert.ok(Object.values(W.subs).every((x) => x.s !== 2));
  assert.ok(C.staff.every((e) => e.pid !== -2));
  advance(W, 5);
  assert.throws(() => act(W, C.id, { type: 'prodTempo', tempo: 'normal', slot: 2 }), /kein zweites/);
});
