import { stepLab } from './lab.js';
import { compute, modelBonus, hardware } from './compute.js';
// Takt einer Firma: Geldfluss, Löhne, Stimmung, Tickets im Servicedesk.
// Teil der Spiellogik, zusammengeführt in world.js.
import * as YR from '../year.js';
import { CAREFUL, REVIEW, PACE_TRAIN, AZUBI, careFactor, ROLES, SERVICES, CERTS, BUILDINGS, DISTRICTS, TRAITS, owlPace, ROOMS, KRITIS, FIRM_CERTS, RZ, EXTRA, SALES_OFFICE, isNewbie } from '../data.js';
import { TICKETS, FLAVOR } from '../texts.js';
import { book, noteFin } from '../finance.js';
import {
  rnd, ri, pick, spice, clamp, eur, XP_PER_LEVEL, SAL_UP, nextId, chron, clog, worldLog, news, avail, holdsTicket, startPlan, pop, mentorIn,
  freeStaff, seated, customer, sz, ctLoad, msLoad, fcStaffOk, fcStaffName, AUDIT_FINDINGS, certPower, payroll, stageOf, dailyCost, maxStaff, seatFree, value, seasonFor, currentEvent, adm, softLvl, hasExtra, rzReady, salesOffice
} from './core.js';
import { tkRecent, msHas, msBy, msDisrupt } from './market.js';
import { planStaff, finishProject, checkLevel, hire, incident, leave } from './staff.js';
import { pushOf, stepDecisions, creditRoom, stepBank, projectEvent } from './boss.js';
import { specWork, botSpec } from './spec.js';
import { fcGranted, stepSurveil, finishSurveil } from './audit.js';
import { stepTemp } from './temp.js';
import { stepAzubis } from './azubi.js';
import { driveHours } from './fiber.js';
import { stepPosts } from './posts.js';

// ---------- Simulation ----------

// Für die Kopfzeile: stündlich festhalten, was bisher eingenommen und für Material ausgegeben wurde (3 Tage)
const FLOW_HOURS = 72;
function noteFlow(C, W) {
  const f = (C.flow ||= []);
  if (f.length && W.t - f[f.length - 1][0] < 1) return;
  f.push([W.t, C.earned, C.matSpent || 0]);
  while (f.length > 1 && W.t - f[1][0] >= FLOW_HOURS) f.shift();
}
// Ergebnis pro Tag im Schnitt der letzten Tage: Einnahmen (Projekte, Wartung, Ziele) minus Material minus laufende Kosten
export function avgNet(C, W) {
  const f = C.flow || [], o = f[0], hrs = o ? W.t - o[0] : 0;
  if (hrs < 6) return null; // zu wenig Daten, z. B. kurz nach der Gründung
  return Math.round(((C.earned - o[1]) - ((C.matSpent || 0) - o[2])) / hrs * 24 - dailyCost(C));
}

