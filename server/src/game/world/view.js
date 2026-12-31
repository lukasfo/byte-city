import { siteView } from './availability.js';
import { LAB, labView } from './lab.js';
import { compute, computeView } from './compute.js';
// Ansichten: was ein Spieler, die Rangliste und der Infoscreen zu sehen bekommen.
// Teil der Spiellogik, zusammengeführt in world.js.
import * as AW from '../awards.js';
import * as GL from '../goals.js';
import * as YR from '../year.js';
import { PLANS, CAMPAIGNS,
  AREAS, SPEEDS, ROLES, SERVICES, MANAGED, CERTS, CORPS, LEVELS, BUILDINGS, BRANCH, POST, DISTRICTS, TRAITS, TEAM_EVENTS, TEAM_EVENT_COOL, ROOMS, SALES_OFFICE,
  FIRM_COLORS, MONTHS, STADIUM, VENUES, KRITIS, FIRM_CERTS, AIRPORT, SOFT, PRODUCTS, TEMPO, PROD, HACKS, HACK, PACKAGES, RZ, EXTRAS, EXTRA, CITYHALL, LANDMARKS, LANDMARK, OPEN, SURVEIL, NICHES,
  CAREFUL, REVIEW, PACE_TRAIN, bondCost, TEMP, MSP, AZUBI,
} from '../data.js';
import { PERSONAS } from '../texts.js';
import { districtRects } from '../city.js';
import { RUBRICS, PAPER } from './paper.js';
import { finHistory } from '../finance.js';
import {
  GameError, clamp, CARE_COOL, PROTECT_HOURS, knownSkill, shownLevel, polAreas, onTicketHold, baseFor, offGrid, autoBidMax,
  autoBidCap, poachMot, customer, hasCert, kritisOf, payroll, stageOf, dailyCost, softAuto, ownBranches, branchRent, postRent, maxStaff, seatFree, contractsOf, value, monthOf, seasonsAt,
  currentEvent, fairSal, rzRent, lockReason, certUnlock, certMissed, marketFee, softLvl, prodIncome, subsOf, rzReady, hqRent, extrasRent, hasIso, fcOn, fcWhy, nicheOf, salesOffice, salesSeats, salesRent
} from './core.js';
import { corpClient } from './staff.js';
import { specNext } from './spec.js';
import { tempOffers, tempMax } from './temp.js';
import { azubiOffers, azubiMax } from './azubi.js';
import { SPEC, SPECS, FIBER } from '../data.js';
import { levelPath } from '../path.js';
import {
  msFee, msBy, msInterest, msFits, interestText, msBlock, msHas, customerQuote, moodOf, priceFeel, motText, TIP_SAT, archRival, materialCost, fameFor, pkgKey, CARE, careText,
  fairText
} from './market.js';
import { REACTIONS, creditRoom, pushOf, bridgeLeft, bridgeUntil } from './boss.js';
import { avgNet, ticketBill, patience, ticketOrder, supportBalance, deskAdvice, autoHirePick } from './company.js';
import { awardHelpers, goalHelpers } from './sim.js';
import { softView, subOf, verText, starsOf, hostTotal } from './software.js';
import { hackBlock, hackGuard, guardText, hackPower, hackFine } from './hack.js';
import { salesTrips, salesLoad } from './sales.js';
import { bidLoad } from './capacity.js';
import { softwareOf } from './pflege.js';
import { fullView } from './komplett.js';
import { fiberView, fiberIncome, fiberCount, fiberJob, fiberTeam, driveHours } from './fiber.js';
import { onsiteTrips, onsiteOf, onsiteJob } from './onsite.js';

// ---------- Ansicht für einen Spieler ----------

// Text zur Eigenschaft, mit dem, was sich durch Trainings oder Vereinbarungen geändert hat (Team und Rückkehrer)
function traitText(e) {
  const T = TRAITS[e.trait];
  if (e.trait === 'plaudertasche') return `${e.bond ? 'erzählt gern von der Arbeit, dank Bindungsvereinbarung aber nicht mehr leichter abzuwerben' : e.calm ? 'erzählt gern von der Arbeit, ist aber ruhiger geworden und nicht mehr leichter abzuwerben' : T.text}${e.role === 'sales' ? '. Als Vertriebler gut vernetzt: kommt schneller zum nächsten Kunden' : ''}`;
  if (e.trait === 'gemuetlich' && e.paced) return 'braucht etwas länger, seit dem Zeitmanagement-Training aber spürbar flotter';
  if (e.trait === 'frickler' && e.review) return 'programmiert schnell, seit dem Code-Review-Training mit deutlich weniger Baustellen';
  if (e.trait === 'katastrophe' && e.care) return `${T.text}, ${e.care >= 2 ? 'nach zwei Sorgfaltstrainings nur noch selten' : 'seit dem Sorgfaltstraining deutlich seltener'}`;
  return T.text;
}

