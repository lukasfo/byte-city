// Stadtzeitung „Funkelfurter Bote“: Einmal pro Spieltag, kurz nach Mitternacht, erscheint eine Ausgabe mit den
// Stadtnachrichten des Vortags. Sie nimmt nur, was ohnehin im Stadt-Logbuch steht (W.log mit Art k),
// sortiert nach Wichtigkeit und Rubrik und macht die wichtigste Meldung zur Schlagzeile.
// Dazu ein kleiner Kasten „Lage in der Stadt“ mit laufendem Ereignis, Saisonzeiten und offenen Anfragen.
import { currentEvent } from './core.js';

export const PAPER = { name: 'Funkelfurter Bote', keep: 7, max: 8, maxSmall: 2 };

// Wie wichtig eine Art von Meldung ist (höher = weiter vorne) und in welche Rubrik sie gehört
const KINDS = {
  cup: [100, 'stadt'], titles: [90, 'stadt'], landmark: [85, 'stadt'], event: [80, 'stadt'], zeroday: [80, 'technik'],
  bigWon: [75, 'wirtschaft'], big: [70, 'wirtschaft'], hackPolice: [70, 'polizei'], level: [65, 'firmen'], corp: [60, 'wirtschaft'],
  leak: [60, 'technik'], city: [58, 'stadt'], launch: [55, 'technik'], spec: [55, 'firmen'], fiber: [62, 'technik'], fiber2: [58, 'technik'], admin: [55, 'stadt'], growth: [50, 'stadt'],
  cyber: [48, 'polizei'], cyberSaved: [44, 'polizei'], takeover: [45, 'wirtschaft'], fullsw: [46, 'wirtschaft'], corps: [47, 'wirtschaft'], corp1: [47, 'wirtschaft'], merge: [45, 'wirtschaft'], prodsale: [45, 'technik'],
  crash: [45, 'technik'], quit: [42, 'wirtschaft'], rz: [40, 'firmen'], iso: [40, 'firmen'], auditFail: [42, 'firmen'], season: [38, 'stadt'], hype: [36, 'technik'],
  prodend: [35, 'technik'], branch: [35, 'firmen'], build: [35, 'firmen'], settle: [34, 'firmen'], hackDeface: [32, 'polizei'],
  hackDdos: [32, 'polizei'], move: [30, 'wirtschaft'], poach: [30, 'wirtschaft'], switch: [28, 'wirtschaft'], trouble: [26, 'firmen'],
  staff: [22, 'firmen'], teamevent: [20, 'firmen'], grow: [20, 'wirtschaft'], gossip: [15, 'klatsch'], seek: [10, 'wirtschaft'], job: [8, 'wirtschaft'],
};
// Kleinkram, von dem höchstens PAPER.maxSmall Meldungen reinkommen (sonst füllen Ausschreibungen die ganze Zeitung)
const SMALL = new Set(['job', 'seek', 'grow', 'teamevent', 'staff', 'switch']);
// Stadtgeflüster: höchstens eine Meldung pro Ausgabe, damit es eine Zeitung bleibt und kein Klatschblatt
const ONCE = new Set(['gossip']);
export const RUBRICS = { stadt: 'Stadt', wirtschaft: 'Wirtschaft', firmen: 'Aus den Firmen', technik: 'Technik', polizei: 'Polizeibericht', klatsch: 'Stadtgeflüster' };

const day = (t) => Math.floor(t / 24);

// Eine Ausgabe für den Spieltag d (Stunden d*24 bis d*24+24)
export function makeEdition(W, d, seasons = []) {
  const from = d * 24, to = from + 24;
  const all = (W.log || []).filter((l) => l.t >= from && l.t < to && l.k && KINDS[l.k])
    .map((l) => ({ k: l.k, t: l.t, text: l.k === 'gossip' ? l.text.replace(/^Stadtgeflüster: /, '') : l.text, prio: KINDS[l.k][0], r: KINDS[l.k][1] }))
    .sort((a, b) => b.prio - a.prio || b.t - a.t);
  const items = [];
  let small = 0;
  const once = new Set();
  for (const x of all) {
    if (items.length >= PAPER.max) break;
    if (ONCE.has(x.k)) { if (once.has(x.k)) continue; once.add(x.k); }
    if (SMALL.has(x.k)) { if (small >= PAPER.maxSmall) continue; small++; }
    items.push(x);
  }
  const ev = currentEvent(W);
  return {
    no: (W.paperNo = (W.paperNo || 0) + 1), d, t: to,
    top: items[0] || null, items: items.slice(1),
    more: Math.max(0, all.length - items.length),
    lage: { event: ev ? { name: ev.name } : null, seasons, tenders: (W.tenders || []).length, firms: Object.keys(W.companies || {}).length },
  };
}

// Einmal pro Stunde aufrufen: Zum Tageswechsel erscheint die Ausgabe des Vortags
export function stepPaper(W, seasons) {
  const today = day(W.t);
  if (W.paperDay == null) { W.paperDay = today; return; } // neue Welt oder alter Spielstand: ab dem nächsten Tag
  if (today <= W.paperDay) return;
  const E = makeEdition(W, today - 1, seasons);
  W.paperDay = today;
  (W.papers ||= []).unshift(E);
  if (W.papers.length > PAPER.keep) W.papers.length = PAPER.keep;
}
