// Überbrückungskredit: Einstellsperre nur bis die Überbrückung selbst abbezahlt ist, nicht bis zum letzten Euro aller Kredite
import test from 'node:test';
import assert from 'node:assert/strict';
import { act } from '../src/game/world.js';
import { stepBank, bridgeLeft, bridgeUntil, BRIDGE_LOCK } from '../src/game/world/boss.js';
import { freshWorld } from './helpers.js';

const bridged = () => {
  const { W, C } = freshWorld();
  C.cash = -3000;
  stepBank(C, W, 1);
  return { W, C };
};

test('Die Bank springt ein, Einstellen ist gesperrt, die Meldung sagt wie viel und was man tun kann', () => {
  const { W, C } = bridged();
  assert.ok(C.bridge);
  assert.equal(bridgeLeft(C), Math.round(C.loan));
  assert.ok(C.cash > 0 && C.loan > C.cash, 'Konto wieder im Plus, Überbrückung samt Gebühr offen');
  const a = W.apps[0];
  assert.throws(() => act(W, C.id, { type: 'hire', appId: a.id }), /Spieltag.*Gehälter frei.*zurückzahlst/s);
});

test('Ein normaler Kredit verlängert die Sperre nicht, die Überbrückung lässt sich gezielt zurückzahlen', () => {
  const { W, C } = bridged();
  const left = bridgeLeft(C);
  act(W, C.id, { type: 'loan', amount: 3000 });
  assert.equal(bridgeLeft(C), left, 'normaler Kredit zählt nicht zur Überbrückung');
  C.cash = 20000;
  const msg = act(W, C.id, { type: 'repay', bridge: true });
  assert.match(msg, /wieder Leute einstellen/);
  assert.equal(C.bridge, false); assert.ok(C.loan > 3000, 'normaler Kredit bleibt offen');
  act(W, C.id, { type: 'hire', appId: W.apps.find((x) => x.role !== 'dev').id });
});

test('Automatische Tilgung zahlt zuerst die Überbrückung ab, danach ist Einstellen wieder frei', () => {
  const { W, C } = bridged();
  act(W, C.id, { type: 'loan', amount: 2000 });
  C.cash = 1e6;
  let h = 0;
  while (C.bridge && h < 24 * 60) { stepBank(C, W, 1); h++; }
  assert.equal(C.bridge, false, 'Überbrückung abbezahlt');
  assert.ok(C.loan > 500, 'normaler Kredit läuft noch weiter');
  assert.ok(h < 24 * 14, `nach ${Math.round(h / 24)} Spieltagen frei, nicht erst nach Wochen`);
  assert.ok(C.log.some((l) => /wieder Leute einstellen/.test(l.text)));
});

test('Alter Spielstand ohne Restbetrag: gesperrt bis der ganze Kredit weg ist, wie bisher', () => {
  const { C } = freshWorld();
  C.loan = 4000; C.bridge = true;
  assert.equal(bridgeLeft(C), 4000);
});

test('Die Überbrückung ist nie größer als der ganze offene Kredit', () => {
  const { C } = freshWorld();
  C.loan = 1000; C.bridge = true; C.bridgeLeft = 1200;
  assert.equal(bridgeLeft(C), 1000);
});

test('Nach Ablauf der Frist ist Einstellen wieder frei, der Rest läuft als normaler Kredit weiter', () => {
  const { W, C } = bridged();
  C.cash = 500; // kein Geld zum Zurückzahlen
  const loan = C.loan;
  W.t = bridgeUntil(C, W) - 1; stepBank(C, W, 0.1);
  assert.ok(C.bridge, 'vor Ablauf noch gesperrt');
  W.t += 1; stepBank(C, W, 0.1);
  assert.equal(C.bridge, false, 'nach Ablauf frei');
  assert.ok(Math.abs(C.loan - loan) < 1, 'Kredit bleibt offen und wird normal weiter abgezahlt');
  assert.ok(C.log.some((l) => /wieder Gehälter frei/.test(l.text)));
  act(W, C.id, { type: 'hire', appId: W.apps.find((x) => x.role !== 'dev').id });
});

test('Springt die Bank erneut ein, beginnt die Frist von vorn', () => {
  const { W, C } = bridged();
  const first = bridgeUntil(C, W);
  W.t += 30; C.cash = -3000; stepBank(C, W, 0.1);
  assert.equal(bridgeUntil(C, W), W.t + BRIDGE_LOCK);
  assert.ok(bridgeUntil(C, W) > first);
});

test('Überbrückungen von vor dem Update sind sofort frei, der Kredit bleibt', () => {
  const { W, C } = freshWorld();
  C.loan = 80000; C.bridge = true; C.bridgeLeft = 80000; delete C.bridgeUntil; C.cash = 500;
  stepBank(C, W, 0.1);
  assert.equal(C.bridge, false, 'sofort frei');
  assert.ok(C.loan > 79000, 'Kredit läuft normal weiter');
  act(W, C.id, { type: 'hire', appId: W.apps.find((x) => x.role !== 'dev').id });
});
