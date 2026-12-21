// Zeitarbeit: Eine Zeitarbeitsfirma der Stadt verleiht Fachkräfte für ein paar Spieltage. Teurer als eigenes Personal,
// dafür sofort einsatzbereit, ohne Probezeit, Abfindung und Einarbeitung. Gedacht für Engpässe, nicht als Abkürzung:
// Leiharbeiter zählen nicht für Mindestanforderungen an das Team und lernen nichts dazu.
import { TEMP, ROLES, FIRST_NAMES, SURNAMES } from '../data.js';
import { book } from '../finance.js';
import { GameError, ri, pick, eur, clog, nextId, seatFree, fullText, softLvl, SAL_BASE, SAL_STEP } from './core.js';
import { bridgeText } from './boss.js';

export const tempRate = (skill) => Math.round(((SAL_BASE + skill * SAL_STEP) * TEMP.markup) / 10) * 10;
export const tempMax = (C) => TEMP.max(C.lvl);
export const temps = (C) => C.staff.filter((e) => e.temp);

// Angebote der Zeitarbeitsfirma für diese Firma, alle TEMP.refresh Spielstunden neu
export function tempOffers(C, W) {
  if (C.bot || C.lvl < TEMP.lvl) return [];
  // Mit Softwarebude ist immer ein Entwickler dabei (auch sofort, wenn die Bude neu dazukommt)
  const soft = !!softLvl(C);
  if (!C.tempOffers || W.t >= (C.tempAt || 0) || (soft && !C.tempOffers.some((o) => o.role === 'dev') && !C.staff.some((e) => e.temp && e.role === 'dev'))) {
    C.tempAt = W.t + TEMP.refresh;
    const pool = [...TEMP.roles], roles = [];
    while (roles.length < TEMP.offers && pool.length) roles.push(pool.splice(ri(0, pool.length - 1), 1)[0]);
    if (soft) roles.unshift('dev');
    C.tempOffers = roles.map((role) => {
      const skill = ri(TEMP.skill[0], TEMP.skill[1]);
      return { id: nextId(W), name: `${pick(FIRST_NAMES)} ${pick(SURNAMES)}`, role, skill, rate: tempRate(skill) };
    });
  }
  return C.tempOffers;
}

// Leiharbeiter für days Spieltage holen
export function rentTemp(C, W, offerId, days) {
  if (C.lvl < TEMP.lvl) throw new GameError(`Die Zeitarbeitsfirma arbeitet erst mit Firmen ab Stufe ${TEMP.lvl}.`);
  const o = tempOffers(C, W).find((x) => x.id === Number(offerId));
  if (!o) throw new GameError('Dieses Angebot gibt es nicht mehr. Schau dir die neuen an.');
  const d = Math.round(Number(days));
  if (!(d >= TEMP.days[0] && d <= TEMP.days[1])) throw new GameError(`Ausleihen geht für ${TEMP.days[0]} bis ${TEMP.days[1]} Spieltage.`);
  if (temps(C).length >= tempMax(C)) throw new GameError(`Mehr als ${tempMax(C) === 1 ? 'eine Leihkraft' : `${tempMax(C)} Leihkräfte`} gleichzeitig vermittelt die Zeitarbeitsfirma dir ${C.lvl >= 4 ? 'nicht' : 'erst ab Stufe 4'}.`);
  if (!seatFree(C, o.role)) throw new GameError(fullText(C, o.role));
  if (C.cash < 0) throw new GameError('Mit negativem Kontostand verleiht dir niemand Personal.');
  if (C.bridge) throw new GameError(bridgeText(C, W));
  if (o.role === 'dev' && !softLvl(C)) throw new GameError('Für Entwickler brauchst du erst eine Softwarebude.');
  const fee = o.rate * TEMP.fee;
  if (C.cash < fee) throw new GameError(`Die Vermittlung kostet ${eur(fee)}. Dafür reicht dein Kontostand nicht.`);
  book(C, 'geh', -fee);
  const e = { id: o.id, name: o.name, role: o.role, skill: o.skill, claimed: o.skill, trait: null, traitKnown: true, worked: 24,
    sal: o.rate, mot: TEMP.mot, xp: 0, pid: 0, certs: [], temp: { until: W.t + d * 24 } };
  C.staff.push(e);
  C.tempOffers = C.tempOffers.filter((x) => x !== o);
  clog(C, W, `${e.name} kommt über die Zeitarbeitsfirma für ${d} ${d === 1 ? 'Spieltag' : 'Spieltage'} (${ROLES[e.role]}, Stufe ${e.skill}). Vermittlung ${eur(fee)}, danach ${eur(e.sal)} pro Tag.`, 'ok');
  return e;
}

// Leiharbeiter geht zurück zur Zeitarbeitsfirma (Zeit um oder vorzeitig). Kein Arbeitsmarkt, keine Abfindung.
export function endTemp(C, W, e, early) {
  C.staff = C.staff.filter((x) => x !== e);
  e.pid = 0;
  clog(C, W, early ? `${e.name} geht zurück zur Zeitarbeitsfirma. Die Vermittlung wird nicht erstattet.` : `Die Leihzeit von ${e.name} ist um. ${e.name} geht zurück zur Zeitarbeitsfirma.`);
}

// Jede Stunde: Laune bleibt gleich (Leiharbeiter kündigen nicht), abgelaufene gehen zurück
export function stepTemp(C, W) {
  for (const e of temps(C)) {
    e.mot = TEMP.mot; e.lowSince = null;
    if (W.t >= e.temp.until && !(e.pid > 0)) endTemp(C, W, e, false);
    else if (W.t >= e.temp.until + 12) endTemp(C, W, e, false); // laufendes Projekt: höchstens einen halben Tag länger
  }
}
