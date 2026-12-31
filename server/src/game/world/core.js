import { compute, rackCapital, mirrorCost } from './compute.js';
// Grundlagen: Welt anlegen, Firmen, Hilfsfunktionen, Sperren und Preise.
// Teil der Spiellogik, zusammengeführt in world.js.
import { SPEEDS,
  AREA_OF, ROLES, SERVICES, MANAGED, CERTS, REF_FROM, REF_NEED, CORPS, BUILDINGS, BRANCH, POST, DISTRICTS, FIRST_NAMES, SURNAMES, TRAITS, POACH_MOT,
  CAREFUL, REVIEW, PACE_TRAIN, GREEN, MSP, CHATTY_MOT, chatty, ROOMS, FIRM_COLORS, BOTS, WORLD_EVENTS, SEASONS, KRITIS, SOFT, PRODUCTS, BIG, FEAT_FULL, FEAT_REST, PLANS, LINK, FEATURES, RZ, EXTRAS, EXTRA, CITYHALL, LANDMARK, FIRM_CERTS, NICHES, VENUES, ONSITE, SALES_OFFICE, OPEN, tier
} from '../data.js';
import { NEWS, CV_NOTES, CV_TRAIT_MORE, CV_ROLE, CV_NEUTRAL, CV_IMPRESSION, CV_HOBBY } from '../texts.js';
import { generateCity, MAP_W, MAP_H } from '../city.js';
import { PORT_DISTRICTS } from '../../../public/js/port-karte.js';
import { villageOf } from '../../../public/js/dorf-karte.js';
import { book } from '../finance.js';
import { msBy, newTender } from './market.js';
import { setLogoImage } from '../awards.js';
import { addVillages, dropFiber } from './fiber.js';

export class GameError extends Error {}

export const rnd = Math.random;
export const ri = (a, b) => Math.floor(a + rnd() * (b - a + 1));
export const pick = (a) => a[Math.floor(rnd() * a.length)];
// Neutrale Varianten für die Warnung bei unzufriedenen Wartungskunden
export const UNHAPPY = ['wirkt unzufrieden. Pass auf, sonst schnappt ihn dir die Konkurrenz weg.', 'beschwert sich über die Betreuung. Die Konkurrenz hört bestimmt schon mit.',
  'ist nicht mehr so begeistert von dir. Mehr Servicedesk würde helfen.', 'hat am Telefon ziemlich kühl geklungen. Da braut sich was zusammen.',
  'lässt durchblicken, dass es auch andere IT-Firmen gibt.', 'fühlt sich vernachlässigt. Kümmer dich, bevor jemand anderes es tut.'];
// Platzhalter in Texten füllen: {c} Kunde, {n} Mitarbeiter, {f} Firma, {r} andere Firma, {s} Leistung
export const fill = (t, v = {}) => t.replace(/\{([a-z])\}/g, (m, k) => v[k] ?? m);
// Nur manchmal ein Spruch hinterher, damit nicht jede Meldung lustig ist
export const spice = (list, chance = 0.4, v) => (list?.length && rnd() < chance ? ` ${fill(pick(list), v)}` : '');
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Nachschlagen mit einem Schlüssel vom Client: nur eigene Einträge, sonst liefern "constructor" oder "toString" Funktionen aus Object.prototype
export const own = (o, k) => (typeof k === 'string' && Object.hasOwn(o, k) ? o[k] : undefined);
// Namen vom Client: keine Steuer- und Formatzeichen (z. B. Rechts-nach-links-Umschaltung), Leerraum zusammenfassen
export const cleanName = (s, max) => String(s ?? '').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max);
const nf = new Intl.NumberFormat('de-DE');
export const eur = (v) => `${nf.format(Math.round(v))} €`;

const START_CASH = 8000;
export const CORP_FEE = 0.022; // Konzerne zahlen für Wartung sehr viel, wollen dafür aber regelmäßig Techniker vor Ort (siehe onsite.js)
export const CORP_FEE_OLD = 0.012; // bis 1.5.10, für bestehende Verträge
export const CORP_SAT = 70, CORP_QUIT = 20; // Konzerne schauen sich unter dieser Stimmung um und kündigen früher als andere
export const CORP_RATE = 0.012; // Anfragen pro Stunde je Konzern
export const DIRECT_SAT = 55; // ab dieser Zufriedenheit fragen Stammkunden zuerst nur ihren Dienstleister
export const CARE_GRACE = 168, CARE_DROP = 3, CARE_MIN = 42, CARE_COOL = 72; // Kundenpflege: nach 7 Tagen ohne Kontakt sinkt die erreichbare Stimmung
export const PROTECT_HOURS = 48; // Schutz für neue Firmen vor Abwerben
export const MAX_CATCHUP_HOURS = 72;
// Wahrscheinlichkeit pro Spielstunde, dass ein freier Kunde etwas ausschreibt
export const STADIUM_RATE = 0.025; // Anfragen pro Stunde beim Stadion (und beim Flughafen)
// Besondere Kunden (Konzerne, Stadion): ziehen nicht um, gehen nicht pleite, keine Großaufträge
export const special = (cu) => cu.corp != null || cu.kind === 'stadium' || cu.kind === 'airport' || cu.kind === 'cityhall' || cu.kind === 'zoo' || cu.kind === 'park';
export const TENDER_RATE = { dorf: 0.09, stadt: 0.07, gewerbe: 0.05, industrie: 0.04, weiler: 0.08, vorstadt: 0.07, technologiepark: 0.05, seeufer: 0.05, innenstadt: 0.04, altstadt: 0.07, ausflug: 0.05, grachten: 0.05, moewenkai: 0.06, speicher: 0.04, container: 0.04, doerfer: 0.06 };
// Kunden in Salzhafen: zählen bei der Verteilung der Nachfrage in Funkelfurt nicht mit und fragen erst an, wenn eine Firma so weit ist
export const atPort = (cu) => PORT_DISTRICTS.includes(cu.d);
// Dörfer im Umland: dort fragt erst jemand an, wenn die Glasfaserleitung liegt (fiber.js)
export const atVillage = (cu) => cu.d === 'doerfer';
export const offGrid = (W, cu) => atVillage(cu) && !W.fiber?.[cu.v]?.done;
export const areaClosed = (W, cu) => offGrid(W, cu) || ((atPort(cu) || atVillage(cu)) && !Object.values(W.companies).some((C) => C.lvl >= DISTRICTS[cu.d].lvl));
// Nachfrage in der Stadt (Faktor auf die Anfragen): wächst mit den aktiven Firmen, damit für alle genug Aufträge da sind.
// Aktiv ist, wer in den letzten days echten Tagen gespielt hat; Computer-Firmen zählen immer mit. Inaktive Firmen
// treiben die Nachfrage nicht weiter hoch, sie sinkt durch sie aber auch nie unter floor (zählt alle Firmen).
// scale hebt die Gesamtmenge an: Direktanfragen zufriedener Stammkunden sollen die offene Börse nicht leer laufen lassen.
export const DEMAND = { scale: 1.2, days: 3, base: 0.4, firm: 0.15, max: 6, floor: { base: 0.6, firm: 0.1, max: 3 } };
// Wann zuletzt jemand für die Firma gespielt hat
export const lastVisit = (F) => Math.max(F.seen?.t ?? 0, F.lastAct ?? 0);
export const firmActive = (W, F) => !!F.bot || W.t - lastVisit(F) <= (DEMAND.days * 86400) / SPEEDS[W.speed].secPerHour;
export function cityDemand(W) {
  const all = Object.values(W.companies), active = all.filter((F) => firmActive(W, F)).length, f = DEMAND.floor;
  return Math.max(clamp(f.base + all.length * f.firm, 1, f.max), Math.min(DEMAND.base + active * DEMAND.firm, DEMAND.max));
}
// Balancing: Arbeitsaufwand je Projekt (vielfaches von SERVICES.work), Abzug bei Verspätung
export const WORK_FACTOR = 3.4;
export const LATE_CUT = 0.15;
// Gehälter: Grundgehalt + je Stufe. Arbeit soll der größte Kostenblock sein, sonst lohnt sich jeder Dumpingpreis.
export const XP_PER_LEVEL = 16; // Arbeitsstunden je Stufe × Stufe: Erfahrung kommt, aber nicht über Nacht
export const SAL_BASE = 210, SAL_STEP = 72, SAL_UP = 50;
// Normales Gehalt für eine Stufe. Azubis bekommen es erst nach der Ausbildung oder wenn sie die Firma verlassen.
export const normalSal = (skill) => Math.round((SAL_BASE + skill * SAL_STEP) / 10) * 10;
export const fairSal = (e) => (e.azubi ? Math.max(e.sal, normalSal(e.skill)) : e.sal);
export const WORLD_VERSION = 2;

