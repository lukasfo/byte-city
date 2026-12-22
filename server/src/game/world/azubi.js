// Azubis: Mit dem Firmenzertifikat Ausbildungsbetrieb stellt eine Firma Schulabgänger ein. Sie kosten wenig, können
// anfangs kaum etwas, lernen aber deutlich schneller. Nach der Ausbildung bleiben sie als normale Fachkraft mit dem
// Gehalt, das zu ihrer Stufe passt. Eine verdeckte Eigenschaft haben sie wie alle anderen.
import { AZUBI, ROLES } from '../data.js';
import { GameError, ri, eur, clog, chron, pop, applicant, fcOn, seatFree, fullText, softLvl, SAL_BASE, SAL_STEP } from './core.js';
import { bridgeText } from './boss.js';

export const azubiSal = () => Math.round((SAL_BASE * AZUBI.sal) / 10) * 10;
export const azubiMax = (C) => AZUBI.max(C.lvl);
export const azubis = (C) => C.staff.filter((e) => e.azubi);

// Bewerbungen von Schulabgängern für diese Firma, alle AZUBI.refresh Spielstunden neu
export function azubiOffers(C, W) {
  if (C.bot || !fcOn(C, 'ausb')) return [];
  if (!C.azubiOffers || W.t >= (C.azubiAt || 0)) {
    C.azubiAt = W.t + AZUBI.refresh;
    const pool = AZUBI.roles.filter((r) => r !== 'dev' || softLvl(C)), roles = [];
    while (roles.length < AZUBI.offers && pool.length) roles.push(pool.splice(ri(0, pool.length - 1), 1)[0]);
    C.azubiOffers = roles.map((role) => {
      const a = applicant(W, role);
      return { ...a, skill: AZUBI.skill, claimed: AZUBI.skill, sal: azubiSal(), note: 'Frisch von der Schule und neugierig auf IT.' };
    });
  }
  return C.azubiOffers;
}

export function hireAzubi(C, W, offerId) {
  if (!fcOn(C, 'ausb')) throw new GameError('Azubis kannst du erst einstellen, wenn deine Firma Ausbildungsbetrieb ist (Bereich Firma).');
  const a = azubiOffers(C, W).find((x) => x.id === Number(offerId));
  if (!a) throw new GameError('Diese Bewerbung gibt es nicht mehr.');
  if (azubis(C).length >= azubiMax(C)) throw new GameError(`Mehr als ${azubiMax(C)} Azubis gleichzeitig kannst du nicht betreuen${C.lvl < 4 ? ', ab Stufe 4 drei' : ''}.`);
  if (!seatFree(C, a.role)) throw new GameError(fullText(C, a.role));
  if (C.cash < 0) throw new GameError('Mit negativem Kontostand kannst du niemanden einstellen.');
  if (C.bridge) throw new GameError(bridgeText(C, W));
  if (a.role === 'dev' && !softLvl(C)) throw new GameError('Für Entwickler brauchst du erst eine Softwarebude (Bereich Firma).');
  const e = { ...a, pid: 0, mot: 90, worked: 0, hiredAt: W.t, azubi: { until: W.t + AZUBI.days * 24 } };
  delete e.until; delete e.note;
  C.staff.push(e);
  C.azubiOffers = C.azubiOffers.filter((x) => x !== a);
  pop(W, C.x, C.y, 'hire', e.name, C);
  clog(C, W, `${e.name} beginnt bei dir eine Ausbildung (${ROLES[e.role]}, ${eur(e.sal)} pro Tag). Azubis lernen schnell, ganz besonders bei echten Aufträgen.`, 'ok');
  return e;
}

// Ausbildung zu Ende: normale Fachkraft mit passendem Gehalt
export function stepAzubis(C, W) {
  for (const e of azubis(C)) {
    if (W.t < e.azubi.until) continue;
    delete e.azubi;
    e.sal = Math.round((SAL_BASE + e.skill * SAL_STEP) / 10) * 10;
    chron(C, W, '🎓', `${e.name} hat ausgelernt`);
    clog(C, W, `🎓 ${e.name} hat die Ausbildung abgeschlossen und bleibt als ${ROLES[e.role]} bei dir (Stufe ${e.skill}). Das Gehalt steigt auf ${eur(e.sal)} pro Tag.`, 'ok');
  }
}
