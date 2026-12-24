// Schwung: Die Karte wird für die Anzeige verbogen, das Raster darunter bleibt eindeutig
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sway, unsway } from '../public/js/schwung.js';
import { dirAt, mapAt } from '../public/js/planet-gelaende.js';

test('Hin und zurück landet auf demselben Feld', () => {
  for (let u = -160; u <= 160; u += 7) for (let v = -60; v <= 190; v += 7) {
    const [x, y] = sway(u, v), [a, b] = unsway(u + x, v + y); assert.ok(Math.hypot(a - u, b - v) < 1e-3, `${u}, ${v}`);
    const m = mapAt(dirAt(u, v)); assert.ok(Math.hypot(m[0] - u, m[1] - v) < 1e-3);
  }
});
test('Nichts faltet sich und Häuser behalten etwa ihre Größe', () => {
  const e = .01;
  for (let u = -140; u <= 140; u += 3) for (let v = -50; v <= 180; v += 3) {
    const o = sway(u, v), a = sway(u + e, v), b = sway(u, v + e), xx = 1 + (a[0] - o[0]) / e, xy = (a[1] - o[1]) / e, yx = (b[0] - o[0]) / e, yy = 1 + (b[1] - o[1]) / e;
    const area = xx * yy - xy * yx; assert.ok(area > .7 && area < 1.35, `${u}, ${v}: ${area.toFixed(2)}`);
  }
});
test('Landebahn und Gegenden weit draußen bleiben, wie sie sind', () => { for (const p of [[-58, -36], [57, -36], [200, 0], [0, 200]]) assert.deepEqual(sway(...p), [0, 0]); });
