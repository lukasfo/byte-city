// 100 Firmenstufen: Freischaltungen über alle Stufen verteilt, bestehende Firmen werden umgestellt
import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, view, catalog } from '../src/game/world.js';
import { checkLevel } from '../src/game/world/staff.js';
import { lockReason } from '../src/game/world/core.js';
import { levelPath } from '../src/game/path.js';
import { LEVELS, SERVICES, MANAGED, DISTRICTS, FIRM_CERTS, ROOMS } from '../src/game/data.js';
import { freshWorld } from './helpers.js';

test('Bedingungen steigen von Stufe zu Stufe und verlangen nie weniger als vorher', () => {
  assert.equal(LEVELS.length, 101);
  for (let l = 3; l <= 100; l++) {
    const a = LEVELS[l - 1], b = LEVELS[l];
    assert.ok(b.rep > a.rep, `Ruf auf Stufe ${l}`);
    for (const k of ['done', 'earned', 'contracts', 'value']) if (a[k] && b[k]) assert.ok(b[k] >= a[k], `${k} auf Stufe ${l}`);
    assert.ok(b.need.startsWith('Ruf '));
  }
  assert.deepEqual([20, 30, 40, 50].map((l) => LEVELS[l].rep), [60, 400, 1500, 3000]);
  assert.ok(LEVELS[60].iso && LEVELS[60].corp);
});

test('Der Weg nennt jede Freischaltung genau einmal auf ihrer Stufe', () => {
  const path = levelPath();
  assert.equal(path.length, 100);
  for (const s of Object.values(SERVICES)) if (!s.contract) assert.ok(path[s.lvl - 1].jobs.some((j) => j.name === s.name), s.name);
  const names = path.flatMap((p) => p.items.map((i) => i.name));
  assert.equal(new Set(names).size, names.length);
  for (const x of [...Object.values(MANAGED), ...Object.values(FIRM_CERTS), ...Object.values(ROOMS), ...Object.values(DISTRICTS)]) {
    assert.ok(path[x.lvl - 1].items.some((i) => i.name.includes(x.name)), x.name);
  }
  assert.deepEqual(path.filter((p) => p.name).map((p) => p.lvl), [1, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
  assert.equal(catalog.PATH.length, 100);
});

test('Bestehende Firmen landen einmalig auf dem passenden Zehner', () => {
  const { W, C } = freshWorld();
  const B = Object.values(W.companies).find((x) => x.bot);
  delete W.lvl100;
  C.lvl = 4; B.lvl = 2;
  C.chron = [{ t: 0, icon: '⭐', text: 'Aufgestiegen zu Stufe 4: Regionales Systemhaus' }];
  advance(W, 0.1);
  assert.equal(C.lvl, 40); assert.equal(B.lvl, 20);
  assert.match(C.chron[0].text, /Stufe 40:/);
  assert.ok(C.log.some((l) => /100 Firmenstufen/.test(l.text)));
  advance(W, 1);
  assert.equal(C.lvl, 40);
});

test('Mehrere Stufen auf einmal: eine Meldung mit allem, was dazukommt', () => {
  const { W, C } = freshWorld();
  C.rep = LEVELS[5].rep; C.done = 1;
  const before = C.log.length, chron = C.chron.length;
  checkLevel(C, W);
  assert.equal(C.lvl, 5);
  const news = C.log.length > before ? C.log.filter((l) => /Stufe 5 erreicht/.test(l.text)) : [];
  assert.equal(news.length, 1);
  assert.match(news[0].text, /Kaffeeküche.*Weiler/);
  assert.equal(C.chron.length, chron, 'ohne neuen Titel kein Eintrag in der Chronik');
});

test('Eine neue Firma auf Stufe 1 bekommt Anfragen, die sie annehmen darf', () => {
  const { W, C } = freshWorld();
  let open = 0;
  for (let i = 0; i < 48; i++) { advance(W, 1); C.lvl = 1; open += W.tenders.some((T) => !lockReason(C, W, T)) ? 1 : 0; }
  assert.ok(open >= 24, `nur in ${open} von 48 Stunden eine passende Anfrage`);
  assert.equal(view(W, C.id).me.lvl, 1);
});
