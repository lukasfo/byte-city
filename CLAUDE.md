# Hinweise für Änderungen

Diese Regeln gelten für alle, die am Code arbeiten, auch für KI-Assistenten.

## Ablauf

- Zwei feste Branches: `develop` sammelt die Arbeit an der nächsten Version, `main` ist das veröffentlichte Spiel. Nur aus `main` entsteht das Docker-Image, das auf dem Server läuft.
- Jede Arbeit auf einem eigenen Branch, der von `develop` abzweigt. Der Pull Request zielt auf `develop`, nie direkt auf `main`. Beide Branches sind geschützt und brauchen eine Freigabe.
- Ein Release macht nur der Maintainer: ein Pull Request von `develop` nach `main` mit dem Titel „Version x.y.z“ (Ablauf in der README unter „Releases“).
- Dringende Fehlerbehebungen für das laufende Spiel (Hotfix) nur auf Ansage des Maintainers: Branch von `main`, Pull Request auf `main`, danach `main` in `develop` zurückführen.
- Vor dem Pull Request im Ordner `server`: `npm run lint` und `npm test`. Beides muss grün sein.
- Kleine, abgeschlossene Pull Requests statt vieler Themen auf einmal.
- Commit-Nachrichten auf Deutsch, kurz und sachlich. Keine Session-Zeilen, keine Links zu KI-Chats.
- Das Repository ist öffentlich: keine Personennamen, keine Zugangsdaten, keine Hinweise auf private Server in Code, Kommentaren oder Doku.

## Roadmap

[ROADMAP.md](ROADMAP.md) zeigt öffentlich, was geplant ist. Sie gehört zu jeder Arbeit dazu:

- Vor neuen Funktionen und größeren Umbauten lesen: Steht das Thema schon darin, und berührt die Arbeit einen anderen geplanten Punkt?
- Ein Punkt auf der Roadmap ist noch kein Auftrag. Umgesetzt wird er erst, wenn der Maintainer es sagt.
- Setzt ein Pull Request einen Punkt um, nimmt er ihn im selben Zug aus der Roadmap. Ist nur ein Teil fertig, bleibt der Rest stehen.
- Neue Punkte nur aufnehmen, wenn der Maintainer sie zusagt oder auf die Liste setzen will. Eigene Ideen erst vorschlagen.
- Kurz und verständlich schreiben, ohne Termine zu versprechen.

## Versionen und Neuigkeiten

- Jeder Pull Request auf `develop`, den Spieler bemerken, bekommt eine eigene Version mit eigenem, kurzem Eintrag in `server/src/releases.js`. Nicht jede Version wird einzeln veröffentlicht: Ein Release nach `main` nimmt alle mit, die sich angesammelt haben, und Spieler sehen dann alle neuen Einträge auf einmal.
- So geht das:
  - Oben einen neuen Eintrag für die nächste Version anlegen (2.0.1 → 2.0.2) und dieselbe Version in `server/package.json` und `server/package-lock.json` setzen (`npm version <x.y.z> --no-git-tag-version` im Ordner `server`). Ein Test prüft, dass sie gleich sind.
  - Einträge, die schon in `develop` sind, nicht mehr ergänzen. Weitere Commits im selben Pull Request teilen sich dessen Eintrag.
  - Vor dem Mergen `develop` übernehmen. Hat inzwischen ein anderer Pull Request dieselbe Nummer belegt, bleibt dessen Eintrag stehen, und der eigene rückt mit der nächsten Nummer darüber.
- Kleine Schritte: Auch neue Funktionen erhöhen nur die letzte Stelle (1.6.3 → 1.6.4). Die mittlere oder erste Stelle nur erhöhen, wenn der Maintainer es ausdrücklich sagt.
- Jeder Eintrag bekommt einen passenden Titel und das Datum des Pull Requests. Der Maintainer kann beides vor dem Release noch ändern.
- Hintergrund-Themen (Verwaltung unter `/admin`, Test-Rollen, Technik, Refactoring, Doku) kommen nicht in die Neuigkeiten und brauchen keine neue Version.
- Stil: für Spieler geschrieben, Du-Form, verständlich und nicht zu detailliert. Neue Funktionen mit kurzem Titel und ein bis drei Sätzen, was sich ändert und warum es nützt; Fehlerbehebungen je ein Satz. Keine internen Namen oder Zahlen aus dem Code.
- Ton: persönlich. Das Spiel entwickelt eine Einzelperson, keine Firma. Also Ich-Form („Ich habe … gebaut“), nie „wir“ oder „unser Team“, kein Werbe- oder Firmenton. Nicht jeder Punkt muss mit „Ich“ anfangen.
- Humor: gern ab und zu ein kleiner Spaß, etwa ein trockener Satz am Ende, aber nicht bei jedem Punkt. Was sich ändert, muss trotzdem klar bleiben. Keine Witze auf Kosten von Spielern.

## Spielinhalte

- Neue Funktionen im Handbuch `server/public/js/handbook.js` beschreiben oder vorhandene Abschnitte anpassen. Der KI-Assistent im Spiel beantwortet Fragen auf dieser Grundlage.
- Zusammenhänge, die Spieler nicht im Handbuch lesen, aber verstehen sollten (was wirkt worauf), in `server/src/assistant-wissen.txt` ergänzen. Das liest nur der KI-Assistent; dort keine Formeln und keine genauen verdeckten Werte.
- Verdeckte Werte bleiben verdeckt: Fähigkeiten von Mitarbeitern, Wechselneigung von Kunden und ähnliches nie als genaue Zahl zeigen, nur als groben Eindruck.
- Oberfläche nicht überladen, das Spiel soll für Einsteiger leicht bleiben.

## Häuser auf der Karte

Jedes neue oder geänderte Gebäude folgt `docs/BAUWEISE.md`: gemeinsamer Maßstab `HAUS` aus `public/js/bauweise.js`, feste Grenzen für Türen, Stockwerke und Breite, dazu Beispiele. Vor dem Bauen lesen, `test/bauweise.test.js` prüft die wichtigsten Regeln.

## Symbole statt Emojis

Das Spiel ersetzt Emojis beim Anzeigen automatisch durch eigene SVG-Symbole (`public/js/icons.js`). Ein neues Emoji in `tools/icons/emoji.json` einem Symbol zuordnen (eigenes aus `tools/icons/eigene.svg` oder ein Name von lucide.dev, optional mit Farbe), dann im Ordner `server` `npm run icons` ausführen und `public/js/icons-data.js` mit einchecken. `test/icons.test.js` schlägt fehl, wenn ein Emoji noch kein Symbol hat.
