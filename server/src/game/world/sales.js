// Vertrieb: Leute in der Rolle „Vertrieb“ fahren selbstständig zu Kunden und bieten Managed Services an.
// Sie kümmern sich vor allem um die eigenen Wartungskunden, schauen aber auch bei unzufriedenen Kunden der
// Konkurrenz vorbei. Ohne Vertrieb bietet die Automatik auch nicht auf Anfragen (siehe sim.js).
// Teil der Spiellogik, zusammengeführt in world.js.
import { MANAGED, CHATTY, SALES_CERT, CRM_PACE, KEYACC } from '../data.js';
import { rnd, ri, clamp, clog, pop, fx, baseFor, customer, contractsOf, marketFee, eur, PROTECT_HOURS } from './core.js';
import { priceFeel } from './market.js';
import { msBlock, msInterest, msBy } from './market.js';
import { supportBalance, deskOver, noteWorked } from './company.js';

export const SALES_COOL = 168; // denselben Kunden besucht die Firma höchstens einmal pro Spielwoche
export const SALES_MIN = 0.25; // so viel Interesse muss ein Dienst mindestens wecken, sonst lohnt die Fahrt nicht
export const SALES_BID = 0.02; // kleiner Vorteil bei Anfragen, solange jemand im Vertrieb arbeitet (zählt nur einmal)
export const hasSales = (C) => C.staff.some((e) => e.role === 'sales');

// Auslastung: Was der Vertrieb an einem Spieltag zu tun hätte und wie viel er schafft (Stunden pro Spieltag).
// Büroarbeit (Rechnungen, Angebote, Auftragsplanung) kommt zuerst, die übrige Zeit bleibt für Kundenbesuche.
export const SALES_DAY = 24; // so viele Stunden Vertriebszeit hat eine Person pro Spieltag
export const VISIT_H = 9; // ein Besuch mit Hinfahrt, Gespräch, Rückfahrt und Nacharbeit
const BILL_H = 0.25, BID_H = 0.5, PLAN_H = 0.5; // pro Kunde und Dienst / pro Angebot / pro laufendem Projekt
const salesTeam = (C) => C.staff.filter((e) => e.role === 'sales');
const present = (e, W) => !(e.sickUntil > W.t) && !(e.trainUntil > W.t);
export const recent = (list, W, h) => (list || []).filter((t) => t > W.t - h);
const has = (e, k) => (e.certs || []).includes(k);
// CRM-Spezialisten schaffen die Büroarbeit schneller. Sie wird im anwesenden Team geteilt, also zählt der Durchschnitt.
function officePace(W, C) {
  const team = salesTeam(C).filter((e) => present(e, W));
  return team.length ? team.reduce((s, e) => s + (has(e, 'crm') ? CRM_PACE : 1), 0) / team.length : 1;
}
function officeWork(W, C) {
  const own = contractsOf(W, C.id).length, ms = msBy(W, C.id).length;
  const pace = officePace(W, C);
  return {
    bill: ((own + ms) * BILL_H) / pace,
    bid: C.pol.autoBid ? (recent(C.salesBids, W, 24).length * BID_H) / pace : 0,
    plan: C.pol.autoAssign ? (C.projects.filter((P) => P.done < P.work).length * PLAN_H) / pace : 0,
    own,
  };
}
// Zusätzliche Pause nach einem Besuch, damit die Büroarbeit erledigt wird
function officePause(W, C) {
  const n = Math.max(1, salesTeam(C).filter((e) => present(e, W)).length), o = officeWork(W, C);
  const per = (o.bill + o.bid + o.plan) / n, free = Math.max(3, SALES_DAY - per);
  return Math.min(48, (VISIT_H * per) / free);
}
export function salesLoad(W, C) {
  const team = salesTeam(C);
  if (!team.length) return null;
  const n = team.filter((e) => present(e, W)).length, o = officeWork(W, C);
  // Key-Account-Manager besuchen eigene Kunden auch bei ausgelastetem Servicedesk
  const deskBusy = deskOver(supportBalance(W, C), 0.9) && !team.some((e) => present(e, W) && has(e, 'keyacc'));
  const visit = C.pol.sales === false || deskBusy ? 0 : (o.own / 7) * VISIT_H; // jeden eigenen Kunden einmal pro Woche
  const tasks = { visit, bid: o.bid, bill: o.bill, plan: o.plan };
  const need = visit + o.bid + o.bill + o.plan, have = n * SALES_DAY;
  const hist = recent(C.salesHist, W, 168);
  return {
    team: team.length, away: team.length - n, have, need: Math.round(need * 10) / 10,
    tasks: Object.fromEntries(Object.entries(tasks).map(([k, v]) => [k, Math.round(v * 10) / 10])),
    deskBusy, salesOff: C.pol.sales === false,
    week: { visits: hist.length, offers: recent(C.salesOffers, W, 168).length, bids: recent(C.salesBids, W, 168).length },
  };
}
// Zeitstempel merken, ältere als eine Woche fallen weg
export function stamp(C, key, W) { C[key] = recent(C[key], W, 168); C[key].push(W.t); }

