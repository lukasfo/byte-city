// Neue Mitarbeiterzertifikate: passende Rollen, Aufträge und Sonderwirkungen
import test from 'node:test';
import assert from 'node:assert/strict';
import { act } from '../src/game/world.js';
import { CERTS, SERVICES, SALES_CERT, ARCH_PACE } from '../src/game/data.js';
import { certPower } from '../src/game/world/core.js';
import { freshWorld } from './helpers.js';

test('Alle neuen Zertifikate passen zu vorhandenen Leistungen und Rollen', () => {
  for (const k of ['kasse1', 'vid1', 'mdm1', 'trainer', 'salespro', 'arch']) {
    const c = CERTS[k];
    assert.ok(c, k);
    for (const s of c.topics) assert.ok(SERVICES[s], `${k}: ${s}`);
    if (!c.topics.length) assert.ok(c.about, `${k} braucht einen eigenen Beschreibungstext`);
  }
  assert.equal(CERTS.arch.need, 'secdev');
  assert.ok(SALES_CERT > 0 && ARCH_PACE > 1);
});

test('Zertifikat wirkt auf seine Aufträge', () => {
  const e = { certs: ['kasse1', 'trainer'] };
  assert.ok(certPower(e, 'stadionkasse') > 0);
  assert.ok(certPower(e, 'kursphish') > 0);
  assert.equal(certPower(e, 'netz'), 0);
});

test('Vertriebler können den Vertriebs-Profi machen, Software-Architekt erst nach Sichere Entwicklung', () => {
  const { W, C } = freshWorld();
  C.cash = 1e5; C.lvl = 30;
  const s = { id: 9901, name: 'Vera', role: 'sales', skill: 5, claimed: 5, worked: 30, sal: 300, mot: 80, pid: 0, certs: [] };
  const d = { id: 9902, name: 'Dirk', role: 'dev', skill: 5, claimed: 5, worked: 30, sal: 300, mot: 80, pid: 0, certs: [] };
  C.staff.push(s, d);
  act(W, C.id, { type: 'certify', employeeId: s.id, cert: 'salespro' });
  assert.equal(s.trainCert, 'salespro');
  assert.throws(() => act(W, C.id, { type: 'certify', employeeId: d.id, cert: 'arch' }));
  d.certs.push('secdev');
  act(W, C.id, { type: 'certify', employeeId: d.id, cert: 'arch' });
  assert.equal(d.trainCert, 'arch');
});
