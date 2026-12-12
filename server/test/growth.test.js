// Neubaugebiet: Die Stadt wächst, wenn viel gearbeitet wird
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, view } from '../src/game/world.js';
import { boomNeed } from '../src/game/growth.js';
import { freshWorld } from './helpers.js';

test('nach genug fertigen Projekten entsteht ein Neubaugebiet, später ziehen Betriebe ein', () => {
  const { W, C } = freshWorld();
  const roads = W.map.roads.length, customers = W.customers.length;
  W.boom = boomNeed(W);
  advance(W, 0.2);
  assert.ok(W.nbg, 'Neubaugebiet gestartet');
  assert.ok(W.map.roads.length > roads);
  assert.ok(W.map.sites.length >= 3);
  // Baustellen liegen an der neuen Straße und nicht auf Kunden oder Straßen
  const road = new Set(W.map.roads.map(([x, y]) => `${x},${y}`));
  for (const [x, y] of W.map.sites) {
    assert.ok(!road.has(`${x},${y}`));
    assert.ok(!W.customers.some((c) => Math.max(Math.abs(c.x - x), Math.abs(c.y - y)) < 2));
  }
  const n = W.map.sites.length, lots = [...W.map.sites];
  assert.ok(view(W, C.id).map.sites.length === n);
  advance(W, 72); advance(W, 4);
  assert.equal(W.nbg, null);
  assert.ok(W.customers.length >= customers + n);
  for (const [x, y] of lots) assert.ok(W.customers.some((c) => c.x === x && c.y === y), `Kunde auf ${x},${y}`);
  assert.equal(W.map.sites, undefined);
  assert.equal(new Set(W.customers.map((c) => c.id)).size, W.customers.length);
  // Die neuen Kunden machen ganz normal mit
  for (let d = 0; d < 5; d++) advance(W, 24);
});

test('mehrere Neubaugebiete hintereinander finden Platz', () => {
  const { W } = freshWorld();
  for (let i = 0; i < 4; i++) { W.boom = boomNeed(W); advance(W, 0.2); assert.ok(W.nbg, `Gebiet ${i + 1}`); advance(W, 72); advance(W, 4); }
  assert.equal(W.nbgCount, 4);
});
