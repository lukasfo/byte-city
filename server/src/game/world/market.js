import { dropServices, lostText } from './wechsel.js';
import { modelBonus } from './compute.js';
// Markt: Wartungsverträge, Anfragen, Angebote, Erzrivalen und Vergabe.
// Teil der Spiellogik, zusammengeführt in world.js.
import * as AW from '../awards.js';
import { FULL, SOFTCARE_MORE, ROLES, SERVICES, MANAGED, CORPS, BUILDINGS, DISTRICTS, STADIUM, VENUES, KRITIS, NICHES, AIRPORT, SOFT_SHARE, PACKAGES, PKG_TASTE, pkgOk, CITYHALL, RZ, LANDMARK, FIBER, tier, isNewbie, fame, BID_CERT } from '../data.js';
import { FLAVOR, MOOD_QUOTES, PRICE_QUOTES, PERSONAS, CARE_LINES } from '../texts.js';
import { book } from '../finance.js';
import {
  GameError, rnd, ri, pick, fill, spice, clamp, own, eur, DIRECT_SAT, CARE_GRACE, CARE_DROP, CARE_MIN, special, atVillage, WORK_FACTOR, nextId, chron, clog,
  worldLog, variant, news, fx, pop, trip, freeStaff, customer, sz, msSize, kritisOf, q9, certLock, nicheOf, nichePref, nicheKeep, mspPref, mspKeep, certPower, certMs, kursGroups, stageOf,
  eventFor, lockReason, hasCert, certUnlock, noteCertMiss, marketFee, adm, softLvl, realPlayer, TEST_BLOCK, rzReady, landmarksOf, salesOffice, postFor,
} from './core.js';
import { planStaff } from './staff.js';
import { hasSales, SALES_BID } from './sales.js';
import { catchUpOf } from './boss.js';
import { specBid } from './spec.js';
import { fiberBid, driveHours } from './fiber.js';

