# Spielkonzept Byte City

Multiplayer-Aufbauspiel im Browser: Jeder Spieler baut ein IT-Systemhaus in derselben isometrischen Stadt auf und kämpft mit den anderen Spielern um dieselben Kunden. Das Spiel läuft im Hintergrund weiter, man steuert die Firma, statt dauernd zu klicken.

## Inhalt

1. [Vision](#vision)
2. [Entscheidungen und Annahmen](#entscheidungen-und-annahmen)
3. [Kernloop](#kernloop)
4. [Konten und gemeinsame Map](#konten-und-gemeinsame-map)
5. [Wettbewerb um Kunden](#wettbewerb-um-kunden)
6. [Wirtschaft](#wirtschaft)
7. [Mitarbeiter](#mitarbeiter)
8. [Leistungen und Aufträge](#leistungen-und-aufträge)
9. [Fortschritt](#fortschritt)
10. [Erfolge, Rangliste und Firmenprofil](#erfolge-rangliste-und-firmenprofil)
11. [Fairness gegen Dauerspieler](#fairness-gegen-dauerspieler)
12. [Grafik und UI](#grafik-und-ui)
13. [Technische Architektur](#technische-architektur)
14. [MVP und Roadmap](#mvp-und-roadmap)

## Vision

Arbeitstitel **„Byte City“**: Spieler gründen im Browser ein IT-Systemhaus in einer gemeinsamen, isometrischen Stadt und kämpfen um dieselben Kunden. Wer die besseren Leute, Einkaufspreise und Angebote hat, gewinnt die lukrativen Aufträge und wächst von der Garage zur Systemhaus-Gruppe.

- **Zielgruppe:** kleine Gruppen, die nebenbei spielen, etwa 10 bis 20 Minuten am Tag, ein paar Mal täglich kurz reinschauen.
- **Spielgefühl:** gemütlicher Aufbau wie in einem Städtebauspiel, dazu ein spürbarer Konkurrenzkampf („Max hat mir die Steuerkanzlei weggeschnappt“).
- **Alleinstellung:** IT-Alltag als Spielmechanik: Anfragen, Störungstickets, Server-Ausfälle, Lieferengpässe bei Hardware, Wartungsverträge, Fachkräftemangel. Wer in der IT arbeitet, erkennt sich wieder.

## Entscheidungen und Annahmen

**Festgelegt**

| Thema | Entscheidung |
| --- | --- |
| Zeitmodell | Asynchrone Echtzeit: Das Spiel läuft im Hintergrund weiter, auch offline. Man steuert die Firma über Richtlinien. |
| Welt | Dauerhafte Welt ohne Saisons. Der Admin kann sie in einer Verwaltung zurücksetzen. |
| Wettbewerb | Nur Konkurrenz, keine Kooperation. Abwerben von Kunden und Personal ja, Sabotage nur als Hackerangriff mit echtem Risiko (Polizei, hohe Strafe). |
| Zielgruppe | Kleine, geschlossene Gruppen: private Welten per Einladungscode, keine öffentlichen Welten. |
| Leistungen | Klassische IT-Systemhaus-Tätigkeiten. Softwareentwicklung gibt es als optionales zweites Standbein (Softwarebude ab Stufe 1, Entwicklerhaus mit eigenem Produkt ab Stufe 3). Im Spiel kommen keine echten Firmennamen vor. |
| Hosting | Self-Hosting per Docker Compose. |

**Annahmen, die noch geändert werden können**

| Thema | Annahme | Begründung |
| --- | --- | --- |
| Tempo | Projekte dauern Stunden, Anfragen laufen 4 bis 24 Stunden | Spieler sind selten gleichzeitig online. |
| Plattform | Desktop-Browser zuerst, Handy-Browser nutzbar | Das Spiel wird nebenbei gespielt, oft in der Pause. |
| Monetarisierung | Keine. Falls später: nur Kosmetik, kein Pay-to-Win | Fairness unter den Spielern ist wichtiger als Umsatz. |
| Sprache | Deutsch zuerst, Texte so angelegt, dass Englisch später leicht dazukommt | Die Zielgruppe ist zunächst deutschsprachig. |

## Kernloop

Der Kreislauf lautet: **Aufträge gewinnen, mit Mitarbeitern umsetzen, Geld und Ruf kassieren, in Leute, Büro und Ausstattung investieren, größere Aufträge gewinnen.** Ein Ruf-System sorgt dafür, dass gute Arbeit zu besseren Kunden führt.

**Pro Besuch (2 bis 5 Minuten)**

1. Fertige Projekte abliefern und Geld einsammeln.
2. Neue Anfragen ansehen und Angebote abgeben.
3. Freie Mitarbeiter auf gewonnene Projekte verteilen.
4. Auf Ereignisse reagieren (Server-Ausfall beim Kunden, Mitarbeiter will Gehaltserhöhung, Konkurrent unterbietet).

**Pro Tag**

- Neue Mitarbeiter einstellen oder schulen.
- Büro ausbauen, neue Abteilung oder neues Gebäude kaufen.
- Wartungsverträge pflegen und offene Störungstickets im Blick behalten.

**Langfristig**

- Von der Garage (1 Gründer) zur Systemhaus-Gruppe mit Hochhaus wachsen.
- In den Stadtteilen Kunden gewinnen und gegen die Konkurrenz verteidigen.
- Dauerhafte Rangliste. Setzt der Admin die Welt zurück, wandern die Platzierungen als Abzeichen ins Profil.

### Steuern statt klicken

Der Spieler ist Chef, nicht Sachbearbeiter: Er legt **Firmenrichtlinien** fest, und die Firma arbeitet danach selbstständig weiter.

- **Vertrieb:** „Biete automatisch auf Störungen und Backup-Projekte im Dorf und in der Kleinstadt, Preis 10 % unter Budget, nur wenn ein passendes Team frei ist.“
- **Projektzuweisung:** Freie Mitarbeiter werden automatisch dem passendsten offenen Projekt zugeteilt.
- **Verträge:** Wartungsverträge automatisch verlängern, solange die Zufriedenheit über 60 liegt.
- **Personal:** Bis zu einem Gehaltsbudget automatisch Bewerber mit bestimmten Skills einstellen.
- **Ereignisse:** Für jede Ereignisart eine Standardantwort (z. B. „Zusatzwünsche annehmen, wenn die Deadline hält“).

Neue Richtlinien schaltet man über Firmenstufen und Führungskräfte frei (z. B. Projektleiter). Am Anfang macht man mehr selbst, später steuert man nur noch die großen Entscheidungen: Spezialisierung, Standorte, große Anfragen, Partnerschaften. Ein **Tagesbericht** beim Einloggen fasst zusammen, was in der Abwesenheit passiert ist.

## Konten und gemeinsame Map

Jeder Spieler hat ein Konto und pro Welt genau eine Firma. Alle Firmen einer Welt stehen auf derselben Stadtkarte und sehen sich gegenseitig.

**Konten**

- Registrierung mit Benutzername und Passwort.
- Profil: Spielername, Avatar, Firmenlogo, Abzeichen aus früheren Welten.
- Einladungslinks für Mitspieler.

**Welten**

- **Private Welt:** Ein Spieler erstellt eine Welt, lädt per Code ein und wählt das Tempo.
- **Admin-Verwaltung:** Eigene Seite `/admin` mit eigenem Admin-Konto ohne Firma: Spieler einladen oder entfernen, Tempo ändern, Sicherungen zurückholen, Fehlerprotokoll und Welt zurücksetzen.
- Wer später einer laufenden Welt beitritt, bekommt einen Aufholbonus (siehe Fairness).

**Die Map**

- Isometrische Stadt aus 40 × 40 Kacheln, bewusst locker bebaut: Jedes Gebäude auf der Karte ist ein Kunde oder eine IT-Firma und lässt sich anklicken. Vier **Stadtteile** mit eigenen Kundengruppen, die man nach und nach freischaltet:
    - *Dorf (Start):* Handwerksbetriebe wie Schreinerei, Elektro, Sanitär, Kfz-Werkstatt, Bäckerei, Hofladen. Kleine Aufträge, Preis entscheidet.
    - *Kleinstadt (Stufe 2):* Steuerkanzleien, Arztpraxen, Apotheken, Schulen. DATEV, Microsoft 365, Schul-IT mit interaktiven Tafeln.
    - *Gewerbegebiet (Stufe 3):* Logistik, Großhandel, Druckereien, Autohäuser. Netzwerk, Telefonie, Produktionsdruck, Cloud-Server.
    - *Industriegebiet (Stufe 4):* Maschinenbau, Chemie, Zulieferer, Klinikum. Große Projekte, Security-Monitoring, Rechenzentrum. Hier zählen Ruf und Qualität mehr als der Preis.
- Ein Klick auf ein Kunden-Gebäude zeigt Anfrage, Betreuer und Zufriedenheit, ein Klick auf eine Firma deren Stufe, Firmensitz, Ausstattung und Kunden.
- Jede Firma bekommt ein **Grundstück** im Dorf und baut darauf ihren Firmensitz aus (siehe Firmen-Ausbau). Niederlassungen in anderen Stadtteilen kann man ab Stufe 3 kaufen. Seit 2.0.34 gehen Grundstücke nicht mehr aus (world/plots.js): In jedem Stadtteil bleibt mindestens eins frei, im Dorf zwei, sonst weist die Stadt ein neues aus. Entwicklerhäuser und Rechenzentren bekommen eigene Bauplätze.
- **Nähe zählt:** Ein Standort im Stadtteil gibt dort einen Bonus auf Kundengewinnung und kürzere Anfahrten für Vor-Ort-Einsätze.
- Kunden sind sichtbare Gebäude. Wer einen Kunden betreut, hat dort ein Fähnchen in seiner Firmenfarbe.

## Wettbewerb um Kunden

Spieler konkurrieren auf drei Wegen: **Anfragen** (einmalige Projekte), **Vertragskunden** (Managed Services, die man abwerben kann) und **Einkauf** (wer günstiger einkauft, kann günstiger anbieten).

### 1. Anfragen

Kunden-Gebäude veröffentlichen regelmäßig Aufträge, z. B. „Steuerkanzlei Huber braucht fünf neue Arbeitsplätze“. Jede Anfrage zeigt Budget, Deadline, benötigte Fähigkeiten (z. B. Techniker 3, Systemadmin 2) und eine Bieterfrist.

- Spieler geben ein **verdecktes Angebot** ab: Preis, zugesagte Lieferzeit und das geplante Team.
- Nach Ablauf der Frist bewertet der Server alle Angebote gleichzeitig. Es zählt nicht, wer zuerst klickt.
- Jeder Kunde gewichtet anders: Die Schule achtet vor allem auf den Preis, der Business-Park auf Ruf und Sicherheit.

```
Score = wP · Preis-Score + wZ · Kapazität + wQ · Team-Qualität + wR · Ruf + Nähe-Bonus
```

Das höchste Ergebnis gewinnt. Verlierer sehen danach ihren Platz und in welchem Punkt sie am schwächsten waren.

### 2. Vertragskunden

- Nach einem erfolgreichen Projekt schließt der Kunde einen **Wartungsvertrag** ab. Das bringt laufendes, sicheres Einkommen.
- Jeder Vertragskunde hat eine **Zufriedenheit** (0 bis 100). Sie sinkt bei Ausfällen, langsamen Tickets oder Preiserhöhungen.
- Fällt sie unter 50, können Konkurrenten ein **Abwerbe-Angebot** machen. Hier entsteht der direkte Kampf zwischen den Spielern.

### 3. Einkauf und Partnerschaften

- Hardware kauft man beim Großhändler. Mit mehr Volumen und Hersteller-Partnerschaften sinkt der Einkaufspreis.
- Bessere Einkaufspreise erlauben günstigere Angebote, ohne Verlust zu machen.

### Ruf

Ruf ist die wichtigste Langzeit-Währung. Er steigt mit pünktlichen, sauberen Projekten und sinkt bei Verspätungen, Ausfällen und abgebrochenen Aufträgen. Es gibt einen Gesamtruf und einen Ruf pro Branche (z. B. „Experte für Kanzleien“). Große Kunden laden nur Firmen ab einem bestimmten Ruf ein.

## Wirtschaft

Es gibt eine Hauptwährung, **Euro**, und zwei Fortschrittswerte, **Ruf** und **Know-how**. Keine Premiumwährung. Alle Zahlen sind Startwerte für das Balancing.

| Einnahmen | Ausgaben |
| --- | --- |
| Projekte (einmalig, 200 bis 100.000 €) | Gehälter (größter Posten) |
| Managed-Service-Verträge (laufend) | Miete und Strom je Gebäude |
| Hardware-Marge (PCs, Drucker, Tafeln) | Hardware-Einkauf |
| Managed Print: Preis pro gedruckter Seite | Fahrzeuge für Vor-Ort-Einsätze |
| Lizenzen weiterverkaufen (z. B. Microsoft 365) | Schulungen und Zertifizierungen |
| Boni für frühe Lieferung | Vertragsstrafen bei Verspätung |

**Regeln für das Gleichgewicht**

- **Laufende Kosten wachsen mit:** Mehr Mitarbeiter und Gebäude bedeuten höhere Fixkosten.
- **Liquidität:** Projekte zahlen 30 % bei Start und 70 % bei Abnahme.
- **Kredit:** Bei längerem Minus droht eine Notverwaltung (man verliert Mitarbeiter, aber nicht die Firma). Niemand scheidet aus.
- **Dynamische Nachfrage:** Bieten viele dieselbe Leistung an, sinken die Preise. Nischen lohnen sich.
- **Weltereignisse:** z. B. „Ransomware-Welle: Backup-Aufträge +50 % für 3 Tage“.

**Ranglisten-Wert:** Firmenwert = Barvermögen + Gebäudewert + wiederkehrende Einnahmen + Ruf-Bonus. Nachhaltiges Wachstum zählt mehr als ein kurzer Kontostand.

## Mitarbeiter

Mitarbeiter sind die knappste Ressource. Jeder ist eine kleine Figur mit Namen, die man im Büro sieht.

| Rolle | Stärke | Typischer Einsatz |
| --- | --- | --- |
| Techniker | Hardware, Vor-Ort-Einsätze | Arbeitsplätze, Drucker, Tafeln, Störungen |
| Systemadministrator | Server, Netzwerk, Microsoft 365 | Backup, Netzwerk, IaaS, Fernwartung |
| Security-Spezialist | Firewall, Endpoint, E-Mail-Security | Sicherheitsprojekte, Audits |
| Berater | Konzepte, Schulungen, Prozesse | Modern Work, Digitalisierung, DATEV |
| Servicedesk | Tickets annehmen, Fernwartung | Wartungsverträge zufrieden halten |
| Projektleiter | Weniger Verzögerung, mehr parallele Projekte | Ab Stufe 3 |
| Vertrieb | Bessere Einkaufskonditionen, mehr Einladungen | Kundengewinnung |

**Werte:** Skill-Level 1 bis 10 (steigt durch Erfahrung und Schulungen), Gehalt, Motivation 0 bis 100 (sinkt bei Dauerstress, steigt durch Kaffeeküche und Erfolge) und eine Eigenschaft (z. B. „Mentor: Junioren lernen schneller“).

**Einstellen und Halten:** Alle Firmen einer Welt teilen sich einen **Arbeitsmarkt**. Wer zuerst zugreift, bekommt die beste Systemadministratorin. Unzufriedene Mitarbeiter können abgeworben werden. Kündigen kostet eine Abfindung und Team-Motivation.

## Leistungen und Aufträge

Die Firma ist ein klassisches **IT-Systemhaus**: Sie entwickelt keine eigene Software, sondern betreut die IT ihrer Kunden. Geld kommt aus **Projekten** (einmalig) und **Managed-Service-Verträgen** (laufend).

| Leistungsbereich | Aufträge im Spiel | Freischaltung | Rollen |
| --- | --- | --- | --- |
| Managed Services | Störung beheben per Fernwartung, Wartungsvertrag, Monitoring | Start | Techniker, Systemadmin, Servicedesk |
| IT-Infrastruktur | Arbeitsplätze einrichten, Server, Netzwerk, Cloud-Server (IaaS) | Start, Netzwerk ab Stufe 2, IaaS ab Stufe 3 | Techniker, Systemadmin |
| IT-Security | Backup, E-Mail-Security, Endpoint Security, Firewall | Backup ab Start, Rest ab Stufe 2 | Systemadmin, Security |
| Managed Print | Multifunktionsdrucker, Etikettendrucker, Produktionsdruck, Druckerwartung | Start, Produktionsdruck ab Stufe 3 | Techniker |
| Modern Work | Microsoft 365, Teams, Cloud-Telefonie, Dokumentenmanagement | Stufe 2 | Berater, Systemadmin |
| Digitalisierung | Strategie- und Prozessberatung, IT-Projektmanagement | Stufe 3 | Berater, Projektleiter |
| Branchenlösungen | Kanzlei-IT mit DATEV, Schul-IT mit interaktiven Tafeln | Stufe 2 bis 3 | gemischt |

### Ablauf eines Projekts

1. **Angebot gewonnen:** 30 % Anzahlung, Team zuweisen.
   Mit der Richtlinie „automatisch zuweisen“ kommen passende Leute zuerst auf die dringendsten Projekte. Fachfremde helfen nur aus, wenn sonst niemand passt, bald niemand frei wird oder der Termin wackelt, und wechseln, sobald es Passendes für sie gibt. Von Hand eingeteilte Leute und der Servicedesk bleiben, wo sie sind.
2. **Umsetzung vor Ort oder per Fernwartung:** Fortschritt in Echtzeit, abhängig von Skill, Motivation und Teamgröße. Fachfremde Leute arbeiten halb so schnell.
3. **Ereignisse unterwegs:** z. B. „Lieferengpass bei Notebooks“, „Kunde meldet Störung mitten in der Umstellung“, „Techniker krank“.
4. **Abnahme:** Qualität und Pünktlichkeit bestimmen Restzahlung und Ruf.
5. **Managed Service:** Der Kunde wird Vertragskunde.

Hardware kauft die Firma ein und verkauft sie mit Marge weiter. Wer offline ist, verliert nichts: Ereignisse greifen nach einigen Stunden mit einer Standard-Entscheidung.

### Managed-Service-Verträge

- Nach jedem Projekt schließt der Kunde einen Wartungsvertrag ab (Prototyp: 4 % des Auftragswerts pro Spieltag).
- Vertragskunden melden laufend Störungen als Tickets. Werden sie nicht gelöst, sinkt die Zufriedenheit.
- Gewinnt ein Konkurrent beim selben Kunden einen Auftrag, übernimmt er nach Abschluss den Vertrag.
- Ausbaustufen: Monitoring, 24/7-Bereitschaft, Managed Print mit Seitenpreis.

### Managed Services (Zusatzdienste)

Der Wartungsvertrag ist nur der Anfang. Bestandskunden kann man einzelne Dienste verkaufen, jeder mit eigenem Tagespreis, Aufwand für das Team und eigener Wirkung. Angebote macht der Spieler von Hand in der Kundenkarte (Chefsache, keine Richtlinie).

| Dienst | ab Stufe | Wirkung |
|---|---|---|
| 🛡️ Managed Virenschutz | 1 | wehrt viele Cyberangriffe ab |
| 📈 Monitoring & Patch-Management | 1 | rund um die Uhr überwacht, Updates eingespielt: viel weniger Tickets und Störungen, Notfälle oft vorher abgefangen, etwas Angriffsschutz |
| 💾 Managed Backup | 1 | begrenzt den Schaden nach Ransomware |
| 🖨️ Managed Print | 1 | Toner und Wartung, etwas zufriedenere Kunden |
| 🎧 Helpdesk-Flatrate | 1 | deutlich zufriedenere Kunden, braucht Servicedesk |
| 📒 IT-Dokumentation | 1 | etwas zufriedenere Kunden |
| 🧱 Managed Firewall | 2 | starker Angriffsschutz |
| ☁️ Microsoft-365-Betreuung | 2 | zufriedenere Anwender |
| 🌐 Managed Network | 3 | weniger Störungen |
| 🎣 Security-Awareness | 3 | weniger erfolgreiche Angriffe |
| 🖥️ Managed Workplace | 3 | weniger Störungen, zufriedenere Kunden |
| 🚑 Notfall-SLA 24/7 | 4 | Notfälle werden automatisch erledigt |

- **Bedarf:** hängt von Branche (Kanzlei will Backup, Fabrik Monitoring, Bauernhof eher wenig), Charakter (Technikfan, Sparfuchs, Perfektionist …) und Stadtteil ab. Der Spieler sieht nur einen Eindruck: 🔥 großes Interesse, 🙂 vielleicht, 🤷 eher kein Bedarf.
- **Angebot:** Preis per Regler (70 bis 160 % vom üblichen Preis). Der Kunde überlegt ein paar Stunden. Zufriedene Stammkunden sagen bei fairem Preis fast immer ja, auch wenn der Bedarf klein ist. Bei unzufriedenen oder fremden Kunden zählen Bedarf und Preis viel stärker. Nach einer Absage ein paar Tage Pause. Mehrere Angebote innerhalb eines Tages nerven den Kunden.
- **Aufwand:** Jeder Dienst belastet den Support wie ein Stück Wartungsvertrag. Zu viele Dienste für zu wenige Leute machen Kunden unzufrieden, dann kündigen sie einzelne Dienste.
- **Kündigung:** zu teuer, schlechte Betreuung, oder der Kunde wechselt den Wartungsdienstleister und nimmt Dienste oft mit.
- **Konkurrenz:** Unzufriedene Kunden anderer Firmen kann man mit einzelnen Diensten locken, auch mit Diensten, die sie schon woanders haben (klappt eher, wenn man günstiger ist). Computer-Firmen verkaufen ebenfalls Dienste.
- **Aus Projekten:** Was ein Projekt einrichtet, betreut die Firma danach weiter. Backup-Lösung → Managed Backup, Drucker → Managed Print, Netzwerk und Firewall → Managed Firewall, Arbeitsplätze → Virenschutz und Patch-Management usw. (`SERVICES[].ms`). Der Dienst kommt nach Abschluss zum üblichen Preis in den Vertrag, ein Dienst bei der Konkurrenz wird dabei ersetzt. Fehlt Stufe oder passende Person, bleibt es beim einmaligen Projekt. Die Anfrage zeigt vorher, was danach weiterläuft.
- **Cyberangriffe:** Vertragskunden werden selten angegriffen. Schutzdienste wehren ab (Ruf-Plus für den Anbieter), ein Backup rettet die Daten. Ohne Schutz ist der Kunde am Boden, und danach plötzlich offen für Sicherheitsdienste.

### Treue Stammkunden

Ein zufriedener Kunde hat keinen Grund zu wechseln. Deshalb gilt für Bestandskunden:

1. **Direktanfragen:** Ist ein Wartungskunde zufrieden, fragt er neue Aufträge zuerst nur bei seinem Dienstleister an. Die Konkurrenz sieht die Anfrage nicht. Bei fairem Preis (zufriedenere Kunden akzeptieren etwas Aufschlag) sagt er fast immer ja. Ist das Angebot zu teuer oder kommt keins, fragt er alle an, das alte Angebot bleibt im Rennen, und die Stimmung leidet etwas.
2. **Kundenpflege:** Kundentermin (Fahrt auf der Karte, kleine Kosten), Jahresgespräch (kostenlos, der Kunde erwähnt dabei oft einen Dienst, für den er sich interessiert, 💡) und kleine Aufmerksamkeit (Präsent). Je nach Charakter kommt das unterschiedlich an. Danach ein paar Tage Pause. Ein Projekt vor Ort zählt auch als Kontakt.
3. **Vernachlässigung:** Ohne Kontakt sinkt ab einer Woche die Stimmung, die der Kunde höchstens erreichen kann, langsam ab (bis knapp unter „zufrieden“). Angezeigt wird nur ein Eindruck („hat lange nichts von dir gehört“, 💤).
4. **Erst bei Unzufriedenheit** gibt es offene Anfragen, Vergleichsangebote und Abwerben durch die Konkurrenz.

Simulation (60 Tage, 80 Läufe, jeweils eine Spielerfirma gegen drei Computer-Firmen): mit Kundenpflege etwa 112k Firmenwert, ohne etwa 102k. Upsell zum üblichen Preis, nur wenn das Team Luft hat, etwa 115k mit rund 3 Diensten. Wer Dienste verkauft, ohne auf die Auslastung zu schauen, überlastet den Support und verliert unterm Strich.

### Stadtteile spielen sich unterschiedlich

- **Kundengröße:** schwankt innerhalb eines Stadtteils (Dorf meist klein, Industrie groß). Sichtbar nur als Eindruck („rund 40 Arbeitsplätze“). Größere Kunden bringen mehr Budget und Wartungsgeld, machen mehr Arbeit und belasten den Support stärker. Die Karte zeichnet Gebäude weiter nach `size`, die Wirtschaft rechnet mit `scale`.
- **Mindestteam:** Große Kunden wollen mehrere passende Leute gleichzeitig (Größe 3: 2 Leute, Größe 4: 3, Größe 5: 4).
- **Referenzen:** Das Gewerbegebiet will 2 fertige Projekte aus der Kleinstadt sehen, die Industrie 2 aus dem Gewerbegebiet. Bestehende Firmen bekommen sie für bereits erreichte Stufen geschenkt.
- **Zertifikate:** DATEV-Partner (DATEV-Arbeitsplätze), Cloud-Zertifikat (IaaS), Microsoft-Partner (Modern Workplace), Security-Zertifikat (SOC, Rechenzentrum). Eine Person aus dem Team macht es über eine Schulung (Bereich Team, Schulungsraum macht es günstiger). Geht die Person, ist das Zertifikat weg.
- **Vormerken:** Ist jemand gerade beschäftigt, lassen sich Schulung oder Zertifikat vormerken (wird gleich bezahlt, beim Abbrechen erstattet). Sie starten, sobald die Person Luft hat. Bis dahin plant die Automatik die Person für keine neuen Projekte oder Tickets ein, ein laufendes Ticket wird noch fertig gemacht.

### Servicedesk und Tickets

- Wartungskunden melden Tickets („Drucker druckt nur noch Hieroglyphen“), große Kunden öfter. Monitoring & Patch-Management, Network und Workplace verhindern viele davon.
- Servicedesk-Leute arbeiten Tickets immer ab. Mit der Richtlinie „Freie Leute helfen mit“ springen auch Leute ohne Projekt ein. Von Hand: „Jemanden schicken“ (schnellste freie Person, etwas schneller als sonst).
- **Geduld:** Dorf bis zu zwei Tage, Kleinstadt ein Tag, Gewerbe etwa 10 Stunden, Industrie wenige Stunden, große Kunden noch weniger. Ungeduldige Charaktere warten kürzer, die Helpdesk-Flatrate macht geduldiger. SLA-Kunden kommen immer zuerst dran, sind aber besonders verärgert, wenn es dauert.
- Erledigte Tickets heben die Stimmung ein wenig, liegengebliebene drücken sie deutlich. Das ersetzt die frühere reine Kapazitätsrechnung für Wartungskunden.
- Reihenfolge: verärgerte Kunden zuerst, dann SLA-Kunden, dann wessen Geduld zuerst endet. Ist für einen verärgerten Kunden niemand frei, wird jemand von einem ruhigen Ticket abgezogen (nicht von Hand Geschickte).
- Anzeige: schlanke Liste im Bereich Kunden mit Emoji-Stimmung (🙂 😐 😤 😠), wer dran ist, ein schmaler Fortschrittsbalken ohne Zahl, keine Uhren. Ein Tipp auf den Kunden zeigt ihn auf der Karte.

### Konzerne

Pro Welt gibt es vier Konzerne als riesige Kunden (Bau über 3×3 Kacheln, kind 'corp', Aussehen über cu.look). Die Namen sind ausgedacht und zwinkern nur leicht: Elchheim Möbel, Gugelhupf Suchdienste, Birnbaum Elektronik, Dschungelpaket Versand, Volksflitzer Werke, Bohnenstern Kaffeehäuser.

Dazu kommen seit 2.0.20 Konzerne mit festem Standort (CORPS mit `site` und `group`, world/konzerne.js). Sie werden nicht ausgelost, sondern stehen in jeder Welt; laufende Welten bekommen sie beim Update, kleine Kunden im Weg ziehen im selben Stadtteil um. In Salzhafen (group 'hafen'): Kistenkönig Reederei, Böenwerk Offshore, Kapitän Krabbe Fischstäbchen, Pfeffersack Handelshaus. Zusätzliche Felder: `ref` (Stadtteil für Referenzen), `kritis`, `prod` (eigenes Software-Produkt), `onsite` (abweichende Werte zu ONSITE), `extra` (Hinweis für Spieler). Die Gebäude zeichnet public/js/konzern-bau.js. Seit 2.0.21 gehört Space-Z dazu (group 'raumhafen', `lvl` 65, `scale` 6, `place` als Ortsangabe): Das Gelände zeichnet raumfahrt.js, eigene Leistungen startleit, antennen und bordnetz, die Rakete trägt Farbe und Logo der Firma mit dem Wartungsvertrag. Seit 2.0.22 in Funkelfurt (group 'funkelfurt', `site: 'frei'` = freiester 3×3-Platz im Stadtteil): Sparstrumpf Bank (`sat` 80), Pillepalle Pharma (`fcert` dsgvo), Dauerglotz Streaming (`onsite.evening`, Einsätze erst ab 18 Uhr).

- Sie arbeiten erst mit Firmen ab Stufe 4, wollen 2 Referenzen aus dem Industriegebiet und jeweils ein bestimmtes Zertifikat.
- Eigene Großprojekte: Arbeitsplatz-Rollout, Cloud-Migration, Security-Audit (40.000 bis 90.000 € vor Größenzuschlag, sehr viel Arbeit), dazu RZ, SOC, Workplace usw.
- Mit rund 450 Arbeitsplätzen brauchen sie ein Team von mindestens 4 passenden Leuten, melden viele Tickets und haben kaum Geduld.
- Anfragen laufen länger (18 bis 30 Stunden) und stehen im Stadtgeflüster. Wartung zahlen sie anteilig weniger (2,2 % statt 4 %, bis 1.5.10 1,2 %), absolut aber sehr viel.
- Seit 1.5.11 schwerer zu halten (world/onsite.js, ONSITE in data.js): Einen Wartungsvertrag gibt es nur mit mindestens 3 Technikern. Etwa alle 2 bis 3 Spieltage will der Konzern einen Vor-Ort-Einsatz mit 2 bis 3 Technikern für 4 bis 7 Stunden, Frist 30 Stunden. Die Automatik schickt freie Techniker hin, 8 Stunden vor der Frist auch automatisch verteilte von Projekten. Bezahlung 60 € je Technikerstunde (verspätet die Hälfte). Verpasste Frist: Stimmung sinkt um 14, 28, 42 ..., alle 12 Stunden erneut. Konzerne holen schon unter Stimmung 70 Vergleichsangebote ein und kündigen unter 20 statt 15 (Ruf minus 40).

### Funktionen für eigene Software (24 seit 2.0.33)

- `FEATURES` in data.js: 14 gemeinsame und 10 je Produktart, jedes große Update baut eine ein. Die Wirkung (`eff`) ist verdeckt, Spieler sehen nur Stichworte.
- `pull` (Datenübernahme) zieht unzufriedene Nutzer der Konkurrenz an, `port` wirkt nur in Salzhafen, `slow` bremst alle weiteren Versionen.
- Ab der 17. Funktion zählt jede nur noch zu einem Viertel für Bekanntheit, Zufriedenheit und Verkaufspreis (`FEAT_FULL`, `FEAT_REST`). Der Preisaufschlag durch Funktionen steigt ab 40 % nur noch halb so schnell.

### Glasfaser in den Dörfern (Wettbewerb seit 2.0.23)

- `W.fiber[dorf] = { done, guard, nets, rents }` (world/fiber.js, Werte in `FIBER`). `done` heißt: Das Dorf ist am Netz, Betriebe fragen an. Alte Stände (eine Leitung je Dorf) stellt `moveFiber` einmal um.
- Seit 2.0.28 sind es 20 Dörfer: sechs neben der Stadt und 14 am Straßennetz im Umland. Preis: 12.000 € plus 250 € je Feld, ab dem 50. Feld 100 €. Je eigenem Netz, das die Firma schon hat, kommen 20 % dazu. Obergrenze eigener Netze nach Firmenstufe (`FIBER.own`): 3 ab Stufe 29, dann 40, 50, 60, 75 und 90 je eines mehr. Beim normalen Tarif ist das erste Netz nach 47 bis 62 Spieltagen bezahlt.
- Bau und Ausbau binden eine Person mit dem Zertifikat `fiber1` für die ganze Bauzeit (`sendFitter`, `busyUntil` und `e.fiber`). Frei geht vor, sonst wird jemand aus einem automatisch verteilten Projekt geholt. Baustellen von früher haben niemanden eingetragen und werden trotzdem fertig.
- Nachfrage: Bis sechs Dörfer am Netz (`FIBER.asks`) fragt jedes voll an, darüber verteilt sich dieselbe Menge auf alle.
- Der Erste bekommt alle Haushalte (36 bis 66 je Dorf) und 14 Spieltage Schutzzeit. Danach bis zu 3 eigene Netze (weitere kosten 25 % weniger) und 2 Mitnutzer.
- Einnahme je Haushalt und Tag: günstig 8 €, normal 10 €, teuer 13 €. Zugkraft (verdeckt): 1,6 / 1 / 0,55, bei teuer machen höchstens 72 % mit. Allein ist normal am besten, im Wettbewerb liegen die Tarife nah beieinander.
- Tempo in drei Stufen: mehr Zugkraft und etwas mehr Einnahme je Haushalt. Die Haushalte nähern sich ihrem Ziel über etwa eine Woche.
- Mitnutzen ab Stufe 20 mit Netzwerk Basis, 2.500 €, höchstens 2 Dörfer je Firma, 60 % der Zugkraft des besten Netzes, 40 % der Einnahmen gehen an dessen Besitzer. Ein späterer eigener Bau nimmt die Haushalte mit. Seit 2.0.24 jederzeit kündbar, ohne Geld zurück.
- Computerfirmen bauen keine Netze.

### Große Karte und Nachfrage

Die Karte hat jetzt 80×64 Kacheln mit elf Stadtteilen und einem See (seit 1.5.9 rechts Altstadt und Ausflugsgebiet, mit Platz für große Freizeitkunden). Die Nachfrage verteilt sich auf alle Kunden, die Gesamtmenge hängt an der Zahl der aktiven Firmen (seit 1.8.0 Faktor bis 6, siehe `DEMAND` in world/core.js; aktiv ist, wer in den letzten drei echten Tagen gespielt hat). Untergrenze ist die frühere Rechnung über alle Firmen mit Faktor bis 3. Die Gesamtmenge ist seit 1.8.0 um die Hälfte angehoben (`DEMAND.scale` 1,2 statt 0,8), weil mit der Zeit immer mehr Kunden zuerst nur ihren Dienstleister fragen und die offene Börse sonst leerer wird. Simulation (60 Tage, 30 Läufe, eine Spielerfirma gegen drei Computer-Firmen): Ausgewogen etwa 145k Firmenwert, Neuling etwa 113k. Der Aufstieg geht schneller (Stufe 4 meist um Tag 50), weil es mehr Kunden ohne Wartungsvertrag gibt. Bei mehr Spielern verteilt sich das wieder.

### Hausbank und Notverwaltung

- **Kredit:** In den Chefsachen kann man jederzeit Geld leihen (8 % Gebühr). Wie viel die Bank gibt, hängt von Stufe und täglichen Wartungseinnahmen ab. Zurückgezahlt wird automatisch, sobald mehr als 1.500 € auf dem Konto sind, oder auf Knopfdruck. Offene Kredite zählen beim Firmenwert als Schulden.
- **Überbrückungskredit:** Fällt das Konto unter −1.000 €, springt die Bank von selbst ein (12 % Gebühr). Solange er läuft, kann man niemanden einstellen.
- **Notverwaltung** gibt es nur noch, wenn die Bank nichts mehr gibt und das Konto im Minus bleibt: Dann geht alle 24 Spielstunden die Person mit dem höchsten Gehalt. In der Simulation rutschen normale Strategien nie unter −2.000 €, nur völlig überbesetzte Firmen streifen die Grenze kurz.
- **Admin:** Im Bereich Admin lässt sich eine einzelne Firma zurücksetzen. Name und Farbe bleiben, alles andere startet neu (mit Aufholbonus, falls die anderen schon weiter sind).

### Kundennamen

Mehr Abwechslung: Nachnamen (keiner doppelt in einer Welt), zwei Nachnamen („Huber & Lang Steuerberater“), Ortsbezüge („Holzwerkstatt Sonnenhang“), Vornamen („Annas Blumenladen“), Kürzel („MBT Metallbau“) und fertige Fantasienamen („Kühlhaus Polarstern“). Gleiche Branche möglichst nur einmal je Stadtteil. Bestehende Welten benennen Kunden mit doppeltem Nachnamen einmal um.

Simulation nach Stadtteilen und Tickets (60 Tage, 40 Läufe, eine Spielerfirma gegen drei Computer-Firmen): Ausgewogen etwa 75k Firmenwert, mit Upsell etwa 77k, Neuling etwa 65k. Etwas härter als vorher, weil große Kunden Team, Referenzen und Zertifikate brauchen.

- Ältere Simulation (60 Tage, 30 Läufe): Wer seinen Kunden täglich passende Dienste zum üblichen Preis anbietet, endet im Schnitt mit etwa 3 bis 5 Diensten und etwas mehr Firmenwert als ohne Upsell. Zu teure Angebote (135 %) werden fast immer abgelehnt.

## Fortschritt

Fortschritt läuft auf drei Achsen: **Firmenstufe** (was man darf), **Gebäude** (was man sieht) und **Forschung** (worin man besonders gut ist). Ein aktiver Spieler erreicht Stufe 5 nach etwa 4 bis 6 Wochen.

| Stufe | Name | Aufstieg durch | Schaltet frei |
| --- | --- | --- | --- |
| 1 | Garagen-Startup | Spielstart | Störungen, Arbeitsplätze, Backup, Drucker, Dorf |
| 2 | Kleines Systemhaus | Ruf 60, 5 Projekte | Microsoft 365, Netzwerk, Security, Telefonie, DATEV, Kleinstadt, Ausbau zum Ladenbüro |
| 3 | IT-Dienstleister | Ruf 400, 20.000 € Umsatz | Schul-IT, IaaS, Digitalisierungsberatung, Produktionsdruck, Gewerbegebiet, Bürohaus, 1 Niederlassung |
| 4 | Regionales Systemhaus | Ruf 1.500, 5 Wartungsverträge | Security-Monitoring, Rechenzentrum, Modern Workplace, Industriegebiet, Firmenzentrale, 2 Niederlassungen |
| 5 | Systemhaus-Gruppe | Ruf 3.000, Firmenwert 1,5 Mio. € | Tech-Campus, 3 Niederlassungen |
| 6 | IT-Konzern | Ruf 6.000, Firmenwert 3 Mio. €, ISO 27001, ein Konzern als Wartungskunde (nur Spieler) | Eigenes Rechenzentrum, Campus-Extras, Software-Zentrale (zweites Produkt), Wahrzeichen-Aufträge, KI-Einführung, Zero Trust, Notfall-RZ |

### Firmen-Ausbau

Die Firmenstufe erlaubt den nächsten Ausbau, gebaut wird er mit eigenem Geld. So entscheidet jeder selbst, wann sich die größere Miete lohnt, und auf der Karte sieht man sofort, wer es geschafft hat.

| Gebäude | Ab Stufe | Preis | Bauzeit | Arbeitsplätze | Kosten pro Tag | Bonus bei Anfragen | Auf der Karte |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Garage | 1 | Start | | 3 | 60 € | | Garage mit Rolltor |
| Ladenbüro | 2 | 8.000 € | 8 Std. | 6 | 250 € | +1 | Kleines Bürogebäude mit Schaufenster |
| Bürohaus | 3 | 30.000 € | 16 Std. | 10 | 800 € | +2 | Drei Etagen, Parkplätze für Servicewagen |
| Firmenzentrale | 4 | 90.000 € | 24 Std. | 16 | 2.000 € | +3 | Glasbau mit leuchtendem Logo auf dem Dach |
| Tech-Campus | 5 | 250.000 € | 48 Std. | 25 | 4.000 € | +4 | Turm mit Nebengebäuden und Hubschrauberlandeplatz |

- **Bauzeit:** Während des Baus steht ein Baugerüst mit Kran auf der Karte, der Betrieb läuft normal weiter.
- **Räume** sind kleine Ausbauten, die man einzeln kauft und am Gebäude sieht: Kaffeeküche (Sonnenschirm und Bänke vor der Tür), Schulungsraum (Anbau), Vertriebsbüro (Leuchtreklame), Serverraum (Antennen und Satellitenschüssel auf dem Dach, Voraussetzung für Cloud- und Rechenzentrumsaufträge), Lounge (Dachterrasse).
- **Niederlassungen** (ab Stufe 3, 20.000 €, 300 € pro Tag): kleines Büro in Firmenfarbe in einem anderen Stadtteil. Bringt dort den Nähe-Bonus und 2 Arbeitsplätze. Höchstens Stufe minus 2 Niederlassungen. Seit 2.0.35 auch als gemietetes Büro (5.000 €, 650 € pro Tag, `rent: true`, steht im Haus eines Kunden, zählt nicht zum Firmenwert, nach rund 43 Tagen teurer als ein eigenes Haus). Schließen bringt beim eigenen Haus 40 % des Baupreises zurück (`BRANCH.back`). Seit 2.0.39 bis zu acht (`BRANCH.at`: 30, 39, 48, 59, 65, 72, 80, 90). Das sechste, siebte und achte eigene Haus kostet das Doppelte, Dreifache und Vierfache (`branchPrice`), ebenso der Einstieg beim Mieten ab dem sechsten Standort. Der bezahlte Preis steht in `paid` und zählt für Firmenwert und Schließen.
- **Stützpunkte auf dem Land** (seit 2.0.38, world/posts.js, `POST` in data.js): 8.000 €, 200 € pro Tag, keine Arbeitsplätze, eigene Obergrenze (1 ab Stufe 29, dann 40, 50, 60, 75, 90). Gilt für alle Dörfer im Umkreis (`reach`, Rechnung in `postFor`): halbe Anfahrt gegenüber dem Firmensitz und Nähe-Bonus. Jedes Dorf hält dafür feste Bauplätze am Ortsrand frei (`pads` in dorf-karte.js). Sind sie belegt, teilt man sich das Haus eines Betriebs (`shared: true`, nicht auf der Karte, zählt nicht zum Firmenwert).
- **Firmenwert:** Gebäude zählen mit 60 % ihres Preises, Räume mit 50 %.

**Spätere Ideen für Räume:** Arbeitsplätze (mehr Mitarbeiter), Kaffeeküche und Lounge (Motivation), Schulungsraum (schnellere Skills), Serverraum und später Rechenzentrum (Voraussetzung für IaaS und Backup als Dienst), Lager (Hardware-Vorrat), Vertriebsbüro (mehr Einladungen), Deko (rein optisch).

**Forschung (Know-how):** Entsteht durch abgeschlossene Projekte und schaltet Spezialisierungen frei, z. B. *Microsoft-Partner* (+15 % Tempo bei Microsoft-365-Projekten), *ITIL-Prozesse* (Tickets schneller gelöst), *Zertifizierte Sicherheit* (Zugang zu Business-Park-Aufträgen). Jede Forschung wird teurer als die letzte, also muss man sich spezialisieren.

## Erfolge, Rangliste und Firmenprofil

Neben dem Firmenwert in der Rangliste gibt es zwei Arten von Erfolgen. Beide sind locker formuliert und zeigen keine exakten Prozentwerte.

**Wochentitel:** Eine Spielwoche hat 168 Spielstunden (bei Tempo „Normal“ eine echte Woche, bei „Täglich“ ein echter Tag, bei „Schnell“ knapp drei Stunden). Am Ende der Woche bekommt die beste Firma je Kategorie einen Titel. Jede Firma holt höchstens zwei Titel pro Woche, damit sich die Titel verteilen. Für jeden Titel gibt es eine Mindestleistung, damit niemand für „nichts“ gewinnt.

| Titel | Wofür |
|---|---|
| 👑 Umsatzkönig | am meisten Geld reingeholt |
| 💖 Kundenliebling | zufriedenste Wartungskunden (ab 3 Verträgen) |
| 🎯 Auftragsjäger | die meisten Anfragen gewonnen |
| ⚙️ Projekt-Maschine | die meisten Projekte fertig |
| 🚀 Ruf-Rakete | am meisten Ruf dazugewonnen |
| 🦊 Abwerbe-Profi | Kunden und Leute von der Konkurrenz geholt |
| 🧲 Personalmagnet | die meisten neuen Leute |
| 🌟 Shootingstar | beste Firma, die höchstens zwei Wochen alt ist |
| 🐦 Pechvogel | die meisten verlorenen Anfragen und Pannen, mit Augenzwinkern |

In der Rangliste läuft das Rennen der aktuellen Woche mit: Wer liegt „knapp“ oder „deutlich“ vorne, und ob man selbst „dicht dran“ ist. Frühere Wochen stehen darunter. Titelträger tragen die Plaketten auf der Karte über ihrem Firmensitz.

**Abzeichen:** 29 Abzeichen für Meilensteine, zum Beispiel Erster Handschlag, Profi-Werkstatt, Sechsstellig, Millionär, Platzhirsch, Raus aus der Garage, Tech-Campus, Schlauer Fuchs, Kopfjäger, Lehrgeld oder Comeback. Noch fehlende Abzeichen sieht man grau mit dem Hinweis, was fehlt. Ein neues Abzeichen gibt es mit Meldung, Klang und Sternen über dem Firmensitz.

**Firmenprofil:** Jede Firma wählt ein Logo aus 16 Symbolen und 4 Formen in ihrer Firmenfarbe, dazu einen Slogan (bis 40 Zeichen) und den Namen. Das Logo steht als Schild am Firmensitz und an den Niederlassungen und im Namensschild auf der Karte. Den Slogan sieht man beim Drüberfahren und in der Firmenkarte.

## Fairness gegen Dauerspieler

Wer 15 Minuten am Tag spielt, soll realistisch unter die besten drei kommen können.

- **Verdeckte Angebote mit fester Frist:** kein Klick-Vorteil für Dauer-Online.
- **Richtlinien statt Klicks:** Die Automatisierung erledigt Routine für alle gleich gut.
- **Aktionspunkte für starke Eingriffe:** z. B. „Crunch-Zeit“ kostet Energie, die sich langsam auflädt (maximal 3 Ladungen).
- **Abnehmender Ertrag:** Je mehr Aufträge eine Firma gleichzeitig in einem Stadtteil hat, desto schlechter ihr Score dort.
- **Aufholbonus:** Firmen unter dem Median bekommen mehr Know-how und günstigere Kredite. Späteinsteiger bekommen passendes Startkapital.
- **Schutz für Neue:** 48 Stunden kein Abwerben.
- **Dorf-Kontingent:** Kleine Aufträge im Dorf sind ab Stufe 3 gesperrt.
- **Eröffnungs-Anfragen:** Jede neue Spielerfirma bekommt garantiert 2 bis 3 Direktanfragen, die erste sofort nach der Gründung. Bevorzugt Kunden ohne Dienstleister in der Nähe, notfalls auch Kunden der Konkurrenz. Mit fairem Preis sagt der Kunde fast sicher ja.
- **Mehrere Ranglisten:** Firmenwert, bester Ruf, zufriedenste Kunden, bester Neueinsteiger.
- **Kein Pay-to-Win.** Zusätzlich steigen die Fixkosten großer Firmen überproportional, damit Führende nicht uneinholbar davonziehen.

## Spielgefühl: Eindrücke statt Zahlen

Grundsätze: Das Spiel soll nicht überladen sein, Spieler sollen überrascht werden und Fehlentscheidungen treffen können, und es darf gern lustig sein.

- **Eindrücke statt exakter Werte:** Kunden zeigen eine Stimmung (😊 sehr zufrieden, 🙂 zufrieden, 😐 wirkt etwas unruhig, 😟 unzufrieden, 😠 kurz vor der Kündigung) und ein Preisgefühl („findet den Preis fair“, „etwas hoch“, „viel zu teuer“). Mitarbeiter sind „hoch motiviert“ bis „denkt an Kündigung“. Keine Prozentwerte für Wechselwahrscheinlichkeit, Zufriedenheit oder Abwerbechancen.
- **Verdeckte Angebote bleiben verdeckt:** Bei den Anfragen steht nur „Noch keine Konkurrenz in Sicht“, „Es gibt Interessenten“ oder „Heiß umkämpft“. Nach einer Niederlage heißt es „Das war knapp“ oder „Da fehlte einiges“ und woran es am meisten hakte.
- **Humor:** Kundenstimmen nach Projekten („Und das Internet ist jetzt auch schneller?“), Ausreden bei Krankmeldungen, kleine Tickets („Die Maus war ein Tacker“), Notfälle mit Augenzwinkern, Gehaltswünsche mit fragwürdigen Begründungen.

### Anfragen

Aufträge stehen nicht auf der Karte, sondern im Bereich „Anfragen“ (Filter nach Stadtteil, nur bietbare, nach Frist oder Größe). Die Karte zeigt Gebäude, Firmenwagen und kurze Symbole für das, was gerade passiert (Auftrag gewonnen, Projekt fertig, neue Leute, Ärger beim Kunden). Ein Klick auf ein Gebäude zeigt Kunde oder Firma.

### Mitarbeiter mit verdeckten Fähigkeiten

- Bewerber zeigen nur eine **Lebenslauf-Spanne** („Stufe 3 bis 5“) und einen Satz aus Zeugnis oder Gespräch. Der kann passen oder in die Irre führen.
- Die **wahre Stufe** zeigt sich erst bei der Arbeit: nach etwa 8 Arbeitsstunden grob, nach 24 genau. Manche sind besser als ihr Lebenslauf, Blender schlechter.
- **Verborgene Eigenschaften:** Naturtalent (lernt schneller), Macher (arbeitet zügiger), Gemütlich (langsamer) und selten eine **Katastrophe**: löscht Datensicherungen, öffnet Phishing-Mails, legt Server lahm, bestellt falsche Hardware. Das kostet Ruf, Geld und Kundenzufriedenheit.
- **Probezeit:** In den ersten 48 Spielstunden kostet eine Kündigung keine Abfindung.
- **Abwerben von Mitarbeitern:** Der Flurfunk verrät, wer bei der Konkurrenz unzufrieden ist (nur vage: „gilt als richtig gut“, „will dringend weg“, Gehalt nur ungefähr). Mit einem guten Gehaltsangebot wechselt die Person vielleicht. Je unzufriedener und je besser das Angebot, desto eher. Was sie wirklich kann, zeigt sich erst nach dem Wechsel.
- Deutsche Vor- und Nachnamen.

### Richtlinien mit Grenzen, Chefsachen von Hand

- Richtlinien erledigen Routine: Leute auf Projekte verteilen, auf kleine Aufträge bieten, einstellen. Automatisch geboten wird nur bis zu einem Budget je Firmenstufe (2.000 € auf Stufe 1 bis 12.000 € auf Stufe 5). Größere Aufträge, Ausbau, Räume, Niederlassungen, Abwerben, Schulungen, Kündigungen und Wartungspreise bleiben Handarbeit.
- Alles Automatische steht mit 🤖 im Bericht und lässt sich filtern. Wichtige Meldungen erscheinen kurz als Hinweis.
- **Chefsachen** mit Frist (etwa ein Mal pro Spieltag): Gehaltswunsch, Headhunter will jemanden abwerben, Zusatzwunsch eines Kunden, Notfall beim Wartungskunden. Wer nicht rechtzeitig entscheidet, bekommt die Standard-Antwort (meist die schlechtere).

### Wartungsverträge und Preise

- Keine künstliche Strafe für Dumping: Wer zu billig bietet, deckt Hardware, Lizenzen und Gehälter nicht und macht Verlust.
- Wartungsverträge laufen unbegrenzt. Den Preis pro Tag legt jede Firma selbst fest. Erhöhungen ärgern den Kunden etwas, Senkungen freuen ihn.
- Ist der Preis im Vergleich zum Markt hoch oder der Kunde unzufrieden, **holt er Vergleichsangebote ein**: Der Vertrag erscheint unter Anfragen, alle dürfen bieten. Der bisherige Dienstleister ist automatisch mit seinem Preis dabei und hat einen Bonus, der mit der Zufriedenheit wächst.
- Unabhängig davon kann man sichtbar unzufriedene Kunden direkt abwerben (mit Rabatt, Erfolg ungewiss).

### Weltereignisse

Etwa alle 3 bis 6 Spieltage gilt für alle ein Ereignis, meist 2 Spieltage lang, manche nur in einem Stadtteil:

| Ereignis | Wirkung |
| --- | --- |
| Ransomware-Welle | Backup und Security +50 % Budget, mehr Aufträge |
| Lieferengpass bei Notebooks | Arbeitsplätze dauern länger, Hardware teurer, etwas mehr Budget |
| Förderprogramm Digitale Schule | Schul-IT +50 %, doppelt so viele Aufträge |
| Cloud-Boom | Microsoft 365, Cloud, Telefonie +30 % |
| Stromausfall im Gewerbegebiet | Viele Störungen dort, Wartungskunden werden ungeduldig |
| Hitzewelle | Mehr Störungen, Motivation sinkt, öfter krank |
| Microsoft erhöht die Lizenzpreise | Lizenzen 25 % teurer (3 Tage) |
| IT-Messe in der Stadt | Mehr Aufträge überall, zusätzliche Bewerber |
| Fachkräftemangel | Keine neuen Bewerber, Gehaltsforderungen +20 % (3 Tage) |
| Zero-Day-Lücke in Firewalls | Firewall und Security +60 %, Kunden nervös |
| Jahresend-Budget | Alle Aufträge +25 % und häufiger |
| Datenschutz-Prüfungen in der Kleinstadt | Security, Backup, DATEV +40 % dort |
| Erntezeit im Dorf | Deutlich weniger Aufträge im Dorf |
| Glasfaserausbau im Dorf | Telefonie, Microsoft 365, Backup gefragt |
| Grippewelle | Dreimal so viele Krankmeldungen |
| Sommerloch | Weniger Aufträge, das Team erholt sich (3 Tage) |
| Digitalbonus der Handwerkskammer | Dorf-Aufträge +40 % |
| Auftragsboom in der Industrie | Industrie-Aufträge +30 % |
| KI-Hype | Digitalisierungsberatung und Cloud-Server gefragt |
| Phishing-Kampagne gegen Handwerker | Dorf-Kunden unruhig, Security gefragt |
| Streik bei den Paketdiensten | Hardware-Projekte dauern 40 % länger |
| Tag der offenen Tür im Gewerbegebiet | Mehr Aufträge im Gewerbegebiet |

## Grafik und UI

Stil: **Low-Poly-Diorama in 3D** auf einem Planeten (siehe [PLANET.md](PLANET.md)), schräg von oben, mit bunten Häusern, grauen Straßen, grünen Wiesen und runden Bäumen, warme freundliche Farben.

- **Stadtansicht:** ganze Map, zoom- und verschiebbar. Fähnchen zeigen, wer welchen Kunden betreut.
- **Firmenansicht:** das eigene Grundstück, Mitarbeiter als Figuren, Fortschrittsbalken über Projekten.
- **Bedienung:** obere Leiste (Kontostand, Ruf, Stufe, Zeit), Seitenleiste mit Aufträgen, Projekten, Team, Richtlinien, Rangliste und Bericht. Tagesbericht beim Einloggen. Optional Benachrichtigungen bei wichtigen Ereignissen.
- **Umsetzung:** three.js mit wenigen zusammengefassten Netzen und einmal berechnetem Schatten; rund 90 Gebäudearten, jede Kundenbranche hat ein eigenes Modell. Firmensitze wachsen sichtbar mit der Firmenstufe (Garage, Bürohaus, Glasturm).

## Technische Architektur

Der Server ist die einzige Wahrheit: Er speichert jede Welt, rechnet die Simulation und prüft jede Aktion. Der Browser zeigt nur an und schickt Befehle. Das verhindert Schummeln und lässt die Firma weiterlaufen, während alle offline sind.

```
Browser (Karte + Menüs)
   │  HTTP / WebSocket
   ▼
Spielserver (Node.js) ──── PostgreSQL (Konten, Welten, Firmen, Aufträge)
   │
   ▼
Redis (geplante Ereignisse, Live-Nachrichten) ──── Simulations-Worker (Fristen, Projekte, Markt, Tagesbericht)
```

| Baustein | Vorschlag | Warum |
| --- | --- | --- |
| Karte und Gebäude | three.js (WebGL) | 3D-Diorama, flüssig auch auf Handys |
| Spielserver | Node.js | Gleiche Sprache wie im Browser, Spielregeln können geteilt werden |
| Echtzeit-Updates | WebSocket | Ergebnisse erscheinen sofort |
| Datenbank | PostgreSQL | Zuverlässig, gut für Konten, Transaktionen, Ranglisten |
| Warteschlange | Redis | Geplante Ereignisse wie „Anfrage endet um 18:00“ |
| Login | Benutzername und Passwort, Registrierung per Einladungscode | Einfach, ohne externe Dienste |
| Betrieb | Docker Compose, Self-Hosting | Reicht für kleine Gruppen locker |

**Simulation ohne Dauer-Rechnen:** Der Server speichert Zeitpunkte („Projekt fertig um 14:32“) und rechnet Zwischenstände erst, wenn jemand hinschaut. Nur Ereignisse mit Frist laufen als geplante Jobs.

**Regeln als Daten:** Kundentypen, Leistungen, Gebäude und Balancing-Werte liegen in Konfigurationsdateien statt im Code.

**Hosting:** Container für Spielserver, PostgreSQL, Redis und tägliche Sicherung. Optional Caddy für HTTPS mit eigener Domain, oder ohne offene Ports ein Tunnel wie Tailscale oder Cloudflare Tunnel. Details in der [README](../README.md).

## MVP und Roadmap

Dieser Abschnitt beschreibt den ursprünglichen Plan. Was aktuell ansteht, steht in der [Roadmap](../ROADMAP.md).

Der erste Multiplayer-Stand soll das Kerngefühl liefern: **mit anderen auf einer Karte auf Anfragen bieten.**

1. **MVP, erste Testrunde**
    - Konto, private Welt mit Einladungscode, Karte mit Altstadt und Gewerbegebiet
    - Systemhaus-Leistungen der Stufen 1 und 2, verdeckte Anfragen, Wartungsverträge
    - Mitarbeiter einstellen (4 Rollen), Projekte mit Fortschrittsbalken, Ruf
    - Firmenstufen 1 bis 3, einfache Gebäude, Rangliste nach Firmenwert
    - Richtlinien (automatisch bieten und zuweisen), Tagesbericht, Admin-Reset
2. **Ausbau:** Tickets aus Wartungsverträgen, Abwerben, Ereignisse während Projekten, Schulcampus und Business-Park, Forschung, mehr Richtlinien
3. **Einkauf und Partnerschaften:** Hardware-Einkauf, Hersteller-Partner, Managed Print mit Seitenpreis, Rechenzentrum
4. **Gemeinschaft:** Chat, Abzeichen, mehrere Ranglisten, Handy-Optimierung


## Balancing

Getestet mit `node server/tools/balance.mjs`: verschiedene Spielertypen und drei Computer-Firmen spielen 60 Spieltage, 20 Läufe, Mittelwerte.

Grundsätze:
- **Arbeit ist der größte Kostenblock.** Gehälter liegen bei etwa 220 € + 80 € je Stufe pro Tag, Projekte brauchen 2,8-mal so viel Arbeit wie früher. Wer sehr billig anbietet, verdient pro Auftrag kaum etwas und braucht volle Auslastung.
- **Kunden merken kleine Preisunterschiede kaum** (abnehmender Ertrag beim Preis, keine Strafe für billige Angebote). Team, Ruf und freie Kapazität zählen spürbar mit.
- **Etwas Zufall und Neulingsbonus:** Kunden entscheiden nicht ganz rational, und Firmen mit weniger als 3 fertigen Projekten bekommen einen kleinen Bonus. So kommt jeder an die ersten Aufträge.
- **Mehr Firmen, mehr Nachfrage:** Je mehr Firmen aktiv gespielt werden, desto öfter schreiben Kunden aus (siehe „Große Karte und Nachfrage“).
- **Verspätung kostet echt:** Der Kunde behält 15 % ein, der Ruf leidet stärker, der Wartungskunde startet unzufrieden.
- **Minus kostet Zinsen:** 1 % pro Spieltag auf den negativen Kontostand. Notverwaltung bleibt, die Firma geht nicht unter.
- **Gehaltswünsche** kommen höchstens alle 5 Spieltage pro Person und nur, wenn jemand für seine Stufe nicht schon gut verdient.
- Startkapital 8.000 €, Erfahrung reicht langsamer für die nächste Stufe (16 statt 10 Arbeitsstunden je Stufe).

Ergebnis: Preise zwischen 65 und 88 % liegen nah beieinander, nur deutlich über Budget (96 % und mehr) lohnt sich im Dorf nicht. Stufe 2 nach etwa 10 bis 20 Spieltagen, Stufe 3 nach 25 bis 35, Stufe 4 nach etwa 50. Fehlentscheidungen (Dumping plus viel zu viele Leute) führen in die Notverwaltung, die Firma bleibt aber bestehen.

### Kalender, Saisonzeiten und Zero-Day-Wellen

- Eine Spielwoche ist ein Monat, ein Spieljahr hat zwölf Wochen. Der Monat steht neben der Uhrzeit.
- **Jahresabschluss** (Dezember bis Februar): Kanzleien melden mehr Tickets und Anfragen und haben weniger Geduld.
- **Sommerferien** (Juli und August): Schulen bauen um (viele Anfragen für Schulnetz, Tafeln, Arbeitsplätze), Tickets aus Schulen gibt es kaum.
- **Zero-Day-Welle:** selten, trifft viele Wartungskunden gleichzeitig mit Tickets. Patch-Management und Firewall halbieren das Risiko.

### Kunden verändern sich

Etwa alle anderthalb Spieltage passiert etwas: Kunden wachsen (mehr Arbeitsplätze, höherer Wartungspreis, mehr Tickets, manchmal neuer Bedarf), ziehen bei passender Größe in den nächsten Stadtteil um (danach kommt oft eine Anfrage), übernehmen einen anderen Kunden oder gehen pleite (die letzte Rechnung bleibt offen). In frei gewordene Gebäude zieht ein neuer Betrieb. Gut betreute Kunden gehen seltener pleite.

### Großaufträge

Seit 2.0.37 zwei Arten (world/grossauftrag.js, Werte in `BIG`). Großauftrag: 4 bis 8 Kunden (Schulen auch 3), mindestens 20.000 € Budget; reicht die Hauptleistung nicht, kommen weitere dazu, die Arbeit wächst mit. Sammelauftrag (`big.mini`): 3 bis 4 Kunden, kleine Leistungen, nur für Firmen von Stufe 10 bis 29 mit 2 passenden Leuten, zwei Referenzen.

Alle drei bis fünf Spieltage vergibt ein Auftraggeber für mehrere Kunden auf einmal: Schulträger, Kanzleiverbund oder Praxisnetz, bei Sammelaufträgen auch der Gewerbeverein. Alle Firmen ab Stufe 3 mit genug passenden Leuten bieten verdeckt bis zur Frist (ein bis anderthalb Spieltage). Budget und Arbeit wachsen mit der Zahl der Kunden, dafür gibt es bis zu drei Referenzen.

### Mitarbeiter-Geschichten

Neben Gehaltswünschen und Abwerbeversuchen gibt es als Chefsache: Kündigungswunsch (Gespräch, mehr Gehalt oder gehen lassen), Weiterbildung (kostet etwas, motiviert, macht manchmal besser) und kleine Krisen (frei geben oder nicht). Ab und zu erzählt der Bericht von Eigenheiten im Büro, mit kleiner Wirkung auf die Stimmung.

### Ziele

- **Wochenziele:** drei wechselnde Aufgaben pro Woche (Anfragen gewinnen, Tickets ohne Beschwerde, Managed Services, Kundenpflege, Kanzleien, Schulen …), Menge nach Firmenstufe, Bonus Geld und Ruf.
- **Firmenkarriere:** 16 Schritte vom ersten Auftrag bis zum Tech-Campus, immer der nächste wird angezeigt.
- **Erfolge:** Abzeichen im Firmenprofil, einige geheime erst sichtbar, wenn man sie hat.
- Anzeige: kleine Karte oben links nach dem Tutorial, standardmäßig zugeklappt.

### Weitere Projektarten

18 zusätzliche Projekte, verteilt nach Stufe und Stadtteil: NAS, Telefone und Headsets, PC-Tausch, Gäste-WLAN (Stufe 1); Passwortmanager, Zwei-Faktor-Anmeldung, MDM, Betriebssystem-Umstieg, Kassensystem, Praxissoftware, Server-Erneuerung, Datenschutz-Check (Stufe 2); Videokonferenzraum, Archivierung, Notfallplan, Kameras und Zutritt, Glasfaser (Stufe 3); Standortvernetzung (Stufe 4). Die meisten führen nach Abschluss zum passenden Managed Service. Läden fragen Kassensysteme an, Praxen Praxissoftware, Hotels und Cafés Gäste-WLAN, Schulen MDM.

### Kundenschulungen

Kunden buchen Kurse für ihre Leute, und zwar als ganz normale Anfrage in der Auftragsbörse oder als Direktanfrage von Stammkunden. Gehalten werden sie von Beratern (Phishing und Datenschutz auch von Security-Leuten, Tafeln auch von Technikern) im eigenen Schulungsraum, ohne ihn kann man nicht bieten. Themen ab Stufe 2: Microsoft 365 für Einsteiger, Phishing erkennen, Datenschutz im Büro, DATEV im Kanzleialltag, IT-Grundlagen für Azubis, ab Stufe 3 Lehrerschulung für Tafeln. Pro rund 12 Arbeitsplätze gibt es eine Kursgruppe (höchstens 10), Preis und Aufwand wachsen mit der Zahl der Gruppen, die Börse zeigt sie an. Kurse brauchen keine Hardware und führen wie Projekte oft zum passenden Managed Service (Phishing-Kurs zu Security-Awareness). Etwa jeder zweite Kunde hat einen Kurs im Bedarf, Kanzleien DATEV, Schulen Tafeln.

### Zertifikate

19 Zertifikate in Reihen, teils mit Stufen (Netzwerk Basis/Profi/Experte, Firewall Stufe 1 bis 3, Datensicherung, Security, Modern Work, Cloud, DATEV, Praxis-IT, Schul-IT, Servicedesk, Drucksysteme). Jede Stufe setzt die vorherige voraus. Wirkung: Wer zertifiziert ist, arbeitet bei passenden Projekten schneller (höhere Stufe mehr), Kunden schätzen es bei der Auswahl und beim Buchen passender Managed Services, und die Leute sind stolz (Motivation steigt, sinkt langsamer). Einige bleiben Voraussetzung für bestimmte Projekte und Konzerne. Angezeigt wird nur, wobei ein Zertifikat hilft, keine Zahlen.

### Balancing Dezember (Abend)

Nach Saisonzeiten, Großaufträgen, wachsenden Kunden, Wochenzielen und neuen Projektarten lag der Firmenwert nach 60 Tagen etwa 50 % höher. Angepasst: Einzelanfragen −20 %, Kundenwachstum seltener und mit kleinerem Preisplus, höchstens ein Managed Service pro Projekt, kleinerer Wochenziel-Bonus. Simulation (60 Tage, 10 Läufe): Ausgewogen etwa 112k, Passiv 96k, Computer-Firmen 132k, vorher 100k / 75k / 126k.


### Einteilung und Managed Services

Die automatische Einteilung plant alle Projekte gemeinsam (passende Leute zuerst, dringende Projekte zuerst, Fachfremde nur im Notfall). Managed Services kosten jetzt je nach Arbeitsplätzen: pro Arbeitsplatz gedämpft (6 Plätze = Grundpreis, 40 Plätze etwa das 3,8-Fache), Firewall, Netzwerk, Dokumentation und Notfall-SLA eher pro Standort. Aufwand wächst mit. Stammkunden buchen nur, was ihnen etwas bringt: Interesse zählt stärker, viele Störungen machen Betreuungsdienste attraktiver, jeder weitere Dienst muss sich mehr lohnen. Ausgleich: WORK_FACTOR 2.8 → 3.4, damit der Firmenwert nach 60 Tagen etwa auf dem vorherigen Niveau liegt.

### Durchsicht Dezember

- **Preis zählt weniger stark:** Die Preiskurve flacht stärker ab (Exponent 0,6 → 0,4). Vorher lag Bieten bei 80 % des Budgets klar vorne (etwa 206k gegen 135k bei 88 %). Simulation danach (60 Tage, 10 Läufe): Billig (70 %) etwa 69k, 80 % etwa 114k, Ausgewogen (88 %) etwa 183k, Passiv 62k, Computer-Firmen 150k. Die Werte schwanken von Lauf zu Lauf stark.
- **Chefsachen-Fristen:** mindestens etwa 12 echte Stunden (höchstens 3 Spieltage), damit eine Nacht offline nicht automatisch zur Standard-Antwort führt.
- **Kurzfassung statt Tagesbericht-Fenster:** Nach einer Pause zeigt eine kleine Karte oben Geld, Ruf, gewonnene und verlorene Anfragen, fertige Projekte und Kundenwechsel. Details stehen unter „Neues“.
- **Reaktionen:** Auf Stadtmeldungen kann jede Firma mit bis zu zwei Emojis reagieren. Wer in der Meldung vorkommt, bekommt einen Hinweis.
- **Karte:** Eigene Kunden mit offenem Ticket oder schlechter Laune tragen ein kleines Symbol. Zum Jahreswechsel (ab Jahr 2) gibt es ein paar Spielstunden lang Feuerwerk.
- Das Sommerloch kommt nur noch im Juli und August.
