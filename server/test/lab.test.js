import test from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, catalog, GameError, testAction, view, tvView } from '../src/game/world.js';
import { compute, modelBonus, trainingPower } from '../src/game/world/compute.js';
import { stepLab } from '../src/game/world/lab.js';
import { freshWorld, finiteNumbers } from './helpers.js';

function setup() {
  const { W, C } = freshWorld({ bots: 0 });
  C.lvl = 8; C.cash = 2e9;
  C.rz = { d: 'industrie', x: 1, y: 1, until: 0, aiLevel: 1 };
  const lab = () => C.rz.lab;
  const send = (op, data = {}) => act(W, C.id, { type: 'lab', op, ...data });
  const start = opts => send('start', { serial: lab()?.serial || 0, field: 'desk', size: 'small', name: 'Isar 1', parent: 0, share: 50, ...opts });
  const run = opts => {
    start(opts);
    const id = lab().project.id;
    for (let phase = 0; phase < 3; phase++) {
      testAction(W, C, { type: 'skip' });
      advance(W, .1);
      const p = view(W, C.id).me.rz.lab.project;
      if (phase < 2) {
        assert.equal(p.event.choices.length, 2);
        send('choice', { id, phase, choice: 1 });
      } else assert.equal(p.ready.id, id);
    }
    send('save', { id, phase: 3, replace: opts?.replace });
    return id;
  };
  return { W, C, lab, send, start, run };
}

test('Labor: Server prüft Freischaltung, Namen, Budget und wiederholte Befehle', () => {
  const { C, start, send, lab } = setup();
  C.lvl = 7; assert.throws(() => start(), GameError);
  C.lvl = 8; C.rz.until = 9; assert.throws(() => start(), GameError);
  C.rz.until = 0; C.rz.aiLevel = 0; assert.throws(() => start(), GameError);
  C.rz.aiLevel = 1;
  for (const opts of [{ field: '__proto__' }, { size: 'constructor' }, { name: '<>' }, { name: {} }, { name: 'a'.repeat(33) }, { share: 0 }, { share: -10 }, { parent: 5 }]) assert.throws(() => start(opts), GameError);
  C.cash = 2999999; assert.throws(() => start(), GameError);
  assert.equal(C.cash, 2999999);
  C.cash++; start();
  assert.equal(C.cash, 0);
  assert.throws(() => start(), GameError);
  assert.throws(() => send('save', { id: 1, phase: 0 }), GameError);
  send('cancel', { id: 1, phase: 0 });
  assert.equal(lab().project, undefined);
  assert.equal(C.cash, 0);
});

test('Labor: GPUs, Einnahmen, Pause und offene Entscheidungen nach Neustart', () => {
  const { W, C, send, start, lab } = setup();
  start();
  assert.equal(compute(C).revenue, 125000);
  advance(W, 1);
  assert.ok(Math.abs(lab().project.done - 50) < .001);
  send('share', { id: 1, phase: 0, share: 0 });
  assert.equal(compute(C).revenue, 250000);
  const old = lab().project.done;
  advance(W, .2); assert.equal(lab().project.done, old);
  send('rack', { index: 0 });
  assert.throws(() => send('rack', { index: 0 }), GameError);
  assert.equal(trainingPower(C, 0), 0);
  C.rz = JSON.parse(JSON.stringify(C.rz));
  advance(W, 24);
  assert.ok(Math.abs(lab().project.done - old) < .001);
  assert.equal(trainingPower(C, 0), 250);
  send('share', { id: 1, phase: 0, share: 75 });
  advance(W, 9);
  assert.ok(lab().project.event != null);
  assert.equal(compute(C).revenue, 250000);
  C.rz = JSON.parse(JSON.stringify(C.rz));
  const choice = { id: 1, phase: 0, choice: 1 };
  send('choice', choice);
  assert.throws(() => send('choice', choice), GameError);
  assert.equal(compute(C).revenue, 62500);
  assert.deepEqual(finiteNumbers(C), []);
});

