// Dörfer im Umland: Erst wenn eine Firma eine Glasfaserleitung dorthin gelegt hat, fragen dort Betriebe an, dann bei allen Firmen.
// Um die Haushalte im Dorf gibt es Wettbewerb: Der Erste hat eine Schutzzeit, danach dürfen weitere Firmen eigene Netze bauen oder sich
// günstig in ein vorhandenes einmieten. Netzentgelt gibt es je Haushalt, der das eigene Netz nutzt.
// W.fiber[dorf] = { done (am Netz), guard (Schutzzeit bis), nets: [{ co, start, end, paid, done, n (Haushalte), price, lvl, up, held }], rents: [{ co, n, price, held }] }
import { FIBER, FIRM_CERTS, DISTRICTS, CERTS } from '../data.js';
import { VILLAGES, villageOf } from '../../../public/js/dorf-karte.js';
import { book } from '../finance.js';
import { eur, fcOn, postFor, clog, chron, news, worldLog, pop, atVillage, hasCert, avail, holdsTicket } from './core.js';
import { newBusiness } from './customers.js';

const nets = (F) => F?.nets || [], live = (F) => nets(F).filter((N) => N.done), rents = (F) => F?.rents || [];
const netOf = (F, C) => nets(F).find((N) => N.co === C?.id), rentOf = (F, C) => rents(F).find((N) => N.co === C?.id);
export const homesOf = (v) => FIBER.homes[v.id] || FIBER.home;
// Eigene Netze einer Firma, auch die im Bau, und wie viele es auf ihrer Stufe höchstens sein dürfen
export const ownNets = (W, C) => Object.values(W.fiber || {}).filter((F) => netOf(F, C)).length;
export const netMax = (lvl) => FIBER.own.reduce((n, [l, x]) => (lvl >= l ? x : n), FIBER.own[0][1]);
// Nahe Felder zählen voll, weit draußen geht es über freies Land schneller und günstiger voran
const byLen = (v, near, far) => near * Math.min(v.len, FIBER.far.from) + far * Math.max(0, v.len - FIBER.far.from);
// own: so viele eigene Netze hat die Firma schon, jedes macht die nächste Leitung teurer
export const fiberCost = (v, F, own = 0) => Math.round((FIBER.base + byLen(v, FIBER.field, FIBER.far.field)) * (F?.done ? FIBER.next : 1) * (1 + FIBER.more * own) / 50) * 50;
export const fiberHours = (C, v) => Math.round((FIBER.hours + byLen(v, FIBER.fieldHours, FIBER.far.hours)) * (C?.spec === 'isp' ? FIBER.fast : 1));
// Bauen und ausbauen kann nur jemand mit dem Glasfaser-Zertifikat, und so lange ist die Person beschäftigt
const skilled = (C) => C.staff.filter((e) => e.certs?.includes(FIBER.job));
export const fiberJob = (W, e) => (e.fiber && e.busyUntil > W.t && e.busyUntil === e.fiber.until ? villageOf(e.fiber.v) && { v: e.fiber.v, name: villageOf(e.fiber.v).name, up: !!e.fiber.up, until: e.fiber.until } : null);
// Zuerst wer frei ist. Sonst jemand, den die Automatik an ein Projekt gesetzt hat, dort springt dann jemand anderes ein
function fitter(C, W) {
  const can = skilled(C).filter((e) => !e.plan && !holdsTicket(e, W));
  return can.find((e) => avail(e, W)) || can.find((e) => e.pid > 0 && e.auto && avail({ ...e, pid: 0 }, W)) || null;
}
function noFitter(C, W) {
  if (fitter(C, W)) return '';
  const name = CERTS[FIBER.job].name, n = skilled(C).length;
  return n ? `${n === 1 ? `Nur ${skilled(C)[0].name} hat im Team das Zertifikat ${name} und ist` : `Alle mit dem Zertifikat ${name} sind`} gerade beschäftigt.` : `Dafür braucht jemand im Team das Zertifikat ${name}.`;
}
function sendFitter(C, W, v, end, up) {
  const e = fitter(C, W); e.pid = 0; e.auto = false; delete e.ticketHold;
  e.busyUntil = end; e.fiber = { v: v.id, until: end, ...(up ? { up: true } : {}) }; return e;
}
// Auf der Baustelle übernimmt jemand anderes mit dem Zertifikat. Bauzeit und Kosten ändern sich dadurch nicht
export function swapFitter(C, W, id, employeeId, GameError) {
  const v = need(id, GameError), old = C.staff.find((e) => fiberJob(W, e) && e.fiber.v === v.id), e = C.staff.find((x) => x.id === employeeId);
  if (!old) throw new GameError(`In ${v.name} arbeitet gerade niemand von dir am Netz.`);
  if (!e) throw new GameError('Mitarbeiter nicht gefunden');
  if (e === old) throw new GameError(`${e.name} arbeitet dort schon.`);
  if (!e.certs?.includes(FIBER.job)) throw new GameError(`${e.name} hat das Zertifikat ${CERTS[FIBER.job].name} nicht.`);
  if (e.sickUntil > W.t) throw new GameError(`${e.name} ist krank.`);
  if (e.trainUntil > W.t) throw new GameError(`${e.name} ist gerade in einer Schulung.`);
  if (e.busyUntil > W.t) throw new GameError(`${e.name} ist gerade nicht im Büro.`);
  e.pid = 0; e.auto = false; delete e.ticketHold;
  e.fiber = old.fiber; e.busyUntil = old.busyUntil;
  delete old.fiber; old.busyUntil = W.t;
  return `${e.name} übernimmt in ${v.name} für ${old.name}`;
}
// Bestes Netz im Dorf: dort hängen die Mitnutzer
const best = (F) => live(F).sort((a, b) => b.lvl - a.lvl || a.end - b.end)[0] || null;
// Einnahmen je Spieltag eines Netzes oder Mitnutzers, vor der Miete
const gross = (N, lvl) => N.n * FIBER.prices[N.price].fee * FIBER.speeds[lvl - 1].fee;
// Was jede Firma in einem Dorf am Tag bekommt: { firma: Betrag }. Mitnutzer geben einen Teil an den Besitzer des besten Netzes ab
function payouts(F) {
  const out = {}, add = (id, x) => { if (id != null && x) out[id] = (out[id] || 0) + x; }, host = best(F);
  for (const N of live(F)) add(N.co, gross(N, N.lvl));
  for (const N of rents(F)) { const x = gross(N, host?.lvl || 1), cut = host ? x * FIBER.rent.cut : 0; add(N.co, x - cut); if (host) add(host.co, cut); }
  return out;
}
export const fiberIncome = (W, C) => Object.values(W.fiber || {}).reduce((a, F) => a + (F.done ? payouts(F)[C.id] || 0 : 0), 0);
export const fiberCount = (W, C) => Object.values(W.fiber || {}).filter((F) => netOf(F, C)?.done || rentOf(F, C)).length;
// Kleiner Vorteil bei Kunden in Dörfern, in denen man ein eigenes Netz hat (verdeckt)
export const fiberBid = (W, C, cu) => (cu.v && netOf(W.fiber?.[cu.v], C)?.done ? FIBER.bid : 0);

