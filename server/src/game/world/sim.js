import { rebalanceAi } from './ki-umstellung.js';
import { stepSite } from './availability.js';
import { modelBonus } from './compute.js';
// Simulation der ganzen Welt: Großaufträge, Tickets, Verträge, Sonderkunden, Weltschritt und Takt.
// Teil der Spiellogik, zusammengeführt in world.js.
import * as AW from '../awards.js';
import * as GL from '../goals.js';
import * as YR from '../year.js';
import * as GR from '../growth.js';
import { STAY,
  JOBS,
  AREA_OF, ROLES, SPEEDS, SERVICES, MANAGED, CERTS, SCALE, REF_FROM, REF_NEED, NAME_PARTS, CORPS, LEVELS, DISTRICTS, ROOMS, WORLD_EVENTS, SEASONS, BIG_JOBS,
  STADIUM, FIRM_CERTS, AIRPORT, CITYHALL, LANDMARKS, LANDMARK, EXTRAS, VENUES, MSP, OPEN, MAX_LVL, tier, isNewbie, FIBER,
} from '../data.js';
import { TICKETS, FLAVOR, MOOD_QUOTES, PERSONAS } from '../texts.js';
import { generateCity, districtAt, seatsFor, customerName, freeAreas, footTiles, footR, gridTiles, growTown, portLots, MAP_W, MAP_H, NEW_DISTRICTS, EAST_DISTRICTS } from '../city.js';
import { PORT_DISTRICTS } from '../../../public/js/port-karte.js';
import { book } from '../finance.js';
import { placeFixed } from './konzerne.js';
import { stepPlots } from './plots.js';
import { stepOnsite } from './onsite.js';
import {
  rnd, ri, pick, UNHAPPY, fill, spice, clamp, eur, CORP_RATE, cityDemand, DEMAND, MAX_CATCHUP_HOURS, STADIUM_RATE, special, atPort, ownBranches, atVillage, areaClosed, TENDER_RATE, nextId, applicant, devMarket, chron, clog,
  worldLog, variant, avail, polAreas, pop, autoBidCap, freeStaff, spareStaff, customer, sz, ctLoad, hasCert, fcOn, seated, fcStaffOk, q9, contractsOf, value, monthOf,
  seasonsAt, seasonFor, currentEvent, applies, lockReason, marketFee, adm, CORP_FEE, CORP_FEE_OLD, CORP_SAT, CORP_QUIT
} from './core.js';
import {
  msFee, msInterest, msBlock, msResolve, msHas, msDisrupt, msSatBonus, cyberAttack, retender, newTender, openingTender, QUICK_HOURS, NEWBIE_END, careCap, resolveTender, placeBid, guessPkg
} from './market.js';
import { stepAlumni } from './staff.js';
import { updateBotPush, pushOf, botMarkup, botPayout } from './boss.js';
import { stepCompany, noteWorked, TICKET_RATE, ticketBill, patience, newTicket, ticketFit, ticketWorkers, ticketSpeed, ticketOrder, supportBalance, deskOver } from './company.js';
import { newBusiness, addNeeds, addFiberNeed, addCourse, stepCustomerLife, freeLot } from './customers.js';
import { stepSoftware } from './software.js';
import { stepHackCases } from './hack.js';
import { stepPaper } from './paper.js';
import { stepTax } from './tax.js';
import { stepSales, hasSales, stamp } from './sales.js';
import { stepFollow } from './pflege.js';
import { stepFull } from './komplett.js';
import { addVillages, VILLAGE_SET, moveFiber, stepFiber } from './fiber.js';
import { listText } from './wechsel.js';

const bigHits = (B, cu) => !special(cu) && (!B.who.kind || cu.kind === B.who.kind) && (!B.who.svc || cu.services.includes(B.who.svc)) && (!B.who.name || B.who.name.some((k) => cu.name.toLowerCase().includes(k)));
function newBigJob(W) {
  const opts = [];
  for (const B of BIG_JOBS) for (const s of B.services) {
    const byD = {};
    for (const cu of W.customers) if (bigHits(B, cu) && !areaClosed(W, cu) && cu.services.includes(s) && !W.tenders.some((T) => T.c === cu.id) && (W.busyUntil[cu.id] || 0) <= W.t) (byD[cu.d] ||= []).push(cu);
    const groups = Object.values(byD).filter((l) => l.length >= 3);
    for (const list of groups) opts.push({ B, s, list });
    const all = Object.values(byD).flat(); // zu wenige je Stadtteil: dann stadtweit
    if (!groups.length && all.length >= 3) opts.push({ B, s, list: all, city: true });
  }
  // Sommerferien: Schulträger zuerst
  const sea = seasonsAt(W.t).some((x) => x.id === 'ferien'), pool = sea && opts.some((o) => o.B.id === 'schule') && rnd() < 0.7 ? opts.filter((o) => o.B.id === 'schule') : opts;
  if (!pool.length) return;
  const { B, s, list, city } = pick(pool), cs = list.sort(() => rnd() - 0.5).slice(0, Math.min(list.length, 3 + Math.floor(rnd() * 3)));
  cs.sort((a, b) => DISTRICTS[b.d].lvl - DISTRICTS[a.d].lvl); // Hauptkunde = anspruchsvollster Stadtteil
  const sv = SERVICES[s], cu = cs[0], dn = DISTRICTS[cu.d].name;
  const bud = Math.round(cs.reduce((a, c) => a + ri(sv.bud[0], sv.bud[1]) * (1 + (sz(c) - 1) * 0.25), 0) * 0.9 / 100) * 100;
  const T = { id: nextId(W), c: cu.id, s, bud, start: W.t, end: W.t + ri(20, 32), bids: {},
    big: { id: B.id, title: city ? `${B.title} der Stadt` : `${B.title} ${dn}`, icon: B.icon, cs: cs.map((c) => c.id), n: cs.length } };
  W.tenders.push(T);
  for (const c of cs) W.busyUntil[c.id] = T.end + 1;
  worldLog(W, `${B.icon} Großauftrag: ${T.big.title} vergibt ${sv.name} für ${cs.length} Kunden. Alle Firmen können bis zur Frist bieten.`, 'big');
  for (const C of Object.values(W.companies)) if (!C.bot && !lockReason(C, W, T)) clog(C, W, `${B.icon} Großauftrag: ${T.big.title} vergibt ${sv.name} für ${cs.length} Kunden auf einmal. ${B.text} Schau in die Anfragen.`, 'ask');
}