// ---------- Welt anlegen ----------

export function createWorld({ generation = 1, speed = 'normal', bots = 3 } = {}) {
  const seed = Math.floor(Math.random() * 2 ** 31);
  const city = generateCity(seed);
  const W = {
    v: WORLD_VERSION, generation, seed, t: 8, speed, lastReal: Date.now(), nid: 1, bal2: true, names2: true, newPlan: true, lvl100: true,
    map: { w: MAP_W, h: MAP_H, roads: city.roads, trees: city.trees, water: city.water },
    customers: city.customers, plots: city.plots,
    companies: {}, tenders: [], apps: [], contracts: {}, lastWinner: {}, busyUntil: {}, poachCooldown: {},
    log: [], event: null, nextEvent: 8 + ri(36, 72), nextApps: 12,
  };
  for (let i = 0; i < 4; i++) W.apps.push(applicant(W));
  for (let i = 0; i < 6; i++) {
    const c = pick(W.customers.filter((x) => tier(DISTRICTS[x.d].lvl) === 1 && !W.tenders.some((t) => t.c === x.id)));
    if (c) newTender(W, c);
  }
  addVillages(W);
  setBots(W, bots);
  worldLog(W, `Willkommen in einer neuen Stadt (Welt ${generation}).`);
  return W;
}

export const nextId = (W) => W.nid++;

export function freePlotList(W) {
  const used = new Set();
  for (const c of Object.values(W.companies)) {
    used.add(`${c.x},${c.y}`);
    for (const b of ownBranches(c)) used.add(`${b.x},${b.y}`);
    if (c.soft?.x != null) used.add(`${c.soft.x},${c.soft.y}`);
    if (c.rz) used.add(`${c.rz.x},${c.rz.y}`);
  }
  for (const L of W.landmarks || []) used.add(`${L.x},${L.y}`);
  return W.plots.filter((p) => !used.has(`${p.x},${p.y}`));
}

// Softwaresparte: Stufe der fertigen Bude (0 = keine, 1 = Softwarebude, 2 = Entwicklerhaus)
export const softLvl = (C) => C?.soft?.lvl || 0;
// Testfirmen (Konten mit Rolle Tester) spielen außer Konkurrenz: keine Rangliste, nichts von echten Spielern wegnehmen
export const realPlayer = (F) => !!F && !F.bot && !F.test;
export const TEST_BLOCK = 'Testfirmen dürfen echten Spielern nichts wegnehmen.';
// Entwickler gibt es immer auf dem Arbeitsmarkt (zum Einstellen braucht man eine Softwarebude),
// immer mindestens einer auf der Liste (sim.js), mehr erst, wenn jemand in der Stadt eine Bude hat oder baut
export const devMarket = (W) => Object.values(W.companies).some((C) => softLvl(C) || C.soft?.build);
export function applicant(W, forceRole) {
  let role = forceRole || pick(Object.keys(ROLES));
  const devs = (W.apps || []).filter((a) => a.role === 'dev').length;
  if (!forceRole && role === 'dev' && devs && !devMarket(W) && rnd() < 0.7) role = pick(Object.keys(ROLES).filter((r) => r !== 'dev'));
  let skill = ri(1, 3) + (rnd() < 0.35 ? ri(1, 3) : 0);
  if (rnd() < 0.06) skill = ri(6, 8); // seltene Fachkraft
  skill = Math.min(8, skill);
  // Verdeckte Eigenschaft würfeln
  let trait = null, roll = rnd();
  for (const [k, t] of Object.entries(TRAITS)) { if (t.roles && !t.roles.includes(role)) continue; if (roll < t.chance) { trait = k; break; } roll -= t.chance; }
  // Der Lebenslauf schätzt die Stufe nur ungefähr; Blender übertreiben gern
  let claimed = skill + ri(-1, 1) + (rnd() < 0.2 ? ri(-1, 1) : 0);
  if (trait === 'katastrophe') claimed = skill + ri(1, 3);
  claimed = clamp(claimed, 1, 9);
  return { id: nextId(W), name: `${pick(FIRST_NAMES)} ${pick(SURNAMES)}`, role, skill, claimed, trait, traitKnown: false, worked: 0,
    sal: Math.round((SAL_BASE + claimed * SAL_STEP + ri(-2, 2) * 20) * (currentEvent(W)?.appSal || 1) / 10) * 10, mot: 85, xp: 0, pid: 0, until: W.t + ri(36, 60), note: cvNote(W, trait, role) };
}

// Kleiner Satz aus Zeugnis oder Vorstellungsgespräch. Passt oft, aber nicht immer zur Wahrheit.
export function cvNote(W, trait, role) {
  const one = () => {
    let main;
    const r = rnd();
    if (trait && r < 0.5) main = pick(rnd() < 0.4 ? CV_NOTES[trait] : CV_TRAIT_MORE[trait]); // passt oft, aber nicht immer
    else if (r < 0.75) main = pick(CV_ROLE[role] || CV_NEUTRAL);
    else main = pick(rnd() < 0.35 ? CV_NOTES.none : CV_NEUTRAL);
    const extra = rnd() < 0.45 ? ` ${pick(rnd() < 0.55 ? CV_IMPRESSION : CV_HOBBY)}` : '';
    return main + extra;
  };
  // Keine doppelten Sätze in der aktuellen Bewerberliste
  const used = new Set((W?.apps || []).flatMap((a) => (a.note ? [a.note.split('. ')[0]] : [])));
  let n = one();
  for (let i = 0; i < 10 && used.has(n.split('. ')[0]); i++) n = one();
  return n;
}

// Was eine Firma über einen Mitarbeiter weiß: Erst nach einigen Arbeitsstunden zeigt sich die wahre Stufe
export function knownSkill(e) {
  if (e.founder || e.worked == null || e.worked >= 24) return { exact: true, min: e.skill, max: e.skill, text: `Stufe ${e.skill}` };
  if (e.worked >= 8) {
    const min = Math.max(1, e.skill - 1), max = Math.min(10, e.skill + 1);
    return { exact: false, min, max, text: `Stufe ${min} bis ${max} (zeigt sich noch)` };
  }
  const c = e.claimed ?? e.skill, min = Math.max(1, c - 1), max = Math.min(10, c + 1);
  return { exact: false, min, max, text: `laut Lebenslauf Stufe ${min} bis ${max}` };
}
export const shownLevel = (e) => { const k = knownSkill(e); return Math.round((k.min + k.max) / 2); };

