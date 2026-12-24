// Projekte und Mitarbeiter: Teams planen, Projekte abschließen, Einstellen, Kündigen, Ehemalige.
// Teil der Spiellogik, zusammengeführt in world.js.
import * as AW from '../awards.js';
import * as YR from '../year.js';
import { endTemp } from './temp.js';
import { JOBS, STAY, REVIEW, BOOMERANG, CAREFUL, TRAITS, SPEC, ROLES, SERVICES, MANAGED, CERTS, LEVELS, BUILDINGS, BRANCH, DISTRICTS, KRITIS, PACKAGES, LVL6, LVL7, RZ, LANDMARKS, LANDMARK, FIBER } from '../data.js';
import { FLAVOR, INCIDENTS, SOFT_BUGS } from '../texts.js';
import { book } from '../finance.js';
import {
  GameError, rnd, ri, pick, fill, spice, eur, clamp, LATE_CUT, SMALL_LOCK_LVL, nextId, cvNote, knownSkill, shownLevel, chron, clog, news, autoFree, onTicketHold,
  holdsTicket, pop, customer, hasCert, q9, adm, certPower, seatFree, fullText, contractsOf, value, softLvl, marketFee, hasIso, rzReady, worldLog, fx, fairSal
} from './core.js';
import { freeLot } from './customers.js';
import { newTicket } from './company.js';
import { msFee } from './market.js';
import { noteSoftware } from './pflege.js';
import { stays, dropServices, lostText } from './wechsel.js';
import { bridgeText } from './boss.js';

// Neue Wartungsverträge nach einem Projekt: Anteil vom üblichen Preis, je nach Angebot (gegrenzt)
export const CT_FEE_MIN = 0.85, CT_FEE_MAX = 1.05;

// ---------- Projekte und Mitarbeiter ----------

