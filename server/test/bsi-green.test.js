// Firmenzertifikate BSI IT-Grundschutz und Green IT
import test from 'node:test';
import assert from 'node:assert/strict';
import { act } from '../src/game/world.js';
import { NICHES, RZ, GREEN } from '../src/game/data.js';
import { nicheOf, nicheLock, nichePref, nicheKeep, rzRent, fcOn } from '../src/game/world/core.js';
import { fcGranted } from '../src/game/world/audit.js';
import { freshWorld } from './helpers.js';

const cu = (name, kind) => ({ name, kind, corp: null });

test('Wer zu welcher Branche gehört', () => {
  assert.equal(nicheOf(cu('Grundschule Am Park', 'school')), 'public');
  assert.equal(nicheOf(cu('Stadtwerke Nord', 'office')), 'public');
  assert.equal(nicheOf(cu('Rathaus Funkelfurt', 'cityhall')), 'public');
  assert.equal(nicheOf(cu('Fahrschule Vollgas', 'shop')), null, 'private Schulen nicht');
  assert.equal(nicheOf(cu('Bioladen Löwenzahn', 'shop')), 'green');
  assert.equal(nicheOf(cu('Fernblick Solar', 'factory')), 'green');
  assert.equal(nicheOf(cu('Biotech Keimzelle', 'office')), null, 'Biotech ist kein Bioladen');
});

test('BSI: keine Pflicht, aber Vorteil und Treue; braucht Security-Grundlagen', () => {
  const { W, C } = freshWorld();
  C.lvl = 30; C.cash = 1e5;
  const s = cu('Gymnasium Süd', 'school');
  assert.equal(nicheLock(C, s), '');
  assert.equal(nichePref(C, s), 0);
  assert.throws(() => act(W, C.id, { type: 'audit', cert: 'bsi' }), /Security-Grundlagen/);
  C.staff.push({ id: 9901, name: 'Sam', role: 'sec', skill: 5, sal: 200, mot: 80, pid: 0, certs: ['secbase'] });
  act(W, C.id, { type: 'audit', cert: 'bsi' });
  C.auditB = null; C.bsi = true; fcGranted(C, W, 'bsi');
  assert.ok(fcOn(C, 'bsi'));
  assert.equal(nichePref(C, s), NICHES.public.pref);
  assert.equal(nicheKeep(C, s), NICHES.public.keep);
});

test('Green IT: Rechenzentrum kostet weniger', () => {
  const { W, C } = freshWorld();
  C.rz = { d: 'industrie', start: 0, until: 0 };
  const full = rzRent(C);
  assert.equal(full, RZ.rent);
  C.green = true; fcGranted(C, W, 'green');
  assert.equal(rzRent(C), Math.round(RZ.rent * GREEN.rz));
});
