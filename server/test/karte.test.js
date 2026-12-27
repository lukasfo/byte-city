// Karte 1.5.9: rechts kommen Altstadt und Ausflugsgebiet dazu, alte Welten werden erweitert
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, view } from '../src/game/world.js';
import { districtAt, MAP_W } from '../src/game/city.js';
import { patience } from '../src/game/world/company.js';
import { lockReason } from '../src/game/world/core.js';
import { freshWorld } from './helpers.js';

test('neue Welt hat Altstadt und Ausflugsgebiet mit Kunden und Straßen', () => {
  const { W, C } = freshWorld();
  assert.equal(W.map.w, MAP_W);
  for (const d of ['altstadt', 'ausflug']) assert.ok(W.customers.filter((c) => c.d === d).length >= 4, d);
  for (const c of W.customers) if (c.y >= 0 && c.d !== 'doerfer') assert.equal(districtAt(c.x, c.y), c.d, c.name);
  assert.ok(W.map.roads.some(([x]) => x === 64) && W.map.roads.some(([x]) => x > 70), 'Straßen in der Erweiterung');
  const v = view(W, C.id);
  assert.ok(v.map.districts.some((d) => d.id === 'ausflug' && d.style === 'leisure'));
});

test('eine alte, 64 Felder breite Welt bekommt die Erweiterung dazu, alles Alte bleibt', () => {
  const { W } = freshWorld(); advance(W, .1); // einmal laufen lassen, der erste Schritt rückt Kunden in Salzhafen auf ihre Grundstücke
  // Welt wie vor 1.5.9 nachbauen: nur bis x = 63, keine neuen Stadtteile, eine Straße aus einem Neubaugebiet
  W.map.w = 64; W.map64 = true; delete W.mapEast;
  W.customers = W.customers.filter((c) => c.x < 64); W.plots = W.plots.filter((p) => p.x < 64);
  W.map.roads = W.map.roads.filter(([x]) => x < 64).concat([[3, 3]]);
  W.map.trees = W.map.trees.filter(([x]) => x < 64);
  const before = W.customers.map((c) => `${c.id}:${c.name}:${c.x},${c.y}`);
  advance(W, 1);
  assert.equal(W.map.w, MAP_W);
  assert.deepEqual(W.customers.slice(0, before.length).map((c) => `${c.id}:${c.name}:${c.x},${c.y}`), before);
  assert.ok(W.customers.some((c) => c.d === 'altstadt') && W.customers.some((c) => c.d === 'ausflug'));
  assert.ok(W.map.roads.some(([x, y]) => x === 3 && y === 3), 'Neubaugebiet-Straße bleibt');
  assert.equal(new Set(W.customers.map((c) => c.id)).size, W.customers.length, 'keine doppelten Nummern');
  assert.equal(new Set(W.map.roads.map(([x, y]) => `${x},${y}`)).size, W.map.roads.length, 'keine doppelten Straßen');
  const n = W.customers.length;
  advance(W, 1);
  assert.equal(W.customers.length >= n, true);
});

test('Tickets haben in jedem Stadtteil eine Geduld', () => {
  const { W } = freshWorld();
  for (const cu of W.customers) assert.ok(Number.isFinite(patience(W, cu)), cu.d);
});

test('Tierpark und Freizeitpark stehen im Ausflugsgebiet, frei von anderen Bauten, und brauchen genug Stufe', () => {
  const { W, C } = freshWorld();
  advance(W, 1);
  for (const kind of ['zoo', 'park']) {
    const v = W.customers.filter((c) => c.kind === kind);
    assert.equal(v.length, 1, kind);
    const [cu] = v, road = new Set(W.map.roads.map(([x, y]) => `${x},${y}`));
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      assert.ok(!road.has(`${cu.x + dx},${cu.y + dy}`), `${kind}: keine Straße im Gelände`);
      assert.ok(!W.customers.some((o) => o !== cu && o.x === cu.x + dx && o.y === cu.y + dy), `${kind}: kein anderer Kunde im Gelände`);
    }
    const T = { c: cu.id, s: cu.services[0], bids: {} };
    C.lvl = 32; assert.match(lockReason(C, W, T) || '', /Stufe 3[36]/);
    C.lvl = 40; assert.doesNotMatch(lockReason(C, W, T) || '', /Stufe 3[36]/);
  }
  const n = W.customers.length;
  advance(W, 2);
  assert.equal(W.customers.filter((c) => c.kind === 'zoo').length, 1, 'nur einmal pro Welt');
  assert.ok(W.customers.length >= n);
});