export function addCompany(W, { userId = null, bot = false, name, color }) {
  const freePlots = freePlotList(W).filter((p) => !atPort(p)); // der Hafen kommt erst später im Spiel dazu
  if (!freePlots.length) throw new GameError('Die Stadt ist voll: Es gibt kein freies Grundstück mehr.');
  // Neue Firmen starten im Dorf, solange dort Platz ist
  const plot = freePlots.find((p) => p.d === 'dorf') || freePlots[0];
  const usedColors = new Set(Object.values(W.companies).map((c) => c.color));
  if (!color || usedColors.has(color)) color = FIRM_COLORS.find((c) => !usedColors.has(c)) || pick(FIRM_COLORS);
  const id = nextId(W);
  const others = Object.values(W.companies).filter((c) => !c.bot);
  // Aufholbonus für Späteinsteiger: Startkapital wächst mit dem Median der anderen
  const median = others.length ? others.map((o) => value(o, W)).sort((a, b) => a - b)[Math.floor(others.length / 2)] : 0;
  const cash = Math.round(START_CASH + Math.min(30000, Math.max(0, median - 10000) * 0.2));
  const C = {
    id, userId, bot, name: name || 'Neue Firma', color, x: plot.x, y: plot.y, d: plot.d,
    cash, rep: 10, lvl: 1, done: 0, earned: 0, created: W.t, rooms: {}, stage: 1, build: null, branches: [],
    staff: [{ id: nextId(W), name: bot ? `${pick(FIRST_NAMES)} ${pick(SURNAMES)}` : 'Du (Gründer)', role: 'tech', skill: 3, sal: 0, mot: 95, xp: 0, pid: 0, founder: true }],
    projects: [], log: [], seen: { t: W.t, cash, rep: 10 }, negSince: null,
    pol: bot
      ? { autoAssign: true, autoBid: true, pct: ri(17, 19) * 5, onlyFree: true, areas: [], autoHire: true, hireRoles: [], maxPayroll: 99999 }
      : { autoAssign: true, autoBid: false, pct: 90, onlyFree: true, areas: [], autoHire: false, hireRoles: [], maxPayroll: 1500 },
  };
  if (!bot) C.opening = { left: ri(2, 3), next: W.t }; // garantierte Eröffnungs-Anfragen: die erste sofort beim nächsten Takt, weitere in den ersten Tagen
  W.companies[id] = C;
  chron(C, W, '🚀', `Gegründet in einer Garage im Stadtteil ${DISTRICTS[C.d].name}`);
  if (!bot) {
    clog(C, W, `Willkommen bei ${C.name}! Deine Garage steht in der ${DISTRICTS[C.d].name}. Biete auf deine ersten Aufträge. Jeder fertige Auftrag bringt einen Wartungsvertrag mit laufenden Einnahmen.`, 'ok');
    if (cash > START_CASH) clog(C, W, `Aufholbonus für Späteinsteiger: ${eur(cash - START_CASH)} extra Startkapital.`, 'ok');
  }
  news(W, 'settle', { f: C.name, d: DISTRICTS[C.d].name });
  adm(W, 'neu', `${C.name} gegründet in ${DISTRICTS[C.d].name}${bot ? ' (Computer-Firma)' : `, Startkapital ${eur(cash)}${C.opening ? `, ${C.opening.left} Eröffnungs-Anfragen geplant` : ''}`}`, C.id);
  return C;
}

export function removeCompany(W, id) {
  const C = W.companies[id];
  if (!C) return;
  for (const [c, ct] of Object.entries(W.contracts)) if (ct.co === id) delete W.contracts[c];
  for (const [c, co] of Object.entries(W.lastWinner)) if (co === id) delete W.lastWinner[c];
  for (const T of W.tenders) delete T.bids[id];
  for (const P of C.projects) W.busyUntil[P.c] = W.t;
  for (const F of Object.values(W.companies)) if (F.riv) delete F.riv[id];
  delete W.companies[id];
  dropFiber(W, id);
  worldLog(W, `${C.name} hat die Stadt verlassen.`);
  adm(W, 'neu', `${C.name} hat die Stadt verlassen (Firma entfernt)`);
}

export function setBots(W, n) {
  const bots = Object.values(W.companies).filter((c) => c.bot);
  for (let i = bots.length; i < n && i < BOTS.length; i++) {
    const def = BOTS.find((b) => !Object.values(W.companies).some((c) => c.name === b.name));
    if (def) addCompany(W, { bot: true, name: def.name, color: def.color });
  }
  for (const b of bots.slice(n)) removeCompany(W, b.id);
}

// ---------- Hilfsfunktionen ----------

// Firmenchronik: Meilensteine einer Firma, für alle im Firmenprofil sichtbar
const CHRON_MAX = 40;
export function chron(C, W, icon, text) {
  if (C.bot) return;
  (C.chron ||= []).push({ t: Math.round(W.t * 10) / 10, icon, text });
  if (C.chron.length > CHRON_MAX) C.chron.splice(1, C.chron.length - CHRON_MAX); // die Gründung bleibt immer stehen
}
export function clog(C, W, text, kind = '') {
  C.log.unshift({ t: W.t, text, kind });
  if (C.log.length > 150) C.log.length = 150;
}
// Hintergrund-Protokoll nur für die Verwaltung (/admin): was die Spiellogik entschieden hat und warum.
// k: neu, start, direkt, auftrag, wartung, leer (ohne Angebot verfallen), stufe, geld, soft, hack. f: beteiligte Firmen-IDs (für den Filter)
export const ADMIN_LOG_MAX = 600;
export function adm(W, k, text, ...f) {
  (W.adminLog ||= []).unshift({ t: Math.round(W.t * 100) / 100, k, text, f: f.filter((x) => x != null) });
  if (W.adminLog.length > ADMIN_LOG_MAX) W.adminLog.length = ADMIN_LOG_MAX;
}
// k = Art der Meldung (z. B. 'level', 'event'), damit die Stadtzeitung sie einordnen kann. Ohne k zählt sie als Kleinkram.
export function worldLog(W, text, k) {
  W.log.unshift({ id: nextId(W), t: W.t, text, ...(k ? { k } : {}) });
  if (W.log.length > 160) W.log.length = 160; // genug für einen ganzen Spieltag, die Stadtzeitung braucht den Vortag
}
// Öffentliche Meldung aus vielen Varianten; die zuletzt benutzten kommen eine Weile nicht wieder
export function variant(W, key, list) {
  W.recentNews = W.recentNews || {};
  const used = W.recentNews[key] || [], free = list.map((_, i) => i).filter((i) => !used.includes(i));
  const i = pick(free.length ? free : list.map((_, j) => j));
  used.push(i); while (used.length > Math.max(1, Math.floor(list.length * 0.6))) used.shift();
  W.recentNews[key] = used;
  return list[i];
}
export const news = (W, key, v) => worldLog(W, fill(variant(W, key, NEWS[key]), v), key);
export const avail = (e, W) => !e.pid && !(e.sickUntil > W.t) && !(e.trainUntil > W.t) && !(e.busyUntil > W.t);
// Wer eine Schulung oder ein Zertifikat vorgemerkt hat, wird von der Automatik nicht mehr eingeplant
export const autoFree = (e, W) => avail(e, W) && !e.plan;
// Von Hand aus einem Projekt genommen, um Tickets zu machen: Die Automatik lässt die Person in Ruhe,
// solange noch Tickets offen sind, höchstens 24 Spielstunden, oder bis man sie selbst wieder einteilt
export const TICKET_HOLD = 24;
// Automatik bietet nur in diesen Bereichen (leer = alle). Alte Auswahl einzelner Leistungen wird einmal auf Bereiche umgestellt.
export function polAreas(C) {
  if (!C.pol.areas) { C.pol.areas = [...new Set((C.pol.services || []).map((x) => AREA_OF[x]).filter(Boolean))]; delete C.pol.services; }
  return C.pol.areas;
}
// Zwei getrennte Schalter: autoAssign verteilt auf Kundenprojekte, autoSoft setzt freie Entwickler an die eigene Software.
// Wer autoSoft noch nie gestellt hat, behält das Verhalten von früher (ein Schalter für beides)
export const softAuto = (C) => C.pol.autoSoft ?? !!C.pol.autoAssign;
// Von Hand vom eigenen Produkt abgezogen: So lange holt die Automatik die Person nicht dorthin zurück
export const SOFT_HOLD = 24;
export const onTicketHold = (e, C, W) => e.ticketHold > W.t && (W.tickets || []).some((t) => t.co === C.id && !t.done);
export const holdsTicket = (e, W) => (W.tickets || []).some((t) => t.who === e.id && !t.done);
// Trainings gegen schlechte Eigenschaften: Sorgfaltstraining (Katastrophe, zweimal) und Code-Review-Training (Frickler, einmal).
// Gibt Name, Kosten, Dauer und Thema zurück oder err, wenn es für diese Person nicht (mehr) passt.
export function traitTraining(e, kind) {
  if (kind === 'careful') {
    const name = 'Sorgfaltstraining', n = e.care || 0;
    if (e.trait !== 'katastrophe' || !e.traitKnown) return { err: `${e.name} braucht kein ${name}.` };
    if (n >= CAREFUL.cost.length) return { err: `${e.name} hatte schon zwei Sorgfaltstrainings. Mehr bringt nichts.` };
    return { kind, name, cost: CAREFUL.cost[n], hours: CAREFUL.hours[n], topic: 'Thema: erst denken, dann klicken.' };
  }
  if (kind === 'tempo') {
    const name = 'Zeitmanagement-Training';
    if (e.trait !== 'gemuetlich' || !e.traitKnown) return { err: `${e.name} braucht kein ${name}.` };
    if (e.paced) return { err: `${e.name} hatte das ${name} schon.` };
    return { kind, name, cost: PACE_TRAIN.cost, hours: PACE_TRAIN.hours, topic: 'Thema: Prioritäten setzen und dranbleiben.' };
  }
  const name = 'Code-Review-Training';
  if (e.trait !== 'frickler' || !e.traitKnown) return { err: `${e.name} braucht kein ${name}.` };
  if (e.review) return { err: `${e.name} hatte das ${name} schon.` };
  return { kind, name, cost: REVIEW.cost, hours: REVIEW.hours, topic: 'Thema: Der Code ist erst fertig, wenn ihn jemand anderes verstanden hat.' };
}
export function startTraitTraining(W, e, T) {
  e.trainUntil = W.t + T.hours; delete e.trainCert;
  if (T.kind === 'careful') e.trainCare = true; else if (T.kind === 'tempo') e.trainTempo = true; else e.trainReview = true;
}

