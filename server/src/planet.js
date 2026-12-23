// Konzept „Planet“ (docs/PLANET.md): Beispielkarte für die Seite /planet. Immer dieselbe frisch erzeugte Stadt,
// keine Daten aus der laufenden Welt. Seite und Karte gibt es nur im Demo-Modus (TEST_TOOLS).
import { generateCity, districtAt, footR, MAP_W, MAP_H } from './game/city.js';

let cached = null;
export function planetMap() {
  if (cached) return cached;
  const c = generateCity(7);
  const districts = {};
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) (districts[districtAt(x, y)] ||= []).push(y * MAP_W + x);
  const names = Object.keys(districts), field = new Array(MAP_W * MAP_H);
  names.forEach((n, i) => { for (const k of districts[n]) field[k] = i; });
  cached = {
    w: MAP_W, h: MAP_H, districts: names, field, roads: c.roads, water: c.water, trees: c.trees.map(([x, y]) => [x, y]),
    houses: c.customers.map((k) => [k.x, k.y, k.scale, footR(k)]), plots: c.plots.map((p) => [p.x, p.y]),
  };
  return cached;
}
