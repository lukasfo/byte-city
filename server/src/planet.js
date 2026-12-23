// Konzept „Planet“ (docs/PLANET.md): Beispielstadt für die Seite /planet. Eine frisch erzeugte Welt mit Computer-Firmen,
// keine Daten aus der laufenden Welt. Seite und Karte gibt es nur im Demo-Modus (TEST_TOOLS).
import { createWorld, advance, tvView } from './game/world.js';

let cached = null;
export function planetMap() {
  if (cached) return cached;
  const W = createWorld({ bots: 3 });
  advance(W, 1);
  const v = tvView(W);
  cached = {
    map: v.map,
    customers: v.customers.map(({ id, name, x, y, kind, look, seats }) => ({ id, name, x, y, kind, look, seats })),
    // Zum Ansehen sind die Firmen unterschiedlich weit ausgebaut
    firms: v.firms.map(({ id, name, color, x, y }, i) => ({ id, name, color, x, y, stage: 5 - i % 5 })),
  };
  return cached;
}