// Vorgemerkte Schulung oder Zertifizierung starten, sobald die Person Luft hat (bezahlt wurde beim Vormerken)
export function startPlan(C, W, e) {
  const p = e.plan, k = p.cert ? CERTS[p.cert] : null;
  delete e.plan;
  if (p.kind) {
    const T = traitTraining(e, p.kind);
    if (T.err) { book(C, 'schul', p.cost); clog(C, W, `Das vorgemerkte Training für ${e.name} passt nicht mehr und fällt aus. Du bekommst ${eur(p.cost)} zurück.`); return; }
    startTraitTraining(W, e, T);
    clog(C, W, `${e.name} hat jetzt Luft und geht wie vorgemerkt ins ${T.name} (${T.hours} Stunden).`, 'ok');
    return;
  }
  if (p.cert ? (!k || e.certs?.includes(p.cert) || (k.need && !e.certs?.includes(k.need))) : e.skill >= 10) {
    book(C, 'schul', p.cost);
    clog(C, W, `Die vorgemerkte ${k ? 'Zertifizierung' : 'Schulung'} für ${e.name} passt nicht mehr und fällt aus. Du bekommst ${eur(p.cost)} zurück.`);
    return;
  }
  e.trainUntil = W.t + (k ? k.hours : 8);
  if (k) e.trainCert = p.cert; else delete e.trainCert;
  clog(C, W, k ? `${e.name} hat jetzt Luft und lernt wie vorgemerkt für ${k.name} (${k.hours} Stunden).` : `${e.name} hat jetzt Luft und geht wie vorgemerkt in die Schulung (8 Stunden).`, 'ok');
}

// Ereignisse für die Karte (kurze Animationen). co = nur für diese Firma sichtbar, sonst für alle.
export function fx(W, ev, co = null) {
  W.events = W.events || [];
  W.fxId = (W.fxId || 0) + 1;
  W.events.push({ id: W.fxId, real: Date.now(), co, ...ev });
  if (W.events.length > 80) W.events.splice(0, W.events.length - 80);
}
// Fertiger Stützpunkt, der dieses Dorf mitversorgt: der nächste im Umkreis, sonst null. Gemessen von Dorf zu Dorf, so gilt für alle Kunden dort dasselbe
export function postFor(C, cu) {
  const v = C.posts?.length && atVillage(cu) ? villageOf(cu.v) : null; if (!v) return null;
  let best = null, far = POST.reach;
  for (const p of C.posts) { const q = p.until ? null : villageOf(p.v), l = q ? Math.hypot(q.x - v.x, q.y - v.y) : Infinity; if (l <= far) { best = p; far = l; } }
  return best;
}
export const postRent = (C) => (C.posts?.length || 0) * POST.rent;
// Von wo die Firma zu einem Kunden fährt: Niederlassung im Stadtteil, Stützpunkt in der Nähe des Dorfes, sonst Firmensitz
export function baseFor(C, cu) {
  const p = postFor(C, cu); if (p) return [p.x, p.y];
  const b = (C.branches || []).find((x) => x.d === cu.d && !x.until);
  return b ? [b.x, b.y] : [C.x, C.y];
}
export const pop = (W, x, y, icon, text, C, priv = false) => fx(W, { type: 'pop', x, y, icon, text, color: C?.color, firm: C?.id ?? null }, priv ? C.id : null);
export const trip = (W, C, cu, icon, priv = false) => fx(W, { type: 'trip', firm: C.id, color: C.color, from: baseFor(C, cu), to: [cu.x, cu.y], icon }, priv ? C.id : null);

