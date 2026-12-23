// Bewerber: Von jeder Sparte steht immer mindestens jemand auf der Liste, fehlende Rollen rücken sofort nach
import test from 'node:test';
import assert from 'node:assert/strict';
import { advance } from '../src/game/world.js';
import { JOBS, ROLES } from '../src/game/data.js';
import { freshWorld } from './helpers.js';

test('Jede Rolle ist unter den Bewerbern, auch nachdem alle Vertriebler weg sind', () => {
  const { W } = freshWorld();
  advance(W, 3);
  for (const r of Object.keys(ROLES)) assert.ok(W.apps.some((a) => a.role === r), `${ROLES[r]} fehlt`);
  W.apps = W.apps.filter((a) => a.role !== 'sales' && a.role !== 'tech');
  advance(W, 0.2);
  assert.ok(W.apps.some((a) => a.role === 'sales'), 'Vertriebler sofort wieder da');
  assert.ok(W.apps.some((a) => a.role === 'tech'), 'Techniker sofort wieder da');
});

test('Auch beim Fachkräftemangel ist jede Sparte vertreten', () => {
  const { W } = freshWorld();
  W.event = { id: 'fachkraefte', until: W.t + 72 };
  W.apps = [];
  advance(W, 0.2);
  for (const r of Object.keys(ROLES)) assert.ok(W.apps.some((a) => a.role === r), `${ROLES[r]} fehlt`);
});

test('Der Arbeitsmarkt füllt sich bis zur Zielgröße, keine Sparte kommt zu kurz', () => {
  const { W, C } = freshWorld();
  W.companies = { [C.id]: C }; C.soft = { lvl: 1 }; // ohne Computer-Firmen, damit niemand einstellt
  W.nextEvent = W.t + 1e6; W.event = null;
  advance(W, 60);
  let sum = 0;
  for (let i = 0; i < 48; i++) {
    advance(W, 2); sum += W.apps.length;
    assert.ok(W.apps.length <= JOBS.size + 2, `${W.apps.length}`); // ehemalige Mitarbeiter dürfen dazukommen
    for (const r of Object.keys(ROLES)) assert.ok(W.apps.filter((a) => a.role === r).length >= JOBS.min, ROLES[r]);
  }
  assert.ok(sum / 48 >= JOBS.size - 2, `im Schnitt ${sum / 48}`);
});

test('Beim Fachkräftemangel wird die Auswahl kleiner, aber nie leer', () => {
  const { W } = freshWorld();
  advance(W, 30);
  W.event = { id: 'fachkraefte', until: W.t + 72 };
  advance(W, 65);
  assert.ok(W.apps.length < JOBS.size - 4, `${W.apps.length}`);
  for (const r of Object.keys(ROLES)) assert.ok(W.apps.some((a) => a.role === r), ROLES[r]);
});
