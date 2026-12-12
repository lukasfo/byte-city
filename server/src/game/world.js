// Die Spielwelt: Zustand, Simulation (läuft serverseitig weiter) und Spieleraktionen.
// Der Zustand ist ein reines JSON-Objekt, damit er sich einfach in PostgreSQL sichern lässt.
import {
  AREAS, AREA_OF, SPEEDS, ROLES, SERVICES, MANAGED, CERTS, SCALE, REF_FROM, REF_NEED, NAME_PARTS, CORPS, LEVELS, BUILDINGS, BRANCH, DISTRICTS, FIRST_NAMES, SURNAMES, TRAITS, TEAM_EVENTS, TEAM_EVENT_COOL, owlPace, POACH_MOT, CHATTY_MOT, ROOMS, FIRM_COLORS, BOTS, WORLD_EVENTS, MONTHS, SEASONS, BIG_JOBS, STADIUM, KRITIS, FIRM_CERTS, AIRPORT,
} from './data.js';
import { NEWS, TICKETS, FLAVOR, MOOD_QUOTES, PRICE_QUOTES, PERSONAS, CV_NOTES, INCIDENTS, CV_TRAIT_MORE, CV_ROLE, CV_NEUTRAL, CV_IMPRESSION, CV_HOBBY, CARE_LINES } from './texts.js';
import { generateCity, districtRects, districtAt, seatsFor, customerName, freeAreas, MAP_W, MAP_H, NEW_DISTRICTS } from './city.js';
import * as AW from './awards.js';
import * as GL from './goals.js';
import * as YR from './year.js';
import * as GR from './growth.js';
import { book, noteFin, finHistory } from './finance.js';

export class GameError extends Error {}

const rnd = Math.random;
const ri = (a, b) => Math.floor(a + rnd() * (b - a + 1));
const pick = (a) => a[Math.floor(rnd() * a.length)];
// Neutrale Varianten für die Warnung bei unzufriedenen Wartungskunden
const UNHAPPY = ['wirkt unzufrieden. Pass auf, sonst schnappt ihn dir die Konkurrenz weg.', 'beschwert sich über die Betreuung. Die Konkurrenz hört bestimmt schon mit.',
  'ist nicht mehr so begeistert von dir. Mehr Servicedesk würde helfen.', 'hat am Telefon ziemlich kühl geklungen. Da braut sich was zusammen.',
  'lässt durchblicken, dass es auch andere IT-Firmen gibt.', 'fühlt sich vernachlässigt. Kümmer dich, bevor jemand anderes es tut.'];
// Platzhalter in Texten füllen: {c} Kunde, {n} Mitarbeiter, {f} Firma, {r} andere Firma, {s} Leistung
const fill = (t, v = {}) => t.replace(/\{([a-z])\}/g, (m, k) => v[k] ?? m);
// Nur manchmal ein Spruch hinterher, damit nicht jede Meldung lustig ist
const spice = (list, chance = 0.4, v) => (list?.length && rnd() < chance ? ` ${fill(pick(list), v)}` : '');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Nachschlagen mit einem Schlüssel vom Client: nur eigene Einträge, sonst liefern "constructor" oder "toString" Funktionen aus Object.prototype
const own = (o, k) => (typeof k === 'string' && Object.hasOwn(o, k) ? o[k] : undefined);
// Namen vom Client: keine Steuer- und Formatzeichen (z. B. Rechts-nach-links-Umschaltung), Leerraum zusammenfassen
export const cleanName = (s, max) => String(s ?? '').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max);
const nf = new Intl.NumberFormat('de-DE');
const eur = (v) => `${nf.format(Math.round(v))} €`;

const START_CASH = 8000;
const CORP_FEE = 0.012; // Konzerne zahlen für Wartung anteilig weniger, aber absolut sehr viel
const CORP_RATE = 0.012; // Anfragen pro Stunde je Konzern
const DIRECT_SAT = 55; // ab dieser Zufriedenheit fragen Stammkunden zuerst nur ihren Dienstleister
const CARE_GRACE = 168, CARE_DROP = 3, CARE_MIN = 42, CARE_COOL = 72; // Kundenpflege: nach 7 Tagen ohne Kontakt sinkt die erreichbare Stimmung
const PROTECT_HOURS = 48; // Schutz für neue Firmen vor Abwerben
const MAX_CATCHUP_HOURS = 72;
// Wahrscheinlichkeit pro Spielstunde, dass ein freier Kunde etwas ausschreibt
const STADIUM_RATE = 0.025; // Anfragen pro Stunde beim Stadion (und beim Flughafen)
// Besondere Kunden (Konzerne, Stadion): ziehen nicht um, gehen nicht pleite, keine Großaufträge
const special = (cu) => cu.corp != null || cu.kind === 'stadium' || cu.kind === 'airport';
const TENDER_RATE = { dorf: 0.09, stadt: 0.07, gewerbe: 0.05, industrie: 0.04, weiler: 0.08, vorstadt: 0.07, technologiepark: 0.05, seeufer: 0.05, innenstadt: 0.04 };
// Balancing: Arbeitsaufwand je Projekt (vielfaches von SERVICES.work), Abzug bei Verspätung
const WORK_FACTOR = 3.4;
const LATE_CUT = 0.15;
// Gehälter: Grundgehalt + je Stufe. Arbeit soll der größte Kostenblock sein, sonst lohnt sich jeder Dumpingpreis.
const XP_PER_LEVEL = 16; // Arbeitsstunden je Stufe × Stufe: Erfahrung kommt, aber nicht über Nacht
const SAL_BASE = 210, SAL_STEP = 72, SAL_UP = 50;
export const WORLD_VERSION = 2;

// ---------- Welt anlegen ----------

export function createWorld({ generation = 1, speed = 'normal', bots = 3 } = {}) {
  const seed = Math.floor(Math.random() * 2 ** 31);
  const city = generateCity(seed);
  const W = {
    v: WORLD_VERSION, generation, seed, t: 8, speed, lastReal: Date.now(), nid: 1, bal2: true,
    map: { w: MAP_W, h: MAP_H, roads: city.roads, trees: city.trees, water: city.water },
    customers: city.customers, plots: city.plots,
    companies: {}, tenders: [], apps: [], contracts: {}, lastWinner: {}, busyUntil: {}, poachCooldown: {},
    log: [], event: null, nextEvent: 8 + ri(36, 72), nextApps: 12,
  };
  for (let i = 0; i < 4; i++) W.apps.push(applicant(W));
  for (let i = 0; i < 6; i++) {
    const c = pick(W.customers.filter((x) => DISTRICTS[x.d].lvl === 1 && !W.tenders.some((t) => t.c === x.id)));
    if (c) newTender(W, c);
  }
  setBots(W, bots);
  worldLog(W, `Willkommen in einer neuen Stadt (Welt ${generation}).`);
  return W;
}

const nextId = (W) => W.nid++;

export function freePlotList(W) {
  const used = new Set();
  for (const c of Object.values(W.companies)) {
    used.add(`${c.x},${c.y}`);
    for (const b of c.branches || []) used.add(`${b.x},${b.y}`);
  }
  return W.plots.filter((p) => !used.has(`${p.x},${p.y}`));
}

function applicant(W) {
  const role = pick(Object.keys(ROLES));
  let skill = ri(1, 3) + (rnd() < 0.35 ? ri(1, 3) : 0);
  if (rnd() < 0.06) skill = ri(6, 8); // seltene Fachkraft
  skill = Math.min(8, skill);
  // Verdeckte Eigenschaft würfeln
  let trait = null, roll = rnd();
  for (const [k, t] of Object.entries(TRAITS)) { if (roll < t.chance) { trait = k; break; } roll -= t.chance; }
  // Der Lebenslauf schätzt die Stufe nur ungefähr; Blender übertreiben gern
  let claimed = skill + ri(-1, 1) + (rnd() < 0.2 ? ri(-1, 1) : 0);
  if (trait === 'katastrophe') claimed = skill + ri(1, 3);
  claimed = clamp(claimed, 1, 9);
  return { id: nextId(W), name: `${pick(FIRST_NAMES)} ${pick(SURNAMES)}`, role, skill, claimed, trait, traitKnown: false, worked: 0,
    sal: Math.round((SAL_BASE + claimed * SAL_STEP + ri(-2, 2) * 20) * (currentEvent(W)?.appSal || 1) / 10) * 10, mot: 85, xp: 0, pid: 0, until: W.t + ri(36, 60), note: cvNote(W, trait, role) };
}

