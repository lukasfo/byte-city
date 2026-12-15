// Chefsachen (Entscheidungen mit Frist) und Hausbank.
// Teil der Spiellogik, zusammengeführt in world.js.
import * as AW from '../awards.js';
import { SPEEDS } from '../data.js';
import { FLAVOR } from '../texts.js';
import { book } from '../finance.js';
import {
  GameError, rnd, ri, pick, fill, clamp, eur, SAL_BASE, SAL_STEP, nextId, shownLevel, clog, fx, baseFor, pop, freeStaff, customer, q9,
  contractsOf, value, adm
} from './core.js';
import { msBy, msHas } from './market.js';
import { leave } from './staff.js';
import { decideProd } from './software.js';

// ---------- Chefsachen: Entscheidungen mit Frist ----------
// Diese Dinge erledigt keine Richtlinie. Wer nicht rechtzeitig entscheidet, bekommt die Standard-Antwort.

export const REACTIONS = ['🎉', '👏', '😂', '😏', '😬'];
const DECISION_HOURS = 16;
// Frist mindestens etwa 12 echte Stunden (höchstens 3 Spieltage), damit eine Nacht offline nicht automatisch zur Standard-Antwort führt
const MIN_REAL_SEC = 12 * 3600;
function deadline(W, hours) {
  const sph = SPEEDS[W.speed]?.secPerHour || 3600;
  return W.t + Math.max(hours, Math.min(72, MIN_REAL_SEC / sph));
}

