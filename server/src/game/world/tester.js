// Test-Werkzeuge für Testkonten: Wartezeiten überspringen, Ruf, Geld und Stufe hochsetzen.
// Nur für Konten, denen der Admin die Rolle "Tester" gegeben hat (Prüfung in api.js).
// Die Werkzeuge stellen nur Timer auf "jetzt". Fertig wird alles im nächsten Takt über die normale Spiellogik.
import { FIRM_CERTS } from '../data.js';
import { book } from '../finance.js';
import { GameError, clog, adm, eur } from './core.js';
import { finishJob, slots } from './software.js';

const MONEY = [10000, 100000];
const REP = [50, 500];

// Alles, worauf die eigene Firma gerade wartet, auf "jetzt" stellen
function skip(C, W) {
  let n = 0;
  if (C.build && C.build.end > W.t) { C.build.end = W.t; n++; }
  if (C.soft?.build && C.soft.build.end > W.t) { C.soft.build.end = W.t; n++; }
  for (const br of C.branches || []) if (br.until > W.t) { br.until = W.t; n++; }
  if (C.rz?.until > W.t) { C.rz.until = W.t; n++; }
  for (const A of Object.values(FIRM_CERTS)) {
    const au = C[A.run];
    // redo = Nachprüfung schon erledigt: so besteht das Audit sicher, statt neu zu warten
    if (au) { au.end = W.t; au.redo = true; n++; }
  }
  for (const e of C.staff) {
    if (e.trainUntil > W.t) { e.trainUntil = W.t; n++; }
    if (e.sickUntil > W.t) { e.sickUntil = W.t; n++; }
    if (e.busyUntil > W.t) { e.busyUntil = W.t; n++; }
  }
  return n;
}

export function testAction(W, C, a) {
  if (!C) throw new GameError('Du hast in dieser Welt noch keine Firma.');
  let msg;
  switch (a?.type) {
    case 'skip': {
      const n = skip(C, W);
      msg = n ? `${n} Wartezeit${n === 1 ? '' : 'en'} übersprungen. Fertig im nächsten Takt.` : 'Gerade läuft nichts, worauf du warten müsstest.';
      break;
    }
    case 'projects': {
      const open = C.projects.filter((P) => P.done < P.work);
      for (const P of open) P.done = P.work;
      msg = open.length ? `${open.length} Projekt${open.length === 1 ? '' : 'e'} fertig. Abrechnung im nächsten Takt.` : 'Keine laufenden Projekte.';
      break;
    }
    case 'product': {
      // Laufende Version des eigenen Softwareprodukts sofort veröffentlichen (über die normale Release-Logik)
      // bei zwei Produkten das erste, an dem gerade eine Version entsteht
      const S = slots(C).find((X) => X.prod?.job) || C, P = S.prod;
      if (!P) throw new GameError('Du hast noch kein eigenes Softwareprodukt.');
      if (!P.job) throw new GameError(`Gerade wird an ${P.name} keine neue Version entwickelt.`);
      P.job.done = P.job.work;
      finishJob(S, W);
      msg = `${P.name} ist fertig entwickelt`;
      break;
    }
    case 'rep': {
      const v = REP[Number(a.step) ? 1 : 0];
      C.rep += v;
      msg = `Ruf +${v}`;
      break;
    }
    case 'money': {
      const v = MONEY[Number(a.step) ? 1 : 0];
      book(C, 'amt', v);
      msg = `${eur(v)} gutgeschrieben`;
      break;
    }
    case 'level': {
      if (C.lvl >= 6) throw new GameError('Deine Firma ist schon auf der höchsten Stufe.');
      C.lvl += 1;
      msg = `Firmenstufe ${C.lvl}`;
      break;
    }
    default:
      throw new GameError('Unbekanntes Test-Werkzeug');
  }
  clog(C, W, `🧪 Test: ${msg}`, 'ok');
  adm(W, 'test', `${C.name}: Test-Werkzeug ${a.type} (${msg})`, C.id);
  return msg;
}
