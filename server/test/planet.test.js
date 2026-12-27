// Planet: Regionen, Gelände, Auswahl der sichtbaren Kacheln und die Umrechnung zwischen flacher Karte und Kugel
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REGIONS, nearRegion, R, BALL, LAND, MAX_LEVEL, dirOf, dot, terrain, iceland, elevation, crag, CRAG, MAX_H, placer, makeTile, selectTiles, behindHorizon, dirAt, mapAt, toWorld, toPlanet, sunAt, moonAt, skyPlace, MONTH, villages, atVillage, atSite, SITE_R } from '../public/js/planet-gelaende.js';
import { COUNTRY, inPort, isPortRoad, portTiles } from '../public/js/port-karte.js';
import { freshWorld } from './helpers.js';

const rad = (r) => Math.hypot(r.w, r.h) / 2;
const roots = () => [0, 1, 2, 3, 4, 5].map((f) => makeTile(f, 0, 0, 0));
const near = (a, b, eps = 1e-9) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < eps, `${a} statt ${b}`));

test('Regionen liegen auf ebenem Land und überschneiden sich nicht', () => {
  for (const r of REGIONS) {
    const at = placer(r);
    for (const [x, y] of [[0, 0], [r.w, 0], [0, r.h], [r.w, r.h], [r.w / 2, r.h / 2]]) assert.ok(Math.abs(terrain(at(x, y)) - LAND) < 1e-9, `${r.id} ${x},${y}`);
  }
  REGIONS.forEach((a, i) => REGIONS.slice(i + 1).forEach((b) => {
    assert.ok(Math.acos(dot(dirOf(a.lat, a.lon), dirOf(b.lat, b.lon))) * R > (rad(a) + rad(b)) * 1.35, `${a.id} und ${b.id}`);
  }));
  assert.equal(REGIONS.filter((r) => r.status === 'offen').length, 1);
  const bau = REGIONS.filter((r) => r.status === 'bau'); assert.equal(bau.length, 1);
  for (const r of bau) { const d = dirOf(r.lat, r.lon); assert.ok(atSite(d)); assert.ok(!atSite(dirOf(r.lat + 2 * SITE_R / R * 57.3, r.lon))); assert.ok(villages().every((v) => !atSite(v.d)), 'kein Dorf auf der Baustelle'); }
  for (const r of REGIONS) assert.equal(nearRegion(dirOf(r.lat, r.lon)), r.status === 'offen' ? 1 : 0, 'auf freien Flächen wächst Wald wie überall');
});

test('die Karte des Spiels passt in ihre Region', () => {
  const { W } = freshWorld();
  assert.equal(W.map.w, REGIONS[0].w); assert.equal(W.map.h, REGIONS[0].h);
});

test('Kartenpunkte kommen auf der Kugel an und wieder zurück', () => {
  for (const p of [[3, -7], [-40, 32], [120, 260], [-600, 500]]) {
    const d = dirAt(...p); near([Math.hypot(...d)], [1]); near(mapAt(d), p, 1e-6);
    near(toWorld(toPlanet(d)), d);
    assert.ok(Math.abs(Math.acos(d[1]) * BALL - Math.hypot(...p)) < 1e-6, 'Abstand zur Kartenmitte bleibt gleich');
  }
  near(toWorld(dirOf(REGIONS[0].lat, REGIONS[0].lon)), [0, 1, 0]);
  const at = placer(REGIONS[0]); near(toWorld(at(80, 32)), dirAt(40 * BALL / R, 0), 1e-6); // Osten der Region ist Osten der Karte
});

test('nur Kacheln vor dem Horizont, nah fein und fern grob', () => {
  const axis = dirOf(40, 10), all = () => true, close = (t) => Math.acos(Math.min(1, dot(t.mid, axis))) < t.ang + .1;
  const fine = selectTiles(roots(), axis, close, all, 10).draw, far = selectTiles(roots(), axis, all, all, 160).draw;
  assert.ok(fine.every((t) => t.level === MAX_LEVEL));
  assert.ok(Math.max(...far.map((t) => t.level)) < MAX_LEVEL);
  assert.ok(fine.length < 400 && far.length < 200, `${fine.length} / ${far.length}`);
  for (const t of far) assert.ok(Math.acos(dot(t.mid, axis)) - t.ang < Math.PI / 2 + .3, 'Rückseite wird nicht gezeichnet');
  assert.ok(behindHorizon(axis, dirOf(-40, -170), 0) && !behindHorizon(axis, axis, 0));
});

test('fehlt eine feine Kachel, bleibt die grobe stehen und alles Nötige im Speicher', () => {
  const R0 = [makeTile(4, 0, 0, 0)], axis = [0, 0, 1];
  const s = selectTiles(R0, axis, () => true, (t) => t.level === 0, 160);
  assert.deepEqual(s.draw, R0);
  assert.ok(s.want.length && s.want.every((t) => t.level === 1));
  const full = selectTiles(R0, axis, () => true, () => true, 100);
  for (const t of full.draw) assert.ok(full.used.includes(t));
  assert.ok(full.used.includes(R0[0]), 'auch die Eltern bleiben, sonst wird ständig neu gebaut');
});

test('doppelt fein unterteilte Kacheln dürfen größer stehen bleiben', () => {
  const root = makeTile(4, 0, 0, 0), size = root.size / 1.2, pick = () => selectTiles([root], [0, 0, 1], () => true, () => true, size).draw.length;
  assert.equal(pick(), 4); root.dense = 1.5; assert.equal(pick(), 1);
});

