# Bauweise: So werden Häuser gebaut

Diese Regeln gelten für jedes Gebäude auf der Karte, in jeder Stadt und jedem Dorf, auch in künftigen Orten. Ziel: Ein Haus sieht überall gleich groß aus. Orte unterscheiden sich durch Bauform, Farben und Dichte, nie durch den Maßstab.

![Links Funkelfurt, rechts Salzhafen, gleicher Zoom](screenshots/bauweise.jpg)

## Die Regeln

1. **Ein Maßstab.** Häuser werden immer mit `HAUS` aus `server/public/js/bauweise.js` aufgestellt. Keine eigene Zahl, auch nicht „nur ein bisschen kleiner“.
2. **Ein Feld, ein Grundstück.** Ein Gebäude bleibt auf seinem Feld. Schmale Reihenhäuser: höchstens zwei nebeneinander.
3. **Türen und Stockwerke in den Grenzen** der Tabelle unten. Wer ein höheres Haus will, baut mehr Stockwerke, keine höheren.
4. **Vorn ist die Straße.** Die Tür zeigt nach vorn (`+z`), das Aufstellen dreht das Haus mit `facing(x, y)` zur Straße.
5. **Kunden sind Häuser wie alle anderen.** Gleiche Bauweise wie die Nachbarschaft, erkennbar am Schild. Sie wachsen mit ihren Arbeitsplätzen höchstens um 18 Prozent.
6. **Vorhandene Teile nehmen:** `walls`, `windows`, `door`, `chimney`, `awning`, `sign`, `F.gable`. So passen Rahmen, Fensterbänke und das Licht bei Nacht von allein.
7. **Nachts leuchten nur Fenster und Lampen.** Fenster aus `windows()` können das schon, alles andere Leuchtende kommt in `glow()`.
8. **Ein neuer Ort braucht eigenen Charakter**, zum Beispiel Stufengiebel, Fachwerk oder Backstein, dazu Grün zwischen den Häusern.

## Maße

Ein Bauplan rechnet in eigenen Einheiten, `HAUS` (1,3) macht daraus Kartenfelder. Ein Feld ist 1 breit, im Bauplan sind das 0,77.

| Teil | im Bauplan | auf der Karte |
|---|---|---|
| Breite des ganzen Gebäudes | bis 0,77 | bis 1 Feld |
| Einfamilienhaus, Breite × Tiefe | 0,50 bis 0,62 × 0,38 bis 0,44 | 0,65 bis 0,81 × 0,49 bis 0,57 |
| Reihenhaus, Breite | ab 0,36 | ab 0,47 |
| Tür, Höhe | 0,12 bis 0,18, üblich 0,16 | üblich 0,21 |
| Stockwerk | 0,15 bis 0,20 | 0,20 bis 0,26 |
| Fenster, Breite × Höhe | etwa 0,07 × 0,09 | etwa 0,09 × 0,12 |

Zum Vergleich: Ein Auto ist 0,17 bis 0,23 Felder lang, ein Lkw 0,38.

Übliche Höhen: Wohnhaus 1 bis 2 Stockwerke, Grachtenhaus 2 bis 3, Wohnblock 2 bis 4, Speicher 4 bis 5, Büroturm 5 bis 10.

## Beispiele

**Haus aufstellen**

```js
import { HAUS } from './bauweise.js';

B.house(K.frame(S, x, y, K.facing(x, y), HAUS), r);  // richtig
B.house(K.frame(S, x, y, K.facing(x, y), 1.1), r);   // falsch: eigener Maßstab
```

**Neue Bauform: kleines Wohnhaus mit zwei Stockwerken**

```js
bakery(F, r) {
  const fh = .17, w = .56, d = .42, h = 2 * fh + .02, col = pick(P.walls, r(1)), roof = pick(P.roofs, r(2));
  walls(F, 0, 0, w, h, d, col);
  F.gable(0, h, 0, w + .08, d + .1, .18, roof, col);
  windows(F, w, d, .06, 2, 'f', { skip: (i) => !i });       // unten: links die Tür, rechts ein Fenster
  windows(F, w, d, .06 + fh, 3, 'f');                       // oben: drei Fenster
  for (const side of ['l', 'r', 'b']) for (let i = 0; i < 2; i++) windows(F, w, d, .06 + i * fh, 2, side);
  door(F, -w / 4, d / 2, pick(P.doors, r(3)), .09, .16, roof);
}
```

**Zwei schmale Häuser auf einem Grundstück**

```js
const W = .74 / 2;                                       // zusammen 0,74, das passt auf ein Feld
for (let i = 0; i < 2; i++) canalHouse(F, -.37 + W * (i + .5), W - .005, /* … */);
```

**Höheres Haus**

```js
const floors = 5, fh = .155, h = floors * fh + .03;      // richtig: mehr Stockwerke
const floors = 3, fh = .26, h = floors * fh + .03;       // falsch: Stockwerke zu hoch, Türen wirken winzig
```

Gute Vorbilder im Code: `house`, `timber` und `apartment` in `map3d.js`, `canalHouse`, `speicher` und `fischer` in `port.js`.

## Ausnahmen

- **Wahrzeichen** dürfen größer sein, damit man sie von weitem erkennt: Leuchtturm, Riesenrad, Hafenkräne, Dorfkirchen, Rathaus, Stadion.
- **Konzerne** stehen auf mehreren Feldern, ihre Halle hat `2 * HAUS`.
- **Kleines Beiwerk** im Bauplan, zum Beispiel ein Schuppen neben der Halle, darf mit `sub()` verkleinert werden.
- **Straßen, Autos, Bäume, Container und Marktstände** sind keine Häuser und haben eigene Maße. Sie sind in allen Orten gleich.

## Vor dem Pull Request

- Neben ein Haus in Funkelfurt schauen, beide bei gleichem Zoom: Sind Türen und Fenster gleich groß?
- Bei Tag und bei Nacht ansehen, einmal nah und einmal weit weg.
- Ragt nichts auf die Straße, ins Wasser oder ins Nachbarhaus?
- `npm test` ist grün. `test/bauweise.test.js` prüft Maßstab, Türen und die Stockwerke im Hafen, der Rest braucht Augen.
