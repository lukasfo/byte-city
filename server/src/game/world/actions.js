import { siteAction } from './availability.js';
import { labAction } from './lab.js';
import { computeView } from './compute.js';
// Aktionen der Spieler (alle Eingaben vom Client laufen hier durch).
// Teil der Spiellogik, zusammengeführt in world.js.
import * as AW from '../awards.js';
import { FULL, CHATTY, chatty, bondCost, MSP, SPEC, SPECS, AREAS, ROLES, MANAGED, CERTS, BUILDINGS, BRANCH, DISTRICTS, TEAM_EVENTS, TEAM_EVENT_COOL, ROOMS, FIRM_COLORS, FIRM_CERTS, SURVEIL, RZ, EXTRAS, EXTRA, SALES_OFFICE, branchMax, branchPrice } from '../data.js';
import { FLAVOR } from '../texts.js';
import { book } from '../finance.js';
import {
  GameError, ownBranches, rnd, ri, pick, spice, clamp, own, cleanName, eur, CARE_COOL, PROTECT_HOURS, freePlotList, shownLevel, clog, news, chron, avail, autoFree, softAuto,
  TICKET_HOLD, atVillage, pop, trip, poachMot, customer, seated, certLock, fcOn, fcStaffOk, fcStaffName, stageOf, seatFree, fullText, marketFee, softLvl, realPlayer, TEST_BLOCK, hasExtra, salesOffice, traitTraining, startTraitTraining, knownSkill, fairSal
} from './core.js';
import { buildPost, closePost } from './posts.js';
import { openPlot, findLot, rentOffice, closeBranch } from './plots.js';
import { msInterest, msFits, msBlock, priceFeel, CARE, careLine, placeBid } from './market.js';
import { hire, certLoss, leave } from './staff.js';
import { REACTIONS, decide, LOAN_FEE, creditRoom, bridgeLeft, bridgeText, payLoan } from './boss.js';
import { ticketFit } from './company.js';
import { softAct } from './software.js';
import { hackAct } from './hack.js';
import { specOf, specNext } from './spec.js';
import { rentTemp, endTemp } from './temp.js';
import { hireAzubi } from './azubi.js';
import { fullOffer } from './komplett.js';
import { layFiber, rentFiber, endRentFiber, priceFiber, speedFiber, swapFitter } from './fiber.js';
import { dropServices, lostText } from './wechsel.js';

// Schulung erst, wenn sich die echte Stufe gezeigt hat
const SKILL_UNKNOWN = (e) => `Eine Schulung für ${e.name} geht erst, wenn sich nach der Einarbeitung die echte Stufe gezeigt hat.`;

// ---------- Aktionen der Spieler ----------

