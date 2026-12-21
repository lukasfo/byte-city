// Bumerang-Bewerber: Wer gegangen ist, bewirbt sich später bei der alten Firma wieder
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, view } from '../src/game/world.js';
import { freshWorld } from './helpers.js';

test('Entlassene kommen als Bewerber zurück, die alte Firma kennt sie', () => {
  let back = null;
  for (let run = 0; run < 20 && !back; run++) {
    const { W, C } = freshWorld();
    const ap = W.apps.find((a) => a.role !== 'dev');
    act(W, C.id, { type: 'hire', appId: ap.id });
    const e = C.staff[1];
    e.worked = 30; e.traitKnown = !!e.trait;
    act(W, C.id, { type: 'fire', employeeId: e.id });
    if (!W.alumni?.length) continue;
    W.apps = W.apps.filter((x) => x.name !== e.name);
    W.alumni[0].at = W.t + 1;
    advance(W, 2);
    const a = W.apps.find((x) => x.boom);
    if (!a) continue;
    back = { W, C, a, e };
  }
  assert.ok(back, 'Bumerang kam in 20 Versuchen nie');
  const { W, C, a, e } = back;
  assert.match(a.note, /früher bei/);
  const v = view(W, C.id).apps.find((x) => x.id === a.id);
  assert.ok(v.back);
  assert.equal(v.cvMin, a.skill); // bekannte Stufe, ggf. nach Weiterbildung eine höher
  assert.ok(a.skill >= e.skill && a.skill <= e.skill + 1);
  act(W, C.id, { type: 'hire', appId: a.id });
  const n = C.staff.find((x) => x.name === e.name);
  assert.equal(n.worked, 24);
  assert.equal(n.boom, undefined);
});