test('Labor: Nur Einschätzungen im Spiel, private Versuche bleiben privat', () => {
  const { W, C, run, start, send } = setup();
  const id = run();
  send('switch', { id, channel: 'business' });
  assert.throws(() => send('switch', { id, channel: 'team' }), GameError);
  start({ name: 'Geheimes Projekt', parent: id });
  assert.equal(C.rz.lab.project.generation, 2);
  const personal = view(W, C.id).me.rz.lab;
  assert.equal(personal.models[0].hints.length, 3);
  assert.doesNotMatch(JSON.stringify(personal), /"(quality|speed|trust|quirk|threshold|previous)":/);
  for (const result of [view(W, null), tvView(W)]) assert.ok(!JSON.stringify(result).includes('Geheimes Projekt'));
  assert.ok(!JSON.stringify(catalog.LAB).includes('threshold'));
});

test('Labor: Alle Fachrichtungen, Archivgrenze und aktives Modell schützen', () => {
  const { W, C, lab, run, send } = setup();
  const fields = Object.keys(catalog.LAB.fields);
  assert.equal(fields.length, 12);
  for (const [i, field] of fields.entries()) {
    const id = run({ name: 'Modell ' + i, field, replace: i >= 6 ? i - 5 : undefined });
    send('switch', { id, channel: 'team' });
    assert.ok(modelBonus(C, field) > 0);
    W.t += 13;
    stepLab(C, W, 13);
    assert.ok(lab().feed[0].client);
    assert.deepEqual(finiteNumbers(compute(C)), []);
  }
  assert.equal(lab().models.length, 6);
  assert.throws(() => run({ name: 'Noch eins', replace: lab().active }), GameError);
  assert.equal(lab().active, 12);
});

test('Labor: Kundenberichte, Ereignis, Nachfragebonus, Pilotversuch und Ablauf', () => {
  const { W, C, lab, run, send } = setup();
  const id = run({ field: 'vision' });
  send('switch', { id, channel: 'api' });
  lab().models[0].quality = 95;
  const pilot = { id, slot: 0 };
  send('pilot', pilot); assert.equal(lab().wins, 1);
  assert.throws(() => send('pilot', pilot), GameError);
  advance(W, 25);
  assert.ok(lab().models[0].observed);
  assert.ok(lab().feed.length >= 3);
  const before = compute(C).revenue;
  const answer = { id: lab().incident.id, choice: 0 };
  send('incident', answer);
  assert.ok(compute(C).revenue > before);
  assert.throws(() => send('incident', answer), GameError);
  W.t += 49; stepLab(C, W, .1);
  assert.equal(compute(C).revenue, before);
  const rep = C.rep;
  send('incident', { id: lab().incident.id, choice: 1 });
  assert.equal(C.rep, rep + 35);
});

function studyTools(ctx) {
  const { W, C, lab, send } = ctx;
  const inspect = () => view(W, C.id).me.rz.lab;
  const begin = (target, field) => {
    const { rank } = inspect().models.find(m => m.id === target).courses[field];
    send('study', { target, field, rank, serial: lab().serial, share: 50 });
    return lab().project.id;
  };
  const complete = id => {
    for (let phase = 0; phase <= 2; phase++) {
      testAction(W, C, { type: 'skip' });
      advance(W, .1);
      if (phase < 2) send('choice', { id, phase, choice: 1 });
    }
    send('save', { id, phase: 3 });
  };
  return { begin, complete, inspect };
}