// Automatische Einteilung (Richtlinie): Jeder soll dort arbeiten, wo er am meisten schafft.
// - Passende Leute zuerst, die besten (nach dem, was die Firma über sie weiß) auf die dringendsten Projekte.
// - Fachfremde springen nur ein, wenn sonst niemand passt, bald niemand frei wird oder der Termin wackelt.
// - Wird jemand Passendes frei, löst er fachfremde Aushilfen ab. Von Hand eingeteilte Leute bleiben, wo sie sind.
// - Der Servicedesk bleibt bei den Tickets (von Hand geht es weiter).
const fits = (e, P) => SERVICES[P.s].roles.includes(e.role);
export const pace = (e, P) => (fits(e, P) ? 1 : 0.5) * (0.6 + shownLevel(e) * 0.12) * (1 + 0.1 * certPower(e, P.s));
export function planStaff(C, W, quiet) {
  if (!C.pol.autoAssign) return;
  const projs = C.projects.filter((P) => P.done < P.work).sort((a, b) => a.due - b.due);
  if (!projs.length) return;
  const team = (P) => C.staff.filter((e) => e.pid === P.id && !(e.sickUntil > W.t));
  const rate = (P) => team(P).reduce((a, e) => a + pace(e, P), 0);
  // Wer gerade an einem Ticket sitzt, macht es erst fertig
  // Entwickler, die von der Automatik ans eigene Produkt gesetzt wurden, gelten als frei: Kundenprojekte gehen vor
  const onProd = (e) => (e.pid === -1 || e.pid === -2) && e.auto && !(e.sickUntil > W.t) && !e.plan;
  const free = () => C.staff.filter((e) => (autoFree(e, W) || onProd(e)) && e.role !== 'desk' && e.role !== 'sales' && !onTicketHold(e, C, W) && !holdsTicket(e, W));
  // Zertifikate zählen beim Aussuchen deutlich mehr als beim Tempo: Wer für das Thema geschult ist, macht es.
  // Wer ein Zertifikat für ein anderes offenes Projekt hat, auf dem noch niemand Zertifiziertes sitzt, wird dafür aufgespart.
  const certed = (P) => team(P).some((x) => certPower(x, P.s) > 0);
  const neededElsewhere = (e, P) => projs.some((Q) => Q !== P && fits(e, Q) && certPower(e, Q.s) > certPower(e, P.s) && !certed(Q));
  const score = (e, P) => pace(e, P) + certPower(e, P.s) - (neededElsewhere(e, P) ? 0.6 : 0);
  const best = (list, P) => list.sort((a, b) => score(b, P) - score(a, P))[0];
  const notes = [];
  const put = (e, P, out) => { e.pid = P.id; e.auto = true; notes.push(out ? `${e.name} löst ${out.name} bei ${customer(W, P.c).name} ab` : `${e.name} arbeitet jetzt an ${customer(W, P.c).name}`); };
  // 1. Passende freie Leute lösen fachfremde Aushilfen ab
  for (const P of projs) for (const e of team(P)) {
    if (!e.auto || fits(e, P)) continue;
    const f = best(free().filter((x) => fits(x, P)), P);
    if (f) { e.pid = 0; e.auto = false; put(f, P, e); }
  }
  // 1b. Freie Leute mit passendem Zertifikat lösen Kollegen ohne Zertifikat ab
  for (const P of projs) for (const e of team(P)) {
    if (!e.auto || certPower(e, P.s) > 0 || !fits(e, P)) continue;
    const f = best(free().filter((x) => fits(x, P) && certPower(x, P.s) > 0 && !neededElsewhere(x, P)), P);
    if (f) { e.pid = 0; e.auto = false; put(f, P, e); }
  }
  // 1c. Zertifizierte, deren Zertifikat im eigenen Projekt nichts bringt, wechseln zu einem Projekt, das es braucht.
  // Nur wenn im alten Projekt noch jemand weiterarbeitet.
  for (const P of projs) {
    if (certed(P)) continue;
    const size = P.big ? 4 : P.work > 20 ? 3 : 2;
    const cand = projs.filter((Q) => Q !== P && team(Q).length > 1).flatMap((Q) => team(Q)
      .filter((e) => e.auto && fits(e, P) && certPower(e, P.s) > 0 && certPower(e, Q.s) === 0));
    const e = best(cand, P);
    if (!e) continue;
    if (team(P).length >= size) {
      const out = team(P).find((x) => x.auto && certPower(x, P.s) === 0);
      if (!out) continue;
      out.pid = 0; out.auto = false;
    }
    e.pid = P.id; notes.push(`${e.name} wechselt zu ${customer(W, P.c).name}, dort hilft das Zertifikat`);
  }
  // 2. Wer fachfremd aushilft, wechselt zu einem Projekt aus seinem Fach, wenn dort noch Leute fehlen
  for (const P of projs) {
    const size = P.big ? 4 : P.work > 20 ? 3 : 2;
    for (const Q of projs) {
      if (Q === P) continue;
      for (const e of team(Q)) {
        if (team(P).length >= size) break;
        if (!e.auto || fits(e, Q) || !fits(e, P)) continue;
        e.pid = P.id; notes.push(`${e.name} wechselt zu ${customer(W, P.c).name}, das passt besser`);
      }
    }
  }
  // 2b. Freie Zertifizierte zuerst zu den Projekten, die ihr Thema brauchen
  for (const P of projs) {
    const size = P.big ? 4 : P.work > 20 ? 3 : 2;
    if (certed(P) || team(P).length >= size) continue;
    const f = best(free().filter((x) => fits(x, P) && certPower(x, P.s) > 0), P);
    if (f) put(f, P);
  }
  // 3. Projekte nach Dringlichkeit besetzen
  for (const P of projs) {
    const size = P.big ? 4 : P.work > 20 ? 3 : 2;
    while (team(P).length < size) {
      const left = P.work - P.done, hours = P.due - W.t;
      let f = best(free().filter((x) => fits(x, P)), P);
      if (!f) {
        const r = rate(P);
        const atRisk = r ? left / r > hours : true;
        if (team(P).length && !atRisk) break; // läuft, keine Not für Fachfremde
        // Wird jemand Passendes bald frei und reicht die Zeit dann noch, lieber warten
        const soon = C.projects.some((Q) => Q !== P && team(Q).some((x) => fits(x, P)) && (Q.work - Q.done) / Math.max(0.1, rate(Q)) < 6);
        const typical = 0.6 + 4 * 0.12;
        if (soon && left / typical + 6 < hours) break;
        f = best(free(), P);
      }
      if (!f) break;
      put(f, P);
    }
  }
  if (notes.length && !quiet && !C.bot) clog(C, W, `Richtlinie: ${notes.join(', ')}.`, 'auto');
}