// Anfahrt in Spielstunden, nur in die Dörfer: je weiter das Dorf vom Firmensitz liegt, desto länger. Mit Stützpunkt in der Nähe die Hälfte
export function driveHours(C, cu) {
  if (!C || !cu || !atVillage(cu)) return 0;
  return Math.min(3, Math.max(1, Math.round(Math.hypot(cu.x - C.x, cu.y - C.y) / 20) / 2)) / (postFor(C, cu) ? 2 : 1);
}

// Betriebe in allen Dörfern anlegen. Wer schon da ist, bleibt, so bekommt eine alte Welt nur die neuen Dörfer dazu.
// Bis zur Leitung fragt dort niemand an.
export const VILLAGE_SET = 2; // höher zählen, wenn Dörfer dazukommen
export function addVillages(W) {
  W.villages = VILLAGE_SET; W.fiber ||= {};
  const surnames = new Set(W.customers.map((c) => c.name.split(' ').pop()));
  for (const v of VILLAGES) {
    const more = { names: [], surnames }; // im selben Dorf keine Branche doppelt
    for (const [x, y] of v.lots) if (!W.customers.some((c) => c.x === x && c.y === y)) W.customers.push({ ...newBusiness(W, 'doerfer', x, y, more), v: v.id });
  }
}