// ---------- Managed Services ----------
// Laufende Zusatzdienste für Kunden (W.managed[kundenId][dienst] = { co, fee, sat, since }). Unabhängig vom Wartungsvertrag:
// Ein Kunde kann einzelne Dienste auch bei einer anderen Firma buchen.
export const msFee = (cu, s) => Math.max(3, Math.round(MANAGED[s].fee * msSize(cu, s) * (MANAGED[s].soft ? 1 + SOFTCARE_MORE * Math.max(0, (cu.sw?.k.length || 1) - 1) : 1)));
// Software-Pflege gibt es nur dort, wo die Firma selbst etwas gebaut hat
export const msFits = (C, cu, s) => !MANAGED[s].soft || (!!cu.sw && cu.sw.co === C.id);
export const msBy = (W, coId) => Object.entries(W.managed || {}).flatMap(([cid, m]) => Object.entries(m).filter(([, x]) => x.co === coId).map(([s, x]) => [Number(cid), s, x]));
const SECURITY = ['av', 'firewall', 'backup', 'awareness', 'patch'];
export const tkRecent = (W, cu) => (cu.tk || 0) * Math.exp(-(W.t - (cu.tkT ?? W.t)) / 168); // Tickets der letzten Zeit, klingt nach etwa einer Woche ab
export function msInterest(W, cu, s) {
  let v = MANAGED[s].need[cu.kind] ?? 0.35;
  const per = cu.persona;
  if (per === 'technikfan') v += 0.15;
  if (per === 'sparfuchs') v -= 0.15;
  if (per === 'misstrauisch') v -= 0.05;
  if (per === 'perfektionist' && ['docu', 'patch', 'backup'].includes(s)) v += 0.15;
  if (per === 'ungeduldig' && ['helpdesk', 'sla', 'patch'].includes(s)) v += 0.12;
  if (per === 'chaotisch' && ['docu', 'helpdesk'].includes(s)) v += 0.15;
  if (cu.scare > W.t && SECURITY.includes(s)) v += 0.3; // nach einem Angriff ist plötzlich Geld für Sicherheit da
  // Wer viel Ärger mit Störungen hatte, sieht den Nutzen von Betreuungsdiensten
  if (['patch', 'helpdesk', 'network', 'workplace', 'print', 'sla'].includes(s)) v += Math.min(0.2, tkRecent(W, cu) * 0.04);
  // Wer Tickets einzeln bezahlt, rechnet nach: Bei vielen Tickets lohnt sich die Flatrate
  if (s === 'helpdesk' && W.contracts[cu.id]) v += Math.min(0.15, tkRecent(W, cu) * 0.03);
  // Jeder weitere Dienst muss sich mehr lohnen: Das Budget ist nicht unbegrenzt
  v -= Object.keys(W.managed?.[cu.id] || {}).filter((x) => x !== s).length * 0.05;
  v += (tier(DISTRICTS[cu.d].lvl) - 1) * 0.05;
  return clamp(v, 0.05, 0.95);
}
export const interestText = (v) => (v >= 0.6 ? 'hot' : v >= 0.38 ? 'maybe' : 'low');
export function msBlock(C, W, cu, s) {
  const M = own(MANAGED, s);
  if (!M) return 'Diesen Dienst gibt es nicht.';
  if (M.lvl > C.lvl) return `${M.name} schaltest du mit Stufe ${M.lvl} frei.`;
  if (!msFits(C, cu, s)) return `${M.name} gibt es nur für Software, die du bei diesem Kunden gebaut hast.`;
  if (M.rz && !rzReady(C)) return `Dafür brauchst du ein eigenes ${RZ.name} (Bereich Firma).`;
  if (DISTRICTS[cu.d].lvl > C.lvl) return `Den Stadtteil ${DISTRICTS[cu.d].name} schaltest du mit Stufe ${DISTRICTS[cu.d].lvl} frei.`;
  const kl = certLock(C, cu);
  if (kl) return kl;
  if (!C.staff.some((e) => M.roles.includes(e.role))) return `Dafür brauchst du jemanden als ${M.roles.map((r) => ROLES[r]).join(' oder ')}.`;
  const ct = W.contracts[cu.id];
  if (C.test && ct && realPlayer(W.companies[ct.co])) return TEST_BLOCK;
  if (!ct) return 'Managed Services gibt es nur für Kunden mit Wartungsvertrag.';
  if (ct.co !== C.id && ct.sat >= 50) return 'Der Kunde ist mit seinem Dienstleister zufrieden und hört sich nichts an.';
  if (W.managed?.[cu.id]?.[s]?.co === C.id) return 'Den Dienst hat der Kunde schon bei dir.';
  if ((W.msOffers || []).some((O) => O.c === cu.id && O.s === s && O.co === C.id)) return 'Der Kunde überlegt noch.';
  if ((W.msCool?.[`${cu.id}:${s}:${C.id}`] || 0) > W.t) return 'Der Kunde hat gerade erst abgelehnt. Versuch es in ein paar Tagen wieder.';
  if ((W.msLost?.[`${cu.id}:${s}:${C.id}`] || 0) > W.t) return 'Der Kunde hat den Dienst bei dir gerade erst gekündigt. Gib ihm ein paar Tage.';
  if ((W.msEnded?.[`${cu.id}:${s}:${C.id}`] || 0) > W.t) return 'Du hast den Dienst dort gerade erst beendet. Der Kunde will davon erst mal nichts hören.';
  return '';
}
export function msResolve(W, O) {
  const C = W.companies[O.co], cu = customer(W, O.c);
  if (!C || !cu) return;
  if (!msFits(C, cu, O.s)) { clog(C, W, `Dein Angebot für ${MANAGED[O.s].name} bei ${cu.name} hat sich erledigt: Dort läuft jetzt Software von einer anderen Firma.`); return; }
  const ct = W.contracts[cu.id], cur = W.managed?.[cu.id]?.[O.s], M = MANAGED[O.s];
  const own = ct?.co === C.id, ratio = O.pct / 100, fee = Math.round((msFee(cu, O.s) * O.pct) / 100);
  const interest = msInterest(W, cu, O.s), sat = ct?.sat ?? 0;
  let chance;
  // Zufriedene Stammkunden vertrauen ihrem Dienstleister, buchen aber nur, was ihnen etwas bringt
  if (own && sat >= 60) chance = clamp(0.1 + interest * 1.05 + (sat - 60) / 200, 0.05, 0.95) * (O.pct <= fairPct(sat) ? 1 : clamp(1 - (O.pct - fairPct(sat)) / 40, 0.1, 1));
  else chance = interest * clamp(1.6 - ratio, 0.1, 1.1) * (own ? 0.6 + (sat - 40) / 100 : 0.45);
  if (O.pushy) chance *= 0.6;
  if (certMs(C, O.s)) chance *= 1.15;
  if (O.sales) chance *= 0.94 + O.sales * 0.025; // ein guter Vertriebler überzeugt etwas besser (verdeckt)
  if (cur && cur.co !== C.id) chance *= (cur.fee > fee * 1.1 ? 1 : 0.4) * (cur.sat < 55 ? 1.3 : 0.6);
  if (rnd() < chance) {
    const H = cur && W.companies[cur.co];
    ((W.managed ||= {})[cu.id] ||= {})[O.s] = { co: C.id, fee, sat: 75, since: W.t }; AW.note(C, 'msSold');
    pop(W, cu.x, cu.y, 'star', M.name, C);
    clog(C, W, `${cu.name} bucht ${M.name} für ${eur(fee)} pro Tag.${spice(FLAVOR.msYes, 0.4)}`, 'ok');
    if (H && H !== C) clog(H, W, `${cu.name} hat ${M.name} gekündigt und bei ${C.name} gebucht.`, 'ko');
  } else {
    (W.msCool ||= {})[`${cu.id}:${O.s}:${C.id}`] = W.t + 72;
    const why = ratio > 1.15 ? 'Zu teuer, meint der Kunde.' : chance < 0.2 ? 'Der Kunde sieht dafür gerade keinen Bedarf.' : 'Der Kunde will es sich noch überlegen. Später vielleicht.';
    clog(C, W, `${cu.name} lehnt ${M.name} ab. ${why}${spice(FLAVOR.msNo, 0.4)}`, 'ko');
  }
}
// Wirkung der Dienste auf den Kunden
export function msHas(W, cid, s) { return !!W.managed?.[cid]?.[s]; }
export function msDisrupt(W, cid) { return (msHas(W, cid, 'patch') ? 0.45 : 1) * (msHas(W, cid, 'network') ? 0.75 : 1) * (msHas(W, cid, 'workplace') ? 0.8 : 1); }
export function msSatBonus(W, cid) { return (msHas(W, cid, 'helpdesk') ? 0.25 : 0) + (msHas(W, cid, 'docu') ? 0.08 : 0) + (msHas(W, cid, 'm365') ? 0.1 : 0) + (msHas(W, cid, 'workplace') ? 0.25 : 0) + (msHas(W, cid, 'print') ? 0.06 : 0) + (msHas(W, cid, 'softcare') ? 0.08 : 0) + (W.contracts[cid]?.full ? FULL.bonus : 0); }
// Cyberangriff auf einen Kunden: Schutzdienste wehren ihn ab, ein Backup begrenzt den Schaden
export function cyberAttack(W, cu) {
  const cid = cu.id, ct = W.contracts[cid], H = ct && W.companies[ct.co];
  const shield = 1 - (msHas(W, cid, 'av') ? 0.5 : 1) * (msHas(W, cid, 'firewall') ? 0.6 : 1) * (msHas(W, cid, 'awareness') ? 0.7 : 1) * (msHas(W, cid, 'patch') ? 0.85 : 1);
  if (shield > 0 && rnd() < shield) {
    const best = ['av', 'firewall', 'awareness', 'patch'].map((s) => W.managed[cid][s]).find(Boolean);
    const P = best && W.companies[best.co];
    if (P) { P.rep += 3; best.sat = Math.min(100, best.sat + 10); clog(P, W, `Angriff abgewehrt: Bei ${cu.name} ist eine Schadsoftware an deinem Schutz gescheitert. Der Kunde ist beeindruckt.${spice(FLAVOR.msSaved, 0.5)}`, 'ok'); pop(W, cu.x, cu.y, 'star', 'Angriff abgewehrt', P); }
    if (ct) ct.sat = Math.min(100, ct.sat + 4);
    return;
  }
  cu.scare = W.t + 168;
  const backup = W.managed?.[cid]?.backup;
  if (backup) {
    const P = W.companies[backup.co];
    if (ct) ct.sat = Math.max(0, ct.sat - 6);
    if (P) { P.rep += 2; clog(P, W, `Ransomware bei ${cu.name}! Dank deines Managed Backup sind die Daten nach ein paar Stunden wieder da.`, 'ok'); pop(W, cu.x, cu.y, 'warn', 'Angriff, Backup rettet', P); }
  } else {
    if (ct) ct.sat = Math.max(0, ct.sat - 28 * q9(H));
    if (H) { H.rep = Math.max(0, H.rep - 6); clog(H, W, `Ransomware bei ${cu.name}: Alles verschlüsselt, kein Backup. Der Kunde ist am Boden und fragt, warum ihn niemand gewarnt hat. Für Sicherheit hat er jetzt ein offenes Ohr.`, 'ko'); pop(W, cu.x, cu.y, 'warn', 'Cyberangriff!', H); }
  }
  news(W, backup ? 'cyberSaved' : 'cyber', { c: cu.name });
}

