// Ein Ausfall betrifft nur das eigene Hosting und die KI. Die Werkstatt arbeitet auch offline.
import { book } from '../finance.js';
import { GameError, chron, clog, eur, pick, ri, rzReady } from './core.js';
import { mirrorCost, hardware, allocation, compute, activeModel } from './compute.js';

const modes = {
  safe: { label: 'Schonbetrieb', risk: .45, text: 'Weniger Störungen, dafür 1,5 % weniger KI-Umsatz.' },
  normal: { label: 'Normal', risk: 1, text: 'Die Anlage läuft mit der vorgesehenen Leistung.' },
  peak: { label: 'Volllast', risk: 2, text: '4 % mehr KI-Umsatz, 8 % höhere Energiekosten und häufigere Störungen.' },
};
const hours = 96;
const demand = (C, W) => C.rz.lab?.boostUntil > W.t && !!activeModel(C);
// In Funkelfurt besteht ein Monat aus sieben Spieltagen.
const dayOfMonth = t => Math.floor(t / 24) % 7;
const causes = [
  ['Kühlkreislauf', 'Eine Pumpe läuft trocken. Das Team schaltet die betroffene Halle ab, bevor die Chips überhitzen.'],
  ['Stromversorgung', 'Beim Wechsel auf Notstrom bleibt ein Schütz hängen. Der Techniker muss die Verteilung von Hand freigeben.'],
  ['Glasfaser', 'Ein Bagger hat beide Leitungen im selben Kabelschacht erwischt. Das Tiefbauteam sucht die Bruchstelle.'],
  ['Speicherverbund', 'Zwei Controller melden unterschiedliche Datenstände. Schreibzugriffe ruhen bis zum Abgleich.'],
  ['Netzwerk', 'Nach einem Update drehen Datenpakete eine Ehrenrunde nach der anderen. Das Team spielt die letzte stabile Version ein.'],
];
const heat = [
  ['Heißer Trainingslauf', 'Die oberen GPU-Racks melden kritische Temperaturen. Der letzte Checkpoint ist gesichert.'],
  ['Spannungsspitze', 'Zu viele Rechenjobs starten gleichzeitig. Die Stromverteilung hat die Halle vom Netz getrennt.'],
];
const crowds = [
  ['Anfragenflut', 'Ein Kunde hat die KI in seine Startseite eingebaut. Die Warteschlange wächst schneller, als der Cluster antworten kann.'],
  ['Endlosschleife', 'Zwei Assistenten einer Firma antworten sich gegenseitig. Das Team räumt die blockierten Warteschlangen auf.'],
];
function note(C, W, text, kind) {
  clog(C, W, text, kind);
  const journal = C.rz.lab?.journal;
  if (journal) {
    journal.unshift({ t: W.t, text });
    journal.length = Math.min(25, journal.length);
  }
}
function begin(C, W, [title, detail], duration) {
  const z = C.rz;
  const wait = z.mirror ? 1 : duration;
  z.outage = { title, detail, start: W.t, until: W.t + wait, duration, mirrored: !!z.mirror,
    fee: Math.round(1000 + hardware(C).revenue * .08) };
  note(C, W, title + ' im Rechenzentrum. ' + detail + (z.mirror ? ' Die Reserve übernimmt in einer Spielstunde.' : ' Reparatur in ' + wait + ' Spielstunden. In der Betriebsansicht kannst du den Notdienst rufen.'), 'ko');
}
export function disruptSite(C, W) {
  const z = C.rz;
  if (!rzReady(C) || z.outage || z.shieldUntil > W.t) return false;
  begin(C, W, ['DDoS', 'Ein Mitbewerber hat deine Anbindung überlastet. Der Netzbetreiber leitet die Anfragen um.'], 3);
  z.shieldUntil = W.t + 72;
  return true;
}
export function stepSite(C, W, h) {
  const z = C.rz;
  if (!rzReady(C)) return;
  z.since ??= W.t - h;
  const x = z.outage;
  if (z.mirrorBuild && z.mirrorBuild.until <= W.t + 1e-8) {
    delete z.mirrorBuild;
    z.mirror = true;
    chron(C, W, '🗄️', 'Ausweichstandort in Betrieb');
    note(C, W, 'Der erste Umschalttest war erfolgreich. Beide Standorte sind synchron. Bei einer Störung übernimmt die Reserve automatisch.', 'ok');
    if (x && x.until > W.t + 1) { x.until = W.t + 1; x.mirrored = true; }
  }
  if (x) {
    z.lostHours = (z.lostHours || 0) + h;
    if (x.until > W.t + 1e-8) return;
    const saved = Math.max(0, Math.round((x.duration - (W.t - x.start)) * 10) / 10);
    const result = x.mirrored ? 'Reserve hat übernommen' : x.rush ? 'Notdienst war erfolgreich' : 'Störung behoben';
    (z.history ||= []).unshift({ t: x.start, title: x.title, result, duration: W.t - x.start, saved });
    z.history.length = Math.min(8, z.history.length);
    delete z.outage;
    note(C, W, x.title + ' · ' + result + '. Alle Dienste wieder online.' + (saved ? ' ' + saved + ' Spielstunden Ausfall vermieden.' : ''), 'ok');
    return;
  }
  // Ein Lastbudget statt eines Zufallswurfs pro Tick. Wechsel setzen das Budget nicht zurück.
  const training = allocation(C) >= 50, rush = demand(C, W);
  // Stunden statt ganzer Tage streuen. Der Mittelwert bleibt bei 18 Tagen unter normaler Last.
  z.budget ??= ri(7 * 24, 29 * 24);
  const demo = z.budget === 0;
  const rate = modes[z.mode || 'normal'].risk * (training || rush ? 1.35 : 1) * (z.lab?.perk?.kind === 'stability' ? .5 : 1);
  z.budget -= h * rate;
  if (z.budget > 0) return;
  const [last, previous] = z.history || [];
  const day = dayOfMonth(W.t);
  if (!demo && previous && dayOfMonth(last.t) === day && dayOfMonth(previous.t) === day) {
    // Keinen dritten automatischen Ausfall am gleichen Monatstag erzwingen.
    z.budget = ri(24, 72) * rate;
    return;
  }
  delete z.budget;
  const pool = rush ? crowds : training ? heat : causes;
  const repeat = previous && last.title === previous.title;
  begin(C, W, pick(repeat ? pool.filter(([title]) => title !== last.title) : pool), ri(8, 16));
}

