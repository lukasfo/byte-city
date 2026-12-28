// Zertifikate im Vertrieb: jedes wirkt an einer anderen Stelle
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, advance } from '../src/game/world.js';
import { stepSales, salesLoad } from '../src/game/world/sales.js';
import { newTender, resolveTender } from '../src/game/world/market.js';
import { MANAGED, KEYACC, CRM_PACE } from '../src/game/data.js';
import { freshWorld, finiteNumbers } from './helpers.js';

function setup(certs = []) {
  const { W, C } = freshWorld({ bots: 0 });
  W.t += 1000; C.cash = 50000; C.lvl = 10;
  W.contracts = {}; W.managed = {}; W.msOffers = []; W.tenders = [];
  const cu = W.customers.find((x) => x.d === C.d);
  const ct = W.contracts[cu.id] = { co: C.id, fee: 50, sat: 60, since: W.t - 500, care: W.t - KEYACC.after - 1 };
  const e = { id: 9101, name: 'Mia Korn', role: 'sales', skill: 5, claimed: 5, worked: 30, mot: 80, sal: 400, xp: 0, pid: 0, certs };
  C.staff.push(e);
  C.pol.salesFee = false;
  return { W, C, e, cu, ct };
}
// Alle Dienste gebucht: Es gibt nichts mehr zu verkaufen
const soldOut = (W, C, cu) => { W.managed[cu.id] = Object.fromEntries(Object.keys(MANAGED).map((s) => [s, { co: C.id, fee: 10, sat: 75, since: W.t }])); };

test('Key-Account-Manager pflegt eigene Kunden, auch ohne etwas zu verkaufen', () => {
  const plain = setup(['salespro']);
  soldOut(plain.W, plain.C, plain.cu);
  stepSales(plain.W);
  assert.equal(plain.e.tour, undefined, 'ohne Zertifikat kein Besuch');

  const { W, C, e, cu, ct } = setup(['salespro', 'keyacc']);
  soldOut(W, C, cu);
  stepSales(W);
  assert.equal(e.tour?.c, cu.id);
  W.t = e.tour.at; stepSales(W);
  assert.equal(ct.care, W.t, 'zählt als Kundenpflege');
  assert.equal(ct.sat, 60 + KEYACC.sat);
  assert.ok(C.log.some((l) => /gut betreut/.test(l.text)));
  assert.equal(W.msOffers.length, 0);
  assert.deepEqual(finiteNumbers(C), []);
});

test('Key-Account-Manager fährt nicht zu gerade erst gepflegten Kunden und braucht vorher den Vertriebs-Profi', () => {
  const { W, C, e, cu, ct } = setup(['keyacc']);
  soldOut(W, C, cu); ct.care = W.t;
  stepSales(W);
  assert.equal(e.tour, undefined);
  e.certs = [];
  assert.throws(() => act(W, C.id, { type: 'certify', employeeId: e.id, cert: 'keyacc' }), /Vertriebs-Profi/);
});

test('CRM-Spezialist braucht weniger Zeit für Büroarbeit, Besuche dauern gleich lang', () => {
  const { W, C, e } = setup();
  C.pol.autoBid = true; C.salesBids = Array.from({ length: 30 }, () => W.t - 1);
  const before = salesLoad(W, C);
  e.certs = ['crm'];
  const after = salesLoad(W, C);
  assert.ok(Math.abs(after.tasks.bid - before.tasks.bid / CRM_PACE) < 0.11);
  assert.equal(after.tasks.visit, before.tasks.visit);
  e.sickUntil = W.t + 10; // wer nicht da ist, hilft auch nicht
  assert.equal(salesLoad(W, C).tasks.bid, before.tasks.bid);
});

test('Angebots-Experte gewinnt bei sonst gleichen Angeboten öfter', () => {
  const { W, C } = freshWorld();
  const B = Object.values(W.companies).find((x) => x.bot);
  // Rivale als Zwilling der eigenen Firma: Der Unterschied kommt nur vom Zertifikat
  const sales = (certs) => ({ id: 9300, name: 'V', role: 'sales', skill: 5, mot: 80, sal: 300, xp: 0, pid: 0, certs });
  const cu = W.customers.find((x) => x.d === C.d && !W.contracts[x.id] && x.corp == null);
  const wins = (certs) => {
    let n = 0;
    for (let i = 0; i < 600; i++) {
      for (const F of [C, B]) Object.assign(F, { d: C.d, lvl: 10, done: 20, rep: 100, bot: false, projects: [], branches: [], cash: 1e5, rooms: {}, salesOffice: 0 });
      C.staff = [{ id: 1, name: 'A', role: 'tech', skill: 5, mot: 80, sal: 100, xp: 0, pid: 0, certs: [] }, sales(certs)];
      B.staff = [{ id: 2, name: 'B', role: 'tech', skill: 5, mot: 80, sal: 100, xp: 0, pid: 0, certs: [] }, { ...sales([]), id: 9301 }];
      W.tenders = []; W.contracts = {};
      const T = newTender(W, cu, 'stoerung');
      Object.assign(T, { direct: null, quick: false, bids: { [C.id]: { pct: 100, at: W.t }, [B.id]: { pct: 100, at: W.t } } });
      resolveTender(W, T);
      if (C.projects.length) n++;
    }
    return n;
  };
  const without = wins([]), withCert = wins(['bidpro']);
  assert.ok(withCert > without + 40, `${withCert} statt ${without}`);
});

test('Bestandenes Vertriebszertifikat erklärt im Log seine Wirkung', () => {
  const { W, C, e } = setup();
  act(W, C.id, { type: 'certify', employeeId: e.id, cert: 'crm' });
  advance(W, 11);
  assert.ok(e.certs.includes('crm'));
  const l = C.log.find((x) => /hat bestanden: CRM-Spezialist/.test(x.text));
  assert.match(l.text, /Büroarbeit/);
  assert.doesNotMatch(l.text, /Bei diesen Themen/);
});