// Kleiner Satz aus Zeugnis oder Vorstellungsgespräch. Passt oft, aber nicht immer zur Wahrheit.
function cvNote(W, trait, role) {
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
const shownLevel = (e) => { const k = knownSkill(e); return Math.round((k.min + k.max) / 2); };

export function addCompany(W, { userId = null, bot = false, name, color }) {
  const freePlots = freePlotList(W);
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
  W.companies[id] = C;
  chron(C, W, '🚀', `Gegründet in einer Garage im Stadtteil ${DISTRICTS[C.d].name}`);
  if (!bot) {
    clog(C, W, `Willkommen bei ${C.name}! Deine Garage steht in der ${DISTRICTS[C.d].name}. Biete auf deine ersten Aufträge. Jeder fertige Auftrag bringt einen Wartungsvertrag mit laufenden Einnahmen.`, 'ok');
    if (cash > START_CASH) clog(C, W, `Aufholbonus für Späteinsteiger: ${eur(cash - START_CASH)} extra Startkapital.`, 'ok');
  }
  news(W, 'settle', { f: C.name, d: DISTRICTS[C.d].name });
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
  worldLog(W, `${C.name} hat die Stadt verlassen.`);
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
function chron(C, W, icon, text) {
  if (C.bot) return;
  (C.chron ||= []).push({ t: Math.round(W.t * 10) / 10, icon, text });
  if (C.chron.length > CHRON_MAX) C.chron.splice(1, C.chron.length - CHRON_MAX); // die Gründung bleibt immer stehen
}
function clog(C, W, text, kind = '') {
  C.log.unshift({ t: W.t, text, kind });
  if (C.log.length > 150) C.log.length = 150;
}
function worldLog(W, text) {
  W.log.unshift({ id: nextId(W), t: W.t, text });
  if (W.log.length > 80) W.log.length = 80;
}
// Öffentliche Meldung aus vielen Varianten; die zuletzt benutzten kommen eine Weile nicht wieder
function variant(W, key, list) {
  W.recentNews = W.recentNews || {};
  const used = W.recentNews[key] || [], free = list.map((_, i) => i).filter((i) => !used.includes(i));
  const i = pick(free.length ? free : list.map((_, j) => j));
  used.push(i); while (used.length > Math.max(1, Math.floor(list.length * 0.6))) used.shift();
  W.recentNews[key] = used;
  return list[i];
}
const news = (W, key, v) => worldLog(W, fill(variant(W, key, NEWS[key]), v));
const avail = (e, W) => !e.pid && !(e.sickUntil > W.t) && !(e.trainUntil > W.t) && !(e.busyUntil > W.t);
// Wer eine Schulung oder ein Zertifikat vorgemerkt hat, wird von der Automatik nicht mehr eingeplant
const autoFree = (e, W) => avail(e, W) && !e.plan;
// Von Hand aus einem Projekt genommen, um Tickets zu machen: Die Automatik lässt die Person in Ruhe,
// solange noch Tickets offen sind, höchstens 24 Spielstunden, oder bis man sie selbst wieder einteilt
const TICKET_HOLD = 24;
// Automatik bietet nur in diesen Bereichen (leer = alle). Alte Auswahl einzelner Leistungen wird einmal auf Bereiche umgestellt.
function polAreas(C) {
  if (!C.pol.areas) { C.pol.areas = [...new Set((C.pol.services || []).map((x) => AREA_OF[x]).filter(Boolean))]; delete C.pol.services; }
  return C.pol.areas;
}
const onTicketHold = (e, C, W) => e.ticketHold > W.t && (W.tickets || []).some((t) => t.co === C.id && !t.done);
const holdsTicket = (e, W) => (W.tickets || []).some((t) => t.who === e.id && !t.done);
// Vorgemerkte Schulung oder Zertifizierung starten, sobald die Person Luft hat (bezahlt wurde beim Vormerken)
function startPlan(C, W, e) {
  const p = e.plan, k = p.cert ? CERTS[p.cert] : null;
  delete e.plan;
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
function fx(W, ev, co = null) {
  W.events = W.events || [];
  W.fxId = (W.fxId || 0) + 1;
  W.events.push({ id: W.fxId, real: Date.now(), co, ...ev });
  if (W.events.length > 80) W.events.splice(0, W.events.length - 80);
}
// Von wo die Firma zu einem Kunden fährt: Niederlassung im Stadtteil, sonst Firmensitz
function baseFor(C, cu) {
  const b = (C.branches || []).find((x) => x.d === cu.d && !x.until);
  return b ? [b.x, b.y] : [C.x, C.y];
}
const pop = (W, x, y, icon, text, C, priv = false) => fx(W, { type: 'pop', x, y, icon, text, color: C?.color, firm: C?.id ?? null }, priv ? C.id : null);
const trip = (W, C, cu, icon, priv = false) => fx(W, { type: 'trip', firm: C.id, color: C.color, from: baseFor(C, cu), to: [cu.x, cu.y], icon }, priv ? C.id : null);

// Wie weit Richtlinien automatisch bieten dürfen: Größere Aufträge bleiben Chefsache
export const AUTO_BID_CAP = [0, 2000, 4000, 7000, 10000, 12000];
export const autoBidCap = (C) => Math.min(C.pol.maxBudget || AUTO_BID_CAP[C.lvl], AUTO_BID_CAP[C.lvl]);
// Mentor im selben Projekt: die anderen lernen schneller (nicht der Mentor selbst)
const mentorIn = (C, W, P, e) => C.staff.some((x) => x !== e && x.pid === P.id && x.trait === 'mentor' && !(x.sickUntil > W.t));
const poachMot = (e) => (e.trait === 'plaudertasche' ? CHATTY_MOT : POACH_MOT);
const freeStaff = (C, W, roles) => C.staff.filter((e) => autoFree(e, W) && (!roles || roles.includes(e.role)));
// Für die Richtlinie „Nur, wenn ein passender Mitarbeiter frei ist“: Wer frei ist, zählt nur, wenn nicht schon
// Projekte ohne Team oder offene Angebote auf ihn warten. Sonst bietet die Automatik bei jeder kurzen Lücke
// (z. B. zwischen zwei Tickets) weiter und sammelt mehr Projekte, als das Team je schaffen kann.
function spareStaff(C, W, roles) {
  const fitsRole = (s) => !roles || SERVICES[s].roles.some((r) => roles.includes(r));
  const waiting = C.projects.filter((P) => P.done < P.work && fitsRole(P.s) && !C.staff.some((e) => e.pid === P.id)).length
    + W.tenders.filter((T) => T.bids[C.id] && !T.bids[C.id].keep && !SERVICES[T.s].contract && fitsRole(T.s)).length;
  return freeStaff(C, W, roles).length - waiting;
}
const customer = (W, id) => W.customers.find((c) => c.id === id);
const sz = (cu) => cu.scale ?? cu.size; // wirtschaftliche Größe des Kunden
const ctLoad = (cu) => 0.6 + 0.4 * sz(cu); // große Kunden machen mehr Support-Arbeit
// Größenfaktor für Managed Services: 6 Arbeitsplätze = 1, danach pro Arbeitsplatz (gedämpft) bzw. pro Standort (stark gedämpft)
const msSize = (cu, s) => Math.max(0.6, Math.pow((cu.seats ?? 6 * Math.pow(2.6, sz(cu) - 1)) / 6, MANAGED[s].per === 'site' ? 0.35 : 0.7));
const msLoad = (cu, s) => MANAGED[s].load * Math.pow(msSize(cu, s), 0.6);
export const hasCert = (C, k) => C.staff.some((e) => e.certs?.includes(k));
// KRITIS: Kunde aus der kritischen Infrastruktur (am Namen erkannt, Konzerne haben eigene Regeln)
export const kritisOf = (cu) => {
  if (!cu || cu.corp != null || cu.kind === 'stadium') return null;
  const n = String(cu.name || '').toLowerCase();
  return Object.keys(KRITIS.sectors).find((k) => KRITIS.sectors[k].re.test(n)) || (cu.kind === 'airport' ? 'verkehr' : null);
};
// Firmenzertifikat ISO 27001: gilt nur, solange jemand im Team das Security-Zertifikat hat
export const hasIso = (C) => !!C.iso && hasCert(C, KRITIS.cert.staff);
const AUDIT_FINDINGS = ['Das Passwort stand auf einem Post-it am Serverschrank.', 'Der Notfallplan lag im Ordner „Später“.', 'Im Serverraum stand ein Wäscheständer.',
  'Die Prozessbeschreibung bestand aus einem Satz: „Machen wir halt.“', 'Die letzte Schulung war laut Liste im Jahr der Faxgeräte.'];
// ISO 9001: Kunden sind bei Patzern etwas nachsichtiger (weniger Stimmungsverlust)
const q9 = (C) => (C?.iso9 ? 0.75 : 1);
const kritisLock = (C, cu) => {
  const k = kritisOf(cu);
  if (!k || hasIso(C)) return '';
  const S = KRITIS.sectors[k], A = KRITIS.cert;
  return C.iso
    ? `${cu.name} gehört zur kritischen Infrastruktur (${S.name}). Dein ${A.name} ruht, weil niemand im Team mehr das ${CERTS[A.staff].name} hat.`
    : `${cu.name} gehört zur kritischen Infrastruktur (${S.name}) und arbeitet nur mit Firmen, die ${A.name} zertifiziert sind. Das Firmenzertifikat bekommst du über ein Audit (Bereich Firma).`;
};
const certFor = (s) => Object.keys(CERTS).find((k) => CERTS[k].gate?.includes(s));
// Wie viel Zertifikat jemand für ein Thema mitbringt (0 = nichts, höhere Stufen zählen mehr)
const certTier = (k) => { let n = 1, c = CERTS[k]; while (c?.need) { n++; c = CERTS[c.need]; } return n; };
const certPower = (e, s) => Math.max(0, ...(e.certs || []).filter((k) => CERTS[k]?.topics.includes(s)).map(certTier));
const certMs = (C, ms) => C.staff.some((e) => (e.certs || []).some((k) => CERTS[k]?.ms.includes(ms)));
// Kundenschulungen: eine Kursgruppe pro rund 12 Arbeitsplätze, große Kunden höchstens 10 Gruppen (Rest über Key-User)
const kursGroups = (cu) => Math.max(1, Math.min(10, Math.ceil((cu.seats ?? 6) / 12)));
const minTeam = (cu) => (sz(cu) >= 3 ? Math.floor(sz(cu)) - 1 : 0);
const payroll = (C) => C.staff.reduce((a, e) => a + e.sal, 0);
const stageOf = (C) => C.stage || 1;
const dailyCost = (C) => payroll(C) + BUILDINGS[stageOf(C)].rent + (C.branches?.length || 0) * BRANCH.rent;
export const maxStaff = (C) => BUILDINGS[stageOf(C)].max + (C.branches?.filter((b) => !b.until).length || 0) * BRANCH.max;
const contractsOf = (W, id) => Object.entries(W.contracts).filter(([, ct]) => ct.co === id);

export function value(C, W) {
  const rooms = Object.keys(C.rooms).reduce((a, r) => a + ROOMS[r].price * 0.5, 0)
    + BUILDINGS.slice(1, stageOf(C) + 1).reduce((a, b) => a + b.price * 0.6, 0) + (C.branches?.length || 0) * BRANCH.price * 0.6;
  const fees = W ? contractsOf(W, C.id).reduce((a, [, ct]) => a + ct.fee, 0) + msBy(W, C.id).reduce((a, [, , x]) => a + x.fee, 0) : 0;
  return Math.round(C.cash - (C.loan || 0) + rooms + C.rep * 20 + fees * 30);
}

// Spielkalender und Saisonzeiten
export const monthOf = (t) => Math.floor(t / 168) % 12;
const seasonsAt = (t) => SEASONS.filter((S) => S.months.includes(monthOf(t)));
const seasonHits = (S, cu) => (S.who.svc ? cu.services.includes(S.who.svc) : true) && (S.who.kind ? cu.kind === S.who.kind : true);
const seasonFor = (W, cu) => seasonsAt(W.t).find((S) => seasonHits(S, cu)) || null;
const currentEvent = (W) => (W.event && WORLD_EVENTS.find((e) => e.id === W.event.id)) || null;
// Gilt das Ereignis für diese Leistung in diesem Stadtteil? (s oder d dürfen fehlen)
function applies(ev, s, d) {
  if (!ev) return false;
  if (ev.district && d && ev.district !== d) return false;
  if (ev.services && s && !ev.services.includes(s)) return false;
  return true;
}
function eventFor(W, s, d) {
  const ev = currentEvent(W);
  return applies(ev, s, d) ? ev : null;
}

export function lockReason(C, W, T) {
  const sv = SERVICES[T.s], cu = customer(W, T.c), dd = DISTRICTS[cu.d];
  if (T.direct && T.direct !== C.id) return 'Der Kunde fragt gerade nur bei seinem Stammdienstleister an.';
  if (T.big) {
    if (C.lvl < 3) return 'Großaufträge gehen nur an etablierte Firmen (ab Stufe 3).';
    const fit = C.staff.filter((e) => SERVICES[T.s].roles.includes(e.role)).length, need = Math.min(5, 1 + T.big.n);
    if (fit < need) return `Für so viele Kunden auf einmal brauchst du mindestens ${need} Mitarbeiter als ${SERVICES[T.s].roles.map((r) => ROLES[r]).join(' oder ')} (du hast ${fit}).`;
  }
  if (cu.corp != null) {
    const K = CORPS[cu.corp];
    if (C.lvl < 4) return 'Konzerne arbeiten erst mit Firmen ab Stufe 4 zusammen.';
    if (!sv.contract && (C.refs?.industrie || 0) < 2) return `${K.name} will Referenzen aus dem Industriegebiet sehen (${C.refs?.industrie || 0} von 2 Projekten).`;
    if (!sv.contract && !hasCert(C, K.cert)) return `${K.name} arbeitet nur mit Firmen, die ${CERTS[K.cert].name} sind. Das Zertifikat macht jemand aus deinem Team über eine Schulung.`;
  }
  if (dd.lvl > C.lvl) return `Den Stadtteil ${dd.name} schaltest du mit Stufe ${dd.lvl} frei.`;
  if (sv.lvl > C.lvl) return `${sv.name} schaltest du mit Stufe ${sv.lvl} frei.`;
  if (sv.room && !C.rooms[sv.room]) return `Dafür brauchst du einen ${ROOMS[sv.room].name}.`;
  const kl = kritisLock(C, cu);
  if (kl) return kl;
  if (cu.d === 'dorf' && sv.lvl === 1 && C.lvl >= 4) return 'Kleine Aufträge im Dorf bleiben ab Stufe 4 den kleineren Firmen vorbehalten.';
  if (sv.contract) return '';
  const ref = REF_FROM[cu.d], have = C.refs?.[ref] || 0;
  if (ref && have < REF_NEED) return `Der Kunde will Referenzen aus dem Stadtteil ${DISTRICTS[ref].name} sehen (${have} von ${REF_NEED} Projekten).`;
  const cert = certFor(T.s);
  if (cert && !hasCert(C, cert)) return `Dafür will der Kunde einen ${CERTS[cert].name}. Das Zertifikat macht jemand aus deinem Team über eine Schulung (Bereich Team).`;
  const need = minTeam(cu), fit = C.staff.filter((e) => sv.roles.includes(e.role)).length;
  if (need > fit) return `Für einen Kunden dieser Größe brauchst du mindestens ${need} Mitarbeiter als ${sv.roles.map((r) => ROLES[r]).join(' oder ')} (du hast ${fit}).`;
  return '';
}

// ---------- Anfragen ----------

// Marktüblicher Wartungspreis pro Tag für einen Kunden (Vergleichsmaßstab, wird nie als Zahl angezeigt)
export function marketFee(cu) {
  const svs = cu.services.map((s) => SERVICES[s]).filter((x) => !x.contract);
  const mid = svs.reduce((a, x) => a + (x.bud[0] + x.bud[1]) / 2, 0) / Math.max(1, svs.length);
  return Math.max(10, Math.round((mid * (cu.corp != null ? CORP_FEE : 0.04) * (1 + (sz(cu) - 1) * 0.25) * (kritisOf(cu) ? KRITIS.fee : 1)) / 5) * 5);
}
// ---------- Managed Services ----------
// Laufende Zusatzdienste für Kunden (W.managed[kundenId][dienst] = { co, fee, sat, since }). Unabhängig vom Wartungsvertrag:
// Ein Kunde kann einzelne Dienste auch bei einer anderen Firma buchen.
export const msFee = (cu, s) => Math.max(3, Math.round(MANAGED[s].fee * msSize(cu, s)));
const msBy = (W, coId) => Object.entries(W.managed || {}).flatMap(([cid, m]) => Object.entries(m).filter(([, x]) => x.co === coId).map(([s, x]) => [Number(cid), s, x]));
const SECURITY = ['av', 'firewall', 'backup', 'awareness', 'patch'];
const tkRecent = (W, cu) => (cu.tk || 0) * Math.exp(-(W.t - (cu.tkT ?? W.t)) / 168); // Tickets der letzten Zeit, klingt nach etwa einer Woche ab
function msInterest(W, cu, s) {
  let v = MANAGED[s].need[cu.kind] ?? 0.35;
  const per = cu.persona;
  if (per === 'technikfan') v += 0.15;
  if (per === 'sparfuchs') v -= 0.15;
  if (per === 'misstrauisch') v -= 0.05;
  if (per === 'perfektionist' && ['docu', 'patch', 'backup'].includes(s)) v += 0.15;
  if (per === 'ungeduldig' && ['helpdesk', 'sla', 'patch'].includes(s)) v += 0.12;
  if (per === 'chaotisch' && ['docu', 'helpdesk'].includes(s)) v += 0.15;
  if (cu.scare > W.t && SECURITY.includes(s)) v += 0.3; // nach einem Angriff ist plötzlich Geld für Sicherheit da
  // Wer viel Ärger mit Störungen hatte, sieht den Nutzen von Betreuungsdiensten
  if (['patch', 'helpdesk', 'network', 'workplace', 'print', 'sla'].includes(s)) v += Math.min(0.2, tkRecent(W, cu) * 0.04);
  // Wer Tickets einzeln bezahlt, rechnet nach: Bei vielen Tickets lohnt sich die Flatrate
  if (s === 'helpdesk' && W.contracts[cu.id]) v += Math.min(0.15, tkRecent(W, cu) * 0.03);
  // Jeder weitere Dienst muss sich mehr lohnen: Das Budget ist nicht unbegrenzt
  v -= Object.keys(W.managed?.[cu.id] || {}).filter((x) => x !== s).length * 0.05;
  v += (DISTRICTS[cu.d].lvl - 1) * 0.05;
  return clamp(v, 0.05, 0.95);
}
export const interestText = (v) => (v >= 0.6 ? 'hot' : v >= 0.38 ? 'maybe' : 'low');
function msBlock(C, W, cu, s) {
  const M = own(MANAGED, s);
  if (!M) return 'Diesen Dienst gibt es nicht.';
  if (M.lvl > C.lvl) return `${M.name} schaltest du mit Stufe ${M.lvl} frei.`;
  if (DISTRICTS[cu.d].lvl > C.lvl) return `Den Stadtteil ${DISTRICTS[cu.d].name} schaltest du mit Stufe ${DISTRICTS[cu.d].lvl} frei.`;
  const kl = kritisLock(C, cu);
  if (kl) return kl;
  if (!C.staff.some((e) => M.roles.includes(e.role))) return `Dafür brauchst du jemanden als ${M.roles.map((r) => ROLES[r]).join(' oder ')}.`;
  const ct = W.contracts[cu.id];
  if (!ct) return 'Managed Services gibt es nur für Kunden mit Wartungsvertrag.';
  if (ct.co !== C.id && ct.sat >= 50) return 'Der Kunde ist mit seinem Dienstleister zufrieden und hört sich nichts an.';
  if (W.managed?.[cu.id]?.[s]?.co === C.id) return 'Den Dienst hat der Kunde schon bei dir.';
  if ((W.msOffers || []).some((O) => O.c === cu.id && O.s === s && O.co === C.id)) return 'Der Kunde überlegt noch.';
  if ((W.msCool?.[`${cu.id}:${s}:${C.id}`] || 0) > W.t) return 'Der Kunde hat gerade erst abgelehnt. Versuch es in ein paar Tagen wieder.';
  if ((W.msLost?.[`${cu.id}:${s}:${C.id}`] || 0) > W.t) return 'Der Kunde hat den Dienst bei dir gerade erst gekündigt. Gib ihm ein paar Tage.';
  if ((W.msEnded?.[`${cu.id}:${s}:${C.id}`] || 0) > W.t) return 'Du hast den Dienst dort gerade erst beendet. Der Kunde will davon erst mal nichts hören.';
  return '';
}
function msResolve(W, O) {
  const C = W.companies[O.co], cu = customer(W, O.c);
  if (!C || !cu) return;
  const ct = W.contracts[cu.id], cur = W.managed?.[cu.id]?.[O.s], M = MANAGED[O.s];
  const own = ct?.co === C.id, ratio = O.pct / 100, fee = Math.round((msFee(cu, O.s) * O.pct) / 100);
  const interest = msInterest(W, cu, O.s), sat = ct?.sat ?? 0;
  let chance;
  // Zufriedene Stammkunden vertrauen ihrem Dienstleister, buchen aber nur, was ihnen etwas bringt
  if (own && sat >= 60) chance = clamp(0.1 + interest * 1.05 + (sat - 60) / 200, 0.05, 0.95) * (O.pct <= fairPct(sat) ? 1 : clamp(1 - (O.pct - fairPct(sat)) / 40, 0.1, 1));
  else chance = interest * clamp(1.6 - ratio, 0.1, 1.1) * (own ? 0.6 + (sat - 40) / 100 : 0.45);
  if (O.pushy) chance *= 0.6;
  if (certMs(C, O.s)) chance *= 1.15;
  if (cur && cur.co !== C.id) chance *= (cur.fee > fee * 1.1 ? 1 : 0.4) * (cur.sat < 55 ? 1.3 : 0.6);
  if (rnd() < chance) {
    const H = cur && W.companies[cur.co];
    ((W.managed ||= {})[cu.id] ||= {})[O.s] = { co: C.id, fee, sat: 75, since: W.t }; AW.note(C, 'msSold');
    pop(W, cu.x, cu.y, 'star', M.name, C);
    clog(C, W, `${cu.name} bucht ${M.name} für ${eur(fee)} pro Tag.${spice(FLAVOR.msYes, 0.4)}`, 'ok');
    if (H && H !== C) clog(H, W, `${cu.name} hat ${M.name} gekündigt und bei ${C.name} gebucht.`, 'ko');
  } else {
    (W.msCool ||= {})[`${cu.id}:${O.s}:${C.id}`] = W.t + 72;
    const why = ratio > 1.15 ? 'Zu teuer, meint der Kunde.' : chance < 0.2 ? 'Der Kunde sieht dafür gerade keinen Bedarf.' : 'Der Kunde will es sich noch überlegen. Später vielleicht.';
    clog(C, W, `${cu.name} lehnt ${M.name} ab. ${why}${spice(FLAVOR.msNo, 0.4)}`, 'ko');
  }
}
// Wirkung der Dienste auf den Kunden
function msHas(W, cid, s) { return !!W.managed?.[cid]?.[s]; }
function msDisrupt(W, cid) { return (msHas(W, cid, 'patch') ? 0.45 : 1) * (msHas(W, cid, 'network') ? 0.75 : 1) * (msHas(W, cid, 'workplace') ? 0.8 : 1); }
function msSatBonus(W, cid) { return (msHas(W, cid, 'helpdesk') ? 0.25 : 0) + (msHas(W, cid, 'docu') ? 0.08 : 0) + (msHas(W, cid, 'm365') ? 0.1 : 0) + (msHas(W, cid, 'workplace') ? 0.25 : 0) + (msHas(W, cid, 'print') ? 0.06 : 0); }
// Cyberangriff auf einen Kunden: Schutzdienste wehren ihn ab, ein Backup begrenzt den Schaden
function cyberAttack(W, cu) {
  const cid = cu.id, ct = W.contracts[cid], H = ct && W.companies[ct.co];
  const shield = 1 - (msHas(W, cid, 'av') ? 0.5 : 1) * (msHas(W, cid, 'firewall') ? 0.6 : 1) * (msHas(W, cid, 'awareness') ? 0.7 : 1) * (msHas(W, cid, 'patch') ? 0.85 : 1);
  if (shield > 0 && rnd() < shield) {
    const best = ['av', 'firewall', 'awareness', 'patch'].map((s) => W.managed[cid][s]).find(Boolean);
    const P = best && W.companies[best.co];
    if (P) { P.rep += 3; best.sat = Math.min(100, best.sat + 10); clog(P, W, `Angriff abgewehrt: Bei ${cu.name} ist eine Schadsoftware an deinem Schutz gescheitert. Der Kunde ist beeindruckt.${spice(FLAVOR.msSaved, 0.5)}`, 'ok'); pop(W, cu.x, cu.y, 'star', 'Angriff abgewehrt', P); }
    if (ct) ct.sat = Math.min(100, ct.sat + 4);
    return;
  }
  cu.scare = W.t + 168;
  const backup = W.managed?.[cid]?.backup;
  if (backup) {
    const P = W.companies[backup.co];
    if (ct) ct.sat = Math.max(0, ct.sat - 6);
    if (P) { P.rep += 2; clog(P, W, `Ransomware bei ${cu.name}! Dank deines Managed Backup sind die Daten nach ein paar Stunden wieder da.`, 'ok'); pop(W, cu.x, cu.y, 'warn', 'Angriff, Backup rettet', P); }
  } else {
    if (ct) ct.sat = Math.max(0, ct.sat - 28 * q9(H));
    if (H) { H.rep = Math.max(0, H.rep - 6); clog(H, W, `Ransomware bei ${cu.name}: Alles verschlüsselt, kein Backup. Der Kunde ist am Boden und fragt, warum ihn niemand gewarnt hat. Für Sicherheit hat er jetzt ein offenes Ohr.`, 'ko'); pop(W, cu.x, cu.y, 'warn', 'Cyberangriff!', H); }
  }
  news(W, backup ? 'cyberSaved' : 'cyber', { c: cu.name });
}

// Stimmung statt Zahlen: Spieler bekommen nur einen Eindruck
// Ein Spruch des Kunden für die Kundenkarte. Wechselt alle paar Spielstunden, nicht bei jedem Abruf.
const MOOD_KEY = (sat) => (sat >= 80 ? 'great' : sat >= 62 ? 'good' : sat >= 48 ? 'meh' : sat >= 30 ? 'bad' : 'angry');
function customerQuote(W, cu, ct) {
  const slot = Math.floor(W.t / 8), seed = (cu.id * 7919 + slot * 104729) >>> 0;
  const own = PERSONAS[cu.persona]?.quotes || [];
  // Ist der Preis zu hoch, passt der Spruch zur Gesamtstimmung (Arbeit und Rechnung), nicht nur zur Zufriedenheit
  const pricey = ct.fee / marketFee(cu) >= 1.15;
  const list = pricey ? PRICE_QUOTES[ct.sat >= 62 ? 'happy' : 'unhappy'] : seed % 3 === 0 && own.length ? own : MOOD_QUOTES[MOOD_KEY(ct.sat)];
  return list[(seed >>> 2) % list.length];
}

export function moodOf(sat) {
  if (sat >= 80) return { icon: '😊', text: 'sehr zufrieden' };
  if (sat >= 62) return { icon: '🙂', text: 'zufrieden' };
  if (sat >= 48) return { icon: '😐', text: 'wirkt etwas unruhig' };
  if (sat >= 30) return { icon: '😟', text: 'unzufrieden' };
  return { icon: '😠', text: 'ist kurz davor zu kündigen' };
}
export function priceFeel(ratio) {
  if (ratio < 0.85) return 'findet den Preis sehr günstig';
  if (ratio < 1.02) return 'findet den Preis fair';
  if (ratio < 1.15) return 'findet den Preis etwas hoch';
  if (ratio < 1.3) return 'findet den Preis teuer';
  return 'findet den Preis viel zu teuer';
}
function motText(m) {
  if (m >= 80) return 'hoch motiviert';
  if (m >= 60) return 'gut gelaunt';
  if (m >= 40) return 'etwas genervt';
  if (m >= 25) return 'frustriert';
  return 'denkt an Kündigung';
}

// Wartungskunde holt Vergleichsangebote ein: alle dürfen bieten, der bisherige Dienstleister hat einen Bonus je nach Zufriedenheit
function retender(W, cu, ct) {
  const mf = marketFee(cu);
  const T = { id: nextId(W), c: cu.id, s: 'wartung', bud: mf * 30, start: W.t, end: W.t + ri(8, 14), bids: {}, incumbent: ct.co, market: mf };
  const H = W.companies[ct.co];
  T.bids[ct.co] = { pct: clamp(Math.round((ct.fee / mf) * 20) * 5, 60, 150), keep: true };
  W.tenders.push(T);
  ct.reviewAfter = W.t + 72;
  clog(H, W, `${cu.name} holt Vergleichsangebote für die Wartung ein. Du bist mit deinem aktuellen Preis dabei. Unter Anfragen kannst du nachbessern.`, 'ask');
  pop(W, cu.x, cu.y, 'warn', 'Sucht Angebote', H);
  news(W, 'seek', { c: cu.name });
}

function newTender(W, cu, s) {
  // Meist kleinere Aufträge, die zur Freischaltstufe des Stadtteils passen, ab und zu größere
  const basic = cu.services.filter((x) => SERVICES[x].lvl <= DISTRICTS[cu.d].lvl);
  s = s || (basic.length && rnd() < 0.65 ? pick(basic) : pick(cu.services));
  const sv = SERVICES[s];
  const ev = eventFor(W, s, cu.d);
  const groups = sv.kurs ? kursGroups(cu) : 0;
  const kr = kritisOf(cu);
  const mult = (ev?.budget || 1) * (groups || 1 + (sz(cu) - 1) * 0.25) * (kr ? KRITIS.budget : 1);
  const T = { id: nextId(W), c: cu.id, s, ...(groups ? { groups } : {}), bud: Math.round((ri(sv.bud[0], sv.bud[1]) * mult) / 50) * 50, start: W.t, end: W.t + (cu.corp != null ? ri(18, 30) : ri(4, 10)), bids: {} };
  if (kr) T.kritis = kr;
  if (cu.corp != null) { T.corp = true; worldLog(W, `${CORPS[cu.corp].icon} ${cu.name} sucht einen Partner: ${sv.name}. Das wird groß.`); }
  if (cu.kind === 'stadium') worldLog(W, `${STADIUM.icon} ${fill(variant(W, 'stadium', STADIUM.lines), { s: sv.name })}`);
  if (cu.kind === 'airport') worldLog(W, `${AIRPORT.icon} ${fill(variant(W, 'airport', AIRPORT.lines), { s: sv.name })}`);
  // Zufriedene Stammkunden fragen zuerst nur bei ihrem Dienstleister an
  const ct = W.contracts[cu.id], H = ct && W.companies[ct.co];
  if (H && ct.sat >= DIRECT_SAT && !lockReason(H, W, T) && H.cash >= -2000) {
    T.direct = H.id; T.end = W.t + ri(6, 12);
    if (!H.bot) clog(H, W, `Stammkunde ${cu.name} fragt direkt bei dir an: ${sv.name}. Die Konkurrenz bekommt davon nichts mit, solange dein Angebot fair ist.${spice(FLAVOR.direct, 0.35)}`, 'ask');
    pop(W, cu.x, cu.y, 'bid', 'Fragt direkt an', H, true);
  } else if (!ct && cu.corp == null && !special(cu)) {
    // Mundpropaganda: Ein sehr zufriedener Nachbar empfiehlt seinen Dienstleister
    const tip = referral(W, cu, T);
    if (tip) {
      const [N, R] = tip;
      T.direct = R.id; T.tip = N.id; T.end = W.t + ri(6, 12);
      if (!R.bot) clog(R, W, `${N.name} hat dich bei ${cu.name} empfohlen. ${cu.name} fragt direkt bei dir an: ${sv.name}.${spice(FLAVOR.referral, 0.5, { c: N.name })}`, 'ask');
      fx(W, { type: 'pop', x: N.x, y: N.y, to: [cu.x, cu.y], icon: 'tip', text: 'Empfiehlt dich', color: R.color, firm: R.id });
      AW.note(R, 'tip');
    }
  }
  W.tenders.push(T);
  return T;
}

// Nachbar in der Nähe (gleicher Stadtteil, höchstens 5 Felder) mit sehr zufriedenem Wartungsvertrag
const TIP_SAT = 70; // Vertrauensvorschuss durch die Empfehlung
const REFERRAL_SAT = 85, REFERRAL_CHANCE = 0.35, REFERRAL_DIST = 5;
function referral(W, cu, T) {
  if (rnd() > REFERRAL_CHANCE) return null;
  const fans = W.customers.filter((n) => n !== cu && n.d === cu.d && Math.abs(n.x - cu.x) + Math.abs(n.y - cu.y) <= REFERRAL_DIST
    && W.contracts[n.id]?.sat >= REFERRAL_SAT && W.companies[W.contracts[n.id].co]);
  const N = pick(fans);
  const R = N && W.companies[W.contracts[N.id].co];
  return R && !lockReason(R, W, T) && R.cash >= -2000 ? [N, R] : null;
}

// Erzrivale: die Firma, die einem am häufigsten Aufträge wegschnappt (ab 3 Mal)
const RIVAL_MIN = 3;
export function archRival(W, C) {
  let best = null, n = RIVAL_MIN - 1;
  for (const [id, k] of Object.entries(C.riv || {})) if (k > n && W.companies[id]) { best = W.companies[id]; n = k; }
  return best;
}
function noteRivals(W, WC, losers, cu) {
  for (const L of losers) {
    if (L.bot) continue;
    const before = archRival(W, L);
    (L.riv ||= {})[WC.id] = (L.riv[WC.id] || 0) + 1;
    const now = archRival(W, L);
    if (now && now !== before) clog(L, W, `⚔️ ${now.name} hat dir jetzt schon ${L.riv[now.id]} Aufträge weggeschnappt und ist ab sofort dein Erzrivale.${spice(FLAVOR.rivalNew, 0.6, { r: now.name })}`, 'ko');
  }
  if (WC.bot) return;
  const R = archRival(W, WC);
  if (R && losers.includes(R)) {
    AW.note(WC, 'beatRival');
    if (rnd() < 0.6) clog(WC, W, `⚔️ ${cu.name} ging an dich, nicht an deinen Erzrivalen ${R.name}.${spice(FLAVOR.rivalBeat, 0.6, { r: R.name })}`, 'ok');
  }
}

function score(W, C, T) {
  const cu = customer(W, T.c), sv = SERVICES[T.s], b = T.bids[C.id];
  // Kundencharakter verschiebt die Gewichtung ein wenig (Sparfuchs schaut mehr auf den Preis usw.)
  const w = { ...DISTRICTS[cu.d].w };
  for (const [k, v] of Object.entries(PERSONAS[cu.persona]?.w || {})) w[k] = Math.max(0.02, (w[k] || 0) + v);
  // Preis: Große Unterschiede zählen, kleine merken Kunden kaum (abnehmender Ertrag, keine Strafe für billige Angebote)
  const p = Math.pow(clamp(1 - (b.pct - 60) / 60, 0, 1), 0.4);
  const fit = C.staff.filter((e) => sv.roles.includes(e.role) && !(e.sickUntil > W.t));
  const q = (fit.length ? Math.max(...fit.map((e) => e.skill)) / 10 : 0.1) + Math.min(0.15, 0.05 * Math.max(0, ...C.staff.map((e) => certPower(e, T.s))));
  const z = freeStaff(C, W, sv.roles).length ? 1 : 0.2;
  const r = C.rep / (C.rep + 300);
  const near = C.d === cu.d || C.branches?.some((b) => b.d === cu.d && !b.until) ? 0.08 : 0;
  const sales = (C.rooms.vertrieb ? 0.04 : 0) + BUILDINGS[stageOf(C)].bonus;
  // Abnehmender Ertrag: viele eigene Projekte im selben Stadtteil verschlechtern den Score
  const load = C.projects.length * 0.07 + C.projects.filter((P) => customer(W, P.c)?.d === cu.d).length * 0.03;
  // Kunden entscheiden nicht ganz rational: etwas Zufall gibt auch Außenseitern eine Chance
  let total = w.p * p + w.q * q + w.r * r + w.z * z + near + sales - load + rnd() * 0.08;
  if (C.done < 3) total += 0.06; // Neue Gesichter: Kunden geben Neulingen gern eine Chance
  if (T.wasDirect === C.id) total += 0.04; // kennt den Kunden schon
  if (T.incumbent === C.id) { const ct = W.contracts[T.c]; total += 0.06 + ((ct?.sat ?? 50) - 50) / 250; } // Bestandskunde: Zufriedenheit zählt
  return { id: C.id, p, q, r, z, total };
}

// Einkaufspreis für Hardware und Lizenzen: größere Firmen bekommen bessere Konditionen
export function materialCost(C, T, W) {
  const ev = W && T.c ? eventFor(W, T.s, customer(W, T.c)?.d) : null;
  return Math.round(T.bud * (SERVICES[T.s].mat || 0) * 0.85 * (1 - 0.04 * (C.lvl - 1)) * (ev?.mat || 1) / 10) * 10;
}

const FACTOR = { p: 'Preis', q: 'Team', r: 'Ruf', z: 'Zeit (alle passenden Leute beschäftigt)' };

const CARE = {
  visit: { name: 'Kundentermin', sat: 8, trip: true, cost: (cu) => 20 + sz(cu) * 10, likes: 'misstrauisch', dislikes: 'ungeduldig' },
  talk: { name: 'Jahresgespräch', sat: 5, trip: true, cost: () => 0, likes: 'perfektionist', dislikes: 'chaotisch' },
  gift: { name: 'Kleine Aufmerksamkeit', sat: 6, trip: false, cost: (cu) => 15 + sz(cu) * 10, likes: 'sparfuchs', dislikes: 'perfektionist' },
};
// Zufälliger Satz, ohne die zuletzt gelesenen zu wiederholen
function careLine(C, kind) {
  const all = CARE_LINES[kind], seen = ((C.careSeen ||= {})[kind] ||= []);
  const i = pick(all.map((_, j) => j).filter((j) => !seen.includes(j)));
  seen.push(i); if (seen.length > Math.floor(all.length * 0.6)) seen.shift();
  return all[i];
}
// Kundenpflege: wer lange nichts von sich hören lässt, kann den Kunden nicht mehr ganz glücklich halten
const careCap = (W, ct) => clamp(100 - (Math.max(0, W.t - (ct.care ?? ct.since) - CARE_GRACE) / 24) * CARE_DROP, CARE_MIN, 100);
export const careText = (W, ct) => { const d = W.t - (ct.care ?? ct.since); return d < 96 ? null : d < CARE_GRACE ? 'Ihr habt euch eine Weile nicht gesehen.' : careCap(W, ct) > 70 ? 'Der Kunde hat lange nichts von dir gehört.' : 'Der Kunde fühlt sich vernachlässigt.'; };
const fairText = (sat) => (sat >= 80 ? 'Der Kunde vertraut dir, ein kleiner Aufschlag ist drin.' : sat >= 65 ? 'Ein fairer Preis reicht, dann sagt der Kunde fast sicher ja.' : 'Der Kunde schaut genau auf den Preis.');
// Wie viel Aufschlag ein Stammkunde noch als fair empfindet (zufriedenere Kunden schauen weniger aufs Geld)
const fairPct = (sat) => 100 + Math.max(0, sat - DIRECT_SAT) / 3;
// Direktanfrage am Fristende: fairer Preis wird fast immer angenommen, sonst fragt der Kunde alle
function resolveDirect(W, T) {
  const cu = customer(W, T.c), H = W.companies[T.direct], ct = W.contracts[T.c], b = H && T.bids[H.id];
  const sat = ct && ct.co === H?.id ? ct.sat : T.tip ? TIP_SAT : 0, fair = fairPct(sat);
  const yes = b && sat >= DIRECT_SAT - 10 && rnd() < (b.pct <= fair ? 0.95 : clamp(0.95 - (b.pct - fair) / 12, 0.05, 0.9));
  if (yes) { T.bids = { [H.id]: b }; T.direct = null; T.wasDirect = H.id; return resolveTender(W, T); }
  T.direct = null; T.wasDirect = H?.id ?? null; T.end = W.t + ri(4, 8);
  if (H && !H.bot) clog(H, W, b ? `${cu.name} findet dein Angebot zu teuer und fragt jetzt auch bei der Konkurrenz an. Dein Angebot bleibt im Rennen.` : `${cu.name} hat von dir kein Angebot bekommen und fragt jetzt überall an.`, 'ko');
  if (ct) ct.sat = Math.max(0, ct.sat - (b ? 3 : 6));
  news(W, 'job', { c: cu.name, s: SERVICES[T.s].name });
}

function resolveTender(W, T) {
  if (T.direct) return resolveDirect(W, T);
  W.tenders = W.tenders.filter((x) => x !== T);
  const cu = customer(W, T.c), sv = SERVICES[T.s];
  const ids = Object.keys(T.bids).filter((id) => {
    const F = W.companies[id];
    if (!F) return false;
    const why = !T.bids[id].keep && lockReason(F, W, T);
    if (why && !F.bot) clog(F, W, `Dein Angebot für ${cu.name} zählt nicht mehr: ${why}`, 'ko');
    return !why;
  });
  if (!ids.length) return;
  const sc = ids.map((id) => score(W, W.companies[id], T)).sort((a, b) => b.total - a.total);
  const win = sc[0], WC = W.companies[win.id];
  AW.note(WC, 'won'); for (const x of sc.slice(1)) AW.note(W.companies[x.id], 'lost');
  noteRivals(W, WC, sc.slice(1).map((x) => W.companies[x.id]), cu);
  if (SERVICES[T.s].contract) return resolveContractTender(W, T, sc);
  const price = Math.round((T.bud * T.bids[win.id].pct) / 1000) * 10;
  const ev = eventFor(W, T.s, cu.d);
  const work = sv.work * WORK_FACTOR * (ev?.work || 1) * (T.groups || 1 + (sz(cu) - 1) * 0.3) * (T.big ? T.big.n * 0.8 : 1);
  const P = { id: nextId(W), c: T.c, s: T.s, price, work, done: 0, due: W.t + work * 1.4 + 4, late: false, start: W.t, ...(T.big ? { big: T.big } : {}) };
  WC.projects.push(P);
  if (!WC.firstWin) { WC.firstWin = true; chron(WC, W, '🤝', `Erster Auftrag: ${sv.name} für ${cu.name}`); }
  else if (price > (WC.bestJob || 0) && price >= 5000) chron(WC, W, '💰', `Größter Auftrag bisher: ${sv.name} für ${cu.name} (${eur(price)})`);
  WC.bestJob = Math.max(WC.bestJob || 0, price);
  W.lastWinner[T.c] = WC.id;
  W.busyUntil[T.c] = P.due + 2;
  if (T.big) { AW.note(WC, 'bigWon'); for (const id of T.big.cs) W.busyUntil[id] = P.due + 2; news(W, 'bigWon', { i: T.big.icon, f: WC.name, t: T.big.title, s: sv.name }); }
  const mat = materialCost(WC, T, W);
  P.mat = mat;
  book(WC, 'proj', price * 0.3); book(WC, 'mat', -mat); WC.earned += price * 0.3; WC.matSpent = (WC.matSpent || 0) + mat;
  clog(WC, W, `Gewonnen: ${sv.name} für ${cu.name} (${eur(price)}). 30 % Anzahlung erhalten${mat ? `, Hardware und Lizenzen für ${eur(mat)} eingekauft` : ''}.${spice(FLAVOR.won, 0.45)}`, 'ok');
  pop(W, cu.x, cu.y, 'win', `${WC.name}: ${eur(price)}`, WC);
  trip(W, WC, cu, 'project');
  planStaff(WC, W, true);
  const w = DISTRICTS[cu.d].w;
  for (const s of sc.slice(1)) {
    const C = W.companies[s.id];
    let worst = 'p', gap = -9;
    for (const k of 'pqrz') { const g = (win[k] - s[k]) * w[k]; if (g > gap) { gap = g; worst = k; } }
    pop(W, cu.x, cu.y, 'lose', 'Verloren', C, true);
    clog(C, W, `Verloren: ${sv.name} für ${cu.name} ging an ${WC.name}. ${win.total - s.total < 0.05 ? 'Das war knapp.' : win.total - s.total < 0.15 ? 'Du warst nicht weit weg.' : 'Da fehlte einiges.'} Am meisten hakte es beim ${FACTOR[worst]}.${spice(FLAVOR.lost, 0.3)}`, 'ko');
  }
}

function resolveContractTender(W, T, sc) {
  const cu = customer(W, T.c), WC = W.companies[sc[0].id], fee = Math.round((T.market * T.bids[WC.id].pct) / 100);
  const old = W.contracts[T.c], H = old && W.companies[old.co];
  W.busyUntil[T.c] = W.t + ri(4, 10);
  if (H && H === WC) {
    old.fee = fee; old.sat = Math.min(100, old.sat + 8); old.reviewAfter = W.t + 96; old.care = W.t;
    clog(WC, W, `${cu.name} bleibt bei dir. Neuer Wartungspreis: ${eur(fee)} pro Tag.`, 'ok');
    pop(W, cu.x, cu.y, 'done', 'Bleibt', WC);
  } else {
    W.contracts[T.c] = { co: WC.id, fee, sat: 75, since: W.t, reviewAfter: W.t + 96 };
    AW.note(WC, 'ctNew'); if (cu.services.includes('datev')) AW.note(WC, 'ctKanzlei');
    W.lastWinner[T.c] = WC.id;
    clog(WC, W, `Neuer Wartungskunde: ${cu.name} wechselt zu dir (${eur(fee)} pro Tag).${spice(FLAVOR.contractNew, 0.4)}`, 'ok');
    pop(W, cu.x, cu.y, 'switch', `Wechselt zu ${WC.name}`, WC);
    if (H) { clog(H, W, `${cu.name} hat sich für ${WC.name} entschieden. Der Wartungsvertrag ist weg.${spice(FLAVOR.contractLost, 0.4)}`, 'ko'); news(W, 'switch', { c: cu.name, f: H.name, g: WC.name }); }
  }
  for (const s of sc.slice(1)) if (W.companies[s.id] !== H) clog(W.companies[s.id], W, `${cu.name} hat sich bei der Wartung für ${WC.name} entschieden.`, 'ko');
}

function placeBid(W, C, T, pct) {
  const why = lockReason(C, W, T);
  if (why) throw new GameError(why);
  if (C.cash < -2000) throw new GameError('In der Notverwaltung kannst du keine Angebote abgeben.');
  pct = clamp(Math.round(Number(pct) / 5) * 5, 60, SERVICES[T.s].contract ? 150 : 120);
  if (!Number.isFinite(pct)) throw new GameError('Ungültiger Preis');
  const isNew = !T.bids[C.id];
  T.bids[C.id] = { pct };
  if (isNew) { const cu = customer(W, T.c); pop(W, cu.x, cu.y, 'bid', `Angebot ${pct} %`, C, true); }
}

// ---------- Projekte und Mitarbeiter ----------

// Automatische Einteilung (Richtlinie): Jeder soll dort arbeiten, wo er am meisten schafft.
// - Passende Leute zuerst, die besten (nach dem, was die Firma über sie weiß) auf die dringendsten Projekte.
// - Fachfremde springen nur ein, wenn sonst niemand passt, bald niemand frei wird oder der Termin wackelt.
// - Wird jemand Passendes frei, löst er fachfremde Aushilfen ab. Von Hand eingeteilte Leute bleiben, wo sie sind.
// - Der Servicedesk bleibt bei den Tickets (von Hand geht es weiter).
const fits = (e, P) => SERVICES[P.s].roles.includes(e.role);
const pace = (e, P) => (fits(e, P) ? 1 : 0.5) * (0.6 + shownLevel(e) * 0.12) * (1 + 0.1 * certPower(e, P.s));
function planStaff(C, W, quiet) {
  if (!C.pol.autoAssign) return;
  const projs = C.projects.filter((P) => P.done < P.work).sort((a, b) => a.due - b.due);
  if (!projs.length) return;
  const team = (P) => C.staff.filter((e) => e.pid === P.id && !(e.sickUntil > W.t));
  const rate = (P) => team(P).reduce((a, e) => a + pace(e, P), 0);
  // Wer gerade an einem Ticket sitzt, macht es erst fertig
  const free = () => C.staff.filter((e) => autoFree(e, W) && e.role !== 'desk' && !onTicketHold(e, C, W) && !holdsTicket(e, W));
  const best = (list, P) => list.sort((a, b) => pace(b, P) - pace(a, P))[0];
  const notes = [];
  const put = (e, P, out) => { e.pid = P.id; e.auto = true; notes.push(out ? `${e.name} löst ${out.name} bei ${customer(W, P.c).name} ab` : `${e.name} arbeitet jetzt an ${customer(W, P.c).name}`); };
  // 1. Passende freie Leute lösen fachfremde Aushilfen ab
  for (const P of projs) for (const e of team(P)) {
    if (!e.auto || fits(e, P)) continue;
    const f = best(free().filter((x) => fits(x, P)), P);
    if (f) { e.pid = 0; e.auto = false; put(f, P, e); }
  }
  // 2. Wer fachfremd aushilft, wechselt zu einem Projekt aus seinem Fach, wenn dort noch Leute fehlen
  for (const P of projs) {
    const size = P.big ? 4 : P.work > 20 ? 3 : 2;
    for (const Q of projs) {
      if (Q === P) continue;
      for (const e of team(Q)) {
        if (team(P).length >= size) break;
        if (!e.auto || fits(e, Q) || !fits(e, P)) continue;
        e.pid = P.id; notes.push(`${e.name} wechselt zu ${customer(W, P.c).name}, das passt besser`);
      }
    }
  }
  // 3. Projekte nach Dringlichkeit besetzen
  for (const P of projs) {
    const size = P.big ? 4 : P.work > 20 ? 3 : 2;
    while (team(P).length < size) {
      const left = P.work - P.done, hours = P.due - W.t;
      let f = best(free().filter((x) => fits(x, P)), P);
      if (!f) {
        const r = rate(P);
        const atRisk = r ? left / r > hours : true;
        if (team(P).length && !atRisk) break; // läuft, keine Not für Fachfremde
        // Wird jemand Passendes bald frei und reicht die Zeit dann noch, lieber warten
        const soon = C.projects.some((Q) => Q !== P && team(Q).some((x) => fits(x, P)) && (Q.work - Q.done) / Math.max(0.1, rate(Q)) < 6);
        const typical = 0.6 + 4 * 0.12;
        if (soon && left / typical + 6 < hours) break;
        f = best(free(), P);
      }
      if (!f) break;
      put(f, P);
    }
  }
  if (notes.length && !quiet && !C.bot) clog(C, W, `Richtlinie: ${notes.join(', ')}.`, 'auto');
}

function finishProject(C, W, P) {
  const sv = SERVICES[P.s], cu = customer(W, P.c), team = C.staff.filter((e) => e.pid === P.id);
  const qual = team.length ? team.reduce((a, e) => a + e.skill, 0) / team.length / 10 : 0.3;
  // Kundenflüsterer und Perfektionisten im Team: der Kunde ist hinterher zufriedener
  const charm = team.some((e) => e.trait === 'fluesterer' || e.trait === 'perfektionist') ? 10 : 0;
  const gain = Math.round(sv.rep * (0.6 + qual) * (P.late ? 0.4 : 1));
  const rest = P.price * (P.late ? 0.7 - LATE_CUT : 0.7); // Verspätung: der Kunde behält einen Teil ein
  book(C, 'proj', rest); C.earned += rest; C.rep += gain; C.done++;
  W.boom = (W.boom || 0) + 1; // die Stadt wächst mit der Arbeit aller Firmen
  if (cu.kind === 'school' || P.big?.id === 'schule') AW.note(C, 'doneSchool');
  (C.refs ||= {})[cu.d] = (C.refs[cu.d] || 0) + (P.big ? Math.min(3, P.big.n) : 1); // Referenz für größere Kunden
  team.forEach((e) => { e.pid = 0; e.mot = Math.min(100, e.mot + 5); });
  C.projects = C.projects.filter((x) => x !== P);
  W.busyUntil[P.c] = W.t + ri(2, 6);
  const old = W.contracts[P.c], fee = Math.round(P.price * (cu.corp != null ? CORP_FEE : 0.04));
  if (!old || old.co !== C.id) {
    W.contracts[P.c] = { co: C.id, fee, sat: (P.late ? 55 : 80) + charm, since: W.t };
    const nCt = contractsOf(W, C.id).length;
    if ([1, 10, 25, 50].includes(nCt) && nCt > (C.ctMile || 0)) { C.ctMile = nCt; chron(C, W, '📄', nCt === 1 ? `Erster Wartungsvertrag: ${cu.name}` : `${nCt} Wartungskunden`); }
    if (cu.corp != null) chron(C, W, '🏢', `Konzern als Kunde gewonnen: ${cu.name}`);
    AW.note(C, 'ctNew'); if (cu.services.includes('datev')) AW.note(C, 'ctKanzlei'); if (cu.corp != null) AW.note(C, 'corpWon');
    const prev = old && W.companies[old.co];
    clog(C, W, `${cu.name} schließt einen Wartungsvertrag ab: +${eur(fee)} pro Tag${prev ? `, vorher bei ${prev.name}` : ''}.${spice(FLAVOR.contractNew, 0.35)}`, 'ok');
    if (prev) {
      YR.noteFlop(prev, W, old.fee * 30, `${cu.name} ist zu ${C.name} gewechselt.`);
      clog(prev, W, `${cu.name} hat den Wartungsvertrag gekündigt und ist zu ${C.name} gewechselt.${spice(FLAVOR.contractLost, 0.4)}`, 'ko');
      pop(W, cu.x, cu.y, 'warn', `Wechselt zu ${C.name}`, prev);
      news(W, 'takeover', { g: C.name, c: cu.name, f: prev.name });
    }
  } else {
    old.fee = Math.max(old.fee, fee); old.sat = Math.min(100, old.sat + (P.late ? 0 : 15) + charm); old.care = W.t; // ein Projekt vor Ort zählt als Kontakt
  }
  pop(W, cu.x, cu.y, 'done', 'Fertig', C);
  pop(W, C.x, C.y, 'money', `+${eur(rest)}`, C, true);
  msFromProject(C, W, cu, sv);
  clog(C, W, `Fertig: ${sv.name} für ${cu.name}. Restzahlung ${eur(rest)}${P.late ? ' (der Kunde behält wegen der Verspätung etwas ein)' : ''}, der Ruf steigt${P.late ? ' nur ein bisschen' : ''}.${spice(FLAVOR.done, 0.55)}`, 'ok');
}

// Was ein Projekt einrichtet, betreut die Firma danach als Managed Service weiter (z. B. Backup → Managed Backup)
function msFromProject(C, W, cu, sv) {
  const got = [], later = [];
  for (const s of sv.ms || []) {
    const M = MANAGED[s], cur = W.managed?.[cu.id]?.[s];
    if (!M || cur?.co === C.id) continue;
    if (got.length) break; // höchstens ein Dienst pro Projekt
    if (M.lvl > C.lvl || !C.staff.some((e) => M.roles.includes(e.role))) { later.push(M.name); continue; }
    const H = cur && W.companies[cur.co], fee = msFee(cu, s);
    ((W.managed ||= {})[cu.id] ||= {})[s] = { co: C.id, fee, sat: 80, since: W.t }; AW.note(C, 'msSold');
    if (H && H !== C) clog(H, W, `${cu.name} hat ${M.name} gekündigt: ${C.name} hat das neu eingerichtet und betreut es jetzt.`, 'ko');
    got.push(`${M.icon} ${M.name} (${eur(fee)} pro Tag)`);
  }
  if (got.length) clog(C, W, `${cu.name}: Was ihr eingerichtet habt, betreut ihr jetzt weiter. Neu im Vertrag: ${got.join(', ')}.`, 'ok');
  else if (later.length && !C.bot) clog(C, W, `${cu.name} hätte ${later.join(' und ')} gern gleich mit dazu gehabt. Dafür fehlt dir noch die Stufe oder die passende Person.`);
}
function checkLevel(C, W) {
  const fees = contractsOf(W, C.id).length;
  let nl = C.lvl;
  if (C.lvl === 1 && C.rep >= 100 && C.done >= 5) nl = 2;
  else if (C.lvl === 2 && C.rep >= 400 && C.earned >= 20000) nl = 3;
  else if (C.lvl === 3 && C.rep >= 1200 && fees >= 8) nl = 4;
  else if (C.lvl === 4 && C.rep >= 3000 && value(C, W) >= 1000000) nl = 5;
  if (nl > C.lvl) {
    C.lvl = nl;
    const unlocked = Object.values(DISTRICTS).filter((d) => d.lvl === nl).map((d) => d.name);
    const sv = Object.values(SERVICES).filter((s) => s.lvl === nl && !s.venue && !s.corp).map((s) => s.name);
    const nb = BUILDINGS.find((b) => b && b.lvl === nl);
    const parts = [];
    if (unlocked.length) parts.push(`Neuer Stadtteil: ${unlocked.join(', ')}.`);
    if (sv.length) parts.push(`Neue Leistungen: ${sv.join(', ')}.`);
    if (nb) parts.push(`Du kannst deinen Firmensitz jetzt ${nb.zu} ${nb.name} ausbauen (Tab Firma).`);
    if (nl === BRANCH.lvl) parts.push('Außerdem kannst du Niederlassungen in anderen Stadtteilen eröffnen.');
    chron(C, W, '⭐', `Aufgestiegen zu Stufe ${nl}: ${LEVELS[nl].name}`);
    clog(C, W, `Aufgestiegen: ${LEVELS[nl].name}! ${parts.join(' ')}${spice(FLAVOR.levelUp, 0.6)}`, 'ok');
    news(W, 'level', { f: C.name, l: LEVELS[nl].name });
    pop(W, C.x, C.y, 'star', LEVELS[nl].name, C);
  }
}

function hire(C, W, a) {
  if (C.staff.length >= maxStaff(C)) throw new GameError('Dein Büro ist voll. Bau deinen Firmensitz aus, um mehr Leute einzustellen.');
  if (C.cash < 0) throw new GameError('Mit negativem Kontostand kannst du niemanden einstellen.');
  if (C.bridge) throw new GameError('Solange der Überbrückungskredit läuft, stellt die Bank keine neuen Gehälter frei.');
  W.apps = W.apps.filter((x) => x !== a);
  const e = { ...a, pid: 0, mot: 85 };
  delete e.until;
  C.staff.push(e);
  e.worked = 0; e.hiredAt = W.t;
  if (!C.firstHire) { C.firstHire = true; chron(C, W, '👋', `Erste Einstellung: ${e.name}`); }
  if (e.boom?.co === C.id) { if (e.boom.skill) e.worked = 24; if (e.boom.trait) e.traitKnown = true; }
  delete e.boom;
  pop(W, C.x, C.y, 'hire', e.name, C);
  AW.note(C, 'hire');
  clog(C, W, `${e.name} (${ROLES[e.role]}, ${knownSkill(e).text}) ist neu im Team. In den ersten 48 Spielstunden ist Probezeit: Kündigen kostet dann keine Abfindung.${spice(FLAVOR.hire, 0.4)}`, 'ok');
  return e;
}

// Ein Katastrophen-Mitarbeiter richtet beim Kunden Schaden an
function incident(C, W, e, P) {
  const cu = customer(W, P.c), I = pick(INCIDENTS);
  const cost = Math.round((I.cost || 0) + (I.costShare || 0) * P.price);
  book(C, 'schad', -cost);
  YR.noteFlop(C, W, cost + I.rep * 50, `${fill(I.text, { n: e.name, c: cu.name })}`);
  C.rep = Math.max(0, C.rep - I.rep);
  const ct = W.contracts[P.c];
  if (ct && ct.co === C.id) ct.sat = Math.max(0, ct.sat - I.sat * q9(C));
  if (I.reset) P.done = 0;
  P.trouble = (P.trouble || 0) + 1;
  pop(W, cu.x, cu.y, 'warn', 'Ärger beim Kunden!', C);
  AW.note(C, 'incident');
  const first = !e.traitKnown;
  e.traitKnown = true;
  clog(C, W, `${fill(I.text, { n: e.name, c: cu.name })} Der Ruf leidet${cost ? `, Schaden ${eur(cost)}` : ''}.${first ? ` Mit ${e.name} stimmt etwas nicht. Überleg dir, ob du ${e.name} behalten willst.` : ''}`, 'ko');
  if (I.rep >= 20) news(W, 'trouble', { c: cu.name, f: C.name });
}

function certLoss(C, W, e) {
  const lost = (e.certs || []).filter((k) => !hasCert(C, k));
  if (lost.length && !C.bot) clog(C, W, `Mit ${e.name} ist auch das Zertifikat weg: ${lost.map((k) => CERTS[k].name).join(', ')}.`, 'ko');
  if (C.iso && lost.includes(KRITIS.cert.staff) && !C.bot) clog(C, W, `Damit ruht auch dein ${KRITIS.cert.name}: Kunden aus der kritischen Infrastruktur nehmen erst wieder Angebote an, wenn jemand im Team das ${CERTS[KRITIS.cert.staff].name} hat.`, 'ko');
}
function leave(C, W, e, why) {
  C.staff = C.staff.filter((x) => x !== e);
  if (e.plan) book(C, 'schul', e.plan.cost); // vorgemerkte Schulung wird erstattet
  certLoss(C, W, e);
  const a = { ...e, pid: 0, mot: 70, until: W.t + 36, traitKnown: false, worked: 0, note: cvNote(W, e.trait, e.role) };
  delete a.sickUntil; delete a.trainUntil; delete a.trainCert; delete a.busyUntil; delete a.lowSince; delete a.hiredAt; delete a.plan;
  W.apps.push(a); // landet auf dem Arbeitsmarkt, andere Firmen können zugreifen
  rememberAlumnus(C, W, e);
  pop(W, C.x, C.y, 'quit', e.name, C);
  clog(C, W, `${why}${spice(FLAVOR.quit, 0.35)}`, 'ko');
}

// Bumerang: Wer gegangen ist, bewirbt sich manchmal ein paar Spieltage später wieder.
// Die alte Firma weiß dann schon, was die Person kann.
const ALUMNI_MAX = 40;
function rememberAlumnus(C, W, e) {
  if (C.bot || rnd() > 0.5) return;
  const p = { ...e };
  for (const k of ['pid', 'sickUntil', 'trainUntil', 'trainCert', 'busyUntil', 'lowSince', 'hiredAt', 'plan', 'auto', 'ticketHold', 'askedAt', 'until', 'note', 'boom', 'worked', 'traitKnown']) delete p[k];
  (W.alumni ||= []).push({ p, co: C.id, coName: C.name, knew: { skill: e.worked == null || e.worked >= 24, trait: !!e.traitKnown }, at: W.t + ri(96, 240) });
  if (W.alumni.length > ALUMNI_MAX) W.alumni.splice(0, W.alumni.length - ALUMNI_MAX);
}
function stepAlumni(W) {
  if (!W.alumni?.length) return;
  const employed = (id) => Object.values(W.companies).some((F) => F.staff.some((x) => x.id === id)) || W.apps.some((x) => x.id === id);
  for (const A of [...W.alumni]) {
    if (W.t < A.at) continue;
    W.alumni = W.alumni.filter((x) => x !== A);
    if (employed(A.p.id) || !W.companies[A.co]) continue;
    const a = { ...A.p, id: nextId(W), pid: 0, mot: 80, xp: A.p.xp || 0, worked: 0, traitKnown: false, until: W.t + ri(48, 72),
      sal: Math.round((A.p.sal * (1 + ri(0, 15) / 100)) / 10) * 10,
      boom: { co: A.co, skill: A.knew.skill, trait: A.knew.trait },
      note: `War früher bei ${A.coName}. ${pick(FLAVOR.boomerang)}` };
    W.apps.push(a);
    const C = W.companies[A.co];
    clog(C, W, `${a.name} hat sich wieder bei dir beworben. Schau unter Team bei den Bewerbern.`);
  }
}

// ---------- Chefsachen: Entscheidungen mit Frist ----------
// Diese Dinge erledigt keine Richtlinie. Wer nicht rechtzeitig entscheidet, bekommt die Standard-Antwort.

export const REACTIONS = ['🎉', '👏', '😂', '😏', '😬'];
const DECISION_HOURS = 16;
// Frist mindestens etwa 12 echte Stunden (höchstens 3 Spieltage), damit eine Nacht offline nicht automatisch zur Standard-Antwort führt
const MIN_REAL_SEC = 12 * 3600;
function deadline(W, hours) {
  const sph = SPEEDS[W.speed]?.secPerHour || 3600;
  return W.t + Math.max(hours, Math.min(72, MIN_REAL_SEC / sph));
}

function makeDecision(C, W) {
  const kinds = [];
  const veterans = C.staff.filter((e) => !e.founder && (e.worked ?? 99) >= 24);
  // Gehaltswünsche und Abwerbeversuche höchstens alle paar Tage pro Person
  // Wer schon gut verdient (gemessen an der eigenen Stufe), fragt nicht nach mehr
  const calm = veterans.filter((e) => !(e.askedAt > W.t - 120) && e.sal < (SAL_BASE + SAL_STEP * e.skill) * 1.2);
  if (calm.length) kinds.push('raise');
  if (calm.some((e) => shownLevel(e) >= 4)) kinds.push('headhunter');
  if (C.projects.some((P) => P.done < P.work * 0.6 && !P.extra)) kinds.push('extra');
  if (contractsOf(W, C.id).length) kinds.push('emergency');
  // Mitarbeiter-Geschichten
  const sad = veterans.filter((e) => e.mot < 40 && !(e.askedAt > W.t - 96));
  if (sad.length) kinds.push('quitwish', 'quitwish');
  const learners = veterans.filter((e) => !(e.askedAt > W.t - 168) && !e.pid && !e.training && !e.plan && e.skill < 10);
  if (learners.length && C.cash > 1500) kinds.push('course');
  const all = C.staff.filter((e) => !e.founder && !(e.askedAt > W.t - 168) && !e.sick);
  if (all.length) kinds.push('crisis');
  if (!kinds.length) return null;
  const kind = pick(kinds);
  const D = { id: nextId(W), kind, until: deadline(W, DECISION_HOURS) };
  if (kind === 'raise') {
    const e = pick(calm), amount = Math.max(20, Math.round((e.sal * 0.12) / 10) * 10);
    e.askedAt = W.t;
    Object.assign(D, { e: e.id, amount, text: `${e.name} möchte ${eur(amount)} mehr Gehalt pro Tag. ${pick(FLAVOR.raise)}`,
      options: [['yes', `Gehalt erhöhen (+${eur(amount)} pro Tag)`], ['no', 'Ablehnen']], def: 'no' });
  } else if (kind === 'headhunter') {
    const pool = calm.filter((x) => shownLevel(x) >= 4), chatty = pool.filter((x) => x.trait === 'plaudertasche');
    const e = chatty.length && rnd() < 0.6 ? pick(chatty) : pick(pool), amount = Math.max(40, Math.round((e.sal * 0.2) / 10) * 10);
    e.askedAt = W.t;
    const rival = pick(Object.values(W.companies).filter((x) => x !== C)) || { name: 'eine Firma aus der Nachbarstadt' };
    Object.assign(D, { e: e.id, amount, text: `${rival.name} will ${e.name} abwerben. Halten kostet ${eur(amount)} mehr Gehalt pro Tag.`,
      options: [['yes', `Gegenangebot (+${eur(amount)} pro Tag)`], ['no', `${e.name} gehen lassen`]], def: 'no' });
  } else if (kind === 'extra') {
    const P = pick(C.projects.filter((x) => x.done < x.work * 0.6 && !x.extra)), cu = customer(W, P.c), add = Math.round((P.price * 0.3) / 10) * 10;
    Object.assign(D, { p: P.id, amount: add, text: `${rnd() < 0.6 ? fill(pick(FLAVOR.extra), { c: cu.name }) : `${cu.name} hat einen Zusatzwunsch zum laufenden Projekt.`} Das bringt ${eur(add)} mehr, dafür etwa 40 % mehr Arbeit. Die Abgabefrist verlängert sich nur ein wenig.`,
      options: [['yes', `Annehmen (+${eur(add)})`], ['no', 'Ablehnen']], def: 'no' });
  } else if (kind === 'quitwish') {
    const e = pick(sad), amount = Math.max(30, Math.round((e.sal * 0.15) / 10) * 10);
    e.askedAt = W.t;
    Object.assign(D, { e: e.id, amount, text: fill(pick(FLAVOR.quitwish), { n: e.name }),
      options: [['talk', 'Ehrliches Gespräch (kostet nichts, klappt nicht immer)'], ['yes', `Mehr Gehalt (+${eur(amount)} pro Tag)`], ['no', `${e.name} gehen lassen`]], def: 'no' });
  } else if (kind === 'course') {
    const e = pick(learners), amount = ri(4, 9) * 100;
    e.askedAt = W.t;
    Object.assign(D, { e: e.id, amount, text: `${fill(pick(FLAVOR.course), { n: e.name })} Kostet ${eur(amount)} und einen Tag Abwesenheit.`,
      options: [['yes', `Bezahlen (${eur(amount)})`], ['no', 'Lieber nicht']], def: 'no' });
  } else if (kind === 'crisis') {
    const e = pick(all);
    e.askedAt = W.t;
    Object.assign(D, { e: e.id, until: deadline(W, 8), text: fill(pick(FLAVOR.crisis), { n: e.name }),
      options: [['yes', 'Frei geben'], ['no', 'Geht gerade nicht']], def: 'no' });
  } else {
    const [cid] = pick(contractsOf(W, C.id)), cu = customer(W, Number(cid));
    if (W.managed?.[cid]?.sla?.co === C.id) { const ct = W.contracts[cid]; ct.sat = Math.min(100, ct.sat + 5); clog(C, W, `Notfall bei ${cu.name}, mitten in der Nacht. Dein SLA-Team hat es erledigt, bevor der Kunde richtig wach war.`, 'auto'); return null; }
    if (msHas(W, cid, 'patch') && rnd() < 0.5) return null; // Monitoring hat das Problem früh erkannt
    Object.assign(D, { c: Number(cid), until: deadline(W, 6), text: `${fill(pick(FLAVOR.emergency), { c: cu.name })} Schickst du sofort jemanden hin (3 Stunden)?`,
      options: [['yes', 'Sofort jemanden schicken'], ['no', 'Später kümmern (Kunde wird sauer)']], def: 'no' });
  }
  return D;
}

function decide(C, W, D, choice, auto) {
  C.decisions = C.decisions.filter((x) => x !== D);
  const pre = auto ? 'Keine Entscheidung getroffen: ' : '';
  const e = D.e && C.staff.find((x) => x.id === D.e);
  if (D.kind === 'raise' && e) {
    if (choice === 'yes') { e.sal += D.amount; e.mot = Math.min(100, e.mot + 20); clog(C, W, `${e.name} freut sich über die Gehaltserhöhung.`, 'ok'); }
    else { e.mot = Math.max(0, e.mot - 25); clog(C, W, `${pre}${e.name} bekommt keine Gehaltserhöhung und ist ziemlich enttäuscht.`, 'ko'); }
  } else if (D.kind === 'headhunter' && e) {
    if (choice === 'yes') { e.sal += D.amount; e.mot = Math.min(100, e.mot + 10); clog(C, W, `${e.name} bleibt dank Gegenangebot.`, 'ok'); }
    else { e.pid = 0; leave(C, W, e, `${pre}${e.name} hat gekündigt und ist weg.`); }
  } else if (D.kind === 'quitwish' && e) {
    if (choice === 'yes') { e.sal += D.amount; e.mot = Math.min(100, e.mot + 30); clog(C, W, `${e.name} bleibt. Mit mehr Gehalt sieht die Welt gleich freundlicher aus.`, 'ok'); }
    else if (choice === 'talk' && rnd() < 0.35 + e.mot / 100 + (C.rooms?.kueche ? 0.1 : 0)) { e.mot = Math.min(100, e.mot + 25); clog(C, W, `Das Gespräch mit ${e.name} hat gutgetan. ${e.name} bleibt und hat wieder Lust.`, 'ok'); AW.note(C, 'talkSaved'); }
    else { e.pid = 0; leave(C, W, e, `${pre}${choice === 'talk' ? `Das Gespräch hat nichts mehr geändert. ` : ''}${e.name} hat gekündigt und räumt den Schreibtisch.`); }
  } else if (D.kind === 'course' && e) {
    if (choice === 'yes') {
      book(C, 'schul', -D.amount); e.busyUntil = W.t + 24; e.mot = Math.min(100, e.mot + 15);
      const up = e.skill < 10 && rnd() < 0.5; if (up) e.skill += 1;
      clog(C, W, `${e.name} ist für einen Tag bei der Weiterbildung. ${up ? 'Kommt mit neuen Ideen zurück, man merkt es bei der Arbeit.' : 'Hat jedenfalls viele Visitenkarten gesammelt.'}`, 'ok');
    } else { e.mot = Math.max(0, e.mot - 8); clog(C, W, `${pre}${e.name} geht nicht zur Weiterbildung und ist etwas enttäuscht.`); }
  } else if (D.kind === 'crisis' && e) {
    if (choice === 'yes') { e.pid = 0; e.busyUntil = W.t + ri(16, 40); e.mot = Math.min(100, e.mot + 20); clog(C, W, `${e.name} hat frei bekommen und ist dankbar. So etwas merkt man sich.`, 'ok'); }
    else { e.mot = Math.max(0, e.mot - 20); clog(C, W, `${pre}${e.name} muss trotzdem arbeiten. Mit dem Kopf ist ${e.name} aber woanders.`, 'ko'); }
  } else if (D.kind === 'extra') {
    const P = C.projects.find((x) => x.id === D.p);
    if (P && choice === 'yes') { P.extra = true; P.price += D.amount; P.due += (P.work * 0.4) / Math.max(1, C.staff.filter((e) => e.pid === P.id).length) + 2; P.work *= 1.4; clog(C, W, `Zusatzwunsch angenommen: ${customer(W, P.c).name} zahlt ${eur(D.amount)} mehr.`, 'ok'); }
    else if (P) { P.extra = true; clog(C, W, `${pre}Zusatzwunsch von ${customer(W, P.c).name} abgelehnt.`); }
  } else if (D.kind === 'emergency') {
    const ct = W.contracts[D.c], cu = customer(W, D.c);
    if (ct && ct.co === C.id) {
      if (choice === 'yes') {
        const helper = freeStaff(C, W).sort((a, b) => shownLevel(b) - shownLevel(a))[0];
        if (!helper) { C.decisions.push(D); throw new GameError('Gerade ist niemand frei. Zieh jemanden von einem Projekt ab.'); }
        helper.busyUntil = W.t + 3;
        ct.sat = Math.min(100, ct.sat + 12); C.rep += 2;
        fx(W, { type: 'trip', firm: C.id, color: C.color, from: baseFor(C, cu), to: [cu.x, cu.y], icon: 'warn', kind: 'support' });
        clog(C, W, `${helper.name} ist zum Notfall bei ${cu.name} gefahren. Der Kunde ist begeistert und erzählt es überall herum.`, 'ok');
      } else { ct.sat = Math.max(0, ct.sat - 20 * q9(C)); pop(W, cu.x, cu.y, 'warn', 'Server down', C); clog(C, W, `${pre}Beim Notfall von ${cu.name} kam niemand. Der Kunde ist stinksauer.`, 'ko'); }
    }
  }
}

// Computer-Firmen, die weit hinter der besten Spieler-Firma liegen, strengen sich etwas mehr an.
// Nur ein leichter Schub (Faktor 1 bis 1.5), damit sie Füllung bleiben und Spieler-Firmen vorne liegen.
const botPush = new Map();
function updateBotPush(W) {
  botPush.clear();
  const firms = Object.values(W.companies);
  const best = Math.max(0, ...firms.filter((c) => !c.bot).map((c) => value(c, W)));
  for (const C of firms) {
    if (!C.bot) continue;
    const share = best > 20000 ? value(C, W) / best : 1;
    botPush.set(C.id, share >= 0.6 ? 1 : share <= 0.3 ? 1.5 : 1 + (0.6 - share) / 0.6);
  }
}
const pushOf = (C) => botPush.get(C.id) || 1;

function stepQuirks(C, W, h) {
  if (C.bot || C.staff.length < 2 || rnd() > h / 60) return; // etwa alle zweieinhalb Spieltage
  const e = pick(C.staff), Q = pick(FLAVOR.quirks);
  if (Q.mot) e.mot = clamp(e.mot + Q.mot, 0, 100);
  if (Q.team) for (const x of C.staff) if (x !== e) x.mot = clamp(x.mot + Q.team, 0, 100);
  clog(C, W, fill(Q.text, { n: e.name }), 'fun');
  if (Q.b) AW.note(C, Q.b);
}
function stepDecisions(C, W, h) {
  stepQuirks(C, W, h);
  C.decisions = C.decisions || [];
  for (const D of [...C.decisions]) if (W.t >= D.until) decide(C, W, D, D.def, true);
  // Im Schnitt etwa eine Chefsache pro Spieltag, höchstens drei offen
  if (C.decisions.length < 3 && rnd() < 0.035 * h) {
    const D = makeDecision(C, W);
    if (D) { C.decisions.push(D); clog(C, W, `Chefsache: ${D.text}`, 'ask'); }
  }
}

// ---------- Hausbank ----------
// Wird es knapp, springt die Bank mit einem Überbrückungskredit ein, damit niemand in die Notverwaltung rutscht.
// Zurückgezahlt wird automatisch, sobald wieder Geld da ist.
const LOAN_FEE = 0.08, BRIDGE_FEE = 0.12;
const dailyIncome = (C, W) => contractsOf(W, C.id).reduce((a, [, ct]) => a + ct.fee, 0) + msBy(W, C.id).reduce((a, [, , x]) => a + x.fee, 0);
export const creditLimit = (C, W) => Math.round((5000 + C.lvl * 5000 + dailyIncome(C, W) * 25) / 500) * 500;
const creditRoom = (C, W) => Math.max(0, creditLimit(C, W) - (C.loan || 0));
function stepBank(C, W, h) {
  if (C.cash < -1000) {
    const room = creditRoom(C, W), need = Math.ceil((-C.cash + 2000) / 500) * 500, amount = Math.min(room, need);
    if (amount >= 500) {
      book(C, 'kred', amount); C.loan = (C.loan || 0) + Math.round(amount * (1 + BRIDGE_FEE)); C.bridge = true;
      if (!C.bot) clog(C, W, `Die Hausbank springt ein: Überbrückungskredit über ${eur(amount)}. Zurückgezahlt wird automatisch, sobald wieder Geld da ist (Gebühr ${Math.round(BRIDGE_FEE * 100)} %).`, 'ko');
    }
  }
  if (C.loan > 0 && C.cash > 1500) {
    const pay = Math.min(C.loan, C.cash - 1500, Math.max(40, C.loan * 0.1) / 24 * h);
    book(C, 'tilg', -pay); C.loan -= pay;
    if (C.loan < 1) { C.loan = 0; C.bridge = false; if (!C.bot) clog(C, W, 'Der Kredit bei der Hausbank ist abbezahlt.', 'ok'); }
  }
}

// ---------- Simulation ----------

// Für die Kopfzeile: stündlich festhalten, was bisher eingenommen und für Material ausgegeben wurde (3 Tage)
const FLOW_HOURS = 72;
function noteFlow(C, W) {
  const f = (C.flow ||= []);
  if (f.length && W.t - f[f.length - 1][0] < 1) return;
  f.push([W.t, C.earned, C.matSpent || 0]);
  while (f.length > 1 && W.t - f[1][0] >= FLOW_HOURS) f.shift();
}
// Ergebnis pro Tag im Schnitt der letzten Tage: Einnahmen (Projekte, Wartung, Ziele) minus Material minus laufende Kosten
function avgNet(C, W) {
  const f = C.flow || [], o = f[0], hrs = o ? W.t - o[0] : 0;
  if (hrs < 6) return null; // zu wenig Daten, z. B. kurz nach der Gründung
  return Math.round(((C.earned - o[1]) - ((C.matSpent || 0) - o[2])) / hrs * 24 - dailyCost(C));
}

function stepCompany(C, W, h) {
  noteFlow(C, W);
  noteFin(C, W, value);
  book(C, 'geh', -(payroll(C) / 24) * h);
  book(C, 'miete', -((dailyCost(C) - payroll(C)) / 24) * h);
  if (C.cash < 0) book(C, 'zins', -(-C.cash * 0.01 / 24) * h); // Überziehungszinsen: 1 % pro Spieltag im Minus
  stepBank(C, W, h);
  for (const P of [...C.projects]) {
    const sv = SERVICES[P.s];
    let rate = 0;
    for (const e of C.staff) {
      if (e.pid !== P.id || e.sickUntil > W.t) continue;
      const speed = e.trait === 'macher' ? 1.25 : e.trait === 'gemuetlich' ? 0.7 : e.trait === 'perfektionist' ? 0.85 : e.trait === 'nachteule' ? owlPace(Math.floor(W.t) % 24) : 1;
      rate += (sv.roles.includes(e.role) ? 1 : 0.5) * (0.6 + e.skill * 0.12) * (0.75 + e.mot / 200) * speed * (1 + 0.1 * certPower(e, P.s));
      e.mot = Math.max(15, e.mot - (C.rooms.lounge ? 0.15 : 0.25) * h * ((e.certs || []).length ? 0.85 : 1));
      YR.noteWork(C, e, h);
      e.xp += h * (C.rooms.schulung ? 1.5 : 1) * (e.trait === 'talent' ? 1.6 : 1) * (mentorIn(C, W, P, e) ? 1.3 : 1);
      if (e.worked != null) {
        const before = e.worked;
        e.worked += h;
        if (before < 24 && e.worked >= 24) clog(C, W, `Nach den ersten Arbeitstagen weißt du jetzt, was ${e.name} kann: ${ROLES[e.role]} Stufe ${e.skill}${e.claimed != null && e.claimed > e.skill + 1 ? ' (der Lebenslauf hat geflunkert)' : e.claimed != null && e.claimed < e.skill - 1 ? ' (besser als gedacht!)' : ''}.`, e.claimed != null && e.claimed > e.skill + 1 ? 'ko' : 'ok');
        const T = e.trait && TRAITS[e.trait];
        if (T && !e.traitKnown && T.reveal != null && e.worked >= T.reveal) { e.traitKnown = true; clog(C, W, `${e.name} ${T.text} (${T.name}).`, T.good ? 'ok' : 'ko'); }
      }
      if (e.trait === 'katastrophe' && rnd() < 0.025 * h) incident(C, W, e, P);
      if (e.xp >= XP_PER_LEVEL * e.skill && e.skill < 10) { e.xp = 0; e.skill++; e.claimed = (e.claimed ?? e.skill) + 1; e.sal += SAL_UP; clog(C, W, `${e.name} hat dazugelernt und ist eine Stufe besser geworden (Gehalt +${SAL_UP} € pro Tag).${spice(FLAVOR.learned, 0.35, { n: e.name })}`, 'ok'); }
    }
    P.done += rate * h;
    if (!P.late && W.t > P.due) { P.late = true; C.rep = Math.max(0, C.rep - 6); YR.noteFlop(C, W, P.price * 0.3, `Das Projekt bei ${customer(W, P.c).name} wurde nicht rechtzeitig fertig.`); clog(C, W, `Verspätung bei ${customer(W, P.c).name}: Der Termin ist überschritten, dein Ruf leidet. Weise mehr Leute zu.${spice(FLAVOR.late, 0.5, { c: customer(W, P.c).name })}`, 'ko'); }
    if (P.done >= P.work) finishProject(C, W, P);
  }
  if (C.pol.autoAssign && W.t >= (C.planAt || 0)) { C.planAt = W.t + 0.5; planStaff(C, W); }
  const wev = currentEvent(W);
  for (const e of [...C.staff]) {
    if (!e.pid) e.mot = Math.min(100, e.mot + (C.rooms.kueche ? 1.2 : 0.6) * h);
    if (wev?.mot) e.mot = clamp(e.mot + wev.mot * h, 0, 100);
    if (e.trainUntil && e.trainUntil <= W.t && e.trainCert) { const k = e.trainCert; e.trainUntil = 0; delete e.trainCert; (e.certs ||= []).includes(k) || e.certs.push(k); e.mot = Math.min(100, e.mot + 15); if (!C.bot) clog(C, W, `${e.name} hat bestanden: ${CERTS[k].name} und ist sichtlich stolz.${CERTS[k].gate ? ` Damit kannst du jetzt ${CERTS[k].gate.map((x) => SERVICES[x].name).join(' und ')} anbieten.` : ''} Bei diesen Themen geht es jetzt schneller, und Kunden schätzen das.`, 'ok'); }
    if (e.trainUntil && e.trainUntil <= W.t) { e.trainUntil = 0; if (e.skill < 10) { e.skill++; e.claimed = (e.claimed ?? e.skill) + 1; e.sal += SAL_UP; } clog(C, W, `${e.name} hat die Schulung abgeschlossen und ist eine Stufe besser geworden.${spice(FLAVOR.learned, 0.35, { n: e.name })}`, 'ok'); }
    if (e.plan && avail(e, W) && !holdsTicket(e, W)) startPlan(C, W, e);
    if (!e.founder && !(e.sickUntil > W.t) && rnd() < 0.0015 * h * (wev?.sick || 1)) {
      e.sickUntil = W.t + ri(6, 14);
      pop(W, C.x, C.y, 'sick', e.name, C, true);
      clog(C, W, `${e.name} ist krank und fällt etwa ${Math.round(e.sickUntil - W.t)} Stunden aus.${spice(FLAVOR.sick, 0.55, { n: e.name })}`, 'ko');
    }
    // Dauerhaft unzufriedene Leute kündigen und landen auf dem Arbeitsmarkt
    if (!e.founder) {
      if (e.mot < 30) { e.lowSince ??= W.t; if (W.t - e.lowSince > 12 && rnd() < 0.02 * h) { leave(C, W, e, `${e.name} hat gekündigt (Motivation zu niedrig) und sucht jetzt eine neue Firma.`); continue; } }
      else e.lowSince = null;
    }
  }
  // Notverwaltung: Gibt die Bank nichts mehr und bleibt das Konto im Minus, gehen Mitarbeiter. Die Firma bleibt bestehen.
  if (C.cash < -2000 || (C.cash < -500 && creditRoom(C, W) < 500)) {
    if (C.negSince == null) { C.negSince = W.t; clog(C, W, 'Achtung: Dein Konto ist im Minus und die Bank gibt nichts mehr. Bleibt es so, müssen Mitarbeiter gehen (Notverwaltung). Entlass selbst jemanden oder bring Projekte zu Ende.', 'ko'); }
    else if (W.t - C.negSince >= 24) {
      C.negSince = W.t;
      const e = C.staff.filter((x) => !x.founder).sort((a, b) => b.sal - a.sal)[0];
      if (e) { e.pid = 0; leave(C, W, e, `Notverwaltung: ${e.name} musste gehen, weil die Gehälter nicht mehr bezahlt werden konnten.`); }
    }
  } else C.negSince = null;

  checkLevel(C, W);
  if (!C.bot) stepDecisions(C, W, h);

  // Laufende Bauarbeiten
  if (C.build && W.t >= C.build.end) {
    C.stage = C.build.stage; C.build = null;
    const b = BUILDINGS[C.stage];
    chron(C, W, '🏗️', `Umzug ${b.zu} ${b.name}`);
    clog(C, W, `Fertig gebaut: Dein neuer Firmensitz ist ${b.ein} ${b.name}! Platz für ${maxStaff(C)} Mitarbeiter.${spice(FLAVOR.buildDone, 0.5)}`, 'ok');
    news(W, 'build', { f: C.name, b: `${b.zu} ${b.name}` });
    pop(W, C.x, C.y, 'build', b.name, C);
  }
  // Audits für Firmenzertifikate: manchmal gibt es eine Nachprüfung
  for (const A of Object.values(FIRM_CERTS)) {
    const au = C[A.run];
    if (!au || W.t < au.end) continue;
    if (A.staff && !hasCert(C, A.staff)) {
      book(C, 'schul', Math.round(A.price / 2)); C[A.run] = null;
      if (!C.bot) clog(C, W, `Das Audit für ${A.name} ist geplatzt: Niemand im Team hat mehr das ${CERTS[A.staff].name}. Die Hälfte der Kosten kommt zurück.`, 'ko');
    } else if (!au.redo && rnd() < 0.25) {
      au.redo = true; au.end = W.t + 12;
      if (!C.bot) clog(C, W, `Die Auditoren für ${A.name} haben ein paar Mängel gefunden.${spice(AUDIT_FINDINGS, 0.7)} Nachprüfung in 12 Spielstunden, ohne Zusatzkosten.`, 'ask');
    } else {
      C[A.run] = null; C[A.has] = true;
      chron(C, W, A.icon, `${A.name} zertifiziert`);
      if (!C.bot) clog(C, W, `Bestanden: ${C.name} ist jetzt ${A.name} zertifiziert. ${A === KRITIS.cert ? 'Kraftwerke, Kliniken, Banken und andere Kunden aus der kritischen Infrastruktur nehmen jetzt deine Angebote an und zahlen gut.' : 'Kunden verzeihen dir jetzt eher mal einen Patzer.'}`, 'ok');
      worldLog(W, `${A.icon} ${C.name} ist jetzt ${A.name} zertifiziert.`);
      pop(W, C.x, C.y, 'build', A.name, C);
    }
  }
  for (const br of C.branches || []) {
    if (br.until && W.t >= br.until) { br.until = 0; chron(C, W, '📍', `Niederlassung im Stadtteil ${DISTRICTS[br.d].name} eröffnet`); clog(C, W, `Die Niederlassung im Stadtteil ${DISTRICTS[br.d].name} ist eröffnet.`, 'ok'); news(W, 'branch', { f: C.name, d: DISTRICTS[br.d].name }); }
  }

  if (C.pol.autoHire && C.staff.length < maxStaff(C)) {
    if (!C.bot && C.cash > 0 && !C.bridge) {
      const roles = C.pol.hireRoles?.length ? C.pol.hireRoles : Object.keys(ROLES);
      const a = W.apps.filter((x) => roles.includes(x.role) && payroll(C) + x.sal <= C.pol.maxPayroll).sort((x, y) => (y.claimed ?? y.skill) - (x.claimed ?? x.skill) || x.sal - y.sal)[0];
      if (a) { const e = hire(C, W, a); clog(C, W, `Richtlinie: ${e.name} automatisch eingestellt (${ROLES[e.role]}, ${eur(e.sal)} pro Tag).`, 'auto'); }
    } else if (C.bot && !C.bridge && C.cash > 4000 + payroll(C) * 5 && C.projects.length >= freeStaff(C, W).length + C.staff.length / 2 && rnd() < 0.01 * h * pushOf(C)) {
      // Computer-Firmen stellen langsam ein und lassen Spitzenkräfte den Spielern
      const a = W.apps.filter((x) => (x.claimed ?? x.skill) <= (pushOf(C) > 1.2 ? 5 : 4)).sort((x, y) => x.sal - y.sal)[0];
      if (a) hire(C, W, a);
    }
  }
  if (C.bot) {
    for (const [r, def] of Object.entries(ROOMS)) if (!C.rooms[r] && def.lvl <= C.lvl && C.cash > def.price * 2.5 && rnd() < 0.02 * h) { C.rooms[r] = true; book(C, 'ausb', -def.price); }
    const nb = BUILDINGS[stageOf(C) + 1];
    if (nb && !C.build && nb.lvl <= C.lvl && C.cash > nb.price * 2 && rnd() < 0.02 * h) { book(C, 'ausb', -nb.price); C.build = { stage: stageOf(C) + 1, start: W.t, end: W.t + nb.hours }; }
  }
}

// ---------- Tickets (Servicedesk) ----------
// Geduld in Spielstunden: Im Dorf darf es dauern, in der Industrie muss schnell jemand ran
const PATIENCE = { dorf: 48, stadt: 24, gewerbe: 10, industrie: 5 };
const TICKET_RATE = 0.022;
// Kunden ohne Helpdesk-Flatrate zahlen jedes erledigte Ticket nach Aufwand. Hat es zu lange gedauert, gibt es Kulanz:
// einmal ungeduldig = halber Preis, danach kostenlos.
export const TICKET_HOUR = 12;
const ticketBill = (W, t) => (msHas(W, t.c, 'helpdesk') || t.late >= 2 ? 0 : Math.max(5, Math.round((t.work * TICKET_HOUR * (t.late ? 0.5 : 1)) / 5) * 5));
function patience(W, cu) {
  let p = PATIENCE[cu.d] / (0.8 + 0.2 * sz(cu));
  if (cu.persona === 'ungeduldig') p *= 0.6;
  if (cu.persona === 'chaotisch') p *= 1.2;
  if (msHas(W, cu.id, 'helpdesk')) p *= 1.5; // Die wissen, dass jemand rangeht
  p *= seasonFor(W, cu)?.patience || 1;
  return p;
}
function newTicket(W, C, cu, text) {
  W.tickets ||= [];
  if (W.tickets.filter((t) => t.c === cu.id).length >= 2) return;
  const own = TICKETS[cu.d] || [];
  const txt = text || pick(own.length && rnd() < 0.35 ? own : TICKETS.all);
  const work = ri(1, 3) * (0.8 + 0.2 * sz(cu));
  cu.tk = tkRecent(W, cu) + 1; cu.tkT = W.t;
  W.tickets.push({ id: nextId(W), c: cu.id, co: C.id, at: W.t, due: W.t + patience(W, cu), left: work, work, txt, who: null, late: 0, sla: msHas(W, cu.id, 'sla'), roles: ticketRoles(txt) });
  if (!C.bot) pop(W, cu.x, cu.y, 'ticket', 'Ticket', C, true);
}
// Wer passt am besten zu einem Ticket? Grob aus dem Betreff abgeleitet.
const TICKET_FIT = [
  [/vpn|netz|wlan|router|internet|leitstand|erp|server|datenbank|steuerung|scanner verbinden/i, ['admin', 'tech']],
  [/e-mail angeklickt|verdächtig|virus|phishing|gehackt/i, ['sec', 'admin']],
  [/passwort|konto|lizenz|outlook|teams|e-mails|excel|handy|datev|akte|software|warenwirtschaft/i, ['desk', 'admin']],
  [/drucker|scanner|bildschirm|laptop|tastatur|rechner|kasse|terminal|webcam|telefon|kartenles|etikett|update/i, ['tech', 'desk']],
];
function ticketRoles(txt) { return (TICKET_FIT.find(([re]) => re.test(txt)) || [null, ['desk', 'tech']])[1]; }
// Eignung: passende Rolle zählt am meisten, dann Können
const ticketFit = (e, t) => { const r = (t.roles || ['desk', 'tech']).indexOf(e.role); return (r === 0 ? 3 : r === 1 ? 2 : e.role === 'desk' ? 1.5 : 1) * (0.6 + e.skill * 0.08); };
// Wer gerade Tickets bearbeiten kann: Servicedesk immer, andere freie Leute nur mit der Richtlinie
function ticketWorkers(C, W) {
  return C.staff.filter((e) => avail(e, W) && (e.role === 'desk' || C.pol.ticketHelp !== false));
}
const ticketSpeed = (e) => (e.role === 'desk' ? 0.8 + e.skill * 0.08 : 0.45 + e.skill * 0.04) * ((e.certs || []).some((k) => CERTS[k]?.tickets) ? 1.25 : 1);
const ticketOrder = (a, b) => ((b.late || 0) - (a.late || 0)) || (b.sla - a.sla) || a.due - b.due;
// ---------- Kunden verändern sich: wachsen, ziehen um, fusionieren, gehen pleite ----------
const CU_SIZE = { dorf: 1, stadt: 1, gewerbe: 2, industrie: 3, weiler: 1, vorstadt: 1, technologiepark: 2, seeufer: 2, innenstadt: 2 };
const MOVE_TO = { weiler: 'dorf', dorf: 'stadt', vorstadt: 'stadt', stadt: 'gewerbe', gewerbe: 'industrie', technologiepark: 'innenstadt', seeufer: 'innenstadt' };
const cuBusy = (W, cu) => Object.values(W.companies).some((C) => C.projects.some((P) => P.c === cu.id));
function holderOf(W, cu) { const ct = W.contracts[cu.id]; return ct ? W.companies[ct.co] : null; }
// Alles zu einem Kunden entfernen (Vertrag, Dienste, Tickets, Anfragen); Bieter werden informiert
function forgetCustomer(W, cu) {
  for (const T of W.tenders.filter((x) => x.c === cu.id)) for (const co of Object.keys(T.bids)) { const B = W.companies[co]; if (B && !B.bot) clog(B, W, `Die Anfrage von ${cu.name} hat sich erledigt.`); }
  W.tenders = W.tenders.filter((x) => x.c !== cu.id);
  W.tickets = (W.tickets || []).filter((t) => t.c !== cu.id);
  W.msOffers = (W.msOffers || []).filter((O) => O.c !== cu.id);
  if (W.managed) delete W.managed[cu.id];
  delete W.contracts[cu.id]; delete W.busyUntil[cu.id];
}
// Neuer Betrieb an einer Stelle (Nachmieter oder nach Umzug)
function newBusiness(W, d, x, y) {
  const names = new Set(W.customers.map((c) => c.name)), surnames = new Set();
  const { part, name } = customerName(d, rnd, names, surnames);
  const pool = [...(part[3] || DISTRICTS[d].services)].sort(() => rnd() - 0.5);
  const easy = pool.filter((s) => SERVICES[s].lvl <= DISTRICTS[d].lvl);
  const services = [...new Set([easy[0] || pool[0], ...pool.slice(0, 2 + Math.floor(rnd() * 2))])];
  const scale = pick(SCALE[d]);
  const N = { id: Math.max(0, ...W.customers.map((c) => c.id)) + 1, name, d, x, y, kind: part[2], services, size: CU_SIZE[d] || 1, scale, seats: seatsFor(scale, rnd()), persona: pick(Object.keys(PERSONAS)), since: W.t };
  addNeeds(N);
  return N;
}
function freeLot(W, d) {
  const road = new Set((W.map.roads || []).map(([x, y]) => `${x},${y}`)), water = new Set((W.map.water || []).map(([x, y]) => `${x},${y}`));
  const busy = [...W.customers.map((c) => [c.x, c.y, c.kind === 'corp' || c.kind === 'stadium' ? 3 : 2]), ...W.plots.map((p) => [p.x, p.y, 3]), ...Object.values(W.companies).flatMap((C) => [[C.x, C.y, 3], ...(C.branches || []).map((b) => [b.x, b.y, 3])]), ...(W.map.sites || []).map(([x, y]) => [x, y, 2])];
  const out = [];
  for (let y = 1; y < (W.map.h || MAP_H) - 1; y++) for (let x = 1; x < (W.map.w || MAP_W) - 1; x++) {
    const k = `${x},${y}`;
    if (road.has(k) || water.has(k) || districtAt(x, y) !== d) continue;
    if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => road.has(`${x + dx},${y + dy}`))) continue;
    if (busy.some(([bx, by, r]) => Math.max(Math.abs(bx - x), Math.abs(by - y)) < r)) continue;
    out.push([x, y]);
  }
  return out.length ? pick(out) : null;
}
// Erweiterung 2026-12: neue Projektarten in den Bedarf der Kunden mischen (Branche aus Gebäudeart und Name)
const NEW_SVC = ['nas', 'headsets', 'hwtausch', 'passwort', 'gastwlan', 'mfa', 'mdm', 'os', 'kasse', 'praxis', 'server', 'dsgvo', 'video', 'archiv', 'notfall', 'kamera', 'glasfaser', 'standorte'];
function addNeeds(cu) {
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
// Kundenschulungen: Viele Kunden wollen ab und zu einen Kurs für ihre Leute, passend zur Branche
function addCourse(cu) {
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
function cuGrow(W, cu) {
  const top = SCALE[cu.d][SCALE[cu.d].length - 1], H = holderOf(W, cu);
  if (cu.scale >= top + 0.5) return MOVE_TO[cu.d] && DISTRICTS[MOVE_TO[cu.d]] ? cuMove(W, cu, MOVE_TO[cu.d]) : false;
  const old = cu.seats, before = Object.fromEntries(Object.keys(W.managed?.[cu.id] || {}).map((s) => [s, msFee(cu, s)]));
  cu.scale = Math.round((cu.scale + 0.5) * 2) / 2; cu.seats = Math.max(old + 2, seatsFor(cu.scale, rnd()));
  for (const [s, x] of Object.entries(W.managed?.[cu.id] || {})) x.fee = Math.round(x.fee * msFee(cu, s) / before[s]); // mehr Arbeitsplätze, mehr zu betreuen
  const extra = DISTRICTS[cu.d].services.filter((s) => !cu.services.includes(s));
  const add = extra.length && rnd() < 0.6 ? pick(extra) : null;
  if (add) cu.services.push(add);
  const ct = W.contracts[cu.id];
  if (ct) ct.fee = Math.round(ct.fee * (1 + 0.25 * (cu.seats - old) / Math.max(1, old)));
  pop(W, cu.x, cu.y, 'star', 'Wächst', H || undefined);
  news(W, 'grow', { c: cu.name, n: cu.seats });
  if (H && !H.bot) clog(H, W, `📈 ${cu.name} wächst: jetzt rund ${cu.seats} Arbeitsplätze. Wartungsvertrag und Managed Services wachsen mit, es gibt aber auch mehr Tickets.${add ? ` Neu im Gespräch: ${SERVICES[add].name}.` : ''}`, 'ok');
  return true;
}
function cuMove(W, cu, d) {
  if (cuBusy(W, cu)) return false;
  const lot = freeLot(W, d); if (!lot) return false;
  const from = DISTRICTS[cu.d].name, H = holderOf(W, cu), oldX = cu.x, oldY = cu.y, oldD = cu.d;
  W.tenders = W.tenders.filter((x) => x.c !== cu.id);
  cu.x = lot[0]; cu.y = lot[1]; cu.d = d; cu.size = CU_SIZE[d] || cu.size; cu.scale = Math.max(cu.scale, SCALE[d][0]); cu.seats = Math.max(cu.seats, seatsFor(cu.scale, rnd()));
  const N = newBusiness(W, oldD, oldX, oldY); W.customers.push(N);
  pop(W, cu.x, cu.y, 'star', 'Neu hier', H || undefined);
  news(W, 'move', { c: cu.name, o: from, d: DISTRICTS[d].name, x: N.name });
  if (H && !H.bot) clog(H, W, `🚚 ${cu.name} zieht um, von ${from} in den Stadtteil ${DISTRICTS[d].name}. Neue Räume, neues Netz: Da kommt bestimmt bald eine Anfrage.`, 'ok');
  if (!W.tenders.some((T) => T.c === cu.id)) { const s = ['netz', 'arbeitsplatz', 'telefon'].find((x) => cu.services.includes(x)) || cu.services[0]; newTender(W, cu, s); }
  return true;
}
function cuMerge(W, a, b) {
  if (cuBusy(W, a) || cuBusy(W, b)) return false;
  const Ha = holderOf(W, a), Hb = holderOf(W, b), ctB = W.contracts[b.id];
  a.scale = Math.min(SCALE[a.d][SCALE[a.d].length - 1] + 0.5, a.scale + 0.5); a.seats += Math.round(b.seats * 0.7);
  if (W.contracts[a.id] && ctB && Ha === Hb) W.contracts[a.id].fee += Math.round(ctB.fee * 0.6);
  if (Hb && Hb !== Ha && !Hb.bot) clog(Hb, W, `🤝 ${b.name} wurde von ${a.name} übernommen. Der Wartungsvertrag läuft aus${Ha ? `, die IT macht künftig ${Ha.name}` : ''}.`, 'ko');
  if (Ha && !Ha.bot) clog(Ha, W, `🤝 ${a.name} übernimmt ${b.name}. Mehr Arbeitsplätze, ${Ha === Hb ? 'beide Verträge laufen jetzt bei einem Kunden zusammen' : 'mehr Geld im Vertrag, aber auch mehr Arbeit'}.`, 'ok');
  if (W.contracts[a.id] && ctB && Ha !== Hb) W.contracts[a.id].fee += Math.round(ctB.fee * 0.4);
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
function stepCustomerLife(W, h) {
  if (rnd() > h / 48) return; // im Schnitt alle zwei Spieltage eine Veränderung
  const pool = W.customers.filter((c) => !special(c) && (c.since == null || W.t - c.since > 72) && DISTRICTS[c.d].lvl <= 4);
  if (!pool.length) return;
  const cu = pick(pool), r = rnd();
  if (r < 0.45) cuGrow(W, cu);
  else if (r < 0.6) { if (MOVE_TO[cu.d] && DISTRICTS[MOVE_TO[cu.d]] && cu.scale >= SCALE[cu.d][1]) cuMove(W, cu, MOVE_TO[cu.d]); else cuGrow(W, cu); }
  else if (r < 0.78) { const b = pick(pool.filter((x) => x !== cu && x.d === cu.d)); if (b) cuMerge(W, cu, b); }
  else if (!(W.contracts[cu.id]?.sat > 70 && rnd() < 0.6)) cuBankrupt(W, cu); // gut betreute Kunden gehen seltener unter
}

// ---------- Großaufträge ----------
const bigHits = (B, cu) => !special(cu) && (!B.who.kind || cu.kind === B.who.kind) && (!B.who.svc || cu.services.includes(B.who.svc)) && (!B.who.name || B.who.name.some((k) => cu.name.toLowerCase().includes(k)));
function newBigJob(W) {
  const opts = [];
  for (const B of BIG_JOBS) for (const s of B.services) {
    const byD = {};
    for (const cu of W.customers) if (bigHits(B, cu) && cu.services.includes(s) && !W.tenders.some((T) => T.c === cu.id) && (W.busyUntil[cu.id] || 0) <= W.t) (byD[cu.d] ||= []).push(cu);
    const groups = Object.values(byD).filter((l) => l.length >= 3);
    for (const list of groups) opts.push({ B, s, list });
    const all = Object.values(byD).flat(); // zu wenige je Stadtteil: dann stadtweit
    if (!groups.length && all.length >= 3) opts.push({ B, s, list: all, city: true });
  }
  // Sommerferien: Schulträger zuerst
  const sea = seasonsAt(W.t).some((x) => x.id === 'ferien'), pool = sea && opts.some((o) => o.B.id === 'schule') && rnd() < 0.7 ? opts.filter((o) => o.B.id === 'schule') : opts;
  if (!pool.length) return;
  const { B, s, list, city } = pick(pool), cs = list.sort(() => rnd() - 0.5).slice(0, Math.min(list.length, 3 + Math.floor(rnd() * 3)));
  cs.sort((a, b) => DISTRICTS[b.d].lvl - DISTRICTS[a.d].lvl); // Hauptkunde = anspruchsvollster Stadtteil
  const sv = SERVICES[s], cu = cs[0], dn = DISTRICTS[cu.d].name;
  const bud = Math.round(cs.reduce((a, c) => a + ri(sv.bud[0], sv.bud[1]) * (1 + (sz(c) - 1) * 0.25), 0) * 0.9 / 100) * 100;
  const T = { id: nextId(W), c: cu.id, s, bud, start: W.t, end: W.t + ri(20, 32), bids: {},
    big: { id: B.id, title: city ? `${B.title} der Stadt` : `${B.title} ${dn}`, icon: B.icon, cs: cs.map((c) => c.id), n: cs.length } };
  W.tenders.push(T);
  for (const c of cs) W.busyUntil[c.id] = T.end + 1;
  worldLog(W, `${B.icon} Großauftrag: ${T.big.title} vergibt ${sv.name} für ${cs.length} Kunden. Alle Firmen können bis zur Frist bieten.`);
  for (const C of Object.values(W.companies)) if (!C.bot && !lockReason(C, W, T)) clog(C, W, `${B.icon} Großauftrag: ${T.big.title} vergibt ${sv.name} für ${cs.length} Kunden auf einmal. ${B.text} Schau in die Anfragen.`, 'ask');
}

function zeroDayWave(W) {
  const hits = W.customers.filter((cu) => W.contracts[cu.id] && W.companies[W.contracts[cu.id].co] && rnd() < 0.55 * (msHas(W, cu.id, 'patch') ? 0.35 : 1) * (msHas(W, cu.id, 'firewall') ? 0.6 : 1));
  const before = (W.tickets || []).length;
  for (const cu of hits) newTicket(W, W.companies[W.contracts[cu.id].co], cu, pick(TICKETS.zeroday || TICKETS.all));
  for (const t of (W.tickets || []).slice(before)) t.zd = true;
  const n = (W.tickets || []).length - before;
  if (!n) return;
  worldLog(W, '🐛 Zero-Day-Welle: Eine frische Sicherheitslücke geht um. Überall klingeln gleichzeitig die Telefone.');
  for (const C of Object.values(W.companies)) {
    if (C.bot) continue;
    const mine = W.tickets.slice(before).filter((t) => t.co === C.id).length;
    clog(C, W, mine ? `🐛 Zero-Day-Welle: Eine frische Sicherheitslücke geht um, bei deinen Kunden gehen ${mine === 1 ? 'ein Ticket' : mine <= 3 ? 'ein paar Tickets' : 'jede Menge Tickets'} ein. Wer Patch-Management hat, ist fein raus.${spice(FLAVOR.zeroday, 0.5)}` : '🐛 Zero-Day-Welle in der Stadt. Deine Kunden bleiben verschont, diesmal.', mine ? 'ko' : '');
  }
}
function stepTickets(W, h) {
  if (!W.tickets?.length) return;
  W.tickets = W.tickets.filter((t) => W.contracts[t.c]?.co === t.co && W.companies[t.co]);
  const by = {};
  for (const t of W.tickets) (by[t.co] ||= []).push(t);
  for (const [coId, list] of Object.entries(by)) {
    const C = W.companies[coId], workers = ticketWorkers(C, W), ids = new Set(workers.map((e) => e.id));
    for (const t of list) { if (t.who && !ids.has(t.who)) t.who = null; t.work ||= Math.max(t.left, 0.5); } // ältere Tickets ohne Gesamtaufwand
    const busy = new Set(list.map((t) => t.who).filter(Boolean));
    // Dringendes zuerst: verärgerte Kunden, dann SLA-Kunden, dann wessen Geduld zuerst endet
    list.sort(ticketOrder);
    const role = (id) => C.staff.find((x) => x.id === id)?.role;
    for (const t of list) {
      // Der Servicedesk ist zuerst dran. Andere freie Leute springen nur ein, wenn am Servicedesk niemand Zeit hat.
      const pickFor = () => {
        const idle = workers.filter((x) => !busy.has(x.id) && !x.plan), desk = idle.filter((x) => x.role === 'desk');
        return (desk.length ? desk : idle).sort((a, b) => ticketFit(b, t) - ticketFit(a, t))[0];
      };
      if (!t.who) { const e = pickFor(); if (e) { t.who = e.id; busy.add(e.id); } }
      // Wird jemand am Servicedesk frei, übernimmt er das Ticket von einer Aushilfe (nicht von manuell geschickten)
      else if (!t.boost && role(t.who) !== 'desk') {
        const d = workers.find((x) => x.role === 'desk' && !busy.has(x.id) && !x.plan);
        if (d) { busy.delete(t.who); t.who = d.id; busy.add(d.id); }
      }
      // Verärgerter Kunde und niemand frei: jemanden von einem ruhigen Ticket abziehen (nicht von manuell geschickten)
      if (!t.who && t.late) {
        const calm = list.filter((x) => x.who && !x.late && !x.boost && !x.done).sort((a, b) => b.due - a.due)[0];
        if (calm) { t.who = calm.who; calm.who = null; }
      }
      const cu = customer(W, t.c), ct = W.contracts[t.c];
      if (t.who) {
        const e = C.staff.find((x) => x.id === t.who);
        t.left -= ticketSpeed(e) * ((t.roles || []).includes(e.role) ? 1.25 : 1) * (t.boost ? 1.3 : 1) * h;
        if (t.left <= 0) {
          t.done = true;
          if (!t.late) ct.sat = Math.min(100, ct.sat + 2 + (msHas(W, t.c, 'helpdesk') ? 2 : 0) + (e.trait === 'fluesterer' ? 2 : 0));
          C.tk = { done: (C.tk?.done || 0) + 1, late: (C.tk?.late || 0) + (t.late ? 1 : 0) };
          const bill = ticketBill(W, t);
          if (bill) { book(C, 'tk', bill); C.earned += bill; }
          if (t.zd) { if (t.late) C.zdLate = true; if (!list.some((x) => x !== t && x.zd && !x.done)) { if (!C.zdLate) AW.note(C, 'zdClean'); C.zdLate = false; } }
          if (!C.bot && rnd() < 0.2) clog(C, W, fill(pick(rnd() < 0.4 && FLAVOR.ticketsBy[cu.d] ? FLAVOR.ticketsBy[cu.d] : FLAVOR.tickets), { c: cu.name }), 'fun');
          continue;
        }
      }
      // Geduld vorbei: Der Kunde wird ungeduldig, und jedes weitere Mal etwas mehr
      if (W.t > t.due) {
        t.late++; t.due = W.t + patience(W, cu) * 0.5;
        ct.sat = Math.max(0, ct.sat - (4 + 2 * sz(cu)) * (t.sla ? 1.5 : 1) * q9(C));
        if (!C.bot && t.late <= 2) {
          clog(C, W, t.late === 1 ? `${cu.name} wartet auf das Ticket „${t.txt}“ und wird ungeduldig.${t.who ? '' : ' Gerade kümmert sich niemand darum.'}` : `${cu.name} beschwert sich: Das Ticket „${t.txt}“ liegt immer noch.`, 'ko');
          pop(W, cu.x, cu.y, 'warn', 'Wartet auf Ticket', C, true);
        }
      }
    }
  }
  W.tickets = W.tickets.filter((t) => !t.done);
}

function stepContracts(W, h) {
  const load = {};
  for (const [cid, ct] of Object.entries(W.contracts)) load[ct.co] = (load[ct.co] || 0) + ctLoad(customer(W, Number(cid)));
  for (const [cid, m] of Object.entries(W.managed || {})) for (const [s, x] of Object.entries(m)) load[x.co] = (load[x.co] || 0) + msLoad(customer(W, Number(cid)), s);
  const cap = {};
  for (const C of Object.values(W.companies)) {
    cap[C.id] = 2 + C.staff.reduce((a, e) => a + (e.sickUntil > W.t ? 0 : e.role === 'desk' ? 2 + e.skill * 0.6 : e.pid ? 0 : 0.5), 0);
  }
  for (const [cid, ct] of Object.entries(W.contracts)) {
    const C = W.companies[ct.co];
    if (!C) { delete W.contracts[cid]; continue; }
    book(C, 'wart', (ct.fee / 24) * h); C.earned += (ct.fee / 24) * h;
    if (C.bot && W.t - (ct.care ?? ct.since) > 100 && rnd() < 0.015 * h * pushOf(C)) ct.care = W.t; // Computer-Firmen pflegen ihre Kunden nebenbei
    const top = careCap(W, ct);
    // Stimmung: steigt langsam, solange kein Ticket zu lange liegt. Liegengebliebene Tickets drücken sie.
    const waiting = W.tickets?.some((t) => t.c === Number(cid) && t.late);
    if (!waiting) ct.sat = ct.sat > top ? Math.max(top, ct.sat - 0.15 * h) : Math.min(top, ct.sat + (0.25 + msSatBonus(W, cid)) * h);
    else ct.sat = Math.max(0, ct.sat - 0.3 * h);
    // Neue Tickets: große Kunden melden sich öfter, Patch-Management, Monitoring usw. verhindern viele Störungen
    const tcu = customer(W, Number(cid));
    if (tcu && rnd() < TICKET_RATE * h * ctLoad(tcu) * msDisrupt(W, cid) * (msHas(W, cid, 'helpdesk') ? 1.3 : 1) * (seasonFor(W, tcu)?.ticket || 1)) newTicket(W, C, tcu);
    // Zu teuer oder unzufrieden: Der Kunde schaut sich um
    const cu0 = customer(W, Number(cid));
    if (cu0 && !(ct.reviewAfter > W.t) && !W.tenders.some((T) => T.c === cu0.id)) {
      const ratio = ct.fee / marketFee(cu0);
      const pressure = Math.max(0, ratio - 0.95) * 1.5 + Math.max(0, (60 - ct.sat) / 60);
      if (rnd() < 0.012 * pressure * h) retender(W, cu0, ct);
    }
    const cev = currentEvent(W);
    if (cev?.sat && applies(cev, null, customer(W, Number(cid))?.d)) ct.sat = clamp(ct.sat + cev.sat * h, 0, 100);
    if (ct.sat < 15) {
      const cu = customer(W, Number(cid));
      delete W.contracts[cid];
      C.rep = Math.max(0, C.rep - 5);
      clog(C, W, `${cu.name} hat den Wartungsvertrag gekündigt, weil die Betreuung zu schlecht war. Das spricht sich rum. Stell Servicedesk-Leute ein, wenn du viele Verträge hast.${spice(FLAVOR.cancelBad, 0.4, { c: cu.name })}`, 'ko');
    } else if (ct.sat < 50 && !ct.warned) {
      ct.warned = true;
      const ucu = customer(W, Number(cid)); clog(C, W, `${ucu.name} ${pick(UNHAPPY)}${spice(MOOD_QUOTES.bad, 0.4)}`, 'ko');
    } else if (ct.sat >= 60) ct.warned = false;
  }
  stepManaged(W, h, load, cap);
  stepTickets(W, h);
}

// Managed Services: Einnahmen, Zufriedenheit, Kündigungen
function stepManaged(W, h, load, cap) {
  for (const k of ['msCool', 'msEnded', 'msLost']) for (const [key, until] of Object.entries(W[k] || {})) if (until <= W.t) delete W[k][key];
  for (const [cid, m] of Object.entries(W.managed || {})) {
    const cu = customer(W, Number(cid)), ct = W.contracts[cid];
    for (const [s, x] of Object.entries(m)) {
      const P = W.companies[x.co], M = MANAGED[s];
      if (!P || !cu) { delete m[s]; continue; }
      book(P, 'ms', (x.fee / 24) * h); P.earned += (x.fee / 24) * h;
      // Überlastung schadet dem Dienst. Beim eigenen Wartungskunden zählt aber auch, wie zufrieden er insgesamt ist:
      // Ein rundum zufriedener Kunde kündigt nicht wegen eines Dienstes, solange keine Tickets liegen bleiben.
      const mine = ct?.co === x.co, late = W.tickets?.some((t) => t.c === cu.id && t.late);
      const over = (load[x.co] || 0) > (cap[x.co] || 0), floor = mine && !late ? ct.sat - 25 : 0;
      x.sat = !over ? Math.min(100, x.sat + 0.3 * h) : Math.max(0, floor, x.sat - (mine && !late ? 0.4 : 1) * h);
      if (x.sat >= 50) x.warned = false;
      else if (!x.warned && !P.bot) { x.warned = true; clog(P, W, `${cu.name} ist mit ${M.name} nicht mehr zufrieden. Der Servicedesk kommt kaum hinterher.`, 'ko'); }
      let why = '';
      // Wechselt der Kunde den Wartungsdienstleister, nimmt er Dienste der alten Firma oft mit
      if (ct && ct.co !== x.co && x.since < ct.since && !x.chk) { x.chk = true; if (rnd() < 0.5) why = `ist für die Wartung zu ${W.companies[ct.co]?.name || 'einer anderen Firma'} gewechselt und kündigt auch ${M.name}.`; }
      const ratio = x.fee / msFee(cu, s);
      if (!why && ratio > 1.2 && rnd() < 0.003 * h * (ratio - 1.1) * 5) why = `findet ${M.name} zu teuer und kündigt den Dienst.`;
      if (!why && x.sat < 20) why = `kündigt ${M.name}, weil die Betreuung nicht klappt. Zu wenig Leute im Servicedesk?`;
      if (why) { delete m[s]; (W.msLost ||= {})[`${cu.id}:${s}:${x.co}`] = W.t + 168; clog(P, W, `${cu.name} ${why}`, 'ko'); }
    }
  }
}

function placeCorps(W, n = 4) {
  const taken = [...W.customers, ...W.plots].flatMap((p) => (p.kind === 'corp' || p.kind === 'stadium' ? [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => [p.x + dx, p.y + dy])) : [[p.x, p.y]]));
  let areas = freeAreas(W.map, taken);
  const order = CORPS.map((_, i) => i).sort(() => rnd() - 0.5).slice(0, n);
  let id = Math.max(0, ...W.customers.map((c) => c.id)) + 1;
  for (const i of order) {
    const K = CORPS[i], d = K.d.find((x) => DISTRICTS[x] && areas.some((a) => a.d === x)) || areas.find((a) => DISTRICTS[a.d]?.lvl >= 3)?.d;
    const list = areas.filter((a) => a.d === d);
    if (!list.length) continue;
    const a = pick(list);
    W.customers.push({ id: id++, name: K.name, d, x: a.x, y: a.y, kind: 'corp', look: K.look, services: K.services, size: 3, scale: 5.5, seats: seatsFor(5.5, rnd()), corp: i, persona: pick(Object.keys(PERSONAS)) });
    // Rund um den Bau (5×5) nichts anderes mehr hinsetzen
    areas = areas.filter((b) => Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) > 3);
    if (W.map.trees) W.map.trees = W.map.trees.filter(([tx, ty]) => Math.max(Math.abs(tx - a.x), Math.abs(ty - a.y)) > 1);
    worldLog(W, `${K.icon} ${K.name} eröffnet einen Standort im Stadtteil ${DISTRICTS[d].name}. Konzerne arbeiten nur mit großen Systemhäusern (ab Stufe 4).`);
  }
}

// Fußballstadion: einmal pro Welt, braucht Platz für 3×3 Kacheln
function placeStadium(W) {
  const taken = [...W.customers, ...W.plots].flatMap((p) => (p.kind === 'corp' || p.kind === 'stadium' ? [-2, -1, 0, 1, 2].flatMap((dy) => [-2, -1, 0, 1, 2].map((dx) => [p.x + dx, p.y + dy])) : [[p.x, p.y]]));
  const areas = freeAreas(W.map, taken), d = STADIUM.d.find((x) => DISTRICTS[x] && areas.some((a) => a.d === x));
  if (!d) return false;
  const a = pick(areas.filter((b) => b.d === d)), id = Math.max(0, ...W.customers.map((c) => c.id)) + 1;
  W.customers.push({ id, name: STADIUM.name, d, x: a.x, y: a.y, kind: 'stadium', services: [...STADIUM.services], size: 3, scale: STADIUM.scale, seats: seatsFor(STADIUM.scale, rnd()), persona: pick(Object.keys(PERSONAS)), since: W.t });
  if (W.map.trees) W.map.trees = W.map.trees.filter(([tx, ty]) => Math.max(Math.abs(tx - a.x), Math.abs(ty - a.y)) > 1);
  worldLog(W, `${STADIUM.icon} Im Stadtteil ${DISTRICTS[d].name} steht jetzt die ${STADIUM.name}, Heimat des ${STADIUM.club}. Die Flutlichter sieht man bis ins Dorf.`);
  return true;
}

// Flughafen: liegt außerhalb des Spielfelds auf dem hinteren Inselrand (y < 0). Die Karte zeichnet Startbahn und
// Terminal; der Kunde steht am Terminal, x passt zur Zeichnung in map3d.js (rimLayout).
function placeAirport(W) {
  const w = W.map.w || MAP_W, x = Math.round((w - 1) / 2) - 3, d = districtAt(x, 0);
  const id = Math.max(0, ...W.customers.map((c) => c.id)) + 1;
  W.customers.push({ id, name: AIRPORT.name, d, x, y: -3, kind: 'airport', services: [...AIRPORT.services], size: 3, scale: AIRPORT.scale, seats: seatsFor(AIRPORT.scale, rnd()), persona: pick(Object.keys(PERSONAS)), since: W.t });
  worldLog(W, `${AIRPORT.icon} Am Inselrand hinter dem Stadtteil ${DISTRICTS[d].name} hat der ${AIRPORT.name} eröffnet. Ab und zu sieht man jetzt Flugzeuge über der Stadt.`);
}

function stepWorld(W, h) {
  const year = Math.floor(W.t / 2016); // 12 Spielwochen = 1 Jahr
  W.t += h;
  if (Math.floor(W.t / 2016) > year) worldLog(W, `🎆 Frohes neues Jahr! Byte City startet ins Jahr ${year + 2}. Über der Stadt knallt das Feuerwerk.`);
  // Balancing 2026-12: Gehälter wurden etwa verdoppelt. Bestehende Welten einmal nachziehen.
  if (!W.bal2) {
    W.bal2 = true;
    const up = (e) => { if (e.sal > 0) e.sal = Math.round((e.sal * 1.5) / 10) * 10; };
    for (const C of Object.values(W.companies)) { C.staff.forEach(up); if (!C.bot && C.pol.maxPayroll < 1500) C.pol.maxPayroll = 1500; }
    W.apps.forEach(up);
  }
  for (const cu of W.customers) if (!cu.persona) cu.persona = pick(Object.keys(PERSONAS));
  // Firmenchronik 2026-12: bestehende Firmen bekommen ihre Gründung und die aktuelle Stufe nachgetragen
  for (const C of Object.values(W.companies)) if (!C.bot && !C.chron) {
    C.chron = [{ t: C.created || 0, icon: '🚀', text: `Gegründet im Stadtteil ${DISTRICTS[C.d].name}` }];
    if (C.lvl > 1) C.chron.push({ t: Math.round(W.t * 10) / 10, icon: '⭐', text: `Stufe ${C.lvl} erreicht: ${LEVELS[C.lvl].name}` });
    C.firstWin = C.done > 0; C.firstHire = C.staff.length > 1;
  }
  // Stadtteile 2026-12: Kundengröße schwankt, große Kunden wollen Referenzen. Bestehende Welten einmal nachziehen.
  // Namen 2026-12: doppelte Nachnamen in bestehenden Welten umbenennen (Gebäudeart bleibt gleich)
  if (!W.names2) {
    W.names2 = true;
    const names = new Set(), surnames = new Set();
    for (const cu of W.customers) {
      const last = cu.name.split(' ').pop(), base = cu.name.slice(0, -last.length - 1);
      const isP = NAME_PARTS[cu.d]?.some((x) => x[1] === 'P' && x[0] === base);
      if (isP && surnames.has(last)) { const old = cu.name; cu.name = customerName(cu.d, rnd, names, surnames, cu.kind).name; worldLog(W, `${old} heißt jetzt ${cu.name}.`); }
      else { names.add(cu.name); if (isP) surnames.add(last); names.add(`#${base}`); }
    }
  }
  if (!W.bal3) {
    W.bal3 = true;
    for (const cu of W.customers) if (cu.scale == null) { cu.scale = pick(SCALE[cu.d]); cu.seats = seatsFor(cu.scale, rnd()); }
    for (const C of Object.values(W.companies)) { C.refs ||= {}; for (const [d, from] of Object.entries(REF_FROM)) if (C.lvl >= DISTRICTS[d].lvl && (C.refs[from] || 0) < REF_NEED) C.refs[from] = REF_NEED; }
  }
  // Karte 2026-12 auf 64×64 erweitert: bestehende Welten bekommen die neuen Stadtteile dazu, alles Alte bleibt, wo es ist
  if (!W.map64) {
    W.map64 = true;
    if ((W.map.w || 40) < MAP_W) {
      const keep = { used: [...W.customers, ...W.plots].map((p) => [p.x, p.y]), names: new Set(W.customers.map((c) => c.name)), surnames: new Set(),
        nextId: Math.max(0, ...W.customers.map((c) => c.id)) + 1 };
      const add = generateCity((W.seed || 1) + 64, NEW_DISTRICTS, keep);
      W.map.w = MAP_W; W.map.h = MAP_H; W.map.roads = add.roads; W.map.water = add.water; W.map.trees = [...(W.map.trees || []), ...add.trees];
      W.customers.push(...add.customers); W.plots.push(...add.plots);
      worldLog(W, 'Die Stadt wächst: Weiler, Vorstadt, Technologiepark, Seeufer und Innenstadt sind neu auf der Karte.');
    }
  }
  // Monitoring und Patch-Management sind seit 2026-12 ein Dienst (Schlüssel patch)
  if (!W.rmm) {
    W.rmm = true;
    for (const m of Object.values(W.managed || {})) if (m.monitor) { if (m.patch) m.patch.fee += m.monitor.fee; else m.patch = m.monitor; delete m.monitor; }
    for (const O of W.msOffers || []) if (O.s === 'monitor') O.s = 'patch';
    W.msOffers = (W.msOffers || []).filter((O, i, a) => a.findIndex((x) => x.c === O.c && x.s === O.s && x.co === O.co) === i);
    for (const ct of Object.values(W.contracts)) if (ct.hint === 'monitor') ct.hint = 'patch';
  }
  // Konzerne: 4 Stück pro Welt, als großer Bau über 3×3 Kacheln
  if (!W.corps) { W.corps = true; placeCorps(W); }
  if (!W.stadium) { W.stadium = true; placeStadium(W); }
  if (!W.airport) { W.airport = true; placeAirport(W); }
  // Stadtgeflüster: ab und zu eine harmlose Meldung über eine Firma
  if (W.nextGossip == null) W.nextGossip = W.t + ri(4, 8);
  if (W.t >= W.nextGossip) {
    W.nextGossip = W.t + ri(5, 10);
    const firms = Object.values(W.companies);
    if (firms.length) worldLog(W, `Stadtgeflüster: ${fill(variant(W, 'gossip', FLAVOR.gossip), { f: pick(firms).name })}`);
  }
  updateBotPush(W);
  for (const C of Object.values(W.companies)) stepCompany(C, W, h);
  stepContracts(W, h);
  // Angebote für Managed Services: Der Kunde lässt sich ein paar Stunden Zeit
  if (W.msOffers?.length) { const due = W.msOffers.filter((O) => O.at <= W.t); W.msOffers = W.msOffers.filter((O) => O.at > W.t); due.forEach((O) => msResolve(W, O)); }
  // Ab und zu ein Cyberangriff irgendwo in der Stadt
  for (const cu of W.customers) if (W.contracts[cu.id] && rnd() < 0.0012 * h) cyberAttack(W, cu);
  // Computer-Firmen machen nebenbei Zertifikate
  for (const C of Object.values(W.companies)) {
    if (!C.bot || rnd() > 0.01 * h * pushOf(C)) continue;
    const k = Object.keys(CERTS).find((x) => !hasCert(C, x) && CERTS[x].gate?.some((s) => SERVICES[s].lvl <= C.lvl) && C.cash > CERTS[x].cost * 3);
    const e = k && C.staff.find((x) => CERTS[k].roles.includes(x.role) && avail(x, W) && (!CERTS[k].need || x.certs?.includes(CERTS[k].need)) && !x.certs?.includes(k));
    if (e) { book(C, 'schul', -CERTS[k].cost); e.trainUntil = W.t + CERTS[k].hours; e.trainCert = k; }
    for (const A of Object.values(FIRM_CERTS)) if (!C[A.has] && !C[A.run] && C.lvl >= A.lvl && (!A.staff || hasCert(C, A.staff)) && C.cash > A.price * 3) { book(C, 'schul', -A.price); C[A.run] = { end: W.t + A.hours }; break; }
  }
  // Computer-Firmen verkaufen gelegentlich Dienste an ihre Kunden
  for (const C of Object.values(W.companies)) {
    if (!C.bot || rnd() > 0.02 * h * pushOf(C)) continue;
    const mine = contractsOf(W, C.id);
    if (!mine.length) continue;
    const cu = customer(W, Number(pick(mine)[0]));
    const s = Object.keys(MANAGED).filter((k) => !msBlock(C, W, cu, k)).sort((a, b) => msInterest(W, cu, b) - msInterest(W, cu, a))[0];
    if (s) (W.msOffers ||= []).push({ c: cu.id, s, co: C.id, pct: ri(19, 21) * 5, at: W.t + ri(3, 8) });
  }

  // Neue Anfragen
  const ev = currentEvent(W);
  // Mehr Firmen in der Stadt = etwas mehr Nachfrage, damit am Anfang alle eine Chance haben
  // Große Karte 2026-12: Die Nachfrage verteilt sich auf mehr Kunden. Gesamtmenge hängt an der Zahl der Firmen, nicht an der Kartengröße.
  const spread = 27 / Math.max(27, W.customers.filter((c) => !special(c)).length);
  const demand = clamp(0.6 + Object.keys(W.companies).length * 0.1, 1, 3) * spread * 0.8; // Balancing 2026-12: mehr Projektarten und Großaufträge, dafür etwas weniger Einzelanfragen
  for (const cu of W.customers) {
    if (W.tenders.some((T) => T.c === cu.id) || (W.busyUntil[cu.id] || 0) > W.t) continue;
    let rate = cu.corp != null ? CORP_RATE : cu.kind === 'stadium' || cu.kind === 'airport' ? STADIUM_RATE * demand : (TENDER_RATE[cu.d] ?? 0.05) * demand;
    let s;
    if (ev?.rate && applies(ev, null, cu.d)) {
      const hit = ev.services ? cu.services.filter((x) => ev.services.includes(x)) : cu.services;
      if (hit.length) { rate *= ev.rate; s = pick(hit); }
    }
    const sea = seasonFor(W, cu);
    if (sea?.tender) { rate *= sea.tender; if (!s && rnd() < 0.6) { const hit = cu.services.filter((x) => sea.services.includes(x)); if (hit.length) s = pick(hit); } }
    if (rnd() < rate * h) newTender(W, cu, s && rnd() < 0.5 ? s : undefined);
  }
  // Automatische Angebote und Fristende
  for (const T of [...W.tenders]) {
    for (const C of Object.values(W.companies)) {
      if (!C.pol.autoBid || T.bids[C.id] || lockReason(C, W, T) || C.cash < -2000) continue;
      const areas = polAreas(C);
      if (areas.length && !areas.includes(AREA_OF[T.s])) continue;
      if (C.pol.onlyFree && !SERVICES[T.s].contract && (C.bot ? !freeStaff(C, W, SERVICES[T.s].roles).length : spareStaff(C, W, SERVICES[T.s].roles) <= 0)) continue; // Computer-Firmen wie bisher, damit die Balance bleibt
      if (C.bot) { if (rnd() > 0.5 * h * pushOf(C)) continue; T.bids[C.id] = { pct: clamp(C.pol.pct + ri(-1, 1) * 5, 80, 110) }; }
      else {
        if (T.bud > autoBidCap(C)) continue; // große Aufträge bleiben Chefsache
        placeBid(W, C, T, C.pol.pct);
        clog(C, W, `Richtlinie: Angebot für ${customer(W, T.c).name} abgegeben (${SERVICES[T.s].name}, ${C.pol.pct} % vom Budget).`, 'auto');
      }
    }
    if (W.t >= T.end) resolveTender(W, T);
  }
  // Arbeitsmarkt
  W.apps = W.apps.filter((a) => a.until > W.t);
  stepAlumni(W);
  if (W.t >= W.nextApps && ev?.apps !== 'stop') {
    W.nextApps = W.t + 4;
    const players = Object.keys(W.companies).length;
    const n = ri(1, 2) + (players > 4 ? 1 : 0);
    for (let i = 0; i < n && W.apps.length < 4 + players; i++) W.apps.push(applicant(W));
  }
  // Erfolge: Abzeichen und Wochentitel
  AW.step(W, awardHelpers);
  GR.step(W, growthHelpers);
  YR.step(W, yearHelpers);
  if (W.t - (W.goalCheck || 0) >= 0.5) { W.goalCheck = W.t; GL.step(W, goalHelpers(W)); }
  // Saisonzeiten: Beginn und Ende im Bericht
  const seaNow = seasonsAt(W.t).map((x) => x.id).join(',');
  if (W.season == null) W.season = seaNow;
  else if (W.season !== seaNow) {
    const was = W.season.split(',').filter(Boolean);
    for (const S of SEASONS) {
      const on = seaNow.split(',').includes(S.id), before = was.includes(S.id);
      if (on === before) continue;
      worldLog(W, `${S.icon} ${on ? S.text : S.end}`);
      for (const C of Object.values(W.companies)) if (!C.bot) clog(C, W, `${S.icon} ${on ? S.text : S.end}`);
    }
    W.season = seaNow;
  }
  if (!W.cert2) { W.cert2 = true; for (const C of Object.values(W.companies)) for (const e of C.staff) { if (e.certs?.includes('security') && !e.certs.includes('secbase')) e.certs.push('secbase'); if (e.certs?.includes('microsoft') && !e.certs.includes('m365s')) e.certs.push('m365s'); } }
  if (!W.svc3) { W.svc3 = true; for (const cu of W.customers) addNeeds(cu); }
  if (!W.svc4) { W.svc4 = true; for (const cu of W.customers) addCourse(cu); }
  stepCustomerLife(W, h);
  W.nextBig ??= W.t + ri(48, 96);
  if (W.t >= W.nextBig) { if (!W.tenders.some((T) => T.big)) newBigJob(W); W.nextBig = W.t + ri(72, 120); }
  // Zero-Day-Welle: selten, trifft viele Wartungskunden gleichzeitig
  W.nextWave ??= W.t + ri(240, 480);
  if (W.t >= W.nextWave) { zeroDayWave(W); W.nextWave = W.t + ri(300, 600); }
  // Weltereignisse
  if (W.event && W.event.until <= W.t) { worldLog(W, `Vorbei: ${currentEvent(W)?.name}.`); W.event = null; }
  if (!W.event && W.t >= W.nextEvent) {
    const e = pick(WORLD_EVENTS.filter((x) => x.id !== W.lastEventId && (!x.months || x.months.includes(monthOf(W.t)))));
    const hours = e.hours || 48;
    W.event = { id: e.id, until: W.t + hours };
    W.lastEventId = e.id;
    W.nextEvent = W.t + hours + ri(48, 96);
    if (typeof e.apps === 'number') for (let i = 0; i < e.apps; i++) W.apps.push(applicant(W));
    worldLog(W, `Ereignis: ${e.name}. ${e.text} (${hours >= 24 ? `${Math.round(hours / 24 * 10) / 10} Spieltage`.replace('.', ',') : `${hours} Spielstunden`})`);
    for (const C of Object.values(W.companies)) if (!C.bot) clog(C, W, `Ereignis in der Stadt: ${e.name}. ${e.text}`, 'ok');
  }
}

const NBG_NAMES = ['Am Sonnenhang', 'Wiesengrund', 'Lindenhof', 'Neue Mitte', 'Am Bachlauf', 'Kirschgarten', 'Am Windrad', 'Glasfaserring', 'Birkenweg', 'Obere Au'];
const growthHelpers = {
  rnd, ri, worldLog, newBusiness, districtName: (d) => DISTRICTS[d].name,
  busy: (W) => [...W.customers.map((c) => [c.x, c.y, c.kind === 'corp' || c.kind === 'stadium' ? 3 : 2]), ...W.plots.map((p) => [p.x, p.y, 3]),
    ...Object.values(W.companies).flatMap((C) => [[C.x, C.y, 3], ...(C.branches || []).map((b) => [b.x, b.y, 3])]), ...(W.map.sites || []).map(([x, y]) => [x, y, 2])],
  areaName: (W) => { const used = new Set(W.nbgNames || []); const n = pick(NBG_NAMES.filter((x) => !used.has(x))) || `Neubaugebiet ${(W.nbgCount || 0) + 1}`; (W.nbgNames ||= []).push(n); return n; },
};
const yearHelpers = { chron, clog, worldLog, pop, value: (C, W) => value(C, W), customerName: (W, id) => customer(W, id)?.name || null };
const awardHelpers = { clog, worldLog, pop, contractsOf: (W, id) => contractsOf(W, id), roomCount: Object.keys(ROOMS).length };
const goalHelpers = (W) => ({ clog, pop, eur, book, extra: (C) => ({ contracts: contractsOf(W, C.id).length, certs: Object.keys(CERTS).filter((k) => hasCert(C, k)).length }) });

export function advance(W, hours) {
  let dh = Math.min(hours, MAX_CATCHUP_HOURS);
  while (dh > 1e-9) { const h = Math.min(0.1, dh); stepWorld(W, h); dh -= h; }
}

// Bringt die Welt auf die aktuelle Echtzeit
export function tick(W, now = Date.now()) {
  const dh = (now - W.lastReal) / 1000 / SPEEDS[W.speed].secPerHour;
  W.lastReal = now;
  if (dh > 0) advance(W, dh);
}

// ---------- Aktionen der Spieler ----------

export function act(W, companyId, a) {
  const C = W.companies[companyId];
  if (!C) throw new GameError('Du hast in dieser Welt noch keine Firma.');
  const emp = (id) => { const e = C.staff.find((x) => x.id === Number(id)); if (!e) throw new GameError('Mitarbeiter nicht gefunden'); return e; };
  switch (a?.type) {
    case 'bid': {
      const T = W.tenders.find((x) => x.id === Number(a.tenderId));
      if (!T) throw new GameError('Diese Anfrage ist schon vorbei.');
      placeBid(W, C, T, a.pct);
      return `Angebot abgegeben: ${customer(W, T.c).name}`;
    }
    case 'withdraw': {
      const T = W.tenders.find((x) => x.id === Number(a.tenderId));
      if (T) delete T.bids[C.id];
      return 'Angebot zurückgezogen';
    }
    case 'assign': {
      const e = emp(a.employeeId), P = C.projects.find((x) => x.id === Number(a.projectId));
      if (!P) throw new GameError('Projekt nicht gefunden');
      if (e.sickUntil > W.t) throw new GameError(`${e.name} ist krank.`);
      if (e.trainUntil > W.t) throw new GameError(`${e.name} ist gerade in einer Schulung.`);
      if (e.busyUntil > W.t) throw new GameError(`${e.name} ist gerade nicht im Büro.`);
      e.pid = P.id; e.auto = false; delete e.ticketHold;
      return null;
    }
    case 'unassign': {
      const e = emp(a.employeeId); e.pid = 0; e.auto = false;
      if (C.pol.ticketHelp !== false && (W.tickets || []).some((t) => t.co === C.id && !t.done)) e.ticketHold = W.t + TICKET_HOLD;
      return null;
    }
    case 'hire': {
      const ap = W.apps.find((x) => x.id === Number(a.appId));
      if (!ap) throw new GameError('Zu spät: Diese Person ist nicht mehr auf dem Arbeitsmarkt.');
      const e = hire(C, W, ap);
      return `${e.name} eingestellt`;
    }
    case 'fire': {
      const e = emp(a.employeeId);
      if (e.founder) throw new GameError('Den Gründer kann man nicht entlassen.');
      if (e.hiredAt != null && W.t - e.hiredAt < 48) {
        leave(C, W, e, `${e.name} wurde in der Probezeit entlassen. Keine Abfindung.`);
        return `${e.name} entlassen (Probezeit)`;
      }
      const sev = e.sal * 3;
      book(C, 'abf', -sev);
      C.staff.forEach((x) => { if (x !== e) x.mot = Math.max(0, x.mot - 5); });
      leave(C, W, e, `${e.name} wurde entlassen. Abfindung ${eur(sev)}, das Team ist etwas demotiviert.`);
      return `${e.name} entlassen`;
    }
    case 'train': {
      const e = emp(a.employeeId);
      if (!avail(e, W)) throw new GameError(`${e.name} ist gerade nicht frei.`);
      if (e.skill >= 10) throw new GameError(`${e.name} hat schon die höchste Stufe.`);
      const cost = (C.rooms.schulung ? 150 : 250) * shownLevel(e);
      if (C.cash < cost) throw new GameError(`Die Schulung kostet ${eur(cost)}. Dafür reicht dein Kontostand nicht.`);
      book(C, 'schul', -cost); e.trainUntil = W.t + 8; delete e.trainCert;
      clog(C, W, `${e.name} ist für 8 Stunden in einer Schulung (${eur(cost)}).`);
      return `${e.name} ist in der Schulung`;
    }
    case 'loan': {
      const amount = Math.round(Number(a.amount) / 500) * 500;
      if (!Number.isFinite(amount) || amount < 500) throw new GameError('Ungültiger Betrag');
      const room = creditRoom(C, W);
      if (amount > room) throw new GameError(room >= 500 ? `Die Bank gibt dir gerade höchstens ${eur(room)}.` : 'Die Bank gibt dir gerade keinen weiteren Kredit.');
      book(C, 'kred', amount); C.loan = (C.loan || 0) + Math.round(amount * (1 + LOAN_FEE));
      clog(C, W, `Kredit über ${eur(amount)} aufgenommen. Die Bank holt sich ${eur(Math.round(amount * (1 + LOAN_FEE)))} nach und nach zurück.`, 'ok');
      return null; // Meldung kommt über das Firmenprotokoll
    }
    case 'repay': {
      const amount = Math.min(C.loan || 0, Math.round(Number(a.amount)));
      if (!Number.isFinite(amount) || amount <= 0) throw new GameError('Da ist nichts zurückzuzahlen.');
      if (C.cash - amount < 0) throw new GameError('Dafür reicht dein Kontostand nicht.');
      book(C, 'tilg', -amount); C.loan -= amount; if (C.loan < 1) { C.loan = 0; C.bridge = false; }
      return C.loan ? `${eur(amount)} zurückgezahlt.` : 'Kredit komplett zurückgezahlt.';
    }
    case 'ticket': {
      const t = W.tickets?.find((x) => x.id === Number(a.ticketId) && x.co === C.id);
      if (!t) throw new GameError('Das Ticket ist schon erledigt.');
      const taken = new Set(W.tickets.filter((x) => x.co === C.id && x !== t).map((x) => x.who));
      const e = C.staff.filter((x) => autoFree(x, W) && !taken.has(x.id)).sort((x, y) => ticketFit(y, t) - ticketFit(x, t))[0];
      if (!e) throw new GameError('Gerade ist niemand frei. Alle stecken in Projekten oder anderen Tickets.');
      t.who = e.id; t.boost = true;
      return `${e.name} kümmert sich sofort um „${t.txt}“ bei ${customer(W, t.c).name}.`;
    }
    case 'certify': {
      const e = emp(a.employeeId), k = own(CERTS, a.cert);
      if (!k) throw new GameError('Dieses Zertifikat gibt es nicht.');
      if (!k.roles.includes(e.role)) throw new GameError(`${k.name} ist nichts für ${ROLES[e.role]}.`);
      if (e.certs?.includes(a.cert)) throw new GameError(`${e.name} hat das schon.`);
      if (k.need && !e.certs?.includes(k.need)) throw new GameError(`Dafür braucht ${e.name} zuerst ${CERTS[k.need].name}.`);
      if (!avail(e, W)) throw new GameError(`${e.name} ist gerade nicht frei.`);
      const cost = Math.round(k.cost * (C.rooms.schulung ? 0.7 : 1));
      if (C.cash < cost) throw new GameError(`Die Zertifizierung kostet ${eur(cost)}. Dafür reicht dein Kontostand nicht.`);
      book(C, 'schul', -cost); e.trainUntil = W.t + k.hours; e.trainCert = a.cert;
      clog(C, W, `${e.name} lernt für ${k.name} (${k.hours} Stunden, ${eur(cost)}).`);
      return `${e.name} lernt für ${k.name}`;
    }
    case 'plan': {
      const e = emp(a.employeeId);
      if (e.plan) throw new GameError(`Für ${e.name} ist schon etwas vorgemerkt.`);
      let cost, what;
      if (a.cert != null) {
        const k = own(CERTS, a.cert);
        if (!k) throw new GameError('Dieses Zertifikat gibt es nicht.');
        if (!k.roles.includes(e.role)) throw new GameError(`${k.name} ist nichts für ${ROLES[e.role]}.`);
        const learning = (x) => e.trainCert === x && e.trainUntil > W.t;
        if (e.certs?.includes(a.cert) || learning(a.cert)) throw new GameError(`${e.name} hat das schon oder lernt gerade dafür.`);
        if (k.need && !e.certs?.includes(k.need) && !learning(k.need)) throw new GameError(`Dafür braucht ${e.name} zuerst ${CERTS[k.need].name}.`);
        cost = Math.round(k.cost * (C.rooms.schulung ? 0.7 : 1)); what = k.name;
      } else {
        if (e.skill >= 10) throw new GameError(`${e.name} hat schon die höchste Stufe.`);
        cost = (C.rooms.schulung ? 150 : 250) * shownLevel(e); what = 'Schulung';
      }
      if (!Number.isFinite(cost) || C.cash < cost) throw new GameError(`Das kostet ${eur(cost)}. Dafür reicht dein Kontostand nicht.`);
      book(C, 'schul', -cost); e.plan = a.cert != null ? { cert: String(a.cert), cost } : { cost };
      clog(C, W, `${what} für ${e.name} vorgemerkt und bezahlt (${eur(cost)}). Geht los, sobald ${e.name} Luft hat. Bis dahin plant die Automatik ${e.name} nicht mehr ein.`);
      return `${what} für ${e.name} vorgemerkt`;
    }
    case 'unplan': {
      const e = emp(a.employeeId);
      if (!e.plan) throw new GameError('Da ist nichts vorgemerkt.');
      book(C, 'schul', e.plan.cost); delete e.plan;
      return `Vormerkung für ${e.name} gestrichen, das Geld ist zurück.`;
    }
    case 'room': {
      const r = own(ROOMS, a.room);
      if (!r) throw new GameError('Unbekannter Raum');
      if (C.rooms[a.room]) throw new GameError('Den Raum hast du schon.');
      if (r.lvl > C.lvl) throw new GameError(`${r.name} gibt es ab Stufe ${r.lvl}.`);
      if (C.cash < r.price) throw new GameError(`${r.name} kostet ${eur(r.price)}.`);
      book(C, 'ausb', -r.price); C.rooms[a.room] = true;
      clog(C, W, `${r.name} gebaut (${eur(r.price)}). ${r.text}`, 'ok');
      return `${r.name} gebaut`;
    }
    case 'teamevent': {
      const T = own(TEAM_EVENTS, a.kind);
      if (!T) throw new GameError('Unbekanntes Teamevent');
      if (W.t < (C.teamEventAt ?? -1e9) + TEAM_EVENT_COOL) throw new GameError('Das letzte Teamevent ist noch nicht lange her. Höchstens eins pro Spielwoche.');
      const cost = T.perHead * C.staff.length;
      if (C.cash < cost) throw new GameError(`${T.name} kostet ${eur(cost)}. Dafür reicht dein Kontostand nicht.`);
      book(C, 'team', -cost);
      C.teamEventAt = W.t;
      C.staff.forEach((e) => { e.mot = Math.min(100, e.mot + T.mot); if (e.mot >= 30) e.lowSince = null; });
      pop(W, C.x, C.y, a.kind === 'grill' ? 'grill' : 'party', T.name, C);
      news(W, 'teamevent', { f: C.name, s: T.name });
      AW.note(C, 'teamEvent');
      clog(C, W, `${T.icon} ${T.name} für ${eur(cost)}. ${pick(FLAVOR.teamEvent[a.kind])} Das Team ist spürbar besser gelaunt.`, 'ok');
      return `${T.name} gefeiert`;
    }
    case 'audit': {
      const A = own(FIRM_CERTS, a.cert ?? 'iso27001');
      if (!A) throw new GameError('Unbekanntes Zertifikat');
      if (C[A.has]) throw new GameError(`Deine Firma ist schon ${A.name} zertifiziert.`);
      if (C[A.run]) throw new GameError('Das Audit läuft schon.');
      if (C.lvl < A.lvl) throw new GameError(`Das Audit für ${A.name} gibt es ab Stufe ${A.lvl}.`);
      if (A.staff && !hasCert(C, A.staff)) throw new GameError(`Für das Audit braucht jemand im Team das ${CERTS[A.staff].name}.`);
      if (C.cash < A.price) throw new GameError(`Das Audit kostet ${eur(A.price)}.`);
      book(C, 'schul', -A.price); C[A.run] = { end: W.t + A.hours };
      clog(C, W, `Die Auditoren für ${A.name} sind im Haus (${eur(A.price)}, etwa ${A.hours} Spielstunden). Sie schauen in jeden Schrank.`, 'ok');
      return `Audit für ${A.name} gestartet`;
    }
    case 'upgrade': {
      const nb = BUILDINGS[stageOf(C) + 1];
      if (!nb) throw new GameError('Dein Firmensitz ist schon ganz ausgebaut.');
      if (C.build) throw new GameError('Es wird schon gebaut.');
      if (nb.lvl > C.lvl) throw new GameError(`Den Ausbau ${nb.zu} ${nb.name} gibt es ab Firmenstufe ${nb.lvl}.`);
      if (C.cash < nb.price) throw new GameError(`Der Ausbau ${nb.zu} ${nb.name} kostet ${eur(nb.price)}.`);
      book(C, 'ausb', -nb.price);
      C.build = { stage: stageOf(C) + 1, start: W.t, end: W.t + nb.hours };
      clog(C, W, `Die Bauarbeiten ${nb.zu} ${nb.name} haben begonnen (${eur(nb.price)}, ${nb.hours} Spielstunden). Bis dahin geht der Betrieb normal weiter.`, 'ok');
      return `Ausbau ${nb.zu} ${nb.name} gestartet`;
    }
    case 'branch': {
      const d = own(DISTRICTS, a.d);
      if (!d) throw new GameError('Unbekannter Stadtteil');
      if (C.lvl < BRANCH.lvl) throw new GameError(`Niederlassungen gibt es ab Firmenstufe ${BRANCH.lvl}.`);
      if ((C.branches?.length || 0) >= C.lvl - 2) throw new GameError(`Mit Stufe ${C.lvl} kannst du höchstens ${C.lvl - 2} Niederlassung${C.lvl - 2 === 1 ? '' : 'en'} haben.`);
      if (d.lvl > C.lvl) throw new GameError(`Den Stadtteil ${d.name} schaltest du mit Stufe ${d.lvl} frei.`);
      if (C.d === a.d || C.branches?.some((b) => b.d === a.d)) throw new GameError(`Im Stadtteil ${d.name} bist du schon vertreten.`);
      if (C.cash < BRANCH.price) throw new GameError(`Eine Niederlassung kostet ${eur(BRANCH.price)}.`);
      const plot = freePlotList(W).find((p) => p.d === a.d);
      if (!plot) throw new GameError(`Im Stadtteil ${d.name} ist kein Grundstück mehr frei.`);
      book(C, 'ausb', -BRANCH.price);
      C.branches = [...(C.branches || []), { x: plot.x, y: plot.y, d: a.d, until: W.t + BRANCH.hours }];
      clog(C, W, `Niederlassung im Stadtteil ${d.name} wird eingerichtet (${eur(BRANCH.price)}, ${BRANCH.hours} Spielstunden).`, 'ok');
      return `Niederlassung im Stadtteil ${d.name} wird gebaut`;
    }
    case 'poach': {
      const cid = Number(a.customerId), ct = W.contracts[cid], cu = customer(W, cid);
      if (!ct || !cu) throw new GameError('Dieser Kunde hat keinen Wartungsvertrag.');
      if (ct.co === C.id) throw new GameError('Das ist schon dein Kunde.');
      if (ct.sat >= 50) throw new GameError('Der Kunde ist zufrieden und lässt sich nicht abwerben.');
      if (DISTRICTS[cu.d].lvl > C.lvl) throw new GameError(`Den Stadtteil ${DISTRICTS[cu.d].name} schaltest du mit Stufe ${DISTRICTS[cu.d].lvl} frei.`);
      const kl = kritisLock(C, cu);
      if (kl) throw new GameError(kl);
      const H = W.companies[ct.co];
      if (W.t - H.created < PROTECT_HOURS) throw new GameError(`${H.name} ist neu in der Stadt und noch geschützt.`);
      const key = `${cid}:${C.id}`;
      if ((W.poachCooldown[key] || 0) > W.t) throw new GameError('Du hast es dort gerade erst versucht. Warte etwas.');
      const cost = ct.fee * 3;
      if (C.cash < cost) throw new GameError(`Ein Abwerbe-Angebot kostet ${eur(cost)} (Rabatt für den Kunden).`);
      book(C, 'vert', -cost);
      W.poachCooldown[key] = W.t + 12;
      const chance = 0.3 + 0.5 * (C.rep / (C.rep + H.rep + 1));
      if (rnd() < chance) {
        W.contracts[cid] = { co: C.id, fee: Math.round(ct.fee * 0.9), sat: 70, since: W.t };
        W.lastWinner[cid] = C.id;
        AW.note(C, 'poachC');
        pop(W, cu.x, cu.y, 'switch', `Wechselt zu ${C.name}`, C);
        clog(C, W, `Abgeworben: ${cu.name} ist jetzt dein Wartungskunde (+${eur(ct.fee * 0.9)} pro Tag).`, 'ok');
        clog(H, W, `${C.name} hat dir ${cu.name} abgeworben. Halte deine Kunden mit genug Servicedesk zufrieden.`, 'ko');
        news(W, 'poach', { g: C.name, c: cu.name, f: H.name });
        return `${cu.name} abgeworben`;
      }
      clog(C, W, `${cu.name} bleibt vorerst bei ${H.name}. Das Abwerbe-Angebot (${eur(cost)}) hat nicht gereicht.`, 'ko');
      clog(H, W, `${C.name} hat versucht, dir ${cu.name} abzuwerben. Der Kunde ist geblieben.`, 'ko');
      return `${cu.name} bleibt bei ${H.name}`;
    }
    case 'policy': {
      const p = a.policy && typeof a.policy === 'object' ? a.policy : {};
      if ('autoAssign' in p) C.pol.autoAssign = !!p.autoAssign;
      if ('autoBid' in p) C.pol.autoBid = !!p.autoBid;
      if ('onlyFree' in p) C.pol.onlyFree = !!p.onlyFree;
      if ('autoHire' in p) C.pol.autoHire = !!p.autoHire;
      if ('ticketHelp' in p) C.pol.ticketHelp = !!p.ticketHelp;
      if ('pct' in p) C.pol.pct = clamp(Math.round(Number(p.pct) / 5) * 5 || 90, 60, 120);
      if ('maxBudget' in p) C.pol.maxBudget = clamp(Math.round(Number(p.maxBudget)) || 0, 0, 1e6);
      if ('maxPayroll' in p) C.pol.maxPayroll = clamp(Math.round(Number(p.maxPayroll)) || 0, 0, 1e6);
      if (Array.isArray(p.areas)) { C.pol.areas = [...new Set(p.areas.filter((x) => own(AREAS, x)))]; delete C.pol.services; }
      if (Array.isArray(p.hireRoles)) C.pol.hireRoles = [...new Set(p.hireRoles.filter((r) => own(ROLES, r)))];
      return null;
    }
    case 'rename': {
      const name = cleanName(a.name, 28);
      if (name.length < 2) throw new GameError('Der Firmenname braucht mindestens 2 Zeichen.');
      if (Object.values(W.companies).some((x) => x !== C && x.name.toLowerCase() === name.toLowerCase())) throw new GameError('Diesen Namen hat schon eine andere Firma.');
      C.name = name;
      return 'Firmenname gespeichert';
    }
    case 'profile': {
      if (a.logo) {
        if (typeof a.logo !== 'object') throw new GameError('Unbekanntes Logo-Symbol');
        const sym = AW.LOGO_SYMBOLS.includes(a.logo.sym) ? a.logo.sym : null, shape = AW.LOGO_SHAPES.includes(a.logo.shape) ? a.logo.shape : 'circle';
        if (!sym) throw new GameError('Unbekanntes Logo-Symbol');
        C.logo = { sym, shape };
      }
      if ('slogan' in a) C.slogan = AW.cleanSlogan(a.slogan);
      return 'Profil gespeichert';
    }
    case 'color': {
      if (!FIRM_COLORS.includes(a.color)) throw new GameError('Unbekannte Farbe');
      if (Object.values(W.companies).some((x) => x !== C && x.color === a.color)) throw new GameError('Diese Farbe hat schon eine andere Firma.');
      C.color = a.color;
      return null;
    }
    case 'poachEmployee': {
      let F, e;
      for (const X of Object.values(W.companies)) { const y = X.staff.find((z) => z.id === Number(a.employeeId)); if (y) { F = X; e = y; } }
      if (!e || F === C) throw new GameError('Diese Person gibt es nicht mehr dort.');
      if (e.founder) throw new GameError('Gründer lassen sich nicht abwerben.');
      // Nur wer im Flurfunk auftaucht, ist offen für einen Wechsel (gleiche Regel wie in der Ansicht)
      if (e.mot >= poachMot(e) || (e.hiredAt != null && W.t - e.hiredAt < 48)) throw new GameError(`${e.name} denkt gerade nicht an einen Wechsel.`);
      if (W.t - F.created < PROTECT_HOURS) throw new GameError(`${F.name} ist neu in der Stadt und noch geschützt.`);
      if (C.staff.length >= maxStaff(C)) throw new GameError('Dein Büro ist voll.');
      if (C.cash < 0) throw new GameError('Mit negativem Kontostand kann man niemanden locken.');
      if (C.bridge) throw new GameError('Solange der Überbrückungskredit läuft, stellt die Bank keine neuen Gehälter frei.');
      const offer = Math.round(Number(a.offer) / 10) * 10;
      if (!(offer > 0) || offer > 5000) throw new GameError('Ungültiges Gehaltsangebot');
      const key = `e${e.id}:${C.id}`;
      if ((W.poachCooldown[key] || 0) > W.t) throw new GameError(`${e.name} hat dir gerade erst abgesagt. Lass etwas Zeit vergehen.`);
      W.poachCooldown[key] = W.t + 24;
      // Unzufriedene und gut bezahlte Angebote ziehen, zufriedene Leute bleiben meistens
      const chance = clamp(0.05 + Math.max(0, 1 - e.mot / 60) * 0.45 + (offer / Math.max(1, e.sal) - 1) * 1.2 + (e.trait === 'plaudertasche' ? 0.15 : 0), 0.02, 0.9);
      if (rnd() < chance) {
        F.staff = F.staff.filter((x) => x !== e); certLoss(F, W, e);
        if (e.plan) { book(F, 'schul', e.plan.cost); delete e.plan; }
        e.pid = 0; e.sal = offer; e.mot = 85; e.worked = 0; e.hiredAt = W.t; e.traitKnown = false; e.lowSince = null;
        delete e.sickUntil; delete e.trainUntil; delete e.trainCert; delete e.busyUntil;
        C.staff.push(e);
        AW.note(C, 'poachE');
        clog(C, W, `${e.name} wechselt von ${F.name} zu dir (${eur(offer)} pro Tag). Was ${e.name} wirklich kann, zeigt sich in den nächsten Tagen.${spice(FLAVOR.poachYes, 0.5)}`, 'ok');
        clog(F, W, `${e.name} hat gekündigt und ist zu ${C.name} gewechselt. Da war wohl jemand nicht mehr glücklich.`, 'ko');
        pop(W, F.x, F.y, 'quit', e.name, F); pop(W, C.x, C.y, 'hire', e.name, C);
        news(W, 'staff', { e: e.name, f: F.name, g: C.name });
        return `${e.name} hat zugesagt!`;
      }
      clog(C, W, `${e.name} hat dein Angebot abgelehnt. ${pick(FLAVOR.poachNo)}`, 'ko');
      if (rnd() < 0.5) clog(F, W, `Flurfunk: ${C.name} hat versucht, ${e.name} abzuwerben.`, 'ko');
      return `${e.name} hat abgelehnt`;
    }
    case 'offerService': {
      const cu = customer(W, Number(a.customerId)), s = String(a.service);
      if (!cu) throw new GameError('Kunde nicht gefunden');
      const why = msBlock(C, W, cu, s);
      if (why) throw new GameError(why);
      const pct = clamp(Math.round(Number(a.pct) / 5) * 5 || 100, 60, 160);
      // Zu viele Angebote kurz hintereinander nerven
      const key = `${cu.id}:${C.id}`, last = (W.msPitch ||= {})[key] || -1e9, pushy = W.t - last < 24;
      W.msPitch[key] = W.t;
      const ct = W.contracts[cu.id];
      if (pushy && ct?.co === C.id) ct.sat = Math.max(0, ct.sat - 4);
      (W.msOffers ||= []).push({ c: cu.id, s, co: C.id, pct, at: W.t + ri(3, 8), pushy });
      if (pushy) return `Angebot für ${MANAGED[s].name} an ${cu.name} geschickt. „Schon wieder ein Angebot?“ Der Kunde wirkt etwas genervt.`;
      pop(W, cu.x, cu.y, 'bid', MANAGED[s].name, C, true);
      return `Angebot für ${MANAGED[s].name} an ${cu.name} geschickt. Der Kunde überlegt ein paar Stunden.`;
    }
    case 'care': {
      const cu = customer(W, Number(a.customerId)), ct = cu && W.contracts[cu.id], k = own(CARE, a.kind);
      if (!ct || ct.co !== C.id) throw new GameError('Das ist nicht dein Wartungskunde.');
      if (!k) throw new GameError('Unbekannte Aktion');
      if (ct.careAt != null && ct.careAt + CARE_COOL > W.t) throw new GameError('Du warst gerade erst da. Gib dem Kunden ein paar Tage Ruhe.');
      const cost = k.cost(cu);
      if (C.cash - cost < -2000) throw new GameError('Dafür ist gerade kein Geld da.');
      book(C, 'vert', -cost); ct.careAt = W.t; ct.care = W.t; AW.note(C, 'care');
      let gain = k.sat + (cu.persona === k.likes ? 4 : 0) - (cu.persona === k.dislikes ? 4 : 0);
      ct.sat = Math.min(100, ct.sat + gain);
      if (k.trip) trip(W, C, cu, 'visit');
      pop(W, cu.x, cu.y, 'done', k.name, C, true);
      let extra = '';
      if (a.kind === 'talk') { // Im Jahresgespräch erwähnt der Kunde, was ihn gerade umtreibt
        const s = Object.keys(MANAGED).filter((x) => MANAGED[x].lvl <= C.lvl && !W.managed?.[cu.id]?.[x]).sort((x, y) => msInterest(W, cu, y) - msInterest(W, cu, x))[0];
        if (s && msInterest(W, cu, s) >= 0.38) { extra = ` Nebenbei fällt das Thema ${MANAGED[s].name}. Da scheint Interesse zu sein.`; ct.hint = s; }
      }
      return `${k.name} bei ${cu.name}${cost ? ` (${eur(cost)})` : ''}. ${careLine(C, a.kind)}${extra}`;
    }
    case 'endService': {
      const cu = customer(W, Number(a.customerId)), x = cu && W.managed?.[cu.id] && own(W.managed[cu.id], a.service);
      if (!x || x.co !== C.id || !own(MANAGED, a.service)) throw new GameError('Diesen Dienst betreust du dort nicht.');
      delete W.managed[cu.id][a.service];
      (W.msEnded ||= {})[`${cu.id}:${a.service}:${C.id}`] = W.t + 168;
      const ct = W.contracts[cu.id];
      if (ct && ct.co === C.id) ct.sat = Math.max(0, ct.sat - 5);
      return `${MANAGED[a.service].name} bei ${cu.name} beendet.`;
    }
    case 'setFee': {
      const cid = Number(a.customerId), ct = W.contracts[cid], cu = customer(W, cid);
      if (!ct || ct.co !== C.id) throw new GameError('Das ist nicht dein Wartungskunde.');
      const raw = Number(a.pct);
      if (!Number.isFinite(raw)) throw new GameError('Ungültiger Preis');
      const mf = marketFee(cu), pct = clamp(Math.round(raw / 5) * 5, 70, 150);
      const oldRatio = ct.fee / mf, fee = Math.round((mf * pct) / 100), newRatio = fee / mf;
      if (fee === ct.fee) return null;
      if (newRatio > oldRatio) {
        const before = ct.sat;
        ct.sat = clamp(ct.sat - (newRatio - oldRatio) * 45, 0, 100);
        // Merken, was die Erhöhung wirklich gekostet hat: Wer sie bald zurücknimmt, bekommt nur das zurück
        if (!(ct.feeWin > W.t)) { ct.feeBase = oldRatio; ct.feeDebt = 0; } else ct.feeBase = Math.min(ct.feeBase, oldRatio);
        ct.feeDebt += before - ct.sat; ct.feeWin = W.t + 72;
      } else {
        let gain = (oldRatio - newRatio) * 25;
        if (ct.feeWin > W.t) {
          const back = Math.max(0, oldRatio - Math.max(newRatio, ct.feeBase)) * 25, refund = Math.min(back, ct.feeDebt || 0);
          ct.feeDebt = (ct.feeDebt || 0) - refund; gain += refund - back;
        }
        ct.sat = clamp(ct.sat + gain, 0, 100);
      }
      clog(C, W, `Wartungspreis für ${cu.name} ${fee > ct.fee ? 'erhöht' : 'gesenkt'}: ${eur(fee)} pro Tag. ${cu.name} ${priceFeel(newRatio)}.`, fee > ct.fee ? '' : 'ok');
      ct.fee = fee;
      return `Neuer Preis: ${eur(fee)} pro Tag`;
    }
    case 'decide': {
      const D = (C.decisions || []).find((x) => x.id === Number(a.id));
      if (!D) throw new GameError('Diese Entscheidung ist schon erledigt.');
      if (!(D.options || []).some((o) => o[0] === a.choice)) throw new GameError('Ungültige Wahl');
      decide(C, W, D, a.choice, false);
      return 'Entschieden';
    }
    case 'react': {
      // Emoji-Reaktion auf eine Stadtmeldung, nochmal tippen nimmt sie zurück
      const emo = String(a.emoji || '');
      if (!REACTIONS.includes(emo)) throw new GameError('Diese Reaktion gibt es nicht.');
      const l = W.log.slice(0, 30).find((x) => x.id != null && x.id === Number(a.logId));
      if (!l) throw new GameError('Diese Meldung ist schon zu alt.');
      l.r = l.r || {};
      const ids = l.r[emo] = (Object.hasOwn(l.r, emo) ? l.r[emo] : []).filter((i) => W.companies[i]);
      if (ids.includes(C.id)) { ids.splice(ids.indexOf(C.id), 1); return null; }
      if (Object.values(l.r).filter((x) => x.includes(C.id)).length >= 2) throw new GameError('Zwei Reaktionen pro Meldung reichen.');
      ids.push(C.id);
      // Wer in der Meldung vorkommt, erfährt davon (einmal pro Firma und Meldung)
      l.told = l.told || [];
      for (const F of Object.values(W.companies)) {
        if (F === C || F.bot || !l.text.includes(F.name) || l.told.includes(`${C.id}:${F.id}`)) continue;
        l.told.push(`${C.id}:${F.id}`);
        clog(F, W, `${C.name} reagiert mit ${emo} auf: „${l.text}“`, 'fun');
      }
      return null;
    }
    case 'seen':
      C.seen = { t: W.t, cash: C.cash, rep: C.rep };
      return null;
    default:
      throw new GameError('Unbekannte Aktion');
  }
}

// ---------- Ansicht für einen Spieler ----------

export function ranking(W, names = {}) {
  return Object.values(W.companies)
    .map((C) => ({ id: C.id, name: C.name, color: C.color, bot: C.bot, owner: C.bot ? 'Computer' : names[C.userId] || '', lvl: C.lvl, stage: stageOf(C), rep: Math.round(C.rep), value: value(C, W), contracts: contractsOf(W, C.id).length, staff: C.staff.length, userId: C.userId, logo: C.logo || null, slogan: C.slogan || '', cups: C.cups || 0, ...AW.firmAwards(W, C) }))
    .sort((a, b) => b.value - a.value);
}

export function view(W, companyId, names = {}) {
  const C = W.companies[companyId];
  const firms = ranking(W, names);
  const out = {
    t: W.t, speed: W.speed, generation: W.generation,
    calendar: { month: MONTHS[monthOf(W.t)], seasons: seasonsAt(W.t).map((x) => ({ id: x.id, name: x.name, icon: x.icon, text: x.text })) },
    event: W.event ? { ...currentEvent(W), until: W.event.until, districtName: currentEvent(W)?.district ? DISTRICTS[currentEvent(W).district].name : null } : null,
    map: {
      ...W.map,
      districts: Object.entries(districtRects()).map(([id, r]) => ({ id, name: DISTRICTS[id].name, lvl: DISTRICTS[id].lvl, style: DISTRICTS[id].style, ...r, unlocked: !C || C.lvl >= DISTRICTS[id].lvl })),
    },
    customers: W.customers.map((cu) => {
      const ct = W.contracts[cu.id];
      const mine = C && ct?.co === C.id;
      const poachable = !!(ct && C && !mine && ct.sat < 50 && W.t - (W.companies[ct.co]?.created ?? 0) >= PROTECT_HOURS);
      return {
        id: cu.id, name: cu.name, d: cu.d, x: cu.x, y: cu.y, kind: cu.kind, services: cu.services, size: cu.size, seats: cu.seats ?? null,
        corp: cu.corp != null ? { icon: CORPS[cu.corp].icon, hint: CORPS[cu.corp].hint, cert: CORPS[cu.corp].cert } : null, look: cu.look || null,
        stadium: cu.kind === 'stadium' ? { icon: STADIUM.icon, hint: STADIUM.hint } : null,
        kritis: kritisOf(cu) ? { name: KRITIS.sectors[kritisOf(cu)].name, icon: KRITIS.sectors[kritisOf(cu)].icon } : null,
        airport: cu.kind === 'airport' ? { icon: AIRPORT.icon, hint: AIRPORT.hint } : null,
        holder: ct ? ct.co : null, lastWinner: W.lastWinner[cu.id] || null,
        // Nur Eindrücke: eigene Kunden mit Stimmung und Preisgefühl, fremde nur, wenn sie sichtbar unzufrieden sind
        fee: ct && mine ? ct.fee : null, mood: ct && mine ? moodOf(ct.sat) : null,
        priceFeel: ct && mine ? priceFeel(ct.fee / marketFee(cu)) : null, pricePct: ct && mine ? Math.round((ct.fee / marketFee(cu)) * 20) * 5 : null,
        // Grober Hinweis, ob der Kunde wegen des Preises bald Vergleichsangebote einholt (keine Zahl)
        shop: ct && mine ? (ct.fee / marketFee(cu) >= 1.3 ? 'soon' : ct.fee / marketFee(cu) >= 1.15 ? 'maybe' : null) : null,
        market: ct && mine ? marketFee(cu) : null,
        poachable, poachCost: poachable ? ct.fee * 3 : null, contractSince: ct && mine ? ct.since : null,
        persona: PERSONAS[cu.persona] ? { name: PERSONAS[cu.persona].name, hint: PERSONAS[cu.persona].hint } : null,
        quote: ct && mine ? customerQuote(W, cu, ct) : null,
        care: ct && mine ? { text: careText(W, ct), ready: ct.careAt == null || ct.careAt + CARE_COOL <= W.t, hint: ct.hint && !W.managed?.[cu.id]?.[ct.hint] ? ct.hint : null } : null,
        // Managed Services: was der Kunde gebucht hat (eigene mit Preis und Stimmung), dazu für eigene oder abwerbbare Kunden ein Eindruck vom Bedarf
        ms: Object.entries(W.managed?.[cu.id] || {}).map(([s, x]) => ({ s, co: x.co, mine: !!C && x.co === C.id, fee: C && x.co === C.id ? x.fee : null, mood: C && x.co === C.id ? moodOf(x.sat) : null })),
        msOffer: C && ct && (mine || poachable) ? Object.keys(MANAGED).filter((s) => MANAGED[s].lvl <= C.lvl && W.managed?.[cu.id]?.[s]?.co !== C.id).map((s) => {
          const pend = (W.msOffers || []).find((O) => O.c === cu.id && O.s === s && O.co === C.id);
          return { s, interest: interestText(msInterest(W, cu, s)), fee: msFee(cu, s), pending: pend ? pend.pct : null, block: pend ? '' : msBlock(C, W, cu, s) };
        }) : null,
      };
    }),
    firms: firms.map((f) => {
      const F = W.companies[f.id];
      return {
        ...f, x: F.x, y: F.y, d: F.d, mine: f.id === companyId, rooms: Object.keys(F.rooms), rival: archRival(W, F)?.id ?? null,
        chron: (F.chron || []).slice(-12),
        construction: F.build ? { stage: F.build.stage, progress: clamp((W.t - F.build.start) / (F.build.end - F.build.start), 0, 1) } : null,
        branches: (F.branches || []).map((b) => ({ x: b.x, y: b.y, d: b.d, building: !!b.until })),
      };
    }),
    tenders: W.tenders.filter((T) => !T.direct || T.direct === companyId).map((T) => ({
      direct: !!T.direct, corp: !!T.corp, kritis: kritisOf(customer(W, T.c)) ? KRITIS.sectors[kritisOf(customer(W, T.c))].name : null, big: T.big ? { title: T.big.title, icon: T.big.icon, n: T.big.n, names: T.big.cs.map((id) => customer(W, id)?.name).filter(Boolean) } : null, fair: T.direct && W.contracts[T.c] ? fairText(W.contracts[T.c].sat) : T.direct && T.tip ? fairText(TIP_SAT) : null, tip: T.direct && T.tip ? customer(W, T.tip)?.name || null : null,
      id: T.id, c: T.c, s: T.s, bud: T.bud, end: T.end, groups: T.groups || null, market: T.market || null, incumbent: T.incumbent || null,
      // Verdeckte Angebote: nur ein grober Eindruck, wie umkämpft es ist
      buzz: (() => { const n = Object.keys(T.bids).filter((id) => Number(id) !== companyId).length; return n === 0 ? 'Noch keine Konkurrenz in Sicht' : n <= 2 ? 'Es gibt Interessenten' : 'Heiß umkämpft'; })(),
      myBid: C ? T.bids[C.id]?.pct ?? null : null, lock: C ? lockReason(C, W, T) : 'Keine Firma', mat: C ? materialCost(C, T, W) : 0,
    })),
    // Flurfunk: wechselwillige Leute bei der Konkurrenz (nur vage Infos)
    rumors: C ? Object.values(W.companies).filter((F) => F !== C && W.t - F.created >= PROTECT_HOURS).flatMap((F) => F.staff
      .filter((e) => !e.founder && e.mot < poachMot(e) && !(e.hiredAt != null && W.t - e.hiredAt < 48))
      .map((e) => ({ id: e.id, name: e.name, role: e.role, firm: F.id, firmName: F.name, color: F.color,
        hint: e.skill >= 6 ? 'gilt als richtig gut' : e.skill >= 4 ? 'soll solide arbeiten' : 'eher noch Junior',
        mood: e.mot < 25 ? 'will dringend weg' : 'soll sich nach etwas Neuem umschauen',
        salHint: Math.round(e.sal / 50) * 50 }))).slice(0, 8) : [],
    // Bewerber: nur, was im Lebenslauf steht. Wahre Stufe und Eigenschaft bleiben verdeckt.
    apps: W.apps.map((a) => {
      const c = a.claimed ?? a.skill, back = !!C && a.boom?.co === C.id, T = back && a.boom.trait && a.trait ? TRAITS[a.trait] : null;
      return { id: a.id, name: a.name, role: a.role, sal: a.sal, until: a.until, note: a.note,
        cvMin: back && a.boom.skill ? a.skill : Math.max(1, c - 1), cvMax: back && a.boom.skill ? a.skill : Math.min(10, c + 1),
        ...(back ? { back: { skill: a.boom.skill, trait: T ? { name: T.name, text: T.text, good: T.good } : null } } : {}) };
    }),
    worldLog: W.log.slice(0, 30).map((l) => ({ id: l.id ?? null, t: l.t, text: l.text,
      r: l.r ? Object.entries(l.r).filter(([, ids]) => ids.length).map(([e, ids]) => ({ e, n: ids.length, me: !!C && ids.includes(C.id), who: ids.map((i) => W.companies[i]?.name).filter(Boolean) })) : [] })),
    awards: AW.viewFor(W, C, awardHelpers),
    goals: GL.viewFor(W, C, goalHelpers(W)),
    year: YR.viewFor(W, C),
    me: null,
    // Für die Karte: kurze Ereignisse der letzten 90 Sekunden und laufende Fahrten zu Projekten
    events: (W.events || []).filter((e) => Date.now() - e.real < 90000 && (e.co == null || e.co === companyId))
      .map(({ co, real, ...e }) => ({ ...e, mine: e.firm === companyId })),
    activity: {
      trips: Object.values(W.companies).flatMap((F) => F.projects.filter((P) => F.staff.some((e) => e.pid === P.id)).map((P) => {
        const cu = customer(W, P.c);
        return { firmId: F.id, color: F.color, from: baseFor(F, cu), to: [cu.x, cu.y], kind: 'project', mine: F.id === companyId };
      })),
    },
  };
  if (C) {
    const mc = contractsOf(W, C.id);
    out.me = {
      id: C.id, name: C.name, color: C.color, d: C.d, x: C.x, y: C.y, cash: C.cash, rep: C.rep, lvl: C.lvl, done: C.done, earned: C.earned,
      rooms: C.rooms, teamEventNext: (C.teamEventAt ?? -1e9) + TEAM_EVENT_COOL, pol: (polAreas(C), C.pol), created: C.created, protectedUntil: C.created + PROTECT_HOURS,
      dailyCost: dailyCost(C), avgNet: avgNet(C, W), contracts: mc.length, stage: stageOf(C), build: C.build, branches: C.branches || [], maxStaff: maxStaff(C), contractIncome: mc.reduce((a, [, ct]) => a + ct.fee, 0) + msBy(W, C.id).reduce((a, [, , x]) => a + x.fee, 0), services: msBy(W, C.id).length,
      tickets: (W.tickets || []).filter((t) => t.co === C.id).sort(ticketOrder).map((t) => {
        const cu = customer(W, t.c), e = t.who && C.staff.find((x) => x.id === t.who), left = t.due - W.t;
        return { id: t.id, c: t.c, name: cu.name, d: cu.d, txt: t.txt, age: W.t - t.at, who: e ? e.name : null, wid: e ? e.id : null, sla: t.sla, flat: msHas(W, t.c, 'helpdesk'), bill: ticketBill(W, t), prog: t.work ? clamp(1 - t.left / t.work, 0, 1) : null,
          mood: t.late >= 2 ? 'angry' : t.late ? 'late' : left < patience(W, cu) * 0.35 ? 'soon' : 'calm' };
      }),
      ticketHelp: C.pol.ticketHelp !== false, ticketStats: C.tk || { done: 0, late: 0 },
      support: (() => {
        const cap = 2 + C.staff.reduce((a, e) => a + (e.sickUntil > W.t ? 0 : e.role === 'desk' ? 2 + e.skill * 0.6 : e.pid ? 0 : 0.5), 0), n = mc.reduce((a, [cid]) => a + ctLoad(customer(W, Number(cid))), 0) + msBy(W, C.id).reduce((a, [cid, sv]) => a + msLoad(customer(W, cid), sv), 0);
        const late = (W.tickets || []).filter((t) => t.co === C.id && t.late).length;
        if (n > 0 && late) return late === 1 ? 'Ein Ticket bleibt liegen, der Kunde wird ungeduldig.' : 'Mehrere Tickets bleiben liegen. Mehr Leute für den Servicedesk?';
        return n === 0 ? 'Noch keine Wartungskunden.' : n <= cap * 0.7 ? 'Dein Team kommt locker hinterher.' : n <= cap ? 'Dein Team ist gut ausgelastet.' : n <= cap * 1.4 ? 'Dein Team kommt kaum hinterher, die Kunden merken das.' : 'Dein Team ist hoffnungslos überlastet.';
      })(),
      value: value(C, W), negSince: C.negSince, loan: Math.round(C.loan || 0), creditRoom: creditRoom(C, W),
      staff: C.staff.map((e) => {
        const k = knownSkill(e), T = e.trait && e.traitKnown ? TRAITS[e.trait] : null;
        return {
          id: e.id, name: e.name, role: e.role, sal: e.sal, motText: motText(e.mot), motLow: e.mot < 40, pid: e.pid, founder: !!e.founder,
          skill: k.exact ? e.skill : null, skillText: k.text, level: shownLevel(e),
          trait: T ? { name: T.name, text: T.text, good: T.good } : null,
          probation: e.hiredAt != null && W.t - e.hiredAt < 48 ? e.hiredAt + 48 : null,
          sick: e.sickUntil > W.t, sickUntil: e.sickUntil, training: e.trainUntil > W.t, trainUntil: e.trainUntil, certs: e.certs || [], trainCert: e.trainCert || null, away: e.busyUntil > W.t,
          plan: e.plan ? { cert: e.plan.cert || null, cost: e.plan.cost } : null,
          ticketHold: onTicketHold(e, C, W),
          trainCost: (C.rooms.schulung ? 150 : 250) * shownLevel(e),
        };
      }),
      projects: C.projects, log: C.log.slice(0, 80), certs: Object.keys(CERTS).filter((k) => hasCert(C, k)), refs: C.refs || {},
      decisions: (C.decisions || []).map(({ id, kind, text, options, until, def }) => ({ id, kind, text, options, until, def })),
      autoBidCap: autoBidCap(C), autoBidMax: AUTO_BID_CAP[C.lvl],
      fcerts: Object.fromEntries(Object.entries(FIRM_CERTS).map(([k, A]) => [k, { has: !!C[A.has], active: !!C[A.has] && (!A.staff || hasCert(C, A.staff)), audit: C[A.run] ? { end: C[A.run].end, redo: !!C[A.run].redo } : null }])),
    };
    if (W.t - C.seen.t >= 0.5) {
      const since = C.log.filter((l) => l.t > C.seen.t), n = (re) => since.filter((l) => re.test(l.text)).length;
      out.report = { hours: W.t - C.seen.t, cash: C.cash - C.seen.cash, rep: C.rep - C.seen.rep,
        sum: { won: n(/^Gewonnen/), lost: n(/^Verloren/), done: n(/^Fertig:/), newC: n(/schließt einen Wartungsvertrag ab|^Neuer Wartungskunde/), lostC: n(/Wartungsvertrag gekündigt/), badges: n(/^Neues Abzeichen/) } };
    }
  }
  return out;
}

// Ansicht für den Infoscreen: nur, was ohnehin jeder Spieler über alle Firmen sehen kann
// Finanzübersicht der eigenen Firma (nur Geldwerte, die der Spieler ohnehin kennt)
export function financeView(W, companyId) {
  const C = W.companies[companyId];
  if (!C) throw new GameError('Keine Firma');
  const mc = contractsOf(W, C.id), ms = msBy(W, C.id), br = C.branches?.length || 0;
  return {
    t: W.t, cash: Math.round(C.cash), value: value(C, W), loan: Math.round(C.loan || 0), avgNet: avgNet(C, W), created: C.created,
    fix: {
      wart: mc.reduce((a, [, ct]) => a + ct.fee, 0), wartN: mc.length,
      ms: ms.reduce((a, [, , x]) => a + x.fee, 0), msN: ms.length,
      geh: payroll(C), gehN: C.staff.length,
      miete: BUILDINGS[stageOf(C)].rent, filiale: br * BRANCH.rent, filialeN: br,
    },
    ...finHistory(C),
  };
}

export function tvView(W, names = {}) {
  const v = view(W, null, names);
  return {
    t: v.t, speed: v.speed, generation: v.generation, calendar: v.calendar, event: v.event, map: v.map,
    customers: v.customers.map((c) => ({ id: c.id, name: c.name, d: c.d, x: c.x, y: c.y, kind: c.kind, look: c.look, seats: c.seats, holder: c.holder, corp: c.corp ? { icon: c.corp.icon } : null, ms: c.ms.length })),
    firms: v.firms.map((f) => ({ id: f.id, name: f.name, color: f.color, bot: f.bot, owner: f.owner, lvl: f.lvl, stage: f.stage, rep: f.rep, value: f.value, contracts: f.contracts, staff: f.staff,
      logo: f.logo, slogan: f.slogan, titles: f.titles, x: f.x, y: f.y, d: f.d, rooms: f.rooms, construction: f.construction, branches: f.branches })),
    tenders: v.tenders.filter((T) => !T.direct).length,
    titles: v.awards.titles.map((t) => ({ id: t.id, icon: t.icon, name: t.name })),
    week: v.awards.week, weekEnd: v.awards.weekEnd,
    levels: LEVELS.map((l) => l?.name || null), stages: BUILDINGS.map((b) => b?.name || null),
    worldLog: v.worldLog.slice(0, 15).map(({ t, text }) => ({ t, text })),
    events: v.events.map(({ mine, ...e }) => e),
    // Fahrten zu laufenden Projekten, mit den Namen der Leute im Wagen (für die Verfolgerszene)
    activity: {
      trips: Object.values(W.companies).flatMap((F) => F.projects.map((P) => {
        // Gründer heißt im Spiel „Du (Gründer)“; hier steht für alle der Anzeigename des Spielers
        const who = F.staff.filter((e) => e.pid === P.id).map((e) => (e.founder && !F.bot ? `${(F.userId != null && names[F.userId]) || 'Die Chefetage'} (Chef)` : e.name)), cu = customer(W, P.c);
        return who.length && cu ? { firmId: F.id, color: F.color, from: baseFor(F, cu), to: [cu.x, cu.y], kind: 'project', who, cust: cu.name, job: P.big?.title || SERVICES[P.s]?.name || '' } : null;
      }).filter(Boolean)),
    },
  };
}

export const CARE_KINDS = Object.fromEntries(Object.entries(CARE).map(([k, v]) => [k, { name: v.name, trip: v.trip }]));
export const catalog = { TEAM_EVENTS, AREAS, FIRM_CERTS, KRITIS: { cert: 'iso27001', sectors: Object.fromEntries(Object.entries(KRITIS.sectors).map(([k, v]) => [k, { name: v.name, icon: v.icon }])) }, CARE: CARE_KINDS, REACTIONS, CERTS, LOGO_SYMBOLS: AW.LOGO_SYMBOLS, LOGO_SHAPES: AW.LOGO_SHAPES, SLOGAN_MAX: AW.SLOGAN_MAX, SPEEDS, ROLES, SERVICES, MANAGED, LEVELS, BUILDINGS, BRANCH, DISTRICTS, ROOMS, FIRM_COLORS };
