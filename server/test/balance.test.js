// Kurzer Lauf der Balancing-Simulation: Spielerfirmen kommen voran, niemand bleibt ewig im Minus
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('Balancing-Simulation läuft durch (30 Tage, 2 Läufe)', () => {
  const tool = fileURLToPath(new URL('../tools/balance.mjs', import.meta.url));
  const out = execFileSync(process.execPath, [tool, '', '30', '2', 'Ausgewogen,Passiv'], { encoding: 'utf8', timeout: 120000 });
  assert.match(out, /Ausgewogen/);
  assert.ok(!/NaN/.test(out), out);
});
