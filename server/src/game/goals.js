// Ziele: Wochen-Aufgaben und Firmenkarriere (roter Faden). Erfolge/Abzeichen stehen in awards.js.
import { rank } from './data.js';
import { stats, WEEK } from './awards.js';

// Kennzahlen, die als Zähler steigen. Wochen-Aufgaben messen den Zuwachs seit Wochenbeginn.
const METRIC = {
  won: (C) => stats(C).won,
  done: (C) => C.done,
  tickets: (C) => (C.tk?.done || 0) - (C.tk?.late || 0),
  ms: (C) => stats(C).msSold || 0,
  care: (C) => stats(C).care || 0,
  kanzlei: (C) => stats(C).ctKanzlei || 0,
  school: (C) => stats(C).doneSchool || 0,
  contracts: (C) => stats(C).ctNew || 0,
};

// n(lvl) = Zielmenge, lvl = ab welchem Zehner der Firmenstufe (rank) die Aufgabe vorkommt
const TASKS = [
  { id: 'won', m: 'won', icon: '🎯', t: (n) => `Gewinne ${n} Anfragen`, n: (l) => 2 + l },
  { id: 'done', m: 'done', icon: '🔧', t: (n) => `Schließe ${n} Projekte ab`, n: (l) => 2 + l },
  { id: 'tickets', m: 'tickets', icon: '🎫', t: (n) => `Erledige ${n} Tickets ohne Beschwerde`, n: (l) => 3 + l * 2, need: (C) => (C.tk?.done || 0) > 0 },
  { id: 'ms', m: 'ms', icon: '📦', t: (n) => `Bring ${n} Managed Services an den Kunden`, n: (l) => 1 + Math.floor(l / 2) },
  { id: 'care', m: 'care', icon: '☕', t: (n) => `Pflege ${n}-mal deine Kunden (Besuch, Gespräch, Geschenk)`, n: (l) => 2 + Math.floor(l / 2), need: (C, x) => x.contracts > 0 },
  { id: 'kanzlei', m: 'kanzlei', icon: '🧾', t: (n) => (n === 1 ? 'Gewinne eine Kanzlei als Wartungskunden' : `Gewinne ${n} Kanzleien als Wartungskunden`), n: (l) => (l >= 3 ? 2 : 1), lvl: 2 },
  { id: 'school', m: 'school', icon: '🏫', t: (n) => (n === 1 ? 'Mach ein Projekt bei einer Schule fertig' : `Mach ${n} Projekte bei Schulen fertig`), n: (l) => (l >= 4 ? 2 : 1), lvl: 3 },
  { id: 'contracts', m: 'contracts', icon: '📄', t: (n) => (n === 1 ? 'Gewinne einen neuen Wartungskunden' : `Gewinne ${n} neue Wartungskunden`), n: (l) => 1 + Math.floor(l / 2) },
];

// Firmenkarriere: immer der nächste große Schritt
const CAREER = [
  { t: 'Gewinne deinen ersten Auftrag', ok: (C) => stats(C).won >= 1 },
  { t: 'Schließ dein erstes Projekt ab', ok: (C) => C.done >= 1 },
  { t: 'Hol dir den ersten Wartungskunden', ok: (C, x) => x.contracts >= 1 || (stats(C).ctNew || 0) >= 1 },
  { t: 'Stell jemanden ein', ok: (C) => C.staff.filter((e) => !e.temp).length >= 2 },
  { t: 'Erreiche Stufe 20', ok: (C) => C.lvl >= 20 },
  { t: 'Zieh aus der Garage aus', ok: (C) => (C.stage || 1) >= 2 },
  { t: 'Verkauf deinen ersten Managed Service', ok: (C) => (stats(C).msSold || 0) >= 1 },
  { t: 'Erreiche Stufe 30', ok: (C) => C.lvl >= 30 },
  { t: 'Mach dein erstes Zertifikat', ok: (C, x) => x.certs > 0 },
  { t: 'Eröffne eine Niederlassung', ok: (C) => (C.branches || []).length > 0 },
  { t: 'Gewinne einen Großauftrag', ok: (C) => (stats(C).bigWon || 0) >= 1 },
  { t: 'Erreiche Stufe 40', ok: (C) => C.lvl >= 40 },
  { t: 'Bau eine Firmenzentrale', ok: (C) => (C.stage || 1) >= 4 },
  { t: 'Gewinne einen Konzern als Kunden', ok: (C) => (stats(C).corpWon || 0) >= 1 },
  { t: 'Erreiche Stufe 50', ok: (C) => C.lvl >= 50 },
  { t: 'Bau den Tech-Campus', ok: (C) => (C.stage || 1) >= 5 },
  { t: 'Werde IT-Konzern (Stufe 60)', ok: (C) => C.lvl >= 60 },
  { t: 'Bau ein eigenes Rechenzentrum', ok: (C) => !!C.rz && !C.rz.until },
  { t: 'Werde Digitalkonzern (Stufe 70)', ok: (C) => C.lvl >= 70 },
  { t: 'Bau der Stadt ein Wahrzeichen', ok: (C) => (stats(C).landmark || 0) >= 1 },
  { t: 'Werde Technologiekonzern (Stufe 80)', ok: (C) => C.lvl >= 80 },
  { t: 'Werde Global Player (Stufe 90)', ok: (C) => C.lvl >= 90 },
  { t: 'Erreiche das Tech-Imperium (Stufe 100)', ok: (C) => C.lvl >= 100 },
];