// Arbeitstempo einer Person (ohne Fach und Zertifikate): Können, Laune und verdeckte Eigenschaft
export function workPace(e, W) {
  const speed = e.trait === 'macher' ? 1.25 : e.trait === 'gemuetlich' ? (e.paced ? PACE_TRAIN.pace : 0.7) : e.trait === 'perfektionist' ? 0.85 : e.trait === 'nachteule' ? owlPace(Math.floor(W.t) % 24)
    : e.trait === 'frickler' ? (e.review ? REVIEW.pace : 1.3) : e.trait === 'aufraeumer' ? 0.85 : 1;
  return (0.6 + e.skill * 0.12) * (0.75 + e.mot / 200) * speed;
}
// Einarbeitung: Arbeitsstunden zählen, bis sich Stufe (nach 24) und verdeckte Eigenschaft zeigen.
// Gilt für jede Arbeit: Projekte, eigene Software, Tickets und Kundenbesuche im Vertrieb.
export function noteWorked(C, W, e, h) {
  if (e.worked != null) {
    const before = e.worked;
    e.worked += h;
    if (before < 24 && e.worked >= 24) clog(C, W, `Nach den ersten Arbeitstagen weißt du jetzt, was ${e.name} kann: ${ROLES[e.role]} Stufe ${e.skill}${e.claimed != null && e.claimed > e.skill + 1 ? ' (der Lebenslauf hat geflunkert)' : e.claimed != null && e.claimed < e.skill - 1 ? ' (besser als gedacht!)' : ''}.`, e.claimed != null && e.claimed > e.skill + 1 ? 'ko' : 'ok');
    const T = e.trait && TRAITS[e.trait];
    if (T && !e.traitKnown && T.reveal != null && e.worked >= T.reveal) { e.traitKnown = true; clog(C, W, `${e.name} ${T.text} (${T.name}).`, T.good ? 'ok' : 'ko'); }
  }
}
// Was eine Arbeitsstunde mit einer Person macht: Laune sinkt, Erfahrung wächst, Können und Eigenschaft zeigen sich
export function staffWork(C, W, e, h, mentor, drain = 1) {
  e.mot = Math.max(15, e.mot - (C.rooms.lounge ? 0.15 : 0.25) * h * ((e.certs || []).length ? 0.85 : 1) * drain * (hasExtra(C, 'kantine') ? EXTRA.kantine : 1));
  YR.noteWork(C, e, h);
  e.xp += h * (e.azubi ? AZUBI.xp : 1) * (1 + modelBonus(C, 'tutor')) * (C.rooms.schulung ? 1.5 : 1) * (e.trait === 'talent' ? 1.6 : 1) * (mentor ? 1.3 : 1);
  noteWorked(C, W, e, h);
  // Leihkräfte lernen bei dir nichts dazu
  if (!e.temp && e.xp >= XP_PER_LEVEL * e.skill && e.skill < 10) { e.xp = 0; e.skill++; e.claimed = (e.claimed ?? e.skill) + 1; if (!e.azubi) e.sal += SAL_UP; clog(C, W, `${e.name} hat dazugelernt und ist eine Stufe besser geworden (${e.azubi ? 'das Gehalt steigt nach der Ausbildung' : `Gehalt +${SAL_UP} € pro Tag`}).${spice(FLAVOR.learned, 0.35, { n: e.name })}`, 'ok'); }
}

// Richtlinie „Automatisch Bewerber einstellen“: wen sie nehmen würde und, wenn niemanden, warum nicht.
// Der Grund steht in den Richtlinien, damit man sieht, ob die Gehaltsgrenze, die Plätze oder die Bewerber fehlen.
export function autoHirePick(C, W) {
  if (seated(C).length >= maxStaff(C)) return { a: null, why: 'full' };
  if (C.cash <= 0) return { a: null, why: 'cash' };
  if (C.bridge) return { a: null, why: 'bridge' };
  const roles = (C.pol.hireRoles?.length ? C.pol.hireRoles : Object.keys(ROLES)).filter((r) => r !== 'dev' || softLvl(C))
    .filter((r) => r !== 'sales' || !C.staff.some((e) => e.role === 'sales') || C.pol.hireRoles?.includes('sales'));
  const fit = W.apps.filter((x) => roles.includes(x.role) && seatFree(C, x.role));
  if (!fit.length) return { a: null, why: W.apps.some((x) => roles.includes(x.role)) ? 'seats' : 'none' };
  const pay = payroll(C);
  const a = fit.filter((x) => pay + x.sal <= C.pol.maxPayroll).sort((x, y) => (y.claimed ?? y.skill) - (x.claimed ?? x.skill) || x.sal - y.sal)[0];
  return a ? { a, why: null } : { a: null, why: 'budget', need: pay + Math.min(...fit.map((x) => x.sal)) };
}