export function ranking(W, names = {}) {
  return Object.values(W.companies)
    .map((C) => ({ id: C.id, name: C.name, color: C.color, bot: C.bot, owner: C.bot ? 'Computer' : names[C.userId] || '', lvl: C.lvl, stage: stageOf(C), rep: Math.round(C.rep), value: value(C, W), contracts: contractsOf(W, C.id).length, staff: C.staff.length, userId: C.userId, logo: C.logo || null, slogan: C.slogan || '', spec: C.spec || null, cups: C.cups || 0, ...(C.test ? { test: true } : {}), ...AW.firmAwards(W, C) }))
    .sort((a, b) => b.value - a.value);
}

export function view(W, companyId, names = {}) {
  const C = W.companies[companyId];
  const firms = ranking(W, names);
  const out = {
    t: W.t, speed: W.speed, generation: W.generation,
    calendar: { month: MONTHS[monthOf(W.t)], seasons: seasonsAt(W.t).map((x) => ({ id: x.id, name: x.name, icon: x.icon, text: x.text })) },
    event: W.event ? { ...currentEvent(W), until: W.event.until, districtName: currentEvent(W)?.district ? DISTRICTS[currentEvent(W).district].name : null } : null,
    map: {
      ...W.map,
      districts: Object.entries(districtRects()).map(([id, r]) => ({ id, name: DISTRICTS[id].name, lvl: DISTRICTS[id].lvl, style: DISTRICTS[id].style, ...r, unlocked: !C || C.lvl >= DISTRICTS[id].lvl })),
    },
    villages: fiberView(W, C),
    customers: W.customers.map((cu) => {
      const ct = W.contracts[cu.id];
      const mine = C && ct?.co === C.id;
      const poachable = !!(ct && C && !mine && ct.sat < 50 && W.t - (W.companies[ct.co]?.created ?? 0) >= PROTECT_HOURS);
      return {
        id: cu.id, name: cu.name, d: cu.d, x: cu.x, y: cu.y, kind: cu.kind, services: cu.services, size: cu.size, seats: cu.seats ?? null, ...(cu.v ? { v: cu.v, closed: offGrid(W, cu), drive: C ? driveHours(C, cu) : null } : {}),
        corp: cu.corp != null ? { icon: CORPS[cu.corp].icon, hint: CORPS[cu.corp].hint, extra: CORPS[cu.corp].extra || null, place: CORPS[cu.corp].place || null, fcert: CORPS[cu.corp].fcert || null, cert: CORPS[cu.corp].cert } : null, look: cu.look || null,
        stadium: cu.kind === 'stadium' ? { icon: STADIUM.icon, hint: STADIUM.hint, label: 'Stadion' } : VENUES[cu.kind] ? { icon: VENUES[cu.kind].icon, hint: VENUES[cu.kind].hint, label: VENUES[cu.kind].label } : null,
        kritis: kritisOf(cu) ? { name: KRITIS.sectors[kritisOf(cu)].name, icon: KRITIS.sectors[kritisOf(cu)].icon } : null,
        niche: nicheOf(cu) ? { k: nicheOf(cu), must: NICHES[nicheOf(cu)].must && cu.corp == null } : null,
        airport: cu.kind === 'airport' ? { icon: AIRPORT.icon, hint: AIRPORT.hint } : null,
        cityhall: cu.kind === 'cityhall' ? { icon: CITYHALL.icon, hint: CITYHALL.hint } : null,
        holder: ct ? ct.co : null, lastWinner: W.lastWinner[cu.id] || null, app: subOf(W, cu, C),
        // Nur Eindrücke: eigene Kunden mit Stimmung und Preisgefühl, fremde nur, wenn sie sichtbar unzufrieden sind
        fee: ct && mine ? ct.fee : null, mood: ct && mine ? moodOf(ct.sat) : null,
        priceFeel: ct && mine ? priceFeel(ct.fee / marketFee(cu)) : null, pricePct: ct && mine ? Math.round((ct.fee / marketFee(cu)) * 20) * 5 : null,
        // Grober Hinweis, ob der Kunde wegen des Preises bald Vergleichsangebote einholt (keine Zahl)
        shop: ct && mine ? (ct.fee / marketFee(cu) >= 1.3 ? 'soon' : ct.fee / marketFee(cu) >= 1.15 ? 'maybe' : null) : null,
        market: ct && mine ? marketFee(cu) : null,
        poachable, poachCost: poachable ? ct.fee * 3 : null, contractSince: ct && mine ? ct.since : null,
        persona: PERSONAS[cu.persona] ? { name: PERSONAS[cu.persona].name, hint: PERSONAS[cu.persona].hint } : null,
        quote: ct && mine ? customerQuote(W, cu, ct) : null,
        care: ct && mine ? { text: careText(W, ct), ready: ct.careAt == null || ct.careAt + CARE_COOL <= W.t, hint: ct.hint && !W.managed?.[cu.id]?.[ct.hint] ? ct.hint : null } : null,
        // Managed Services: was der Kunde gebucht hat (eigene mit Preis und Stimmung), dazu für eigene oder abwerbbare Kunden ein Eindruck vom Bedarf
        ms: Object.entries(W.managed?.[cu.id] || {}).map(([s, x]) => ({ s, co: x.co, mine: !!C && x.co === C.id, fee: C && x.co === C.id ? x.fee : null, mood: C && x.co === C.id ? moodOf(x.sat) : null })),
        sw: softwareOf(W, cu), full: fullView(W, C, cu),
        msOffer: C && ct && (mine || poachable) ? Object.keys(MANAGED).filter((s) => MANAGED[s].lvl <= C.lvl && msFits(C, cu, s) && W.managed?.[cu.id]?.[s]?.co !== C.id).map((s) => {
          const pend = (W.msOffers || []).find((O) => O.c === cu.id && O.s === s && O.co === C.id);
          return { s, interest: interestText(msInterest(W, cu, s)), fee: msFee(cu, s), pending: pend ? pend.pct : null, block: pend ? '' : msBlock(C, W, cu, s) };
        }) : null,
      };
    }),
    firms: firms.map((f) => {
      const F = W.companies[f.id];
      return {
        ...f, x: F.x, y: F.y, d: F.d, mine: f.id === companyId, rooms: Object.keys(F.rooms), rival: archRival(W, F)?.id ?? null,
        chron: (F.chron || []).slice(-12),
        construction: F.build ? { stage: F.build.stage, progress: clamp((W.t - F.build.start) / (F.build.end - F.build.start), 0, 1) } : null,
        branches: ownBranches(F).map((b) => ({ x: b.x, y: b.y, d: b.d, building: !!b.until })),
        posts: (F.posts || []).filter((p) => !p.shared).map((p) => ({ x: p.x, y: p.y, v: p.v, building: !!p.until })),
        hack: C && F !== C ? { block: hackBlock(C, W, F), guard: hackPower(C, W) ? guardText(hackGuard(F, W)) : null } : null,
        rz: F.rz ? { x: F.rz.x, y: F.rz.y, d: F.rz.d, building: !!F.rz.until, aiLevel: compute(F).level } : null, extras: Object.keys(F.extras || {}),
        soft: softMap(F), prod: pubProd(W, F, F.prod, 1), prod2: pubProd(W, F, F.prod2, 2),
      };
    }),
    tenders: W.tenders.filter((T) => !T.direct || T.direct === companyId).map((T) => ({
      direct: !!T.direct, corp: !!T.corp, pub: !!T.pub, lm: T.lm || SERVICES[T.s].lm ? T.s : null, kritis: kritisOf(customer(W, T.c)) ? KRITIS.sectors[kritisOf(customer(W, T.c))].name : null, niche: nicheOf(customer(W, T.c)), big: T.big ? { title: T.big.title, icon: T.big.icon, n: T.big.n, mini: !!T.big.mini, svcs: T.big.svcs || [T.s], names: T.big.cs.map((id) => customer(W, id)?.name).filter(Boolean) } : null, fair: T.direct && (T.opening || T.starter) ? fairText(TIP_SAT) : T.direct && W.contracts[T.c] ? fairText(W.contracts[T.c].sat) : T.direct && (T.tip || T.follow) ? fairText(TIP_SAT) : null, follow: !!(T.direct && T.follow), opening: !!(T.direct && T.opening), starter: !!(T.direct && T.starter), quick: !!(T.direct && T.quick), tip: T.direct && T.tip ? customer(W, T.tip)?.name || null : null,
      id: T.id, c: T.c, s: T.s, bud: T.bud, end: T.end, groups: T.groups || null, market: T.market || null, incumbent: T.incumbent || null,
      // Verdeckte Angebote: nur ein grober Eindruck, wie umkämpft es ist
      buzz: (() => { const n = Object.keys(T.bids).filter((id) => Number(id) !== companyId).length; return n === 0 ? 'Noch keine Konkurrenz in Sicht' : n <= 2 ? 'Es gibt Interessenten' : 'Heiß umkämpft'; })(),
      myBid: C ? T.bids[C.id]?.pct ?? null : null, myPkg: C && T.bids[C.id] ? pkgKey(T, T.bids[C.id].pkg) : null, pkgs: pkgKey(T, 'basis') !== 'premium', lock: C ? lockReason(C, W, T) : 'Keine Firma', load: C && !lockReason(C, W, T) ? bidLoad(C, W, T) : null, mat: C ? materialCost(C, T, W) : 0, fame: C ? fameFor(C, T) : 1,
    })),
    // Flurfunk: wechselwillige Leute bei der Konkurrenz (nur vage Infos)
    rumors: C ? Object.values(W.companies).filter((F) => F !== C && W.t - F.created >= PROTECT_HOURS).flatMap((F) => F.staff
      .filter((e) => !e.founder && e.mot < poachMot(e, F) && !(e.hiredAt != null && W.t - e.hiredAt < 48))
      .map((e) => ({ id: e.id, name: e.name, role: e.role, firm: F.id, firmName: F.name, color: F.color,
        hint: e.skill >= 6 ? 'gilt als richtig gut' : e.skill >= 4 ? 'soll solide arbeiten' : 'eher noch Junior',
        mood: e.mot < 25 ? 'will dringend weg' : 'soll sich nach etwas Neuem umschauen',
        salHint: Math.round(fairSal(e) / 50) * 50 }))).slice(0, 8) : [],
    // Bewerber: nur, was im Lebenslauf steht. Wahre Stufe und Eigenschaft bleiben verdeckt.
    apps: W.apps.map((a) => {
      const c = a.claimed ?? a.skill, back = !!C && a.boom?.co === C.id, T = back && a.boom.trait && a.trait ? TRAITS[a.trait] : null;
      return { id: a.id, name: a.name, role: a.role, sal: a.sal, until: a.until, note: a.note,
        cvMin: back && a.boom.skill ? a.skill : Math.max(1, c - 1), cvMax: back && a.boom.skill ? a.skill : Math.min(10, c + 1),
        ...(back ? { back: { skill: a.boom.skill, trait: T ? { name: T.name, text: traitText(a), good: T.good } : null } } : {}) };
    }),
    // Aktuelle Ankündigung für den KI-Assistenten, 3 Tage lang (echte Zeit). Das Fenster im Spiel nutzt openAnnounces
    announce: W.announce && Date.now() - W.announce.at < 3 * 86400000 ? { id: W.announce.id, text: W.announce.text } : null,
    papers: W.papers || [],
    worldLog: W.log.slice(0, 30).map((l) => ({ id: l.id ?? null, t: l.t, text: l.text,
      r: l.r ? Object.entries(l.r).filter(([, ids]) => ids.length).map(([e, ids]) => ({ e, n: ids.length, me: !!C && ids.includes(C.id), who: ids.map((i) => W.companies[i]?.name).filter(Boolean) })) : [] })),
    // Wahrzeichen der Stadt: stehen für immer auf der Karte, in der Farbe der Firma, die sie gebaut hat
    landmarks: (W.landmarks || []).filter((L) => L.x != null).map((L) => ({ k: L.k, x: L.x, y: L.y, co: L.co, name: LANDMARKS[L.k]?.name || '', icon: LANDMARKS[L.k]?.icon || '', color: W.companies[L.co]?.color || '#9aa3ab', firm: W.companies[L.co]?.name || '' })),
    awards: AW.viewFor(W, C, awardHelpers),
    goals: GL.viewFor(W, C, goalHelpers(W)),
    year: YR.viewFor(W, C),
    me: null,
    // Für die Karte: kurze Ereignisse der letzten 90 Sekunden und laufende Fahrten zu Projekten
    events: (W.events || []).filter((e) => Date.now() - e.real < 90000 && (e.co == null || e.co === companyId))
      .map(({ co, real, ...e }) => ({ ...e, mine: e.firm === companyId })),
    activity: {
      trips: Object.values(W.companies).flatMap((F) => F.projects.filter((P) => F.staff.some((e) => e.pid === P.id)).map((P) => {
        const cu = customer(W, P.c);
        return { firmId: F.id, color: F.color, from: baseFor(F, cu), to: [cu.x, cu.y], kind: 'project', mine: F.id === companyId };
      })).concat(salesTrips(W, companyId), onsiteTrips(W, companyId)),
    },
  };
  if (C) {
    const mc = contractsOf(W, C.id);
    out.me = {
      id: C.id, name: C.name, color: C.color, d: C.d, x: C.x, y: C.y, cash: C.cash, rep: C.rep, lvl: C.lvl, done: C.done, earned: C.earned,
      rooms: C.rooms, fiberTeam: fiberTeam(W, C), spec: C.spec || null, specNext: specNext(C), teamEventNext: (C.teamEventAt ?? -1e9) + TEAM_EVENT_COOL, pol: (polAreas(C), { ...C.pol, autoSoft: softAuto(C) }), created: C.created, protectedUntil: C.created + PROTECT_HOURS,
      dailyCost: dailyCost(C), avgNet: avgNet(C, W), weekRep: C.weekRep || null, rz: C.rz ? { d: C.rz.d, start: C.rz.start, until: C.rz.until || 0, ready: rzReady(C), rent: rzRent(C), site: rzReady(C) ? siteView(C, W) : null, ai: computeView(C), lab: C.rz.aiLevel ? labView(C, W) : null } : null, extras: C.extras || {}, hqRent: hqRent(C),
      need: LEVELS[C.lvl + 1]?.iso ? { iso: hasIso(C), corp: corpClient(W, C) } : null, contracts: mc.length, stage: stageOf(C), build: C.build, branches: C.branches || [], posts: C.posts || [], maxStaff: maxStaff(C), temp: C.lvl >= TEMP.lvl ? { offers: tempOffers(C, W), max: tempMax(C), have: C.staff.filter((e) => e.temp).length, next: C.tempAt } : null,
      azubi: fcOn(C, 'ausb') ? { offers: azubiOffers(C, W), max: azubiMax(C), have: C.staff.filter((e) => e.azubi).length, next: C.azubiAt } : null, officeFull: !seatFree(C, 'tech'), salesSeatFree: seatFree(C, 'sales'), devSeatFree: seatFree(C, 'dev'), salesOffice: { lvl: salesOffice(C), seats: salesSeats(C), rent: salesRent(C), used: C.staff.filter((e) => e.role === 'sales').length }, contractIncome: mc.reduce((a, [, ct]) => a + ct.fee, 0) + msBy(W, C.id).reduce((a, [, s, x]) => a + (s === 'rzhost' && C.rz?.outage ? 0 : x.fee), 0), services: msBy(W, C.id).length,
      tickets: (W.tickets || []).filter((t) => t.co === C.id).sort(ticketOrder).map((t) => {
        const cu = customer(W, t.c), e = t.who && C.staff.find((x) => x.id === t.who), left = t.due - W.t;
        return { id: t.id, c: t.c, name: cu.name, d: cu.d, txt: t.txt, age: W.t - t.at, who: e ? e.name : null, wid: e ? e.id : null, sla: t.sla, flat: msHas(W, t.c, 'helpdesk'), bill: ticketBill(W, t), prog: t.work ? clamp(1 - t.left / t.work, 0, 1) : null,
          mood: t.late >= 2 ? 'angry' : t.late ? 'late' : left < patience(W, cu) * 0.35 ? 'soon' : 'calm' };
      }),
      // Vor-Ort-Einsätze bei Konzernen: wie viele Techniker gebraucht werden und wie viele schon da sind
      onsite: onsiteOf(W, C).sort((a, b) => a.due - b.due).map((J) => ({ id: J.id, c: J.c, name: customer(W, J.c)?.name || '', txt: J.txt, need: J.need, have: J.who.length,
        prog: clamp(1 - J.left / J.work, 0, 1), late: J.late, left: J.due - W.t })),
      ticketHelp: C.pol.ticketHelp !== false, ticketStats: C.tk || { done: 0, late: 0 },
      desk: deskAdvice(W, C),
      support: (() => {
        const { load, cap, queue, workers } = supportBalance(W, C), n = mc.length + msBy(W, C.id).length, r = load / cap;
        const late = (W.tickets || []).filter((t) => t.co === C.id && t.late).length;
        if (n > 0 && late) return late === 1 ? 'Ein Ticket bleibt liegen, der Kunde wird ungeduldig.' : 'Mehrere Tickets bleiben liegen. Mehr Leute für den Servicedesk?';
        if (n === 0) return 'Noch keine Wartungskunden.';
        if (r <= 0.6) return 'Dein Team kommt locker hinterher.';
        if (r <= 1) return 'Dein Team ist gut ausgelastet.';
        // Mehr Arbeit als Leute, aber noch wartet kein Ticket: ehrlich sagen, was gerade los ist
        if (queue) return r <= 1.4 ? 'Dein Team kommt kaum hinterher, die Kunden merken das.' : 'Dein Team ist hoffnungslos überlastet.';
        return workers ? 'Dein Team hat gut zu tun, kommt aber noch hinterher.' : 'Gerade hat niemand Zeit für Tickets. Ein neues Ticket wartet, bis jemand frei wird.';
      })(),
      value: value(C, W), negSince: C.negSince, loan: Math.round(C.loan || 0), bridge: bridgeLeft(C), bridgeUntil: bridgeUntil(C, W), creditRoom: creditRoom(C, W),
      staff: C.staff.map((e) => {
        const k = knownSkill(e), T = e.trait && e.traitKnown ? TRAITS[e.trait] : null;
        return {
          id: e.id, name: e.name, role: e.role, sal: e.sal, motText: motText(e.mot), motLow: e.mot < 40, pid: e.pid, auto: e.pid > 0 && !!e.auto, founder: !!e.founder,
          skill: k.exact ? e.skill : null, skillKnown: k.exact, skillText: k.text, level: shownLevel(e),
          trait: T ? { name: T.name, text: traitText(e), good: T.good } : null,
          care: e.trait === 'katastrophe' && e.traitKnown ? { n: e.care || 0, cost: CAREFUL.cost[e.care || 0] ?? null } : null,
          review: e.trait === 'frickler' && e.traitKnown && !e.review ? { cost: REVIEW.cost } : null,
          pace: e.trait === 'gemuetlich' && e.traitKnown && !e.paced ? { cost: PACE_TRAIN.cost } : null,
          bond: e.trait === 'plaudertasche' && e.traitKnown && !e.bond ? { cost: bondCost(e) } : null,
          // abgeschlossene Trainings gegen Eigenschaften, als Plaketten neben den Zertifikaten
          drills: [e.care ? (e.care >= 2 ? 'care2' : 'care') : '', e.review ? 'review' : '', e.paced ? 'pace' : '', e.bond ? 'bond' : ''].filter(Boolean),
          probation: e.hiredAt != null && W.t - e.hiredAt < 48 ? e.hiredAt + 48 : null,
          sick: e.sickUntil > W.t, sickUntil: e.sickUntil, training: e.trainUntil > W.t, trainUntil: e.trainUntil, certs: e.certs || [], trainCert: e.trainCert || null, trainCare: !!e.trainCare, trainReview: !!e.trainReview, trainTempo: !!e.trainTempo, temp: e.temp ? { until: e.temp.until } : null, azubi: e.azubi ? { until: e.azubi.until } : null, away: e.busyUntil > W.t,
          plan: e.plan ? { cert: e.plan.cert || null, kind: e.plan.kind || null, cost: e.plan.cost } : null,
          softHold: e.softHold > W.t ? e.softHold : null, ticketHold: onTicketHold(e, C, W),
          tour: e.tour && e.busyUntil > W.t ? { c: e.tour.c, name: customer(W, e.tour.c)?.name || '' } : null,
          fiber: fiberJob(W, e),
          onsite: (() => { const J = onsiteJob(W, e); return J ? { c: J.c, name: customer(W, J.c)?.name || '' } : null; })(),
          trainCost: (C.rooms.schulung ? 150 : 250) * shownLevel(e),
        };
      }),
      projects: C.projects.map(({ subBad, ...P }) => P), log: C.log.slice(0, 80), certs: Object.keys(CERTS).filter((k) => hasCert(C, k)), refs: C.refs || {},
      certMiss: { past: certMissed(C, W), open: W.tenders.reduce((o, T) => { const k = certUnlock(C, W, T); if (k) o[k] = (o[k] || 0) + 1; return o; }, {}) },
      decisions: (C.decisions || []).map(({ id, kind, text, options, until, def }) => ({ id, kind, text, options, until, def })),
      autoBidCap: autoBidCap(C), autoBidMax: autoBidMax(C.lvl),
      salesLoad: salesLoad(W, C),
      autoHire: C.pol.autoHire ? (({ why, need }) => ({ pay: payroll(C), why, need }))(autoHirePick(C, W)) : null,
      soft: softView(W, C),
      hack: { intro: !!C.hackIntro, fine: hackFine(C), ready: (C.hackAt ?? -1e9) + HACK.cool },
      fcerts: Object.fromEntries(Object.entries(FIRM_CERTS).map(([k, A]) => [k, { has: !!C[A.has], active: fcOn(C, k), why: fcWhy(C, k), hold: !!C.fcHold?.[k], due: C[A.has] ? C.fcDue?.[k] ?? null : null, audit: C[A.run] ? { end: C[A.run].end, redo: !!C[A.run].redo, surv: !!C[A.run].surv, re: !!C[A.run].re } : null }])),
    };
    if (W.t - C.seen.t >= 0.5) {
      const since = C.log.filter((l) => l.t > C.seen.t), n = (re) => since.filter((l) => re.test(l.text)).length;
      out.report = { hours: W.t - C.seen.t, cash: C.cash - C.seen.cash, rep: C.rep - C.seen.rep,
        sum: { won: n(/^Gewonnen/), lost: n(/^Verloren/), done: n(/^Fertig:/), newC: n(/schließt einen Wartungsvertrag ab|^Neuer Wartungskunde/), lostC: n(/Wartungsvertrag gekündigt/), badges: n(/^Neues Abzeichen/) } };
    }
  }
  return out;
}

