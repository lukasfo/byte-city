// Softwaresparte: Softwarebude, Entwicklerhaus und das eigene Software-Produkt im Abo.
// Teil der Spiellogik, zusammengeführt in world.js.
//   C.soft = { lvl, build, x, y, d }  lvl 1 = Softwarebude am Firmensitz, 2 = Entwicklerhaus (eigenes Grundstück)
//   C.prod = { k, name, ver, feat, bugs, tempo, pct, job, reps, launched }  bugs ist verdeckt (nur ein Eindruck wird gezeigt)
//   W.subs[kundenId] = { co, sat, since }  welcher Kunde welches Produkt nutzt (höchstens eins)
// Entwickler am Produkt haben pid = -1 (auto = von der Richtlinie dorthin gesetzt, Kundenprojekte gehen dann vor).
import * as AW from '../awards.js';
import { SOFT, SOFT_DISTRICT, PRODUCTS, PROD, TEMPO, PROD_NAMES, DISTRICTS } from '../data.js';
import { PROD_TEXT } from '../texts.js';
import { book } from '../finance.js';
import {
  GameError, rnd, ri, pick, fill, clamp, own, cleanName, eur, nextId, freePlotList, chron, clog, worldLog, pop, customer, hasCert, adm, softLvl,
  prodTarget, prodMarket, prodFee, subsOf, seasonFor, monthOf, autoFree, onTicketHold, holdsTicket, contractsOf
} from './core.js';
import { moodOf } from './market.js';
import { staffWork, workPace } from './company.js';

const PROD_PID = -1;
export const onProduct = (e) => e.pid === PROD_PID;
export const verText = (P) => (P?.ver?.[0] ? `${P.ver[0]}.${P.ver[1]}` : null);
// Ab wann jemand als Nutzer zählt, der laut wird
const HAPPY = 70, UNHAPPY = 35;
const hostCost = (C) => (C.rooms?.serverraum ? PROD.hostRoom : PROD.host);
const targetsOf = (W, C) => W.customers.filter((cu) => prodTarget(C.prod.k, cu) && DISTRICTS[cu.d].lvl <= C.lvl);

// ---------- Bauen ----------

// Grundstück fürs Entwicklerhaus: am liebsten im Technologiepark, sonst in einem anderen Gewerbe-Stadtteil
function devPlot(W, C) {
  const free = freePlotList(W);
  for (const d of [SOFT_DISTRICT, 'gewerbe', 'seeufer', 'stadt', 'vorstadt', 'innenstadt', 'industrie']) {
    const p = free.find((x) => x.d === d && DISTRICTS[d].lvl <= Math.max(3, C.lvl));
    if (p) return p;
  }
  return null;
}

export function softBuild(W, C) {
  const next = softLvl(C) + 1, S = SOFT[next];
  if (!S) throw new GameError('Deine Softwaresparte ist schon ganz ausgebaut.');
  if (C.soft?.build) throw new GameError('Da wird schon gebaut.');
  if (C.lvl < S.lvl) throw new GameError(`${S.name}: ab Firmenstufe ${S.lvl}.`);
  if (C.cash < S.price) throw new GameError(`${S.name} kostet ${eur(S.price)}.`);
  const plot = next === 2 ? devPlot(W, C) : null;
  if (next === 2 && !plot) throw new GameError('In der Stadt ist gerade kein passendes Grundstück frei.');
  book(C, 'ausb', -S.price);
  C.soft = { ...(C.soft || { lvl: 0 }), build: { lvl: next, start: W.t, end: W.t + S.hours } };
  if (plot) Object.assign(C.soft, { x: plot.x, y: plot.y, d: plot.d }); // Grundstück gleich reservieren
  clog(C, W, next === 1
    ? `Die Softwarebude wird aufgestellt (${eur(S.price)}, ${S.hours} Spielstunden). Danach tauchen Entwickler unter den Bewerbern auf.`
    : `Das Entwicklerhaus im Stadtteil ${DISTRICTS[plot.d].name} wird gebaut (${eur(S.price)}, ${S.hours} Spielstunden).`, 'ok');
  return `${S.name} wird gebaut`;
}

