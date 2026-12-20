// Handbuch im Spiel: kurze Erklärungen in Worten, ohne Formeln. Wird über das Zahnrad oder die Taste H geöffnet.
// Eintrag: [Symbol, Titel, Absätze, Schlüssel (optional)]. Unter 'certs' hängt app.js die Zertifikate-Übersicht an.
// Der Byte-Assistent (src/assistant.js) liest dieses Handbuch als Wissensgrundlage: keine verdeckten Werte und
// nur Zahlen, die Spieler ohnehin im Spiel sehen.
window.BCHandbook = [
  ['🎯', 'Worum es geht', [
    'Du baust ein IT-Systemhaus auf: von der Garage bis zum Tech-Campus. Alle Firmen stehen in derselben Stadt und kämpfen um dieselben Kunden, echte Spieler genauso wie Computer-Firmen.',
    'Die Stadt läuft weiter, auch wenn du nicht da bist. Du bist Chef, nicht Sachbearbeiter: Routine erledigen deine Richtlinien, die großen Entscheidungen triffst du.',
  ]],
  ['🌱', 'Der Anfang', [
    'Gleich nach der Gründung fragen die ersten Kunden direkt bei dir an. Bei einem fairen Preis sagt der erste sofort zu. Stell früh ein bis zwei passende Leute ein, damit die Arbeit nicht liegen bleibt.',
    'Solange deine Firma auf Stufe 1 ist, kommen regelmäßig kleine Aufträge aus der Nachbarschaft direkt zu dir. Mit einem fairen Preis sind sie so gut wie sicher. Deine Projekte haben großzügigere Termine, und wird doch mal etwas zu spät fertig, leidet dein Ruf weniger.',
    'Im Dorf und im Weiler bleiben kleine Anfragen länger offen. Bietet eine Firma auf Stufe 1 mit, halten sich die Computer-Firmen meist heraus, und große Firmen ab Stufe 3 nehmen dort keine kleinen Aufträge mehr an. In Kleinstadt, Vorstadt und Altstadt gilt das Gleiche für kleinere Aufträge ab Stufe 5.',
    'Oben öffnest du mit dem Firmenlogo links deine Firma und mit dem Kontostand die Finanzen. Der Ring zeigt die Wochenziele. Auf größeren Bildschirmen kommst du über Team und Verträge direkt zu deinen Leuten und Kunden.',
    'Was dir zur nächsten Stufe fehlt, steht im Bereich Firma ganz oben. Auf Stufe 1 bringt jeder fertige Auftrag besonders viel Ruf, wer fleißig ist, steigt nach wenigen Tagen auf. In den ersten Tagen kann dir außerdem niemand Kunden abwerben.',
  ]],
  ['📋', 'Anfragen und Angebote', [
    'Kunden suchen unter „Anfragen“ jemanden für ein Projekt. Du gibst ein verdecktes Angebot ab, also einen Preis im Verhältnis zum Budget des Kunden.',
    'Wer gewinnt, entscheidet nicht nur der Preis. Passende Leute, freie Kapazität, Ruf und Nähe zählen mit. Im Dorf schaut man eher aufs Geld, in der Industrie eher auf Qualität. Mit jemandem im Vertrieb kommen deine Angebote ein kleines bisschen besser an. Liegt deine Firma weit hinter der größten Firma der Stadt, geben dir Kunden etwas öfter eine Chance.',
    'Zu billig ist gefährlich: Hardware, Lizenzen und Gehälter kosten echtes Geld. Ein gewonnener Auftrag mit Verlust bleibt ein Verlust.',
    'Bei den meisten Projekten wählst du ein Paket: Basis ist günstig und schnell erledigt, der Kunde ist aber weniger begeistert. Premium ist der Standard. Das Komplettpaket kostet mehr, bringt mehr Arbeit und gleich Backup und Monitoring als laufenden Dienst mit. Welches Paket ein Kunde mag, verrät am ehesten sein Charakter.',
    'Manche Aufträge gibt es nur mit dem passenden Zertifikat im Team. Software-Aufträge siehst du auch ohne Softwarebude, damit du weißt, was dich erwartet.',
    'Zufriedene Stammkunden fragen manchmal zuerst nur bei dir an. Ist bei dir gerade niemand Passendes frei, warten sie aber nicht lange und fragen lieber die ganze Stadt. Sehr zufriedene Kunden empfehlen dich in der Nachbarschaft weiter.',
  ]],
  ['🛠️', 'Projekte', [
    'Gewonnene Aufträge landen unter „Projekte“. Bei Start gibt es eine Anzahlung, den Rest bei Abgabe. Wer zu spät fertig wird, bekommt weniger Geld und verliert Ruf.',
    'Tippe unter „Projekte“ auf einen Auftrag, um den Mitarbeiter-Pool zu öffnen. Ziehe eine oder mehrere Personen nacheinander am Griff ins Projekt. Im Pool stehen passende Zertifikate oben, danach passende Rollen und fachfremde Hilfe. Das Robotersymbol kennzeichnet automatisch eingeteilte Mitarbeiter. Wer ein Ticket bearbeitet, steht separat am Ende des Pools und kann trotzdem einem Projekt zugewiesen werden. Beim Ziehen siehst du die neue Teamgröße und ob die Rolle oder ein Zertifikat passt. Du kannst jemanden auch direkt zu einem anderen Projekt oder zurück in den Pool ziehen. Mit Plus und Kreuz geht es auch ohne Ziehen.',
    'Leute mit passender Rolle arbeiten schneller: Techniker für Hardware, Systemadmins für Server und Netzwerk, Security für Schutz, Berater für Microsoft 365, DATEV und Digitalisierung, Entwickler für Software. Der Servicedesk kümmert sich um Tickets, der Vertrieb arbeitet gar nicht an Projekten.',
    'Während eines Projekts kommt manchmal eine Chefsache dazu: Der Kunde will mehr, der Lieferant hat bessere Hardware, jemand entdeckt ein weiteres Problem oder dein Projektleiter will einen Teil auslagern. Entscheidest du nicht, bleibt alles, wie es ist.',
    'Mit der Zeit sammeln alle Erfahrung und werden besser. Schulungen und Zertifikate beschleunigen das.',
  ]],
  ['👥', 'Mitarbeiter', [
    'Neue Leute findest du im Bereich Team unter „Bewerber“. Aus jeder Sparte ist immer mindestens jemand dabei. Wird jemand eingestellt, rückt gleich jemand Neues nach, auch beim Fachkräftemangel. Ein Tipp aufs Wort klappt die Liste auf. Unter „Wer macht was?“ steht kurz, wofür jede Rolle gut ist. Dein Team und die Bewerber sind nach Rollen sortiert, innerhalb einer Rolle stehen die Erfahrensten oben.',
    'Unter jedem Bewerber steht, wie deine Firma danach pro Tag dasteht: bleibt sie im Plus, oder wie lange reicht dein Geld ohne neue Aufträge? Gerechnet wird mit deinem bisherigen Tagesschnitt, die Aufträge, die die neue Person bringt, sind also noch nicht drin. Mit „Vergleichen“ legst du bis zu drei Bewerber nebeneinander.',
    'Bewerber zeigen nur ihren Lebenslauf. Was jemand wirklich kann, zeigt sich erst nach ein paar Tagen Arbeit. Manche sind besser als gedacht, manche flunkern. Auch wie gut jemand im Vertrieb verkauft, merkst du nur an den Ergebnissen.',
    'Manche haben verborgene Eigenschaften, gute wie schlechte. Die zeigen sich irgendwann von selbst. In den ersten 48 Spielstunden ist Probezeit: Kündigen kostet dann keine Abfindung.',
    'Hat sich jemand als Katastrophe gezeigt, kannst du ihn statt zu kündigen ins Sorgfaltstraining schicken (bei der Person im Team). Danach geht beim Kunden deutlich seltener etwas schief, nach einem zweiten Training nur noch selten. Ganz ausschließen kannst du es nie. Eine normale Schulung hilft dagegen nicht.',
    'Für Frickler gibt es das Code-Review-Training (einmal, bei der Person im Team): Danach hinterlassen sie deutlich weniger Baustellen im Code und arbeiten etwas langsamer, aber immer noch flotter als die meisten.',
    'Wer lange unzufrieden ist, kündigt oder lässt sich von der Konkurrenz abwerben. Einmal pro Spielwoche hebt ein Teamevent die Laune aller. Wer gegangen ist, bewirbt sich manchmal später wieder.',
    'Ab Stufe 2 hörst du im „Flurfunk“, wer bei der Konkurrenz unzufrieden ist. Mit einem guten Gehaltsangebot wechselt so jemand vielleicht zu dir.',
  ]],
  ['🤝', 'Wartungskunden und Preise', [
    'Jeder fertige Auftrag bringt einen Wartungsvertrag mit täglichen Einnahmen. Er startet beim üblichen Preis für diesen Kunden, etwas darunter, wenn du im Angebot günstig warst. Danach legst du den Preis im Bereich Kunden selbst fest. Dort stehen die Kunden, die dir pro Tag am meisten bringen, ganz oben. Erhöhungen ärgern den Kunden etwas, Senkungen freuen ihn.',
    'Ist der Preis hoch oder der Kunde unzufrieden, holt er irgendwann Vergleichsangebote ein. Dann darf die ganze Stadt bieten.',
    'Kundenpflege hilft: Wer sich lange nicht meldet, kann den Kunden nicht mehr ganz glücklich halten. Ein Besuch, ein Gespräch oder eine kleine Aufmerksamkeit wirken Wunder.',
    'Zu jedem Kunden kannst du Managed Services anbieten, zum Beispiel Backup, Firewall oder Helpdesk. Ob er annimmt, hängt vom Preis und seinem Bedarf ab. Mit jemandem im Vertrieb geht das auch automatisch, siehe Firma, Vertrieb.',
    'Unter „Unzufrieden bei der Konkurrenz“ stehen Kunden anderer Firmen, die nicht glücklich wirken. Du kannst versuchen, sie abzuwerben. Das kostet dich einen Rabatt, und ob es klappt, weiß man vorher nie.',
  ]],
  ['🎫', 'Tickets und Servicedesk', [
    'Wartungskunden melden Störungen als Tickets. Der Servicedesk kümmert sich zuerst darum, freie Leute ohne Projekt helfen auf Wunsch aus. Du kannst auch selbst jemanden schicken.',
    'Bleibt ein Ticket zu lange liegen, wird der Kunde ungeduldig, und Managed Services verlieren an Zufriedenheit. Mehr Wartungskunden brauchen mehr Leute am Servicedesk. Überlastet ist dein Team, wenn Tickets auf jemanden warten. Sitzen gerade alle in Projekten, steht bei den Kunden, dass ein neues Ticket warten muss.',
  ]],
  ['🏅', 'Zertifikate und KRITIS', [
    'Mitarbeiter-Zertifikate machen schneller bei passenden Aufträgen und überzeugen anspruchsvolle Kunden. Manche Aufträge gibt es nur mit dem passenden Zertifikat.',
    'Im Bereich Team zeigt „Zertifikate im Überblick“, wer welches Zertifikat hat, wer gerade lernt und wer es als Nächstes machen könnte. Die Schulung startest du direkt dort oder bei der Person mit „Zertifikat machen“. Ist sie gerade beschäftigt, wird sie vorgemerkt. Während der Schulung fällt sie ein paar Stunden aus, ein Schulungsraum verkürzt das. Geht die Person, ist ihr Zertifikat weg.',
    'Ist dir eine Anfrage nur entgangen, weil ein Zertifikat fehlte, steht das in der Übersicht beim Zertifikat, und es rutscht nach oben. Welche Rolle welches Zertifikat machen kann, steht unten.',
    'Firmenzertifikate wie ISO 9001 und ISO 27001 bekommt die ganze Firma über ein Audit im Bereich Firma.',
    'Datenschutz-geprüft ist das Firmenzertifikat für Arztpraxen, Kanzleien, Notariate und Steuerberater (ab Stufe 2). Sie nehmen auch Angebote ohne Zertifikat an, wählen zertifizierte Firmen aber lieber und bleiben ihnen bei der Verlängerung eher treu. Für das Audit braucht jemand im Team das DATEV-Experte- oder das Praxis-IT-Zertifikat.',
    'TISAX ist das Firmenzertifikat für die Autoindustrie (ab Stufe 4). Automobilzulieferer und Firmen für Antriebstechnik im Industriegebiet nehmen nur Angebote von TISAX-Firmen an und zahlen dafür gut. Die Volksflitzer Werke verlangen es nicht, ziehen zertifizierte Firmen aber etwas vor. Voraussetzung ist ein gültiges ISO 27001. Ruht das, ruht auch TISAX. Wer einen Zulieferer schon betreut, darf den Vertrag auch ohne TISAX verlängern.',
    'Überwachungsaudit: Wer ein Firmenzertifikat hat, wird regelmäßig wieder geprüft. Das kostet einen Teil des Audit-Preises und läuft von allein. Die Auditoren schauen vor allem, ob ihr Tickets pünktlich erledigt und ob bei Kunden etwas schiefging. Bei Sicherheits-Zertifikaten fällt auch durch, wer beim Hacken erwischt wurde. Fällt deine Firma durch, ruht das Zertifikat, bis du im Bereich Firma eine günstigere Nachprüfung bestehst. Wann das nächste Audit ansteht, steht beim Zertifikat.',
    'Kraftwerke, Kliniken, Banken und andere Betriebe der kritischen Infrastruktur (KRITIS) arbeiten nur mit Firmen, die nach ISO 27001 zertifiziert sind. Dafür zahlen sie mehr. Der Weg dahin: Jemand aus Security oder Systemadministration macht erst die Security-Grundlagen, dann das Security-Zertifikat. Ab Stufe 3 beauftragst du dann im Bereich Firma das Audit.',
  ], 'certs'],
  ['🏢', 'Firma ausbauen', [
    'Mit Ruf und Erfolgen steigt deine Firmenstufe. Jede Stufe schaltet neue Stadtteile, Leistungen und den nächsten Firmensitz frei. Bauen musst du selbst, mit eigenem Geld, unter Firma, „Firmensitz und Ausbau“.',
    'Ganz oben warten Stufe 6 (IT-Konzern) mit eigenem Rechenzentrum und Campus-Extras und Stufe 7 (Digitalkonzern). Erst als Digitalkonzern darfst du bei den Wahrzeichen der Stadt mitbieten: riesige Vorhaben des Rathauses, die danach für immer in deiner Firmenfarbe auf der Karte stehen.',
    'Räume wie Kaffeeküche, Schulungsraum oder Serverraum wirken dauerhaft. Das Vertriebsbüro findest du unter Firma, Vertrieb: Ab Stufe 2 bekommt dein Vertrieb dort eigene Plätze, die nicht vom Büro abgehen, und deine Angebote kommen bei Anfragen besser an. Mit jeder Firmenstufe kannst du es um weitere Plätze ausbauen, dafür kostet es eine kleine Miete pro Tag. Ab Stufe 3 kannst du Niederlassungen in anderen Stadtteilen eröffnen.',
    'Ab Stufe 3 wählst du unter Firma, „Spezialisierung“, einen Schwerpunkt: Security-Spezialist, Managed Service Provider, Softwarehaus oder Systemhaus. In deinem Bereich hast du bei Anfragen einen kleinen Vorsprung, und dein Team arbeitet dort etwas schneller. Alle anderen Aufträge laufen wie bisher, du verlierst also nichts. Die erste Wahl ist kostenlos, ein Wechsel kostet Geld und geht erst nach einer Weile wieder. Welchen Schwerpunkt andere Firmen haben, steht in ihrem Firmenprofil.',
    'Unter „Profil“ gibst du deiner Firma Logo, Farbe und Slogan. Als Logo wählst du ein Symbol oder lädst ein eigenes Bild hoch (PNG, JPG, WebP oder SVG, am besten mit durchsichtigem Hintergrund). Die gewählte Form rahmt es ein, breite Logos stehen auf der Karte ohne Rahmen neben dem Namen. Ab dem Bürohaus hängt dein Logo an der Fassade, und bei einer neuen Stadt nimmt deine Firma Logo und Slogan mit. Die Firmenchronik sammelt deine wichtigsten Momente, andere sehen sie in deinem Firmenprofil.',
  ]],
  ['🧑‍💻', 'Software (zweites Standbein)', [
    'Ab Stufe 1 kannst du im Bereich „Firma“ eine Softwarebude aufstellen. Dann kannst du Entwickler einstellen und Software-Aufträge annehmen: Webseiten, Shops, Apps und Schnittstellen.',
    'Ab Stufe 3 baust du sie zum Entwicklerhaus im Technologiepark aus. Dort entsteht ein eigenes Produkt, das Kunden im Abo nutzen, auch die Kunden der Konkurrenz. Sobald Version 1.0 erscheint, steigt gleich ein passender Kunde ein, und in den ersten Tagen ist dein Produkt Stadtgespräch.',
    'Wie viele Fehler drinstecken, siehst du nicht, nur was die Nutzer melden. Software altert: Auch ohne neue Versionen kommen mit der Zeit Fehler dazu, und liegengebliebene Meldungen verärgern die Nutzer. Ein Produkt ohne Entwickler verliert deshalb nach und nach seine Kunden. Hosting kostet einen Teil vom Abopreis, mit Serverraum weniger. Eine Version mit Fehlerbehebungen räumt auf. Jedes große Update bringt genau eine neue Funktion, aus über 15 je Produkt. Kunden sagen dir, was sie sich wünschen: Erfüllte Wünsche machen Nutzer glücklich und locken Interessenten an. Schnell rausbringen spart Zeit, gründlich arbeiten spart Ärger.',
    'Alle Firmen sehen die Sterne deines Produkts. Große Kunden kommen manchmal mit einem Sonderwunsch als Chefsache und zahlen extra. In der Hochsaison deiner Zielgruppe brauchst du einen Serverraum, sonst gehen die Server in die Knie.',
    'Läuft das Produkt gut, kommt vielleicht ein Kaufangebot. Vor dem Verkauf siehst du noch einmal Preis und entgehende Abo-Einnahmen. Was Käufer bieten, hängt am Gewinn, an den Sternen und am freien Markt. Für ein ganz junges Produkt bieten sie deutlich weniger, den vollen Preis gibt es nach etwa zwei Wochen. Wer gerade erst ein Produkt verkauft hat, bekommt fürs nächste ebenfalls weniger geboten. Danach darfst du sofort ein neues Produkt anfangen, nur zwei Wochen lang nicht für dieselbe Zielgruppe.',
    'Läuft es nicht, kannst du das Produkt einstellen oder die Entwicklung abbrechen. Geld gibt es dafür keins, und bisherige Nutzer sind verärgert, aber du kannst sofort neu anfangen.',
  ]],
  ['🤖', 'Richtlinien und Chefsachen', [
    'Richtlinien findest du unter Firma, „Richtlinien (Automatik)“. Sie verteilen Leute auf Projekte und stellen ein, auch wenn du offline bist. Wer ein passendes Zertifikat hat, bekommt dabei die Projekte zu seinem Thema. Was der Vertrieb automatisch tut, stellst du unter Firma, „Vertrieb“ ein. Alles Automatische steht mit 🤖 unter „Neues“.',
    'Automatisch bieten und Kundenbesuche brauchen jemanden im Vertrieb. Der fährt sichtbar auf der Karte zu deinen Wartungskunden, bietet den passenden Managed Service zu dem Preis an, den du einstellst, und schaut auf Wunsch auch bei unzufriedenen Kunden der Konkurrenz vorbei. Jeder Kunde höchstens einmal pro Woche, und warten bei deinem Servicedesk schon Tickets auf jemanden, verkauft er deinen Kunden nichts Neues.',
    'Findet ein Kunde die Wartung zu teuer, senkt der Vertrieb beim Besuch den Preis auf das Übliche. Ist sie viel zu günstig, hebt er sie behutsam an. Das kannst du unter Firma, Vertrieb abschalten.',
    'Unter Firma, „Vertrieb“ zeigt ein Balken, wie ausgelastet dein Vertrieb ist. Zur Arbeit zählen Kundenbesuche (jeder Kunde einmal pro Woche), automatische Angebote, Rechnungen für Wartung und Managed Services und die Auftragsplanung, wenn Leute automatisch verteilt werden. Ist der Balken rot, schafft der Vertrieb nicht alles: Büroarbeit geht vor, deine Kunden werden seltener besucht. Dann hilft eine weitere Person im Vertrieb. Darunter steht, wie viele Besuche und Angebote es in den letzten sieben Tagen gab.',
    'Beim automatischen Einstellen gilt die Gehaltsgrenze für alle Gehälter zusammen, nicht für eine einzelne Person. Die Richtlinie nimmt den besten passenden Bewerber, solange das Team danach höchstens so viel kostet und ein Platz frei ist. Steht sie still, siehst du darunter, warum: Grenze erreicht, kein Platz frei, keine passenden Bewerber oder das Konto im Minus.',
    'Beim automatischen Bieten legst du Preis, Höchstbudget und Bereiche fest und ob nur geboten wird, wenn jemand Passendes frei ist. Wie groß die Aufträge sein dürfen, hängt von deiner Stufe ab, größere bleiben Chefsache.',
    'Chefsachen wie Gehaltswünsche, Headhunter oder Zusatzwünsche entscheidest nur du. Wer die Frist verpasst, bekommt die vorsichtigere Antwort. Offene Chefsachen siehst du auch im Browser-Tab.',
  ]],
  ['💶', 'Geld und Hausbank', [
    'Gehälter sind der größte Kostenblock, dazu kommen Miete und Strom. Unter Firma, Finanzen siehst du, wohin das Geld fließt.',
    'Gewerbesteuer und Wirtschaftsförderung: Die großen Firmen der Stadt zahlen jeden Tag Steuer auf ihren Gewinn vom Vortag. Kleine Gewinne bleiben frei, sehr hohe werden spürbar besteuert. Einen Teil davon gibt die Stadt als Zuschuss an Firmen, die weit hinter der Spitze liegen, je weiter hinten, desto mehr. Der Zuschuss richtet sich auch nach deinem eigenen Umsatz vom Vortag und bleibt deutlich kleiner als dieser: Wer selbst nichts verdient, bekommt nichts. Wer gefördert wird, zahlt keine Gewerbesteuer. Beides siehst du in den Finanzen.',
    'Die Hausbank gibt Kredite, solange du kreditwürdig bist. Wird es richtig knapp, springt sie mit einer Überbrückung ein. Danach gibt sie zwei Spieltage lang keine neuen Gehälter frei, du kannst also niemanden einstellen. Zahlst du die Überbrückung unter Chefsachen, „Hausbank“ vorher zurück, geht es sofort wieder. Nach den zwei Tagen läuft der Rest wie ein normaler Kredit weiter. Springt die Bank erneut ein, beginnt die Frist von vorn. Normale Kredite sperren das Einstellen nicht. Bleibt das Konto lange im Minus, kommt die Notverwaltung: Leute müssen gehen, aber die Firma bleibt bestehen.',
  ]],
  ['🏙️', 'Die Stadt', [
    'Weltereignisse wie Ransomware-Wellen, Förderprogramme oder Lieferengpässe verändern für ein paar Tage die Nachfrage. Dazu kommen Saisonzeiten: Kanzleien haben im Winter Jahresabschluss, Schulen bauen in den Sommerferien um.',
    'Jeden Morgen erscheint der Byte-City-Bote, die Zeitung der Stadt. Du findest ihn unter „Neues“, „Zeitung“. Er bringt die wichtigsten Nachrichten des Vortags: Aufstiege, Großaufträge, Ereignisse, neue Software, Pleiten und den Polizeibericht. Dazu steht im Kasten „Lage in der Stadt“, was gerade los ist. Die Ausgaben der letzten sieben Tage kannst du durchblättern.',
    'Kunden wachsen, ziehen um, fusionieren oder gehen pleite. Wird in der Stadt viel gearbeitet, entstehen Neubaugebiete mit neuen Betrieben.',
    'Konzerne, das Stadion und der Flughafen sind besondere Großkunden mit hohen Ansprüchen.',
    'Konzerne zahlen für die Wartung sehr gut, wollen aber regelmäßig mehrere Techniker vor Ort sehen. Einen Wartungsvertrag bekommst du erst mit mindestens drei Technikern. Kommt zu einem Einsatz niemand, ist der Konzern schnell verärgert und kündigt auch schneller als andere Kunden.',
    'Mit dem Kartenknopf 🗺️ unten rechts oder der Taste V schaltest du die Revier-Ansicht ein: Jeder Kunde leuchtet in der Farbe der Firma, die ihn betreut, freie Kunden sind grau. So siehst du auf einen Blick, wo noch Platz ist. Tippst du eine andere Firma an, öffnet sich ihr Firmenprofil.',
  ]],
  ['🏆', 'Wettbewerb', [
    'Am Ende jeder Spielwoche steht unter „Neues“ ganz oben deine Woche in Kurzform: Umsatz, wie sich dein Konto verändert hat, gewonnene und verlorene Anfragen, fertige Projekte, Wartungskunden, Team, Ruf und deine Wochentitel. Der Bericht bleibt dort, bis die nächste Woche vorbei ist.',
    'Jede Spielwoche gibt es Wochentitel wie Umsatzkönig oder Kundenliebling. Abzeichen gibt es für Meilensteine, manche davon sind geheim. Frühere Wochentitel und die Ruhmeshalle stehen in der Rangliste.',
    'Wer dir am häufigsten Aufträge wegschnappt, wird dein Erzrivale. Am Ende jedes Spieljahres gibt es einen Jahresbericht, und die am stärksten gewachsene Firma holt den Jahrespokal.',
  ]],
  ['🕶️', 'Hackerangriffe', [
    'Ab Stufe 2 kannst du andere Firmen angreifen: Website verunstalten, Server lahmlegen oder per Phishing Geld abzweigen. Das geht im Firmenprofil (Firma auf der Karte antippen) und braucht jemanden aus der Security im Team.',
    'Ob es klappt, hängt von deiner Security und vom Schutz der anderen Firma ab: deren Security-Leute, Firewall-Zertifikate, das Security-Zertifikat und ISO 27001. Das Werkzeug kostet auch dann, wenn es schiefgeht.',
    'Manchmal fliegt es auf, oft erst Stunden später. Dann kommt die Polizei: hohe Strafe, viel Ruf weg, die Beute geht zurück und die ganze Stadt erfährt es. Wer oft angreift, fällt schneller auf.',
    'Schutzregeln: Viel kleinere Firmen kannst du nicht angreifen, größere schon. Neue Firmen sind 48 Spielstunden sicher, nach einem Angriff ist eine Firma eine Weile in Alarmbereitschaft, und wer gerade nicht reinschaut, wird bis zum nächsten Besuch höchstens einmal getroffen.',
  ]],
  ['💬', 'Byte-Assistent', [
    'Hat dein Server den Assistenten eingeschaltet, öffnet der Knopf mit dem lila Funkeln unten rechts an der Karte einen Chat. Dort kannst du Fragen zum Spiel stellen. Passt ein Menü zur Antwort, öffnet ein Knopf es direkt.',
    'Der Assistent sieht dasselbe wie du: dein Logbuch „Neues“, Team, Projekte, Kunden, Anfragen, Bewerber und die Rangliste. Er kann dir also zusammenfassen, was passiert ist, oder erklären, warum ein Kunde gegangen ist.',
    'Sagst du ihm, er soll eine einzelne kleine Sache erledigen (zum Beispiel ein Angebot abgeben, jemanden einstellen oder zur Schulung schicken), bekommst du einen Knopf dafür. Erst dein Klick führt es aus, mit denselben Regeln wie im Menü. Große Schritte wie Bauen, Kredite oder Kündigungen bleiben bei dir.',
    'Er hilft nur bei Byte City und kennt keine verdeckten Werte. Er ist eine KI und kann sich irren. Pro Tag gibt es eine begrenzte Zahl an Fragen.',
  ]],
  ['🐞', 'Neuigkeiten und Fehler melden', [
    'Nach jedem Update zeigt dir das Spiel einmal, was neu ist. Im Konto-Fenster (ein Klick auf dein Firmenlogo oben rechts) findest du die aktuelle Version und unter „Was ist neu?“ alle bisherigen Neuigkeiten.',
    'Klemmt etwas oder sieht komisch aus, meldest du es über das Zahnrad unten rechts auf der Karte oder im Konto-Fenster unter „Fehler melden“. Schreib kurz, was du gemacht hast und was passiert ist. Deine Firma und die Spielversion gehen automatisch mit.',
  ]],
  ['⌨️', 'Tastatur', [
    'Am PC öffnen Buchstaben die Bereiche, zum Beispiel A für Anfragen oder T für Team. Die Leertaste springt zur eigenen Firma, V schaltet die Revier-Ansicht um, H öffnet dieses Handbuch und ? zeigt alle Kürzel.',
  ]],
];
