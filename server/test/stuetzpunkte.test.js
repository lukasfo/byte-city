// Stützpunkte auf dem Land: Anfahrt, Nähe, Obergrenze, Bauplätze, Schließen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, addCompany, view, tvView, financeView } from '../src/game/world.js';
import { POST, BRANCH, postMax } from '../src/game/data.js';
import { baseFor, dailyCost, maxStaff, value, postFor } from '../src/game/world/core.js';
import { driveHours } from '../src/game/world/fiber.js';
import { around } from '../src/game/world/posts.js';
import { VILLAGES, villageOf, landWay } from '../public/js/dorf-karte.js';
import { umlandDist } from '../public/js/umland-karte.js';
import { freshWorld } from './helpers.js';

const firm = (W, lvl = 65) => { const C = addCompany(W, { userId: 1e6 + W.nid, name: `Firma ${W.nid}` }); Object.assign(C, { lvl, cash: 1e6 }); return C; };
const at = (W, v) => W.customers.find((c) => c.v === v);
const open = (W, C) => { for (const p of C.posts) p.until = W.t; advance(W, 0.1); };

test('Stützpunkt halbiert die Anfahrt im Dorf und bei den Nachbarn, sonst nirgends', () => {
  const { W } = freshWorld(), C = firm(W), before = new Map(VILLAGES.map((v) => [v.id, driveHours(C, at(W, v.id))])), cost = dailyCost(C), drive = view(W, C.id).villages.find((q) => q.id === 'gaensewied').drive, seats = maxStaff(C), v = villageOf('gaensewied');
  act(W, C.id, { type: 'post', village: v.id });
  assert.equal(C.cash, 1e6 - POST.price); assert.equal(dailyCost(C), cost + POST.rent);
  assert.equal(driveHours(C, at(W, v.id)), before.get(v.id), 'im Bau hilft er noch nicht'); assert.deepEqual(baseFor(C, at(W, v.id)), [C.x, C.y]);
  open(W, C);
  assert.equal(C.posts[0].until, 0); assert.equal(maxStaff(C), seats, 'keine Arbeitsplätze');
  const near = [v, ...around(v)].map((q) => q.id); assert.ok(near.length > 2);
  for (const q of VILLAGES) for (const cu of W.customers.filter((c) => c.v === q.id)) {
    const has = near.includes(q.id);
    assert.equal(!!postFor(C, cu), has, `${cu.name} in ${q.name}`);
    if (cu === at(W, q.id)) assert.equal(driveHours(C, cu), before.get(q.id) / (has ? 2 : 1), q.name);
  }
  assert.deepEqual(baseFor(C, at(W, v.id)), [C.posts[0].x, C.posts[0].y]);
  assert.equal(driveHours(C, W.customers.find((c) => c.d === 'stadt')), 0); assert.equal(postFor(C, W.customers.find((c) => c.d === 'stadt')), null);
  const seen = view(W, C.id); assert.equal(seen.firms.find((f) => f.id === C.id).posts.length, 1); assert.equal(seen.me.posts[0].v, v.id); assert.equal(seen.villages.find((q) => q.id === v.id).drive, drive / 2);
  assert.equal(tvView(W).firms.find((f) => f.id === C.id).posts.length, 1);
  const F = financeView(W, C.id).fix; assert.equal(F.posten, POST.rent); assert.equal(F.postenN, 1);
});

test('Was die Karte als Nachbardorf zeigt, gilt für jeden Kunden dort', () => {
  const { W } = freshWorld(), C = firm(W);
  for (const v of VILLAGES) {
    C.posts = [{ v: v.id, x: v.pads[0][0], y: v.pads[0][1], until: 0 }];
    for (const q of VILLAGES) for (const cu of W.customers.filter((c) => c.v === q.id)) assert.equal(!!postFor(C, cu), q === v || around(v).includes(q), `${v.name} → ${q.name}`);
  }
});