// Ansicht für den Infoscreen: nur, was ohnehin jeder Spieler über alle Firmen sehen kann
// Finanzübersicht der eigenen Firma (nur Geldwerte, die der Spieler ohnehin kennt)
export function financeView(W, companyId) {
  const C = W.companies[companyId];
  if (!C) throw new GameError('Keine Firma');
  const mc = contractsOf(W, C.id), ms = msBy(W, C.id), br = C.branches?.length || 0;
  return {
    t: W.t, cash: Math.round(C.cash), value: value(C, W), loan: Math.round(C.loan || 0), avgNet: avgNet(C, W), created: C.created,
    fix: {
      ki: compute(C).revenue, kibetrieb: compute(C).cost,
      wart: mc.reduce((a, [, ct]) => a + ct.fee, 0), wartN: mc.length,
      ms: ms.reduce((a, [, s, x]) => a + (s === 'rzhost' && C.rz?.outage ? 0 : x.fee), 0), msN: ms.length,
      netz: fiberIncome(W, C), netzN: fiberCount(W, C),
      geh: payroll(C), gehN: C.staff.length,
      miete: hqRent(C), extras: extrasRent(C), vtb: salesRent(C), rz: rzRent(C), filiale: branchRent(C), filialeN: br, posten: postRent(C), postenN: C.posts?.length || 0,
      soft: prodIncome(W, C), softN: subsOf(W, C.id).length, softRent: SOFT[softLvl(C)]?.rent || 0, softName: SOFT[softLvl(C)]?.name || null,
      host: Math.round(hostTotal(W, C)),
    },
    ...finHistory(C),
  };
}

