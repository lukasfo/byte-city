// Handbuch im Spiel: kurze Erklärungen in Worten, ohne Formeln. Wird über das Zahnrad oder die Taste H geöffnet.
// Eintrag: [Symbol, Titel, Absätze, Schlüssel (optional)]. Unter 'certs' hängt app.js die Zertifikate-Übersicht an.
window.BCHandbook = [
  ['🎯', 'Worum es geht', [
    'Du baust ein IT-Systemhaus auf: von der Garage bis zum Tech-Campus. Alle Firmen stehen in derselben Stadt und kämpfen um dieselben Kunden.',
    'Die Stadt läuft weiter, auch wenn du nicht da bist. Du bist Chef, nicht Sachbearbeiter: Routine erledigen deine Richtlinien, die großen Entscheidungen triffst du.',
  ]],
  ['📋', 'Anfragen und Angebote', [
    'Kunden suchen unter „Anfragen“ jemanden für ein Projekt. Du gibst ein verdecktes Angebot ab, also einen Preis im Verhältnis zum Budget des Kunden.',
    'Wer gewinnt, entscheidet nicht nur der Preis. Passende Leute, freie Kapazität, Ruf und Nähe zählen mit. Im Dorf schaut man eher aufs Geld, in der Industrie eher auf Qualität.',
    'Zu billig ist gefährlich: Hardware, Lizenzen und Gehälter kosten echtes Geld. Ein gewonnener Auftrag mit Verlust bleibt ein Verlust.',
    'Bei den meisten Projekten wählst du ein Paket: Basis ist günstig und schnell erledigt, der Kunde ist aber weniger begeistert. Premium ist der Standard. Das Komplettpaket kostet mehr, bringt mehr Arbeit und gleich Backup und Monitoring als laufenden Dienst mit. Welches Paket ein Kunde mag, verrät am ehesten sein Charakter.',
    'Zufriedene Stammkunden fragen manchmal zuerst nur bei dir an. Und sehr zufriedene Kunden empfehlen dich in der Nachbarschaft weiter.',
  ]],
  ['🛠️', 'Projekte und Team', [
    'Gewonnene Aufträge landen unter „Projekte“. Bei Start gibt es eine Anzahlung, den Rest bei Abgabe. Wer zu spät fertig wird, bekommt weniger Geld und verliert Ruf.',
    'Leute mit passender Rolle arbeiten schneller: Techniker für Hardware, Systemadmins für Server und Netzwerk, Security für Schutz, Berater für Microsoft 365, DATEV und Digitalisierung, der Servicedesk für Tickets. Der Vertrieb arbeitet nicht an Projekten: Er besucht Kunden, bietet Managed Services an und bietet für dich auf Anfragen.',
    'Während eines Projekts kommt manchmal eine Chefsache dazu: Der Kunde will mehr, der Lieferant hat bessere Hardware, jemand entdeckt ein weiteres Problem oder dein Projektleiter will einen Teil auslagern. Entscheidest du nicht, bleibt alles, wie es ist.',
    'Mit der Zeit sammeln alle Erfahrung und werden besser. Schulungen und Zertifikate beschleunigen das.',
  ]],
  ['👥', 'Mitarbeiter', [
    'Bewerber zeigen nur ihren Lebenslauf. Was jemand wirklich kann, zeigt sich erst nach ein paar Tagen Arbeit. Manche sind besser als gedacht, manche flunkern.',
    'Manche haben verborgene Eigenschaften, gute wie schlechte. Die zeigen sich irgendwann von selbst. In den ersten 48 Spielstunden ist Probezeit: Kündigen kostet dann keine Abfindung.',
    'Wer lange unzufrieden ist, kündigt oder lässt sich von der Konkurrenz abwerben. Ein Teamevent hebt die Laune aller. Wer gegangen ist, bewirbt sich manchmal später wieder.',
  ]],
  ['🤝', 'Wartungskunden und Preise', [
    'Jeder fertige Auftrag bringt einen Wartungsvertrag mit täglichen Einnahmen. Den Preis legst du selbst fest. Erhöhungen ärgern den Kunden etwas, Senkungen freuen ihn.',
    'Ist der Preis hoch oder der Kunde unzufrieden, holt er irgendwann Vergleichsangebote ein. Dann darf die ganze Stadt bieten.',
    'Kundenpflege hilft: Wer sich lange nicht meldet, kann den Kunden nicht mehr ganz glücklich halten. Ein Besuch, ein Gespräch oder eine kleine Aufmerksamkeit wirken Wunder.',
    'Zu jedem Kunden kannst du Zusatzdienste anbieten, zum Beispiel Backup, Firewall oder Helpdesk. Ob er annimmt, hängt vom Preis und seinem Bedarf ab.',
  ]],
  ['🎫', 'Tickets und Servicedesk', [
    'Wartungskunden melden Störungen als Tickets. Der Servicedesk kümmert sich zuerst darum, freie Leute ohne Projekt helfen auf Wunsch aus.',
    'Bleibt ein Ticket zu lange liegen, wird der Kunde ungeduldig. Mehr Wartungskunden brauchen mehr Leute am Servicedesk.',
  ]],
  ['🏅', 'Zertifikate und KRITIS', [
    'Mitarbeiter-Zertifikate machen schneller bei passenden Aufträgen und überzeugen anspruchsvolle Kunden. Manche Aufträge gibt es nur mit dem passenden Zertifikat.',
    'So geht es: Im Bereich Team bei einer Person „Zertifikat machen“ auswählen und starten. Die Person ist dann ein paar Stunden in der Schulung. Welche Zertifikate jemand machen kann, hängt von der Rolle ab, siehe Übersicht unten. Geht die Person, ist ihr Zertifikat weg.',
    'Firmenzertifikate wie ISO 9001 und ISO 27001 bekommt die ganze Firma über ein Audit im Bereich Firma.',
    'Kraftwerke, Kliniken, Banken und andere Betriebe der kritischen Infrastruktur (KRITIS) arbeiten nur mit Firmen, die nach ISO 27001 zertifiziert sind. Dafür zahlen sie mehr. Der Weg dahin: Jemand aus Security oder Systemadministration macht erst die Security-Grundlagen, dann das Security-Zertifikat. Ab Stufe 3 beauftragst du dann im Bereich Firma das Audit.',
  ], 'certs'],
  ['🏢', 'Firma ausbauen', [
    'Mit Ruf und Erfolgen steigt deine Firmenstufe. Jede Stufe schaltet neue Stadtteile, Leistungen und den nächsten Firmensitz frei. Bauen musst du selbst, mit eigenem Geld.',
    'Räume wie Kaffeeküche, Schulungsraum oder Serverraum wirken dauerhaft. Ab Stufe 3 kannst du Niederlassungen in anderen Stadtteilen eröffnen.',
  ]],
  ['🧑‍💻', 'Software (zweites Standbein)', [
    'Ab Stufe 1 kannst du im Bereich „Firma“ eine Softwarebude aufstellen. Dann kannst du Entwickler einstellen und Software-Aufträge annehmen: Webseiten, Shops, Apps und Schnittstellen.',
    'Ab Stufe 3 baust du sie zum Entwicklerhaus im Technologiepark aus. Dort entsteht ein eigenes Produkt, das Kunden im Abo nutzen, auch die Kunden der Konkurrenz. Wie viele Fehler drinstecken, siehst du nicht, nur was die Nutzer melden.',
    'Eine Version mit Fehlerbehebungen räumt auf. Jedes große Update bringt genau eine neue Funktion, aus über 15 je Produkt. Kunden sagen dir, was sie sich wünschen: Erfüllte Wünsche machen Nutzer glücklich und locken Interessenten an. Schnell rausbringen spart Zeit, gründlich arbeiten spart Ärger.',
    'Alle Firmen sehen die Sterne deines Produkts. Große Kunden kommen manchmal mit einem Sonderwunsch als Chefsache und zahlen extra. In der Hochsaison deiner Zielgruppe brauchst du einen Serverraum, sonst gehen die Server in die Knie.',
    'Läuft das Produkt gut, kannst du es verkaufen. Was Käufer bieten, hängt an Einnahmen, Sternen und freiem Markt. Danach darfst du sofort ein neues Produkt anfangen, nur zwei Wochen lang nicht für dieselbe Zielgruppe.',
  ]],
  ['🤖', 'Richtlinien und Chefsachen', [
    'Richtlinien verteilen Leute auf Projekte, bieten auf kleine Aufträge und stellen ein, auch wenn du offline bist. Alles Automatische steht mit 🤖 unter „Neues“.',
    'Automatisch bieten und Kundenbesuche brauchen jemanden im Vertrieb. Der fährt sichtbar auf der Karte zu deinen Wartungskunden, bietet den passenden Managed Service an und schaut auch bei unzufriedenen Kunden der Konkurrenz vorbei. Jeder Kunde höchstens einmal pro Woche.',
    'Chefsachen wie Gehaltswünsche, Headhunter oder Zusatzwünsche entscheidest nur du. Wer die Frist verpasst, bekommt die vorsichtigere Antwort. Offene Chefsachen siehst du auch im Browser-Tab.',
  ]],
  ['💶', 'Geld und Hausbank', [
    'Gehälter sind der größte Kostenblock, dazu kommen Miete und Strom. Unter Firma, Finanzen siehst du, wohin das Geld fließt.',
    'Die Hausbank gibt Kredite, solange du kreditwürdig bist. Bleibt das Konto lange im Minus, kommt die Notverwaltung: Leute müssen gehen, aber die Firma bleibt bestehen.',
  ]],
  ['🏙️', 'Die Stadt', [
    'Weltereignisse wie Ransomware-Wellen, Förderprogramme oder Lieferengpässe verändern für ein paar Tage die Nachfrage. Dazu kommen Saisonzeiten: Kanzleien haben im Winter Jahresabschluss, Schulen bauen in den Sommerferien um.',
    'Kunden wachsen, ziehen um, fusionieren oder gehen pleite. Wird in der Stadt viel gearbeitet, entstehen Neubaugebiete mit neuen Betrieben.',
    'Konzerne, das Stadion und der Flughafen sind besondere Großkunden mit hohen Ansprüchen.',
    'Mit dem Kartenknopf 🗺️ unten rechts schaltest du die Revier-Ansicht ein: Jeder Kunde leuchtet in der Farbe der Firma, die ihn betreut, freie Kunden sind grau. So siehst du auf einen Blick, wo noch Platz ist.',
  ]],
  ['🏆', 'Wettbewerb', [
    'Jede Spielwoche gibt es Wochentitel wie Umsatzkönig oder Kundenliebling. Abzeichen gibt es für Meilensteine, manche davon sind geheim.',
    'Wer dir am häufigsten Aufträge wegschnappt, wird dein Erzrivale. Am Ende jedes Spieljahres gibt es einen Jahresbericht, und die am stärksten gewachsene Firma holt den Jahrespokal.',
  ]],
  ['🕶️', 'Hackerangriffe', [
    'Ab Stufe 2 kannst du andere Firmen angreifen: Website verunstalten, Server lahmlegen oder per Phishing Geld abzweigen. Das geht im Firmenprofil (Firma auf der Karte antippen) und braucht jemanden aus der Security im Team.',
    'Ob es klappt, hängt von deiner Security und vom Schutz der anderen Firma ab: deren Security-Leute, Firewall-Zertifikate, das Security-Zertifikat und ISO 27001. Das Werkzeug kostet auch dann, wenn es schiefgeht.',
    'Manchmal fliegt es auf, oft erst Stunden später. Dann kommt die Polizei: hohe Strafe, viel Ruf weg, die Beute geht zurück und die ganze Stadt erfährt es. Wer oft angreift, fällt schneller auf.',
    'Schutzregeln: Neue Firmen sind 48 Spielstunden sicher, nach einem Angriff ist eine Firma eine Weile in Alarmbereitschaft, und wer gerade nicht reinschaut, wird bis zum nächsten Besuch höchstens einmal getroffen.',
  ]],
  ['💬', 'Byte-Assistent', [
    'Hat dein Server den Assistenten eingeschaltet, öffnet die Sprechblase unten rechts einen Chat. Dort kannst du Fragen zum Spiel stellen. Passt ein Menü zur Antwort, öffnet ein Knopf es direkt.',
    'Der Assistent hilft nur bei Byte City, kann selbst nichts in deiner Firma tun und kennt keine verdeckten Werte. Er ist eine KI und kann sich irren. Pro Tag gibt es eine begrenzte Zahl an Fragen.',
  ]],
  ['⌨️', 'Tastatur', [
    'Am PC öffnen Buchstaben die Bereiche, zum Beispiel A für Anfragen oder T für Team. Die Leertaste springt zur eigenen Firma, H öffnet dieses Handbuch und ? zeigt alle Kürzel.',
  ]],
];
