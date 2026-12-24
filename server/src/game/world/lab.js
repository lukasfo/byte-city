import { scenarios } from './lab-scenarios.js';
import { pilotSlot, contractView, startContract, stepContract } from './lab-contracts.js';
import { trait, traitNote, customerView, customerChoice, stepCustomers } from './lab-customers.js';
// Nur labView und LAB dürfen zum Browser. Talent, Schwächen und Testgrenzen bleiben hier.
import { GameError, cleanName, clog, chron, rnd, eur } from './core.js';
import { OPEN } from '../data.js';
import { book } from '../finance.js';
import { trainingFactor, trainingPower, activeModel, equipmentPrice, skillFor, learnedFields, experience } from './compute.js';

const fields = {
  vision: ['Bildanalyse', 'Liest Belege und Kamerabilder. Bessere Bildprüfung bringt höhere Honorare bei Pilotprojekten.', 'Ein Scanner liest eine Acht als B. Was stand auf der Kiste?', 'Die Kameras erkennen jetzt auch die Etiketten, die um die Ecke geklebt wurden.'],
  forecast: ['Prognosen', 'Plant Nachfrage und Kapazitäten. Erfolgreiche Pilotprojekte bringen mehr Ruf.', 'Wie viele Brezen braucht eine Bäckerei, wenn der Wochenmarkt ausfällt?', 'Der erste Kunde bestellt nach Prognose. Zum ersten Mal bleibt kein Blech übrig.'],
  logistics: ['Einkauf & Logistik', 'Vergleicht Lieferanten und senkt den Materialpreis bei neuen Projekten.', 'Der günstigste Lieferant liefert in drei Wochen. Die Baustelle startet morgen.', 'Der Einkauf hat drei verschiedene Namen für dasselbe Kabel entdeckt.'],
  research: ['Wissenschaft', 'Entwirft Versuchsreihen und beschleunigt weitere Modellforschung.', 'Zwei Studien kommen mit denselben Daten zu verschiedenen Ergebnissen. Warum?', 'Ein kompletter Versuchstag passt jetzt in eine Kaffeepause.'],
  tutor: ['Lernbegleitung', 'Gibt deinen Mitarbeitern individuelles Feedback. Sie sammeln schneller Erfahrung.', 'Wie erklärt man Subnetze, ohne die Prüfungsantwort zu verraten?', 'Die Azubis stellen dem Modell inzwischen eigene Prüfungsfragen.'],
  translate: ['Übersetzung', 'Erschließt neue Märkte und erhöht den Preis deiner Firmenlizenzen.', 'In einem Bauplan steht „Bank“. Gemeint ist weder Geld noch ein Sitzplatz.', 'Das erste internationale Handbuch hat auf jeder Seite dieselben Maße.'],
  desk: ['Service Desk', 'Sortiert Tickets und formuliert Antworten. Dein Team löst Tickets schneller.', 'Ein Kunde schreibt nur „geht wieder nicht“. Welche Rückfrage hilft wirklich?', 'Das Team findet jetzt sogar alte Lösungen unter Betreff „Re: Re: Hallo“.'],
  code: ['Code & Entwicklung', 'Unterstützt die Arbeit an deinen eigenen Softwareprodukten.', 'Eine zwölf Jahre alte Schnittstelle hat keine Dokumentation. Kann die KI sie trotzdem testen?', 'Die ersten Entwickler haben den Vorschlag übernommen. Einer hat sogar die Tests gelesen.'],
  shield: ['IT-Sicherheit', 'Erkennt verdächtiges Verhalten und stärkt den Schutz deiner Firma.', 'Die Nachtschicht meldet einen Alarm. Ist es ein Vorfall oder nur der neue Backup-Job?', 'Der Nachtdienst bekommt deutlich weniger Anrufe wegen der eigenen Datensicherung.'],
  plan: ['Projektplanung', 'Beschleunigt die Arbeit an Kundenprojekten.', 'Freitag, 16 Uhr. Der Lieferant verschiebt die Lieferung. Welche Baustelle ziehst du vor?', 'Die Projektleitung hat zum ersten Mal einen Puffer im Kalender gefunden.'],
  edge: ['Energiesparende KI', 'Senkt die Strom- und Kühlkosten deiner KI im Rechenzentrum.', 'Ein Werk will die KI auf einem winzigen Industrie-PC betreiben. Was lässt sich weglassen?', 'Die Lüfter fahren herunter. Der Hausmeister fragt, ob noch alles läuft.'],
  voice: ['Sprache & Dialog', 'Gewinnt zusätzliche zahlende Nutzer für deine KI.', 'Ein Anrufer wechselt mitten im Satz von Dialekt auf Englisch. Versteht ihn die KI noch?', 'Die Hotline bekommt eine Dankeskarte. Sie ist an die KI adressiert.'],
};
const sizes = {
  small: ['Kompakt', 3000000, 9600, 'Schnelle Antworten, wenig Reserve für komplizierte Fälle.'],
  mid: ['Universal', 9000000, 30000, 'Ein Allrounder für gemischte Aufgaben.'],
  large: ['Großmodell', 24000000, 90000, 'Hoher Strombedarf. Präzise und verlässliche Großmodelle erzielen höhere Lizenzpreise.'],
};
const channels = {
  api: ['Öffentliche API', 'Viele Anfragen. Tempo und niedrige Kosten zählen.'],
  business: ['Firmenlizenz', 'Weniger Anfragen, höhere Preise. Firmen achten auf Verlässlichkeit und Präzision.'],
  team: ['Eigene Firma', 'Ein Teil der Kapazität bleibt intern. Weniger Umsatz, doppelter Teambonus.'],
};
export const LAB = { fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.slice(0, 3)])), sizes, channels,
  rackHours: [24, 48, 72, 96, 120, 144], shares: [0, 25, 50, 75], racks: [15000000, 25000000, 40000000, 65000000, 100000000, 150000000], archive: 6 };

