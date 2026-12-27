// Straßennetz im Umland: Verlauf, Einmündungen und angeschlossene Dörfer
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROADS, PLACES, umlandDist } from '../public/js/umland-karte.js';
import { villages, terrainAt, elevation, LAND, mapAt, toWorld, REGIONS } from '../public/js/planet-gelaende.js';
import { VILLAGES, laneDist } from '../public/js/dorf-karte.js';
import { countryDist, inPort } from '../public/js/port-karte.js';
import { spaceOut } from '../public/js/raumfahrt-karte.js';

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const spots = new Map(villages().map((v) => { const [x, y] = mapAt(toWorld(v.d)); return [v.name, [x + (REGIONS[0].w - 1) / 2, y + (REGIONS[0].h - 1) / 2]]; }));

test('jedes Dorf am Netz steht dort, wo die Karte es zeichnet, und hat genau eine durchgehende Straße', () => {
  assert.equal(Object.keys(PLACES).length, 14);
  for (const [name, p] of Object.entries(PLACES)) {
    assert.ok(spots.has(name), name); assert.ok(far(spots.get(name), p) < .1, `${name}: ${spots.get(name)}`);
    assert.equal(ROADS.filter((r) => r.stops.includes(name)).length, 1, name); assert.ok(umlandDist(...p) < .1, name);
    assert.equal(VILLAGES.filter((v) => v.far && v.name === name).length, 1, `${name} hat Kunden`);
  }
});

test('Straßen laufen ohne Lücke und ohne Knick über ebenes, trockenes Land', () => {
  for (const { id, way } of ROADS) way.forEach((p, i) => {
    const t = terrainAt(...p); assert.ok(t >= .055 && Math.abs(elevation(t) - elevation(LAND)) < .01, `${id} ${p}: ${t}`);
    if (i) assert.ok(far(p, way[i - 1]) < 1.2, `${id}: Lücke bei ${p}`);
    if (i && i < way.length - 1) { const [a, b] = [way[i - 1], way[i + 1]], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]]; assert.ok((u[0] * v[0] + u[1] * v[1]) / Math.hypot(...u) / Math.hypot(...v) > .9, `${id}: Knick bei ${p}`); }
  });
});

test('alle Straßen hängen mit der Stadt zusammen', () => {
  const linked = new Set(ROADS.filter((r) => [r.way[0], r.way[r.way.length - 1]].some((p) => Math.min(laneDist(...p), countryDist(...p)) < .6)).map((r) => r.id));
  for (let n = -1; n !== linked.size;) { n = linked.size; for (const a of ROADS) for (const b of ROADS) if (linked.has(a.id) && [[a, b], [b, a]].some(([p, q]) => [p.way[0], p.way[p.way.length - 1]].some((e) => q.way.some((w) => far(e, w) < .6)))) linked.add(b.id); }
  assert.deepEqual(ROADS.filter((r) => !linked.has(r.id)).map((r) => r.id), []);
});

test('Straßen meiden Stadt, Hafen, Raumhafen, Kunden und andere Dörfer', () => {
  for (const { id, way, stops } of ROADS) for (const p of way) {
    assert.ok(!(p[0] > -.5 && p[0] < 79.5 && p[1] > -.5 && p[1] < 63.5) && !inPort(...p, 2) && spaceOut(...p) > 3, `${id} ${p}`);
    for (const v of VILLAGES) for (const l of v.lots) assert.ok(far(l, p) > .9, `${id} führt über einen Kunden in ${v.name}`);
    for (const [name, s] of spots) if (!stops.includes(name) && !VILLAGES.some((v) => !v.far && v.name === name)) assert.ok(far(s, p) > 6.5, `${id} führt durch ${name}`);
  }
});

test('Abstand zur Straße: am Rasterrand genauso wie in der Mitte', () => {
  const all = ROADS.flatMap((r) => r.way.slice(1).map((b, i) => [r.way[i], b])), exact = (x, y) => Math.min(...all.map(([a, b]) => { const ux = b[0] - a[0], uy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy) / (ux * ux + uy * uy))); return Math.hypot(x - a[0] - ux * t, y - a[1] - uy * t); }));
  for (let x = -40; x < 220; x += 7.7) for (let y = -70; y < 130; y += 7.3) { const d = exact(x, y), got = umlandDist(x, y, 14); if (d < 14) assert.ok(Math.abs(got - d) < 1e-9, `${x},${y}`); else assert.equal(got, Infinity); }
});