test('Weiterbildung erhält Modell, aktive Version, Archivplätze und bestehende Fähigkeiten', () => {
  const ctx = setup(), { C, run, lab, send, W } = ctx;
  const { begin, complete, inspect } = studyTools(ctx);
  const target = run({ field: 'code' });
  send('switch', { id: target, channel: 'business' });
  for (let i = 1; i < catalog.LAB.archive; i++) run({ name: 'Andere KI ' + i });
  const old = modelBonus(C, 'code'), cash = C.cash, price = inspect().models.at(-1).courses.vision.price;
  const id = begin(target, 'vision');
  assert.equal(C.cash, cash - price);
  assert.equal(inspect().models.at(-1).courses.vision.rank, 0);
  assert.equal(modelBonus(C, 'code'), old);
  assert.throws(() => begin(target, 'vision'), GameError);
  assert.throws(() => send('save', { id, phase: 0 }), GameError);
  C.rz = JSON.parse(JSON.stringify(C.rz));
  const spent = lab().models.at(-1).spent;
  complete(id);
  const l = inspect(), m = l.models.at(-1);
  assert.equal(l.models.length, catalog.LAB.archive);
  assert.equal(m.id, target);
  assert.equal(m.name, 'Isar 1');
  assert.equal(l.active, target);
  assert.equal(l.channel, 'business');
  assert.equal(m.courses.vision.rank, 1);
  assert.ok(m.spent >= spent + price);
  assert.equal(modelBonus(C, 'code'), old);
  assert.equal(l.pilot.fee, 1650000);
  assert.throws(() => send('save', { id, phase: 3 }), GameError);
  for (let i = 0; i < 10; i++) { W.t += 9; stepLab(C, W, 9); }
  assert.ok(inspect().customers.feed.some(x => x.fields?.join() === 'code,vision'));
  assert.doesNotMatch(JSON.stringify(inspect()), /"(quality|speed|trust|quirk|threshold|previous)":/);
});

test('Verschiedene Fächer ohne feste Obergrenze und mit steigender Forschungsdauer', () => {
  const ctx = setup(), { C, run, send, lab } = ctx;
  const { begin, complete, inspect } = studyTools(ctx);
  C.cash = 1e12;
  const target = run({ field: 'code' });
  send('switch', { id: target, channel: 'team' });
  const courses = () => inspect().models[0].courses;
  const entry = courses().vision.price;
  for (let i = 1; i < 40; i++) {
    const before = courses().code, bonus = modelBonus(C, 'code');
    complete(begin(target, 'code'));
    const after = courses().code;
    assert.equal(after.rank, i + 1);
    assert.ok(after.price > before.price && after.work > before.work);
    assert.ok(modelBonus(C, 'code') > bonus);
  }
  assert.equal(courses().vision.price, entry);
  for (const field of Object.keys(catalog.LAB.fields)) if (field !== 'code') complete(begin(target, field));
  complete(begin(target, 'vision'));
  assert.equal(courses().code.rank, 40);
  assert.equal(courses().vision.rank, 2);
  assert.equal(courses().forecast.rank, 1);
  assert.equal(lab().models.length, 1);
  assert.ok(Object.values(courses()).every(x => x.rank > 0 && x.work > 0));
  assert.ok(modelBonus(C, 'research') > 0 && modelBonus(C, 'plan') > 0);
  assert.ok(compute(C).cost > 0);
  assert.deepEqual(finiteNumbers(C), []);
});

test('Weiterbildung prüft Auftrag, Geld, Trainingsleistung und Abbruch ohne Wissensverlust', () => {
  const ctx = setup(), { C, run, send, lab } = ctx;
  const target = run({ field: 'desk' });
  const a = { target, field: 'voice', serial: lab().serial, share: 50, rank: 0 };
  const cash = C.cash;
  for (const x of [{ target: 99 }, { field: 'constructor' }, { field: '__proto__' }, { rank: 1 }, { serial: 0 }, { share: 0 }, { share: 200 }]) {
    assert.throws(() => send('study', { ...a, ...x }), GameError);
  }
  assert.equal(C.cash, cash);
  C.cash = 0;
  assert.throws(() => send('study', { ...a, price: 0 }), GameError);
  C.cash = cash;
  const original = structuredClone(lab().models[0]);
  send('study', a);
  const paid = C.cash;
  send('cancel', { id: lab().project.id, phase: 0 });
  assert.throws(() => send('study', a), GameError);
  assert.deepEqual(lab().models[0], original);
  assert.equal(C.cash, paid);
  assert.ok(paid < cash);
});

test('Ein Nachfolger erbt Zusatzfächer und entwickelt sie separat weiter', () => {
  const ctx = setup(), { run } = ctx;
  const { begin, complete, inspect } = studyTools(ctx);
  const parent = run();
  complete(begin(parent, 'forecast'));
  const child = run({ name: 'Isar 2', parent });
  complete(begin(child, 'forecast'));
  const [next, old] = inspect().models;
  assert.equal(next.courses.forecast.rank, 2);
  assert.equal(old.courses.forecast.rank, 1);
});