function makeDecision(C, W) {
  const kinds = [];
  const veterans = C.staff.filter((e) => !e.founder && (e.worked ?? 99) >= 24);
  // Gehaltswünsche und Abwerbeversuche höchstens alle paar Tage pro Person
  // Wer schon gut verdient (gemessen an der eigenen Stufe), fragt nicht nach mehr
  const calm = veterans.filter((e) => !(e.askedAt > W.t - 120) && e.sal < (SAL_BASE + SAL_STEP * e.skill) * 1.2);
  if (calm.length) kinds.push('raise');
  if (calm.some((e) => shownLevel(e) >= 4)) kinds.push('headhunter');
  if (C.projects.some((P) => P.done < P.work * 0.6 && !P.extra)) kinds.push('extra');
  if (contractsOf(W, C.id).length) kinds.push('emergency');
  // Mitarbeiter-Geschichten
  const sad = veterans.filter((e) => e.mot < 40 && !(e.askedAt > W.t - 96));
  if (sad.length) kinds.push('quitwish', 'quitwish');
  const learners = veterans.filter((e) => !(e.askedAt > W.t - 168) && !e.pid && !e.training && !e.plan && e.skill < 10);
  if (learners.length && C.cash > 1500) kinds.push('course');
  const all = C.staff.filter((e) => !e.founder && !(e.askedAt > W.t - 168) && !e.sick);
  if (all.length) kinds.push('crisis');
  if (!kinds.length) return null;
  const kind = pick(kinds);
  const D = { id: nextId(W), kind, until: deadline(W, DECISION_HOURS) };
  if (kind === 'raise') {
    const e = pick(calm), amount = Math.max(20, Math.round((e.sal * 0.12) / 10) * 10);
    e.askedAt = W.t;
    Object.assign(D, { e: e.id, amount, text: `${e.name} möchte ${eur(amount)} mehr Gehalt pro Tag. ${pick(FLAVOR.raise)}`,
      options: [['yes', `Gehalt erhöhen (+${eur(amount)} pro Tag)`], ['no', 'Ablehnen']], def: 'no' });
  } else if (kind === 'headhunter') {
    const pool = calm.filter((x) => shownLevel(x) >= 4), chatty = pool.filter((x) => x.trait === 'plaudertasche');
    const e = chatty.length && rnd() < 0.6 ? pick(chatty) : pick(pool), amount = Math.max(40, Math.round((e.sal * 0.2) / 10) * 10);
    e.askedAt = W.t;
    const rival = pick(Object.values(W.companies).filter((x) => x !== C)) || { name: 'eine Firma aus der Nachbarstadt' };
    Object.assign(D, { e: e.id, amount, text: `${rival.name} will ${e.name} abwerben. Halten kostet ${eur(amount)} mehr Gehalt pro Tag.`,
      options: [['yes', `Gegenangebot (+${eur(amount)} pro Tag)`], ['no', `${e.name} gehen lassen`]], def: 'no' });
  } else if (kind === 'extra') {
    const P = pick(C.projects.filter((x) => x.done < x.work * 0.6 && !x.extra)), cu = customer(W, P.c), add = Math.round((P.price * 0.3) / 10) * 10;
    Object.assign(D, { p: P.id, amount: add, text: `${rnd() < 0.6 ? fill(pick(FLAVOR.extra), { c: cu.name }) : `${cu.name} hat einen Zusatzwunsch zum laufenden Projekt.`} Das bringt ${eur(add)} mehr, dafür etwa 40 % mehr Arbeit. Die Abgabefrist verlängert sich nur ein wenig.`,
      options: [['yes', `Annehmen (+${eur(add)})`], ['no', 'Ablehnen']], def: 'no' });
  } else if (kind === 'quitwish') {
    const e = pick(sad), amount = Math.max(30, Math.round((e.sal * 0.15) / 10) * 10);
    e.askedAt = W.t;
    Object.assign(D, { e: e.id, amount, text: fill(pick(FLAVOR.quitwish), { n: e.name }),
      options: [['talk', 'Ehrliches Gespräch (kostet nichts, klappt nicht immer)'], ['yes', `Mehr Gehalt (+${eur(amount)} pro Tag)`], ['no', `${e.name} gehen lassen`]], def: 'no' });
  } else if (kind === 'course') {
    const e = pick(learners), amount = ri(4, 9) * 100;
    e.askedAt = W.t;
    Object.assign(D, { e: e.id, amount, text: `${fill(pick(FLAVOR.course), { n: e.name })} Kostet ${eur(amount)} und einen Tag Abwesenheit.`,
      options: [['yes', `Bezahlen (${eur(amount)})`], ['no', 'Lieber nicht']], def: 'no' });
  } else if (kind === 'crisis') {
    const e = pick(all);
    e.askedAt = W.t;
    Object.assign(D, { e: e.id, until: deadline(W, 8), text: fill(pick(FLAVOR.crisis), { n: e.name }),
      options: [['yes', 'Frei geben'], ['no', 'Geht gerade nicht']], def: 'no' });
  } else {
    const [cid] = pick(contractsOf(W, C.id)), cu = customer(W, Number(cid));
    if (W.managed?.[cid]?.sla?.co === C.id) { const ct = W.contracts[cid]; ct.sat = Math.min(100, ct.sat + 5); clog(C, W, `Notfall bei ${cu.name}, mitten in der Nacht. Dein SLA-Team hat es erledigt, bevor der Kunde richtig wach war.`, 'auto'); return null; }
    if (msHas(W, cid, 'patch') && rnd() < 0.5) return null; // Monitoring hat das Problem früh erkannt
    Object.assign(D, { c: Number(cid), until: deadline(W, 6), text: `${fill(pick(FLAVOR.emergency), { c: cu.name })} Schickst du sofort jemanden hin (3 Stunden)?`,
      options: [['yes', 'Sofort jemanden schicken'], ['no', 'Später kümmern (Kunde wird sauer)']], def: 'no' });
  }
  return D;
}