export function tvView(W, names = {}) {
  const v = view(W, null, names);
  return {
    t: v.t, speed: v.speed, generation: v.generation, calendar: v.calendar, event: v.event && { id: v.event.id, name: v.event.name, text: v.event.text, good: v.event.good, icon: v.event.icon, until: v.event.until, district: v.event.district, districtName: v.event.districtName }, map: v.map,
    customers: v.customers.map((c) => ({ id: c.id, name: c.name, d: c.d, x: c.x, y: c.y, kind: c.kind, look: c.look, seats: c.seats, holder: c.holder, ...(c.closed ? { closed: true } : {}), corp: c.corp ? { icon: c.corp.icon } : null, ms: c.ms.length, app: c.app ? { color: c.app.color } : null })),
    firms: v.firms.filter((f) => !f.test).map((f) => ({ id: f.id, name: f.name, color: f.color, bot: f.bot, owner: f.owner, lvl: f.lvl, stage: f.stage, rep: f.rep, value: f.value, contracts: f.contracts, staff: f.staff,
      logo: f.logo, slogan: f.slogan, titles: f.titles, x: f.x, y: f.y, d: f.d, rooms: f.rooms, construction: f.construction, branches: f.branches, posts: f.posts, soft: f.soft, rz: f.rz, extras: f.extras })),
    landmarks: v.landmarks, villages: v.villages.map(({ id, state, start, end, co }) => ({ id, state, start, end, co })),
    tenders: v.tenders.filter((T) => !T.direct).length,
    titles: v.awards.titles.map((t) => ({ id: t.id, icon: t.icon, name: t.name })),
    week: v.awards.week, weekEnd: v.awards.weekEnd,
    levels: LEVELS.map((l) => l?.name || null), stages: BUILDINGS.map((b) => b?.name || null),
    worldLog: v.worldLog.slice(0, 15).map(({ t, text }) => ({ t, text })),
    events: v.events.map(({ mine, ...e }) => e),
    // Fahrten zu laufenden Projekten, mit den Namen der Leute im Wagen (für die Verfolgerszene)
    activity: {
      trips: Object.values(W.companies).flatMap((F) => F.projects.map((P) => {
        // Gründer heißt im Spiel „Du (Gründer)“; hier steht für alle der Anzeigename des Spielers
        const who = F.staff.filter((e) => e.pid === P.id).map((e) => (e.founder && !F.bot ? `${(F.userId != null && names[F.userId]) || 'Die Chefetage'} (Chef)` : e.name)), cu = customer(W, P.c);
        return who.length && cu ? { firmId: F.id, color: F.color, from: baseFor(F, cu), to: [cu.x, cu.y], kind: 'project', who, cust: cu.name, job: P.big?.title || SERVICES[P.s]?.name || '' } : null;
      }).filter(Boolean)).concat(Object.values(W.companies).flatMap((F) => F.staff.filter((e) => e.tour && e.busyUntil > W.t).map((e) => {
        const cu = customer(W, e.tour.c);
        return cu ? { firmId: F.id, color: F.color, from: baseFor(F, cu), to: [cu.x, cu.y], kind: 'sales', who: [e.name], cust: cu.name, job: 'Vertriebsbesuch' } : null;
      }).filter(Boolean)), (W.onsite || []).map((J) => {
        const F = W.companies[J.co], cu = customer(W, J.c), who = F ? J.who.map((id) => F.staff.find((e) => e.id === id)?.name).filter(Boolean) : [];
        return F && cu && who.length ? { firmId: F.id, color: F.color, from: baseFor(F, cu), to: [cu.x, cu.y], kind: 'project', who, cust: cu.name, job: `Vor-Ort-Einsatz: ${J.txt}` } : null;
      }).filter(Boolean)),
    },
  };
}