// text, Preis, zusätzliche Arbeit in %, Präzision, Tempo, Verlässlichkeit, Ergebnis
const events = [
  ['Das Rätsel der roten Mappen', 'Alle abgelehnten Anträge aus den Beispielen liegen zufällig in roten Mappen. Das Modell hat die Farbe gelernt.',
    ['Farben ausblenden', 0, 5, 6, 3, 0, 'Das Modell liest jetzt den Inhalt, verliert aber farbige Markierungen.'],
    ['Beispiele neu mischen', 700000, 10, 9, -2, 10, 'Die Farbe spielt plötzlich keine Rolle mehr.']],
  ['Zu viel des Guten', 'Ein Testkunde fragt nach dem Wetter. Die KI liefert eine zwölfseitige Abhandlung über Wolken.',
    ['Antwortlänge begrenzen', 0, 0, -4, 12, 0, 'Eine Zeile reicht meistens. Bei Fachfragen manchmal nicht.'],
    ['Antworttiefe trainieren', 900000, 14, 11, 0, 3, 'Die Wolken erscheinen nur noch auf ausdrücklichen Wunsch.']],
  ['Eine vergessene Festplatte', 'Im Archiv tauchen alte, geprüfte Trainingsbeispiele auf. Ihre Begriffe sind teilweise veraltet.',
    ['Glossar erstellen', 550000, 8, 8, -1, 8, 'Neue und alte Begriffe passen wieder zusammen.'],
    ['Nur aktuelle Daten nutzen', 0, 0, 0, 7, 0, 'Das Modell bleibt schlank, das Archiv bleibt zu.']],
  ['Das falsche Lob', 'Die Testgruppe findet die charmanteste Antwort am besten. Die richtige landete nur auf Platz drei.',
    ['Blindtest organisieren', 500000, 9, 8, -2, 9, 'Ohne Stilnoten gewinnt die sachliche Antwort.'],
    ['Kurze Faktenlisten üben', 0, 4, 3, 8, -2, 'Keine Floskeln mehr. Einige Antworten wirken ziemlich schroff.']],
  ['Der endlose Mittwoch', 'Die KI plant Besprechungen immer für nächsten Mittwoch. Heute ist Mittwoch.',
    ['Kalenderdaten üben', 0, 10, 8, -2, 5, 'Im Testlauf kommt endlich ein Donnerstag vor.'],
    ['Zeitangaben bestätigen lassen', 200000, 3, -1, 4, 10, 'Die KI liest das Datum vor der Buchung zurück.']],
  ['Doppelte Bilder', 'Eine Bildserie erscheint unter fünf Dateinamen. Das Modell erkennt dieses eine Motiv fast zu gut.',
    ['Ähnliche Bilder gruppieren', 0, 8, 4, 5, 2, 'Der Datensatz ist kleiner und ausgewogener.'],
    ['Neue Motive bestellen', 1000000, 12, 13, -3, 3, 'Jetzt erkennt es die Maschine auch von hinten.']],
  ['Der leise Durchbruch', 'Im Probelauf passt der gesamte Suchindex plötzlich in den schnellen Speicher.',
    ['Index fest einbauen', 350000, 6, 0, 15, -3, 'Der erste Treffer ist blitzschnell. Neue Begriffe warten aufs nächste Update.'],
    ['Index flexibel halten', 0, 9, 6, 2, 7, 'Die Daten lassen sich aktualisieren, ohne alles neu zu bauen.']],
  ['Die Frage hinter der Frage', 'Ein Tester fragt, ob er ein Kabel ziehen kann. Die KI antwortet nur „Ja“. Es ist das Stromkabel.',
    ['Folgen abschätzen lassen', 850000, 8, 5, -3, 14, 'Vor riskanten Schritten kommt jetzt ein Hinweis.'],
    ['Kontext erfragen', 0, 4, 3, 1, 6, 'Das Modell will erst wissen, welches Kabel gemeint ist.']],
  ['Die perfekte Prüfung', 'Das Modell löst selbst die Fangfragen. Dann entdeckt jemand die Musterlösungen im Trainingsordner.',
    ['Daten neu sortieren', 900000, 12, 8, 0, 12, 'Ein unabhängiger Test mit frischen Fällen ist aufgesetzt.'],
    ['Nur Dubletten filtern', 0, 0, -3, 5, -4, 'Die offensichtlichen Treffer sind weg. Bei Varianten bleibt ein Fragezeichen.']],
  ['Der Dialekt aus Halle 3', 'Sprachnachrichten aus einer lauten Werkhalle bringen den Testlauf durcheinander.',
    ['Mit dem Team vor Ort üben', 600000, 8, 10, -2, 5, 'Die KI versteht jetzt sogar „der Dingens am Band“.'],
    ['Erst den Lärm filtern', 0, 5, 2, 8, -2, 'Die Motoren sind leise. Manches kurze Wort leider auch.']],
  ['Heißer als geplant', 'Im Stresstest drosseln mehrere GPUs. Die Nachbarracks bekommen die warme Abluft ab.',
    ['Modell verkleinern', 0, 0, -6, 14, 1, 'Das Modell passt in weniger Speicher. Bei langen Aufgaben fehlen Details.'],
    ['Training aufteilen', 0, 18, 7, -2, 8, 'Die Temperatur bleibt stabil. Das Team bestellt noch eine Runde Kaffee.']],
  ['Zweite Meinung', 'Zwei Fachleute widersprechen sich bei einem ganzen Stapel Beispielfälle.',
    ['Gemeinsam nachprüfen', 1200000, 10, 12, -3, 7, 'Aus den Streitfällen entsteht ein wertvoller Grenzfallkatalog.'],
    ['Eindeutige Fälle bevorzugen', 0, 0, -3, 9, 2, 'Die Routine sitzt. Sonderwünsche bleiben schwierig.']],
  ['Eine seltene Abkürzung', 'Eine Praktikantin findet einen Weg, Zwischenergebnisse wiederzuverwenden.',
    ['Die Idee ausbauen', 450000, 9, 1, 16, -3, 'Bei wiederholten Anfragen ist das Modell kaum wiederzuerkennen.'],
    ['Nur geprüfte Treffer nutzen', 0, 4, 3, 4, 8, 'Ein Sicherheitsnetz fängt veraltete Antworten ab.']],
  ['Der höfliche Irrtum', 'Die KI verteidigt eine falsche Antwort so überzeugend, dass der Tester kurz an sich selbst zweifelt.',
    ['Quellenprüfung ergänzen', 750000, 8, 7, -5, 14, 'Auf dem Bildschirm steht zum ersten Mal: „Dafür fehlen mir Informationen.“'],
    ['Unsichere Fälle weiterreichen', 0, 2, -2, 6, 6, 'Das Team prüft schwierige Fälle selbst. Die Warteschlange bleibt kurz.']],
  ['Kunde mit Stoppuhr', 'Ein Pilotkunde bricht jede Antwort nach zwei Sekunden ab. Ausgerechnet die besten Antworten kommen zu spät.',
    ['Mit kurzen Antworten starten', 0, 4, -4, 12, 0, 'Die erste Zeile ist sofort da. Der Rest folgt auf Nachfrage.'],
    ['Einen zweiten Durchlauf wagen', 950000, 14, 10, 3, 3, 'Ein zweiter Versuch rettet die kniffligen Fälle.']],
  ['Unleserliche Notizen', 'Der Scanner verdreht auf jedem zehnten Blatt zwei Ziffern. In der Testgruppe fällt es erst spät auf.',
    ['Belege gegenlesen lassen', 800000, 7, 9, -1, 9, 'Die korrigierten Belege decken noch einen alten Zahlendreher auf.'],
    ['Nur digitale Quellen nutzen', 0, 0, -2, 8, 1, 'Der Import läuft blitzschnell. Für Papier bleibt der Mensch zuständig.']],
  ['Stille Nacht', 'Der Versorger bietet überschüssige Windenergie an. Das Zeitfenster reicht für genau einen Zusatzlauf.',
    ['Ausnahmen durchspielen', 0, 12, 4, 0, 13, 'Sogar ein ausgefallener Standort taucht jetzt im Testprotokoll auf.'],
    ['Antworten beschleunigen', 0, 12, 0, 13, 3, 'Das Team räumt die Warteschlange noch vor Sonnenaufgang ab.']],
  ['Der leere Bildschirm', 'Ein Tester sendet absichtlich unvollständige Aufträge. Die KI ergänzt fehlende Angaben aus dem Gedächtnis.',
    ['Rückfragen trainieren', 0, 10, 5, -4, 11, 'Jetzt fragt die KI nach, bevor sie eine Annahme trifft.'],
    ['Schnelle Vorlagen entwickeln', 400000, 3, 1, 10, -2, 'Häufige Fälle sind schneller erledigt. Für Exoten fehlt eine Vorlage.']],
];
const pilots = [
  ['Qualitätslabor', 'Eine Kamera soll feinste Kratzer im Lack erkennen. Ein Staubkorn zählt nicht.', 'quality', 'vision', 67],
  ['Hotelgruppe', 'Ein Reisebus nach dem anderen. Die Übersetzung muss sofort da sein.', 'speed', 'translate', 68],
  ['Berufsschule', 'Die KI soll helfen, ohne den Lösungsweg vorwegzunehmen.', 'trust', 'tutor', 69],
  ['Hafenbetrieb', 'Die Container müssen vor dem nächsten Schiff zugeordnet sein.', 'speed', 'logistics', 71],
  ['Wetterdienst', 'Unsichere Prognosen müssen als solche erkennbar bleiben.', 'trust', 'forecast', 70],
  ['Observatorium', 'Finde die einzige Aufnahme mit einer echten Abweichung.', 'quality', 'research', 75],
  ['Klinikum', 'Die Nachtschicht braucht verlässliche Antworten, auch bei lückenhaften Angaben.', 'trust', 'desk', 68],
  ['Logistikzentrum', 'Am Förderband wartet niemand auf eine Antwort. Jede Sekunde zählt.', 'speed', 'edge', 66],
  ['Stadtarchiv', 'Hundert fast identische Akten, nur eine richtige Fundstelle.', 'quality', 'voice', 71],
  ['Softwarehaus', 'Eine alte Schnittstelle darf nach dem Umbau keinen Auftrag verlieren.', 'quality', 'code', 76],
  ['Leitstelle', 'Ein Fehlalarm kann die ganze Schicht beschäftigen. Lieber nachfragen als raten.', 'trust', 'shield', 74],
  ['Messeleitung', 'Am Eröffnungstag müssen Tausende Anfragen gleichzeitig bedient werden.', 'speed', 'plan', 72],
];
const limit = n => Math.min(98, Math.max(12, n));
const need = (condition, msg) => { if (!condition) throw new GameError(msg); };
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
// Alte Spielstände verwenden die numerischen Ereignis-IDs. Neue Fachfälle haben eigene Schlüssel.
const specific = Object.fromEntries(Object.entries(scenarios).flatMap(([field, entries]) =>
  entries.map((event, i) => [field + i, event])));