// Wie weit Richtlinien automatisch bieten dürfen: Größere Aufträge bleiben Chefsache
const BID_CAP = [0, 2000, 4000, 7000, 10000, 12000, 15000, 15000, 20000, 25000, 30000]; // an den Zehnerstufen, dazwischen gleichmäßig
export const autoBidMax = (lvl) => { const l = Math.max(10, lvl), i = Math.floor(l / 10), a = BID_CAP[i], b = BID_CAP[i + 1] ?? a; return Math.round((a + ((b - a) * (l % 10)) / 10) / 50) * 50; };
export const autoBidCap = (C) => Math.min(C.pol.maxBudget || Infinity, autoBidMax(C.lvl));
// Mentor im selben Projekt: die anderen lernen schneller (nicht der Mentor selbst)
export const mentorIn = (C, W, P, e) => C.staff.some((x) => x !== e && x.pid === P.id && x.trait === 'mentor' && !(x.sickUntil > W.t));
// Ab welcher Laune jemand wechselwillig ist. Mit Betriebs-Kita hängen die Leute mehr an der Firma.
export const poachMot = (e, F) => (e.temp ? -1 : chatty(e) ? CHATTY_MOT : POACH_MOT) - (hasExtra(F, 'kita') ? EXTRA.kita : 0);
export const freeStaff = (C, W, roles) => C.staff.filter((e) => autoFree(e, W) && (!roles || roles.includes(e.role)));
// Für die Richtlinie „Nur, wenn ein passender Mitarbeiter frei ist“: Wer frei ist, zählt nur, wenn nicht schon
// Projekte ohne Team oder offene Angebote auf ihn warten. Sonst bietet die Automatik bei jeder kurzen Lücke
// (z. B. zwischen zwei Tickets) weiter und sammelt mehr Projekte, als das Team je schaffen kann.
export function spareStaff(C, W, roles) {
  const fitsRole = (s) => !roles || SERVICES[s].roles.some((r) => roles.includes(r));
  const waiting = C.projects.filter((P) => P.done < P.work && fitsRole(P.s) && !C.staff.some((e) => e.pid === P.id)).length
    + W.tenders.filter((T) => T.bids[C.id] && !T.bids[C.id].keep && !SERVICES[T.s].contract && fitsRole(T.s)).length;
  return freeStaff(C, W, roles).length - waiting;
}
export const customer = (W, id) => W.customers.find((c) => c.id === id);
export const sz = (cu) => cu.scale ?? cu.size; // wirtschaftliche Größe des Kunden
export const ctLoad = (cu) => 0.6 + 0.4 * sz(cu); // große Kunden machen mehr Support-Arbeit
// Größenfaktor für Managed Services: 6 Arbeitsplätze = 1, danach pro Arbeitsplatz (gedämpft) bzw. pro Standort (stark gedämpft)
export const msSize = (cu, s) => Math.max(0.6, Math.pow((cu.seats ?? 6 * Math.pow(2.6, sz(cu) - 1)) / 6, MANAGED[s].per === 'site' ? 0.35 : 0.7));
export const msLoad = (cu, s) => MANAGED[s].load * Math.pow(msSize(cu, s), 0.6);
export const hasCert = (C, k) => C.staff.some((e) => e.certs?.includes(k));
// KRITIS: Kunde aus der kritischen Infrastruktur (am Namen erkannt, Konzerne haben eigene Regeln)
export const kritisOf = (cu) => {
  if (cu?.corp != null) return CORPS[cu.corp]?.kritis || null;
  if (!cu || cu.kind === 'stadium' || cu.kind === 'zoo' || cu.kind === 'park') return null;
  const n = String(cu.name || '').toLowerCase();
  return Object.keys(KRITIS.sectors).find((k) => KRITIS.sectors[k].re.test(n)) || (cu.kind === 'airport' ? 'verkehr' : null);
};
// Firmenzertifikat ISO 27001: gilt nur, solange jemand im Team das Security-Zertifikat hat
// Gilt ein Firmenzertifikat gerade? Es ruht, wenn das Überwachungsaudit durchgefallen ist (fcHold) oder
// niemand im Team mehr das nötige Mitarbeiterzertifikat hat.
// Mitarbeiterzertifikat für ein Firmenzertifikat: eines aus der Liste reicht
const staffList = (A) => [].concat(A.staff || []);
export const fcStaffOk = (C, A) => !A.staff || staffList(A).some((k) => hasCert(C, k));
export const fcStaffName = (A) => staffList(A).map((k) => CERTS[k].name).join(' oder ');
export const fcOn = (C, k) => { const A = FIRM_CERTS[k]; return !!C?.[A.has] && !C.fcHold?.[k] && fcStaffOk(C, A) && (!A.needFc || fcOn(C, A.needFc)) && (!A.small || seated(C).length <= MSP.staff); };
// Warum ein vorhandenes Firmenzertifikat ruht (leer, wenn es gilt oder gar nicht vorhanden ist)
export const fcWhy = (C, k) => {
  const A = FIRM_CERTS[k];
  if (!C?.[A.has] || fcOn(C, k)) return '';
  if (C.fcHold?.[k]) return `Dein ${A.name} ruht, weil das Überwachungsaudit Mängel gefunden hat. Eine Nachprüfung im Bereich Firma holt es zurück.`;
  if (!fcStaffOk(C, A)) return `Dein ${A.name} ruht, weil niemand im Team mehr das Zertifikat ${fcStaffName(A)} hat.`;
  if (A.small && seated(C).length > MSP.staff) return `Dein ${A.name} ruht, weil deine Firma mehr als ${MSP.staff} eigene Leute hat.`;
  return `Dein ${A.name} ruht, solange dein ${FIRM_CERTS[A.needFc].name} nicht gilt.`;
};
// Branche des Kunden, die ein Firmenzertifikat verlangt oder bevorzugt (siehe NICHES)
export const nicheOf = (cu) => {
  if (!cu) return null;
  if (cu.corp != null) return CORPS[cu.corp]?.niche || null;
  const n = String(cu.name || '').toLowerCase();
  return Object.keys(NICHES).find((k) => (!NICHES[k].kinds || NICHES[k].kinds.includes(cu.kind)) && NICHES[k].re.test(n)) || null;
};
// Sperre: Branchenkunde verlangt ein Firmenzertifikat, das die Firma nicht (gültig) hat. Konzerne verlangen es nie.
export const nicheLock = (C, cu) => {
  const k = nicheOf(cu), N = k && NICHES[k];
  if (!N?.must || cu.corp != null || fcOn(C, N.cert)) return '';
  const A = FIRM_CERTS[N.cert];
  return C[A.has] ? `${cu.name} gehört zur Branche ${N.name}. ${fcWhy(C, N.cert)}`
    : `${cu.name} gehört zur Branche ${N.name} und arbeitet nur mit Firmen, die ${A.name} zertifiziert sind. Das Firmenzertifikat bekommst du über ein Audit (Bereich Firma).`;
};
// Kleiner Vorteil bei Angeboten für Branchenkunden, wenn das passende Firmenzertifikat gilt
export const nichePref = (C, cu) => { const k = nicheOf(cu); return k && fcOn(C, NICHES[k].cert) ? NICHES[k].pref : 0; };
// Branchenkunde bleibt einer zertifizierten Firma eher treu (Vorteil bei der Verlängerung)
// Mittelstandspartner: kleine Kunden ziehen kleine, zertifizierte Firmen vor
const mspFits = (C, cu) => !!cu && cu.corp == null && sz(cu) <= MSP.size && fcOn(C, 'msp');
export const mspPref = (C, cu) => (mspFits(C, cu) ? MSP.pref : 0);
export const mspKeep = (C, cu) => (mspFits(C, cu) ? MSP.keep : 0);
export const nicheKeep = (C, cu) => { const k = nicheOf(cu); return k && fcOn(C, NICHES[k].cert) ? NICHES[k].keep || 0 : 0; };
// Alle Sperren durch fehlende Firmenzertifikate (kritische Infrastruktur, Branchen)
export const certLock = (C, cu) => kritisLock(C, cu) || nicheLock(C, cu);
export const hasIso = (C) => fcOn(C, 'iso27001');
export const AUDIT_FINDINGS = ['Das Passwort stand auf einem Post-it am Serverschrank.', 'Der Notfallplan lag im Ordner „Später“.', 'Im Serverraum stand ein Wäscheständer.',
  'Die Prozessbeschreibung bestand aus einem Satz: „Machen wir halt.“', 'Die letzte Schulung war laut Liste im Jahr der Faxgeräte.'];