export function finishProject(C, W, P) {
  const sv = SERVICES[P.s], cu = customer(W, P.c), team = C.staff.filter((e) => e.pid === P.id);
  const qual = team.length ? team.reduce((a, e) => a + e.skill, 0) / team.length / 10 : 0.3;
  // Kundenflüsterer und Perfektionisten im Team: der Kunde ist hinterher zufriedener
  // Paket und Entscheidungen während des Projekts wirken auf Zufriedenheit und Ruf
  const PK = PACKAGES[P.pkg] || PACKAGES.premium;
  const charm = (team.some((e) => e.trait === 'fluesterer' || e.trait === 'perfektionist') ? 10 : 0) + PK.sat + (P.hw ? 8 : 0) + (P.fix ? 8 : 0) - (P.subBad ? 10 : 0);
  const gain = Math.round(sv.rep * (0.6 + qual) * (P.late ? 0.4 : 1) * PK.rep * (P.hw ? 1.15 : 1) * (C.lvl === 1 ? STARTER_REP : 1));
  // Offene Entscheidungen zu diesem Projekt haben sich mit der Abgabe erledigt
  if (C.decisions) C.decisions = C.decisions.filter((D) => D.p !== P.id);
  const rest = P.price * (P.late ? 0.7 - LATE_CUT : 0.7); // Verspätung: der Kunde behält einen Teil ein
  book(C, 'proj', rest); C.earned += rest; C.rep += gain; C.done++;
  W.boom = (W.boom || 0) + 1; // die Stadt wächst mit der Arbeit aller Firmen
  if (cu.kind === 'school' || P.big?.id === 'schule') AW.note(C, 'doneSchool');
  (C.refs ||= {})[cu.d] = (C.refs[cu.d] || 0) + (P.big ? Math.min(3, P.big.n) : 1); // Referenz für größere Kunden
  team.forEach((e) => { e.pid = 0; e.mot = Math.min(100, e.mot + 5); });
  C.projects = C.projects.filter((x) => x !== P);
  W.busyUntil[P.c] = W.t + ri(2, 6);
  // Neuer Vertrag: üblicher Wartungspreis dieses Kunden, etwas günstiger oder teurer je nach Angebot im Projekt.
  // Früher hing er am Projektpreis, dadurch landeten kleine Aufträge weit unter und große knapp über dem Marktpreis.
  const old = W.contracts[P.c], fee = Math.max(5, Math.round((marketFee(cu) * clamp((P.pct ?? 100) / 100, CT_FEE_MIN, CT_FEE_MAX)) / 5) * 5);
  const prev = old && old.co !== C.id ? W.companies[old.co] : null, keep = !!prev && stays(W, C, old), taken = [];
  if (keep) {
    // Der Kunde ist mit seinem Dienstleister zufrieden: Der Auftrag ist bezahlt, die Wartung bleibt, wo sie ist
    clog(C, W, `${cu.name} ist zufrieden mit ${prev.name} und bleibt mit der Wartung dort.`);
    clog(prev, W, `${C.name} hat bei ${cu.name} einen Auftrag erledigt (${sv.name}). ${old.full ? 'Als Komplettkunde bleibt er bei dir, mit allem.' : 'Der Kunde ist zufrieden mit dir und bleibt mit der Wartung bei dir.'}`, 'ok');
  } else if (!old || old.co !== C.id) {
    W.contracts[P.c] = { co: C.id, fee, sat: Math.min(100, Math.max(20, (P.late ? 55 : 80) + charm)), since: W.t };
    const nCt = contractsOf(W, C.id).length;
    if ([1, 10, 25, 50].includes(nCt) && nCt > (C.ctMile || 0)) { C.ctMile = nCt; chron(C, W, '📄', nCt === 1 ? `Erster Wartungsvertrag: ${cu.name}` : `${nCt} Wartungskunden`); }
    if (cu.corp != null) chron(C, W, '🏢', `Konzern als Kunde gewonnen: ${cu.name}`);
    AW.note(C, 'ctNew'); if (cu.services.includes('datev')) AW.note(C, 'ctKanzlei'); if (cu.corp != null) AW.note(C, 'corpWon');
    clog(C, W, `${cu.name} schließt einen Wartungsvertrag ab: +${eur(fee)} pro Tag${prev ? `, vorher bei ${prev.name}` : ''}.${spice(FLAVOR.contractNew, 0.35)}`, 'ok');
    if (prev) {
      YR.noteFlop(prev, W, old.fee * 30, `${cu.name} ist zu ${C.name} gewechselt.`);
      pop(W, cu.x, cu.y, 'warn', `Wechselt zu ${C.name}`, prev);
      news(W, 'takeover', { g: C.name, c: cu.name, f: prev.name });
    }
  } else {
    // Bestehender Vertrag: Preis bleibt, wie der Spieler ihn eingestellt hat (früher sprang er hier auf den Projektwert und der Regler wanderte nach oben)
    old.sat = Math.max(0, Math.min(100, old.sat + (P.late ? 0 : 15) + charm)); old.care = W.t; // ein Projekt vor Ort zählt als Kontakt
  }
  pop(W, cu.x, cu.y, 'done', 'Fertig', C);
  pop(W, C.x, C.y, 'money', `+${eur(rest)}`, C, true);
  // Software: Manchmal zeigt sich nach der Abgabe noch ein Fehler, der Kunde meldet ihn als Ticket
  if (sv.soft) {
    // Frickler im Team: mehr Fehler nach der Abgabe, nach dem Code-Review-Training deutlich weniger
    const fr = Math.max(0, ...team.filter((e) => e.trait === 'frickler').map((e) => (e.review ? REVIEW.ticket : 0.25))), au = team.some((e) => e.trait === 'aufraeumer');
    if (rnd() < 0.3 + fr - (au ? 0.15 : 0) - qual * 0.15) newTicket(W, C, cu, pick(SOFT_BUGS));
  }
  // Übersehenes Zusatzproblem: meldet sich manchmal nach der Abgabe als Ticket
  if (P.flaw && rnd() < 0.5) { newTicket(W, C, cu, P.flaw); const ct = W.contracts[P.c]; if (ct?.co === C.id) ct.sat = Math.max(0, ct.sat - 6); }
  if (!keep || !old.full) msFromProject(C, W, cu, sv, PK.ms, prev, keep, taken);
  // Alles in einer Meldung: Vertrag, Dienst aus dem Auftrag und was der Kunde sonst noch mitnimmt
  if (prev && !keep) clog(prev, W, `${cu.name} hat den Wartungsvertrag gekündigt und ist zu ${C.name} gewechselt. ${C.name} hat dort gerade einen Auftrag erledigt (${sv.name})${old.sat < STAY.from ? ', und mit dir war der Kunde nicht mehr zufrieden' : ' und den Kunden damit überzeugt'}.${lostText([...taken, ...dropServices(W, cu, prev)])}${spice(FLAVOR.contractLost, 0.4)}`, 'ko');
  if (sv.soft) noteSoftware(C, W, cu, P);
  if (sv.lm) buildLandmark(C, W, P.s);
  clog(C, W, `Fertig: ${sv.name}${P.pkg && P.pkg !== 'premium' ? ` (${PK.name})` : ''} für ${cu.name}. Restzahlung ${eur(rest)}${P.late ? ' (der Kunde behält wegen der Verspätung etwas ein)' : ''}, der Ruf steigt${P.late ? ' nur ein bisschen' : ''}.${spice(FLAVOR.done, 0.55)}`, 'ok');
}