export function stepCompany(C, W, h) {
  botSpec(C);
  noteFlow(C, W);
  noteFin(C, W, value);
  book(C, 'geh', -(payroll(C) / 24) * h);
  const ai = compute(C);
  book(C, 'miete', -((dailyCost(C) - payroll(C) - ai.cost) / 24) * h);
  // Bei Fertigstellung mitten im Schritt nur die Restzeit zum neuen Tarif buchen.
  const build = C.rz?.aiBuild;
  let gpuUpgrade = null;
  const after = build && W.t >= build.until ? Math.min(h, W.t - build.until) : 0;
  if (build && W.t >= build.until) {
    const oldUnits = hardware(C).requests / 1000;
    C.rz.aiLevel = ai.level + 1;
    delete C.rz.aiBuild;
    gpuUpgrade = { before: h - after, units: hardware(C).requests / 1000 - oldUnits };
    chron(C, W, '🗄️', `Eigene KI auf Stufe ${C.rz.aiLevel}`);
    clog(C, W, `Deine KI läuft jetzt auf Stufe ${C.rz.aiLevel}. Die neue Leistung wird ab sofort abgerechnet.`, 'ok');
  }
  if (ai.level || after) {
    const active = compute(C);
    const revenue = (ai.revenue * (h - after) + active.revenue * after) / 24;
    book(C, 'ki', revenue);
    book(C, 'kibetrieb', -(ai.cost * (h - after) + active.cost * after) / 24);
    C.earned += revenue;
  }
  if (C.rz?.lab) stepLab(C, W, h, gpuUpgrade);
  if (C.cash < 0) book(C, 'zins', -(-C.cash * 0.01 / 24) * h); // Überziehungszinsen: 1 % pro Spieltag im Minus
  stepBank(C, W, h);
  for (const P of [...C.projects]) {
    const sv = SERVICES[P.s];
    let rate = 0;
    for (const e of C.staff) {
      if (e.pid !== P.id || e.sickUntil > W.t) continue;
      rate += (sv.roles.includes(e.role) ? 1 : 0.5) * workPace(e, W) * (1 + 0.1 * certPower(e, P.s));
      staffWork(C, W, e, h, mentorIn(C, W, P, e));
      if (e.trait === 'katastrophe' && rnd() < 0.025 * h * careFactor(e)) incident(C, W, e, P);
    }
    // Aufträge im Dorf: Erst muss das Team hinfahren, die Zeit zählt nur, wenn jemand unterwegs ist
    let on = h;
    if (P.way > 0 && rate > 0) { on = Math.max(0, h - P.way); P.way = P.way - h > 0.001 ? P.way - h : 0; }
    P.done += rate * specWork(C, P.s) * (1 + modelBonus(C, 'plan')) * on; // Spezialisierung: im Schwerpunkt etwas schneller
    // Einmal pro größerem Projekt: vielleicht eine Entscheidung (Zusatzwunsch, Hardware, Zusatzproblem, Auslagern)
    if (!C.bot && !P.ev && P.work >= 4 && P.done >= P.work * 0.25 && P.done < P.work * 0.8) { P.ev = true; projectEvent(C, W, P); }
    if (!P.late && W.t > P.due) { P.late = true; C.rep = Math.max(0, C.rep - (isNewbie(C) ? 3 : 6)); /* am Anfang sind die Kunden noch nachsichtiger */ YR.noteFlop(C, W, P.price * 0.3, `Das Projekt bei ${customer(W, P.c).name} wurde nicht rechtzeitig fertig.`); clog(C, W, `Verspätung bei ${customer(W, P.c).name}: Der Termin ist überschritten, dein Ruf leidet. Weise mehr Leute zu.${spice(FLAVOR.late, 0.5, { c: customer(W, P.c).name })}`, 'ko'); }
    if (P.done >= P.work) finishProject(C, W, P);
  }
  if (C.pol.autoAssign && W.t >= (C.planAt || 0)) { C.planAt = W.t + 0.5; planStaff(C, W); }
  if (!C.bot) { stepTemp(C, W); stepAzubis(C, W); } // Leihkräfte zurückgeben, Azubis auslernen lassen
  const wev = currentEvent(W);
  for (const e of [...C.staff]) {
    if (!e.pid) e.mot = Math.min(100, e.mot + (C.rooms.kueche ? 1.2 : 0.6) * h);
    if (wev?.mot) e.mot = clamp(e.mot + wev.mot * h, 0, 100);
    if (e.trainUntil && e.trainUntil <= W.t && e.trainTempo) {
      e.trainUntil = 0; delete e.trainTempo; e.paced = true;
      if (!C.bot) clog(C, W, `${e.name} ist vom Zeitmanagement-Training zurück und packt die Dinge jetzt zügiger an. Ganz so flott wie die anderen wird es nicht, aber spürbar schneller als vorher.`, 'ok');
    }
    if (e.trainUntil && e.trainUntil <= W.t && e.trainReview) {
      e.trainUntil = 0; delete e.trainReview; e.review = true;
      if (!C.bot) clog(C, W, `${e.name} ist vom Code-Review-Training zurück. Jetzt wird vor dem Abschicken noch einmal drübergeschaut: etwas langsamer als vorher, aber mit deutlich weniger Baustellen im Code.`, 'ok');
    }
    if (e.trainUntil && e.trainUntil <= W.t && e.trainCare) {
      e.trainUntil = 0; delete e.trainCare; e.care = Math.min(CAREFUL.factor.length - 1, (e.care || 0) + 1);
      if (!C.bot) clog(C, W, e.care >= CAREFUL.factor.length - 1 ? `${e.name} kommt vom zweiten Sorgfaltstraining zurück und prüft jetzt alles doppelt. Bei Kunden geht nur noch selten etwas schief, ganz ausschließen kannst du es nie.` : `${e.name} hat das Sorgfaltstraining hinter sich und arbeitet beim Kunden spürbar vorsichtiger. Ein zweites Training würde noch mehr bringen.`, 'ok');
    }
    if (e.trainUntil && e.trainUntil <= W.t && e.trainCert) { const k = e.trainCert; e.trainUntil = 0; delete e.trainCert; (e.certs ||= []).includes(k) || e.certs.push(k); e.mot = Math.min(100, e.mot + 15); if (!C.bot) clog(C, W, `${e.name} hat bestanden: ${CERTS[k].name} und ist sichtlich stolz.${CERTS[k].gate ? ` Damit kannst du jetzt ${CERTS[k].gate.map((x) => SERVICES[x].name).join(' und ')} anbieten.` : ''}${CERTS[k].topics.length ? ' Bei diesen Themen geht es jetzt schneller, und Kunden schätzen das.' : ` ${CERTS[k].about}.`}`, 'ok'); }
    if (e.trainUntil && e.trainUntil <= W.t) { e.trainUntil = 0; if (e.skill < 10) { e.skill++; e.claimed = (e.claimed ?? e.skill) + 1; if (!e.azubi) e.sal += SAL_UP; } clog(C, W, `${e.name} hat die Schulung abgeschlossen und ist eine Stufe besser geworden.${spice(FLAVOR.learned, 0.35, { n: e.name })}`, 'ok'); }
    if (e.plan && avail(e, W) && !holdsTicket(e, W)) startPlan(C, W, e);
    if (!e.founder && !(e.sickUntil > W.t) && rnd() < 0.0015 * h * (wev?.sick || 1) * (hasExtra(C, 'fitness') ? EXTRA.fitness : 1)) {
      e.sickUntil = W.t + ri(6, 14);
      pop(W, C.x, C.y, 'sick', e.name, C, true);
      clog(C, W, `${e.name} ist krank und fällt etwa ${Math.round(e.sickUntil - W.t)} Stunden aus.${spice(FLAVOR.sick, 0.55, { n: e.name })}`, 'ko');
    }
    // Dauerhaft unzufriedene Leute kündigen und landen auf dem Arbeitsmarkt
    if (!e.founder) {
      if (e.mot < 30) { e.lowSince ??= W.t; if (W.t - e.lowSince > 12 && rnd() < 0.02 * h) { leave(C, W, e, `${e.name} hat gekündigt (Motivation zu niedrig) und sucht jetzt eine neue Firma.`); continue; } }
      else e.lowSince = null;
    }
  }
  // Notverwaltung: Gibt die Bank nichts mehr und bleibt das Konto im Minus, gehen Mitarbeiter. Die Firma bleibt bestehen.
  if (C.cash < -2000 || (C.cash < -500 && creditRoom(C, W) < 500)) {
    if (C.negSince == null) { C.negSince = W.t; adm(W, 'geld', `${C.name} rutscht in die Notverwaltung (Konto ${eur(C.cash)})`, C.id); clog(C, W, 'Achtung: Dein Konto ist im Minus und die Bank gibt nichts mehr. Bleibt es so, müssen Mitarbeiter gehen (Notverwaltung). Entlass selbst jemanden oder bring Projekte zu Ende.', 'ko'); }
    else if (W.t - C.negSince >= 24) {
      C.negSince = W.t;
      const e = C.staff.filter((x) => !x.founder).sort((a, b) => b.sal - a.sal)[0];
      if (e) { adm(W, 'geld', `${C.name}: Notverwaltung entlässt ${e.name}`, C.id); e.pid = 0; leave(C, W, e, `Notverwaltung: ${e.name} musste gehen, weil die Gehälter nicht mehr bezahlt werden konnten.`); }
    }
  } else C.negSince = null;

  checkLevel(C, W);
  if (!C.bot) stepDecisions(C, W, h);

  // Laufende Bauarbeiten
  if (C.build && W.t >= C.build.end) {
    C.stage = C.build.stage; C.build = null;
    const b = BUILDINGS[C.stage];
    chron(C, W, '🏗️', `Umzug ${b.zu} ${b.name}`);
    clog(C, W, `Fertig gebaut: Dein neuer Firmensitz ist ${b.ein} ${b.name}! Platz für ${maxStaff(C)} Mitarbeiter.${spice(FLAVOR.buildDone, 0.5)}`, 'ok');
    news(W, 'build', { f: C.name, b: `${b.zu} ${b.name}` });
    pop(W, C.x, C.y, 'build', b.name, C);
  }
  // Eigenes Rechenzentrum
  if (C.rz?.until && W.t >= C.rz.until) {
    C.rz.until = 0;
    chron(C, W, '🗄️', `Eigenes ${RZ.name} im Stadtteil ${DISTRICTS[C.rz.d].name} eröffnet`);
    clog(C, W, `🗄️ Dein ${RZ.name} läuft! Deine Kunden können jetzt Hosting im eigenen Rechenzentrum buchen, und die Betreuung aller Managed Services geht deinem Team leichter von der Hand. Kosten: ${eur(RZ.rent)} pro Tag.`, 'ok');
    worldLog(W, `🗄️ ${C.name} hat ein eigenes Rechenzentrum im Stadtteil ${DISTRICTS[C.rz.d].name} eröffnet. Die Kühltürme brummen.`, 'rz');
    pop(W, C.rz.x, C.rz.y, 'build', RZ.name, C);
    adm(W, 'stufe', `${C.name}: Rechenzentrum fertig`, C.id);
  }
  // Audits für Firmenzertifikate: manchmal gibt es eine Nachprüfung
  for (const [k, A] of Object.entries(FIRM_CERTS)) {
    const au = C[A.run];
    if (!au || W.t < au.end) continue;
    if (au.surv) { finishSurveil(C, W, k); continue; }
    if (!fcStaffOk(C, A)) {
      book(C, 'schul', Math.round((au.paid ?? A.price) / 2)); C[A.run] = null;
      if (!C.bot) clog(C, W, `Das Audit für ${A.name} ist geplatzt: Niemand im Team hat mehr das Zertifikat ${fcStaffName(A)}. Die Hälfte der Kosten kommt zurück.`, 'ko');
    } else if (!au.redo && rnd() < 0.25) {
      au.redo = true; au.end = W.t + 12;
      if (!C.bot) clog(C, W, `Die Auditoren für ${A.name} haben ein paar Mängel gefunden.${spice(AUDIT_FINDINGS, 0.7)} Nachprüfung in 12 Spielstunden, ohne Zusatzkosten.`, 'ask');
    } else {
      const back = au.re; // Nachprüfung nach einem durchgefallenen Überwachungsaudit
      C[A.run] = null; C[A.has] = true; fcGranted(C, W, k);
      if (back) { if (!C.bot) clog(C, W, `${A.icon} Nachprüfung bestanden: Dein ${A.name} gilt wieder.`, 'ok'); pop(W, C.x, C.y, 'build', A.name, C); continue; }
      chron(C, W, A.icon, `${A.name} zertifiziert`);
      if (!C.bot) clog(C, W, `Bestanden: ${C.name} ist jetzt ${A.name} zertifiziert. ${A === KRITIS.cert ? 'Kraftwerke, Kliniken, Banken und andere Kunden aus der kritischen Infrastruktur nehmen jetzt deine Angebote an und zahlen gut.' : 'Kunden verzeihen dir jetzt eher mal einen Patzer.'}`, 'ok');
      worldLog(W, `${A.icon} ${C.name} ist jetzt ${A.name} zertifiziert.`, 'iso');
      pop(W, C.x, C.y, 'build', A.name, C);
    }
  }
  stepSurveil(C, W);
  stepPosts(C, W);
  for (const br of C.branches || []) {
    if (br.until && W.t >= br.until) { br.until = 0; chron(C, W, '📍', `Niederlassung im Stadtteil ${DISTRICTS[br.d].name} eröffnet`); clog(C, W, `Die Niederlassung im Stadtteil ${DISTRICTS[br.d].name} ist eröffnet.`, 'ok'); news(W, 'branch', { f: C.name, d: DISTRICTS[br.d].name }); }
  }

  if (C.pol.autoHire && seated(C).length < maxStaff(C)) {
    if (!C.bot) {
      const { a } = autoHirePick(C, W);
      if (a) { const e = hire(C, W, a); clog(C, W, `Richtlinie: ${e.name} automatisch eingestellt (${ROLES[e.role]}, ${eur(e.sal)} pro Tag).`, 'auto'); }
    } else if (C.bot && !C.bridge && C.cash > 4000 + payroll(C) * 5 && C.projects.length >= freeStaff(C, W).length + C.staff.length / 2 && rnd() < 0.01 * h * pushOf(C)) {
      // Computer-Firmen stellen langsam ein und lassen Spitzenkräfte den Spielern
      const a = W.apps.filter((x) => (x.claimed ?? x.skill) <= (pushOf(C) > 1.2 ? 5 : 4) && x.role !== 'dev' && seatFree(C, x.role)).sort((x, y) => x.sal - y.sal)[0];
      if (a) hire(C, W, a);
    }
  }
  if (C.bot) {
    for (const [r, def] of Object.entries(ROOMS)) if (!C.rooms[r] && def.lvl <= C.lvl && C.cash > def.price * 2.5 && rnd() < 0.02 * h) { C.rooms[r] = true; book(C, 'ausb', -def.price); }
    { const so = SALES_OFFICE[1]; if (!salesOffice(C) && so.lvl <= C.lvl && C.cash > so.price * 2.5 && rnd() < 0.02 * h) { C.salesOffice = 1; book(C, 'ausb', -so.price); } } // wie früher der Raum
    const nb = BUILDINGS[stageOf(C) + 1];
    if (nb && !C.build && nb.lvl <= C.lvl && C.cash > nb.price * 2 && rnd() < 0.02 * h) { book(C, 'ausb', -nb.price); C.build = { stage: stageOf(C) + 1, start: W.t, end: W.t + nb.hours }; }
  }
}