// Stimmung statt Zahlen: Spieler bekommen nur einen Eindruck
// Ein Spruch des Kunden für die Kundenkarte. Wechselt alle paar Spielstunden, nicht bei jedem Abruf.
const MOOD_KEY = (sat) => (sat >= 80 ? 'great' : sat >= 62 ? 'good' : sat >= 48 ? 'meh' : sat >= 30 ? 'bad' : 'angry');
export function customerQuote(W, cu, ct) {
  const slot = Math.floor(W.t / 8), seed = (cu.id * 7919 + slot * 104729) >>> 0;
  const own = PERSONAS[cu.persona]?.quotes || [];
  // Ist der Preis zu hoch, passt der Spruch zur Gesamtstimmung (Arbeit und Rechnung), nicht nur zur Zufriedenheit
  const pricey = ct.fee / marketFee(cu) >= 1.15;
  const list = pricey ? PRICE_QUOTES[ct.sat >= 62 ? 'happy' : 'unhappy'] : seed % 3 === 0 && own.length ? own : MOOD_QUOTES[MOOD_KEY(ct.sat)];
  return list[(seed >>> 2) % list.length];
}

export function moodOf(sat) {
  if (sat >= 80) return { icon: '😊', text: 'sehr zufrieden' };
  if (sat >= 62) return { icon: '🙂', text: 'zufrieden' };
  if (sat >= 48) return { icon: '😐', text: 'wirkt etwas unruhig' };
  if (sat >= 30) return { icon: '😟', text: 'unzufrieden' };
  return { icon: '😠', text: 'ist kurz davor zu kündigen' };
}
export function priceFeel(ratio) {
  if (ratio < 0.85) return 'findet den Preis sehr günstig';
  if (ratio < 1.02) return 'findet den Preis fair';
  if (ratio < 1.15) return 'findet den Preis etwas hoch';
  if (ratio < 1.3) return 'findet den Preis teuer';
  return 'findet den Preis viel zu teuer';
}
export function motText(m) {
  if (m >= 80) return 'hoch motiviert';
  if (m >= 60) return 'gut gelaunt';
  if (m >= 40) return 'etwas genervt';
  if (m >= 25) return 'frustriert';
  return 'denkt an Kündigung';
}

// Wartungskunde holt Vergleichsangebote ein: alle dürfen bieten, der bisherige Dienstleister hat einen Bonus je nach Zufriedenheit
export function retender(W, cu, ct) {
  const mf = marketFee(cu);
  const T = { id: nextId(W), c: cu.id, s: 'wartung', bud: mf * 30, start: W.t, end: W.t + ri(8, 14), bids: {}, incumbent: ct.co, market: mf };
  const H = W.companies[ct.co];
  T.bids[ct.co] = { pct: clamp(Math.round((ct.fee / mf) * 20) * 5, 60, 150), keep: true };
  W.tenders.push(T);
  ct.reviewAfter = W.t + 72;
  adm(W, 'wartung', `${cu.name} holt Vergleichsangebote ein (Kunde von ${H?.name}, Zufriedenheit ${Math.round(ct.sat)}, Preis ${Math.round((ct.fee / mf) * 100)} % vom Marktpreis)`, H?.id);
  clog(H, W, `${cu.name} holt Vergleichsangebote für die Wartung ein. Du bist mit deinem aktuellen Preis dabei. Unter Anfragen kannst du nachbessern.`, 'ask');
  pop(W, cu.x, cu.y, 'warn', 'Sucht Angebote', H);
  news(W, 'seek', { c: cu.name });
}

