// Überwachungsaudit für Firmenzertifikate: Ein Zertifikat wird regelmäßig wieder geprüft. Wer seitdem viele Tickets zu
// spät erledigt, Kunden Schaden zugefügt oder (bei Sicherheits-Zertifikaten) beim Hacken erwischt wurde, fällt durch.
// Dann ruht das Zertifikat, bis eine Nachprüfung bestanden ist (Aktion „audit“ wie beim ersten Audit).
import { FIRM_CERTS, SURVEIL, MSP } from '../data.js';
import { book } from '../finance.js';
import { eur, clog, chron, news, pop, fcOn, seated } from './core.js';

// Stand der Zähler, gegen den das nächste Überwachungsaudit rechnet
const snap = (C) => ({ done: C.tk?.done || 0, late: C.tk?.late || 0, inc: C.incN || 0, bust: C.bustN || 0 });

// Zertifikat (wieder) erteilt: nächstes Überwachungsaudit planen, Zähler neu beginnen
export function fcGranted(C, W, k) {
  (C.fcDue ||= {})[k] = W.t + SURVEIL.every;
  (C.fcSnap ||= {})[k] = snap(C);
  if (C.fcHold) delete C.fcHold[k];
}

// Was das Überwachungsaudit findet: [schwere Mängel, Hinweise]
export function findings(C, k) {
  const A = FIRM_CERTS[k], s = C.fcSnap?.[k] || snap(C), now = snap(C);
  const done = now.done - s.done, late = now.late - s.late, inc = now.inc - s.inc, bust = now.bust - s.bust;
  const major = [], minor = [];
  const share = done ? late / done : 0;
  if (done >= SURVEIL.minTk && share > SURVEIL.late) major.push('Zu viele Kunden haben zu lange auf ihre Tickets gewartet.');
  else if (done >= SURVEIL.minTk && share > SURVEIL.late / 2) minor.push('Ein paar Tickets waren zu spät, das sollte besser werden.');
  if (inc >= SURVEIL.incidents) major.push('Bei Kunden ist zu oft etwas schiefgegangen.');
  else if (inc > 0) minor.push('Bei einem Kunden ist etwas schiefgegangen.');
  if (A.sec && bust > 0) major.push('Deine Firma ist beim Hacken erwischt worden. Wer selbst angreift, bekommt kein Sicherheits-Siegel.');
  return [major, minor];
}

// Fällige Überwachungsaudits starten (läuft automatisch, kostet einen Teil des Preises)
export function stepSurveil(C, W) {
  // Mittelstandspartner: Wer zu groß geworden ist, gibt das Siegel ab
  const M = FIRM_CERTS.msp;
  if (M && C[M.has] && seated(C).length > MSP.staff) {
    C[M.has] = false; C[M.run] = null;
    if (C.fcDue) delete C.fcDue.msp;
    if (C.fcHold) delete C.fcHold.msp;
    if (!C.bot) clog(C, W, `${M.icon} Deine Firma ist gewachsen: Mit mehr als ${MSP.staff} eigenen Leuten bist du kein ${M.name} mehr. Das Siegel ist weg, dafür spielst du jetzt bei den Großen mit.`);
  }
  for (const [k, A] of Object.entries(FIRM_CERTS)) {
    if (!C[A.has] || C[A.run] || C.fcHold?.[k]) continue;
    if (C.fcDue?.[k] == null) { (C.fcDue ||= {})[k] = W.t + SURVEIL.first; (C.fcSnap ||= {})[k] = snap(C); continue; }
    if (W.t < C.fcDue[k] || !fcOn(C, k)) continue; // ruht es wegen fehlendem Mitarbeiterzertifikat, wartet das Audit
    const cost = Math.round(A.price * SURVEIL.share);
    book(C, 'schul', -cost);
    C[A.run] = { end: W.t + SURVEIL.hours, surv: true };
    if (!C.bot) clog(C, W, `${A.icon} Überwachungsaudit für ${A.name}: Die Auditoren schauen nach, ob noch alles stimmt (${eur(cost)}, etwa ${SURVEIL.hours} Spielstunden). Geprüft wird vor allem, wie pünktlich ihr Tickets erledigt und ob bei Kunden etwas schiefging.`, 'ask');
  }
}

// Überwachungsaudit abgeschlossen
export function finishSurveil(C, W, k) {
  const A = FIRM_CERTS[k];
  C[A.run] = null;
  const [major, minor] = findings(C, k);
  if (major.length) {
    (C.fcHold ||= {})[k] = true;
    (C.fcSnap ||= {})[k] = snap(C);
    chron(C, W, A.icon, `Überwachungsaudit ${A.name} nicht bestanden`);
    if (!C.bot) clog(C, W, `${A.icon} Überwachungsaudit für ${A.name} nicht bestanden. ${major.join(' ')} Das Zertifikat ruht, bis du eine Nachprüfung bestehst (Bereich Firma, Firmenzertifikate, ${eur(Math.round(A.price * SURVEIL.redo))}).`, 'ko');
    news(W, 'auditFail', { f: C.name, z: `${A.icon} ${A.name}` });
    return false;
  }
  fcGranted(C, W, k);
  if (!C.bot) clog(C, W, `${A.icon} Überwachungsaudit für ${A.name} bestanden.${minor.length ? ` Notiert haben die Auditoren: ${minor.join(' ')}` : ' Keine Beanstandungen.'}`, 'ok');
  pop(W, C.x, C.y, 'build', A.name, C);
  return true;
}
