// Pro Runde kann die Firma den schnellen Pilottest oder einen längeren Praxiseinsatz wählen.
import { activeModel, allocation, skillFor } from './compute.js';
import { book } from '../finance.js';
import { GameError, eur } from './core.js';

const assignments = [
  ['Werkzeugbau', 'vision', 'code', 'Lies die Skalen auf alten Prüfständen und übertrage die Messungen in die neue Werkstattsoftware.', 'Der erste Prüfstand druckt sein Protokoll selbst. Die Schicht übernimmt die restlichen Stationen.', 'Die Nachtschicht führt die Liste noch einmal von Hand.'],
  ['Nachtzug', 'voice', 'translate', 'Fahrgäste sollen ihre Anschlüsse auch bei kurzfristigen Gleiswechseln in ihrer Sprache hören.', 'Beim letzten Wechsel steigen alle Reisenden am richtigen Bahnsteig um.', 'Der Zugchef muss die letzten Ansagen selbst übersetzen.'],
  ['Stadtgärtnerei', 'forecast', 'plan', 'Plane die Bewässerung von 400 Beeten um die angekündigten Schauer herum.', 'Die Gießwagen stehen rechtzeitig vor dem Stadtfest wieder im Depot.', 'Für den letzten Bezirk muss ein zweites Team ausrücken.'],
  ['Kulturarchiv', 'shield', 'vision', 'Erkenne gesperrte Personenaufnahmen, bevor die Stadt alte Fotos veröffentlicht.', 'Die erste Ausstellung öffnet mit einem vollständigen Freigabeverzeichnis.', 'Die Vernissage findet mit weniger Bildern statt.'],
  ['Berufsschule', 'tutor', 'code', 'Gib jedem Azubi einen Hinweis zum eigenen Programm, ohne die Lösung zu verraten.', 'Beim Abschlusstest erklärt die Klasse ihre Fehler gegenseitig.', 'Der letzte Kurs wartet vergeblich auf die Auswertung.'],
  ['Rettungsleitstelle', 'desk', 'voice', 'Fasse die internen Technikmeldungen aus sechs Funkräumen zusammen und erkenne Doppelmeldungen.', 'Die Techniker finden eine gemeinsame Ursache für vier offene Meldungen.', 'Die Übergabe geht wieder als handgeschriebener Zettel raus.'],
  ['Solarpark', 'edge', 'forecast', 'Schätze die nächste Lastspitze direkt an den Wechselrichtern mit möglichst wenig Strom.', 'Die Speicher springen kurz vor der Wolkenfront an.', 'Das Messfenster ist vorbei. Der Betreiber nutzt seinen alten Fahrplan.'],
  ['Flusslabor', 'research', 'logistics', 'Ordne Messkoffer den richtigen Proben zu und plane rechtzeitig den Rücktransport.', 'Jede Probe erreicht das Labor im richtigen Kühlbehälter.', 'Die Crew fährt für eine zweite Messreihe noch einmal raus.'],
  ['Stadtfest', 'plan', 'logistics', 'Koordiniere Bühnen, Kabel und Leihgeräte auf drei Plätzen mit nur einem Lieferwagen.', 'Die Zugabe läuft, während am ersten Platz schon abgebaut wird.', 'Der Veranstalter muss einen zweiten Transporter buchen.'],
  ['Lesecafé', 'translate', 'tutor', 'Bereite denselben Zeitungsartikel für mehrere Sprachkurse in unterschiedlichen Schwierigkeitsgraden vor.', 'Alle Gruppen diskutieren zum ersten Mal über denselben Artikel.', 'Der Abendkurs bleibt bei seinem alten Lehrbuch.'],
  ['Bürgerportal', 'shield', 'desk', 'Sortiere Anfragen nach Zuständigkeit und entferne persönliche Angaben aus den öffentlichen Antworten.', 'Das Rathaus kann seine erste anonymisierte Fragensammlung veröffentlichen.', 'Das Team muss die restlichen Beiträge einzeln prüfen.'],
  ['Sternwarte', 'research', 'edge', 'Vergleiche Beobachtungen mehrerer Nächte auf der kleinen Rechnerstation in der Kuppel.', 'Eine schwache Spur taucht in drei Bildern auf. Die nächste Beobachtung ist schon geplant.', 'Die nächste Messkampagne beginnt vor Abschluss der Auswertung.'],
];
const target = 48;
export const pilotSlot = W => Math.floor(W.t / 72);

export function contractView(C, W, fee, rep) {
  const l = C.rz.lab, run = l?.contract;
  const slot = run?.slot ?? pilotSlot(W);
  const [client, first, second, brief] = assignments[slot % assignments.length];
  const fields = [first, second], m = activeModel(C);
  if (!run) return { client, brief, fields, missing: fields.filter(f => !skillFor(m, f)),
    fee: Math.round(fee * 1.5), rep: rep * 2, target, hours: 72 };
  const rate = C.rz.outage || m?.id !== run.model ? 0 : 1 - allocation(C) / 100;
  const remaining = Math.max(0, run.until - W.t);
  return { client, brief, fields, fee: run.fee, rep: run.rep, target, slot, model: run.model, name: run.name,
    done: run.done, until: run.until, rate, atRisk: run.done + remaining * rate < target - 1e-8 };
}

export function startContract(C, W, m, fee, rep) {
  const l = C.rz.lab;
  if (l.contract) throw new GameError('Es läuft bereits ein Praxiseinsatz.');
  const offer = contractView(C, W, fee, rep);
  if (offer.missing.length) throw new GameError('Das aktive Modell braucht beide Fachgebiete.');
  const slot = pilotSlot(W);
  l.contract = { slot, model: m.id, name: m.name, done: 0, until: W.t + offer.hours, fee: offer.fee, rep: offer.rep };
  l.lastSlot = slot;
  l.result = offer.client + ' startet den Praxiseinsatz mit ' + m.name + '.';
  return l.result;
}

export function stepContract(C, W, h, record) {
  const l = C.rz.lab, run = l.contract;
  if (!run) return;
  const hours = Math.max(0, Math.min(h, run.until - (W.t - h)));
  if (!C.rz.outage && l.active === run.model) run.done += hours * (1 - allocation(C) / 100);
  const success = run.done >= target - 1e-8;
  if (!success && W.t < run.until - 1e-8) return;
  const [client, , , , won, lost] = assignments[run.slot % assignments.length];
  let result = client + ' · ' + run.name + ' · ';
  if (success) {
    book(C, 'ki', run.fee);
    C.earned += run.fee;
    C.rep += run.rep;
    l.wins++;
    result += won + ' +' + eur(run.fee) + ' und +' + run.rep + ' Ruf.';
  } else result += lost + ' Frist verpasst. Kein Honorar.';
  delete l.contract;
  if (l.lastSlot === run.slot) l.result = result;
  record(C, W, result);
}
