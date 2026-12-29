// Kunden verändern sich: wachsen, ziehen um, fusionieren, gehen pleite.
// Teil der Spiellogik, zusammengeführt in world.js.
import * as AW from '../awards.js';
import { SERVICES, SCALE, DISTRICTS, tier } from '../data.js';
import { PERSONAS } from '../texts.js';
import { districtAt, portLots, seatsFor, customerName, footR, MAP_W, MAP_H } from '../city.js';
import { book } from '../finance.js';
import { rnd, pick, eur, atPort, ownBranches, areaClosed, offGrid, special, clog, news, pop, marketFee } from './core.js';
import { msFee, newTender } from './market.js';

// ---------- Kunden verändern sich: wachsen, ziehen um, fusionieren, gehen pleite ----------
const CU_SIZE = { dorf: 1, stadt: 1, gewerbe: 2, industrie: 3, weiler: 1, vorstadt: 1, technologiepark: 2, seeufer: 2, innenstadt: 2, altstadt: 1, ausflug: 2, grachten: 1, moewenkai: 1, speicher: 2, container: 3, doerfer: 1 };
const MOVE_TO = { weiler: 'dorf', dorf: 'stadt', vorstadt: 'stadt', stadt: 'gewerbe', gewerbe: 'industrie', technologiepark: 'innenstadt', seeufer: 'innenstadt', altstadt: 'innenstadt', moewenkai: 'grachten', grachten: 'speicher' };
const cuBusy = (W, cu) => Object.values(W.companies).some((C) => C.projects.some((P) => P.c === cu.id));
function holderOf(W, cu) { const ct = W.contracts[cu.id]; return ct ? W.companies[ct.co] : null; }
// Alles zu einem Kunden entfernen (Vertrag, Dienste, Tickets, Anfragen); Bieter werden informiert
function forgetCustomer(W, cu) {
  for (const T of W.tenders.filter((x) => x.c === cu.id)) for (const co of Object.keys(T.bids)) { const B = W.companies[co]; if (B && !B.bot) clog(B, W, `Die Anfrage von ${cu.name} hat sich erledigt.`); }
  W.tenders = W.tenders.filter((x) => x.c !== cu.id);
  W.tickets = (W.tickets || []).filter((t) => t.c !== cu.id);
  W.msOffers = (W.msOffers || []).filter((O) => O.c !== cu.id);
  if (W.fullOffers) W.fullOffers = W.fullOffers.filter((O) => O.c !== cu.id);
  if (W.managed) delete W.managed[cu.id];
  delete cu.sw;
  delete W.contracts[cu.id]; delete W.busyUntil[cu.id];
}
// Neuer Betrieb an einer Stelle (Nachmieter oder nach Umzug)
// more: schon vergebene Branchen und Nachnamen, wenn viele Betriebe auf einmal entstehen
export function newBusiness(W, d, x, y, more) {
  const names = new Set([...W.customers.map((c) => c.name), ...(more?.names || [])]), surnames = more?.surnames || new Set();
  const { part, name } = customerName(d, rnd, names, surnames);
  if (more && part[1] !== 'N') more.names.push(`#${part[0]}`);
  const pool = [...(part[3] || DISTRICTS[d].services)].sort(() => rnd() - 0.5);
  const easy = pool.filter((s) => tier(SERVICES[s].lvl) <= tier(DISTRICTS[d].lvl));
  const services = [...new Set([easy[0] || pool[0], ...pool.slice(0, 2 + Math.floor(rnd() * 2))])];
  const scale = pick(SCALE[d]);
  const N = { id: Math.max(0, ...W.customers.map((c) => c.id)) + 1, name, d, x, y, kind: part[2], services, size: CU_SIZE[d] || 1, scale, seats: seatsFor(scale, rnd()), persona: pick(Object.keys(PERSONAS)), since: W.t };
  addNeeds(N);
  return N;
}
// Freies Feld an einer Straße. tight = so viele Felder darf der übliche Abstand zu den Nachbarn kleiner sein
export function freeLot(W, d, tight = 0) {
  const road = new Set((W.map.roads || []).map(([x, y]) => `${x},${y}`)), water = new Set((W.map.water || []).map(([x, y]) => `${x},${y}`));
  const busy = [...W.customers.map((c) => [c.x, c.y, 2 + footR(c) + (footR(c) ? tight : 0)]), ...W.plots.map((p) => [p.x, p.y, 3]), ...Object.values(W.companies).flatMap((C) => [[C.x, C.y, 3], ...ownBranches(C).map((b) => [b.x, b.y, 3]), ...(C.rz ? [[C.rz.x, C.rz.y, 3]] : []), ...(C.soft?.x != null ? [[C.soft.x, C.soft.y, 3]] : [])]), ...(W.landmarks || []).filter((L) => L.x != null).map((L) => [L.x, L.y, 3]), ...(W.map.sites || []).map(([x, y]) => [x, y, 2]), ...(W.nbg?.lots || []).map(([x, y]) => [x, y, 1])]
    .map(([x, y, r]) => [x, y, tight ? Math.max(r - tight, 1) : r]);
  const out = [], near = ([x, y]) => busy.some(([bx, by, r]) => Math.max(Math.abs(bx - x), Math.abs(by - y)) < r);
  out.push(...portLots(d).filter((p) => !near(p)));
  if (!atPort({ d })) for (let y = 1; y < (W.map.h || MAP_H) - 1; y++) for (let x = 1; x < (W.map.w || MAP_W) - 1; x++) {
    const k = `${x},${y}`;
    if (road.has(k) || water.has(k) || districtAt(x, y) !== d) continue;
    if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => road.has(`${x + dx},${y + dy}`))) continue;
    if (near([x, y])) continue;
    out.push([x, y]);
  }
  return out.length ? pick(out) : null;
}
// Erweiterung 2026-12: neue Projektarten in den Bedarf der Kunden mischen (Branche aus Gebäudeart und Name)
const NEW_SVC = ['nas', 'headsets', 'hwtausch', 'passwort', 'gastwlan', 'mfa', 'mdm', 'os', 'kasse', 'praxis', 'server', 'dsgvo', 'video', 'archiv', 'notfall', 'kamera', 'glasfaser', 'standorte', 'internet', 'hausnetz', 'richtfunk', 'standleitung'];
export function addNeeds(cu) {
  if (special(cu)) return;
  const n = cu.name.toLowerCase(), want = [];
  if (cu.kind === 'shop' || /café|cafe|bäckerei|metzgerei|restaurant|gasthof|laden|markt|kiosk/.test(n)) want.push('kasse');
  if (/praxis|zahnarzt|apotheke|klinik|physio/.test(n)) want.push('praxis');
  if (/hotel|pension|ferien|camping|café|cafe/.test(n)) want.push('gastwlan');
  if (cu.kind === 'school') want.push('mdm');
  const pool = DISTRICTS[cu.d].services.filter((x) => NEW_SVC.includes(x) && !cu.services.includes(x));
  for (let i = 0; i < 2 && pool.length; i++) want.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  for (const x of want) if (SERVICES[x] && !cu.services.includes(x)) cu.services.push(x);
  addCourse(cu);
}
// Internet und Glasfaser: gut ein Drittel der Kunden, bei denen es zum Stadtteil passt
const FIBER_SVC = ['internet', 'hausnetz', 'richtfunk', 'standleitung'];
export function addFiberNeed(cu) {
  if (special(cu) || cu.services.some((s) => FIBER_SVC.includes(s)) || rnd() > 0.4) return;
  const fit = DISTRICTS[cu.d].services.filter((s) => FIBER_SVC.includes(s));
  if (fit.length) cu.services.push(pick(fit));
}
// Kundenschulungen: Viele Kunden wollen ab und zu einen Kurs für ihre Leute, passend zur Branche
export function addCourse(cu) {
  if (cu.kursCheck || special(cu)) return;
  cu.kursCheck = true;
  if (rnd() > 0.55) return;
  const n = cu.name.toLowerCase();
  const k = cu.kind === 'school' ? 'kurstafel'
    : cu.services.includes('datev') || /kanzlei|steuer/.test(n) ? 'kursdatev'
    : (cu.kind === 'workshop' || cu.kind === 'factory') && rnd() < 0.5 ? 'kursazubi'
    : pick(['kurs365', 'kursphish', 'kursdsgvo']);
  cu.services.push(k);
}
// Wartungspreis bleibt im gleichen Verhältnis zum Marktpreis, wenn sich der Kunde verändert (wächst, fusioniert, zieht um).
// Sonst rutscht der Preisregler von selbst nach oben oder unten.
const priceRatio = (W, cu) => (W.contracts[cu.id] ? W.contracts[cu.id].fee / marketFee(cu) : null);
function keepRatio(W, cu, r) { const ct = W.contracts[cu.id]; if (ct && r != null) ct.fee = Math.max(1, Math.round(r * marketFee(cu))); }
function cuGrow(W, cu) {
  const top = SCALE[cu.d][SCALE[cu.d].length - 1], H = holderOf(W, cu);
  if (cu.scale >= top + 0.5) return MOVE_TO[cu.d] && DISTRICTS[MOVE_TO[cu.d]] ? cuMove(W, cu, MOVE_TO[cu.d]) : false;
  const old = cu.seats, ratio = priceRatio(W, cu), before = Object.fromEntries(Object.keys(W.managed?.[cu.id] || {}).map((s) => [s, msFee(cu, s)]));
  cu.scale = Math.round((cu.scale + 0.5) * 2) / 2; cu.seats = Math.max(old + 2, seatsFor(cu.scale, rnd()));
  for (const [s, x] of Object.entries(W.managed?.[cu.id] || {})) x.fee = Math.round(x.fee * msFee(cu, s) / before[s]); // mehr Arbeitsplätze, mehr zu betreuen
  const extra = DISTRICTS[cu.d].services.filter((s) => !cu.services.includes(s));
  const add = extra.length && rnd() < 0.6 ? pick(extra) : null;
  if (add) cu.services.push(add);
  keepRatio(W, cu, ratio);
  pop(W, cu.x, cu.y, 'star', 'Wächst', H || undefined);
  news(W, 'grow', { c: cu.name, n: cu.seats });
  if (H && !H.bot) clog(H, W, `📈 ${cu.name} wächst: jetzt rund ${cu.seats} Arbeitsplätze. Wartungsvertrag und Managed Services wachsen mit, es gibt aber auch mehr Tickets.${add ? ` Neu im Gespräch: ${SERVICES[add].name}.` : ''}`, 'ok');
  return true;
}
function cuMove(W, cu, d) {
  if (cuBusy(W, cu)) return false;
  const lot = freeLot(W, d); if (!lot) return false;
  const from = DISTRICTS[cu.d].name, ratio = priceRatio(W, cu), H = holderOf(W, cu), oldX = cu.x, oldY = cu.y, oldD = cu.d;
  W.tenders = W.tenders.filter((x) => x.c !== cu.id);
  cu.x = lot[0]; cu.y = lot[1]; cu.d = d; cu.size = CU_SIZE[d] || cu.size; cu.scale = Math.max(cu.scale, SCALE[d][0]); cu.seats = Math.max(cu.seats, seatsFor(cu.scale, rnd()));
  keepRatio(W, cu, ratio);
  const N = newBusiness(W, oldD, oldX, oldY); W.customers.push(N);
  pop(W, cu.x, cu.y, 'star', 'Neu hier', H || undefined);
  news(W, 'move', { c: cu.name, o: from, d: DISTRICTS[d].name, x: N.name });
  if (H && !H.bot) clog(H, W, `🚚 ${cu.name} zieht um, von ${from} in den Stadtteil ${DISTRICTS[d].name}. Neue Räume, neues Netz: Da kommt bestimmt bald eine Anfrage.`, 'ok');
  if (!areaClosed(W, cu) && !W.tenders.some((T) => T.c === cu.id)) { const s = ['netz', 'arbeitsplatz', 'telefon'].find((x) => cu.services.includes(x)) || cu.services[0]; newTender(W, cu, s); }
  return true;
}
function cuMerge(W, a, b) {
  if (cuBusy(W, a) || cuBusy(W, b)) return false;
  const Ha = holderOf(W, a), Hb = holderOf(W, b), ratio = priceRatio(W, a);
  a.scale = Math.min(SCALE[a.d][SCALE[a.d].length - 1] + 0.5, a.scale + 0.5); a.seats += Math.round(b.seats * 0.7);
  keepRatio(W, a, ratio); // größerer Kunde, größerer Vertrag, aber zum gleichen Preisniveau
  if (Hb && Hb !== Ha && !Hb.bot) clog(Hb, W, `🤝 ${b.name} wurde von ${a.name} übernommen. Der Wartungsvertrag läuft aus${Ha ? `, die IT macht künftig ${Ha.name}` : ''}.`, 'ko');
  if (Ha && !Ha.bot) clog(Ha, W, `🤝 ${a.name} übernimmt ${b.name}. Mehr Arbeitsplätze, ${Ha === Hb ? 'beide Verträge laufen jetzt bei einem Kunden zusammen' : 'mehr Geld im Vertrag, aber auch mehr Arbeit'}.`, 'ok');
  const oldName = b.name; forgetCustomer(W, b);
  const N = newBusiness(W, b.d, b.x, b.y); Object.assign(b, N);
  news(W, 'merge', { c: a.name, o: oldName, x: b.name });
  pop(W, a.x, a.y, 'star', 'Übernahme', Ha || undefined);
  return true;
}
function cuBankrupt(W, cu) {
  if (cuBusy(W, cu)) return false;
  const H = holderOf(W, cu), ct = W.contracts[cu.id], oldName = cu.name;
  if (H && ct) {
    const lost = Math.round(ct.fee * 2); book(H, 'schad', -lost);
    AW.note(H, 'custBust');
    if (!H.bot) clog(H, W, `📉 ${oldName} ist pleite. Der Wartungsvertrag endet, und die letzte Rechnung (${eur(lost)}) siehst du wohl nie wieder.`, 'ko');
    pop(W, cu.x, cu.y, 'warn', 'Pleite', H);
  }
  forgetCustomer(W, cu);
  const N = newBusiness(W, cu.d, cu.x, cu.y); Object.assign(cu, N);
  news(W, 'quit', { o: oldName, x: cu.name });
  return true;
}
export function stepCustomerLife(W, h) {
  if (rnd() > h / 48) return; // im Schnitt alle zwei Spieltage eine Veränderung
  const pool = W.customers.filter((c) => !special(c) && (c.since == null || W.t - c.since > 72) && tier(DISTRICTS[c.d].lvl) <= 4 && !offGrid(W, c));
  if (!pool.length) return;
  const cu = pick(pool), r = rnd();
  if (r < 0.45) cuGrow(W, cu);
  else if (r < 0.6) { if (MOVE_TO[cu.d] && DISTRICTS[MOVE_TO[cu.d]] && cu.scale >= SCALE[cu.d][1]) cuMove(W, cu, MOVE_TO[cu.d]); else cuGrow(W, cu); }
  else if (r < 0.78) { const b = pick(pool.filter((x) => x !== cu && x.d === cu.d)); if (b) cuMerge(W, cu, b); }
  else if (!(W.contracts[cu.id]?.sat > 70 && rnd() < 0.6)) cuBankrupt(W, cu); // gut betreute Kunden gehen seltener unter
}

// ---------- Großaufträge ----------
