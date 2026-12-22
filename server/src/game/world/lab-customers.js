// Kleine Geschichten aus dem Betrieb. Nur der konkrete Auftrag und die Reaktion
// des Kunden gehen an den Browser. Testdimension und Würfelwurf bleiben hier.
import { rnd } from './core.js';
import { activeModel, learnedFields, skillFor } from './compute.js';

const cases = {
  desk: [
    ['Hotel an der Brücke', 'Die Zimmerkarten streiken kurz vor der Anreise eines Reisebusses.', 'Die Rezeption hat vor der ersten Ankunft einen funktionierenden Ersatzplan.', 'Die KI erklärt, wie man ein Zimmer bucht. Der Bus steht schon da.'],
    ['Druckerei', 'Fünfzig Meldungen zu einem einzigen Drucker zusammenführen.', 'Ein Ticket statt fünfzig. Der Techniker hat sich persönlich bedankt.', 'Jetzt gibt es 51 Tickets. Das letzte heißt „Zusammenfassung“.'],
    ['Bürgerbüro', 'Ein neuer Kollege sucht den Zugang zur Terminverwaltung.', 'Die KI verweist auf die zuständige Person und fragt keine Zugangsdaten ab.', 'In der Anleitung steht noch die Durchwahl des alten Standorts.'],
  ],
  code: [
    ['Fahrkarten-App', 'Einen Fehler beim Wechsel auf Sommerzeit finden.', 'Der neue Test findet eine Verbindung, die bisher eine Stunde zu früh abfuhr.', 'Der Test besteht nur in einer Zeitzone. Ausgerechnet hier nicht.'],
    ['Spieleclub', 'Die Spielstände vor Turnierbeginn in ein neues Format übertragen.', 'Sogar der Rekord aus dem Gründungsjahr ist noch da.', 'Drei Spieler heißen plötzlich „Spieler 1“. Der Club bleibt beim alten Format.'],
    ['Versandhandel', 'Eine doppelt ausgeführte Bestellung im Testsystem reproduzieren.', 'Der Fehler tritt jetzt im Test auf, bevor ein Paket rausgeht.', 'Die KI empfiehlt, einfach nicht zweimal zu klicken.'],
  ],
  shield: [
    ['Museum', 'Ungewöhnliche Zugriffe auf das Bildarchiv erklären.', 'Es war der neue Scanner. Der Alarm ist dokumentiert.', 'Die ganze Grafikabteilung landet im Prüfbericht.'],
    ['Stadtwerke', 'Meldungen der Nachtschicht nach Dringlichkeit sortieren.', 'Die wichtige Meldung steht vor dem morgendlichen Protokollstapel.', 'Drei Routinewartungen stehen vor der eigentlichen Störung.'],
    ['Kanzlei', 'Einen Bericht vor der Weitergabe auf vertrauliche Angaben prüfen.', 'Die vergessene Adresse in der Fußzeile ist markiert.', 'Die KI übersieht den Anhang. Der Prüfer hält den Bericht zurück.'],
  ],
  plan: [
    ['Festivalbüro', 'Den Aufbau nach einem Gewitter neu takten.', 'Die Bühne steht im Trockenen, die Crew bekommt ihre Pause.', 'Ein Kran soll gleichzeitig an zwei Bühnen stehen.'],
    ['Verlag', 'Eine kranke Kollegin kurz vor Druckschluss ersetzen.', 'Die Ausgabe geht noch vor Mitternacht raus.', 'Der Vorschlag kommt nach Druckschluss.'],
    ['Schulzentrum', 'Eine Netzwerkumstellung in die Ferien legen.', 'Die KI bemerkt den Prüfungstermin in der leeren Schule.', 'Am ersten Schultag wäre noch das Lehrerzimmer offline.'],
  ],
  edge: [
    ['Bergstation', 'Wetterdaten auf einem kleinen Bordcomputer auswerten.', 'Die Auswertung passt sogar auf die alte Hardware.', 'Dem Gerät geht beim letzten Messwert der Speicher aus.'],
    ['Fahrradverleih', 'Den Akkustand der Leihräder vor dem Berufsverkehr prüfen.', 'Die leeren Räder stehen rechtzeitig am Ladepunkt.', 'Die Meldung kommt erst, als die ersten Pendler schon da sind.'],
    ['Hofladen', 'Kassenbelege bei unterbrochener Leitung puffern.', 'Nach der Rückkehr der Verbindung stimmen alle Summen.', 'Zwei Bons müssen am Abend manuell abgeglichen werden.'],
  ],
  voice: [
    ['Taxi-Zentrale', 'Zwischen Marktstraße und Marktplatz unterscheiden.', 'Die Fahrerin wartet am richtigen Brunnen.', 'Der Fahrgast winkt vom anderen Ende der Straße.'],
    ['Konzerthaus', 'Viele Anfragen nach dem Vorverkaufsstart beantworten.', 'Die Warteschlange endet vor dem letzten Refrain.', 'Die erste Antwort kommt, als die Plätze ausverkauft sind.'],
    ['Fundbüro', 'Eine äußerst vage Beschreibung eines Rucksacks zuordnen.', 'Die KI fragt nach dem Aufnäher. Treffer!', 'Die KI ist sich bei allen sieben schwarzen Rucksäcken sicher.'],
  ],
  tutor: [
    ['Berufsschule', 'Eine Aufgabe zu Subnetzen in kleine Lernschritte aufteilen.', 'Ein Azubi findet den Rechenfehler selbst.', 'Die Musterlösung hat eine Netzadresse als Client eingeplant.'],
    ['Musikschule', 'Während einer Probe Rückmeldung zum Takt geben.', 'Die Band trifft den Einsatz im zweiten Versuch.', 'Die Rückmeldung hängt einen Takt hinterher.'],
    ['Stadtbibliothek', 'Tipps geben, ohne die Lösung zu verraten.', 'Drei Kinder bleiben freiwillig länger am Rätseltisch.', 'Der erste Tipp enthält schon das Lösungswort.'],
  ],
  logistics: [
    ['Werkstatt', 'Ersatzteile für zwei fast baugleiche Geräte zuordnen.', 'Die richtigen Schrauben kommen im ersten Paket.', 'Das Scharnier passt nur auf die Vorgängerversion.'],
    ['Großmarkt', 'Bei einer Sperrung sämtliche Laderampen neu verteilen.', 'Alle Kühlwagen sind vor dem Mittag abgefertigt.', 'Der erste Lkw ist längst abgeladen, als die Zuteilung kommt.'],
    ['Bühnenbau', 'Die Packliste für eine Tournee prüfen.', 'Die KI vermisst genau ein seltenes Adapterkabel.', 'Im Plan fehlt die Rückfahrt der Leerkisten.'],
  ],
  research: [
    ['Hochschule', 'Widersprüchliche Ergebnisse aus zwei Messreihen erklären.', 'Ein abweichend kalibrierter Sensor ist gefunden.', 'Die KI mittelt beide Werte und nennt das Problem gelöst.'],
    ['Sternwarte', 'Bilder noch vor Ende der klaren Nacht vorsortieren.', 'Ein auffälliger Lichtpunkt bekommt eine zweite Aufnahme.', 'Bei der Antwort ist es längst hell.'],
    ['Materiallabor', 'Eine Behauptung im Prüfprotokoll mit Quellen belegen.', 'Jede Fußnote führt zur richtigen Messung.', 'Eine zitierte Versuchsreihe existiert nur im Entwurf.'],
  ],
  vision: [
    ['Paketzentrum', 'Ein zerknittertes Etikett auf einem Paket lesen.', 'Die Sendung landet zum ersten Mal im richtigen Bezirk.', 'Ein Schatten wird als zusätzliche Ziffer gelesen.'],
    ['Sortierwerk', 'Glasfarben am laufenden Band erkennen.', 'Selbst die blauen Flaschen landen im richtigen Container.', 'Die Flaschen sind schneller als die Kameraauswertung.'],
    ['Fotostudio', 'Nur freigegebene Bilder in die Kundengalerie übernehmen.', 'Auch die gesperrten Spiegelungen bleiben draußen.', 'Ein unscharfes Vorschaubild braucht eine zweite Kontrolle.'],
  ],
  forecast: [
    ['Bäckerei', 'Den Brezenbedarf für den Markttag planen.', 'Um 17 Uhr geht die letzte Breze über die Theke.', 'Der Feiertag im Nachbarort fehlt in der Rechnung.'],
    ['Freibad', 'Bei einem Wetterumschwung die Schichtplanung aktualisieren.', 'Die zweite Kasse öffnet genau zum Ansturm.', 'Die Schlange reicht schon bis zum Parkplatz.'],
    ['Blumenladen', 'Eine einmalige Großbestellung aus der Prognose herausrechnen.', 'Der Einkauf bleibt nach der Hochzeit im normalen Rahmen.', 'Der Laden erwartet ab jetzt jeden Dienstag eine Hochzeit.'],
  ],
  translate: [
    ['Messebau', 'Eine technische Aufbauanleitung übersetzen.', 'Maße und Fachbegriffe bleiben verständlich.', 'Aus einer Mutter wird ein Familienmitglied.'],
    ['Stadtrat', 'Eine zweisprachige Sitzung live untertiteln.', 'Die Untertitel halten auch bei Zwischenrufen Schritt.', 'Die Übersetzung der Begrüßung erscheint beim ersten Antrag.'],
    ['Reisebüro', 'Eine missverständliche Stornofrist in drei Sprachen erläutern.', 'Die KI fragt vor der Zusage nach der Ortszeit.', 'Nur die deutsche Fassung nennt den richtigen Wochentag.'],
  ],
};