// Software-Aufträge, die zu diesem Kunden passen (Gebäudeart, höchstens einen Zehner über dem Stadtteil)
export const softFor = (cu) => (special(cu) ? [] : Object.keys(SERVICES).filter((k) => SERVICES[k].soft && SERVICES[k].kinds.includes(cu.kind) && tier(SERVICES[k].lvl) <= tier(DISTRICTS[cu.d].lvl) + 1));
// Kunden, die eine junge Firma direkt fragen, warten geduldig auf ein Angebot (Spielstunden), damit auch dran ist,
// wer nur ein paar Mal am Tag reinschaut. Liegt das Angebot vor, entscheiden sie bald (siehe placeBid).
const FIRST_WAIT = [40, 56], FIRST_DECIDE = [3, 6];
export function newTender(W, cu, s, opener, starter) {
  // Gibt es in der Stadt eine Softwarebude, fragen Kunden ab und zu auch Software an
  if (!s && !opener && rnd() < SOFT_SHARE * (Object.values(W.companies).some((C) => softLvl(C)) ? 1 : 0.4)) { const soft = softFor(cu); if (soft.length) s = pick(soft); } // ohne Bude in der Stadt seltener, dann stehen sie gesperrt in der Liste
  // Meist kleinere Aufträge, die zur Freischaltstufe des Stadtteils passen, ab und zu größere
  const basic = cu.services.filter((x) => tier(SERVICES[x].lvl) <= tier(DISTRICTS[cu.d].lvl));
  s = s || (basic.length && rnd() < 0.65 && cu.kind !== 'cityhall' ? pick(basic) : pick(cu.services));
  const sv = SERVICES[s];
  const ev = eventFor(W, s, cu.d);
  const groups = sv.kurs ? kursGroups(cu) : 0;
  const kr = kritisOf(cu);
  const ni = cu.corp == null ? nicheOf(cu) : null;
  const mult = (ev?.budget || 1) * (groups || 1 + (sz(cu) - 1) * 0.25) * (kr ? KRITIS.budget : 1) * (ni ? NICHES[ni].budget : 1) * (atVillage(cu) ? FIBER.way : 1); // die Anfahrt ins Dorf zahlt der Kunde mit
  const T = { id: nextId(W), c: cu.id, s, ...(groups ? { groups } : {}), bud: Math.round((ri(sv.bud[0], sv.bud[1]) * mult) / 50) * 50, start: W.t, end: W.t + (cu.corp != null ? ri(18, 30) : tier(DISTRICTS[cu.d].lvl) === 1 && tier(sv.lvl) === 1 ? ri(8, 16) : ri(4, 10)), bids: {} };
  if (kr) T.kritis = kr;
  if (cu.corp != null) { T.corp = true; worldLog(W, `${CORPS[cu.corp].icon} ${cu.name} sucht einen Partner: ${sv.name}. Das wird groß.`, 'corp'); }
  if (cu.kind === 'stadium') worldLog(W, `${STADIUM.icon} ${fill(variant(W, 'stadium', STADIUM.lines), { s: sv.name })}`);
  if (VENUES[cu.kind]) worldLog(W, `${VENUES[cu.kind].icon} ${fill(variant(W, cu.kind, VENUES[cu.kind].lines), { s: sv.name })}`);
  if (cu.kind === 'airport') worldLog(W, `${AIRPORT.icon} ${fill(variant(W, 'airport', AIRPORT.lines), { s: sv.name })}`);
  // Rathaus: öffentliche Ausschreibung, keine Direktanfragen, der günstigste zugelassene Preis gewinnt
  if (cu.kind === 'cityhall') {
    T.pub = true;
    if (sv.lm) { T.end = W.t + ri(36, 60); worldLog(W, `${CITYHALL.icon} Großes Vorhaben im Rathaus: ${sv.name}. Mitbieten dürfen nur Digitalkonzerne, und wer es baut, setzt der Stadt ein Wahrzeichen.`); }
    else worldLog(W, `${CITYHALL.icon} ${fill(variant(W, 'cityhall', CITYHALL.lines), { s: sv.name })}`);
  }
  // Zufriedene Stammkunden fragen zuerst nur bei ihrem Dienstleister an
  const ct = W.contracts[cu.id], H = ct && W.companies[ct.co];
  // Folgeauftrag (siehe pflege.js): Wer die erste Software gebaut hat, wird zuerst gefragt, wenn der Kunde zufrieden ist und die Firma es kann
  if (starter === 'follow' && opener && (!(ct?.co === opener.id ? ct.sat >= DIRECT_SAT : cu.sw?.ok) || lockReason(opener, W, T) || opener.cash < -2000 || tooBusy(W, opener, sv, cu, opener.id))) opener = null;
  if (opener && starter === 'follow') {
    T.direct = opener.id; T.follow = true; T.end = W.t + ri(8, 14);
    if (!opener.bot) clog(opener, W, `🔁 ${cu.name} ist mit deiner Software zufrieden und will mehr: ${sv.name}. Du wirst als Erster gefragt.`, 'ask');
    pop(W, cu.x, cu.y, 'bid', 'Folgeauftrag', opener, true);
    adm(W, 'direkt', `Folgeauftrag ${cu.name} bei ${opener.name}: ${sv.name}, Budget ${eur(T.bud)}`, opener.id);
  } else if (opener && starter) {
    // Nachbarschafts-Anfrage: Solange eine Firma unter Stufe 20 ist, fragen Kunden aus der Gegend ab und zu direkt an
    T.direct = opener.id; T.starter = true; T.end = W.t + ri(...FIRST_WAIT);
    clog(opener, W, `🏠 ${cu.name} braucht Hilfe bei einer kleinen Sache und fragt direkt bei dir an: ${sv.name}. Bei einem fairen Preis ist der Auftrag so gut wie sicher.${spice(FLAVOR.starter, 0.5)}`, 'ask');
    pop(W, cu.x, cu.y, 'bid', 'Fragt bei dir an', opener, true);
    adm(W, 'start', `Nachbarschafts-Anfrage an ${opener.name}: ${cu.name} (${H ? `Kunde von ${H.name}` : 'ohne Dienstleister'}), ${sv.name}, Budget ${eur(T.bud)}`, opener.id, H?.id);
  } else if (opener) {
    // Eröffnungs-Anfrage: Der Kunde will die neue Firma ausprobieren
    T.direct = opener.id; T.opening = true; T.end = W.t + ri(...FIRST_WAIT);
    if (!opener.openStat?.sent) { T.quick = true; T.end = W.t + QUICK_HOURS; } // erste Anfrage: kurze Frist, Zusage sofort beim Angebot, kurzer Einsatz
    clog(opener, W, T.quick
      ? `🎉 Dein erster Kunde! ${cu.name} hat gehört, dass ${opener.name} neu in der Stadt ist, und braucht schnell Hilfe: ${sv.name}. Gib unter Anfragen ein Angebot ab, der Kunde sagt bei einem fairen Preis sofort zu.`
      : `🎉 ${cu.name} hat gehört, dass ${opener.name} neu in der Stadt ist, und fragt direkt bei dir an: ${sv.name}. Mit einem fairen Preis ist das so gut wie sicher.${spice(FLAVOR.opening, 0.6)}`, 'ask');
    pop(W, cu.x, cu.y, 'bid', 'Will euch ausprobieren', opener, true);
    adm(W, 'start', `Eröffnungs-Anfrage an ${opener.name}: ${cu.name} (${H ? `Kunde von ${H.name}` : 'ohne Dienstleister'}), ${sv.name}, Budget ${eur(T.bud)}`, opener.id, H?.id);
  } else if (!T.pub && H && ct.sat >= DIRECT_SAT && !lockReason(H, W, T) && H.cash >= -2000 && !tooBusy(W, H, sv, cu, H.id)) {
    T.direct = H.id; T.end = W.t + ri(6, 12);
    if (!H.bot) clog(H, W, `Stammkunde ${cu.name} fragt direkt bei dir an: ${sv.name}. Die Konkurrenz bekommt davon nichts mit, solange dein Angebot fair ist.${spice(FLAVOR.direct, 0.35)}`, 'ask');
    pop(W, cu.x, cu.y, 'bid', 'Fragt direkt an', H, true);
    adm(W, 'direkt', `Stammkunde ${cu.name} fragt nur bei ${H.name} an: ${sv.name}, Budget ${eur(T.bud)}`, H.id);
  } else if (!ct && cu.corp == null && !special(cu)) {
    // Mundpropaganda: Ein sehr zufriedener Nachbar empfiehlt seinen Dienstleister
    const tip = referral(W, cu, T);
    if (tip) {
      const [N, R] = tip;
      T.direct = R.id; T.tip = N.id; T.end = W.t + ri(6, 12);
      if (!R.bot) clog(R, W, `${N.name} hat dich bei ${cu.name} empfohlen. ${cu.name} fragt direkt bei dir an: ${sv.name}.${spice(FLAVOR.referral, 0.5, { c: N.name })}`, 'ask');
      fx(W, { type: 'pop', x: N.x, y: N.y, to: [cu.x, cu.y], icon: 'tip', text: 'Empfiehlt dich', color: R.color, firm: R.id });
      AW.note(R, 'tip');
      adm(W, 'direkt', `Empfehlung: ${N.name} empfiehlt ${R.name} an ${cu.name}, Direktanfrage ${sv.name}`, R.id);
    }
  }
  W.tenders.push(T);
  return T;
}