export function decide(C, W, D, choice, auto) {
  C.decisions = C.decisions.filter((x) => x !== D);
  const pre = auto ? 'Keine Entscheidung getroffen: ' : '';
  const e = D.e && C.staff.find((x) => x.id === D.e);
  if (D.kind === 'prodwish') {
    try { decideProd(C, W, D, choice, auto); } catch (err) { C.decisions.push(D); throw err; }
  } else if (D.kind === 'raise' && e) {
    if (choice === 'yes') { e.sal += D.amount; e.mot = Math.min(100, e.mot + 20); clog(C, W, `${e.name} freut sich über die Gehaltserhöhung.`, 'ok'); }
    else { e.mot = Math.max(0, e.mot - 25); clog(C, W, `${pre}${e.name} bekommt keine Gehaltserhöhung und ist ziemlich enttäuscht.`, 'ko'); }
  } else if (D.kind === 'headhunter' && e) {
    if (choice === 'yes') { e.sal += D.amount; e.mot = Math.min(100, e.mot + 10); clog(C, W, `${e.name} bleibt dank Gegenangebot.`, 'ok'); }
    else { e.pid = 0; leave(C, W, e, `${pre}${e.name} hat gekündigt und ist weg.`); }
  } else if (D.kind === 'quitwish' && e) {
    if (choice === 'yes') { e.sal += D.amount; e.mot = Math.min(100, e.mot + 30); clog(C, W, `${e.name} bleibt. Mit mehr Gehalt sieht die Welt gleich freundlicher aus.`, 'ok'); }
    else if (choice === 'talk' && rnd() < 0.35 + e.mot / 100 + (C.rooms?.kueche ? 0.1 : 0)) { e.mot = Math.min(100, e.mot + 25); clog(C, W, `Das Gespräch mit ${e.name} hat gutgetan. ${e.name} bleibt und hat wieder Lust.`, 'ok'); AW.note(C, 'talkSaved'); }
    else { e.pid = 0; leave(C, W, e, `${pre}${choice === 'talk' ? `Das Gespräch hat nichts mehr geändert. ` : ''}${e.name} hat gekündigt und räumt den Schreibtisch.`); }
  } else if (D.kind === 'course' && e) {
    if (choice === 'yes') {
      book(C, 'schul', -D.amount); e.busyUntil = W.t + 24; e.mot = Math.min(100, e.mot + 15);
      const up = e.skill < 10 && rnd() < 0.5; if (up) e.skill += 1;
      clog(C, W, `${e.name} ist für einen Tag bei der Weiterbildung. ${up ? 'Kommt mit neuen Ideen zurück, man merkt es bei der Arbeit.' : 'Hat jedenfalls viele Visitenkarten gesammelt.'}`, 'ok');
    } else { e.mot = Math.max(0, e.mot - 8); clog(C, W, `${pre}${e.name} geht nicht zur Weiterbildung und ist etwas enttäuscht.`); }
  } else if (D.kind === 'crisis' && e) {
    if (choice === 'yes') { e.pid = 0; e.busyUntil = W.t + ri(16, 40); e.mot = Math.min(100, e.mot + 20); clog(C, W, `${e.name} hat frei bekommen und ist dankbar. So etwas merkt man sich.`, 'ok'); }
    else { e.mot = Math.max(0, e.mot - 20); clog(C, W, `${pre}${e.name} muss trotzdem arbeiten. Mit dem Kopf ist ${e.name} aber woanders.`, 'ko'); }
  } else if (D.kind === 'extra') {
    const P = C.projects.find((x) => x.id === D.p);
    if (P && choice === 'yes') { P.extra = true; P.price += D.amount; P.due += (P.work * 0.4) / Math.max(1, C.staff.filter((e) => e.pid === P.id).length) + 2; P.work *= 1.4; clog(C, W, `Zusatzwunsch angenommen: ${customer(W, P.c).name} zahlt ${eur(D.amount)} mehr.`, 'ok'); }
    else if (P) { P.extra = true; clog(C, W, `${pre}Zusatzwunsch von ${customer(W, P.c).name} abgelehnt.`); }
  } else if (D.kind === 'emergency') {
    const ct = W.contracts[D.c], cu = customer(W, D.c);
    if (ct && ct.co === C.id) {
      if (choice === 'yes') {
        const helper = freeStaff(C, W).sort((a, b) => shownLevel(b) - shownLevel(a))[0];
        if (!helper) { C.decisions.push(D); throw new GameError('Gerade ist niemand frei. Zieh jemanden von einem Projekt ab.'); }
        helper.busyUntil = W.t + 3;
        ct.sat = Math.min(100, ct.sat + 12); C.rep += 2;
        fx(W, { type: 'trip', firm: C.id, color: C.color, from: baseFor(C, cu), to: [cu.x, cu.y], icon: 'warn', kind: 'support' });
        clog(C, W, `${helper.name} ist zum Notfall bei ${cu.name} gefahren. Der Kunde ist begeistert und erzählt es überall herum.`, 'ok');
      } else { ct.sat = Math.max(0, ct.sat - 20 * q9(C)); pop(W, cu.x, cu.y, 'warn', 'Server down', C); clog(C, W, `${pre}Beim Notfall von ${cu.name} kam niemand. Der Kunde ist stinksauer.`, 'ko'); }
    }
  }
}

