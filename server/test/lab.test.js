import test from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, catalog, GameError, testAction, view, tvView } from '../src/game/world.js';
import { compute, modelBonus, trainingPower } from '../src/game/world/compute.js';
import { stepLab } from '../src/game/world/lab.js';
import { freshWorld, finiteNumbers } from './helpers.js';

function setup() {
  const { W, C } = freshWorld({ bots: 0 });
  C.lvl = 80; C.cash = 2e9;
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
  C.lvl = 70; assert.throws(() => start(), GameError);
  C.lvl = 80; C.rz.until = 9; assert.throws(() => start(), GameError);
  C.rz.until = 0; C.rz.aiLevel = 0; assert.throws(() => start(), GameError);
  C.rz.aiLevel = 1;
  for (const opts of [{ field: '__proto__' }, { size: 'constructor' }, { name: '<>' }, { name: {} }, { name: 'a'.repeat(33) }, { share: 0 }, { share: -10 }, { parent: 5 }]) assert.throws(() => start(opts), GameError);
  C.cash = 49999; assert.throws(() => start(), GameError);
  assert.equal(C.cash, 49999);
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
  assert.equal(compute(C).revenue, 700);
  advance(W, 1);
  assert.ok(Math.abs(lab().project.done - 50) < .001);
  send('share', { id: 1, phase: 0, share: 0 });
  assert.equal(compute(C).revenue, 1400);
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
  assert.equal(compute(C).revenue, 1400);
  C.rz = JSON.parse(JSON.stringify(C.rz));
  const choice = { id: 1, phase: 0, choice: 1 };
  send('choice', choice);
  assert.throws(() => send('choice', choice), GameError);
  assert.equal(compute(C).revenue, 350);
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
  assert.equal(l.pilot.fee, 18600);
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

test('Neue Generation übernimmt beim Hauptfachwechsel die Basis und alle Fächer genau einmal', () => {
  const ctx = setup(), { run, send, lab } = ctx;
  const { begin, complete, inspect } = studyTools(ctx);
  let parent = 0;
  for (let n = 1; n <= 5; n++) parent = run({ name: 'Modell ' + n, field: 'code', parent });
  complete(begin(parent, 'code'));
  complete(begin(parent, 'voice'));
  send('switch', { id: parent, channel: 'business' });
  const original = structuredClone(lab().models[0]);
  const child = run({ name: 'Modell 6', parent, field: 'research', size: 'large' });
  const next = inspect().models[0];
  assert.equal(next.generation, 6);
  assert.equal(next.parent, 'Modell 5');
  assert.equal(next.field, 'research');
  assert.equal(next.courses.research.rank, 1);
  assert.equal(next.courses.code.rank, 2);
  assert.equal(next.courses.voice.rank, 1);
  assert.equal(lab().active, parent);
  for (const key of Object.keys(original)) assert.deepEqual(lab().models[1][key], original[key]);
  assert.ok(lab().models[1].hours > 0);
  complete(begin(child, 'voice'));
  assert.equal(lab().models[1].skills.voice.rank, 1);
  assert.throws(() => run({ name: 'Modell 7', parent: child, field: 'voice', replace: child }), GameError);
  send('save', { id: lab().project.id, phase: 3, replace: 1 });
  const promoted = lab().models[0];
  assert.equal(promoted.rank, 2);
  assert.equal(promoted.generation, 7);
  assert.deepEqual(Object.keys(promoted.skills).sort(), ['code', 'research']);
  assert.doesNotMatch(JSON.stringify(inspect()), /"(quality|speed|trust|quirk|threshold|previous)":/);
});

function contractSetup() {
  const ctx = setup(), { W, C, run, send } = ctx;
  const { begin, complete, inspect } = studyTools(ctx);
  const id = run({ field: 'code' });
  send('switch', { id, channel: 'api' });
  const offer = { id, slot: 0 };
  assert.deepEqual(inspect().contract.missing, ['vision']);
  assert.throws(() => send('contract', offer), GameError);
  complete(begin(id, 'vision'));
  assert.throws(() => send('contract', { id, slot: 1 }), GameError);
  send('contract', offer);
  assert.throws(() => send('contract', offer), GameError);
  assert.throws(() => send('pilot', offer), GameError);
  const step = h => { W.t += h; stepLab(C, W, h); };
  return { ...ctx, id, step, inspect };
}

test('Praxiseinsatz zählt nur Kundenleistung und zahlt das vereinbarte Honorar einmal', () => {
  const { C, lab, inspect, step, start, send } = contractSetup();
  const { contract, pilot } = inspect();
  assert.equal(contract.fee, Math.round(pilot.fee * 1.5));
  start({ name: 'Zweitmodell', share: 50 });
  assert.equal(inspect().contract.atRisk, true);
  step(12);
  assert.equal(inspect().contract.done, 6);
  send('cancel', { id: lab().project.id, phase: 0 });
  assert.equal(inspect().contract.atRisk, false);
  C.rz.aiLevel++;
  const { cash, earned } = C;
  step(41);
  assert.equal(C.cash, cash);
  step(1);
  assert.equal(lab().contract, undefined);
  assert.equal(lab().wins, 1);
  assert.equal(C.cash, cash + contract.fee);
  step(24);
  assert.equal(C.earned, earned + contract.fee);
});

test('Die Frist läuft bei Ausfall und Modellwechsel weiter, Leistung nach Ablauf zählt nicht', () => {
  const { C, lab, send, step, id, inspect } = contractSetup();
  const cash = C.cash;
  C.rz.outage = { start: 0, until: 13, title: 'Test' };
  step(13);
  delete C.rz.outage;
  send('switch', { id: 0, channel: 'api' });
  step(12);
  assert.equal(lab().contract.done, 0);
  send('switch', { id, channel: 'api' });
  assert.equal(inspect().contract.atRisk, true);
  step(50);
  assert.equal(lab().contract, undefined);
  assert.equal(lab().wins, 0);
  assert.equal(C.cash, cash);
  assert.match(lab().result, /Frist verpasst/);
});

test('Fachspezifische Kundenanfragen beschleunigen das Training oder senken den Verbrauch zeitweise', () => {
  for (const field of ['code', 'edge']) {
    const { run, W, C, lab, send } = setup();
    send('switch', { id: run({ field }), channel: 'api' });
    advance(W, 25);
    send('incident', { id: lab().incident.id, choice: 1 });
    W.t += 49; stepLab(C, W, .1);
    const power = trainingPower(C, 50), cost = compute(C).cost;
    send('incident', { id: lab().incident.id, choice: 0 });
    // cost ist schon gerundet, deshalb darf ein Euro Unterschied sein
    if (field === 'edge') assert.ok(Math.abs(compute(C).cost - cost * .75) <= 1);
    else assert.equal(trainingPower(C, 50), power * 1.3);
    W.t += 48; stepLab(C, W, .1);
    assert.equal(compute(C).cost, cost);
    assert.equal(trainingPower(C, 50), power);
    assert.ok(lab().incident);
    send('switch', { id: 0, channel: 'api' });
    assert.equal(lab().incident, undefined);
  }
});

test('Nur fertige GPUs trainieren und ältere Entscheidungen bleiben spielbar', () => {
  const { W, C, start, lab, send } = setup();
  start({ field: 'code' });
  C.rz.aiBuild = { start: W.t - 23.95, until: W.t + .05 };
  advance(W, .1);
  const p = lab().project;
  assert.ok(Math.abs(p.done - (50 + 100.5) * .05) < 1e-6);
  testAction(W, C, { type: 'skip' });
  advance(W, .1);
  assert.match(p.event, /^code[01]$/);
  p.event = 0;
  assert.equal(view(W, C.id).me.rz.lab.project.rate, 0);
  send('choice', { id: p.id, phase: 0, choice: 1 });
  assert.equal(p.phase, 1);
});

test('Im Soforttest zählt die Stärke im erlernten Fach, auch wenn das Hauptfach stärker ist', () => {
  const ctx = setup(), { lab, run, send } = ctx;
  const { begin, complete } = studyTools(ctx);
  const id = run({ field: 'code' });
  complete(begin(id, 'vision'));
  send('switch', { id, channel: 'api' });
  const model = lab().models[0];
  model.quality = 98;
  model.skills.vision.quality = 30;
  send('pilot', { id, slot: 0 });
  assert.equal(lab().wins, 0);
  assert.throws(() => send('contract', { id, slot: 0 }), GameError);
});