function stepBuild(C, W) {
  const b = C.soft?.build;
  if (!b || W.t < b.end) return;
  C.soft.lvl = b.lvl; C.soft.build = null;
  const S = SOFT[b.lvl];
  if (b.lvl === 1) {
    chron(C, W, '🧑‍💻', 'Softwarebude eröffnet');
    clog(C, W, `Die Softwarebude steht! Platz für ${S.max} Entwickler. Unter Team findest du sie bei den Bewerbern, Software-Aufträge tauchen ab jetzt unter Anfragen auf.`, 'ok');
    worldLog(W, `🧑‍💻 ${C.name} programmiert jetzt auch: Neben dem Firmensitz steht eine Softwarebude.`);
    adm(W, 'soft', `${C.name}: Softwarebude fertig`, C.id);
  } else {
    chron(C, W, '🏢', `Entwicklerhaus im Stadtteil ${DISTRICTS[C.soft.d]?.name || ''} eröffnet`);
    clog(C, W, `Das Entwicklerhaus ist fertig! Im Bereich Software kannst du jetzt ein eigenes Produkt entwickeln.`, 'ok');
    worldLog(W, `🏢 ${C.name} hat ein Entwicklerhaus eröffnet. Was da wohl entsteht?`);
    adm(W, 'soft', `${C.name}: Entwicklerhaus fertig`, C.id);
  }
  pop(W, C.soft.x ?? C.x, C.soft.y ?? C.y, 'build', S.name, C);
}

// ---------- Produkt ----------

function newProduct(k, name, W) {
  return { k, name, ver: [0, 0], feat: 1, bugs: 0, tempo: 'normal', pct: 100, reps: [], since: W.t, job: { kind: 'v1', work: PROD.v1, done: 0, qs: 0, qh: 0 } };
}
// Wie fehleranfällig jemand programmiert (1 = normal): Können, Eigenschaft, Zertifikat
const bugFactor = (e) => clamp(1.4 - e.skill * 0.1, 0.5, 1.3) * (e.trait === 'frickler' ? 1.5 : e.trait === 'aufraeumer' ? 0.6 : 1) * (e.certs?.includes('secdev') ? 0.85 : 1);

function finishJob(C, W) {
  const P = C.prod, j = P.job, qf = j.qh ? j.qs / j.qh : 1;
  P.job = null; P.lastRel = W.t;
  for (const e of C.staff) if (onProduct(e)) e.mot = Math.min(100, e.mot + 10); // Release geschafft
  const subs = subsOf(W, C.id);
  if (j.kind === 'v1') {
    P.bugs = 40 * qf; P.ver = [1, 0]; P.launched = W.t;
    chron(C, W, '📱', `${P.name} 1.0 veröffentlicht`);
    AW.note(C, 'prodLaunch');
    adm(W, 'soft', `${C.name}: ${P.name} 1.0 veröffentlicht, verdeckte Fehler ${Math.round(P.bugs)}`, C.id);
    worldLog(W, `📱 Neu in der Stadt: ${P.name} von ${C.name}, ${PRODUCTS[P.k].name.replace(/^./, (x) => x.toLowerCase())} für ${whoText(P.k)}.`);
    if (!C.bot) clog(C, W, `Version 1.0 von ${P.name} ist draußen! Passende Kunden schauen es sich jetzt nach und nach an. Wie viele Fehler drinstecken, zeigt sich erst bei echten Nutzern.${spiceRel(C)}`, 'ok');
    adm(W, 'start', `${C.name} veröffentlicht ${P.name} (${PRODUCTS[P.k].name}), versteckte Fehler ${Math.round(P.bugs)}`, C.id);
    for (const F of Object.values(W.companies)) if (F !== C && F.prod?.k === P.k && !F.bot) clog(F, W, `Konkurrenz: ${C.name} bringt mit ${P.name} auch ein Produkt für ${whoText(P.k)} heraus.`, 'ko');
    if (!C.bot && W.botProdAt == null) W.botProdAt = W.t + ri(72, 144);
  } else if (j.kind === 'minor') {
    P.bugs = Math.max(2, P.bugs * clamp(0.3 + 0.25 * qf, 0.15, 0.85)); P.ver = [P.ver[0], P.ver[1] + 1];
    for (const [, x] of subs) x.sat = Math.min(100, x.sat + 4);
    if (!C.bot) clog(C, W, `${P.name} ${verText(P)} ist ausgerollt: Fehler aufgeräumt.${spiceRel(C)}`, 'ok');
  } else {
    P.feat++; P.bugs += 16 * qf; P.ver = [P.ver[0] + 1, 0]; C.rep += 8;
    for (const [, x] of subs) x.sat = Math.min(100, x.sat + 8);
    chron(C, W, '🚀', `${P.name} ${verText(P)} mit neuen Funktionen`);
    worldLog(W, `🚀 ${C.name} bringt ${P.name} ${verText(P)} heraus, mit neuen Funktionen.`);
    if (!C.bot) clog(C, W, `${P.name} ${verText(P)} ist draußen: neue Funktionen, mehr Kunden werden neugierig. Neue Funktionen bringen meist auch neue Fehler mit.${spiceRel(C)}`, 'ok');
  }
  // Das Update wandert sichtbar zu den Nutzern
  for (const [cid] of subs.slice(0, 10)) { const cu = customer(W, Number(cid)); if (cu) pop(W, cu.x, cu.y, 'star', `Update ${verText(P)}`, C); }
  pop(W, C.soft?.x ?? C.x, C.soft?.y ?? C.y, 'star', `${P.name} ${verText(P)}`, C);
}
function spiceRel(C) {
  const t = pick(PROD_TEXT.release);
  if (!t || rnd() > 0.5) return '';
  const dev = C.staff.find((e) => e.role === 'dev');
  return dev || !t.includes('{n}') ? ` ${fill(t, { n: dev?.name || 'Jemand' })}` : '';
}
const whoText = (k) => ({ kanzlei: 'Kanzleien', termin: 'Praxen und Studios', schule: 'Schulen', handwerk: 'Handwerksbetriebe', gastro: 'Gastronomie und Hotels' }[k] || 'die Stadt');

