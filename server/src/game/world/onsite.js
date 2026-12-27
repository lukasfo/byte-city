// Vor-Ort-Einsätze bei Konzernen: Wer einen Konzern wartet, bekommt regelmäßig größere Einsätze,
// für die mehrere Techniker hinfahren müssen. Die Automatik schickt freie Techniker hin, wird es knapp,
// holt sie auch welche von Projekten, die sie selbst verteilt hat. Bleibt ein Einsatz liegen, ist der Konzern sauer.
// Teil der Spiellogik, zusammengeführt in world.js.
import * as AW from '../awards.js';
import { ONSITE, CORPS } from '../data.js';
import { book } from '../finance.js';
import { rnd, ri, pick, eur, clamp, nextId, clog, pop, fx, baseFor, customer, holdsTicket, q9 } from './core.js';
import { workPace } from './company.js';

const present = (e, W) => !(e.sickUntil > W.t) && !(e.trainUntil > W.t);
// Frei für einen Einsatz: Techniker ohne Projekt, ohne Ticket, nicht unterwegs und nichts vorgemerkt
const freeTech = (e, W) => e.role === 'tech' && !e.pid && present(e, W) && !(e.busyUntil > W.t) && !e.plan && !holdsTicket(e, W);
export const onsiteOf = (W, C) => (W.onsite || []).filter((J) => J.co === C.id);
export const onsiteJob = (W, e) => (W.onsite || []).find((J) => J.who.includes(e.id));

// Manche Konzerne haben eigene Regeln für ihre Einsätze (CORPS onsite)
const rules = (cu) => ({ ...ONSITE, ...CORPS[cu.corp]?.onsite });
const EVENING = 18; // ab dieser Uhrzeit beginnt die beste Sendezeit
// Neuer Einsatz bei einem Konzern mit Wartungsvertrag (höchstens einer gleichzeitig je Konzern)
function newJob(W, C, cu) {
  if ((W.onsite ||= []).some((J) => J.c === cu.id)) return;
  const R = rules(cu), need = ri(R.techs[0], R.techs[1]), hours = ri(R.hours[0], R.hours[1]);
  const J = { id: nextId(W), c: cu.id, co: C.id, need, work: need * hours, left: need * hours, at: W.t, due: W.t + R.wait, late: 0, who: [], txt: pick(R.jobs) };
  W.onsite.push(J);
  if (!C.bot) {
    clog(C, W, `${CORPS[cu.corp].icon} ${cu.name} braucht dich vor Ort: ${J.txt}. ${R.way ? `${R.way} ` : ''}Dafür sollen ${need} Techniker hinkommen. Die Automatik schickt sie los, sobald welche frei sind.`, 'ask');
    pop(W, cu.x, cu.y, 'ticket', 'Vor-Ort-Einsatz', C, true);
  }
}

function send(W, C, J, e) {
  J.who.push(e.id); e.busyUntil = W.t + 1;
  const cu = customer(W, J.c);
  fx(W, { type: 'trip', firm: C.id, color: C.color, from: baseFor(C, cu), to: [cu.x, cu.y], icon: 'project' }, C.bot ? null : C.id);
}

function done(W, C, J, cu, ct) {
  const pay = Math.round((J.work * rules(cu).pay * (J.late ? 0.5 : 1)) / 10) * 10;
  book(C, 'wart', pay); C.earned += pay;
  if (!J.late) ct.sat = Math.min(100, ct.sat + ONSITE.good);
  ct.care = W.t; // die Leute waren ja da
  for (const id of J.who) { const e = C.staff.find((x) => x.id === id); if (e) e.busyUntil = W.t; }
  if (!J.late) AW.note(C, 'onsiteDone');
  if (!C.bot) clog(C, W, J.late ? `${cu.name}: Der Einsatz „${J.txt}“ ist endlich erledigt. Der Konzern zahlt wegen der Verspätung nur die Hälfte (${eur(pay)}).` : `${cu.name}: Einsatz „${J.txt}“ pünktlich erledigt. Der Konzern zahlt ${eur(pay)} und ist zufrieden.`, J.late ? 'ko' : 'ok');
}

