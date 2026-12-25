// Vorschau beim Bieten: passt der Auftrag noch ins Team? Dazu Servicedesk-Empfehlung und Hinweise beim Aufstieg
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { view, act } from '../src/game/world.js';
import { bidLoad } from '../src/game/world/capacity.js';
import { projectWork, projectHours } from '../src/game/world/market.js';
import { deskAdvice } from '../src/game/world/company.js';
import { checkLevel } from '../src/game/world/staff.js';
import { freshWorld } from './helpers.js';

function setup() {
  const { W, C } = freshWorld({ bots: 0 });
  W.t += 100; W.tenders = []; W.tickets = []; W.event = null; C.lvl = 20; C.projects = [];
  const cus = W.customers.filter((c) => c.d === 'dorf' && c.corp == null);
  const tender = (i) => { const T = { id: 5000 + i, c: cus[i].id, s: 'arbeitsplatz', bud: 1000, end: W.t + 10, bids: {} }; W.tenders.push(T); return T; };
  return { W, C, tender };
}
const lv = (C, W, T) => bidLoad(C, W, T).pkg.premium;

test('freies Team: Auftrag passt', () => {
  const { W, C, tender } = setup();
  assert.equal(lv(C, W, tender(0)), 'ok');
});

test('viele offene Angebote für dieselben Leute: es wird knapp, bieten geht trotzdem', () => {
  const { W, C, tender } = setup();
  const T = tender(0);
  for (let i = 1; i <= 4; i++) tender(i).bids[C.id] = { pct: 90 };
  assert.equal(lv(C, W, T), 'tight');
  assert.equal(bidLoad(C, W, T).bids, 4);
  act(W, C.id, { type: 'bid', tenderId: T.id, pct: 90 });
  assert.equal(T.bids[C.id].pct, 90);
  assert.equal(bidLoad(C, W, T).bids, 4, 'das eigene Angebot zählt nicht als weiteres');
});

test('lange laufendes Projekt: Team ist ausgelastet', () => {
  const { W, C, tender } = setup();
  const T = tender(0);
  C.projects.push({ id: 77, c: T.c, s: 'arbeitsplatz', price: 1000, work: 500, done: 0, due: W.t + 700, start: W.t });
  C.staff[0].pid = 77;
  assert.equal(lv(C, W, T), 'over');
});

test('keine Aussage ohne passende Leute, Ansicht liefert den Hinweis mit', () => {
  const { W, C, tender } = setup();
  const T = tender(0);
  assert.equal(view(W, C.id).tenders.find((x) => x.id === T.id).load.pkg.premium, 'ok');
  C.staff[0].role = 'sales';
  assert.equal(bidLoad(C, W, T), null);
});

test('Frist und Arbeit: unter Stufe 20 ist mehr Zeit', () => {
  const { W, C, tender } = setup();
  const work = projectWork(W, tender(0));
  assert.ok(work > 0);
  assert.ok(projectHours({ ...C, lvl: 1 }, work) > projectHours(C, work));
});

test('Servicedesk-Empfehlung nur bei Überlastung, passend zu den wartenden Tickets', () => {
  const { W, C } = setup();
  W.contracts = {}; W.managed = {};
  assert.deepEqual(deskAdvice(W, C), { need: 0, have: 0 });
  for (const cu of W.customers) W.contracts[cu.id] = { co: C.id, fee: 50, sat: 90, since: W.t, care: W.t };
  for (const e of C.staff) e.pid = 999;
  assert.deepEqual(deskAdvice(W, C), { need: 0, have: 0 }, 'viel Arbeit, aber kein Ticket wartet');
  const wait = (i) => W.tickets.push({ id: 100 + i, c: W.customers[i].id, co: C.id, at: W.t, due: W.t + 24, left: 2, work: 2, txt: 'Drucker druckt nicht', who: null, late: 0, roles: ['tech', 'desk'] });
  wait(0);
  assert.deepEqual(deskAdvice(W, C), { need: 1, have: 0 }, 'ein Ticket wartet: eine Person reicht');
  wait(1);
  assert.deepEqual(deskAdvice(W, C), { need: 2, have: 0 });
});

test('Servicedesk-Empfehlung widerspricht nicht dem Text „kommt locker hinterher“', () => {
  const { W, C } = setup();
  W.contracts = {}; W.managed = {};
  for (const cu of W.customers.slice(0, 40)) W.contracts[cu.id] = { co: C.id, fee: 50, sat: 90, since: W.t, care: W.t };
  for (let i = 0; i < 20; i++) C.staff.push({ id: 9300 + i, name: `Kim ${i}`, role: i < 2 ? 'desk' : 'tech', skill: 8, mot: 80, sal: 400, xp: 0, pid: 0, certs: [] });
  W.tickets.push({ id: 100, c: W.customers[0].id, co: C.id, at: W.t, due: W.t + 24, left: 2, work: 2, txt: 'Drucker druckt nicht', who: null, late: 0, roles: ['tech', 'desk'] });
  const { support, desk } = view(W, C.id).me;
  assert.match(support, /locker hinterher/);
  assert.deepEqual(desk, { need: 2, have: 2 });
});

test('Aufstieg auf Stufe 30 sagt, welche Aufträge wegfallen', () => {
  const { W, C } = setup();
  C.rep = 500; C.earned = 30000;
  checkLevel(C, W);
  assert.equal(C.lvl, 30);
  assert.ok(C.log.some((l) => /Kleine Aufträge im Dorf und im Weiler/.test(l.text)));
});

test('Oberfläche: Hinweistexte zu Auslastung, Servicedesk und Aufstieg', () => {
  const app = readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');
  const part = (name) => { const i = app.indexOf(`  function ${name}(`), j = app.indexOf('\n  }\n', i); assert.ok(i >= 0 && j > i, name); return app.slice(i, j + 5); };
  const ui = Function(`${['bidLoadLine', 'deskLine', 'levelNote'].map(part).join('\n')} return { bidLoadLine, deskLine, levelNote };`)();
  const line = (l, bids = 1) => ui.bidLoadLine({ load: { bids, pkg: { premium: l } } }, 'premium');
  assert.match(line('ok'), /rechtzeitig/);
  assert.match(line('tight', 3), /deine 3 anderen offenen Angebote/);
  assert.match(line('over'), /ausgelastet/);
  assert.equal(ui.bidLoadLine({ load: null }, 'premium'), '');
  assert.match(ui.deskLine({ contracts: 20, desk: { need: 2, have: 1 } }), /etwa 2 Leute.*Du hast eine Person\./);
  assert.equal(ui.deskLine({ contracts: 20, desk: { need: 1, have: 1 } }), '');
  assert.match(ui.levelNote({ lvl: 29 }), /Dorf/);
  assert.equal(ui.levelNote({ lvl: 30 }), '');
});
