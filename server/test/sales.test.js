// Vertrieb: Kundenbesuche mit Managed-Services-Angeboten und automatisches Bieten nur mit Vertrieb
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, view } from '../src/game/world.js';
import { stepSales, SALES_COOL, salesLoad, SALES_DAY } from '../src/game/world/sales.js';
import { newTender } from '../src/game/world/market.js';
import { ticketWorkers } from '../src/game/world/company.js';
import { freshWorld, finiteNumbers } from './helpers.js';

function setup() {
  const { W, C } = freshWorld();
  W.t += 100; C.cash = 50000; C.lvl = 10; // ab Stufe 3 gibt es Managed Services, die der Vertrieb anbieten kann
  W.contracts = {}; W.managed = {}; W.msOffers = []; W.tenders = [];
  const near = W.customers.filter((cu) => cu.d === C.d);
  for (const cu of near.slice(0, 3)) W.contracts[cu.id] = { co: C.id, fee: 50, sat: 80, since: W.t, care: W.t };
  const e = { id: 9101, name: 'Mia Korn', role: 'sales', skill: 5, mot: 80, sal: 400, xp: 0, pid: 0, certs: [] };
  C.staff.push(e);
  return { W, C, e, near };
}

test('Vertrieb fährt zu einem eigenen Kunden und bietet dort einen Managed Service an', () => {
  const { W, C, e, near } = setup();
  stepSales(W);
  assert.ok(e.tour, 'Vertrieb ist unterwegs');
  assert.ok(near.slice(0, 3).some((cu) => cu.id === e.tour.c));
  assert.ok(e.busyUntil > W.t);
  const v = view(W, C.id);
  assert.ok(v.activity.trips.some((t) => t.kind === 'sales' && t.mine), 'Wagen auf der Karte');
  assert.ok(v.me.staff.find((x) => x.id === e.id).tour);
  const target = e.tour.c;
  W.t = e.tour.at; stepSales(W);
  assert.equal(e.tour, undefined);
  const O = W.msOffers.find((x) => x.c === target && x.co === C.id);
  assert.ok(O, 'Angebot liegt beim Kunden');
  assert.equal(O.sales, 5);
  assert.equal(O.pct, 100);
  assert.ok(C.log.some((l) => /Vertrieb: Mia Korn war bei/.test(l.text)));
  // Derselbe Kunde kommt frühestens nach einer Woche wieder dran
  assert.ok(W.salesSeen[`${target}:${C.id}`] + SALES_COOL > W.t);
  assert.deepEqual(finiteNumbers(C), []);
});

test('Vertrieb besucht keinen Kunden zweimal in der Woche und lässt sich abschalten', () => {
  const { W, C, e } = setup();
  const seen = new Set();
  for (let i = 0; i < 3; i++) { stepSales(W); assert.ok(e.tour); seen.add(e.tour.c); W.t = e.tour.at; stepSales(W); W.t = e.salesNext; }
  assert.equal(seen.size, 3, 'drei verschiedene Kunden');
  stepSales(W); assert.equal(e.tour, undefined, 'alle Kunden waren gerade dran');
  W.t += SALES_COOL; C.pol.sales = false; e.salesNext = 0;
  stepSales(W); assert.equal(e.tour, undefined, 'abgeschaltet');
  act(W, C.id, { type: 'policy', policy: { sales: true, msPct: 123 } });
  assert.equal(C.pol.msPct, 125);
  stepSales(W); assert.ok(e.tour);
});

test('unzufriedene Kunden der Konkurrenz werden besucht, zufriedene nicht', () => {
  const { W, C, e, near } = setup();
  const B = Object.values(W.companies).find((x) => x.bot);
  W.contracts = {};
  const [happy, sad] = near;
  W.contracts[happy.id] = { co: B.id, fee: 50, sat: 80, since: W.t, care: W.t };
  W.contracts[sad.id] = { co: B.id, fee: 50, sat: 30, since: W.t, care: W.t };
  C.pol.salesRivals = false; stepSales(W); assert.equal(e.tour, undefined);
  C.pol.salesRivals = true; e.salesNext = 0; stepSales(W);
  assert.equal(e.tour?.c, sad.id);
  assert.ok(C.log.some((l) => /unzufrieden/.test(l.text)));
});

