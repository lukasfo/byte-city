// Großaufträge sind groß, Sammelaufträge gehören den kleineren Firmen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, lockReason, view } from '../src/game/world.js';
import { BIG, BIG_JOBS, SERVICES, DISTRICTS } from '../src/game/data.js';
import { newBigJob, newMiniJob } from '../src/game/world/grossauftrag.js';
import { projectWork, materialCost } from '../src/game/world/market.js';
import { freshWorld, finiteNumbers } from './helpers.js';

// So viele Aufträge erzeugen, wie Welten sie hergeben
function jobs(make, n = 60) {
  const out = [];
  for (let run = 0; run < 6; run++) {
    const { W, C } = freshWorld(); advance(W, 0.2);
    for (let i = 0; i < n / 6 * 3; i++) { W.tenders = []; W.busyUntil = {}; if (make(W)) out.push({ W, C, T: W.tenders[0] }); }
  }
  assert.ok(out.length >= n / 3, `genug Aufträge: ${out.length}`);
  return out;
}

test('Großaufträge: mindestens 20.000 € und bis zu 8 Kunden, die Arbeit passt zum Geld', () => {
  let pack = 0;
  for (const { W, C, T } of jobs(newBigJob)) {
    assert.ok(T.bud >= BIG.min, `${T.big.title}: ${T.bud}`); assert.ok(T.big.n >= (T.big.id === 'schule' ? 3 : BIG.n[0]) && T.big.n <= BIG.n[1]);
    assert.equal(new Set(T.big.cs).size, T.big.n); assert.ok(!T.big.mini);
    const work = projectWork(W, T), single = projectWork(W, { ...T, big: { ...T.big, load: 1 } });
    if (T.big.svcs) { pack++; assert.ok(work > single * 1.2, 'mehr Leistungen, mehr Arbeit'); assert.ok(T.big.svcs.every((s) => SERVICES[s].roles.some((r) => SERVICES[T.s].roles.includes(r)))); assert.equal(new Set(T.big.svcs).size, T.big.svcs.length); }
    assert.ok(T.bud / work < 160, `Geld je Stunde: ${Math.round(T.bud / work)}`);
    assert.ok(materialCost(C, T, W) < T.bud * 0.8); assert.deepEqual(finiteNumbers(T), []);
  }
  assert.ok(pack > 0, 'Pakete kommen vor');
});

test('Sammelaufträge: klein, ab Stufe 10, unter Stufe 30, zwei passende Leute reichen', () => {
  for (const { W, C, T } of jobs(newMiniJob)) {
    assert.ok(T.big.mini && T.big.n >= 3 && T.big.n <= 4 && !T.big.svcs);
    assert.ok(DISTRICTS[W.customers.find((c) => c.id === T.c).d].lvl < 30);
    C.refs = Object.fromEntries(Object.keys(DISTRICTS).map((d) => [d, 9]));
    C.lvl = 9; assert.match(lockReason(C, W, T), /ab Stufe 10/);
    C.lvl = 30; assert.match(lockReason(C, W, T), /kleineren Firmen vorbehalten/);
    C.lvl = 29; const one = C.staff[0]; C.staff = [{ ...one, role: SERVICES[T.s].roles[0] }];
    assert.match(lockReason(C, W, T), /mindestens 2 Mitarbeiter/);
    C.staff.push({ ...C.staff[0], id: 9e6 }); assert.ok(!lockReason(C, W, T), lockReason(C, W, T));
  }
});

test('Beide Arten kommen von selbst und laufen nebeneinander, die Ansicht nennt die Leistungen', () => {
  const { W, C } = freshWorld(); let big = 0, mini = 0; const seen = new Set();
  for (let i = 0; i < 900; i++) { advance(W, 1); for (const T of W.tenders) if (T.big && !seen.has(T.id)) { seen.add(T.id); if (T.big.mini) mini++; else big++; const V = view(W, C.id).tenders.find((x) => x.id === T.id); assert.deepEqual(V.big.svcs, T.big.svcs || [T.s]); assert.equal(V.big.mini, !!T.big.mini); } }
  assert.ok(big >= 2 && mini >= 3, `groß ${big}, klein ${mini}`);
});

test('Alle Leistungen der Auftraggeber gibt es', () => {
  for (const B of BIG_JOBS) for (const s of [...B.services, ...B.extra, ...B.small]) assert.ok(SERVICES[s], `${B.id}: ${s}`);
});
