// Rückkehrer: gebessert, weitergebildet, und die Karte zeigt den Stand
import test from 'node:test';
import assert from 'node:assert/strict';
import { view } from '../src/game/world.js';
import { boomerBetter, boomerLearned } from '../src/game/world/staff.js';
import { BOOMERANG, careFactor, chatty, CERTS } from '../src/game/data.js';
import { freshWorld } from './helpers.js';

const app = (o) => ({ id: 9901, name: 'Finn', role: 'admin', skill: 6, sal: 640, certs: [], ...o });

test('Katastrophe kommt mit Sorgfaltstraining zurück, höchstens bis zur Grenze', () => {
  const a = app({ trait: 'katastrophe' });
  assert.deepEqual(boomerBetter(a, () => 0), ['Hat inzwischen ein Sorgfaltstraining gemacht.']);
  assert.ok(careFactor(a) < 1);
  const b = app({ trait: 'katastrophe', care: 2 });
  assert.deepEqual(boomerBetter(b, () => 0), []);
});

test('Frickler, Plaudertasche und Gemütlich bessern sich auf ihre Art, gute Eigenschaften bleiben', () => {
  const f = app({ trait: 'frickler', role: 'dev' }); boomerBetter(f, () => 0); assert.equal(f.review, true);
  const p = app({ trait: 'plaudertasche' }); boomerBetter(p, () => 0); assert.equal(chatty(p), false);
  const g = app({ trait: 'gemuetlich' }); boomerBetter(g, () => 0); assert.equal(g.trait, null);
  const m = app({ trait: 'mentor' }); assert.deepEqual(boomerBetter(m, () => 0), []); assert.equal(m.trait, 'mentor');
  const n = app({ trait: 'gemuetlich' }); assert.deepEqual(boomerBetter(n, () => BOOMERANG.better + 0.01), []);
});

test('Weiterbildung: neues passendes Zertifikat oder eine Stufe mehr', () => {
  const a = app({ skill: 10 });
  const s = boomerLearned(a, () => 0);
  assert.equal(a.certs.length, 1); assert.ok(CERTS[a.certs[0]].roles.includes('admin')); assert.match(s[0], /Zertifikat|das /);
  const b = app({ skill: 6, role: 'founder-only-role-without-certs' });
  boomerLearned(b, () => 0);
  assert.equal(b.skill, 7); assert.equal(b.claimed, 7);
});

test('Bewerberkarte zeigt den Trainingsstand des Rückkehrers', () => {
  const { W, C } = freshWorld();
  W.apps.push({ id: 9902, name: 'Finn', role: 'admin', skill: 6, sal: 640, certs: [], trait: 'katastrophe', care: 1, until: W.t + 50, boom: { co: C.id, skill: true, trait: true }, note: 'War früher hier.' });
  const a = view(W, C.id).apps.find((x) => x.id === 9902);
  assert.match(a.back.trait.text, /Sorgfaltstraining/);
});
