// Ein Auftraggeber vergibt für mehrere Kunden auf einmal, alle Firmen bieten bis zur Frist.
// Großauftrag: 4 bis 8 Kunden, mindestens BIG.min Budget. Reicht eine Leistung dafür nicht, kommen weitere dazu.
// Sammelauftrag (big.mini): 3 oder 4 Kunden, kleine Leistungen, nur für Firmen unterhalb von BIG.mini.max.
import { BIG_JOBS, BIG, SERVICES, DISTRICTS, OPEN } from '../data.js';
import { rnd, ri, pick, nextId, seasonsAt, kritisOf, special, areaClosed, sz, worldLog, clog, lockReason, eur } from './core.js';
import { listText } from './wechsel.js';

const hits = (B, cu) => !special(cu) && (!B.who.kind || cu.kind === B.who.kind) && (!B.who.svc || cu.services.includes(B.who.svc)) && (!B.who.name || B.who.name.some((k) => cu.name.toLowerCase().includes(k)));
const some = (list) => list.map((x) => [rnd(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
// Gruppen von Kunden, die gemeinsam vergeben könnten: am liebsten im selben Stadtteil, sonst stadtweit
function groups(W, services, min, ok) {
  const opts = [];
  for (const B of BIG_JOBS) for (const s of services(B)) {
    const byD = {};
    for (const cu of W.customers) if (hits(B, cu) && ok(cu, s) && !areaClosed(W, cu) && !W.tenders.some((T) => T.c === cu.id) && (W.busyUntil[cu.id] || 0) <= W.t) (byD[cu.d] ||= []).push(cu);
    const least = Math.min(min, B.min || min), near = Object.values(byD).filter((l) => l.length >= least), all = Object.values(byD).flat();
    for (const list of near) opts.push({ B, s, list });
    if (!near.length && all.length >= least) opts.push({ B, s, list: all, city: true });
  }
  return opts;
}
// Budget und Aufwand für alle Leistungen bei allen Kunden, mit etwas Mengenrabatt
const price = (s, cs) => cs.reduce((a, c) => a + ri(...SERVICES[s].bud) * (1 + (sz(c) - 1) * 0.25), 0) * 0.9;
function publish(W, { B, s, city }, cs, extra, mini) {
  cs.sort((a, b) => DISTRICTS[b.d].lvl - DISTRICTS[a.d].lvl); // Hauptkunde = anspruchsvollster Stadtteil
  const svcs = [s], buds = [price(s, cs)], sum = () => buds.reduce((a, b) => a + b, 0);
  for (const x of extra) { if (sum() >= BIG.min) break; svcs.push(x); buds.push(price(x, cs)); }
  if (!mini && sum() < BIG.min) return false;
  const cu = cs[0], total = sum();
  const T = { id: nextId(W), c: cu.id, s, bud: Math.round(total / 100) * 100, start: W.t, end: W.t + ri(20, 32), bids: {},
    big: { id: B.id, title: city ? `${B.title} der Stadt` : `${B.title} ${DISTRICTS[cu.d].name}`, icon: B.icon, cs: cs.map((c) => c.id), n: cs.length, ...(mini ? { mini: true } : {}),
      // Paket: load = Arbeit im Verhältnis zur Hauptleistung, mat = gemittelter Materialanteil
      ...(svcs.length > 1 ? { svcs, load: svcs.reduce((a, k) => a + SERVICES[k].work, 0) / SERVICES[s].work, mat: svcs.reduce((a, k, i) => a + (SERVICES[k].mat || 0) * buds[i], 0) / total } : {}) } };
  W.tenders.push(T);
  for (const c of cs) W.busyUntil[c.id] = T.end + 1;
  const kind = mini ? 'Sammelauftrag' : 'Großauftrag', what = `${T.big.title} vergibt ${listText(svcs.map((k) => SERVICES[k].name))} für ${cs.length} Kunden`;
  worldLog(W, `${B.icon} ${kind}: ${what}. ${mini ? `Bieten dürfen Firmen von Stufe ${OPEN.mini} bis ${BIG.mini.max - 1}.` : 'Alle Firmen können bis zur Frist bieten.'}`, 'big');
  for (const C of Object.values(W.companies)) if (!C.bot && !lockReason(C, W, T)) clog(C, W, `${B.icon} ${kind}: ${what} (${eur(T.bud)}). ${B.text} Schau in die Anfragen.`, 'ask');
  return true;
}
export function newBigJob(W) {
  const opts = groups(W, (B) => B.services, BIG.n[0], () => true); // der Auftraggeber bestimmt, was alle bekommen
  // Sommerferien: Schulträger zuerst
  const school = opts.filter((o) => o.B.id === 'schule'), pool = school.length && seasonsAt(W.t).some((x) => x.id === 'ferien') && rnd() < 0.7 ? school : opts;
  if (!pool.length) return false;
  const O = choose(pool), roles = SERVICES[O.s].roles;
  // Dazu passen nur Leistungen, die dieselben Leute erledigen können
  const extra = some(O.B.extra.filter((k) => SERVICES[k].roles.some((r) => roles.includes(r))));
  return publish(W, O, some(O.list).slice(0, ri(...BIG.n)), extra);
}
export function newMiniJob(W) {
  // Nur Stadtteile und Kunden, für die kleinere Firmen auch arbeiten dürfen
  const opts = groups(W, (B) => B.small, BIG.mini.n[0], (cu, s) => !cu.v && !kritisOf(cu) && DISTRICTS[cu.d].lvl < BIG.mini.max && cu.services.includes(s));
  if (!opts.length) return false;
  const O = choose(opts);
  return publish(W, O, some(O.list).slice(0, ri(...BIG.mini.n)), [], true);
}
// Erst den Auftraggeber würfeln, damit einer mit vielen Möglichkeiten nicht alles verdrängt
function choose(opts) { const B = pick([...new Set(opts.map((o) => o.B))]); return pick(opts.filter((o) => o.B === B)); }
const running = (W, mini) => W.tenders.some((T) => T.big && !!T.big.mini === mini);
export function stepBig(W) {
  W.nextBig ??= W.t + ri(48, 96);
  W.nextMini ??= W.t + ri(12, 48);
  if (W.t >= W.nextBig) { W.nextBig = W.t + (running(W, false) || newBigJob(W) ? ri(72, 120) : 12); } // gerade zu wenige Kunden frei: bald noch einmal
  if (W.t >= W.nextMini) { W.nextMini = W.t + (running(W, true) || newMiniJob(W) ? ri(60, 100) : 12); }
}