function zeroDayWave(W) {
  const hits = W.customers.filter((cu) => W.contracts[cu.id] && W.companies[W.contracts[cu.id].co] && rnd() < 0.55 * (msHas(W, cu.id, 'patch') ? 0.35 : 1) * (msHas(W, cu.id, 'firewall') ? 0.6 : 1));
  const before = (W.tickets || []).length;
  for (const cu of hits) newTicket(W, W.companies[W.contracts[cu.id].co], cu, pick(TICKETS.zeroday || TICKETS.all));
  for (const t of (W.tickets || []).slice(before)) t.zd = true;
  const n = (W.tickets || []).length - before;
  if (!n) return;
  worldLog(W, '🐛 Zero-Day-Welle: Eine frische Sicherheitslücke geht um. Überall klingeln gleichzeitig die Telefone.', 'zeroday');
  for (const C of Object.values(W.companies)) {
    if (C.bot) continue;
    const mine = W.tickets.slice(before).filter((t) => t.co === C.id).length;
    clog(C, W, mine ? `🐛 Zero-Day-Welle: Eine frische Sicherheitslücke geht um, bei deinen Kunden gehen ${mine === 1 ? 'ein Ticket' : mine <= 3 ? 'ein paar Tickets' : 'jede Menge Tickets'} ein. Wer Patch-Management hat, ist fein raus.${spice(FLAVOR.zeroday, 0.5)}` : '🐛 Zero-Day-Welle in der Stadt. Deine Kunden bleiben verschont, diesmal.', mine ? 'ko' : '');
  }
}
function stepTickets(W, h) {
  if (!W.tickets?.length) return;
  W.tickets = W.tickets.filter((t) => W.contracts[t.c]?.co === t.co && W.companies[t.co]);
  const by = {};
  for (const t of W.tickets) (by[t.co] ||= []).push(t);
  for (const [coId, list] of Object.entries(by)) {
    const C = W.companies[coId], workers = ticketWorkers(C, W), ids = new Set(workers.map((e) => e.id));
    for (const t of list) { if (t.who && !ids.has(t.who)) t.who = null; t.work ||= Math.max(t.left, 0.5); } // ältere Tickets ohne Gesamtaufwand
    const busy = new Set(list.map((t) => t.who).filter(Boolean));
    // Dringendes zuerst: verärgerte Kunden, dann SLA-Kunden, dann wessen Geduld zuerst endet
    list.sort(ticketOrder);
    const role = (id) => C.staff.find((x) => x.id === id)?.role;
    for (const t of list) {
      // Der Servicedesk ist zuerst dran. Andere freie Leute springen nur ein, wenn am Servicedesk niemand Zeit hat.
      const pickFor = () => {
        const idle = workers.filter((x) => !busy.has(x.id) && !x.plan), desk = idle.filter((x) => x.role === 'desk');
        return (desk.length ? desk : idle).sort((a, b) => ticketFit(b, t) - ticketFit(a, t))[0];
      };
      if (!t.who) { const e = pickFor(); if (e) { t.who = e.id; busy.add(e.id); } }
      // Wird jemand am Servicedesk frei, übernimmt er das Ticket von einer Aushilfe (nicht von manuell geschickten)
      else if (!t.boost && role(t.who) !== 'desk') {
        const d = workers.find((x) => x.role === 'desk' && !busy.has(x.id) && !x.plan);
        if (d) { busy.delete(t.who); t.who = d.id; busy.add(d.id); }
      }
      // Verärgerter Kunde und niemand frei: jemanden von einem ruhigen Ticket abziehen (nicht von manuell geschickten)
      if (!t.who && t.late) {
        const calm = list.filter((x) => x.who && !x.late && !x.boost && !x.done).sort((a, b) => b.due - a.due)[0];
        if (calm) { t.who = calm.who; calm.who = null; }
      }
      const cu = customer(W, t.c), ct = W.contracts[t.c];
      if (t.who) {
        const e = C.staff.find((x) => x.id === t.who);
        t.left -= ticketSpeed(e) * (1 + modelBonus(C, 'desk')) * ((t.roles || []).includes(e.role) ? 1.25 : 1) * (t.boost ? 1.3 : 1) * h;
        noteWorked(C, W, e, h); // Tickets zählen für die Einarbeitung
        if (t.left <= 0) {
          t.done = true;
          if (!t.late) ct.sat = Math.min(100, ct.sat + 2 + (msHas(W, t.c, 'helpdesk') ? 2 : 0) + (e.trait === 'fluesterer' ? 2 : 0));
          C.tk = { done: (C.tk?.done || 0) + 1, late: (C.tk?.late || 0) + (t.late ? 1 : 0) };
          const bill = ticketBill(W, t);
          if (bill) { book(C, 'tk', bill); C.earned += bill; }
          if (t.zd) { if (t.late) C.zdLate = true; if (!list.some((x) => x !== t && x.zd && !x.done)) { if (!C.zdLate) AW.note(C, 'zdClean'); C.zdLate = false; } }
          if (!C.bot && rnd() < 0.2) clog(C, W, fill(pick(rnd() < 0.4 && FLAVOR.ticketsBy[cu.d] ? FLAVOR.ticketsBy[cu.d] : FLAVOR.tickets), { c: cu.name }), 'fun');
          continue;
        }
      }
      // Geduld vorbei: Der Kunde wird ungeduldig, und jedes weitere Mal etwas mehr
      if (W.t > t.due) {
        t.late++; t.due = W.t + patience(W, cu) * 0.5;
        ct.sat = Math.max(0, ct.sat - (4 + 2 * sz(cu)) * (t.sla ? 1.5 : 1) * q9(C));
        if (!C.bot && t.late <= 2) {
          clog(C, W, t.late === 1 ? `${cu.name} wartet auf das Ticket „${t.txt}“ und wird ungeduldig.${t.who ? '' : ' Gerade kümmert sich niemand darum.'}` : `${cu.name} beschwert sich: Das Ticket „${t.txt}“ liegt immer noch.`, 'ko');
          pop(W, cu.x, cu.y, 'warn', 'Wartet auf Ticket', C, true);
        }
      }
    }
  }
  W.tickets = W.tickets.filter((t) => !t.done);
}

// Arbeitsmarkt nachfüllen: Jede Sparte hat ein paar Leute zur Auswahl. Läuft eine Bewerbung ab, rückt im nächsten Takt jemand nach,
// auch beim Fachkräftemangel (dann weniger und mit höherem Gehalt, siehe applicant). Wurde jemand eingestellt, bleibt der Platz
// auf der Liste eine Weile frei (W.appGaps, siehe hire), kürzer, wenn aus der Sparte sonst niemand mehr da ist.
// Alle weiteren kommen nach und nach dazu, immer in der Sparte, in der gerade am wenigsten stehen.
function stepJobs(W, scarce) {
  const roles = Object.keys(ROLES), min = scarce ? JOBS.scarce : JOBS.min;
  const here = (r) => W.apps.filter((a) => a.role === r).length;
  const count = (r) => here(r) + W.appGaps.filter((g) => g.role === r).length; // freie Plätze zählen mit, sonst füllt sie gleich jemand
  const due = (W.appGaps ||= []).filter((g) => g.at <= W.t);
  W.appGaps = W.appGaps.filter((g) => g.at > W.t);
  for (const g of due) if (here(g.role) < min) W.apps.push(applicant(W, g.role));
  for (const r of roles) {
    while (count(r) < min) W.apps.push(applicant(W, r));
    if (here(r)) continue;
    const next = W.appGaps.filter((g) => g.role === r).sort((a, b) => a.at - b.at)[0];
    next.at = Math.min(next.at, W.t + JOBS.gapEmpty);
  }
  stepAlumni(W);
  if (W.t < W.nextApps || scarce) return;
  W.nextApps = W.t + JOBS.every;
  const size = Math.max(JOBS.size, JOBS.perFirm + Object.keys(W.companies).length);
  // Ohne Softwarebude in der Stadt reichen die paar Entwickler. Sparten mit frei gewordenem Platz warten auf ihren Nachfolger.
  const pool = roles.filter((r) => (r !== 'dev' || devMarket(W)) && !W.appGaps.some((g) => g.role === r));
  if (!pool.length) return;
  for (let i = 0; i < JOBS.batch && W.apps.length + W.appGaps.length < size; i++) {
    const low = Math.min(...pool.map(count));
    W.apps.push(applicant(W, pick(pool.filter((r) => count(r) === low))));
  }
}

