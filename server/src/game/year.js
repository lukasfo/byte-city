// Jahresabschluss: Am Ende jedes Spieljahres (12 Spielwochen) bekommt jede Firma einen Rückblick,
// und die Firma mit dem größten Wachstum holt den Jahrespokal. Die Welt läuft danach einfach weiter.
import { WEEK } from './awards.js';

export const YEAR = WEEK * 12;
const HIST = 5; // so viele Jahresberichte bleiben je Firma gespeichert

// Größte Panne des Jahres: nur die schwerste wird gemerkt (weight in Euro)
export function noteFlop(C, W, weight, text) {
  if (C.bot) return;
  const y = Math.floor(W.t / YEAR);
  if (!C.yr || C.yr.y !== y) return;
  if (!C.yr.flop || weight > C.yr.flop.w) C.yr.flop = { w: Math.round(weight), text };
}
// Arbeitsstunden pro Person im laufenden Jahr (für die Mitarbeiterin oder den Mitarbeiter des Jahres)
export function noteWork(C, e, h) { if (!C.bot) e.yh = (e.yh || 0) + h; }

function start(W, C, H, y) {
  C.yr = { y, value: H.value(C, W), earned: C.earned, done: C.done, months: [], lastEarned: C.earned, wk: Math.floor(W.t / WEEK) };
  for (const e of C.staff) e.yh = 0;
}

// Einmal pro Simulationsschritt
export function step(W, H) {
  const y = Math.floor(W.t / YEAR), wk = Math.floor(W.t / WEEK);
  if (W.year == null) W.year = y;
  for (const C of Object.values(W.companies)) {
    if (C.bot) continue;
    if (!C.yr) start(W, C, H, y);
    // Monatsumsatz (eine Spielwoche = ein Monat)
    if (wk > C.yr.wk) { C.yr.months.push({ m: C.yr.wk % 12, earned: Math.round(C.earned - C.yr.lastEarned) }); C.yr.lastEarned = C.earned; C.yr.wk = wk; }
  }
  if (y <= W.year) return;
  // Jahreswechsel
  const done = W.year, rows = [];
  for (const C of Object.values(W.companies)) {
    const growth = C.yr ? H.value(C, W) - C.yr.value : 0;
    rows.push({ C, growth });
  }
  rows.sort((a, b) => b.growth - a.growth);
  const champ = rows[0] && rows[0].growth > 0 ? rows[0].C : null;
  if (champ) {
    champ.cups = (champ.cups || 0) + 1;
    H.chron(champ, W, '🏆', `Jahrespokal für Jahr ${done + 1}`);
    H.worldLog(W, `🏆 Jahrespokal für Jahr ${done + 1}: ${champ.name} ist am stärksten gewachsen. Glückwunsch!`, 'cup');
    H.pop(W, champ.x, champ.y, 'trophy', '🏆 Jahrespokal', champ);
  }
  for (const { C, growth } of rows) {
    if (C.bot || !C.yr) continue;
    const months = C.yr.months.filter((x) => x.earned > 0).sort((a, b) => b.earned - a.earned);
    const loyal = Object.entries(W.contracts).filter(([, ct]) => ct.co === C.id).sort((a, b) => a[1].since - b[1].since)[0];
    const star = [...C.staff].sort((a, b) => (b.yh || 0) - (a.yh || 0))[0];
    const rep = {
      year: done + 1, growth: Math.round(growth), earned: Math.round(C.earned - C.yr.earned), done: C.done - C.yr.done,
      bestMonth: months[0] ? months[0].m : null, loyal: loyal ? H.customerName(W, Number(loyal[0])) : null,
      flop: C.yr.flop?.text || null, star: star && (star.yh || 0) > 0 ? { name: star.founder ? 'Du selbst' : star.name, hours: Math.round(star.yh) } : null,
      place: rows.findIndex((r) => r.C === C) + 1, of: rows.length, cup: C === champ, champ: champ ? champ.name : null,
    };
    (C.years ||= []).unshift(rep);
    if (C.years.length > HIST) C.years.length = HIST;
    H.clog(C, W, `📜 Das Jahr ${done + 1} ist vorbei. Dein Jahresbericht liegt im Bereich Firma.${C === champ ? ' Und: Du holst den Jahrespokal! 🏆' : ''}`, 'ok');
  }
  W.year = y;
  for (const C of Object.values(W.companies)) if (!C.bot) start(W, C, H, y);
}

export function viewFor(W, C) {
  if (!C) return null;
  return { years: C.years || [], cups: C.cups || 0, yearEnd: (Math.floor(W.t / YEAR) + 1) * YEAR };
}
