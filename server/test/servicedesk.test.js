// Servicedesk-Auslastung: überlastet erst, wenn Tickets wirklich auf jemanden warten
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { view } from '../src/game/world.js';
import { supportBalance, deskOver } from '../src/game/world/company.js';
import { salesLoad } from '../src/game/world/sales.js';
import { freshWorld } from './helpers.js';

// Viele Wartungskunden, alle Leute stecken in Projekten, aber kein Ticket ist offen
function setup() {
  const { W, C } = freshWorld();
  W.t += 100;
  W.contracts = {}; W.managed = {}; W.tickets = []; W.tenders = [];
  for (const cu of W.customers.slice(0, 12)) W.contracts[cu.id] = { co: C.id, fee: 50, sat: 95, since: W.t, care: W.t };
  for (const e of C.staff) e.pid = 999;
  C.staff.push({ id: 9201, name: 'Mia Korn', role: 'sales', skill: 5, mot: 80, sal: 400, xp: 0, pid: 0, certs: [] });
  return { W, C };
}

test('alle in Projekten, kein Ticket offen: keine Überlastung', () => {
  const { W, C } = setup();
  const b = supportBalance(W, C);
  assert.ok(b.load > b.cap * 1.4, 'rechnerisch mehr Arbeit als Leute');
  assert.equal(b.queue, 0);
  assert.equal(deskOver(b), false);
  const text = view(W, C.id).me.support;
  assert.doesNotMatch(text, /überlastet|kaum hinterher/);
  assert.match(text, /niemand Zeit für Tickets/);
  assert.equal(salesLoad(W, C).deskBusy, false, 'Vertrieb besucht Kunden weiter');
});

test('wartet ein Ticket auf jemanden, ist der Servicedesk überlastet', () => {
  const { W, C } = setup();
  const cid = Number(Object.keys(W.contracts)[0]);
  W.tickets.push({ id: 1, c: cid, co: C.id, at: W.t, due: W.t + 24, left: 2, work: 2, txt: 'Drucker druckt nicht', who: null, late: 0, sla: false, roles: ['tech', 'desk'] });
  const b = supportBalance(W, C);
  assert.equal(b.queue, 1);
  assert.equal(deskOver(b), true);
  assert.match(view(W, C.id).me.support, /überlastet|kaum hinterher/);
  assert.equal(salesLoad(W, C).deskBusy, true);
});