// Wer gerade beim Kunden ist, zählt nicht als frei (Tickets, Projekte)
const onTour = (e, W) => e.tour && e.busyUntil > W.t;

// Wartungspreis beim Besuch: Findet der Kunde ihn teuer, senkt der Vertrieb auf den üblichen Preis.
// Ist er viel zu günstig, hebt er ihn behutsam an. Nur bei eigenen Kunden von Spielerfirmen, abschaltbar.
export const FEE_HIGH = 1.15, FEE_LOW = 0.85, FEE_UP = 0.9;
function feeIssue(C, W, cu, ct) {
  if (C.bot || ct.co !== C.id || C.pol.salesFee === false) return null;
  const r = ct.fee / marketFee(cu);
  return r >= FEE_HIGH ? 'high' : r < FEE_LOW ? 'low' : null;
}
function fixFee(C, W, e, cu, ct, kind) {
  const m = marketFee(cu), old = ct.fee / m, fee = Math.max(5, Math.round((m * (kind === 'high' ? 1 : FEE_UP)) / 5) * 5), now = fee / m;
  // wie eine Preisänderung von Hand: Senken freut den Kunden, Anheben ärgert ihn ein wenig (im Gespräch erklärt, daher milder)
  ct.sat = clamp(ct.sat + (kind === 'high' ? (old - now) * 25 : -(now - old) * 25), 0, 100);
  const was = ct.fee; ct.fee = fee;
  clog(C, W, kind === 'high'
    ? `Vertrieb: ${cu.name} fand die Wartung zu teuer. ${e.name} hat den Preis von ${eur(was)} auf ${eur(fee)} pro Tag gesenkt, der Kunde ${priceFeel(now)}.`
    : `Vertrieb: Die Wartung bei ${cu.name} war viel zu günstig. ${e.name} hat den Preis von ${eur(was)} auf ${eur(fee)} pro Tag angehoben und das gut erklärt, der Kunde ${priceFeel(now)}.`, 'auto');
}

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

// Ziel für die nächste Fahrt: eigene Kunden zuerst, unzufriedene Kunden der Konkurrenz nur, wenn erlaubt.
// Key-Account-Manager fahren auch zu eigenen Kunden, die länger nichts gehört haben, selbst wenn es nichts zu verkaufen gibt.
function pickTarget(C, W, e, busyDesk) {
  const taken = new Set(C.staff.filter((e) => e.tour).map((e) => e.tour.c));
  const seen = W.salesSeen || {};
  let best = null;
  for (const [cid, ct] of Object.entries(W.contracts)) {
    const cu = customer(W, Number(cid));
    if (!cu || taken.has(cu.id) || (seen[`${cu.id}:${C.id}`] || -1e9) + SALES_COOL > W.t) continue;
    if ((W.msPitch?.[`${cu.id}:${C.id}`] ?? -1e9) + 24 > W.t) continue; // gerade erst ein Angebot bekommen: nicht drängeln
    const mine = ct.co === C.id, fi = feeIssue(C, W, cu, ct);
    const care = mine && has(e, 'keyacc') && W.t - (ct.care ?? ct.since) >= KEYACC.after;
    if (mine && busyDesk && !fi && !care) continue; // eigene Kunden bekommen erst wieder etwas, wenn der Servicedesk Luft hat (außer es geht um Preis oder Kundenpflege)
    if (!mine) {
      const H = W.companies[ct.co];
      if (C.pol.salesRivals === false || ct.sat >= 50 || !H || W.t - H.created < PROTECT_HOURS) continue;
    }
    const b = mine && busyDesk ? null : bestService(C, W, cu);
    if (!b && !fi && !care) continue;
    const score = (b?.v || 0) + (fi ? (fi === 'high' ? 0.6 : 0.35) : 0) + (care ? 0.3 : 0) + (mine ? 0.15 : 0) + rnd() * 0.1;
    if (!best || score > best.score) best = { cu, s: b?.s, mine, score };
  }
  return best;
}

