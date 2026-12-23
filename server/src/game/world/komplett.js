// Komplettangebot „Alles aus einer Hand“: Einem zufriedenen Wartungskunden alle Dienste, die noch bei anderen Firmen laufen,
// auf einmal anbieten. Und der Komplettkunde: Wer alles bei einer Firma hat, wird schneller zufrieden und bleibt eher.
//   W.fullOffers = [{ id, c, co, pct, at }]  laufende Angebote, at = wann der Kunde sich entscheidet
//     wait = Firmen, die noch gegenhalten können, counter = { firma: 'match' | 'talk' } wie sie reagiert haben
//   W.fullCool = { 'kunde:firma': bis }      Pause nach einer Antwort
//   Tickets mit move = Umstieg: Arbeit, die nach der Übernahme anfällt
import { FULL, MANAGED, ROLES } from '../data.js';
import { GameError, rnd, ri, clamp, eur, nextId, clog, news, pop, customer, realPlayer, trip, rzReady, TEST_BLOCK, PROTECT_HOURS, sz } from './core.js';
import { msFee, msFits, moodOf } from './market.js';
import { book } from '../finance.js';
import { deadline } from './software.js';

const dienste = (n) => (n === 1 ? 'einen Dienst' : `${n} Dienste`);
// Dienste dieses Kunden, die noch bei anderen Firmen laufen. Software-Pflege bleibt bei dem, der die Software gebaut hat.
export const foreignMs = (W, C, cu) => Object.entries(W.managed?.[cu.id] || {}).filter(([s, x]) => MANAGED[s] && x.co !== C.id && msFits(C, cu, s) && W.companies[x.co]);
const holders = (W, list) => [...new Set(list.map(([, x]) => x.co))].map((id) => W.companies[id]);
const pendingOf = (W, C, cu) => (W.fullOffers || []).find((O) => O.co === C.id && (!cu || O.c === cu.id));

// Was der Firma für einen Dienst fehlt ('' = nichts)
function lack(C, s) {
  const M = MANAGED[s];
  if (M.lvl > C.lvl) return `Stufe ${M.lvl} für ${M.name}`;
  if (M.rz && !rzReady(C)) return `ein eigenes Rechenzentrum für ${M.name}`;
  return C.staff.some((e) => M.roles.includes(e.role)) ? '' : `${M.roles.map((r) => ROLES[r]).join(' oder ')} für ${M.name}`;
}

// Warum das Komplettangebot gerade nicht geht ('' = geht)
export function fullBlock(C, W, cu) {
  const ct = W.contracts[cu.id], list = foreignMs(W, C, cu);
  if (ct?.co !== C.id) return 'Das geht nur bei Kunden, die ihren Wartungsvertrag bei dir haben.';
  if (list.length < FULL.min) return 'Bei diesem Kunden läuft kaum noch etwas bei anderen Firmen.';
  if (pendingOf(W, C, cu)) return 'Der Kunde überlegt noch.';
  const firms = holders(W, list), young = firms.find((H) => !H.bot && W.t - H.created < PROTECT_HOURS);
  if (C.test && firms.some(realPlayer)) return TEST_BLOCK;
  if (young) return `${young.name} ist neu in der Stadt und noch geschützt.`;
  if (ct.sat < FULL.sat) return 'Dafür muss der Kunde erst zufriedener mit dir sein.';
  const miss = list.map(([s]) => lack(C, s)).filter(Boolean);
  if (miss.length) return `Dir fehlt noch: ${miss.join(', ')}.`;
  if ((W.fullCool?.[`${cu.id}:${C.id}`] || 0) > W.t) return 'Der Kunde hat sich gerade erst entschieden. Frag in ein paar Tagen wieder.';
  const other = pendingOf(W, C);
  if (other) return `Dein Komplettangebot bei ${customer(W, other.c)?.name || 'einem anderen Kunden'} läuft noch. Eins nach dem anderen.`;
  const move = (W.tickets || []).find((t) => t.move && t.co === C.id);
  if (move) return `Dein Team steckt noch im Umstieg bei ${customer(W, move.c)?.name || 'einem anderen Kunden'}.`;
  return '';
}