// Wahrzeichen: steht nach dem fertigen Auftrag für immer auf der Karte, in der Farbe der Firma
export function buildLandmark(C, W, k) {
  const L = LANDMARKS[k];
  if (!L || (W.landmarks || []).some((x) => x.k === k)) return;
  let lot = null;
  for (const d of LANDMARK.d) if (DISTRICTS[d] && (lot = freeLot(W, d))) break;
  (W.landmarks ||= []).push({ k, co: C.id, x: lot ? lot[0] : null, y: lot ? lot[1] : null, t: W.t });
  C.rep += 50; AW.note(C, 'landmark');
  chron(C, W, L.icon, `Wahrzeichen gebaut: ${L.name} (${SERVICES[k].name})`);
  clog(C, W, `${L.icon} Ein Wahrzeichen für Funkelfurt! ${L.text} Es steht ab jetzt für immer auf der Karte, und die ganze Stadt weiß, wer es gebaut hat. Bei Anfragen hast du dadurch einen kleinen Vorteil.`, 'ok');
  worldLog(W, `${L.icon} ${C.name} hat ein Wahrzeichen für die Stadt gebaut: ${SERVICES[k].name}. Der Bürgermeister hat ein Band durchgeschnitten und eine Rede gehalten, die etwas zu lang war.`, 'landmark');
  if (lot) { pop(W, lot[0], lot[1], 'build', L.name, C); fx(W, { type: 'pop', x: lot[0], y: lot[1], icon: 'star', text: L.name, color: C.color, firm: C.id }); }
  adm(W, 'auftrag', `Wahrzeichen ${L.name} für ${C.name} ${lot ? `bei ${lot[0]},${lot[1]}` : 'ohne freien Platz'}`, C.id);
}

