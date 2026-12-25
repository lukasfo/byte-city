// Fremder Auftrag beim Wartungskunden: Wer bleibt, wer wechselt, und was steht im Bericht?
import test from 'node:test';
import assert from 'node:assert/strict';
import { advance } from '../src/game/world.js';
import { STAY } from '../src/game/data.js';
import { addCompany } from '../src/game/world/core.js';
import { msFee, openingTender } from '../src/game/world/market.js';
import { finishProject } from '../src/game/world/staff.js';
import { stepFull } from '../src/game/world/komplett.js';
import { stayChance } from '../src/game/world/wechsel.js';
import { freshWorld } from './helpers.js';

const S = ['backup', 'network', 'firewall', 'helpdesk'];
const setup = ({ sat = 95, list = S, lvl = 40 } = {}) => {
  const { W, C } = freshWorld();
  C.lvl = 400;
  const R = addCompany(W, { userId: 601, name: 'Rivale' });
  R.lvl = lvl; R.staff.push(...['tech', 'admin'].map((role, i) => ({ id: 98000 + i, name: `R${i}`, role, skill: 7, sal: 400, mot: 80, pid: 0, certs: [], worked: 100 })));
  const cu = W.customers.find((c) => c.kind === 'townhouse' && c.corp == null);
  W.t += 200;
  W.contracts[cu.id] = { co: C.id, fee: 30, sat, since: 0, care: W.t };
  W.managed = { [cu.id]: Object.fromEntries(list.map((s) => [s, { co: C.id, fee: msFee(cu, s), sat: 90, since: 0 }])) };
  stepFull(W); C.log.length = 0;
  const work = () => { const P = { id: 9500, c: cu.id, s: 'backup', price: 2000, pct: 100, pkg: 'premium' }; R.projects.push(P); finishProject(R, W, P); };
  return { W, C, R, cu, work };
};
const mine = (W, C, cu) => Object.values(W.managed[cu.id]).filter((x) => x.co === C.id).length;

test('Komplettkunde bleibt mit Wartung und allen Diensten, die andere Firma bekommt nur das Geld', () => {
  for (let i = 0; i < 25; i++) {
    const { W, C, R, cu, work } = setup({ sat: 60 });
    assert.ok(W.contracts[cu.id].full);
    const cash = R.cash; work();
    assert.equal(W.contracts[cu.id].co, C.id);
    assert.equal(mine(W, C, cu), S.length);
    assert.ok(R.cash > cash);
    stepFull(W); assert.ok(W.contracts[cu.id].full);
    assert.ok(C.log.some((l) => /Als Komplettkunde bleibt er bei dir/.test(l.text)));
  }
});

test('Unzufriedene wechseln, auch Komplettkunden, mit genau einer Meldung samt Grund', () => {
  for (let i = 0; i < 25; i++) {
    const { W, C, R, cu, work } = setup({ sat: 30 });
    work();
    assert.equal(W.contracts[cu.id].co, R.id);
    advance(W, 2);
    const l = C.log.filter((x) => x.text.startsWith(cu.name) && /gewechselt|kündigt/.test(x.text));
    assert.equal(l.length, 1, l.map((x) => x.text).join(' | '));
    assert.match(l[0].text, /Wartungsvertrag gekündigt.*nicht mehr zufrieden.*Weg.*Managed Backup/);
    assert.equal(l[0].text.includes('Managed Network'), W.managed[cu.id].network?.co !== C.id, 'Meldung passt zu dem, was weg ist');
  }
});

test('Ohne Abzeichen entscheidet die Zufriedenheit, Firmen unter Stufe 20 gewinnen den Kunden immer', () => {
  const { W, C, R, cu } = setup({ list: ['network'] });
  const ct = W.contracts[cu.id], p = (sat, lvl = 40) => { ct.sat = sat; R.lvl = lvl; return stayChance(W, R, ct); };
  assert.equal(p(STAY.from), 0); assert.equal(p(100), STAY.max);
  assert.ok(p(75) > 0 && p(75) < STAY.max);
  assert.equal(p(100, 1), 0);
  ct.full = true; assert.equal(p(100, 1), 1, 'Komplettkunden bleiben auch dann');
  assert.equal(stayChance(W, C, ct), 0, 'eigener Kunde: nichts zu entscheiden');
});

test('Bleibt ein Kunde ohne Abzeichen, behält sein Dienstleister auch den Dienst aus dem Auftrag', () => {
  let kept = 0, gone = 0;
  for (let i = 0; i < 80; i++) {
    const { W, C, cu, work } = setup({ list: ['backup'] });
    work();
    if (W.contracts[cu.id].co === C.id) { kept++; assert.equal(W.managed[cu.id].backup.co, C.id); } else { gone++; assert.notEqual(W.managed[cu.id].backup?.co, C.id); }
  }
  assert.ok(kept > gone && gone > 0, `${kept} geblieben, ${gone} gegangen`);
});

test('Neue Firmen werden nicht zu Komplettkunden anderer geschickt', () => {
  const { W, R } = setup();
  for (const cu of W.customers) W.contracts[cu.id] = { co: 1, fee: 10, sat: 90, since: 0, full: true };
  assert.ok(!openingTender(W, R));
});
