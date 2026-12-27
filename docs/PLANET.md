# Byte City auf einem Planeten

Die Stadt liegt auf einer Weltkugel. Man zoomt stufenlos von der Straße bis zur ganzen Kugel und kann sie drehen. Bebaut ist erst ein kleiner Teil, der Rest ist Platz für spätere Updates.

## Dateien (`server/public/js`)

| Datei | Aufgabe |
|---|---|
| `map3d.js` | die Stadtkarte mit allem, was sich bewegt, dazu Kamera, Bedienung und Schilder. Rechnet flach in Kartenfeldern. |
| `kugel.js` | biegt beim Zeichnen alles auf die Kugel und prüft Blickfeld und Horizont |
| `planet.js` | Gelände, Wälder, Eisschollen und Weltraum |
| `planet-licht.js` | Tag und Nacht nach Ort, Lichtpunkte für Fenster und Laternen |
| `port-karte.js` | Grundriss der Hafenstadt Salzhafen und Verlauf der Landstraße, nutzen Server und Karte gemeinsam |
| `port.js` | zeichnet Salzhafen und die Landstraße samt Schiffen, Kränen und Leuchtfeuer |
| `dorf-wege.js` | Grundriss der sechs Dörfer neben der Stadt und ihrer Straßen |
| `dorf-karte.js` | alle 20 Dörfer mit Kunden: Grundstücke und Leitungen, nutzen Server und Karte gemeinsam |
| `dorf-bau.js` | zeichnet diese Dörfer, ihre Felder, die Glasfaser-Baustellen und Verteilerkästen |
| `dorf-strasse.js` | Fahrbahn, Laternen und Schilder aller Landstraßen |
| `umland-karte.js` | Straßennetz zu 14 Dörfern im Umland: Verlauf und Abstand, reine Rechnung, getestet in `test/umland.test.js` |
| `umland.js` | zeichnet dieses Straßennetz mit Bäumen, Schildern und Verkehr |
| `raumfahrt-karte.js` | Raumhafen Space-Z: Grundriss, Zufahrt und Startplan, reine Rechnung, getestet in `test/raumfahrt.test.js` |
| `raumfahrt.js` | zeichnet Space-Z mit Logo, Rampen und Raketenstarts |
| `baustelle.js` | zeichnet die Großbaustelle Ährenfeld mit Kränen, Bagger und Kippern |
| `planet-routen.js` | Flug- und Schiffsrouten, Zugvögel, Wale: reine Mathematik, getestet in `test/reise.test.js` |
| `seewege.js` | berechnete Schiffswege, erzeugt von `tools/seewege.mjs` |
| `planet-reise.js` | zeichnet und bewegt Flugzeuge, Schiffe, Ballons und Tiere auf dem ganzen Planeten |
| `doerfer.js` | Dörfer auf dem Rest des Planeten |
| `planet-himmel.js` | Wolken, Spiegelung im Meer und Lufthülle, dahinter der Weltraum mit Sternen, Milchstraße, Sonne und Mond |
| `planet-gelaende.js` | Regionen, Geländeformel, Auswahl der Kacheln, Umrechnung Karte und Kugel. Reine Mathematik, getestet in `test/planet.test.js`. |

## Aufbau der Welt

- Eine Einheit ist ein Kartenfeld, der Radius beträgt 400 Felder. Die Karte (80 × 64) bedeckt damit rund 0,25 % der Oberfläche.
- Alle Regionen stehen in `REGIONS`: Ort, Größe und Status `offen`, `bau` oder `frei`. Unter jeder Region ist das Gelände eben und trocken, auch unter den freien.
- Auf einer Region mit Status `bau` steht eine Baustelle als Kulisse (Ährenfeld, `baustelle.js`), der Wald macht dort Platz (`atSite()`). Vorgemerkt sind vier freie Flächen in Stadtgröße. Im Spiel sind sie nicht markiert, dort wächst gewöhnliche Landschaft. Lage, Namen und Inhalt sind offen, weitere passen jederzeit dazu.
- Gelände entsteht aus einer Formel und braucht keinen Speicher und keine Übertragung. Wer die Formel ändert, verschiebt Küsten und Berge, die Regionen bleiben eben.
- An beiden Polen liegt eine Eisinsel im offenen Meer: `iceland()` in `planet-gelaende.js` legt die Küste fest, `glacier()` in `planet.js` die Farben, `makeFloes()` die Eisschollen und Eisberge. Schiffswege bleiben frei. Weiß eingefärbt wird nur das Land der Inseln, nie das Meer.

## Flach rechnen, rund zeichnen

