// Softwaresparte: Bude, Software-Aufträge, Entwicklerhaus und eigenes Produkt
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, view, lockReason, GameError, maxStaff } from '../src/game/world.js';
import { newTender } from '../src/game/world/market.js';
import { freshWorld, finiteNumbers } from './helpers.js';

const inPeakNow = (W) => Math.floor(W.t / 168) % 12 === 8;
const soft = (W) => W.customers.find((cu) => cu.kind === 'workshop' && cu.d === 'dorf');

test('Softwarebude ab Stufe 7, Software-Aufträge erst danach', () => {
  const { W, C } = freshWorld();
  const cu = soft(W);
  const T = newTender(W, cu, 'web');
  C.cash = 10000; C.lvl = 6;
  assert.throws(() => act(W, C.id, { type: 'softBuild' }), /stufe 7/i);
  C.lvl = 7;
  assert.match(lockReason(C, W, T), /Softwarebude/);
  const seats = maxStaff(C);
  act(W, C.id, { type: 'softBuild' });
  assert.equal(C.cash, 5000);
  assert.throws(() => act(W, C.id, { type: 'softBuild' }), GameError);
  advance(W, 5);
  assert.equal(C.soft.lvl, 1);
  assert.equal(maxStaff(C), seats + 2);
  assert.equal(lockReason(C, W, T), '');
  // Entwicklerhaus erst ab Stufe 25
  assert.throws(() => act(W, C.id, { type: 'softBuild' }), /stufe 25/i);
  assert.throws(() => act(W, C.id, { type: 'prodStart', k: 'termin' }), /Entwicklerhaus/);
});

test('Entwickler nur mit Softwarebude einstellbar', () => {
  const { W, C } = freshWorld();
  const a = { id: 999001, name: 'Test Dev', role: 'dev', skill: 4, claimed: 4, sal: 400, mot: 85, xp: 0, pid: 0, until: W.t + 50 };
  W.apps.push(a);
  assert.throws(() => act(W, C.id, { type: 'hire', appId: a.id }), /Softwarebude/);
  C.soft = { lvl: 1 };
  act(W, C.id, { type: 'hire', appId: a.id });
  assert.ok(C.staff.some((e) => e.role === 'dev'));
});

test('Eigenes Produkt: entwickeln, veröffentlichen, Nutzer, Einnahmen', () => {
  const { W, C } = freshWorld({ bots: 1 });
  C.lvl = 30; C.cash = 500000; C.rep = 500; C.soft = { lvl: 1 };
  act(W, C.id, { type: 'softBuild' });
  advance(W, 13);
  assert.equal(C.soft.lvl, 2);
  assert.ok(C.soft.x != null);
  for (let i = 0; i < 3; i++) {
    const a = { id: 999100 + i, name: `Dev ${i}`, role: 'dev', skill: 5, claimed: 5, sal: 400, mot: 85, xp: 0, pid: 0, until: W.t + 50 };
    W.apps.push(a); act(W, C.id, { type: 'hire', appId: a.id });
  }
  assert.throws(() => act(W, C.id, { type: 'prodStart', k: 'constructor' }), GameError);
  act(W, C.id, { type: 'prodStart', k: 'termin', name: '  Termin<Fix>  ' });
  assert.equal(C.prod.name, 'TerminFix');
  act(W, C.id, { type: 'prodTempo', tempo: 'fast' });
  act(W, C.id, { type: 'prodPrice', pct: 'abc' === 1 ? 0 : 999 });
  assert.equal(C.prod.pct, 150);
  act(W, C.id, { type: 'prodPrice', pct: 90 });
  // Richtlinie setzt freie Entwickler ans Produkt
  for (let i = 0; i < 80 && !C.prod.launched; i++) advance(W, 1);
  assert.ok(C.prod.launched, 'Version 1.0 fertig');
  assert.equal(view(W, C.id).me.soft.prod.ver, '1.0');
  assert.ok(Object.values(W.subs || {}).some((x) => x.co === C.id), 'Pilotkunde gleich beim Start');
  assert.ok(C.prod.hype > W.t, 'Start-Rummel');
  const cash = C.cash;
  for (let i = 0; i < 240; i++) advance(W, 1);
  const users = Object.values(W.subs || {}).filter((x) => x.co === C.id).length;
  assert.ok(users > 0, 'nach 10 Spieltagen gibt es Nutzer');
  assert.ok(C.fin.days.some(([, b]) => b.soft > 0) || C.fin.cur.soft > 0, 'Abo-Einnahmen gebucht');
  assert.ok(Number.isFinite(cash));
  assert.deepEqual(finiteNumbers(C), []);
  assert.deepEqual(finiteNumbers(W.subs), []);
  // Neue Version planen
  if (!C.prod.job) act(W, C.id, { type: 'prodVersion', kind: 'minor' });
  assert.throws(() => act(W, C.id, { type: 'prodVersion', kind: 'minor' }), GameError);
  const v = view(W, C.id);
  assert.ok(v.customers.some((c) => c.app?.co === C.id));
  // Eine Computer-Firma zieht nach
  for (let i = 0; i < 200 && !W.botProd; i++) advance(W, 1);
  assert.ok(W.botProd, 'Computer-Firma startet ein Produkt');
});

