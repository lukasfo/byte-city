// Überwachungsaudit für Firmenzertifikate
import test from 'node:test';
import assert from 'node:assert/strict';
import { act, view } from '../src/game/world.js';
import { FIRM_CERTS, SURVEIL, KRITIS } from '../src/game/data.js';
import { fcOn, q9, hasIso, kritisLock } from '../src/game/world/core.js';
import { stepSurveil, finishSurveil, findings, fcGranted } from '../src/game/world/audit.js';
import { stepCompany } from '../src/game/world/company.js';
import { freshWorld } from './helpers.js';

// Firma mit ISO 27001 und Security-Zertifikat im Team, frisch zertifiziert
function certified(k = 'iso27001') {
  const { W, C } = freshWorld();
  const A = FIRM_CERTS[k];
  C.lvl = 30; C.cash = 1e5;
  if (A.staff) C.staff.push({ id: 9901, name: 'Sec', role: 'sec', skill: 6, sal: 100, certs: [A.staff] });
  C[A.has] = true; fcGranted(C, W, k);
  return { W, C, A, k };
}
// Überwachungsaudit fällig machen, starten und abschließen
function runSurveil(W, C, k) {
  W.t = C.fcDue[k];
  stepSurveil(C, W);
  assert.ok(C[FIRM_CERTS[k].run]?.surv, 'Überwachungsaudit läuft');
  return finishSurveil(C, W, k);
}

test('Überwachungsaudit ohne Mängel: bestanden, nächstes geplant, Kosten gebucht', () => {
  const { W, C, A, k } = certified();
  C.tk = { done: 20, late: 1 };
  const cash = C.cash;
  assert.equal(runSurveil(W, C, k), true);
  assert.equal(Math.round(cash - C.cash), Math.round(A.price * SURVEIL.share));
  assert.equal(C.fcDue[k], W.t + SURVEIL.every);
  assert.ok(fcOn(C, k));
});

test('Zu viele verspätete Tickets: durchgefallen, Zertifikat ruht, Nachprüfung holt es zurück', () => {
  const { W, C, A, k } = certified();
  C.tk = { done: 0, late: 0 }; fcGranted(C, W, k);
  C.tk = { done: 20, late: 8 };
  assert.equal(runSurveil(W, C, k), false);
  assert.equal(fcOn(C, k), false);
  assert.equal(hasIso(C), false, 'KRITIS-Kunden nehmen kein Angebot mehr an');
  assert.match(kritisLock(C, { name: 'Stadtwerke Test' }), /Überwachungsaudit/);
  assert.ok(view(W, C.id).me.fcerts[k].hold);
  // kein neues Überwachungsaudit, solange es ruht
  W.t += SURVEIL.every * 2; stepSurveil(C, W); assert.equal(C[A.run], null);
  // Nachprüfung: halber Preis, danach gilt es wieder
  const cash = C.cash;
  act(W, C.id, { type: 'audit', cert: k });
  assert.equal(Math.round(cash - C.cash), Math.round(A.price * SURVEIL.redo));
  assert.ok(C[A.run].re);
  C[A.run].end = W.t; C[A.run].redo = true; // Nachprüfung ohne Zufall abschließen
  W.t += 1;
  // Firmen-Takt schließt das Audit ab
  stepCompany(C, W, 1);
  assert.ok(fcOn(C, k), 'gilt wieder');
  assert.equal(C.fcDue[k] > W.t, true);
});

test('Aufgeflogener Hackerangriff: nur Sicherheits-Zertifikate fallen durch', () => {
  const s = certified('iso27001');
  s.C.bustN = 1;
  assert.match(findings(s.C, 'iso27001')[0].join(' '), /Hacken/);
  const q = certified('iso9001');
  q.C.bustN = 1;
  assert.equal(findings(q.C, 'iso9001')[0].length, 0);
});

test('Ruhendes ISO 9001: Kunden sind nicht mehr nachsichtiger', () => {
  const { W, C, k } = certified('iso9001');
  assert.equal(q9(C), 0.75);
  C.incN = (C.incN || 0) + SURVEIL.incidents;
  assert.equal(runSurveil(W, C, k), false);
  assert.equal(q9(C), 1);
});

test('Ältere Zertifikate bekommen ihr erstes Überwachungsaudit mit Vorlauf', () => {
  const { W, C } = freshWorld();
  C.iso9 = true;
  stepSurveil(C, W);
  assert.equal(C.fcDue.iso9001, W.t + SURVEIL.first);
  assert.equal(C.audit9, undefined, 'startet nicht sofort');
  assert.ok(KRITIS.cert);
});
