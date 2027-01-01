<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.svg">
    <img src="docs/logo.svg" alt="Byte City" width="260">
  </picture>
</h1>

Ein Multiplayer-Aufbauspiel für den Browser. Jeder Spieler führt ein IT-Systemhaus in einer gemeinsamen Welt auf einem 3D-Planeten und konkurriert mit den anderen um Kunden, Aufträge und Fachkräfte. Die Welt läuft auf dem Server weiter, auch wenn niemand online ist.

![Byte City im Spiel: eigene Firmenzentrale in der Stadt und Bereich Firma](docs/screenshots/spiel.webp)

| Der ganze Planet | Hafenstadt Salzhafen |
| --- | --- |
| ![Der Planet mit Funkelfurt und Salzhafen](docs/screenshots/planet.webp) | ![Salzhafen mit Grachten, Leuchtturm und Containerhafen](docs/screenshots/hafen.webp) |

| Funkelfurt und Umland | Raumhafen Space-Z |
| --- | --- |
| ![Übersicht der Karte mit Funkelfurt, Landstraßen und Dörfern](docs/screenshots/karte.webp) | ![Raumhafen mit Startrampen, Rakete und Montagehalle mit Countdown](docs/screenshots/raumhafen.webp) |

## Features

- **Gemeinsame Welt:** alle Firmen auf einem frei drehbaren Planeten, mit der Hauptstadt Funkelfurt, der Hafenstadt Salzhafen und Dörfern im Umland. Tag und Nacht laufen mit der Spieluhr, dazu Jahreszeiten, Verkehr, Schiffe und Flugzeuge, und am Raumhafen Space-Z startet zu jeder vollen Stunde eine Rakete
- **Wettbewerb:** verdeckte Angebote auf Kundenanfragen, Abwerben von Kunden und Mitarbeitern, Hackerangriffe mit Risiko, Rangliste, Wochentitel und Abzeichen. Kleinere Firmen bekommen Hilfen zum Aufholen
- **Aufbau:** 100 Firmenstufen vom Garagen-Startup zum Tech-Imperium. Unterwegs öffnen sich Stadtteile, größere Firmensitze bis zum Tech-Campus, Niederlassungen, Managed Services und Firmenzertifikate wie ISO 27001
- **Team:** Bewerber, Azubis und Zeitarbeit, Schulungen und Zertifikate, Projektteams per Drag & Drop
- **Schwerpunkte:** Security, Managed Services, Software, Systemhaus oder Internetanbieter, der Glasfaser in die Dörfer legt
- **Softwaresparte:** optional eine Softwarebude für Auftragsentwicklung, später ein Entwicklerhaus mit eigenem Produkt im Abo
- **Rechenzentrum und KI-Labor:** große Firmen betreiben eigene Server, trainieren ein eigenes KI-Modell und bieten es Kunden an
- **Eigene Firmenlogos:** Spieler laden ihr eigenes Logo hoch, es erscheint auf der Karte, an der Firmenzentrale, in der Rangliste und am Infoscreen. Die Verwaltung kann einzelne Logos entfernen oder eigene Logos ganz abschalten
- **Steuern statt klicken:** Richtlinien erledigen Routine, wichtige Entscheidungen bleiben Chefsache, ein Bericht fasst die Abwesenheit zusammen
- **Eindrücke statt Zahlen:** Fähigkeiten von Bewerbern und Stimmung der Kunden sind nur grob erkennbar
- **Self-Hosting:** eine Welt pro Server, Registrierung per Einladungscode, eigene Verwaltung unter `/admin` für Spieler, Tempo, Computer-Gegner, Ankündigungen, Sicherungen, Serverstatus und Reset, mit Einblick in die Spiellogik im Hintergrund
- **KI-Assistent (optional):** Chat unten rechts beantwortet Fragen zum Spiel über die Claude API und öffnet passende Menüs, mit Themen-Schutz und Tageslimits. Auf Wunsch bereitet er kleine Aufgaben vor, ausgeführt wird erst per Klick
- **Infoscreen:** schreibgeschützte Live-Ansicht unter `/tv` für einen Bildschirm, mit Kamerafahrt, Rangliste und Ereignissen

<details>
<summary>Weiteres Bild: Anmeldung</summary>