test('Produkt-Aktionen ohne Produkt oder mit Unsinn', () => {
  const { W, C } = freshWorld();
  for (const type of ['prodVersion', 'prodTempo', 'prodPrice', 'prodAssign']) assert.throws(() => act(W, C.id, { type, kind: 'x', tempo: '__proto__', pct: 100, employeeId: 1 }), GameError);
  C.soft = { lvl: 2 };
  act(W, C.id, { type: 'prodStart', k: 'schule' });
  assert.throws(() => act(W, C.id, { type: 'prodTempo', tempo: 'toString' }), GameError);
  const founder = C.staff[0];
  assert.throws(() => act(W, C.id, { type: 'prodAssign', employeeId: founder.id, on: true }), /Entwickler/);
});

// Hilfe: Spielerfirma mit veröffentlichtem Produkt und ein paar Nutzern
function launched(k = 'termin') {
  const { W, C } = freshWorld({ bots: 2 });
  C.lvl = 30; C.cash = 500000; C.rep = 500; C.soft = { lvl: 2 };
  for (let i = 0; i < 3; i++) {
    const a = { id: 999200 + i, name: `Dev ${i}`, role: 'dev', skill: 5, claimed: 5, sal: 400, mot: 85, xp: 0, pid: 0, until: W.t + 50 };
    W.apps.push(a); act(W, C.id, { type: 'hire', appId: a.id });
  }
  act(W, C.id, { type: 'prodStart', k });
  C.prod.job.done = C.prod.job.work - 0.01;
  advance(W, 1);
  assert.ok(C.prod.launched);
  W.subs ||= {};
  const targets = W.customers.filter((cu) => !W.subs[cu.id]).slice(0, 6);
  for (const cu of targets) W.subs[cu.id] = { co: C.id, sat: 70, since: W.t };
  return { W, C, targets };
}

test('Großes Update: Funktion auswählen, Voraussetzungen, Wünsche erfüllen', () => {
  const { W, C, targets } = launched('kanzlei');
  assert.throws(() => act(W, C.id, { type: 'prodVersion', kind: 'major' }), /Funktion/);
  assert.throws(() => act(W, C.id, { type: 'prodVersion', kind: 'major', f: 'buchhaltung' }), /zuerst/);
  assert.throws(() => act(W, C.id, { type: 'prodVersion', kind: 'major', f: '__proto__' }), GameError);
  C.prod.wishes = { fristen: [targets[0].id, targets[1].id] };
  const before = W.subs[targets[0].id].sat;
  act(W, C.id, { type: 'prodVersion', kind: 'major', f: 'fristen' });
  assert.equal(C.prod.job.work, 50);
  C.prod.job.done = 49.99;
  advance(W, 1);
  assert.deepEqual(C.prod.feats, ['fristen']);
  assert.equal(C.prod.ver[0], 2);
  assert.ok(!C.prod.wishes.fristen);
  assert.ok(W.subs[targets[0].id].sat > before);
  assert.throws(() => act(W, C.id, { type: 'prodVersion', kind: 'major', f: 'fristen' }), /schon drin/);
  const v = view(W, C.id).me.soft.prod;
  assert.equal(v.feats[0].k, 'fristen');
  assert.ok(v.open.length >= 14 && v.open.every((x) => x.k !== 'fristen'));
});

test('Nutzer äußern Wünsche, Sterne und Bewertungen entstehen', () => {
  const { W, C } = launched();
  for (let i = 0; i < 200; i++) advance(W, 1);
  const n = Object.values(C.prod.wishes).reduce((a, ids) => a + ids.length, 0);
  assert.ok(n > 0, 'es gibt Wünsche');
  assert.ok(C.prod.stars >= 1 && C.prod.stars <= 5);
  const firm = view(W, null).firms.find((f) => f.id === C.id);
  assert.ok(firm.prod.stars != null, 'Sterne für alle sichtbar');
  assert.deepEqual(finiteNumbers(C.prod), []);
});

test('Sonderwunsch als Chefsache: annehmen, fertig, Bonus', () => {
  const { W, C, targets } = launched();
  const big = targets[0]; big.scale = 4;
  W.subs[big.id].sat = 60;
  C.decisions = [];
  for (let i = 0; i < 2000 && !C.decisions.some((D) => D.kind === 'prodwish'); i++) { W.subs[big.id] = { co: C.id, sat: 60, since: W.t }; big.scale = 4; advance(W, 1); } // der große Kunde bleibt dabei
  const D = C.decisions.find((x) => x.kind === 'prodwish');
  assert.ok(D, 'Sonderwunsch kommt');
  const cash = C.cash;
  act(W, C.id, { type: 'decide', id: D.id, choice: 'all' });
  assert.ok(C.prod.custom);
  const f = C.prod.custom.f;
  for (let i = 0; i < 300 && C.prod.custom; i++) advance(W, 1);
  assert.ok(!C.prod.custom);
  assert.ok(C.prod.feats.includes(f) || C.cash < cash + 1, 'Funktion für alle drin oder Frist verpasst');
});

