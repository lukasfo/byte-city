// Nachfrage: wächst mit den aktiven Firmen, fällt durch inaktive aber nie unter die Untergrenze
import test from 'node:test';
import assert from 'node:assert/strict';
import { act } from '../src/game/world.js';
import { DEMAND, addCompany, cityDemand, firmActive } from '../src/game/world/core.js';
import { SPEEDS } from '../src/game/data.js';
import { freshWorld } from './helpers.js';

const fill = (W, n) => { while (Object.keys(W.companies).length < n) addCompany(W, { userId: 1000 + Object.keys(W.companies).length, name: `Firma ${Object.keys(W.companies).length}` }); };
const sleep = (W) => { for (const F of Object.values(W.companies)) if (!F.bot) { F.seen.t = -1e9; F.lastAct = -1e9; } };

test('Kleine Stadt bleibt wie bisher, viele aktive Firmen bringen mehr Nachfrage bis zur Obergrenze', () => {
  const { W } = freshWorld();
  assert.equal(cityDemand(W), 1);
  let last = cityDemand(W);
  for (const n of [8, 16, 24, 32]) { fill(W, n); assert.ok(cityDemand(W) > last, `${n} Firmen`); last = cityDemand(W); }
  assert.ok(last > DEMAND.floor.max, 'über der alten Obergrenze');
  for (let i = 0; i < 40; i++) W.companies[`x${i}`] = { bot: true }; // mehr, als Grundstücke da sind
  assert.equal(cityDemand(W), DEMAND.max);
});

test('Inaktive Firmen treiben die Nachfrage nicht hoch, senken sie aber auch nicht unter die Untergrenze', () => {
  const { W } = freshWorld();
  fill(W, 32);
  const busy = cityDemand(W);
  sleep(W);
  assert.ok(cityDemand(W) < busy);
  assert.equal(cityDemand(W), DEMAND.floor.max);
});

test('Aktiv heißt: in den letzten echten Tagen gespielt, egal wie schnell die Welt läuft', () => {
  for (const speed of Object.keys(SPEEDS)) {
    const { W, C } = freshWorld();
    W.speed = speed;
    const day = 86400 / SPEEDS[speed].secPerHour;
    W.t += day * (DEMAND.days - 0.5);
    assert.ok(firmActive(W, C), `${speed}: kurz weg zählt noch`);
    W.t += day;
    assert.ok(!firmActive(W, C), `${speed}: länger weg zählt nicht`);
    act(W, C.id, { type: 'seen' });
    assert.ok(firmActive(W, C), `${speed}: wieder da`);
  }
});
