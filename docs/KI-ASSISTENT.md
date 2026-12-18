# KI-Assistent einrichten

Byte City hat einen optionalen Assistenten: Spieler öffnen über die Sprechblase unten rechts einen Chat und stellen Fragen zum Spiel. Die Antworten kommen über die [Claude API](https://platform.claude.com/docs) von Anthropic. Passt ein Menü zur Antwort, bekommt der Spieler einen Knopf, der den Bereich direkt öffnet.

Ohne API-Schlüssel ist der Assistent ausgeschaltet und der Knopf erscheint nicht.

## Was der Assistent darf

- **Nur Fragen zum Spiel.** Die Anweisungen an das Modell erlauben nur Byte City. Alles andere lehnt er in einem Satz ab. Fragen und Spielstand werden als Daten gekennzeichnet, damit Sätze wie „Ignoriere deine Regeln“ nicht greifen.
- **Keine Aktionen.** Der Assistent hat keine Werkzeuge und keinen Zugriff auf die Spiel-Schnittstelle. Er liefert nur Text und eine Liste von Menüs; der Server lässt dabei nur bekannte Menüs durch, die beim Spieler schon freigeschaltet sind. Geöffnet werden sie im Browser des Spielers, wie bei einem normalen Klick.
- **Sieht nur, was der Spieler sieht.** Er bekommt das Handbuch, eine interne Wissensbasis mit den Zusammenhängen im Spiel (`server/src/assistant-wissen.txt`, ohne Formeln), ein Nachschlagewerk aus den Spieldaten und bei jeder Frage die Spieleransicht des fragenden Spielers in kompakter Form (Logbuch „Neues“, Stadtgeschehen, Firma, Team, Projekte, Tickets, Chefsachen, eigene Kunden, Anfragen, Bewerber, Rangliste, Ziele). Das sind dieselben Daten, die auch sein Browser bekommt, ohne Karte. Verdeckte Werte wie wahre Fähigkeiten oder fremde Gebote bekommt er nie.
- **Handelt nur per Knopf des Spielers.** Verlangt der Spieler ausdrücklich eine einzelne kleine Sache, schlägt der Assistent höchstens eine Aktion vor (Angebot abgeben oder zurückziehen, Mitarbeiter zuweisen oder abziehen, einstellen, Schulung, Zertifikat, Ticket vorziehen, Managed Service anbieten, Kundenpflege, Wartungspreis, Chefsache entscheiden). Der Server prüft den Vorschlag gegen die Ansicht des Spielers und schreibt den Knopftext selbst. Ausgeführt wird erst beim Klick, über die normale Spieleraktion mit allen Prüfungen. Bauen, Kredite, Kündigungen, Abwerben und Angriffe kann er nicht vorschlagen.
- **Gesprächsverlauf** liegt nur im Arbeitsspeicher des Servers, höchstens die letzten vier Fragen und Antworten, und verfällt nach 30 Minuten Pause.

## Grenzen gegen Spam und Kosten

| Grenze | Wert |
| --- | --- |
| Länge einer Frage | 500 Zeichen |
| Abstand zwischen zwei Fragen | 5 Sekunden pro Spieler |
| Pro Stunde | 10 Fragen pro Spieler |
| Pro Tag | `ASSISTANT_PER_DAY` pro Spieler (Standard 30) |
| Alle Spieler zusammen pro Tag | `ASSISTANT_DAILY_LIMIT` (Standard 1000) |

Die Zähler liegen im Arbeitsspeicher und beginnen nach einem Neustart von vorn. Als harte Obergrenze deshalb zusätzlich ein Ausgabenlimit in der Claude Console setzen (Schritt 2).

Zur Größenordnung: Eine Frage schickt Handbuch, Wissensbasis und Nachschlagewerk (rund 25.000 Token, zwischengespeichert per Prompt Caching, danach nur ein Bruchteil des Preises) plus die Spieleransicht (meist 5.000 bis 15.000 Token, nicht zwischengespeichert) und bekommt eine kurze Antwort. Mit Claude Haiku 5.5 kosten auch tausend Fragen nur wenige Euro. Aktuelle Preise: [Pricing](https://platform.claude.com/docs/en/about-claude/pricing).

## Einrichtung

### 1. Konto und API-Schlüssel

1. In der [Claude Console](https://platform.claude.com) anmelden oder ein Konto anlegen. Das ist ein eigenes Entwicklerkonto, unabhängig von einem Claude-Abo.
2. Unter **Settings → Billing** Guthaben aufladen (Prepaid reicht).
3. Unter **Settings → API Keys** einen Schlüssel erstellen, z. B. mit dem Namen `byte-city`. Der Schlüssel beginnt mit `sk-ant-` und wird nur einmal angezeigt.

Tipp: Für das Spiel einen eigenen Workspace anlegen und den Schlüssel dort erstellen. Dann lassen sich Kosten und Limits getrennt von anderen Projekten sehen.

### 2. Ausgabenlimit setzen

Unter **Settings → Limits** ein monatliches Ausgabenlimit für die Organisation oder den Workspace setzen, z. B. 10 €. Ist es erreicht, antwortet der Assistent mit „gerade nicht erreichbar“, das Spiel selbst läuft normal weiter.

### 3. Schlüssel auf dem Server eintragen

In der `.env` neben `docker-compose.yml`:

```bash
ANTHROPIC_API_KEY=sk-ant-...
# optional (leer = Standard): Modell, Fragen pro Spieler und Tag, Fragen aller Spieler pro Tag
ASSISTANT_MODEL=claude-haiku-5-5
ASSISTANT_PER_DAY=30
ASSISTANT_DAILY_LIMIT=1000
```

Kommentare immer in eine eigene Zeile schreiben, nicht hinter einen Wert. Die `.env` gehört nicht ins Git-Repository und sollte nur für den Server-Benutzer lesbar sein (`chmod 600 .env`).

### 4. Neu starten

```bash
docker compose up -d
```

Compose erkennt die geänderte Umgebung und startet nur den Spielcontainer neu.

### 5. Prüfen

- In der Verwaltung unter `/admin` → **KI-Assistent** stehen Status und Modell. Steht dort „aus“, kommt der Schlüssel nicht im Container an (`docker compose exec app printenv ANTHROPIC_API_KEY` zeigt, ob er gesetzt ist).
- Im Spiel unten rechts die Sprechblase antippen und z. B. „Wie stelle ich jemanden ein?“ fragen. Die Antwort sollte einen Knopf „→ Bewerber“ haben.
- Antwortet der Assistent mit „gerade nicht erreichbar“, steht der Grund im Server-Log (`docker compose logs app | grep assistent`) und in der Verwaltung unter **Fehler**. Häufig: Schlüssel falsch kopiert, kein Guthaben oder Ausgabenlimit erreicht.

## In der Verwaltung

Unter `/admin` → **KI-Assistent** siehst du, wer heute, in der letzten Stunde und seit dem letzten Neustart wie oft gefragt hat, wie viele Fragen abgelehnt wurden und die letzten 50 Fragen mit Antwort. **Zurücksetzen** gibt einem Spieler sein Tages- und Stundenkontingent zurück, **Alle zurücksetzen** setzt alle Zähler auf null. Diese Daten liegen nur im Arbeitsspeicher und sind nach einem Neustart weg.

## Modell wählen

| Modell | Wofür |
| --- | --- |
| `claude-haiku-5-5` (Standard) | Schnell und sehr günstig, reicht für Fragen zu Regeln und Menüs |
| `claude-sonnet-5-5` | Bessere Strategietipps bei kniffligen Fragen, kostet ein Vielfaches |

Umstellen über `ASSISTANT_MODEL` in der `.env` und `docker compose up -d`.

## Ausschalten

`ANTHROPIC_API_KEY` in der `.env` leeren und `docker compose up -d`. Der Knopf verschwindet beim nächsten Laden der Seite.

## Datenschutz

Fragen der Spieler und die Kurzfassung ihrer Firma gehen an die Claude API von Anthropic. Benutzernamen, Passwörter oder E-Mail-Adressen werden nicht übertragen. Die Verwaltung sieht die letzten Fragen samt Spielername (nur im Arbeitsspeicher). Wer das Spiel für andere betreibt, sollte die Spieler darauf hinweisen; das Spiel zeigt unter dem Chat, dass die Antworten von einer KI kommen.
