// Reisewege rund um den Planeten: Schiffe bleiben im Wasser, Flüge schließen an die Landebahn an, Plätze auf der Karte stimmen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SEEWAYS, WHALES, birds, circle, flights, ofMap, onMap, passing } from '../public/js/planet-routen.js';
import { BALL, dirAt, dot, terrain, toWorld } from '../public/js/planet-gelaende.js';

const far = (a, b) => Math.acos(Math.min(1, dot(a, b))) * BALL;
const smoothWay = (R, name) => { for (let s = 0; s < R.len - 4; s += 4) { const a = R.at(s), b = R.at(s + 4); assert.ok(Math.abs(far(a.d, b.d) - 4) < 1.2, `${name}: Sprung bei ${s}`); assert.ok(dot(a.t, b.t) > .5, `${name}: Knick bei ${s}`); assert.ok(Math.abs(dot(a.d, a.t)) < .02 && Math.abs(Math.hypot(...a.t) - 1) < 1e-6); } };

test('Schiffe fahren nur übers Wasser, Hafenrouten beginnen und enden vor Salzhafen', () => {
  const { hafen, rund } = SEEWAYS(), quay = ofMap(66, 171);
  for (const [i, R] of [...hafen, ...rund].entries()) { for (let s = 0; s < R.len; s += 3) assert.ok(terrain(R.at(s).d) < 0, `Weg ${i}: Land bei ${s.toFixed()} von ${R.len.toFixed()}`); smoothWay(R, `Weg ${i}`); }
  for (const R of hafen) assert.ok(far(R.at(0).d, quay) < .1 && far(R.at(R.len).d, quay) < .1);
  for (const R of rund) assert.ok(far(R.at(0).d, R.at(R.len).d) < .01);
});
test('Flüge schließen an Steigflug und Anflug der Landebahn an', () => {
  for (const [i, R] of flights([96, -5], [-18, -5]).entries()) {
    const east = ofMap(97, -5), west = ofMap(-19, -5);
    assert.ok(far(R.at(0).d, ofMap(96, -5)) < .1 && far(R.at(R.len).d, ofMap(-18, -5)) < .1); assert.ok(far(R.at(1).d, east) < .3 && far(R.at(R.len - 1).d, west) < .3); smoothWay(R, `Flug ${i}`); assert.ok(R.len > 1200);
  }
  for (const [i, R] of [...passing(), ...birds()].entries()) smoothWay(R, `Rundweg ${i}`);
});
test('Wale schwimmen im Meer', () => { for (const [i, d] of WHALES.entries()) { const R = circle(d, 9); for (let s = 0; s < R.len; s += 4) assert.ok(terrain(R.at(s).d) < 0, `Wal ${i}`); } });
test('Platz auf der Karte: Ort und Blickrichtung stimmen nach dem Biegen', () => {
  for (const R of [...flights([96, -5], [-18, -5]), ...SEEWAYS().hafen]) for (let s = 1; s < R.len - 1; s += 37) {
    const o = R.at(s), m = onMap(o.d, o.t); if (!m) continue;
    const w = dirAt(m.x, m.z), e = .05, { u, v, k } = m, f = [Math.sin(m.turn), Math.cos(m.turn)], x = (u * u + k * v * v) * f[0] + u * v * (1 - k) * f[1], z = u * v * (1 - k) * f[0] + (v * v + k * u * u) * f[1], q = dirAt(m.x + x * e, m.z + z * e), want = toWorld(o.t);
    assert.ok(far(w, toWorld(o.d)) < .01); assert.ok(dot(q.map((n, i) => (n - w[i]) / e * BALL), want) > .97, `Blickrichtung bei ${s}`);
  }
});