// Eröffnungs-Anfragen: Jede neue Spielerfirma bekommt in den ersten Tagen garantiert 2 bis 3 Direktanfragen.
// Bevorzugt Kunden ohne Dienstleister in der Nähe, sonst auch Kunden, die schon bei der Konkurrenz sind.
export const QUICK_HOURS = 4; // Frist der allerersten Anfrage einer neuen Firma
export function openingTender(W, C, starter = false) {
  const cands = W.customers.filter((cu) => !special(cu) && !atVillage(cu) && !W.tenders.some((T) => T.c === cu.id) && W.contracts[cu.id]?.co !== C.id && !W.contracts[cu.id]?.full
    && !C.projects.some((P) => P.c === cu.id) && DISTRICTS[cu.d].lvl <= C.lvl);
  const rank = (cu) => (W.contracts[cu.id] ? 100 : 0) + ((W.busyUntil[cu.id] || 0) > W.t ? 50 : 0) + (cu.d === C.d ? 0 : 20) + Math.abs(cu.x - C.x) + Math.abs(cu.y - C.y) + rnd() * 6;
  for (const cu of cands.sort((a, b) => rank(a) - rank(b))) {
    let ok = cu.services.filter((s) => !SERVICES[s].contract && !lockReason(C, W, { c: cu.id, s }));
    // Auf den ersten Stufen kann die Firma noch wenig: Dann fragt der Kunde eben eine Kleinigkeit an, die jeder mal braucht
    if (!ok.length && isNewbie(C)) ok = ['stoerung', 'arbeitsplatz', 'drucker', 'backup'].filter((s) => !lockReason(C, W, { c: cu.id, s }));
    if (!ok.length) continue;
    const small = ok.filter((s) => tier(SERVICES[s].lvl) <= 1);
    if (starter) { if (!small.length || (W.contracts[cu.id] && !W.companies[W.contracts[cu.id].co]?.bot)) continue; return newTender(W, cu, pick(small), C, true); } // nur kleine Aufträge, nie bei Kunden anderer Spieler
    // Die allererste Anfrage: kleinster Auftrag, schnell erledigt, damit die erste Sitzung ein Erfolgserlebnis hat
    if (!C.openStat?.sent) return newTender(W, cu, (small.length ? small : ok).sort((a, b) => SERVICES[a].work - SERVICES[b].work)[0], C);
    return newTender(W, cu, pick(small.length ? small : ok), C);
  }
  return null;
}

// Voll ausgelastet: Ist niemand Passendes frei, will der Kunde oft nicht warten und fragt lieber alle an
export const BUSY_SKIP = 0.6;
function tooBusy(W, F, sv, cu, logId) {
  if (freeStaff(F, W, sv.roles).length || rnd() >= BUSY_SKIP) return false;
  adm(W, 'direkt', `${cu.name} fragt offen an statt nur bei ${F.name}: dort ist gerade niemand Passendes frei (${sv.name})`, logId);
  return true;
}

// Nachbar in der Nähe (gleicher Stadtteil, höchstens 5 Felder) mit sehr zufriedenem Wartungsvertrag
export const TIP_SAT = 70; // Vertrauensvorschuss durch die Empfehlung
const REFERRAL_SAT = 85, REFERRAL_CHANCE = 0.35, REFERRAL_DIST = 5;
function referral(W, cu, T) {
  if (rnd() > REFERRAL_CHANCE) return null;
  const fans = W.customers.filter((n) => n !== cu && n.d === cu.d && Math.abs(n.x - cu.x) + Math.abs(n.y - cu.y) <= REFERRAL_DIST
    && W.contracts[n.id]?.sat >= REFERRAL_SAT && W.companies[W.contracts[n.id].co]);
  const N = pick(fans);
  const R = N && W.companies[W.contracts[N.id].co];
  return R && !lockReason(R, W, T) && R.cash >= -2000 && !tooBusy(W, R, SERVICES[T.s], cu, R.id) ? [N, R] : null;
}

// Erzrivale: die Firma, die einem am häufigsten Aufträge wegschnappt (ab 3 Mal)
const RIVAL_MIN = 3;
export function archRival(W, C) {
  let best = null, n = RIVAL_MIN - 1;
  for (const [id, k] of Object.entries(C.riv || {})) if (k > n && W.companies[id]) { best = W.companies[id]; n = k; }
  return best;
}
function noteRivals(W, WC, losers, cu) {
  for (const L of losers) {
    if (L.bot) continue;
    const before = archRival(W, L);
    (L.riv ||= {})[WC.id] = (L.riv[WC.id] || 0) + 1;
    const now = archRival(W, L);
    if (now && now !== before) clog(L, W, `⚔️ ${now.name} hat dir jetzt schon ${L.riv[now.id]} Aufträge weggeschnappt und ist ab sofort dein Erzrivale.${spice(FLAVOR.rivalNew, 0.6, { r: now.name })}`, 'ko');
  }
  if (WC.bot) return;
  const R = archRival(W, WC);
  if (R && losers.includes(R)) {
    AW.note(WC, 'beatRival');
    if (rnd() < 0.6) clog(WC, W, `⚔️ ${cu.name} ging an dich, nicht an deinen Erzrivalen ${R.name}.${spice(FLAVOR.rivalBeat, 0.6, { r: R.name })}`, 'ok');
  }
}