![Anmeldung mit Logo vor dem Planeten](docs/screenshots/anmeldung.webp)

</details>

Was als Nächstes geplant ist, steht in der [Roadmap](ROADMAP.md).

## Schnellstart

Voraussetzung: Docker mit Compose-Plugin.

```bash
git clone https://github.com/lukasfo/byte-city.git
cd byte-city
cp .env.example .env        # mindestens POSTGRES_PASSWORD ändern
docker compose up -d
```

Compose holt dabei das fertige Image `ghcr.io/lukasfo/byte-city`, das GitHub bei jedem Release auf `main` baut und vorher die Tests laufen lässt. Wer lieber selbst baut, startet mit `docker compose up -d --build`.

Das Spiel ist danach unter `http://localhost:8080` erreichbar. Zuerst unter `http://localhost:8080/admin` das Admin-Konto anlegen. Es hat keine Firma und ist nur für die Verwaltung da. Dort steht auch der Einladungscode, mit dem sich die Spieler (du selbst eingeschlossen) im Spiel registrieren.

## Konfiguration

Alle Einstellungen stehen in `.env`:

| Variable | Bedeutung |
| --- | --- |
| `APP_PORT` | Port, unter dem das Spiel erreichbar ist (Standard `8080`) |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Zugangsdaten der Datenbank |
| `DOMAIN` | Nur für HTTPS über Caddy |
| `APP_BIND` | `127.0.0.1`, wenn ein Proxy auf demselben Rechner davor sitzt: Dann ist der App-Port nur lokal erreichbar und niemand umgeht den Proxy. Leer = von überall |
| `COOKIE_SECURE` | `1`, sobald das Spiel nur noch per HTTPS erreichbar ist: Das Sitzungs-Cookie geht dann nie unverschlüsselt raus |
| `APP_VERSION` | Build-Angabe (Datum und Commit) im Health-Check und in der Verwaltung (nur beim Selbstbauen, das fertige Image bringt seine eigene mit) |
| `ANTHROPIC_API_KEY` | Schaltet den KI-Assistenten ein, siehe [docs/KI-ASSISTENT.md](docs/KI-ASSISTENT.md). Leer = aus |
| `ASSISTANT_MODEL`, `ASSISTANT_PER_DAY`, `ASSISTANT_DAILY_LIMIT` | Modell des Assistenten (Standard `claude-haiku-5-5`), Fragen pro Spieler und Tag (30) und für alle zusammen pro Tag (1000) |
| `BC_TAG` | Bestimmte Version des fertigen Images statt `latest`, z. B. `2.0.14` oder ein einzelner Build wie `2026-12-16-abc1234` |

**HTTPS:** `DOMAIN` setzen, Ports 80 und 443 freigeben und mit `docker compose --profile https up -d` starten. Caddy holt das Zertifikat automatisch. Alternativ funktioniert jeder Reverse Proxy oder Tunnel, der auf den App-Port zeigt. Mit HTTPS in `.env` außerdem `APP_BIND=127.0.0.1` und `COOKIE_SECURE=1` setzen: Docker öffnet den App-Port sonst für alle, und das Spiel wäre am Proxy vorbei unverschlüsselt erreichbar. Die Verwaltung zeigt unter „Braucht Aufmerksamkeit“, wenn das noch fehlt oder das Datenbank-Passwort noch der Beispielwert ist.

## Betrieb

```bash
# Aktualisieren (Datenbank-Migrationen laufen beim Start automatisch)
git pull && docker compose pull && docker compose up -d

# Zustand prüfen
docker compose ps
curl http://localhost:8080/api/health
```

**Von 1.x auf 2.x:** Vorher mit `docker compose restart backup` eine frische Sicherung anlegen. Der Spielstand wird beim ersten Start umgestellt, ältere Versionen können ihn danach nicht mehr lesen. Zurück auf 1.x geht es nur mit einer Sicherung von vor dem Update.

Der `backup`-Container sichert die Datenbank täglich nach `./backups` und behält 14 Tage, mindestens aber die letzten 7 Sicherungen. Er prüft jede Sicherung (pg_dump fehlerfrei, Dump vollständig, Datei lesbar) und löscht alte nur, wenn die neue geklappt hat. Ob alles läuft, zeigt `docker compose logs backup`.

