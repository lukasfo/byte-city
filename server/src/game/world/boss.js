// Chefsachen (Entscheidungen mit Frist) und Hausbank.
// Teil der Spiellogik, zusammengeführt in world.js.
import * as AW from '../awards.js';
import { SPEEDS, SERVICES, PKG_TASTE } from '../data.js';
import { FLAVOR } from '../texts.js';
import { book } from '../finance.js';
import {
  GameError, rnd, ri, pick, fill, clamp, eur, SAL_BASE, SAL_STEP, nextId, shownLevel, clog, fx, baseFor, pop, freeStaff, customer, q9,
  contractsOf, value, adm
} from './core.js';
import { msBy, msHas } from './market.js';
import { leave } from './staff.js';
import { decideProd } from './software.js';
import { decideCounter } from './komplett.js';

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
  const veterans = C.staff.filter((e) => !e.founder && !e.temp && (e.worked ?? 99) >= 24);
  // Gehaltswünsche und Abwerbeversuche höchstens alle paar Tage pro Person
  // Wer schon gut verdient (gemessen an der eigenen Stufe), fragt nicht nach mehr
  const calm = veterans.filter((e) => !(e.askedAt > W.t - 120) && e.sal < (SAL_BASE + SAL_STEP * e.skill) * 1.2);
  if (calm.length) kinds.push('raise');
  if (calm.some((e) => shownLevel(e) >= 4)) kinds.push('headhunter');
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
    const pool = calm.filter((x) => shownLevel(x) >= 4), chatty = pool.filter((x) => x.trait === 'plaudertasche' && !x.bond); // Bindungsvereinbarung: kein bevorzugtes Ziel mehr
    const e = chatty.length && rnd() < 0.6 ? pick(chatty) : pick(pool), amount = Math.max(40, Math.round((e.sal * 0.2) / 10) * 10);
    e.askedAt = W.t;
    const rival = pick(Object.values(W.companies).filter((x) => x !== C)) || { name: 'eine Firma aus der Nachbarstadt' };
    Object.assign(D, { e: e.id, amount, text: `${rival.name} will ${e.name} abwerben. Halten kostet ${eur(amount)} mehr Gehalt pro Tag.`,
      options: [['yes', `Gegenangebot (+${eur(amount)} pro Tag)`], ['no', `${e.name} gehen lassen`]], def: 'no' });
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
  } else if (D.kind === 'counter') {
    try { decideCounter(C, W, D, choice, auto); } catch (err) { C.decisions.push(D); throw err; }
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
  } else if (D.kind === 'hardware' || D.kind === 'finding' || D.kind === 'outsource') {
    decideProject(C, W, D, choice, pre);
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

// ---------- Entscheidungen während laufender Projekte ----------
// Etwa jedes zweite größere Projekt bringt einmal eine Entscheidung mit (ab etwa einem Viertel der Arbeit).
// Wer nicht entscheidet, bekommt die vorsichtige Antwort. Ist das Projekt vorher fertig, hat sich die Frage erledigt.
export const PROJECT_EVENT_CHANCE = 0.55;
const FINDINGS = [
  'Der Server im Keller hat seit Jahren kein Update mehr gesehen',
  'Das Backup läuft seit Monaten ins Leere',
  'Der Router hat noch das Standardpasswort vom Hersteller',
  'Hinter dem Schrank steht ein vergessener Switch und wird ziemlich heiß',
  'Die Lizenz der Firewall ist vor einem Jahr abgelaufen',
  'Der Scanner verschickt seine Scans an eine Adresse, die niemand kennt',
  'Die USV im Serverraum hat keinen Akku mehr',
];
const SEAT_JOBS = ['arbeitsplatz', 'hwtausch', 'rollout', 'workplace', 'os', 'mdm'];
const round10 = (v) => Math.max(10, Math.round(v / 10) * 10);
const atRisk = (C, W, P) => {
  const n = C.staff.filter((e) => e.pid === P.id && !(e.sickUntil > W.t)).length;
  return (P.work - P.done) / Math.max(0.5, n) > (P.due - W.t) * 0.8;
};
export function projectEvent(C, W, P, kind) {
  C.decisions ||= [];
  if (!kind && (rnd() > PROJECT_EVENT_CHANCE || C.decisions.length >= 4)) return null;
  const cu = customer(W, P.c), sv = SERVICES[P.s];
  if (!cu || !sv) return null;
  const team = C.staff.filter((e) => e.pid === P.id), finder = team.filter((e) => !e.founder);
  const kinds = [];
  if (!P.extra && !P.big && P.done < P.work * 0.6) kinds.push('extra', 'extra');
  if ((P.mat || 0) >= 150 && !P.hw) kinds.push('hardware');
  if (finder.length && !P.fix && !P.flaw) kinds.push('finding', 'finding');
  if (!P.sub) kinds.push(...(atRisk(C, W, P) ? ['outsource', 'outsource', 'outsource'] : ['outsource']));
  const k = kind || pick(kinds);
  if (!k || (kind && !kinds.includes(kind))) return null;
  const D = { id: nextId(W), kind: k, p: P.id, until: deadline(W, DECISION_HOURS) };
  if (k === 'extra') {
    const add = round10(P.price * 0.3), seats = cu.seats && SEAT_JOBS.includes(P.s) ? Math.max(2, Math.round(cu.seats * 0.3)) : 0;
    const why = seats ? `${cu.name} möchte kurzfristig ${seats} weitere Arbeitsplätze, die neuen Leute fangen schon nächste Woche an.`
      : rnd() < 0.6 ? fill(pick(FLAVOR.extra), { c: cu.name }) : `${cu.name} hat einen Zusatzwunsch zum laufenden Projekt.`;
    Object.assign(D, { amount: add, text: `${why} Das bringt ${eur(add)} mehr, dafür etwa 40 % mehr Arbeit. Die Abgabefrist verlängert sich nur ein wenig.`,
      options: [['yes', `Annehmen (+${eur(add)})`], ['no', 'Ablehnen']], def: 'no' });
  } else if (k === 'hardware') {
    const cost = round10(P.mat * 0.4);
    Object.assign(D, { amount: cost, text: `Projekt bei ${cu.name}: Der Lieferant bietet bessere Hardware an, ${pick(['leiser, schneller und mit längerer Garantie', 'eine Klasse besser und deutlich robuster', 'mit dem neueren Modell, das länger hält'])}. Kostet dich ${eur(cost)} mehr. Der Kunde zahlt nicht mehr, ist hinterher aber zufriedener und erzählt es weiter.`,
      options: [['yes', `Bessere Hardware (−${eur(cost)})`], ['no', 'Beim Bestellten bleiben']], def: 'no' });
  } else if (k === 'finding') {
    const e = pick(finder), add = round10(P.price * 0.15), flaw = pick(FINDINGS);
    e.askedAt = W.t;
    Object.assign(D, { e: e.id, amount: add, flaw, text: `${e.name} hat bei ${cu.name} etwas entdeckt: ${flaw}. Gehört nicht zum Auftrag. Was machen wir?`,
      options: [['fix', 'Kostenlos mit erledigen (etwas mehr Arbeit)'], ['bill', `Dem Kunden anbieten (+${eur(add)})`], ['no', 'Nicht unser Auftrag']], def: 'no' });
  } else {
    const cost = round10(P.price * 0.25), risk = atRisk(C, W, P);
    Object.assign(D, { amount: cost, text: `Projekt bei ${cu.name}: ${risk ? 'Das wird zeitlich knapp. ' : ''}Dein Projektleiter schlägt vor, einen Teil an ein Partnerunternehmen auszulagern. Kostet ${eur(cost)}, dafür ist ein guter Teil der restlichen Arbeit erledigt${risk ? ' und der Termin eher zu halten' : ' und deine Leute sind früher wieder frei'}. Ganz in deiner Hand ist die Qualität dann aber nicht.`,
      options: [['yes', `Auslagern (−${eur(cost)})`], ['no', 'Selbst machen']], def: 'no' });
  }
  C.decisions.push(D);
  clog(C, W, `Chefsache: ${D.text}`, 'ask');
  return D;
}

function decideProject(C, W, D, choice, pre) {
  const P = C.projects.find((x) => x.id === D.p), cu = P && customer(W, P.c);
  if (!P || !cu) return;
  if (D.kind === 'hardware') {
    if (choice === 'yes') { book(C, 'mat', -D.amount); P.mat = (P.mat || 0) + D.amount; C.matSpent = (C.matSpent || 0) + D.amount; P.hw = true; clog(C, W, `Bessere Hardware für ${cu.name} bestellt (${eur(D.amount)}).`, 'ok'); }
    else clog(C, W, `${pre}${cu.name} bekommt die Hardware, die bestellt war.`);
  } else if (D.kind === 'finding') {
    const e = D.e && C.staff.find((x) => x.id === D.e);
    if (choice === 'fix') { P.work += P.work * 0.15; P.fix = true; if (e) e.mot = Math.min(100, e.mot + 5); clog(C, W, `${e ? e.name : 'Dein Team'} kümmert sich bei ${cu.name} gleich mit darum. Der Kunde wird es merken.`, 'ok'); }
    else if (choice === 'bill') {
      const yes = rnd() < 0.65 + (PKG_TASTE[cu.persona]?.komplett || 0) * 2 - (cu.persona === 'sparfuchs' ? 0.15 : 0);
      if (yes) { P.price += D.amount; P.work *= 1.2; P.fix = true; clog(C, W, `${cu.name} ist dankbar für den Hinweis und bezahlt die Reparatur: +${eur(D.amount)}.`, 'ok'); }
      else { P.flaw = D.flaw; clog(C, W, `${cu.name} will dafür nichts ausgeben. ${pick(['„Lief doch bisher auch.“', '„Das schauen wir uns nächstes Jahr an.“', '„Das hat mein Neffe so eingerichtet.“'])}`); }
    } else { P.flaw = D.flaw; clog(C, W, `${pre}Das Problem bei ${cu.name} bleibt, wie es ist. Hoffentlich meldet es sich nicht später.`); }
  } else if (D.kind === 'outsource') {
    P.sub = true;
    if (choice === 'yes') {
      book(C, 'fremd', -D.amount); P.done += (P.work - P.done) * 0.4; P.out = true;
      if (rnd() < 0.3) P.subBad = true;
      clog(C, W, `Ein Teil des Projekts bei ${cu.name} ist ausgelagert (${eur(D.amount)}). Das Partnerunternehmen legt sofort los.`, 'ok');
    } else clog(C, W, `${pre}Dein Team macht das Projekt bei ${cu.name} selbst fertig.`);
  }
}

// Computer-Firmen, die weit hinter der besten Spieler-Firma liegen, strengen sich etwas mehr an.
// Nur ein leichter Schub (Faktor 1 bis 1.5), damit sie Füllung bleiben und Spieler-Firmen vorne liegen.
const botPush = new Map();
export function updateBotPush(W) {
  botPush.clear();
  const firms = Object.values(W.companies);
  const best = Math.max(0, ...firms.filter((c) => !c.bot).map((c) => value(c, W)));
  updateCatchUp(W, firms);
  for (const C of firms) {
    if (!C.bot) continue;
    // Computer-Firmen passen sich an: weit hinter der besten Spielerfirma geben sie Gas, weit davor treten sie kürzer
    const share = best > 20000 ? value(C, W) / best : 1;
    botPush.set(C.id, share <= 0.3 ? 1.6 : share < 0.7 ? 1 + ((0.7 - share) / 0.4) * 0.6 : share <= 1.1 ? 1 : share >= 1.8 ? 0.35 : 1 - ((share - 1.1) / 0.7) * 0.65);
  }
}
export const pushOf = (C) => botPush.get(C.id) || 1;

// Aufhol-Bonus für Spielerfirmen, die weit hinter der größten Spielerfirma liegen:
// Kunden geben ihnen bei Anfragen etwas öfter eine Chance, damit kleinere Firmen nicht chancenlos sind.
// Voll bis 15 % des Werts der größten Firma, ab 50 % kein Bonus mehr. Wird im selben Takt wie botPush berechnet.
export const CATCH_UP = { max: 0.08, full: 0.15, end: 0.5, minBest: 100000 };
const catchUp = new Map();
function updateCatchUp(W, firms) {
  catchUp.clear();
  const players = firms.filter((c) => !c.bot);
  const vals = new Map(players.map((c) => [c.id, value(c, W)]));
  const best = Math.max(0, ...vals.values());
  if (best < CATCH_UP.minBest) return;
  for (const [id, v] of vals) {
    const share = v / best;
    if (share < CATCH_UP.end) catchUp.set(id, CATCH_UP.max * Math.min(1, (CATCH_UP.end - share) / (CATCH_UP.end - CATCH_UP.full)));
  }
}
export const catchUpOf = (C) => catchUp.get(C.id) || 0;
// Liegt eine Computer-Firma weit vorn, schüttet sie Gewinn an ihre Eigentümer aus, statt ihn anzuhäufen
export function botPayout(C, h) {
  const p = pushOf(C), extra = C.cash - BOT_RESERVE;
  if (!C.bot || p >= 1 || extra <= 0) return;
  C.cash -= extra * Math.min(1, (1 - p) * 0.012 * h);
}
const BOT_RESERVE = 50000;
// Wer kürzer tritt, bietet auch etwas teurer an
export const botMarkup = (C) => (pushOf(C) < 1 ? Math.round(((1 - pushOf(C)) * 20) / 5) * 5 : 0);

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
// So lange (Spielstunden) gibt die Bank nach einer Überbrückung keine neuen Gehälter frei, außer sie wird vorher zurückgezahlt.
// Danach läuft der Rest wie ein normaler Kredit weiter. Springt die Bank erneut ein, beginnt die Frist von vorn.
export const BRIDGE_LOCK = 48;
const dailyIncome = (C, W) => contractsOf(W, C.id).reduce((a, [, ct]) => a + ct.fee, 0) + msBy(W, C.id).reduce((a, [, , x]) => a + x.fee, 0);
export const creditLimit = (C, W) => Math.round((5000 + Math.max(10, C.lvl) * 500 + dailyIncome(C, W) * 25) / 500) * 500;
export const creditRoom = (C, W) => Math.max(0, creditLimit(C, W) - (C.loan || 0));
// Überbrückungskredit: eigener Restbetrag (C.bridgeLeft) im gesamten Kredit. Solange er offen ist, keine neuen Gehälter.
// Normale Kredite zählen nicht dazu. Ältere Spielstände ohne Restbetrag: der ganze offene Kredit, wie bisher.
export function bridgeLeft(C) {
  if (!C.bridge) return 0;
  if (C.bridgeLeft == null) C.bridgeLeft = Math.round(C.loan || 0);
  return Math.max(0, Math.round(Math.min(C.bridgeLeft, C.loan || 0))); // nie mehr als der ganze offene Kredit
}
// Bis wann die Sperre läuft. Überbrückungen von vor 1.6.10 haben keine Frist: Die alte Sperre bis zur vollständigen
// Rückzahlung war ein Fehler, darum sind sie sofort frei (stepBank hebt die Sperre im nächsten Takt auf, bei gedecktem Konto).
export function bridgeUntil(C, W) {
  if (!C.bridge) return null;
  if (C.bridgeUntil == null) C.bridgeUntil = W.t;
  return C.bridgeUntil;
}
// Frist abgelaufen: Sperre weg, der Rest der Überbrückung läuft wie ein normaler Kredit weiter
function endBridge(C, W) {
  const rest = bridgeLeft(C);
  C.bridge = false; C.bridgeLeft = 0; C.bridgeUntil = null;
  if (!C.bot) clog(C, W, `Die Hausbank gibt wieder Gehälter frei, du kannst wieder Leute einstellen.${rest >= 1 ? ` Der Rest der Überbrückung (${eur(rest)}) läuft wie ein normaler Kredit weiter und wird automatisch abbezahlt.` : ''}`, 'ok');
}
const hoursText = (h) => (h <= 1 ? 'einer Spielstunde' : h < 24 ? `${Math.ceil(h)} Spielstunden` : h < 36 ? 'etwa einem Spieltag' : `etwa ${Math.round(h / 24)} Spieltagen`);
export const bridgeText = (C, W) => `Nach der Überbrückung der Hausbank kannst du gerade niemanden einstellen. In ${hoursText(bridgeUntil(C, W) - W.t)} gibt die Bank wieder Gehälter frei. Sofort geht es, wenn du die Überbrückung (${eur(bridgeLeft(C))}) unter Chefsachen, Hausbank zurückzahlst.`;
// Tilgung: zuerst die Überbrückung, dann normale Kredite. Ist die Überbrückung weg, darf wieder eingestellt werden.
export function payLoan(C, W, pay, cat = 'tilg') {
  pay = Math.min(pay, C.loan || 0);
  if (pay <= 0) return 0;
  const was = bridgeLeft(C);
  book(C, cat, -pay); C.loan -= pay;
  if (C.bridge) {
    C.bridgeLeft = Math.max(0, was - pay);
    if (C.bridgeLeft < 1 || C.loan < 1) { C.bridge = false; C.bridgeLeft = 0; C.bridgeUntil = null; if (!C.bot && C.loan >= 1) clog(C, W, 'Die Überbrückung der Hausbank ist abbezahlt. Du kannst wieder Leute einstellen.', 'ok'); }
  }
  if (C.loan < 1) { C.loan = 0; C.bridge = false; C.bridgeLeft = 0; C.bridgeUntil = null; }
  return pay;
}
export function stepBank(C, W, h) {
  if (C.bridge && W.t >= bridgeUntil(C, W) && C.cash >= -1000) endBridge(C, W);
  if (C.cash < -1000) {
    const room = creditRoom(C, W), need = Math.ceil((-C.cash + 2000) / 500) * 500, amount = Math.min(room, need);
    if (amount >= 500) {
      const left = bridgeLeft(C), owe = Math.round(amount * (1 + BRIDGE_FEE));
      book(C, 'kred', amount); C.loan = (C.loan || 0) + owe; C.bridge = true; C.bridgeLeft = left + owe; C.bridgeUntil = W.t + BRIDGE_LOCK;
      adm(W, 'geld', `${C.name}: Überbrückungskredit ${eur(amount)} (Konto lag bei ${eur(C.cash - amount)})`, C.id);
      if (!C.bot) clog(C, W, `Die Hausbank springt ein: Überbrückungskredit über ${eur(amount)}. Zurückgezahlt wird automatisch, sobald wieder Geld da ist (Gebühr ${Math.round(BRIDGE_FEE * 100)} %). Die nächsten zwei Spieltage gibt die Bank keine neuen Gehälter frei, außer du zahlst die Überbrückung vorher unter Chefsachen, Hausbank zurück.`, 'ko');
    }
  }
  if (C.loan > 0 && C.cash > 1500) {
    const pay = Math.min(C.loan, C.cash - 1500, Math.max(40, C.loan * 0.1) / 24 * h);
    payLoan(C, W, pay);
    if (!C.loan && pay > 0 && !C.bot) clog(C, W, 'Der Kredit bei der Hausbank ist abbezahlt.', 'ok');
  }
}