// Neulingsbonus: voll bis 3 erledigte Aufträge, dann läuft er bis zum 8. Auftrag langsam aus
export const NEWBIE_FULL = 3, NEWBIE_END = 8;
export const newbieBonus = (C) => Math.max(isNewbie(C) ? 0.04 : 0, 0.06 * clamp((NEWBIE_END - C.done) / (NEWBIE_END - NEWBIE_FULL), 0, 1));
function score(W, C, T) {
  const cu = customer(W, T.c), sv = SERVICES[T.s], b = T.bids[C.id];
  // Kundencharakter verschiebt die Gewichtung ein wenig (Sparfuchs schaut mehr auf den Preis usw.)
  const w = { ...DISTRICTS[cu.d].w };
  for (const [k, v] of Object.entries(PERSONAS[cu.persona]?.w || {})) w[k] = Math.max(0.02, (w[k] || 0) + v);
  // Preis: Große Unterschiede zählen, kleine merken Kunden kaum (abnehmender Ertrag, keine Strafe für billige Angebote)
  // Paket: Der Kunde vergleicht, was er bezahlt, mit dem, was es ihm wert ist (verdeckt, je Charakter etwas anders)
  const p = Math.pow(clamp(1 - (seenPct(cu, T, b) - 60) / 60, 0, 1), 0.4);
  const fit = C.staff.filter((e) => sv.roles.includes(e.role) && !(e.sickUntil > W.t));
  const q = (fit.length ? Math.max(...fit.map((e) => e.skill)) / 10 : 0.1) + Math.min(0.15, 0.05 * Math.max(0, ...C.staff.map((e) => certPower(e, T.s))));
  const z = freeStaff(C, W, sv.roles).length ? 1 : 0.2;
  const r = C.rep / (C.rep + 300);
  const near = C.d === cu.d || C.branches?.some((b) => b.d === cu.d && !b.until) || postFor(C, cu) ? 0.08 : 0;
  const sales = (salesOffice(C) ? 0.04 : 0) + (hasSales(C) ? SALES_BID : 0) + (hasCert(C, 'bidpro') ? BID_CERT : 0) + BUILDINGS[stageOf(C)].bonus + landmarksOf(W, C).length * LANDMARK.bonus;
  // Abnehmender Ertrag: viele eigene Projekte im selben Stadtteil verschlechtern den Score
  const load = C.projects.length * 0.07 + C.projects.filter((P) => customer(W, P.c)?.d === cu.d).length * 0.03;
  // Kunden entscheiden nicht ganz rational: etwas Zufall gibt auch Außenseitern eine Chance
  // Spezialisierung: im eigenen Schwerpunkt etwas überzeugender
  // Branchenkunden (z. B. Autoindustrie) ziehen Firmen mit dem passenden Firmenzertifikat etwas vor
  let total = w.p * p + w.q * q + w.r * r + w.z * z + near + sales - load + specBid(C, T.s) + fiberBid(W, C, cu) + nichePref(C, cu) + mspPref(C, cu) + rnd() * 0.08;
  // Neue Gesichter und kleinere Firmen: Kunden geben ihnen gern eine Chance (der größere Bonus zählt, nicht beide)
  total += Math.max(newbieBonus(C), C.bot ? 0 : catchUpOf(C));
  if (T.wasDirect === C.id) total += 0.04; // kennt den Kunden schon
  if (T.incumbent === C.id) { const ct = W.contracts[T.c]; total += 0.06 + ((ct?.sat ?? 50) - 50) / 250 + nicheKeep(C, cu) + mspKeep(C, cu) + (ct?.full ? FULL.keep : 0); } // Bestandskunde: Zufriedenheit zählt, Branchenkunden bleiben zertifizierten Firmen eher treu
  return { id: C.id, p, q, r, z, total };
}

// Einkaufspreis für Hardware und Lizenzen: größere Firmen bekommen bessere Konditionen
export function materialCost(C, T, W, pkg) {
  const ev = W && T.c ? eventFor(W, T.s, customer(W, T.c)?.d) : null;
  return Math.round(T.bud * (1 - modelBonus(C, 'logistics')) * (T.big?.mat ?? SERVICES[T.s].mat ?? 0) * 0.85 * (1 - 0.004 * (clamp(C.lvl, 10, 70) - 10)) * (ev?.mat || 1) * (PACKAGES[pkgKey(T, pkg)]?.mat || 1) / 10) * 10;
}

// ---------- Pakete (Basis, Premium, Komplettpaket) ----------
// Gültiges Paket für diese Anfrage. Wartung, Schulungen und der allererste Schnellauftrag laufen immer als Premium.
export const pkgKey = (T, pkg) => (pkgOk(SERVICES[T.s]) && !T.quick && Object.hasOwn(PACKAGES, pkg) ? pkg : 'premium');
// Arbeitsstunden eines Projekts und die Frist, die der Kunde dafür setzt
export function projectWork(W, T, pkg = 'premium') {
  const cu = customer(W, T.c), sv = SERVICES[T.s];
  const work = sv.work * WORK_FACTOR * (eventFor(W, T.s, cu.d)?.work || 1) * (T.groups || 1 + (sz(cu) - 1) * 0.3) * (T.big ? T.big.n * 0.8 * (T.big.load || 1) : 1) * PACKAGES[pkg].work;
  return T.quick ? Math.min(work, 1.5) : work; // erster Auftrag einer neuen Firma: in gut einer Spielstunde erledigt
}
export const projectHours = (C, work) => (isNewbie(C) ? work * 1.8 + 8 : work * 1.4 + 4);
// Wie viel dem Kunden ein Paket wert ist (verdeckt)
export const pkgWorth = (cu, k) => PACKAGES[k].worth + (PKG_TASTE[cu?.persona]?.[k] || 0) + (k === 'komplett' && sz(cu) >= 3 ? 0.05 : 0);
// Preis in Prozent, so wie der Kunde ihn empfindet
const seenPct = (cu, T, b) => { const k = pkgKey(T, b.pkg); return (b.pct * PACKAGES[k].price) / pkgWorth(cu, k); };
// Computer-Firmen und Richtlinie: Paket nach dem, was der Kunde mag (grob, wie ein erfahrener Vertriebler)
export function guessPkg(W, C, T) {
  if (pkgKey(T, 'basis') === 'premium') return 'premium';
  const cu = customer(W, T.c), taste = PKG_TASTE[cu?.persona] || {};
  if ((taste.basis || 0) > 0.1) return 'basis';
  if ((taste.komplett || 0) > 0.05 && !isNewbie(C)) return 'komplett';
  return 'premium';
}

const FACTOR = { p: 'Preis', q: 'Team', r: 'Ruf', z: 'Zeit (alle passenden Leute beschäftigt)' };

