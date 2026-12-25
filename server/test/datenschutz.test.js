// Firmenzertifikat Datenschutz-geprüft: Praxen und Kanzleien bevorzugen zertifizierte Firmen und bleiben ihnen eher treu
import test from 'node:test';
import assert from 'node:assert/strict';
import { act, GameError } from '../src/game/world.js';
import { NICHES, FIRM_CERTS } from '../src/game/data.js';
import { nicheOf, nicheLock, nichePref, nicheKeep, fcOn, fcWhy } from '../src/game/world/core.js';
import { fcGranted } from '../src/game/world/audit.js';
import { freshWorld } from './helpers.js';

const praxis = { name: 'Zahnarztpraxis Reiter', kind: 'house', d: 'stadt', corp: null };
const kanzlei = { name: 'Kurz & Fendt Steuerberater', kind: 'townhouse', d: 'stadt', corp: null };
const baecker = { name: 'Landbäckerei am Mühlbach', kind: 'shop', d: 'dorf', corp: null };

test('Praxen und Kanzleien gehören dazu, andere nicht', () => {
  assert.equal(nicheOf(praxis), 'datenschutz');
  assert.equal(nicheOf(kanzlei), 'datenschutz');
  assert.equal(nicheOf(baecker), null);
});

test('Keine Pflicht, aber Vorteil und Treue mit gültigem Zertifikat', () => {
  const { W, C } = freshWorld();
  assert.equal(nicheLock(C, praxis), '', 'auch ohne Zertifikat darf man bieten');
  assert.equal(nichePref(C, praxis), 0);
  C.staff.push({ id: 9901, name: 'Ber', role: 'berater', skill: 5, sal: 100, certs: ['datev', 'datev2'] });
  C.dsgvo = true; fcGranted(C, W, 'dsgvo');
  assert.ok(fcOn(C, 'dsgvo'));
  assert.equal(nichePref(C, praxis), NICHES.datenschutz.pref);
  assert.equal(nicheKeep(C, kanzlei), NICHES.datenschutz.keep);
  assert.equal(nichePref(C, baecker), 0);
});

test('Eines der beiden Mitarbeiterzertifikate reicht, ohne beide ruht es', () => {
  const { W, C } = freshWorld();
  C.lvl = 20; C.cash = 1e5;
  assert.throws(() => act(W, C.id, { type: 'audit', cert: 'dsgvo' }), (e) => e instanceof GameError && /das Zertifikat DATEV-Experte oder Praxis-IT-Spezialist/.test(e.message));
  C.staff.push({ id: 9902, name: 'Tech', role: 'tech', skill: 5, sal: 100, certs: ['praxis'] });
  act(W, C.id, { type: 'audit', cert: 'dsgvo' });
  assert.ok(C[FIRM_CERTS.dsgvo.run]);
  C[FIRM_CERTS.dsgvo.run] = null; C.dsgvo = true; fcGranted(C, W, 'dsgvo');
  C.staff = C.staff.filter((e) => e.id !== 9902);
  assert.equal(fcOn(C, 'dsgvo'), false);
  assert.match(fcWhy(C, 'dsgvo'), /niemand im Team/);
});
