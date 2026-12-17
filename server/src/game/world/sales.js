// Vertrieb: Leute in der Rolle „Vertrieb“ fahren selbstständig zu Kunden und bieten Managed Services an.
// Sie kümmern sich vor allem um die eigenen Wartungskunden, schauen aber auch bei unzufriedenen Kunden der
// Konkurrenz vorbei. Ohne Vertrieb bietet die Automatik auch nicht auf Anfragen (siehe sim.js).
// Teil der Spiellogik, zusammengeführt in world.js.
import { MANAGED } from '../data.js';
import { rnd, ri, clamp, clog, pop, fx, baseFor, customer, PROTECT_HOURS } from './core.js';
import { msBlock, msInterest } from './market.js';
import { supportBalance } from './company.js';

export const SALES_COOL = 168; // denselben Kunden besucht die Firma höchstens einmal pro Spielwoche
export const SALES_MIN = 0.25; // so viel Interesse muss ein Dienst mindestens wecken, sonst lohnt die Fahrt nicht
export const SALES_BID = 0.02; // kleiner Vorteil bei Anfragen, solange jemand im Vertrieb arbeitet (zählt nur einmal)
export const hasSales = (C) => C.staff.some((e) => e.role === 'sales');
// Wer gerade beim Kunden ist, zählt nicht als frei (Tickets, Projekte)
const onTour = (e, W) => e.tour && e.busyUntil > W.t;

// Bester Dienst für diesen Kunden, oder nichts, wenn keiner genug Interesse weckt
function bestService(C, W, cu) {
  let best = null, bi = SALES_MIN;
  for (const s of Object.keys(MANAGED)) {
    if (msBlock(C, W, cu, s)) continue;
    const v = msInterest(W, cu, s);
    if (v >= bi) { best = s; bi = v; }
  }
  return best && { s: best, v: bi };
}

// Ziel für die nächste Fahrt: eigene Kunden zuerst, unzufriedene Kunden der Konkurrenz nur, wenn erlaubt
function pickTarget(C, W, busyDesk) {
  const taken = new Set(C.staff.filter((e) => e.tour).map((e) => e.tour.c));
  const seen = W.salesSeen || {};
  let best = null;
  for (const [cid, ct] of Object.entries(W.contracts)) {
    const cu = customer(W, Number(cid));
    if (!cu || taken.has(cu.id) || (seen[`${cu.id}:${C.id}`] || -1e9) + SALES_COOL > W.t) continue;
    if ((W.msPitch?.[`${cu.id}:${C.id}`] ?? -1e9) + 24 > W.t) continue; // gerade erst ein Angebot bekommen: nicht drängeln
    const mine = ct.co === C.id;
    if (mine && busyDesk) continue; // eigene Kunden bekommen erst wieder etwas, wenn der Servicedesk Luft hat
    if (!mine) {
      const H = W.companies[ct.co];
      if (C.pol.salesRivals === false || ct.sat >= 50 || !H || W.t - H.created < PROTECT_HOURS) continue;
    }
    const b = bestService(C, W, cu);
    if (!b) continue;
    const score = b.v + (mine ? 0.15 : 0) + rnd() * 0.1;
    if (!best || score > best.score) best = { cu, s: b.s, mine, score };
  }
  return best;
}

export function stepSales(W) {
  for (const C of Object.values(W.companies)) {
    const team = C.staff.filter((e) => e.role === 'sales');
    if (!team.length) continue;
    for (const e of team) {
      if (e.tour) { if (W.t >= e.tour.at) arrive(C, W, e); continue; }
      if (C.pol.sales === false || (e.salesNext || 0) > W.t) continue;
      if (e.sickUntil > W.t || e.trainUntil > W.t || e.busyUntil > W.t) continue;
      const { load, cap } = supportBalance(W, C), busyDesk = load > cap * 0.9;
      const T = pickTarget(C, W, busyDesk);
      if (!T) {
        e.salesNext = W.t + ri(4, 8);
        if (busyDesk && !C.bot && (C.salesDeskNote || -1e9) + 48 <= W.t) {
          C.salesDeskNote = W.t;
          clog(C, W, `Vertrieb: ${e.name} bietet deinen Kunden gerade nichts Neues an, weil der Servicedesk schon genug zu tun hat.`, 'auto');
        }
        continue;
      }
      (W.salesSeen ||= {})[`${T.cu.id}:${C.id}`] = W.t;
      e.tour = { c: T.cu.id, at: W.t + ri(2, 4) };
      e.busyUntil = e.tour.at;
      // Wagen fährt los, das Symbol erscheint, sobald er ankommt
      fx(W, { type: 'trip', firm: C.id, color: C.color, from: baseFor(C, T.cu), to: [T.cu.x, T.cu.y], icon: 'sales' });
      if (!T.mine && !C.bot) clog(C, W, `Vertrieb: ${e.name} hat gehört, dass ${T.cu.name} mit dem bisherigen Dienstleister unzufrieden ist, und fährt hin.`, 'auto');
    }
  }
}

// Beim Kunden angekommen: Gespräch, dann ein Angebot für den Dienst, der am besten passt
function arrive(C, W, e) {
  const cu = customer(W, e.tour.c);
  delete e.tour;
  e.salesNext = W.t + ri(4, 8); // zurückfahren, Papierkram, nächster Termin
  if (!cu) return;
  const b = bestService(C, W, cu);
  if (!b) {
    if (!C.bot) clog(C, W, `Vertrieb: ${e.name} war bei ${cu.name}. Gerade besteht dort kein Bedarf.`, 'auto');
    return;
  }
  const pct = clamp(Math.round((C.pol.msPct ?? 100) / 5) * 5, 60, 160);
  (W.msPitch ||= {})[`${cu.id}:${C.id}`] = W.t;
  (W.msOffers ||= []).push({ c: cu.id, s: b.s, co: C.id, pct, at: W.t + ri(3, 8), sales: e.skill });
  pop(W, cu.x, cu.y, 'bid', MANAGED[b.s].name, C, true);
  if (!C.bot) clog(C, W, `Vertrieb: ${e.name} war bei ${cu.name} und hat ${MANAGED[b.s].name} angeboten (${pct} % vom üblichen Preis). Der Kunde überlegt ein paar Stunden.`, 'auto');
}

// Für die Karte: Wagen, die gerade zu einem Kunden unterwegs sind oder dort stehen
export const salesTrips = (W, companyId) => Object.values(W.companies).flatMap((F) => F.staff.filter((e) => onTour(e, W)).map((e) => {
  const cu = customer(W, e.tour.c);
  return cu && { firmId: F.id, color: F.color, from: baseFor(F, cu), to: [cu.x, cu.y], kind: 'sales', mine: F.id === companyId };
}).filter(Boolean));
