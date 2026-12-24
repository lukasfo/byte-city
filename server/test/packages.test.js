// Pakete beim Angebot (Basis, Premium, Komplettpaket) und Entscheidungen während laufender Projekte
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newTender, resolveTender, placeBid, pkgKey } from '../src/game/world/market.js';
import { projectEvent, decide } from '../src/game/world/boss.js';
import { finishProject } from '../src/game/world/staff.js';
import { act, view } from '../src/game/world.js';
import { PACKAGES, DISTRICTS } from '../src/game/data.js';
import { freshWorld, finiteNumbers } from './helpers.js';

// Kunde mit Arbeitsplatz-Bedarf in einem Stadtteil, den eine Firma der Stufe 20 bedienen darf
const pickCu = (W) => W.customers.find((c) => c.services.includes('arbeitsplatz') && DISTRICTS[c.d].lvl <= 20 && c.corp == null && !c.kind?.match?.(/stadium|airport/));
function setup(pkg, pct = 100) {
  const { W, C } = freshWorld({ bots: 0 });
  C.lvl = 20;
  const cu = pickCu(W);
  W.tenders = [];
  const T = newTender(W, cu, 'arbeitsplatz');
  T.direct = null; T.quick = false;
  placeBid(W, C, T, pct, pkg);
  resolveTender(W, T);
  const P = C.projects.find((x) => x.c === cu.id);
  return { W, C, cu, T, P };
}

test('Paket bestimmt Preis, Arbeit und Material', () => {
  const { W, C } = freshWorld({ bots: 0 });
  C.lvl = 20;
  const cu = pickCu(W);
  const run = (pkg) => {
    W.tenders = [];
    const T = newTender(W, cu, 'arbeitsplatz');
    T.direct = null; T.quick = false;
    placeBid(W, C, T, 100, pkg);
    resolveTender(W, T);
    const P = C.projects.pop();
    return { T, P };
  };
  const b = run('basis'), p = run('premium'), k = run('komplett');
  assert.equal(b.P.pkg, 'basis');
  assert.equal(k.P.pkg, 'komplett');
  const ratio = (x) => x.P.price / x.T.bud;
  assert.ok(Math.abs(ratio(b) - PACKAGES.basis.price) < 0.02);
  assert.ok(Math.abs(ratio(p) - 1) < 0.02);
  assert.ok(Math.abs(ratio(k) - PACKAGES.komplett.price) < 0.02);
  assert.ok(Math.abs(b.P.work / p.P.work - PACKAGES.basis.work) < 0.01);
  assert.ok(Math.abs(k.P.work / p.P.work - PACKAGES.komplett.work) < 0.01);
});

test('Ungültiges Paket, Wartung und erster Schnellauftrag laufen als Premium', () => {
  const { W, C } = freshWorld({ bots: 0 });
  C.lvl = 20;
  const cu = pickCu(W);
  const T = newTender(W, cu, 'arbeitsplatz');
  assert.equal(pkgKey(T, 'gold'), 'premium');
  assert.equal(pkgKey(T, '__proto__'), 'premium');
  assert.equal(pkgKey({ ...T, quick: true }, 'basis'), 'premium');
  assert.equal(pkgKey({ ...T, s: 'wartung' }, 'basis'), 'premium');
  T.direct = null; T.quick = false;
  act(W, C.id, { type: 'bid', tenderId: T.id, pct: 90, pkg: 'komplett' });
  assert.equal(T.bids[C.id].pkg, 'komplett');
  act(W, C.id, { type: 'bid', tenderId: T.id, pct: 90, pkg: 'quatsch' });
  assert.equal(T.bids[C.id].pkg, undefined);
});

test('Komplettpaket bringt Backup und Monitoring als Managed Service', () => {
  const { W, C, cu, P } = setup('komplett');
  C.staff.push({ ...C.staff[0], id: 9991, founder: false, role: 'admin', pid: 0 });
  finishProject(C, W, P);
  const ms = W.managed?.[cu.id] || {};
  assert.equal(ms.backup?.co, C.id);
  assert.equal(ms.patch?.co, C.id);
});

test('Basis macht den Kunden weniger zufrieden als Premium', () => {
  const b = setup('basis'), p = setup('premium');
  finishProject(b.C, b.W, b.P); finishProject(p.C, p.W, p.P);
  assert.ok(b.W.contracts[b.cu.id].sat < p.W.contracts[p.cu.id].sat);
});

test('Ereignisse im Projekt: alle Arten lassen sich entscheiden, Standard ändert nichts Teures', () => {
  for (const kind of ['extra', 'hardware', 'finding', 'outsource']) {
    for (const choice of [null, 'yes', 'fix', 'bill']) {
      const { W, C, P } = setup('premium');
      P.mat = Math.max(P.mat || 0, 400);
      C.staff.push({ ...C.staff[0], id: 9992, founder: false, name: 'Kim', pid: P.id });
      const D = projectEvent(C, W, P, kind);
      assert.ok(D, kind);
      assert.equal(D.p, P.id);
      if (choice && !D.options.some((o) => o[0] === choice)) continue;
      const cash = C.cash, work = P.work;
      if (choice) act(W, C.id, { type: 'decide', id: D.id, choice });
      else { W.t = D.until; decide(C, W, D, D.def, true); assert.equal(C.cash, cash); assert.equal(P.work, work); }
      assert.ok(!C.decisions.includes(D));
      if (kind === 'hardware' && choice === 'yes') assert.ok(C.cash < cash && P.hw);
      if (kind === 'outsource' && choice === 'yes') assert.ok(P.done > 0 && C.cash < cash);
      if (kind === 'finding' && choice === 'fix') assert.ok(P.work > work && P.fix);
      finishProject(C, W, P);
      assert.deepEqual(finiteNumbers(C), []);
    }
  }
});

test('Offene Projektentscheidung erledigt sich mit der Abgabe', () => {
  const { W, C, P } = setup('premium');
  const D = projectEvent(C, W, P, 'outsource');
  assert.ok(C.decisions.includes(D));
  finishProject(C, W, P);
  assert.ok(!C.decisions.some((x) => x.p === P.id));
});

test('Partnerqualität bleibt verdeckt', () => {
  const { W, C, P } = setup('premium');
  P.subBad = true;
  const v = view(W, C.id);
  assert.equal(v.me.projects.find((x) => x.id === P.id).subBad, undefined);
});

test('Laufende Projekte bringen ab einem Viertel einmal eine Chance auf eine Entscheidung', async () => {
  const { advance } = await import('../src/game/world.js');
  const { W, P } = setup('premium');
  P.done = P.work * 0.3; P.due = W.t + 500;
  advance(W, 0.2);
  assert.equal(P.ev, true);
});
