// Versionen und Neuigkeiten von Byte City.
//
// Jede Änderung, die Spieler merken, bekommt schon in develop eine eigene Version: oben einen neuen
// Eintrag anlegen und die Version in server/package.json gleich setzen. Fertige Einträge nicht mehr
// ergänzen. Ein Release nach main nimmt alle Versionen mit, die sich angesammelt haben.
// Der oberste Eintrag ist die aktuelle Version. Spieler sehen nach dem Update einmal ein Fenster
// mit allen Einträgen, die sie noch nicht bestätigt haben, auch wenn es mehrere sind.
//
// Versionsnummer MAJOR.MINOR.PATCH:
// - PATCH (1.6.0 -> 1.6.1): Normalfall, auch für neue Funktionen
// - MINOR und MAJOR: nur, wenn der Maintainer es ausdrücklich festlegt (siehe CLAUDE.md)
//
// Texte: für Spieler geschrieben, nicht für Entwickler. Erklären, was sich für sie ändert und warum,
// ein bis drei Sätze pro Punkt, keine internen Namen oder Zahlen aus dem Code.
// Ton: persönlich in der Ich-Form, denn das Spiel entwickelt eine Einzelperson. Nie „wir“, kein
// Werbeton, ab und zu ein kleiner Spaß (siehe CLAUDE.md).
// Reine Verwaltungs- und Technikänderungen gehören nicht hierher.