export const CARE = {
  visit: { name: 'Kundentermin', sat: 8, trip: true, cost: (cu) => 20 + sz(cu) * 10, likes: 'misstrauisch', dislikes: 'ungeduldig' },
  talk: { name: 'Jahresgespräch', sat: 5, trip: true, cost: () => 0, likes: 'perfektionist', dislikes: 'chaotisch' },
  gift: { name: 'Kleine Aufmerksamkeit', sat: 6, trip: false, cost: (cu) => 15 + sz(cu) * 10, likes: 'sparfuchs', dislikes: 'perfektionist' },
};
// Zufälliger Satz, ohne die zuletzt gelesenen zu wiederholen
export function careLine(C, kind) {
  const all = CARE_LINES[kind], seen = ((C.careSeen ||= {})[kind] ||= []);
  const i = pick(all.map((_, j) => j).filter((j) => !seen.includes(j)));
  seen.push(i); if (seen.length > Math.floor(all.length * 0.6)) seen.shift();
  return all[i];
}
// Kundenpflege: wer lange nichts von sich hören lässt, kann den Kunden nicht mehr ganz glücklich halten
export const careCap = (W, ct) => clamp(100 - (Math.max(0, W.t - (ct.care ?? ct.since) - CARE_GRACE) / 24) * CARE_DROP, CARE_MIN, 100);
export const careText = (W, ct) => { const d = W.t - (ct.care ?? ct.since); return d < 96 ? null : d < CARE_GRACE ? 'Ihr habt euch eine Weile nicht gesehen.' : careCap(W, ct) > 70 ? 'Der Kunde hat lange nichts von dir gehört.' : 'Der Kunde fühlt sich vernachlässigt.'; };
export const fairText = (sat) => (sat >= 80 ? 'Der Kunde vertraut dir, ein kleiner Aufschlag ist drin.' : sat >= 65 ? 'Ein fairer Preis reicht, dann sagt der Kunde fast sicher ja.' : 'Der Kunde schaut genau auf den Preis.');
// Wie viel Aufschlag ein Stammkunde noch als fair empfindet (zufriedenere Kunden schauen weniger aufs Geld)
const fairPct = (sat) => 100 + Math.max(0, sat - DIRECT_SAT) / 3;
// Direktanfrage am Fristende: fairer Preis wird fast immer angenommen, sonst fragt der Kunde alle
function resolveDirect(W, T) {
  const cu = customer(W, T.c), H = W.companies[T.direct], ct = W.contracts[T.c], b = H && T.bids[H.id];
  const sat = ct && ct.co === H?.id ? ct.sat : T.tip || T.opening || T.starter || T.follow ? TIP_SAT : 0, fair = fairPct(sat);
  const seen = b && seenPct(cu, T, b);
  const yes = b && (T.quick ? b.pct <= fair + 10 : sat >= DIRECT_SAT - 10 && rnd() < (seen <= fair ? 0.95 : clamp(0.95 - (seen - fair) / 12, 0.05, 0.9)));
  const what = T.opening ? 'Eröffnungs-Anfrage' : T.starter ? 'Nachbarschafts-Anfrage' : T.tip ? 'Empfehlung' : T.follow ? 'Folgeauftrag' : 'Direktanfrage';
  if (H) adm(W, T.opening || T.starter ? 'start' : 'direkt', `${what} ${cu.name} bei ${H.name}: ${!b ? 'kein Angebot abgegeben, geht in die offene Börse' : yes ? `angenommen (${b.pct} %, fair bis ${Math.round(fair)} %)` : `abgelehnt, zu teuer (${b.pct} %, fair bis ${Math.round(fair)} %), geht in die offene Börse`}`, H.id);
  if (yes && T.opening) (H.openStat ||= { sent: 0, won: 0 }).won++;
  if (yes) { T.bids = { [H.id]: b }; T.direct = null; T.wasDirect = H.id; return resolveTender(W, T); }
  T.direct = null; T.wasDirect = H?.id ?? null; T.end = W.t + ri(4, 8);
  if (H && !H.bot) clog(H, W, b ? `${cu.name} findet dein Angebot zu teuer und fragt jetzt auch bei der Konkurrenz an. Dein Angebot bleibt im Rennen.` : `${cu.name} hat von dir kein Angebot bekommen und fragt jetzt überall an.`, 'ko');
  if (ct && ct.co === H?.id) ct.sat = Math.max(0, ct.sat - (b ? 3 : 6));
  news(W, 'job', { c: cu.name, s: SERVICES[T.s].name });
}

// Aufschlag für den guten Namen großer Firmen. Nicht bei Software und nicht im Rathaus, dort zählt nur der Preis.
export const fameFor = (C, T) => (T.pub || SERVICES[T.s].soft ? 1 : fame(C.lvl));

