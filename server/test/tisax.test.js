// TISAX: Autoindustrie verlangt das Firmenzertifikat, Volksflitzer zieht zertifizierte Firmen vor
import test from 'node:test';
import assert from 'node:assert/strict';
import { act, GameError } from '../src/game/world.js';
import { NICHES, FIRM_CERTS, CORPS } from '../src/game/data.js';
import { nicheOf, nicheLock, nichePref, certLock, fcOn, fcWhy, marketFee } from '../src/game/world/core.js';
import { fcGranted } from '../src/game/world/audit.js';
import { freshWorld } from './helpers.js';

const zulieferer = { id: -1, name: 'Automobilzulieferer Rieger', kind: 'factory', d: 'industrie', corp: null, services: ['security', 'soc', 'video'] };
const werkstatt = { id: -2, name: 'Kfz-Werkstatt Huber', kind: 'workshop', d: 'dorf', corp: null };

function firm() {
  const { W, C } = freshWorld();
  C.lvl = 40; C.cash = 1e5;
  C.staff.push({ id: 9901, name: 'Sec', role: 'sec', skill: 6, sal: 100, certs: ['secbase', 'security'] });
  return { W, C };
}

test('Zulieferer gehören zur Autoindustrie, Werkstätten nicht', () => {
  assert.equal(nicheOf(zulieferer), 'auto');
  assert.equal(nicheOf(werkstatt), null);
});

test('Ohne TISAX keine Angebote bei Zulieferern, mit TISAX schon', () => {
  const { W, C } = firm();
  assert.match(nicheLock(C, zulieferer), /nur mit Firmen, die TISAX/);
  assert.equal(nicheLock(C, werkstatt), '');
  C.iso = true; fcGranted(C, W, 'iso27001');
  C.tisax = true; fcGranted(C, W, 'tisax');
  assert.equal(certLock(C, zulieferer), '');
  assert.equal(nichePref(C, zulieferer), NICHES.auto.pref);
});

test('TISAX ruht ohne gültiges ISO 27001 und hat dann einen Grund', () => {
  const { W, C } = firm();
  C.tisax = true; fcGranted(C, W, 'tisax');
  assert.equal(fcOn(C, 'tisax'), false);
  assert.match(fcWhy(C, 'tisax'), /ISO 27001/);
  assert.match(nicheLock(C, zulieferer), /ISO 27001/);
});

test('Audit für TISAX braucht ISO 27001', () => {
  const { W, C } = firm();
  assert.throws(() => act(W, C.id, { type: 'audit', cert: 'tisax' }), (e) => e instanceof GameError && /ISO 27001/.test(e.message));
  C.iso = true; fcGranted(C, W, 'iso27001');
  act(W, C.id, { type: 'audit', cert: 'tisax' });
  assert.ok(C[FIRM_CERTS.tisax.run]);
});

test('Konzern mit Autobranche: keine Pflicht, aber Vorteil mit TISAX', () => {
  const { W, C } = firm();
  const cu = { name: 'Volksflitzer Werke', corp: CORPS.findIndex((x) => x.niche === 'auto'), kind: 'factory' };
  assert.equal(nicheOf(cu), 'auto');
  assert.equal(nicheLock(C, cu), '');
  assert.equal(nichePref(C, cu), 0);
  C.iso = true; C.tisax = true; fcGranted(C, W, 'iso27001'); fcGranted(C, W, 'tisax');
  assert.equal(nichePref(C, cu), NICHES.auto.pref);
});

test('Zulieferer zahlen für Wartung mehr', () => {
  const a = marketFee({ ...zulieferer, size: 3, seats: 60 }), b = marketFee({ ...zulieferer, name: 'Stahlwerk Nord', size: 3, seats: 60 });
  assert.ok(a > b, `${a} > ${b}`);
});
