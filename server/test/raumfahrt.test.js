// Space-Z: Startplan, Weg der Rakete und Gelände des Raumhafens
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HALL, PADS, PLAN, ROAD, SPACE, TAKT, countdown, flightAt, launchAt, rollAt, spaceOut } from '../public/js/raumfahrt-karte.js';
import { ofMap } from '../public/js/planet-routen.js';
import { terrain } from '../public/js/planet-gelaende.js';

test('Startplan: jede Stunde ein Start, für alle gleich, die Rampen wechseln sich ab', () => {
  const H = TAKT * 1000, a = launchAt(H - 60), b = launchAt(H + PLAN.GONE + 1);
  assert.equal(a.at, H); assert.equal(a.T, -60); assert.equal(launchAt(H + 5).at, H, 'der laufende Start bleibt bis zum Schluss'); assert.equal(b.at, H + TAKT); assert.notEqual(a.pad, b.pad);
  assert.ok(PLAN.ROLL < PLAN.OUT && PLAN.OUT + PLAN.GONE < TAKT);
});
test('Ein gekaufter Start kommt zusätzlich, der stündliche bleibt', () => {
  const H = TAKT * 1000, booked = [{ at: H - 1800, color: '#123456', co: 7 }], q = launchAt(H - 1900, booked), n = launchAt(H - 1800 + PLAN.GONE + 1, booked);
  assert.equal(q.at, H - 1800); assert.equal(q.color, '#123456'); assert.equal(q.co, 7); assert.equal(n.at, H); assert.equal(n.co, null); assert.notEqual(q.pad, n.pad);
});
test('Die Tafel zählt herunter', () => { assert.equal(countdown(-65), '0105'); assert.equal(countdown(-3599.2), '6000'); assert.equal(countdown(-.4), '0001'); assert.equal(countdown(12), '0000'); });
test('Die Rakete rollt ohne Sprung aus der Halle auf die Rampe und steigt danach immer weiter', () => {
  for (const [i, P] of PADS.entries()) {
    assert.ok(Math.abs(rollAt(0, i)[0] - HALL.x) < HALL.w / 2); assert.deepEqual(rollAt(1, i), [P.x, P.y]);
    for (let k = 0; k < 1; k += .01) { const a = rollAt(k, i), b = rollAt(k + .01, i); assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < .4); }
  }
  for (let t = 0; t < PLAN.GONE; t++) assert.ok(flightAt(t + 1).y > flightAt(t).y);
});
test('Das ganze Gelände und die Zufahrt liegen auf trockenem Land', () => {
  for (let x = 0; x <= SPACE.w; x++) for (let y = 0; y <= SPACE.h; y++) assert.ok(terrain(ofMap(SPACE.x0 + x, SPACE.y0 + y)) > 0, `Wasser bei ${SPACE.x0 + x}, ${SPACE.y0 + y}`);
  for (const [x, y] of ROAD) assert.ok(terrain(ofMap(x, y)) > 0);
  assert.equal(spaceOut(-55, 10), 0); assert.ok(spaceOut(0, 10) > 20);
});
