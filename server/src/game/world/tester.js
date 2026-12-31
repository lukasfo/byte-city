// Test-Werkzeuge für Testkonten: Wartezeiten überspringen, Ruf, Geld und Stufe hochsetzen.
// Nur für Konten, denen der Admin die Rolle "Tester" gegeben hat, oder für alle, wenn der Server
// im Demo-Modus läuft (TEST_TOOLS=1, Prüfung in api.js). Die erweiterten Werkzeuge (DEMO_TOOLS)
// gibt es nur im Demo-Modus, im Live-Spiel nie.
// Die Werkzeuge stellen nur Timer auf "jetzt". Fertig wird alles im nächsten Takt über die normale Spiellogik.
import { FIRM_CERTS, CERTS, LEVELS, DISTRICTS, ROLES } from '../data.js';
import { TICKETS } from '../texts.js';
import { book } from '../finance.js';
import { GameError, clog, adm, eur, applicant, cvNote, ri, rnd, pick, clamp, own, special, offGrid, customer, SAL_BASE, SAL_STEP, MAX_CATCHUP_HOURS } from './core.js';
import { finishJob, slots } from './software.js';
import { newTender, openingTender, cyberAttack } from './market.js';
import { newTicket } from './company.js';
import { advance } from './sim.js';

const MONEY = [10000, 100000];
const REP = [50, 500];

