// KI-Assistent: Eingaben säubern, Antworten prüfen, Spielstand ohne verdeckte Werte. Ohne API-Schlüssel bleibt er aus.
import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, view, act, GameError } from '../src/game/world.js';
import { freshWorld } from './helpers.js';
import { RELEASES } from '../src/releases.js';
import { SYSTEM, AI, TARGETS, envVal, modelName, adminView, resetUsage, cleanQuestion, cleanAnswer, stateSummary, playerView, cleanAction, gateAction, seatFacts, ask, AssistantError } from '../src/assistant.js';

test('Fragen werden gesäubert und begrenzt', () => {
  assert.equal(cleanQuestion('  Wie stelle ich\u0007 ein?  ').q, 'Wie stelle ich  ein?');
  assert.ok(cleanQuestion('   ').error);
  assert.ok(cleanQuestion('x'.repeat(501)).error);
  assert.ok(cleanQuestion({}).error);
});

test('Antwort lässt nur bekannte und freigeschaltete Menüs durch', () => {
  const raw = JSON.stringify({ antwort: 'Schau bei den Bewerbern.', ziele: ['team.apps', 'soft', 'admin', 'handbook', '__proto__', 'team.apps'], spiel: true });
  const a = cleanAnswer(raw, ['tenders', 'team', 'firm']);
  assert.deepEqual(a.goals, ['team.apps', 'handbook']);
  assert.equal(a.game, true);
  assert.equal(cleanAnswer('kein JSON', []), null);
  assert.equal(cleanAnswer(JSON.stringify({ antwort: '', ziele: [] }), []), null);
  assert.ok(cleanAnswer(JSON.stringify({ antwort: 'x'.repeat(3000), ziele: [], spiel: true }), []).text.length <= 1500);
  assert.ok(TARGETS.length > 20);
});

test('Spielstand für den Assistenten enthält nur Sichtbares', () => {
  const { W, C } = freshWorld();
  advance(W, 24 * 2);
  const s = stateSummary(view(W, C.id, {}), ['tenders', 'team']);
  assert.match(s, /Kontostand/);
  assert.match(s, /Freigeschaltete Bereiche: tenders, team/);
  assert.doesNotMatch(s, /skill|undefined|NaN/i);
});

test('ohne API-Schlüssel ist der Assistent aus', async () => {
  if (AI.on) return;
  const { W, C } = freshWorld();
  await assert.rejects(ask(1, 'Hallo?', view(W, C.id, {}), []), (e) => e instanceof AssistantError && e.code === 503);
});

test('Werte aus der .env vertragen Kommentare und Leerzeichen', () => {
  assert.equal(envVal('# leer = claude-haiku-5-5'), '');
  assert.equal(envVal('  claude-sonnet-5-5   # klüger '), 'claude-sonnet-5-5');
  assert.equal(envVal(undefined), '');
  assert.equal(modelName(''), 'claude-haiku-5-5');
  assert.equal(modelName('kaputt mit leerzeichen'), 'claude-haiku-5-5');
  assert.equal(modelName('claude-sonnet-5-5'), 'claude-sonnet-5-5');
});

test('Verwaltung sieht die Nutzung und kann zurücksetzen', () => {
  const v = adminView();
  assert.ok(Array.isArray(v.users) && Array.isArray(v.recent));
  assert.equal(typeof v.perDay, 'number');
  assert.equal(resetUsage(999999), false);
  assert.equal(resetUsage(null), true);
});