export function stepSales(W, h = 1) {
  for (const C of Object.values(W.companies)) {
    const team = C.staff.filter((e) => e.role === 'sales');
    if (!team.length) continue;
    for (const e of team) {
      // Kundenbesuche und Papierkram dazwischen zählen für die Einarbeitung
      if (!(e.sickUntil > W.t || e.trainUntil > W.t) && C.pol.sales !== false) noteWorked(C, W, e, h);
      if (e.tour) { if (W.t >= e.tour.at) arrive(C, W, e); continue; }
      if (C.pol.sales === false || (e.salesNext || 0) > W.t) continue;
      if (e.sickUntil > W.t || e.trainUntil > W.t || e.busyUntil > W.t) continue;
      const busyDesk = deskOver(supportBalance(W, C), 0.9);
      const T = pickTarget(C, W, e, busyDesk);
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
  // zurückfahren, Papierkram, nächster Termin; Plaudertaschen sind gut vernetzt und schneller beim nächsten Kunden
  e.salesNext = W.t + (ri(4, 8) + (C.bot ? 0 : officePause(W, C))) * (e.trait === 'plaudertasche' ? CHATTY.salesPause : 1);
  if (!cu) return;
  if (!C.bot) stamp(C, 'salesHist', W);
  const ct = W.contracts[cu.id], fi = ct && feeIssue(C, W, cu, ct);
  if (fi) fixFee(C, W, e, cu, ct, fi);
  const mine = ct?.co === C.id, keyacc = mine && has(e, 'keyacc');
  if (keyacc) { ct.care = W.t; ct.sat = Math.min(100, ct.sat + KEYACC.sat); }
  const b = mine && deskOver(supportBalance(W, C), 0.9) ? null : bestService(C, W, cu);
  if (!b) {
    if (!C.bot && !fi) clog(C, W, keyacc ? `Vertrieb: ${e.name} hat bei ${cu.name} vorbeigeschaut und sich Zeit genommen. Der Kunde fühlt sich gut betreut.` : `Vertrieb: ${e.name} war bei ${cu.name}. Gerade besteht dort kein Bedarf.`, 'auto');
    return;
  }
  const pct = clamp(Math.round((C.pol.msPct ?? 100) / 5) * 5, 60, 160);
  (W.msPitch ||= {})[`${cu.id}:${C.id}`] = W.t;
  (W.msOffers ||= []).push({ c: cu.id, s: b.s, co: C.id, pct, at: W.t + ri(3, 8), sales: e.skill + (has(e, 'salespro') ? SALES_CERT : 0) }); // Vertriebs-Profi überzeugt besser
  pop(W, cu.x, cu.y, 'bid', MANAGED[b.s].name, C, true);
  if (!C.bot) stamp(C, 'salesOffers', W);
  if (!C.bot) clog(C, W, `Vertrieb: ${e.name} war bei ${cu.name} und hat ${MANAGED[b.s].name} angeboten (${pct} % vom üblichen Preis). Der Kunde überlegt ein paar Stunden.`, 'auto');
}

// Für die Karte: Wagen, die gerade zu einem Kunden unterwegs sind oder dort stehen
export const salesTrips = (W, companyId) => Object.values(W.companies).flatMap((F) => F.staff.filter((e) => onTour(e, W)).map((e) => {
  const cu = customer(W, e.tour.c);
  return cu && { firmId: F.id, color: F.color, from: baseFor(F, cu), to: [cu.x, cu.y], kind: 'sales', mine: F.id === companyId };
}).filter(Boolean));