export const RELEASES = [
  {
    version: '2.0.39',
    date: '2026-12-31',
    title: 'Noch mehr Türschilder',
    features: [
      { title: 'Bis zu acht Niederlassungen', text: 'Nach der fünften Niederlassung ist nicht mehr Schluss. Ganz oben kommen noch drei dazu, die erste davon ab Stufe 72. Diese letzten drei kosten beim Bauen und beim Einmieten mehr als die ersten, die laufenden Kosten bleiben gleich.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.38',
    date: '2026-12-31',
    title: 'Ein Platz auf dem Land',
    features: [
      { title: 'Stützpunkte in den Dörfern', text: 'Du kannst jetzt in einem Dorf ein kleines Haus mit Garage bauen. Von dort ist dein Team doppelt so schnell bei den Kunden im Ort und in den Nachbardörfern, und bei Anfragen hast du dort den Nähe-Bonus. Den ersten gibt es ab Stufe 29, mit der Zeit werden es mehr. Den Hahn vom Nachbarn gibt es gratis dazu, jeden Morgen um fünf.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.37',
    date: '2026-12-29',
    title: 'Wo groß draufsteht, ist groß drin',
    features: [
      { title: 'Großaufträge sind jetzt wirklich groß', text: 'Ein Großauftrag umfasst jetzt mehr Kunden, oft mehrere Leistungen auf einmal und immer ein ordentliches Budget. Drei Praxen mit neuen Bildschirmen zählen nicht mehr dazu.' },
      { title: 'Sammelaufträge für kleinere Firmen', text: 'Dafür gibt es solche kleinen Gemeinschaftsaufträge jetzt als Sammelauftrag. Sie sind für Firmen von Stufe 10 bis 29, zwei passende Leute reichen. Die Großen müssen zuschauen.' },
    ],
    fixes: ['Anfragen sind jetzt genau so sortiert, wie du es auswählst. Bisher standen Großaufträge und Direktanfragen immer oben, auch wenn eine andere Frist früher ablief.'],
  },
  {
    version: '2.0.36',
    date: '2026-12-29',
    title: 'Hände weg von meinem Entwickler',
    features: [
      { title: 'Automatik für Projekte und Software getrennt', text: 'Ob freie Leute automatisch auf Kundenprojekte kommen und ob freie Entwickler an deine eigene Software gesetzt werden, stellst du jetzt einzeln ein. Du findest den neuen Schalter unter Software bei den Entwicklern und unter Firma bei den Richtlinien.' },
    ],
    fixes: ['Ziehst du einen Entwickler von Hand von deiner Software ab, holt ihn die Automatik nicht mehr sofort zurück. Er hat dann einen Spieltag Ruhe davor.'],
  },
  {
    version: '2.0.35',
    date: '2026-12-29',
    title: 'Mieten, bauen, schließen',
    features: [
      { title: 'Büro mieten statt bauen', text: 'Für eine Niederlassung musst du nicht mehr gleich bauen. Du kannst dich auch bei einem Betrieb im Stadtteil einmieten: viel billiger am Anfang, dafür mit höherer Miete. Nähe-Bonus und Arbeitsplätze sind dieselben, und später kannst du dort immer noch ein eigenes Haus bauen.' },
      { title: 'Niederlassungen schließen', text: 'Passt ein Standort nicht mehr, kannst du ihn jetzt schließen und woanders neu anfangen. Für ein eigenes Haus bekommst du einen Teil des Geldes zurück. Die Zimmerpflanze musst du selbst mitnehmen.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.34',
    date: '2026-12-29',
    title: 'Platz für alle',
    features: [
      { title: 'Die Stadt wächst mit', text: 'Bisher waren Grundstücke in beliebten Stadtteilen irgendwann weg, und wer später kam, hatte Pech. Jetzt weist die Stadt rechtzeitig neue aus. Hast du die nötige Stufe und das Geld, findest du auch einen Platz für deine Niederlassung.' },
      { title: 'Entwicklerhäuser stehen nicht mehr im Weg', text: 'Neue Entwicklerhäuser bekommen eigene Bauplätze und nehmen niemandem mehr ein Grundstück im Technologiepark weg.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.33',
    date: '2026-12-28',
    title: 'Mehr Funktionen für deine Software',
    features: [
      { title: 'Acht neue Funktionen je Produkt', text: 'Für dein eigenes Produkt gibt es jetzt 24 statt 16 Funktionen. Sechs passen zu jeder Software, etwa Rollen und Rechte oder mehrere Sprachen. Dazu kommen je zwei für deine Zielgruppe, vom Navi für Gabelstapler bis zum Anrufbeantworter, der selbst Termine vergibt.' },
      { title: 'Nicht alles hat nur Vorteile', text: 'Die Zwei-Faktor-Anmeldung macht dein Produkt sicherer, nervt aber kleine Kunden. Mit der Datenübernahme holst du leichter unzufriedene Kunden der Konkurrenz. Was eine Funktion bringt, steht wie immer dabei, bevor du sie einbaust.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.32',
    date: '2026-12-28',
    title: 'Der Vertrieb drückt die Schulbank',
    features: [
      { title: 'Neue Zertifikate für den Vertrieb', text: 'Zum Vertriebs-Profi kommen drei neue dazu: Der CRM-Spezialist ist mit dem Papierkram schneller fertig, der Angebots-Experte hilft dir bei Anfragen, und der Key-Account-Manager hält deine Wartungskunden bei Laune. Du findest sie im Bereich Team unter Weiterbildung. Visitenkarten bitte selbst mitbringen.' },
    ],
    fixes: ['In der Weiterbildung steht jetzt auch beim Vertriebs-Profi, was das Zertifikat bringt. Vorher stand dort nur ein einsamer Punkt.'],
  },
  {
    version: '2.0.31',
    date: '2026-12-28',
    title: 'Wer macht hier eigentlich was?',
    features: [
      { title: 'Alle Arbeiten unter „Projekte“', text: 'Unter „Projekte“ siehst du jetzt alles, womit dein Team beschäftigt ist: neben Aufträgen auch Tickets, Kundenbesuche, Vor-Ort-Einsätze, eigene Software und Weiterbildung. Die Ausrede „Ich hab gerade voll viel zu tun“ lässt sich damit endlich überprüfen.' },
      { title: 'Glasfaser ist auch ein Projekt', text: 'Neue Leitungen und Ausbauten stehen dort wie ein Auftrag, mit Fortschritt und der Person auf der Baustelle. Brauchst du sie woanders, tauschst du sie gegen jemand anderen mit dem Zertifikat Glasfaser-Techniker aus. Gebaut wird ohne Pause weiter.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.29',
    date: '2026-12-28',
    title: 'Das Kind bekommt einen neuen Namen',
    features: [
      { title: 'Eigene Produkte umbenennen', text: 'Dein Software-Produkt kannst du jetzt umbenennen, im Bereich Software direkt unter dem Namen. Nutzer, Bewertungen und Funktionen bleiben. Ist es schon veröffentlicht, geht das nur alle drei Spieltage, sonst kommt ja keiner mehr mit.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.28',
    date: '2026-12-27',
    title: 'Glasfaser bis Rübenau',
    features: [
      { title: '14 neue Dörfer mit Kunden', text: 'Nebelmoor, Gänsewied, Rübenau und elf weitere Dörfer an den neuen Landstraßen wollen jetzt ans Netz. Liegt eine Leitung, vergeben Höfe, Praxen und Betriebe dort Aufträge. Weiter draußen kostet der Bau mehr, dafür wohnen dort meist auch mehr Haushalte.' },
      { title: 'Ohne Fachleute keine Leitung', text: 'Bisher haben sich Leitungen fast von selbst verlegt. Jetzt brauchst du für jeden Bau und jeden Ausbau jemanden mit dem Zertifikat Glasfaser-Techniker, und die Person ist so lange beschäftigt. Was schon im Bau ist, wird ganz normal fertig.' },
      { title: 'Mehr Netze, aber teurer', text: 'Wie viele eigene Netze du haben darfst, wächst mit deiner Firmenstufe, von drei bis acht. Mit jedem eigenen Netz wird die nächste Leitung teurer. Hast du schon mehr, behältst du alle.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.27',
    date: '2026-12-27',
    title: 'Straßen ins Umland',
    features: [
      { title: 'Landstraßen zu 14 weiteren Dörfern', text: 'Rund um Funkelfurt habe ich ein Straßennetz gebaut. Es verbindet 14 Dörfer miteinander und mit der Stadt, von Nebelmoor bis Rübenau. Unterwegs sind Autos, ein Bus und ein paar Traktoren, die es nicht eilig haben. Kunden und Glasfaser gibt es dort noch nicht, aber der Weg ist schon mal geteert.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.26',
    date: '2026-12-27',
    title: 'Internet bekommt einen eigenen Platz',
    features: [
      { title: 'Neuer Bereich „Internet“', text: 'Deine Glasfasernetze stecken nicht mehr unter Firma, sondern haben ab Stufe 20 einen eigenen Knopf in der Leiste. Dort siehst du auf einen Blick, was dein Netz einbringt, welche Dörfer noch auf eine Leitung warten und wo andere Firmen schon sind. Tipp ein Dorf an, dann klappen Tarif und Ausbau auf.' },
      { title: 'Bald: Internet aus dem All', text: 'Im neuen Bereich kündige ich schon etwas an: Satelliten-Internet mit eigenen Satelliten. Starten kannst du noch nichts, aber nach oben ist ja Platz.' },
    ],
    fixes: ['Knöpfe wie „Bewerber ansehen“ klappen den passenden Abschnitt jetzt auch wirklich auf.'],
  },
  {
    version: '2.0.25',
    date: '2026-12-27',
    title: 'Hier entsteht Ährenfeld',
    features: [
      { title: 'Großbaustelle hinter dem Gebirge', text: 'Zoom ganz weit raus: Hinter den Bergen drehen sich jetzt Kräne. Dort baue ich Ährenfeld, die nächste Stadt auf dem Planeten. Tipp auf das Schild und schau dich um. Kunden gibt es dort noch nicht, nur Bauarbeiter und sehr viel Weizen.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.24',
    date: '2026-12-27',
    title: 'Raus aus dem Mietvertrag',
    features: [
      { title: 'Mitnutzen kündigen', text: 'Nutzt du in einem Dorf ein fremdes Glasfasernetz mit, kannst du das jetzt jederzeit kündigen. Dein Platz ist sofort wieder frei, für dich in einem anderen Dorf und hier für jemand anderen. Deine Haushalte suchen sich dann einen neuen Anbieter, ganz ohne Warteschleife.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.23',
    date: '2026-12-26',
    title: 'Netzkampf auf dem Dorf',
    features: [
      { title: 'Mehrere Netze je Dorf', text: 'Bisher gehörte ein Dorf dem, der zuerst gebaut hat, und alle anderen schauten in die Röhre. Jetzt ist der Erste zwei Spielwochen lang geschützt, danach dürfen auch andere eine Leitung legen. Wer schon ein Netz hat, behält es, die Schutzzeit beginnt für alle erst jetzt.' },
      { title: 'Geld gibt es pro Haushalt', text: 'Netzentgelt bekommst du für jeden Haushalt, der dein Netz nutzt. Du bestimmst den Tarif und kannst dein Netz schneller machen. Die Leute vergleichen und ziehen nach und nach um. Bist du allein im Dorf, verdienst du etwa so viel wie bisher.' },
      { title: 'Mitnutzen statt selbst graben', text: 'Kleinere Firmen können sich ab Stufe 20 günstig in ein vorhandenes Netz einmieten und eigene Haushalte gewinnen. Der Besitzer bekommt dafür Miete. Baust du später selbst, nimmst du deine Haushalte mit.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.22',
    date: '2026-12-26',
    title: 'Drei Riesen für Funkelfurt',
    features: [
      { title: 'Neue Konzerne in der Stadt', text: 'Funkelfurt bekommt drei weitere Großkunden: die Sparstrumpf Bank in der Innenstadt sowie Pillepalle Pharma und Dauerglotz Streaming im Technologiepark. Such mal nach dem Sofa auf dem Dach.' },
      { title: 'Was ihnen wichtig ist', text: 'Die Bank prüft alles doppelt und wird schnell nervös. Bei Pillepalle zählt der Datenschutz, ohne das passende Firmenzertifikat geht nichts. Dauerglotz meldet sich abends zur besten Sendezeit und hat es dann eilig, zahlt dafür aber gut.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.21',
    date: '2026-12-26',
    title: 'Space-Z sucht IT-Partner',
    features: [
      { title: 'Der Raumhafen wird Kunde', text: 'Bisher konntest du bei Space-Z nur zuschauen, jetzt kannst du dort arbeiten: Startkontrolle, Antennennetz und Bordnetz wollen betreut werden. Das ist der anspruchsvollste Kunde im Spiel und etwas für sehr große Firmen mit ISO 27001.' },
      { title: 'Dein Logo fliegt mit', text: 'Hast du den Wartungsvertrag, trägt die Rakete deine Firmenfarbe und dein Logo. Zu jeder vollen Stunde, und alle sehen es. Mehr Reichweite bekommt Werbung nicht.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.20',
    date: '2026-12-26',
    title: 'Große Namen in Salzhafen',
    features: [
      { title: 'Vier Konzerne am Hafen', text: 'Salzhafen bekommt eigene Großkunden: die Reederei Kistenkönig, die Windkraft-Leute von Böenwerk, die Fischfabrik von Kapitän Krabbe und das uralte Handelshaus Pfeffersack. Jeder hat ein eigenes Gebäude, das du schon von weitem erkennst. Der Fisch auf dem Dach ist Absicht.' },
      { title: 'Jeder tickt anders', text: 'Die Reederei hat es bei Einsätzen vor Ort besonders eilig, zu den Windrädern geht es mit dem Boot, und in der Fischfabrik freut man sich über Software für Lager und Produktion. Was wem wichtig ist, steht beim Kunden. Als Eintrittskarte zählen Referenzen aus dem Grachtenviertel.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.19',
    date: '2026-12-25',
    title: 'Servicedesk ohne Panikmache',
    features: [],
    fixes: [
      'Unter Kunden stand manchmal, dein Team komme locker hinterher, und gleich darunter, du bräuchtest viel mehr Leute am Servicedesk. Die Empfehlung kommt jetzt nur noch, wenn dein Team überlastet ist und Tickets auf jemanden warten, und sie nennt eine realistische Zahl.',
    ],
  },
  {
    version: '2.0.18',
    date: '2026-12-25',
    title: 'Straße ohne Ritze',
    features: [],
    fixes: [
      'In der Straße zu Space-Z klaffte ein schmaler Spalt, durch den die Wiese schaute. Der ist zu, und die Übergänge der anderen Landstraßen sind jetzt auch sauber.',
    ],
  },
  {
    version: '2.0.17',
    date: '2026-12-25',
    title: 'Schilder ohne Emojis',
    features: [],
    fixes: [
      'Auf den Namensschildern der Firmen stehen die Wochentitel und der Pokal jetzt als eigene Symbole, auf der Karte und am Infoscreen. Dort hatten sich die letzten Emojis versteckt, ausgerechnet auf dem größten Bildschirm.',
    ],
  },
  {
    version: '2.0.16',
    date: '2026-12-25',
    title: 'Regler mit Griff',
    features: [],
    fixes: [
      'Die Regler für Preise und Lautstärke zeichne ich jetzt selbst, damit sie in jedem Browser gleich aussehen: schmale Spur, bis zum weißen Griff in deiner Firmenfarbe gefüllt. In Opera konnte der Griff fehlen, da war beim Preis etwas Fingerspitzengefühl gefragt.',
    ],
  },
  {
    version: '2.0.15',
    date: '2026-12-25',
    title: 'Riesenrad mit Bodenhaftung',
    features: [],
    fixes: [
      'Das Riesenrad in Salzhafen hat jetzt feste Stützen, durchgehende Speichen und einen runden Reifen. Vorher schwebte es ein wenig, der TÜV war nicht begeistert.',
    ],
  },
  {
    version: '2.0.14',
    date: '2026-12-24',
    title: 'Zwei Städte, neu gezeichnet',
    intro: 'Von oben sahen meine Städte aus wie mit dem Lineal gezogen. Waren sie auch.',
    features: [
      { title: 'Salzhafen ist kein Quadrat mehr', text: 'Die Hafenstadt hat einen ganz neuen Grundriss: eine zerklüftete Küste mit Landzungen, gebogene Kanäle, Strände, Parks und einen Marktplatz mit Brunnen. Stand dort etwas, wo jetzt Wasser oder Straße ist, ist es auf einen freien Platz im selben Stadtteil umgezogen. Die Umzugskisten habe ich getragen.' },
      { title: 'Funkelfurt ohne Schachbrett', text: 'Das Straßennetz ist neu und ruhiger: wenige Hauptstraßen, dazwischen verschieden lange Nebenstraßen mit runden Kurven. Im Osten wächst ein Wohnviertel aus der Stadt heraus, im Süden und Westen laufen Straßen weiter ins Grüne. Deine Firma und deine Kunden stehen dort, wo sie immer standen.' },
      { title: 'Aus Salzhaven wird Salzhafen', text: 'Eine Hafenstadt darf auch wie ein Hafen geschrieben werden.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.13',
    date: '2026-12-24',
    title: 'Space-Z mit Anzeigetafel',
    features: [
      { title: 'Countdown an der Montagehalle', text: 'Die Zeit bis zum nächsten Start steht jetzt groß auf zwei Tafeln an der Halle statt als Schrift in der Luft. Gestartet wird zu jeder vollen Stunde, damit eine Rakete auch etwas Besonderes bleibt.' },
    ],
    fixes: [
      'Die Straße zu Space-Z schließt am Dorf und am Tor sauber an, und ihre Kurven sind rund.',
    ],
  },
  {
    version: '2.0.12',
    date: '2026-12-24',
    title: 'Fairer Start, weniger Marathon',
    features: [
      { title: 'Dein guter Name zahlt sich aus', text: 'Ab Stufe 61 legen Kunden bei Projekten etwas auf deinen Preis drauf, mit jeder Stufe ein bisschen mehr. So merkst du auch weit oben, dass es vorangeht, ohne dass du den anderen gleich davonfliegst.' },
      { title: 'Ganz nach oben in vernünftiger Zeit', text: 'Für die Stufen über 70 brauchst du weniger Firmenwert als bisher. Ich habe nachgerechnet, und der alte Weg hätte eher für deine Enkel gepasst.' },
      { title: 'Kleine Firmen kommen besser voran', text: 'Neben einer viel größeren Firma gewinnst du Wartungskunden jetzt leichter für dich. Außerdem brauchst du für die Stufen 31 bis 40 nur noch halb so viele Wartungsverträge. Wer später einsteigt, bleibt dort nicht mehr hängen.' },
      { title: 'Mehr Geduld mit Neulingen', text: 'Kunden, die am Anfang direkt bei dir anfragen, warten jetzt deutlich länger auf dein Angebot. Du musst also nicht mehr alle zwei Stunden reinschauen. Hast du geboten, sagen sie dafür schnell Bescheid.' },
    ],
    fixes: [
      'Bei der Rückzahlung für alte KI-Käufe zählt jetzt mit, was deine KI damit schon verdient hat. Sonst hätten ein paar Firmen auf einen Schlag uneinholbar viel Geld gehabt.',
    ],
  },
  {
    version: '2.0.11',
    date: '2026-12-24',
    title: 'Ankündigungen bleiben stehen',
    features: [],
    fixes: [
      'Ankündigungen der Stadtverwaltung bleiben jetzt so lange offen, bis du „Alles klar“ drückst. Bisher waren sie nach dem Neuladen der Seite einfach weg, auch wenn du sie noch gar nicht gelesen hattest.',
    ],
  },
  {
    version: '2.0.10',
    date: '2026-12-24',
    title: 'Space-Z hebt ab',
    features: [
      { title: 'Ein Raumhafen am Meer', text: 'Westlich von Funkelfurt steht jetzt Space-Z, mit zwei Startrampen, Montagehalle, Kontrollzentrum und großen Antennen. Von weit oben tippst du auf das Schild und fliegst hin.' },
      { title: 'Raketenstarts zum Zuschauen', text: 'Alle paar Minuten rollt eine Rakete zur Rampe und startet ins All, für alle zur selben Zeit. Der Countdown steht unter dem Schild. Mitfliegen kannst du noch nicht, ich musste auch am Boden bleiben.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.9',
    date: '2026-12-24',
    title: 'Planet ohne Bauzäune',
    features: [],
    fixes: [
      'Die gestrichelten Rahmen mit „noch unbebaut“ sind vom Planeten verschwunden. Dort wächst jetzt ganz normale Landschaft, bis mir etwas Gutes dafür einfällt.',
    ],
  },
  {
    version: '2.0.8',
    date: '2026-12-24',
    title: 'Ausgebüxte Emojis',
    features: [],
    fixes: [
      'Beim Knopf für die Firmenstufen, in der Stufenliste und beim Vergleichen von Bewerbern waren noch Emojis zu sehen. Dort sind jetzt die gleichen Symbole wie überall sonst.',
    ],
  },
  {
    version: '2.0.7',
    date: '2026-12-24',
    title: '100 Firmenstufen',
    features: [
      {
        title: 'Von Stufe 1 bis Stufe 100',
        text: 'Statt zehn großer Sprünge gibt es jetzt 100 kleinere Stufen. Stadtteile, Leistungen, Gebäude und alles andere habe ich darüber verteilt, damit öfter etwas Neues dazukommt. Deine Firma steht jetzt auf dem Zehnfachen ihrer alten Stufe, aus Stufe 4 wird also 40, und behält alles, was sie schon hat.',
      },
      {
        title: 'Der Weg nach oben',
        text: 'Im Bereich Firma klappst du mit „Alle Stufen und was sie bringen“ den ganzen Weg auf. Da siehst du, wo du stehst, was als Nächstes kommt und was du dafür brauchst. Ja, ich habe alle 100 Stufen einzeln sortiert.',
      },
    ],
    fixes: [],
  },
  {
    version: '2.0.6',
    date: '2026-12-24',
    title: 'Glasfaser unter der Erde',
    features: [
      { title: 'Schönere Baustellen', text: 'Legst du Glasfaser in ein Dorf, zieht jetzt eine richtige Baustelle die Straße entlang: Der Bagger gräbt, das Rohr kommt in den Graben, und dahinter wächst wieder Gras. Ist alles fertig, liegt die Leitung unter der Erde, wo sie hingehört. Am Ortseingang steht dann ein Verteilerkasten in der Farbe der Firma, die gebaut hat.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.5',
    date: '2026-12-24',
    title: 'Überall ganz nah ran',
    features: [
      { title: 'Nah heranzoomen, wo du willst', text: 'Bisher ging das nur in den Städten und an der Landstraße. Jetzt kommst du überall auf dem Planeten so nah heran, auch an das kleinste Dorf, an Berggipfel und an die Eisinseln. Ja, man kann jetzt Kühe zählen.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.4',
    date: '2026-12-24',
    title: 'Echte Inseln am Nord- und Südpol',
    features: [
      { title: 'Zwei Eisinseln', text: 'Die weißen Flecken an den Polen haben mir selbst nicht gefallen, sie sind weg. Jetzt liegt an jedem Pol eine Eisinsel mit eigener Küste, Gletschern und Bergen, und im Meer ringsum treiben Eisschollen und Eisberge. Die Schiffe fahren brav außen herum, ich habe da mal einen Film gesehen.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.3',
    date: '2026-12-24',
    title: 'Salzhafen ist gewachsen',
    intro: 'Neben Funkelfurt sah Salzhafen ein bisschen nach Modelleisenbahn aus. Also habe ich noch einmal nachgemessen.',
    features: [
      { title: 'Häuser in der richtigen Größe', text: 'Grachtenhäuser, Speicher und Fischerhütten in Salzhafen sind jetzt so groß wie die Häuser in Funkelfurt. Auch in den Dörfern habe ich nachgebessert. Deine Kunden bleiben, wo sie sind, nur den Kopf stößt sich an der Haustür keiner mehr.' },
    ],
    fixes: [
      'Die Container im Hafen sind wieder bunt und gestapelt. Zwischendurch waren alle rot und lagen nebeneinander.',
      'In den Dörfern an der Landstraße steht kein Bauernhof mehr halb in der Kirche.',
    ],
  },
  {
    version: '2.0.2',
    date: '2026-12-24',
    title: 'Aufträge bleiben das Hauptgeschäft',
    features: [
      { title: 'KI ist jetzt ein Zubrot', text: 'Bisher hat die eigene KI bei großen Firmen so viel Geld gedruckt, dass du deine Kunden eigentlich hättest vergessen können. Das wollte ich nicht. Jetzt verdienst du auch ganz oben das meiste mit Aufträgen, Wartung und Managed Services, und die KI kommt als gutes Nebengeschäft dazu.' },
      { title: 'GPUs und Forschung viel günstiger', text: 'Passend dazu kosten GPU-Cluster, Trainingsracks, Modelle und Weiterbildungen nur noch einen Bruchteil. Hast du schon zum alten Preis gekauft, bekommst du den Unterschied automatisch zurück. Die Quittung brauche ich nicht.' },
      { title: 'Ganz nach oben mit weniger Firmenwert', text: 'Weil die KI keine Millionen mehr abwirft, habe ich den nötigen Firmenwert für die höchsten Firmenstufen gesenkt. Der Ruf dafür bleibt gleich.' },
    ],
    fixes: [],
  },
  {
    version: '2.0.1',
    date: '2026-12-24',
    title: 'Nichts mehr verpassen',
    features: [],
    fixes: [
      'Nach einem Update zeigt dir das Neuigkeiten-Fenster jetzt alles, was seit deinem letzten Besuch dazugekommen ist. Bisher war nach drei Versionen Schluss, dabei baue ich schneller, als mancher Urlaub dauert.',
    ],
  },
  {
    version: '2.0.0',
    date: '2026-12-23',
    title: 'Byte City liegt jetzt auf einem Planeten',
    intro: 'Eigentlich wollte ich nur den Kartenrand etwas schöner machen. Jetzt gibt es einen ganzen Planeten. Ich baue Byte City allein, deshalb freue ich mich über jeden, der sich die neue Welt anschaut. Und falls irgendwo ein Baum im Meer steht: Sag mir über „Fehler melden“ Bescheid.',
    features: [
      { title: 'Ein ganzer Planet', text: 'Ich habe deiner Stadt eine Weltkugel gebaut, mit Küsten, Wäldern und Bergen. Zoome heraus, bis du sie ganz siehst, und drehe sie mit dem Finger oder der Maus in jede Richtung. Der Knopf „Alles“ zeigt die ganze Stadt, ein zweiter Druck den ganzen Planeten. Flache-Erde-Fans müssen jetzt leider stark sein.' },
      { title: 'Tag und Nacht aus dem All', text: 'Von weit oben siehst du, wo gerade Tag und wo Nacht ist. Auf der dunklen Seite leuchten die Fenster und Laternen deiner Stadt, und Wolken ziehen über Land und Meer. Wer da nachts noch Licht hat, arbeitet vermutlich in der IT.' },
      { title: 'Sonne, Mond und Sterne', text: 'Hinter dem Planeten findest du jetzt Sonne, Mond und einen Sternenhimmel mit Milchstraße. Drehst du den Planeten, wandern sie aus dem Bild und wieder hinein. Der Mond nimmt über vier Spielwochen zu und wieder ab, ganz ohne Diät.' },
      { title: 'Neuer Anmeldebildschirm', text: 'Hinter der Anmeldung dreht sich jetzt ein Planet mit Wolken, leuchtenden Städten und Datenleitungen von Stadt zu Stadt. Falls dir dein Passwort gerade nicht einfällt, hast du wenigstens etwas zum Anschauen.' },
      { title: 'Orte mit eigenen Namen', text: 'Das Spiel heißt weiter Byte City, deine Stadt darin habe ich Funkelfurt getauft. Auch die Hafenstadt und alle Dörfer haben eigene Namen, und die Zeitung erscheint als Funkelfurter Bote.' },
      { title: 'Neues Logo', text: 'Ich habe Byte City ein neues Logo spendiert: der Schriftzug vor dem Planeten, mit leuchtenden Fenstern in den Buchstaben. Du siehst es bei der Anmeldung, oben links im Spiel und im Browser-Tab.' },
      { title: 'Salzhafen, die Stadt am Meer', text: 'Südlich von Funkelfurt liegt jetzt eine Hafenstadt mit Grachten, Speichern, Leuchtturm und Riesenrad. Ab Firmenstufe 4 warten dort eigene Kunden auf dich, vom Käsekontor bis zum Containerterminal. Auch Käse braucht schließlich ein Backup. Der Knopf ⚓ auf der Karte bringt dich hin.' },
      { title: 'Landstraße und Dörfer', text: 'Eine befahrene Landstraße verbindet beide Städte, auch deine Firmenwagen sind darauf unterwegs. Und überall auf dem Planeten habe ich kleine Dörfer verteilt, mit Kirche, Höfen und Feldern.' },
      { title: 'Kunden in den Dörfern', text: 'In sechs Dörfern rund um Funkelfurt gibt es jetzt Kunden für dich: Höfe, Werkstätten, Läden und Praxen. Die Anfahrt dauert länger als in der Stadt, dafür zahlen sie mehr. „Haben Sie es schon mal aus- und wieder eingeschaltet?“ gilt auch auf dem Land.' },
      { title: 'Glasfaser verlegen', text: 'Bevor ein Dorf anfragt, braucht es eine Leitung. Lege sie unter Firma selbst oder warte, bis es eine andere Firma tut. Auf der Karte siehst du den Bagger arbeiten und das Kabel an der Straße entlang wachsen. Im Spiel geht der Ausbau sogar voran.' },
      { title: 'Neuer Schwerpunkt Internetanbieter', text: 'Werde selbst zum Internetanbieter, mit eigenen Zertifikaten und neuen Aufträgen, auch in der Stadt: Internetanschlüsse, Hausnetze, Richtfunk und Standleitungen. Keine Lust darauf? Dann spielst du einfach weiter wie bisher.' },
      { title: 'Unterwegs auf dem Planeten', text: 'Ein leerer Himmel war mir zu langweilig. Jetzt fliegen Flugzeuge um die Welt, Containerschiffe fahren von Salzhafen übers Meer, und Heißluftballons treiben über das Land. Mit etwas Glück entdeckst du auch Wale, Zugvögel und Rehe. IT-Support brauchen die zum Glück nicht.' },
      { title: 'Gute Leute sind schnell weg', text: 'Wird ein Bewerber eingestellt, rückt nicht mehr sofort jemand Neues nach. Bis der Platz wieder besetzt ist, kann es eine Weile dauern. Schau also öfter mal vorbei und warte nicht zu lange, wenn dir jemand gefällt. Fachkräftemangel, jetzt auch in Funkelfurt.' },
      { title: 'Platz für später', text: 'Ich habe auf dem Planeten schon Flächen abgesteckt, auf denen noch nichts gebaut ist. In Funkelfurt ändert sich für deine Firma nichts: Alle Kunden, Straßen und Firmen stehen da, wo sie vorher waren.' },
    ],
    fixes: [
      'Zufriedene Wartungskunden bleiben jetzt meistens bei dir, auch wenn eine andere Firma dort einen Auftrag erledigt. Komplettkunden behältst du dann mit allen Diensten, solange sie nicht unzufrieden sind.',
      'Wechselt ein Kunde doch, bekommst du alles in einer Meldung: warum er geht und welche Dienste er mitnimmt. Schlussmachen per Einzelnachricht ist damit vorbei.',
      'Beim Herauszoomen tauchen keine Bäume mehr plötzlich auf, und die Karte läuft flüssiger.',
    ],
  },
  {
    version: '1.8.3',
    date: '2026-12-23',
    title: 'Mehr Auswahl bei den Bewerbern',
    features: [
      { title: 'Mehr Bewerber, besser sortiert', text: 'Auf dem Arbeitsmarkt suchen jetzt deutlich mehr Leute eine Stelle, und keine Sparte kommt mehr zu kurz. Die Liste ist nach Sparten gruppiert: Tippe zum Beispiel auf Vertrieb, und du siehst nur die Leute, die du suchst.' },
    ],
    fixes: [],
  },
  {
    version: '1.8.2',
    date: '2026-12-23',
    title: 'Mehr Kunden aus einer Hand',
    features: [
      { title: 'Alles aus einer Hand für mehrere Kunden', text: 'Du kannst jetzt mehreren Kunden gleichzeitig anbieten, alle Dienste zu dir zu holen, und musst nicht mehr auf die Antwort oder den Umstieg beim letzten warten. Achte nur darauf, dass dein Team die Arbeit schafft, wenn mehrere auf einmal zusagen.' },
      { title: 'Schafft dein Team das?', text: 'Bevor du ein Angebot abgibst, siehst du jetzt, ob dein Team den Auftrag voraussichtlich rechtzeitig schafft. Laufende Projekte und deine anderen offenen Angebote sind mit eingerechnet. Bieten darfst du trotzdem immer.' },
      { title: 'Mehr Durchblick beim Wachsen', text: 'Unter Kunden steht jetzt, wie viele Leute am Servicedesk zu deinen Wartungskunden passen, bevor Tickets liegen bleiben. Unter Firma siehst du schon vor dem Aufstieg, wo kleine Aufträge künftig an kleinere Firmen gehen.' },
    ],
    fixes: [],
  },
  {
    version: '1.8.1',
    date: '2026-12-23',
    title: 'Leben im Tierpark',
    features: [
      { title: 'Im Tierpark ist was los', text: 'Nicht mehr nur der Dino ist unterwegs: Elefanten trinken am Wasser und recken den Rüssel, Giraffen zupfen am Baum, und die Pinguine watscheln ins Becken. Ist es zugefroren, rutschen sie auf dem Bauch darüber. Dazu schlendern Besucher über die Wege, und der kleine Vulkan raucht.' },
    ],
    fixes: [
      'Der Dino und alle anderen Tiere auf der Karte werden im Winter nicht mehr eingeschneit.',
    ],
  },
  {
    version: '1.8.0',
    date: '2026-12-22',
    title: 'Dein KI-Labor, Rechenzentren und Ausbildung',
    features: [
      { title: 'Drei neue Firmenstufen', text: 'Mit genug Ruf und Firmenwert steigst du vom Digitalkonzern über Technologiekonzern und Global Player bis zum Tech-Imperium auf. Jede Stufe bringt ein Abzeichen und erhöht die Budgetgrenze für automatische Angebote. Auch dein Kreditrahmen und die Geldstrafe für entdeckte Hackerangriffe steigen.' },
      { title: 'Dein eigenes KI-Labor', text: 'Ab Firmenstufe 8 baust du im Rechenzentrum einen GPU-Cluster auf und entwickelst dein eigenes KI-Modell. Gib ihm einen Namen, wähle ein Hauptfach und triff im Training knifflige Entscheidungen. Auf der Stadtkarte wächst dein Rechenzentrum mit.' },
      { title: 'Ein Modell, viele Talente', text: 'Trainiere dein Modell in zwölf Fächern weiter, so tief du willst, oder nutze es als Basis für die nächste Generation. Jedes Fach hilft deiner Firma auf eigene Weise, zum Beispiel bei Tickets, Projekten oder im Einkauf.' },
      { title: 'KI im Einsatz', text: 'Biete deine KI öffentlich an, verkaufe Firmenlizenzen oder setze sie im eigenen Betrieb ein. Dazu kommen Soforttests, besser bezahlte längere Praxiseinsätze und Anfragen aus dem Kundenalltag, die dir eine Entscheidung abverlangen.' },
      { title: 'Wenn die Server stillstehen', text: 'Dein Rechenzentrum kann jetzt ausfallen, durch Technik, Überlast oder Angriffe. Ruf den Notdienst, wähle eine passende Betriebsart oder richte einen Ausweichstandort ein, der bei Störungen einspringt.' },
      { title: 'Alles aus einer Hand', text: 'Laufen bei deinem Wartungskunden noch Dienste bei der Konkurrenz? Biete ihm an, alles auf einmal zu dir zu holen. Wer alles bei dir hat, wird Komplettkunde: schneller zufrieden und schwerer abzuwerben. Will dir jemand so Kunden abnehmen, kannst du mit Rabatt oder einem Besuch gegenhalten.' },
      { title: 'Zwei Produkte, ein Team', text: 'Hast du zwei eigene Produkte, kannst du sie verknüpfen. Zufriedene Nutzer nehmen das zweite als Zusatzmodul dazu, zahlen dafür extra und bleiben dir eher treu.' },
      { title: 'Mehr Möglichkeiten für dein eigenes Produkt', text: 'Zwei neue Produktideen: eine Software für Lager und Produktion und eine Kurs- und Ticketbuchung. Biete dein Produkt als Basis und Profi an, und wirb dafür im Netz, im Byte-City-Boten oder auf der Messe.' },
      { title: 'Software-Pflege und Folgeaufträge', text: 'Nach einem Software-Auftrag kannst du dem Kunden die Pflege als laufenden Dienst anbieten. Zufriedene Kunden kommen später mit dem nächsten Wunsch zuerst zu dir: Aus der Webseite wird ein Shop, aus dem Shop eine App.' },
      { title: 'Mittelstandspartner', text: 'Neues Siegel ab Stufe 2, nur für kleine Firmen: Kleine Kunden wie Bäckereien, Handwerker und Praxen wählen dich damit lieber und bleiben dir eher treu. Wächst deine Firma über acht eigene Leute hinaus, ist das Siegel weg.' },
      { title: 'Ausbildungsbetrieb und Azubis', text: 'Mit dem neuen Firmenzertifikat Ausbildungsbetrieb bildest du Azubis aus. Sie kosten wenig und können anfangs kaum etwas, lernen aber viel schneller und bleiben nach der Ausbildung als Fachkraft bei dir. Ideal, wenn das Geld knapp ist.' },
      { title: 'BSI IT-Grundschutz und Green IT', text: 'Zwei neue Firmenzertifikate ab Stufe 3: Mit BSI IT-Grundschutz wählen dich Schulen, das Rathaus und städtische Betriebe lieber. Green IT macht dein Rechenzentrum günstiger, und nachhaltige Betriebe wie Bioläden und Solarfirmen bevorzugen dich.' },
      { title: 'Sechs neue Zertifikate für dein Team', text: 'Neu sind Kassen- und Zahlungssysteme, Video- und Zutrittstechnik, Mobile-Geräte-Spezialist und der Trainer-Schein für Kundenschulungen. Vertriebler können jetzt den Vertriebs-Profi machen und überzeugen damit mehr Kunden. Für Entwickler gibt es nach Sichere Entwicklung den Software-Architekten: Große Software-Aufträge gelingen besser, und am eigenen Produkt geht es schneller voran.' },
    ],
    fixes: [
      'Kunden schreiben jetzt deutlich mehr Aufträge aus. Je mehr Firmen in der Stadt aktiv sind, desto mehr gibt es zu tun.',
      'Leihkräfte der Zeitarbeit brauchen keinen Platz im Büro mehr. So hilft die Zeitarbeit auch dann, wenn dein Büro voll ist, und Leihkräfte blockieren keine Plätze für eigene Leute.',
    ],
  },
  {
    version: '1.7.3',
    date: '2026-12-21',
    title: 'Kleine Verbesserungen',
    features: [
      { title: 'Trainings sichtbar', text: 'Abgeschlossene Trainings wie Sorgfalts-, Code-Review- oder Zeitmanagement-Training und die Bindungsvereinbarung stehen jetzt als Plakette bei der Person, wie die Zertifikate.' },
    ],
    fixes: [
      'Zeitarbeit: Ist das Ausleihen gerade nicht möglich, steht jetzt der Grund unter dem Angebot. Mit Softwarebude ist außerdem immer ein Entwickler im Angebot. Die Dauer wählst du jetzt mit einem Tipp und siehst gleich, was es zusammen kostet.',
    ],
  },
  {
    version: '1.7.2',
    date: '2026-12-21',
    title: 'Kleine Verbesserungen',
    features: [
      { title: 'Zeitmanagement-Training', text: 'Gemütliche Leute im Team können jetzt ein Zeitmanagement-Training machen. Danach packen sie die Dinge spürbar zügiger an, ganz so flott wie die anderen werden sie aber nicht.' },
      { title: 'Zeitarbeit', text: 'Ab Stufe 2 kannst du dir im Bereich Team für ein paar Spieltage eine Fachkraft ausleihen. Sie ist teurer als eigenes Personal, aber sofort einsatzbereit, und du kannst sie jederzeit ohne Abfindung zurückgeben. Gut für kurze Engpässe. Leihkräfte lernen bei dir nichts dazu und zählen nicht, wenn ein Kunde eine Mindestzahl an Leuten verlangt.' },
      { title: 'Aufgeräumter Team-Bereich', text: 'Ab sechs Leuten ist dein Team nach Sparten gruppiert, mit einer Kurzinfo, wer frei, in der Schulung oder unzufrieden ist. Filter oben zeigen dir zum Beispiel nur freie oder unzufriedene Leute. Neu ist auch der Bereich Weiterbildung: Dort siehst du auf einen Blick, wer gerade lernt, was vorgemerkt ist, wer eine Stufe steigen kann, welche Zertifikate fehlen und welche Trainings sich lohnen.' },
      { title: 'Rückkehrer mit zweiter Chance', text: 'Wer sich wieder bei dir bewirbt, hat sich manchmal in der Zwischenzeit gebessert oder weitergebildet: ein Training gegen die alte Schwäche, eine Stufe mehr oder ein neues Zertifikat. Was sich getan hat, steht auf der Bewerberkarte.' },
    ],
    fixes: [
      'Vertriebler und Servicedesk-Leute werden jetzt auch durch Kundenbesuche und Tickets eingearbeitet. Bisher zählte nur Projektarbeit, deshalb zeigte sich ihre echte Stufe nie und Schulungen blieben gesperrt.',
      'Rückkehrer zeigen auf der Bewerberkarte jetzt, welche Trainings sie bei dir schon hatten.',
      'Bewertungen mit halben Sternen zeigen jetzt einen halb gefüllten Stern statt eines „½“.',
      'Solange jemand in der Schulung ist, sind Entlassen und das Vormerken der nächsten Schulung gesperrt und ausgegraut.',
    ],
  },
  {
    version: '1.7.1',
    date: '2026-12-20',
    title: 'Kleine Verbesserungen',
    features: [
      { title: 'Bindungsvereinbarung für Plaudertaschen', text: 'Plaudertaschen lassen sich leichter abwerben. Mit einer Bindungsvereinbarung sind sie so treu wie alle anderen. Dafür haben sie jetzt auch eine gute Seite: Als Vertriebler sind sie gut vernetzt und besuchen mehr Kunden.' },
      { title: 'Trainings vormerken', text: 'Sorgfaltstraining und Code-Review-Training kannst du jetzt auch vormerken, wenn die Person gerade beschäftigt ist. Das Training startet dann von selbst, sobald sie Luft hat.' },
    ],
    fixes: [
      'Neue Leute kannst du erst nach der Einarbeitung schulen, wenn ihre echte Stufe bekannt ist. Vorher hätte der Schulungsknopf verraten können, dass jemand schon ganz oben ist.',
    ],
  },
  {
    version: '1.7.0',
    date: '2026-12-20',
    title: 'Projektteams planen',
    features: [
      { title: 'Einbruch', text: 'Beim Angriff knackst du selbst die Sperren. Dein Security-Team erklärt dir den ersten Einbruch und hilft mit Jokern. Achte auf die Spur und zieh dich rechtzeitig zurück.' },
      { title: 'Neue Statusleiste', text: 'Oben siehst du deinen Kontostand und das Tagesergebnis zusammen. Der Ring zeigt, wie viele Wochenziele du geschafft hast. Tippe auf die Firma oder den Kontostand, um direkt zum passenden Bereich zu gelangen.' },
      { title: 'Team per Drag & Drop einteilen', text: 'Öffne ein Projekt und zieh freie Mitarbeiter ins Team. Der Pool zeigt dir zuerst Leute mit passendem Zertifikat. Beim Ziehen siehst du, wie sich die Teamgröße ändert. Du kannst Leute direkt zwischen Projekten verschieben oder zurück in den Pool ziehen.' },
      { title: 'Sorgfaltstraining', text: 'Hat sich jemand im Team als Katastrophe gezeigt, musst du nicht mehr gleich kündigen: Ein Sorgfaltstraining sorgt dafür, dass bei Kunden deutlich seltener etwas schiefgeht. Ein zweites Training hilft noch einmal.' },
      { title: 'Code-Review-Training', text: 'Frickler im Team können jetzt ein Code-Review-Training machen. Danach hinterlassen sie deutlich weniger Baustellen im Code und sind nur noch etwas schneller als andere statt rasend schnell.' },
      { title: 'Datenschutz-geprüft', text: 'Neues Firmenzertifikat ab Stufe 2: Arztpraxen, Kanzleien, Notariate und Steuerberater wählen zertifizierte Firmen lieber und bleiben ihnen eher treu. Dafür braucht jemand im Team das DATEV-Experte- oder das Praxis-IT-Zertifikat.' },
      { title: 'TISAX für die Autoindustrie', text: 'Neues Firmenzertifikat ab Stufe 4: Automobilzulieferer im Industriegebiet arbeiten nur noch mit TISAX-Firmen und zahlen dafür gut, die Volksflitzer Werke ziehen sie etwas vor. Voraussetzung ist ISO 27001. Betreust du einen Zulieferer schon, darfst du den Vertrag weiter verlängern.' },
      { title: 'Überwachungsaudit', text: 'Firmenzertifikate werden jetzt regelmäßig wieder geprüft. Die Auditoren schauen vor allem, ob du Tickets pünktlich erledigst und ob bei Kunden etwas schiefgeht. Fällst du durch, ruht das Zertifikat, bis du eine Nachprüfung bestehst. Wann das nächste Audit ansteht, siehst du beim Zertifikat.' },
    ],
    fixes: [
      'Beim Einbruch sind die Passwortsymbole in der Auswahl, in der Eingabe und in früheren Versuchen gleich groß.',
      'Beim Einbruch bleibt das Fenster von der Einführung bis zum Ergebnis gleich groß. Auf dem Handy nutzt es den ganzen Bildschirm. Das Fenster übernimmt deine Firmenfarbe und den hellen oder dunklen Modus.',
      'Das Firewall-Muster startet erst, wenn du bereit bist. Eine Sekunde nach dem Antippen leuchtet das erste Feld auf.',
      'Auf dem Handy sind Kontostand und Uhrzeit gleichmäßiger verteilt. Stadtmeldungen zeigen zuerst den Titel und die Restzeit. Antippen öffnet die Details.',
      'Wer gerade ein Ticket bearbeitet, wird im Projekt nicht mehr als frei gezählt.',
      'Bei langen Listen bleibt der Projektname beim Scrollen sichtbar.',
      'Wenn du die Projekte erneut öffnest, sind alle Mitarbeiterlisten wieder eingeklappt.',
    ],
  },
  {
    version: '1.6.12',
    date: '2026-12-19',
    title: 'Stufe 7: Digitalkonzern',
    features: [
      { title: 'Neue Firmenstufe: Digitalkonzern', text: 'Über dem IT-Konzern gibt es jetzt noch eine Stufe. Dafür brauchst du noch mehr Ruf und einen deutlich höheren Firmenwert. Was dir noch fehlt, siehst du wie immer im Bereich Firma.' },
      { title: 'Wahrzeichen erst für Digitalkonzerne', text: 'Die großen Wahrzeichen-Aufträge des Rathauses gibt es ab sofort erst auf Stufe 7. Wer schon an einem baut, macht es in Ruhe fertig.' },
    ],
    fixes: [],
  },
  {
    version: '1.6.11',
    date: '2026-12-19',
    title: 'Mehr Chancen für kleinere Firmen',
    features: [
      { title: 'Gewerbesteuer und Wirtschaftsförderung', text: 'Die großen Firmen der Stadt zahlen jetzt Steuer auf hohe Tagesgewinne. Einen Teil davon bekommen Firmen, die weit zurückliegen, als täglichen Zuschuss. Wie hoch er ist, hängt auch von deinem eigenen Umsatz ab, eigene Aufträge bleiben also das Wichtigste. Beides siehst du in den Finanzen.' },
      { title: 'Kein Hacken nach unten', text: 'Viel kleinere Firmen kannst du nicht mehr angreifen. Größere Firmen bleiben angreifbar.' },
    ],
    fixes: [],
  },
  {
    version: '1.6.10',
    date: '2026-12-19',
    title: 'Kleine Verbesserungen',
    features: [],
    fixes: [
      'Aus jeder Sparte steht jetzt wirklich immer jemand unter den Bewerbern. Wird jemand eingestellt, rückt sofort ein Nachfolger nach, auch während eines Fachkräftemangels.',
      'Nach einer Überbrückung der Hausbank bist du nicht mehr gesperrt, bis alles abbezahlt ist. Die Bank gibt nach zwei Spieltagen wieder Gehälter frei, der Rest läuft wie ein normaler Kredit weiter. Zahlst du die Überbrückung vorher zurück, geht es sofort. Wer gerade noch durch eine ältere Überbrückung gesperrt war, kann ab sofort wieder einstellen.',
    ],
  },
  {
    version: '1.6.9',
    date: '2026-12-19',
    title: 'Kleine Verbesserungen',
    features: [],
    fixes: [
      'Nach einer Überbrückung der Hausbank kannst du wieder einstellen, sobald genau diese Überbrückung abbezahlt ist. Bisher musste dafür jeder Kredit bis zum letzten Euro weg sein. Die Bank zahlt die Überbrückung zuerst ab, und unter Chefsachen, Hausbank kannst du sie auch sofort selbst zurückzahlen.',
      'Bei den Bewerbern steht jetzt gleich oben, wenn du gerade niemanden einstellen kannst und warum. Die Knöpfe zum Einstellen sind dann ausgegraut.',
    ],
  },
  {
    version: '1.6.8',
    date: '2026-12-18',
    title: 'Mehr Chancen für kleinere Firmen',
    features: [
      { title: 'Spezialisierung', text: 'Ab Stufe 3 gibst du deiner Firma unter Firma einen Schwerpunkt: Security, Managed Services, Software oder Systemhaus. In deinem Bereich hast du bei Anfragen einen kleinen Vorsprung und dein Team arbeitet dort etwas schneller. Alle anderen Aufträge laufen wie bisher.' },
      { title: 'Aufholen lohnt sich', text: 'Liegt deine Firma weit hinter der größten Firma der Stadt, geben dir Kunden bei Anfragen etwas öfter eine Chance. Je näher du herankommst, desto weniger brauchst du den Rückenwind.' },
      { title: 'Platz in Kleinstadt, Vorstadt und Altstadt', text: 'Große Firmen ab Stufe 5 nehmen dort keine kleineren Aufträge mehr an, so wie es im Dorf schon ab Stufe 3 ist. Damit bleibt für wachsende Firmen mehr Arbeit, um Ruf für den nächsten Aufstieg zu sammeln.' },
      { title: 'Vor dem Einstellen nachrechnen', text: 'Bei jedem Bewerber steht jetzt, wie deine Firma danach pro Tag dasteht und wie lange dein Geld ohne neue Aufträge reichen würde. Mit „Vergleichen“ siehst du bis zu drei Bewerber nebeneinander.' },
      { title: 'Deine Woche auf einen Blick', text: 'Am Ende jeder Spielwoche findest du unter „Neues“ ganz oben eine Kurzfassung: Umsatz, wie sich dein Konto verändert hat, gewonnene Anfragen, Kunden, Team und Wochentitel.' },
      { title: 'Der Byte-City-Bote', text: 'Byte City hat jetzt eine eigene Zeitung. Jeden Morgen bringt sie unter „Neues“, „Zeitung“ die wichtigsten Nachrichten des Vortags, mit Schlagzeile, Rubriken und einem Blick auf die Lage in der Stadt.' },
      { title: 'Zertifikate zählen beim Verteilen', text: 'Die Richtlinie, die Leute auf Projekte verteilt, setzt jetzt die Kolleginnen und Kollegen mit passendem Zertifikat auf die Projekte zu ihrem Thema. Sie werden dafür aufgespart und lösen bei Bedarf Kollegen ohne Zertifikat ab. So lohnt sich jede Schulung auch im Alltag.' },
    ],
    fixes: [
      'Unter den Bewerbern ist jetzt immer jemand aus jeder Sparte, auch aus dem Vertrieb. Wer eingestellt wird oder abspringt, bekommt nach kurzer Zeit einen Nachfolger.',
    ],
  },
  {
    version: '1.6.7',
    date: '2026-12-18',
    title: 'Kleine Verbesserungen',
    features: [
      { title: 'Bewerber sortiert', text: 'Die Bewerber stehen jetzt wie dein Team nach Rollen geordnet, innerhalb einer Rolle die mit dem besten Lebenslauf oben. So findest du schneller, wen du gerade suchst.' },
    ],
    fixes: [
      'Bei Entwicklern ist der Knopf „Einstellen“ jetzt nur noch grün, wenn du auch wirklich Platz für sie hast.',
      'Die Firmenchronik im Profil einer anderen Firma bleibt jetzt offen, bis du sie selbst zuklappst, statt nach ein paar Sekunden von allein zuzugehen.',
    ],
  },
  {
    version: '1.6.6',
    date: '2026-12-18',
    title: 'Ein richtiger Kalender',
    features: [
      { title: 'Firmenlogo oben rechts', text: 'Oben rechts siehst du jetzt das Logo deiner Firma statt des Anfangsbuchstabens. Ein Klick darauf öffnet wie bisher dein Konto.' },
      { title: 'Team sortiert', text: 'Dein Team ist jetzt nach Rollen geordnet, also erst alle Techniker, dann Systemadmins und so weiter. Innerhalb einer Rolle stehen die, die du für die Erfahrensten hältst, oben. So findest du schneller die richtige Person.' },
      { title: 'Kunden sortiert', text: 'Deine Wartungskunden stehen jetzt nach ihrem Betrag pro Tag geordnet, die wichtigsten oben. So siehst du sofort, um wen du dich besonders kümmern solltest.' },
    ],
    fixes: [
      'Oben rechts und im Logbuch steht jetzt ein echtes Datum wie „3. Aug., 14:30“: Der Tag fängt in jedem Monat wieder bei 1 an, statt endlos weiterzuzählen.',
      'Das Fenster mit den Neuigkeiten ist breiter, und der Knopf zum Schließen bleibt unten sichtbar, ohne dass du bis ans Ende scrollen musst.',
    ],
  },
  {
    version: '1.6.5',
    date: '2026-12-18',
    title: 'Ein Assistent, der mitliest',
    features: [
      { title: 'Byte-Assistent kennt deine Firma', text: 'Der Assistent sieht jetzt alles, was du im Spiel siehst: Neues, Team, Projekte, Kunden, Anfragen und Bewerber. Frag ihn zum Beispiel, was in deiner Abwesenheit passiert ist oder warum ein Kunde gegangen ist. Er weiß außerdem mehr über die Zusammenhänge im Spiel.' },
      { title: 'Kleine Aufgaben per Knopf', text: 'Bitte den Assistenten um eine einzelne kleine Sache, etwa ein Angebot abzugeben oder jemanden einzustellen. Er legt dir einen Knopf hin, und erst dein Klick führt es aus.' },
    ],
  },
  {
    version: '1.6.4',
    date: '2026-12-18',
    title: 'Ein Büro für den Vertrieb',
    features: [
      { title: 'Vertriebsbüro zum Ausbauen', text: 'Das Vertriebsbüro steht jetzt unter Firma beim Vertrieb statt bei den Räumen. Es hat eigene Arbeitsplätze nur für den Vertrieb, damit im Büro Platz für Techniker und Co. bleibt. Mit steigender Firmenstufe kannst du es mehrmals ausbauen, für immer mehr Leute im Vertrieb.' },
      { title: 'Vertrieb kümmert sich um die Preise', text: 'Findet ein Kunde deine Wartung zu teuer, senkt dein Vertrieb beim nächsten Besuch den Preis auf das Übliche. Ist sie viel zu günstig, hebt er sie behutsam an. Das kannst du unter Firma beim Vertrieb abschalten.' },
      { title: 'Laufende Kosten', text: 'Dafür kostet das Vertriebsbüro eine kleine Miete pro Tag, die mit jeder Ausbaustufe steigt. Du findest sie auch in den Finanzen. Hattest du schon ein Vertriebsbüro, ist es jetzt die erste Stufe.' },
    ],
    fixes: [
      'Neue Wartungsverträge starten jetzt beim üblichen Preis des Kunden. Bisher hing der Preis am Projekt, kleine Aufträge brachten deshalb viel zu billige Verträge; solche Verträge werden einmal angehoben.',
      'War das Spiel über ein Update hinweg offen, konnte die Liste der Anfragen bei Kunden aus neuen Stadtteilen hängen bleiben. Das Spiel holt sich jetzt sofort die neuen Daten und zeigt die Anfragen weiter an.',
      'Stellte die Richtlinie „Automatisch Bewerber einstellen“ niemanden ein, sah man nicht, warum. Jetzt steht dort, was dein Team schon kostet und was gerade fehlt, zum Beispiel, dass die Gehaltsgrenze für alle zusammen erreicht ist oder kein Platz frei ist.',
    ],
  },
  {
    version: '1.6.3',
    date: '2026-12-18',
    title: 'Servicedesk ehrlich eingeschätzt',
    fixes: [
      'Bei den Kunden stand „Dein Team ist hoffnungslos überlastet“, obwohl kein einziges Ticket offen war, nur weil gerade alle in Projekten saßen. Überlastet ist dein Team jetzt erst, wenn Tickets wirklich auf jemanden warten; sonst steht dort, dass gerade niemand Zeit für Tickets hat.',
      'Solange kein Ticket wartet, besucht dein Vertrieb deine Kunden weiter, und deine Managed Services verlieren keine Zufriedenheit mehr wegen einer Überlastung, die es gar nicht gibt.',
    ],
  },
  {
    version: '1.6.2',
    date: '2026-12-18',
    title: 'Wie ausgelastet ist dein Vertrieb?',
    features: [
      { title: 'Neuer Abschnitt Vertrieb', text: 'Unter Firma hat der Vertrieb jetzt einen eigenen Abschnitt. Ein Balken zeigt, wie viel Arbeit anfällt und wie viel dein Vertrieb schafft: Kundenbesuche, Angebote, Rechnungen und Auftragsplanung. Ist er überlastet, siehst du das sofort und weißt, dass eine weitere Person im Vertrieb hilft.' },
      { title: 'Büroarbeit kostet Zeit', text: 'Rechnungen, Angebote und Planung erledigt der Vertrieb zuerst. Hat er davon viel auf dem Tisch, besucht er deine Kunden seltener.' },
      { title: 'Mehr Überblick unter Firma', text: 'Die Einstellungen für Kundenbesuche und automatisches Bieten stehen jetzt beim Vertrieb. Beim Öffnen sind alle Abschnitte unter Firma zugeklappt.' },
    ],
  },
  {
    version: '1.6.1',
    date: '2026-12-18',
    title: 'Dein Logo an der Fassade',
    features: [
      { title: 'Logo an der Zentrale', text: 'Ab dem Bürohaus hängt dein Logo groß an der Fassade, bei der Firmenzentrale oben am Turm.' },
      { title: 'Breite Logos', text: 'Ist dein Logo deutlich breiter als hoch, steht es auf der Karte und in der Liste der Rivalen ohne Rahmen neben dem Namen und bleibt so gut lesbar.' },
      { title: 'Bleibt bei einer neuen Stadt', text: 'Startet eine neue Welt, behält deine Firma Logo und Slogan. Du musst nichts neu hochladen.' },
    ],
  },
  {
    version: '1.6.0',
    date: '2026-12-18',
    title: 'Dein eigenes Firmenlogo',
    features: [
      { title: 'Eigenes Logo hochladen', text: 'Unter Firma im Profil kannst du jetzt ein eigenes Bild als Logo hochladen, zum Beispiel das Logo deiner echten Firma. Es erscheint überall, wo bisher dein Symbol stand: in der Rangliste, auf der Karte, auf den Firmenwagen und am Infoscreen.' },
      { title: 'Form bleibt wählbar', text: 'Die gewählte Form rahmt dein Bild ein. Gefällt es dir nicht mehr, entfernst du es mit einem Klick und hast wieder dein Symbol.' },
    ],
  },
  {
    version: '1.5.12',
    date: '2026-12-18',
    title: 'Looping und Dino-Gebrüll',
    features: [
      { title: 'Achterbahn mit Looping', text: 'Die Achterbahn im Freizeitpark ist neu gebaut: Kettenlift hoch, Steilkurve hinunter und dann kopfüber durch den Looping. Oben wird sie langsam, unten richtig schnell.' },
      { title: 'Der Dino brüllt', text: 'Tipp auf den Tierpark, dann bleibt der Dino stehen, reckt den Kopf und brüllt. Wer den Ton anhat, hört es auch.' },
    ],
  },
  {
    version: '1.5.11',
    date: '2026-12-18',
    title: 'Konzerne wollen Techniker sehen',
    intro: 'Konzerne sind die größten Kunden der Stadt. Ab jetzt merkt man das auch bei der Arbeit: Sie zahlen deutlich mehr, verlangen dafür aber, dass regelmäßig jemand vorbeikommt.',
    features: [
      { title: 'Vor-Ort-Einsätze', text: 'Wer einen Konzern wartet, bekommt alle paar Tage einen größeren Einsatz, etwa einen Abteilungsumzug oder neue Laptops für die Chefetage. Dafür müssen zwei bis drei Techniker hinfahren. Die Automatik schickt freie Techniker los und holt bei knapper Zeit auch welche von Projekten. Jeder Einsatz wird extra bezahlt.' },
      { title: 'Mehr Geld, weniger Geduld', text: 'Konzerne zahlen für die Wartung fast doppelt so viel wie bisher, auch bei bestehenden Verträgen. Dafür sind sie schneller verärgert, holen früher Vergleichsangebote ein und kündigen eher. Eine Kündigung kostet viel Ruf.' },
      { title: 'Nur mit genug Technikern', text: 'Einen Wartungsvertrag mit einem Konzern bekommst du erst, wenn mindestens drei Techniker im Team sind. Was gerade bei einem Konzern ansteht, siehst du unter Kunden bei den Tickets.' },
    ],
  },
  {
    version: '1.5.10',
    date: '2026-12-18',
    title: 'Tierpark und Freizeitpark',
    intro: 'Im neuen Ausflugsgebiet ist was los: Zwei große Freizeitkunden haben eröffnet, und auf der Karte bewegt sich was.',
    features: [
      { title: 'Tierpark Urzeitwald', text: 'Elefanten, Giraffen, Pinguine und ein Dino, der durch sein Gehege stapft. Der Tierpark fragt nach Online-Tickets, Kameras in den Gehegen, WLAN, einer Software für die Tierpflege und der Überwachung für den Zaun am Dino-Gehege.' },
      { title: 'Freizeitpark Loopingland', text: 'Mit Achterbahn, Riesenrad, Karussell und Freifallturm. Die Achterbahn fährt auf der Karte ihre Runden. Gesucht werden unter anderem ein abgeschottetes Netz für die Fahrgeschäfte, eine Park-App mit Wartezeiten und die Fotostation an der Achterbahn.' },
      { title: 'Erst ab Stufe 4', text: 'Beide arbeiten nur mit großen Systemhäusern ab Stufe 4 zusammen. Ihre Aufträge sind groß und gut bezahlt, und am Wochenende muss alles laufen.' },
    ],
  },
  {
    version: '1.5.9',
    date: '2026-12-18',
    title: 'Die Insel wird größer',
    intro: 'Byte City wächst nach rechts. Neben Innenstadt, Technologiepark und Seeufer gibt es jetzt zwei neue Stadtteile, und alles, was schon da war, bleibt, wo es ist.',
    features: [
      { title: 'Neuer Stadtteil: Altstadt', text: 'Gleich neben der Innenstadt liegen enge Gassen mit Fachwerkhäusern, Gasthäusern, Läden und kleinen Kulturbetrieben. Die Altstadt öffnet sich ab Stufe 2 und achtet auf einen guten Ruf, aber der Preis muss auch passen.' },
      { title: 'Neuer Stadtteil: Ausflugsgebiet', text: 'Unter der Altstadt beginnt viel Grün mit Minigolf, Kletterwald, Freibad und Campingplatz. Hier zählt vor allem, dass am Wochenende alles läuft. Ab Stufe 3 kannst du hier Kunden gewinnen, und es ist noch reichlich Platz frei.' },
    ],
    fixes: ['In Weiler, Vorstadt, Technologiepark, Seeufer und Innenstadt wurden Kunden bisher nie ungeduldig, wenn ein Ticket liegen blieb. Jetzt warten sie dort so lange wie in vergleichbaren Stadtteilen.'],
  },
  {
    version: '1.5.8',
    date: '2026-12-18',
    title: 'Stufe 6: IT-Konzern',
    intro: 'Für alle, die oben angekommen sind, geht es jetzt noch eine Stufe weiter. Mit neuen Bauten, großen Aufträgen der Stadt und einem eigenen Platz auf der Karte.',
    features: [
      { title: 'Neue Firmenstufe 6', text: 'IT-Konzern wirst du mit Ruf 6.000, einem Firmenwert von 3 Millionen Euro, dem Zertifikat ISO 27001 und einem Konzern als Wartungskunden. Was dir noch fehlt, steht wie gewohnt im Bereich Firma. Computer-Firmen bleiben auf Stufe 5.' },
      { title: 'Eigenes Rechenzentrum', text: 'Als IT-Konzern baust du ein Rechenzentrum auf einem eigenen Grundstück. Es kostet viel, macht deine Managed Services aber günstiger im Betrieb und bringt einen neuen Dienst: Hosting im eigenen Rechenzentrum.' },
      { title: 'Das Rathaus schreibt aus', text: 'Byte City hat jetzt ein Rathaus. Ab Stufe 5 und mit ISO 9001 kannst du bei öffentlichen Ausschreibungen mitbieten. Dort gewinnt nicht der beste Eindruck, sondern das günstigste Angebot.' },
      { title: 'Wahrzeichen für die Stadt', text: 'Ab und zu vergibt das Rathaus ein riesiges Vorhaben, etwa einen Funkturm für WLAN auf der ganzen Insel. Nur IT-Konzerne dürfen bieten, und jedes Wahrzeichen gibt es nur einmal. Wer es baut, hat es für immer in seiner Farbe auf der Karte stehen.' },
      { title: 'Neue große Leistungen', text: 'Industrie, Innenstadt und Konzerne fragen jetzt auch nach KI-Einführung, Zero Trust, einem Notfall-Rechenzentrum und KI-Schulungen. Das gibt es nur für IT-Konzerne.' },
      { title: 'Campus gestalten', text: 'Auf dem Campus kannst du ein Solardach, eine Kantine, eine Kita und ein Fitnessstudio bauen. Man sieht sie auf der Karte, und jedes hilft dem Team auf seine Weise ein bisschen.' },
      { title: 'Zwei eigene Produkte', text: 'Als IT-Konzern kannst du das Entwicklerhaus zur Software-Zentrale ausbauen. Dann ist Platz für mehr Entwickler und ein zweites eigenes Produkt für eine andere Zielgruppe.' },
      { title: 'Neue Abzeichen und Ziele', text: 'Für Stufe 6, das Rechenzentrum, einen voll ausgebauten Campus und Wahrzeichen gibt es eigene Abzeichen und passende Ziele.' },
    ],
  },
  {
    version: '1.5.7',
    date: '2026-12-18',
    title: 'Stufe 5 mit Ruf 3.000',
    fixes: ['Für Stufe 5 reicht wieder ein Ruf von 3.000. Den Firmenwert von 1,5 Millionen Euro brauchst du weiterhin.'],
  },
  {
    version: '1.5.6',
    date: '2026-12-18',
    title: 'Neues Gleichgewicht',
    intro: 'Eigene Produkte waren zu einfach eine Gelddruckmaschine, und oben ging es zu schnell. Dieses Update rückt das zurecht.',
    features: [
      { title: 'Faire Preise beim Produktverkauf', text: 'Käufer bieten jetzt etwa so viel, wie dein Produkt in ein paar Wochen Gewinn bringt. Gleich nach Version 1.0 gibt es deutlich weniger, den vollen Preis nach rund zwei Wochen. Wer schnell hintereinander Produkte verkauft, bekommt jedes Mal weniger.' },
      { title: 'Software will gepflegt werden', text: 'Mit der Zeit schleichen sich neue Fehler ein, und liegengebliebene Fehlermeldungen machen die Nutzer unzufrieden. Ohne Entwickler verliert ein Produkt nach und nach seine Kunden. Hosting kostet jetzt einen Teil vom Abopreis, mit Serverraum weniger.' },
      { title: 'Computer-Firmen passen sich an', text: 'Liegen die Computer-Firmen weit hinter den Spielern, legen sie zu. Liegen sie weit vorn, treten sie kürzer und bieten teurer an. So bleiben sie echte Konkurrenz, ohne davonzuziehen.' },
      { title: 'Der Weg nach oben dauert länger', text: 'Für Stufe 4 brauchst du jetzt Ruf 1.500 und 10 Wartungsverträge, für Stufe 5 Ruf 4.000 und einen Firmenwert von 1,5 Millionen Euro. Wer schon so weit ist, behält seine Stufe.' },
    ],
  },
  {
    version: '1.5.5',
    date: '2026-12-18',
    title: 'Updates kommen von selbst',
    features: [
      { title: 'Immer die neueste Version', text: 'Wenn Byte City ein Update bekommt, merkt dein offenes Spiel das jetzt selbst und lädt kurz neu, sobald du gerade nichts tust. Ein Hinweis oben kündigt es an, und mit einem Tipp darauf geht es sofort. Halb getippte Texte gehen dabei nicht verloren: Solange du schreibst, wartet das Spiel, und offene Menüs und eingestellte Regler sind nach dem Neuladen wieder da.' },
    ],
  },
  {
    version: '1.5.4',
    date: '2026-12-18',
    title: 'Der Assistent kennt die Neuigkeiten',
    fixes: [
      'Der Byte-Assistent kennt jetzt auch die Neuigkeiten der letzten Versionen. Frag ihn einfach, was im letzten Update dazukam, und er fasst zusammen, was für deine Firma interessant ist.',
    ],
  },
  {
    version: '1.5.3',
    date: '2026-12-18',
    title: 'Sauberes Eingabefeld beim Assistenten',
    fixes: [
      'Das Eingabefeld des Byte-Assistenten zeigt keine Scrollbalken mehr. Es wächst beim Schreiben mit und scrollt erst bei sehr langen Fragen.',
    ],
  },
  {
    version: '1.5.2',
    date: '2026-12-18',
    title: 'Handbuch auf dem neuesten Stand',
    features: [
      { title: 'Überarbeitetes Handbuch', text: 'Das Handbuch erklärt jetzt alles, was in den letzten Updates dazugekommen ist: den leichteren Start auf Stufe 1, den Vertrieb und seine Richtlinien, die Zertifikate-Übersicht, das Abwerben von Kunden und Mitarbeitern, das Einstellen eigener Produkte und wo du Neuigkeiten findest und Fehler meldest. Davon profitiert auch der Byte-Assistent, der seine Antworten aus dem Handbuch nimmt.' },
    ],
  },
  {
    version: '1.5.1',
    date: '2026-12-18',
    title: 'Assistent im neuen Look',
    fixes: [
      'Der Knopf für den Byte-Assistenten passt jetzt zu den anderen Knöpfen an der Karte und hat ein lila Funkeln als Symbol. Im Chat steht nicht mehr, wie viele Fragen du heute noch hast.',
    ],
  },
  {
    version: '1.5.0',
    date: '2026-12-18',
    title: 'Der Byte-Assistent',
    intro: 'Unten rechts wohnt jetzt ein Assistent, der dir Fragen zum Spiel beantwortet, sofern dein Server ihn eingeschaltet hat.',
    features: [
      { title: 'Fragen stellen, Antworten bekommen', text: 'Tipp auf die Sprechblase unten rechts und frag einfach drauflos, zum Beispiel wie du mehr Aufträge gewinnst oder wofür ein Serverraum gut ist. Der Assistent kennt die Spielregeln und wirft einen Blick auf deine Firma, damit die Tipps zu dir passen.' },
      { title: 'Hier geht\'s lang', text: 'Passt ein Menü zur Antwort, bekommst du gleich einen Knopf dazu. Ein Tipp darauf öffnet den richtigen Bereich, zum Beispiel die Bewerber oder die Richtlinien.' },
      { title: 'Nur fürs Spiel', text: 'Der Assistent hilft nur bei Byte City und kann selbst nichts in deiner Firma tun: Entscheiden und Klicken bleibt deine Sache. Verdecktes wie die wahren Fähigkeiten von Bewerbern kennt er auch nicht. Pro Tag gibt es eine begrenzte Zahl an Fragen.' },
    ],
  },
  {
    version: '1.4.2',
    date: '2026-12-17',
    title: 'Aufgeräumter Bereich Team',
    fixes: [
      'Im Bereich Team sind jetzt alle Abschnitte zugeklappt, auch die Bewerber. So siehst du dein Team auf einen Blick. Ein Tipp aufs Wort „Bewerber“ klappt die Liste auf, und Hinweise wie „Bewerber ansehen“ öffnen sie direkt.',
    ],
  },
  {
    version: '1.4.1',
    date: '2026-12-17',
    title: 'Leichterer Start für neue Firmen',
    intro: 'Auf Stufe 1 war oft zu wenig los, und bis zur nächsten Stufe dauerte es lange. Das ist jetzt deutlich angenehmer.',
    features: [
      { title: 'Aufträge aus der Nachbarschaft', text: 'Solange deine Firma auf Stufe 1 ist, fragen Kunden aus der Gegend regelmäßig direkt bei dir an, immer kleine Aufträge. Mit einem fairen Preis sind sie so gut wie sicher. Damit hast du am Anfang immer etwas zu tun.' },
      { title: 'Schneller auf Stufe 2', text: 'Für Stufe 2 reicht jetzt ein deutlich kleinerer Ruf, und auf Stufe 1 bringt jeder fertige Auftrag mehr Ruf als bisher. Wer am Anfang fleißig ist, steigt nach wenigen Tagen auf.' },
      { title: 'Mehr Zeit und mehr Nachsicht', text: 'Kleine Anfragen im Dorf und im Weiler bleiben länger offen, sodass du sie auch siehst, wenn du nur ab und zu reinschaust. Auf Stufe 1 haben deine Projekte großzügigere Termine, und wird doch mal etwas zu spät fertig, leidet dein Ruf weniger.' },
      { title: 'Weniger Gedränge im Dorf', text: 'Bietet eine Firma auf Stufe 1 mit, halten sich die Computer-Firmen meist heraus. Kleine Aufträge im Weiler sind jetzt wie im Dorf ab Stufe 3 den kleineren Firmen vorbehalten.' },
    ],
  },
  {
    version: '1.4.0',
    date: '2026-12-17',
    title: 'Der Vertrieb ist da',
    features: [
      { title: 'Neue Rolle: Vertrieb', text: 'Unter den Bewerbern gibt es jetzt Leute für den Vertrieb. Sie arbeiten nicht an Projekten oder Tickets, sondern fahren mit dem Firmenwagen zu deinen Wartungskunden und bieten ihnen den Managed Service an, der gerade am besten passt. Wie gut jemand verkauft, merkst du nur an den Ergebnissen.' },
      { title: 'Ein Auge auf die Konkurrenz', text: 'Der Vertrieb hört sich auch in der Stadt um: Ist ein Kunde mit seinem Dienstleister unzufrieden, fährt er hin und macht ein Angebot. Jeder Kunde wird höchstens einmal pro Woche besucht, und hat dein Servicedesk schon genug zu tun, verkauft er deinen Kunden nichts Neues.' },
      { title: 'Automatisch bieten übernimmt der Vertrieb', text: 'Die Richtlinie „Automatisch auf Aufträge bieten“ arbeitet jetzt nur noch, wenn jemand im Vertrieb ist. Du findest alles im Bereich Firma unter Richtlinien im neuen Abschnitt Vertrieb, auch den Preis für die Managed-Services-Angebote. Außerdem kommen deine Angebote mit Vertrieb bei Anfragen ein kleines bisschen besser an.' },
    ],
  },
  {
    version: '1.3.9',
    date: '2026-12-17',
    title: 'Zertifikate im Überblick und Neustart fürs Produkt',
    features: [
      { title: 'Alle Zertifikate auf einen Blick', text: 'Im Bereich Team gibt es jetzt den Abschnitt „Zertifikate im Überblick“. Dort siehst du, wer im Team welches Zertifikat hat, wer gerade dafür lernt und wer es als Nächstes machen könnte. Du kannst die Schulung direkt dort starten. Ist die Person gerade beschäftigt, wird sie vorgemerkt.' },
      { title: 'Was dir entgangen ist', text: 'Ist dir eine Anfrage nur deshalb entgangen, weil im Team ein Zertifikat fehlte, steht das bei diesem Zertifikat. Solche Zertifikate rutschen in der Liste nach oben. Der Vorschlag, wer es machen soll, richtet sich nach Rolle, Vorkenntnissen und danach, wer gerade frei ist.' },
      { title: 'Produkt einstellen', text: 'Dein eigenes Softwareprodukt läuft nicht oder du hast eine bessere Idee? Du kannst es jetzt einstellen oder die Entwicklung abbrechen. Geld gibt es dafür keins, und bisherige Nutzer sind verärgert, aber danach kannst du sofort ein neues Produkt anfangen.' },
    ],
  },
  {
    version: '1.3.8',
    date: '2026-12-16',
    title: 'Mehr Platz oben am Handy',
    fixes: [
      'Am Handy rutschte das geöffnete Fenster in manchen Browsern unter die Kopfzeile, sodass Titel und Schließen-Knopf verdeckt waren. Das Fenster passt jetzt immer unter die Kopfzeile.',
    ],
  },
  {
    version: '1.3.7',
    date: '2026-12-16',
    title: 'Erst überlegen, dann verkaufen',
    features: [
      {
        title: 'Produktverkauf mit Rückfrage',
        text: 'Liegt ein Kaufangebot für dein Produkt vor, fragt das Spiel vor dem Verkauf noch einmal nach. Dort siehst du den Preis und was dir an Abo-Einnahmen verloren geht, und kannst in Ruhe zusagen oder es dir anders überlegen.',
      },
    ],
  },
  {
    version: '1.3.6',
    date: '2026-12-16',
    title: 'Der erste Softwarekunde wartet schon',
    features: [
      {
        title: 'Ein Kunde von Anfang an',
        text: 'Sobald Version 1.0 deines eigenen Produkts erscheint, steigt sofort ein passender Kunde ein. Am liebsten ist das einer deiner Vertragskunden, der schon darauf gewartet hat.',
      },
      {
        title: 'Neu in der Stadt',
        text: 'In den ersten Tagen nach dem Start ist dein Produkt Stadtgespräch, deshalb schauen es sich mehr Kunden an als sonst. Auch der Rummel nach einem erfüllten Kundenwunsch wirkt jetzt etwas stärker.',
      },
    ],
  },
  {
    version: '1.3.5',
    date: '2026-12-16',
    title: 'Mehr Luft bei der Produktauswahl',
    fixes: [
      'Die Auswahl für dein eigenes Produkt und für die Funktion im nächsten Update war sehr eng gesetzt, der Text klebte am Rand. Jetzt hat jede Karte mehr Platz, die gewählte Idee ist farbig umrandet, und bereits vorhandene Konkurrenzprodukte stehen in einer eigenen Zeile.',
    ],
  },
  {
    version: '1.3.4',
    date: '2026-12-16',
    title: 'Zertifikate auf einen Blick',
    features: [
      {
        title: 'Zertifikate-Übersicht im Handbuch',
        text: 'Im Handbuch steht jetzt, welche Rolle welches Zertifikat machen kann und was vorher nötig ist. Auch der Weg zu ISO 27001 ist Schritt für Schritt erklärt: erst Security-Grundlagen, dann das Security-Zertifikat, dann das Audit im Bereich Firma.',
      },
      {
        title: 'Direkt nachschlagen',
        text: 'Fehlt dir für einen Kunden oder ein Audit ein Zertifikat, kannst du auf den Hinweis tippen und landest gleich an der richtigen Stelle im Handbuch.',
      },
    ],
  },
  {
    version: '1.3.3',
    date: '2026-12-16',
    title: 'Bunte Symbole',
    features: [
      {
        title: 'Mehr Farbe bei den Symbolen',
        text: 'Die Symbole in Anfragen, Karten, Meldungen, Handbuch und Fenstern haben jetzt alle eine passende Farbe, das macht das Spiel freundlicher und die Dinge leichter auseinanderzuhalten. Die Leiste links und die Kopfzeile bleiben bewusst schlicht. Im dunklen Design sind die Farben etwas heller, damit alles gut lesbar bleibt.',
      },
    ],
  },
  {
    version: '1.3.2',
    date: '2026-12-16',
    title: 'Ehrlicher Servicedesk',
    fixes: [
      'Bei den Kunden stand manchmal „Dein Team ist hoffnungslos überlastet“, obwohl kaum Tickets offen waren. Die Einschätzung richtet sich jetzt danach, wie viel Ticketarbeit deine Kunden wirklich machen und wer gerade Tickets annehmen kann.',
      'Managed Services verloren an Zufriedenheit, weil dein Team auf dem Papier überlastet war, auch wenn alle Tickets rechtzeitig erledigt wurden. Jetzt sinkt die Zufriedenheit nur noch, wenn dein Servicedesk wirklich nicht hinterherkommt.',
    ],
  },
  {
    version: '1.3.1',
    date: '2026-12-16',
    title: 'Sauberes Bürohaus',
    fixes: [
      'Beim Bürohaus flimmerte das Treppenhaus in Firmenfarbe an der Seitenwand, vor allem beim Bewegen der Karte. Es steht jetzt ein Stück vor der Wand und sieht ruhig aus.',
    ],
  },
  {
    version: '1.3.0',
    date: '2026-12-16',
    title: 'Mehr mitentscheiden bei Projekten',
    features: [
      {
        title: 'Pakete beim Angebot',
        text: 'Bei den meisten Projekten wählst du jetzt, was du anbietest: Basis ist günstig und schnell erledigt, der Kunde ist hinterher aber weniger begeistert. Premium ist der gewohnte Standard. Das Komplettpaket kostet mehr und macht mehr Arbeit, dafür betreust du danach gleich Backup und Monitoring mit. Welches Paket ein Kunde mag, verrät am ehesten sein Charakter.',
      },
      {
        title: 'Entscheidungen während des Projekts',
        text: 'Mitten im Projekt kann jetzt etwas dazwischenkommen: Der Kunde will kurzfristig mehr, der Lieferant bietet bessere Hardware an, jemand aus dem Team entdeckt ein weiteres Problem oder dein Projektleiter will einen Teil an eine Partnerfirma auslagern. Du findest das unter Chefsachen. Entscheidest du nicht, bleibt alles, wie es ist.',
      },
      {
        title: 'Besserer Start für neue Firmen',
        text: 'Kunden geben neuen Firmen jetzt länger eine Chance. Der kleine Vorteil hört nicht mehr nach den ersten Aufträgen schlagartig auf, sondern läuft langsam aus. Und wenn eine neue Firma mitbietet, halten sich die Computer-Firmen meist zurück.',
      },
      {
        title: 'Mehr Aufträge in der offenen Börse',
        text: 'Ist bei einer Firma gerade niemand Passendes frei, wollen Stammkunden oft nicht warten und fragen lieber alle an, statt nur bei ihrem Dienstleister. Das gilt auch für Empfehlungen. So bekommen auch kleinere Firmen öfter etwas ab.',
      },
      {
        title: 'Reviere auch von weitem erkennbar',
        text: 'In der Revier-Ansicht leuchtet die Farbe der betreuenden Firma jetzt ein Stück über das Grundstück hinaus, und die Nadeln über den Kunden sind etwas größer. So siehst du auch weit herausgezoomt auf einen Blick, wem welcher Teil der Stadt gehört.',
      },
      {
        title: 'Neue Firmengebäude',
        text: 'Alle Firmensitze sind neu gebaut und viel detailreicher: von der Garage mit halb offenem Rolltor über das Ladenbüro mit Schaufenstern und das moderne Bürohaus bis zur gläsernen Firmenzentrale und dem Tech-Campus mit Teich und Gründach. Auch Niederlassungen und Entwicklerhäuser sehen neu aus. Deine Firmenfarbe findest du an Tor, Markise, Treppenhaus oder Dachkante, und nachts leuchten die Büros Fenster für Fenster.',
      },
    ],
  },
  {
    version: '1.2.6',
    date: '2026-12-16',
    title: 'Preise bleiben, wo du sie hinstellst',
    fixes: [
      'Wenn du für einen Wartungskunden noch ein Projekt erledigst, bleibt sein Wartungspreis jetzt so, wie du ihn eingestellt hast. Vorher sprang der Preis nach einem großen Projekt manchmal von selbst nach oben, und der Kunde fand ihn plötzlich viel zu teuer.',
      'Neue Wartungsverträge starten nicht mehr deutlich über dem üblichen Preis.',
    ],
  },
  {
    version: '1.2.5',
    date: '2026-12-16',
    title: 'Symbole überall',
    features: [
      {
        title: 'Einheitliche Symbole im ganzen Spiel',
        text: 'Nach Leiste und Kopfzeile haben jetzt auch Anfragen, Dienste, Zertifikate, Abzeichen, Meldungen, das Handbuch, die Kartenknöpfe und die Hinweise auf der Karte schlichte eigene Symbole statt Emojis. Wichtige Dinge sind farbig, etwa Zertifikate, Warnungen oder Geld, der Rest bleibt ruhig. Auch der Infoscreen nutzt die neuen Symbole.',
      },
    ],
  },
  {
    version: '1.2.4',
    date: '2026-12-16',
    title: 'Ruhige Symbole',
    fixes: [
      'Die neuen Symbole in der Kopfzeile und der Leiste blitzen nicht mehr kurz auf, wenn sich zum Beispiel der Kontostand ändert.',
    ],
  },
  {
    version: '1.2.3',
    date: '2026-12-16',
    title: 'Aufgeräumte Gärten',
    fixes: [
      'Neben betreuten Kunden steht kein grauer Kasten mehr im Garten. Die Technik ist dort, wo sie hingehört: im Haus.',
    ],
  },
  {
    version: '1.2.2',
    date: '2026-12-16',
    title: 'Neue Symbole',
    features: [
      {
        title: 'Eigene Symbole in Leiste und Kopfzeile',
        text: 'Die Bereichsleiste und die Kopfzeile mit Geld, Ruf, Team, Verträgen und Uhrzeit haben jetzt schlichte, eigene Symbole statt Emojis. Sie sehen auf jedem Gerät gleich aus, egal ob Windows, Mac oder Handy, und passen sich hellem und dunklem Design an. Die übrigen Stellen im Spiel folgen nach und nach.',
      },
    ],
  },
  {
    version: '1.2.1',
    date: '2026-12-16',
    title: 'Schüssel aufs Dach',
    features: [
      {
        title: 'Satellitenschüssel auf dem Dach',
        text: 'Kunden mit Zusatzdiensten bekommen ihre Satellitenschüssel jetzt aufs Dach montiert, mit Halterung und Empfänger, statt eines kleinen Pilzes im Garten.',
      },
    ],
  },
  {
    version: '1.2.0',
    date: '2026-12-16',
    title: 'Fehler melden',
    features: [
      {
        title: 'Fehler direkt aus dem Spiel melden',
        text: 'Wenn etwas klemmt oder komisch aussieht, kannst du es jetzt sofort melden: über das Zahnrad unten rechts auf der Karte oder im Konto-Fenster unter „Fehler melden“. Schreib einfach kurz, was du gemacht hast und was passiert ist. Die Meldung landet direkt beim Admin, deine Firma und die Spielversion gehen automatisch mit.',
      },
    ],
  },
  {
    version: '1.1.1',
    date: '2026-12-16',
    title: 'Aufgeräumte Karte',
    fixes: [
      'Flache Teile auf Grundstücken wie Wege, Rasen und Paletten flimmern nicht mehr, weil nichts mehr doppelt übereinander liegt.',
      'Die Softwarebude ist jetzt ein richtiger Bürocontainer mit Fenstern, Tür und Rahmen in Firmenfarbe und steht ganz auf dem eigenen Grundstück statt auf dem Gehweg.',
      'Ein Klick auf die Einstellungen zoomt die Karte nicht mehr ganz heraus.',
      'Im Infoscreen zeigt die Uhr die Tageszeit mit einem eigenen Symbol statt eines Emojis.',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-16',
    title: 'Hackerangriffe',
    features: [
      {
        title: 'Die Konkurrenz angreifen',
        text: 'Ab Stufe 2 können deine Security-Leute andere Firmen angreifen: Website verunstalten, Server lahmlegen oder mit einer gefälschten Rechnung Geld abzweigen. Du findest das im Firmenprofil, wenn du eine andere Firma auf der Karte antippst.',
      },
      {
        title: 'Vorsicht, Polizei',
        text: 'Ein Angriff kann scheitern und auffliegen, manchmal erst Stunden später. Dann kommt die Polizei: eine saftige Strafe, viel Ruf weg und die ganze Stadt erfährt davon. Wer gute Security-Leute, Firewall-Wissen oder ISO 27001 hat, ist selbst besser geschützt.',
      },
    ],
  },
  {
    version: '1.0.0',
    date: '2026-12-15',
    title: 'Die Softwaresparte',
    intro: 'Byte City hat jetzt richtige Versionsnummern. Nach jedem Update erfährst du hier kurz, was neu ist. Diesmal ist es eine ganze Menge: Deine Firma kann ab sofort auch Software entwickeln.',
    features: [
      {
        title: 'Softwarebude und Entwickler',
        text: 'Schon ab Firmenstufe 1 kannst du am Firmensitz eine Softwarebude aufstellen. Dort arbeiten Entwickler, eine neue Rolle im Team, an Webseiten, Shops, Apps, Schnittstellen und vielem mehr. Die Software-Aufträge siehst du auch ohne Bude in der Börse, damit du weißt, was dich erwartet.',
      },
      {
        title: 'Ein eigenes Produkt',
        text: 'Ab Stufe 3 wird aus der Bude ein Entwicklerhaus im Technologiepark. Dort entwickelst du ein eigenes Produkt, das alle Kunden der Stadt abonnieren können, auch die der Konkurrenz. Nutzer äußern Wünsche, vergeben Sterne und schreiben Bewertungen. Läuft es gut, bekommst du vielleicht sogar ein Kaufangebot.',
      },
      {
        title: 'Besserer Start für neue Firmen',
        text: 'Neue Firmen bekommen in den ersten Tagen zwei bis drei Direktanfragen, die erste gleich nach der Gründung. Bei einem fairen Preis sagt der erste Kunde sofort zu. Große Firmen ab Stufe 3 nehmen keine kleinen Dorfaufträge mehr an, damit Neulinge dort Luft zum Wachsen haben.',
      },
      {
        title: 'Ankündigungen sieht man jetzt',
        text: 'Nachrichten der Stadtverwaltung erscheinen einmal als Fenster und gehen nicht mehr in den Stadtmeldungen unter.',
      },
    ],
    fixes: [
      'Der Preis eines Wartungsvertrags rutscht nicht mehr von selbst nach oben, wenn ein Kunde wächst oder umzieht. Bisher fanden Kunden ihn dadurch manchmal plötzlich zu teuer.',
      'Auf dem Handy ist die Kundenkarte kompakter, und der Schließen-Knopf bleibt beim Scrollen sichtbar.',
      'Bäume in Parks und Wäldchen wachsen nicht mehr ineinander.',
    ],
  },
];

export const VERSION = RELEASES[0].version;

// Vergleicht zwei Versionsnummern: negativ, wenn a älter ist als b
export function compareVersions(a, b) {
  const p = (v) => String(v || '0').split('.').map((n) => Number(n) || 0);
  const x = p(a), y = p(b);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}

// Was ein Spieler noch nicht bestätigt hat. Ein Release kann viele kleine Versionen enthalten, deshalb liegt die
// Grenze hoch und schützt nur nach sehr langer Pause vor einer endlosen Liste. Wer noch nie etwas bestätigt
// hat, spielt schon länger als es Versionen gibt und sieht die neuesten drei.
export function unseenReleases(seen, max = 25) {
  if (!seen) return RELEASES.slice(0, 3);
  return RELEASES.filter((r) => compareVersions(r.version, seen) > 0).slice(0, max);
}
