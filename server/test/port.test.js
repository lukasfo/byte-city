// Salzhafen: die Hafenstadt südlich von Funkelfurt, eigene Kunden ab Stufe 31, alte Welten werden ergänzt
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance, view } from '../src/game/world.js';
import { districtAt, MAP_H, MAP_W } from '../src/game/city.js';
import { patience } from '../src/game/world/company.js';
import { atPort } from '../src/game/world/core.js';
import { freeLot } from '../src/game/world/customers.js';
import { PORT_DISTRICTS, PORT_RECTS, GATES, COUNTRY, portAt, portDistrict, portTiles, isPortRoad, isPortWater, inPort, countryDist } from '../public/js/port-karte.js';
import { freshWorld } from './helpers.js';

test('Salzhafen: Stadtteile lückenlos, alle Straßen hängen zusammen', () => {
  for (const [x, y] of portTiles('~#=.,s')) {
    const d = PORT_DISTRICTS.filter((k) => { const r = PORT_RECTS[k]; return x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1; });
    assert.deepEqual(d, [portDistrict(x, y)], `${x},${y}`);
  }
  const all = portTiles('#='), seen = new Set([GATES[1].join()]), todo = [GATES[1]];
  while (todo.length) { const [x, y] = todo.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = `${x + dx},${y + dy}`; if (isPortRoad(x + dx, y + dy) && !seen.has(k)) { seen.add(k); todo.push([x + dx, y + dy]); } } }
  assert.equal(seen.size, all.length);
});

test('Die Landstraße verbindet beide Städte', () => {
  const { W } = freshWorld(), [a, b] = GATES;
  assert.ok(W.map.roads.some(([x, y]) => x === a[0] && y === a[1]), 'beginnt an einer Straße von Funkelfurt');
  assert.ok(isPortRoad(...b)); assert.ok(countryDist(...a) < 1.2 && countryDist(...b) < 1.2);
  for (let i = 1; i < COUNTRY.length; i++) assert.ok(Math.hypot(COUNTRY[i][0] - COUNTRY[i - 1][0], COUNTRY[i][1] - COUNTRY[i - 1][1]) < 1.2, 'ohne Lücke');
});

test('neue Welt hat Kunden in allen vier Stadtteilen, auf Bauland an einer Straße', () => {
  const { W, C } = freshWorld();
  for (const d of PORT_DISTRICTS) assert.ok(W.customers.filter((c) => c.d === d).length >= 4, d);
  for (const c of [...W.customers, ...W.plots].filter(atPort)) {
    assert.equal(portAt(c.x, c.y), '.'); assert.equal(districtAt(c.x, c.y), c.d);
    if (c.kind) assert.ok(Number.isFinite(patience(W, c)));
  }
  assert.ok(!inPort(C.x, C.y), 'niemand startet am Hafen');
  assert.ok(W.map.roads.every(([, y]) => y < MAP_H) && W.map.w === MAP_W);
  const v = view(W, C.id);
  assert.ok(v.map.districts.some((d) => d.id === 'container' && d.style === 'container' && !d.unlocked));
});

test('eine alte Welt bekommt Salzhafen einmal dazu, alles Alte bleibt', () => {
  const { W } = freshWorld();
  delete W.port; W.customers = W.customers.filter((c) => !atPort(c)); W.plots = W.plots.filter((p) => !atPort(p));
  const before = W.customers.map((c) => `${c.id}:${c.name}:${c.x},${c.y}`);
  advance(W, .1);
  assert.deepEqual(W.customers.slice(0, before.length).map((c) => `${c.id}:${c.name}:${c.x},${c.y}`), before);
  const n = W.customers.filter(atPort).length; assert.ok(n >= 20);
  assert.equal(new Set(W.customers.map((c) => c.id)).size, W.customers.length, 'keine doppelten Nummern');
  assert.ok(W.log.some((l) => /Salzhafen/.test(l.text ?? l.x ?? JSON.stringify(l))));
  advance(W, .1);
  assert.equal(W.customers.filter(atPort).length, n);
});

test('alte Meldungen nennen die Hafenstadt mit dem neuen Namen', () => {
  const { W } = freshWorld(); delete W.salzhafen; W.log.unshift({ id: 1, t: 0, text: 'Weg nach Salzhaven frei' }); advance(W, .1);
  assert.ok(W.log.some((l) => l.text === 'Weg nach Salzhafen frei')); assert.ok(!W.log.some((l) => /Salzhaven/.test(l.text)));
});
test('Rathaus und Flughafen alter Welten bekommen den neuen Stadtnamen', () => {
  const { W } = freshWorld(); advance(W, .1);
  const old = W.customers.filter((c) => c.kind === 'cityhall' || c.kind === 'airport'); assert.equal(old.length, 2);
  for (const c of old) c.name = 'alt';
  advance(W, .1);
  assert.deepEqual(old.map((c) => c.name).sort(), ['Inselflughafen Funkelfurt', 'Rathaus Funkelfurt']);
});

test('Am Hafen fragt erst jemand an, wenn eine Firma so weit ist', () => {
  const { W, C } = freshWorld({ bots: 0 }), port = new Set(W.customers.filter(atPort).map((c) => c.id));
  for (let i = 0; i < 120; i++) { C.cash = 1e5; C.lvl = 1; advance(W, 1); assert.ok(!W.tenders.some((T) => port.has(T.c))); }
  let seen = false;
  for (let i = 0; i < 400 && !seen; i++) { C.cash = 1e5; C.lvl = 50; advance(W, 1); seen = W.tenders.some((T) => port.has(T.c)); }
  assert.ok(seen);
});

test('Umzug an den Hafen: freie Plätze liegen auf Bauland, nie auf Wasser', () => {
  const { W } = freshWorld();
  for (const d of PORT_DISTRICTS) { const p = freeLot(W, d); assert.ok(p, d); assert.ok(!isPortWater(...p)); assert.equal(districtAt(...p), d); }
});
