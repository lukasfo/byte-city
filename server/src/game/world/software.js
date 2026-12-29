import { modelBonus } from './compute.js';
// Softwaresparte: Softwarebude, Entwicklerhaus und das eigene Software-Produkt im Abo.
// Teil der Spiellogik, zusammengeführt in world.js.
//   C.soft = { lvl, build, x, y, d }  lvl 1 = Softwarebude am Firmensitz, 2 = Entwicklerhaus (eigenes Grundstück)
//   C.prod = { k, name, ver, feat, feats, bugs, tempo, pct, job, reps, launched, wishes, fans, stars, revs, custom, offer }
//     bugs ist verdeckt (nur ein Eindruck wird gezeigt), feats = eingebaute Funktionen (FEATURES), wishes = { funktion: [kundenIds] }
//     fans = { kundenId: bis } Interessenten, deren Wunsch erfüllt wurde, custom = laufender Sonderwunsch, offer = Kaufangebot
//   W.subs[kundenId] = { co, sat, since }  welcher Kunde welches Produkt nutzt (höchstens eins)
// Entwickler am Produkt haben pid = -1 (auto = von der Richtlinie dorthin gesetzt, Kundenprojekte gehen dann vor).
// Zweites Produkt (Software-Zentrale, ab Firmenstufe 6): C.prod2, Entwickler daran pid = -2, Nutzer in W.subs mit s: 2.
//   Die ganze Produktlogik läuft über twin(C): ein Stellvertreter der Firma, bei dem prod auf prod2 zeigt.
import * as AW from '../awards.js';
import { LINK, PLANS, CAMPAIGNS, CAMPAIGN_COOL, careFactor, REVIEW, ARCH_PACE, SOFT, SOFT_DISTRICT, PRODUCTS, PROD, TEMPO, PROD_NAMES, DISTRICTS, PROD_PEAK, MONTHS, SPEEDS, ROOMS, FEATURES } from '../data.js';
import { PROD_TEXT } from '../texts.js';
import { book } from '../finance.js';
import {
  GameError, rnd, ri, pick, fill, clamp, own, cleanName, eur, nextId, chron, clog, worldLog, pop, customer, hasCert, adm, softLvl,
  prodTarget, prodMarket, prodFee, subsOf, offGrid, seasonFor, monthOf, autoFree, softAuto, SOFT_HOLD, onTicketHold, holdsTicket, contractsOf, linkedProds, modFee, planOf, pctFeel, featDef, featList, prodEff, featWeight, atPort
} from './core.js';
import { findLot, clearTrees } from './plots.js';
import { moodOf } from './market.js';
import { staffWork, workPace } from './company.js';

const pidOf = (C) => (C.slot === 2 ? -2 : -1);
export const slotOf = (C) => C.slot || 1;
// Ohne Firma: arbeitet an irgendeinem eigenen Produkt. Mit Firma (oder Zwilling): an genau diesem.
export const onProduct = (e, C) => (C ? e.pid === pidOf(C) : e.pid === -1 || e.pid === -2);
// Stellvertreter der Firma für das zweite Produkt: prod zeigt auf prod2, alles andere ist die echte Firma
export const twin = (C) => new Proxy(C, {
  get: (t, k) => (k === 'prod' ? t.prod2 : k === 'slot' ? 2 : k === 'real' ? t : t[k]),
  set: (t, k, v) => { if (k === 'prod') t.prod2 = v; else t[k] = v; return true; },
});
// Alle Produkte einer Firma (oder der ganzen Stadt) als Firma bzw. Zwilling
export const slots = (C) => (C.prod2 ? [C, twin(C)] : [C]);
const allProds = (W) => Object.values(W.companies).flatMap((F) => slots(F)).filter((F) => F.prod);
const firmOf = (W, x) => { const F = W.companies[x.co]; return F && (x.s === 2 ? twin(F) : F); };
const mine = (x, C) => !!x && x.co === C.id && (x.s || 1) === slotOf(C);
const subRec = (C, sat) => ({ co: C.id, sat, since: 0, ...(C.slot === 2 ? { s: 2 } : {}) });
const mySubs = (W, C) => subsOf(W, C.id, slotOf(C));
// Fällt das erste Produkt weg, rückt das zweite nach
function promote(W, C) {
  if (C.prod || !C.prod2) return;
  C.prod = C.prod2; C.prod2 = null;
  for (const x of Object.values(W.subs || {})) if (x.co === C.id && x.s === 2) delete x.s;
  for (const e of C.staff) if (e.pid === -2) e.pid = -1;
  for (const D of C.decisions || []) if (D.s === 2) delete D.s;
}
export const verText = (P) => (P?.ver?.[0] ? `${P.ver[0]}.${P.ver[1]}` : null);
// Ab wann jemand als Nutzer zählt, der laut wird
const HAPPY = 70, UNHAPPY = 35;
// Hosting je Nutzer und Tag: ein Anteil vom Abopreis (mit Serverraum günstiger)
const hostCost = (C, cu) => prodFee(C, cu) * (C.rooms?.serverraum ? PROD.hostRoom : PROD.host) * prodEff(C.prod).host;
const hostOf = (W, C) => mySubs(W, C).reduce((a, [cid]) => { const cu = customer(W, Number(cid)); return a + (cu ? hostCost(C, cu) : 0); }, 0);
const incomeOf = (W, C) => mySubs(W, C).reduce((a, [cid]) => { const cu = customer(W, Number(cid)); return a + (cu ? prodFee(C, cu) : 0); }, 0);
// Hosting der ganzen Firma (beide Produkte)
export const hostTotal = (W, C) => slots(C).reduce((a, S) => a + hostOf(W, S), 0) + modsOf(W, C).reduce((a, [cid, x]) => a + modHost(C, customer(W, Number(cid)), x), 0);
// Zusatzmodule verknüpfter Produkte: Nutzer eines Produkts, die auch das andere haben
const modsOf = (W, C) => (linkedProds(C) ? subsOf(W, C.id).filter(([cid, x]) => x.mod && customer(W, Number(cid))) : []);
const modHost = (C, cu, x) => modFee(C, cu, x) * (C.rooms?.serverraum ? PROD.hostRoom : PROD.host);
// Verknüpfung lösen, wenn eines der beiden Produkte wegfällt
function unlink(W, C) {
  C.linked = null;
  for (const [, x] of subsOf(W, C.id)) delete x.mod;
  const F = C.real || C;
  for (const P of [F.prod, F.prod2]) if (P?.job?.kind === 'link') P.job = null;
}
const isBig = (cu) => (cu.scale || 1) >= 2.5;
// Funktionen, die man jetzt einbauen kann (noch nicht drin, Voraussetzung erfüllt)
const canBuild = (P, f) => { const d = featDef(P.k, f); return !!d && !P.feats?.includes(f) && (!d.need || P.feats?.includes(d.need)); };
const openFeats = (P) => featList(P.k).filter(([f]) => !P.feats?.includes(f));
const featName = (P, f) => featDef(P.k, f)?.name || f;
const wishN = (P, f) => P.wishes?.[f]?.length || 0;
// Frist für Chefsachen wie in boss.js: mindestens etwa 12 echte Stunden
export const deadline = (W, hours) => W.t + Math.max(hours, Math.min(72, (12 * 3600) / (SPEEDS[W.speed]?.secPerHour || 3600)));
const targetsOf = (W, C) => W.customers.filter((cu) => prodTarget(C.prod.k, cu) && DISTRICTS[cu.d].lvl <= C.lvl && !offGrid(W, cu));

// ---------- Bauen ----------

// Bauplatz fürs Entwicklerhaus: am liebsten im Technologiepark, sonst in einem anderen Gewerbe-Stadtteil. Er kommt extra dazu und
// nimmt keiner Niederlassung ein Grundstück weg.
function devPlot(W, C) {
  for (const d of [SOFT_DISTRICT, 'gewerbe', 'seeufer', 'stadt', 'vorstadt', 'innenstadt', 'industrie']) {
    const lot = DISTRICTS[d].lvl <= Math.max(30, C.lvl) && findLot(W, d);
    if (lot) { clearTrees(W, lot); return { x: lot[0], y: lot[1], d }; }
  }
  return null;
}

export function softBuild(W, C) {
  const next = softLvl(C) + 1, S = SOFT[next];
  if (!S) throw new GameError('Deine Softwaresparte ist schon ganz ausgebaut.');
  if (C.soft?.build) throw new GameError('Da wird schon gebaut.');
  if (C.lvl < S.lvl) throw new GameError(`${S.name}: ab Firmenstufe ${S.lvl}.`);
  if (C.cash < S.price) throw new GameError(`${S.name} kostet ${eur(S.price)}.`);
  const plot = next === 2 ? devPlot(W, C) : null;
  if (next === 2 && !plot) throw new GameError('In der Stadt ist gerade kein passendes Grundstück frei.');
  book(C, 'ausb', -S.price);
  C.soft = { ...(C.soft || { lvl: 0 }), build: { lvl: next, start: W.t, end: W.t + S.hours } };
  if (plot) Object.assign(C.soft, { x: plot.x, y: plot.y, d: plot.d }); // Grundstück gleich reservieren
  clog(C, W, next === 1
    ? `Die Softwarebude wird aufgestellt (${eur(S.price)}, ${S.hours} Spielstunden). Danach tauchen Entwickler unter den Bewerbern auf.`
    : next === 3 ? `Am Entwicklerhaus wird angebaut: Die ${S.name} entsteht (${eur(S.price)}, ${S.hours} Spielstunden).`
    : `Das Entwicklerhaus im Stadtteil ${DISTRICTS[plot.d].name} wird gebaut (${eur(S.price)}, ${S.hours} Spielstunden).`, 'ok');
  return `${S.name} wird gebaut`;
}