const eventFor = id => typeof id === 'string' ? specific[id] : events[id];
const related = { 0: ['vision'], 4: ['plan', 'forecast'], 5: ['vision'], 9: ['voice', 'translate'], 15: ['vision'] };
function nextEvent(l, p) {
  const recent = l.recentEvents ||= [];
  const subject = scenarios[p.field].map((_, i) => p.field + i);
  const generic = events.map((_, i) => i).filter(i => !related[i] || related[i].includes(p.field));
  const options = p.phase === 0 ? subject : generic.filter(i => i !== p.previous && !recent.includes(i));
  const fresh = options.filter(i => !recent.includes(i));
  const pool = fresh.length ? fresh : options.filter(i => i !== recent.find(v => options.includes(v)));
  const id = pool[Math.floor(rnd() * pool.length)];
  recent.unshift(id);
  recent.length = Math.min(6, recent.length);
  return id;
}
const newLab = () => ({ models: [], active: 0, serial: 0, wins: 0, journal: [] });
function record(C, W, text) {
  const lab = C.rz.lab;
  lab.journal.unshift({ t: W.t, text });
  lab.journal.length = Math.min(25, lab.journal.length);
  clog(C, W, 'KI-Labor: ' + text);
}
function charge(C, amount) {
  need(C.cash >= amount, 'Dafür fehlen Mittel. Kosten: ' + eur(amount));
  book(C, 'ausb', -amount);
}
function nameOf(a) {
  need(typeof a.name === 'string', 'Gib deinem Modell einen Namen.');
  const name = cleanName(a.name, 32);
  need(name.length >= 2 && a.name.trim().length <= 32, 'Der Modellname braucht 2 bis 32 Zeichen.');
  return name;
}
function hints(m) {
  return [
    m.quality >= 75 ? 'Trifft auch bei kniffligen Fällen den Kern.' : m.quality >= 54 ? 'Bei Routine meist auf der richtigen Spur.' : 'Übersieht manchmal wichtige Details.',
    m.speed >= 75 ? 'Antwortet fast ohne Wartezeit.' : m.speed >= 54 ? 'Bei normaler Last flott genug.' : 'Bei Andrang bilden sich Schlangen.',
    m.trust >= 75 ? 'Bleibt auch bei Widersprüchen besonnen.' : m.trust >= 54 ? 'Fragt bei Unsicherheit meistens nach.' : 'Klingt manchmal sicherer, als es ist.',
  ];
}
function course(m, field, breadth) {
  const skill = skillFor(m, field), rank = skill ? skill.rank || 1 : 0;
  const [, price, work] = sizes[m.size];
  // Vor allem die Tiefe im gewählten Fach bestimmt den Aufwand. Andere Fächer bleiben zugänglich.
  const integration = 1 + .075 * (breadth - 1);
  return { rank,
    price: Math.round(price * integration * (.85 + .25 * rank + .012 * rank ** 2)),
    work: Math.round(Math.max(24000, work) * integration * (1 + .38 * rank + .03 * rank ** 2)) };
}
function curriculum(m) {
  const breadth = learnedFields(m).length;
  return Object.fromEntries(Object.keys(fields).map(field => [field, course(m, field, breadth)]));
}
function summary(m) {
  return { id: m.id, name: m.name, field: m.field, size: m.size, generation: m.generation, parent: m.parent, hints: hints(m), spent: m.spent, note: traitNote(m), praise: m.praise || 0, complaints: m.complaints || 0 };
}
const checkpoint = p => p.phase === 0 ? .3 : p.phase === 1 ? .75 : 1;
export function labView(C, W) {
  const l = C.rz.lab || newLab(), p = l.project, slot = pilotSlot(W);
  const [client, brief, , field] = pilots[slot % pilots.length];
  const ev = p?.event != null ? eventFor(p.event) : null;
  const rewards = pilotRewards(C, activeModel(C));
  return {
    customers: customerView(l, W),
    active: l.active, channel: l.channel || 'api', switchAt: l.switchAt || 0, racks: l.racks || 0,
    rackBuild: l.rackBuild || null, rackPrice: equipmentPrice(C, LAB.racks[l.racks || 0] || 0),
    serial: l.serial, wins: l.wins, journal: l.journal, models: l.models.map(m => ({ ...summary(m), courses: curriculum(m) })),
    contract: contractView(C, W, rewards.fee, rewards.rep),
    pilot: { slot, client, brief, field, ...rewards, until: (slot + 1) * 72, result: l.lastSlot === slot ? l.result : null },
    project: p ? { id: p.id, parentId: p.parentId || 0, target: p.target || 0, rank: p.rank || 1, name: p.name, field: p.field, size: p.size, phase: p.phase, share: p.share, spent: p.spent,
      progress: p.done / p.work, checkpoint: checkpoint(p), rate: ev || p.phase === 3 ? 0 : trainingPower(C, p.share),
      remaining: Math.max(0, p.work * checkpoint(p) - p.done),
      event: ev ? { title: ev[0], text: ev[1], choices: ev.slice(2).map(([label, price, extra]) => ({ label, price, extra })) } : null,
      ready: p.phase === 3 ? summary(p) : null } : null,
  };
}

