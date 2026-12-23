// Balancing-Simulation: verschiedene Spielertypen gegen 3 Computer-Firmen
// Aufruf: node server/tools/balance.mjs [Pfad zu src/game] [Tage] [Läufe] [Strategien,kommagetrennt]
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
// Pfade über fileURLToPath/pathToFileURL: funktioniert auch unter Windows und mit Leer- oder Sonderzeichen im Pfad
const root = process.argv[2] ? path.resolve(process.argv[2]) : fileURLToPath(new URL('../src/game', import.meta.url));
const mod = (f) => import(pathToFileURL(path.join(root, f)).href);
const { createWorld, advance, addCompany, act, ranking, value, lockReason, view } = await mod('world.js');
// Ältere Spielstände haben die Kapazitätsvorschau noch nicht
const { bidLoad } = await mod('world/capacity.js').catch(() => ({}));
const { SERVICES, BUILDINGS, ROOMS, CERTS } = await mod('data.js');
const DAYS = Number(process.argv[3] || 60), RUNS = Number(process.argv[4] || 8);
const STRATS = {
  Billig:    { pct: 70, payroll: 2500, upgrade: 1.3, rooms: true, manual: true },
  Qualitaet: { pct: 105, payroll: 3000, upgrade: 1.3, rooms: true, manual: true, train: true },
  Ausgewogen:{ pct: 88, payroll: 2500, upgrade: 1.5, rooms: true, manual: true },
  Passiv:    { pct: 90, payroll: 0, upgrade: 99, rooms: false, manual: false, autoBid: true },
  // Wie Ausgewogen, hält sich aber an den Auslastungshinweis beim Bieten
  Umsichtig: { pct: 88, payroll: 2500, upgrade: 1.5, rooms: true, manual: true, cap: true },
  // Bietet nur über die Richtlinie und stellt dafür jemanden im Vertrieb ein
  Automatik: { pct: 90, payroll: 2500, upgrade: 1.5, rooms: true, manual: false, autoBid: true, sales: true },
  AusgNoDec: { pct: 88, payroll: 2500, upgrade: 1.5, rooms: true, manual: true, nodec: true },
  AusgNoBld: { pct: 88, payroll: 2500, upgrade: 99, rooms: false, manual: true },
  Neuling:   { pct: 90, payroll: 700, upgrade: 1.5, rooms: false, manual: true, greedy: false, autoHireOnly: true },
  P65: { pct: 65, payroll: 2500, upgrade: 1.5, rooms: true, manual: true },
  P72: { pct: 72, payroll: 2500, upgrade: 1.5, rooms: true, manual: true },
  P80: { pct: 80, payroll: 2500, upgrade: 1.5, rooms: true, manual: true },
  P88: { pct: 88, payroll: 2500, upgrade: 1.5, rooms: true, manual: true },
  P96: { pct: 96, payroll: 2500, upgrade: 1.5, rooms: true, manual: true },
  NoCare:    { pct: 88, payroll: 2500, upgrade: 1.5, rooms: true, manual: true, nocare: true },
  Upsell:    { pct: 88, payroll: 2500, upgrade: 1.5, rooms: true, manual: true, ms: 100 },
  UpsTeuer:  { pct: 88, payroll: 2500, upgrade: 1.5, rooms: true, manual: true, ms: 135 },
  UpsHai:    { pct: 88, payroll: 2500, upgrade: 1.5, rooms: true, manual: true, ms: 95, msPrey: true },
  Fehler:    { pct: 65, payroll: 6000, upgrade: 1.0, rooms: true, manual: true, greedy: true },
  // Spezialisierung ab Stufe 3 (sonst wie Ausgewogen)
  SpSec:     { pct: 88, payroll: 2500, upgrade: 1.5, rooms: true, manual: true, spec: 'security' },
  SpMsp:     { pct: 88, payroll: 2500, upgrade: 1.5, rooms: true, manual: true, spec: 'msp', ms: 100 },
  SpSoft:    { pct: 88, payroll: 2500, upgrade: 1.5, rooms: true, manual: true, spec: 'software' },
  SpSys:     { pct: 88, payroll: 2500, upgrade: 1.5, rooms: true, manual: true, spec: 'systemhaus' },
};
const ONLY = process.argv[5] ? process.argv[5].split(',') : null;
if (ONLY) for (const k of Object.keys(STRATS)) if (!ONLY.includes(k)) delete STRATS[k];
const agg = {};
for (let run = 0; run < RUNS; run++) {
  const W = createWorld({ bots: 3 });
  const ids = {};
  for (const [n, s] of Object.entries(STRATS)) {
    const C = addCompany(W, { userId: 100 + Object.keys(ids).length, name: n });
    ids[n] = C.id;
    Object.assign(C.pol, { autoAssign: true, autoBid: !!s.autoBid, pct: s.pct, onlyFree: !s.greedy, autoHire: !!s.greedy || !!s.autoHireOnly, maxPayroll: s.payroll });
  }
  const rec = {};
  for (const n of [...Object.keys(STRATS), 'Bots']) rec[n] = { lvlDay: {}, neg: 0, cash: {}, minCash: 1e9, late: new Set() };
  for (let h = 1; h <= DAYS * 24; h++) {
    advance(W, 1);
    for (const [n, s] of Object.entries(STRATS)) {
      const C = W.companies[ids[n]];
      if (s.manual) for (const T of W.tenders) {
        if (T.bids[C.id] || lockReason(C, W, T) || C.cash < -2000) continue;
        const sv = SERVICES[T.s];
        const free = C.staff.some((e) => !e.pid && sv.roles.includes(e.role));
        if (!free && !s.greedy) continue;
        if (s.cap && bidLoad && ['tight', 'over'].includes(bidLoad(C, W, T)?.pkg.premium)) continue;
        try { act(W, C.id, { type: 'bid', tenderId: T.id, pct: sv.contract ? Math.min(150, s.pct + 10) : s.pct }); } catch {}
      }
      if (s.sales && h % 6 === 0 && C.cash > 4000 && !C.staff.some((e) => e.role === 'sales')) {
        const a = W.apps.filter((x) => x.role === 'sales').sort((x, y) => x.sal - y.sal)[0];
        if (a) try { act(W, C.id, { type: 'hire', appId: a.id }); } catch {}
      }
      if (h % 6 === 0 && s.payroll && !s.greedy && !s.autoHireOnly && C.staff.length < (C.stage ? [0,3,6,10,16,25][C.stage] : 3)) {
        // Umsichtig einstellen: nur bei Arbeitsstau und genug Polster für etwa eine Woche Gehalt
        const pay = C.staff.reduce((a, e) => a + e.sal, 0);
        const busy = C.staff.filter((e) => e.pid).length >= C.staff.length;
        const a = [...W.apps].sort((x, y) => (y.claimed ?? y.skill) - (x.claimed ?? x.skill))[0];
        if (a && busy && C.cash > (pay + a.sal) * 6 && pay + a.sal <= s.payroll) try { act(W, C.id, { type: 'hire', appId: a.id }); } catch {}
      }
      if (h % 6 === 0) {
        const nb = BUILDINGS[(C.stage || 1) + 1];
        if (nb && !C.build && nb.lvl <= C.lvl && C.cash > nb.price * s.upgrade) try { act(W, C.id, { type: 'upgrade' }); } catch {}
        if (s.rooms) for (const [r, d] of Object.entries(ROOMS)) if (!C.rooms[r] && d.lvl <= C.lvl && C.cash > d.price * (s.greedy ? 1 : 2.5)) try { act(W, C.id, { type: 'room', room: r }); } catch {}
        if (s.spec && C.lvl >= 3 && !C.spec) try { act(W, C.id, { type: 'spec', spec: s.spec }); } catch {}
        if (s.train) for (const e of C.staff) if (!e.pid && !e.training && C.cash > 8000) try { act(W, C.id, { type: 'train', employeeId: e.id }); } catch {}
      }
      // Managed Services: einmal am Tag dem Kunden mit dem größten Interesse einen Dienst anbieten
      if (s.ms && h % 24 === 12 && /locker|Noch keine/.test(view(W, C.id).me.support)) {
        const rankI = { hot: 3, maybe: 2, low: 1 };
        const offers = view(W, C.id).customers.filter((c) => c.msOffer && (c.holder === C.id || s.msPrey)).flatMap((c) => c.msOffer.filter((o) => !o.block && !o.pending).map((o) => ({ c: c.id, ...o })));
        offers.sort((a, b) => rankI[b.interest] - rankI[a.interest]);
        for (const o of offers.filter((o, i, a) => a.findIndex((x) => x.c === o.c) === i).slice(0, 2)) try { act(W, C.id, { type: 'offerService', customerId: o.c, service: o.s, pct: s.ms }); } catch {}
      }
      // Zertifikate: wer manuell spielt, macht sie, sobald die Leistungen freigeschaltet sind und Geld da ist
      if (s.manual && CERTS && h % 24 === 6) for (const [k, c] of Object.entries(CERTS)) {
        if (C.staff.some((e) => e.certs?.includes(k) || e.trainCert === k) || !(c.topics || c.services).some((x) => SERVICES[x].lvl <= C.lvl) || C.cash < c.cost * 2.5) continue;
        const e = C.staff.find((x) => c.roles.includes(x.role) && !x.pid && !(x.trainUntil > W.t) && (!c.need || x.certs?.includes(c.need)));
        if (e) try { act(W, C.id, { type: 'certify', employeeId: e.id, cert: k }); } catch {}
      }
      // Kundenpflege: wer manuell spielt, schaut alle paar Tage bei seinen Kunden vorbei
      if (s.manual && !s.nocare && h % 24 === 18) for (const [cid, ct] of Object.entries(W.contracts)) if (ct.co === C.id && W.t - (ct.care ?? ct.since) > 140) try { act(W, C.id, { type: 'care', customerId: Number(cid), kind: ['visit', 'talk', 'gift'][Math.floor(h / 24) % 3] }); } catch {}
      // Chefsachen: annehmen (Gehalt, Zusatzwunsch, Notfall), wie ein typischer Spieler
      if (!s.nodec) for (const D of [...C.decisions]) try { act(W, C.id, { type: 'decide', id: D.id, choice: 'yes' }); } catch {}
      for (const P of C.projects) if (P.late && !rec[n].late.has(P.id)) rec[n].late.add(P.id);
      if (C.cash < 0) rec[n].neg++;
      rec[n].minCash = Math.min(rec[n].minCash, C.cash);
      if (!rec[n].lvlDay[C.lvl]) rec[n].lvlDay[C.lvl] = h / 24;
    }
    for (const C of Object.values(W.companies).filter((c) => c.bot)) if (!rec.Bots.lvlDay[C.lvl]) rec.Bots.lvlDay[C.lvl] = h / 24;
    if (h % (24 * 15) === 0) for (const [n] of Object.entries(STRATS)) rec[n].cash[h / 24] = W.companies[ids[n]].cash;
  }
  const cts = {};
  for (const ct of Object.values(W.contracts)) cts[ct.co] = (cts[ct.co] || 0) + 1;
  const rank = ranking(W);
  const all = Object.values(W.companies);
  for (const [n] of Object.entries(STRATS)) {
    const C = W.companies[ids[n]], a = (agg[n] ||= { runs: 0, lvl: 0, value: 0, contracts: 0, staff: 0, neg: 0, place: 0, lvlDay: {}, lvlN: {}, cash: {}, min: 0, broke: 0 });
    a.runs++; a.lvl += C.lvl; a.rep = (a.rep || 0) + C.rep; a.done = (a.done || 0) + C.done; a.late = (a.late || 0) + rec[n].late.size; a.value += value(C, W); a.contracts += cts[C.id] || 0; a.ms = (a.ms || 0) + Object.values(W.managed || {}).reduce((x, m) => x + Object.values(m).filter((v) => v.co === C.id).length, 0); a.staff += C.staff.length; a.neg += rec[n].neg / 24;
    a.place += rank.findIndex((f) => f.id === C.id) + 1; a.min += rec[n].minCash; if (rec[n].minCash < -2000) a.broke++;
    for (const [l, d] of Object.entries(rec[n].lvlDay)) if (l > 1) { a.lvlDay[l] = (a.lvlDay[l] || 0) + d; a.lvlN[l] = (a.lvlN[l] || 0) + 1; }
    for (const [d, c] of Object.entries(rec[n].cash)) a.cash[d] = (a.cash[d] || 0) + c;
  }
  const bots = all.filter((c) => c.bot), b = (agg.Bots ||= { runs: 0, lvl: 0, value: 0, contracts: 0, staff: 0, place: 0 });
  b.runs++; b.lvl += bots.reduce((x, c) => x + c.lvl, 0) / bots.length; b.value += bots.reduce((x, c) => x + value(c, W), 0) / bots.length;
  b.contracts += bots.reduce((x, c) => x + (cts[c.id] || 0), 0) / bots.length; b.staff += bots.reduce((x, c) => x + c.staff.length, 0) / bots.length;
  b.place += bots.reduce((x, c) => x + rank.findIndex((f) => f.id === c.id) + 1, 0) / bots.length;
  agg.botMs = (agg.botMs || 0) + Object.values(W.managed || {}).reduce((x, m) => x + Object.values(m).filter((v) => W.companies[v.co]?.bot).length, 0);
  agg.free = (agg.free || 0) + W.customers.filter((c) => !W.contracts[c.id]).length;
}
const r = (x) => Math.round(x);
console.log(`${DAYS} Tage, ${RUNS} Läufe, Mittelwerte`);
// Aufstiege bis zur höchsten Stufe zeigen, die jemand erreicht hat (mindestens bis 4)
const top = Math.max(4, ...Object.values(agg).flatMap((a) => Object.keys(a.lvlN || {}).map(Number)));
const lvls = Array.from({ length: top - 1 }, (_, i) => i + 2);
console.log(`Typ         Platz Stufe  Wert      Vertr Leute  Tage-im-Minus  Pleite  ${lvls.map((l) => `St${l}`.padEnd(7)).join(' ')} Geld@15  Geld@30  Geld@45  Geld@60`);
for (const [n, a] of Object.entries(agg)) {
  if (n === 'free' || n === 'botMs') continue;
  const ld = (l) => (a.lvlN?.[l] ? `${(a.lvlDay[l] / a.lvlN[l]).toFixed(0).padStart(3)}(${a.lvlN[l]})` : '   -  ');
  const cash = [15, 30, 45, 60].map((d) => (a.cash?.[d] != null ? String(r(a.cash[d] / a.runs)).padStart(8) : '       -')).join(' ');
  console.log(`${n.padEnd(11)} ${(a.place / a.runs).toFixed(1).padStart(4)} ${(a.lvl / a.runs).toFixed(1).padStart(5)} ${String(r(a.value / a.runs)).padStart(8)} ${(a.contracts / a.runs).toFixed(1).padStart(5)} ${(a.staff / a.runs).toFixed(1).padStart(5)} ${a.neg != null ? (a.neg / a.runs).toFixed(1).padStart(8) : '       -'}  ${a.broke != null ? `${a.broke}/${a.runs}` : '   '}   ${a.lvlDay ? lvls.map(ld).join(' ') : ''} ${cash}`);
}
for (const [n, a] of Object.entries(agg)) if (a.done) console.log(`${n}: ${(a.done / a.runs).toFixed(0)} Projekte, ${(a.late / a.runs).toFixed(0)} verspätet, Ruf ${r(a.rep / a.runs)}`);
for (const [n, a] of Object.entries(agg)) if (a.ms) console.log(`${n}: ${(a.ms / a.runs).toFixed(1)} Managed Services am Ende`);
console.log('Bots Managed Services gesamt am Ende:', ((agg.botMs || 0) / RUNS).toFixed(1));
console.log('freie Kunden am Ende (von 27):', (agg.free / RUNS).toFixed(1));