function stepBuild(C, W) {
  const b = C.soft?.build;
  if (!b || W.t < b.end) return;
  C.soft.lvl = b.lvl; C.soft.build = null;
  const S = SOFT[b.lvl];
  if (b.lvl === 1) {
    chron(C, W, '🧑‍💻', 'Softwarebude eröffnet');
    clog(C, W, `Die Softwarebude steht! Platz für ${S.max} Entwickler. Unter Team findest du sie bei den Bewerbern, Software-Aufträge tauchen ab jetzt unter Anfragen auf.`, 'ok');
    worldLog(W, `🧑‍💻 ${C.name} programmiert jetzt auch: Neben dem Firmensitz steht eine Softwarebude.`);
    adm(W, 'soft', `${C.name}: Softwarebude fertig`, C.id);
  } else if (b.lvl === 3) {
    chron(C, W, '🏢', `${S.name} eröffnet`);
    clog(C, W, `Die ${S.name} ist fertig! Platz für ${S.max} Entwickler, und im Bereich Software kannst du jetzt ein zweites eigenes Produkt anfangen.`, 'ok');
    worldLog(W, `🏢 ${C.name} baut das Entwicklerhaus zur ${S.name} aus. Da ist wohl noch ein Produkt in Arbeit.`);
    adm(W, 'soft', `${C.name}: ${S.name} fertig`, C.id);
  } else {
    chron(C, W, '🏢', `Entwicklerhaus im Stadtteil ${DISTRICTS[C.soft.d]?.name || ''} eröffnet`);
    clog(C, W, `Das Entwicklerhaus ist fertig! Im Bereich Software kannst du jetzt ein eigenes Produkt entwickeln.`, 'ok');
    worldLog(W, `🏢 ${C.name} hat ein Entwicklerhaus eröffnet. Was da wohl entsteht?`);
    adm(W, 'soft', `${C.name}: Entwicklerhaus fertig`, C.id);
  }
  pop(W, C.soft.x ?? C.x, C.soft.y ?? C.y, 'build', S.name, C);
}

// ---------- Produkt ----------

function newProduct(k, name, W) {
  return { k, name, ver: [0, 0], feat: 1, feats: [], wishes: {}, revs: [], bugs: 0, tempo: 'normal', pct: 100, reps: [], since: W.t, job: { kind: 'v1', work: PROD.v1, done: 0, qs: 0, qh: 0 } };
}
// Wie fehleranfällig jemand programmiert (1 = normal): Können, Eigenschaft, Zertifikat
const bugFactor = (e) => clamp(1.4 - e.skill * 0.1, 0.5, 1.3) * (e.trait === 'frickler' ? (e.review ? REVIEW.bugs : 1.5) : e.trait === 'aufraeumer' ? 0.6 : 1) * (e.certs?.includes('secdev') ? 0.85 : 1);

export function finishJob(C, W) {
  const P = C.prod, j = P.job, qf = j.qh ? j.qs / j.qh : 1;
  P.job = null; P.lastRel = W.t;
  for (const e of C.staff) if (onProduct(e, C)) e.mot = Math.min(100, e.mot + 10); // Release geschafft
  const subs = mySubs(W, C);
  if (j.kind === 'v1') {
    P.bugs = 40 * qf; P.ver = [1, 0]; P.launched = W.t;
    chron(C, W, '📱', `${P.name} 1.0 veröffentlicht`);
    AW.note(C, 'prodLaunch');
    adm(W, 'soft', `${C.name}: ${P.name} 1.0 veröffentlicht, verdeckte Fehler ${Math.round(P.bugs)}`, C.id);
    worldLog(W, `📱 Neu in der Stadt: ${P.name} von ${C.name}, ${PRODUCTS[P.k].name.replace(/^./, (x) => x.toLowerCase())} für ${whoText(P.k)}.`, 'launch');
    P.hype = W.t + PROD.launchHype; // Neues Produkt in der Stadt: in den ersten Tagen schauen mehr Kunden hin
    if (!C.bot) clog(C, W, `Version 1.0 von ${P.name} ist draußen! Passende Kunden schauen es sich jetzt nach und nach an. Wie viele Fehler drinstecken, zeigt sich erst bei echten Nutzern.${spiceRel(C)}`, 'ok');
    if (!C.bot) pilotUser(C, W);
    for (const F of allProds(W)) if (F.id !== C.id && F.prod.k === P.k && !F.bot) clog(F, W, `Konkurrenz: ${C.name} bringt mit ${P.name} auch ein Produkt für ${whoText(P.k)} heraus.`, 'ko');
    if (!C.bot && W.botProdAt == null) W.botProdAt = W.t + ri(72, 144);
  } else if (j.kind === 'link') {
    const A = C.real || C, B = twin(A);
    if (!A.prod?.launched || !B.prod?.launched) return;
    A.linked = { since: W.t };
    for (const S of [A, B]) S.prod.bugs += LINK.bugs * qf;
    chron(C, W, '🔗', `${A.prod.name} und ${B.prod.name} verknüpft`);
    worldLog(W, `🔗 ${C.name} verknüpft ${A.prod.name} mit ${B.prod.name}. Wer das eine nutzt, kann das andere jetzt einfach dazunehmen.`, 'launch');
    clog(C, W, `🔗 ${A.prod.name} und ${B.prod.name} arbeiten jetzt zusammen. Zufriedene Nutzer nehmen nach und nach das andere Produkt als Zusatzmodul dazu und bleiben dir dann eher treu.`, 'ok');
    return;
  } else if (j.kind === 'minor') {
    P.bugs = Math.max(2, P.bugs * clamp(0.3 + 0.25 * qf, 0.15, 0.85)); P.ver = [P.ver[0], P.ver[1] + 1];
    for (const [, x] of subs) x.sat = Math.min(100, x.sat + 4);
    if (!C.bot) clog(C, W, `${P.name} ${verText(P)} ist ausgerollt: Fehler aufgeräumt.${spiceRel(C)}`, 'ok');
  } else {
    const f = j.f && canBuild(P, j.f) ? j.f : null, d = f && featDef(P.k, f);
    P.feat++; P.bugs += (16 + (d?.eff.bugs || 0)) * qf; P.ver = [P.ver[0] + 1, 0]; C.rep += 8;
    if (f) P.feats.push(f);
    const wishers = f ? fulfil(C, W, f) : 0;
    for (const [, x] of subs) x.sat = Math.min(100, x.sat + 5);
    const what = d ? `${d.icon} ${d.name}` : 'neuen Funktionen';
    chron(C, W, '🚀', `${P.name} ${verText(P)} mit ${d ? d.name : 'neuen Funktionen'}`);
    worldLog(W, `🚀 ${C.name} bringt ${P.name} ${verText(P)} heraus, jetzt mit ${d ? d.name : 'neuen Funktionen'}.`, 'launch');
    if (!C.bot) clog(C, W, `${P.name} ${verText(P)} ist draußen, jetzt mit ${what}.${wishers ? ` ${wishers === 1 ? 'Ein Kunde hatte' : `${wishers} Kunden hatten`} sich das gewünscht und ${wishers === 1 ? 'ist' : 'sind'} begeistert.` : ''} Neue Funktionen bringen meist auch neue Fehler mit.${spiceRel(C)}`, 'ok');
  }
  // Das Update wandert sichtbar zu den Nutzern
  for (const [cid] of subs.slice(0, 10)) { const cu = customer(W, Number(cid)); if (cu) pop(W, cu.x, cu.y, 'star', `Update ${verText(P)}`, C); }
  pop(W, C.soft?.x ?? C.x, C.soft?.y ?? C.y, 'star', `${P.name} ${verText(P)}`, C);
}
// Pilotkunde: Beim Start von 1.0 steigt sofort ein passender Kunde ein, am liebsten ein eigener Vertragskunde.
function pilotUser(C, W) {
  const free = targetsOf(W, C).filter((cu) => !W.subs?.[cu.id]);
  if (!free.length) return;
  const own = free.filter((cu) => W.contracts[cu.id]?.co === C.id);
  const cu = pick(own.length ? own : free), P = C.prod;
  (W.subs ||= {})[cu.id] = { ...subRec(C, 72), since: W.t };
  AW.note(C, 'appNew');
  adm(W, 'soft', `${C.name}: Pilotkunde ${cu.name} für ${P.name}`, C.id);
  clog(C, W, `📱 ${cu.name} hat auf ${P.name} gewartet und steigt als erster Kunde ein (+${eur(prodFee(C, cu))} pro Tag).`, 'ok');
  pop(W, cu.x, cu.y, 'star', P.name, C);
}
// Wunsch erfüllt: Nutzer freuen sich, Interessenten schauen sich das Produkt jetzt genauer an
function fulfil(C, W, f) {
  const P = C.prod, ids = P.wishes?.[f] || [];
  if (P.wishes) delete P.wishes[f];
  P.fans ||= {};
  for (const cid of ids) {
    const x = W.subs?.[cid];
    if (mine(x, C)) x.sat = Math.min(100, x.sat + 15);
    else P.fans[cid] = W.t + 168;
  }
  if (ids.length >= 2) P.hype = W.t + 72;
  return ids.length;
}
// Computer-Firmen und Sonderwünsche: eine passende Funktion auswählen (Wünsche zuerst)
function pickFeat(P, prefer) {
  const ok = openFeats(P).filter(([f]) => canBuild(P, f));
  if (!ok.length) return null;
  return ok.sort((a, b) => wishN(P, b[0]) - wishN(P, a[0]) + (prefer ? (b[1].eff[prefer] || 0) - (a[1].eff[prefer] || 0) : 0) + (rnd() - 0.5))[0][0];
}
function spiceRel(C) {
  const t = pick(PROD_TEXT.release);
  if (!t || rnd() > 0.5) return '';
  const dev = C.staff.find((e) => e.role === 'dev');
  return dev || !t.includes('{n}') ? ` ${fill(t, { n: dev?.name || 'Jemand' })}` : '';
}
const whoText = (k) => ({ kanzlei: 'Kanzleien', termin: 'Praxen und Studios', schule: 'Schulen', handwerk: 'Handwerksbetriebe', gastro: 'Gastronomie und Hotels', produktion: 'Fabriken und Logistik', kurse: 'Fahrschulen, Museen und Studios' }[k] || 'die Stadt');

