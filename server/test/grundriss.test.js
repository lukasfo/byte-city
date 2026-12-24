// Grundriss der Städte (2.0.14): lockere Straßen in Funkelfurt, neuer Plan für Salzhafen, alte Spielstände ziehen mit um
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advance } from '../src/game/world.js';
import { gridTiles, roadTiles, lakeTiles, portLots, districtAt, footR } from '../src/game/city.js';
import { replan } from '../src/game/world/sim.js';
import { atPort } from '../src/game/world/core.js';
import { portAt, PORT, PORT_DISTRICTS } from '../public/js/port-karte.js';
import { LINKS } from '../public/js/dorf-karte.js';
import { freshWorld } from './helpers.js';

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const reach = (tiles) => { const all = new Set(tiles.map(String)), first = [...all][0], seen = new Set([first]), todo = [first]; while (todo.length) { const [x, y] = todo.pop().split(',').map(Number); for (const [a, b] of SIDES) { const k = `${x + a},${y + b}`; if (all.has(k) && !seen.has(k)) { seen.add(k); todo.push(k); } } } return [seen.size, all.size]; };
// Längste gerade Straße, waagerecht oder senkrecht
const longest = (tiles) => { const s = new Set(tiles.map(String)); let best = 0; for (const [x, y] of tiles) for (const [a, b] of [[1, 0], [0, 1]]) { let n = 1; while (s.has(`${x + a * n},${y + b * n}`)) n++; best = Math.max(best, n); } return best; };

test('Funkelfurts Straßen hängen zusammen, laufen nie durch den See und sind kürzer als im alten Raster', () => {
  const [a, b] = reach(roadTiles()); assert.equal(a, b);
  const lake = new Set(lakeTiles().map(String)); assert.ok(roadTiles().every((p) => !lake.has(String(p))));
  assert.ok(longest(roadTiles()) < 30, 'keine Straße läuft schnurgerade durch die ganze Stadt');
  for (const k of LINKS.map((l) => l.a).filter(([, y]) => y < 64)) assert.ok(roadTiles().some((p) => String(p) === String(k)), `Tor ${k}`);
});

test('Eine alte Welt zieht um: niemand steht auf Straße oder Wasser, alle bleiben im Stadtteil und an einer Straße', () => {
  for (let run = 0; run < 6; run++) {
    const { W, C } = freshWorld(); advance(W, .1);
    // Stand vor dem Umbau: altes Raster, am Hafen stehen Kunden und eine Firma auf Feldern, die heute Wasser oder Straße sind
    const nbg = [[3, 3], [4, 3], [5, 3]].filter(([x, y]) => ![...W.customers, ...W.plots].some((c) => c.x === x && c.y === y)); // Stichstraße eines Neubaugebiets
    W.map.roads = [...gridTiles(), ...nbg]; delete W.newPlan;
    const old = []; for (let y = PORT.y0; y < PORT.y0 + PORT.h; y++) for (let x = PORT.x0; x < PORT.x0 + PORT.w; x++) if (portAt(x, y) !== '.') old.push([x, y]);
    const port = W.customers.filter(atPort); port.forEach((c, i) => { if (i % 2) return; const p = old.filter(([x, y]) => districtAt(x, y) === c.d)[(i * 37 + run * 11) % 60]; if (p) [c.x, c.y] = p; });
    const plot = W.plots.find(atPort), bad = old.find(([x, y]) => districtAt(x, y) === plot.d && !port.some((c) => c.x === x && c.y === y)); [plot.x, plot.y] = bad; Object.assign(C, { x: plot.x, y: plot.y, d: plot.d });
    const before = W.customers.map((c) => [c.id, c.name, c.d]), city = W.customers.filter((c) => !atPort(c)).map((c) => [c.id, c.x, c.y]);
    advance(W, .01);
    assert.ok(W.newPlan);
    assert.deepEqual(W.customers.slice(0, before.length).map((c) => [c.id, c.name, c.d]), before);
    assert.deepEqual(W.customers.slice(0, before.length).filter((c) => !atPort(c)).map((c) => [c.id, c.x, c.y]), city, 'in Funkelfurt zieht niemand um');
    for (const d of PORT_DISTRICTS) { const good = new Set(portLots(d).map(String)); for (const c of [...W.customers, ...W.plots].filter((c) => c.d === d)) assert.ok(good.has(`${c.x},${c.y}`), `${c.name || 'Grundstück'} ${c.x},${c.y}`); }
    assert.deepEqual([C.x, C.y], [plot.x, plot.y], 'Firma und Grundstück ziehen gemeinsam um');
    const spots = [...W.customers, ...W.plots].map((c) => `${c.x},${c.y}`); assert.equal(new Set(spots).size, spots.length, 'nie zwei auf einem Feld');
    const road = new Set(W.map.roads.map(String)), [a, b] = reach(W.map.roads); assert.ok(nbg.every((p) => road.has(String(p))), 'Neubaugebiet bleibt'); assert.equal(a, b, 'alle Straßen hängen zusammen'); assert.ok(longest(W.map.roads) < 30, 'neuer Plan statt Raster');
    for (const c of W.customers.filter((q) => !atPort(q) && q.d !== 'doerfer' && q.y >= 0)) {
      const r = footR(c); let near = false; for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) { const on = road.has(`${c.x + x},${c.y + y}`); if (Math.max(Math.abs(x), Math.abs(y)) <= r) assert.ok(!on, `${c.name}: Straße durchs Haus`); else if (on) near = true; }
      if (r < 2) assert.ok(near, `${c.name} hat eine Straße`);
    }
    const now = JSON.stringify([W.customers.map((c) => [c.x, c.y]), W.plots]); replan(W); assert.equal(JSON.stringify([W.customers.map((c) => [c.x, c.y]), W.plots]), now, 'ein zweiter Umbau ändert nichts');
  }
});