export function act(W, companyId, a) {
  const C = W.companies[companyId];
  if (!C) throw new GameError('Du hast in dieser Welt noch keine Firma.');
  C.lastAct = W.t; // wer gerade spielt, ist nicht offline (Schutz vor Angriffen, siehe hack.js)
  const emp = (id) => { const e = C.staff.find((x) => x.id === Number(id)); if (!e) throw new GameError('Mitarbeiter nicht gefunden'); return e; };
  // Leihkräfte lernen nichts dazu: keine Schulung, kein Zertifikat, kein Training
  const learner = (id) => { const e = emp(id); if (e.temp) throw new GameError(`${e.name} ist Leihkraft der Zeitarbeitsfirma. Schulungen und Zertifikate gibt es für Leihkräfte nicht.`); return e; };
  switch (a?.type) {
    case 'bid': {
      const T = W.tenders.find((x) => x.id === Number(a.tenderId));
      if (!T) throw new GameError('Diese Anfrage ist schon vorbei.');
      const quick = T.quick && T.direct === C.id;
      placeBid(W, C, T, a.pct, a.pkg);
      return quick ? `Zugesagt! ${customer(W, T.c).name} ist dein erster Kunde.` : `Angebot abgegeben: ${customer(W, T.c).name}`;
    }
    case 'withdraw': {
      const T = W.tenders.find((x) => x.id === Number(a.tenderId));
      if (T) delete T.bids[C.id];
      return 'Angebot zurückgezogen';
    }
    case 'unassign':
    case 'assign': {
      if (!Number.isFinite(a.employeeId)) throw new GameError('Ungültiger Mitarbeiter');
      const e = emp(a.employeeId);
      // Ältere Clients schicken die bisherige Zuordnung noch nicht mit.
      if (a.fromProjectId !== undefined && (!Number.isFinite(a.fromProjectId) || a.fromProjectId !== (e.pid || 0))) {
        throw new GameError('Die Einteilung hat sich inzwischen geändert.');
      }
      if (a.type === 'unassign') {
        e.pid = 0; e.auto = false;
        if (C.pol.ticketHelp !== false && (W.tickets || []).some((t) => t.co === C.id && !t.done)) e.ticketHold = W.t + TICKET_HOLD;
        return null;
      }
      if (!Number.isFinite(a.projectId)) throw new GameError('Ungültiges Projekt');
      const P = C.projects.find((x) => x.id === a.projectId);
      if (!P) throw new GameError('Projekt nicht gefunden');
      if (e.sickUntil > W.t) throw new GameError(`${e.name} ist krank.`);
      if (e.trainUntil > W.t) throw new GameError(`${e.name} ist gerade in einer Schulung.`);
      if (e.busyUntil > W.t) throw new GameError(`${e.name} ist gerade nicht im Büro.`);
      if (e.role === 'sales') throw new GameError(`${e.name} ist im Vertrieb und arbeitet nicht an Projekten.`);
      e.pid = P.id; e.auto = false; delete e.ticketHold;
      return null;
    }
    case 'azubi': {
      const e = hireAzubi(C, W, a.offerId);
      return `${e.name} beginnt die Ausbildung`;
    }
    case 'rent': {
      const e = rentTemp(C, W, a.offerId, a.days);
      return `${e.name} kommt über die Zeitarbeit`;
    }
    case 'hire': {
      const ap = W.apps.find((x) => x.id === Number(a.appId));
      if (!ap) throw new GameError('Zu spät: Diese Person ist nicht mehr auf dem Arbeitsmarkt.');
      const e = hire(C, W, ap);
      return `${e.name} eingestellt`;
    }
    case 'fire': {
      const e = emp(a.employeeId);
      if (e.temp) { endTemp(C, W, e, true); return `${e.name} zurückgegeben`; } // Leihkraft: zurück zur Zeitarbeitsfirma, ohne Abfindung
      if (e.founder) throw new GameError('Den Gründer kann man nicht entlassen.');
      if (e.trainUntil > W.t) throw new GameError(`${e.name} ist gerade in der Schulung. Entlassen geht, sobald sie vorbei ist.`);
      if (e.hiredAt != null && W.t - e.hiredAt < 48) {
        leave(C, W, e, `${e.name} wurde in der Probezeit entlassen. Keine Abfindung.`);
        return `${e.name} entlassen (Probezeit)`;
      }
      const sev = e.sal * 3;
      book(C, 'abf', -sev);
      C.staff.forEach((x) => { if (x !== e) x.mot = Math.max(0, x.mot - 5); });
      leave(C, W, e, `${e.name} wurde entlassen. Abfindung ${eur(sev)}, das Team ist etwas demotiviert.`);
      return `${e.name} entlassen`;
    }
    case 'train': {
      const e = learner(a.employeeId);
      // Erst nach der Einarbeitung: sonst würde die Antwort die noch verdeckte Stufe verraten
      if (!knownSkill(e).exact) throw new GameError(SKILL_UNKNOWN(e));
      if (!avail(e, W)) throw new GameError(`${e.name} ist gerade nicht frei.`);
      if (e.skill >= 10) throw new GameError(`${e.name} hat schon die höchste Stufe.`);
      const cost = (C.rooms.schulung ? 150 : 250) * shownLevel(e);
      if (C.cash < cost) throw new GameError(`Die Schulung kostet ${eur(cost)}. Dafür reicht dein Kontostand nicht.`);
      book(C, 'schul', -cost); e.trainUntil = W.t + 8; delete e.trainCert;
      clog(C, W, `${e.name} ist für 8 Stunden in einer Schulung (${eur(cost)}).`);
      return `${e.name} ist in der Schulung`;
    }
    case 'loan': {
      const amount = Math.round(Number(a.amount) / 500) * 500;
      if (!Number.isFinite(amount) || amount < 500) throw new GameError('Ungültiger Betrag');
      const room = creditRoom(C, W);
      if (amount > room) throw new GameError(room >= 500 ? `Die Bank gibt dir gerade höchstens ${eur(room)}.` : 'Die Bank gibt dir gerade keinen weiteren Kredit.');
      book(C, 'kred', amount); C.loan = (C.loan || 0) + Math.round(amount * (1 + LOAN_FEE));
      clog(C, W, `Kredit über ${eur(amount)} aufgenommen. Die Bank holt sich ${eur(Math.round(amount * (1 + LOAN_FEE)))} nach und nach zurück.`, 'ok');
      return null; // Meldung kommt über das Firmenprotokoll
    }
    case 'repay': {
      // a.bridge: genau die Überbrückung zurückzahlen (danach darf wieder eingestellt werden)
      const amount = Math.min(C.loan || 0, a.bridge ? bridgeLeft(C) : Math.round(Number(a.amount)));
      if (!Number.isFinite(amount) || amount <= 0) throw new GameError('Da ist nichts zurückzuzahlen.');
      if (C.cash - amount < 0) throw new GameError('Dafür reicht dein Kontostand nicht.');
      const hadBridge = !!C.bridge;
      payLoan(C, W, amount);
      return !C.loan ? 'Kredit komplett zurückgezahlt.' : hadBridge && !C.bridge ? `Überbrückung zurückgezahlt (${eur(amount)}). Du kannst wieder Leute einstellen.` : `${eur(amount)} zurückgezahlt.`;
    }
    case 'ticket': {
      const t = W.tickets?.find((x) => x.id === Number(a.ticketId) && x.co === C.id);
      if (!t) throw new GameError('Das Ticket ist schon erledigt.');
      const taken = new Set(W.tickets.filter((x) => x.co === C.id && x !== t).map((x) => x.who));
      const e = C.staff.filter((x) => autoFree(x, W) && !taken.has(x.id)).sort((x, y) => ticketFit(y, t) - ticketFit(x, t))[0];
      if (!e) throw new GameError('Gerade ist niemand frei. Alle stecken in Projekten oder anderen Tickets.');
      t.who = e.id; t.boost = true;
      return `${e.name} kümmert sich sofort um „${t.txt}“ bei ${customer(W, t.c).name}.`;
    }
    case 'bond': {
      // Bindungsvereinbarung mit einer bekannten Plaudertasche: einmal zahlen, danach nicht mehr leichter abzuwerben
      const e = emp(a.employeeId);
      if (e.trait !== 'plaudertasche' || !e.traitKnown) throw new GameError(`${e.name} braucht keine Bindungsvereinbarung.`);
      if (e.bond) throw new GameError(`Mit ${e.name} gibt es schon eine Bindungsvereinbarung.`);
      const cost = bondCost(e);
      if (C.cash < cost) throw new GameError(`Die Bindungsvereinbarung kostet ${eur(cost)}. Dafür reicht dein Kontostand nicht.`);
      book(C, 'geh', -cost); e.bond = true;
      clog(C, W, `${e.name} unterschreibt eine Verschwiegenheits- und Bindungsvereinbarung (Prämie ${eur(cost)}). Erzählt wird weiter gern, aber nicht mehr über einen Wechsel.`, 'ok');
      return `Bindungsvereinbarung mit ${e.name} abgeschlossen`;
    }
    case 'careful':
    case 'review':
    case 'tempo': {
      // Sorgfaltstraining (Katastrophe) und Code-Review-Training (Frickler), Regeln in core.js
      const e = learner(a.employeeId), T = traitTraining(e, a.type);
      if (T.err) throw new GameError(T.err);
      if (!avail(e, W)) throw new GameError(`${e.name} ist gerade nicht frei. Du kannst das ${T.name} vormerken.`);
      if (C.cash < T.cost) throw new GameError(`Das ${T.name} kostet ${eur(T.cost)}. Dafür reicht dein Kontostand nicht.`);
      book(C, 'schul', -T.cost); startTraitTraining(W, e, T);
      clog(C, W, `${e.name} ist für ${T.hours} Stunden im ${T.name} (${eur(T.cost)}). ${T.topic}`);
      return `${e.name} ist im ${T.name}`;
    }
    case 'certify': {
      const e = learner(a.employeeId), k = own(CERTS, a.cert);
      if (!k) throw new GameError('Dieses Zertifikat gibt es nicht.');
      if (!k.roles.includes(e.role)) throw new GameError(`${k.name} ist nichts für ${ROLES[e.role]}.`);
      if (e.certs?.includes(a.cert)) throw new GameError(`${e.name} hat das schon.`);
      if (k.need && !e.certs?.includes(k.need)) throw new GameError(`Dafür braucht ${e.name} zuerst ${CERTS[k.need].name}.`);
      if (!avail(e, W)) throw new GameError(`${e.name} ist gerade nicht frei.`);
      const cost = Math.round(k.cost * (C.rooms.schulung ? 0.7 : 1));
      if (C.cash < cost) throw new GameError(`Die Zertifizierung kostet ${eur(cost)}. Dafür reicht dein Kontostand nicht.`);
      book(C, 'schul', -cost); e.trainUntil = W.t + k.hours; e.trainCert = a.cert;
      clog(C, W, `${e.name} lernt für ${k.name} (${k.hours} Stunden, ${eur(cost)}).`);
      return `${e.name} lernt für ${k.name}`;
    }
    case 'plan': {
      const e = learner(a.employeeId);
      if (e.plan) throw new GameError(`Für ${e.name} ist schon etwas vorgemerkt.`);
      if (e.trainUntil > W.t) throw new GameError(`${e.name} ist gerade in der Schulung. Die nächste kannst du danach planen.`);
      let cost, what;
      if (a.kind === 'careful' || a.kind === 'review' || a.kind === 'tempo') {
        const T = traitTraining(e, a.kind);
        if (T.err) throw new GameError(T.err);
        cost = T.cost; what = T.name;
      } else if (a.cert != null) {
        const k = own(CERTS, a.cert);
        if (!k) throw new GameError('Dieses Zertifikat gibt es nicht.');
        if (!k.roles.includes(e.role)) throw new GameError(`${k.name} ist nichts für ${ROLES[e.role]}.`);
        const learning = (x) => e.trainCert === x && e.trainUntil > W.t;
        if (e.certs?.includes(a.cert) || learning(a.cert)) throw new GameError(`${e.name} hat das schon oder lernt gerade dafür.`);
        if (k.need && !e.certs?.includes(k.need) && !learning(k.need)) throw new GameError(`Dafür braucht ${e.name} zuerst ${CERTS[k.need].name}.`);
        cost = Math.round(k.cost * (C.rooms.schulung ? 0.7 : 1)); what = k.name;
      } else {
        if (!knownSkill(e).exact) throw new GameError(SKILL_UNKNOWN(e));
        if (e.skill >= 10) throw new GameError(`${e.name} hat schon die höchste Stufe.`);
        cost = (C.rooms.schulung ? 150 : 250) * shownLevel(e); what = 'Schulung';
      }
      if (!Number.isFinite(cost) || C.cash < cost) throw new GameError(`Das kostet ${eur(cost)}. Dafür reicht dein Kontostand nicht.`);
      book(C, 'schul', -cost); e.plan = a.kind === 'careful' || a.kind === 'review' || a.kind === 'tempo' ? { kind: a.kind, cost } : a.cert != null ? { cert: String(a.cert), cost } : { cost };
      clog(C, W, `${what} für ${e.name} vorgemerkt und bezahlt (${eur(cost)}). Geht los, sobald ${e.name} Luft hat. Bis dahin plant die Automatik ${e.name} nicht mehr ein.`);
      return `${what} für ${e.name} vorgemerkt`;
    }
    case 'unplan': {
      const e = emp(a.employeeId);
      if (!e.plan) throw new GameError('Da ist nichts vorgemerkt.');
      book(C, 'schul', e.plan.cost); delete e.plan;
      return `Vormerkung für ${e.name} gestrichen, das Geld ist zurück.`;
    }
    // Spezialisierung: erste Wahl kostenlos, ein Wechsel kostet Geld und geht erst nach einer Sperrfrist
    case 'spec': {
      const S = own(SPECS, a.spec);
      if (!S) throw new GameError('Unbekannte Spezialisierung');
      if (C.lvl < SPEC.lvl) throw new GameError(`Spezialisieren kannst du dich ab Stufe ${SPEC.lvl}.`);
      if (C.spec === a.spec) throw new GameError(`Du bist schon ${S.name}.`);
      const old = specOf(C);
      if (old) {
        const next = specNext(C);
        if (next != null && W.t < next) throw new GameError(`Ein neuer Wechsel geht erst in ${Math.ceil((next - W.t) / 24)} Spieltagen.`);
        if (C.cash < SPEC.switchPrice) throw new GameError(`Der Wechsel kostet ${eur(SPEC.switchPrice)}.`);
        book(C, 'ausb', -SPEC.switchPrice);
      }
      C.spec = a.spec; C.specAt = W.t;
      chron(C, W, S.icon, old ? `Neuer Schwerpunkt: ${S.name} statt ${old.name}` : `Spezialisiert: ${S.name}`);
      news(W, 'spec', { f: C.name, i: S.icon, s: S.name });
      clog(C, W, `${old ? `Umgestellt von ${old.name} auf ${S.name} (${eur(SPEC.switchPrice)})` : `Deine Firma ist jetzt ${S.name}`}. ${S.plus}`, 'ok');
      return old ? `Jetzt ${S.name}` : `Spezialisiert: ${S.name}`;
    }
    case 'room': {
      const r = own(ROOMS, a.room);
      if (!r) throw new GameError('Unbekannter Raum');
      if (C.rooms[a.room]) throw new GameError('Den Raum hast du schon.');
      if (r.lvl > C.lvl) throw new GameError(`${r.name} gibt es ab Stufe ${r.lvl}.`);
      if (C.cash < r.price) throw new GameError(`${r.name} kostet ${eur(r.price)}.`);
      book(C, 'ausb', -r.price); C.rooms[a.room] = true;
      clog(C, W, `${r.name} gebaut (${eur(r.price)}). ${r.text}`, 'ok');
      return `${r.name} gebaut`;
    }
    case 'salesoffice': {
      const lv = salesOffice(C) + 1, S = SALES_OFFICE[lv];
      if (!S) throw new GameError('Dein Vertriebsbüro ist schon ganz ausgebaut.');
      if (S.lvl > C.lvl) throw new GameError(`${S.name} gibt es ab Stufe ${S.lvl}.`);
      if (C.cash < S.price) throw new GameError(`${S.name} kostet ${eur(S.price)}.`);
      book(C, 'ausb', -S.price); C.salesOffice = lv;
      clog(C, W, `${S.name} eingerichtet (${eur(S.price)}). Jetzt ${S.seats === 1 ? 'ein Platz' : `${S.seats} Plätze`} nur für den Vertrieb, Kosten ${eur(S.rent)} pro Tag.`, 'ok');
      return `${S.name} eingerichtet`;
    }
    case 'teamevent': {
      const T = own(TEAM_EVENTS, a.kind);
      if (!T) throw new GameError('Unbekanntes Teamevent');
      if (W.t < (C.teamEventAt ?? -1e9) + TEAM_EVENT_COOL) throw new GameError('Das letzte Teamevent ist noch nicht lange her. Höchstens eins pro Spielwoche.');
      const cost = T.perHead * C.staff.length;
      if (C.cash < cost) throw new GameError(`${T.name} kostet ${eur(cost)}. Dafür reicht dein Kontostand nicht.`);
      book(C, 'team', -cost);
      C.teamEventAt = W.t;
      C.staff.forEach((e) => { e.mot = Math.min(100, e.mot + T.mot); if (e.mot >= 30) e.lowSince = null; });
      pop(W, C.x, C.y, a.kind === 'grill' ? 'grill' : 'party', T.name, C);
      news(W, 'teamevent', { f: C.name, s: T.name });
      AW.note(C, 'teamEvent');
      clog(C, W, `${T.icon} ${T.name} für ${eur(cost)}. ${pick(FLAVOR.teamEvent[a.kind])} Das Team ist spürbar besser gelaunt.`, 'ok');
      return `${T.name} gefeiert`;
    }
    case 'audit': {
      const A = own(FIRM_CERTS, a.cert ?? 'iso27001');
      if (!A) throw new GameError('Unbekanntes Zertifikat');
      const re = !!(C[A.has] && C.fcHold?.[a.cert ?? 'iso27001']); // Nachprüfung nach durchgefallenem Überwachungsaudit
      if (C[A.has] && !re) throw new GameError(`Deine Firma ist schon ${A.name} zertifiziert.`);
      if (C[A.run]) throw new GameError('Das Audit läuft schon.');
      if (C.lvl < A.lvl) throw new GameError(`Das Audit für ${A.name} gibt es ab Stufe ${A.lvl}.`);
      if (!fcStaffOk(C, A)) throw new GameError(`Für das Audit braucht jemand im Team das Zertifikat ${fcStaffName(A)}.`);
      if (A.needFc && !fcOn(C, A.needFc)) throw new GameError(`Für das Audit muss deine Firma ${FIRM_CERTS[A.needFc].name} zertifiziert sein.`);
      if (A.small && seated(C).length > MSP.staff) throw new GameError(`${A.name} gibt es nur für kleine Firmen mit höchstens ${MSP.staff} eigenen Leuten.`);
      const price = re ? Math.round(A.price * SURVEIL.redo) : A.price, hours = re ? Math.round(A.hours / 2) : A.hours;
      if (C.cash < price) throw new GameError(`${re ? 'Die Nachprüfung' : 'Das Audit'} kostet ${eur(price)}.`);
      book(C, 'schul', -price); C[A.run] = { end: W.t + hours, paid: price, ...(re ? { re: true } : {}) };
      clog(C, W, re ? `Die Nachprüfung für ${A.name} läuft (${eur(price)}, etwa ${hours} Spielstunden). Die Auditoren schauen, ob die Mängel behoben sind.` : `Die Auditoren für ${A.name} sind im Haus (${eur(price)}, etwa ${hours} Spielstunden). Sie schauen in jeden Schrank.`, 'ok');
      return re ? `Nachprüfung für ${A.name} gestartet` : `Audit für ${A.name} gestartet`;
    }
    case 'fiber': return layFiber(C, W, a.village, GameError);
    case 'fiberrent': return rentFiber(C, W, a.village, GameError);
    case 'fiberleave': return endRentFiber(C, W, a.village, GameError);
    case 'fiberprice': return priceFiber(C, W, a.village, a.price, GameError);
    case 'fiberspeed': return speedFiber(C, W, a.village, GameError);
    case 'fiberswap': return swapFitter(C, W, a.village, a.employeeId, GameError);
    case 'upgrade': {
      const nb = BUILDINGS[stageOf(C) + 1];
      if (!nb) throw new GameError('Dein Firmensitz ist schon ganz ausgebaut.');
      if (C.build) throw new GameError('Es wird schon gebaut.');
      if (nb.lvl > C.lvl) throw new GameError(`Den Ausbau ${nb.zu} ${nb.name} gibt es ab Firmenstufe ${nb.lvl}.`);
      if (C.cash < nb.price) throw new GameError(`Der Ausbau ${nb.zu} ${nb.name} kostet ${eur(nb.price)}.`);
      book(C, 'ausb', -nb.price);
      C.build = { stage: stageOf(C) + 1, start: W.t, end: W.t + nb.hours };
      clog(C, W, `Die Bauarbeiten ${nb.zu} ${nb.name} haben begonnen (${eur(nb.price)}, ${nb.hours} Spielstunden). Bis dahin geht der Betrieb normal weiter.`, 'ok');
      return `Ausbau ${nb.zu} ${nb.name} gestartet`;
    }
    case 'site': return siteAction(C, W, a);
    case 'lab': return labAction(C, W, a);
    case 'rzai': {
      if (!C.rz || C.rz.until) throw new GameError('Du brauchst ein fertiges Rechenzentrum.');
      if (C.rz.mirrorBuild || C.rz.outage) throw new GameError('Warte, bis das Rechenzentrum wieder bereit ist.');
      if (C.rz.aiBuild) throw new GameError('Der Ausbau läuft bereits.');
      const { next } = computeView(C);
      if (!next) throw new GameError('Deine KI ist vollständig ausgebaut.');
      if (a.level !== next.level || (C.rz.mirror && a.price !== next.price)) throw new GameError('Bitte prüfe die aktuelle Ausbaustufe.');
      if (C.lvl < next.required) throw new GameError(`Dafür brauchst du Firmenstufe ${next.required}.`);
      if (C.cash < next.price) throw new GameError(`Der Ausbau kostet ${eur(next.price)}.`);
      book(C, 'ausb', -next.price);
      C.rz.aiBuild = { start: W.t, until: W.t + next.hours };
      clog(C, W, `KI-Ausbau auf Stufe ${next.level} gestartet. Investition: ${eur(next.price)}.`);
      return next.level === 1 ? 'GPU-Cluster wird installiert' : 'KI-Ausbau gestartet';
    }
    case 'rzbuild': {
      if (C.lvl < RZ.lvl) throw new GameError(`Ein eigenes ${RZ.name} gibt es ab Firmenstufe ${RZ.lvl}.`);
      if (C.rz) throw new GameError(`Du hast schon ein ${RZ.name}.`);
      if (C.cash < RZ.price) throw new GameError(`Das ${RZ.name} kostet ${eur(RZ.price)}.`);
      let lot = null, d = null;
      for (const x of RZ.d) if (DISTRICTS[x] && (lot = findLot(W, x))) { d = x; break; }
      if (!lot) throw new GameError('In der Stadt ist gerade kein passendes Grundstück frei.');
      book(C, 'ausb', -RZ.price);
      C.rz = { x: lot[0], y: lot[1], d, start: W.t, until: W.t + RZ.hours };
      clog(C, W, `Der Bau deines ${RZ.name}s im Stadtteil ${DISTRICTS[d].name} hat begonnen (${eur(RZ.price)}, ${RZ.hours} Spielstunden). Server, Kühlung, Notstrom: Das dauert.`, 'ok');
      return `${RZ.name} wird gebaut`;
    }
    case 'extra': {
      const X = own(EXTRAS, a.k);
      if (!X) throw new GameError('Unbekanntes Extra');
      if (C.lvl < EXTRA.lvl || stageOf(C) < EXTRA.stage) throw new GameError(`Campus-Extras gibt es ab Firmenstufe ${EXTRA.lvl} mit fertigem ${BUILDINGS[EXTRA.stage].name}.`);
      if (C.lvl < X.lvl) throw new GameError(`${X.name} gibt es ab Stufe ${X.lvl}.`);
      if (hasExtra(C, a.k)) throw new GameError(`${X.name} hast du schon.`);
      if (C.cash < X.price) throw new GameError(`${X.name} kostet ${eur(X.price)}.`);
      book(C, 'ausb', -X.price); (C.extras ||= {})[a.k] = W.t;
      clog(C, W, `${X.icon} ${X.name} gebaut (${eur(X.price)}). ${X.text}`, 'ok');
      pop(W, C.x, C.y, 'build', X.name, C);
      return `${X.name} gebaut`;
    }
    case 'branch': {
      const d = own(DISTRICTS, a.d);
      if (!d) throw new GameError('Unbekannter Stadtteil');
      if (atVillage(a)) throw new GameError('In den Dörfern gibt es keine Grundstücke für Firmen.');
      if (C.lvl < BRANCH.lvl) throw new GameError(`Niederlassungen gibt es ab Firmenstufe ${BRANCH.lvl}.`);
      const maxBranches = branchMax(C.lvl);
      if (!C.branches?.some((b) => b.d === a.d && b.rent) && (C.branches?.length || 0) >= maxBranches) throw new GameError(`Mit Stufe ${C.lvl} kannst du höchstens ${maxBranches} Niederlassung${maxBranches === 1 ? '' : 'en'} haben.`);
      if (d.lvl > C.lvl) throw new GameError(`Den Stadtteil ${d.name} schaltest du mit Stufe ${d.lvl} frei.`);
      const old = C.branches?.find((b) => b.d === a.d), office = !!a.office; // aus einem gemieteten Büro darf ein eigenes Haus werden
      if (C.d === a.d || (old && (office || !old.rent))) throw new GameError(`Im Stadtteil ${d.name} bist du schon vertreten.`);
      if (office) return rentOffice(C, W, a.d);
      const price = branchPrice(ownBranches(C).length);
      if (C.cash < price) throw new GameError(`Eine Niederlassung kostet ${eur(price)}.`);
      const plot = freePlotList(W).find((p) => p.d === a.d) || openPlot(W, a.d);
      if (!plot) throw new GameError(`Im Stadtteil ${d.name} ist kein Grundstück mehr frei.`);
      book(C, 'ausb', -price);
      C.branches = [...(C.branches || []).filter((b) => b !== old), { x: plot.x, y: plot.y, d: a.d, until: W.t + BRANCH.hours, paid: price }];
      clog(C, W, `Niederlassung im Stadtteil ${d.name} wird eingerichtet (${eur(price)}, ${BRANCH.hours} Spielstunden).`, 'ok');
      return `Niederlassung im Stadtteil ${d.name} wird gebaut`;
    }
    case 'branchclose': return closeBranch(C, W, a.d);
    case 'post': return buildPost(C, W, a.village);
    case 'postclose': return closePost(C, W, a.village);
    case 'poach': {
      const cid = Number(a.customerId), ct = W.contracts[cid], cu = customer(W, cid);
      if (!ct || !cu) throw new GameError('Dieser Kunde hat keinen Wartungsvertrag.');
      if (ct.co === C.id) throw new GameError('Das ist schon dein Kunde.');
      if (C.test && realPlayer(W.companies[ct.co])) throw new GameError(TEST_BLOCK);
      if (ct.sat >= 50) throw new GameError('Der Kunde ist zufrieden und lässt sich nicht abwerben.');
      if (DISTRICTS[cu.d].lvl > C.lvl) throw new GameError(`Den Stadtteil ${DISTRICTS[cu.d].name} schaltest du mit Stufe ${DISTRICTS[cu.d].lvl} frei.`);
      const kl = certLock(C, cu);
      if (kl) throw new GameError(kl);
      const H = W.companies[ct.co];
      if (W.t - H.created < PROTECT_HOURS) throw new GameError(`${H.name} ist neu in der Stadt und noch geschützt.`);
      const key = `${cid}:${C.id}`;
      if ((W.poachCooldown[key] || 0) > W.t) throw new GameError('Du hast es dort gerade erst versucht. Warte etwas.');
      const cost = ct.fee * 3;
      if (C.cash < cost) throw new GameError(`Ein Abwerbe-Angebot kostet ${eur(cost)} (Rabatt für den Kunden).`);
      book(C, 'vert', -cost);
      W.poachCooldown[key] = W.t + 12;
      const chance = (0.3 + 0.5 * (C.rep / (C.rep + H.rep + 1))) * (ct.full ? FULL.poach : 1); // Komplettkunden hängen an ihrer Firma
      if (rnd() < chance) {
        W.contracts[cid] = { co: C.id, fee: Math.round(ct.fee * 0.9), sat: 70, since: W.t };
        W.lastWinner[cid] = C.id;
        AW.note(C, 'poachC');
        pop(W, cu.x, cu.y, 'switch', `Wechselt zu ${C.name}`, C);
        clog(C, W, `Abgeworben: ${cu.name} ist jetzt dein Wartungskunde (+${eur(ct.fee * 0.9)} pro Tag).`, 'ok');
        clog(H, W, `${C.name} hat dir ${cu.name} abgeworben.${lostText(dropServices(W, cu, H))} Halte deine Kunden mit genug Servicedesk zufrieden.`, 'ko');
        news(W, 'poach', { g: C.name, c: cu.name, f: H.name });
        return `${cu.name} abgeworben`;
      }
      clog(C, W, `${cu.name} bleibt vorerst bei ${H.name}. Das Abwerbe-Angebot (${eur(cost)}) hat nicht gereicht.`, 'ko');
      clog(H, W, `${C.name} hat versucht, dir ${cu.name} abzuwerben. Der Kunde ist geblieben.`, 'ko');
      return `${cu.name} bleibt bei ${H.name}`;
    }
    case 'hackMove':
    case 'hack': return hackAct(W, C, a);
    case 'policy': {
      const p = a.policy && typeof a.policy === 'object' ? a.policy : {};
      if ('autoAssign' in p) { C.pol.autoSoft = softAuto(C); C.pol.autoAssign = !!p.autoAssign; } // Software behält ihre Einstellung
      if ('autoSoft' in p) C.pol.autoSoft = !!p.autoSoft;
      if ('autoBid' in p) C.pol.autoBid = !!p.autoBid;
      if ('onlyFree' in p) C.pol.onlyFree = !!p.onlyFree;
      if ('autoHire' in p) C.pol.autoHire = !!p.autoHire;
      if ('ticketHelp' in p) C.pol.ticketHelp = !!p.ticketHelp;
      if ('sales' in p) C.pol.sales = !!p.sales;
      if ('salesRivals' in p) C.pol.salesRivals = !!p.salesRivals;
      if ('salesFee' in p) C.pol.salesFee = !!p.salesFee;
      if ('msPct' in p) C.pol.msPct = clamp(Math.round(Number(p.msPct) / 5) * 5 || 100, 60, 160);
      if ('pct' in p) C.pol.pct = clamp(Math.round(Number(p.pct) / 5) * 5 || 90, 60, 120);
      if ('maxBudget' in p) C.pol.maxBudget = clamp(Math.round(Number(p.maxBudget)) || 0, 0, 1e6);
      if ('maxPayroll' in p) C.pol.maxPayroll = clamp(Math.round(Number(p.maxPayroll)) || 0, 0, 1e6);
      if (Array.isArray(p.areas)) { C.pol.areas = [...new Set(p.areas.filter((x) => own(AREAS, x)))]; delete C.pol.services; }
      if (Array.isArray(p.hireRoles)) C.pol.hireRoles = [...new Set(p.hireRoles.filter((r) => own(ROLES, r)))];
      return null;
    }
    case 'rename': {
      const name = cleanName(a.name, 28);
      if (name.length < 2) throw new GameError('Der Firmenname braucht mindestens 2 Zeichen.');
      if (Object.values(W.companies).some((x) => x !== C && x.name.toLowerCase() === name.toLowerCase())) throw new GameError('Diesen Namen hat schon eine andere Firma.');
      C.name = name;
      return 'Firmenname gespeichert';
    }
    case 'profile': {
      if (a.logo) {
        if (typeof a.logo !== 'object') throw new GameError('Unbekanntes Logo-Symbol');
        const sym = AW.LOGO_SYMBOLS.includes(a.logo.sym) ? a.logo.sym : null, shape = AW.LOGO_SHAPES.includes(a.logo.shape) ? a.logo.shape : 'circle';
        if (!sym) throw new GameError('Unbekanntes Logo-Symbol');
        // keepImg: nur die Form ändern und das eigene Bild behalten. Sonst ersetzt das gewählte Symbol das Bild.
        const keep = a.logo.keepImg === true && C.logo?.img;
        C.logo = keep ? { sym, shape, img: C.logo.img, ...(C.logo.ar ? { ar: C.logo.ar } : {}) } : { sym, shape };
      }
      if ('slogan' in a) C.slogan = AW.cleanSlogan(a.slogan);
      return 'Profil gespeichert';
    }
    case 'color': {
      if (!FIRM_COLORS.includes(a.color)) throw new GameError('Unbekannte Farbe');
      if (Object.values(W.companies).some((x) => x !== C && x.color === a.color)) throw new GameError('Diese Farbe hat schon eine andere Firma.');
      C.color = a.color;
      return null;
    }
    case 'poachEmployee': {
      let F, e;
      for (const X of Object.values(W.companies)) { const y = X.staff.find((z) => z.id === Number(a.employeeId)); if (y) { F = X; e = y; } }
      if (!e || F === C) throw new GameError('Diese Person gibt es nicht mehr dort.');
      if (e.founder) throw new GameError('Gründer lassen sich nicht abwerben.');
      if (C.test && realPlayer(F)) throw new GameError(TEST_BLOCK);
      // Nur wer im Flurfunk auftaucht, ist offen für einen Wechsel (gleiche Regel wie in der Ansicht)
      if (e.mot >= poachMot(e, F) || (e.hiredAt != null && W.t - e.hiredAt < 48)) throw new GameError(`${e.name} denkt gerade nicht an einen Wechsel.`);
      if (W.t - F.created < PROTECT_HOURS) throw new GameError(`${F.name} ist neu in der Stadt und noch geschützt.`);
      if (!seatFree(C, e.role)) throw new GameError(fullText(C, e.role));
      if (C.cash < 0) throw new GameError('Mit negativem Kontostand kann man niemanden locken.');
      if (C.bridge) throw new GameError(bridgeText(C, W));
      if (e.role === 'dev' && !softLvl(C)) throw new GameError('Für Entwickler brauchst du erst eine Softwarebude (Bereich Firma).');
      const offer = Math.round(Number(a.offer) / 10) * 10;
      if (!(offer > 0) || offer > 5000) throw new GameError('Ungültiges Gehaltsangebot');
      const key = `e${e.id}:${C.id}`;
      if ((W.poachCooldown[key] || 0) > W.t) throw new GameError(`${e.name} hat dir gerade erst abgesagt. Lass etwas Zeit vergehen.`);
      W.poachCooldown[key] = W.t + 24;
      // Unzufriedene und gut bezahlte Angebote ziehen, zufriedene Leute bleiben meistens
      const chance = clamp(0.05 + Math.max(0, 1 - e.mot / 60) * 0.45 + (offer / Math.max(1, fairSal(e)) - 1) * 1.2 + (chatty(e) ? CHATTY.poach : 0), 0.02, 0.9);
      if (rnd() < chance) {
        F.staff = F.staff.filter((x) => x !== e); certLoss(F, W, e);
        if (e.plan) { book(F, 'schul', e.plan.cost); delete e.plan; }
        e.pid = 0; e.sal = offer; e.mot = 85; e.worked = 0; e.hiredAt = W.t; e.traitKnown = false; e.lowSince = null;
        delete e.sickUntil; delete e.trainUntil; delete e.trainCert; delete e.trainCare; delete e.trainReview; delete e.trainTempo; delete e.busyUntil; delete e.tour; delete e.salesNext; delete e.bond; delete e.azubi;
        C.staff.push(e);
        AW.note(C, 'poachE');
        clog(C, W, `${e.name} wechselt von ${F.name} zu dir (${eur(offer)} pro Tag). Was ${e.name} wirklich kann, zeigt sich in den nächsten Tagen.${spice(FLAVOR.poachYes, 0.5)}`, 'ok');
        clog(F, W, `${e.name} hat gekündigt und ist zu ${C.name} gewechselt. Da war wohl jemand nicht mehr glücklich.`, 'ko');
        pop(W, F.x, F.y, 'quit', e.name, F); pop(W, C.x, C.y, 'hire', e.name, C);
        news(W, 'staff', { e: e.name, f: F.name, g: C.name });
        return `${e.name} hat zugesagt!`;
      }
      clog(C, W, `${e.name} hat dein Angebot abgelehnt. ${pick(FLAVOR.poachNo)}`, 'ko');
      if (rnd() < 0.5) clog(F, W, `Flurfunk: ${C.name} hat versucht, ${e.name} abzuwerben.`, 'ko');
      return `${e.name} hat abgelehnt`;
    }
    case 'offerService': {
      const cu = customer(W, Number(a.customerId)), s = String(a.service);
      if (!cu) throw new GameError('Kunde nicht gefunden');
      const why = msBlock(C, W, cu, s);
      if (why) throw new GameError(why);
      const pct = clamp(Math.round(Number(a.pct) / 5) * 5 || 100, 60, 160);
      // Zu viele Angebote kurz hintereinander nerven
      const key = `${cu.id}:${C.id}`, last = (W.msPitch ||= {})[key] || -1e9, pushy = W.t - last < 24;
      W.msPitch[key] = W.t;
      const ct = W.contracts[cu.id];
      if (pushy && ct?.co === C.id) ct.sat = Math.max(0, ct.sat - 4);
      (W.msOffers ||= []).push({ c: cu.id, s, co: C.id, pct, at: W.t + ri(3, 8), pushy });
      if (pushy) return `Angebot für ${MANAGED[s].name} an ${cu.name} geschickt. „Schon wieder ein Angebot?“ Der Kunde wirkt etwas genervt.`;
      pop(W, cu.x, cu.y, 'bid', MANAGED[s].name, C, true);
      return `Angebot für ${MANAGED[s].name} an ${cu.name} geschickt. Der Kunde überlegt ein paar Stunden.`;
    }
    case 'fullOffer': return fullOffer(C, W, a);
    case 'care': {
      const cu = customer(W, Number(a.customerId)), ct = cu && W.contracts[cu.id], k = own(CARE, a.kind);
      if (!ct || ct.co !== C.id) throw new GameError('Das ist nicht dein Wartungskunde.');
      if (!k) throw new GameError('Unbekannte Aktion');
      if (ct.careAt != null && ct.careAt + CARE_COOL > W.t) throw new GameError('Du warst gerade erst da. Gib dem Kunden ein paar Tage Ruhe.');
      const cost = k.cost(cu);
      if (C.cash - cost < -2000) throw new GameError('Dafür ist gerade kein Geld da.');
      book(C, 'vert', -cost); ct.careAt = W.t; ct.care = W.t; AW.note(C, 'care');
      let gain = k.sat + (cu.persona === k.likes ? 4 : 0) - (cu.persona === k.dislikes ? 4 : 0);
      ct.sat = Math.min(100, ct.sat + gain);
      if (k.trip) trip(W, C, cu, 'visit');
      pop(W, cu.x, cu.y, 'done', k.name, C, true);
      let extra = '';
      if (a.kind === 'talk') { // Im Jahresgespräch erwähnt der Kunde, was ihn gerade umtreibt
        const s = Object.keys(MANAGED).filter((x) => MANAGED[x].lvl <= C.lvl && msFits(C, cu, x) && !W.managed?.[cu.id]?.[x]).sort((x, y) => msInterest(W, cu, y) - msInterest(W, cu, x))[0];
        if (s && msInterest(W, cu, s) >= 0.38) { extra = ` Nebenbei fällt das Thema ${MANAGED[s].name}. Da scheint Interesse zu sein.`; ct.hint = s; }
      }
      return `${k.name} bei ${cu.name}${cost ? ` (${eur(cost)})` : ''}. ${careLine(C, a.kind)}${extra}`;
    }
    case 'endService': {
      const cu = customer(W, Number(a.customerId)), x = cu && W.managed?.[cu.id] && own(W.managed[cu.id], a.service);
      if (!x || x.co !== C.id || !own(MANAGED, a.service)) throw new GameError('Diesen Dienst betreust du dort nicht.');
      delete W.managed[cu.id][a.service];
      (W.msEnded ||= {})[`${cu.id}:${a.service}:${C.id}`] = W.t + 168;
      const ct = W.contracts[cu.id];
      if (ct && ct.co === C.id) ct.sat = Math.max(0, ct.sat - 5);
      return `${MANAGED[a.service].name} bei ${cu.name} beendet.`;
    }
    case 'setFee': {
      const cid = Number(a.customerId), ct = W.contracts[cid], cu = customer(W, cid);
      if (!ct || ct.co !== C.id) throw new GameError('Das ist nicht dein Wartungskunde.');
      const raw = Number(a.pct);
      if (!Number.isFinite(raw)) throw new GameError('Ungültiger Preis');
      const mf = marketFee(cu), pct = clamp(Math.round(raw / 5) * 5, 70, 150);
      const oldRatio = ct.fee / mf, fee = Math.round((mf * pct) / 100), newRatio = fee / mf;
      if (fee === ct.fee) return null;
      if (newRatio > oldRatio) {
        const before = ct.sat;
        ct.sat = clamp(ct.sat - (newRatio - oldRatio) * 45, 0, 100);
        // Merken, was die Erhöhung wirklich gekostet hat: Wer sie bald zurücknimmt, bekommt nur das zurück
        if (!(ct.feeWin > W.t)) { ct.feeBase = oldRatio; ct.feeDebt = 0; } else ct.feeBase = Math.min(ct.feeBase, oldRatio);
        ct.feeDebt += before - ct.sat; ct.feeWin = W.t + 72;
      } else {
        let gain = (oldRatio - newRatio) * 25;
        if (ct.feeWin > W.t) {
          const back = Math.max(0, oldRatio - Math.max(newRatio, ct.feeBase)) * 25, refund = Math.min(back, ct.feeDebt || 0);
          ct.feeDebt = (ct.feeDebt || 0) - refund; gain += refund - back;
        }
        ct.sat = clamp(ct.sat + gain, 0, 100);
      }
      clog(C, W, `Wartungspreis für ${cu.name} ${fee > ct.fee ? 'erhöht' : 'gesenkt'}: ${eur(fee)} pro Tag. ${cu.name} ${priceFeel(newRatio)}.`, fee > ct.fee ? '' : 'ok');
      ct.fee = fee;
      return `Neuer Preis: ${eur(fee)} pro Tag`;
    }
    case 'decide': {
      const D = (C.decisions || []).find((x) => x.id === Number(a.id));
      if (!D) throw new GameError('Diese Entscheidung ist schon erledigt.');
      if (!(D.options || []).some((o) => o[0] === a.choice)) throw new GameError('Ungültige Wahl');
      decide(C, W, D, a.choice, false);
      return 'Entschieden';
    }
    case 'react': {
      // Emoji-Reaktion auf eine Stadtmeldung, nochmal tippen nimmt sie zurück
      const emo = String(a.emoji || '');
      if (!REACTIONS.includes(emo)) throw new GameError('Diese Reaktion gibt es nicht.');
      const l = W.log.slice(0, 30).find((x) => x.id != null && x.id === Number(a.logId));
      if (!l) throw new GameError('Diese Meldung ist schon zu alt.');
      l.r = l.r || {};
      const ids = l.r[emo] = (Object.hasOwn(l.r, emo) ? l.r[emo] : []).filter((i) => W.companies[i]);
      if (ids.includes(C.id)) { ids.splice(ids.indexOf(C.id), 1); return null; }
      if (Object.values(l.r).filter((x) => x.includes(C.id)).length >= 2) throw new GameError('Zwei Reaktionen pro Meldung reichen.');
      ids.push(C.id);
      // Wer in der Meldung vorkommt, erfährt davon (einmal pro Firma und Meldung)
      l.told = l.told || [];
      for (const F of Object.values(W.companies)) {
        if (F === C || F.bot || !l.text.includes(F.name) || l.told.includes(`${C.id}:${F.id}`)) continue;
        l.told.push(`${C.id}:${F.id}`);
        clog(F, W, `${C.name} reagiert mit ${emo} auf: „${l.text}“`, 'fun');
      }
      return null;
    }
    case 'seen':
      C.seen = { t: W.t, cash: C.cash, rep: C.rep };
      return null;
    default: {
      const r = typeof a?.type === 'string' ? softAct(W, C, a) : undefined;
      if (r !== undefined) return r;
      throw new GameError('Unbekannte Aktion');
    }
  }
}