test('Saisonspitze ohne Serverraum: Hinweis und Ausfälle', () => {
  const { W, C, targets } = launched('schule');
  for (const cu of W.customers.filter((x) => !W.subs[x.id]).slice(0, 30)) W.subs[cu.id] = { co: C.id, sat: 90, since: W.t };
  W.t = 8 * 168 - 80; // kurz vor September
  advance(W, 10);
  assert.ok(C.log.some((l) => /Hochsaison/.test(l.text)), 'Vorwarnung');
  const v = view(W, C.id).me.soft.prod;
  assert.ok(v.peak && v.peak.months.includes('September') && !v.peak.room);
  for (let i = 0; i < 300 && C.prod.downAt == null; i++) { if (!inPeakNow(W)) W.t = 8 * 168 + 1; advance(W, 1); }
  assert.ok(C.prod.downAt != null, 'mindestens ein Ausfall');
  assert.ok(targets.length);
});

test('Produkt verkaufen: kein Interesse bei schlechtem Produkt, sonst Angebot und Verkauf', () => {
  const { W, C } = launched();
  C.prod.stars = 1;
  assert.equal(act(W, C.id, { type: 'prodOffer' }).msg ?? 'Kein Interesse', 'Kein Interesse');
  assert.ok(!C.prod.offer);
  assert.throws(() => act(W, C.id, { type: 'prodOffer' }), /noch mal/);
  C.prod.offerAt = -1e9; C.prod.stars = 4.5;
  act(W, C.id, { type: 'prodOffer' });
  assert.ok(C.prod.offer?.price > 0);
  const cash = C.cash, price = C.prod.offer.price, k = C.prod.k;
  act(W, C.id, { type: 'prodSell' });
  assert.equal(C.prod, null);
  assert.ok(C.cash >= cash + price - 1);
  assert.throws(() => act(W, C.id, { type: 'prodStart', k }), /Kaufvertrag/);
  act(W, C.id, { type: 'prodStart', k: 'gastro' });
  assert.throws(() => act(W, C.id, { type: 'prodSell' }), GameError);
});

test('Produkt einstellen: ohne Erlös, Nutzer weg, neues Produkt sofort möglich', () => {
  const { W, C } = launched();
  const k = C.prod.k, name = C.prod.name;
  const subs = Object.entries(W.subs).filter(([, x]) => x.co === C.id).map(([cid]) => cid);
  assert.ok(subs.length, 'hat Nutzer');
  const cash = C.cash, rep = C.rep;
  assert.throws(() => act(W, C.id, { type: 'prodDrop' }), /bestätige/);
  act(W, C.id, { type: 'prodDrop', name });
  assert.equal(C.prod, null);
  assert.equal(C.cash, cash);
  assert.ok(C.rep < rep);
  assert.ok(subs.every((cid) => !W.subs[cid]));
  assert.ok(C.staff.every((e) => e.pid !== -1));
  assert.ok(!(C.decisions || []).some((D) => D.kind === 'prodwish'));
  assert.throws(() => act(W, C.id, { type: 'prodDrop', name }), GameError);
  act(W, C.id, { type: 'prodStart', k });
  act(W, C.id, { type: 'prodDrop', name: C.prod.name });
  assert.equal(C.prod, null);
  act(W, C.id, { type: 'prodStart', k: 'gastro' });
  assert.ok(C.prod);
});

test('Immer mindestens ein Entwickler unter den Bewerbern', () => {
  const { W } = freshWorld();
  for (let i = 0; i < 100; i++) {
    W.apps = W.apps.filter((a) => a.role !== 'dev');
    advance(W, 1);
    assert.ok(W.apps.some((a) => a.role === 'dev'));
  }
});

test('Plätze in der Softwarebude nur für Entwickler', () => {
  const { W, C } = freshWorld();
  C.soft = { lvl: 1 }; C.cash = 1e6;
  const office = maxStaff(C) - 2;
  let id = 999300;
  const app = (role) => { const a = { id: id++, name: `P ${id}`, role, skill: 3, claimed: 3, sal: 300, mot: 85, xp: 0, pid: 0, until: W.t + 50 }; W.apps.push(a); return a; };
  while (C.staff.length < office) act(W, C.id, { type: 'hire', appId: app('admin').id });
  assert.throws(() => act(W, C.id, { type: 'hire', appId: app('admin').id }), /nur für Entwickler/);
  act(W, C.id, { type: 'hire', appId: app('dev').id });
  act(W, C.id, { type: 'hire', appId: app('dev').id });
  assert.throws(() => act(W, C.id, { type: 'hire', appId: app('dev').id }), /voll/);
  assert.equal(view(W, C.id).me.officeFull, true);
});