// ISO 9001: Kunden sind bei Patzern etwas nachsichtiger (weniger Stimmungsverlust)
export const q9 = (C) => (C?.iso9 && fcOn(C, 'iso9001') ? 0.75 : 1);
export const kritisLock = (C, cu) => {
  const k = kritisOf(cu);
  if (!k || hasIso(C)) return '';
  const S = KRITIS.sectors[k], A = KRITIS.cert;
  return C.iso
    ? `${cu.name} gehört zur kritischen Infrastruktur (${S.name}). ${fcWhy(C, 'iso27001')}`
    : `${cu.name} gehört zur kritischen Infrastruktur (${S.name}) und arbeitet nur mit Firmen, die ${A.name} zertifiziert sind. Das Firmenzertifikat bekommst du über ein Audit (Bereich Firma).`;
};
const certFor = (s) => Object.keys(CERTS).find((k) => CERTS[k].gate?.includes(s));
// Wie viel Zertifikat jemand für ein Thema mitbringt (0 = nichts, höhere Stufen zählen mehr)
const certTier = (k) => { let n = 1, c = CERTS[k]; while (c?.need) { n++; c = CERTS[c.need]; } return n; };
export const certPower = (e, s) => Math.max(0, ...(e.certs || []).filter((k) => CERTS[k]?.topics.includes(s)).map(certTier));
export const certMs = (C, ms) => C.staff.some((e) => (e.certs || []).some((k) => CERTS[k]?.ms.includes(ms)));
// Kundenschulungen: eine Kursgruppe pro rund 12 Arbeitsplätze, große Kunden höchstens 10 Gruppen (Rest über Key-User)
export const kursGroups = (cu) => Math.max(1, Math.min(10, Math.ceil((cu.seats ?? 6) / 12)));
const minTeam = (cu) => (sz(cu) >= 3 ? Math.floor(sz(cu)) - 1 : 0);
export const payroll = (C) => C.staff.reduce((a, e) => a + e.sal, 0);
// Campus-Extras: hat die Firma das Extra?
export const hasExtra = (C, k) => !!C?.extras?.[k];
export const extrasRent = (C) => Object.keys(C.extras || {}).reduce((a, k) => a + (EXTRAS[k]?.rent || 0), 0);
export const hqRent = (C) => Math.round(BUILDINGS[stageOf(C)].rent * (hasExtra(C, 'solar') ? 1 - EXTRA.solar : 1));
export const stageOf = (C) => C.stage || 1;
// Eigenes Rechenzentrum: fertig gebaut?
export const rzReady = (C) => !!C?.rz && !C.rz.until;
// Vertriebsbüro: Stufe (0 = keins), Plätze nur für den Vertrieb, Kosten pro Tag
export const salesOffice = (C) => C?.salesOffice || 0;
export const salesSeats = (C) => SALES_OFFICE[salesOffice(C)]?.seats || 0;
export const salesRent = (C) => SALES_OFFICE[salesOffice(C)]?.rent || 0;
// Laufende Kosten des Rechenzentrums, mit Green IT günstiger
export const rzRent = (C) => (rzReady(C) ? Math.round(RZ.rent * (fcOn(C, 'green') ? GREEN.rz : 1)) : 0);
// Niederlassungen: eigene Häuser und gemietete Büros (rent: true). Gemietete stehen im Haus eines Kunden und belegen kein Grundstück
export const ownBranches = (C) => (C.branches || []).filter((b) => !b.rent);
export const branchRent = (C) => (C.branches || []).reduce((a, b) => a + (b.rent ? BRANCH.office.rent : BRANCH.rent), 0);
export const dailyCost = (C) => payroll(C) + hqRent(C) + salesRent(C) + extrasRent(C) + branchRent(C) + postRent(C) + (SOFT[softLvl(C)]?.rent || 0) + rzRent(C) + compute(C).cost;
// Wahrzeichen einer Firma (bleiben für immer auf der Karte)
export const landmarksOf = (W, C) => (W.landmarks || []).filter((L) => L.co === C.id);
export const maxStaff = (C) => BUILDINGS[stageOf(C)].max + (C.branches?.filter((b) => !b.until).length || 0) * BRANCH.max + (SOFT[softLvl(C)]?.max || 0) + salesSeats(C);
// Plätze in der Softwarebude bzw. im Entwicklerhaus sind nur für Entwickler, die im Vertriebsbüro nur für den Vertrieb.
// Beide dürfen auch ins normale Büro, wenn ihre eigenen Plätze voll sind.
// Leihkräfte der Zeitarbeit bringen ihren Laptop mit und arbeiten meist beim Kunden: Sie belegen keinen Platz
export const seated = (C) => C.staff.filter((e) => !e.temp);
// Belegung: eigene Plätze der Entwickler (soft) und des Vertriebs (so), dazu wie viele im normalen Büro sitzen
function seats(C) {
  const staff = seated(C), soft = SOFT[softLvl(C)]?.max || 0, so = salesSeats(C);
  const n = (r) => staff.filter((e) => e.role === r).length, devs = n('dev'), sales = n('sales');
  return { soft, so, devs, sales, office: staff.length - devs - sales + Math.max(0, devs - soft) + Math.max(0, sales - so), room: maxStaff(C) - soft - so };
}
export function seatFree(C, role) {
  if (seated(C).length >= maxStaff(C)) return false;
  const S = seats(C);
  if (role === 'dev' && S.devs < S.soft) return true;
  if (role === 'sales' && S.sales < S.so) return true;
  return S.office < S.room;
}
// So viele Leute hätten keinen Platz mehr, wenn n Büroplätze wegfallen
export const seatsShort = (C, n) => { const S = seats(C); return Math.max(0, S.office - (S.room - n)); };
export const fullText = (C, role) => (seated(C).length < maxStaff(C)
  ? `Im Büro ist kein Platz mehr. ${role === 'sales' ? 'Bau dein Vertriebsbüro aus oder deinen Firmensitz.' : 'Die freien Plätze in Softwarebude oder Vertriebsbüro sind nur für Entwickler bzw. den Vertrieb.'}`
  : `Dein Büro ist voll. Bau deinen Firmensitz aus${role === 'sales' ? ' oder dein Vertriebsbüro' : ''}, um mehr Leute einzustellen.`);
export const contractsOf = (W, id) => Object.entries(W.contracts).filter(([, ct]) => ct.co === id);

export function value(C, W) {
  const rooms = Object.keys(C.rooms).reduce((a, r) => a + (ROOMS[r]?.price || 0) * 0.5, 0) + SALES_OFFICE.slice(1, salesOffice(C) + 1).reduce((a, b) => a + b.price * 0.5, 0)
    + BUILDINGS.slice(1, stageOf(C) + 1).reduce((a, b) => a + b.price * 0.6, 0) + ownBranches(C).reduce((a, b) => a + (b.paid || BRANCH.price) * 0.6, 0) + (C.posts || []).filter((p) => !p.shared).length * POST.price * 0.6
    + SOFT.slice(1, softLvl(C) + 1).reduce((a, b) => a + b.price * 0.6, 0) + (rzReady(C) ? RZ.price * 0.6 : 0) + (compute(C).capital + rackCapital(C) + (C.rz?.mirror ? mirrorCost(C) : 0)) * 0.6 + Object.keys(C.extras || {}).reduce((a, k) => a + (EXTRAS[k]?.price || 0) * 0.5, 0);
  const fees = W ? contractsOf(W, C.id).reduce((a, [, ct]) => a + ct.fee, 0) + msBy(W, C.id).reduce((a, [, , x]) => a + x.fee, 0) + prodIncome(W, C) : 0;
  return Math.round(C.cash - (C.loan || 0) + rooms + C.rep * 20 + fees * 30);
}

// Eigenes Software-Produkt: Kunden der Zielgruppe, Preis je Kunde und Einnahmen pro Tag
export function prodTarget(k, cu) {
  const w = PRODUCTS[k]?.who;
  if (cu?.corp != null) return CORPS[cu.corp]?.prod === k; // Konzerne nur, wenn es ausdrücklich passt
  if (!w || !cu || special(cu)) return false;
  if (w.svc && cu.services.includes(w.svc)) return true;
  if (w.kind?.includes(cu.kind)) return true;
  const n = String(cu.name || '').toLowerCase();
  return !!w.name?.some((x) => n.includes(x));
}
export const prodMarket = (k, cu) => Math.max(5, Math.round(PRODUCTS[k].fee * Math.max(0.7, Math.pow((cu.seats ?? 6) / 6, 0.45))));
// Funktionen eines Produkts: gemeinsame und die der Produktart
export const featDef = (k, f) => (typeof f !== 'string' ? null : Object.hasOwn(FEATURES, k) && Object.hasOwn(FEATURES[k], f) ? FEATURES[k][f] : Object.hasOwn(FEATURES.common, f) ? FEATURES.common[f] : null);
export const featList = (k) => [...Object.entries(FEATURES[k] || {}), ...Object.entries(FEATURES.common)];
// Verdeckte Gesamtwirkung aller eingebauten Funktionen (Summen bzw. Faktoren)
export function prodEff(P) {
  const e = { app: 0, big: 0, small: 0, sat: 0, fee: 0, port: 0, reps: 1, host: 1, viral: 1, loyal: 1, sec: 1, pull: 1, slow: 1 };
  for (const f of P?.feats || []) {
    const x = featDef(P.k, f)?.eff;
    if (!x) continue;
    for (const k of ['app', 'big', 'small', 'sat', 'fee', 'port']) e[k] += x[k] || 0;
    for (const k of ['reps', 'host', 'viral', 'loyal', 'sec', 'pull', 'slow']) e[k] *= x[k] || 1;
  }
  if (e.fee > 0.4) e.fee = 0.4 + (e.fee - 0.4) / 2; // ein voll ausgestattetes Produkt soll nicht beliebig teuer werden
  return e;
}
// Zählt die Funktionen: die ersten voll, weitere nur noch wenig
export const featWeight = (n) => Math.min(n, FEAT_FULL) + Math.max(0, n - FEAT_FULL) * FEAT_REST;
// Preispakete: große Kunden nehmen Profi, kleine Basis. null = ein Preis für alle
export const planOf = (P, cu) => (!P.plans ? null : (cu.scale || 1) >= PLANS.from ? 'pro' : 'basis');
// Wie teuer sich der Preis für den Kunden anfühlt (in Prozent vom Üblichen)
export function pctFeel(P, cu) {
  const k = planOf(P, cu);
  return P.pct * (!k ? 1 : k === 'basis' ? PLANS.basis.feel : Math.max(1, PLANS.pro.feel - PLANS.pro.per * (P.feats?.length || 0)));
}
const feeOf = (P, cu) => Math.round((prodMarket(P.k, cu) * (P.pct || 100) * (P.plans ? PLANS[planOf(P, cu)].price : 1) * (1 + prodEff(P).fee)) / 100);
export const prodFee = (C, cu) => feeOf(C.prod, cu);
// Verknüpfte Produkte: Wer das eine nutzt, kann das andere als Zusatzmodul dazunehmen (W.subs[kunde].mod). Hier der Preis dafür.
const realOf = (C) => C.real || C; // twin() in software.js: beide Produkte gibt es nur an der echten Firma
export const linkedProds = (C) => { const F = realOf(C); return !!(F.linked && F.prod?.launched && F.prod2?.launched); };
export function modFee(C, cu, x) {
  const F = realOf(C), O = x.s === 2 ? F.prod : F.prod2; // das jeweils andere Produkt
  return x.mod && linkedProds(C) ? Math.round(feeOf(O, cu) * (prodTarget(O.k, cu) ? LINK.fit : LINK.part)) : 0;
}
// s = nur Nutzer dieses Produkts (1 oder 2), ohne s alle Nutzer der Firma
export const subsOf = (W, coId, s) => Object.entries(W.subs || {}).filter(([, x]) => x.co === coId && (s == null || (x.s || 1) === s));
export function prodIncome(W, C) {
  // beide Produkte der Firma (zweites in C.prod2, Nutzer mit s: 2)
  return subsOf(W, C.id).reduce((a, [cid, x]) => { const P = x.s === 2 ? C.prod2 : C.prod, cu = customer(W, Number(cid)); return a + (cu && P?.launched ? feeOf(P, cu) + modFee(C, cu, x) : 0); }, 0);
}

