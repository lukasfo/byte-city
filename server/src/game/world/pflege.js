// Software-Pflege und Folgeaufträge: Wer einem Kunden Software gebaut hat, darf sie danach laufend pflegen (Dienst softcare)
// und wird beim nächsten Software-Wunsch zuerst gefragt.
//   cu.sw = { co, k: [Leistungen], ok, next }  co = wer zuletzt gebaut hat, k = was dort läuft, ok = pünktlich geliefert,
//   next = wann der Kunde über einen Folgeauftrag nachdenkt
import { FOLLOW, FOLLOW_UP, MANAGED, SERVICES } from '../data.js';
import { rnd, ri, pick, clog, special, lockReason } from './core.js';
import { msFee, newTender, softFor } from './market.js';

const fees = (W, cu) => W.managed?.[cu.id]?.softcare;

// Software-Projekt abgegeben: merken, was beim Kunden läuft
export function noteSoftware(C, W, cu, P) {
  if (special(cu) || P.big) return;
  const held = fees(W, cu);
  // Der Kunde ist bei seinem Dienstleister geblieben: Der pflegt weiter, auch das Neue
  if (held && cu.sw && held.co !== C.id && W.contracts[cu.id]?.co === held.co) { cu.sw.k = [...new Set([...cu.sw.k, P.s])]; return; }
  const care = held, before = care && cu.sw ? msFee(cu, 'softcare') : 0, old = cu.sw;
  cu.sw = { co: C.id, k: [...new Set([...(old?.k || []), P.s])], ok: !P.late, next: W.t + ri(...FOLLOW_UP.gap) };
  if (care && care.co !== C.id) {
    // Jemand anderes hat neu gebaut: die alte Pflege endet
    const H = W.companies[care.co];
    delete W.managed[cu.id].softcare;
    if (H) clog(H, W, `${cu.name} hat ${MANAGED.softcare.name} gekündigt: Die neue Software kommt von ${C.name}.`, 'ko');
  } else if (care && before) care.fee = Math.round((care.fee * msFee(cu, 'softcare')) / before); // mehr Software, mehr zu pflegen
  if (!fees(W, cu) && !C.bot && W.contracts[cu.id]?.co === C.id) clog(C, W, `${cu.name} fragt sich, wer die neue Software auf dem Laufenden hält. Unter Kunden kannst du jetzt ${MANAGED.softcare.name} anbieten.`);
  const ct = W.contracts[cu.id];
  if (!fees(W, cu) && ct?.co === C.id) ct.hint = 'softcare';
}

// Was als Nächstes passt: baut auf etwas Vorhandenem auf, ist noch nicht da und passt zum Kunden
export function followFor(cu) {
  const have = cu.sw?.k || [], fit = softFor(cu);
  return [...new Set(have.flatMap((k) => FOLLOW[k] || []))].filter((k) => SERVICES[k] && fit.includes(k) && !have.includes(k));
}

export function stepFollow(W) {
  for (const cu of W.customers) {
    if (cu.sw?.next == null || W.t < cu.sw.next) continue;
    const C = W.companies[cu.sw.co];
    if (!C) { delete cu.sw; continue; }
    if (W.tenders.some((T) => T.c === cu.id) || (W.busyUntil[cu.id] || 0) > W.t) { cu.sw.next = W.t + 6; continue; }
    const list = followFor(cu), care = fees(W, cu)?.co === C.id;
    if (!list.length) { delete cu.sw.next; continue; }
    cu.sw.next = W.t + ri(...FOLLOW_UP.gap);
    if (rnd() < (care ? FOLLOW_UP.care : FOLLOW_UP.chance)) {
      const can = list.filter((s) => !lockReason(C, W, { c: cu.id, s })); // am liebsten etwas, das der Ersteller auch annehmen darf
      newTender(W, cu, pick(can.length ? can : list), C, 'follow');
    }
  }
}

// Für die Kundenkarte: welche Software dort läuft und von wem sie ist
export function softwareOf(W, cu) {
  const F = cu.sw && W.companies[cu.sw.co];
  return F ? { co: F.id, k: cu.sw.k } : null;
}
