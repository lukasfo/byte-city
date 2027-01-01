// Spielzeit: aus den Abständen der Abfragen wird die Zeit, die das Spiel offen war
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trackPlay, takePending, dayOf } from '../src/playtime.js';

const T = Date.parse('2030-03-10T12:00:00Z');
const run = (id, from, secs, every, bg) => { for (let s = 0; s <= secs; s += every) trackPlay(id, bg, from + s * 1000); };
const taken = (now) => takePending(now).map(({ open, active }) => ({ open, active }));

test('im Vordergrund zählt die Zeit als offen und aktiv', () => {
  run(1, T, 600, 2, false);
  assert.deepEqual(taken(T), [{ open: 600, active: 600 }]);
  assert.deepEqual(taken(T), [], 'nichts wird doppelt gespeichert');
});

test('ein Hintergrund-Tab zählt nur als offen, auch wenn der Browser ihn bremst', () => {
  run(2, T, 600, 60, true);
  assert.deepEqual(taken(T), [{ open: 600, active: 0 }]);
});

test('Pausen zählen nicht', () => {
  run(3, T, 60, 2, false);
  run(3, T + 3600 * 1000, 60, 2, false);
  assert.deepEqual(taken(T), [{ open: 120, active: 120 }]);
});

test('zwei Tabs gleichzeitig zählen nur einmal', () => {
  for (let s = 0; s <= 600; s++) {
    if (s % 2 === 0) trackPlay(4, false, T + s * 1000);
    if (s % 30 === 1) trackPlay(4, true, T + s * 1000);
  }
  assert.deepEqual(taken(T), [{ open: 600, active: 600 }]);
});

test('der Tag wechselt um Mitternacht deutscher Zeit', () => {
  assert.equal(dayOf(Date.parse('2030-01-10T22:59:00Z')), '2030-01-10');
  assert.equal(dayOf(Date.parse('2030-01-10T23:01:00Z')), '2030-01-11');
  const m = Date.parse('2030-01-10T23:00:00Z');
  run(5, m - 60000, 120, 2, false);
  const rows = takePending(m);
  assert.deepEqual(rows.map((r) => r.day), ['2030-01-10', '2030-01-11']);
  assert.equal(rows[0].open + rows[1].open, 120);
});
