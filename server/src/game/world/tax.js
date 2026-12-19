// Gewerbesteuer und Wirtschaftsförderung: bremst die Großen und hilft den Kleinen, ohne die Angebotswertung anzufassen.
// Einmal pro Spieltag, nachdem die Finanzen den Vortag abgeschlossen haben:
// - Spielerfirmen ab der Hälfte des Firmenwerts der größten Spielerfirma zahlen Steuer auf den Gewinn des Vortags,
//   gestaffelt: kleine Gewinne bleiben frei, sehr hohe Gewinne werden deutlich besteuert.
// - Ein Teil davon geht als Wirtschaftsförderung an die Spielerfirmen, die weit hinten liegen (je weiter, desto mehr),
//   höchstens ein Viertel des eigenen Umsatzes vom Vortag: Die Förderung hilft, ersetzt aber nicht das eigene Geschäft.
//   Wer gefördert wird, zahlt keine Gewerbesteuer.
// Computer-Firmen und Testfirmen sind außen vor. Erst ab einer gewissen Größe der Spitze (minBest), und nur wenn es
// überhaupt Firmen zu fördern gibt: Ohne kleine Firmen fällt keine Steuer an.
import { book } from '../finance.js';
import { value, clog, eur } from './core.js';

export const TAX = {
  // [bis Tagesgewinn, Satz] – Satz gilt nur für den Teil des Gewinns in dieser Stufe
  brackets: [[5000, 0], [15000, 0.2], [40000, 0.35], [Infinity, 0.5]],
  free: 0.5, // unter diesem Anteil am Wert der größten Spielerfirma: keine Steuer, dafür Förderung
  back: 0.6, // so viel der eingenommenen Steuer geht als Förderung zurück an die Kleinen
  cap: 8000, // höchstens so viel Förderung pro Firma und Spieltag
  ofRev: 0.25, // und höchstens dieser Anteil am eigenen Umsatz des Vortags: Wer nichts verdient, bekommt nichts
  minBest: 100000,
};
// Geldbewegungen, die kein Gewinn sind (Kredite, Steuer selbst, Förderung, Ausgleich der Verwaltung)
const NOT_PROFIT = new Set(['kred', 'tilg', 'steuer', 'foerd', 'amt']);
export const dayProfit = (cats) => Object.entries(cats || {}).reduce((a, [k, v]) => (NOT_PROFIT.has(k) ? a : a + v), 0);
// Umsatz des Vortags: alle Einnahmen ohne Kredite, Förderung und Ausgleich der Verwaltung
export const dayRevenue = (cats) => Object.entries(cats || {}).reduce((a, [k, v]) => (NOT_PROFIT.has(k) || v <= 0 ? a : a + v), 0);
export function taxOn(profit) {
  let t = 0, lo = 0;
  for (const [hi, rate] of TAX.brackets) { if (profit > lo) t += (Math.min(profit, hi) - lo) * rate; lo = hi; }
  return Math.round(t);
}

export function stepTax(W) {
  const day = Math.floor(W.t / 24);
  if (W.taxDay == null) { W.taxDay = day; return; }
  if (day <= W.taxDay) return;
  W.taxDay = day;
  const players = Object.values(W.companies).filter((C) => !C.bot && !C.test);
  const vals = players.map((C) => [C, value(C, W)]);
  const best = Math.max(0, ...vals.map(([, v]) => v));
  if (best < TAX.minBest) return;
  const needy = vals.filter(([, v]) => v / best < TAX.free).map(([C, v]) => [C, (TAX.free - Math.max(0, v / best)) / TAX.free]);
  if (!needy.length) return;
  let pool = 0;
  for (const [C, v] of vals) {
    if (v / best < TAX.free) continue;
    const last = C.fin?.days?.at(-1);
    if (!last || last[0] !== day - 1) continue;
    const profit = dayProfit(last[1]), t = taxOn(profit);
    if (t <= 0) continue;
    book(C, 'steuer', -t); pool += t;
    if (!C.taxSeen) { C.taxSeen = true; clog(C, W, `🏛️ Gewerbesteuer: Deine Firma gehört zu den Großen der Stadt. Auf hohe Tagesgewinne zahlst du ab jetzt Gewerbesteuer, gestern ${eur(t)} bei ${eur(profit)} Gewinn. Damit fördert die Stadt kleine Firmen. Details stehen in den Finanzen.`, 'ko'); }
  }
  W.taxLast = { day: day - 1, pool, aid: 0 };
  if (!pool) return;
  const sum = needy.reduce((a, [, w]) => a + w, 0), avail = pool * TAX.back;
  for (const [C, w] of needy) {
    const last = C.fin?.days?.at(-1);
    const rev = last && last[0] === day - 1 ? dayRevenue(last[1]) : 0;
    const g = Math.min(TAX.cap, Math.round(rev * TAX.ofRev), Math.round((avail * w) / sum));
    if (g < 1) continue;
    book(C, 'foerd', g); W.taxLast.aid += g;
    if (!C.aidSeen) { C.aidSeen = true; clog(C, W, `🏛️ Wirtschaftsförderung: Die Stadt unterstützt kleinere IT-Firmen mit einem täglichen Zuschuss, bezahlt aus der Gewerbesteuer der Großen. Heute bekommst du ${eur(g)}. Je weiter du hinter der Spitze liegst und je mehr du selbst umsetzt, desto mehr gibt es.`, 'ok'); }
  }
}