// Arbeit am Produkt: erst Fehlermeldungen (Sicherheitslücken zuerst), dann die laufende Version
function stepProduct(C, W, h) {
  const P = C.prod;
  P.reps ||= [];
  let cap = 0;
  const tb = TEMPO[P.tempo]?.bugs || 1;
  if (C.bot) { cap = 2.5 * h; if (P.job) { P.job.qs += h * tb; P.job.qh += h; } }
  else for (const e of C.staff) {
    if (!onProduct(e) || e.sickUntil > W.t) continue;
    cap += workPace(e, W) * h;
    staffWork(C, W, e, h, false, 0.5); // Arbeit im eigenen Haus schlaucht weniger als beim Kunden
    if (P.job) { P.job.qs += h * bugFactor(e) * tb; P.job.qh += h; }
    if (e.trait === 'katastrophe' && P.launched && rnd() < 0.015 * h) {
      P.bugs += 6;
      clog(C, W, `${e.name} hat „nur kurz etwas umgestellt“. Bei ${P.name} knirscht es jetzt an Stellen, die vorher liefen.`, 'ko');
    }
  }
  // Fehlermeldungen abarbeiten
  P.reps.sort((a, b) => (b.sec ? 1 : 0) - (a.sec ? 1 : 0) || a.at - b.at);
  while (cap > 0 && P.reps.length) {
    const r = P.reps[0], use = Math.min(cap, r.left);
    r.left -= use; cap -= use;
    if (r.left > 1e-6) break;
    P.reps.shift();
    P.bugs = Math.max(2, P.bugs - 0.5);
    const x = W.subs?.[r.c];
    if (x?.co === C.id) x.sat = Math.min(100, x.sat + 2);
    if (r.sec && !C.bot) clog(C, W, r.public ? `Die Sicherheitslücke in ${P.name} ist gestopft. Spät, aber immerhin.` : `Die Sicherheitslücke in ${P.name} ist gestopft, bevor jemand sie ausnutzen konnte.`, 'ok');
  }
  if (P.job && cap > 0) {
    P.job.done += cap * (TEMPO[P.tempo]?.pace || 1);
    if (P.job.done >= P.job.work) finishJob(C, W);
  }
  // Liegengebliebene Fehlermeldungen machen Nutzer ungeduldig
  let late = 0;
  for (const r of P.reps) {
    if (W.t <= r.due) continue;
    if (r.sec && !r.found && !r.public) {
      r.public = true; r.due = W.t + 1e6; C.rep = Math.max(0, C.rep - 10);
      for (const [, x] of subsOf(W, C.id)) x.sat = Math.max(0, x.sat - 15);
      worldLog(W, `📰 In der Zeitung: Sicherheitslücke in ${P.name} von ${C.name}. Die Nutzer sind verunsichert.`);
      if (!C.bot) clog(C, W, `Die Sicherheitslücke in ${P.name} wurde nicht rechtzeitig gestopft und steht jetzt in der Zeitung. Dein Ruf leidet, die Nutzer sind sauer.`, 'ko');
      continue;
    }
    r.due = W.t + PROD.patience / 2; late++;
    const x = W.subs?.[r.c];
    if (x?.co === C.id) x.sat = Math.max(0, x.sat - 6);
  }
  if (late && !C.bot && W.t >= (P.lateMsg || 0)) {
    P.lateMsg = W.t + 12;
    clog(C, W, `Bei ${P.name} bleiben Fehlermeldungen liegen, die Nutzer werden ungeduldig. Setz mehr Entwickler ans Produkt (Bereich Software).`, 'ko');
  }
  // Richtlinie: Freie Entwickler arbeiten am Produkt, wenn es etwas zu tun gibt
  if (!C.bot && C.pol.autoAssign) {
    const work = !!P.job || P.reps.length > 0;
    for (const e of C.staff) {
      if (e.role !== 'dev') continue;
      if (work && autoFree(e, W) && !onTicketHold(e, C, W) && !holdsTicket(e, W)) { e.pid = PROD_PID; e.auto = true; }
      else if (!work && onProduct(e) && e.auto) { e.pid = 0; e.auto = false; }
    }
  }
  if (P.launched) productEvents(C, W, h);
  // Computer-Firmen pflegen ihr Produkt nebenbei
  if (C.bot && P.launched && !P.job) {
    if (P.bugs > 30) P.job = { kind: 'minor', work: PROD.minor, done: 0, qs: 0, qh: 0 };
    else if (W.t - (P.lastRel || 0) > 336) P.job = { kind: 'major', work: PROD.major, done: 0, qs: 0, qh: 0 };
  }
}

