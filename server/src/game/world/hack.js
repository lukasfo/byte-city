import { disruptSite } from './availability.js';
import { modelBonus } from './compute.js';
// Hackerangriffe auf andere Firmen: Website verunstalten, Server lahmlegen, Geld per Phishing abzweigen.
// Ob es klappt, hängt vom eigenen Security-Team und vom Schutz der anderen Firma ab (beides bleibt verdeckt).
// Fliegt ein Angriff auf, kommt die Polizei erst Stunden später: hohe Strafe, Ruf weg, Beute zurück.
// Teil der Spiellogik, zusammengeführt in world.js.
import { randomUUID } from 'node:crypto';
import { createRun, move, snapshot } from './locks.js';
import { HACKS, HACK } from '../data.js';
import { book } from '../finance.js';
import { GameError, rnd, ri, clamp, own, eur, clog, news, pop, chron, adm, hasCert, hasIso, PROTECT_HOURS, contractsOf, realPlayer, TEST_BLOCK, value } from './core.js';

const present = (e, W) => !(e.sickUntil > W.t) && !(e.trainUntil > W.t) && !(e.busyUntil > W.t);

// Angriffskraft: die beste Security-Person, die gerade im Büro ist (null = niemand da)
export function hackPower(C, W) {
  let best = null;
  for (const e of C.staff) {
    if (e.role !== 'sec' || !present(e, W)) continue;
    const p = e.skill + (e.certs?.includes('security') ? 2 : e.certs?.includes('secbase') ? 0.5 : 0);
    if (!best || p > best.p) best = { e, p };
  }
  return best;
}

// Schutz einer Firma: eigene Security, Firewall-Wissen, Security-Zertifikat und ISO 27001
export function hackGuard(F, W) {
  let sec = 0, admin = 0;
  for (const e of F.staff) {
    if (!present(e, W)) continue;
    if (e.role === 'sec') sec = Math.max(sec, e.skill);
    if (e.role === 'admin') admin = Math.max(admin, e.skill);
  }
  const fw = hasCert(F, 'fw3') ? 3 : hasCert(F, 'fw2') ? 2 : hasCert(F, 'fw1') ? 1 : 0;
  return modelBonus(F, 'shield') * 12 + Math.max(sec, admin * 0.4) + fw * 0.7 + (hasCert(F, 'security') ? 1.5 : 0) + (hasIso(F) ? 3 : 0);
}

// Grober Eindruck, wie gut eine Firma geschützt ist (nur mit eigener Security sichtbar)
export const guardText = (g) => (g < 2 ? 'Sieht ziemlich offen aus' : g < 5 ? 'Ordentlich abgesichert' : g < 8 ? 'Gut geschützt' : 'Eine Festung');

// Wann der Chef der anderen Firma zuletzt da war (Schutz für Spieler, die gerade nicht reinschauen)
const lastVisit = (F) => Math.max(F.seen?.t ?? 0, F.lastAct ?? 0);

// Warum ein Angriff gerade nicht geht ('' = geht)
export function hackBlock(C, W, F) {
  if (!F || F === C) return 'Das ist deine eigene Firma.';
  if (C.test && realPlayer(F)) return TEST_BLOCK;
  if (C.lvl < HACK.lvl) return `Für so etwas braucht es Erfahrung. Angriffe gehen ab Stufe ${HACK.lvl}.`;
  if (!C.staff.some((e) => e.role === 'sec')) return 'Dafür brauchst du jemanden aus der Security im Team.';
  if (!hackPower(C, W)) return 'Deine Security-Leute sind gerade nicht im Büro.';
  if ((C.hackAt ?? -1e9) + HACK.cool > W.t) return 'Dein Team hat gerade erst zugeschlagen. Lieber etwas Gras über die Sache wachsen lassen.';
  if (W.t - F.created < PROTECT_HOURS) return `${F.name} ist neu in der Stadt und noch geschützt.`;
  if (value(F, W) < HACK.down * value(C, W)) return `${F.name} ist viel kleiner als deine Firma. Bei so ungleichen Fällen schaut die Polizei ganz genau hin, das lässt du lieber.`;
  if ((W.hackShield?.[F.id] ?? 0) > W.t) return `${F.name} ist nach dem letzten Angriff noch in Alarmbereitschaft.`;
  if (!F.bot && (F.hackHits || []).some((t) => t > lastVisit(F))) return `Bei ${F.name} ist gerade nichts zu holen. Versuch es später.`;
  return '';
}

const recentOf = (C, W) => (C.hacks || []).filter((t) => W.t - t < HACK.window).length;
export const hackFine = (C) => HACK.fine + HACK.fineLvl * C.lvl;