// Wie wahrscheinlich der Kunde mit allem wechselt (verdeckt): Vertrauen in die neue Firma, Preis, Zufriedenheit mit den alten Diensten
export function fullChance(W, C, cu, pct, O) {
  const ct = W.contracts[cu.id], list = foreignMs(W, C, cu);
  if (!ct || !list.length) return 0;
  const avg = list.reduce((a, [, x]) => a + x.sat, 0) / list.length;
  const now = list.reduce((a, [, x]) => a + x.fee, 0), then = list.reduce((a, [s]) => a + (msFee(cu, s) * pct) / 100, 0), save = 1 - then / Math.max(1, now);
  // Wer gegenhält, bremst den Wechsel, je nachdem, wie viele der Dienste bei ihm laufen
  const held = Object.entries(O?.counter || {}).reduce((a, [id, k]) => a + (FULL[k] * list.filter(([, x]) => x.co === Number(id)).length) / list.length, 0);
  return clamp(0.4 - held + (ct.sat - FULL.sat) / 100 + clamp(save, -0.2, 0.2) * (cu.persona === 'sparfuchs' ? 2 : 1.3) - (avg - 60) / 150 - (cu.persona === 'misstrauisch' ? 0.1 : 0), 0.05, 0.9);
}
const moodFor = (p) => (p >= 0.6 ? 'hot' : p >= 0.35 ? 'maybe' : 'low');

export function fullOffer(C, W, a) {
  const cu = customer(W, Number(a.customerId)), pct = Number(a.pct);
  if (!cu) throw new GameError('Kunde nicht gefunden');
  if (!FULL.pcts.includes(pct)) throw new GameError('Diesen Preis gibt es beim Komplettangebot nicht.');
  const why = fullBlock(C, W, cu);
  if (why) throw new GameError(why);
  const list = foreignMs(W, C, cu);
  const O = { id: nextId(W), c: cu.id, co: C.id, pct, at: W.t + ri(...FULL.think) };
  (W.fullOffers ||= []).push(O);
  for (const H of holders(W, list)) askHolder(W, C, H, cu, O, list.filter(([, x]) => x.co === H.id));
  const names = holders(W, list).map((H) => H.name).join(' und ');
  clog(C, W, `🤝 Du bietest ${cu.name} alles aus einer Hand an: ${dienste(list.length)} von ${names} sollen zu dir. ${O.wait ? `Der Kunde hört sich noch an, was ${names} dazu sagt, und entscheidet dann.` : 'Der Kunde überlegt etwa einen Spieltag.'}`);
  pop(W, cu.x, cu.y, 'bid', 'Alles aus einer Hand', C, true);
  return `Komplettangebot an ${cu.name} geschickt`;
}