// Seltene Überraschungen rund um das Produkt
function productEvents(C, W, h) {
  const P = C.prod, subs = subsOf(W, C.id), n = subs.length;
  if (n < 3) return;
  // Sicherheitslücke: Mit dem Zertifikat „Sichere Entwicklung“ findet das Team sie meist selbst
  if (!P.reps.some((r) => r.sec) && rnd() < 0.0012 * h * (0.5 + P.bugs / 40)) {
    const found = hasCert(C, 'secdev') && rnd() < 0.8;
    P.reps.push({ id: nextId(W), c: null, at: W.t, due: found ? W.t + 1e6 : W.t + 24, left: found ? 4 : 6, sec: true, found });
    if (!C.bot) clog(C, W, found
      ? `Bei einer Code-Prüfung ist eine Sicherheitslücke in ${P.name} aufgefallen. Sie wird gleich gestopft, bevor jemand von außen sie findet.`
      : `🚨 Jemand hat eine Sicherheitslücke in ${P.name} gemeldet! Stopf sie innerhalb von 24 Spielstunden, sonst steht es in der Zeitung. Dafür müssen Entwickler ans Produkt.`, found ? 'ok' : 'ask');
  }
  // Stadtgespräch: zufriedene Nutzer erzählen es weiter
  const avg = subs.reduce((a, [, x]) => a + x.sat, 0) / n;
  if (n >= 5 && avg >= 68 && !(P.viral?.until > W.t) && rnd() < 0.0006 * h) {
    const cu = customer(W, Number(pick(subs)[0]));
    if (cu) {
      P.viral = { until: W.t + 24, d: cu.d };
      worldLog(W, `📣 Im Stadtteil ${DISTRICTS[cu.d].name} redet man über ${P.name} von ${C.name}. Plötzlich wollen es alle haben.`);
      if (!C.bot) clog(C, W, `📣 ${P.name} ist Stadtgespräch im Stadtteil ${DISTRICTS[cu.d].name}! Dort melden sich jetzt viele neue Interessenten. Hoffentlich halten deine Entwickler die Fehlermeldungen aus.`, 'ok');
    }
  }
  // Datenbank weg: Mit Serverraum oder Backup-Zertifikat halb so wild
  if (n >= 5 && rnd() < 0.0002 * h) {
    if (C.rooms.serverraum || hasCert(C, 'bk1') || hasCert(C, 'bk2')) {
      for (const [, x] of subs) x.sat = Math.max(0, x.sat - 3);
      if (!C.bot) clog(C, W, `Die Datenbank von ${P.name} war plötzlich leer. Jemand hatte „nur aufräumen“ wollen. Das Backup war zum Glück da, nach zwei Stunden lief alles wieder.`, 'ok');
    } else {
      for (const [, x] of subs) x.sat = Math.max(0, x.sat - 20);
      C.rep = Math.max(0, C.rep - 8);
      worldLog(W, `💥 Bei ${P.name} von ${C.name} sind Daten verloren gegangen. Die Nutzer tippen jetzt alles neu ein.`);
      if (!C.bot) clog(C, W, `Die Datenbank von ${P.name} ist weg, und ein Backup gab es nicht. Die Nutzer sind stinksauer. Ein Serverraum oder jemand mit Backup-Zertifikat hätte das verhindert.`, 'ko');
    }
  }
}