// Für diese Aufträge braucht das Modell beide Fachgebiete.
const combined = [
  ['code', 'vision', 'Werkzeugbau', 'Aus einem Foto vom Prüfstand soll ein Test für die neue Steuerung entstehen.', 'Das erste Testprogramm findet eine vertauschte Leitung am Prüfstand.', 'Der Test besteht immer. Die KI hat die grüne Kontrollleuchte als Startknopf erkannt.'],
  ['forecast', 'logistics', 'Stadtbäckerei', 'Wie viel Mehl brauchen die Filialen am verregneten Festwochenende?', 'Der Lieferwagen hält zuerst bei der Filiale neben der überdachten Bühne.', 'Die KI rechnet mit Sonne. Zwei Filialen tauschen am Abend Mehl gegen Regenponchos.'],
  ['voice', 'translate', 'Fundbüro', 'Ein Anrufer beschreibt seinen Koffer in drei Sprachen.', 'Die KI versteht den Dialekt und übersetzt die Gravur. Der Koffer ist schon unterwegs.', 'Die Beschreibung stimmt fast. Aus dem Koffer mit Rollen wird eine Tasche voller Brötchen.'],
  ['shield', 'desk', 'Musikschule', 'Zwischen den Supporttickets steckt eine gefälschte Bitte um Kontofreigabe.', 'Die KI markiert die falsche Anfrage und lässt den echten Unterricht weiterlaufen.', 'Die KI sperrt das Konto des Schlagzeuglehrers. Der hatte nur sein Kennwort vergessen.'],
  ['research', 'tutor', 'Schülerlabor', 'Eine Klasse will wissen, weshalb sich zwei Messreihen widersprechen.', 'Ein Versuch mit vertauschten Sensoren erklärt den Fehler. Die Klasse kommt selbst darauf.', 'Nach drei Erklärungen weiß die Klasse alles über Sensoren und nichts über den Fehler.'],
  ['edge', 'plan', 'Filmstudio', 'Das neue Intro soll vor der Premiere fertig sein, ohne die Stromgrenze zu reißen.', 'Alle Szenen sind rechtzeitig fertig. Das Licht im Kinosaal bleibt an.', 'Das Team muss die Schlussszene während des Einlasses nachrechnen.'],
  ['vision', 'translate', 'Museum', 'Ein handgeschriebener Frachtbrief aus dem Ausland kommt ins Archiv.', 'Die übersetzte Randnotiz verrät den früheren Besitzer des Gemäldes.', 'Der Stempel erscheint als Unterschrift in der Übersetzung.'],
  ['code', 'shield', 'Verkehrsverbund', 'Die Fahrkarten-App soll vor dem Ferienstart auf Fehler bei der Anmeldung geprüft werden.', 'Das Team bekommt einen reproduzierbaren Testfall und korrigiert die App vor dem Ansturm.', 'Die Prüfung übersieht die Jahreskarten. Der Support verbringt die Mittagspause am Telefon.'],
];
// Entscheidung, teure Antwort, günstige Antwort, Nachwirkung der beiden Optionen
const incidents = [
  ['Plötzlich viral', 'Ein Clip deiner KI geht durch die Stadt. Ein Veranstalter will die ganze Nacht Kapazität.', 'Zusatzserver mieten', 'Stammkunden vorlassen', 'Der Stream hält. Neue Kunden fragen nach Lizenzen.', 'Die Stammkunden loben die kurzen Wartezeiten.'],
  ['Kopie oder Zufall?', 'Ein Autor erkennt seinen Werbetext in einer Antwort wieder.', 'Material neu lizenzieren', 'Betroffene Vorlagen entfernen', 'Die neue Textsammlung zieht Verlage an.', 'Der Autor begrüßt die schnelle Reaktion.'],
  ['Der falsche Ton', 'Die KI beendet jede Beschwerde mit „Viel Spaß noch!“.', 'Sprachredaktion beauftragen', 'Sachlichen Modus einschalten', 'Die neue Tonalität überzeugt sogar das Beschwerdeteam.', 'Kein Witz mehr am falschen Platz.'],
  ['Langer Montag', 'Ein Großkunde will seine gesamte Wochenarbeit vor neun Uhr erledigen.', 'Spitzenlast zukaufen', 'Zeitfenster aushandeln', 'Der Großkunde empfiehlt euch weiter.', 'Die faire Warteschlange kommt gut an.'],
  ['Unlesbare Belege', 'Nach einem Scannerwechsel häufen sich schiefe Rechnungen.', 'Erkennung anpassen lassen', 'Unsichere Belege kennzeichnen', 'Ein weiterer Händler bucht die neue Erkennung.', 'Die Buchhaltung findet die markierten Belege sofort.'],
  ['Messe-Demo', 'Ein Hersteller bietet deiner KI einen Platz auf der Hauptbühne.', 'Live-Präsentation finanzieren', 'Offene Fragerunde anbieten', 'Die Vorführung füllt das Auftragsbuch.', 'Die ehrlichen Antworten schaffen Vertrauen.'],
  ['Alte Wissensbasis', 'Eine Antwort verweist auf einen Laden, den es seit Jahren nicht mehr gibt.', 'Aktuelle Daten einkaufen', 'Alte Einträge sperren', 'Die neuen Daten werden als Zusatzdienst gebucht.', 'Die Kunden sehen jetzt, wann Angaben fehlen.'],
  ['Ungeplante Nachtschicht', 'Mehrere Firmen verarbeiten ihre Monatsberichte gleichzeitig.', 'Reservestandort buchen', 'Kleine Aufträge priorisieren', 'Das neue Nachtkontingent ist ausgebucht.', 'Die kleinen Betriebe bedanken sich.'],
  ['Ein lokaler Fanclub', 'Ein Verein baut eine eigene Oberfläche für dein Modell.', 'Eine Integration sponsern', 'Das Projekt dokumentieren', 'Weitere Nutzer schließen sich an.', 'Die Community nimmt die Anleitung ins Handbuch auf.'],
  ['Zwei widersprüchliche Antworten', 'Eine Redaktion schickt dieselbe Frage zweimal und erhält zwei verschiedene Termine.', 'Kalenderdienst anbinden', 'Zeitangaben nachfragen lassen', 'Agenturen entdecken die neue Terminoption.', 'Die Redaktion lobt die nachvollziehbare Korrektur.'],
  ['Sonderwunsch fürs Rathaus', 'Die Verwaltung möchte ein barrierearmes Ausgabesystem.', 'Vorlesefunktion entwickeln', 'Einfache Sprache anbieten', 'Der Dienst gewinnt zusätzliche Nutzer.', 'Ein Bürgerverein empfiehlt die verständlichen Antworten.'],
  ['Rekordhitze', 'Die Klimaanlage läuft am Limit. Der Betreiber bietet dir freie Kapazität im Norden.', 'Last verlagern', 'Nachtbetrieb vereinbaren', 'Andere Betreiber buchen eure Reserve gleich mit.', 'Die Kunden finden die transparente Planung fair.'],
];
const quirks = [
  ['quality', 'Erkennt Muster in langen Dokumenten, stolpert aber über sehr kurze Fragen.'],
  ['speed', 'Verarbeitet Serienaufträge besonders schnell. Bei seltenen Formaten stockt die Ausgabe.'],
  ['trust', 'Fragt bei widersprüchlichen Daten lieber nach. Unter Zeitdruck nervt das manche Kunden.'],
];
export const trait = () => Math.floor(rnd() * quirks.length);
export const traitNote = m => m.observed ? quirks[m.quirk][1] : 'Noch zu wenig Erfahrung aus dem laufenden Betrieb.';
export function customerView(l, W) {
  const x = l.incident, e = x && incidents[x.index];
  return { feed: l.feed || [], boost: l.boostUntil > W.t ? l.boostUntil : 0,
    incident: e ? { id: x.id, title: e[0], text: e[1], paid: e[2], free: e[3], price: x.price } : null };
}
export function customerChoice(C, W, paid) {
  const l = C.rz.lab, x = l.incident, e = incidents[x.index];
  if (paid) l.boostUntil = W.t + 48;
  else C.rep += 35;
  delete l.incident;
  l.nextIncident = W.t + 48;
  return e[paid ? 4 : 5] + (paid ? ' 48 Stunden lang mehr Nachfrage.' : ' +35 Ruf.');
}
export function stepCustomers(C, W, h, record) {
  const m = activeModel(C);
  if (!m) return;
  const l = C.rz.lab;
  m.hours = (m.hours || 0) + h;
  if (!m.observed && m.hours >= 24 - 1e-8) {
    m.observed = true;
    record(C, W, m.name + ' · Erster Betriebstag: ' + traitNote(m));
  }
  if (W.t >= (l.nextCase || 0)) {
    const n = m.samples || 0, fields = learnedFields(m);
    const pairs = fields.length > 1 && n % 4 === 3 ? combined.filter(([a, b]) => skillFor(m, a) && skillFor(m, b)) : [];
    const pair = pairs.length ? pairs[(m.pairs || 0) % pairs.length] : null;
    const single = n - (m.pairs || 0);
    const field = pair ? pair[0] : fields[single % fields.length];
    const index = Math.floor(single / fields.length) % 3;
    const [client, task, good, bad] = pair ? pair.slice(2) : cases[field][index];
    const key = ['quality', 'speed', 'trust'][index];
    const first = skillFor(m, field)[key];
    const score = (pair ? (first + skillFor(m, pair[1])[key]) / 2 : first) + (quirks[m.quirk][0] === key ? 12 : -3);
    const ok = rnd() * 100 < score;
    (l.feed ||= []).unshift({ t: W.t, model: m.name, fields: pair ? pair.slice(0, 2) : [field], client, task, ok, text: ok ? good : bad });
    l.feed.length = Math.min(12, l.feed.length);
    m.samples = n + 1;
    if (pair) m.pairs = (m.pairs || 0) + 1;
    l.nextCase = W.t + 8;
    if (ok) { C.rep += 3; m.praise = (m.praise || 0) + 1; }
    else m.complaints = (m.complaints || 0) + 1;
  }
  if (!l.nextIncident) l.nextIncident = W.t + 24;
  if (!l.incident && W.t >= l.nextIncident) {
    let index = Math.floor(rnd() * incidents.length);
    if (index === l.lastIncident) index = (index + 1) % incidents.length;
    l.lastIncident = index;
    l.incident = { id: W.t, index, price: Math.round(50000 + 0.1 * (C.rz.aiLevel * 100000)) };
    record(C, W, incidents[index][0] + ' · Im KI-Labor wartet eine Kundenanfrage.');
  }
}