export function resolveTender(W, T) {
  if (T.direct) return resolveDirect(W, T);
  W.tenders = W.tenders.filter((x) => x !== T);
  const cu = customer(W, T.c), sv = SERVICES[T.s];
  for (const F of Object.values(W.companies)) {
    if (F.bot || T.bids[F.id]) continue;
    const k = certUnlock(F, W, T);
    if (k) noteCertMiss(F, W, k);
  }
  const ids = Object.keys(T.bids).filter((id) => {
    const F = W.companies[id];
    if (!F) return false;
    const why = !T.bids[id].keep && lockReason(F, W, T);
    if (why && !F.bot) clog(F, W, `Dein Angebot für ${cu.name} zählt nicht mehr: ${why}`, 'ko');
    return !why;
  });
  // Testfirmen gewinnen nur, wenn kein echter Spieler mitbietet und der Kunde keinem echten Spieler gehört
  const realIn = ids.some((id) => realPlayer(W.companies[id])) || realPlayer(W.companies[W.contracts[T.c]?.co]);
  if (realIn) for (const id of ids.filter((x) => W.companies[x].test)) { ids.splice(ids.indexOf(id), 1); clog(W.companies[id], W, `🧪 Dein Angebot für ${cu.name} zählt nicht: Testfirmen spielen außer Konkurrenz.`, 'ko'); }
  if (!ids.length) { adm(W, 'leer', `${cu.name}: ${sv.name} ohne Angebot verfallen (Budget ${eur(T.bud)})`); return; }
  const sc = ids.map((id) => score(W, W.companies[id], T)).sort((a, b) => b.total - a.total);
  // Öffentliche Ausschreibung (Rathaus): Es zählt nur der Preis, bei Gleichstand die bessere Wertung
  const paid = (id) => T.bids[id].pct * PACKAGES[pkgKey(T, T.bids[id].pkg)].price;
  if (T.pub) sc.sort((a, b) => paid(a.id) - paid(b.id) || b.total - a.total);
  const bidders = sc.map((x) => `${W.companies[x.id].name} ${T.bids[x.id].pct} % (Wertung ${x.total.toFixed(2).replace(".", ",")})`).join(', ');
  const win = sc[0], WC = W.companies[win.id];
  AW.note(WC, 'won'); for (const x of sc.slice(1)) AW.note(W.companies[x.id], 'lost');
  noteRivals(W, WC, sc.slice(1).map((x) => W.companies[x.id]), cu);
  if (SERVICES[T.s].contract) { adm(W, 'wartung', `Wartung ${cu.name}: ${WC.name} gewinnt. Angebote: ${bidders}`, ...sc.map((x) => x.id)); return resolveContractTender(W, T, sc); }
  const pkg = pkgKey(T, T.bids[win.id].pkg), PK = PACKAGES[pkg];
  const price = Math.round((T.bud * T.bids[win.id].pct * PK.price * fameFor(WC, T)) / 1000) * 10;
  const work = projectWork(W, T, pkg);
  const way = driveHours(WC, cu); // Anfahrt ins Dorf, erst danach geht die Arbeit los
  const P = { id: nextId(W), c: T.c, s: T.s, price, work, done: 0, ...(way ? { way, way0: way } : {}), due: W.t + projectHours(WC, work) + way * 1.5, late: false, start: W.t, pct: T.bids[win.id].pct, ...(T.big ? { big: T.big } : {}), ...(pkgOk(sv) && !T.quick ? { pkg } : {}) };
  WC.projects.push(P);
  adm(W, 'auftrag', `${sv.name} für ${cu.name} an ${WC.name} (${eur(price)}${T.wasDirect === WC.id && sc.length === 1 ? ', Direktvergabe' : ''}). Angebote: ${bidders}`, ...sc.map((x) => x.id));
  if (!WC.firstWin) { WC.firstWin = true; chron(WC, W, '🤝', `Erster Auftrag: ${sv.name} für ${cu.name}`); }
  else if (price > (WC.bestJob || 0) && price >= 5000) chron(WC, W, '💰', `Größter Auftrag bisher: ${sv.name} für ${cu.name} (${eur(price)})`);
  WC.bestJob = Math.max(WC.bestJob || 0, price);
  W.lastWinner[T.c] = WC.id;
  if (!sv.lm) W.busyUntil[T.c] = P.due + 2; // Wahrzeichen blockieren das Rathaus nicht für andere Ausschreibungen
  if (T.big) for (const id of T.big.cs) W.busyUntil[id] = P.due + 2;
  if (T.big && !T.big.mini) { AW.note(WC, 'bigWon'); news(W, 'bigWon', { i: T.big.icon, f: WC.name, t: T.big.title, s: sv.name }); }
  const mat = materialCost(WC, T, W, pkg);
  P.mat = mat;
  book(WC, 'proj', price * 0.3); book(WC, 'mat', -mat); WC.earned += price * 0.3; WC.matSpent = (WC.matSpent || 0) + mat;
  clog(WC, W, `Gewonnen: ${sv.name}${P.pkg && pkg !== 'premium' ? ` (${PK.name})` : ''} für ${cu.name} (${eur(price)}). 30 % Anzahlung erhalten${mat ? `, Hardware und Lizenzen für ${eur(mat)} eingekauft` : ''}.${spice(FLAVOR.won, 0.45)}`, 'ok');
  pop(W, cu.x, cu.y, 'win', `${WC.name}: ${eur(price)}`, WC);
  trip(W, WC, cu, 'project');
  planStaff(WC, W, true);
  const w = DISTRICTS[cu.d].w;
  for (const s of sc.slice(1)) {
    const C = W.companies[s.id];
    let worst = 'p', gap = -9;
    for (const k of 'pqrz') { const g = (win[k] - s[k]) * w[k]; if (g > gap) { gap = g; worst = k; } }
    pop(W, cu.x, cu.y, 'lose', 'Verloren', C, true);
    if (T.pub) { clog(C, W, `Verloren: ${sv.name} für ${cu.name} ging an ${WC.name}. Bei öffentlichen Ausschreibungen zählt nur der Preis, und ${WC.name} war ${paid(win.id) === paid(s.id) ? 'genauso günstig, hatte aber das bessere Angebot drumherum' : 'günstiger'}.`, 'ko'); continue; }
    clog(C, W, `Verloren: ${sv.name} für ${cu.name} ging an ${WC.name}. ${win.total - s.total < 0.05 ? 'Das war knapp.' : win.total - s.total < 0.15 ? 'Du warst nicht weit weg.' : 'Da fehlte einiges.'} Am meisten hakte es beim ${FACTOR[worst]}.${spice(FLAVOR.lost, 0.3)}`, 'ko');
  }
}

function resolveContractTender(W, T, sc) {
  const cu = customer(W, T.c), WC = W.companies[sc[0].id], fee = Math.round((T.market * T.bids[WC.id].pct) / 100);
  const old = W.contracts[T.c], H = old && W.companies[old.co];
  W.busyUntil[T.c] = W.t + ri(4, 10);
  if (H && H === WC) {
    old.fee = fee; old.sat = Math.min(100, old.sat + 8); old.reviewAfter = W.t + 96; old.care = W.t;
    clog(WC, W, `${cu.name} bleibt bei dir. Neuer Wartungspreis: ${eur(fee)} pro Tag.`, 'ok');
    pop(W, cu.x, cu.y, 'done', 'Bleibt', WC);
  } else {
    W.contracts[T.c] = { co: WC.id, fee, sat: 75, since: W.t, reviewAfter: W.t + 96 };
    AW.note(WC, 'ctNew'); if (cu.services.includes('datev')) AW.note(WC, 'ctKanzlei');
    W.lastWinner[T.c] = WC.id;
    clog(WC, W, `Neuer Wartungskunde: ${cu.name} wechselt zu dir (${eur(fee)} pro Tag).${spice(FLAVOR.contractNew, 0.4)}`, 'ok');
    pop(W, cu.x, cu.y, 'switch', `Wechselt zu ${WC.name}`, WC);
    if (H) { clog(H, W, `${cu.name} hat sich für ${WC.name} entschieden. Der Wartungsvertrag ist weg.${lostText(dropServices(W, cu, H))}${spice(FLAVOR.contractLost, 0.4)}`, 'ko'); news(W, 'switch', { c: cu.name, f: H.name, g: WC.name }); }
  }
  for (const s of sc.slice(1)) if (W.companies[s.id] !== H) clog(W.companies[s.id], W, `${cu.name} hat sich bei der Wartung für ${WC.name} entschieden.`, 'ko');
}

export function placeBid(W, C, T, pct, pkg) {
  const why = lockReason(C, W, T);
  if (why) throw new GameError(why);
  if (C.cash < -2000) throw new GameError('In der Notverwaltung kannst du keine Angebote abgeben.');
  pct = clamp(Math.round(Number(pct) / 5) * 5, 60, SERVICES[T.s].contract ? 150 : 120);
  if (!Number.isFinite(pct)) throw new GameError('Ungültiger Preis');
  const quick = T.quick && T.direct === C.id;
  if (quick && pct > fairPct(TIP_SAT) + 10) throw new GameError(`Das ist dem Kunden zu teuer. Bis etwa ${Math.floor((fairPct(TIP_SAT) + 10) / 5) * 5} % sagt er sofort zu.`);
  const isNew = !T.bids[C.id];
  const k = pkgKey(T, pkg);
  T.bids[C.id] = k === 'premium' ? { pct } : { pct, pkg: k };
  if (isNew) { const cu = customer(W, T.c); pop(W, cu.x, cu.y, 'bid', `Angebot ${pct} %`, C, true); }
  // Erste Anfrage einer neuen Firma: Der Kunde entscheidet sofort
  if (quick) resolveTender(W, T);
  else if (isNew && T.direct === C.id && (T.starter || T.opening)) T.end = Math.min(T.end, W.t + ri(...FIRST_DECIDE));
}