// 2.0.23: Leitungen aus der Zeit, als es nur eine je Dorf gab. Der Besitzer behält alle Haushalte, seine Schutzzeit beginnt jetzt
export function moveFiber(W) {
  for (const [id, F] of Object.entries(W.fiber || {})) {
    if (F.nets) continue;
    const v = villageOf(id), { co, start, end, paid, done } = F;
    W.fiber[id] = { done: !!done, guard: done && co != null ? W.t + FIBER.guard : 0, nets: co != null && v ? [{ co, start, end, paid, done: !!done, n: done ? homesOf(v) : 0, price: 'mid', lvl: 1 }] : [], rents: [] };
    if (done && W.companies[co]) clog(W.companies[co], W, `Beim Glasfaser gibt es bald Wettbewerb: Dein Netz in ${v.name} ist noch ${FIBER.guard / 24} Tage geschützt, danach dürfen dort auch andere bauen. Tarif und Tempo stellst du unter Internet ein.`, 'ask');
  }
}

const guarded = (W, F) => (F?.guard > W.t ? F.guard : 0);
export function fiberBlock(C, W, v) {
  const F = W.fiber?.[v.id], own = netOf(F, C);
  if (own) return own.done ? `Du hast in ${v.name} schon ein Netz.` : `Nach ${v.name} legst du schon eine Leitung.`;
  if (F && !F.done) return `Nach ${v.name} wird schon eine Leitung gelegt.`;
  if (guarded(W, F)) return `${v.name}: Wer zuerst gebaut hat, ist noch ${days(guarded(W, F) - W.t)} geschützt.`;
  if (nets(F).length >= FIBER.nets) return `In ${v.name} liegen schon ${FIBER.nets} Netze, mehr passt nicht unter die Straße.`;
  if (C.lvl < FIBER.lvl) return `Leitungen verlegen kannst du ab Stufe ${FIBER.lvl}.`;
  if (!fcOn(C, 'isp')) return `Dafür braucht deine Firma das Firmenzertifikat ${FIRM_CERTS.isp.name}.`;
  const max = netMax(C.lvl), more = FIBER.own.find(([l]) => l > C.lvl);
  if (ownNets(W, C) >= max) return `Mehr als ${max} eigene Netze gehen auf deiner Stufe nicht.${more ? ` Ab Stufe ${more[0]} sind es ${more[1]}.` : ''}`;
  if (Object.values(W.fiber || {}).some((x) => nets(x).some((N) => !N.done && N.co === C.id))) return 'Dein Bautrupp ist noch unterwegs. Erst die eine Leitung, dann die nächste.';
  return noFitter(C, W);
}
const days = (h) => { const d = Math.ceil(h / 24); return d === 1 ? 'einen Tag' : `${d} Tage`; };
// Warum kann sich diese Firma hier nicht einmieten? '' = geht
export function rentBlock(C, W, v) {
  const F = W.fiber?.[v.id], R = FIBER.rent;
  if (!F?.done || !best(F)) return 'Hier liegt noch kein Netz zum Mitnutzen.';
  if (netOf(F, C)) return 'Du baust oder hast hier selbst ein Netz.';
  if (rentOf(F, C)) return 'Du nutzt hier schon ein Netz mit.';
  if (guarded(W, F)) return `Mitnutzen geht hier erst nach der Schutzzeit, in ${days(guarded(W, F) - W.t).replace('Tage', 'Tagen').replace('einen Tag', 'einem Tag')}.`;
  if (rents(F).length >= FIBER.rents) return 'Hier sind schon alle Plätze zum Mitnutzen vergeben.';
  if (C.lvl < R.lvl) return `Ein Netz mitnutzen kannst du ab Stufe ${R.lvl}.`;
  if (!hasCert(C, R.cert)) return `Dafür braucht jemand im Team das Zertifikat ${CERTS[R.cert].name}.`;
  if (Object.values(W.fiber).filter((x) => rentOf(x, C)).length >= R.max) return `Mitnutzen geht in höchstens ${R.max} Dörfern. Danach lohnt sich ein eigenes Netz.`;
  return '';
}
const need = (id, GameError) => { const v = villageOf(String(id)); if (!v) throw new GameError('Dieses Dorf gibt es nicht.'); return v; };
const pay = (C, x, what, GameError) => { if (C.cash < x) throw new GameError(`${what} kostet ${eur(x)}.`); book(C, 'ausb', -x); };