// Computer-Firmen, die weit hinter der besten Spieler-Firma liegen, strengen sich etwas mehr an.
// Nur ein leichter Schub (Faktor 1 bis 1.5), damit sie Füllung bleiben und Spieler-Firmen vorne liegen.
const botPush = new Map();
export function updateBotPush(W) {
  botPush.clear();
  const firms = Object.values(W.companies);
  const best = Math.max(0, ...firms.filter((c) => !c.bot).map((c) => value(c, W)));
  for (const C of firms) {
    if (!C.bot) continue;
    const share = best > 20000 ? value(C, W) / best : 1;
    botPush.set(C.id, share >= 0.6 ? 1 : share <= 0.3 ? 1.5 : 1 + (0.6 - share) / 0.6);
  }
}
export const pushOf = (C) => botPush.get(C.id) || 1;

function stepQuirks(C, W, h) {
  if (C.bot || C.staff.length < 2 || rnd() > h / 60) return; // etwa alle zweieinhalb Spieltage
  const e = pick(C.staff), Q = pick(FLAVOR.quirks);
  if (Q.mot) e.mot = clamp(e.mot + Q.mot, 0, 100);
  if (Q.team) for (const x of C.staff) if (x !== e) x.mot = clamp(x.mot + Q.team, 0, 100);
  clog(C, W, fill(Q.text, { n: e.name }), 'fun');
  if (Q.b) AW.note(C, Q.b);
}
export function stepDecisions(C, W, h) {
  stepQuirks(C, W, h);
  C.decisions = C.decisions || [];
  for (const D of [...C.decisions]) if (W.t >= D.until) decide(C, W, D, D.def, true);
  // Im Schnitt etwa eine Chefsache pro Spieltag, höchstens drei offen
  if (C.decisions.length < 3 && rnd() < 0.035 * h) {
    const D = makeDecision(C, W);
    if (D) { C.decisions.push(D); clog(C, W, `Chefsache: ${D.text}`, 'ask'); }
  }
}

// ---------- Hausbank ----------
// Wird es knapp, springt die Bank mit einem Überbrückungskredit ein, damit niemand in die Notverwaltung rutscht.
// Zurückgezahlt wird automatisch, sobald wieder Geld da ist.
export const LOAN_FEE = 0.08, BRIDGE_FEE = 0.12;
const dailyIncome = (C, W) => contractsOf(W, C.id).reduce((a, [, ct]) => a + ct.fee, 0) + msBy(W, C.id).reduce((a, [, , x]) => a + x.fee, 0);
export const creditLimit = (C, W) => Math.round((5000 + C.lvl * 5000 + dailyIncome(C, W) * 25) / 500) * 500;
export const creditRoom = (C, W) => Math.max(0, creditLimit(C, W) - (C.loan || 0));
export function stepBank(C, W, h) {
  if (C.cash < -1000) {
    const room = creditRoom(C, W), need = Math.ceil((-C.cash + 2000) / 500) * 500, amount = Math.min(room, need);
    if (amount >= 500) {
      book(C, 'kred', amount); C.loan = (C.loan || 0) + Math.round(amount * (1 + BRIDGE_FEE)); C.bridge = true;
      adm(W, 'geld', `${C.name}: Überbrückungskredit ${eur(amount)} (Konto lag bei ${eur(C.cash - amount)})`, C.id);
      if (!C.bot) clog(C, W, `Die Hausbank springt ein: Überbrückungskredit über ${eur(amount)}. Zurückgezahlt wird automatisch, sobald wieder Geld da ist (Gebühr ${Math.round(BRIDGE_FEE * 100)} %).`, 'ko');
    }
  }
  if (C.loan > 0 && C.cash > 1500) {
    const pay = Math.min(C.loan, C.cash - 1500, Math.max(40, C.loan * 0.1) / 24 * h);
    book(C, 'tilg', -pay); C.loan -= pay;
    if (C.loan < 1) { C.loan = 0; C.bridge = false; if (!C.bot) clog(C, W, 'Der Kredit bei der Hausbank ist abbezahlt.', 'ok'); }
  }
}