// ---------- Gegenhalten ----------
// Der bisherige Anbieter darf einmal reagieren. Spieler bekommen eine Chefsache, Computer-Firmen geben manchmal gleich Rabatt.
function askHolder(W, C, H, cu, O, own) {
  if (H.bot) { if (rnd() < FULL.bot) counter(W, H, O, 'match'); return; }
  const sum = own.reduce((a, [, x]) => a + x.fee, 0), mood = moodOf(own.reduce((a, [, x]) => a + x.sat, 0) / own.length);
  const cost = Math.max(FULL.talkMin, Math.round((sum * FULL.talkDays) / 50) * 50), less = Math.max(1, Math.round(sum * FULL.cut));
  const D = { id: nextId(W), kind: 'counter', o: O.id, c: cu.id, cost, until: deadline(W, FULL.hours), def: 'no',
    text: `${C.name} will dir bei ${cu.name} ${dienste(own.length)} abnehmen (zusammen ${eur(sum)} pro Tag) und bietet dem Kunden alles aus einer Hand an. Mit deinen Diensten ist er bisher ${mood.text.replace(/^wirkt etwas unruhig$/, 'nur halb glücklich').replace(/^ist kurz davor zu kündigen$/, 'gar nicht glücklich')}. Hältst du dagegen?`,
    options: [['match', `Rabatt geben (${eur(less)} weniger pro Tag)`], ['talk', `Persönlich vorbeifahren (einmal ${eur(cost)})`], ['no', 'Nichts tun']] };
  (H.decisions ||= []).push(D);
  (O.wait ||= []).push(H.id);
  O.at = Math.max(O.at, D.until + 1); // der Kunde wartet, bis die Frist um ist
  clog(H, W, `Chefsache: ${D.text}`, 'ask');
}
function counter(W, H, O, k) {
  const cu = customer(W, O.c), own = Object.values(W.managed?.[O.c] || {}).filter((x) => x.co === H.id);
  if (k === 'match') for (const x of own) x.fee = Math.max(1, Math.round(x.fee * (1 - FULL.cut)));
  else for (const x of own) x.sat = Math.min(100, x.sat + FULL.talkSat);
  (O.counter ||= {})[H.id] = k;
  if (k === 'talk') trip(W, H, cu, 'visit');
}
// Antwort auf die Chefsache (aus decide in boss.js)
export function decideCounter(H, W, D, choice, auto) {
  const O = (W.fullOffers || []).find((x) => x.id === D.o), cu = customer(W, D.c);
  if (!O || !cu || !W.companies[O.co]) { clog(H, W, 'Das Angebot der Konkurrenz hat sich erledigt.'); return; }
  if (choice === 'talk') {
    if (H.cash < D.cost) throw new GameError(`Für den Besuch fehlt gerade das Geld (${eur(D.cost)}).`);
    book(H, 'vert', -D.cost);
  }
  if (choice !== 'no') counter(W, H, O, choice);
  clog(H, W, choice === 'match' ? `Du kommst ${cu.name} beim Preis entgegen. Der Rabatt gilt ab sofort, jetzt entscheidet der Kunde.`
    : choice === 'talk' ? `Du warst persönlich bei ${cu.name}. So etwas merkt man sich dort, jetzt entscheidet der Kunde.`
      : `${auto ? 'Keine Entscheidung getroffen: ' : ''}Du hältst bei ${cu.name} nicht dagegen. Jetzt entscheidet der Kunde allein.`, choice === 'no' ? undefined : 'ok');
  O.wait = O.wait.filter((id) => id !== H.id);
  if (!O.wait.length) O.at = Math.min(O.at, W.t + ri(3, 6)); // alle haben geantwortet, dann geht es schneller
}

// Übernahme: Dienste wechseln, der Umstieg macht dem Team Arbeit
function takeOver(W, C, cu, list, pct) {
  const lost = new Map();
  let sum = 0;
  for (const [s, x] of list) {
    lost.set(x.co, [...(lost.get(x.co) || []), MANAGED[s].name]);
    const fee = Math.max(3, Math.round((msFee(cu, s) * pct) / 100));
    sum += fee;
    W.managed[cu.id][s] = { co: C.id, fee, sat: 75, since: W.t };
  }
  for (const [id, names] of lost) if (W.companies[id]) clog(W.companies[id], W, `${cu.name} holt sich alles aus einer Hand: ${names.join(', ')} ${names.length === 1 ? 'läuft' : 'laufen'} jetzt bei ${C.name}.`, 'ko');
  for (let i = 0; i < list.length; i += FULL.perTicket) {
    const part = list.slice(i, i + FULL.perTicket), work = part.length * FULL.work * (0.8 + 0.2 * sz(cu));
    (W.tickets ||= []).push({ id: nextId(W), c: cu.id, co: C.id, at: W.t, due: W.t + FULL.moveDue, left: work, work, txt: `Umstieg: ${part.map(([s]) => MANAGED[s].name).join(', ')}`, who: null, late: 0, sla: false, move: true, roles: ['admin', 'tech'] });
  }
  return sum;
}

