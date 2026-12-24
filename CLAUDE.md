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

## Versionen und Neuigkeiten

- Eine Version ist alles, was zwischen zwei Releases in `develop` zusammenkommt. Spieler bekommen ein Update mit einem gemeinsamen Eintrag in `server/src/releases.js`, nicht einen pro Pull Request.
- So geht das in einem Pull Request auf `develop`, wenn Spieler die Änderung bemerken:
  - Ist der oberste Eintrag in `releases.js` schon auf `main` veröffentlicht, oben einen neuen Eintrag für die nächste Version anlegen und dieselbe Version in `server/package.json` und `server/package-lock.json` setzen (`npm version <x.y.z> --no-git-tag-version` im Ordner `server`). Ein Test prüft, dass sie gleich sind.
  - Ist der oberste Eintrag noch nicht auf `main`, nur diesen Eintrag ergänzen (eigenen Punkt unter `features` oder `fixes`). Version nicht noch einmal erhöhen.
  - Prüfen: `git show origin/main:server/package.json` zeigt die veröffentlichte Version.
- Kleine Schritte: Auch neue Funktionen erhöhen nur die letzte Stelle (1.6.3 → 1.6.4). Die mittlere oder erste Stelle nur erhöhen, wenn der Maintainer es ausdrücklich sagt.
- Titel und Datum des Eintrags legt der Maintainer beim Release fest. Bis dahin reicht ein vorläufiger Titel und das Datum des Pull Requests.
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

Das Spiel ersetzt Emojis beim Anzeigen automatisch durch eigene SVG-Symbole (`public/js/icons.js`). Ein neues Emoji in `tools/icons/emoji.json` einem Symbol zuordnen (eigenes aus `tools/icons/eigene.svg` oder ein Name von lucide.dev, optional mit Farbe), dann im Ordner `server` `npm run icons` ausführen und `public/js/icons-data.js` mit einchecken.