function pilotRewards(C, m) {
  const vision = skillFor(m, 'vision'), forecast = skillFor(m, 'forecast');
  return {
    fee: Math.round((1000000 + 100000 * C.rz.aiLevel) * (vision ? 1.5 + .12 * experience(vision) : 1)),
    rep: forecast ? Math.round(140 + 16 * experience(forecast)) : 80,
  };
}

export function labAction(C, W, a) {
  need(C.lvl >= OPEN.ai && C.rz && !C.rz.until && C.rz.aiLevel > 0, `Du brauchst Firmenstufe ${OPEN.ai} und einen aktiven KI-Cluster.`);
  const l = C.rz.lab ||= newLab(), p = l.project;
  if (C.rz.outage && ['pilot', 'contract', 'start', 'study', 'incident'].includes(a.op)) throw new GameError('Dein Rechenzentrum ist gerade offline.');
  switch (a.op) {
    case 'incident': {
      need(activeModel(C), 'Aktiviere ein eigenes Modell für die Anfrage.');
      need(l.incident && l.incident.id === a.id && [0, 1].includes(a.choice), 'Diese Anfrage ist schon erledigt.');
      if (a.choice === 0) charge(C, l.incident.price);
      const text = customerChoice(C, W, a.choice === 0);
      record(C, W, text);
      return text;
    }
    case 'rack': {
      const n = l.racks || 0;
      need(n === a.index && LAB.racks[n], 'Prüfe den aktuellen GPU-Ausbau.');
      need(!l.rackBuild && !C.rz.mirrorBuild && !C.rz.outage, 'Der Rack-Ausbau ist gerade nicht möglich.');
      const price = equipmentPrice(C, LAB.racks[n]);
      need(!C.rz.mirror || a.price === price, 'Prüfe den aktuellen Rackpreis.');
      charge(C, price);
      l.rackBuild = { start: W.t, until: W.t + LAB.rackHours[n] };
      record(C, W, 'Trainingsrack ' + (n + 1) + ' bestellt. Aufbau in ' + LAB.rackHours[n] + ' Spielstunden für ' + eur(price) + '.');
      return 'Rack wird aufgebaut';
    }
    case 'study': {
      const m = l.models.find(v => v.id === a.target);
      need(!p && m && a.serial === l.serial && has(fields, a.field), 'Prüfe Modell und Fachgebiet.');
      const { rank, price, work } = curriculum(m)[a.field];
      need(rank === a.rank, 'Prüfe die erreichte Lernstufe.');
      need(LAB.shares.includes(a.share) && trainingPower(C, a.share) > 0, 'Reserviere Rechenleistung für die Weiterbildung.');
      charge(C, price);
      const old = skillFor(m, a.field);
      const roll = key => limit(old ? old[key] + 3 + Math.floor(rnd() * 6) : Math.round(m[key] * .4) + 24 + Math.floor(rnd() * 19));
      l.project = { id: ++l.serial, target: m.id, rank: rank + 1, field: a.field, size: m.size, name: m.name,
        generation: m.generation, quirk: m.quirk, quality: roll('quality'), speed: roll('speed'), trust: roll('trust'),
        share: a.share, phase: 0, spent: price, work, done: 0, event: null };
      record(C, W, m.name + ' lernt ' + fields[a.field][0] + '. ' + fields[a.field][2]);
      return 'Weiterbildung gestartet';
    }
    case 'start': {
      need(!p && a.serial === l.serial, 'Prüfe den Stand deines Labors.');
      need(has(fields, a.field) && has(sizes, a.size) && LAB.shares.includes(a.share), 'Prüfe die Forschungseinstellungen.');
      need(trainingPower(C, a.share) > 0, 'Reserviere Rechenleistung oder kaufe ein GPU-Rack.');
      const name = nameOf(a), parent = l.models.find(m => m.id === a.parent);
      need(a.parent === 0 || parent, 'Wähle ein passendes Vorgängermodell.');
      need(!l.models.some(m => m.name.toLowerCase() === name.toLowerCase()), 'Dieser Modellname ist bereits vergeben.');
      const [, price, work] = sizes[a.size];
      charge(C, price);
      const gen = parent ? parent.generation + 1 : 1;
      const base = { small: [44, 75, 48], mid: [60, 59, 57], large: [75, 42, 63] }[a.size];
      const prior = skillFor(parent, a.field);
      const roll = (key, i) => {
        const bonus = parent ? Math.min(12, Math.round((prior || parent)[key] / 8)) : 0;
        const fresh = base[i] + Math.floor(rnd() * 25) - 12 + bonus;
        return limit(prior ? Math.round((prior[key] + fresh) / 2) : fresh);
      };
      l.project = { id: ++l.serial, quirk: trait(), name, generation: gen, parent: parent?.name || '', size: a.size, field: a.field,
        quality: roll('quality', 0), speed: roll('speed', 1), trust: roll('trust', 2),
        share: a.share, phase: 0, spent: price, work, done: 0, event: null };
      if (parent) {
        // Beim Schwerpunktwechsel wandert das bisherige Hauptfach in die Zusatzfächer.
        const skills = structuredClone(parent.skills || {});
        const { field, rank = 1, quality, speed, trust } = parent;
        skills[field] = { rank, quality, speed, trust };
        l.project.rank = skills[a.field]?.rank || 1;
        delete skills[a.field];
        if (Object.keys(skills).length) l.project.skills = skills;
        l.project.parentId = parent.id;
      }
      record(C, W, name + ' startet. ' + fields[a.field][2]);
      return 'Forschung gestartet';
    }
    case 'switch': {
      need(W.t >= (l.switchAt || 0), 'Die Umstellung läuft noch.');
      need(has(channels, a.channel), 'Unbekannter Vertrieb.');
      const model = l.models.find(m => m.id === a.id);
      need(model || (a.id === 0 && a.channel === 'api'), 'Modell nicht gefunden.');
      need(l.active !== a.id || (l.channel || 'api') !== a.channel, 'Bereits aktiv.');
      if (l.active !== a.id && l.incident) {
        record(C, W, 'Die offene Kundenanfrage endet mit dem Modellwechsel.');
        delete l.incident;
        l.nextIncident = W.t + 24;
      }
      l.active = a.id; l.channel = a.channel; l.switchAt = W.t + 12;
      record(C, W, model ? model.name + ' ist im Einsatz. ' + fields[model.field][3] : 'Das Basismodell übernimmt wieder.');
      return 'Betrieb umgestellt';
    }
    case 'contract':
    case 'pilot': {
      const slot = pilotSlot(W), m = activeModel(C);
      need(m && m.id === a.id && slot === a.slot && l.lastSlot !== slot, 'Für diesen Pilotversuch ist keine Bewerbung möglich.');
      if (a.op === 'contract') {
        const { fee, rep } = pilotRewards(C, m);
        const result = startContract(C, W, m, fee, rep);
        record(C, W, result);
        return result;
      }
      const [client, , key, field, threshold] = pilots[slot % pilots.length];
      const skill = skillFor(m, field);
      // Allgemeinwissen hilft. Ein einziges starkes Hauptfach soll aber nicht jeden Test gewinnen.
      const win = (skill ? skill[key] + 10 : m[key] - 12) >= threshold;
      l.lastSlot = slot;
      if (win) {
        const { fee, rep } = pilotRewards(C, m);
        book(C, 'ki', fee); C.earned += fee; C.rep += rep; l.wins++;
        l.result = client + ' übernimmt den Pilotversuch mit ' + m.name + '. ' + eur(fee) + ' und ' + rep + ' Ruf.';
      } else {
        l.result = client + ' entscheidet sich für einen Mitbewerber. ' + {
          quality: 'Bei ähnlichen Fällen fehlte die nötige Präzision.', speed: 'Die Warteschlange wurde zu lang.', trust: 'Die Prüfer vermissten verlässliche Rückfragen.',
        }[key];
      }
      record(C, W, l.result);
      return l.result;
    }
  }
  need(p && p.id === a.id && p.phase === a.phase, 'Dieses Projekt hat sich bereits geändert.');
  if (a.op === 'share') {
    need(p.phase < 3 && LAB.shares.includes(a.share), 'Ungültige Zuteilung.');
    p.share = a.share;
    return trainingPower(C, p.share) ? 'Rechenleistung neu verteilt' : 'Forschung pausiert';
  }
  if (a.op === 'choice') {
    need(p.event != null && [0, 1].includes(a.choice), 'Keine offene Entscheidung.');
    const [, price, extra, q, s, t, text] = eventFor(p.event)[a.choice + 2];
    if (price) charge(C, price);
    p.spent += price;
    const add = p.work * extra / 100;
    p.work += add;
    p.quality = limit(p.quality + q); p.speed = limit(p.speed + s); p.trust = limit(p.trust + t);
    p.previous = p.event; p.event = null; p.phase++;
    record(C, W, p.name + ': ' + text);
    return 'Forschung geht weiter';
  }
  if (a.op === 'save') {
    need(p.phase === 3, 'Die Prüfung läuft noch.');
    if (p.target) {
      const m = l.models.find(v => v.id === p.target);
      need(m, 'Das ursprüngliche Modell fehlt.');
      const { field, rank, quality, speed, trust } = p;
      const learned = { rank, quality, speed, trust };
      if (m.field === field) Object.assign(m, learned);
      else (m.skills ||= {})[field] = learned;
      m.spent += p.spent;
      delete l.project;
      const title = m.name + ' · ' + fields[field][0] + ' · Stufe ' + rank;
      record(C, W, title + '. ' + fields[field][3]);
      if (rank === 1 && learnedFields(m).length === Object.keys(fields).length) chron(C, W, '🗄️', m.name + ' verbindet alle Fachgebiete');
      if (rank % 10 === 0) chron(C, W, '🗄️', title);
      return title;
    }
    if (l.models.length >= LAB.archive) {
      const old = l.models.find(m => m.id === a.replace);
      need(old && old.id !== l.active && old.id !== l.contract?.model && old.id !== p.parentId, 'Die Basis und Modelle im Einsatz bleiben geschützt.');
      l.models = l.models.filter(m => m !== old);
    }
    const { id, name, generation, parent, size, field, quality, speed, trust, spent, quirk } = p;
    const model = { id, name, generation, parent, size, field, quality, speed, trust, spent, quirk };
    if (p.skills) model.skills = p.skills;
    if (p.rank) model.rank = p.rank;
    l.models.unshift(model);
    delete l.project;
    chron(C, W, '🗄️', name + ' entwickelt: ' + fields[field][0]);
    record(C, W, name + ' ist in der Modellbibliothek. Aktiviere es, wenn du den Betrieb umstellen möchtest.');
    return 'Modell gespeichert';
  }
  if (a.op === 'cancel') {
    delete l.project;
    record(C, W, p.name + ' eingestellt. Bereits bezahlte Forschungskosten bleiben verbucht.');
    return 'Projekt beendet';
  }
  throw new GameError('Unbekannte Laboraktion.');
}