// Bautempo neuer Versionen: Arbeitsweise und Funktionen, die dauerhaft Mehrarbeit machen
const paceOf = (P) => (TEMPO[P.tempo]?.pace || 1) * prodEff(P).slow;
// Arbeit am Produkt: erst Fehlermeldungen (Sicherheitslücken zuerst), dann die laufende Version
function stepProduct(C, W, h) {
  const P = C.prod;
  P.reps ||= [];
  let cap = 0;
  const tb = TEMPO[P.tempo]?.bugs || 1;
  if (C.bot) { cap = 2.5 * h; if (P.job) { P.job.qs += h * tb; P.job.qh += h; } }
  else for (const e of C.staff) {
    if (!onProduct(e, C) || e.sickUntil > W.t) continue;
    cap += workPace(e, W) * h * ((e.certs || []).includes('arch') ? ARCH_PACE : 1); // Software-Architekt: eigenes Produkt schneller
    staffWork(C, W, e, h, false, 0.5); // Arbeit im eigenen Haus schlaucht weniger als beim Kunden
    if (P.job) { P.job.qs += h * bugFactor(e) * tb; P.job.qh += h; }
    if (e.trait === 'katastrophe' && P.launched && rnd() < 0.015 * h * careFactor(e)) {
      P.bugs += 6;
      clog(C, W, `${e.name} hat „nur kurz etwas umgestellt“. Bei ${P.name} knirscht es jetzt an Stellen, die vorher liefen.`, 'ko');
    }
  }
  cap *= 1 + modelBonus(C, 'code');
  // Fehlermeldungen abarbeiten
  P.reps.sort((a, b) => (b.sec ? 1 : 0) - (a.sec ? 1 : 0) || a.at - b.at);
  while (cap > 0 && P.reps.length) {
    const r = P.reps[0], use = Math.min(cap, r.left);
    r.left -= use; cap -= use;
    if (r.left > 1e-6) break;
    P.reps.shift();
    P.bugs = Math.max(2, P.bugs - 0.5);
    const x = W.subs?.[r.c];
    if (mine(x, C)) x.sat = Math.min(100, x.sat + 2);
    if (r.sec && !C.bot) clog(C, W, r.public ? `Die Sicherheitslücke in ${P.name} ist gestopft. Spät, aber immerhin.` : `Die Sicherheitslücke in ${P.name} ist gestopft, bevor jemand sie ausnutzen konnte.`, 'ok');
  }
  // Sonderwunsch geht vor dem nächsten Update
  const X = P.custom;
  if (X && cap > 0) {
    const use = Math.min(cap, X.work - X.done);
    X.done += use * paceOf(P); cap -= use;
    if (X.done >= X.work) finishCustom(C, W);
  }
  if (P.custom && W.t > P.custom.due) failCustom(C, W);
  if (P.job && cap > 0) {
    P.job.done += cap * paceOf(P);
    if (P.job.done >= P.job.work) finishJob(C, W);
  }
  // Liegengebliebene Fehlermeldungen machen Nutzer ungeduldig
  let late = 0;
  for (const r of P.reps) {
    if (W.t <= r.due) continue;
    if (r.sec && !r.found && !r.public) {
      r.public = true; r.due = W.t + 1e6; C.rep = Math.max(0, C.rep - 10);
      for (const [, x] of mySubs(W, C)) x.sat = Math.max(0, x.sat - 15);
      worldLog(W, `🔓 Sicherheitslücke in ${P.name} von ${C.name}. Die Nutzer sind verunsichert.`, 'leak');
      if (!C.bot) clog(C, W, `Die Sicherheitslücke in ${P.name} wurde nicht rechtzeitig gestopft und steht jetzt in der Zeitung. Dein Ruf leidet, die Nutzer sind sauer.`, 'ko');
      continue;
    }
    r.due = W.t + PROD.patience / 2; late++;
    const x = W.subs?.[r.c];
    if (mine(x, C)) x.sat = Math.max(0, x.sat - 6);
  }
  if (late && !C.bot && W.t >= (P.lateMsg || 0)) {
    P.lateMsg = W.t + 12;
    clog(C, W, `Bei ${P.name} bleiben Fehlermeldungen liegen, die Nutzer werden ungeduldig. Setz mehr Entwickler ans Produkt (Bereich Software).`, 'ko');
  }
  // Richtlinie: Freie Entwickler arbeiten am Produkt, wenn es etwas zu tun gibt
  if (!C.bot && softAuto(C)) {
    const work = !!P.job || P.reps.length > 0 || !!P.custom;
    for (const e of C.staff) {
      if (e.role !== 'dev') continue;
      if (work && autoFree(e, W) && !(e.softHold > W.t) && !onTicketHold(e, C, W) && !holdsTicket(e, W)) { e.pid = pidOf(C); e.auto = true; }
      else if (!work && onProduct(e, C) && e.auto) { e.pid = 0; e.auto = false; }
    }
  }
  if (P.ad && W.t >= P.ad.until) {
    const got = P.ad.got, A = CAMPAIGNS[P.ad.k];
    P.ad = null; P.adNext = W.t + CAMPAIGN_COOL;
    clog(C, W, `${A.icon} ${A.name}: Die Werbung für ${P.name} ist vorbei. ${got ? `In der Zeit ${got === 1 ? 'kam ein neuer Nutzer' : `kamen ${got} neue Nutzer`} dazu.` : 'Neue Nutzer kamen in der Zeit keine dazu.'}`, got ? 'ok' : '');
  }
  // Software altert: neue Browser, Updates und Schnittstellen bringen nach und nach neue Fehler
  if (P.launched) P.bugs += PROD.age * h;
  if (P.launched) productEvents(C, W, h);
  // Computer-Firmen pflegen ihr Produkt nebenbei
  if (C.bot && P.launched && !P.job) {
    if (P.bugs > 30) P.job = { kind: 'minor', work: PROD.minor, done: 0, qs: 0, qh: 0 };
    else if (W.t - (P.lastRel || 0) > 336) { const f = pickFeat(P); P.job = { kind: 'major', f, work: f ? featDef(P.k, f).work : PROD.major, done: 0, qs: 0, qh: 0 }; }
  }
}

// Seltene Überraschungen rund um das Produkt
function productEvents(C, W, h) {
  const P = C.prod, subs = mySubs(W, C), n = subs.length;
  if (n < 3) return;
  // Sicherheitslücke: Mit dem Zertifikat „Sichere Entwicklung“ findet das Team sie meist selbst
  const eff = prodEff(P);
  if (!P.reps.some((r) => r.sec) && rnd() < 0.0012 * h * (0.5 + P.bugs / 40) * eff.sec) {
    const found = hasCert(C, 'secdev') && rnd() < 0.8;
    P.reps.push({ id: nextId(W), c: null, at: W.t, due: found ? W.t + 1e6 : W.t + 24, left: found ? 4 : 6, sec: true, found });
    if (!C.bot) clog(C, W, found
      ? `Bei einer Code-Prüfung ist eine Sicherheitslücke in ${P.name} aufgefallen. Sie wird gleich gestopft, bevor jemand von außen sie findet.`
      : `🚨 Jemand hat eine Sicherheitslücke in ${P.name} gemeldet! Stopf sie innerhalb von 24 Spielstunden, sonst steht es in der Zeitung. Dafür müssen Entwickler ans Produkt.`, found ? 'ok' : 'ask');
  }
  // Stadtgespräch: zufriedene Nutzer erzählen es weiter
  const avg = subs.reduce((a, [, x]) => a + x.sat, 0) / n;
  if (n >= 5 && avg >= 68 && !(P.viral?.until > W.t) && rnd() < 0.0006 * h * eff.viral) {
    const cu = customer(W, Number(pick(subs)[0]));
    if (cu) {
      P.viral = { until: W.t + 24, d: cu.d };
      worldLog(W, `📣 Im Stadtteil ${DISTRICTS[cu.d].name} redet man über ${P.name} von ${C.name}. Plötzlich wollen es alle haben.`, 'hype');
      if (!C.bot) clog(C, W, `📣 ${P.name} ist Stadtgespräch im Stadtteil ${DISTRICTS[cu.d].name}! Dort melden sich jetzt viele neue Interessenten. Hoffentlich halten deine Entwickler die Fehlermeldungen aus.`, 'ok');
    }
  }
  // Datenbank weg: Mit Serverraum oder Backup-Zertifikat halb so wild
  if (n >= 5 && rnd() < 0.0002 * h) {
    if (C.rooms.serverraum || hasCert(C, 'bk1') || hasCert(C, 'bk2')) {
      for (const [, x] of subs) x.sat = Math.max(0, x.sat - 3);
      if (!C.bot) clog(C, W, `Die Datenbank von ${P.name} war plötzlich leer. Jemand hatte „nur aufräumen“ wollen. Das Backup war zum Glück da, nach zwei Stunden lief alles wieder.`, 'ok');
    } else {
      for (const [, x] of subs) x.sat = Math.max(0, x.sat - 20);
      C.rep = Math.max(0, C.rep - 8);
      worldLog(W, `💥 Bei ${P.name} von ${C.name} sind Daten verloren gegangen. Die Nutzer tippen jetzt alles neu ein.`, 'crash');
      if (!C.bot) clog(C, W, `Die Datenbank von ${P.name} ist weg, und ein Backup gab es nicht. Die Nutzer sind stinksauer. Ein Serverraum oder jemand mit Backup-Zertifikat hätte das verhindert.`, 'ko');
    }
  }
}