test('Assistent sieht die ganze Spieleransicht, aber nicht mehr', () => {
  const { W, C } = freshWorld();
  advance(W, 24 * 6);
  const v = view(W, C.id, {});
  const s = playerView(v, ['tenders']);
  assert.match(s, /## Neues/);
  assert.ok(s.includes(v.me.log[0].text));
  assert.match(s, /## Team/);
  assert.match(s, /## Offene Anfragen/);
  assert.match(s, /## Firmen in der Stadt/);
  assert.doesNotMatch(s, /undefined|NaN|\[object/);
  assert.ok(s.length < 80000);
});

test('Assistent schlägt höchstens eine kleine, gültige Aktion vor', () => {
  const { W, C } = freshWorld();
  advance(W, 24 * 2);
  const v = view(W, C.id, {});
  const T = v.tenders.find((x) => !x.lock);
  assert.ok(T);
  const bid = cleanAction({ typ: 'bid', werte: JSON.stringify({ tenderId: T.id, pct: 93 }) }, v);
  assert.equal(bid.type, 'bid');
  assert.equal(bid.pct, 95);
  assert.match(bid.label, /Angebot 95 %/);
  // Unbekannte Kennungen, große oder gefährliche Aktionen und kaputte Werte gibt es nicht
  assert.equal(cleanAction({ typ: 'bid', werte: JSON.stringify({ tenderId: 999999, pct: 90 }) }, v), null);
  assert.equal(cleanAction({ typ: 'fire', werte: JSON.stringify({ employeeId: v.me.staff[0].id }) }, v), null);
  assert.equal(cleanAction({ typ: 'room', werte: JSON.stringify({ room: 'kueche' }) }, v), null);
  assert.equal(cleanAction({ typ: 'hack', werte: '{}' }, v), null);
  assert.equal(cleanAction({ typ: 'bid', werte: 'kein JSON' }, v), null);
  assert.equal(cleanAction({ typ: 'bid', werte: JSON.stringify({ tenderId: T.id, pct: 'viel' }) }, v), null);
  if (v.apps[0]) assert.equal(cleanAction({ typ: 'hire', werte: JSON.stringify({ appId: v.apps[0].id }) }, v).appId, v.apps[0].id);
  const founder = v.me.staff[0];
  assert.equal(cleanAction({ typ: 'certify', werte: JSON.stringify({ employeeId: founder.id, cert: 'Drucksysteme-Techniker' }) }, v)?.cert, founder.role === 'tech' ? 'pr1' : undefined);
  // In der Antwort: nur bei Spielfragen, sonst fällt die Aktion weg
  const raw = { antwort: 'Mach ich klar.', ziele: [], spiel: true, aktion: { typ: 'bid', werte: JSON.stringify({ tenderId: T.id, pct: 90 }) } };
  assert.equal(cleanAnswer(JSON.stringify(raw), [], v).action.tenderId, T.id);
  assert.equal(cleanAnswer(JSON.stringify({ ...raw, spiel: false }), [], v).action, undefined);
  assert.equal(cleanAnswer(JSON.stringify({ ...raw, aktion: null }), [], v).action, undefined);
});

test('Knopf nur, wenn die Aktion wirklich klappt (Probelauf wie beim Server)', () => {
  const { W, C } = freshWorld();
  advance(W, 24 * 2);
  const check = (a) => { try { act(structuredClone(W), C.id, a); return null; } catch (err) { if (err instanceof GameError) return err.message; throw err; } };
  // Büro voll: Einstellen darf keinen Knopf bekommen, der Grund steht in der Antwort
  const ap = W.apps.find((x) => x.role !== 'dev' && x.role !== 'sales');
  assert.ok(ap);
  while (C.staff.length < 3) C.staff.push({ ...C.staff[0], id: 90000 + C.staff.length, founder: false });
  const v = view(W, C.id, {});
  const out = gateAction({ text: 'Klar.', goals: [], game: true, action: cleanAction({ typ: 'hire', werte: JSON.stringify({ appId: ap.id }) }, v) }, check);
  assert.equal(out.action, undefined);
  assert.match(out.text, /Einen Knopf gibt es dafür gerade nicht: .*(voll|Platz)/);
  assert.match(seatFacts(C), /Büro \(für alle Rollen\): 0 frei/);
  assert.equal(W.apps.some((x) => x.id === ap.id), true, 'Probelauf ändert die echte Welt nicht');
  // Mit freiem Platz bleibt der Knopf
  C.staff.length = 1;
  const ok = gateAction({ text: 'Klar.', goals: [], game: true, action: cleanAction({ typ: 'hire', werte: JSON.stringify({ appId: ap.id }) }, view(W, C.id, {})) }, check);
  assert.equal(ok.action?.appId, ap.id);
});

test('Assistent kennt Handbuch und Versionshinweise', () => {
  assert.match(SYSTEM, /## Worum es geht/);
  assert.ok(SYSTEM.includes(`Version ${RELEASES[0].version}`));
  assert.ok(SYSTEM.includes(RELEASES[0].title));
  assert.doesNotMatch(SYSTEM, /undefined/);
  assert.match(SYSTEM, /## Anfragen gewinnen/);
  assert.match(SYSTEM, /Datensicherung Experte \(für Systemadmin, setzt Datensicherung Basis voraus\)/);
  assert.doesNotMatch(SYSTEM, /NaN|\[object/);
});