function stepContracts(W, h) {
  // Servicedesk-Auslastung je Firma aus der echten Ticketarbeit (siehe supportBalance)
  const over = {};
  for (const C of Object.values(W.companies)) { over[C.id] = deskOver(supportBalance(W, C)); }
  for (const [cid, ct] of Object.entries(W.contracts)) {
    const C = W.companies[ct.co];
    if (!C) { delete W.contracts[cid]; continue; }
    book(C, 'wart', (ct.fee / 24) * h); C.earned += (ct.fee / 24) * h;
    if (C.bot && W.t - (ct.care ?? ct.since) > 100 && rnd() < 0.015 * h * pushOf(C)) ct.care = W.t; // Computer-Firmen pflegen ihre Kunden nebenbei
    const top = careCap(W, ct);
    // Stimmung: steigt langsam, solange kein Ticket zu lange liegt. Liegengebliebene Tickets drücken sie.
    const waiting = W.tickets?.some((t) => t.c === Number(cid) && t.late);
    if (!waiting) ct.sat = ct.sat > top ? Math.max(top, ct.sat - 0.15 * h) : Math.min(top, ct.sat + (0.25 + msSatBonus(W, cid)) * h);
    else ct.sat = Math.max(0, ct.sat - 0.3 * h);
    // Neue Tickets: große Kunden melden sich öfter, Patch-Management, Monitoring usw. verhindern viele Störungen
    const tcu = customer(W, Number(cid));
    if (tcu && rnd() < TICKET_RATE * h * ctLoad(tcu) * msDisrupt(W, cid) * (msHas(W, cid, 'helpdesk') ? 1.3 : 1) * (seasonFor(W, tcu)?.ticket || 1)) newTicket(W, C, tcu);
    // Zu teuer oder unzufrieden: Der Kunde schaut sich um
    const cu0 = customer(W, Number(cid));
    if (cu0 && !(ct.reviewAfter > W.t) && !W.tenders.some((T) => T.c === cu0.id)) {
      const ratio = ct.fee / marketFee(cu0);
      const want = cu0.corp != null ? CORPS[cu0.corp].sat || CORP_SAT : 60; // Konzerne schauen sich schon bei leichtem Ärger um
      const pressure = Math.max(0, ratio - 0.95) * 1.5 + Math.max(0, (want - ct.sat) / want);
      if (rnd() < 0.012 * pressure * h) retender(W, cu0, ct);
    }
    const cev = currentEvent(W);
    if (cev?.sat && applies(cev, null, customer(W, Number(cid))?.d)) ct.sat = clamp(ct.sat + cev.sat * h, 0, 100);
    const corp = customer(W, Number(cid))?.corp != null;
    if (ct.sat < (corp ? CORP_QUIT : 15)) {
      const cu = customer(W, Number(cid));
      delete W.contracts[cid];
      C.rep = Math.max(0, C.rep - (corp ? 40 : 5));
      clog(C, W, corp ? `${cu.name} hat den Wartungsvertrag gekündigt. Konzerne warten nicht lange: Zu viel ist liegen geblieben. Das spricht sich in der ganzen Stadt rum.` : `${cu.name} hat den Wartungsvertrag gekündigt, weil die Betreuung zu schlecht war. Das spricht sich rum. Stell Servicedesk-Leute ein, wenn du viele Verträge hast.${spice(FLAVOR.cancelBad, 0.4, { c: cu.name })}`, 'ko');
    } else if (ct.sat < 50 && !ct.warned) {
      ct.warned = true;
      const ucu = customer(W, Number(cid)); clog(C, W, `${ucu.name} ${pick(UNHAPPY)}${spice(MOOD_QUOTES.bad, 0.4)}`, 'ko');
    } else if (ct.sat >= 60) ct.warned = false;
  }
  stepManaged(W, h, over);
  stepTickets(W, h);
}

// Managed Services: Einnahmen, Zufriedenheit, Kündigungen
function stepManaged(W, h, overloaded) {
  for (const k of ['msCool', 'msEnded', 'msLost']) for (const [key, until] of Object.entries(W[k] || {})) if (until <= W.t) delete W[k][key];
  for (const [cid, m] of Object.entries(W.managed || {})) {
    const cu = customer(W, Number(cid)), ct = W.contracts[cid], moved = {};
    for (const [s, x] of Object.entries(m)) {
      const P = W.companies[x.co], M = MANAGED[s];
      if (!P || !cu) { delete m[s]; continue; }
      if (s === 'rzhost' && P.rz?.outage) continue;
      book(P, 'ms', (x.fee / 24) * h); P.earned += (x.fee / 24) * h;
      // Überlastung schadet dem Dienst. Beim eigenen Wartungskunden zählt aber auch, wie zufrieden er insgesamt ist:
      // Ein rundum zufriedener Kunde kündigt nicht wegen eines Dienstes, solange keine Tickets liegen bleiben.
      const mine = ct?.co === x.co, late = W.tickets?.some((t) => t.c === cu.id && t.late);
      const over = !!overloaded[x.co], floor = mine && !late ? ct.sat - 25 : 0;
      x.sat = !over ? Math.min(100, x.sat + 0.3 * h) : Math.max(0, floor, x.sat - (mine && !late ? 0.4 : 1) * h);
      if (x.sat >= 50) x.warned = false;
      else if (!x.warned && !P.bot) { x.warned = true; clog(P, W, `${cu.name} ist mit ${M.name} nicht mehr zufrieden. Der Servicedesk kommt kaum hinterher.`, 'ko'); }
      let why = '';
      // Wechselt der Kunde den Wartungsdienstleister, nimmt er Dienste der alten Firma oft mit
      if (ct && ct.co !== x.co && x.since < ct.since && !x.chk) { x.chk = true; if (rnd() < STAY.drop) { (moved[x.co] ||= []).push(M.name); delete m[s]; (W.msLost ||= {})[`${cu.id}:${s}:${x.co}`] = W.t + 168; continue; } }
      const ratio = x.fee / msFee(cu, s);
      if (!why && ratio > 1.2 && rnd() < 0.003 * h * (ratio - 1.1) * 5) why = `findet ${M.name} zu teuer und kündigt den Dienst.`;
      if (!why && x.sat < 20) why = `kündigt ${M.name}, weil die Betreuung nicht klappt. Zu wenig Leute im Servicedesk?`;
      if (why) { delete m[s]; (W.msLost ||= {})[`${cu.id}:${s}:${x.co}`] = W.t + 168; clog(P, W, `${cu.name} ${why}`, 'ko'); }
    }
    for (const [id, l] of Object.entries(moved)) clog(W.companies[id], W, `${cu.name} ist für die Wartung zu ${W.companies[ct.co]?.name || 'einer anderen Firma'} gewechselt und kündigt auch ${listText(l)}.`, 'ko');
  }
}

function placeCorps(W, n = 4) {
  const taken = [...W.customers, ...W.plots].flatMap((p) => footTiles(p));
  let areas = freeAreas(W.map, taken);
  const order = CORPS.map((_, i) => i).filter((i) => !CORPS[i].site).sort(() => rnd() - 0.5).slice(0, n);
  let id = Math.max(0, ...W.customers.map((c) => c.id)) + 1;
  for (const i of order) {
    const K = CORPS[i], d = K.d.find((x) => DISTRICTS[x] && areas.some((a) => a.d === x)) || areas.find((a) => DISTRICTS[a.d] && tier(DISTRICTS[a.d].lvl) >= 3)?.d;
    const list = areas.filter((a) => a.d === d);
    if (!list.length) continue;
    const a = pick(list);
    W.customers.push({ id: id++, name: K.name, d, x: a.x, y: a.y, kind: 'corp', look: K.look, services: K.services, size: 3, scale: 5.5, seats: seatsFor(5.5, rnd()), corp: i, persona: pick(Object.keys(PERSONAS)) });
    // Rund um den Bau (5×5) nichts anderes mehr hinsetzen
    areas = areas.filter((b) => Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) > 3);
    if (W.map.trees) W.map.trees = W.map.trees.filter(([tx, ty]) => Math.max(Math.abs(tx - a.x), Math.abs(ty - a.y)) > 1);
    worldLog(W, `${K.icon} ${K.name} eröffnet einen Standort im Stadtteil ${DISTRICTS[d].name}. Konzerne arbeiten nur mit großen Systemhäusern (ab Stufe ${OPEN.corp}).`, 'city');
  }
}

// Fußballstadion: einmal pro Welt, braucht Platz für 3×3 Kacheln
function placeStadium(W) {
  const taken = [...W.customers, ...W.plots].flatMap((p) => footTiles(p, 1));
  const areas = freeAreas(W.map, taken), d = STADIUM.d.find((x) => DISTRICTS[x] && areas.some((a) => a.d === x));
  if (!d) return false;
  const a = pick(areas.filter((b) => b.d === d)), id = Math.max(0, ...W.customers.map((c) => c.id)) + 1;
  W.customers.push({ id, name: STADIUM.name, d, x: a.x, y: a.y, kind: 'stadium', services: [...STADIUM.services], size: 3, scale: STADIUM.scale, seats: seatsFor(STADIUM.scale, rnd()), persona: pick(Object.keys(PERSONAS)), since: W.t });
  if (W.map.trees) W.map.trees = W.map.trees.filter(([tx, ty]) => Math.max(Math.abs(tx - a.x), Math.abs(ty - a.y)) > 1);
  worldLog(W, `${STADIUM.icon} Im Stadtteil ${DISTRICTS[d].name} steht jetzt die ${STADIUM.name}, Heimat des ${STADIUM.club}. Die Flutlichter sieht man bis ins Dorf.`, 'city');
  return true;
}