function resolveFull(W, O) {
  const C = W.companies[O.co], cu = customer(W, O.c);
  if (!C || !cu) return;
  const list = foreignMs(W, C, cu).filter(([s]) => !lack(C, s));
  if (W.contracts[cu.id]?.co !== C.id || !list.length) { clog(C, W, `Dein Komplettangebot bei ${cu.name} hat sich erledigt.`); return; }
  (W.fullCool ||= {})[`${cu.id}:${C.id}`] = W.t + FULL.cool;
  const p = fullChance(W, C, cu, O.pct, O), r = rnd();
  const held = Object.entries(O.counter || {}).map(([id, k]) => W.companies[id] && `${W.companies[id].name} hat ${k === 'match' ? 'beim Preis nachgegeben' : 'persönlich vorbeigeschaut'}`).filter(Boolean).join(' und ');
  const from = holders(W, list).map((H) => H.name).join(' und ');
  if (r >= p + FULL.part) {
    clog(C, W, `${cu.name} bleibt mit seinen Diensten bei ${from}. ${held ? `${held}, das hat den Kunden überzeugt.` : p < 0.35 ? 'Dort läuft es dem Kunden zu gut, um zu wechseln.' : 'Der Umstieg war dem Kunden dann doch zu viel Aufwand.'}`, 'ko');
    for (const H of holders(W, list)) if (!H.bot) clog(H, W, `${cu.name} hat das Komplettangebot von ${C.name} abgelehnt und bleibt bei dir.`, 'ok');
    return;
  }
  // Nur ein Teil: die Dienste, mit denen der Kunde am wenigsten zufrieden ist
  const all = r < p, take = all ? list : [...list].sort((a, b) => a[1].sat - b[1].sat).slice(0, Math.max(1, Math.floor(list.length / 2)));
  const sum = takeOver(W, C, cu, take, O.pct);
  pop(W, cu.x, cu.y, 'star', 'Alles aus einer Hand', C);
  clog(C, W, all && !foreignMs(W, C, cu).length
    ? `🤝 ${cu.name} holt alles zu dir: ${dienste(take.length)} für zusammen ${eur(sum)} pro Tag. Jetzt muss dein Team den Umstieg schaffen, sonst wird der Kunde ungeduldig.`
    : `🤝 ${cu.name} wechselt mit einem Teil zu dir: ${take.map(([s]) => MANAGED[s].name).join(', ')} für zusammen ${eur(sum)} pro Tag. Der Rest bleibt erst mal, wo er ist.`, 'ok');
  if (all && take.length >= 3) news(W, 'fullsw', { g: C.name, c: cu.name, f: from });
}

// ---------- Komplettkunde ----------
// Wartung und alle gebuchten Dienste (mindestens FULL.badge) bei derselben Firma
export function isFull(W, cid) {
  const ct = W.contracts[cid], l = Object.values(W.managed?.[cid] || {});
  return !!ct && l.length >= FULL.badge && l.every((x) => x.co === ct.co);
}

export function stepFull(W) {
  for (const [k, until] of Object.entries(W.fullCool || {})) if (until <= W.t) delete W.fullCool[k];
  if (W.fullOffers?.length) {
    const due = W.fullOffers.filter((O) => O.at <= W.t);
    W.fullOffers = W.fullOffers.filter((O) => O.at > W.t);
    for (const O of due) resolveFull(W, O);
  }
  for (const [cid, ct] of Object.entries(W.contracts)) {
    const now = isFull(W, cid);
    if (now === !!ct.full) continue;
    const C = W.companies[ct.co], cu = customer(W, Number(cid));
    if (now) ct.full = true; else delete ct.full;
    if (!C || C.bot || !cu) continue;
    if (now) clog(C, W, `👑 ${cu.name} ist jetzt Komplettkunde: alles bei dir. Solche Kunden werden schneller zufrieden und lassen sich schwerer abwerben.`, 'ok');
    else clog(C, W, `${cu.name} ist kein Komplettkunde mehr.`);
  }
}

// ---------- Ansicht ----------
export function fullView(W, C, cu) {
  if (!C || W.contracts[cu.id]?.co !== C.id) return null;
  const list = foreignMs(W, C, cu), O = pendingOf(W, C, cu), badge = isFull(W, cu.id);
  if (list.length < FULL.min && !badge && !O) return null;
  const block = badge ? '' : fullBlock(C, W, cu);
  return {
    badge, n: list.length, firms: holders(W, list).map((H) => H.name), until: O ? O.at : null, wait: !!O?.wait?.length, block: O ? '' : block,
    opts: badge || O || block ? null : FULL.pcts.map((pct) => ({ pct, fee: list.reduce((a, [s]) => a + Math.max(3, Math.round((msFee(cu, s) * pct) / 100)), 0), mood: moodFor(fullChance(W, C, cu, pct)) })),
  };
}
