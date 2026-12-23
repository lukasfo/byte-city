// Konzept Planet: Regionen, Gelände und die Auswahl der sichtbaren Kacheln
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REGIONS, R, LAND, MAX_LEVEL, dirOf, dot, terrain, placer, makeTile, selectTiles, behindHorizon } from '../public/js/planet-gelaende.js';
import { planetMap } from '../src/planet.js';

const rad = (r) => Math.hypot(r.w, r.h) / 2;

test('Regionen liegen auf ebenem Land und überschneiden sich nicht', () => {
  for (const r of REGIONS) {
    const at = placer(r);
    for (const [x, y] of [[0, 0], [r.w, 0], [0, r.h], [r.w, r.h], [r.w / 2, r.h / 2]]) assert.ok(Math.abs(terrain(at(x, y)) - LAND) < 1e-9, `${r.id} ${x},${y}`);
  }
  REGIONS.forEach((a, i) => REGIONS.slice(i + 1).forEach((b) => {
    assert.ok(Math.acos(dot(dirOf(a.lat, a.lon), dirOf(b.lat, b.lon))) * R > (rad(a) + rad(b)) * 1.35, `${a.id} und ${b.id}`);
  }));
  assert.equal(REGIONS.filter((r) => r.status === 'offen').length, 1);
});

test('die Beispielstadt passt in ihre Region und hat Kunden und Firmen zum Zeichnen', () => {
  const { map, customers, firms } = planetMap();
  assert.equal(map.w, REGIONS[0].w); assert.equal(map.h, REGIONS[0].h);
  assert.ok(map.roads.length && map.water.length && map.districts.every((d) => d.style));
  assert.ok(customers.length > 50 && customers.every((c) => c.name && c.kind));
  assert.ok(firms.length && firms.every((f) => f.stage >= 1 && f.stage <= 5));
});

test('nur Kacheln vor dem Horizont, nah fein und fern grob', () => {
  const roots = [0, 1, 2, 3, 4, 5].map((f) => makeTile(f, 0, 0, 0)), d = dirOf(40, 10), all = () => true;
  const near = selectTiles(roots, d.map((v) => v * (R + 30)), all, all).draw, far = selectTiles(roots, d.map((v) => v * (R + 1000)), all, all).draw;
  assert.ok(Math.max(...near.map((t) => t.level)) === MAX_LEVEL);
  assert.ok(Math.max(...far.map((t) => t.level)) < MAX_LEVEL);
  assert.ok(near.length < 400 && far.length < 200, `${near.length} / ${far.length}`);
  for (const t of [...near, ...far]) assert.ok(Math.acos(dot(t.mid, d)) - t.ang < Math.PI / 2, 'Rückseite wird nicht gezeichnet');
  assert.ok(behindHorizon(d.map((v) => v * (R + 1000)), dirOf(-40, -170), 0));
});

test('fehlt eine feine Kachel, bleibt die grobe stehen', () => {
  const roots = [makeTile(4, 0, 0, 0)], cam = [0, 0, R + 60];
  const s = selectTiles(roots, cam, () => true, (t) => t.level === 0);
  assert.deepEqual(s.draw, roots);
  assert.ok(s.want.length && s.want.every((t) => t.level === 1));
});
