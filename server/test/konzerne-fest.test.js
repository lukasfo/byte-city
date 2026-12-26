// Konzerne mit festem Standort: Platzierung, Umzug kleiner Kunden, eigene Regeln
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, view, lockReason } from '../src/game/world.js';
import { CORPS, ONSITE } from '../src/game/data.js';
import { footTiles, districtAt } from '../src/game/city.js';
import { kritisOf, prodTarget } from '../src/game/world/core.js';
import { placeFixed } from '../src/game/world/konzerne.js';
import { stepOnsite } from '../src/game/world/onsite.js';
import { freshWorld, finiteNumbers } from './helpers.js';

const fixed = CORPS.map((K, i) => ({ K, i })).filter((x) => x.K.site);
const by = (W, look) => W.customers.find((c) => c.look === look);

test('Jeder feste Konzern steht genau einmal in der Welt, ausgeloste bleiben bei vier', () => {
  const { W } = freshWorld();
  advance(W, 0.2);
  for (const { i, K } of fixed) assert.equal(W.customers.filter((c) => c.corp === i).length, 1, K.name);
  assert.equal(W.customers.filter((c) => c.corp != null && !CORPS[c.corp].site).length, 4);
  advance(W, 1);
  assert.equal(W.customers.filter((c) => c.corp != null).length, 4 + fixed.length, 'keine doppelten');
  finiteNumbers(W);
});

test('In bestehenden Welten ziehen Kunden im Weg um, nichts steht aufeinander', () => {
  const { W } = freshWorld();
  advance(W, 0.2);
  const groups = [...new Set(fixed.map((x) => x.K.group))];
  W.customers = W.customers.filter((c) => c.corp == null || !CORPS[c.corp].site);
  const cu = W.customers.find((c) => c.d === 'moewenkai' && footTiles(c).length === 1);
  [cu.x, cu.y] = [54, 129];
  const other = W.customers.find((c) => c !== cu && c.d === 'moewenkai' && footTiles(c).length === 1);
  if (other) [other.x, other.y] = [54, 133];
  const n = W.customers.length;
  for (const g of groups) placeFixed(W, g);
  assert.equal(W.customers.length, n + fixed.length);
  assert.equal(cu.d, 'moewenkai');
  const seen = new Map();
  for (const c of [...W.customers.filter((c) => c.corp != null), cu, ...(other ? [other] : [])]) for (const t of footTiles(c)) { const k = String(t); assert.ok(!seen.has(k), `${c.name} steht auf ${seen.get(k)}`); seen.set(k, c.name); }
});

test('Eine Firma auf dem Bauplatz wird nie verschoben', () => {
  const { W, C } = freshWorld();
  advance(W, 0.2);
  W.customers = W.customers.filter((c) => c.look !== 'fisch');
  [C.x, C.y] = [54, 129];
  placeFixed(W, 'hafen');
  assert.deepEqual([C.x, C.y], [54, 129]);
  assert.notEqual(by(W, 'fisch')?.y, 129);
});

test('Hafenkonzerne wollen Referenzen aus dem Grachtenviertel', () => {
  const { W, C } = freshWorld();
  advance(W, 0.2);
  C.lvl = 60; C.refs = { industrie: 9, moewenkai: 9, speicher: 9 };
  const T = { id: 1, c: by(W, 'fisch').id, s: 'netz', bids: {} };
  assert.match(lockReason(C, W, T), /Grachtenviertel/);
  C.refs.grachten = 9;
  assert.doesNotMatch(lockReason(C, W, T) || '', /Referenzen/);
});

test('Böenwerk ist kritische Infrastruktur, Krabbe kauft Software für die Produktion', () => {
  const { W } = freshWorld();
  advance(W, 0.2);
  assert.equal(kritisOf(by(W, 'wind')), 'energie');
  assert.equal(kritisOf(by(W, 'reederei')), null);
  assert.equal(prodTarget('produktion', by(W, 'fisch')), true);
  assert.equal(prodTarget('produktion', by(W, 'wind')), false);
  assert.equal(prodTarget('produktion', W.customers.find((c) => c.corp != null && !CORPS[c.corp].site)), false);
});

test('Einsätze: Reederei mit kurzer Frist, Böenwerk mit langer Fahrt', () => {
  const { W, C } = freshWorld();
  advance(W, 0.2);
  for (const [look, ok] of [['reederei', (J) => Math.round(J.due - J.at) === 18], ['wind', (J) => J.work / J.need >= 7 && J.due - J.at > ONSITE.wait]]) {
    const cu = by(W, look);
    W.contracts[cu.id] = { co: C.id, fee: 2000, sat: 70, since: W.t };
    let J = null;
    for (let i = 0; i < 400 && !J; i++) { W.t += 1; stepOnsite(W, 1); J = (W.onsite || []).find((x) => x.c === cu.id); }
    assert.ok(J && ok(J), look);
  }
});