// ---------- Nutzer: abonnieren, zahlen, melden Fehler, kündigen ----------

function appeal(W, C, cu, stats) {
  const P = C.prod, st = stats.get(C.id);
  if ((W.subCool?.[`${cu.id}:${C.id}`] || 0) > W.t) return 0;
  const priceF = clamp(1.6 - P.pct / 100, 0.1, 1.2);
  const repF = 0.6 + C.rep / (C.rep + 800);
  const featF = 0.8 + 0.2 * P.feat;
  const ownF = W.contracts[cu.id]?.co === C.id ? 2 : 1;
  const near = st.byD.get(cu.d) || { fans: 0, haters: 0 };
  const buzz = Math.min(2.5, 1 + 0.15 * near.fans) * Math.max(0.4, 1 - 0.15 * near.haters);
  const season = PRODUCTS[P.k].months?.includes(monthOf(W.t)) ? 2 : 1;
  const viral = P.viral?.until > W.t && P.viral.d === cu.d ? 4 : 1;
  const cap = st.users >= PROD.maxShare * Math.max(1, st.targets) ? 0.1 : 1;
  const bugF = P.bugs > 55 ? 0.6 : 1; // Wenn es brennt, spricht sich das herum
  return priceF * repF * featF * ownF * buzz * season * viral * cap * bugF;
}