// Tierpark und Freizeitpark: je einmal pro Welt, braucht eine freie Fläche von 5×5 Kacheln (plus Rand) im selben Stadtteil
function placeVenue(W, K) {
  const ring = (p) => { const r = footR(p) + 1, out = []; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) out.push([p.x + dx, p.y + dy]); return out; };
  const taken = [...W.customers, ...W.plots].flatMap(ring).concat(Object.values(W.companies).flatMap((C) => [[C.x, C.y], ...ownBranches(C).map((b) => [b.x, b.y]),
    ...(C.soft?.x != null ? [[C.soft.x, C.soft.y]] : []), ...(C.rz?.x != null ? [[C.rz.x, C.rz.y]] : [])]), W.map.sites || [], W.nbg ? W.nbg.lots : []);
  const areas = freeAreas(W.map, taken, 2), d = K.d.find((x) => DISTRICTS[x] && areas.some((a) => a.d === x));
  if (!d) return false;
  const list = areas.filter((b) => b.d === d), a = list[Math.floor(rnd() * list.length)], id = Math.max(0, ...W.customers.map((c) => c.id)) + 1;
  W.customers.push({ id, name: K.name, d, x: a.x, y: a.y, kind: K.kind, services: [...K.services], size: 3, scale: K.scale, seats: seatsFor(K.scale, rnd()), persona: pick(Object.keys(PERSONAS)), since: W.t });
  if (W.map.trees) W.map.trees = W.map.trees.filter(([tx, ty]) => Math.max(Math.abs(tx - a.x), Math.abs(ty - a.y)) > 2);
  worldLog(W, `${K.icon} ${fill(K.open, { n: K.name })}`, 'city');
  return true;
}

// Flughafen: liegt außerhalb des Spielfelds auf dem hinteren Inselrand (y < 0). Die Karte zeichnet Startbahn und
// Terminal; der Kunde steht am Terminal, x passt zur Zeichnung in map3d.js (rimLayout).
function placeAirport(W) {
  const w = W.map.w || MAP_W, x = Math.round((w - 1) / 2) - 3, d = districtAt(x, 0);
  const id = Math.max(0, ...W.customers.map((c) => c.id)) + 1;
  W.customers.push({ id, name: AIRPORT.name, d, x, y: -3, kind: 'airport', services: [...AIRPORT.services], size: 3, scale: AIRPORT.scale, seats: seatsFor(AIRPORT.scale, rnd()), persona: pick(Object.keys(PERSONAS)), since: W.t });
  worldLog(W, `${AIRPORT.icon} Am Inselrand hinter dem Stadtteil ${DISTRICTS[d].name} hat der ${AIRPORT.name} eröffnet. Ab und zu sieht man jetzt Flugzeuge über der Stadt.`, 'city');
}

// Rathaus: einmal pro Welt, auf einem freien Platz in der Innenstadt (sonst in einem anderen Stadtteil)
function placeCityhall(W) {
  let lot = null, d = null;
  for (const x of CITYHALL.d) if (DISTRICTS[x] && (lot = freeLot(W, x))) { d = x; break; }
  if (!lot) return false;
  const id = Math.max(0, ...W.customers.map((c) => c.id)) + 1;
  W.customers.push({ id, name: CITYHALL.name, d, x: lot[0], y: lot[1], kind: 'cityhall', services: [...CITYHALL.services], size: 3, scale: CITYHALL.scale, seats: seatsFor(CITYHALL.scale, rnd()), persona: 'perfektionist', since: W.t });
  if (W.map.trees) W.map.trees = W.map.trees.filter(([tx, ty]) => Math.max(Math.abs(tx - lot[0]), Math.abs(ty - lot[1])) > 0);
  worldLog(W, `${CITYHALL.icon} Das ${CITYHALL.name} im Stadtteil ${DISTRICTS[d].name} schreibt ab jetzt IT-Aufträge öffentlich aus. Mitbieten dürfen große Systemhäuser mit ${FIRM_CERTS[CITYHALL.cert].name}, und am Ende zählt nur der Preis.`, 'city');
  return true;
}
// Wahrzeichen: Gibt es IT-Konzerne in der Stadt, schreibt das Rathaus ab und zu eins aus (jedes nur einmal pro Welt)
function stepLandmarks(W) {
  const hall = W.customers.find((c) => c.kind === 'cityhall');
  if (!hall || W.t < (W.nextLandmark ?? 0)) return;
  W.nextLandmark = W.t + 6;
  const top = Math.max(0, ...Object.values(W.companies).filter((C) => !C.bot && !C.test).map((C) => C.lvl));
  if (top < LANDMARK.lvl) return;
  if (W.tenders.some((T) => T.c === hall.id)) return;
  const taken = new Set([...(W.landmarks || []).map((L) => L.k), ...Object.values(W.companies).flatMap((C) => C.projects.map((P) => P.s))]);
  const left = Object.keys(LANDMARKS).filter((k) => !taken.has(k) && SERVICES[k].lvl <= top); // nur, was schon jemand bauen darf
  if (!left.length) return;
  newTender(W, hall, pick(left));
  W.nextLandmark = W.t + ri(LANDMARK.gap[0], LANDMARK.gap[1]);
}

// Junge Spielerfirma (noch im Neulingsbonus) hat bei dieser Anfrage schon geboten
const BOT_HOLD = 0.3, BOT_HOLD_LVL1 = 0.1;
const STARTER_GAP = [8, 14]; // Stunden zwischen zwei Nachbarschafts-Anfragen
// Bietet eine junge Spielerfirma mit, halten sich Computer-Firmen zurück, bei Firmen unter Stufe 20 noch deutlich mehr
const botHold = (W, T) => Math.min(1, ...Object.keys(T.bids).map((id) => { const F = W.companies[id]; return !F || F.bot ? 1 : isNewbie(F) ? BOT_HOLD_LVL1 : F.done < NEWBIE_END ? BOT_HOLD : 1; }));

// 2026-12-24: Aus 10 Firmenstufen wurden 100. Bestehende Firmen stehen danach auf dem passenden Zehner und behalten alles.
function toHundred(W) {
  if (W.lvl100) return;
  W.lvl100 = true;
  for (const C of Object.values(W.companies)) {
    C.lvl = Math.min(MAX_LVL, C.lvl * 10);
    for (const x of C.chron || []) if (x.icon === '⭐') x.text = x.text.replace(/Stufe (\d+)/, (_, n) => `Stufe ${n * 10}`);
    if (!C.bot) clog(C, W, `Es gibt jetzt 100 Firmenstufen statt 10. Deine Firma steht auf Stufe ${C.lvl} und behält alles, was sie schon freigeschaltet hat. Den ganzen Weg findest du im Bereich Firma.`, 'ok');
  }
}