test('Felsen gibt es nur im Bergland, und kein Gipfel ragt über die erlaubte Höhe', () => {
  let rocks = 0;
  for (let lat = -88; lat < 90; lat += 2) for (let lon = -180; lon < 180; lon += 2) {
    const d = dirOf(lat, lon), t = terrain(d), c = crag(d, t);
    if (t < .32) assert.equal(c, 0); else if (c) rocks++;
    assert.ok(elevation(t) + c * CRAG <= MAX_H, `${lat}, ${lon}`);
  }
  assert.ok(rocks > 100);
});

test('An beiden Polen liegt eine Eisinsel mit Bergen, ringsum offenes Meer', () => {
  for (const pole of [1, -1]) {
    let high = 0;
    for (let lon = -180; lon < 180; lon += 3) {
      assert.ok(terrain(dirOf(88 * pole, lon)) > .03, 'am Pol ist Land');
      for (let lat = 69; lat < 76; lat++) assert.ok(terrain(dirOf(lat * pole, lon)) < 0, `Meer bei ${lat * pole}, ${lon}`);
      for (let lat = 76; lat < 90; lat++) { const d = dirOf(lat * pole, lon), t = terrain(d); assert.equal(t > 0, iceland(d) > 0); high = Math.max(high, t); }
    }
    assert.ok(high > .6, 'mit verschneiten Gipfeln');
  }
  assert.equal(iceland(dirOf(40, 10)), null);
});

test('Sonne: über Funkelfurt Tag und Nacht wie auf der Spieluhr', () => {
  for (const lean of [-8, 0, 8]) {
    const up = (h) => sunAt(h, lean)[1]; // Höhe der Sonne über der Kartenmitte
    for (let h = 8; h <= 17; h += .5) assert.ok(up(h) > .15, `${h} Uhr ist Tag`);
    for (let h = 21; h <= 28; h += .5) assert.ok(up(h) < -.15, `${h % 24} Uhr ist Nacht`);
    assert.ok(up(12.6) > up(9) && up(0.6) < up(21));
    for (let h = 0; h < 24; h += .1) { const a = sunAt(h, lean), b = sunAt(h + .1, lean); assert.ok(dot(a, b) > .999, 'wandert ohne Sprung'); }
  }
  assert.ok(sunAt(8)[0] > 0 && sunAt(17)[0] < 0, 'geht im Osten auf und im Westen unter');
});

const flat = (d) => { const [x, y] = mapAt(toWorld(d)); return [x + 39.5, y + 31.5]; }, sphere = (x, y) => toPlanet(dirAt(x - 39.5, y - 31.5));

test('Dörfer stehen verstreut auf ebenem Land, nicht in Städten, im Hafen oder auf der Landstraße', () => {
  const list = villages(); assert.ok(list.length > 60, `${list.length} Dörfer`);
  assert.equal(new Set(list.map((v) => v.name)).size, list.length, 'jeder Name nur einmal');
  list.forEach((v, i) => {
    assert.ok(elevation(terrain(v.d)) > .49 && elevation(terrain(v.d)) < .6, v.name); assert.ok(atVillage(v.d));
    const [x, y] = flat(v.d); assert.ok(!inPort(x, y, 6) && !(x > -8 && y > -8 && x < 88 && y < 72), v.name);
    for (const w of list.slice(i + 1)) assert.ok(dot(v.d, w.d) < Math.cos(18 / R));
  });
  assert.ok(list.some((v) => Math.hypot(flat(v.d)[0] - 40, flat(v.d)[1] - 60) < 80), 'auch im Umland');
});

test('Salzhafen: Wasser in Kanälen und Hafen, festes Land unter der Landstraße', () => {
  for (const [x, y] of portTiles('~')) if (y > 106) assert.ok(terrain(sphere(x, y)) < 0, `${x}, ${y} ist Wasser`);
  for (const [x, y] of COUNTRY) assert.ok(terrain(sphere(x, y)) >= .05, `${x}, ${y} ist Land`);
  assert.ok(isPortRoad(40, 104));
});

test('Der Mond wandert ohne Sprung und durchläuft in einem Monat alle Phasen', () => {
  const near = []; // 1 = Neumond (Mond bei der Sonne), -1 = Vollmond
  for (let t = 0; t < MONTH * 24; t += .25) {
    const a = moonAt(t % 24, t / 24), b = moonAt((t + .25) % 24, (t + .25) / 24);
    assert.ok(Math.abs(Math.hypot(...a) - 1) < 1e-6 && dot(a, b) > .99, `Sprung bei Stunde ${t}`);
    near.push(dot(a, sunAt(t % 24)));
  }
  assert.ok(Math.max(...near) > .9 && Math.min(...near) < -.9, 'Neumond und Vollmond kommen vor');
});

test('Sonne und Mond stehen fest zwischen den Sternen und rasten nicht am Bildrand ein', () => {
  for (let a = 5; a < 160; a += 5) { // Winkel neben der Blickrichtung zum Planeten
    const w = a / 180 * Math.PI, [x, y] = skyPlace([Math.sin(w), 0, -Math.cos(w)]), q = x / skyPlace([1, 0, 0])[0], l = q * q;
    assert.ok(Math.abs(2 * q / (1 + l) - Math.sin(w)) < 1e-9 && Math.abs((l - 1) / (1 + l) + Math.cos(w)) < 1e-9 && y === 0, `${a} Grad`); // Gegenrechnung wie skyDir() im Shader
  }
  assert.equal(skyPlace([0, 0, 1])[2], 0);
});