// Saisonspitze: viel Andrang auf den Servern. Ohne Serverraum gehen sie manchmal in die Knie.
export const inPeak = (k, W, ahead = 0) => !!PROD_PEAK[k]?.includes(monthOf(W.t + ahead));
function stepPeak(C, W, h) {
  const P = C.prod, n = mySubs(W, C).length;
  if (!P.launched || n < 4) return;
  // Vorwarnung ein paar Tage vorher
  if (!C.bot && !C.rooms.serverraum && !inPeak(P.k, W) && inPeak(P.k, W, 72) && (P.peakMsg || -1e9) < W.t - 300) {
    P.peakMsg = W.t;
    clog(C, W, `Bald ist Hochsaison für ${P.name}: Im ${MONTHS[monthOf(W.t + 72)]} wollen viel mehr Leute gleichzeitig rein. Ohne Serverraum könnten die Server in die Knie gehen. Bauen kannst du ihn im Bereich Firma unter Räume.`, 'ask');
  }
  if (!inPeak(P.k, W) || W.t < (P.downAt || 0) + 24) return;
  const risk = C.rooms.serverraum ? 0.0005 : 0.008;
  if (rnd() >= risk * h * Math.min(3, n / 8)) return;
  P.downAt = W.t;
  const subs = mySubs(W, C);
  if (C.rooms.serverraum) {
    for (const [, x] of subs) x.sat = Math.max(0, x.sat - 1);
    if (!C.bot) clog(C, W, `Ansturm auf ${P.name}: Für ein paar Minuten war es zäh, dann hat der Serverraum alles abgefangen.`, 'ok');
    return;
  }
  for (const [, x] of subs) x.sat = Math.max(0, x.sat - 7);
  C.rep = Math.max(0, C.rep - 2);
  worldLog(W, `🔥 ${P.name} von ${C.name} ist unter dem Saison-Ansturm zusammengebrochen.`, 'crash');
  if (!C.bot) { clog(C, W, `${fill(pick(PROD_TEXT.down), { p: P.name })} Ein Serverraum (Bereich Firma, Räume, ${eur(ROOMS.serverraum.price)}) verhindert das.`, 'ko'); pop(W, C.soft?.x ?? C.x, C.soft?.y ?? C.y, 'warn', `${P.name} down`, C, true); }
}

// ---------- Sonderwunsch eines großen Kunden (Chefsache) ----------
function makeCustom(C, W) {
  const P = C.prod;
  if (C.bot || P.custom || (C.decisions || []).some((D) => D.kind === 'prodwish') || (C.decisions || []).length >= 3) return;
  const big = mySubs(W, C).map(([cid]) => customer(W, Number(cid))).filter((cu) => cu && isBig(cu));
  if (!big.length) return;
  const f = pickFeat(P, 'big');
  if (!f) return;
  const cu = pick(big), d = featDef(P.k, f), bonus = Math.max(500, Math.round((prodFee(C, cu) * 18 + d.work * 25) / 50) * 50);
  const D = { id: nextId(W), kind: 'prodwish', until: deadline(W, 16), c: cu.id, f, bonus, def: 'no', ...(C.slot === 2 ? { s: 2 } : {}) };
  D.text = `${fill(pick(PROD_TEXT.custom), { c: cu.name, p: P.name, f: `${d.icon} ${d.name}`, b: eur(bonus), d: `in ${Math.round(d.work * 0.9 + 48)} Spielstunden` })} ${d.text}`;
  D.options = [['excl', `Nur für ${cu.name} bauen (+${eur(bonus)})`], ['all', `Für alle einbauen (+${eur(Math.round(bonus / 2 / 50) * 50)}, dauert länger)`], ['no', 'Ablehnen']];
  C.decisions.push(D);
  clog(C, W, `Chefsache: ${D.text}`, 'ask');
}
// Antwort auf den Sonderwunsch (aus decide in boss.js)
export function decideProd(F, W, D, choice, auto) {
  const C = D.s === 2 ? twin(F) : F, P = C.prod, cu = customer(W, D.c), x = W.subs?.[D.c];
  if (!P || !cu || !mine(x, C)) return;
  const d = featDef(P.k, D.f);
  if (choice === 'excl' || choice === 'all') {
    if (P.custom) throw new GameError('Es läuft schon ein Sonderwunsch.');
    const all = choice === 'all' && canBuild(P, D.f);
    const work = Math.round(d.work * (all ? 0.8 : 0.5));
    P.custom = { c: cu.id, f: D.f, all, work, done: 0, due: W.t + Math.round(d.work * 0.9 + 48), bonus: all ? Math.round(D.bonus / 2 / 50) * 50 : D.bonus };
    x.sat = Math.min(100, x.sat + 5);
    clog(C, W, `Sonderwunsch angenommen: ${d.name} für ${cu.name}${all ? ', danach für alle Nutzer' : ''}. Rund ${work} Arbeitsstunden, Abgabe bis ${MONTHS[monthOf(P.custom.due)]} (in ${Math.round(P.custom.due - W.t)} Spielstunden). Deine Entwickler machen das vor dem nächsten Update.`, 'ok');
  } else {
    x.sat = Math.max(0, x.sat - 10);
    clog(C, W, `${auto ? 'Keine Entscheidung getroffen: ' : ''}${cu.name} bekommt die Sonderfunktion nicht und ist etwas verschnupft.`, auto ? 'ko' : undefined);
  }
}
function finishCustom(C, W) {
  const P = C.prod, X = P.custom, cu = customer(W, X.c), d = featDef(P.k, X.f);
  P.custom = null;
  if (!cu) return;
  book(C, 'soft', X.bonus); C.earned += X.bonus;
  const x = W.subs?.[X.c];
  if (mine(x, C)) x.sat = Math.min(100, x.sat + 20);
  P.bugs += 4;
  if (X.all && canBuild(P, X.f)) {
    P.feats.push(X.f); P.feat++; P.ver = [P.ver[0], P.ver[1] + 1];
    const n = fulfil(C, W, X.f);
    clog(C, W, `Sonderwunsch erledigt: ${cu.name} hat ${d.name} und zahlt ${eur(X.bonus)}. Mit ${P.name} ${verText(P)} haben es jetzt alle Nutzer${n ? `, ${n} hatten es sich gewünscht` : ''}.`, 'ok');
  } else clog(C, W, `Sonderwunsch erledigt: ${cu.name} hat jetzt ${d.name} und zahlt ${eur(X.bonus)}. Der Kunde ist begeistert.`, 'ok');
  pop(W, cu.x, cu.y, 'star', d.name, C);
}
function failCustom(C, W) {
  const P = C.prod, X = P.custom, cu = customer(W, X.c);
  P.custom = null;
  const x = W.subs?.[X.c];
  if (mine(x, C)) x.sat = Math.max(0, x.sat - 25);
  C.rep = Math.max(0, C.rep - 3);
  if (cu) clog(C, W, `Der Sonderwunsch von ${cu.name} ist nicht rechtzeitig fertig geworden. Kein Geld, und der Kunde ist ziemlich sauer.`, 'ko');
}

// ---------- Produkt verkaufen ----------
// Was das Produkt wert ist, hängt an Einnahmen, Bewertung und Nachfrage. Bei wenig Nutzern oder schlechten Sternen will es keiner.
// Kaufpreis: rund 40 Tage Gewinn (Abo minus Hosting), mehr bei guten Sternen und freiem Markt.
// Junge Produkte und Firmen, die gerade erst ein Produkt verkauft haben, bekommen deutlich weniger geboten.
function exitOffer(W, C) {
  const P = C.prod, n = mySubs(W, C).length, profit = incomeOf(W, C) - hostOf(W, C);
  if (!P.launched || n < 3 || (P.stars ?? 3) < 2 || profit <= 0) return null;
  const targets = targetsOf(W, C).length, room = Math.max(0, targets * PROD.maxShare - n) / Math.max(1, targets);
  const age = clamp(PROD.exitYoung + (1 - PROD.exitYoung) * ((W.t - P.launched) / PROD.exitMature), PROD.exitYoung, 1);
  const recent = (C.exits || []).filter((t) => W.t - t < PROD.exitMemory).length;
  const v = profit * PROD.exitDays * (0.5 + (P.stars ?? 3) / 5) * (0.8 + room) * (0.85 + rnd() * 0.3) * (1 + featWeight(P.feats.length) * 0.04) * (P.bugs > 50 ? 0.7 : 1)
    * age * Math.pow(PROD.exitRepeat, recent);
  return Math.max(1000, Math.round(v / 1000) * 1000);
}
function sellProduct(W, C) {
  unlink(W, C);
  const P = C.prod, O = P.offer, buyer = O.buyer && W.companies[O.buyer];
  book(C, 'exit', O.price); C.earned += O.price; C.rep += 15;
  for (const e of C.staff) if (onProduct(e, C)) { e.pid = 0; e.auto = false; }
  const subs = mySubs(W, C);
  if (buyer && !buyer.prod) {
    buyer.prod = { ...P, ad: null, plans: false, offer: null, custom: null, reps: [], tempo: 'normal' };
    if (softLvl(buyer) < 2) { const plot = devPlot(W, buyer); buyer.soft = { lvl: 2, build: null, ...(plot ? { x: plot.x, y: plot.y, d: plot.d } : {}) }; }
    for (const [, x] of subs) { x.co = buyer.id; delete x.s; }
    worldLog(W, `💰 ${C.name} verkauft ${P.name} an ${buyer.name}. Die Nutzer bekommen einen neuen Ansprechpartner.`, 'prodsale');
  } else {
    for (const [cid] of subs) delete W.subs[cid];
    worldLog(W, `💰 ${C.name} verkauft ${P.name} an einen Konzern aus der Großstadt. Der stellt es in Funkelfurt ein, die Nutzer suchen sich etwas Neues.`, 'prodsale');
  }
  chron(C, W, '💰', `${P.name} für ${eur(O.price)} verkauft`);
  adm(W, 'soft', `${C.name} verkauft ${P.name} für ${eur(O.price)} an ${buyer ? buyer.name : 'Großstadt-Konzern'}`, C.id);
  C.exitBan = { k: P.k, until: W.t + 336 };
  C.exits = [...(C.exits || []).filter((t) => W.t - t < PROD.exitMemory), W.t];
  C.prod = null;
  clog(C, W, `Verkauft! ${P.name} bringt dir ${eur(O.price)}. Laut Vertrag darfst du zwei Wochen lang kein neues Produkt für ${whoText(P.k)} anfangen, alles andere geht sofort.`, 'ok');
}

