// Space-Z: Startplan, Weg der Rakete und Gelände des Raumhafens
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HALL, PADS, PLAN, ROAD, SPACE, TAKT, flightAt, launchAt, launchText, rollAt, spaceOut } from '../public/js/raumfahrt-karte.js';
import { ofMap } from '../public/js/planet-routen.js';
import { terrain } from '../public/js/planet-gelaende.js';

test('Startplan: gleiche Uhrzeit, gleicher Start, die Rampen wechseln sich ab', () => {
  const a = launchAt(TAKT * 1000 + 5), b = launchAt(TAKT * 1001 + 5);
  assert.deepEqual(a, launchAt(TAKT * 1000 + 5)); assert.equal(a.slot, 1000); assert.equal(a.s, 5); assert.notEqual(a.pad, b.pad);
  assert.ok(PLAN.ROLL < PLAN.LIFT && PLAN.LIFT < PLAN.GONE && PLAN.GONE < TAKT);
});
test('Ein gebuchter Start trägt Farbe und Firma, die anderen bleiben bei Space-Z', () => {
  const booked = [{ slot: 1000, color: '#123456', co: 7 }], q = launchAt(TAKT * 1000, booked);
  assert.equal(q.color, '#123456'); assert.equal(q.co, 7); assert.equal(launchAt(TAKT * 1001, booked).co, null);
});
test('Schild zählt herunter', () => {
  const at = (s) => launchText({ s });
  assert.equal(at(10), 'Rakete rollt zur Rampe'); assert.equal(at(PLAN.LIFT - 65), 'Start in 1:05'); assert.equal(at(PLAN.LIFT + 1), 'Rakete gestartet'); assert.equal(at(PLAN.GONE + 1), '');
});
test('Die Rakete rollt ohne Sprung aus der Halle auf die Rampe und steigt danach immer weiter', () => {
  for (const [i, P] of PADS.entries()) {
    assert.ok(Math.abs(rollAt(0, i)[0] - HALL.x) < HALL.w / 2); assert.deepEqual(rollAt(1, i), [P.x, P.y]);
    for (let k = 0; k < 1; k += .01) { const a = rollAt(k, i), b = rollAt(k + .01, i); assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < .4); }
  }
  for (let t = 0; t < PLAN.GONE - PLAN.LIFT; t++) assert.ok(flightAt(t + 1).y > flightAt(t).y);
});
test('Das ganze Gelände und die Zufahrt liegen auf trockenem Land', () => {
  for (let x = 0; x <= SPACE.w; x++) for (let y = 0; y <= SPACE.h; y++) assert.ok(terrain(ofMap(SPACE.x0 + x, SPACE.y0 + y)) > 0, `Wasser bei ${SPACE.x0 + x}, ${SPACE.y0 + y}`);
  for (const [x, y] of ROAD) assert.ok(terrain(ofMap(x, y)) > 0);
  assert.equal(spaceOut(-55, 10), 0); assert.ok(spaceOut(0, 10) > 20);
});
