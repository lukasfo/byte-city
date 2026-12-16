# Hinweise für Änderungen

- Jede Änderung, die Spieler bemerken, bekommt eine neue Versionsnummer und einen Eintrag in `server/src/releases.js`, dazu dieselbe Version in `server/package.json` und `server/package-lock.json`. Regeln und Stil stehen in der README unter „Versionen und Neuigkeiten“.
- Vor dem Commit im Ordner `server`: `npm run lint` und `npm test`.
- Symbole statt Emojis: Das Spiel ersetzt Emojis beim Anzeigen automatisch durch eigene SVG-Symbole (`public/js/icons.js`). Ein neues Emoji in `tools/icons/emoji.json` einem Symbol zuordnen (eigenes aus `tools/icons/eigene.svg` oder ein Name von lucide.dev, optional mit Farbe), dann im Ordner `server` `npm run icons` ausführen und `public/js/icons-data.js` mit einchecken.