export function stepLab(C, W, h, gpuUpgrade = null) {
  const l = C.rz.lab;
  stepContract(C, W, h, record);
  if (l.boostUntil && W.t >= l.boostUntil) delete l.boostUntil;
  const expires = l.perk?.until <= W.t;
  const boostedHours = expires && l.perk.kind === 'training' ? Math.min(h, Math.max(0, l.perk.until - (W.t - h))) : 0;
  if (expires) delete l.perk;
  const build = l.rackBuild;
  let before = 0, previousPower = 0;
  if (build && W.t + 1e-8 >= build.until) {
    before = Math.min(h, Math.max(0, build.until - (W.t - h)));
    if (l.project) previousPower = trainingPower(C, l.project.share);
    // Grundpreis speichern, die Reserve wird beim Firmenwert getrennt bewertet.
    l.rackCapital = (l.rackCapital || 0) + LAB.racks[l.racks || 0];
    l.racks = (l.racks || 0) + 1;
    delete l.rackBuild;
    record(C, W, 'Trainingsrack ' + l.racks + ' fertig. 250 zusätzliche Einheiten pro Stunde stehen im Betrieb bereit.');
  }
  if (C.rz.outage) return;
  stepCustomers(C, W, h, record);
  const p = l.project;
  if (!p || p.event != null || p.phase === 3) return;
  const target = p.work * checkpoint(p);
  // Alte Rack- und GPU-Leistung jeweils bis zum tatsächlichen Fertigstellungszeitpunkt.
  const currentPower = trainingPower(C, p.share);
  const production = hours => Math.min(before, hours) * previousPower + Math.max(0, hours - before) * currentPower
    - (gpuUpgrade ? Math.min(gpuUpgrade.before, hours) * gpuUpgrade.units * p.share / 100 * trainingFactor(C) : 0);
  const work = production(h) + .3 * production(boostedHours);
  p.done = Math.min(target, p.done + Math.max(0, work));
  if (p.done < target) return;
  if (p.phase < 2) {
    p.event = nextEvent(l, p);
    record(C, W, p.name + ' · ' + fields[p.field][0] + ' · ' + eventFor(p.event)[0] + '. Im KI-Labor wartet eine Entscheidung.');
  } else {
    if (p.target) {
      // Vor dem Bericht mit dem bisherigen Stand vergleichen. Kein Verlust bei der Übernahme.
      const old = skillFor(l.models.find(m => m.id === p.target), p.field);
      if (old) for (const key of ['quality', 'speed', 'trust']) p[key] = Math.max(old[key], p[key]);
    }
    p.phase = 3;
    record(C, W, p.name + ' hat den Praxistest abgeschlossen. ' + hints(p)[0]);
  }
}