Ab und zu lohnt sich eine Probe-Wiederherstellung in eine leere Datenbank, das laufende Spiel bleibt dabei unberührt:

```bash
docker compose exec db createdb -U bytecity probe
gunzip -c backups/bytecity-<datum>.sql.gz | docker compose exec -T db psql -q -v ON_ERROR_STOP=1 -U bytecity -d probe
docker compose exec db psql -U bytecity -d probe -c "select generation, saved_at from world"
docker compose exec db dropdb -U bytecity probe
```

Wiederherstellen:

```bash
docker compose stop app
gunzip -c backups/bytecity-<datum>.sql.gz | docker compose exec -T db psql -U bytecity -d bytecity
docker compose start app
```

Dazu sichert das Spiel selbst alle 6 Stunden die Spielwelt in der Datenbank (die letzten 28 Stände). In der Verwaltung (`/admin`) lässt sich unter **Sicherungen** jeder Stand mit einem Klick zurückholen. Das **Fehlerprotokoll** dort sammelt Fehler vom Server und aus den Browsern der Spieler.

### Verwaltung und Admin-Konten

Die Verwaltung unter `/admin` braucht ein eigenes Admin-Konto. Admin-Konten haben keine Firma, können nicht mitspielen und melden sich nur dort an. Spielerkonten kommen umgekehrt nicht in die Verwaltung. Beide Anmeldungen haben getrennte Cookies, man kann also im selben Browser spielen und verwalten. Weitere Admin-Konten legt man unter **Admin-Konten** an.

Bereiche der Verwaltung: **Überblick** (Hinweise, was Aufmerksamkeit braucht, und was gerade passiert), **Spieler** (Details je Firma, Spielzeit, Umbenennen, Ausgleichszahlung, Passwort, Zurücksetzen), **Hintergrund** (Protokoll der Spiellogik mit verdeckten Werten), **Welt** (Tempo, Computer-Firmen, Ankündigung an alle, Infoscreen, eigene Logos, Reset), **Fehlerberichte** (Meldungen der Spieler), **KI-Assistent** (Nutzung und letzte Fragen), **Sicherungen**, **Fehler** (Fehlerprotokoll), **Server** (Version, Laufzeit, Takt, Speicher) und **Admin-Konten**.

**Server, die vor dem Admin-Konto eingerichtet wurden:** Dort war das erste Spielerkonto Admin. Nach dem Update im selben Browser im Spiel mit diesem Konto angemeldet bleiben und `/admin` öffnen. Die Seite bietet an, das Admin-Konto anzulegen. Das Spielerkonto behält Firma und Spielstand und ist danach ein normaler Spieler. Alternativ steht beim Start ein Einrichtungscode im Log (`docker compose logs app | grep Einrichtungscode`), mit dem jeder das erste Admin-Konto anlegen kann, der ihn kennt.

### Infoscreen

In der Verwaltung unter **Welt → Infoscreen** einen Link erzeugen (`/tv#<schlüssel>`) und im Browser des Bildschirms öffnen. Die Seite läuft ohne Bedienung und ohne Konto, kann nur zuschauen und lädt sich alle sechs Stunden neu. Ein neuer Link macht den alten ungültig. Für schwache Rechner: `/tv?gfx=niedrig#<schlüssel>`.

### Wartungsseite

`deploy/maintenance.html` ist eine eigenständige Wartungsseite im Stil des Spiels (alles inline, keine externen Dateien). Sie prüft alle 30 Sekunden, ob das Spiel wieder antwortet, und lädt sich dann selbst neu. Für einen Beta- oder Testserver gibt es `deploy/maintenance-beta.html` mit Beta-Kennzeichen; dann im Schritt unten diese Datei als `maintenance.html` kopieren. Einbindung in Nginx Proxy Manager:

1. Datei in den Datenordner von NPM kopieren, z. B. `./data/wartung/maintenance.html` (im Container `/data/wartung/maintenance.html`).
2. Im Proxy Host unter **Advanced → Custom Nginx Configuration** eintragen:

