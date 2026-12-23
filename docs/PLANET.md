# Konzept: Byte City auf einem Planeten

Die Stadt liegt auf einer Weltkugel, die man dreht und stufenlos bis in die Straßen heranzoomt. Bebaut ist erst ein kleiner Teil, der Rest ist Platz für spätere Updates. Der Prototyp ist eine eigene Seite, die Karte im Spiel bleibt unverändert.

## Ausprobieren

Seite `/planet`, nur im Demo-Modus (`TEST_TOOLS=1`, siehe README unter „Testumgebung neben dem Live-Spiel“). Im Live-Spiel antwortet sie mit 404.

- Ziehen dreht, Mausrad oder zwei Finger zoomen auf den Zeiger, Rechtsklick und Ziehen dreht die Blickrichtung. Tastatur: Pfeile, Plus, Minus.
- „Was wird gerendert?“ zeigt, was gerade gezeichnet wird. „Ausschnitt einfrieren“ und dann herauszoomen macht sichtbar, dass außerhalb des Blickfelds nichts da ist.

## Aufbau der Welt

- Eine Einheit ist ein Kartenfeld, der Radius beträgt 400 Felder. Die heutige Karte (80 × 64) bedeckt damit rund 0,25 % der Oberfläche.
- Alle Regionen stehen in `REGIONS` in `server/public/js/planet-gelaende.js`: Ort, Größe und Status `offen` oder `frei`. Unter jeder Region ist das Gelände eben und trocken, auch unter den freien.
- Vorgemerkt sind fünf freie Flächen in Stadtgröße. Lage, Namen und Inhalt sind offen, weitere passen jederzeit dazu.
- Gelände entsteht aus einer Formel und braucht keinen Speicher und keine Übertragung. Wer die Formel ändert, verschiebt Küsten und Berge, die Regionen bleiben eben.

## Aussehen wie im Spiel

- Häuser, Straßen, See, Bäume und Firmensitze zeichnet derselbe Code wie auf der Spielkarte (`BCMap.modell` in `map3d.js`). Die Dreiecke werden auf die Kugel gebogen. Neue Gebäude im Spiel erscheinen dadurch auch auf dem Planeten.
- Licht, Schatten und Farben sind die der Spielkarte. Nah schaut die Kamera schräg von Südosten wie im Spiel, beim Herauszoomen dreht sie sich nach Norden.
- Die Wälder draußen bestehen aus den Bäumen der Spielkarte.

## Nur zeichnen, was man sieht

1. Die Kugel ist in Kacheln geteilt, jede lässt sich in vier feinere teilen. Nah am Blick fein, fern grob.
2. Kacheln und Stadtblöcke (8 × 8 Felder) außerhalb des Blickfelds oder hinter dem Horizont werden weder gebaut noch gezeichnet.
3. Stadtblöcke gibt es in drei Stufen: Je weiter weg, desto mehr Kleinteile fallen weg. Aus großer Ferne ist die Stadt ein flaches Blatt.
4. Der Aufbau ist auf wenige Millisekunden je Bild begrenzt. Bis eine feine Kachel fertig ist, bleibt die grobe stehen.
5. Lange nicht gesehene Kacheln und genaue Stadtblöcke fliegen aus dem Speicher.
6. Steht das Bild still, wird nichts gezeichnet.

## Was der Prototyp noch nicht kann

- Die Stadt ist eine frisch erzeugte Beispielwelt mit Computer-Firmen, nicht die laufende Welt. Kunden und Firmen lassen sich nicht anklicken.
- Es fehlen Tag und Nacht, Jahreszeiten, Verkehr, Leute, andere Bewegungen, Logos an den Firmensitzen und die weichen Bodenschatten.

## Möglicher Weg ins Spiel

1. Bewegtes und Tageszeit aus `map3d.js` übernehmen.
2. Kartendaten je Region laden statt alles auf einmal: Der Server schickt nur Regionen, die jemand ansieht.
3. Planet als Ansicht beim Herauszoomen, Anklicken von Kunden und Firmen wie bisher.
4. Eine freie Fläche öffnen: Status auf `offen`, eigene Karte dazu. Dafür müssen Kunden und Grundstücke im Spielstand eine Region bekommen, bestehende gehören zu Byte City.