export function layFiber(C, W, id, GameError) {
  const v = need(id, GameError), F = W.fiber?.[v.id], why = fiberBlock(C, W, v), cost = fiberCost(v, F, ownNets(W, C)), hours = fiberHours(C, v);
  if (why) throw new GameError(why);
  pay(C, cost, `Die Leitung nach ${v.name}`, GameError);
  const e = sendFitter(C, W, v, W.t + hours);
  ((W.fiber ||= {})[v.id] ||= { done: false, guard: 0, nets: [], rents: [] }).nets.push({ co: C.id, start: W.t, end: W.t + hours, paid: cost, done: false, n: 0, price: 'mid', lvl: 1 });
  clog(C, W, `Der Bautrupp rollt: ${e.name} verlegt Glasfaser nach ${v.name} (${eur(cost)}, etwa ${hours} Spielstunden). Auf der Karte siehst du die Leitung wachsen.`, 'ok');
  for (const N of live(F)) if (W.companies[N.co]) clog(W.companies[N.co], W, `${C.name} legt eine eigene Leitung nach ${v.name}. Bald können sich die Haushalte dort aussuchen, wessen Netz sie nehmen.`, 'ask');
  pop(W, v.gate[0], v.gate[1], 'build', 'Glasfaser', C);
  return `Leitung nach ${v.name} wird gelegt`;
}
export function rentFiber(C, W, id, GameError) {
  const v = need(id, GameError), F = W.fiber?.[v.id], why = rentBlock(C, W, v);
  if (why) throw new GameError(why);
  pay(C, FIBER.rent.cost, 'Der Anschluss zum Mitnutzen', GameError);
  (F.rents ||= []).push({ co: C.id, n: 0, price: 'mid' });
  const host = W.companies[best(F).co];
  clog(C, W, `Du nutzt in ${v.name} jetzt das Netz von ${host?.name || 'der Gemeinde'} mit. Die ersten Haushalte kommen in den nächsten Tagen.`, 'ok');
  if (host) clog(host, W, `${C.name} nutzt dein Netz in ${v.name} mit und zahlt dir dafür jeden Tag Miete.`, 'ok');
  return `Du bist in ${v.name} dabei`;
}
// Mitnutzen beenden: Der Platz ist sofort frei, die Haushalte verteilen sich nach und nach auf die übrigen Anbieter. Kein Geld zurück
export function endRentFiber(C, W, id, GameError) {
  const v = need(id, GameError), F = W.fiber?.[v.id], N = rentOf(F, C);
  if (!N) throw new GameError(`Du nutzt in ${v.name} kein Netz mit.`);
  F.rents = rents(F).filter((x) => x !== N);
  const host = W.companies[best(F)?.co];
  clog(C, W, `Du nutzt das Netz in ${v.name} nicht mehr mit. Deine Haushalte dort suchen sich einen anderen Anbieter.`);
  if (host) clog(host, W, `${C.name} nutzt dein Netz in ${v.name} nicht mehr mit. Die Miete fällt weg, dafür ist wieder ein Platz frei.`);
  return `Mitnutzen in ${v.name} beendet`;
}
// Tarif ändern: gilt für das eigene Netz oder den Platz als Mitnutzer
export function priceFiber(C, W, id, price, GameError) {
  const v = need(id, GameError), F = W.fiber?.[v.id], N = netOf(F, C) || rentOf(F, C);
  if (!N || N.done === false) throw new GameError(`Du bietest in ${v.name} noch kein Internet an.`);
  if (!Object.hasOwn(FIBER.prices, String(price))) throw new GameError('Diesen Tarif gibt es nicht.');
  if (N.price === price) return 'Der Tarif bleibt, wie er ist';
  if (N.held > W.t) throw new GameError('Die Haushalte haben sich gerade erst an den neuen Tarif gewöhnt. Ändern kannst du ihn alle zwei Tage.');
  N.price = price; N.held = W.t + FIBER.hold;
  return `Neuer Tarif in ${v.name}: ${FIBER.prices[price].name}`;
}
export function speedFiber(C, W, id, GameError) {
  const v = need(id, GameError), N = netOf(W.fiber?.[v.id], C), S = FIBER.speeds[N?.lvl];
  if (!N?.done) throw new GameError(`Du hast in ${v.name} kein eigenes Netz.`);
  if (N.up) throw new GameError('Hier wird schon ausgebaut.');
  if (!S) throw new GameError('Schneller geht es nicht.');
  const why = noFitter(C, W); if (why) throw new GameError(why);
  pay(C, S.cost, 'Der Ausbau', GameError);
  sendFitter(C, W, v, W.t + S.hours, true);
  N.up = { start: W.t, end: W.t + S.hours };
  return `Ausbau in ${v.name} läuft`;
}