```nginx
# Wartungsseite, wenn das Spiel nicht erreichbar ist
error_page 502 503 504 @wartung;
location @wartung {
    root /data/wartung;
    add_header Retry-After 120 always;
    add_header Cache-Control "no-store" always;
    try_files /maintenance.html =503;
}
# Wartungsmodus erzwingen: diese drei Zeilen einkommentieren
#location / {
#    return 503;
#}
```

Ohne den `location /`-Block erscheint die Seite nur, wenn das Spiel nicht antwortet. Mit dem Block sehen alle Besucher die Wartungsseite (Status 503).

## Entwicklung

Der Server ist Node.js (ab Version 24) ohne Framework, das Frontend reines JavaScript ohne Build-Schritt, die 3D-Karte zeichnet three.js. PostgreSQL speichert Konten und Welt, dazu kommt Redis.

```bash
docker compose up -d db redis       # Ports 5432/6379 dafür in docker-compose.yml freigeben
cd server && npm install
DATABASE_URL=postgres://bytecity:<passwort>@localhost:5432/bytecity npm start

# Vor jedem Pull Request, beides ohne Datenbank
npm run lint
npm test
```

```
server/
├── src/            API, Login, KI-Assistent, Neuigkeiten (releases.js)
│   └── game/       Spiellogik: Regeln und Zahlen (data.js), Stadt, Texte, Speichern
│       └── world/  Simulation, nach Themen aufgeteilt (Markt, Team, Software, KI-Labor …)
├── public/         Browser-Spiel, Verwaltung (admin.html) und Infoscreen (tv.html)
│   └── js/         Oberfläche (app.js), 3D-Karte (map3d.js), Planet und Orte, Handbuch
├── migrations/     Datenbank-Schema
├── test/           Tests der Spielregeln, der Karte und der Oberfläche
└── tools/          Balancing-Simulation (balance.mjs), Symbole (icons.mjs), Schiffswege (seewege.mjs)
```

Weitere Dokumentation:

- [ROADMAP.md](ROADMAP.md): was als Nächstes geplant ist
- [docs/KONZEPT.md](docs/KONZEPT.md): Spielkonzept mit Regeln und Balancing
- [docs/PLANET.md](docs/PLANET.md): Aufbau von Planet, Städten und Dörfern
- [docs/BAUWEISE.md](docs/BAUWEISE.md): wie Häuser auf der Karte aussehen und wie groß sie sind
- [docs/KI-ASSISTENT.md](docs/KI-ASSISTENT.md): KI-Assistent einrichten
- [CLAUDE.md](CLAUDE.md): Regeln für Änderungen am Code

### Versionen und Neuigkeiten

Byte City zählt Versionen als `MAJOR.MINOR.PATCH`. Jede Änderung, die Spieler bemerken, bekommt eine neue Version und einen kurzen Eintrag in [server/src/releases.js](server/src/releases.js):

1. Oben einen neuen Eintrag mit der nächsten Version anlegen, schon beim Pull Request auf `develop`. Nicht jede Version wird einzeln veröffentlicht: Ein Release nimmt alle mit, die sich angesammelt haben.
2. Version wählen: in kleinen Schritten. Fehlerbehebungen und auch neue Funktionen erhöhen die letzte Stelle (2.0.14 → 2.0.15). Die mittlere oder erste Stelle steigt nur bei größeren Meilensteinen, die der Maintainer festlegt.
3. Beim neuen Eintrag dieselbe Version in `server/package.json` und `server/package-lock.json` eintragen (`npm version <x.y.z> --no-git-tag-version` im Ordner `server`). Ein Test prüft, dass sie gleich sind.
4. Texte für Spieler schreiben: neue Funktionen mit kurzem Titel und ein bis drei Sätzen, was sich ändert und warum es nützt; Fehlerbehebungen als ein Satz. Persönlich in der Ich-Form statt „wir“, ab und zu darf ein kleiner Spaß dabei sein. Keine internen Namen oder Zahlen aus dem Code, reine Verwaltungs- und Technikänderungen weglassen.

Nach dem Update sieht jeder Spieler beim nächsten Besuch einmal ein Fenster mit allen Neuigkeiten, die er noch nicht bestätigt hat. Im Konto-Fenster steht unter „Was ist neu?“ die ganze Liste, in der Verwaltung unter Server, wie viele Spieler sie schon gelesen haben. Das fertige Image gibt es zusätzlich unter der Versionsnummer, z. B. `ghcr.io/lukasfo/byte-city:2.0.14`.

