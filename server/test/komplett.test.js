// Komplettangebot „Alles aus einer Hand“ und Komplettkunden
import test from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, view } from '../src/game/world.js';
import { FULL } from '../src/game/data.js';
import { addCompany, PROTECT_HOURS } from '../src/game/world/core.js';
import { msFee, msSatBonus } from '../src/game/world/market.js';
import { ticketBill } from '../src/game/world/company.js';
import { foreignMs, fullBlock, fullChance, isFull, stepFull } from '../src/game/world/komplett.js';
import { freshWorld, finiteNumbers } from './helpers.js';

const S = ['av', 'patch', 'backup', 'firewall'];
const staff = () => ['tech', 'admin', 'sec', 'desk', 'berater'].map((role, i) => ({ id: 97000 + i, name: `P${i}`, role, skill: 7, sal: 400, mot: 80, pid: 0, certs: [], worked: 100 }));
const setup = (list = S, rivalSat = 70) => {
  const { W, C } = freshWorld();
  C.lvl = 4; C.cash = 1e5; C.staff.push(...staff());
  const R = addCompany(W, { userId: 501, name: 'Rivale' });
  R.staff.push(...staff().map((e) => ({ ...e, id: e.id + 100 })));
  W.t += PROTECT_HOURS + 1;
  const cu = W.customers.find((c) => c.kind === 'townhouse' && c.corp == null);
  W.contracts[cu.id] = { co: C.id, fee: 30, sat: 90, since: 0, care: W.t };
  W.managed = { [cu.id]: Object.fromEntries(list.map((s) => [s, { co: R.id, fee: msFee(cu, s), sat: rivalSat, since: 0 }])) };
  return { W, C, R, cu };
};
const offer = (W, C, cu, pct = 90) => act(W, C.id, { type: 'fullOffer', customerId: cu.id, pct });
const answer = (W) => { W.t = Math.max(W.t, ...W.fullOffers.map((O) => O.at)); stepFull(W); };
// Zufall: mehrere Welten, bis das gewünschte Ergebnis kommt
const until = (want, ...args) => {
  for (let i = 0; i < 300; i++) {
    const x = setup(...args);
    offer(x.W, x.C, x.cu); answer(x.W);
    const n = Object.values(x.W.managed[x.cu.id]).filter((m) => m.co === x.C.id).length;
    if (want === 'all' ? n === S.length : want === 'part' ? n > 0 && n < S.length : n === 0) return x;
  }
  throw new Error(`${want} kam nie vor`);
};

test('Voraussetzungen: Vertrag, Zufriedenheit, Leute, Schutz für neue Firmen', () => {
  const { W, C, R, cu } = setup();
  assert.equal(fullBlock(C, W, cu), '');
  W.contracts[cu.id].sat = FULL.sat - 1;
  assert.match(fullBlock(C, W, cu), /zufriedener/);
  W.contracts[cu.id].sat = 90;
  const all = C.staff; C.staff = all.filter((e) => e.role !== 'admin' && e.role !== 'sec');
  assert.match(fullBlock(C, W, cu), /Dir fehlt noch: .*Managed Firewall/);
  C.staff = all; R.created = W.t;
  assert.match(fullBlock(C, W, cu), /geschützt/);
  R.created = 0; W.contracts[cu.id].co = R.id;
  assert.throws(() => offer(W, C, cu), /Wartungsvertrag/);
  assert.equal(view(W, C.id).customers.find((c) => c.id === cu.id).full, null);
});

test('Testfirmen nehmen echten Spielern nichts weg, erfundene Preise gehen nicht', () => {
  const { W, C, cu } = setup();
  assert.throws(() => offer(W, C, cu, 50), /Preis/);
  C.test = true;
  assert.throws(() => offer(W, C, cu), /Testfirmen/);
});

test('Software-Pflege der Konkurrenz zählt nicht mit', () => {
  const { W, C, R, cu } = setup(['av', 'patch']);
  W.managed[cu.id].softcare = { co: R.id, fee: 20, sat: 80, since: 0 };
  assert.deepEqual(foreignMs(W, C, cu).map(([s]) => s), ['av', 'patch']);
});