test('Vertrieb arbeitet nicht an Projekten oder Tickets', () => {
  const { W, C, e } = setup();
  assert.ok(!ticketWorkers(C, W).includes(e));
  C.projects.push({ id: 777, c: W.customers[0].id, s: 'stoerung', work: 4, done: 0, due: W.t + 48, bud: 300 });
  assert.throws(() => act(W, C.id, { type: 'assign', employeeId: e.id, projectId: 777 }), /Vertrieb/);
});

test('automatisch geboten wird nur mit jemandem im Vertrieb', () => {
  const { W, C, e } = setup();
  C.pol.autoBid = true; C.pol.onlyFree = false; C.pol.areas = [];
  C.staff = C.staff.filter((x) => x !== e);
  const cu = W.customers.find((x) => x.d === C.d && !W.contracts[x.id]);
  const T1 = newTender(W, cu, 'stoerung');
  advance(W, 0.2);
  assert.equal(T1.bids[C.id], undefined, 'ohne Vertrieb kein automatisches Angebot');
  C.staff.push(e);
  advance(W, 0.2);
  assert.ok(T1.bids[C.id], 'mit Vertrieb bietet die Richtlinie');
});

test('Auslastung des Vertriebs: Arbeit gegen Zeit, Büroarbeit bremst Besuche', () => {
  const { W, C, e, near } = setup();
  const v0 = view(W, C.id).me.salesLoad;
  assert.equal(v0.team, 1); assert.equal(v0.have, SALES_DAY);
  assert.ok(v0.need > 0 && v0.need < v0.have, 'drei Kunden schafft eine Person locker');
  assert.ok(v0.tasks.visit > 0 && v0.tasks.bill > 0);
  // ohne Vertrieb gibt es keine Anzeige
  C.staff = C.staff.filter((x) => x !== e);
  assert.equal(view(W, C.id).me.salesLoad, null);
  C.staff.push(e);
  // viele Angebote: überlastet, nach einem Besuch dauert es länger bis zum nächsten
  stepSales(W); W.t = e.tour.at; stepSales(W);
  const quick = e.salesNext - W.t;
  C.pol.autoBid = true; C.salesBids = Array.from({ length: 50 }, (_, i) => W.t - i * 0.5); // viele automatische Angebote
  const L = salesLoad(W, C);
  assert.ok(L.need > L.have, 'überlastet');
  assert.ok(L.tasks.bid > 0);
  W.salesSeen = {}; e.salesNext = 0; stepSales(W); W.t = e.tour.at; stepSales(W);
  assert.ok(e.salesNext - W.t > quick, 'Büroarbeit verlängert die Pause');
  assert.equal(salesLoad(W, C).week.visits, 2);
  assert.ok(near.length);
  assert.deepEqual(finiteNumbers(C), []);
});

test('Vertriebsbüro: Plätze nur für den Vertrieb, Ausbau in Stufen, Miete pro Tag', async () => {
  const { W, C } = setup();
  const { seatFree, maxStaff, dailyCost } = await import('../src/game/world/core.js');
  const { SALES_OFFICE } = await import('../src/game/data.js');
  C.lvl = 30; C.cash = 1e6;
  // Büro voll machen
  while (seatFree(C, 'tech')) C.staff.push({ id: 9200 + C.staff.length, name: 'X', role: 'tech', skill: 3, mot: 80, sal: 100, xp: 0, pid: 0, certs: [] });
  assert.equal(seatFree(C, 'sales'), false);
  const before = dailyCost(C), max0 = maxStaff(C);
  act(W, C.id, { type: 'salesoffice' });
  assert.equal(C.salesOffice, 1);
  assert.equal(maxStaff(C), max0 + SALES_OFFICE[1].seats);
  assert.equal(dailyCost(C), before + SALES_OFFICE[1].rent);
  // Die Person im Vertrieb zieht ins Vertriebsbüro, im Büro wird ein Platz frei
  assert.equal(seatFree(C, 'tech'), true);
  C.staff.push({ id: 9300, name: 'Y', role: 'tech', skill: 3, mot: 80, sal: 100, xp: 0, pid: 0, certs: [] });
  assert.equal(seatFree(C, 'tech'), false);
  assert.equal(seatFree(C, 'sales'), false);
  act(W, C.id, { type: 'salesoffice' });
  assert.equal(C.salesOffice, 2);
  assert.equal(seatFree(C, 'sales'), true, 'zweiter Platz im Vertriebsbüro');
  assert.equal(seatFree(C, 'tech'), false, 'aber nur für den Vertrieb');
  assert.throws(() => act(W, C.id, { type: 'salesoffice' }), /ab Stufe/);
  assert.equal(view(W, C.id).me.salesOffice.seats, SALES_OFFICE[2].seats);
});