Offene Spiele holen sich ein Update selbst: `/api/state` meldet den Stand der Skripte in `public/js`, und ein Browser mit älterem Stand zeigt einen Hinweis und lädt neu, sobald der Spieler gerade nichts tut (nicht während er tippt). Das offene Menü und eingestellte Regler kommen nach dem Neuladen wieder. Der Infoscreen lädt nach jedem Neustart des Servers neu.

### Branches und Releases

- `develop` sammelt die Arbeit an der nächsten Version. Neue Branches zweigen von `develop` ab, Pull Requests zielen auf `develop`. Jeder Push auf `develop` baut ein Test-Image `ghcr.io/lukasfo/byte-city:develop`.
- `main` ist das veröffentlichte Spiel. Nur aus `main` entstehen die Images `latest`, die Versionsnummer und der einzelne Build.
- Release: Pull Request von `develop` nach `main` mit dem Titel „Version x.y.z“. x.y.z ist die oberste Version in `releases.js`, dazwischenliegende Versionen sind automatisch dabei. Vorher in `develop` die neuen Einträge kurz durchlesen. Beim Mergen „Create a merge commit“ wählen, damit `develop` und `main` danach auf demselben Stand sind. Danach auf dem Server wie gewohnt aktualisieren.
- Hotfix für das laufende Spiel: Branch von `main`, Pull Request auf `main`, danach `main` per Pull Request in `develop` zurückführen.
- Test-Image ausprobieren: siehe „Testumgebung neben dem Live-Spiel“.

### Testumgebung neben dem Live-Spiel

Das Test-Image `:develop` läuft auf demselben Server getrennt vom Live-Spiel, mit eigener Welt, eigener Datenbank und eigenem Redis. Docker Compose trennt beide über den Ordnernamen, eine eigene Compose-Datei ist nicht nötig.

```bash
# Zweiter Ordner neben dem Live-Spiel
git clone -b develop https://github.com/lukasfo/byte-city.git byte-city-test
cd byte-city-test
cp .env.example .env
```

In der `.env` der Testumgebung:

| Variable | Wert |
| --- | --- |
| `COMPOSE_PROJECT_NAME` | `byte-city-test` (hält Container und Daten getrennt, auch wenn der Ordner anders heißt) |
| `BC_TAG` | `develop` |
| `APP_PORT` | ein freier Port, z. B. `8081` |
| `POSTGRES_PASSWORD` | ein eigenes Passwort |
| `ANTHROPIC_API_KEY` | leer lassen, außer der Assistent soll mitgetestet werden |
| `TEST_TOOLS` | `1` für den Demo-Modus (siehe unten) |

Starten mit `docker compose up -d`, danach unter `http://<server>:8081/admin` ein eigenes Admin-Konto anlegen. Neuen Stand holen: `git pull && docker compose pull && docker compose up -d`. Ganz wegwerfen samt Testdaten: `docker compose down -v`.

**Demo-Modus** (`TEST_TOOLS=1`): Jedes Konto bekommt oben neben dem Konto-Knopf den Knopf 🧪 mit den Test-Werkzeugen, ohne dass der Admin die Tester-Rolle vergeben muss. Zusätzlich zu den Werkzeugen der Tester-Rolle gibt es dann: Bewerber erzeugen, Kundenanfragen und Tickets auslösen, Zeit vorspulen (ganze Welt), Ereignisse auslösen (Stadtereignis, Großauftrag, Zero-Day-Welle, Cyberangriff, Krankheit), Geld, Ruf und Stufe direkt setzen, Schulungen beenden, Zertifikate vergeben und die eigene Firma neu starten. Im Spiel und auf der Anmeldeseite steht dauerhaft „Demo“, die Verwaltung zeigt einen Hinweis. Firmen spielen normal mit, außer Konkurrenz sind nur Konten mit der Tester-Rolle. Im Live-Spiel `TEST_TOOLS` leer lassen: Dann sperrt der Server die erweiterten Werkzeuge auch für Tester.

## Lizenz

MIT, siehe [LICENSE](LICENSE). Die mitgelieferte Bibliothek three.js in `server/public/vendor/three/` steht unter ihrer eigenen Lizenz.