test('Obergrenze nach Stufe, getrennt von den Niederlassungen', () => {
  const { W } = freshWorld(), C = firm(W, 28);
  assert.throws(() => act(W, C.id, { type: 'post', village: 'gaensewied' }), /ab Firmenstufe 29/);
  C.lvl = 29; assert.throws(() => act(W, C.id, { type: 'post', village: 'atlantis' }), /gibt es nicht/); assert.throws(() => act(W, C.id, { type: 'post' }), /gibt es nicht/);
  C.cash = 100; assert.throws(() => act(W, C.id, { type: 'post', village: 'gaensewied' }), /kostet/); C.cash = 1e6;
  act(W, C.id, { type: 'post', village: 'gaensewied' });
  assert.throws(() => act(W, C.id, { type: 'post', village: 'gaensewied' }), /schon einen/); assert.throws(() => act(W, C.id, { type: 'post', village: 'apfelruh' }), /höchstens einen/);
  C.lvl = 30; act(W, C.id, { type: 'branch', d: 'stadt' }); assert.equal(C.branches.length, 1); assert.equal(dailyCost(C) >= POST.rent + BRANCH.rent, true);
  C.lvl = 100; for (const v of VILLAGES.filter((q) => q.id !== 'gaensewied').slice(0, postMax(100) - 1)) act(W, C.id, { type: 'post', village: v.id });
  assert.equal(C.posts.length, 6); assert.throws(() => act(W, C.id, { type: 'post', village: 'fuchsenried' }), /höchstens 6/);
});

test('Jede Firma findet Platz: erst eigene Bauplätze, danach beim Betrieb', () => {
  const { W } = freshWorld(), n = villageOf('gaensewied').pads.length, firms = Array.from({ length: n + 2 }, () => firm(W));
  for (const C of firms) act(W, C.id, { type: 'post', village: 'gaensewied' });
  const own = firms.filter((C) => !C.posts[0].shared); assert.equal(own.length, n); assert.equal(new Set(own.map((C) => `${C.posts[0].x},${C.posts[0].y}`)).size, n);
  const last = firms[n + 1]; open(W, last); assert.ok(postFor(last, at(W, 'gaensewied'))); assert.equal(view(W, last.id).firms.find((f) => f.id === last.id).posts.length, 0);
});

test('Schließen gibt einen Teil zurück und macht den Bauplatz frei', () => {
  const { W } = freshWorld(), C = firm(W), D = firm(W);
  assert.throws(() => act(W, C.id, { type: 'postclose', village: 'apfelruh' }), /keinen Stützpunkt/);
  const v0 = value(C, W); act(W, C.id, { type: 'post', village: 'apfelruh' }); assert.equal(value(C, W), v0 - Math.round(POST.price * 0.4));
  const { x, y } = C.posts[0]; open(W, C); const cash = C.cash;
  act(W, C.id, { type: 'postclose', village: 'apfelruh' }); assert.equal(C.cash, cash + POST.price * POST.back); assert.equal(C.posts.length, 0);
  act(W, D.id, { type: 'post', village: 'apfelruh' }); assert.deepEqual([D.posts[0].x, D.posts[0].y], [x, y]);
});

test('Bauplätze liegen frei, und zwischen allen Dörfern im Umkreis führt ein Weg', () => {
  for (const v of VILLAGES) {
    assert.ok(v.pads.length >= 3, v.name);
    v.pads.forEach(([x, y], i) => {
      for (const l of v.lots) assert.ok(Math.hypot(l[0] - x, l[1] - y) >= 1.4, `${v.name}: zu nah am Kunden`);
      for (const [a, b] of v.pads.slice(i + 1)) assert.ok(Math.hypot(a - x, b - y) >= .95, `${v.name}: doppelt`);
      assert.ok(v.far ? umlandDist(x, y, 2) > .8 : true, `${v.name}: auf der Straße`);
    });
    for (const q of around(v)) { const w = landWay(v.pads[0], q.lots[0]); if (w) assert.ok(w.length > 2 && w.every((p) => p.every(Number.isFinite))); }
  }
});
