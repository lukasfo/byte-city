// Eigene Produkte: Pakete Basis und Profi, Werbung, neue Produktarten
import test from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, view } from '../src/game/world.js';
import { CAMPAIGNS, CAMPAIGN_COOL, FEATURES, PLANS, PRODUCTS, PROD_PEAK } from '../src/game/data.js';
import { featDef, pctFeel, planOf, prodEff, featWeight, prodFee, prodIncome, prodTarget } from '../src/game/world/core.js';
import { freshWorld, finiteNumbers } from './helpers.js';

const setup = (k = 'kanzlei') => {
  const { W, C } = freshWorld();
  C.lvl = 40; C.cash = 1e5; C.rep = 1000; C.soft = { lvl: 2 };
  act(W, C.id, { type: 'prodStart', k, name: 'Testprodukt' });
  Object.assign(C.prod, { ver: [1, 0], launched: W.t - 400, job: null, lastRel: W.t });
  return { W, C, P: C.prod };
};

test('Neue Produktarten haben Zielgruppe, Hochsaison und gültige Funktionen', () => {
  const { W } = freshWorld();
  for (const k of Object.keys(PRODUCTS)) {
    assert.ok(W.customers.filter((cu) => prodTarget(k, cu)).length >= 2, `${k}: Kunden`);
    assert.ok(PROD_PEAK[k]?.length && Object.keys(FEATURES[k]).length === 10 && Object.keys(FEATURES.common).length === 14, k);
    assert.ok(Object.keys(FEATURES[k]).every((f) => !Object.hasOwn(FEATURES.common, f)), `${k}: Schlüssel doppelt`);
    for (const [f, d] of Object.entries(FEATURES[k])) if (d.need) assert.ok(featDef(k, d.need), `${k}.${f}`);
  }
});

test('Basis und Profi: erst mit Funktionen, kleine zahlen weniger, große mehr', () => {
  const { W, C, P } = setup();
  const small = { ...W.customers[0], scale: 1, seats: 6 }, big = { ...W.customers[0], scale: 3, seats: 60 };
  const one = [prodFee(C, small), prodFee(C, big)];
  assert.throws(() => act(W, C.id, { type: 'prodPlans', on: true }), /Funktionen/);
  P.feats = ['dunkel', 'excel'];
  act(W, C.id, { type: 'prodPlans', on: true });
  assert.equal(planOf(P, small), 'basis'); assert.equal(planOf(P, big), 'pro');
  assert.ok(prodFee(C, small) < one[0] && prodFee(C, big) > one[1]);
  assert.ok(pctFeel(P, small) < P.pct && pctFeel(P, big) > P.pct, 'wenig drin: Profi wirkt teuer');
  P.feats = Object.keys(FEATURES.kanzlei);
  assert.equal(pctFeel(P, big), P.pct, 'viele Funktionen: Profi ist sein Geld wert');
  P.feats = ['dunkel', 'excel'];
  const cu = W.customers.find((c) => prodTarget('kanzlei', c));
  W.subs = { [cu.id]: { co: C.id, sat: 80, since: 0 } };
  assert.equal(prodIncome(W, C), prodFee(C, cu), 'Finanzen rechnen mit dem Paketpreis');
  assert.equal(view(W, C.id).me.soft.prod.plans, true);
  act(W, C.id, { type: 'prodPlans', on: false });
  assert.equal(prodFee(C, small), one[0]);
  assert.ok(PLANS.min >= 1);
});

test('Werbung kostet einmal, läuft ab und hat danach Pause', () => {
  const { W, C, P } = setup();
  assert.throws(() => act(W, C.id, { type: 'prodAd', k: 'constructor' }), /gibt es nicht/);
  const cash = C.cash;
  act(W, C.id, { type: 'prodAd', k: 'netz' });
  assert.equal(C.cash, cash - CAMPAIGNS.netz.price);
  assert.throws(() => act(W, C.id, { type: 'prodAd', k: 'bote' }), /läuft schon/);
  advance(W, CAMPAIGNS.netz.hours + 1);
  assert.equal(P.ad, null);
  assert.ok(C.log.some((l) => /Werbung für Testprodukt ist vorbei/.test(l.text)));
  assert.throws(() => act(W, C.id, { type: 'prodAd', k: 'netz' }), /Gerade erst/);
  W.t += CAMPAIGN_COOL; C.cash = 0;
  assert.throws(() => act(W, C.id, { type: 'prodAd', k: 'netz' }), /Konto/);
  assert.deepEqual(finiteNumbers(view(W, C.id)), []);
});

test('Werbung bringt mehr neue Nutzer', () => {
  const run = (ad) => {
    let n = 0;
    for (let i = 0; i < 12; i++) {
      const { W, C, P } = setup('gastro');
      if (ad) act(W, C.id, { type: 'prodAd', k: 'bote' });
      for (let h = 0; h < 48; h++) { P.bugs = 5; advance(W, 1); }
      n += Object.values(W.subs || {}).filter((x) => x.co === C.id).length;
    }
    return n;
  };
  const without = run(false), withAd = run(true);
  assert.ok(withAd > without * 1.2, `${withAd} gegen ${without}`);
});