const reward = (lvl) => ({ cash: 100 + lvl * 150, rep: 2 + lvl });

export function step(W, H) {
  const wk = Math.floor(W.t / WEEK);
  for (const C of Object.values(W.companies)) {
    if (C.bot) continue;
    const x = H.extra(C);
    if (!C.goals || C.goals.week !== wk) newWeek(W, C, wk, x, H);
    for (const g of C.goals.list) {
      if (g.done) continue;
      const T = TASKS.find((k) => k.id === g.id);
      if (!T || METRIC[T.m](C) - g.base < g.n) continue;
      g.done = W.t;
      H.book(C, 'ziel', g.cash); C.earned += g.cash; C.rep += g.rep;
      H.clog(C, W, `Wochenziel geschafft: ${T.icon} ${T.t(g.n)}. Bonus ${H.eur(g.cash)} und etwas Ruf.`, 'ok');
      H.pop(W, C.x, C.y, 'star', 'Wochenziel', C, true);
    }
    // Karriere: einen Schritt weiter, sobald erreicht (Hinweis im Bericht)
    const i = CAREER.findIndex((s) => !s.ok(C, x));
    const idx = i < 0 ? CAREER.length : i;
    if (C.career != null && idx > C.career && idx < CAREER.length) H.clog(C, W, `Nächster großer Schritt: ${CAREER[idx].t}.`);
    C.career = idx;
  }
}

function newWeek(W, C, wk, x, H) {
  const lvl = Math.min(7, rank(C.lvl)), pool = TASKS.filter((T) => (T.lvl || 1) <= lvl && (!T.need || T.need(C, x)));
  const pick = [];
  while (pick.length < 3 && pick.length < pool.length) { const T = pool[Math.floor(Math.random() * pool.length)]; if (!pick.includes(T)) pick.push(T); }
  const missed = C.goals ? C.goals.list.filter((g) => !g.done).length : 0;
  const r = reward(lvl);
  C.goals = { week: wk, list: pick.map((T) => ({ id: T.id, n: T.n(lvl), base: METRIC[T.m](C), cash: r.cash, rep: r.rep })) };
  if (W.t > 1) H.clog(C, W, `Neue Woche, neue Ziele: ${pick.map((T) => `${T.icon} ${T.t(T.n(lvl))}`).join(', ')}.${missed ? ' Was letzte Woche liegen blieb, ist verfallen.' : ''}`);
}

export function viewFor(W, C, H) {
  if (!C || C.bot || !C.goals) return null;
  const x = H.extra(C);
  const i = CAREER.findIndex((s) => !s.ok(C, x));
  return {
    weekEnd: (C.goals.week + 1) * WEEK,
    list: C.goals.list.map((g) => {
      const T = TASKS.find((k) => k.id === g.id);
      return { id: g.id, icon: T.icon, text: T.t(g.n), have: Math.min(g.n, Math.max(0, METRIC[T.m](C) - g.base)), n: g.n, done: !!g.done, bonus: g.cash };
    }),
    career: { step: i < 0 ? CAREER.length : i + 1, of: CAREER.length, next: i < 0 ? null : CAREER[i].t },
  };
}