function stepSubs(W, h) {
  const prods = Object.values(W.companies).filter((C) => C.prod?.launched);
  if (!W.subs) { if (!prods.length) return; W.subs = {}; }
  for (const [cid, x] of Object.entries(W.subs)) if (!W.companies[x.co]?.prod?.launched || !customer(W, Number(cid))) delete W.subs[cid];
  if (!prods.length) return;
  // Kennzahlen je Produkt: Nutzer, Zielgruppe, Fans und Unzufriedene je Stadtteil
  const stats = new Map(prods.map((C) => [C.id, { users: 0, targets: targetsOf(W, C).length, byD: new Map() }]));
  for (const [cid, x] of Object.entries(W.subs)) {
    const st = stats.get(x.co), cu = customer(W, Number(cid));
    st.users++;
    const d = st.byD.get(cu.d) || { fans: 0, haters: 0 };
    if (x.sat >= HAPPY) d.fans++; else if (x.sat < UNHAPPY) d.haters++;
    st.byD.set(cu.d, d);
  }
  for (const cu of W.customers) {
    const x = W.subs[cu.id];
    if (x) {
      const C = W.companies[x.co], P = C.prod, fee = prodFee(C, cu);
      // Abo und Hosting
      book(C, 'soft', (fee / 24) * h); C.earned += (fee / 24) * h;
      book(C, 'host', -(hostCost(C) / 24) * h);
      // Zufriedenheit pendelt sich ein: Funktionen gut, Fehler und hoher Preis schlecht
      const target = 60 + P.feat * 6 - P.bugs * 0.35 - Math.max(0, P.pct - 100) * 0.4 + Math.max(0, 100 - P.pct) * 0.1 + (W.contracts[cu.id]?.co === C.id ? 4 : 0);
      x.sat = clamp(x.sat + (target - x.sat) * Math.min(1, 0.03 * h), 0, 100);
      // Fehlermeldungen: je mehr versteckte Fehler, desto öfter
      const busy = PRODUCTS[P.k].busy && seasonFor(W, cu)?.id === PRODUCTS[P.k].busy ? 2 : 1;
      if (rnd() < 0.003 * (0.2 + P.bugs / 25) * busy * h) {
        if (P.reps.length < 25) P.reps.push({ id: nextId(W), c: cu.id, at: W.t, due: W.t + PROD.patience, left: ri(10, 25) / 10 });
        else x.sat = Math.max(0, x.sat - 3); // niemand antwortet mehr
      }
      // Kündigen, wenn es dauerhaft nicht passt
      if (x.sat < 30 && W.t - x.since > 24 && rnd() < 0.02 * h) {
        delete W.subs[cu.id];
        (W.subCool ||= {})[`${cu.id}:${C.id}`] = W.t + 168;
        P.reps = P.reps.filter((r) => r.c !== cu.id);
        if (!C.bot) { clog(C, W, `${fill(pick(PROD_TEXT.cancel), { c: cu.name, p: P.name })} ${P.pct > 115 ? 'Zu teuer für das, was es kann, heißt es.' : 'Zu viele Fehler, heißt es.'}`, 'ko'); pop(W, cu.x, cu.y, 'warn', `Kündigt ${P.name}`, C, true); }
        continue;
      }
      // Wechsel zu einem deutlich besseren Produkt (frisch gestartete Produkte sind ein paar Tage geschützt)
      if (x.sat < 50 && W.t - P.launched >= PROD.protect && rnd() < 0.004 * h) {
        const mine = appeal(W, C, cu, stats);
        const alt = prods.filter((F) => F !== C && F.prod.k === P.k && DISTRICTS[cu.d].lvl <= F.lvl).sort((a, b) => appeal(W, b, cu, stats) - appeal(W, a, cu, stats))[0];
        if (alt && appeal(W, alt, cu, stats) > mine * 1.3) {
          W.subs[cu.id] = { co: alt.id, sat: 65, since: W.t };
          P.reps = P.reps.filter((r) => r.c !== cu.id);
          AW.note(alt, 'appNew');
          if (!C.bot) clog(C, W, `${cu.name} ist von ${P.name} zu ${alt.prod.name} (${alt.name}) gewechselt.`, 'ko');
          if (!alt.bot) clog(alt, W, `${cu.name} wechselt von ${P.name} (${C.name}) zu deinem ${alt.prod.name}.`, 'ok');
        }
      }
      continue;
    }
    // Neue Nutzer: Kunden der Zielgruppe schauen sich passende Produkte an
    const cands = prods.filter((C) => prodTarget(C.prod.k, cu) && DISTRICTS[cu.d].lvl <= C.lvl);
    if (!cands.length) continue;
    const ap = cands.map((C) => appeal(W, C, cu, stats)), sum = ap.reduce((a, b) => a + b, 0);
    if (!sum || rnd() >= 0.006 * sum * h) continue;
    let r = rnd() * sum, i = 0;
    while (i < ap.length - 1 && r >= ap[i]) { r -= ap[i]; i++; }
    const C = cands[i];
    W.subs[cu.id] = { co: C.id, sat: 70, since: W.t };
    stats.get(C.id).users++;
    AW.note(C, 'appNew');
    if (!C.bot) { const line = pick(PROD_TEXT.userLines); clog(C, W, `📱 ${fill(pick(PROD_TEXT.users), { c: cu.name, p: C.prod.name })} (+${eur(prodFee(C, cu))} pro Tag)${line ? ` ${line}` : ''}`, 'ok'); }
    pop(W, cu.x, cu.y, 'star', C.prod.name, C, !!C.bot);
  }
}

// ---------- Computer-Firma mit eigenem Produkt ----------
// Eine Computer-Firma zieht ein paar Spieltage nach dem ersten Produkt eines Spielers nach.
function stepBotProduct(W) {
  if (W.botProd || W.botProdAt == null || W.t < W.botProdAt) return;
  const bots = Object.values(W.companies).filter((C) => C.bot && !C.prod).sort((a, b) => b.lvl - a.lvl || b.rep - a.rep);
  const C = bots[0];
  if (!C) return;
  W.botProd = true;
  const count = (k) => Object.values(W.companies).filter((F) => F.prod?.k === k).length;
  const ks = Object.keys(PRODUCTS), min = Math.min(...ks.map(count)), k = pick(ks.filter((x) => count(x) === min));
  const used = new Set(Object.values(W.companies).map((F) => F.prod?.name));
  const plot = devPlot(W, C);
  C.soft = { lvl: 2, build: null, ...(plot ? { x: plot.x, y: plot.y, d: plot.d } : {}) };
  C.prod = { ...newProduct(k, pick(PROD_NAMES.filter((n) => !used.has(n))) || 'Klickwerk', W), pct: 95 };
  worldLog(W, `🧑‍💻 ${C.name} steigt in die Softwareentwicklung ein und arbeitet an einem Produkt für ${whoText(k)}.`);
  adm(W, 'soft', `Computer-Firma ${C.name} startet ein eigenes Produkt (${PRODUCTS[k].name})`, C.id);
}

