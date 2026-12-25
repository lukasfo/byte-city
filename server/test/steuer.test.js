// Gewerbesteuer und Wirtschaftsförderung, kein Hacken nach unten
import test from 'node:test';
import assert from 'node:assert/strict';
import { addCompany, value } from '../src/game/world.js';
import { TAX, taxOn, dayProfit, stepTax } from '../src/game/world/tax.js';
import { hackBlock } from '../src/game/world/hack.js';
import { freshWorld } from './helpers.js';

// Gewinn des Vortags in den Finanzen eintragen, so wie ihn der Tagesabschluss ablegt
const yesterday = (W, C, cats) => { (C.fin ||= { day: null, cur: {}, days: [], pts: [] }).days.push([Math.floor(W.t / 24) - 1, cats, Math.round(C.cash), 0]); };
const setup = () => {
  const { W, C } = freshWorld();
  const S = addCompany(W, { userId: 902, name: 'Kleine IT' });
  W.taxDay = Math.floor(W.t / 24) - 1; // heute ist ein neuer Tag
  C.cash = 2e6; S.cash = 20000;
  return { W, big: C, small: S };
};

test('Steuersätze: kleine Gewinne frei, Stufen greifen nur auf ihren Teil', () => {
  assert.equal(taxOn(4000), 0);
  assert.equal(taxOn(10000), 1000);
  assert.equal(taxOn(20000), 2000 + 1750);
  assert.equal(taxOn(60000), 2000 + 8750 + 10000);
  assert.equal(taxOn(-5000), 0);
  assert.equal(dayProfit({ proj: 30000, geh: -8000, kred: 50000, tilg: -2000, steuer: -500 }), 22000, 'Kredite und Steuer zählen nicht als Gewinn');
});

test('Die Große zahlt, die Kleine bekommt Förderung und zahlt selbst keine Steuer', () => {
  const { W, big, small } = setup();
  yesterday(W, big, { proj: 60000 }); yesterday(W, small, { proj: 20000 });
  const cb = big.cash, cs = small.cash;
  stepTax(W);
  const tax = taxOn(60000);
  assert.equal(Math.round(cb - big.cash), tax, 'Steuer auf den Gewinn des Vortags');
  const aid = Math.round(small.cash - cs);
  assert.ok(aid > 0 && aid <= TAX.cap, `Förderung ${aid}`);
  assert.ok(aid <= tax * TAX.back + 1, 'nicht mehr als der Anteil der Steuer');
  assert.ok(big.log.some((l) => /Gewerbesteuer/.test(l.text)) && small.log.some((l) => /Wirtschaftsförderung/.test(l.text)));
  const c2 = big.cash; stepTax(W); assert.equal(big.cash, c2, 'nur einmal pro Tag');
});

test('Ohne kleine Firmen keine Steuer, Computer-Firmen sind außen vor', () => {
  const { W, big, small } = setup();
  small.cash = 2e6; // beide groß
  yesterday(W, big, { proj: 60000 }); yesterday(W, small, { proj: 60000 });
  const cb = big.cash; stepTax(W);
  assert.equal(big.cash, cb);
  for (const B of Object.values(W.companies).filter((x) => x.bot)) assert.equal(B.fin, undefined);
});

test('Kein Hacken nach unten, nach oben schon', () => {
  const { W, big, small } = setup();
  assert.ok(value(small, W) < 0.3 * value(big, W));
  big.lvl = 30; big.staff.push({ id: 9901, role: 'sec', skill: 6, sal: 100 });
  small.created = -1e6; big.created = -1e6;
  assert.match(hackBlock(big, W, small), /viel kleiner/);
  small.lvl = 30; small.staff.push({ id: 9902, role: 'sec', skill: 6, sal: 100 });
  assert.doesNotMatch(hackBlock(small, W, big), /viel kleiner/);
});

test('Förderung höchstens ein Viertel des eigenen Umsatzes, ohne Umsatz keine', () => {
  const { W, big, small } = setup();
  yesterday(W, big, { proj: 80000 }); yesterday(W, small, { proj: 4000, geh: -6000, kred: 20000 });
  let cs = small.cash; stepTax(W);
  assert.equal(Math.round(small.cash - cs), 1000, 'ein Viertel von 4.000 € Umsatz, Kredit zählt nicht');
  W.taxDay = Math.floor(W.t / 24) - 1; W.t += 24;
  yesterday(W, big, { proj: 80000 }); yesterday(W, small, { geh: -6000 });
  cs = small.cash; stepTax(W);
  assert.equal(small.cash, cs, 'ohne Umsatz keine Förderung');
});