// Was ein Projekt einrichtet, betreut die Firma danach als Managed Service weiter (z. B. Backup → Managed Backup)
// Komplettpaket: Backup und Monitoring kommen zusätzlich dazu
// prev = bisheriger Dienstleister, keep = der Kunde bleibt bei ihm (dann behält er auch seine Dienste), taken sammelt, was er verliert
function msFromProject(C, W, cu, sv, extra = [], prev = null, keep = false, taken = []) {
  const got = [], later = [];
  for (const s of [...new Set([...(sv.ms || []), ...extra])]) {
    const M = MANAGED[s], cur = W.managed?.[cu.id]?.[s];
    if (!M || cur?.co === C.id || (keep && cur?.co === prev.id)) continue;
    if (got.length >= 1 + extra.length) break; // höchstens ein Dienst pro Projekt (Komplettpaket: mehr)
    if (M.lvl > C.lvl || (M.rz && !rzReady(C)) || !C.staff.some((e) => M.roles.includes(e.role))) { later.push(M.name); continue; }
    const H = cur && W.companies[cur.co], fee = msFee(cu, s);
    ((W.managed ||= {})[cu.id] ||= {})[s] = { co: C.id, fee, sat: 80, since: W.t }; AW.note(C, 'msSold');
    if (H && H === prev) taken.push(M.name);
    else if (H && H !== C) clog(H, W, `${cu.name} hat ${M.name} gekündigt: ${C.name} hat das neu eingerichtet und betreut es jetzt.`, 'ko');
    got.push(`${M.icon} ${M.name} (${eur(fee)} pro Tag)`);
  }
  if (got.length) clog(C, W, `${cu.name}: Was ihr eingerichtet habt, betreut ihr jetzt weiter. Neu im Vertrag: ${got.join(', ')}.`, 'ok');
  else if (later.length && !C.bot) clog(C, W, `${cu.name} hätte ${later.join(' und ')} gern gleich mit dazu gehabt. Dafür fehlt dir noch die Stufe oder die passende Person.`);
}
// Stufe 6: mindestens ein Konzern als Wartungskunde
export const corpClient = (W, C) => contractsOf(W, C.id).some(([cid]) => customer(W, Number(cid))?.corp != null);
export const STARTER_REP = 1.5; // Auf Stufe 1 spricht sich gute Arbeit im Dorf schnell herum
export const LVL2_REP = 60; // Stufe 2 kommt schnell, damit der Anfang nicht zäh wird
export function checkLevel(C, W) {
  const fees = contractsOf(W, C.id).length;
  let nl = C.lvl;
  if (C.lvl === 1 && C.rep >= LVL2_REP && C.done >= 5) nl = 2;
  else if (C.lvl === 2 && C.rep >= 400 && C.earned >= 20000) nl = 3;
  else if (C.lvl === 3 && C.rep >= 1500 && fees >= 10) nl = 4;
  else if (C.lvl === 4 && C.rep >= 3000 && value(C, W) >= 1500000) nl = 5;
  else if (C.lvl === 5 && !C.bot && C.rep >= LVL6.rep && hasIso(C) && corpClient(W, C) && value(C, W) >= LVL6.value) nl = 6; // Computer-Firmen bleiben auf Stufe 5
  else if (C.lvl === 6 && !C.bot && C.rep >= LVL7.rep && value(C, W) >= LVL7.value) nl = 7;
  else if (C.lvl >= 7 && !C.bot) {
    const next = LEVELS[C.lvl + 1];
    if (next && C.rep >= next.rep && value(C, W) >= next.value) nl++;
  }
  if (nl > C.lvl) {
    adm(W, 'stufe', `${C.name} steigt auf Stufe ${nl}`, C.id);
    C.lvl = nl;
    const unlocked = Object.entries(DISTRICTS).filter(([k, d]) => d.lvl === nl && k !== 'doerfer').map(([, d]) => d.name);
    const sv = Object.values(SERVICES).filter((s) => s.lvl === nl && !s.venue && !s.corp && (!s.soft || softLvl(C))).map((s) => s.name);
    const nb = BUILDINGS.find((b) => b && b.lvl === nl);
    const parts = [];
    if (unlocked.length) parts.push(`Neuer Stadtteil: ${unlocked.join(', ')}.`);
    if (sv.length) parts.push(`Neue Leistungen: ${sv.join(', ')}.`);
    if (nb) parts.push(`Du kannst deinen Firmensitz jetzt ${nb.zu} ${nb.name} ausbauen (Tab Firma).`);
    if (nl === 3 || nl === SMALL_LOCK_LVL) parts.push(`Kleine Aufträge ${nl === 3 ? 'im Dorf und im Weiler' : 'in Kleinstadt, Vorstadt und Altstadt'} gehen ab jetzt an kleinere Firmen. Deine Wartungskunden dort behältst du.`);
    if (nl === BRANCH.lvl) parts.push('Außerdem kannst du Niederlassungen in anderen Stadtteilen eröffnen.');
    if (nl === FIBER.lvl) parts.push('In den Dörfern im Umland wartet man auf Glasfaser: Mit dem Firmenzertifikat Netzbetreiber legst du die Leitung und holst dir dort neue Kunden (Bereich Firma).');
    if (nl === SPEC.lvl && !C.bot) parts.push('Und du kannst deine Firma spezialisieren: Security, Managed Services, Software, Systemhaus oder Internetanbieter (Bereich Firma).');
    if (nl === RZ.lvl) parts.push(`Du kannst ein eigenes ${RZ.name} bauen und deinen Campus mit Extras ausstatten (Bereich Firma).`);
    if (nl === LANDMARK.lvl) parts.push('Jetzt darfst du bei den Wahrzeichen der Stadt mitbieten: Das Rathaus schreibt ab und zu riesige Vorhaben aus, und wer eins baut, steht damit für immer auf der Karte.');
    chron(C, W, '⭐', `Aufgestiegen zu Stufe ${nl}: ${LEVELS[nl].name}`);
    clog(C, W, `Aufgestiegen: ${LEVELS[nl].name}! ${parts.join(' ')}${spice(FLAVOR.levelUp, 0.6)}`, 'ok');
    news(W, 'level', { f: C.name, l: LEVELS[nl].name });
    pop(W, C.x, C.y, 'star', LEVELS[nl].name, C);
  }
}

