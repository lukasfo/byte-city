# Hinweise für Änderungen

Diese Regeln gelten für alle, die am Code arbeiten, auch für KI-Assistenten.

## Ablauf

- Arbeit auf einem eigenen Branch, Änderung per Pull Request. `main` ist geschützt und braucht eine Freigabe.
- Vor dem Pull Request im Ordner `server`: `npm run lint` und `npm test`. Beides muss grün sein.
- Kleine, abgeschlossene Pull Requests statt vieler Themen auf einmal.
- Commit-Nachrichten auf Deutsch, kurz und sachlich. Keine Session-Zeilen, keine Links zu KI-Chats.
- Das Repository ist öffentlich: keine Personennamen, keine Zugangsdaten, keine Hinweise auf private Server in Code, Kommentaren oder Doku.

## Versionen und Neuigkeiten

- Jede Änderung, die Spieler bemerken, bekommt eine neue Version und einen Eintrag oben in `server/src/releases.js`. Dieselbe Version in `server/package.json` und `server/package-lock.json` (`npm version <x.y.z> --no-git-tag-version` im Ordner `server`). Ein Test prüft das.
- Kleine Schritte: Auch neue Funktionen erhöhen nur die letzte Stelle (1.6.0 → 1.6.1 → 1.6.2). Die mittlere oder erste Stelle nur erhöhen, wenn der Maintainer es ausdrücklich sagt.
- Solange der oberste Eintrag noch nicht auf `main` ist, ihn ergänzen statt einen weiteren anzulegen.
- Hintergrund-Themen (Verwaltung unter `/admin`, Test-Rollen, Technik, Refactoring, Doku) kommen nicht in die Neuigkeiten und brauchen keine neue Version.
- Stil: für Spieler geschrieben, Du-Form, verständlich und nicht zu detailliert. Neue Funktionen mit kurzem Titel und ein bis drei Sätzen, was sich ändert und warum es nützt; Fehlerbehebungen je ein Satz. Keine internen Namen oder Zahlen aus dem Code.

## Spielinhalte

- Neue Funktionen im Handbuch `server/public/js/handbook.js` beschreiben oder vorhandene Abschnitte anpassen. Der KI-Assistent im Spiel beantwortet Fragen auf dieser Grundlage.
- Verdeckte Werte bleiben verdeckt: Fähigkeiten von Mitarbeitern, Wechselneigung von Kunden und ähnliches nie als genaue Zahl zeigen, nur als groben Eindruck.
- Oberfläche nicht überladen, das Spiel soll für Einsteiger leicht bleiben.

## Symbole statt Emojis

Das Spiel ersetzt Emojis beim Anzeigen automatisch durch eigene SVG-Symbole (`public/js/icons.js`). Ein neues Emoji in `tools/icons/emoji.json` einem Symbol zuordnen (eigenes aus `tools/icons/eigene.svg` oder ein Name von lucide.dev, optional mit Farbe), dann im Ordner `server` `npm run icons` ausführen und `public/js/icons-data.js` mit einchecken.