export const CARE_KINDS = Object.fromEntries(Object.entries(CARE).map(([k, v]) => [k, { name: v.name, trip: v.trip }]));
// Öffentliche Kurzinfo zu einem veröffentlichten Produkt (s = 1 oder 2)
const pubProd = (W, F, P, s) => (P?.launched ? { name: P.name, icon: PRODUCTS[P.k].icon, ver: verText(P), users: subsOf(W, F.id, s).length, stars: starsOf(P), feats: (P.feats || []).length, revs: (P.revs || []).slice(0, 2) } : null);
// Softwaresparte auf der Karte: Bude am Firmensitz (Stufe 1) oder Entwicklerhaus auf eigenem Grundstück
function softMap(F) {
  const lvl = softLvl(F), b = F.soft?.build;
  if (!lvl && !b) return null;
  return { lvl, building: b ? b.lvl : 0, x: F.soft.x ?? null, y: F.soft.y ?? null };
}
export const catalog = { LAB, PACKAGES: Object.fromEntries(Object.entries(PACKAGES).map(([k, { name, icon, price, work, mat, ms, text }]) => [k, { name, icon, price, work, mat, ms, text }])), HACKS, HACK, SOFT, PRODUCTS, TEMPO, PROD, TEAM_EVENTS, AREAS, FIRM_CERTS, TEMP: { lvl: TEMP.lvl, two: TEMP.two, days: TEMP.days, fee: TEMP.fee }, MSP: { staff: MSP.staff }, PLANS, CAMPAIGNS, AZUBI: { days: AZUBI.days, three: AZUBI.three }, SURVEIL: { every: SURVEIL.every, redo: SURVEIL.redo, share: SURVEIL.share }, NICHES: Object.fromEntries(Object.entries(NICHES).map(([k, N]) => [k, { name: N.name, icon: N.icon, cert: N.cert, must: N.must }])), KRITIS: { cert: 'iso27001', sectors: Object.fromEntries(Object.entries(KRITIS.sectors).map(([k, v]) => [k, { name: v.name, icon: v.icon }])) }, CARE: CARE_KINDS, REACTIONS, CERTS, LOGO_SYMBOLS: AW.LOGO_SYMBOLS, LOGO_SHAPES: AW.LOGO_SHAPES, SLOGAN_MAX: AW.SLOGAN_MAX, SPEEDS, ROLES, SERVICES, MANAGED, LEVELS, BUILDINGS, BRANCH, POST, DISTRICTS, ROOMS, SALES_OFFICE, FIRM_COLORS,
  PAPER: { name: PAPER.name, rubrics: RUBRICS },
  // Spezialisierungen ohne Zahlen: nur Name, Symbol und Texte
  FIBER: { lvl: FIBER.lvl, nets: FIBER.nets, more: FIBER.more, guard: FIBER.guard, rent: { lvl: FIBER.rent.lvl, cost: FIBER.rent.cost, cut: FIBER.rent.cut, max: FIBER.rent.max }, speeds: FIBER.speeds.map((x) => x.name),
    prices: Object.fromEntries(Object.entries(FIBER.prices).map(([k, x]) => [k, { name: x.name, fee: x.fee }])) },
  SPEC: { lvl: SPEC.lvl, switchPrice: SPEC.switchPrice, switchCool: SPEC.switchCool },
  SPECS: Object.fromEntries(Object.entries(SPECS).map(([k, { name, icon, text, plus }]) => [k, { name, icon, text, plus }])),
  RZ, EXTRAS, EXTRA, OPEN, PATH: levelPath(), LANDMARK, LANDMARKS, CITYHALL: { name: CITYHALL.name, icon: CITYHALL.icon, lvl: CITYHALL.lvl, cert: CITYHALL.cert, hint: CITYHALL.hint } };

