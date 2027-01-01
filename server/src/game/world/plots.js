// Grundstücke für Firmen: Die Stadt weist neue aus, bevor in einem Stadtteil keins mehr frei ist. So findet jede Firma Platz,
// auch wenn sie erst spät dazukommt.
import { DISTRICTS, BRANCH, branchPrice } from '../data.js';
import { book } from '../finance.js';
import { footR } from '../city.js';
import { freePlotList, atPort, worldLog, clog, eur, pick, special, own, seatsShort, GameError } from './core.js';
import { freeLot } from './customers.js';

const RESERVE = { dorf: 2 }; // im Dorf starten neue Firmen, dort liegen immer zwei bereit, sonst eins
const RETRY = 24; // Spielstunden bis zum nächsten Versuch, wenn ein Stadtteil wirklich voll ist
const TIGHT = [0, 1, 2]; // erst mit viel Abstand suchen, dann enger

// Freier Bauplatz im Stadtteil: am liebsten mit Abstand zu den Nachbarn, sonst dichter. null = kein Platz mehr
export function findLot(W, d) {
  for (const t of TIGHT) { if (t > 1 && !atPort({ d })) break; const lot = freeLot(W, d, t); if (lot) return lot; }
  return null;
}
// Bäume weichen, wenn gebaut wird
export const clearTrees = (W, [x, y]) => { if (W.map.trees) W.map.trees = W.map.trees.filter(([a, b]) => Math.round(a) !== x || Math.round(b) !== y); };

// Neues Grundstück ausweisen
export function openPlot(W, d) {
  const lot = findLot(W, d);
  if (!lot) return null;
  const p = { x: lot[0], y: lot[1], d };
  W.plots.push(p); clearTrees(W, lot);
  return p;
}
// Läuft mit der Welt: In jedem Stadtteil bleibt mindestens ein Grundstück frei
export function stepPlots(W) {
  const free = {}, fresh = [];
  for (const p of freePlotList(W)) free[p.d] = (free[p.d] || 0) + 1;
  for (const d of Object.keys(DISTRICTS)) {
    if (d === 'doerfer' || (W.plotWait?.[d] || 0) > W.t) continue;
    for (let n = free[d] || 0; n < (RESERVE[d] || 1); n++) {
      if (openPlot(W, d)) { if (!fresh.includes(d)) fresh.push(d); continue; }
      (W.plotWait ||= {})[d] = W.t + RETRY; break;
    }
  }
  if (!fresh.length) return;
  const names = fresh.map((d) => DISTRICTS[d].name), last = names.pop();
  worldLog(W, `🏗️ Die Stadt schafft Platz für Firmen: Neue Grundstücke gibt es jetzt hier: ${names.length ? `${names.join(', ')} und ` : ''}${last}.`);
}

// Büro mieten: ein paar Räume im Haus eines Kunden. Nähe-Bonus und Plätze wie bei einer eigenen Niederlassung
export function rentOffice(C, W, d) {
  const R = BRANCH.office, name = DISTRICTS[d].name;
  const price = branchPrice(C.branches?.length || 0, true);
  if (C.cash < price) throw new GameError(`Ein Büro zu mieten kostet am Anfang ${eur(price)}.`);
  const houses = W.customers.filter((c) => c.d === d && !footR(c)), H = pick(houses.filter((c) => !special(c))) || houses[0];
  if (!H) throw new GameError(`Im Stadtteil ${name} vermietet gerade niemand Büros.`);
  book(C, 'ausb', -price);
  C.branches = [...(C.branches || []), { x: H.x, y: H.y, d, rent: true, until: W.t + R.hours }];
  clog(C, W, `Du mietest im Stadtteil ${name} ein paar Büros bei ${H.name} (${eur(price)}, danach ${eur(R.rent)} pro Tag). In ${R.hours} Spielstunden könnt ihr einziehen.`, 'ok');
  return `Büro im Stadtteil ${name} gemietet`;
}
// Niederlassung schließen. Für ein eigenes Haus gibt es einen Teil des Baupreises zurück, das Grundstück wird frei
export function closeBranch(C, W, d) {
  const b = C.branches?.find((x) => x.d === d), name = own(DISTRICTS, d)?.name;
  if (!b || !name) throw new GameError('Dort hast du keine Niederlassung.');
  const short = b.until ? 0 : seatsShort(C, BRANCH.max);
  if (short) throw new GameError(`Danach hätte${short === 1 ? ' eine Person' : `n ${short} Leute`} keinen Schreibtisch mehr. Schaff erst anderswo Platz.`);
  const back = b.rent ? 0 : Math.round((b.paid || BRANCH.price) * BRANCH.back);
  C.branches = C.branches.filter((x) => x !== b);
  if (back) book(C, 'ausb', back);
  clog(C, W, b.rent ? `Mietvertrag gekündigt: Das Büro im Stadtteil ${name} ist geräumt.` : `Die Niederlassung im Stadtteil ${name} ist geschlossen. Für Haus und Grundstück bekommst du ${eur(back)} zurück.`, 'ok');
  return `Niederlassung im Stadtteil ${name} geschlossen`;
}
