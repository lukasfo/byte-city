// Automatik verplant Leute mit passendem Zertifikat bevorzugt für ihre Themen
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planStaff } from '../src/game/world/staff.js';
import { freshWorld } from './helpers.js';

function setup() {
  const { W, C } = freshWorld({ bots: 0 });
  C.pol.autoAssign = true;
  C.staff = [];
  const add = (name, skill, certs = []) => { const e = { id: 9000 + C.staff.length, name, role: 'admin', skill, sal: 100, mot: 90, xp: 0, pid: 0, certs }; C.staff.push(e); return e; };
  const proj = (id, s, due) => { const P = { id, c: W.customers[id % 5].id, s, price: 2000, work: 10, done: 0, due: W.t + due, start: W.t }; C.projects.push(P); return P; };
  return { W, C, add, proj };
}

test('Zertifizierte Person schlägt erfahrenere ohne Zertifikat', () => {
  const { W, C, add, proj } = setup();
  const P = proj(1, 'backup', 30);
  const fix = add('Von Hand', 2); fix.pid = P.id; // von Hand eingeteilt, belegt eine der zwei Stellen
  const pro = add('Erfahren', 10);
  const cert = add('Geschult', 3, ['bk1']);
  planStaff(C, W, true);
  assert.equal(cert.pid, P.id);
  assert.equal(pro.pid, 0);
});

test('Zertifizierte werden für ihr Thema aufgespart', () => {
  const { W, C, add, proj } = setup();
  const cert = add('Geschult', 3, ['datev']);
  const other = add('Anderer', 3);
  const A = proj(1, 'backup', 10); // dringender, aber ohne Zertifikatsbezug
  const B = proj(2, 'datev', 40);
  planStaff(C, W, true);
  assert.equal(cert.pid, B.id);
  assert.equal(other.pid, A.id);
});

test('Frei gewordene zertifizierte Person löst Kollegen ohne Zertifikat ab', () => {
  const { W, C, add, proj } = setup();
  const P = proj(1, 'backup', 30);
  const a = add('Ohne1', 5); const b = add('Ohne2', 5);
  a.pid = P.id; a.auto = true; b.pid = P.id; b.auto = true;
  const cert = add('Geschult', 3, ['bk1']);
  planStaff(C, W, true);
  assert.equal(cert.pid, P.id);
  assert.equal([a, b].filter((e) => e.pid === P.id).length, 1);
});

test('Zertifizierte wechseln zu dem Projekt, das ihr Zertifikat braucht', () => {
  const { W, C, add, proj } = setup();
  const A = proj(1, 'backup', 10);
  const B = proj(2, 'datev', 40);
  const cert = add('Geschult', 3, ['datev']); const x = add('X', 3); const y = add('Y', 3);
  for (const e of [cert, x]) { e.pid = A.id; e.auto = true; }
  y.pid = B.id; y.auto = true;
  planStaff(C, W, true);
  assert.equal(cert.pid, B.id);
  assert.equal(x.pid, A.id);
});