// Produkt einstellen: kein Erlös, Nutzer verlieren ihr Werkzeug und sind sauer. Danach ist der Weg frei für ein neues Produkt.
function dropProduct(W, C) {
  unlink(W, C);
  const P = C.prod, subs = mySubs(W, C), n = subs.length;
  for (const e of C.staff) if (onProduct(e, C)) { e.pid = 0; e.auto = false; }
  for (const [cid] of subs) { delete W.subs[cid]; (W.subCool ||= {})[`${cid}:${C.id}`] = W.t + 336; }
  C.decisions = (C.decisions || []).filter((D) => D.kind !== 'prodwish' || (D.s || 1) !== slotOf(C));
  const loss = P.launched ? Math.min(15, Math.ceil(n / 2)) : 0;
  C.rep = Math.max(0, C.rep - loss);
  if (P.launched) {
    worldLog(W, `🗑️ ${C.name} stellt ${P.name} ein.${n ? ` ${n === 1 ? 'Ein Nutzer muss' : `${n} Nutzer müssen`} sich etwas Neues suchen.` : ''}`, 'prodend');
    chron(C, W, '🗑️', `${P.name} eingestellt`);
  }
  adm(W, 'soft', `${C.name} stellt ${P.name} ein (${n} Nutzer)`, C.id);
  C.prod = null;
  clog(C, W, P.launched
    ? `${P.name} ist eingestellt.${n ? ` ${n === 1 ? 'Ein Nutzer ist' : `${n} Nutzer sind`} verärgert, das kostet etwas Ruf.` : ''} Deine Entwickler sind wieder frei, und du kannst ein neues Produkt anfangen.`
    : `Die Arbeit an ${P.name} ist abgebrochen. Deine Entwickler sind wieder frei, und du kannst ein neues Produkt anfangen.`, 'ok');
}

// ---------- Nutzer: abonnieren, zahlen, melden Fehler, kündigen ----------

// Laufende Werbung: mehr Interesse, je nach Art besonders bei kleinen oder großen Kunden
const adBoost = (P, cu, W) => { const A = P.ad?.until > W.t && CAMPAIGNS[P.ad.k]; return A ? A.boost * ((isBig(cu) ? A.big : A.small) || 1) : 1; };
function appeal(W, C, cu, stats) {
  const P = C.prod, st = stats.get(P);
  if ((W.subCool?.[`${cu.id}:${C.id}`] || 0) > W.t) return 0;
  const priceF = clamp(1.6 - pctFeel(P, cu) / 100, 0.1, 1.2);
  const repF = 0.6 + C.rep / (C.rep + 800);
  const featF = 0.8 + 0.2 * featWeight(P.feat), eff = prodEff(P);
  const effF = (1 + eff.app) * (1 + (isBig(cu) ? eff.big : eff.small)) * (1 + (atPort(cu) ? eff.port : 0));
  const starF = P.stars != null ? 0.6 + 0.1 * P.stars : 1;
  const fan = P.fans?.[cu.id] > W.t ? 3 : 1, hype = P.hype > W.t ? PROD.hypeF : 1;
  const ownF = W.contracts[cu.id]?.co === C.id ? 2 : 1;
  const near = st.byD.get(cu.d) || { fans: 0, haters: 0 };
  const buzz = Math.min(2.5, 1 + 0.15 * near.fans) * Math.max(0.4, 1 - 0.15 * near.haters);
  const season = PRODUCTS[P.k].months?.includes(monthOf(W.t)) ? 2 : 1;
  const viral = P.viral?.until > W.t && P.viral.d === cu.d ? 4 : 1;
  const cap = st.users >= PROD.maxShare * Math.max(1, st.targets) ? 0.1 : 1;
  const bugF = P.bugs > 55 ? 0.6 : 1; // Wenn es brennt, spricht sich das herum
  return priceF * adBoost(P, cu, W) * repF * featF * effF * starF * fan * hype * ownF * buzz * season * viral * cap * bugF;
}

function stepSubs(W, h) {
  const prods = allProds(W).filter((C) => C.prod.launched);
  if (!W.subs) { if (!prods.length) return; W.subs = {}; }
  for (const [cid, x] of Object.entries(W.subs)) if (!firmOf(W, x)?.prod?.launched || !customer(W, Number(cid))) delete W.subs[cid];
  if (!prods.length) return;
  // Kennzahlen je Produkt: Nutzer, Zielgruppe, Fans und Unzufriedene je Stadtteil
  const stats = new Map(prods.map((C) => [C.prod, { users: 0, targets: targetsOf(W, C).length, byD: new Map() }]));
  for (const [cid, x] of Object.entries(W.subs)) {
    const st = stats.get(firmOf(W, x).prod), cu = customer(W, Number(cid));
    st.users++;
    const d = st.byD.get(cu.d) || { fans: 0, haters: 0 };
    if (x.sat >= HAPPY) d.fans++; else if (x.sat < UNHAPPY) d.haters++;
    st.byD.set(cu.d, d);
  }
  for (const cu of W.customers) {
    const x = W.subs[cu.id];
    if (x) {
      const C = firmOf(W, x), P = C.prod, fee = prodFee(C, cu), eff = prodEff(P), feel = pctFeel(P, cu);
      // Abo und Hosting
      book(C, 'soft', (fee / 24) * h); C.earned += (fee / 24) * h;
      book(C, 'host', -(hostCost(C, cu) / 24) * h);
      if (x.mod && linkedProds(C)) { const mf = modFee(C, cu, x); book(C, 'soft', (mf / 24) * h); C.earned += (mf / 24) * h; book(C, 'host', -(modHost(C, cu, x) / 24) * h); }
      const loyal = eff.loyal * (x.mod ? LINK.loyal : 1);
      // Zufriedenheit pendelt sich ein: Funktionen gut, Fehler und hoher Preis schlecht
      const target = 66 + (featWeight(P.feat) - 1) * 3 + eff.sat - P.bugs * 0.35 - Math.max(0, feel - 100) * 0.4 + Math.max(0, 100 - feel) * 0.1 + (W.contracts[cu.id]?.co === C.id ? 4 : 0)
        - Math.min(PROD.repsMax, P.reps.length * PROD.repsSat);
      x.sat = clamp(x.sat + (target - x.sat) * Math.min(1, 0.03 * h), 0, 100);
      // Fehlermeldungen: je mehr versteckte Fehler, desto öfter
      const busy = PRODUCTS[P.k].busy && seasonFor(W, cu)?.id === PRODUCTS[P.k].busy ? 2 : 1;
      if (rnd() < 0.003 * (0.2 + P.bugs / 25) * busy * eff.reps * h) {
        if (P.reps.length < 25) P.reps.push({ id: nextId(W), c: cu.id, at: W.t, due: W.t + PROD.patience, left: ri(10, 25) / 10 });
        else x.sat = Math.max(0, x.sat - 3); // niemand antwortet mehr
      }
      // Kündigen, wenn es dauerhaft nicht passt
      // Wünsche: Nutzer sagen ab und zu, was ihnen fehlt
      if (!C.bot && rnd() < 0.004 * h) addWish(C, W, cu, true);
      // Bewertungen
      if (rnd() < 0.002 * h) review(C, W, cu, x.sat);
      if (x.sat < 30 && W.t - x.since > 24 && rnd() < 0.02 * h * loyal) {
        delete W.subs[cu.id]; dropWish(P, cu.id);
        (W.subCool ||= {})[`${cu.id}:${C.id}`] = W.t + 168;
        P.reps = P.reps.filter((r) => r.c !== cu.id);
        if (!C.bot) { clog(C, W, `${fill(pick(PROD_TEXT.cancel), { c: cu.name, p: P.name })} ${P.pct > 115 ? 'Zu teuer für das, was es kann, heißt es.' : 'Zu viele Fehler, heißt es.'}`, 'ko'); pop(W, cu.x, cu.y, 'warn', `Kündigt ${P.name}`, C, true); }
        continue;
      }
      if (linkedProds(C)) stepModule(C, W, cu, x, h);
      // Wechsel zu einem deutlich besseren Produkt (frisch gestartete Produkte sind ein paar Tage geschützt)
      // Mit Datenübernahme fällt der Umzug zu diesem Anbieter leichter: öfter und schon bei kleinerem Vorsprung
      const tug = x.sat < 50 ? Math.max(1, ...prods.filter((F) => F.prod !== P && F.prod.k === P.k).map((F) => prodEff(F.prod).pull)) : 1;
      if (x.sat < 50 && W.t - P.launched >= PROD.protect && rnd() < 0.004 * h * loyal * tug) {
        const mine = appeal(W, C, cu, stats), lure = (F) => appeal(W, F, cu, stats) * prodEff(F.prod).pull;
        const alt = prods.filter((F) => F.prod !== P && F.prod.k === P.k && DISTRICTS[cu.d].lvl <= F.lvl).sort((a, b) => lure(b) - lure(a))[0];
        if (alt && lure(alt) > mine * 1.3 && (tug === 1 || rnd() < prodEff(alt.prod).pull / tug)) {
          W.subs[cu.id] = { ...subRec(alt, 65), since: W.t };
          P.reps = P.reps.filter((r) => r.c !== cu.id); dropWish(P, cu.id);
          AW.note(alt, 'appNew');
          if (!C.bot) clog(C, W, `${cu.name} ist von ${P.name} zu ${alt.prod.name} (${alt.name}) gewechselt.`, 'ko');
          if (!alt.bot) clog(alt, W, `${cu.name} wechselt von ${P.name} (${C.name}) zu deinem ${alt.prod.name}.`, 'ok');
        }
      }
      continue;
    }
    // Neue Nutzer: Kunden der Zielgruppe schauen sich passende Produkte an
    const cands = offGrid(W, cu) ? [] : prods.filter((C) => prodTarget(C.prod.k, cu) && DISTRICTS[cu.d].lvl <= C.lvl);
    if (!cands.length) continue;
    // Interessenten wünschen sich auch etwas
    for (const C of cands) if (!C.bot && rnd() < 0.0012 * h) addWish(C, W, cu, false);
    const ap = cands.map((C) => appeal(W, C, cu, stats)), sum = ap.reduce((a, b) => a + b, 0);
    if (!sum || rnd() >= 0.006 * sum * h) continue;
    let r = rnd() * sum, i = 0;
    while (i < ap.length - 1 && r >= ap[i]) { r -= ap[i]; i++; }
    const C = cands[i];
    W.subs[cu.id] = { ...subRec(C, 70), since: W.t };
    stats.get(C.prod).users++;
    if (C.prod.fans) delete C.prod.fans[cu.id];
    if (C.prod.ad) C.prod.ad.got++;
    AW.note(C, 'appNew');
    if (!C.bot) { const line = pick(PROD_TEXT.userLines); clog(C, W, `📱 ${fill(pick(PROD_TEXT.users), { c: cu.name, p: C.prod.name })} (+${eur(prodFee(C, cu))} pro Tag)${line ? ` ${line}` : ''}`, 'ok'); }
    pop(W, cu.x, cu.y, 'star', C.prod.name, C, !!C.bot);
  }
}