- Kanalecken laufen schräg: `portCorner()` in `port-karte.js` findet sie, `port.js` füllt sie mit einem Dreieck.
- Server, Verkehr, Tiere, Schilder und Schatten kennen nur die flache Karte. Gebogen wird im Vertex-Shader, für alle Materialien auf einmal. Neue Gebäude und Fahrzeuge brauchen nichts Besonderes.
- Der Schatten wird flach gerechnet und muss deshalb nicht neu entstehen, wenn sich die Kamera bewegt. Das Licht kommt überall auf dem Planeten aus derselben Richtung wie in der Stadt.
- An jedem Ort gilt das Licht der Uhrzeit, die dort gerade ist. Stadt und Gelände rechnen das selbst (`planet-licht.js`), es liegt kein Bild darüber. Derselbe Ort hat deshalb aus jeder Entfernung dieselben Farben. Bezug ist die Kartenmitte: `sunAt()` stellt die Sonne so, dass es dort so spät ist wie auf der Spieluhr.
- Nachts leuchtet nur, was gebaut ist. Jedes Fenster und jede Laterne der Karte wird zusätzlich als Lichtpunkt gezeichnet, sobald sie auf dem Bildschirm zu klein werden (`winLights()` in `map3d.js`). Neue Gebäude leuchten dadurch von selbst auch von weit weg.
- Wer Bildschirmorte braucht, nimmt `toScreen` und `under` in `map3d.js`, sie rechnen die Krümmung mit ein. Lange Dreiecke in den Stadtnetzen teilt `chunks()`, sonst schneiden sie durch die Krümmung. Andere große Flächen brauchen selbst genug Unterteilungen.
- Nah schaut die Kamera schräg wie immer. Beim Herauszoomen über die Stadt hinaus richtet sie sich auf, bis die Kugel in der Mitte steht.
- Der Planet dreht sich frei, ohne feste Pole. `state.tx`/`tz` ist der Blickpunkt, `state.turn` die zusätzliche Verdrehung. Zur Stadt hin geht sie auf null zurück, dort liegt die Karte immer gleich.
- Stadtrand: Das Gelände hebt sich rund um das Spielfeld bis knapp unter die Stadtwiese (`rise`), übernimmt dort ihre Farbe und ihre Baumdichte. Unter dem Spielfeld bleibt es tief, weil dort der See eingelassen ist.
- Küsten, Strandränder, Fels- und Schneegrenzen werden beim Bauen der Kacheln genau an der Linie zerschnitten, damit sie auch bei groben Dreiecken glatt sind.
- Grate und Rinnen im Bergland kommen aus `crag()`. Kacheln mit Bergen sind auch aus der Nähe doppelt so fein geteilt, flaches Land nicht.

## Salzhafen und die Dörfer

- Salzhafen ist keine eigene Region, sondern zählt im Raster von Funkelfurt weiter (Felder ab y 104). So gelten Kamera, Verkehr, Kunden und Biegung unverändert. Der Grundriss entsteht in `port-karte.js` aus Küstenform, Kanälen und Straßenzügen (`portText()` zeigt ihn als Text), `portRim()` legt den gewachsenen Stadtrand fest, auch für das Gelände. Alte Spielstände bekommen Kunden und Grundstücke beim Laden einmalig dazu.
- Küste, Wasserhöhe und der ebene Streifen unter der Landstraße kommen aus `shore()` und `portLift()` in `planet-gelaende.js`.
- Funkelfurts Straßen wachsen in `growTown()` (`city.js`): `STREETS` nennt Haupt- und Nebenstraßen mit ihren Eckpunkten, `route()` führt sie gerade und nur um Gebäude und See herum. Der Plan ist bewusst ruhig: keine Schlenker, meist Einmündungen statt Kreuzungen. Danach bekommt jeder Kunde ohne Straße eine kurze Zufahrt. `replan()` in `sim.js` stellt alte Spielstände (Raster aus `gridTiles()`) einmalig um, Neubaugebiete bleiben. Wer einen Grundriss wieder ändert, braucht dafür eine neue Umstellung. `ARMS` in `map3d.js` lässt einzelne Straßen und ein Wohnviertel über den Kartenrand hinauswachsen, höchstens bis zum Ende der Wiese (`onIsland()`). Das ist Kulisse, Kunden gibt es dort nicht. Abseits der Straßen zeichnet `fillStatic()` weniger Häuser, dafür Gärten, Felder und Wald.
- Rund um Salzhafen und die Landstraße legt `fields()` in `port.js` Wiesen, Felder und Höfe an, mit denselben Bausteinen wie in der Stadt (`lot()` in `map3d.js`). Weiter draußen übernimmt das Gelände des Planeten.
- Nah heranzoomen kann man überall auf dem Planeten gleich weit. Außerhalb der gebauten Karte zielt die Kamera auf die Höhe des Geländes (`groundAt()` in `map3d.js`), damit auch Berge in der Bildmitte bleiben. Der Schatten gilt immer für die Stadt im Blick.
- Dörfer stehen, wo das Land rundherum eben ist (`villages()` in `planet-gelaende.js`). Sie sind Kulisse und teilen sich wenige Bauformen.
- 20 Dörfer haben Kunden (`VILLAGES` in `dorf-karte.js`). 14 davon stehen am Straßennetz im Umland (`far`), sechs gleich neben der Stadt (`dorf-wege.js`). Von diesen sechs liegen zwei an der Landstraße nach Salzhafen, vier haben eine eigene Straße vom Stadtrand und zählen im Raster von Funkelfurt weiter, auch mit negativen Feldern. `LINKS` beschreibt alle Übergänge aus der Stadt hinaus, Verkehr und Firmenwagen nutzen sie. `shore()` hält das Land entlang der Straßen eben und trocken.
- Straßennetz im Umland: `PLAN` in `umland-karte.js` nennt je Straße Stützpunkte und Dörfer, `from` und `to` lassen sie in eine vorhandene Straße einmünden. Im Dorf verläuft sie gerade von West nach Ost, das Dorf dreht sich danach. `shore()` hält das Gelände dort eben, und `rise()` in `planet.js` hebt es auf die Höhe der Stadt, damit Häuser, Firmenwagen und Baustellen ohne eigene Bodenhöhe auskommen. Die Plätze der Dörfer rechnet `villages()` bewusst ohne diese Straßen (`terrain(d, true)`), damit eine neue Straße keine Dörfer verschiebt oder umbenennt. `dorf-karte.js` sucht zu jedem Dorf den kürzesten Weg vom Stadtrand, dort verlaufen die Leitung und die Fahrt der Firmenwagen. Ein weiteres Dorf braucht einen Eintrag in `PLACES`, einen Halt in `PLAN`, Haushalte in `FIBER.homes` und eine höhere Zahl in `VILLAGE_SET` (fiber.js), damit laufende Welten seine Kunden bekommen.
- Glasfaser: Der Server kennt je Dorf Beginn und Ende des Baus (`fiber.js`), die Karte zeigt an der passenden Stelle eine wandernde Baustelle (Bagger, offener Graben, frische Erde, erstes Gras). Fertige Leitungen liegen unter der Erde, am Ortseingang steht ein Verteilerkasten in der Farbe der Firma.