test('Spieler sehen die Besonderheit beim Kunden', () => {
  const { W, C } = freshWorld();
  advance(W, 0.2);
  for (const c of view(W, C.id).customers.filter((x) => x.corp && by(W, x.look) && CORPS[by(W, x.look).corp].site)) assert.ok(c.corp.extra?.length > 20, c.name);
});

test('Space-Z: erst ab hoher Stufe, mit ISO 27001 und Referenzen, eigene Aufträge', () => {
  const { W, C } = freshWorld();
  advance(W, 0.2);
  const cu = by(W, 'space'), T = { id: 1, c: cu.id, s: 'startleit', bids: {} };
  C.lvl = 64;
  assert.match(lockReason(C, W, T), /ab Stufe 65/);
  C.lvl = 70;
  assert.match(lockReason(C, W, T), /Technologiepark/);
  C.refs = { technologiepark: 5 };
  assert.match(lockReason(C, W, T), /zertifiziert|Zertifikat/i);
  assert.equal(kritisOf(cu), 'weltraum');
  for (const s of ['startleit', 'antennen', 'bordnetz']) assert.deepEqual(W.customers.filter((c) => c.services.includes(s)).map((c) => c.name), ['Space-Z']);
  assert.equal(view(W, C.id).customers.find((c) => c.id === cu.id).corp.place, 'Raumhafen');
});

test('Funkelfurt: Bauplatz im eigenen Stadtteil an einer Straße, Kunden im Weg ziehen um', () => {
  for (let run = 0; run < 5; run++) {
    const { W, C } = freshWorld();
    advance(W, 0.2);
    const road = new Set(W.map.roads.map(String)), wet = new Set((W.map.water || []).map(String));
    for (const look of ['bank', 'pharma', 'stream']) {
      const cu = by(W, look), tiles = footTiles(cu);
      for (const t of tiles) { assert.ok(!road.has(String(t)) && !wet.has(String(t)), look); assert.equal(districtAt(...t), cu.d); }
      const inside = [...W.customers.filter((c) => c !== cu).flatMap((c) => footTiles(c)), ...W.plots.map((p) => [p.x, p.y]), [C.x, C.y]].map(String);
      assert.ok(tiles.every((t) => !inside.includes(String(t))), `${look} steht frei`);
    }
  }
});

test('Volle Innenstadt: kleine Kunden machen Platz', () => {
  const { W } = freshWorld();
  advance(W, 0.2);
  const spot = by(W, 'bank');
  W.customers = W.customers.filter((c) => c !== spot);
  const road = new Set(W.map.roads.map(String)), used = new Set(W.customers.flatMap((c) => footTiles(c)).concat(W.plots.map((p) => [p.x, p.y])).map(String)), base = W.customers.find((c) => c.d === 'innenstadt' && footTiles(c).length === 1);
  let id = 90000; // auf jedes dritte freie Feld der Innenstadt ein Kunde
  for (let y = 0; y < W.map.h; y++) for (let x = 0; x < W.map.w; x++) if ((x + y) % 3 === 0 && districtAt(x, y) === 'innenstadt' && !road.has(`${x},${y}`) && !used.has(`${x},${y}`)) W.customers.push({ ...base, id: id++, x, y });
  placeFixed(W, 'funkelfurt');
  const all = W.customers.filter((c) => c.d === 'innenstadt').flatMap((c) => footTiles(c)).map(String);
  assert.ok(by(W, 'bank'));
  assert.equal(new Set(all).size, all.length, 'nichts steht aufeinander');
});

test('Pillepalle verlangt den geprüften Datenschutz, Dauerglotz ruft nur abends an', () => {
  const { W, C } = freshWorld();
  advance(W, 0.2);
  C.lvl = 60; C.refs = { industrie: 9 }; C.staff[0].certs = ['praxis'];
  assert.match(lockReason(C, W, { id: 1, c: by(W, 'pharma').id, s: 'server', bids: {} }), /Datenschutz-geprüft/);
  const cu = by(W, 'stream');
  W.contracts[cu.id] = { co: C.id, fee: 2000, sat: 90, since: W.t };
  let n = 0;
  for (let i = 0; i < 6000; i++) { W.t += 0.5; W.onsite = []; stepOnsite(W, 0.5); if (W.onsite.length) { n++; assert.ok(W.t % 24 >= 18, `um ${W.t % 24} Uhr`); } }
  assert.ok(n > 10, `genug Einsätze: ${n}`);
});