export function stepSoftware(W, h) {
  for (const C of Object.values(W.companies)) {
    if (C.soft?.build) stepBuild(C, W);
    if (C.prod) stepProduct(C, W, h);
  }
  stepSubs(W, h);
  stepBotProduct(W);
}

// ---------- Aktionen ----------

export function softAct(W, C, a) {
  const P = C.prod;
  switch (a.type) {
    case 'softBuild': return softBuild(W, C);
    case 'prodStart': {
      if (softLvl(C) < 2) throw new GameError('Ein eigenes Produkt geht erst mit dem Entwicklerhaus (ab Firmenstufe 3).');
      if (P) throw new GameError('Du hast schon ein eigenes Produkt.');
      const D = own(PRODUCTS, a.k);
      if (!D) throw new GameError('Diese Produktidee gibt es nicht.');
      const name = cleanName(a.name, 24) || D.name;
      if (Object.values(W.companies).some((F) => F.prod && F.prod.name.toLowerCase() === name.toLowerCase())) throw new GameError('So heißt schon ein anderes Produkt in der Stadt.');
      C.prod = newProduct(a.k, name, W);
      chron(C, W, '💡', `Arbeit an ${name} begonnen`);
      clog(C, W, `Los geht’s: Dein Team entwickelt ${name} (${D.name}). Für Version 1.0 brauchen deine Entwickler rund ${PROD.v1} Arbeitsstunden.`, 'ok');
      return `${name}: Entwicklung gestartet`;
    }
    case 'prodVersion': {
      if (!P?.launched) throw new GameError('Erst muss Version 1.0 fertig sein.');
      if (P.job) throw new GameError('Es läuft schon eine neue Version.');
      if (a.kind !== 'minor' && a.kind !== 'major') throw new GameError('Unbekannte Version');
      P.job = { kind: a.kind, work: PROD[a.kind], done: 0, qs: 0, qh: 0 };
      const v = a.kind === 'minor' ? `${P.ver[0]}.${P.ver[1] + 1}` : `${P.ver[0] + 1}.0`;
      clog(C, W, a.kind === 'minor' ? `Version ${v} von ${P.name} ist geplant: Fehler aufräumen (rund ${PROD.minor} Arbeitsstunden).` : `Version ${v} von ${P.name} ist geplant: neue Funktionen (rund ${PROD.major} Arbeitsstunden).`, 'ok');
      return `Version ${v} geplant`;
    }
    case 'prodTempo': {
      if (!P) throw new GameError('Du hast noch kein eigenes Produkt.');
      if (!own(TEMPO, a.tempo)) throw new GameError('Unbekanntes Tempo');
      P.tempo = a.tempo;
      return null;
    }
    case 'prodPrice': {
      if (!P) throw new GameError('Du hast noch kein eigenes Produkt.');
      const pct = Math.round(Number(a.pct) / 5) * 5;
      if (!Number.isFinite(pct)) throw new GameError('Ungültiger Preis');
      P.pct = clamp(pct, 60, 150);
      return null;
    }
    case 'prodAssign': {
      if (!P) throw new GameError('Du hast noch kein eigenes Produkt.');
      const e = C.staff.find((x) => x.id === Number(a.employeeId));
      if (!e) throw new GameError('Mitarbeiter nicht gefunden');
      if (a.on) {
        if (e.role !== 'dev') throw new GameError('Am Produkt arbeiten nur Entwickler.');
        if (e.sickUntil > W.t) throw new GameError(`${e.name} ist krank.`);
        if (e.trainUntil > W.t) throw new GameError(`${e.name} ist gerade in einer Schulung.`);
        if (e.busyUntil > W.t) throw new GameError(`${e.name} ist gerade nicht im Büro.`);
        e.pid = PROD_PID; e.auto = false; delete e.ticketHold;
      } else if (onProduct(e)) { e.pid = 0; e.auto = false; }
      return null;
    }
    default: return undefined;
  }
}

// ---------- Ansicht ----------

const bugText = (P, n) => (!P.launched ? 'Zeigt sich erst, wenn echte Nutzer damit arbeiten.' : n < 3 ? 'Noch zu wenige Nutzer, um das zu sagen.'
  : P.bugs < 12 ? 'Läuft rund.' : P.bugs < 30 ? 'Ein paar Macken.' : P.bugs < 55 ? 'Wackelig.' : 'Es brennt an allen Ecken.');