## Space-Z

- Der Raumhafen zählt wie Salzhafen im Raster von Funkelfurt weiter (`SPACE`, Felder um x −55, y 10). `shore()` hält die Landzunge trocken und eben.
- Startplan: Alle `TAKT` Sekunden (zur vollen Stunde) startet Space-Z selbst. Rampe, Farbe und Ablauf folgen allein aus der Uhrzeit, darum sehen alle denselben Start. Hat eine Firma den Wartungsvertrag, bekommt die Rakete deren Farbe und Logo (`spaceOwner` in map3d.js). Die Tafeln an der Montagehalle zeigen den Countdown.
- Vorbereitet für gekaufte Starts: `launchAt(t, booked)` nimmt eine Liste `{ at, color, co }` entgegen, jeder Eintrag ist ein zusätzlicher Start zwischen den stündlichen. Zum Kaufen fehlen noch Server, Spielstand und Oberfläche. Zwei Starts sollten mindestens `PLAN.GONE` plus Rollzeit auseinanderliegen.

## Unterwegs

- Alle Bewegungen folgen aus der Uhr, es gibt keinen gespeicherten Zustand. `onMap()` rechnet einen Ort auf der Kugel in die flache Karte um, samt Blickrichtung und Dehnung gegen das Biegen.
- Flugzeuge haben einen gemeinsamen Takt: landen, am Gate stehen, starten, einmal um die Welt. So ist die Landebahn immer nur für eines da. Ein neuer Flughafen kommt in `AIRPORTS` und als Ziel in die Flugrouten.
- Containerschiffe laufen nach dem Fahrplan `SHIP` in `port.js` ein und aus, danach übernimmt `planet-reise.js` sie auf See. Ein neuer Hafen kommt als Ziel in `tools/seewege.mjs`, das Werkzeug sucht den Weg übers Wasser. Nach jeder Änderung an der Geländeformel muss es neu laufen.
- Von weit oben werden Flieger, Schiffe und Ballons stufenlos größer gezeichnet, damit man sie noch erkennt.

## Nur zeichnen, was man sieht

1. Die Kugel ist in Kacheln geteilt, jede lässt sich in vier feinere teilen. Je näher der Zoom, desto feiner. Jenseits der Stadt zeichnet das Spiel mit bis zu doppelter Bildpunktdichte.
2. Was außerhalb des Blickfelds oder hinter dem Horizont liegt, wird weder gebaut noch gezeichnet.
3. Kleinteile der Stadt, die kleiner als ein Bildpunkt wären, fallen weg. Auch die Wälder werden mit der Entfernung einfacher.
4. Der Aufbau ist auf wenige Millisekunden je Bild begrenzt. Bis eine feine Kachel fertig ist, bleibt die grobe stehen.
5. Lange nicht gesehene Kacheln fliegen aus dem Speicher.
6. Gelände und Gebäude werden nur neu gezeichnet, wenn sich Kamera, Karte oder Licht ändern.

## Eine freie Fläche öffnen

Noch nicht gebaut. Nötig sind: Status auf `offen`, eine eigene Karte für die Region und im Spielstand eine Region für Kunden und Grundstücke (bestehende gehören zu Funkelfurt). `kugel.js` biegt bisher um genau eine Kartenmitte, eine zweite Stadt braucht dort ihre eigene. Der Server sollte dann nur Regionen schicken, die jemand ansieht.