export function hire(C, W, a) {
  if (!seatFree(C, a.role)) throw new GameError(fullText(C, a.role));
  if (C.cash < 0) throw new GameError('Mit negativem Kontostand kannst du niemanden einstellen.');
  if (C.bridge) throw new GameError(bridgeText(C, W));
  if (a.role === 'dev' && !softLvl(C)) throw new GameError('Für Entwickler brauchst du erst eine Softwarebude (Bereich Firma).');
  W.apps = W.apps.filter((x) => x !== a);
  (W.appGaps ||= []).push({ role: a.role, at: W.t + ri(...JOBS.gap) }); // Nachfolger lässt auf sich warten (stepJobs)
  const e = { ...a, pid: 0, mot: 85 };
  delete e.until;
  C.staff.push(e);
  e.worked = 0; e.hiredAt = W.t;
  if (!C.firstHire) { C.firstHire = true; chron(C, W, '👋', `Erste Einstellung: ${e.name}`); }
  if (e.boom?.co === C.id) { if (e.boom.skill) e.worked = 24; if (e.boom.trait) e.traitKnown = true; }
  delete e.boom;
  pop(W, C.x, C.y, 'hire', e.name, C);
  AW.note(C, 'hire');
  clog(C, W, `${e.name} (${ROLES[e.role]}, ${knownSkill(e).text}) ist neu im Team. In den ersten 48 Spielstunden ist Probezeit: Kündigen kostet dann keine Abfindung.${spice(FLAVOR.hire, 0.4)}`, 'ok');
  return e;
}