function stepWorld(W, h) {
  toHundred(W);
  const year = Math.floor(W.t / 2016); // 12 Spielwochen = 1 Jahr
  W.t += h;
  if (Math.floor(W.t / 2016) > year) worldLog(W, `🎆 Frohes neues Jahr! Funkelfurt startet ins Jahr ${year + 2}. Über der Stadt knallt das Feuerwerk.`);
  // Balancing 2026-12: Gehälter wurden etwa verdoppelt. Bestehende Welten einmal nachziehen.
  if (!W.bal2) {
    W.bal2 = true;
    const up = (e) => { if (e.sal > 0) e.sal = Math.round((e.sal * 1.5) / 10) * 10; };
    for (const C of Object.values(W.companies)) { C.staff.forEach(up); if (!C.bot && C.pol.maxPayroll < 1500) C.pol.maxPayroll = 1500; }
    W.apps.forEach(up);
  }
  for (const cu of W.customers) if (!cu.persona) cu.persona = pick(Object.keys(PERSONAS));
  // Firmenchronik 2026-12: bestehende Firmen bekommen ihre Gründung und die aktuelle Stufe nachgetragen
  for (const C of Object.values(W.companies)) if (!C.bot && !C.chron) {
    C.chron = [{ t: C.created || 0, icon: '🚀', text: `Gegründet im Stadtteil ${DISTRICTS[C.d].name}` }];
    if (C.lvl > 1) C.chron.push({ t: Math.round(W.t * 10) / 10, icon: '⭐', text: `Stufe ${C.lvl} erreicht: ${LEVELS[C.lvl].name}` });
    C.firstWin = C.done > 0; C.firstHire = C.staff.length > 1;
  }
  // Stadtteile 2026-12: Kundengröße schwankt, große Kunden wollen Referenzen. Bestehende Welten einmal nachziehen.
  // Namen 2026-12: doppelte Nachnamen in bestehenden Welten umbenennen (Gebäudeart bleibt gleich)
  if (!W.names2) {
    W.names2 = true;
    const names = new Set(), surnames = new Set();
    for (const cu of W.customers) {
      const last = cu.name.split(' ').pop(), base = cu.name.slice(0, -last.length - 1);
      const isP = NAME_PARTS[cu.d]?.some((x) => x[1] === 'P' && x[0] === base);
      if (isP && surnames.has(last)) { const old = cu.name; cu.name = customerName(cu.d, rnd, names, surnames, cu.kind).name; worldLog(W, `${old} heißt jetzt ${cu.name}.`); }
      else { names.add(cu.name); if (isP) surnames.add(last); names.add(`#${base}`); }
    }
  }
  if (!W.bal3) {
    W.bal3 = true;
    for (const cu of W.customers) if (cu.scale == null) { cu.scale = pick(SCALE[cu.d]); cu.seats = seatsFor(cu.scale, rnd()); }
    for (const C of Object.values(W.companies)) { C.refs ||= {}; for (const [d, from] of Object.entries(REF_FROM)) if (C.lvl >= DISTRICTS[d].lvl && (C.refs[from] || 0) < REF_NEED) C.refs[from] = REF_NEED; }
  }
  // Karte 2026-12 auf 64×64 erweitert: bestehende Welten bekommen die neuen Stadtteile dazu, alles Alte bleibt, wo es ist
  if (!W.map64) {
    W.map64 = true;
    if ((W.map.w || 40) < 64) {
      const keep = { used: [...W.customers, ...W.plots].map((p) => [p.x, p.y]), names: new Set(W.customers.map((c) => c.name)), surnames: new Set(),
        nextId: Math.max(0, ...W.customers.map((c) => c.id)) + 1 };
      const add = generateCity((W.seed || 1) + 64, NEW_DISTRICTS, keep);
      W.map.w = 64; W.map.h = MAP_H; W.map.roads = add.roads; W.map.water = add.water; W.map.trees = [...(W.map.trees || []), ...add.trees];
      W.customers.push(...add.customers); W.plots.push(...add.plots);
      worldLog(W, 'Die Stadt wächst: Weiler, Vorstadt, Technologiepark, Seeufer und Innenstadt sind neu auf der Karte.');
    }
  }
  // 1.5.9: rechts kommt ein Streifen mit Altstadt und Ausflugsgebiet dazu. Alles Alte bleibt, Neubaugebiet-Straßen auch.
  if (!W.mapEast) {
    W.mapEast = true;
    if ((W.map.w || 64) < MAP_W) {
      const keep = { used: [...W.customers, ...W.plots].map((p) => [p.x, p.y]), names: new Set(W.customers.map((c) => c.name)), surnames: new Set(),
        nextId: Math.max(0, ...W.customers.map((c) => c.id)) + 1 };
      const add = generateCity((W.seed || 1) + 80, EAST_DISTRICTS, keep), have = new Set(W.map.roads.map(([x, y]) => `${x},${y}`));
      W.map.w = MAP_W; W.map.h = MAP_H;
      W.map.roads = [...W.map.roads, ...gridTiles().filter(([x, y]) => !have.has(`${x},${y}`))];
      W.map.trees = [...(W.map.trees || []), ...add.trees];
      W.customers.push(...add.customers.map((cu) => ({ ...cu, since: W.t }))); W.plots.push(...add.plots);
      worldLog(W, '🗺️ Die Insel ist gewachsen: Rechts neben der Innenstadt liegt jetzt die Altstadt mit ihren Gassen, darunter ein großes Ausflugsgebiet mit viel Platz im Grünen.');
    }
  }
  // 2.0.0: Die Stadt heißt Funkelfurt, Rathaus und Flughafen bestehender Welten ziehen mit
  for (const cu of W.customers) if (cu.kind === 'cityhall') cu.name = CITYHALL.name; else if (cu.kind === 'airport') cu.name = AIRPORT.name;
  // 2.0.0: Salzhafen, die Hafenstadt südlich von Funkelfurt. Es kommen nur Kunden und Grundstücke dazu, alles andere bleibt.
  if (!W.port) {
    W.port = true;
    if (!W.customers.some(atPort)) {
      const keep = { used: [...W.customers, ...W.plots].map((p) => [p.x, p.y]), names: new Set(W.customers.map((c) => c.name)), surnames: new Set(),
        nextId: Math.max(0, ...W.customers.map((c) => c.id)) + 1 };
      const add = generateCity((W.seed || 1) + 443, PORT_DISTRICTS, keep);
      W.customers.push(...add.customers.map((cu) => ({ ...cu, since: W.t }))); W.plots.push(...add.plots);
      worldLog(W, '⚓ Die Landstraße nach Süden ist fertig: Sie führt am Meer entlang nach Salzhafen, einer Hafenstadt mit Grachten, Leuchtturm und Containerhafen. Ab Stufe 31 bekommst du dort Aufträge.');
    }
  }
  if (!W.newPlan) { W.newPlan = true; if (W.port) replan(W); }
  stepPlots(W); // in jedem Stadtteil bleibt ein Grundstück für Firmen frei
  // 2.0.14: Die Hafenstadt hieß bis dahin Salzhaven, alte Meldungen bekommen den neuen Namen
  if (!W.salzhafen) {
    W.salzhafen = true;
    for (const l of [W.log, ...Object.values(W.companies).map((C) => C.log)].flat()) if (l?.text) l.text = l.text.replaceAll('Salzhaven', 'Salzhafen');
  }
  // 2.0.0: Betriebe in den Dörfern im Umland, die Dörfer brauchen erst Glasfaser
  if (W.villages !== VILLAGE_SET) {
    const old = W.villages; addVillages(W);
    worldLog(W, old ? '📡 Entlang der neuen Landstraßen im Umland wollen jetzt auch die 14 Dörfer von Nebelmoor bis Rübenau schnelles Internet. Liegt dort eine Leitung, vergeben Höfe, Praxen und Betriebe Aufträge.' : '📡 Die Dörfer rund um Funkelfurt wollen schnelles Internet. Wer das Firmenzertifikat Netzbetreiber hat, kann ab Stufe 29 Glasfaser dorthin legen, danach vergeben Höfe, Praxen und Betriebe dort Aufträge.');
  }
  // Monitoring und Patch-Management sind seit 2026-12 ein Dienst (Schlüssel patch)
  if (!W.rmm) {
    W.rmm = true;
    for (const m of Object.values(W.managed || {})) if (m.monitor) { if (m.patch) m.patch.fee += m.monitor.fee; else m.patch = m.monitor; delete m.monitor; }
    for (const O of W.msOffers || []) if (O.s === 'monitor') O.s = 'patch';
    W.msOffers = (W.msOffers || []).filter((O, i, a) => a.findIndex((x) => x.c === O.c && x.s === O.s && x.co === O.co) === i);
    for (const ct of Object.values(W.contracts)) if (ct.hint === 'monitor') ct.hint = 'patch';
  }
  // 2026-12-18: Wartungspreise neuer Verträge hingen am Projektpreis und lagen oft weit unter dem üblichen Preis.
  // Solche Verträge einmalig auf den unteren Rand des Fairen anheben (der Kunde merkt das nicht als teuer).
  if (!W.ctFeeFix) {
    W.ctFeeFix = true;
    const raised = {};
    for (const [cid, ct] of Object.entries(W.contracts)) {
      const cu = customer(W, Number(cid)), m = cu && marketFee(cu);
      if (!m || ct.fee >= m * 0.7) continue;
      ct.fee = Math.round((m * 0.85) / 5) * 5; raised[ct.co] = (raised[ct.co] || 0) + 1;
    }
    for (const [co, n] of Object.entries(raised)) { const C = W.companies[co]; if (C && !C.bot) clog(C, W, `Nachverhandelt: ${n === 1 ? 'Ein Wartungsvertrag lag' : `${n} Wartungsverträge lagen`} weit unter dem üblichen Preis und ${n === 1 ? 'ist' : 'sind'} jetzt angehoben. Die Kunden finden den neuen Preis immer noch fair.`, 'ok'); }
  }
  // 2026-12-18: Das Vertriebsbüro ist kein Raum mehr, sondern ein ausbaubares Büro mit Plätzen für den Vertrieb (Stufe 1)
  if (!W.salesOffice1) {
    W.salesOffice1 = true;
    for (const C of Object.values(W.companies)) {
      if (!C.rooms?.vertrieb) continue;
      delete C.rooms.vertrieb; C.salesOffice = Math.max(1, C.salesOffice || 0);
      if (!C.bot) clog(C, W, 'Neu: Dein Vertriebsbüro findest du jetzt unter Firma, Vertrieb. Es hat einen eigenen Platz für jemanden im Vertrieb und lässt sich ausbauen. Dafür kostet es jetzt eine kleine Miete pro Tag.', 'ask');
    }
  }
  // 2026-12-17: Automatisch geboten wird nur noch mit jemandem im Vertrieb. Betroffene Firmen einmal darauf hinweisen.
  if (!W.sales1) {
    W.sales1 = true;
    for (const C of Object.values(W.companies)) if (!C.bot && C.pol.autoBid && !hasSales(C)) clog(C, W, 'Neu: Automatisch auf Anfragen bieten übernimmt jetzt der Vertrieb. Stell jemanden mit der Rolle Vertrieb ein, dann bietet deine Richtlinie wieder mit. Der Vertrieb fährt außerdem selbst zu deinen Kunden und bietet Managed Services an.', 'ask');
  }
  // 2026-12-15: Schon offene erste Eröffnungs-Anfragen bekommen nachträglich das schnelle Verhalten (kurze Frist, sofortige Zusage)
  if (!W.quickFirst) {
    W.quickFirst = true;
    for (const T of W.tenders) {
      const H = T.opening && !T.quick && W.companies[T.direct];
      if (!H || H.done > 0 || W.tenders.some((x) => x.quick && x.direct === H.id)) continue; // nur eine pro Firma, nur ohne fertigen Auftrag
      T.quick = true; T.end = Math.min(T.end, W.t + QUICK_HOURS);
      clog(H, W, `🎉 ${customer(W, T.c).name} braucht schnell Hilfe und sagt bei einem fairen Angebot sofort zu. Die Anfrage läuft jetzt nur noch ${QUICK_HOURS} Stunden.`, 'ask');
    }
  }
  // 2.0.2: KI ist nur noch ein Nebengeschäft, alte Käufe werden einmal verrechnet
  if (!W.kiBal) { W.kiBal = true; for (const C of Object.values(W.companies)) rebalanceAi(C, W); }
  // Konzerne: 4 Stück pro Welt, als großer Bau über 3×3 Kacheln
  if (!W.corps) { W.corps = true; placeCorps(W); }
  if (!W.corpsPort) { W.corpsPort = true; placeFixed(W, 'hafen'); } // 2.0.20: vier Konzerne in Salzhafen
  if (!W.corpsSpace) { W.corpsSpace = true; placeFixed(W, 'raumhafen'); } // 2.0.21: Space-Z als Kunde
  if (!W.corpsCity) { W.corpsCity = true; placeFixed(W, 'funkelfurt'); } // 2.0.22: drei Konzerne in Funkelfurt
  if (!W.stadium) { W.stadium = true; placeStadium(W); }
  if (!W.airport) { W.airport = true; placeAirport(W); }
  // 1.5.10: Tierpark und Freizeitpark im Ausflugsgebiet (erst nach der Kartenerweiterung, damit Platz da ist)
  if (!W.venues) { W.venues = true; for (const K of Object.values(VENUES)) if (!W.customers.some((c) => c.kind === K.kind)) placeVenue(W, K); }
  if (!W.cityhall && W.t >= (W.cityhallTry || 0)) { W.cityhall = placeCityhall(W); W.cityhallTry = W.t + 24; }
  // Stufe 6 (2026-12-18): Konzerne und große Kunden bestehender Welten fragen auch die neuen Großprojekte an
  if (!W.lvl6) {
    W.lvl6 = true;
    for (const cu of W.customers) {
      if (cu.corp != null) { for (const s of CORPS[cu.corp].services) if (!cu.services.includes(s)) cu.services.push(s); continue; }
      if (special(cu) || !['industrie', 'innenstadt'].includes(cu.d) || rnd() > 0.5) continue;
      const s = pick(['ki', 'zerotrust', 'notfallrz']);
      if (!cu.services.includes(s)) cu.services.push(s);
    }
  }
  // 1.5.11: Konzerne zahlen mehr, wollen aber Techniker vor Ort. Bestehende Konzernverträge einmal anheben.
  if (!W.corp2) {
    W.corp2 = true;
    for (const [cid, ct] of Object.entries(W.contracts)) {
      const cu = customer(W, Number(cid)), C = W.companies[ct.co];
      if (cu?.corp == null || !C) continue;
      ct.fee = Math.round((ct.fee * CORP_FEE / CORP_FEE_OLD) / 5) * 5;
      clog(C, W, `${cu.name} erhöht die Wartungspauschale auf ${eur(ct.fee)} pro Tag. Dafür erwartet der Konzern ab jetzt regelmäßig Techniker vor Ort.`, 'ok');
    }
  }
  stepLandmarks(W);
  // Stadtgeflüster: ab und zu eine harmlose Meldung über eine Firma
  if (W.nextGossip == null) W.nextGossip = W.t + ri(4, 8);
  if (W.t >= W.nextGossip) {
    W.nextGossip = W.t + ri(5, 10);
    const firms = Object.values(W.companies);
    if (firms.length) worldLog(W, `Stadtgeflüster: ${fill(variant(W, 'gossip', FLAVOR.gossip), { f: pick(firms).name })}`, 'gossip');
  }
  updateBotPush(W);
  stepOnsite(W, h); // vor den Firmen, damit freie Techniker zum Konzern fahren, bevor die Automatik sie an Projekte setzt
  for (const C of Object.values(W.companies)) { stepCompany(C, W, h); botPayout(C, h); }
  stepTax(W); // nach den Firmen: der Vortag ist in den Finanzen abgeschlossen
  stepSoftware(W, h);
  stepContracts(W, h);
  // Erst nach der Abrechnung für KI und Hosting umschalten.
  for (const C of Object.values(W.companies)) if (C.rz) stepSite(C, W, h);
  // Angebote für Managed Services: Der Kunde lässt sich ein paar Stunden Zeit
  if (W.msOffers?.length) { const due = W.msOffers.filter((O) => O.at <= W.t); W.msOffers = W.msOffers.filter((O) => O.at > W.t); due.forEach((O) => msResolve(W, O)); }
  if (!W.fiber2) { W.fiber2 = true; moveFiber(W); } // 2.0.23: mehrere Netze je Dorf
  stepFiber(W, h);
  stepFull(W); // Komplettangebote und Komplettkunden
  // Aufgeflogene Hackerangriffe: Die Polizei kommt
  stepHackCases(W);
  stepSales(W, h);
  // Ab und zu ein Cyberangriff irgendwo in der Stadt
  for (const cu of W.customers) if (W.contracts[cu.id] && rnd() < 0.0012 * h) cyberAttack(W, cu);
  // Computer-Firmen machen nebenbei Zertifikate
  for (const C of Object.values(W.companies)) {
    if (!C.bot || rnd() > 0.01 * h * pushOf(C)) continue;
    const k = Object.keys(CERTS).find((x) => !hasCert(C, x) && CERTS[x].gate?.some((s) => SERVICES[s].lvl <= C.lvl) && C.cash > CERTS[x].cost * 3);
    const e = k && C.staff.find((x) => CERTS[k].roles.includes(x.role) && avail(x, W) && (!CERTS[k].need || x.certs?.includes(CERTS[k].need)) && !x.certs?.includes(k));
    if (e) { book(C, 'schul', -CERTS[k].cost); e.trainUntil = W.t + CERTS[k].hours; e.trainCert = k; }
    for (const [fk, A] of Object.entries(FIRM_CERTS)) {
      const re = !!(C[A.has] && C.fcHold?.[fk]);
      if ((!C[A.has] || re) && !C[A.run] && C.lvl >= A.lvl && fcStaffOk(C, A) && (!A.needFc || fcOn(C, A.needFc)) && (!A.small || seated(C).length <= MSP.staff) && C.cash > A.price * 3) { book(C, 'schul', -A.price); C[A.run] = { end: W.t + A.hours, ...(re ? { re: true } : {}) }; break; }
    }
  }
  // Computer-Firmen verkaufen gelegentlich Dienste an ihre Kunden
  for (const C of Object.values(W.companies)) {
    if (!C.bot || rnd() > 0.02 * h * pushOf(C)) continue;
    const mine = contractsOf(W, C.id);
    if (!mine.length) continue;
    const cu = customer(W, Number(pick(mine)[0]));
    const s = Object.keys(MANAGED).filter((k) => !msBlock(C, W, cu, k)).sort((a, b) => msInterest(W, cu, b) - msInterest(W, cu, a))[0];
    if (s) (W.msOffers ||= []).push({ c: cu.id, s, co: C.id, pct: ri(19, 21) * 5, at: W.t + ri(3, 8) });
  }

  // Eröffnungs-Anfragen für neue Spielerfirmen
  for (const C of Object.values(W.companies)) {
    if (C.bot || !C.opening || W.t < C.opening.next) continue;
    if (openingTender(W, C)) { C.opening.left--; C.opening.next = W.t + ri(12, 20); C.opening.miss = 0; (C.openStat ||= { sent: 0, won: 0 }).sent++; } else {
      C.opening.next = W.t + 2;
      if (!C.opening.miss++) adm(W, 'start', `Eröffnungs-Anfrage für ${C.name}: gerade kein passender Kunde frei, neuer Versuch alle 2 Spielstunden`, C.id);
    }
    if (C.opening.left <= 0) delete C.opening;
  }
  // Nachbarschafts-Anfragen: Solange eine Spielerfirma unter Stufe 20 ist, kommt regelmäßig ein kleiner Auftrag direkt zu ihr
  for (const C of Object.values(W.companies)) {
    if (C.bot || C.test || !isNewbie(C) || C.opening || W.t < (C.starterNext || 0)) continue;
    if (W.tenders.some((T) => T.starter && T.direct === C.id) || C.projects.length > C.staff.length) { C.starterNext = W.t + 2; continue; } // nicht stapeln, nicht überladen
    C.starterNext = W.t + (openingTender(W, C, true) ? ri(STARTER_GAP[0], STARTER_GAP[1]) : 3);
  }
  // Neue Anfragen
  const ev = currentEvent(W);
  // Mehr aktive Firmen in der Stadt = mehr Nachfrage (siehe cityDemand)
  // Große Karte 2026-12: Die Nachfrage verteilt sich auf mehr Kunden. Gesamtmenge hängt an der Zahl der Firmen, nicht an der Kartengröße.
  const spread = 27 / Math.max(27, W.customers.filter((c) => !special(c) && !atPort(c) && !atVillage(c)).length);
  const demand = cityDemand(W) * spread * DEMAND.scale;
  // Sind viele Dörfer am Netz, fragt jedes etwas seltener an. Sonst brächte jede neue Leitung der ganzen Stadt mehr Aufträge
  const rural = Math.min(1, FIBER.asks / Math.max(1, Object.values(W.fiber || {}).filter((F) => F.done).length));
  for (const cu of W.customers) {
    if (areaClosed(W, cu)) continue;
    if (W.tenders.some((T) => T.c === cu.id) || (W.busyUntil[cu.id] || 0) > W.t) continue;
    let rate = cu.corp != null ? CORP_RATE : cu.kind === 'stadium' || cu.kind === 'airport' || cu.kind === 'cityhall' || VENUES[cu.kind] ? STADIUM_RATE * demand : (TENDER_RATE[cu.d] ?? 0.05) * demand * (atVillage(cu) ? rural : 1);
    let s;
    if (ev?.rate && applies(ev, null, cu.d)) {
      const hit = ev.services ? cu.services.filter((x) => ev.services.includes(x)) : cu.services;
      if (hit.length) { rate *= ev.rate; s = pick(hit); }
    }
    const sea = seasonFor(W, cu);
    if (sea?.tender) { rate *= sea.tender; if (!s && rnd() < 0.6) { const hit = cu.services.filter((x) => sea.services.includes(x)); if (hit.length) s = pick(hit); } }
    if (rnd() < rate * h) newTender(W, cu, s && rnd() < 0.5 ? s : undefined);
  }
  stepFollow(W); // Folgeaufträge nach fertiger Software
  // Automatische Angebote und Fristende
  for (const T of [...W.tenders]) {
    for (const C of Object.values(W.companies)) {
      if (!C.pol.autoBid || T.bids[C.id] || lockReason(C, W, T) || C.cash < -2000) continue;
      if (!C.bot && !hasSales(C)) continue; // automatisch geboten wird nur, wenn jemand im Vertrieb arbeitet
      const areas = polAreas(C);
      if (areas.length && !areas.includes(AREA_OF[T.s])) continue;
      if (C.pol.onlyFree && !SERVICES[T.s].contract && (C.bot ? !freeStaff(C, W, SERVICES[T.s].roles).length : spareStaff(C, W, SERVICES[T.s].roles) <= 0)) continue; // Computer-Firmen wie bisher, damit die Balance bleibt
      // Bietet schon eine junge Spielerfirma mit, halten sich Computer-Firmen meist zurück
      if (C.bot) { if (rnd() > 0.5 * h * pushOf(C) * botHold(W, T)) continue; T.bids[C.id] = { pct: clamp(C.pol.pct + ri(-1, 1) * 5 + botMarkup(C), 80, 120) }; const k = rnd() < 0.75 ? guessPkg(W, C, T) : 'premium'; if (k !== 'premium') T.bids[C.id].pkg = k; }
      else {
        if (T.bud > autoBidCap(C)) continue; // große Aufträge bleiben Chefsache
        placeBid(W, C, T, C.pol.pct);
        stamp(C, 'salesBids', W);
        clog(C, W, `Richtlinie: Angebot für ${customer(W, T.c).name} abgegeben (${SERVICES[T.s].name}, ${C.pol.pct} % vom Budget).`, 'auto');
      }
    }
    if (W.t >= T.end) resolveTender(W, T);
  }
  // Arbeitsmarkt
  W.apps = W.apps.filter((a) => a.until > W.t);
  delete W.roleGap; // Wartezeit aus 1.6.9, nicht mehr nötig
  stepJobs(W, ev?.apps === 'stop');
  // Erfolge: Abzeichen und Wochentitel
  AW.step(W, awardHelpers);
  GR.step(W, growthHelpers);
  YR.step(W, yearHelpers);
  if (W.t - (W.goalCheck || 0) >= 0.5) { W.goalCheck = W.t; GL.step(W, goalHelpers(W)); }
  // Stadtzeitung: zum Tageswechsel die Ausgabe des Vortags
  stepPaper(W, seasonsAt(W.t).map((x) => ({ name: x.name, icon: x.icon })));
  // Saisonzeiten: Beginn und Ende im Bericht
  const seaNow = seasonsAt(W.t).map((x) => x.id).join(',');
  if (W.season == null) W.season = seaNow;
  else if (W.season !== seaNow) {
    const was = W.season.split(',').filter(Boolean);
    for (const S of SEASONS) {
      const on = seaNow.split(',').includes(S.id), before = was.includes(S.id);
      if (on === before) continue;
      worldLog(W, `${S.icon} ${on ? S.text : S.end}`, 'season');
      for (const C of Object.values(W.companies)) if (!C.bot) clog(C, W, `${S.icon} ${on ? S.text : S.end}`);
    }
    W.season = seaNow;
  }
  if (!W.cert2) { W.cert2 = true; for (const C of Object.values(W.companies)) for (const e of C.staff) { if (e.certs?.includes('security') && !e.certs.includes('secbase')) e.certs.push('secbase'); if (e.certs?.includes('microsoft') && !e.certs.includes('m365s')) e.certs.push('m365s'); } }
  if (!W.svc3) { W.svc3 = true; for (const cu of W.customers) addNeeds(cu); }
  if (!W.svc4) { W.svc4 = true; for (const cu of W.customers) addCourse(cu); }
  // 2.0.0: Internet und Glasfaser in den Bedarf mischen. Wer automatisch auf Netzwerk bietet, bekommt den neuen Bereich dazu.
  if (!W.svc5) {
    W.svc5 = true;
    for (const cu of W.customers) addFiberNeed(cu);
    for (const C of Object.values(W.companies)) { const a = polAreas(C); if (a.includes('netz') && !a.includes('isp')) a.push('isp'); }
  }
  stepCustomerLife(W, h);
  W.nextBig ??= W.t + ri(48, 96);
  if (W.t >= W.nextBig) { if (!W.tenders.some((T) => T.big)) newBigJob(W); W.nextBig = W.t + ri(72, 120); }
  // Zero-Day-Welle: selten, trifft viele Wartungskunden gleichzeitig
  W.nextWave ??= W.t + ri(240, 480);
  if (W.t >= W.nextWave) { zeroDayWave(W); W.nextWave = W.t + ri(300, 600); }
  // Weltereignisse
  if (W.event && W.event.until <= W.t) { worldLog(W, `Vorbei: ${currentEvent(W)?.name}.`); W.event = null; }
  if (!W.event && W.t >= W.nextEvent) {
    const e = pick(WORLD_EVENTS.filter((x) => x.id !== W.lastEventId && (!x.months || x.months.includes(monthOf(W.t)))));
    const hours = e.hours || 48;
    W.event = { id: e.id, until: W.t + hours };
    W.lastEventId = e.id;
    W.nextEvent = W.t + hours + ri(48, 96);
    if (typeof e.apps === 'number') for (let i = 0; i < e.apps; i++) W.apps.push(applicant(W));
    worldLog(W, `Ereignis: ${e.name}. ${e.text} (${hours >= 24 ? `${Math.round(hours / 24 * 10) / 10} Spieltage`.replace('.', ',') : `${hours} Spielstunden`})`, 'event');
    for (const C of Object.values(W.companies)) if (!C.bot) clog(C, W, `Ereignis in der Stadt: ${e.name}. ${e.text}`, 'ok');
  }
}