// Spielkalender und Saisonzeiten
export const monthOf = (t) => Math.floor(t / 168) % 12;
export const seasonsAt = (t) => SEASONS.filter((S) => S.months.includes(monthOf(t)));
const seasonHits = (S, cu) => (S.who.svc ? cu.services.includes(S.who.svc) : true) && (S.who.kind ? cu.kind === S.who.kind : true);
export const seasonFor = (W, cu) => seasonsAt(W.t).find((S) => seasonHits(S, cu)) || null;
export const currentEvent = (W) => (W.event && WORLD_EVENTS.find((e) => e.id === W.event.id)) || null;
// Gilt das Ereignis für diese Leistung in diesem Stadtteil? (s oder d dürfen fehlen)
export function applies(ev, s, d) {
  if (!ev) return false;
  if (ev.district && d && ev.district !== d) return false;
  if (ev.services && s && !ev.services.includes(s)) return false;
  return true;
}
export function eventFor(W, s, d) {
  const ev = currentEvent(W);
  return applies(ev, s, d) ? ev : null;
}

// Ab dieser Stufe gehen kleinere Aufträge in Stadtteilen des zweiten Zehners (Kleinstadt, Vorstadt, Altstadt) an kleinere Firmen
export const SMALL_LOCK_LVL = OPEN.lock[1];
export function lockReason(C, W, T) {
  const sv = SERVICES[T.s], cu = customer(W, T.c), dd = DISTRICTS[cu.d];
  if (offGrid(W, cu)) return 'Das Dorf hat noch kein Glasfaser. Erst wenn eine Leitung liegt, geht hier etwas.';
  if (T.direct && T.direct !== C.id) return 'Der Kunde fragt gerade nur bei seinem Stammdienstleister an.';
  if (T.big) {
    const M = T.big.mini && BIG.mini;
    if (M && C.lvl >= M.max) return `Sammelaufträge bleiben ab Stufe ${M.max} den kleineren Firmen vorbehalten.`;
    if (M && C.lvl < OPEN.mini) return `Sammelaufträge gibt es ab Stufe ${OPEN.mini}.`;
    if (!M && C.lvl < OPEN.big) return `Großaufträge gehen nur an etablierte Firmen (ab Stufe ${OPEN.big}).`;
    // Leihkräfte zählen nicht für Mindestanforderungen
    const fit = C.staff.filter((e) => !e.temp && SERVICES[T.s].roles.includes(e.role)).length, need = M ? M.staff : Math.min(5, 1 + T.big.n);
    if (fit < need) return `Für so viele Kunden auf einmal brauchst du mindestens ${need} Mitarbeiter als ${SERVICES[T.s].roles.map((r) => ROLES[r]).join(' oder ')} (du hast ${fit}).`;
  }
  if (cu.kind === 'cityhall') {
    if (sv.lm && C.lvl < sv.lvl) return `So ein Wahrzeichen vergibt die Stadt nur an ganz große Firmen (ab Stufe ${sv.lvl}).`;
    if (C.lvl < CITYHALL.lvl) return `Das Rathaus arbeitet nur mit großen Systemhäusern (ab Stufe ${CITYHALL.lvl}).`;
    const A = FIRM_CERTS[CITYHALL.cert];
    if (!C[A.has]) return `Für öffentliche Ausschreibungen braucht deine Firma das Firmenzertifikat ${A.name}. Das bekommst du über ein Audit (Bereich Firma).`;
    if (!fcOn(C, CITYHALL.cert)) return fcWhy(C, CITYHALL.cert);
    if (sv.lm) {
      const fit = C.staff.filter((e) => sv.roles.includes(e.role)).length;
      if (fit < LANDMARK.fit) return `Für so ein Vorhaben brauchst du mindestens ${LANDMARK.fit} Leute als ${sv.roles.map((r) => ROLES[r]).join(' oder ')} (du hast ${fit}).`;
      if (C.projects.some((P) => SERVICES[P.s].lm)) return 'Du baust schon an einem Wahrzeichen. Erst das eine fertig machen.';
    }
  }
  if (C.lvl < VENUES[cu.kind]?.lvl) return `Der ${VENUES[cu.kind].label} arbeitet erst mit Firmen ab Stufe ${VENUES[cu.kind].lvl} zusammen.`;
  if (sv.rz && !rzReady(C)) return `Dafür brauchst du ein eigenes ${RZ.name} (Bereich Firma, ab Stufe ${RZ.lvl}).`;
  if (cu.corp != null) {
    const K = CORPS[cu.corp];
    if (C.lvl < K.lvl) return `${K.name} arbeitet erst mit Firmen ab Stufe ${K.lvl} zusammen.`;
    if (C.lvl < OPEN.corp) return `Konzerne arbeiten erst mit Firmen ab Stufe ${OPEN.corp} zusammen.`;
    const from = K.ref || 'industrie', refs = C.refs?.[from] || 0;
    if (!sv.contract && refs < 2) return `${K.name} will Referenzen aus ${K.ref ? `dem Stadtteil ${DISTRICTS[from].name}` : 'dem Industriegebiet'} sehen (${refs} von 2 Projekten).`;
    const techs = C.staff.filter((e) => e.role === 'tech').length;
    if (sv.contract && techs < ONSITE.minTech) return `${K.name} will regelmäßig Techniker vor Ort sehen. Für einen Wartungsvertrag brauchst du mindestens ${ONSITE.minTech} Techniker (du hast ${techs}).`;
    if (!sv.contract && !hasCert(C, K.cert)) return `${K.name} arbeitet nur mit Firmen, die ${CERTS[K.cert].name} sind. Das Zertifikat macht jemand aus deinem Team über eine Schulung.`;
  }
  const fk = cu.corp != null && !sv.contract && CORPS[cu.corp].fcert;
  if (fk && !fcOn(C, fk)) return fcWhy(C, fk) || `${cu.name} arbeitet nur mit Firmen, die das Firmenzertifikat ${FIRM_CERTS[fk].name} haben. Das bekommst du über ein Audit (Bereich Firma).`;
  if (dd.lvl > C.lvl) return `Den Stadtteil ${dd.name} schaltest du mit Stufe ${dd.lvl} frei.`;
  if (sv.lvl > C.lvl) return `${sv.name} schaltest du mit Stufe ${sv.lvl} frei.`;
  if (sv.room && !C.rooms[sv.room]) return `Dafür brauchst du einen ${ROOMS[sv.room].name}.`;
  if (sv.soft && !softLvl(C)) return 'Software-Aufträge gehen nur an Firmen mit einer Softwarebude (Bereich Firma).';
  // Branchen-Pflicht gilt für neue Kunden: Wer den Wartungsvertrag schon hat, darf ihn verlängern
  const kl = kritisLock(C, cu) || (T.incumbent === C.id ? '' : nicheLock(C, cu));
  if (kl) return kl;
  if (tier(dd.lvl) === 1 && tier(sv.lvl) === 1 && C.lvl >= OPEN.lock[0]) return `Kleine Aufträge im Stadtteil ${dd.name} bleiben ab Stufe ${OPEN.lock[0]} den kleineren Firmen vorbehalten.`;
  if (tier(dd.lvl) === 2 && tier(sv.lvl) <= 2 && C.lvl >= SMALL_LOCK_LVL && !T.big && cu.corp == null && cu.kind !== 'cityhall' && !VENUES[cu.kind]) return `Kleinere Aufträge im Stadtteil ${dd.name} bleiben ab Stufe ${SMALL_LOCK_LVL} den kleineren Firmen vorbehalten.`;
  if (sv.contract) return '';
  const ref = cu.kind === 'cityhall' ? null : REF_FROM[cu.d], have = C.refs?.[ref] || 0; // das Rathaus prüft stattdessen ISO 9001
  if (ref && have < REF_NEED) return `Der Kunde will Referenzen aus dem Stadtteil ${DISTRICTS[ref].name} sehen (${have} von ${REF_NEED} Projekten).`;
  const cert = certFor(T.s);
  if (cert && !hasCert(C, cert)) return `Dafür will der Kunde einen ${CERTS[cert].name}. Das Zertifikat macht jemand aus deinem Team über eine Schulung (Bereich Team).`;
  const need = minTeam(cu), fit = C.staff.filter((e) => !e.temp && sv.roles.includes(e.role)).length;
  if (need > fit) return `Für einen Kunden dieser Größe brauchst du mindestens ${need} Mitarbeiter als ${sv.roles.map((r) => ROLES[r]).join(' oder ')} (du hast ${fit}).`;
  return '';
}