// Zusatzmodul: Zufriedene Nutzer nehmen das andere Produkt dazu, enttäuschte bestellen es wieder ab
function stepModule(C, W, cu, x, h) {
  const F = C.real || C, O = slotOf(C) === 2 ? F.prod : F.prod2; // das andere Produkt
  if (!x.mod) {
    if (x.sat < LINK.sat || rnd() >= LINK.rate * h * clamp(1.6 - pctFeel(O, cu) / 100, 0.1, 1.2) * (prodTarget(O.k, cu) ? 2 : 1)) return;
    x.mod = true;
    clog(C, W, `🔗 ${cu.name} nimmt ${O.name} als Zusatzmodul dazu (+${eur(modFee(C, cu, x))} pro Tag).`, 'ok');
    pop(W, cu.x, cu.y, 'star', O.name, C);
  } else if (x.sat < 40 && rnd() < 0.01 * h) {
    delete x.mod;
    clog(C, W, `${cu.name} ist unzufrieden und bestellt das Zusatzmodul ${O.name} wieder ab.`, 'ko');
  }
}

// Sterne: gleiten zur Zufriedenheit der Nutzer, offene Fehlermeldungen ziehen runter. Erst ab 3 Nutzern.
function stepStars(W, h) {
  for (const C of allProds(W)) {
    const P = C.prod;
    if (!P?.launched) continue;
    const subs = mySubs(W, C);
    if (subs.length < 3) { if (!subs.length) P.stars = null; continue; }
    const avg = subs.reduce((a, [, x]) => a + x.sat, 0) / subs.length;
    const goal = clamp(1 + (avg - 25) / 13.75 - Math.max(0, P.reps.length - 5) * 0.05, 1, 5);
    P.stars = P.stars == null ? goal : P.stars + (goal - P.stars) * Math.min(1, 0.02 * h);
  }
}
function review(C, W, cu, sat) {
  const P = C.prod, s = clamp(Math.round(1 + (sat - 25) / 13.75), 1, 5);
  P.revs ||= [];
  P.revs.unshift({ c: cu.name, s, text: pick(PROD_TEXT.review[s]), t: Math.round(W.t) });
  if (P.revs.length > 4) P.revs.length = 4;
}
function addWish(C, W, cu, user) {
  const P = C.prod;
  P.wishes ||= {};
  if (Object.values(P.wishes).some((ids) => ids.includes(cu.id))) return;
  const open = openFeats(P);
  if (!open.length) return;
  // Große Kunden wünschen sich eher Funktionen für große Kunden, kleine eher die für kleine
  const w = open.map(([, d]) => 1 + 4 * (isBig(cu) ? d.eff.big || 0 : d.eff.small || 0) + 2 * (d.eff.app || 0) + (d.eff.sat || 0) / 4);
  let r = rnd() * w.reduce((a, b) => a + b, 0), i = 0;
  while (i < w.length - 1 && r >= w[i]) { r -= w[i]; i++; }
  const [f, d] = open[i], first = !P.wishes[f];
  (P.wishes[f] ||= []).push(cu.id);
  if (first || rnd() < 0.3) clog(C, W, `💡 ${fill(pick(user ? PROD_TEXT.wish : PROD_TEXT.wishOut), { c: cu.name, p: P.name, f: `${d.icon} ${d.name}` })}${first ? '' : ` Das wünschen sich jetzt schon ${P.wishes[f].length}.`}`, 'fun');
}
function dropWish(P, cid) {
  for (const [f, ids] of Object.entries(P.wishes || {})) { const i = ids.indexOf(cid); if (i >= 0) { ids.splice(i, 1); if (!ids.length) delete P.wishes[f]; } }
}

// ---------- Computer-Firma mit eigenem Produkt ----------
// Eine Computer-Firma zieht ein paar Spieltage nach dem ersten Produkt eines Spielers nach.
function stepBotProduct(W) {
  if (W.botProd || W.botProdAt == null || W.t < W.botProdAt) return;
  const bots = Object.values(W.companies).filter((C) => C.bot && !C.prod).sort((a, b) => b.lvl - a.lvl || b.rep - a.rep);
  const C = bots[0];
  if (!C) return;
  W.botProd = true;
  const count = (k) => allProds(W).filter((F) => F.prod.k === k).length;
  const ks = Object.keys(PRODUCTS), min = Math.min(...ks.map(count)), k = pick(ks.filter((x) => count(x) === min));
  const used = new Set(allProds(W).map((F) => F.prod.name));
  const plot = devPlot(W, C);
  C.soft = { lvl: 2, build: null, ...(plot ? { x: plot.x, y: plot.y, d: plot.d } : {}) };
  C.prod = { ...newProduct(k, pick(PROD_NAMES.filter((n) => !used.has(n))) || 'Klickwerk', W), pct: 95 };
  worldLog(W, `🧑‍💻 ${C.name} steigt in die Softwareentwicklung ein und arbeitet an einem Produkt für ${whoText(k)}.`);
  adm(W, 'soft', `Computer-Firma ${C.name} startet ein eigenes Produkt (${PRODUCTS[k].name})`, C.id);
}

export function stepSoftware(W, h) {
  for (const C of Object.values(W.companies)) {
    if (C.soft?.build) stepBuild(C, W);
    promote(W, C);
    for (const S of slots(C)) {
      if (!S.prod) continue;
      S.prod.feats ||= []; S.prod.wishes ||= {}; // ältere Spielstände
      stepProduct(S, W, h);
      if (S.prod?.launched) { stepPeak(S, W, h); if (rnd() < 0.003 * h) makeCustom(S, W); }
      if (S.prod?.offer && W.t > S.prod.offer.until) S.prod.offer = null;
    }
  }
  stepSubs(W, h);
  stepStars(W, h);
  stepBotProduct(W);
}

// Warum sich die beiden Produkte gerade nicht verknüpfen lassen ('' = geht)
function linkBlock(F) {
  if (!F.prod || !F.prod2) return 'Zum Verknüpfen brauchst du zwei eigene Produkte.';
  if (F.linked) return 'Deine Produkte sind schon verknüpft.';
  if (F.prod.job?.kind === 'link' || F.prod2.job?.kind === 'link') return 'Die Verknüpfung ist schon in Arbeit.';
  const late = [F.prod, F.prod2].filter((P) => !P.launched);
  if (late.length) return `Erst muss Version 1.0 von ${late.map((P) => P.name).join(' und ')} fertig sein.`;
  const miss = [F.prod, F.prod2].filter((P) => !P.feats?.includes(LINK.need));
  return miss.length ? `Dafür braucht ${miss.map((P) => P.name).join(' und ')} die Funktion „${featDef('common', LINK.need).name}“.` : '';
}

// ---------- Aktionen ----------