const NBG_NAMES = ['Am Sonnenhang', 'Wiesengrund', 'Lindenhof', 'Neue Mitte', 'Am Bachlauf', 'Kirschgarten', 'Am Windrad', 'Glasfaserring', 'Birkenweg', 'Obere Au'];
const growthHelpers = {
  rnd, ri, worldLog, newBusiness, districtName: (d) => DISTRICTS[d].name,
  busy: (W) => [...W.customers.map((c) => [c.x, c.y, 2 + footR(c)]), ...W.plots.map((p) => [p.x, p.y, 3]),
    ...Object.values(W.companies).flatMap((C) => [[C.x, C.y, 3], ...ownBranches(C).map((b) => [b.x, b.y, 3]), ...(C.rz ? [[C.rz.x, C.rz.y, 3]] : []), ...(C.soft?.x != null ? [[C.soft.x, C.soft.y, 3]] : [])]),
    ...(W.landmarks || []).filter((L) => L.x != null).map((L) => [L.x, L.y, 3]), ...(W.map.sites || []).map(([x, y]) => [x, y, 2])],
  areaName: (W) => { const used = new Set(W.nbgNames || []); const n = pick(NBG_NAMES.filter((x) => !used.has(x))) || `Neubaugebiet ${(W.nbgCount || 0) + 1}`; (W.nbgNames ||= []).push(n); return n; },
};
const yearHelpers = { chron, clog, worldLog, pop, value: (C, W) => value(C, W), customerName: (W, id) => customer(W, id)?.name || null };
export const awardHelpers = { clog, worldLog, pop, eur, contractsOf: (W, id) => contractsOf(W, id), roomCount: Object.keys(ROOMS).length, extraCount: Object.keys(EXTRAS).length };
export const goalHelpers = (W) => ({ clog, pop, eur, book, extra: (C) => ({ contracts: contractsOf(W, C.id).length, certs: Object.keys(CERTS).filter((k) => hasCert(C, k)).length }) });