// Ein Katastrophen-Mitarbeiter richtet beim Kunden Schaden an
export function incident(C, W, e, P) {
  const cu = customer(W, P.c), I = pick(INCIDENTS);
  const cost = Math.round((I.cost || 0) + (I.costShare || 0) * P.price);
  book(C, 'schad', -cost);
  YR.noteFlop(C, W, cost + I.rep * 50, `${fill(I.text, { n: e.name, c: cu.name })}`);
  C.rep = Math.max(0, C.rep - I.rep);
  const ct = W.contracts[P.c];
  if (ct && ct.co === C.id) ct.sat = Math.max(0, ct.sat - I.sat * q9(C));
  if (I.reset) P.done = 0;
  P.trouble = (P.trouble || 0) + 1;
  pop(W, cu.x, cu.y, 'warn', 'Ärger beim Kunden!', C);
  AW.note(C, 'incident');
  C.incN = (C.incN || 0) + 1; // für das Überwachungsaudit
  const first = !e.traitKnown;
  e.traitKnown = true;
  clog(C, W, `${fill(I.text, { n: e.name, c: cu.name })} Der Ruf leidet${cost ? `, Schaden ${eur(cost)}` : ''}.${first ? ` Mit ${e.name} stimmt etwas nicht. Überleg dir, ob du ${e.name} behalten willst.` : ''}`, 'ko');
  if (I.rep >= 20) news(W, 'trouble', { c: cu.name, f: C.name });
}

export function certLoss(C, W, e) {
  const lost = (e.certs || []).filter((k) => !hasCert(C, k));
  if (lost.length && !C.bot) clog(C, W, `Mit ${e.name} ist auch das Zertifikat weg: ${lost.map((k) => CERTS[k].name).join(', ')}.`, 'ko');
  if (C.iso && lost.includes(KRITIS.cert.staff) && !C.bot) clog(C, W, `Damit ruht auch dein ${KRITIS.cert.name}: Kunden aus der kritischen Infrastruktur nehmen erst wieder Angebote an, wenn jemand im Team das ${CERTS[KRITIS.cert.staff].name} hat.`, 'ko');
}
export function leave(C, W, e, why) {
  if (e.temp) { endTemp(C, W, e, true); return; } // Leihkraft geht zurück zur Zeitarbeitsfirma
  C.staff = C.staff.filter((x) => x !== e);
  if (e.plan) book(C, 'schul', e.plan.cost); // vorgemerkte Schulung wird erstattet
  certLoss(C, W, e);
  const sal = fairSal(e); // Azubis gehen mit normalem Gehalt auf den Arbeitsmarkt
  const a = { ...e, sal, pid: 0, mot: 70, until: W.t + 36, traitKnown: false, worked: 0, note: cvNote(W, e.trait, e.role) };
  delete a.sickUntil; delete a.trainUntil; delete a.trainCert; delete a.trainCare; delete a.trainReview; delete a.trainTempo; delete a.bond; delete a.azubi; delete a.busyUntil; delete a.lowSince; delete a.hiredAt; delete a.plan;
  W.apps.push(a); // landet auf dem Arbeitsmarkt, andere Firmen können zugreifen
  rememberAlumnus(C, W, e);
  pop(W, C.x, C.y, 'quit', e.name, C);
  clog(C, W, `${why}${spice(FLAVOR.quit, 0.35)}`, 'ko');
}