test('altes Vertriebsbüro aus den Räumen wird Stufe 1', () => {
  const { W, C } = setup();
  C.rooms.vertrieb = true; delete W.salesOffice1;
  advance(W, 0.1);
  assert.equal(C.rooms.vertrieb, undefined);
  assert.equal(C.salesOffice, 1);
  assert.ok(C.log.some((l) => /Vertriebsbüro findest du jetzt/.test(l.text)));
});

test('neuer Wartungsvertrag startet beim üblichen Preis, alte Billigverträge werden angehoben', async () => {
  const { marketFee } = await import('../src/game/world/core.js');
  const { CT_FEE_MIN } = await import('../src/game/world/staff.js');
  const { W, C, near } = setup();
  const cu = near[0], m = marketFee(cu);
  W.contracts[cu.id].fee = Math.round(m * 0.3);
  const cu2 = near[1], m2 = marketFee(cu2); W.contracts[cu2.id].fee = m2; // schon fair, bleibt
  delete W.ctFeeFix; advance(W, 0.1);
  assert.ok(W.contracts[cu.id].fee >= Math.round(m * 0.85 / 5) * 5, `angehoben: ${W.contracts[cu.id].fee} bei üblich ${m}`); // auf 5 gerundet
  // Bekommt der Kunde im selben Takt zufällig neue Bedürfnisse, ändert sich sein üblicher Preis. Dann gilt nur: nicht gesenkt.
  if (marketFee(cu2) === m2) assert.equal(W.contracts[cu2.id].fee, m2); else assert.ok(W.contracts[cu2.id].fee >= m2);
  assert.ok(C.log.some((l) => /Nachverhandelt/.test(l.text)));
  // Kleines Projekt mit 60 % geboten: Vertrag trotzdem beim unteren Rand, nicht beim Projektpreis
  const { finishProject } = await import('../src/game/world/staff.js');
  const cu3 = W.customers.find((x) => !W.contracts[x.id] && x.corp == null && x.services.length);
  const P = { id: 77001, c: cu3.id, s: cu3.services[0], price: 300, work: 1, done: 1, due: W.t + 5, late: false, start: W.t, pct: 60 };
  C.projects.push(P); finishProject(C, W, P);
  const f = W.contracts[cu3.id].fee, m3 = marketFee(cu3);
  assert.ok(f >= m3 * CT_FEE_MIN - 5 && f <= m3 + 5, `${f} bei üblich ${m3}`);
});

test('Vertrieb passt beim Besuch zu teure und viel zu günstige Wartungspreise an', async () => {
  const { marketFee } = await import('../src/game/world/core.js');
  const { W, C, e, near } = setup();
  const [a, b, c] = near, ma = marketFee(a), mb = marketFee(b);
  W.contracts[a.id].fee = Math.round(ma * 1.4); W.contracts[b.id].fee = Math.round(mb * 0.4); W.contracts[c.id].fee = marketFee(c);
  const satA = W.contracts[a.id].sat;
  for (let i = 0; i < 3; i++) { stepSales(W); if (!e.tour) break; W.t = e.tour.at; stepSales(W); W.t = e.salesNext; }
  assert.ok(Math.abs(W.contracts[a.id].fee - ma) <= 5, 'zu teuer: auf üblich gesenkt');
  assert.ok(W.contracts[a.id].sat > satA, 'Kunde freut sich');
  assert.ok(W.contracts[b.id].fee >= mb * 0.85, 'zu billig: angehoben');
  assert.equal(W.contracts[c.id].fee, marketFee(c), 'fairer Preis bleibt');
  assert.ok(C.log.some((l) => /fand die Wartung zu teuer/.test(l.text)));
  // abschaltbar
  W.contracts[a.id].fee = Math.round(ma * 1.4); W.salesSeen = {}; e.salesNext = 0; C.pol.salesFee = false;
  for (let i = 0; i < 3; i++) { stepSales(W); if (!e.tour) break; W.t = e.tour.at; stepSales(W); W.t = e.salesNext; }
  assert.equal(W.contracts[a.id].fee, Math.round(ma * 1.4));
});