test('Nur ein Angebot gleichzeitig, der bisherige Anbieter erfährt davon', () => {
  const { W, C, R, cu } = setup();
  offer(W, C, cu);
  assert.match(fullBlock(C, W, cu), /überlegt/);
  assert.ok(R.log.some((l) => /abnehmen/.test(l.text)));
  const other = W.customers.find((c) => c.kind === 'townhouse' && c !== cu && c.corp == null);
  W.contracts[other.id] = { ...W.contracts[cu.id] }; W.managed[other.id] = structuredClone(W.managed[cu.id]);
  assert.match(fullBlock(C, W, other), /läuft noch/);
  assert.ok(view(W, C.id).customers.find((c) => c.id === cu.id).full.until > W.t);
});

test('Alles wechselt: Preis, Umstieg als Arbeit ohne Rechnung, Komplettkunde', () => {
  const { W, C, R, cu } = until('all');
  for (const s of S) assert.equal(W.managed[cu.id][s].fee, Math.max(3, Math.round(msFee(cu, s) * 0.9)));
  const move = W.tickets.filter((t) => t.move);
  assert.equal(move.length, Math.ceil(S.length / FULL.perTicket));
  assert.ok(move.every((t) => t.co === C.id && ticketBill(W, t) === 0));
  assert.ok(isFull(W, cu.id) && W.contracts[cu.id].full);
  const bonus = msSatBonus(W, cu.id); W.contracts[cu.id].full = false;
  assert.ok(bonus > msSatBonus(W, cu.id));
  W.contracts[cu.id].full = true;
  assert.equal(view(W, C.id).customers.find((c) => c.id === cu.id).full.badge, true);
  assert.ok(R.log.some((l) => /jetzt bei/.test(l.text)));
  // Umstieg läuft: kein weiteres Angebot
  const other = W.customers.find((c) => c.kind === 'townhouse' && c !== cu && c.corp == null);
  W.contracts[other.id] = { ...W.contracts[cu.id], full: undefined }; W.managed[other.id] = Object.fromEntries(S.map((s) => [s, { co: R.id, fee: 10, sat: 70, since: 0 }]));
  assert.match(fullBlock(C, W, other), /Umstieg/);
  advance(W, 60);
  assert.ok(!W.tickets.some((t) => t.move), 'Umstieg geschafft');
  assert.deepEqual(finiteNumbers(view(W, C.id)), []);
});

test('Nur ein Teil oder gar nichts: danach Pause bei diesem Kunden', () => {
  const a = until('part');
  assert.ok(!isFull(a.W, a.cu.id));
  const b = until('none', S, 100);
  assert.ok(!b.W.tickets?.some((t) => t.move));
  assert.match(fullBlock(b.C, b.W, b.cu), /gerade erst entschieden/);
  b.W.t += FULL.cool + 1; stepFull(b.W);
  assert.equal(fullBlock(b.C, b.W, b.cu), '');
});

test('Rabatt und schlechte Arbeit der Konkurrenz helfen, die Ansicht zeigt nur einen Eindruck', () => {
  const { W, C, cu } = setup();
  const p = fullChance(W, C, cu, 95);
  assert.ok(fullChance(W, C, cu, 90) > p && fullChance(W, C, cu, 100) < p);
  for (const x of Object.values(W.managed[cu.id])) x.sat = 100;
  assert.ok(fullChance(W, C, cu, 95) < p);
  const v = view(W, C.id).customers.find((c) => c.id === cu.id).full;
  assert.deepEqual(Object.keys(v.opts[0]).sort(), ['fee', 'mood', 'pct']);
});

test('Verliert die Firma den Vertrag während der Bedenkzeit, erledigt sich das Angebot', () => {
  const { W, C, R, cu } = setup();
  offer(W, C, cu); W.contracts[cu.id].co = R.id;
  answer(W);
  assert.ok(Object.values(W.managed[cu.id]).every((x) => x.co === R.id));
  assert.ok(C.log.some((l) => /hat sich erledigt/.test(l.text)));
});