// Alles, worauf die eigene Firma gerade wartet, auf "jetzt" stellen
function skip(C, W) {
  let n = 0;
  if (C.build && C.build.end > W.t) { C.build.end = W.t; n++; }
  if (C.soft?.build && C.soft.build.end > W.t) { C.soft.build.end = W.t; n++; }
  for (const br of [...(C.branches || []), ...(C.posts || [])]) if (br.until > W.t) { br.until = W.t; n++; }
  for (const build of [C.rz?.lab?.rackBuild, C.rz?.mirrorBuild]) {
    if (build?.until > W.t) { build.until = W.t; n++; }
  }
  const research = C.rz?.lab?.project;
  if (research && research.phase < 3 && research.event == null) { research.done = research.work; n++; }
  if (C.rz?.aiBuild?.until > W.t) { C.rz.aiBuild.until = W.t; n++; }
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

// Erweiterte Werkzeuge: nur im Demo-Modus (reset erledigt api.js, weil es die Firma neu anlegt)
export const DEMO_TOOLS = new Set(['apps', 'tenders', 'tickets', 'time', 'event', 'set', 'cert', 'train', 'reset']);
const TIME = [24, 168]; // Spielstunden: 1 Tag, 1 Woche

// Neuer Bewerber, auf Wunsch ein guter (hohe Stufe, ehrlicher Lebenslauf, keine Katastrophe)
function testApplicant(W, good, role) {
  const a = applicant(W, role);
  if (good) {
    if (a.trait === 'katastrophe') a.trait = null;
    a.skill = ri(5, 8);
    a.claimed = clamp(a.skill + ri(-1, 1), 1, 9);
    a.sal = Math.round((SAL_BASE + a.claimed * SAL_STEP) / 10) * 10;
    a.note = cvNote(W, a.trait, a.role);
  }
  a.until = W.t + 48;
  W.apps.push(a);
  return a;
}
const num = (v, min, max) => { const n = Number(v); if (!Number.isFinite(n)) throw new GameError('Bitte eine Zahl eingeben.'); return clamp(Math.round(n), min, max); };
const own3 = (list) => list.sort(() => rnd() - 0.5).slice(0, 3);

function demoAction(W, C, a) {
  switch (a.type) {
    case 'apps': {
      // Optional eine bestimmte Rolle (z. B. Vertrieb), sonst gemischt wie auf dem echten Arbeitsmarkt
      const good = !!Number(a.step), role = a.role ? (own(ROLES, a.role) && a.role) : undefined;
      if (a.role && !role) throw new GameError('Unbekannte Rolle');
      const list = [0, 1, 2].map(() => testApplicant(W, good, role));
      return `${list.length} ${good ? 'gute ' : ''}Bewerber${role ? ` (${ROLES[role]})` : ''} auf dem Arbeitsmarkt: ${list.map((x) => x.name).join(', ')}`;
    }
    case 'tenders': {
      if (Number(a.step)) {
        const T = openingTender(W, C);
        if (!T) throw new GameError('Gerade gibt es keinen passenden Kunden für eine Direktanfrage.');
        return `Direktanfrage von ${customer(W, T.c).name}`;
      }
      const cands = own3(W.customers.filter((cu) => !special(cu) && !offGrid(W, cu) && DISTRICTS[cu.d].lvl <= C.lvl && !W.tenders.some((T) => T.c === cu.id) && !C.projects.some((P) => P.c === cu.id)));
      if (!cands.length) throw new GameError('Gerade gibt es keinen freien Kunden für eine neue Anfrage.');
      for (const cu of cands) newTender(W, cu);
      return `${cands.length} neue Anfrage${cands.length === 1 ? '' : 'n'} in der Stadt`;
    }
    case 'tickets': {
      const mine = W.customers.filter((cu) => W.contracts[cu.id]?.co === C.id);
      if (!mine.length) throw new GameError('Du hast noch keine Wartungskunden, die Tickets schicken könnten.');
      const before = (W.tickets || []).length;
      for (const cu of own3(mine)) newTicket(W, C, cu, pick(TICKETS.all));
      const n = (W.tickets || []).length - before;
      if (!n) throw new GameError('Deine Kunden haben schon genug offene Tickets.');
      return `${n} neue${n === 1 ? 's' : ''} Ticket${n === 1 ? '' : 's'}`;
    }
    case 'time': {
      // Spult die ganze Welt vor, in Stücken, weil advance() höchstens MAX_CATCHUP_HOURS am Stück rechnet
      const hours = TIME[Number(a.step) ? 1 : 0];
      for (let left = hours; left > 0; left -= MAX_CATCHUP_HOURS) advance(W, Math.min(left, MAX_CATCHUP_HOURS));
      return hours === 24 ? 'Einen Spieltag vorgespult (ganze Welt)' : 'Eine Spielwoche vorgespult (ganze Welt)';
    }
    case 'event': {
      // Die Welt-Ereignisse laufen über ihre normalen Timer und starten im nächsten Takt
      switch (a.step) {
        case 'city': if (W.event) W.event.until = W.t; W.nextEvent = W.t; return 'Stadtereignis startet im nächsten Takt';
        case 'big':
          if (W.tenders.some((T) => T.big && !T.big.mini)) throw new GameError('Es läuft schon ein Großauftrag.');
          W.nextBig = W.t; return 'Großauftrag kommt im nächsten Takt';
        case 'mini':
          if (W.tenders.some((T) => T.big?.mini)) throw new GameError('Es läuft schon ein Sammelauftrag.');
          W.nextMini = W.t; return 'Sammelauftrag kommt im nächsten Takt';
        case 'wave': W.nextWave = W.t; return 'Zero-Day-Welle kommt im nächsten Takt';
        case 'outage':
          if (!C.rz || C.rz.until || C.rz.outage) throw new GameError('Du brauchst ein laufendes Rechenzentrum.');
          C.rz.budget = 0;
          return 'Störung im Rechenzentrum im nächsten Takt';
        case 'hack': {
          const mine = W.customers.filter((cu) => W.contracts[cu.id]?.co === C.id);
          if (!mine.length) throw new GameError('Du hast noch keine Wartungskunden.');
          const cu = pick(mine);
          cyberAttack(W, cu);
          return `Cyberangriff auf ${cu.name}`;
        }
        case 'sick': {
          const list = C.staff.filter((e) => !e.founder && !(e.sickUntil > W.t));
          if (!list.length) throw new GameError('Niemand im Team kann gerade krank werden.');
          const e = pick(list);
          e.sickUntil = W.t + ri(6, 14);
          return `${e.name} ist krank`;
        }
        default: throw new GameError('Unbekanntes Ereignis');
      }
    }
    case 'set': {
      // Werte direkt setzen statt nur erhöhen
      if (a.cash != null && a.cash !== '') { const v = num(a.cash, -1e6, 10_000_000_000); book(C, 'amt', v - C.cash); }
      if (a.rep != null && a.rep !== '') C.rep = num(a.rep, 0, 1e5);
      if (a.lvl != null && a.lvl !== '') C.lvl = num(a.lvl, 1, LEVELS.length - 1);
      return `Kontostand ${eur(C.cash)}, Ruf ${Math.round(C.rep)}, Stufe ${C.lvl}`;
    }
    case 'train': {
      let n = 0;
      for (const e of C.staff) if (e.trainUntil > W.t) { e.trainUntil = W.t; n++; }
      return n ? `${n} Schulung${n === 1 ? '' : 'en'} enden im nächsten Takt` : 'Gerade ist niemand in einer Schulung.';
    }
    case 'cert': {
      const e = C.staff.find((x) => x.id === Number(a.emp));
      if (e && a.cert === 'all') {
        // Alle Zertifikate, die zur Rolle passen
        const add = Object.keys(CERTS).filter((x) => CERTS[x].roles.includes(e.role) && !(e.certs || []).includes(x));
        if (!add.length) throw new GameError(`${e.name} hat schon alle Zertifikate für die Rolle.`);
        (e.certs ||= []).push(...add);
        return `${e.name} hat jetzt alle ${add.length} passenden Zertifikate dazu`;
      }
      const k = own(CERTS, a.cert);
      if (!e || !k) throw new GameError('Mitarbeiter oder Zertifikat nicht gefunden.');
      if (!k.roles.includes(e.role)) throw new GameError(`${k.name} passt nicht zur Rolle von ${e.name}.`);
      if ((e.certs ||= []).includes(a.cert)) throw new GameError(`${e.name} hat ${k.name} schon.`);
      e.certs.push(a.cert);
      return `${e.name} hat jetzt ${k.name}`;
    }
    default:
      throw new GameError('Unbekanntes Test-Werkzeug');
  }
}

export function testAction(W, C, a, demo = false) {
  if (!C) throw new GameError('Du hast in dieser Welt noch keine Firma.');
  if (DEMO_TOOLS.has(a?.type) && !demo) throw new GameError('Dieses Werkzeug gibt es nur im Demo-Modus.');
  let msg;
  if (DEMO_TOOLS.has(a?.type)) msg = demoAction(W, C, a);
  else switch (a?.type) {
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
      // Laufende Versionen aller eigenen Softwareprodukte sofort veröffentlichen (über die normale Release-Logik),
      // auch das zweite Produkt der Software-Zentrale
      const list = slots(C).filter((X) => X.prod?.job);
      if (!slots(C).some((X) => X.prod)) throw new GameError('Du hast noch kein eigenes Softwareprodukt.');
      if (!list.length) throw new GameError('Gerade wird an keinem deiner Produkte eine neue Version entwickelt.');
      const names = list.map((S) => S.prod.name);
      for (const S of list) { S.prod.job.done = S.prod.job.work; finishJob(S, W); }
      msg = `${names.join(' und ')} ${names.length === 1 ? 'ist' : 'sind'} fertig entwickelt`;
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
      if (C.lvl >= LEVELS.length - 1) throw new GameError('Deine Firma ist schon auf der höchsten Stufe.');
      C.lvl = a.step === 1 ? Math.min(LEVELS.length - 1, (Math.floor(C.lvl / 10) + 1) * 10) : C.lvl + 1; // 1 = bis zum nächsten Zehner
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