export function hackAct(W, C, a) {
  const now = Date.now(), run = W.breakins?.[C.id];
  if (a.type === 'hackMove') {
    if (!run || a.id !== run.id) throw new GameError('Dieser Einbruch ist beendet.');
    const F = W.companies[run.target];
    if (!F || (C.test && realPlayer(F))) {
      delete W.breakins[C.id];
      return { outcome: 'quit', msg: 'Das Ziel ist nicht mehr verfügbar.' };
    }
    if (a.rev !== run.rev && a.op !== 'quit') return snapshot(run, now);
    const outcome = move(run, a, now);
    if (outcome === 'invalid') throw new GameError('Ungültiger Zug.');
    return outcome === 'play' ? snapshot(run, now) : finish(W, C, F, run, outcome, now);
  }
  if (run) throw new GameError('Es läuft schon ein Einbruch.');
  const k = a.hack, F = Number.isSafeInteger(a.firmId) && W.companies[a.firmId];
  if (!own(HACKS, k)) throw new GameError('Unbekannter Angriff');
  if (!F) throw new GameError('Diese Firma gibt es nicht mehr.');
  const why = hackBlock(C, W, F);
  if (why) throw new GameError(why);
  const h = HACKS[k];
  if (C.cash < h.cost) throw new GameError(`Das Werkzeug dafür kostet ${eur(h.cost)}.`);
  const atk = hackPower(C, W), def = hackGuard(F, W), recent = recentOf(C, W);
  book(C, 'hack', -h.cost);
  C.hackAt = W.t;
  C.hacks = [...(C.hacks || []).filter((t) => W.t - t < HACK.window), W.t];
  const level = def < 2 ? 0 : def < 5 ? 1 : def < 8 ? 2 : 3;
  const fw = hasCert(F, 'fw3') ? 3 : hasCert(F, 'fw2') ? 2 : hasCert(F, 'fw1') ? 1 : 0;
  const team = C.staff.filter(e => e.role === 'sec' && present(e, W));
  const s = createRun({
    kind: k, level, fw, iso: hasIso(F), shield: hasCert(F, 'security'),
    extra: Math.min(4, def - [0,2,5,8][level]),
    slow: team.some(e => e.certs?.includes('security')),
    jokers: 1 + Number(atk.p >= 7) + Number(team.length > 1),
  }, now);
  Object.assign(s, { id: randomUUID(), target: F.id, recent });
  (W.breakins ||= {})[C.id] = s;
  (W.hackShield ||= {})[F.id] = W.t + HACK.shield / 2;
  C.hackIntro = true;
  adm(W, 'hack', C.name + ' beginnt einen Einbruch bei ' + F.name, C.id, F.id);
  return snapshot(s, now);
}