const RENAME_WAIT = 72; // Spielstunden zwischen zwei neuen Namen für ein veröffentlichtes Produkt
export function softAct(W, F, a) {
  // slot 2 = zweites Produkt (gibt es nur mit der Software-Zentrale)
  if (Number(a.slot) === 2 && !F.prod2 && a.type !== 'prodStart' && a.type !== 'softBuild') throw new GameError('Du hast kein zweites Produkt.');
  const C = Number(a.slot) === 2 ? twin(F) : F, P = C.prod;
  switch (a.type) {
    case 'softBuild': return softBuild(W, F);
    case 'prodStart': {
      if (softLvl(F) < 2) throw new GameError('Ein eigenes Produkt geht erst mit dem Entwicklerhaus (ab Firmenstufe 3).');
      if (F.prod && F.prod2) throw new GameError('Du hast schon zwei eigene Produkte.');
      if (F.prod && softLvl(F) < 3) throw new GameError(`Du hast schon ein eigenes Produkt. Ein zweites geht erst mit der ${SOFT[3].name} (ab Firmenstufe ${SOFT[3].lvl}).`);
      const D = own(PRODUCTS, a.k);
      if (!D) throw new GameError('Diese Produktidee gibt es nicht.');
      if (F.prod?.k === a.k) throw new GameError(`Für ${whoText(a.k)} hast du schon ${F.prod.name}. Das zweite Produkt muss für eine andere Zielgruppe sein.`);
      if (C.exitBan?.k === a.k && W.t < C.exitBan.until) throw new GameError(`Laut Kaufvertrag darfst du noch ${Math.ceil(C.exitBan.until - W.t)} Spielstunden kein Produkt für ${whoText(a.k)} anfangen.`);
      const name = cleanName(a.name, 24) || D.name;
      if (allProds(W).some((X) => X.prod.name.toLowerCase() === name.toLowerCase())) throw new GameError('So heißt schon ein anderes Produkt in der Stadt.');
      if (F.prod) F.prod2 = newProduct(a.k, name, W); else F.prod = newProduct(a.k, name, W);
      chron(C, W, '💡', `Arbeit an ${name} begonnen`);
      clog(C, W, `Los geht’s: Dein Team entwickelt ${name} (${D.name}). Für Version 1.0 brauchen deine Entwickler rund ${PROD.v1} Arbeitsstunden.`, 'ok');
      return `${name}: Entwicklung gestartet`;
    }
    // Neuer Name: vor Version 1.0 jederzeit, danach nur alle paar Tage, denn die ganze Stadt bekommt es mit
    case 'prodRename': {
      if (!P) throw new GameError('Du hast noch kein eigenes Produkt.');
      const name = cleanName(a.name, 24), old = P.name;
      if (name.length < 2) throw new GameError('Der Produktname braucht mindestens 2 Zeichen.');
      if (name === old) return 'Der Name bleibt, wie er ist';
      if (allProds(W).some((X) => X.prod !== P && X.prod.name.toLowerCase() === name.toLowerCase())) throw new GameError('So heißt schon ein anderes Produkt in der Stadt.');
      if (P.launched && W.t < (P.nameNext || 0)) throw new GameError(`Die Nutzer müssen sich erst an den neuen Namen gewöhnen. In ${Math.ceil(P.nameNext - W.t)} Spielstunden geht es wieder.`);
      P.name = name;
      if (P.launched) {
        P.nameNext = W.t + RENAME_WAIT;
        chron(C, W, '✏️', `${old} heißt jetzt ${name}`);
        worldLog(W, `✏️ Neuer Name: ${old} von ${C.name} heißt jetzt ${name}.`);
      }
      adm(W, 'soft', `${C.name} benennt ${old} um in ${name}`, C.id);
      return `Dein Produkt heißt jetzt ${name}`;
    }
    case 'prodVersion': {
      if (!P?.launched) throw new GameError('Erst muss Version 1.0 fertig sein.');
      if (P.job) throw new GameError('Es läuft schon eine neue Version.');
      if (a.kind !== 'minor' && a.kind !== 'major') throw new GameError('Unbekannte Version');
      let f = null;
      if (a.kind === 'major') {
        f = typeof a.f === 'string' && featDef(P.k, a.f) ? a.f : null;
        if (!f) throw new GameError('Such dir aus, welche Funktion ins Update kommt.');
        if (P.feats.includes(f)) throw new GameError('Diese Funktion ist schon drin.');
        if (!canBuild(P, f)) throw new GameError(`Dafür braucht ${P.name} zuerst: ${featName(P, featDef(P.k, f).need)}.`);
      }
      P.job = { kind: a.kind, f, work: f ? featDef(P.k, f).work : PROD.minor, done: 0, qs: 0, qh: 0 };
      const v = a.kind === 'minor' ? `${P.ver[0]}.${P.ver[1] + 1}` : `${P.ver[0] + 1}.0`;
      clog(C, W, a.kind === 'minor' ? `Version ${v} von ${P.name} ist geplant: Fehler aufräumen (rund ${PROD.minor} Arbeitsstunden).` : `Version ${v} von ${P.name} ist geplant: ${featName(P, f)} (rund ${P.job.work} Arbeitsstunden).`, 'ok');
      return `Version ${v} geplant`;
    }
    case 'prodTempo': {
      if (!P) throw new GameError('Du hast noch kein eigenes Produkt.');
      if (!own(TEMPO, a.tempo)) throw new GameError('Unbekanntes Tempo');
      P.tempo = a.tempo;
      return null;
    }
    case 'prodPrice': {
      if (!P) throw new GameError('Du hast noch kein eigenes Produkt.');
      const pct = Math.round(Number(a.pct) / 5) * 5;
      if (!Number.isFinite(pct)) throw new GameError('Ungültiger Preis');
      P.pct = clamp(pct, 60, 150);
      return null;
    }
    // Zwei veröffentlichte Produkte verknüpfen: Arbeit läuft an dem Produkt, das gerade gewählt ist
    case 'prodLink': {
      const why = linkBlock(F);
      if (why) throw new GameError(why);
      if (P.job) throw new GameError(`An ${P.name} läuft schon eine neue Version. Danach geht es.`);
      P.job = { kind: 'link', work: LINK.work, done: 0, qs: 0, qh: 0 };
      clog(C, W, `${F.prod.name} und ${F.prod2.name} werden verknüpft (rund ${LINK.work} Arbeitsstunden).`, 'ok');
      return 'Verknüpfung geplant';
    }
    // Ein Preis für alle oder die Pakete Basis und Profi
    case 'prodPlans': {
      if (!P) throw new GameError('Du hast noch kein eigenes Produkt.');
      if (a.on && P.feats.length < PLANS.min) throw new GameError(`Für zwei Pakete braucht ${P.name} mindestens ${PLANS.min} eingebaute Funktionen, sonst hat das Profi-Paket nichts zu bieten.`);
      P.plans = !!a.on;
      return P.plans ? `${P.name} gibt es jetzt als Basis und Profi` : `${P.name} hat wieder einen Preis für alle`;
    }
    case 'prodAd': {
      if (!P?.launched) throw new GameError('Werben kannst du erst für ein veröffentlichtes Produkt.');
      const A = own(CAMPAIGNS, a.k);
      if (!A) throw new GameError('Diese Werbung gibt es nicht.');
      if (P.ad) throw new GameError('Es läuft schon eine Werbung für dieses Produkt.');
      if (W.t < (P.adNext || 0)) throw new GameError(`Gerade erst geworben. In ${Math.ceil(P.adNext - W.t)} Spielstunden lohnt es sich wieder.`);
      if (C.cash < A.price) throw new GameError(`${A.name} kostet ${eur(A.price)}. So viel ist nicht auf dem Konto.`);
      book(C, 'werb', -A.price);
      P.ad = { k: a.k, until: W.t + A.hours, got: 0 };
      clog(C, W, `${A.icon} Werbung für ${P.name} läuft: ${A.name} (${eur(A.price)}, ${A.hours} Spielstunden).`, 'ok');
      if (a.k === 'messe') worldLog(W, `📣 ${C.name} zeigt ${P.name} auf der Messe. Es gibt Kugelschreiber.`, 'hype');
      return `${A.name} gestartet`;
    }
    case 'prodAssign': {
      if (!P) throw new GameError('Du hast noch kein eigenes Produkt.');
      const e = C.staff.find((x) => x.id === Number(a.employeeId));
      if (!e) throw new GameError('Mitarbeiter nicht gefunden');
      if (a.on) {
        if (e.role !== 'dev') throw new GameError('Am Produkt arbeiten nur Entwickler.');
        if (e.sickUntil > W.t) throw new GameError(`${e.name} ist krank.`);
        if (e.trainUntil > W.t) throw new GameError(`${e.name} ist gerade in einer Schulung.`);
        if (e.busyUntil > W.t) throw new GameError(`${e.name} ist gerade nicht im Büro.`);
        e.pid = pidOf(C); e.auto = false; delete e.ticketHold; delete e.softHold;
      } else if (onProduct(e, C)) { e.pid = 0; e.auto = false; e.softHold = W.t + SOFT_HOLD; }
      return null;
    }
    case 'prodOffer': {
      if (!P?.launched) throw new GameError('Verkaufen kann man erst ein veröffentlichtes Produkt.');
      if (P.offer) throw new GameError('Es liegt schon ein Angebot auf dem Tisch.');
      if (W.t < (P.offerAt || -1e9) + 72) throw new GameError(`Die Käufer haben gerade erst abgewunken. Frag in ${Math.ceil(P.offerAt + 72 - W.t)} Spielstunden noch mal.`);
      P.offerAt = W.t;
      const price = exitOffer(W, C);
      if (!price) { clog(C, W, `Du hast dich nach Käufern für ${P.name} umgehört. Niemand will es haben: zu wenige Nutzer oder zu schlechte Bewertungen.`, 'ko'); return 'Kein Interesse'; }
      const bots = Object.values(W.companies).filter((X) => X.bot && !X.prod);
      const buyer = bots.length && rnd() < 0.6 ? pick(bots) : null;
      P.offer = { price, buyer: buyer?.id || null, until: W.t + 24 };
      clog(C, W, `${buyer ? buyer.name : 'Ein Konzern aus der Großstadt'} würde ${P.name} für ${eur(price)} kaufen. Das Angebot gilt 24 Spielstunden.`, 'ask');
      return `Angebot: ${eur(price)}`;
    }
    case 'prodSell': {
      if (!P?.offer) throw new GameError('Es liegt kein Kaufangebot vor.');
      if (W.t > P.offer.until) { P.offer = null; throw new GameError('Das Angebot ist abgelaufen.'); }
      const price = P.offer.price;
      sellProduct(W, C);
      promote(W, F);
      return `Verkauft für ${eur(price)}`;
    }
    case 'prodDrop': {
      if (!P) throw new GameError('Du hast kein eigenes Produkt.');
      if (a.name !== P.name) throw new GameError('Bitte bestätige, welches Produkt du einstellen willst.');
      const name = P.name;
      dropProduct(W, C);
      promote(W, F);
      return `${name} eingestellt`;
    }
    case 'prodDecline': {
      if (!P?.offer) throw new GameError('Es liegt kein Kaufangebot vor.');
      P.offer = null;
      return null;
    }
    default: return undefined;
  }
}

