// Kleine Geschichten aus dem Betrieb. Nur der konkrete Auftrag und die Reaktion
// des Kunden gehen an den Browser. Testdimension und Würfelwurf bleiben hier.
import { rnd } from './core.js';
import { activeModel, learnedFields, skillFor, hardware } from './compute.js';

const cases = {
  desk: [
    ['Hotel an der Brücke', 'Die Zimmerkarten streiken kurz vor der Anreise eines Reisebusses.', 'Die Rezeption hat vor der ersten Ankunft einen funktionierenden Ersatzplan.', 'Die KI erklärt, wie man ein Zimmer bucht. Der Bus steht schon da.'],
    ['Druckerei', 'Fünfzig Meldungen zu einem einzigen Drucker zusammenführen.', 'Ein Ticket statt fünfzig. Der Techniker hat sich persönlich bedankt.', 'Jetzt gibt es 51 Tickets. Das letzte heißt „Zusammenfassung“.'],
    ['Bürgerbüro', 'Ein neuer Kollege sucht den Zugang zur Terminverwaltung.', 'Die KI verweist auf die zuständige Person und fragt keine Zugangsdaten ab.', 'In der Anleitung steht noch die Durchwahl des alten Standorts.'],
    ['Autokino', 'Seit der Zeitumstellung starten die Filme eine Stunde zu spät.', 'Die KI findet die zweite Uhr im Vorführraum. Zum Vorspann ist es gerade dunkel.', 'Der Aushang ist korrigiert. Der Projektor weiß davon noch nichts.'],
  ],
  code: [
    ['Fahrkarten-App', 'Einen Fehler beim Wechsel auf Sommerzeit finden.', 'Der neue Test findet eine Verbindung, die bisher eine Stunde zu früh abfuhr.', 'Der Test besteht nur in einer Zeitzone. Ausgerechnet hier nicht.'],
    ['Spieleclub', 'Die Spielstände vor Turnierbeginn in ein neues Format übertragen.', 'Sogar der Rekord aus dem Gründungsjahr ist noch da.', 'Drei Spieler heißen plötzlich „Spieler 1“. Der Club bleibt beim alten Format.'],
    ['Versandhandel', 'Eine doppelt ausgeführte Bestellung im Testsystem reproduzieren.', 'Der Fehler tritt jetzt im Test auf, bevor ein Paket rausgeht.', 'Die KI empfiehlt, einfach nicht zweimal zu klicken.'],
    ['Bücherei', 'Eine Rückgabe am Schließtag erzeugt eine Mahngebühr.', 'Der neue Test deckt auch die Osterfeiertage ab. Die Mahnungen sind storniert.', 'Der Sonntag ist frei. Jetzt kostet jeder Montag das Doppelte.'],
  ],
  shield: [
    ['Museum', 'Ungewöhnliche Zugriffe auf das Bildarchiv erklären.', 'Es war der neue Scanner. Der Alarm ist dokumentiert.', 'Die ganze Grafikabteilung landet im Prüfbericht.'],
    ['Stadtwerke', 'Meldungen der Nachtschicht nach Dringlichkeit sortieren.', 'Die wichtige Meldung steht vor dem morgendlichen Protokollstapel.', 'Drei Routinewartungen stehen vor der eigentlichen Störung.'],
    ['Kanzlei', 'Einen Bericht vor der Weitergabe auf vertrauliche Angaben prüfen.', 'Die vergessene Adresse in der Fußzeile ist markiert.', 'Die KI übersieht den Anhang. Der Prüfer hält den Bericht zurück.'],
    ['Theaterkasse', 'Die Abendkasse meldet ungewöhnlich viele Stornierungen.', 'Ein defekter Kartenleser sendet jeden Abbruch dreimal. Die Kasse kann offen bleiben.', 'Das Team sperrt den Vorverkauf, bis jemand den Kartenleser prüft.'],
  ],
  plan: [
    ['Festivalbüro', 'Den Aufbau nach einem Gewitter neu takten.', 'Die Bühne steht im Trockenen, die Crew bekommt ihre Pause.', 'Ein Kran soll gleichzeitig an zwei Bühnen stehen.'],
    ['Verlag', 'Eine kranke Kollegin kurz vor Druckschluss ersetzen.', 'Die Ausgabe geht noch vor Mitternacht raus.', 'Der Vorschlag kommt nach Druckschluss.'],
    ['Schulzentrum', 'Eine Netzwerkumstellung in die Ferien legen.', 'Die KI bemerkt den Prüfungstermin in der leeren Schule.', 'Am ersten Schultag wäre noch das Lehrerzimmer offline.'],
    ['Umzugsteam', 'Zwei Abteilungen ziehen um. Nur ein Aufzug passt für die Server.', 'Die Schreibtische kommen über die Treppe. Der erste Server steht schon vor der Pause.', 'Die Server sind oben. Das Stromkabel ist ganz unten im letzten Laster.'],
  ],
  edge: [
    ['Bergstation', 'Wetterdaten auf einem kleinen Bordcomputer auswerten.', 'Die Auswertung passt sogar auf die alte Hardware.', 'Dem Gerät geht beim letzten Messwert der Speicher aus.'],
    ['Fahrradverleih', 'Den Akkustand der Leihräder vor dem Berufsverkehr prüfen.', 'Die leeren Räder stehen rechtzeitig am Ladepunkt.', 'Die Meldung kommt erst, als die ersten Pendler schon da sind.'],
    ['Hofladen', 'Kassenbelege bei unterbrochener Leitung puffern.', 'Nach der Rückkehr der Verbindung stimmen alle Summen.', 'Zwei Bons müssen am Abend manuell abgeglichen werden.'],
    ['Wildkamera', 'Ein Funkmast im Wald muss mit einer Akkuladung bis Montag auskommen.', 'Die Kamera sendet nur Bilder mit Bewegung. Am Morgen ist ein Luchs dabei.', 'Dreihundert Bilder vom selben Ast. Als der Luchs kommt, ist der Akku leer.'],
  ],
  voice: [
    ['Taxi-Zentrale', 'Zwischen Marktstraße und Marktplatz unterscheiden.', 'Die Fahrerin wartet am richtigen Brunnen.', 'Der Fahrgast winkt vom anderen Ende der Straße.'],
    ['Konzerthaus', 'Viele Anfragen nach dem Vorverkaufsstart beantworten.', 'Die Warteschlange endet vor dem letzten Refrain.', 'Die erste Antwort kommt, als die Plätze ausverkauft sind.'],
    ['Fundbüro', 'Eine äußerst vage Beschreibung eines Rucksacks zuordnen.', 'Die KI fragt nach dem Aufnäher. Treffer!', 'Die KI ist sich bei allen sieben schwarzen Rucksäcken sicher.'],
    ['Fundbüro', 'Ein Anrufer sucht „so ein blaues Dings mit Henkel“.', 'Nach zwei Rückfragen ist die Thermoskanne wieder auf dem Heimweg.', 'Die KI bietet ihm die Öffnungszeiten aller Geschäfte für blaue Taschen an.'],
  ],
  tutor: [
    ['Berufsschule', 'Eine Aufgabe zu Subnetzen in kleine Lernschritte aufteilen.', 'Ein Azubi findet den Rechenfehler selbst.', 'Die Musterlösung hat eine Netzadresse als Client eingeplant.'],
    ['Musikschule', 'Während einer Probe Rückmeldung zum Takt geben.', 'Die Band trifft den Einsatz im zweiten Versuch.', 'Die Rückmeldung hängt einen Takt hinterher.'],
    ['Stadtbibliothek', 'Tipps geben, ohne die Lösung zu verraten.', 'Drei Kinder bleiben freiwillig länger am Rätseltisch.', 'Der erste Tipp enthält schon das Lösungswort.'],
    ['Musikschule', 'Erkläre einer Anfängergruppe den Unterschied zwischen Takt und Tempo.', 'Die Gruppe klatscht zum selben Stück zweimal so schnell und bleibt im Takt.', 'Nach einer Seite Formeln fragt jemand, ob heute noch Musik gemacht wird.'],
  ],
  logistics: [
    ['Werkstatt', 'Ersatzteile für zwei fast baugleiche Geräte zuordnen.', 'Die richtigen Schrauben kommen im ersten Paket.', 'Das Scharnier passt nur auf die Vorgängerversion.'],
    ['Großmarkt', 'Bei einer Sperrung sämtliche Laderampen neu verteilen.', 'Alle Kühlwagen sind vor dem Mittag abgefertigt.', 'Der erste Lkw ist längst abgeladen, als die Zuteilung kommt.'],
    ['Bühnenbau', 'Die Packliste für eine Tournee prüfen.', 'Die KI vermisst genau ein seltenes Adapterkabel.', 'Im Plan fehlt die Rückfahrt der Leerkisten.'],
    ['Wanderzirkus', 'Der Wagen mit den Zeltstangen steckt in einer engen Gasse fest.', 'Die Crew lädt auf zwei kleine Anhänger um. Das Zelt steht vor dem ersten Regenschauer.', 'Die Ersatzroute endet an derselben Gasse. Diesmal von der anderen Seite.'],
  ],
  research: [
    ['Hochschule', 'Widersprüchliche Ergebnisse aus zwei Messreihen erklären.', 'Ein abweichend kalibrierter Sensor ist gefunden.', 'Die KI mittelt beide Werte und nennt das Problem gelöst.'],
    ['Sternwarte', 'Bilder noch vor Ende der klaren Nacht vorsortieren.', 'Ein auffälliger Lichtpunkt bekommt eine zweite Aufnahme.', 'Bei der Antwort ist es längst hell.'],
    ['Materiallabor', 'Eine Behauptung im Prüfprotokoll mit Quellen belegen.', 'Jede Fußnote führt zur richtigen Messung.', 'Eine zitierte Versuchsreihe existiert nur im Entwurf.'],
    ['Saatgutbank', 'Warum wächst dieselbe Sorte nur in der letzten Reihe schneller?', 'Die KI schlägt vor, die Schalen zu drehen. Der Vorsprung wandert mit der Lampe.', 'Der Bericht lobt das Saatgut. Alle Schalen stammen aus demselben Beutel.'],
  ],
  vision: [
    ['Paketzentrum', 'Ein zerknittertes Etikett auf einem Paket lesen.', 'Die Sendung landet zum ersten Mal im richtigen Bezirk.', 'Ein Schatten wird als zusätzliche Ziffer gelesen.'],
    ['Sortierwerk', 'Glasfarben am laufenden Band erkennen.', 'Selbst die blauen Flaschen landen im richtigen Container.', 'Die Flaschen sind schneller als die Kameraauswertung.'],
    ['Fotostudio', 'Nur freigegebene Bilder in die Kundengalerie übernehmen.', 'Auch die gesperrten Spiegelungen bleiben draußen.', 'Ein unscharfes Vorschaubild braucht eine zweite Kontrolle.'],
    ['Keramikatelier', 'Erkenne kleine Risse unter der glänzenden Glasur.', 'Die zweite Aufnahme bei Seitenlicht entlarvt einen feinen Sprung im Henkel.', 'Jede Spiegelung gilt als Sprung. Die Meisterin prüft die ganze Serie selbst.'],
  ],
  forecast: [
    ['Bäckerei', 'Den Brezenbedarf für den Markttag planen.', 'Um 17 Uhr geht die letzte Breze über die Theke.', 'Der Feiertag im Nachbarort fehlt in der Rechnung.'],
    ['Freibad', 'Bei einem Wetterumschwung die Schichtplanung aktualisieren.', 'Die zweite Kasse öffnet genau zum Ansturm.', 'Die Schlange reicht schon bis zum Parkplatz.'],
    ['Blumenladen', 'Eine einmalige Großbestellung aus der Prognose herausrechnen.', 'Der Einkauf bleibt nach der Hochzeit im normalen Rahmen.', 'Der Laden erwartet ab jetzt jeden Dienstag eine Hochzeit.'],
    ['Freiluftkino', 'Wie viele Decken braucht das Kino für die lange Filmnacht?', 'Die KI erkennt den Temperatursturz nach Mitternacht. Sogar die letzte Reihe bekommt eine Decke.', 'Die Prognose endet beim ersten Abspann. Danach laufen noch zwei Filme.'],
  ],
  translate: [
    ['Messebau', 'Eine technische Aufbauanleitung übersetzen.', 'Maße und Fachbegriffe bleiben verständlich.', 'Aus einer Mutter wird ein Familienmitglied.'],
    ['Stadtrat', 'Eine zweisprachige Sitzung live untertiteln.', 'Die Untertitel halten auch bei Zwischenrufen Schritt.', 'Die Übersetzung der Begrüßung erscheint beim ersten Antrag.'],
    ['Reisebüro', 'Eine missverständliche Stornofrist in drei Sprachen erläutern.', 'Die KI fragt vor der Zusage nach der Ortszeit.', 'Nur die deutsche Fassung nennt den richtigen Wochentag.'],
    ['Partnerstadt', 'Eine zweisprachige Festkarte muss in den schmalen Schaukasten passen.', 'Alle Gerichte und Zutaten passen auf eine Seite. Die Namen der Spezialitäten bleiben erhalten.', 'Die Vorspeisen füllen den ganzen Schaukasten. Der Rest hängt an der Tür.'],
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
// Spalten wie oben, danach das benötigte Fach und die zeitlich begrenzte Wirkung.
const requests = [
  ['Roboter im Feierabend', 'Die Werkstatt bietet dir die Rechner ihrer Prüfstände für zwei Nächte an.', 'Trainingsläufe einrichten', 'Diagnosesoftware dokumentieren', 'Die Prüfstände rechnen nach Schichtende für dein Labor.', 'Die nächste Schicht kann den Test selbst starten.', 'code', 'training'],
  ['Untertitel für die Stadt', 'Ein kleines Kino möchte fremdsprachige Kurzfilme live untertiteln.', 'Zweite Tonspur finanzieren', 'Untertitel gemeinsam prüfen', 'Die Filmwoche verkauft zusätzliche Vorstellungen.', 'Eine Schulklasse entdeckt ihre Muttersprache im Programm.', 'translate', 'demand'],
  ['Das leere Kühlhaus', 'Im Großmarkt steht eine gekühlte Halle frei. Dort ist Platz für deine Lastspitzen.', 'Kühlleistung buchen', 'Anlieferungen entzerren', 'Die Kälteanlage entlastet den Maschinenraum.', 'Der Großmarkt schafft die Frühschicht ohne Stau.', 'logistics', 'energy'],
  ['Der zweite Blick', 'Das Fotolabor gibt dir Zugang zu seiner Bildverarbeitung, wenn du den Umbau mitträgst.', 'Rechenzeit sichern', 'Offene Bildsprechstunde anbieten', 'Die Bildrechner übernehmen Teile des Trainings.', 'Die Kundschaft bringt auch alte Familienalben vorbei.', 'vision', 'training'],
  ['Doppelte Leitungen', 'Ein Netzbetreiber testet eine unabhängige Anbindung für die Notfallmeldungen.', 'Leitungsreserve mieten', 'Übung moderieren', 'Bei Störungen steht ein zweiter Übertragungsweg bereit.', 'Die Leitstelle verteilt deinen Ablaufplan an alle Schichten.', 'shield', 'stability'],
  ['Wochenende im Stadion', 'Die Arena will eine telefonische Platzsuche für das ausverkaufte Derby.', 'Sprachkanäle reservieren', 'Wegweiser vertonen', 'Weitere Veranstalter möchten denselben Service.', 'Gäste finden jetzt auch die abgelegene Tribüne.', 'voice', 'demand'],
  ['Nachtschicht im Helpdesk', 'Die Leitstelle bietet dir die Mitnutzung ihrer technischen Bereitschaft an.', 'Bereitschaft teilen', 'Übergaben vereinheitlichen', 'Ein zweites Team überwacht die Anlage.', 'Die erste Übergabe dauert nur noch zehn Minuten.', 'desk', 'stability'],
  ['Die kalte Nacht', 'Der Wetterdienst erwartet zwei ungewöhnlich kühle Nächte und bietet eine präzise Kühlprognose an.', 'Kühlung automatisch regeln', 'Vorschau teilen', 'Der Maschinenraum nutzt die kalte Außenluft.', 'Auch die kleinen Betriebe bereiten ihre Anlagen vor.', 'forecast', 'energy'],
  ['Freies Rechenfenster', 'Die Sternwarte hat wegen dichter Wolken freie Leistung.', 'Auswertungsknoten buchen', 'Datenarchiv sortieren', 'Die freien Knoten beschleunigen das Training.', 'Im Archiv taucht eine verschollene Aufnahme auf.', 'research', 'training'],
  ['Ein Plan für den Ernstfall', 'Der Anlagenbauer will mit dir seine Wartungsabläufe erproben.', 'Reservepersonal einplanen', 'Probelauf begleiten', 'Zusätzliche Kontrollen fangen Fehler früher ab.', 'Der neue Ablaufplan hängt jetzt in jeder Halle.', 'plan', 'stability'],
  ['Der Campus spart Strom', 'Die Hochschule testet einen sparsameren Betriebsmodus für ihre Server.', 'An der Messreihe teilnehmen', 'Messwerte veröffentlichen', 'Die neue Regelung senkt den Verbrauch.', 'Die Ergebnisse helfen anderen Campusbetreibern.', 'edge', 'energy'],
  ['Prüfungsmarathon', 'Die Berufsschule plant einen öffentlichen Übungsabend mit deinem Lernmodell.', 'Lernplätze finanzieren', 'Offene Sprechstunde anbieten', 'Die Parallelklassen melden sich ebenfalls an.', 'Sogar der letzte freie Platz im Seminarraum ist belegt.', 'tutor', 'demand'],
];
const offers = [...incidents, ...requests];
const benefits = {
  demand: 'Mehr Nachfrage bei eigenen Modellen',
  training: '30 % mehr Trainingsleistung',
  energy: '25 % weniger Energiekosten für die KI',
  stability: 'Geringeres Risiko technischer Störungen',
};
const quirks = [
  ['quality', 'Erkennt Muster in langen Dokumenten, stolpert aber über sehr kurze Fragen.'],
  ['speed', 'Verarbeitet Serienaufträge besonders schnell. Bei seltenen Formaten stockt die Ausgabe.'],
  ['trust', 'Fragt bei widersprüchlichen Daten lieber nach. Unter Zeitdruck nervt das manche Kunden.'],
];
export const trait = () => Math.floor(rnd() * quirks.length);
export const traitNote = m => m.observed ? quirks[m.quirk][1] : 'Noch zu wenig Erfahrung aus dem laufenden Betrieb.';
export function customerView(l, W) {
  const x = l.incident, e = x && offers[x.index];
  const perk = l.perk?.until > W.t ? { text: benefits[l.perk.kind], until: l.perk.until } : null;
  return { feed: l.feed || [], perk, boost: l.boostUntil > W.t ? l.boostUntil : 0,
    incident: e ? { id: x.id, title: e[0], text: e[1], paid: e[2], free: e[3], price: x.price, effect: benefits[e[7] || 'demand'] } : null };
}
export function customerChoice(C, W, paid) {
  const l = C.rz.lab, x = l.incident, e = offers[x.index], kind = e[7] || 'demand';
  if (!paid) C.rep += 35;
  else if (kind === 'demand') l.boostUntil = W.t + 48;
  else l.perk = { kind, until: W.t + 48 };
  delete l.incident;
  l.nextIncident = W.t + 48;
  return e[paid ? 4 : 5] + (paid ? ' ' + benefits[kind] + ' für 48 Stunden.' : ' +35 Ruf.');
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
    const index = Math.floor(single / fields.length) % cases[field].length;
    const [client, task, good, bad] = pair ? pair.slice(2) : cases[field][index];
    const key = ['quality', 'speed', 'trust'][index % 3];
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
    const recent = l.recentRequests ||= [];
    const specialized = requests.map((_, i) => incidents.length + i).filter(i => skillFor(m, offers[i][6]) && !recent.includes(i));
    const pool = l.lastIncident < incidents.length && specialized.length ? specialized
      : incidents.map((_, i) => i).filter(i => !recent.includes(i) && i !== l.lastIncident);
    const index = pool[Math.floor(rnd() * pool.length)];
    l.lastIncident = index;
    recent.unshift(index);
    recent.length = Math.min(4, recent.length);
    const kind = offers[index][7] || 'demand';
    const share = { demand: .18, training: .09, energy: .05, stability: .025 }[kind];
    l.incident = { id: W.t, index, price: Math.round(15000 + hardware(C).revenue * share) };
    record(C, W, offers[index][0] + ' · Im KI-Labor wartet eine Kundenanfrage.');
  }
}