// ---------- Hintergrund für die Verwaltung (/admin) ----------
// Zeigt, was sonst verdeckt bleibt: Neulingshilfen, Eröffnungs-Anfragen, Bot-Schub, Angebote und das Hintergrund-Protokoll.
export function adminInsight(W, names = {}) {
  const log = W.adminLog || [], week = W.t - 168;
  const recent = log.filter((l) => l.t >= week && (l.k === 'auftrag' || l.k === 'wartung') && l.f.length);
  const firms = Object.values(W.companies).map((C) => {
    const age = W.t - (C.created || 0);
    return {
      id: C.id, userId: C.userId ?? null, name: C.name, color: C.color, bot: !!C.bot, owner: C.bot ? 'Computer' : names[C.userId] || '', lvl: C.lvl, stage: stageOf(C), logoImg: C.logo?.img || null,
      cash: Math.round(C.cash), loan: Math.round(C.loan || 0), value: value(C, W), rep: Math.round(C.rep), done: C.done, staff: C.staff.length,
      contracts: contractsOf(W, C.id).length, projects: C.projects.length, age: Math.round(age),
      newbie: C.done < 8, protect: age < PROTECT_HOURS, neg: C.negSince != null,
      opening: C.opening ? { left: C.opening.left, inH: Math.max(0, Math.round((C.opening.next - W.t) * 10) / 10) } : null,
      openStat: C.openStat || null, push: C.bot ? Math.round(pushOf(C) * 100) / 100 : null, autoBid: !!C.pol?.autoBid,
      bids7: recent.filter((l) => l.f.includes(C.id)).length, wins7: recent.filter((l) => l.f[0] === C.id).length,
      openBids: W.tenders.filter((T) => T.bids[C.id]).length, directNow: W.tenders.filter((T) => T.direct === C.id).length,
      prod: C.prod ? { name: C.prod.name, k: C.prod.k, ver: verText(C.prod), users: subsOf(W, C.id).length, bugs: Math.round(C.prod.bugs), reps: C.prod.reps?.length || 0, pct: C.prod.pct } : null,
    };
  }).sort((a, b) => b.value - a.value);
  return {
    t: W.t, firms, log,
    market: { open: W.tenders.length, direct: W.tenders.filter((T) => T.direct).length, opening: W.tenders.filter((T) => T.opening && T.direct).length, noBids: W.tenders.filter((T) => !Object.keys(T.bids).length).length,
      customers: W.customers.length, free: W.customers.filter((c) => !W.contracts[c.id]).length },
  };
}