// Wohin die Haushalte wollen: Zugkraft aus Tarif und Tempo. Sie ziehen nicht alle auf einmal um, sondern nach und nach.
// 3 gleich gute Netze teilen sich das Dorf also gerecht auf, ein teurer Tarif lässt manche ganz verzichten.
function moveHomes(v, F, h) {
  const host = best(F), homes = homesOf(v), all = [...live(F).map((N) => [N, FIBER.speeds[N.lvl - 1].pull]), ...rents(F).map((N) => [N, FIBER.speeds[(host?.lvl || 1) - 1].pull * FIBER.rent.pull])].map(([N, x]) => [N, x * FIBER.prices[N.price].pull]);
  const sum = all.reduce((a, [, x]) => a + x, 0) || 1, k = 1 - Math.exp((-h * 2) / FIBER.move);
  for (const [N, x] of all) N.n += (homes * (x / sum) * FIBER.prices[N.price].max - N.n) * k;
}

export function stepFiber(W, h) {
  for (const [id, F] of Object.entries(W.fiber || {})) {
    const v = villageOf(id);
    if (!v) { delete W.fiber[id]; continue; }
    F.nets = nets(F).filter((N) => W.companies[N.co]); F.rents = rents(F).filter((N) => W.companies[N.co]);
    if (!F.done && !F.nets.length) { delete W.fiber[id]; continue; }
    if (F.done) { moveHomes(v, F, h); for (const [co, x] of Object.entries(payouts(F))) { const C = W.companies[co], y = (x / 24) * h; if (C) { book(C, 'netz', y); C.earned += y; } } }
    for (const N of F.nets) {
      const C = W.companies[N.co];
      if (N.up && W.t >= N.up.end) { delete N.up; N.lvl = Math.min(FIBER.speeds.length, N.lvl + 1); clog(C, W, `Dein Netz in ${v.name} ist ausgebaut: ${FIBER.speeds[N.lvl - 1].name}. Das spricht sich im Dorf herum.`, 'ok'); }
      if (!N.done && W.t >= N.end) finish(W, F, N, C, v);
    }
  }
}
function finish(W, F, N, C, v) {
  const first = !F.done, old = rentOf(F, C);
  N.done = true;
  if (old) { N.n = old.n; N.price = old.price; F.rents = rents(F).filter((x) => x !== old); } // vom Mitnutzer zum eigenen Netz: die Haushalte kommen mit
  if (first) { F.done = true; F.guard = W.t + FIBER.guard; N.n = homesOf(v); }
  clog(C, W, first ? `${v.name} ist am Netz! Ab jetzt fragen dort Höfe, Praxen und Betriebe an, und du bekommst Netzentgelt für jeden Haushalt. ${FIBER.guard / 24} Tage lang darf dort niemand sonst bauen.` : `Dein Netz in ${v.name} ist fertig. Jetzt wechseln nach und nach Haushalte zu dir, wie viele, hängt von Tarif und Tempo ab.`, 'ok');
  chron(C, W, '🌐', first ? `Glasfaser nach ${v.name} gelegt` : `Eigenes Netz in ${v.name}`);
  news(W, first ? 'fiber' : 'fiber2', { f: C.name, v: v.name });
  if (first) worldLog(W, `🌐 ${v.name} hat Glasfaser, gelegt von ${C.name}. Ab Stufe ${DISTRICTS.doerfer.lvl} bekommt ihr dort Aufträge.`);
  else worldLog(W, `🌐 In ${v.name} gibt es jetzt auch ein Netz von ${C.name}. Die Haushalte vergleichen schon die Preise.`);
  pop(W, Math.round(v.x), Math.round(v.y), 'party', 'Am Netz!', C);
}
// Verlässt eine Firma die Stadt, bleibt das Dorf am Netz. Angefangene Leitungen verschwinden
export function dropFiber(W, id) {
  for (const [k, F] of Object.entries(W.fiber || {})) {
    F.nets = nets(F).filter((N) => N.co !== id); F.rents = rents(F).filter((N) => N.co !== id);
    if (!F.nets.length) { F.guard = 0; if (!F.done) delete W.fiber[k]; }
  }
}
// Sicht eines Spielers: Netze mit gerundeten Haushalten, Tarif und Tempo sind öffentlich, die Zugkraft nicht
export const fiberView = (W, C) => VILLAGES.map((v) => {
  const F = W.fiber?.[v.id], own = netOf(F, C), rent = rentOf(F, C), mine = own?.done ? own : rent, S = own?.done && !own.up ? FIBER.speeds[own.lvl] : null;
  return { id: v.id, name: v.name, x: v.x, y: v.y, state: F?.done ? 'done' : F ? 'build' : 'open', homes: homesOf(v), guard: guarded(W, F) || null,
    nets: [...nets(F).map((N) => ({ co: N.co, done: N.done, n: Math.round(N.n), price: N.price, lvl: N.lvl, ...(N.done ? {} : { start: N.start, end: N.end }) })), ...rents(F).map((N) => ({ co: N.co, done: true, rent: true, n: Math.round(N.n), price: N.price }))],
    mine: mine ? { rent: !own?.done, plus: FIBER.speeds[(own?.done ? own.lvl : best(F)?.lvl || 1) - 1].fee, income: Math.round(payouts(F)[C.id] || 0), hold: mine.held > W.t ? mine.held : null, up: own?.up || null, next: S ? { name: S.name, cost: S.cost, hours: S.hours, block: noFitter(C, W) } : null } : null,
    ...(C && !own ? { cost: fiberCost(v, F, ownNets(W, C)), hours: fiberHours(C, v), block: fiberBlock(C, W, v), rentBlock: F?.done && !rent ? rentBlock(C, W, v) : null } : {}),
    drive: C ? driveHours(C, { d: 'doerfer', v: v.id, x: v.x, y: v.y }) : null, n: W.customers.filter((c) => c.v === v.id).length };
});
// Für die Übersicht im Bereich Internet: eigene Netze, Obergrenze und wer mit Glasfaser-Zertifikat gerade Zeit hat
export const fiberTeam = (W, C) => ({ own: ownNets(W, C), max: netMax(C.lvl), next: FIBER.own.find(([l]) => l > C.lvl)?.[0] || null, staff: skilled(C).length, free: skilled(C).filter((e) => avail(e, W) && !e.plan && !holdsTicket(e, W)).length });