export function siteView(C, W) {
  const z = C.rz, x = z.outage;
  const elapsed = W.t - (z.since ?? W.t);
  return {
    mirror: !!z.mirror, build: z.mirrorBuild || null, hours, price: mirrorCost(C),
    busy: !!(z.aiBuild || z.lab?.rackBuild), mode: z.mode || 'normal', switchAt: z.modeUntil || 0,
    modes: Object.entries(modes).map(([id, { label, text }]) => ({ id, label, text })),
    uptime: elapsed > 0 ? Math.max(0, 1 - (z.lostHours || 0) / elapsed) : 1,
    hourly: x ? compute({ ...C, rz: { ...z, outage: null } }).revenue / 24 : 0,
    history: z.history || [], outage: x || null,
    load: demand(C, W) ? 'Kundenansturm' : allocation(C) >= 50 ? 'Intensives Training' : '',
  };
}
export function siteAction(C, W, a) {
  if (!rzReady(C)) throw new GameError('Du brauchst ein fertiges Rechenzentrum.');
  const z = C.rz, x = z.outage;
  if (a.op === 'mode') {
    if (!z.aiLevel || x || z.modeUntil > W.t || typeof a.mode !== 'string' || !Object.hasOwn(modes, a.mode) || a.mode === (z.mode || 'normal')) throw new GameError('Dieser Wechsel ist gerade nicht möglich.');
    z.mode = a.mode;
    z.modeUntil = W.t + 24;
    note(C, W, 'Rechenzentrum umgestellt. ' + modes[a.mode].text);
    return 'Betriebsart gewechselt';
  }
  if (a.op === 'rush') {
    if (!x || x.start !== a.start || x.rush || x.until <= W.t + 2 || a.price !== x.fee) throw new GameError('Der Notdienst wird nicht mehr benötigt.');
    if (C.cash < x.fee) throw new GameError('Dafür fehlen Mittel.');
    book(C, 'schad', -x.fee);
    x.rush = true;
    x.until = W.t + 2;
    note(C, W, 'Der Notdienst übernimmt für ' + eur(x.fee) + '. Noch zwei Spielstunden.');
    return 'Notdienst unterwegs';
  }
  if (a.op !== 'mirror' || z.mirror || z.mirrorBuild || z.aiBuild || z.lab?.rackBuild || x) throw new GameError('Der Ausweichstandort kann gerade nicht gebaut werden.');
  const price = mirrorCost(C);
  if (a.price !== price || C.cash < price) throw new GameError('Prüfe den aktuellen Preis von ' + eur(price) + '.');
  book(C, 'ausb', -price);
  z.mirrorBuild = { start: W.t, until: W.t + hours };
  note(C, W, 'Der Ausweichstandort wird eingerichtet. Kosten ' + eur(price) + '. Der bisherige Betrieb läuft weiter.');
  return 'Aufbau der Reserve gestartet';
}