const repText = (k) => (k === 0 ? 'Keine offenen Fehlermeldungen.' : k <= 3 ? 'Ein paar offene Fehlermeldungen.' : k <= 8 ? 'Die Fehlermeldungen stapeln sich.' : 'Das Postfach quillt über.');
const interestOf = (v) => (v >= 0.9 ? 'gefragt' : v >= 0.45 ? 'einige fragen nach' : 'kaum');

export function softView(W, C) {
  const lvl = softLvl(C), P = C.prod;
  const out = { lvl, build: C.soft?.build || null, d: C.soft?.d || null, next: SOFT[lvl + 1] ? lvl + 1 : null, prod: null, ideas: null };
  const rivals = (k) => Object.values(W.companies).filter((F) => F !== C && F.prod?.k === k).map((F) => ({ name: F.prod.name, firm: F.name, color: F.color, live: !!F.prod.launched }));
  if (lvl >= 2 && !P) {
    out.ideas = Object.entries(PRODUCTS).map(([k, D]) => ({ k, name: D.name, icon: D.icon, text: D.text, targets: W.customers.filter((cu) => prodTarget(k, cu)).length, rivals: rivals(k) }));
  }
  if (P) {
    const subs = subsOf(W, C.id), n = subs.length, avg = n ? subs.reduce((a, [, x]) => a + x.sat, 0) / n : null;
    const targets = targetsOf(W, C), sample = targets.filter((cu) => !W.subs?.[cu.id]);
    const devs = C.staff.filter((e) => e.role === 'dev');
    const income = subs.reduce((a, [cid]) => { const cu = customer(W, Number(cid)); return a + (cu ? prodFee(C, cu) : 0); }, 0);
    const market = targets.length ? Math.round(targets.reduce((a, cu) => a + prodMarket(P.k, cu), 0) / targets.length) : PRODUCTS[P.k].fee;
    // Grober Eindruck vom Interesse ohne Zahlen: mittlere Anziehung auf Kunden, die es noch nicht nutzen
    let interest = null;
    if (P.launched && sample.length) {
      const stats = new Map([[C.id, { users: n, targets: targets.length, byD: new Map() }]]);
      interest = interestOf(sample.slice(0, 30).reduce((a, cu) => a + appeal(W, C, cu, stats), 0) / Math.min(30, sample.length));
    }
    const sec = P.reps.find((r) => r.sec && !r.found);
    out.prod = {
      k: P.k, name: P.name, icon: PRODUCTS[P.k].icon, kind: PRODUCTS[P.k].name, ver: verText(P), launched: P.launched || null, tempo: P.tempo, pct: P.pct,
      job: P.job ? { kind: P.job.kind, prog: clamp(P.job.done / P.job.work, 0, 1), next: P.job.kind === 'v1' ? '1.0' : P.job.kind === 'minor' ? `${P.ver[0]}.${P.ver[1] + 1}` : `${P.ver[0] + 1}.0`,
        hours: (() => { const r = devs.filter((e) => onProduct(e) && !(e.sickUntil > W.t)).reduce((a, e) => a + workPace(e, W), 0) * (TEMPO[P.tempo]?.pace || 1); return r ? Math.ceil((P.job.work - P.job.done) / r) : null; })() } : null,
      users: n, targets: targets.length, mood: avg == null ? null : moodOf(avg), bugs: bugText(P, n), reps: repText(P.reps.length), repN: P.reps.length,
      sec: sec ? { due: sec.public ? null : sec.due } : null, income, host: Math.round(n * hostCost(C) * 10) / 10, market, interest,
      viral: P.viral?.until > W.t ? DISTRICTS[P.viral.d]?.name || null : null, rivals: rivals(P.k),
      own: contractsOf(W, C.id).filter(([cid]) => W.subs?.[cid]?.co === C.id).length,
    };
  }
  return out;
}
// Für die Karte: welche Kunden welches Produkt nutzen (Farbe der Firma)
export function subOf(W, cu, me) {
  const x = W.subs?.[cu.id], F = x && W.companies[x.co];
  if (!F?.prod) return null;
  return { co: F.id, name: F.prod.name, firm: F.name, color: F.color, mood: me && F.id === me.id ? moodOf(x.sat) : null };
}