test('Umbenennen: Nutzer und Funktionen bleiben, Namen sind eindeutig, nach der Veröffentlichung mit Wartezeit', () => {
  const { W, C, P } = setup(), go = (name, o = {}) => act(W, C.id, { type: 'prodRename', name, ...o });
  P.feats = Object.keys(FEATURES.kanzlei).slice(0, 2);
  W.subs = { 1: { co: C.id, since: W.t, sat: 70 } };
  const rest = () => JSON.stringify([{ ...C.prod, name: 0, nameNext: 0 }, W.subs]), before = rest();
  assert.throws(() => go(' <> '), /mindestens 2 Zeichen/); assert.throws(() => go(undefined), /mindestens 2 Zeichen/);
  go('Testprodukt'); assert.equal(P.nameNext, undefined, 'gleicher Name kostet keine Wartezeit');
  go('  Akten<b>blitz  '); assert.equal(P.name, 'Aktenbblitz'); assert.equal(rest(), before);
  assert.ok(W.log.some((l) => /Testprodukt von .* heißt jetzt Aktenbblitz/.test(l.txt || l.text || JSON.stringify(l))));
  assert.throws(() => go('Nochmal'), /Spielstunden/); assert.ok(view(W, C.id).me.soft.prod.nameWait > 0);
  W.t += 73; assert.equal(view(W, C.id).me.soft.prod.nameWait, 0);
  go('AKTENBBLITZ'); assert.equal(P.name, 'AKTENBBLITZ', 'eigene Schreibweise ändern geht');
  // Zweites Produkt in Entwicklung: beliebig oft, aber nicht wie das erste
  C.lvl = 60; C.soft.lvl = 3; act(W, C.id, { type: 'prodStart', k: 'termin', name: 'Zwei', slot: 2 });
  const n = W.log.length; go('Drei', { slot: 2 }); go('Vier', { slot: 2 });
  assert.equal(C.prod2.name, 'Vier'); assert.equal(P.name, 'AKTENBBLITZ'); assert.equal(W.log.length, n, 'unveröffentlicht erfährt es niemand');
  assert.throws(() => go('aktenbblitz', { slot: 2 }), /schon ein anderes Produkt/);
  const { W: V, C: D } = freshWorld(); assert.throws(() => act(V, D.id, { type: 'prodRename', name: 'Nichts' }), /kein eigenes Produkt/);
});

test('Neue Funktionen: jede ist einbaubar, die Auswahl zeigt eigene und allgemeine, Haken stehen dabei', () => {
  for (const k of Object.keys(PRODUCTS)) {
    const { W, C, P } = setup(k), all = [...Object.keys(FEATURES[k]), ...Object.keys(FEATURES.common)];
    const open = view(W, C.id).me.soft.prod.open;
    assert.equal(open.length, 24); assert.equal(open.filter((f) => f.own).length, 10);
    assert.ok(open.every((f) => f.tags.length), `${k}: jede Funktion sagt, was sie bringt`);
    // In erlaubter Reihenfolge lässt sich alles einbauen
    for (let i = 0; i < 24; i++) {
      const f = view(W, C.id).me.soft.prod.open.find((x) => !x.need); assert.ok(f, `${k}: ${P.feats.length} von 24`);
      act(W, C.id, { type: 'prodVersion', kind: 'major', f: f.k }); P.feats.push(f.k); P.job = null;
    }
    assert.deepEqual([...P.feats].sort(), all.sort());
    assert.ok(prodEff(P).fee <= 0.55, `${k}: Preis bleibt im Rahmen`);
  }
  const { W, C } = setup(), tags = Object.fromEntries(view(W, C.id).me.soft.prod.open.map((f) => [f.k, f.tags]));
  assert.ok(tags.zweifaktor.includes('Kleine murren') && !tags.zweifaktor.includes('kleine Kunden'));
  assert.ok(tags.umzug.includes('holt Kunden der Konkurrenz')); assert.ok(tags.sprachen.includes('beliebt in Salzhafen'));
});

test('Mehrere Sprachen: weitere Versionen dauern etwas länger', () => {
  const run = (feats) => {
    const { W, C, P } = setup(); P.feats = feats; P.bugs = 0;
    const e = C.staff[0]; Object.assign(e, { role: 'dev', skill: 5, mot: 80, trait: null, sickUntil: 0, trainUntil: 0, busyUntil: 0 });
    act(W, C.id, { type: 'prodAssign', employeeId: e.id, on: true });
    act(W, C.id, { type: 'prodVersion', kind: 'minor' });
    P.job.work = 1e4;
    return view(W, C.id).me.soft.prod.job.hours;
  };
  const a = run([]), b = run(['sprachen']);
  assert.ok(a > 0 && b > a && b < a * 1.1, `${a} und ${b}`);
});

test('Die letzten Funktionen zählen weniger', () => {
  assert.equal(featWeight(16), 16); assert.equal(featWeight(24), 18); assert.equal(featWeight(0), 0);
});

test('Datenübernahme: unzufriedene Nutzer der Konkurrenz wechseln leichter', () => {
  // Zwei gleich gute Produkte: normalerweise lohnt sich der Wechsel nicht, mit Datenübernahme schon
  const switches = (feats) => {
    const { W, C, P } = setup(), R = Object.values(W.companies).find((x) => x !== C);
    let n = 0;
    const cus = W.customers.filter((cu) => prodTarget('kanzlei', cu) && !cu.v).slice(0, 5);
    for (let i = 0; i < 250; i++) {
      Object.assign(C, { lvl: 40, rep: 1000 }); Object.assign(R, { lvl: 40, rep: 1000, soft: { lvl: 2 } });
      Object.assign(P, { feats, feat: 3, bugs: 5, stars: 3, reps: [], hype: 0, fans: {}, viral: null, job: null });
      R.prod = { ...structuredClone(P), name: 'Rivale', feats: ['api', 'excel'] };
      W.contracts = {}; W.subs = Object.fromEntries(cus.map((cu) => [cu.id, { co: R.id, since: W.t, sat: 45 }]));
      advance(W, 1);
      n += cus.filter((cu) => W.subs[cu.id]?.co === C.id).length;
    }
    return n;
  };
  const plain = switches(['api', 'excel']), moved = switches(['api', 'umzug']);
  assert.ok(plain <= 1 && moved > 0, `mit ${moved}, ohne ${plain}`);
});
