// Gemeinsame Hilfen für die Tests: eine frische Welt mit einer Spielerfirma
import { createWorld, addCompany } from '../src/game/world.js';

export function freshWorld({ bots = 3 } = {}) {
  const W = createWorld({ bots });
  const C = addCompany(W, { userId: 1, name: 'Testfirma' });
  return { W, C };
}

// Alle Zahlen im Firmenzustand müssen endlich sein (NaN schaltet sonst Geldprüfungen aus)
export function finiteNumbers(obj, path = '', out = []) {
  if (typeof obj === 'number' && !Number.isFinite(obj) && obj !== Infinity) out.push(path);
  else if (obj && typeof obj === 'object') for (const [k, v] of Object.entries(obj)) finiteNumbers(v, `${path}.${k}`, out);
  return out;
}
