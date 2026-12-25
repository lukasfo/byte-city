// Mittelstandspartner: nur für kleine Firmen, kleine Kunden bevorzugen sie
import test from 'node:test';
import assert from 'node:assert/strict';
import { act } from '../src/game/world.js';
import { MSP } from '../src/game/data.js';
import { fcOn, fcWhy, mspPref, mspKeep, seated } from '../src/game/world/core.js';
import { fcGranted, stepSurveil } from '../src/game/world/audit.js';
import { freshWorld } from './helpers.js';

const small = { name: 'Bäckerei Korn', kind: 'shop', corp: null, size: 1, scale: 1 };
const big = { name: 'Maschinenbau Groß', kind: 'factory', corp: null, size: 3, scale: 3 };
const fill = (C, n) => { let id = 97000; while (seated(C).length < n) C.staff.push({ id: id++, name: 'X', role: 'tech', skill: 3, sal: 100, mot: 70, pid: 0, certs: [] }); };

test('Kleine Firma bekommt das Siegel, kleine Kunden ziehen sie vor, große nicht', () => {
  const { W, C } = freshWorld();
  C.lvl = 20; C.cash = 1e5;
  act(W, C.id, { type: 'audit', cert: 'msp' });
  C.auditM = null; C.msp = true; fcGranted(C, W, 'msp');
  assert.ok(fcOn(C, 'msp'));
  assert.equal(mspPref(C, small), MSP.pref);
  assert.equal(mspKeep(C, small), MSP.keep);
  assert.equal(mspPref(C, big), 0);
});

test('Zu groß: kein Audit, und wer wächst, verliert das Siegel; Leihkräfte zählen nicht', () => {
  const { W, C } = freshWorld();
  C.lvl = 20; C.cash = 1e5;
  fill(C, MSP.staff + 1);
  assert.throws(() => act(W, C.id, { type: 'audit', cert: 'msp' }), /nur für kleine Firmen/);
  C.staff = C.staff.slice(0, MSP.staff);
  C.staff.push({ id: 96000, name: 'Leih', role: 'tech', skill: 4, sal: 900, mot: 75, pid: 0, certs: [], temp: { until: W.t + 48 } });
  C.msp = true; fcGranted(C, W, 'msp');
  stepSurveil(C, W);
  assert.ok(C.msp, 'Leihkraft zählt nicht');
  fill(C, MSP.staff + 1);
  assert.match(fcWhy(C, 'msp'), /mehr als 8 eigene Leute/, 'bis zur Prüfung ruht es mit Begründung');
  stepSurveil(C, W);
  assert.equal(C.msp, false, 'Siegel weg');
  assert.ok(C.log.some((l) => /Siegel ist weg/.test(l.text)));
});