// 2.0.14: Salzhafen bekam einen neuen Grundriss, Funkelfurt lockerere Straßen. Was am Hafen jetzt im Wasser oder auf der Straße
// stünde, zieht auf den nächsten passenden Platz im selben Stadtteil. Alles auf einem Feld zieht gemeinsam um, sonst ändert sich nichts.
export function replan(W) {
  const firms = Object.values(W.companies), at = [...W.customers, ...W.plots, ...firms, ...firms.flatMap((C) => [...(C.branches || []), C.rz, C.soft]), ...(W.landmarks || [])].filter((p) => p && p.x != null);
  const spots = new Map(); for (const p of at) { const k = `${p.x},${p.y}`; if (!spots.has(k)) spots.set(k, []); spots.get(k).push(p); }
  for (const d of PORT_DISTRICTS) {
    const lots = portLots(d), good = new Set(lots.map(String)), here = [...spots].filter(([k]) => { const [x, y] = k.split(',').map(Number); return districtAt(x, y) === d; });
    const used = here.filter(([k]) => good.has(k)).map(([k]) => k.split(',').map(Number));
    for (const [k, list] of here) {
      if (good.has(k)) continue; const [x, y] = k.split(',').map(Number), gap = ([a, b]) => Math.min(9, ...used.map(([u, v]) => Math.max(Math.abs(u - a), Math.abs(v - b))));
      const to = [3, 2, 1].map((g) => lots.filter((p) => gap(p) >= g).sort((p, q) => Math.hypot(p[0] - x, p[1] - y) - Math.hypot(q[0] - x, q[1] - y))[0]).find((p, i) => p && (i || Math.hypot(p[0] - x, p[1] - y) < 7)); if (!to) continue;
      used.push(to); for (const p of list) [p.x, p.y] = to;
    }
  }
  const places = [...at.map((p) => ({ x: p.x, y: p.y, r: p.kind ? footR(p) : 0 })), ...(W.map.sites || []).map(([x, y]) => ({ x, y, r: 0 }))].filter((p) => p.x >= 0 && p.x < MAP_W && p.y >= 0 && p.y < MAP_H);
  const grid = new Set(gridTiles().map(String)), fits = (W.map.w || 0) >= MAP_W && growTown(places, W.map.roads.filter((p) => !grid.has(String(p))));
  if (fits) W.map.roads = fits; const road = new Set(W.map.roads.map(String));
  W.map.trees = (W.map.trees || []).filter(([x, y]) => !road.has(`${Math.round(x)},${Math.round(y)}`));
}

export function advance(W, hours) {
  let dh = Math.min(hours, MAX_CATCHUP_HOURS);
  while (dh > 1e-9) { const h = Math.min(0.1, dh); stepWorld(W, h); dh -= h; }
}

// Bringt die Welt auf die aktuelle Echtzeit
export function tick(W, now = Date.now()) {
  const dh = (now - W.lastReal) / 1000 / SPEEDS[W.speed].secPerHour;
  W.lastReal = now;
  if (dh > 0) advance(W, dh);
}
