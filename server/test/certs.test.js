// Zertifikate-Übersicht: verpasste Anfragen zählen nur, wenn allein das Zertifikat fehlt
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newTender, resolveTender } from '../src/game/world/market.js';
import { certUnlock, certMissed } from '../src/game/world/core.js';
import { view, lockReason } from '../src/game/world.js';
import { DISTRICTS, SERVICES } from '../src/game/data.js';
import { freshWorld } from './helpers.js';

function setup(tries = 5) {
  const { W, C } = freshWorld({ bots: 0 });
  C.lvl = SERVICES.datev.lvl;
  W.tenders = [];
  for (const cu of W.customers.filter((c) => c.services.includes('datev') && DISTRICTS[c.d].lvl <= C.lvl && c.corp == null)) {
    const T = newTender(W, cu, 'datev');
    T.direct = null;
    if (/DATEV/.test(lockReason(C, W, T)) && certUnlock(C, W, T)) return { W, C, T };
    W.tenders = [];
  }
  if (tries > 1) return setup(tries - 1); // selten hat eine Zufallswelt keinen passenden Kunden
  throw new Error('kein passender DATEV-Kunde');
}

test('Fehlendes Zertifikat wird als verpasste Anfrage gezählt', () => {
  const { W, C, T } = setup();
  assert.equal(certUnlock(C, W, T), 'datev');
  assert.equal(view(W, C.id).me.certMiss.open.datev, 1);
  resolveTender(W, T);
  assert.equal(certMissed(C, W).datev, 1);
  assert.equal(view(W, C.id).me.certMiss.past.datev, 1);
  W.t += 8 * 24;
  assert.equal(certMissed(C, W).datev, undefined);
});

test('Mit Zertifikat oder bei anderem Sperrgrund kein Hinweis', () => {
  const { W, C, T } = setup();
  C.staff[0].certs = ['datev'];
  assert.equal(certUnlock(C, W, T), null);
  C.staff[0].certs = [];
  C.lvl = 1; // Stufe zu niedrig: das Zertifikat allein hilft nicht
  if (lockReason(C, W, T) && !/DATEV/.test(lockReason(C, W, T))) assert.equal(certUnlock(C, W, T), null);
});