function finish(W, C, F, s, outcome, now) {
  delete W.breakins[C.id];
  const k = s.kind, h = HACKS[k], ok = outcome === 'won';
  const trace = snapshot(s, now).trace;
  const risk = ok ? (trace < 50 ? 0.08 : 0.25) : outcome === 'quit' ? 0.02 : 0.46;
  const busted = rnd() < clamp(risk + 0.06 * s.recent, 0.02, 0.8);
  (W.hackShield ||= {})[F.id] = W.t + (ok ? HACK.shield : HACK.shield / 2);
  let loot = 0, msg;
  if (ok) {
    F.hackHits = [...(F.hackHits || []).slice(-4), W.t];
    if (k === 'deface') {
      const d = Math.min(F.rep, Math.round(clamp(F.rep * 0.1 + 2, 2, 8)));
      F.rep = Math.max(0, F.rep - d);
      clog(F, W, 'Unbekannte haben eure Website verunstaltet. Auf der Startseite tanzt jetzt ein Hamster mit Sonnenbrille. Die Kunden lachen, dein Ruf leidet.', 'ko');
      news(W, 'hackDeface', { f: F.name });
      msg = `Der Hamster übernimmt die Startseite. ${F.name} verliert ${d} Rufpunkte.`;
    } else if (k === 'ddos') {
      const hit = contractsOf(W, F.id).slice(0, s.locks.at(-1).hits);
      for (const [, ct] of hit) ct.sat = Math.max(0, ct.sat - ri(5, 10));
      if (!hit.length) F.rep = Math.max(0, F.rep - 2);
      clog(F, W, hit.length ? 'DDoS auf die Firmenserver. Wartungskunden kamen nicht durch und sind sauer.' : 'DDoS auf die Firmenserver. Die schlechte Erreichbarkeit kostet dich Ruf.', 'ko');
      const interrupted = disruptSite(F, W);
      news(W, 'hackDdos', { f: F.name });
      msg = hit.length ? `Server offline. Betroffene Wartungskunden: ${hit.length}.` : 'Server offline. Das Ziel hat keine Wartungskunden und verliert Ruf.';
      if (interrupted) msg += ' Auch das Rechenzentrum ist vorübergehend offline.';
    } else {
      loot = Math.round(clamp(F.cash * 0.08 * (1 - trace / 200), 0, 1500 + 1000 * F.lvl));
      if (loot > 0) {
        book(F, 'schad', -loot); book(C, 'hack', loot);
        clog(F, W, `Die Buchhaltung hat eine gefälschte Rechnung bezahlt: ${eur(loot)} sind weg. Wer dahintersteckt, ist unklar.`, 'ko');
        msg = `${F.name} hat die Rechnung bezahlt. ${eur(loot)} landen auf deinem Konto.`;
      } else {
        msg = `Die Rechnung wurde bezahlt, aber bei ${F.name} war die Kasse leer. Nichts zu holen.`;
      }
    }
    pop(W, F.x, F.y, 'alert', 'Angriff!', F);
    clog(F, W, `Der Eindringling hat ${s.index} Stationen überwunden. Security und Firewall-Zertifikate verstärken deine Abwehr.`, 'ko');
  } else if (outcome === 'quit') {
    msg = 'Du hast die Verbindung getrennt. Das Werkzeug ist verbraucht.';
  } else {
    const where = { code:'Passwort', wire:'Leitungen', fire:'Firewall', factor:'Zweiter Faktor', load:'Server' }[s.route[s.index]];
    clog(F, W, `Angriff abgewehrt bei „${where}“. ${s.index} von ${s.route.length} Stationen überwunden.`, 'ok');
    msg = 'Die Security hat dich entdeckt. Das Werkzeug ist verbraucht.';
  }
  clog(C, W, msg, ok ? 'ok' : 'ko');
  // Die Polizei kommt erst später, wenn überhaupt
  if (busted) (W.hackCases ||= []).push({ co: C.id, f: F.id, k, loot, at: W.t + ri(3, 30) });
  adm(W, 'hack', `${C.name} → ${F.name} · ${h.name} · ${outcome} · ${s.index}/${s.route.length} · Spur ${Math.round(trace)} %`, C.id, F.id);
  return { outcome, msg, trace, index:s.index, total:s.route.length, cost:h.cost };
}

// Die Polizei steht vor der Tür: Strafe, Ruf weg, Beute zurück, alle erfahren es
export function stepHackCases(W) {
  const now = Date.now();
  for (const [id, s] of Object.entries(W.breakins || {})) {
    const C = W.companies[id], F = W.companies[s.target];
    if (!C || !F || (C.test && realPlayer(F))) delete W.breakins[id];
    else if (now - s.start >= 180000) finish(W, C, F, s, 'quit', now);
  }
  if (!W.hackCases?.length) return;
  const due = W.hackCases.filter((x) => x.at <= W.t);
  W.hackCases = W.hackCases.filter((x) => x.at > W.t);
  for (const x of due) {
    const C = W.companies[x.co], F = W.companies[x.f];
    if (!C) continue;
    const fine = hackFine(C), back = F ? x.loot : 0;
    book(C, 'strafe', -fine);
    if (back) { book(C, 'hack', -back); book(F, 'schad', back); }
    C.rep = Math.max(0, C.rep - HACK.rep);
    C.bustN = (C.bustN || 0) + 1; // für das Überwachungsaudit
    const what = HACKS[x.k].name, fname = F?.name || 'eine andere Firma';
    clog(C, W, `🚓 Die Polizei steht vor der Tür: Der Angriff auf ${fname} (${what}) ist aufgeflogen. Strafe ${eur(fine)}${back ? `, die Beute (${eur(back)}) geht zurück` : ''}. Dein Ruf hat schwer gelitten.`, 'ko');
    if (F) clog(F, W, `🚓 Die Polizei hat ermittelt: Hinter dem Angriff (${what}) steckt ${C.name}.${back ? ` Du bekommst ${eur(back)} zurück.` : ''}`, 'ok');
    chron(C, W, '🚓', `Polizei-Besuch wegen eines Hackerangriffs auf ${fname}`);
    news(W, 'hackPolice', { f: C.name, g: fname });
    pop(W, C.x, C.y, 'police', 'Polizei!', C);
    adm(W, 'hack', `Polizei bei ${C.name} wegen ${what} gegen ${fname}: Strafe ${eur(fine)}${back ? `, ${eur(back)} zurück` : ''}`, C.id, F?.id);
  }
}