// ---------- Tickets (Servicedesk) ----------
// Geduld in Spielstunden: Im Dorf darf es dauern, in der Industrie muss schnell jemand ran
const PATIENCE = { dorf: 48, stadt: 24, gewerbe: 10, industrie: 5, weiler: 48, vorstadt: 24, technologiepark: 10, seeufer: 12, innenstadt: 6, altstadt: 24, ausflug: 16, grachten: 12, moewenkai: 20, speicher: 8, container: 5, doerfer: 30 };
export const TICKET_RATE = 0.022;
// Kunden ohne Helpdesk-Flatrate zahlen jedes erledigte Ticket nach Aufwand. Hat es zu lange gedauert, gibt es Kulanz:
// einmal ungeduldig = halber Preis, danach kostenlos.
export const TICKET_HOUR = 12;
export const ticketBill = (W, t) => (t.move || msHas(W, t.c, 'helpdesk') || t.late >= 2 ? 0 : Math.max(5, Math.round((t.work * TICKET_HOUR * (t.late ? 0.5 : 1)) / 5) * 5));
export function patience(W, cu) {
  let p = PATIENCE[cu.d] / (0.8 + 0.2 * sz(cu));
  if (cu.persona === 'ungeduldig') p *= 0.6;
  if (cu.persona === 'chaotisch') p *= 1.2;
  if (msHas(W, cu.id, 'helpdesk')) p *= 1.5; // Die wissen, dass jemand rangeht
  p *= seasonFor(W, cu)?.patience || 1;
  return p;
}
export function newTicket(W, C, cu, text) {
  W.tickets ||= [];
  if (W.tickets.filter((t) => t.c === cu.id).length >= 2) return;
  const own = TICKETS[cu.d] || [];
  const txt = text || pick(own.length && rnd() < 0.35 ? own : TICKETS.all);
  const way = driveHours(C, cu), work = ri(1, 3) * (0.8 + 0.2 * sz(cu)) + way; // ins Dorf muss erst jemand fahren, der Kunde zahlt die Anfahrt mit
  cu.tk = tkRecent(W, cu) + 1; cu.tkT = W.t;
  W.tickets.push({ id: nextId(W), c: cu.id, co: C.id, at: W.t, due: W.t + patience(W, cu), left: work, work, ...(way ? { way } : {}), txt, who: null, late: 0, sla: msHas(W, cu.id, 'sla'), roles: ticketRoles(txt) });
  if (!C.bot) pop(W, cu.x, cu.y, 'ticket', 'Ticket', C, true);
}
// Wer passt am besten zu einem Ticket? Grob aus dem Betreff abgeleitet.
const TICKET_FIT = [
  [/webseite|webshop|formular|app |app\b|portal|schnittstelle|knopf|bestellung|warenkorb|anmeldung klappt|newsletter|dashboard|intranet|datenbank|buchung/i, ['dev', 'desk']],
  [/vpn|netz|wlan|router|internet|leitstand|erp|server|datenbank|steuerung|scanner verbinden/i, ['admin', 'tech']],
  [/e-mail angeklickt|verdächtig|virus|phishing|gehackt/i, ['sec', 'admin']],
  [/passwort|konto|lizenz|outlook|teams|e-mails|excel|handy|datev|akte|software|warenwirtschaft/i, ['desk', 'admin']],
  [/drucker|scanner|bildschirm|laptop|tastatur|rechner|kasse|terminal|webcam|telefon|kartenles|etikett|update/i, ['tech', 'desk']],
];
function ticketRoles(txt) { return (TICKET_FIT.find(([re]) => re.test(txt)) || [null, ['desk', 'tech']])[1]; }
// Eignung: passende Rolle zählt am meisten, dann Können
export const ticketFit = (e, t) => { const r = (t.roles || ['desk', 'tech']).indexOf(e.role); return (r === 0 ? 3 : r === 1 ? 2 : e.role === 'desk' ? 1.5 : 1) * (0.6 + e.skill * 0.08); };
// Wer gerade Tickets bearbeiten kann: Servicedesk immer, andere freie Leute nur mit der Richtlinie
export function ticketWorkers(C, W) {
  return C.staff.filter((e) => avail(e, W) && e.role !== 'sales' && (e.role === 'desk' || C.pol.ticketHelp !== false));
}
export const ticketSpeed = (e) => (e.role === 'desk' ? 0.8 + e.skill * 0.08 : 0.45 + e.skill * 0.04) * ((e.certs || []).some((k) => CERTS[k]?.tickets) ? 1.25 : 1);
// Auslastung des Servicedesks in Arbeitsstunden pro Spielstunde: erwartete Ticketarbeit der Wartungskunden
// (dieselbe Rechnung wie beim Entstehen der Tickets) plus etwas laufende Pflege für Managed Services,
// verglichen mit dem Tempo der Leute, die gerade Tickets annehmen können. Ein kleiner Grundwert steht für
// Leute, die zwischen zwei Projekten kurz rangehen.
const MS_UPKEEP = 0.05;
export function ticketDemand(W, cid) {
  const cu = customer(W, Number(cid));
  if (!cu) return 0;
  return (1 + driveHours(W.companies[W.contracts[cid]?.co], cu) / 2) * TICKET_RATE * ctLoad(cu) * msDisrupt(W, cid) * (msHas(W, cid, 'helpdesk') ? 1.3 : 1) * (seasonFor(W, cu)?.ticket || 1) * 2 * (0.8 + 0.2 * sz(cu));
}
export function supportBalance(W, C) {
  let load = 0;
  for (const [cid, ct] of Object.entries(W.contracts)) if (ct.co === C.id) load += ticketDemand(W, cid);
  const rz = rzReady(C) ? RZ.load : 1; // eigenes Rechenzentrum: Managed Services machen weniger Arbeit
  for (const [cid, s] of msBy(W, C.id)) { const cu = customer(W, cid); if (cu) load += MS_UPKEEP * msLoad(cu, s) * rz; }
  const workers = ticketWorkers(C, W), cap = 0.15 + workers.reduce((a, e) => a + ticketSpeed(e), 0) * (1 + modelBonus(C, 'desk'));
  // Die Rechnung schaut nur auf diesen Moment: Sitzen alle in Projekten, ist die Kapazität fast null, obwohl
  // vielleicht gar kein Ticket offen ist. Wirklich überlastet ist der Servicedesk erst, wenn Tickets auf jemanden warten.
  const open = (W.tickets || []).filter((t) => t.co === C.id && !t.done), queue = open.filter((t) => !t.who).length;
  return { load, cap, open: open.length, queue, workers: workers.length };
}
// Überlastet: mehr Ticketarbeit als Leute dafür und mindestens ein Ticket, um das sich niemand kümmert
export const deskOver = (b, f = 1) => b.load > b.cap * f && b.queue > 0;
// Empfehlung für den Bereich Kunden: Wie viele Leute am Servicedesk gerade helfen würden. Sie richtet sich nach derselben
// Auslastung wie der Text darüber und kommt nur, wenn der Servicedesk wirklich überlastet ist. Gerechnet wird mit dem Tempo
// durchschnittlicher neuer Leute, und nie mehr zusätzliche Leute als wartende Tickets.
export function deskAdvice(W, C) {
  const b = supportBalance(W, C), have = C.staff.filter((e) => e.role === 'desk').length;
  if (!deskOver(b)) return { need: have, have };
  const speed = ticketSpeed({ role: 'desk', skill: 5 }) * (1 + modelBonus(C, 'desk'));
  return { need: have + Math.min(b.queue, Math.ceil((b.load - b.cap) / speed)), have };
}
export const ticketOrder = (a, b) => ((b.late || 0) - (a.late || 0)) || (b.sla - a.sla) || a.due - b.due;