// ---------- Ansicht ----------

const bugText = (P, n) => (!P.launched ? 'Zeigt sich erst, wenn echte Nutzer damit arbeiten.' : n < 3 ? 'Noch zu wenige Nutzer, um das zu sagen.'
  : P.bugs < 12 ? 'Läuft rund.' : P.bugs < 30 ? 'Ein paar Macken.' : P.bugs < 55 ? 'Wackelig.' : 'Es brennt an allen Ecken.');
const repText = (k) => (k === 0 ? 'Keine offenen Fehlermeldungen.' : k <= 3 ? 'Ein paar offene Fehlermeldungen.' : k <= 8 ? 'Die Fehlermeldungen stapeln sich.' : 'Das Postfach quillt über.');
const interestOf = (v) => (v >= 0.9 ? 'gefragt' : v >= 0.45 ? 'einige fragen nach' : 'kaum');

const rivalsOf = (W, C, k) => allProds(W).filter((F) => F.id !== C.id && F.prod.k === k).map((F) => ({ name: F.prod.name, firm: F.name, color: F.color, live: !!F.prod.launched, stars: starsOf(F.prod) }));
export function softView(W, C) {
  const lvl = softLvl(C), P = C.prod;
  const out = { lvl, build: C.soft?.build || null, d: C.soft?.d || null, next: SOFT[lvl + 1] ? lvl + 1 : null, prod: null, prod2: null, ideas: null, two: lvl >= 3 };
  // Produktideen: fürs erste Produkt ab Entwicklerhaus, fürs zweite ab Software-Zentrale (andere Zielgruppe als das erste)
  if ((lvl >= 2 && !P) || (lvl >= 3 && P && !C.prod2)) {
    out.ideas = Object.entries(PRODUCTS).filter(([k]) => k !== P?.k).map(([k, D]) => ({ k, name: D.name, icon: D.icon, text: D.text, targets: W.customers.filter((cu) => prodTarget(k, cu)).length, rivals: rivalsOf(W, C, k),
      ban: C.exitBan?.k === k && W.t < C.exitBan.until ? Math.ceil(C.exitBan.until - W.t) : 0, feats: Object.keys(FEATURES[k] || {}).length + Object.keys(FEATURES.common).length }));
  }
  if (P) out.prod = prodView(W, C);
  if (P && C.prod2) {
    out.prod2 = prodView(W, twin(C));
    const mods = modsOf(W, C);
    out.link = { on: linkedProds(C), block: linkBlock(C), work: LINK.work, n: mods.length, income: mods.reduce((a, [cid, x]) => a + modFee(C, customer(W, Number(cid)), x), 0) };
  }
  return out;
}
function prodView(W, C) {
  const P = C.prod, rivals = (k) => rivalsOf(W, C, k);
  {
    const subs = mySubs(W, C), n = subs.length, avg = n ? subs.reduce((a, [, x]) => a + x.sat, 0) / n : null;
    const targets = targetsOf(W, C), sample = targets.filter((cu) => !W.subs?.[cu.id]);
    const devs = C.staff.filter((e) => e.role === 'dev');
    const income = subs.reduce((a, [cid]) => { const cu = customer(W, Number(cid)); return a + (cu ? prodFee(C, cu) : 0); }, 0);
    const market = targets.length ? Math.round(targets.reduce((a, cu) => a + prodMarket(P.k, cu), 0) / targets.length) : PRODUCTS[P.k].fee;
    // Grober Eindruck vom Interesse ohne Zahlen: mittlere Anziehung auf Kunden, die es noch nicht nutzen
    let interest = null;
    if (P.launched && sample.length) {
      const stats = new Map([[P, { users: n, targets: targets.length, byD: new Map() }]]);
      interest = interestOf(sample.slice(0, 30).reduce((a, cu) => a + appeal(W, C, cu, stats), 0) / Math.min(30, sample.length));
    }
    const sec = P.reps.find((r) => r.sec && !r.found);
    return {
      slot: slotOf(C), pid: pidOf(C), k: P.k, name: P.name, icon: PRODUCTS[P.k].icon, kind: PRODUCTS[P.k].name, ver: verText(P), launched: P.launched || null, tempo: P.tempo, pct: P.pct,
      job: P.job ? { kind: P.job.kind, prog: clamp(P.job.done / P.job.work, 0, 1), next: P.job.kind === 'v1' ? '1.0' : P.job.kind === 'link' ? verText(P) : P.job.kind === 'minor' ? `${P.ver[0]}.${P.ver[1] + 1}` : `${P.ver[0] + 1}.0`,
        hours: (() => { const r = devs.filter((e) => onProduct(e, C) && !(e.sickUntil > W.t)).reduce((a, e) => a + workPace(e, W) * ((e.certs || []).includes('arch') ? ARCH_PACE : 1), 0) * paceOf(P); return r ? Math.ceil((P.job.work - P.job.done) / r) : null; })() } : null,
      users: n, targets: targets.length, mood: avg == null ? null : moodOf(avg), bugs: bugText(P, n), reps: repText(P.reps.length), repN: P.reps.length,
      sec: sec ? { due: sec.public ? null : sec.due } : null, income, host: Math.round(hostOf(W, C) * 10) / 10, market, interest,
      viral: P.viral?.until > W.t ? DISTRICTS[P.viral.d]?.name || null : null, rivals: rivals(P.k),
      plans: !!P.plans, plansOk: P.feats.length >= PLANS.min, bigN: targets.filter((cu) => (cu.scale || 1) >= PLANS.from).length,
      proN: P.plans ? subs.filter(([cid]) => { const cu = customer(W, Number(cid)); return cu && planOf(P, cu) === 'pro'; }).length : 0,
      nameWait: P.launched && P.nameNext > W.t ? Math.ceil(P.nameNext - W.t) : 0,
      ad: P.ad ? { k: P.ad.k, until: P.ad.until, got: P.ad.got } : null, adWait: !P.ad && P.adNext > W.t ? Math.ceil(P.adNext - W.t) : 0,
      own: contractsOf(W, C.id).filter(([cid]) => W.subs?.[cid]?.co === C.id).length,
      stars: starsOf(P), revs: P.revs || [],
      feats: (P.feats || []).map((f) => { const d = featDef(P.k, f); return { k: f, name: d.name, icon: d.icon }; }),
      // Funktionskatalog: was noch geht, mit Wünschen und groben Hinweisen auf die Wirkung
      open: openFeats(P).map(([f, d]) => ({ k: f, own: !Object.hasOwn(FEATURES.common, f), name: d.name, icon: d.icon, text: d.text, work: d.work, wish: wishN(P, f), need: d.need && !P.feats?.includes(d.need) ? featName(P, d.need) : null, tags: featTags(d.eff) }))
        .sort((a, b) => b.wish - a.wish || (a.need ? 1 : 0) - (b.need ? 1 : 0) || a.work - b.work),
      jobFeat: P.job?.f ? { name: featName(P, P.job.f), icon: featDef(P.k, P.job.f).icon } : null,
      custom: P.custom ? (() => { const cu = customer(W, P.custom.c), d = featDef(P.k, P.custom.f); return { c: cu?.name || '?', name: d.name, icon: d.icon, all: P.custom.all, prog: clamp(P.custom.done / P.custom.work, 0, 1), due: P.custom.due, bonus: P.custom.bonus }; })() : null,
      peak: PROD_PEAK[P.k] ? { months: PROD_PEAK[P.k].map((m) => MONTHS[m]), now: inPeak(P.k, W), soon: !inPeak(P.k, W) && inPeak(P.k, W, 168), room: !!C.rooms.serverraum, price: ROOMS.serverraum.price } : null,
      offer: P.offer ? { price: P.offer.price, buyer: P.offer.buyer ? W.companies[P.offer.buyer]?.name || null : null, until: P.offer.until } : null,
      offerWait: P.offerAt != null && W.t < P.offerAt + 72 && !P.offer ? Math.ceil(P.offerAt + 72 - W.t) : 0,
    };
  }
}
export const starsOf = (P) => (P?.stars == null ? null : Math.round(P.stars * 2) / 2);
// Grobe Hinweise, wofür eine Funktion gut ist (ohne Zahlen)
function featTags(e) {
  const t = [];
  if (e.app >= 0.3) t.push('viel Interesse'); else if (e.app) t.push('mehr Interesse');
  if (e.big) t.push('große Kunden');
  if (e.small > 0) t.push('kleine Kunden'); else if (e.small) t.push('Kleine murren');
  if (e.port) t.push('beliebt in Salzhafen');
  if (e.pull > 1) t.push('holt Kunden der Konkurrenz');
  if (e.sat > 0) t.push('zufriedener'); else if (e.sat) t.push('nervt etwas');
  if (e.fee) t.push('höherer Preis geht');
  if (e.viral > 1) t.push('Stadtgespräch');
  if (e.loyal < 1) t.push('treuer');
  if (e.reps < 1) t.push('weniger Meldungen');
  if (e.sec < 1) t.push('sicherer');
  if (e.sec > 1) t.push('heikel');
  if (e.host > 1) t.push('teureres Hosting');
  if (e.slow < 1) t.push('macht später mehr Arbeit');
  if (e.bugs) t.push('knifflig');
  return t;
}
// Für die Karte: welche Kunden welches Produkt nutzen (Farbe der Firma)
export function subOf(W, cu, me) {
  const x = W.subs?.[cu.id], F = x && firmOf(W, x);
  if (!F?.prod) return null;
  return { co: F.id, name: F.prod.name, firm: F.name, color: F.color, stars: starsOf(F.prod), mood: me && F.id === me.id ? moodOf(x.sat) : null, mod: x.mod && linkedProds(F) ? (x.s === 2 ? (F.real || F).prod : (F.real || F).prod2).name : null };
}