// Zertifikat, das als einziges fehlt, damit die Firma auf diese Anfrage bieten darf (sonst null).
// Geprüft wird mit einer gedachten Person, die nur dieses Zertifikat mitbringt.
export function certUnlock(C, W, T) {
  if (T.direct && T.direct !== C.id) return null;
  const cu = customer(W, T.c), sv = SERVICES[T.s];
  const keys = [cu.corp != null && !sv.contract ? CORPS[cu.corp].cert : null, certFor(T.s), C.iso ? KRITIS.cert.staff : null]
    .filter((k) => k && !hasCert(C, k));
  if (!keys.length || !lockReason(C, W, T)) return null;
  return keys.find((k) => !lockReason({ ...C, staff: [...C.staff, { role: '', certs: [k] }] }, W, T)) || null;
}
const MISS_HOURS = 7 * 24;
// Merkt sich, dass eine Anfrage nur am fehlenden Zertifikat gescheitert ist (für die Zertifikate-Übersicht)
export function noteCertMiss(C, W, k) {
  const m = (C.certMiss ||= {});
  m[k] = [...(m[k] || []).filter((t) => t > W.t - MISS_HOURS), W.t].slice(-30);
}
export const certMissed = (C, W) => Object.fromEntries(Object.entries(C.certMiss || {})
  .map(([k, ts]) => [k, ts.filter((t) => t > W.t - MISS_HOURS).length]).filter(([k, n]) => n && CERTS[k]));

// ---------- Anfragen ----------

// Marktüblicher Wartungspreis pro Tag für einen Kunden (Vergleichsmaßstab, wird nie als Zahl angezeigt)
export function marketFee(cu) {
  const svs = cu.services.map((s) => SERVICES[s]).filter((x) => !x.contract && !x.kurs); // Schulungen sind einmalig, kein Maßstab für die Wartung
  const mid = svs.reduce((a, x) => a + (x.bud[0] + x.bud[1]) / 2, 0) / Math.max(1, svs.length);
  return Math.max(10, Math.round((mid * (cu.corp != null ? CORP_FEE : 0.04) * (1 + (sz(cu) - 1) * 0.25) * (kritisOf(cu) ? KRITIS.fee : 1) * (cu.corp == null && nicheOf(cu) ? NICHES[nicheOf(cu)].fee : 1)) / 5) * 5);
}

// ---------- Eingriffe aus der Verwaltung ----------
// Ankündigung an alle: erscheint in den Stadtmeldungen und auf dem Infoscreen
export function announce(W, text) {
  const t = cleanName(text, 200);
  if (t.length < 3) throw new GameError('Die Ankündigung ist zu kurz.');
  worldLog(W, `📢 Stadtverwaltung: ${t}`, 'admin');
  W.announce = { id: W.log[0].id, at: Date.now(), text: t };
  (W.announces ||= []).unshift({ id: W.log[0].id, at: W.announce.at, t: W.t, text: t });
  if (W.announces.length > 20) W.announces.length = 20;
  adm(W, 'neu', `Ankündigung an alle: ${t}`);
  return t;
}
// Ankündigungen, die ein Spieler noch nicht bestätigt hat (älteste zuerst)
export const openAnnounces = (W, seenAt) => (W.announces || []).filter((a) => a.at > seenAt).map((a) => ({ id: a.id, at: a.at, text: a.text })).reverse();
// Ankündigung zurücknehmen: verschwindet aus Fenster, Stadtmeldungen und Infoscreen
export function unannounce(W, id) {
  const a = (W.announces || []).find((x) => x.id === Number(id));
  if (!a) throw new GameError('Diese Ankündigung gibt es nicht mehr.');
  W.announces = W.announces.filter((x) => x !== a);
  W.log = W.log.filter((l) => l.id !== a.id);
  if (W.announce?.id === a.id) W.announce = null;
  adm(W, 'neu', `Ankündigung gelöscht: ${a.text}`);
  return a.text;
}
export function renameFirm(W, C, name) {
  const n = cleanName(name, 28);
  if (n.length < 2) throw new GameError('Der Firmenname braucht mindestens 2 Zeichen.');
  const old = C.name;
  C.name = n;
  clog(C, W, `Die Stadtverwaltung hat deine Firma umbenannt: ${old} heißt jetzt ${n}.`, 'ko');
  adm(W, 'neu', `Verwaltung benennt ${old} um in ${n}`, C.id);
  return old;
}
// Eigenes Logo durch die Verwaltung entfernen (z. B. wenn es nicht in die Stadt passt). Das Symbol von vorher kommt zurück.
export function removeFirmLogo(W, C) {
  if (!C.logo?.img) return false;
  setLogoImage(C, null);
  clog(C, W, 'Die Stadtverwaltung hat dein eigenes Firmenlogo entfernt. Du kannst unter Firma › Profil ein anderes hochladen.', 'ko');
  adm(W, 'neu', `Verwaltung entfernt das Logo von ${C.name}`, C.id);
  return true;
}
// Ausgleichszahlung, z. B. nach einem Fehler im Spiel. Positiv = Gutschrift, negativ = Abzug
export function grantMoney(W, C, amount, reason) {
  const a = Math.round(Number(amount));
  if (!Number.isFinite(a) || !a || Math.abs(a) > 100000) throw new GameError('Betrag zwischen 1 und 100.000 € (mit Minus für einen Abzug).');
  const why = cleanName(reason, 120);
  book(C, 'amt', a);
  clog(C, W, `🏛️ Die Stadtverwaltung ${a > 0 ? `überweist dir ${eur(a)}` : `bucht ${eur(-a)} ab`}${why ? `: ${why}` : '.'}`, a > 0 ? 'ok' : 'ko');
  adm(W, 'geld', `Verwaltung: ${a > 0 ? 'Gutschrift' : 'Abzug'} ${eur(Math.abs(a))} für ${C.name}${why ? ` (${why})` : ''}`, C.id);
  return a;
}
