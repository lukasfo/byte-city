// Vorschau beim Bieten: Schafft das Team den Auftrag rechtzeitig, wenn die Firma ihn gewinnt?
// Reine Anzeige, bieten darf man trotzdem. Teil der Spiellogik, zusammengeführt in world.js.
import { SERVICES, PACKAGES } from '../data.js';
import { projectWork, projectHours, pkgKey } from './market.js';
import { pace } from './staff.js';

const fitsJob = (e, s) => SERVICES[s].roles.includes(e.role) && e.role !== 'desk' && e.role !== 'sales';
const overlap = (a, b) => SERVICES[a].roles.some((r) => SERVICES[b].roles.includes(r));

// Ab wann jemand für einen neuen Auftrag Zeit hat (null = von Hand fest ans eigene Produkt gesetzt).
// Gerechnet wird nur mit dem, was der Spieler auch sieht: geschätztes Können, keine verdeckten Eigenschaften.
function freeAt(C, W, e) {
  let t = Math.max(W.t, e.sickUntil || 0, e.trainUntil || 0, e.busyUntil || 0);
  if (e.pid < 0 && !e.auto) return null;
  const P = e.pid > 0 && C.projects.find((x) => x.id === e.pid);
  if (P) t = Math.max(t, W.t + (P.work - P.done) / C.staff.filter((x) => x.pid === P.id).reduce((a, x) => a + pace(x, P), 0));
  return t;
}

// Verteilt die Aufträge nacheinander auf die Leute, die am frühesten Zeit haben.
// Gibt zurück, ob der letzte Auftrag in der Liste rechtzeitig fertig wird.
function lastInTime(people, jobs) {
  const team = people.map((p) => ({ ...p }));
  let ok = true;
  for (const J of jobs) {
    const w = team.filter((p) => fitsJob(p.e, J.s)).sort((a, b) => Math.max(a.t, J.from) - Math.max(b.t, J.from) || pace(b.e, J) - pace(a.e, J))[0];
    if (!w) continue;
    w.t = Math.max(w.t, J.from) + J.work / pace(w.e, J);
    ok = w.t <= J.due;
  }
  return ok;
}

// ok = passt voraussichtlich, tight = knapp, falls auch die anderen offenen Angebote gewinnen, over = schon jetzt zu viel.
// null = keine Aussage (Wartungsvertrag, Soforteinsatz oder niemand mit passender Rolle)
export function bidLoad(C, W, T) {
  if (SERVICES[T.s].contract || T.quick || !C.staff.some((e) => fitsJob(e, T.s))) return null;
  const people = C.staff.map((e) => ({ e, t: freeAt(C, W, e) })).filter((p) => p.t != null);
  if (!people.some((p) => fitsJob(p.e, T.s))) return { bids: 0, pkg: Object.fromEntries(Object.keys(PACKAGES).map((k) => [k, 'over'])) };
  const job = (X, pkg) => { const work = projectWork(W, X, pkg); return { s: X.s, work, from: X.end, due: X.end + projectHours(C, work) }; };
  const waiting = C.projects.filter((P) => P.done < P.work && overlap(P.s, T.s) && !C.staff.some((e) => e.pid === P.id))
    .sort((a, b) => a.due - b.due).map((P) => ({ s: P.s, work: P.work - P.done, from: W.t, due: P.due }));
  const bids = W.tenders.filter((X) => X !== T && X.bids[C.id] && !SERVICES[X.s].contract && overlap(X.s, T.s))
    .sort((a, b) => a.end - b.end).map((X) => job(X, pkgKey(X, X.bids[C.id].pkg)));
  const level = (k) => {
    const J = job(T, pkgKey(T, k));
    if (!lastInTime(people, [...waiting, J])) return 'over';
    return bids.length && !lastInTime(people, [...waiting, ...bids, J]) ? 'tight' : 'ok';
  };
  return { bids: bids.length, pkg: Object.fromEntries(Object.keys(PACKAGES).map((k) => [k, level(k)])) };
}