// Rückkehrer haben sich in der Zwischenzeit manchmal gebessert: Die schlechte Eigenschaft wirkt schwächer oder ist weg.
// Gibt die Sätze für die Bewerberkarte zurück.
export function boomerBetter(a, r = rnd) {
  if (!a.trait || TRAITS[a.trait]?.good || r() >= BOOMERANG.better) return [];
  if (a.trait === 'katastrophe') {
    if ((a.care || 0) >= CAREFUL.factor.length - 1) return [];
    a.care = (a.care || 0) + 1;
    return ['Hat inzwischen ein Sorgfaltstraining gemacht.'];
  }
  if (a.trait === 'frickler') {
    if (a.review) return [];
    a.review = true;
    return ['Lässt den eigenen Code inzwischen von anderen prüfen.'];
  }
  if (a.trait === 'plaudertasche') {
    if (a.calm) return [];
    a.calm = true;
    return ['Ist ruhiger geworden und will diesmal bleiben.'];
  }
  a.trait = null; // z. B. Gemütlich: ganz weg
  return ['Hat sich einen ordentlichen Ruck gegeben und wirkt deutlich flotter als früher.'];
}
// Manche haben sich weitergebildet: eine Stufe mehr oder ein neues Zertifikat, das zur Rolle passt
export function boomerLearned(a, r = rnd) {
  if (r() >= BOOMERANG.learn) return [];
  const opts = Object.entries(CERTS).filter(([k, c]) => c.roles.includes(a.role) && !(a.certs || []).includes(k) && (!c.need || (a.certs || []).includes(c.need)));
  if (opts.length && (a.skill >= 10 || r() < 0.5)) {
    const [k, c] = pick(opts);
    a.certs = [...(a.certs || []), k];
    return [`Hat sich weitergebildet und inzwischen das ${c.name}.`];
  }
  if (a.skill >= 10) return [];
  a.skill += 1; a.claimed = Math.max(a.claimed ?? 0, a.skill);
  return ['Hat sich weitergebildet und ist eine Stufe besser als früher.'];
}

// Bumerang: Wer gegangen ist, bewirbt sich manchmal ein paar Spieltage später wieder.
// Die alte Firma weiß dann schon, was die Person kann.
const ALUMNI_MAX = 40;
function rememberAlumnus(C, W, e) {
  if (C.bot || rnd() > 0.5) return;
  const p = { ...e, sal: fairSal(e) };
  for (const k of ['pid', 'sickUntil', 'trainUntil', 'trainCert', 'trainCare', 'trainReview', 'trainTempo', 'bond', 'azubi', 'busyUntil', 'lowSince', 'hiredAt', 'plan', 'auto', 'ticketHold', 'askedAt', 'until', 'note', 'boom', 'worked', 'traitKnown']) delete p[k];
  (W.alumni ||= []).push({ p, co: C.id, coName: C.name, knew: { skill: e.worked == null || e.worked >= 24, trait: !!e.traitKnown }, at: W.t + ri(96, 240) });
  if (W.alumni.length > ALUMNI_MAX) W.alumni.splice(0, W.alumni.length - ALUMNI_MAX);
}
export function stepAlumni(W) {
  if (!W.alumni?.length) return;
  const employed = (id) => Object.values(W.companies).some((F) => F.staff.some((x) => x.id === id)) || W.apps.some((x) => x.id === id);
  for (const A of [...W.alumni]) {
    if (W.t < A.at) continue;
    W.alumni = W.alumni.filter((x) => x !== A);
    if (employed(A.p.id) || !W.companies[A.co]) continue;
    const a = { ...A.p, id: nextId(W), pid: 0, mot: 80, xp: A.p.xp || 0, worked: 0, traitKnown: false, until: W.t + ri(48, 72),
      sal: Math.round((A.p.sal * (1 + ri(0, 15) / 100)) / 10) * 10,
      boom: { co: A.co, skill: A.knew.skill, trait: A.knew.trait },
      note: `War früher bei ${A.coName}. ${pick(FLAVOR.boomerang)}` };
    const news = [...boomerBetter(a), ...boomerLearned(a)];
    if (news.length) a.note = `War früher bei ${A.coName}. ${news.join(' ')}`;
    W.apps.push(a);
    const C = W.companies[A.co];
    clog(C, W, `${a.name} hat sich wieder bei dir beworben. Schau unter Team bei den Bewerbern.`);
  }
}