export function stepOnsite(W, h) {
  // Neue Einsätze: nur bei Konzernen mit Wartungsvertrag
  for (const [cid, ct] of Object.entries(W.contracts)) {
    const cu = customer(W, Number(cid)), C = W.companies[ct.co];
    if (cu?.corp == null || !C) continue;
    const late = rules(cu).evening, hour = ((W.t % 24) + 24) % 24; // nur abends: dann entsprechend öfter, damit es insgesamt gleich viele bleiben
    if (late && hour < EVENING) continue;
    if (rnd() < ONSITE.rate * h * (late ? 24 / (24 - EVENING) : 1)) newJob(W, C, cu);
  }
  if (!W.onsite?.length) return;
  // Vertrag weg oder Firma weg: Einsatz fällt aus, Leute fahren heim
  W.onsite = W.onsite.filter((J) => {
    const C = W.companies[J.co], ok = C && W.contracts[J.c]?.co === J.co;
    if (!ok && C) for (const id of J.who) { const e = C.staff.find((x) => x.id === id); if (e) e.busyUntil = W.t; }
    return ok;
  });
  for (const J of [...W.onsite].sort((a, b) => a.due - b.due)) {
    const C = W.companies[J.co], cu = customer(W, J.c), ct = W.contracts[J.c];
    // Wer krank wird, ein Projekt bekommt oder entlassen wurde, ist nicht mehr dabei
    J.who = J.who.filter((id) => { const e = C.staff.find((x) => x.id === id); return e && present(e, W) && !e.pid; });
    // Leute schicken: erst freie Techniker, bei knapper Frist auch automatisch verteilte von Projekten
    {
      const want = () => J.need - J.who.length;
      for (const e of C.staff.filter((x) => freeTech(x, W)).sort((a, b) => b.skill - a.skill)) { if (want() <= 0) break; send(W, C, J, e); }
      if (want() > 0 && J.due - W.t < ONSITE.urgent) {
        for (const e of C.staff.filter((x) => x.role === 'tech' && x.pid > 0 && x.auto && present(x, W) && !holdsTicket(x, W))) {
          if (want() <= 0) break;
          e.pid = 0; e.auto = false; send(W, C, J, e);
          if (!C.bot) clog(C, W, `${e.name} unterbricht das Projekt und fährt zu ${cu.name}, weil der Einsatz dort sonst zu spät kommt.`, 'auto');
        }
      }
    }
    // Arbeit vor Ort: Die Leute bleiben, bis alles erledigt ist
    const team = J.who.map((id) => C.staff.find((x) => x.id === id));
    for (const e of team) e.busyUntil = W.t + 1;
    J.left -= team.reduce((a, e) => a + workPace(e, W), 0) * h;
    if (J.left <= 0) { J.fin = true; done(W, C, J, cu, ct); continue; }
    // Frist vorbei: Der Konzern ist sauer, und mit jedem weiteren Mal mehr
    if (W.t > J.due) {
      J.late++; J.due = W.t + ONSITE.again;
      ct.sat = clamp(ct.sat - ONSITE.miss * J.late * q9(C), 0, 100);
      if (!C.bot) {
        clog(C, W, J.late === 1 ? `${cu.name} ist verärgert: Für „${J.txt}“ sind ${J.who.length ? 'zu wenige' : 'keine'} Techniker gekommen. Konzerne erwarten, dass jemand da ist. Mehr Techniker einstellen?` : `${cu.name} beschwert sich in der Chefetage: „${J.txt}“ ist immer noch nicht erledigt.`, 'ko');
        pop(W, cu.x, cu.y, 'warn', 'Wartet auf Techniker', C, true);
      }
    }
  }
  W.onsite = W.onsite.filter((J) => !J.fin);
}

// Für die Karte: Techniker, die gerade bei einem Konzern im Einsatz sind
export const onsiteTrips = (W, companyId) => (W.onsite || []).flatMap((J) => {
  const F = W.companies[J.co], cu = customer(W, J.c);
  return F && cu && J.who.length ? [{ firmId: F.id, color: F.color, from: baseFor(F, cu), to: [cu.x, cu.y], kind: 'project', mine: F.id === companyId }] : [];
});
