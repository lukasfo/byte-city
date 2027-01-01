// Feste Spieldaten: Leistungen, Firmenstufen, Rollen, Stadtteile, Räume.
// Alle Zahlen sind Startwerte für das Balancing.

export const SPEEDS = {
  normal: { name: 'Normal: 1 Spielstunde = 1 Stunde', secPerHour: 3600 },
  taeglich: { name: 'Täglich: 1 Spielwoche = 1 Tag (1 Spielstunde ≈ 8,5 Minuten)', secPerHour: 86400 / 168 },
  schnell: { name: 'Schnell: 1 Spielstunde = 1 Minute', secPerHour: 60 },
  test: { name: 'Test: 1 Spielstunde = 10 Sekunden', secPerHour: 10 },
};

export const ROLES = {
  tech: 'Techniker',
  admin: 'Systemadmin',
  sec: 'Security',
  berater: 'Berater',
  desk: 'Servicedesk',
  dev: 'Entwickler',
  sales: 'Vertrieb',
};
// Arbeitsmarkt: size = so viele Bewerber sollen es sein (bei sehr vielen Firmen perFirm + Zahl der Firmen), min = mindestens je Sparte
// (sofort nachgefüllt, außer nach einer Einstellung), scarce = dasselbe beim Fachkräftemangel. Alle every Spielstunden kommen bis zu
// batch neue dazu. gap = so viele Spielstunden bleibt eine Stelle auf der Liste frei, wenn jemand eingestellt wurde,
// gapEmpty = höchstens so lange, wenn aus der Sparte sonst niemand mehr da ist.
export const JOBS = { size: 20, perFirm: 4, min: 2, scarce: 1, every: 4, batch: 4, gap: [8, 24], gapEmpty: 4 };

// mat = Anteil Hardware/Lizenzen am Budget (Einkauf beim Großhändler, wird bei Auftragsstart fällig)
// lvl = ab welcher Firmenstufe, work = Arbeitsstunden bei einer Person Stufe 3, bud = Budgetspanne, rep = Ruf bei pünktlicher Abgabe
export const SERVICES = {
  stoerung: { name: 'Störung beheben (Fernwartung)', lvl: 1, work: 2, bud: [200, 450], roles: ['tech', 'admin', 'desk'], rep: 3, mat: 0 },
  arbeitsplatz: { name: 'Arbeitsplätze einrichten', lvl: 1, work: 8, bud: [900, 1800], roles: ['tech'], rep: 7, mat: 0.45, ms: ['av', 'patch'] },
  backup: { name: 'Backup-Lösung einrichten', lvl: 1, work: 10, bud: [1200, 2400], roles: ['admin'], rep: 9, mat: 0.3, ms: ['backup'] },
  drucker: { name: 'Multifunktionsdrucker liefern und einrichten', lvl: 1, work: 5, bud: [800, 1600], roles: ['tech'], rep: 6, mat: 0.5, ms: ['print'] },
  m365: { name: 'Umstellung auf Microsoft 365', lvl: 20, work: 24, bud: [3500, 6500], roles: ['berater', 'admin'], rep: 18, mat: 0.15, ms: ['m365'] },
  netz: { name: 'Netzwerk und Firewall', lvl: 17, work: 20, bud: [3000, 5500], roles: ['admin', 'sec'], rep: 16, mat: 0.35, ms: ['firewall'] },
  telefon: { name: 'Cloud-Telefonanlage', lvl: 14, work: 14, bud: [2000, 4000], roles: ['tech', 'admin'], rep: 12, mat: 0.3 },
  datev: { name: 'DATEV-Kanzleiarbeitsplätze', lvl: 18, work: 16, bud: [2500, 4500], roles: ['admin', 'berater'], rep: 14, mat: 0.3, ms: ['backup'] },
  security: { name: 'Endpoint- und E-Mail-Security', lvl: 13, work: 12, bud: [2000, 3800], roles: ['sec', 'admin'], rep: 13, mat: 0.25, ms: ['av'] },
  tafeln: { name: 'Interaktive Tafeln für Klassenzimmer', lvl: 22, work: 18, bud: [4000, 7000], roles: ['tech'], rep: 14, mat: 0.5 },
  schulnetz: { name: 'Schulnetz und WLAN', lvl: 23, work: 22, bud: [5000, 8500], roles: ['admin', 'tech'], rep: 17, mat: 0.4, ms: ['network'] },
  iaas: { name: 'Server in die Cloud umziehen (IaaS)', lvl: 27, work: 30, bud: [7000, 12500], roles: ['admin'], rep: 22, mat: 0.2, room: 'serverraum', ms: ['backup'] },
  digital: { name: 'Digitalisierungsberatung', lvl: 26, work: 22, bud: [5500, 10000], roles: ['berater'], rep: 20, mat: 0, ms: ['docu'] },
  proddruck: { name: 'Produktionsdruck einrichten', lvl: 21, work: 16, bud: [4500, 8000], roles: ['tech'], rep: 15, mat: 0.5, ms: ['print'] },
  soc: { name: 'Security-Monitoring rund um die Uhr', lvl: 38, work: 36, bud: [12000, 22000], roles: ['sec'], rep: 35, mat: 0.1, room: 'serverraum', ms: ['firewall', 'awareness'] },
  rz: { name: 'Rechenzentrum modernisieren', lvl: 39, work: 56, bud: [21000, 37500], roles: ['admin', 'sec'], rep: 45, mat: 0.4, room: 'serverraum', ms: ['network', 'patch'] },
  workplace: { name: 'Modern Workplace für 200 Plätze', lvl: 32, work: 44, bud: [16500, 28500], roles: ['berater', 'tech', 'admin'], rep: 38, mat: 0.4, ms: ['workplace'] },
  // Erweiterung 2026-12: mehr klassische Systemhaus-Projekte
  nas: { name: 'NAS-Speicher einrichten', lvl: 5, work: 7, bud: [700, 1400], roles: ['tech', 'admin'], rep: 5, mat: 0.5, ms: ['backup'] },
  headsets: { name: 'Telefone und Headsets tauschen', lvl: 2, work: 5, bud: [500, 1000], roles: ['tech', 'desk'], rep: 2, mat: 0.6 },
  hwtausch: { name: 'Alte PCs austauschen', lvl: 6, work: 9, bud: [1000, 2200], roles: ['tech'], rep: 6, mat: 0.55, ms: ['av', 'patch'] },
  passwort: { name: 'Passwortmanager einführen', lvl: 11, work: 6, bud: [700, 1400], roles: ['admin', 'sec', 'berater'], rep: 4, mat: 0.15, ms: ['docu'] },
  gastwlan: { name: 'Gäste-WLAN einrichten', lvl: 3, work: 5, bud: [600, 1200], roles: ['tech', 'admin'], rep: 3, mat: 0.4, ms: ['network'] },
  mfa: { name: 'Zwei-Faktor-Anmeldung einführen', lvl: 16, work: 8, bud: [1500, 3000], roles: ['sec', 'admin'], rep: 9, mat: 0.1, ms: ['m365'] },
  mdm: { name: 'Smartphones und Tablets verwalten (MDM)', lvl: 15, work: 10, bud: [1800, 3500], roles: ['admin', 'tech'], rep: 10, mat: 0.2, ms: ['patch'] },
  os: { name: 'Umstieg auf ein neues Betriebssystem', lvl: 15, work: 12, bud: [2000, 4200], roles: ['tech', 'admin'], rep: 11, mat: 0.2, ms: ['patch'] },
  kasse: { name: 'Kassensystem einrichten', lvl: 11, work: 8, bud: [1500, 3200], roles: ['tech'], rep: 8, mat: 0.5, ms: ['helpdesk'] },
  praxis: { name: 'Praxissoftware und Kartenleser', lvl: 18, work: 10, bud: [2000, 4000], roles: ['admin', 'tech'], rep: 10, mat: 0.35, ms: ['backup'] },
  server: { name: 'Server erneuern', lvl: 17, work: 14, bud: [3000, 6000], roles: ['admin'], rep: 14, mat: 0.5, ms: ['patch', 'backup'] },
  dsgvo: { name: 'Datenschutz-Check', lvl: 16, work: 8, bud: [1500, 3000], roles: ['berater', 'sec'], rep: 9, mat: 0, ms: ['docu'] },
  video: { name: 'Videokonferenzraum ausstatten', lvl: 21, work: 10, bud: [3000, 6000], roles: ['tech', 'berater'], rep: 12, mat: 0.55, ms: ['m365'] },
  archiv: { name: 'Revisionssichere Archivierung', lvl: 27, work: 16, bud: [4000, 7500], roles: ['admin', 'berater'], rep: 15, mat: 0.25, ms: ['backup'] },
  notfall: { name: 'IT-Notfallplan erstellen', lvl: 26, work: 17, bud: [4000, 8000], roles: ['berater', 'sec'], rep: 15, mat: 0, ms: ['docu'] },
  kamera: { name: 'Kameras und Zutrittskontrolle anbinden', lvl: 23, work: 14, bud: [3500, 7000], roles: ['tech', 'sec'], rep: 13, mat: 0.5, ms: ['network'] },
  glasfaser: { name: 'Glasfaseranschluss und neuer Router', lvl: 29, work: 8, bud: [2500, 5000], roles: ['admin', 'tech'], rep: 10, mat: 0.4, ms: ['firewall'] },
  standorte: { name: 'Standorte vernetzen (SD-WAN)', lvl: 35, work: 30, bud: [10000, 18000], roles: ['admin', 'sec'], rep: 30, mat: 0.35, ms: ['network', 'firewall'] },
  // Nur bei Konzernen: riesige Projekte mit viel Arbeit
  rollout: { name: 'Konzernweiter Arbeitsplatz-Rollout', lvl: 40, work: 78, bud: [44500, 78000], roles: ['tech', 'admin', 'berater'], rep: 60, mat: 0.4, corp: true, ms: ['workplace'] },
  cloudmig: { name: 'Konzernweite Cloud-Migration', lvl: 40, work: 92, bud: [57500, 103500], roles: ['admin', 'sec'], rep: 70, mat: 0.15, room: 'serverraum', corp: true, ms: ['m365'] },
  secaudit: { name: 'Security-Audit für alle Standorte', lvl: 40, work: 45, bud: [25000, 45000], roles: ['sec', 'berater'], rep: 45, mat: 0, corp: true, ms: ['awareness'] },
  // Nur beim Stadion (venue): Spieltags-IT für viele Zuschauer
  stadionwlan: { name: 'WLAN für die ganze Tribüne', lvl: 24, work: 30, bud: [9000, 16000], roles: ['admin', 'tech'], rep: 26, mat: 0.45, venue: true, ms: ['network'] },
  ticketscan: { name: 'Ticketscanner an den Drehkreuzen', lvl: 24, work: 16, bud: [5000, 9000], roles: ['tech', 'admin'], rep: 16, mat: 0.5, venue: true, ms: ['helpdesk'] },
  stadionkasse: { name: 'Kassen und Bezahlkarten für die Imbissbuden', lvl: 24, work: 14, bud: [4500, 8000], roles: ['tech'], rep: 14, mat: 0.5, venue: true, ms: ['helpdesk'] },
  videowand: { name: 'Netz für Anzeigetafel und Videowand', lvl: 24, work: 18, bud: [6000, 11000], roles: ['tech', 'admin'], rep: 18, mat: 0.45, venue: true, ms: ['network'] },
  presse: { name: 'Pressetribüne mit schnellem Internet', lvl: 24, work: 10, bud: [3000, 5500], roles: ['admin', 'tech'], rep: 10, mat: 0.3, venue: true, ms: ['firewall'] },
  // Nur im Tierpark (venue): Tickets, Kameras an den Gehegen, und der Zaun am Dino-Gehege muss halten
  zooticket: { name: 'Online-Tickets und Drehkreuze am Zooeingang', lvl: 33, work: 18, bud: [6500, 11500], roles: ['tech', 'admin'], rep: 18, mat: 0.5, venue: true, ms: ['helpdesk'] },
  gehegecam: { name: 'Live-Kameras in den Gehegen (mit Dino-Stream)', lvl: 33, work: 20, bud: [7000, 12500], roles: ['tech', 'admin'], rep: 20, mat: 0.5, venue: true, ms: ['network'] },
  zoowlan: { name: 'WLAN im ganzen Tierpark', lvl: 33, work: 28, bud: [9000, 16000], roles: ['admin', 'tech'], rep: 24, mat: 0.45, venue: true, ms: ['network'] },
  tierpflege: { name: 'Software für Tierpflege und Fütterungsplan', lvl: 33, work: 16, bud: [5500, 9500], roles: ['berater', 'admin'], rep: 16, mat: 0.1, venue: true, ms: ['docu'] },
  zaun: { name: 'Überwachung für den Elektrozaun am Dino-Gehege', lvl: 33, work: 22, bud: [9000, 15000], roles: ['sec', 'admin'], rep: 24, mat: 0.4, venue: true, ms: ['firewall'] },
  // Nur im Freizeitpark (venue): Fahrgeschäfte, Wartezeiten und das Foto in der Abfahrt
  parkticket: { name: 'Tageskarten und Scanner am Parkeingang', lvl: 36, work: 18, bud: [6500, 11500], roles: ['tech', 'admin'], rep: 18, mat: 0.5, venue: true, ms: ['helpdesk'] },
  fahrnetz: { name: 'Abgeschottetes Netz für die Fahrgeschäfte', lvl: 36, work: 26, bud: [10000, 17000], roles: ['sec', 'admin'], rep: 26, mat: 0.35, venue: true, ms: ['firewall'] },
  wartezeit: { name: 'Wartezeiten-Anzeigen und Park-App', lvl: 36, work: 20, bud: [7000, 12500], roles: ['tech', 'admin'], rep: 20, mat: 0.4, venue: true, ms: ['network'] },
  parkwlan: { name: 'WLAN im ganzen Freizeitpark', lvl: 36, work: 28, bud: [9000, 16000], roles: ['admin', 'tech'], rep: 24, mat: 0.45, venue: true, ms: ['network'] },
  fotopoint: { name: 'Fotostation an der Achterbahn', lvl: 36, work: 12, bud: [4000, 7000], roles: ['tech'], rep: 12, mat: 0.55, venue: true, ms: ['helpdesk'] },
  // Kundenschulungen: Der Kunde bucht einen Kurs für seine Leute, gehalten im eigenen Schulungsraum (kurs = Schulung)
  kurs365: { name: 'Schulung: Microsoft 365 für Einsteiger', lvl: 20, work: 6, bud: [900, 1700], roles: ['berater'], rep: 6, mat: 0, room: 'schulung', kurs: true, ms: ['m365'] },
  kursphish: { name: 'Schulung: Phishing erkennen', lvl: 14, work: 5, bud: [800, 1500], roles: ['berater', 'sec'], rep: 6, mat: 0, room: 'schulung', kurs: true, ms: ['awareness'] },
  kursdsgvo: { name: 'Schulung: Datenschutz im Büro', lvl: 19, work: 5, bud: [800, 1500], roles: ['berater', 'sec'], rep: 5, mat: 0, room: 'schulung', kurs: true, ms: ['docu'] },
  kursdatev: { name: 'Schulung: DATEV im Kanzleialltag', lvl: 18, work: 7, bud: [1100, 2000], roles: ['berater'], rep: 7, mat: 0, room: 'schulung', kurs: true, ms: ['backup'] },
  kursazubi: { name: 'Schulung: IT-Grundlagen für Azubis', lvl: 14, work: 8, bud: [1200, 2200], roles: ['berater'], rep: 7, mat: 0, room: 'schulung', kurs: true, ms: ['helpdesk'] },
  kurstafel: { name: 'Lehrerschulung: Interaktive Tafeln', lvl: 22, work: 6, bud: [1000, 1900], roles: ['berater', 'tech'], rep: 7, mat: 0, room: 'schulung', kurs: true },
  // Nur beim Flughafen (venue): Terminal-IT
  checkin: { name: 'Check-in-Automaten in der Abflughalle', lvl: 28, work: 18, bud: [6000, 11000], roles: ['tech', 'admin'], rep: 18, mat: 0.5, venue: true, ms: ['helpdesk'] },
  terminalwlan: { name: 'WLAN für Terminal und Wartebereiche', lvl: 28, work: 26, bud: [8000, 14000], roles: ['admin', 'tech'], rep: 24, mat: 0.4, venue: true, ms: ['network'] },
  fids: { name: 'Anzeigetafeln für Abflug und Ankunft', lvl: 28, work: 16, bud: [5000, 9500], roles: ['tech', 'admin'], rep: 16, mat: 0.45, venue: true, ms: ['network'] },
  gepaeck: { name: 'Netz für die Gepäckscanner', lvl: 28, work: 20, bud: [7000, 12000], roles: ['admin', 'sec'], rep: 20, mat: 0.35, venue: true, ms: ['firewall'] },
  towerleitung: { name: 'Ausfallsichere Leitung zum Tower', lvl: 28, work: 14, bud: [6000, 10000], roles: ['admin', 'sec'], rep: 16, mat: 0.3, venue: true, ms: ['firewall'] },
  // Softwareentwicklung: nur für Firmen mit Softwarebude (soft), kinds = welche Kundenarten so etwas anfragen
  web: { name: 'Firmen-Webseite mit Kontaktformular', lvl: 7, work: 10, bud: [1200, 2500], roles: ['dev'], rep: 7, mat: 0, soft: true, kinds: ['workshop', 'shop', 'farm', 'house', 'townhouse', 'school'] },
  webshop: { name: 'Kleiner Webshop', lvl: 12, work: 20, bud: [3000, 6000], roles: ['dev'], rep: 12, mat: 0, soft: true, kinds: ['shop', 'farm'] },
  flow: { name: 'Abläufe automatisieren (Formulare, Freigaben)', lvl: 16, work: 14, bud: [2500, 5000], roles: ['dev'], rep: 10, mat: 0, soft: true, kinds: ['townhouse', 'house', 'office', 'school'] },
  api: { name: 'Schnittstelle Warenwirtschaft zu Buchhaltung', lvl: 22, work: 18, bud: [4000, 7500], roles: ['dev'], rep: 15, mat: 0, soft: true, kinds: ['factory', 'office', 'townhouse'] },
  app: { name: 'Kunden-App fürs Handy', lvl: 28, work: 36, bud: [9000, 16000], roles: ['dev'], rep: 26, mat: 0, soft: true, kinds: ['shop', 'office', 'factory'] },
  portal: { name: 'Kundenportal für Großkunden', lvl: 37, work: 60, bud: [20000, 35000], roles: ['dev'], rep: 42, mat: 0, soft: true, kinds: ['office', 'factory'] },
  newsletter: { name: 'Newsletter und Kundenkonto einrichten', lvl: 9, work: 8, bud: [900, 2000], roles: ['dev'], rep: 6, mat: 0, soft: true, kinds: ['shop', 'workshop', 'house'] },
  oldprog: { name: 'Altes Programm wieder flottmachen', lvl: 8, work: 8, bud: [1000, 2200], roles: ['dev'], rep: 6, mat: 0, soft: true, kinds: ['workshop', 'farm', 'shop', 'factory'] },
  booking: { name: 'Onlinebuchung für Gäste', lvl: 10, work: 12, bud: [1800, 3500], roles: ['dev'], rep: 8, mat: 0, soft: true, kinds: ['shop', 'house', 'farm'] },
  barrierefrei: { name: 'Webseite barrierefrei machen', lvl: 18, work: 10, bud: [2000, 4000], roles: ['dev'], rep: 9, mat: 0, soft: true, kinds: ['townhouse', 'school', 'office', 'house'] },
  dbmove: { name: 'Alte Datenbank umziehen', lvl: 19, work: 16, bud: [3000, 6000], roles: ['dev'], rep: 11, mat: 0, soft: true, kinds: ['office', 'factory', 'townhouse'] },
  schulapp: { name: 'Vertretungsplan-App für die Schule', lvl: 17, work: 14, bud: [2500, 5000], roles: ['dev'], rep: 10, mat: 0, soft: true, kinds: ['school'] },
  dashboard: { name: 'Kennzahlen-Dashboard für die Chefetage', lvl: 25, work: 22, bud: [5500, 9500], roles: ['dev'], rep: 16, mat: 0, soft: true, kinds: ['factory', 'office'] },
  intranet: { name: 'Intranet für die Belegschaft', lvl: 27, work: 28, bud: [7000, 12000], roles: ['dev'], rep: 20, mat: 0, soft: true, kinds: ['office', 'factory', 'school'] },
  maschinen: { name: 'Maschinendaten auswerten', lvl: 34, work: 40, bud: [14000, 24000], roles: ['dev'], rep: 30, mat: 0, soft: true, kinds: ['factory'] },
  // Große Vorhaben kurz vor dem IT-Konzern für Industrie, Innenstadt und Konzerne. rz = braucht ein eigenes Rechenzentrum
  ki: { name: 'KI-Assistenten im Unternehmen einführen', lvl: 54, work: 40, bud: [18000, 32000], roles: ['berater', 'admin'], rep: 40, mat: 0.15, ms: ['m365', 'docu'] },
  zerotrust: { name: 'Zero-Trust-Umbau der ganzen IT', lvl: 57, work: 60, bud: [28000, 50000], roles: ['sec', 'admin'], rep: 55, mat: 0.2, ms: ['firewall', 'sla'] },
  notfallrz: { name: 'Ausweich-Rechenzentrum für den Notfall', lvl: 59, work: 66, bud: [32000, 56000], roles: ['admin', 'sec'], rep: 60, mat: 0.4, rz: true, ms: ['rzhost', 'backup'] },
  // nur für Space-Z
  startleit: { name: 'Startkontrolle, die niemals ausfällt', lvl: 65, work: 74, bud: [40000, 66000], roles: ['admin', 'sec'], rep: 80, mat: 0.35, ms: ['sla', 'network'] },
  antennen: { name: 'Antennennetz für Funk ins All', lvl: 65, work: 64, bud: [34000, 58000], roles: ['tech', 'admin'], rep: 70, mat: 0.5, ms: ['network'] },
  bordnetz: { name: 'Bordnetz der Rakete absichern', lvl: 66, work: 70, bud: [38000, 64000], roles: ['sec'], rep: 80, mat: 0.2, ms: ['firewall'] },
  kurski: { name: 'Schulung: KI sicher im Arbeitsalltag', lvl: 52, work: 8, bud: [2000, 3600], roles: ['berater'], rep: 8, mat: 0, room: 'schulung', kurs: true, ms: ['awareness'] },
  // Nur beim Rathaus (hall): öffentliche Ausschreibungen, der günstigste Preis gewinnt
  buergeramt: { name: 'Bürgeramt online: Termine und Anträge', lvl: 47, work: 30, bud: [10000, 18000], roles: ['admin', 'berater'], rep: 26, mat: 0.15, hall: true, ms: ['helpdesk'] },
  eakte: { name: 'Elektronische Akte für alle Ämter', lvl: 49, work: 40, bud: [14000, 24000], roles: ['berater', 'admin'], rep: 32, mat: 0.15, hall: true, ms: ['docu', 'backup'] },
  ratsnetz: { name: 'Netz und WLAN im Rathaus erneuern', lvl: 41, work: 24, bud: [9000, 16000], roles: ['admin', 'tech'], rep: 22, mat: 0.4, hall: true, ms: ['network'] },
  wahl: { name: 'IT für die Kommunalwahl', lvl: 44, work: 16, bud: [7000, 12000], roles: ['admin', 'sec', 'tech'], rep: 20, mat: 0.3, hall: true, ms: ['firewall'] },
  // Wahrzeichen (lm): riesige Vorhaben der Stadt, jedes nur einmal pro Welt. Vergibt das Rathaus.
  inselwlan: { name: 'Freies WLAN für die ganze Insel', lvl: 62, work: 110, bud: [150000, 210000], roles: ['admin', 'tech'], rep: 160, mat: 0.4, lm: true, hall: true },
  internet: { name: 'Internetanschluss einrichten', lvl: 12, work: 6, bud: [900, 1800], roles: ['tech', 'admin'], rep: 6, mat: 0.25, ms: ['network'] },
  hausnetz: { name: 'Glasfaser im ganzen Haus verteilen', lvl: 29, work: 10, bud: [3000, 5500], roles: ['tech', 'admin'], rep: 11, mat: 0.35, ms: ['network'] },
  richtfunk: { name: 'Richtfunkstrecke aufs Nachbargebäude', lvl: 29, work: 12, bud: [3500, 6500], roles: ['tech', 'admin'], rep: 12, mat: 0.35, ms: ['network'] },
  standleitung: { name: 'Standleitung zwischen zwei Standorten', lvl: 35, work: 20, bud: [8000, 14000], roles: ['admin', 'tech'], rep: 20, mat: 0.3, ms: ['network', 'sla'] },
  glasfaserring: { name: 'Glasfaserring rund um die Insel', lvl: 67, work: 120, bud: [160000, 230000], roles: ['admin', 'tech', 'sec'], rep: 170, mat: 0.45, lm: true, hall: true },
  leitstelle: { name: 'Neue Leitstelle für Feuerwehr und Rettungsdienst', lvl: 70, work: 100, bud: [140000, 200000], roles: ['admin', 'sec', 'tech'], rep: 150, mat: 0.35, lm: true, hall: true },
  // Neuvergabe eines Wartungsvertrags (kein Projekt, nur der laufende Vertrag)
  wartung: { name: 'Wartungsvertrag', lvl: 1, work: 0, bud: [0, 0], roles: ['desk', 'tech', 'admin'], rep: 0, mat: 0, contract: true },
};

// Firmenstufen 1 bis 100: steigen durch Erfolg und schalten Stadtteile, Leistungen und Gebäude-Ausbau frei.
// Alle zehn Stufen gibt es einen neuen Namen. Die Bedingungen stehen an den Zehnern fest (RANKS), dazwischen
// steigen sie gleichmäßig an. rep = Ruf, done = fertige Projekte, earned = Umsatz, contracts = Wartungsverträge, value = Firmenwert
const RANKS = [
  null,
  { name: 'Garagen-Startup' },
  { name: 'Kleines Systemhaus', rep: 60 },
  { name: 'IT-Dienstleister', rep: 400 },
  { name: 'Regionales Systemhaus', rep: 1500, value: 400000 }, // value nur als Startpunkt für die Stufen danach
  { name: 'Systemhaus-Gruppe', rep: 3000, value: 1500000 },
  { name: 'IT-Konzern', rep: 6000, value: 3000000 },
  { name: 'Digitalkonzern', rep: 12000, value: 8000000 },
  { name: 'Technologiekonzern', rep: 25000, value: 14000000 },
  { name: 'Global Player', rep: 50000, value: 25000000 },
  { name: 'Tech-Imperium', rep: 100000, value: 40000000 },
];
export const MAX_LVL = 100;
export const BOT_MAX_LVL = 50; // Computer-Firmen steigen nicht weiter auf
// rank = in welchem Zehner die Firma steht (unter Stufe 20 noch 1), tier = zu welchem Zehner eine Freischaltung gehört
export const rank = (lvl) => Math.max(1, Math.floor(lvl / 10));
export const tier = (lvl) => Math.ceil(lvl / 10);
// Guter Name: Ab Stufe 61 legen Kunden bei normalen Projekten etwas drauf, pro Stufe ein Prozent vom Preis (Stufe 100: 40 %).
// So wächst das Hauptgeschäft auch dann noch spürbar, wenn alle Arbeitsplätze besetzt sind.
export const FAME = { from: 61, per: 0.01 };
export const fame = (lvl) => 1 + Math.max(0, lvl - FAME.from + 1) * FAME.per;
export const isNewbie = (C) => C.lvl < 20; // solange die Firma noch ein Garagen-Startup ist, gelten Erleichterungen
const nice = (v) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return Math.round(v / p) * p; };
const levelNeed = (l) => {
  if (l <= 20) return { rep: Math.round(10 + (50 * (l - 1)) / 19), done: Math.floor(l / 4) };
  const to = tier(l), a = RANKS[to - 1], b = RANKS[to], f = (l - (to - 1) * 10) / 10;
  const grow = (k) => (f === 1 ? b[k] : nice(a[k] * (b[k] / a[k]) ** f));
  if (to === 3) return { rep: grow('rep'), earned: 5000 + 1500 * (l - 20) };
  if (to === 4) return { rep: grow('rep'), contracts: Math.ceil((l - 30) / 2) };
  return { rep: grow('rep'), value: grow('value'), ...(l === 60 ? { iso: true, corp: true } : {}) };
};
const euro = (v) => (v >= 1e6 ? `${(v / 1e6).toLocaleString('de-DE')} Mio. €` : `${v.toLocaleString('de-DE')} €`);
const needText = (n) => {
  const x = [`Ruf ${n.rep.toLocaleString('de-DE')}`];
  if (n.done) x.push(`${n.done} ${n.done === 1 ? 'fertiges Projekt' : 'fertige Projekte'}`);
  if (n.earned) x.push(`${euro(n.earned)} Umsatz`);
  if (n.contracts) x.push(`${n.contracts} ${n.contracts === 1 ? 'Wartungsvertrag' : 'Wartungsverträge'}`);
  if (n.value) x.push(`Firmenwert ${euro(n.value)}`);
  if (n.iso) x.push('ISO 27001');
  if (n.corp) x.push('ein Konzern als Wartungskunde');
  return x.length > 1 ? `${x.slice(0, -1).join(', ')} und ${x.at(-1)}` : x[0];
};
export const LEVELS = Array.from({ length: MAX_LVL + 1 }, (_, l) => {
  if (!l) return null;
  const name = RANKS[rank(l)].name;
  if (l === 1) return { name };
  const n = levelNeed(l);
  return { name, ...n, need: needText(n) };
});

// Gebäudestufen des Firmensitzes: werden gekauft und gebaut, sobald die Firmenstufe reicht.
// max = Arbeitsplätze, rent = laufende Kosten pro Tag, hours = Bauzeit in Spielstunden, bonus = Punkte bei Anfragen
export const BUILDINGS = [
  null,
  { name: 'Garage', zu: 'zur', ein: 'eine', lvl: 1, price: 0, hours: 0, max: 3, rent: 60, bonus: 0, text: 'Der Anfang: ein Schreibtisch, ein Lötkolben und viel Kaffee.' },
  { name: 'Ladenbüro', zu: 'zum', ein: 'ein', lvl: 20, price: 8000, hours: 8, max: 6, rent: 250, bonus: 0.01, text: 'Kleines Büro mit Schaufenster und Kundentheke. Kunden sehen: Hier sitzt ein richtiges Systemhaus.' },
  { name: 'Bürohaus', zu: 'zum', ein: 'ein', lvl: 30, price: 30000, hours: 16, max: 10, rent: 800, bonus: 0.02, text: 'Drei Etagen, eigene Werkstatt und Parkplätze für die Servicewagen.' },
  { name: 'Firmenzentrale', zu: 'zur', ein: 'eine', lvl: 40, price: 90000, hours: 24, max: 16, rent: 2000, bonus: 0.03, text: 'Glasbau mit leuchtendem Logo auf dem Dach. Großkunden kommen gern zu Besuch.' },
  { name: 'Tech-Campus', zu: 'zum', ein: 'ein', lvl: 50, price: 250000, hours: 48, max: 25, rent: 4000, bonus: 0.04, text: 'Turm mit Nebengebäuden und Hubschrauberlandeplatz. Das Wahrzeichen der Stadt.' },
];

// Niederlassungen: kleines Büro in einem anderen Stadtteil, bringt dort den Nähe-Bonus und 2 Arbeitsplätze
// at = ab diesen Stufen je eine Niederlassung mehr
export const BRANCH = { price: 20000, lvl: 30, at: [30, 39, 48, 59, 65, 72, 80, 90], rent: 300, hours: 12, max: 2,
  dear: 5, // nach so vielen Standorten kostet jeder weitere um einen vollen Preis mehr (6. = doppelt, 7. = dreifach, 8. = vierfach)
  back: 0.4, // Anteil des Baupreises, den es beim Schließen zurückgibt
  office: { price: 5000, rent: 650, hours: 2 } }; // gemietetes Büro: billiger Einstieg, höhere laufende Kosten, kein eigenes Gebäude auf der Karte
// Preis für den nächsten Standort, wenn es schon n davon gibt. Beim Haus zählen nur eigene Häuser, beim Büro alle Niederlassungen
export const branchPrice = (n, office) => (office ? BRANCH.office.price : BRANCH.price) * Math.max(1, n - BRANCH.dear + 2);
export const branchMax = (lvl) => BRANCH.at.filter((l) => l <= lvl).length;
// Stützpunkte auf dem Land: kleines Haus mit Garage in einem Dorf. Zählen getrennt von den Niederlassungen und bringen keine Arbeitsplätze
export const POST = { price: 8000, lvl: 29, at: [29, 40, 50, 60, 75, 90], rent: 200, hours: 6, back: 0.4,
  reach: 45 }; // so viele Felder weit liegen Nachbardörfer, die er mitversorgt
export const postMax = (lvl) => POST.at.filter((l) => l <= lvl).length;
// Campus-Extras (mit Tech-Campus, jedes ab seiner Stufe): einmal kaufen, sichtbar auf dem Firmengelände, kleine verdeckte Wirkung.
// rent = laufende Kosten pro Tag (Solardach: spart stattdessen Miete)
export const EXTRAS = {
  solar: { name: 'Solardach', icon: '🔋', lvl: 56, price: 60000, rent: 0, text: 'Module auf allen Dächern. Senkt die laufenden Kosten des Firmensitzes.' },
  kantine: { name: 'Kantine', icon: '🍽️', lvl: 53, price: 45000, rent: 400, text: 'Warmes Essen für alle. Die Leute bleiben bei langen Projekten besser gelaunt.' },
  kita: { name: 'Betriebs-Kita', icon: '🎒', lvl: 58, price: 70000, rent: 500, text: 'Mit Spielplatz im Hof. Deine Leute hängen an der Firma und lassen sich schwerer abwerben.' },
  fitness: { name: 'Fitnessraum', icon: '🏃', lvl: 51, price: 35000, rent: 250, text: 'Laufbänder mit Blick auf den Teich. Deine Leute sind seltener krank.' },
};
export const EXTRA = { lvl: 51, stage: 5, solar: 0.3, kantine: 0.8, kita: 12, fitness: 0.6 };
// Eigenes Rechenzentrum: eigenes Grundstück, Hosting als Managed Service, weniger Betreuungsaufwand
export const RZ = { name: 'Rechenzentrum', lvl: 55, price: 400000, hours: 72, rent: 3500, load: 0.75,
  d: ['industrie', 'gewerbe', 'technologiepark', 'seeufer', 'innenstadt'],
  text: 'Eigenes Rechenzentrum mit Kühltürmen und Notstrom. Kunden-Server laufen bei dir (Hosting als Managed Service), die Betreuung aller Managed Services wird leichter.' };
// Rathaus: ein besonderer Kunde pro Welt. Öffentliche Ausschreibungen: Unter den zugelassenen Angeboten gewinnt der günstigste Preis.
export const CITYHALL = {
  name: 'Rathaus Funkelfurt', icon: '🏛️', lvl: 41, cert: 'iso9001', scale: 4, d: ['innenstadt', 'stadt', 'vorstadt', 'seeufer', 'gewerbe'],
  services: ['buergeramt', 'eakte', 'ratsnetz', 'wahl', 'security', 'notfall', 'archiv', 'arbeitsplatz', 'm365', 'stoerung'],
  hint: 'Die Stadtverwaltung. Schreibt öffentlich aus: Wer zugelassen ist und am günstigsten anbietet, gewinnt.',
  lines: [
    'Das Rathaus schreibt öffentlich aus: {s}.',
    'Öffentliche Ausschreibung der Stadtverwaltung: {s}. Formulare in dreifacher Ausfertigung, bitte.',
    'Die Bürgermeisterin braucht {s}. Das Rathaus holt Angebote ein, der günstigste Preis gewinnt.',
    'Im Amtsblatt steht es schwarz auf weiß: Das Rathaus vergibt {s}.',
  ],
};
// Wahrzeichen: Was nach einem fertigen Wahrzeichen-Auftrag dauerhaft auf der Karte steht. bonus = Punkte bei Anfragen
export const LANDMARKS = {
  inselwlan: { name: 'Funkturm', icon: '📡', text: 'Ein Funkturm in Firmenfarbe versorgt die ganze Insel mit WLAN.' },
  glasfaserring: { name: 'Glasfaser-Knoten', icon: '🔌', text: 'Der Knotenpunkt des Glasfaserrings, mit leuchtendem Logo.' },
  leitstelle: { name: 'Leitstelle', icon: '🚨', text: 'Die Leitstelle für Feuerwehr und Rettungsdienst, gebaut und betreut von dir.' },
};
export const LANDMARK = { lvl: 62, bonus: 0.02, gap: [96, 168], fit: 6, d: ['innenstadt', 'stadt', 'seeufer', 'vorstadt', 'technologiepark', 'gewerbe'] };

// Hackerangriffe auf andere Firmen. Braucht jemanden aus der Security im Team.
// cost = Werkzeug aus dem Darknet (auch bei Misserfolg weg), odds = Zu- oder Abschlag auf die Erfolgschance,
// heat = Zuschlag auf das Risiko, erwischt zu werden. Wer erwischt wird, zahlt HACK.fine + HACK.fineLvl * Stufe.
export const HACKS = {
  deface: { name: 'Website verunstalten', icon: '🖌️', lvl: 16, cost: 800, odds: 0.1, heat: 0, text: 'Peinliche Bilder auf der Startseite. Der Ruf der Firma leidet.' },
  ddos: { name: 'Server lahmlegen (DDoS)', icon: '🌊', lvl: 18, cost: 1200, odds: 0, heat: 0.03, text: 'Stundenlang ist niemand erreichbar. Die Kunden der Firma werden unzufrieden.' },
  phish: { name: 'Phishing-Mail an die Buchhaltung', icon: '🎣', lvl: 20, cost: 1500, odds: -0.1, heat: 0.07, text: 'Eine gefälschte Rechnung. Wenn sie bezahlt wird, landet das Geld bei dir.' },
};
// down: Angriffe nur auf Firmen mit mindestens diesem Anteil am eigenen Firmenwert (kein Hacken nach unten)
export const HACK = { lvl: 16, cool: 12, shield: 24, fine: 6000, fineLvl: 300, rep: 10, window: 168, down: 0.3 };

// Stadtteile: Freischaltung, Kartenstil, Gewichtung beim Angebotsvergleich
// p = Preis, q = Team-Qualität, r = Ruf, z = freie Kapazität
export const DISTRICTS = {
  dorf: { name: 'Dorf', lvl: 1, style: 'rural', w: { p: 0.4, q: 0.28, r: 0.15, z: 0.17 },
    focus: 'vor allem auf den Preis', services: ['stoerung', 'arbeitsplatz', 'backup', 'drucker', 'telefon', 'm365', 'security', 'nas', 'headsets', 'hwtausch', 'passwort'] },
  stadt: { name: 'Kleinstadt', lvl: 11, style: 'town', w: { p: 0.35, q: 0.25, r: 0.25, z: 0.15 },
    focus: 'auf den Preis und einen guten Ruf', services: ['stoerung', 'arbeitsplatz', 'backup', 'drucker', 'datev', 'm365', 'security', 'telefon', 'nas', 'hwtausch', 'passwort', 'mfa', 'os', 'server', 'dsgvo', 'headsets', 'internet'] },
  gewerbe: { name: 'Gewerbegebiet', lvl: 21, style: 'industry', w: { p: 0.3, q: 0.3, r: 0.25, z: 0.15 },
    focus: 'auf Preis, Qualität und Ruf gleichermaßen', services: ['netz', 'telefon', 'm365', 'security', 'proddruck', 'iaas', 'digital', 'arbeitsplatz', 'backup', 'mfa', 'mdm', 'os', 'server', 'video', 'archiv', 'notfall', 'kamera', 'glasfaser', 'hausnetz', 'richtfunk'] },
  industrie: { name: 'Industriegebiet', lvl: 34, style: 'industry', w: { p: 0.15, q: 0.35, r: 0.35, z: 0.15 },
    focus: 'auf Qualität und Ruf, der Preis ist zweitrangig', services: ['soc', 'rz', 'workplace', 'iaas', 'netz', 'security', 'digital', 'proddruck', 'archiv', 'notfall', 'kamera', 'video', 'mdm', 'standorte', 'server', 'ki', 'zerotrust', 'notfallrz', 'standleitung'] },
  // Erweiterung 2026-12: fünf Stadtteile rund um die alte Karte
  weiler: { name: 'Weiler', lvl: 4, style: 'rural', w: { p: 0.42, q: 0.26, r: 0.14, z: 0.18 },
    focus: 'vor allem auf den Preis', services: ['stoerung', 'arbeitsplatz', 'backup', 'drucker', 'telefon', 'm365', 'security', 'nas', 'headsets', 'hwtausch', 'passwort', 'gastwlan'] },
  vorstadt: { name: 'Vorstadt', lvl: 15, style: 'town', w: { p: 0.36, q: 0.26, r: 0.22, z: 0.16 },
    focus: 'auf den Preis und darauf, dass man sich kennt', services: ['stoerung', 'arbeitsplatz', 'backup', 'drucker', 'datev', 'm365', 'security', 'telefon', 'nas', 'hwtausch', 'passwort', 'mfa', 'os', 'server', 'dsgvo', 'gastwlan', 'internet'] },
  technologiepark: { name: 'Technologiepark', lvl: 25, style: 'campus', w: { p: 0.25, q: 0.35, r: 0.25, z: 0.15 },
    focus: 'vor allem auf Qualität', services: ['netz', 'iaas', 'digital', 'security', 'm365', 'telefon', 'arbeitsplatz', 'backup', 'mfa', 'mdm', 'video', 'notfall', 'glasfaser', 'archiv', 'hausnetz', 'standleitung'] },
  seeufer: { name: 'Seeufer', lvl: 23, style: 'lake', w: { p: 0.3, q: 0.3, r: 0.25, z: 0.15 },
    focus: 'auf Qualität und einen guten Ruf', services: ['netz', 'telefon', 'm365', 'iaas', 'security', 'digital', 'arbeitsplatz', 'backup', 'gastwlan', 'kasse', 'mdm', 'video', 'kamera', 'glasfaser', 'dsgvo'] },
  innenstadt: { name: 'Innenstadt', lvl: 32, style: 'city', w: { p: 0.15, q: 0.3, r: 0.4, z: 0.15 },
    focus: 'auf einen guten Ruf, dann auf Qualität', services: ['soc', 'workplace', 'rz', 'iaas', 'm365', 'security', 'digital', 'datev', 'archiv', 'notfall', 'video', 'mdm', 'standorte', 'kasse', 'kamera', 'ki', 'zerotrust', 'notfallrz', 'standleitung'] },
  // Erweiterung 1.5.9: rechts neben der alten Karte
  altstadt: { name: 'Altstadt', lvl: 18, style: 'oldtown', w: { p: 0.33, q: 0.27, r: 0.25, z: 0.15 },
    focus: 'auf einen guten Ruf, und der Preis muss passen', services: ['stoerung', 'arbeitsplatz', 'backup', 'drucker', 'datev', 'm365', 'security', 'telefon', 'nas', 'hwtausch', 'passwort', 'mfa', 'os', 'server', 'dsgvo', 'gastwlan', 'kasse', 'internet'] },
  ausflug: { name: 'Ausflugsgebiet', lvl: 28, style: 'leisure', w: { p: 0.3, q: 0.32, r: 0.23, z: 0.15 },
    focus: 'darauf, dass am Wochenende alles läuft', services: ['stoerung', 'gastwlan', 'kasse', 'telefon', 'm365', 'security', 'backup', 'arbeitsplatz', 'netz', 'mdm', 'digital', 'kamera', 'glasfaser', 'video', 'dsgvo', 'richtfunk'] },
  // Salzhafen, die Hafenstadt südlich von Funkelfurt (Grundriss in public/js/port-karte.js)
  grachten: { name: 'Grachtenviertel', lvl: 37, style: 'gracht', w: { p: 0.22, q: 0.3, r: 0.33, z: 0.15 },
    focus: 'auf einen guten Ruf, dann auf Qualität', services: ['netz', 'telefon', 'm365', 'security', 'backup', 'arbeitsplatz', 'gastwlan', 'kasse', 'datev', 'dsgvo', 'mfa', 'server', 'video', 'digital', 'kamera', 'hausnetz'] },
  moewenkai: { name: 'Möwenkai', lvl: 31, style: 'fischer', w: { p: 0.38, q: 0.26, r: 0.18, z: 0.18 },
    focus: 'auf den Preis und darauf, dass schnell jemand da ist', services: ['stoerung', 'arbeitsplatz', 'backup', 'telefon', 'gastwlan', 'kasse', 'security', 'nas', 'kamera', 'm365', 'netz', 'mdm'] },
  speicher: { name: 'Speicherstadt', lvl: 43, style: 'speicher', w: { p: 0.17, q: 0.38, r: 0.3, z: 0.15 },
    focus: 'vor allem auf Qualität', services: ['iaas', 'digital', 'security', 'archiv', 'netz', 'mdm', 'video', 'notfall', 'soc', 'ki', 'zerotrust', 'workplace', 'dsgvo', 'glasfaser', 'standleitung'] },
  container: { name: 'Containerhafen', lvl: 46, style: 'container', w: { p: 0.18, q: 0.32, r: 0.25, z: 0.25 },
    focus: 'auf Qualität und darauf, dass sofort jemand Zeit hat', services: ['soc', 'rz', 'iaas', 'netz', 'security', 'kamera', 'standorte', 'server', 'notfall', 'digital', 'mdm', 'glasfaser', 'proddruck', 'notfallrz', 'richtfunk'] },
  // Dörfer im Umland (Lage in public/js/dorf-karte.js): Hier fragt erst jemand an, wenn eine Firma Glasfaser dorthin gelegt hat
  doerfer: { name: 'Dörfer', lvl: 29, style: 'rural', w: { p: 0.36, q: 0.26, r: 0.2, z: 0.18 },
    focus: 'auf den Preis und darauf, dass wirklich jemand vorbeikommt', services: ['stoerung', 'arbeitsplatz', 'backup', 'telefon', 'm365', 'security', 'nas', 'passwort', 'gastwlan', 'kasse', 'server', 'mdm', 'kamera', 'hwtausch', 'internet', 'hausnetz', 'dsgvo'] },
};

// Kundenarten je Stadtteil: [Name, Muster, Gebäudeart, eigene Leistungen (optional)]
// Muster: P = mit Nachname, PP = zwei Nachnamen + Zusatz, O = mit Ortsbezug, V = mit Vorname („Annas Blumenladen“),
// K = Kürzel davor („MBT Metallbau“), N = fertiger Name (Liste), damit nicht jeder Kunde gleich klingt
const SCHOOL = ['tafeln', 'schulnetz', 'arbeitsplatz', 'drucker', 'stoerung', 'mdm', 'gastwlan', 'hwtausch'];
export const NAME_PARTS = {
  dorf: [['Schreinerei', 'P', 'workshop'], ['Bäckerei', 'P', 'shop'], ['Elektro', 'P', 'workshop'], ['Sanitär', 'P', 'workshop'],
    ['Malerbetrieb', 'P', 'workshop'], ['Kfz-Werkstatt', 'P', 'workshop'], ['Dachdeckerei', 'P', 'workshop'], ['Zimmerei', 'P', 'workshop'],
    ['Metzgerei', 'P', 'shop'], ['Hofladen', 'P', 'farm'], ['Gärtnerei', 'P', 'farm'], ['Landmaschinen', 'P', 'farm'], ['Heizungsbau', 'P', 'workshop'],
    ['Fliesenleger', 'P', 'workshop'], ['Landmetzgerei', 'O', 'shop'], ['Holzwerkstatt', 'O', 'workshop'], ['Kfz-Service', 'O', 'workshop'],
    ['Hofkäserei', 'O', 'farm'], ['Landbäckerei', 'O', 'shop'], ['Biohof', 'O', 'farm'], ['Gasthof', 'O', 'shop'], ['Blumenladen', 'V', 'shop'],
    ['Hofcafé', 'V', 'shop'], ['Metallbau', 'K', 'workshop'],
    [['Sägewerk Talmühle', 'Gasthof Zur Post', 'Hofladen Kräuterwiese', 'Imkerei Goldwabe', 'Fahrradwerkstatt Kettenblatt', 'Reiterhof Hufeisen',
      'Dorfladen Tante Emma', 'Landtechnik Grünland', 'Baumschule Wurzelwerk', 'Mosterei Apfelgarten'], 'N', 'workshop']],
  stadt: [['Steuerkanzlei', 'P', 'townhouse', ['datev', 'backup', 'stoerung', 'm365', 'arbeitsplatz']], ['Arztpraxis Dr.', 'P', 'house'],
    ['Apotheke', 'O', 'shop'], ['Kanzlei', 'P', 'townhouse'], ['Zahnarztpraxis', 'P', 'house'], ['Optiker', 'P', 'shop'], ['Notariat', 'P', 'townhouse'],
    ['Physiotherapie', 'P', 'house'], ['Tierarztpraxis Dr.', 'P', 'house'], ['Architekturbüro', 'P', 'townhouse'],
    ['Steuerberater', 'PP', 'townhouse', ['datev', 'backup', 'stoerung', 'm365', 'arbeitsplatz']], ['Rechtsanwälte', 'PP', 'townhouse'],
    ['Grundschule', 'O', 'school', SCHOOL], ['Realschule', 'O', 'school', SCHOOL], ['Gymnasium', 'O', 'school', SCHOOL],
    ['Augenzentrum', 'O', 'house'], ['Stadtbücherei', 'O', 'townhouse'], ['Friseursalon', 'V', 'shop'], ['Kosmetikstudio', 'V', 'shop'],
    [['Buchhandlung Seitenwind', 'Café Kränzchen', 'Fahrschule Vollgas', 'Reisebüro Fernweh', 'Hörakustik Klangfarbe', 'Weinhandlung Rebstock',
      'Musikschule Tonleiter', 'Kinderarztpraxis Pusteblume', 'Immobilienbüro Schlüsselfertig', 'Bioladen Löwenzahn'], 'N', 'shop']],
  gewerbe: [['Logistik', 'P', 'factory'], ['Spedition', 'P', 'factory'], ['Möbelhaus', 'P', 'shop'], ['Druckerei', 'P', 'factory'],
    ['Großhandel', 'P', 'factory'], ['Autohaus', 'P', 'shop'], ['Ingenieurbüro', 'P', 'office'], ['Verlag', 'P', 'office'],
    ['Metallbau', 'K', 'factory'], ['Elektrotechnik', 'K', 'factory'], ['Kunststofftechnik', 'K', 'factory'], ['Verpackungen', 'K', 'factory'],
    ['Baumarkt', 'O', 'shop'], ['Gewerbehof', 'O', 'office'], ['Bauunternehmung', 'PP', 'factory'], ['Stadtwerke', 'O', 'office'], ['Wasserwerk', 'O', 'factory'],
    [['Baustoffe Grundstein', 'Reifen-Center Profil', 'Getränkehandel Durstlöscher', 'Kühlhaus Polarstern', 'Fliesenwelt Mosaik',
      'Küchenstudio Schneidebrett', 'Werbetechnik Leuchtkraft', 'Fitnesspark Muskelkater'], 'N', 'office']],
  industrie: [['Maschinenbau', 'P', 'factory'], ['Stahlwerk', 'O', 'factory'], ['Chemiewerk', 'O', 'factory'], ['Automobilzulieferer', 'P', 'factory'],
    ['Pharma', 'P', 'factory'], ['Papierfabrik', 'P', 'factory'], ['Klinikum', 'O', 'office'], ['Versicherung', 'P', 'office'],
    ['Antriebstechnik', 'K', 'factory'], ['Präzisionsteile', 'K', 'factory'], ['Kunststoffwerke', 'K', 'factory'], ['Kraftwerk', 'O', 'factory'],
    [['Feldmark Agrartechnik', 'Talwerk Präzision', 'Hochfeld Elektronik', 'Lindwurm Gießerei', 'Fernblick Solar', 'Morgenrot Glaswerke',
      'Eisenhut Armaturen', 'Silberbach Medizintechnik'], 'N', 'factory']],
  weiler: [['Reiterhof', 'O', 'farm'], ['Ferienhof', 'O', 'farm'], ['Hofmolkerei', 'O', 'farm'], ['Weingut', 'P', 'farm'], ['Fischzucht', 'O', 'farm'],
    ['Schmiede', 'P', 'workshop'], ['Forstbetrieb', 'P', 'workshop'], ['Landgasthof', 'O', 'shop'], ['Landarztpraxis Dr.', 'P', 'house'],
    ['Hofbäckerei', 'O', 'shop'], ['Lohnunternehmen', 'P', 'farm'],
    [['Ziegenhof Meckerwiese', 'Brauerei Hopfengold', 'Kräutergarten Salbei', 'Pferdepension Galopp', 'Mühle am Wehr', 'Ölmühle Rapsgold'], 'N', 'farm']],
  vorstadt: [['Hausarztpraxis', 'P', 'house'], ['Fahrradladen', 'V', 'shop'], ['Bäckerei', 'P', 'shop'], ['Pflegedienst', 'O', 'townhouse'],
    ['Fahrschule', 'P', 'shop'], ['Hausverwaltung', 'P', 'townhouse'], ['Yogastudio', 'V', 'shop'], ['Getränkemarkt', 'O', 'shop'],
    ['Grundschule', 'O', 'school', SCHOOL], ['Steuerbüro', 'P', 'townhouse', ['datev', 'backup', 'stoerung', 'm365', 'arbeitsplatz']],
    ['Kfz-Meisterbetrieb', 'P', 'workshop'], ['Physiotherapie', 'O', 'house'],
    [['Eiscafé Dolomiti', 'Tanzschule Takt', 'Zoohandlung Pfötchen', 'Waschsalon Schaumkrone', 'Pizzeria Bella Vista', 'Blumenhaus Vergissmeinnicht'], 'N', 'shop']],
  technologiepark: [['Labor', 'K', 'office'], ['Forschungsinstitut', 'O', 'office'], ['Coworking', 'O', 'office'], ['Medizintechnik', 'K', 'factory'],
    ['Robotik', 'K', 'factory'], ['Start-up-Zentrum', 'O', 'office'], ['Ingenieurgesellschaft', 'P', 'office'], ['Hochschulinstitut', 'O', 'office'],
    [['Quantenwerk Labs', 'Sensorik Feinsinn', 'Drohnenwerk Himmelblau', 'Laserzentrum Lichtblick', 'Batteriewerk Ladestrom', 'Biotech Keimzelle'], 'N', 'office']],
  seeufer: [['Segelschule', 'O', 'shop'], ['Strandbad', 'O', 'shop'], ['Seehotel', 'O', 'townhouse'], ['Bootsverleih', 'V', 'shop'],
    ['Fischerei', 'P', 'farm'], ['Seerestaurant', 'O', 'shop'], ['Campingplatz', 'O', 'farm'], ['Bootswerft', 'P', 'factory'],
    ['Kurklinik', 'O', 'office'], ['Wellnesshotel', 'O', 'townhouse'], ['Tauchschule', 'V', 'shop'], ['Ferienwohnungen', 'P', 'house'],
    [['Seeterrassen Abendrot', 'Yachtclub Windrose', 'Strandkiosk Möwe', 'Kurhaus Seeblick', 'Ruderclub Gleichschlag', 'Fischräucherei Glut'], 'N', 'shop']],
  innenstadt: [['Bankhaus', 'P', 'office'], ['Versicherung', 'P', 'office'], ['Kaufhaus', 'P', 'shop'], ['Sparkasse', 'O', 'office'], ['Hotel', 'O', 'office'],
    ['Wirtschaftsprüfer', 'PP', 'townhouse', ['datev', 'backup', 'security', 'm365', 'workplace']], ['Agentur', 'K', 'office'], ['Privatklinik', 'O', 'office'],
    ['Juwelier', 'P', 'shop'], ['Stadtverwaltung', 'O', 'office'], ['Rechtsanwälte', 'PP', 'townhouse'],
    [['Kaufhaus Stadtmitte', 'Hotel Goldener Löwe', 'Kino Lichtspiele', 'Galerie Farbklang', 'Konzerthaus am Ring', 'Börsenbüro Bullenstark'], 'N', 'office']],
  altstadt: [['Gasthaus', 'O', 'townhouse'], ['Buchhandlung', 'P', 'shop'], ['Apotheke', 'O', 'shop'], ['Goldschmiede', 'P', 'shop'],
    ['Weinstube', 'O', 'shop'], ['Konditorei', 'P', 'shop'], ['Notariat', 'P', 'townhouse', ['datev', 'backup', 'security', 'm365', 'dsgvo', 'arbeitsplatz']],
    ['Antiquariat', 'V', 'shop'], ['Brauhaus', 'O', 'townhouse'], ['Stadtmuseum', 'O', 'office'], ['Pension', 'P', 'house'], ['Zahnarztpraxis', 'P', 'house'],
    [['Hotel Alte Post', 'Kleinkunstbühne Lampenfieber', 'Touristinfo Stadttor', 'Trödelstube Fundgrube', 'Hutmacherei Zylinder', 'Kaffeerösterei Bohnenglück',
      'Puppentheater Fadenspiel', 'Schreibwaren Tintenfass'], 'N', 'shop']],
  ausflug: [['Minigolfanlage', 'O', 'shop'], ['Kletterwald', 'O', 'shop'], ['Ausflugslokal', 'O', 'shop'], ['Reitstall', 'P', 'farm'],
    ['Campingplatz', 'O', 'farm'], ['Jugendherberge', 'O', 'townhouse'], ['Freibad', 'O', 'shop'], ['Golfclub', 'O', 'townhouse'],
    ['Ferienpark', 'O', 'house'], ['Bauernhofcafé', 'P', 'farm'], ['Sommerrodelbahn', 'O', 'shop'],
    [['Sternwarte Polarstern', 'Wildgehege Hirschsprung', 'Bogenschießen Volltreffer', 'Barfußpfad Kitzelzeh', 'Erlebnisbauernhof Kuhglocke', 'Bootsanleger Entenbucht'], 'N', 'shop']],
  grachten: [['Grachtenhotel', 'O', 'townhouse'], ['Tulpenhandel', 'P', 'shop'], ['Käsekontor', 'P', 'shop'], ['Notariat', 'P', 'office'], ['Reederei', 'P', 'office'],
    ['Pfannkuchenhaus', 'O', 'shop'], ['Fahrradverleih', 'V', 'shop'], ['Galerie', 'P', 'shop'], ['Seemannsschule', 'O', 'school', SCHOOL],
    [['Hausboot-Hostel Ankerplatz', 'Grachtenrundfahrt Quietscheente', 'Teestube Zur dritten Welle', 'Buchhandlung Leselotse', 'Museum für verlorene Pakete', 'Konditorei Sahnehaube'], 'N', 'shop']],
  moewenkai: [['Fischräucherei', 'P', 'shop'], ['Krabbenkutter', 'P', 'workshop'], ['Bootswerft', 'P', 'workshop'], ['Segelschule', 'O', 'school', SCHOOL], ['Strandkorbverleih', 'P', 'shop'],
    ['Netzmacherei', 'P', 'workshop'], ['Pension', 'V', 'townhouse'], ['Tauchschule', 'O', 'shop'],
    [['Fischbude Kalte Schnauze', 'Eisdiele Möwenklau', 'Kneipe Zum losen Anker', 'Leuchtturm-Café Lichtblick', 'Surfshop Welle 7', 'Seenotrettung Rettungsring'], 'N', 'shop']],
  speicher: [['Kaffeerösterei', 'P', 'workshop'], ['Gewürzkontor', 'P', 'office'], ['Teppichlager', 'P', 'factory'], ['Spieleschmiede', 'O', 'office'], ['Werbeagentur', 'P', 'office'],
    ['Seehandelskontor', 'P', 'office'], ['Hafenmakler', 'P', 'office'],
    [['Coworking Zur vollen Festplatte', 'Kakaospeicher Süße Fracht', 'Tonstudio Tiefseebass', 'Modelabel Nordwind', 'Kartografie Hier sind Drachen', 'Startup-Hafen Kielwasser'], 'N', 'office']],
  container: [['Containerterminal', 'O', 'factory'], ['Schlepperflotte', 'P', 'workshop'], ['Kühlhaus', 'O', 'factory'], ['Seespedition', 'P', 'factory'], ['Trockendock', 'O', 'factory'],
    ['Zollagentur', 'P', 'office'], ['Bananenimport', 'P', 'factory'],
    [['Hafenmeisterei Backbord', 'Lotsenstation Kompassrose', 'Terminal Doppelhub', 'Schiffsausrüster Seemannsgarn', 'Tiefkühllager Packeis'], 'N', 'factory']],
  doerfer: [['Hofladen', 'P', 'shop'], ['Landarztpraxis', 'P', 'office', ['praxis', 'dsgvo', 'arbeitsplatz', 'backup', 'telefon', 'internet', 'security']], ['Tierarztpraxis', 'P', 'office', ['praxis', 'arbeitsplatz', 'backup', 'telefon', 'internet', 'nas']],
    ['Reiterhof', 'P', 'workshop'], ['Imkerei', 'P', 'workshop'], ['Sägewerk', 'P', 'workshop'], ['Milchhof', 'P', 'workshop'], ['Dorfbäckerei', 'P', 'shop'], ['Schreinerei', 'P', 'workshop'], ['Landmaschinen', 'P', 'workshop'], ['Baumschule', 'P', 'workshop'], ['Hebammenpraxis', 'P', 'office', ['praxis', 'dsgvo', 'arbeitsplatz', 'telefon', 'internet', 'backup']],
    [['Gasthof Zur müden Kuh', 'Käserei Löchrig', 'Dorfladen Tante Trude', 'Töpferei Scherbenglück', 'Mosterei Fallobst', 'Alpakahof Wuschel', 'Kelterei Sauer macht lustig', 'Ferienhof Hahnenschrei'], 'N', 'shop']],
};
export const SURNAMES = ['Huber', 'Lang', 'Kaiser', 'Vogt', 'Berger', 'Krämer', 'Kurz', 'Wagner', 'Brandl', 'Seidl', 'Moser', 'Hofmann',
  'Winkler', 'Fuchs', 'Lehner', 'Bauer', 'Riedl', 'Schmid', 'Graf', 'Haas', 'Maier', 'Weber', 'Pichler', 'Stadler', 'Lindner', 'Roth',
  'Zimmermann', 'Hartmann', 'Brunner', 'Eder', 'Gruber', 'Wimmer', 'Aigner', 'Steiner', 'Wolf', 'Schuster', 'Kellner', 'Sommer', 'Winter',
  'Engel', 'Böhm', 'Keller', 'Frank', 'Albrecht', 'Ludwig', 'Hahn', 'Brandt', 'Kuhn', 'Pfeiffer', 'Sauer', 'Arnold', 'Dietrich', 'Ziegler',
  'Haller', 'Baumann', 'Lorenz', 'Kraus', 'Neumann', 'Busch', 'Thaler', 'Reiter', 'Ebner', 'Holzer', 'Danner', 'Rieger', 'Bachmann',
  'Kolb', 'Mayr', 'Forster', 'Unger', 'Sailer', 'Wiesner', 'Hölzl', 'Ostermeier', 'Leitner', 'Kirchner', 'Thurner', 'Strobl', 'Fischer',
  'Lechner', 'Obermaier', 'Huemer', 'Sedlmeier', 'Kronberger', 'Fendt', 'Rauch', 'Grabmeier', 'Ott', 'Kerner', 'Vollmer', 'Schreiner'];
export const PLACES = ['am Markt', 'am Ring', 'Nord', 'Süd', 'am Park', 'am Fluss', 'an der Linde', 'Mitte', 'am Hang', 'Ost', 'West',
  'Sonnenhang', 'Talblick', 'am Mühlbach', 'Lindenhof', 'am Kirchplatz', 'Am Anger', 'Bergblick', 'am Weiher', 'Eichenhain', 'am Bahnhof',
  'Rosengarten', 'Waldrand', 'am Schlossberg', 'Kastanienallee', 'Hochfeld', 'Seeblick', 'am Tor'];
export const FIRST_NAMES = ['Lena', 'Jonas', 'Tim', 'Mara', 'Felix', 'Sophie', 'Paul', 'Hannah', 'Ida', 'Ben', 'Mia', 'Noah', 'Lea', 'Elias',
  'Finn', 'Clara', 'Jakob', 'Emma', 'Anna', 'David', 'Leni', 'Max', 'Johanna', 'Moritz', 'Katharina', 'Florian', 'Sebastian', 'Julia',
  'Stefan', 'Andrea', 'Thomas', 'Sabine', 'Markus', 'Christina', 'Tobias', 'Laura', 'Michael', 'Simone', 'Benedikt', 'Franziska',
  'Matthias', 'Theresa', 'Andreas', 'Martina', 'Daniel', 'Veronika', 'Florian', 'Kerstin', 'Uwe', 'Birgit', 'Jürgen', 'Monika', 'Korbinian', 'Vroni'];

// Verborgene Eigenschaften von Mitarbeitern. Sie zeigen sich erst nach einigen Arbeitsstunden (reveal) oder beim ersten Vorfall.
export const TRAITS = {
  talent: { name: 'Naturtalent', text: 'lernt auffallend schnell', good: true, reveal: 30, chance: 0.10 },
  macher: { name: 'Macher', text: 'arbeitet zügig und zuverlässig', good: true, reveal: 16, chance: 0.09 },
  gemuetlich: { name: 'Gemütlich', text: 'braucht für alles etwas länger', good: false, reveal: 16, chance: 0.12 },
  katastrophe: { name: 'Katastrophe', text: 'richtet bei Kunden Schaden an', good: false, reveal: null, chance: 0.04 },
  mentor: { name: 'Mentor', text: 'bringt den Kollegen im Projekt viel bei', good: true, reveal: 24, chance: 0.04 },
  fluesterer: { name: 'Kundenflüsterer', text: 'kommt bei Kunden besonders gut an', good: true, reveal: 20, chance: 0.04 },
  perfektionist: { name: 'Perfektionist', text: 'arbeitet langsamer, aber Kunden sind begeistert', good: true, reveal: 20, chance: 0.04 },
  nachteule: { name: 'Nachteule', text: 'ist abends und nachts kaum zu bremsen, morgens eher nicht', good: true, reveal: 24, chance: 0.04 },
  plaudertasche: { name: 'Plaudertasche', text: 'erzählt gern von der Arbeit, auch der Konkurrenz', good: false, reveal: 30, chance: 0.04 },
  // Nur bei Entwicklern (roles): wirken auf Tempo und versteckte Fehler in der Software
  frickler: { name: 'Frickler', text: 'programmiert rasend schnell, hinterlässt aber Baustellen im Code', good: false, reveal: 20, chance: 0.1, roles: ['dev'] },
  aufraeumer: { name: 'Aufräumer', text: 'räumt im Code auf, wo er oder sie hinkommt. Etwas langsamer, aber danach läuft es', good: true, reveal: 20, chance: 0.1, roles: ['dev'] },
};
// Sorgfaltstraining für bekannte Katastrophen: höchstens zweimal, danach passiert seltener etwas (Faktor je Anzahl),
// aber nie gar nichts. Kosten und Dauer je Durchgang.
export const CAREFUL = { cost: [1800, 2600], hours: [16, 24], factor: [1, 0.4, 0.15] };
// Code-Review-Training für bekannte Frickler (einmal): danach etwas langsamer, dafür deutlich weniger Fehler.
// pace = Tempo statt 1,3, bugs = Fehlerfaktor statt 1,5, ticket = Zusatzchance auf Fehler-Ticket nach Abgabe statt 0,25
export const REVIEW = { cost: 1500, hours: 16, pace: 1.12, bugs: 1.1, ticket: 0.08 };
// Zeitmanagement-Training für bekannte Gemütliche (einmal): Tempo pace statt 0,7
export const PACE_TRAIN = { cost: 1200, hours: 16, pace: 0.85 };
// Zeitarbeit: Fachkräfte einer Zeitarbeitsfirma für ein paar Spieltage (ab Stufe lvl). Tagessatz = normales Gehalt
// mal markup, dazu einmal fee Tagessätze Vermittlung. Höchstens max(Firmenstufe) gleichzeitig. Leiharbeiter haben eine bekannte
// Stufe (skill), keine Eigenschaft, keine Zertifikate, brauchen keinen Platz im Büro, lassen sich nicht schulen oder
// abwerben und zählen nicht für Mindestanforderungen an das Team. Angebote: offers Stück, neu alle refresh Spielstunden, nur Rollen aus roles,
// dazu immer ein Entwickler, wenn die Firma eine Softwarebude hat.
export const TEMP = { lvl: 15, two: 31, markup: 1.7, fee: 1, days: [1, 5], offers: 3, refresh: 24, skill: [3, 6], mot: 75,
  roles: ['tech', 'admin', 'sec', 'berater', 'desk'], max: (lvl) => (lvl >= 31 ? 2 : 1) };
// Rückkehrer: better = Chance, dass sich eine schlechte Eigenschaft gebessert hat, learn = Chance auf Weiterbildung
// (eine Stufe mehr oder ein neues Zertifikat)
export const BOOMERANG = { better: 0.35, learn: 0.3 };
export const careFactor = (e) => (e?.trait === 'katastrophe' ? CAREFUL.factor[Math.min(e.care || 0, CAREFUL.factor.length - 1)] : 1);
// Nachteule: Tempo je Uhrzeit (Spielstunde 0 bis 23)
export const owlPace = (hour) => (hour >= 20 || hour < 4 ? 1.3 : hour >= 6 && hour < 11 ? 0.8 : 1);
// Plaudertasche: gilt schon früher als wechselwillig
export const POACH_MOT = 45, CHATTY_MOT = 60;
// Plaudertasche: Bindungsvereinbarung kostet days Tagesgehälter (einmal) und macht sie so schwer abwerbbar wie alle anderen.
// Als Vertriebler ist sie dafür gut vernetzt: kürzere Pause zwischen zwei Kundenbesuchen (salesPause).
export const CHATTY = { days: 10, poach: 0.15, salesPause: 0.65 };
export const bondCost = (e) => Math.round((e.sal * CHATTY.days) / 10) * 10;
// Wirkt die Plaudertasche noch (ohne Bindungsvereinbarung)?
export const chatty = (e) => e?.trait === 'plaudertasche' && !e.bond && !e.calm; // calm: als Rückkehrer ruhiger geworden

// Räume im Firmengebäude: einmal kaufen, wirken dauerhaft
export const ROOMS = {
  kueche: { name: 'Kaffeeküche', price: 3000, lvl: 2, text: 'Motivation erholt sich doppelt so schnell.' },
  schulung: { name: 'Schulungsraum', price: 6000, lvl: 14, text: 'Mitarbeiter sammeln 50 % mehr Erfahrung, Schulungen sind günstiger. Kunden können hier Kurse für ihre Leute buchen.' },
  serverraum: { name: 'Serverraum', price: 12000, lvl: 27, text: 'Voraussetzung für Cloud-Server, Security-Monitoring und Rechenzentrum. Macht das Hosting eines eigenen Software-Produkts günstiger und hält Saisonspitzen aus.' },
  lounge: { name: 'Lounge', price: 15000, lvl: 25, text: 'Mitarbeiter verlieren bei Projekten weniger Motivation.' },
};

// Vertriebsbüro: eigene Arbeitsplätze nur für den Vertrieb, in Stufen ausbaubar. Ab Stufe 1 bessere Chancen bei Anfragen.
// seats = Plätze für den Vertrieb insgesamt, rent = laufende Kosten pro Tag, price = Kosten für diese Stufe
export const SALES_OFFICE = [
  null,
  { name: 'Vertriebsbüro', lvl: 13, price: 8000, seats: 1, rent: 40, text: 'Ein Schreibtisch mit Telefon und Kundenkartei, nur für den Vertrieb. Deine Angebote kommen bei Anfragen besser an.' },
  { name: 'Vertriebsbüro für zwei', lvl: 22, price: 15000, seats: 2, rent: 90, text: 'Ein zweiter Platz und ein kleiner Besprechungstisch für Kundentermine.' },
  { name: 'Vertriebsabteilung', lvl: 35, price: 30000, seats: 4, rent: 180, text: 'Eine eigene Etage mit vier Plätzen für ein Vertriebsteam.' },
  { name: 'Vertriebszentrale', lvl: 45, price: 60000, seats: 6, rent: 300, text: 'Sechs Plätze, ein Showroom und ein eigener Fuhrpark für die Kundenbesuche.' },
];

// ---------- Softwaresparte ----------
// Stufe 1: Softwarebude (Bauwagen am Firmensitz), nur Auftragsentwicklung. Stufe 2: Entwicklerhaus im Technologiepark, eigenes Produkt.
// max = zusätzliche Arbeitsplätze, rent = laufende Kosten pro Tag, hours = Bauzeit in Spielstunden
export const SOFT = [
  null,
  { name: 'Softwarebude', lvl: 7, price: 5000, hours: 4, rent: 100, max: 2, text: 'Ein Bauwagen auf dem Firmengelände: zwei Schreibtische, viel Kabel und eine Kaffeemaschine. Hier entstehen Webseiten, Shops und Apps für Kunden.' },
  { name: 'Entwicklerhaus', lvl: 25, price: 20000, hours: 12, rent: 300, max: 4, text: 'Ein eigenes Gebäude im Technologiepark für ein ganzes Entwicklerteam. Hier baust du ein eigenes Software-Produkt, das Kunden im Abo nutzen.' },
  { name: 'Software-Zentrale', lvl: 60, price: 250000, hours: 48, rent: 1200, max: 8, text: 'Das Entwicklerhaus bekommt einen zweiten Flügel mit Platz für ein großes Team. Damit kannst du zwei eigene Produkte gleichzeitig entwickeln und anbieten.' },
];
export const SOFT_DISTRICT = 'technologiepark';
export const SOFT_SHARE = 0.18; // Anteil der Anfragen, die Software betreffen, sobald es in der Stadt eine Softwarebude gibt
// Eigene Produkte: who = Zielgruppe (passt eins davon: svc = hat diese Leistung im Bedarf, kind = Gebäudearten, name = Teil des Namens), fee = Marktpreis pro Spieltag
// für einen kleinen Kunden (wächst mit der Größe), months = Monate mit mehr Interesse, busy = Saisonzeit mit doppelt so vielen Fehlermeldungen
export const PRODUCTS = {
  kanzlei: { name: 'Kanzlei- und Büro-Portal', icon: '🧾', who: { svc: 'datev', kind: ['townhouse'], name: ['kanzlei', 'notariat', 'versicherung', 'verwaltung', 'agentur', 'verlag', 'ingenieur', 'immobilien', 'bankhaus', 'sparkasse', 'prüfer'] }, fee: 120, busy: 'abschluss',
    text: 'Mandanten und Kunden laden Unterlagen hoch, das Büro hat alles an einem Ort. Zahlt gut, ist aber empfindlich, vor allem im Jahresabschluss.' },
  termin: { name: 'Online-Terminbuchung', icon: '📅', who: { kind: ['house'], name: ['praxis', 'zahnarzt', 'tierarzt', 'physio', 'arzt', 'optiker', 'hörakustik', 'kosmetik', 'friseur', 'augenzentrum', 'klinik', 'yoga', 'fitness', 'pflegedienst'] }, fee: 80,
    text: 'Patienten und Kunden buchen selbst, das Telefon klingelt weniger. Viele Kunden zu einem mittleren Preis.' },
  schule: { name: 'Lernplattform', icon: '🎒', who: { kind: ['school'], name: ['schule', 'bücherei', 'hochschul', 'institut'] }, fee: 100, months: [8, 9],
    text: 'Aufgaben, Noten und Elternbriefe an einem Ort, für Schulen und alles, wo gelernt wird. Nach den Sommerferien ist der Andrang groß.' },
  handwerk: { name: 'Handwerker-App', icon: '🔨', who: { kind: ['workshop', 'farm'] }, fee: 50,
    text: 'Aufträge, Arbeitszeiten und Fotos von der Baustelle aufs Handy, für Werkstätten und Höfe. Viele kleine Kunden, die genau auf den Preis schauen.' },
  gastro: { name: 'Kasse und Reservierung', icon: '🍽️', who: { kind: ['shop'], name: ['gasthof', 'hotel', 'seeterrassen', 'brauerei', 'kurhaus', 'camping'] }, fee: 65, months: [4, 5, 6, 7, 8],
    text: 'Kasse, Reservierung und Lager in einem, für Läden, Cafés und Gastronomie. Im Sommer brummt es, im Winter ist es ruhiger.' },
  produktion: { name: 'Lager und Produktion', icon: '🏭', who: { kind: ['factory'], name: ['logistik', 'spedition', 'großhandel', 'kühlhaus', 'baustoffe', 'getränke', 'sensorik', 'drohnenwerk', 'batteriewerk', 'stadtwerke', 'gewerbehof'] }, fee: 95,
    text: 'Aufträge, Maschinen und Lagerplätze im Blick, für Fabriken und Logistik. Wenige, aber große Kunden, die viel zahlen und viel erwarten.' },
  kurse: { name: 'Kurs- und Ticketbuchung', icon: '🎟️', who: { name: ['fahrschule', 'musikschule', 'tanzschule', 'segelschule', 'museum', 'kino', 'konzerthaus', 'theater', 'galerie', 'yoga', 'fitness', 'strandbad', 'bootsverleih', 'reiterhof', 'coworking', 'bücherei', 'reisebüro', 'ferienhof', 'weingut', 'brauerei', 'pferdepension', 'kurhaus', 'hotel'] }, fee: 80, months: [0, 8, 9],
    text: 'Plätze, Kurse und Eintrittskarten online verkaufen, für Fahrschulen, Museen, Weinproben und alles, wo man sich anmeldet. Im Januar und nach dem Sommer melden sich die meisten an.' },
};
// Preispakete: from = ab dieser Größe nimmt ein Kunde das Profi-Paket, price = Faktor auf den Abo-Preis, feel = wie teuer es sich anfühlt.
// Profi fühlt sich mit jeder eingebauten Funktion günstiger an (per), min = so viele Funktionen braucht es, bevor zwei Pakete Sinn ergeben.
export const PLANS = { min: 2, from: 2, basis: { name: 'Basis', price: 0.8, feel: 0.85 }, pro: { name: 'Profi', price: 1.3, feel: 1.2, per: 0.04 } };
// Werbung für ein eigenes Produkt: boost = mehr Interesse, small / big = zusätzlich bei kleinen bzw. großen Kunden. Danach cool Spielstunden Pause.
export const CAMPAIGNS = {
  netz: { name: 'Anzeigen im Netz', icon: '🌐', price: 1500, hours: 48, boost: 1.5, text: 'Günstig und schnell geschaltet. Erreicht alle ein bisschen.' },
  bote: { name: 'Seite im Funkelfurter Boten', icon: '📰', price: 3500, hours: 72, boost: 1.6, small: 1.4, text: 'Liest jeder beim Frühstück. Wirkt besonders bei kleinen Betrieben.' },
  messe: { name: 'Stand auf der Messe', icon: '📣', price: 9000, hours: 72, boost: 1.5, big: 2, text: 'Teuer, aber hier schauen die großen Firmen vorbei.' },
};
export const CAMPAIGN_COOL = 168;
// Zwei eigene Produkte verknüpfen: need = Funktion, die beide brauchen, work = Arbeitsstunden, bugs = neue versteckte Fehler je Produkt.
// Danach nehmen zufriedene Nutzer (ab sat) das andere Produkt als Zusatzmodul dazu, mit der Chance rate pro Spielstunde. Preis: fit × Abo-Preis,
// wenn es zur Branche passt, sonst part × Abo-Preis (sie nutzen nur Teile davon). loyal = Faktor auf Kündigen und Wechseln.
export const LINK = { need: 'api', work: 120, bugs: 8, sat: 60, rate: 0.004, fit: 0.8, part: 0.4, loyal: 0.5 };
// Arbeit in Stunden (eine Person Stufe 3 schafft rund 1 Stunde pro Spielstunde), host = Hosting als Anteil vom Abopreis (mit Serverraum günstiger),
// age = neue verdeckte Fehler pro Spielstunde (Software altert), repsSat = Zufriedenheit weniger je offener Fehlermeldung (höchstens repsMax),
// exitDays = Kaufpreis in Tagen Gewinn, exitYoung = Faktor direkt nach 1.0 (steigt bis exitMature Spielstunden auf 1),
// exitRepeat = Faktor je Verkauf in den letzten exitMemory Spielstunden
export const PROD = { v1: 150, minor: 40, major: 120, host: 0.12, hostRoom: 0.07, age: 0.025, repsSat: 1, repsMax: 20,
  exitDays: 40, exitYoung: 0.35, exitMature: 336, exitRepeat: 0.6, exitMemory: 1344, maxShare: 0.5, protect: 48, patience: 30, launchHype: 72, hypeF: 1.5 };
export const TEMPO = {
  fast: { name: 'Schnell raus', pace: 1.35, bugs: 1.6, text: 'Geht schneller, aber es bleiben mehr Fehler drin.' },
  normal: { name: 'Normal', pace: 1, bugs: 1, text: 'Ein guter Mittelweg.' },
  careful: { name: 'Gründlich', pace: 0.75, bugs: 0.55, text: 'Dauert länger, dafür läuft es danach ruhiger.' },
};
// Funktionen für das eigene Produkt. Jedes große Update baut genau eine davon ein.
// work = Arbeitsstunden, need = setzt diese Funktion voraus, eff = verdeckte Wirkung:
//   app = mehr Interesse bei allen, big / small = bei großen bzw. kleinen Kunden, sat = Zufriedenheit, fee = höherer Preis wird akzeptiert,
//   reps = Faktor auf Fehlermeldungen, host = Faktor auf Hosting, viral = Faktor auf Stadtgespräch, loyal = Faktor auf Kündigen und Wechseln,
//   sec = Faktor auf Sicherheitslücken, bugs = zusätzliche versteckte Fehler beim Erscheinen,
//   pull = unzufriedene Nutzer der Konkurrenz wechseln leichter hierher, port = mehr Interesse in Salzhafen, slow = Faktor auf das Bautempo aller weiteren Versionen
// FEAT_FULL: bis zu so vielen Funktionen zählt jede voll für Bekanntheit und Verkaufspreis, danach nur noch wenig
export const FEAT_FULL = 16;
export const FEAT_REST = 0.25;
export const FEATURES = {
  common: {
    mobil: { name: 'Handy-App', icon: '📲', work: 90, text: 'Gibt es jetzt auch fürs Handy, nicht nur am Schreibtisch.', eff: { app: 0.25, small: 0.1 } },
    dunkel: { name: 'Dunkelmodus', icon: '🌙', work: 25, text: 'Wird lauter gefeiert als jede echte Funktion.', eff: { sat: 3, viral: 1.3 } },
    sso: { name: 'Anmeldung mit dem Firmenkonto', icon: '🔑', work: 50, text: 'Ein Passwort weniger. Große Kunden lieben das.', eff: { big: 0.3, sec: 0.8 } },
    excel: { name: 'Export nach Excel', icon: '📊', work: 30, text: 'Weil am Ende doch alles in Excel landet.', eff: { sat: 4 } },
    api: { name: 'Schnittstelle für andere Programme', icon: '🔌', work: 80, text: 'Andere Programme können Daten abholen und liefern. Grundlage für viele Anbindungen.', eff: { big: 0.35, fee: 0.05 } },
    ki: { name: 'KI-Assistent', icon: '🤖', work: 120, text: 'Klingt modern und verkauft sich gut. Sagt manchmal Unsinn.', eff: { app: 0.4, fee: 0.1, bugs: 12 } },
    papierkorb: { name: 'Papierkorb und Wiederherstellen', icon: '🗑️', work: 40, text: 'Aus Versehen gelöscht? Kein Anruf mehr beim Support.', eff: { reps: 0.85, sat: 3 } },
    barriere: { name: 'Barrierefreiheit', icon: '♿', work: 60, text: 'Für alle gut bedienbar. Bei öffentlichen Einrichtungen oft Pflicht.', eff: { app: 0.1, big: 0.1, sat: 3 } },
    zweifaktor: { name: 'Zwei-Faktor-Anmeldung', icon: '🔐', work: 45, text: 'Passwort plus Code vom Handy. Große Kunden bestehen darauf, kleine suchen das Handy.', eff: { sec: 0.65, big: 0.2, small: -0.08 } },
    rollen: { name: 'Rollen und Rechte', icon: '🧑‍💼', work: 110, text: 'Der Praktikant kann jetzt nicht mehr alles löschen.', eff: { big: 0.4 } },
    hilfe: { name: 'Hilfe direkt im Programm', icon: '💡', work: 35, text: 'Erklärt sich selbst, wo man gerade klickt. Das Handbuch hat sowieso niemand gelesen.', eff: { reps: 0.8 } },
    umzug: { name: 'Datenübernahme vom alten Anbieter', icon: '📥', work: 70, need: 'api', text: 'Wer woanders unzufrieden ist, nimmt seine Daten einfach mit zu dir.', eff: { pull: 1.5 } },
    auswertung: { name: 'Auswertungen auf einen Blick', icon: '📈', work: 65, text: 'Bunte Kurven für die Chefetage. Das Ausrechnen kostet Leistung auf den Servern.', eff: { fee: 0.1, sat: 2, host: 1.15 } },
    sprachen: { name: 'Mehrere Sprachen', icon: '🌍', work: 75, text: 'Kommt in Salzhafen besonders gut an. Jeder neue Text muss ab jetzt übersetzt werden.', eff: { app: 0.1, port: 0.35, slow: 0.94 } },
  },
  kanzlei: {
    beleg: { name: 'Belegfoto-Upload', icon: '📸', work: 40, text: 'Quittung fotografieren, fertig. Kein Schuhkarton mehr.', eff: { small: 0.2, sat: 4 } },
    fristen: { name: 'Fristenkalender', icon: '⏰', work: 50, text: 'Erinnert rechtzeitig an jede Frist. Wer einmal eine verpasst hat, will nie wieder ohne.', eff: { sat: 6, loyal: 0.8 } },
    buchhaltung: { name: 'Anbindung an die Buchhaltung', icon: '🔁', work: 90, need: 'api', text: 'Daten fließen direkt in die Buchhaltungssoftware.', eff: { big: 0.4, fee: 0.1 } },
    signatur: { name: 'Digitale Unterschrift', icon: '✍️', work: 70, text: 'Unterschreiben ohne Drucker und Scanner.', eff: { app: 0.2, fee: 0.05 } },
    mandantenapp: { name: 'Mandanten-App', icon: '📱', work: 60, need: 'mobil', text: 'Die Mandanten haben ihre Unterlagen immer dabei.', eff: { app: 0.25 } },
    archiv: { name: 'Revisionssicheres Archiv', icon: '🗄️', work: 80, text: 'Zehn Jahre aufbewahren, ohne Keller voller Ordner. Braucht aber Speicher.', eff: { big: 0.3, sec: 0.8, host: 1.2 } },
    chat: { name: 'Sicherer Mandanten-Chat', icon: '💬', work: 50, text: 'Schluss mit Steuerunterlagen per E-Mail. Ein Chat mehr, den man absichern muss.', eff: { sat: 4, sec: 1.15 } },
    ocr: { name: 'Belege automatisch auslesen', icon: '🔍', work: 100, need: 'beleg', text: 'Betrag, Datum und Händler werden selbst erkannt. Meistens.', eff: { app: 0.3, fee: 0.1, bugs: 6 } },
    erechnung: { name: 'E-Rechnung', icon: '📑', work: 55, text: 'Rechnungen kommen als Datei statt als Bild von einem Ausdruck eines Scans.', eff: { app: 0.2, loyal: 0.9 } },
    aktensuche: { name: 'Aktensuche mit KI', icon: '📚', work: 100, need: 'archiv', text: 'Findet auch, was falsch abgelegt wurde. Also fast alles.', eff: { sat: 5, fee: 0.05, bugs: 6 } },
  },
  termin: {
    sms: { name: 'Erinnerung per SMS', icon: '💬', work: 30, text: 'Weniger vergessene Termine, weniger Ärger am Empfang.', eff: { sat: 5, small: 0.1 } },
    zahlung: { name: 'Online-Bezahlung', icon: '💳', work: 60, text: 'Gleich bei der Buchung bezahlen. Zahlungsdaten wollen gut geschützt sein.', eff: { fee: 0.1, sec: 1.15 } },
    video: { name: 'Videosprechstunde', icon: '🎥', work: 110, text: 'Beratung vom Sofa aus. Frisst Bandbreite und hat ihre Tücken.', eff: { app: 0.35, host: 1.3, bugs: 8 } },
    warteliste: { name: 'Warteliste mit Nachrücken', icon: '⏳', work: 50, text: 'Sagt jemand ab, rückt der Nächste automatisch nach.', eff: { sat: 4, loyal: 0.85 } },
    team: { name: 'Mehrere Behandler und Räume', icon: '👥', work: 70, text: 'Für Praxen mit vielen Leuten und vielen Zimmern.', eff: { big: 0.4 } },
    bewertung: { name: 'Bewertungen sammeln', icon: '⭐', work: 35, text: 'Nach dem Termin um eine Bewertung bitten. Gute Praxen sprechen sich herum.', eff: { viral: 1.6 } },
    suche: { name: 'Buchen direkt aus der Suchmaschine', icon: '🔎', work: 60, text: 'Termin buchen, ohne die Webseite zu öffnen.', eff: { app: 0.25 } },
    fragebogen: { name: 'Fragebogen vorab', icon: '📋', work: 40, text: 'Die Formulare sind schon ausgefüllt, bevor jemand im Wartezimmer sitzt.', eff: { sat: 3, small: 0.1 } },
    rezept: { name: 'Rezept nachbestellen', icon: '💊', work: 50, text: 'Das Dauerrezept mit einem Klick, ohne Warteschleife. Gesundheitsdaten muss man gut schützen.', eff: { sat: 5, sec: 1.1 } },
    telefon: { name: 'Anrufbeantworter, der Termine vergibt', icon: '☎️', work: 100, need: 'ki', text: 'Geht immer ran und ist immer freundlich. Versteht nur nicht jeden Dialekt.', eff: { app: 0.3, fee: 0.08, bugs: 7 } },
  },
  schule: {
    hausaufgaben: { name: 'Hausaufgaben abgeben', icon: '📤', work: 40, text: 'Der Hund kann sie jetzt nicht mehr fressen.', eff: { sat: 4 } },
    noten: { name: 'Notenbuch', icon: '📒', work: 50, text: 'Alle Noten an einem Ort, für Lehrer, Schüler und Eltern.', eff: { big: 0.2, sat: 3 } },
    elternbriefe: { name: 'Elternbriefe mit Lesebestätigung', icon: '✉️', work: 40, text: 'Kein zerknüllter Zettel mehr ganz unten im Ranzen.', eff: { sat: 5 } },
    vertretung: { name: 'Vertretungsplan', icon: '🔄', work: 60, text: 'Morgens auf dem Handy sehen, ob die erste Stunde ausfällt.', eff: { app: 0.25, sat: 3 } },
    videounterricht: { name: 'Videounterricht', icon: '🎥', work: 110, text: 'Unterricht auch von zu Hause. Braucht viel Leistung auf den Servern.', eff: { app: 0.35, host: 1.3, bugs: 8 } },
    quiz: { name: 'Lernspiele und Quiz', icon: '🎲', work: 70, text: 'Lernen, das sich wie Spielen anfühlt. Die Kinder erzählen es weiter.', eff: { viral: 1.5, app: 0.15 } },
    mensa: { name: 'Mensa-Bestellung', icon: '🍝', work: 35, text: 'Essen vorbestellen, nie wieder nur noch Gemüsesuppe übrig.', eff: { sat: 3, fee: 0.05 } },
    datenschutz: { name: 'Datenschutz-Paket', icon: '🛡️', work: 60, text: 'Daten von Kindern brauchen besonderen Schutz. Schulleitungen fragen gezielt danach.', eff: { sec: 0.7, big: 0.2 } },
    krank: { name: 'Krankmeldung durch die Eltern', icon: '🤒', work: 30, text: 'Kein besetztes Telefon mehr um halb acht.', eff: { sat: 4, small: 0.1 } },
    klassenbuch: { name: 'Digitales Klassenbuch', icon: '📖', work: 70, text: 'Es kann nicht mehr verschwinden. Sehr zum Leidwesen der letzten Reihe.', eff: { big: 0.3, loyal: 0.85 } },
  },
  handwerk: {
    stempeluhr: { name: 'Zeiterfassung per Knopfdruck', icon: '⏱️', work: 30, text: 'Ein Tipp beim Kommen, einer beim Gehen.', eff: { small: 0.2 } },
    fotos: { name: 'Baustellenfotos mit Notiz', icon: '📸', work: 30, text: 'Vorher, nachher und das Rohr, das niemand gefunden hat.', eff: { sat: 4 } },
    angebot: { name: 'Angebote vom Handy', icon: '📝', work: 60, text: 'Das Angebot ist fertig, bevor der Kaffee beim Kunden kalt ist.', eff: { fee: 0.05, app: 0.15 } },
    material: { name: 'Materialbestellung beim Großhandel', icon: '📦', work: 80, need: 'api', text: 'Was fehlt, wird direkt bestellt.', eff: { big: 0.3, fee: 0.1 } },
    touren: { name: 'Tourenplanung', icon: '🗺️', work: 70, text: 'Weniger Kilometer, mehr Baustellen am Tag.', eff: { big: 0.3, sat: 3 } },
    offline: { name: 'Funktioniert auch im Funkloch', icon: '📶', work: 90, text: 'Im Keller gibt es kein Netz. Jetzt ist das egal. Dafür ist die Technik dahinter knifflig.', eff: { sat: 6, reps: 0.85, bugs: 6 } },
    rechnung: { name: 'Rechnung direkt beim Kunden', icon: '🧾', work: 50, text: 'Arbeit fertig, Rechnung gleich mit dabei.', eff: { fee: 0.05, small: 0.15 } },
    wetter: { name: 'Wetterwarnung für Außeneinsätze', icon: '🌦️', work: 20, text: 'Klein, aber alle reden darüber.', eff: { viral: 1.3, sat: 2 } },
    aufmass: { name: 'Aufmaß mit der Kamera', icon: '📐', work: 90, need: 'mobil', text: 'Raum filmen, Maße haben. Den Zollstock trägt man trotzdem noch, aus Gewohnheit.', eff: { app: 0.3, fee: 0.08, bugs: 6 } },
    werkzeug: { name: 'Werkzeug wiederfinden', icon: '🧰', work: 45, text: 'Zeigt, auf welcher Baustelle die gute Bohrmaschine liegt.', eff: { sat: 4, small: 0.15 } },
  },
  gastro: {
    tischplan: { name: 'Tischplan zum Verschieben', icon: '🪑', work: 40, text: 'Den Saal am Bildschirm umbauen statt mit Möbelrücken.', eff: { sat: 3 } },
    qr: { name: 'Bestellen per QR-Code', icon: '📱', work: 70, text: 'Gäste bestellen am Tisch selbst. Wenn es klemmt, merkt es der ganze Laden.', eff: { app: 0.3, bugs: 5 } },
    kueche: { name: 'Küchenmonitor', icon: '🍳', work: 60, text: 'Keine Bons mehr, die vom Spieß fallen.', eff: { big: 0.25, sat: 3 } },
    lager: { name: 'Lager mit Nachbestellung', icon: '📦', work: 70, text: 'Bevor das Bier ausgeht, ist schon nachbestellt.', eff: { fee: 0.08, big: 0.2 } },
    trinkgeld: { name: 'Trinkgeld digital', icon: '💶', work: 30, text: 'Das Personal freut sich und erzählt es weiter.', eff: { small: 0.15, viral: 1.2 } },
    tse: { name: 'Kassen-Sicherheitsmodul', icon: '🔒', work: 50, text: 'Vom Finanzamt verlangt. Ohne geht nicht, mit ist es wenigstens langweilig.', eff: { loyal: 0.8, sec: 0.85 } },
    lieferdienst: { name: 'Anbindung an Lieferdienste', icon: '🛵', work: 80, need: 'api', text: 'Bestellungen der Lieferdienste landen direkt in der Kasse.', eff: { app: 0.3, fee: 0.05 } },
    happyhour: { name: 'Happy-Hour-Automatik', icon: '🍹', work: 25, text: 'Preise ändern sich um fünf von selbst. Prost.', eff: { viral: 1.4 } },
    allergene: { name: 'Allergene auf der Karte', icon: '🥜', work: 35, text: 'Die Frage nach den Nüssen beantwortet jetzt die Karte.', eff: { sat: 3, loyal: 0.9 } },
    dienstplan: { name: 'Dienstplan fürs Personal', icon: '🗓️', work: 55, text: 'Wer am Samstag arbeitet, steht jetzt fest. Diskutiert wird trotzdem.', eff: { big: 0.2, sat: 3 } },
  },
  produktion: {
    lagerplatz: { name: 'Lagerplätze finden', icon: '📦', work: 40, text: 'Nie wieder „das lag doch gestern noch hier“.', eff: { sat: 5 } },
    etiketten: { name: 'Etiketten und Scanner', icon: '🏷️', work: 50, text: 'Einmal scannen, alles gebucht. Kleben muss man noch selbst.', eff: { app: 0.2, sat: 2 } },
    maschinen: { name: 'Maschinen live im Blick', icon: '⚙️', work: 100, need: 'api', text: 'Zeigt, welche Maschine läuft und welche nur so tut.', eff: { big: 0.4, fee: 0.1, bugs: 6 } },
    schichtplan: { name: 'Schichtplan', icon: '🔄', work: 60, text: 'Wer wann arbeitet, ohne Zettel an der Pausentür.', eff: { sat: 4, big: 0.15 } },
    qualitaet: { name: 'Prüfprotokolle', icon: '✅', work: 60, text: 'Jede Prüfung ist nachweisbar. Das wollen auch die Kunden der Kunden sehen.', eff: { big: 0.25, loyal: 0.85 } },
    nachschub: { name: 'Nachschub automatisch bestellen', icon: '🔁', work: 80, need: 'api', text: 'Das Lager meldet selbst, was fehlt.', eff: { fee: 0.1, app: 0.2 } },
    wartung: { name: 'Wartung rechtzeitig planen', icon: '🔧', work: 70, text: 'Die Maschine meldet sich, bevor sie stehen bleibt.', eff: { app: 0.25, sat: 3 } },
    lkw: { name: 'Zeitfenster an der Rampe', icon: '🚚', work: 50, text: 'Schluss mit zehn Lastwagen um sieben Uhr früh.', eff: { sat: 4, small: 0.1 } },
    stapler: { name: 'Navi für Gabelstapler', icon: '🧭', work: 75, need: 'lagerplatz', text: 'Der kürzeste Weg zu Regal 47. Bitte wenden.', eff: { big: 0.25, sat: 3 } },
    strom: { name: 'Stromverbrauch je Maschine', icon: '⚡', work: 60, need: 'maschinen', text: 'Findet die Maschine, die auch nachts Strom frisst.', eff: { big: 0.2, fee: 0.05 } },
  },
  kurse: {
    warteliste: { name: 'Warteliste mit Nachrücken', icon: '⏳', work: 40, text: 'Wird ein Platz frei, rückt der Nächste nach.', eff: { sat: 4, loyal: 0.85 } },
    gutschein: { name: 'Gutscheine verschenken', icon: '🎁', work: 35, text: 'Rettet Geburtstage in letzter Minute.', eff: { app: 0.15, viral: 1.3 } },
    qrticket: { name: 'Eintritt per QR-Code', icon: '📱', work: 50, text: 'Handy hinhalten, reingehen. Wenn der Akku noch reicht.', eff: { app: 0.25, bugs: 4 } },
    dauerkarte: { name: 'Dauerkarten und Zehnerkarten', icon: '💳', work: 50, text: 'Wer eine Karte hat, kommt auch wieder.', eff: { fee: 0.08, loyal: 0.85 } },
    saalplan: { name: 'Plätze im Saalplan wählen', icon: '🪑', work: 80, text: 'Reihe sieben, Mitte, ohne Säule davor.', eff: { big: 0.4 } },
    trainer: { name: 'Kursleiter und Räume planen', icon: '👥', work: 60, text: 'Zwei Kurse im selben Raum passieren jetzt nur noch absichtlich.', eff: { sat: 4, big: 0.15 } },
    erinnerung: { name: 'Erinnerung vor dem Termin', icon: '💬', work: 30, text: 'Weniger leere Plätze, weniger Ausreden.', eff: { sat: 3, small: 0.15 } },
    bewertung: { name: 'Bewertungen sammeln', icon: '⭐', work: 35, text: 'Wer Spaß hatte, erzählt es weiter.', eff: { viral: 1.6 } },
    abo: { name: 'Abo mit automatischer Verlängerung', icon: '🔂', work: 45, text: 'Läuft einfach weiter, auch wenn der gute Vorsatz längst vorbei ist.', eff: { fee: 0.08, sat: -1, loyal: 0.85 } },
    videokurs: { name: 'Kurse als Video', icon: '🎬', work: 90, text: 'Mitmachen vom Sofa aus. Oder zuschauen, vom Sofa aus.', eff: { app: 0.3, host: 1.25 } },
  },
};
// Saisonspitzen (Monate 0 = Januar): dann ist auf den Servern viel los, ohne Serverraum drohen Ausfälle
export const PROD_PEAK = { kanzlei: [0, 1, 2], termin: [0, 1, 10, 11], schule: [8], handwerk: [3, 4], gastro: [5, 6, 7], produktion: [10, 11], kurse: [0, 8] };
export const PROD_NAMES = ['Klickwerk', 'Wolkenkuckuck', 'FixFertig', 'Taktgeber', 'Blitzblank', 'Einfach.App', 'Zackzack', 'Kompass'];

// Teamevents: einmal pro Spielwoche, Kosten pro Person, Motivation für alle
export const TEAM_EVENTS = {
  grill: { name: 'Grillfest', icon: '🍖', perHead: 40, mot: 12, text: 'Würstchen, Salat und ein Grill, der mehr qualmt als nötig.' },
  bowling: { name: 'Bowlingabend', icon: '🎳', perHead: 70, mot: 18, text: 'Auf der Bahn zeigt sich, wer wirklich Teamgeist hat.' },
  escape: { name: 'Escape Room', icon: '🔐', perHead: 110, mot: 25, text: 'Eine Stunde eingesperrt, gemeinsam Rätsel lösen. Wie im Serverraum, nur mit Ausgang.' },
};
export const TEAM_EVENT_COOL = 168;

export const FIRM_COLORS = ['#ff7a1a', '#3d7bff', '#a04ddb', '#e8384f', '#14a38b', '#e0a400', '#d6336c', '#5c7cfa', '#2f9e44',
  '#f76707', '#7048e8', '#0c8599', '#c2255c', '#66a80f', '#1971c2', '#ae3ec9'];

export const BOTS = [
  { name: "Max' ByteWerk", color: '#3d7bff' },
  { name: 'Sara Systems', color: '#a04ddb' },
  { name: 'Nordlicht IT', color: '#e8384f' },
];

// Weltereignisse: gelten für alle Firmen gleichzeitig, meist 2 Spieltage (hours).
// Wirkung nur auf passende Leistungen (services) und/oder Stadtteile (district), ohne beides für die ganze Stadt.
// budget = Budget-Faktor, rate = mehr/weniger Anfragen, work = Arbeitsaufwand, mat = Hardware-/Lizenzkosten,
// sat = Zufriedenheit der Wartungskunden pro Stunde, mot = Motivation pro Stunde, sick = Krankheits-Faktor,
// apps = Bewerber ('stop' = keine neuen, Zahl = so viele zusätzlich), appSal = Gehaltsforderungen neuer Bewerber
export const WORLD_EVENTS = [
  { id: 'ransomware', name: 'Ransomware-Welle', good: true, text: 'Backup- und Security-Aufträge haben 50 % mehr Budget und kommen häufiger.', services: ['backup', 'security', 'soc'], budget: 1.5, rate: 1.6 },
  { id: 'chipkrise', name: 'Lieferengpass bei Notebooks', good: false, text: 'Arbeitsplatz-Projekte dauern 30 % länger, Hardware ist 30 % teurer, dafür gibt es etwas mehr Budget.', services: ['arbeitsplatz', 'workplace'], work: 1.3, mat: 1.3, budget: 1.15 },
  { id: 'foerderung', name: 'Förderprogramm Digitale Schule', good: true, text: 'Schulaufträge haben 50 % mehr Budget und kommen häufiger.', services: ['tafeln', 'schulnetz'], budget: 1.5, rate: 2 },
  { id: 'cloud', name: 'Cloud-Boom', good: true, text: 'Microsoft-365-, Cloud-Server- und Telefonie-Aufträge kommen häufiger und bringen 30 % mehr.', services: ['m365', 'iaas', 'telefon'], budget: 1.3, rate: 1.6 },
  { id: 'stromausfall', name: 'Stromausfall im Gewerbegebiet', good: false, text: 'Viele Störungen im Gewerbegebiet. Wartungskunden dort werden ungeduldig, Störungsaufträge bringen mehr.', district: 'gewerbe', services: ['stoerung', 'netz'], budget: 1.4, rate: 2.5, sat: -0.5, hours: 24 },
  { id: 'hitze', name: 'Hitzewelle', good: false, text: 'Serverräume überhitzen, das Team schwitzt: mehr Störungen, Motivation sinkt, öfter krank.', services: ['stoerung'], rate: 2, mot: -0.3, sick: 2 },
  { id: 'mspreis', name: 'Microsoft erhöht die Lizenzpreise', good: false, text: 'Lizenzen für Microsoft 365 und Modern Workplace kosten 25 % mehr.', services: ['m365', 'workplace'], mat: 1.25, budget: 1.1, hours: 72 },
  { id: 'messe', name: 'IT-Messe in der Stadt', good: true, text: 'Viele Kunden informieren sich: mehr Anfragen überall und zusätzliche Bewerber auf dem Arbeitsmarkt.', rate: 1.3, apps: 3, hours: 24 },
  { id: 'fachkraefte', name: 'Fachkräftemangel', good: false, text: 'Kaum neue Bewerber, und wer kommt, will 20 % mehr Gehalt.', apps: 'stop', appSal: 1.2, hours: 72 },
  { id: 'zeroday', name: 'Zero-Day-Lücke in Firewalls', good: true, text: 'Firewall- und Security-Aufträge bringen 60 % mehr. Wartungskunden sind nervös.', services: ['netz', 'security', 'soc'], budget: 1.6, rate: 2, sat: -0.15 },
  { id: 'jahresende', name: 'Jahresend-Budget', good: true, text: 'Kunden müssen ihr Budget noch ausgeben: Alle Aufträge bringen 25 % mehr und kommen häufiger.', budget: 1.25, rate: 1.4 },
  { id: 'datenschutz', name: 'Datenschutz-Prüfungen in der Kleinstadt', good: true, text: 'Kanzleien und Praxen rüsten nach: Security, Backup und DATEV bringen 40 % mehr.', district: 'stadt', services: ['security', 'backup', 'datev'], budget: 1.4, rate: 1.8 },
  { id: 'ernte', name: 'Erntezeit im Dorf', good: false, text: 'Die Betriebe im Dorf haben keine Zeit für IT: deutlich weniger Anfragen dort.', district: 'dorf', rate: 0.4 },
  { id: 'glasfaser', name: 'Glasfaserausbau im Dorf', good: true, text: 'Endlich schnelles Internet: Telefonie, Microsoft 365 und Backup im Dorf sind gefragt.', district: 'dorf', services: ['telefon', 'm365', 'backup'], budget: 1.3, rate: 1.8 },
  { id: 'grippe', name: 'Grippewelle', good: false, text: 'Mitarbeiter werden dreimal so oft krank.', sick: 3 },
  { id: 'sommerloch', name: 'Sommerloch', good: false, text: 'Viele Kunden sind im Urlaub: weniger Anfragen, aber das Team erholt sich.', rate: 0.6, mot: 0.2, hours: 72, months: [6, 7] },
  { id: 'handwerk', name: 'Digitalbonus der Handwerkskammer', good: true, text: 'Handwerksbetriebe im Dorf bekommen Zuschüsse: 40 % mehr Budget und mehr Aufträge.', district: 'dorf', budget: 1.4, rate: 1.5 },
  { id: 'industrie', name: 'Auftragsboom in der Industrie', good: true, text: 'Die Fabriken investieren: Industrie-Aufträge bringen 30 % mehr.', district: 'industrie', budget: 1.3, rate: 1.5 },
  { id: 'ki', name: 'KI-Hype', good: true, text: 'Jeder will plötzlich etwas mit KI: Digitalisierungsberatung und Cloud-Server sind gefragt.', services: ['digital', 'iaas'], budget: 1.4, rate: 2 },
  { id: 'phishing', name: 'Phishing-Kampagne gegen Handwerker', good: false, text: 'Betrügerische Rechnungen per Mail: Wartungskunden im Dorf werden unruhig, Security wird gefragt.', district: 'dorf', services: ['security', 'stoerung'], rate: 1.8, sat: -0.3, hours: 36 },
  { id: 'streik', name: 'Streik bei den Paketdiensten', good: false, text: 'Hardware kommt verspätet: Drucker- und Arbeitsplatz-Projekte dauern 40 % länger.', services: ['drucker', 'arbeitsplatz', 'tafeln', 'proddruck'], work: 1.4, hours: 36 },
  { id: 'gewerbefest', name: 'Tag der offenen Tür im Gewerbegebiet', good: true, text: 'Firmen im Gewerbegebiet zeigen sich modern: mehr Aufträge dort.', district: 'gewerbe', rate: 1.7, hours: 24 },
];

// ---------- Spielkalender: 1 Spielwoche = 1 Monat, ein Spieljahr hat 12 Wochen ----------
export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
// Wiederkehrende Saisonzeiten. who: welche Kunden betroffen sind (svc = hat diese Leistung im Bedarf, kind = Gebäudeart)
export const SEASONS = [
  { id: 'abschluss', name: 'Jahresabschluss', icon: '🧾', months: [11, 0, 1], who: { svc: 'datev' },
    text: 'Die Kanzleien stecken im Jahresabschluss. Von dort kommen mehr Tickets und Anfragen, und die Geduld ist knapp.',
    end: 'Der Jahresabschluss ist durch. In den Kanzleien wird wieder gelächelt.', ticket: 2.2, tender: 1.8, patience: 0.7, services: ['datev', 'backup', 'stoerung', 'm365'] },
  { id: 'ferien', name: 'Sommerferien', icon: '🏖️', months: [6, 7], who: { kind: 'school' },
    text: 'Sommerferien: Die Schulen sind leer, jetzt werden Schulnetze und Tafeln umgebaut. Tickets aus Schulen gibt es kaum.',
    end: 'Die Ferien sind vorbei. In den Schulen klingelt es wieder, auch am Telefon.', ticket: 0.25, tender: 3, services: ['schulnetz', 'tafeln', 'arbeitsplatz'] },
];

// ---------- Großaufträge: ein Auftraggeber für mehrere Kunden, alle Firmen bieten bis zur Frist ----------
// services = Hauptleistung eines Großauftrags, extra = kommt dazu, bis das Budget groß genug ist, small = Leistungen für Sammelaufträge
// min beim Auftraggeber = so wenige Kunden reichen ausnahmsweise (Schulen gibt es nicht viele)
// min = Mindestbudget, n = Kunden von bis; mini = Sammelaufträge: Firmen ab OPEN.mini und unter Stufe max, staff = nötige passende Leute
export const BIG = { min: 20000, n: [4, 8], mini: { n: [3, 4], max: 30, staff: 2 } };
export const BIG_JOBS = [
  { id: 'schule', title: 'Schulträger', icon: '🏫', min: 3, who: { kind: 'school' }, services: ['tafeln', 'schulnetz'], extra: ['mdm', 'arbeitsplatz', 'telefon'], small: ['arbeitsplatz', 'mdm'], text: 'Der Schulträger vergibt das für mehrere Schulen auf einmal.' },
  { id: 'kanzlei', title: 'Kanzleiverbund', icon: '🧾', who: { svc: 'datev' }, services: ['datev'], extra: ['archiv', 'security', 'dsgvo', 'backup', 'mfa'], small: ['backup', 'security', 'mfa', 'dsgvo'], text: 'Mehrere Kanzleien haben sich zusammengetan und vergeben gemeinsam.' },
  { id: 'praxis', title: 'Praxisnetz', icon: '🩺', who: { name: ['praxis', 'zahnarzt', 'apotheke'] }, services: ['praxis'], extra: ['server', 'telefon', 'security', 'backup', 'arbeitsplatz'], small: ['arbeitsplatz', 'backup', 'telefon', 'security'], text: 'Ein Netz aus Praxen will alles aus einer Hand.' },
  { id: 'verein', title: 'Gewerbeverein', icon: '🤝', who: {}, services: [], extra: [], small: ['arbeitsplatz', 'drucker', 'gastwlan', 'hwtausch', 'backup', 'passwort'], text: 'Mehrere Betriebe bestellen gemeinsam, dann wird es günstiger. Hoffen sie.' },
];

// ---------- Pakete beim Angebot ----------
// Beim Angebot für ein Projekt wählt man, wie umfangreich es wird. Der Prozentwert gilt für das gewählte Paket.
// price/work/mat: Faktoren auf Preis, Arbeit und Material; worth: wie viel es dem Kunden wert ist (verdeckt, je Kundencharakter etwas anders);
// sat/rep: Zufriedenheit und Ruf nach der Abgabe; ms: Managed Services, die mit dem Paket gleich dazukommen.
export const PACKAGES = {
  basis: { name: 'Basis', icon: '📦', price: 0.75, work: 0.7, mat: 0.75, worth: 0.82, sat: -12, rep: 0.7,
    text: 'Das Nötigste, günstig und schnell erledigt. Der Kunde ist hinterher nicht ganz so begeistert.' },
  premium: { name: 'Premium', icon: '⭐', price: 1, work: 1, mat: 1, worth: 1, sat: 0, rep: 1,
    text: 'Saubere Arbeit mit guter Hardware. Der Standard.' },
  komplett: { name: 'Komplettpaket', icon: '🎁', price: 1.3, work: 1.2, mat: 1.1, worth: 1.2, sat: 6, rep: 1.15, ms: ['backup', 'patch'],
    text: 'Alles aus einer Hand: dazu Backup und Monitoring, die ihr danach als Managed Service betreut.' },
};
// Wie wichtig dem Kunden ein Paket ist (verdeckt): Aufschlag auf worth je Kundencharakter
export const PKG_TASTE = {
  sparfuchs: { basis: 0.16, komplett: -0.12 },
  perfektionist: { basis: -0.14, komplett: 0.1 },
  technikfan: { basis: -0.06, komplett: 0.06 },
  misstrauisch: { komplett: 0.05 },
  ungeduldig: { basis: 0.06 },
};
export const pkgOk = (sv) => !!sv && !sv.contract && !sv.kurs;

// ---------- Managed Services: laufende Zusatzdienste für Bestandskunden ----------
// fee = marktüblicher Preis pro Spieltag (wird mit der Kundengröße skaliert), lvl = ab Firmenstufe,
// roles = mindestens eine dieser Rollen muss im Team sein, load = Betreuungsaufwand (zählt gegen die Servicedesk-Kapazität),
// need = Grundinteresse je Gebäudeart (0 bis 1, Standard 0.35). Die Wirkung steht in world.js (MS_EFFECT).
// Preis und Aufwand wachsen mit der Zahl der Arbeitsplätze. per: 'site' = eher pro Standort, wächst deutlich langsamer.
export const MANAGED = {
  av: { name: 'Managed Virenschutz', icon: '🛡️', lvl: 3, fee: 12, load: 0.2, roles: ['tech', 'sec', 'desk', 'admin'],
    text: 'Virenschutz mit Überwachung. Wehrt viele Angriffe ab.', need: { workshop: 0.45, shop: 0.5, house: 0.6, townhouse: 0.65, school: 0.6, office: 0.65, factory: 0.6, farm: 0.3 } },
  patch: { name: 'Monitoring & Patch-Management', icon: '📈', lvl: 5, fee: 18, load: 0.35, roles: ['admin', 'tech', 'desk'],
    text: 'Rund um die Uhr überwacht, Updates werden geprüft und eingespielt. Viel weniger Störungen, Lücken und Notfälle.', need: { workshop: 0.35, shop: 0.4, townhouse: 0.55, house: 0.5, school: 0.5, office: 0.6, factory: 0.7, farm: 0.15 } },
  backup: { name: 'Managed Backup', icon: '💾', lvl: 4, fee: 15, load: 0.3, roles: ['admin', 'tech'],
    text: 'Tägliche Sicherung mit Rücksicherungstest. Rettet den Tag nach einem Angriff.', need: { workshop: 0.35, shop: 0.35, townhouse: 0.75, house: 0.65, school: 0.45, office: 0.7, factory: 0.55, farm: 0.25 } },
  helpdesk: { name: 'Helpdesk-Flatrate', icon: '🎧', lvl: 9, fee: 21, load: 0.6, roles: ['desk', 'tech'],
    text: 'Anrufen, so oft man will, Tickets sind inklusive. Kunden werden deutlich zufriedener, braucht aber Servicedesk.', need: { workshop: 0.4, shop: 0.45, townhouse: 0.5, house: 0.55, school: 0.6, office: 0.55, factory: 0.45, farm: 0.3 } },
  docu: { name: 'IT-Dokumentation', icon: '📒', lvl: 8, fee: 6, per: 'site', load: 0.1, roles: ['berater', 'admin', 'tech'],
    text: 'Alles aufgeschrieben, Passwörter im Tresor. Etwas zufriedenere Kunden.', need: { townhouse: 0.5, house: 0.35, school: 0.4, office: 0.45, factory: 0.4 } },
  firewall: { name: 'Managed Firewall', icon: '🧱', lvl: 17, fee: 18, per: 'site', load: 0.25, roles: ['sec', 'admin'],
    text: 'Firewall wird gepflegt und überwacht. Starker Schutz gegen Angriffe.', need: { workshop: 0.25, shop: 0.3, townhouse: 0.6, house: 0.55, school: 0.5, office: 0.65, factory: 0.7, farm: 0.15 } },
  m365: { name: 'Microsoft-365-Betreuung', icon: '☁️', lvl: 20, fee: 12, load: 0.3, roles: ['berater', 'admin', 'desk'],
    text: 'Konten, Lizenzen und Teams werden betreut. Zufriedenere Anwender.', need: { workshop: 0.3, shop: 0.3, townhouse: 0.6, house: 0.5, school: 0.55, office: 0.65, factory: 0.5 } },
  print: { name: 'Managed Print', icon: '🖨️', lvl: 6, fee: 9, load: 0.15, roles: ['tech'],
    text: 'Toner kommt von allein, die Geräte werden gewartet. Weniger Ärger am Drucker.', need: { workshop: 0.3, shop: 0.4, townhouse: 0.55, house: 0.45, school: 0.55, office: 0.6, factory: 0.5, farm: 0.15 } },
  network: { name: 'Managed Network', icon: '🌐', lvl: 23, fee: 18, per: 'site', load: 0.3, roles: ['admin'],
    text: 'WLAN, Switches und Leitungen in einer Hand. Weniger Störungen.', need: { school: 0.65, office: 0.55, factory: 0.7, townhouse: 0.35, house: 0.3 } },
  awareness: { name: 'Security-Awareness', icon: '🎣', lvl: 26, fee: 10, load: 0.15, roles: ['sec', 'berater'],
    text: 'Schulungen und Phishing-Tests für die Belegschaft. Weniger erfolgreiche Angriffe.', need: { townhouse: 0.5, house: 0.45, school: 0.45, office: 0.6, factory: 0.55 } },
  workplace: { name: 'Managed Workplace', icon: '🖥️', lvl: 28, fee: 33, load: 0.7, roles: ['tech', 'desk'],
    text: 'Geräte zur Miete inklusive Betreuung und Austausch. Teuer, aber Kunden lieben es.', need: { townhouse: 0.4, house: 0.4, school: 0.55, office: 0.5, factory: 0.45 } },
  rzhost: { name: 'Hosting im eigenen Rechenzentrum', icon: '🗄️', lvl: 55, fee: 45, load: 0.2, roles: ['admin'], rz: true,
    text: 'Die Server des Kunden laufen in deinem Rechenzentrum. Bringt jeden Tag gutes Geld, braucht ein eigenes Rechenzentrum.', need: { office: 0.6, factory: 0.65, townhouse: 0.4, house: 0.35, school: 0.35, shop: 0.15, workshop: 0.15 } },
  sla: { name: 'Notfall-SLA 24/7', icon: '🚑', lvl: 38, fee: 30, per: 'site', load: 0.4, roles: ['admin', 'sec', 'desk'],
    text: 'Garantierte Reaktionszeit, auch nachts. Notfälle erledigt dein Team dann von selbst.', need: { factory: 0.75, office: 0.6, house: 0.5, townhouse: 0.35, school: 0.3 } },
  // Nur für Kunden, bei denen die Firma selbst Software gebaut hat (siehe world/pflege.js). Jede weitere Software macht die Pflege teurer.
  softcare: { name: 'Software-Pflege', icon: '🧑‍💻', lvl: 7, fee: 20, per: 'site', load: 0.15, roles: ['dev'], soft: true,
    text: 'Updates, kleine Änderungen und Fehlerbehebung für Software, die du dort gebaut hast. Der Kunde kommt eher mit dem nächsten Wunsch zu dir.', need: { workshop: 0.6, shop: 0.7, farm: 0.55, house: 0.65, townhouse: 0.7, school: 0.65, office: 0.75, factory: 0.75 } },
};
// Komplettangebot „Alles aus einer Hand“ (world/komplett.js): min = so viele Dienste müssen noch bei anderen laufen, sat = nötige Zufriedenheit mit der eigenen
// Firma, pcts = wählbare Preise in % vom Üblichen, think = Bedenkzeit und cool = Pause danach in Spielstunden, part = Chance, dass nur ein Teil wechselt.
// Umstieg: je perTicket Dienste ein Ticket mit work Stunden pro Dienst, Frist moveDue. badge = ab so vielen Diensten Komplettkunde,
// Gegenhalten: hours = Frist, cut = Rabatt des bisherigen Anbieters, match / talk = Abzug auf die Wechselchance bei Rabatt bzw. Besuch (anteilig nach Diensten),
// talkSat = Zufriedenheit durch den Besuch, talkDays / talkMin = Kosten in Tageseinnahmen bzw. mindestens, bot = wie oft Computer-Firmen Rabatt geben.
// bonus = Zufriedenheit steigt schneller, keep = Vorsprung bei Vergleichsangeboten, poach = Faktor auf die Chance beim Abwerben.
export const FULL = { min: 2, sat: 65, pcts: [90, 95, 100], think: [20, 28], cool: 168, part: 0.2, perTicket: 3, work: 1.5, moveDue: 48, badge: 4, bonus: 0.15, keep: 0.08, poach: 0.5,
  hours: 16, cut: 0.1, match: 0.2, talk: 0.12, talkSat: 10, talkDays: 2, talkMin: 200, bot: 0.5 };
// Fremder Auftrag beim Wartungskunden (world/wechsel.js): Komplettkunden bleiben ab fullSat Zufriedenheit immer. Andere bleiben mit einer Chance,
// die von from (nie) bis top (max) steigt. drop = so oft geht beim Wechsel jeder Dienst der alten Firma mit.
// small = so viel seltener bleibt er, wenn eine deutlich kleinere Spielerfirma den Auftrag erledigt hat (voller Aufhol-Bonus)
export const STAY = { fullSat: 48, from: 50, top: 90, max: 0.8, drop: 0.5, small: 0.5 };
export const SOFTCARE_MORE = 0.5; // Aufschlag auf die Pflege je weiterer Software beim selben Kunden
// Folgeaufträge: worauf ein Kunde nach einer fertigen Software als Nächstes kommt
export const FOLLOW = {
  web: ['webshop', 'booking', 'newsletter', 'barrierefrei', 'schulapp'], newsletter: ['webshop', 'booking'], booking: ['app', 'newsletter'], webshop: ['app', 'newsletter'],
  oldprog: ['dbmove', 'web'], dbmove: ['dashboard', 'api'], flow: ['intranet', 'api'], api: ['dashboard', 'portal'], intranet: ['portal', 'dashboard'],
  barrierefrei: ['flow'], schulapp: ['intranet'], app: ['portal'], dashboard: ['maschinen', 'portal'], portal: ['app'], maschinen: ['dashboard'],
};
// gap = Spielstunden, bis der Kunde darüber nachdenkt, chance = wie oft daraus etwas wird, care = mit Software-Pflege vom selben Anbieter
export const FOLLOW_UP = { gap: [96, 216], chance: 0.5, care: 0.85 };

// Zertifikate: bekommt eine Person aus dem Team über eine Schulung. Geht die Person, ist das Zertifikat weg.
// Zertifikate. topics = Projekte, bei denen es hilft (schneller, Kunden schätzen es), ms = passende Managed Services,
// gate = Projekte, die ohne dieses Zertifikat gesperrt sind, need = vorherige Stufe derselben Reihe.
export const CERTS = {
  servicedesk: { name: 'Servicedesk-Profi', icon: '🎧', roles: ['desk', 'tech'], cost: 500, hours: 10, topics: ['stoerung', 'headsets'], ms: ['helpdesk'], tickets: true },
  pr1: { name: 'Drucksysteme-Techniker', icon: '🖨️', roles: ['tech'], cost: 500, hours: 10, topics: ['drucker', 'proddruck'], ms: ['print'] },
  bk1: { name: 'Datensicherung Basis', icon: '💾', roles: ['admin', 'tech'], cost: 600, hours: 12, topics: ['backup', 'nas'], ms: ['backup'] },
  bk2: { name: 'Datensicherung Experte', icon: '💾', roles: ['admin'], cost: 1200, hours: 18, need: 'bk1', topics: ['backup', 'nas', 'archiv', 'iaas', 'notfall', 'notfallrz', 'eakte'], ms: ['backup'] },
  net1: { name: 'Netzwerk Basis', icon: '🌐', roles: ['admin', 'tech'], cost: 600, hours: 12, topics: ['netz', 'gastwlan', 'schulnetz'], ms: ['network'] },
  net2: { name: 'Netzwerk Profi', icon: '🌐', roles: ['admin', 'tech'], cost: 1100, hours: 16, need: 'net1', topics: ['netz', 'gastwlan', 'schulnetz', 'glasfaser', 'kamera', 'ratsnetz', 'inselwlan'], ms: ['network'] },
  net3: { name: 'Netzwerk Experte', icon: '🌐', roles: ['admin'], cost: 1800, hours: 22, need: 'net2', topics: ['netz', 'schulnetz', 'glasfaser', 'standorte', 'rz', 'ratsnetz', 'inselwlan', 'glasfaserring', 'antennen'], ms: ['network'] },
  // Glasfaser: für Anschlüsse und Leitungen, Voraussetzung für das Firmenzertifikat Netzbetreiber
  fiber1: { name: 'Glasfaser-Techniker', icon: '🔌', roles: ['tech', 'admin'], cost: 900, hours: 14, need: 'net1', topics: ['glasfaser', 'internet', 'hausnetz', 'richtfunk'], ms: ['network'] },
  fiber2: { name: 'Netzplaner', icon: '🔌', roles: ['tech', 'admin'], cost: 1500, hours: 20, need: 'fiber1', topics: ['glasfaser', 'hausnetz', 'richtfunk', 'standleitung', 'glasfaserring'], ms: ['network', 'sla'] },
  fw1: { name: 'Firewall Stufe 1', icon: '🧱', roles: ['sec', 'admin'], cost: 700, hours: 12, topics: ['netz', 'glasfaser'], ms: ['firewall'] },
  fw2: { name: 'Firewall Stufe 2', icon: '🧱', roles: ['sec', 'admin'], cost: 1300, hours: 18, need: 'fw1', topics: ['netz', 'glasfaser', 'standorte', 'security'], ms: ['firewall'] },
  fw3: { name: 'Firewall Stufe 3', icon: '🧱', roles: ['sec'], cost: 2000, hours: 24, need: 'fw2', topics: ['netz', 'standorte', 'soc', 'rz', 'security'], ms: ['firewall', 'sla'] },
  secbase: { name: 'Security-Grundlagen', icon: '🔐', roles: ['sec', 'admin', 'berater'], cost: 700, hours: 12, topics: ['security', 'passwort', 'mfa', 'dsgvo', 'kursphish', 'kursdsgvo'], ms: ['av', 'awareness'] },
  security: { name: 'Security-Zertifikat', icon: '🛡️', roles: ['sec', 'admin'], cost: 1800, hours: 24, need: 'secbase', topics: ['security', 'soc', 'rz', 'secaudit', 'mfa', 'notfall', 'zerotrust', 'wahl', 'startleit', 'bordnetz'], ms: ['av', 'awareness', 'firewall'], gate: ['soc', 'rz', 'zerotrust'] },
  m365s: { name: 'Modern-Work-Spezialist', icon: '☁️', roles: ['berater', 'admin', 'tech'], cost: 700, hours: 12, topics: ['m365', 'mfa', 'mdm', 'video', 'os', 'kurs365', 'kurski'], ms: ['m365'] },
  microsoft: { name: 'Microsoft-Partner', icon: '🪟', roles: ['berater', 'admin', 'tech'], cost: 1400, hours: 20, need: 'm365s', topics: ['m365', 'workplace', 'rollout', 'os', 'mdm', 'ki', 'buergeramt'], ms: ['m365', 'workplace'], gate: ['workplace'] },
  cloud: { name: 'Cloud-Zertifikat', icon: '⛅', roles: ['admin'], cost: 1200, hours: 20, topics: ['iaas', 'server'], ms: ['patch'], gate: ['iaas'] },
  cloud2: { name: 'Cloud-Architekt', icon: '⛅', roles: ['admin'], cost: 2000, hours: 24, need: 'cloud', topics: ['iaas', 'cloudmig', 'server', 'standorte', 'notfallrz'], ms: ['patch', 'backup'] },
  datev: { name: 'DATEV-Partner', icon: '🧾', roles: ['admin', 'berater'], cost: 800, hours: 16, topics: ['datev'], ms: ['backup'], gate: ['datev'] },
  datev2: { name: 'DATEV-Experte', icon: '🧾', roles: ['admin', 'berater'], cost: 1300, hours: 18, need: 'datev', topics: ['datev', 'archiv', 'dsgvo', 'kursdatev'], ms: ['docu'] },
  praxis: { name: 'Praxis-IT-Spezialist', icon: '💳', roles: ['admin', 'tech'], cost: 800, hours: 14, topics: ['praxis', 'kasse'], ms: ['backup', 'helpdesk'] },
  tel1: { name: 'Telefonie-Spezialist', icon: '☎️', roles: ['tech', 'admin'], cost: 500, hours: 10, topics: ['telefon', 'headsets', 'video'], ms: [] },
  secdev: { name: 'Sichere Entwicklung', icon: '🔒', roles: ['dev'], cost: 900, hours: 14, topics: ['web', 'webshop', 'flow', 'api', 'app', 'portal', 'newsletter', 'oldprog', 'booking', 'barrierefrei', 'dbmove', 'schulapp', 'dashboard', 'intranet', 'maschinen'], ms: ['softcare'] },
  schule: { name: 'Schul-IT-Spezialist', icon: '🏫', roles: ['tech', 'admin'], cost: 800, hours: 14, topics: ['tafeln', 'schulnetz', 'mdm', 'kurstafel'], ms: ['network'] },
  kasse1: { name: 'Kassen- und Zahlungssysteme', icon: '🧾', roles: ['tech', 'admin'], cost: 700, hours: 12, topics: ['kasse', 'stadionkasse', 'zooticket', 'parkticket', 'ticketscan', 'checkin'], ms: ['helpdesk'] },
  vid1: { name: 'Video- und Zutrittstechnik', icon: '📹', roles: ['tech', 'sec', 'admin'], cost: 800, hours: 14, topics: ['video', 'kamera', 'gehegecam', 'zaun', 'videowand'], ms: ['network'] },
  mdm1: { name: 'Mobile-Geräte-Spezialist', icon: '📱', roles: ['admin', 'tech'], cost: 700, hours: 12, topics: ['mdm', 'os', 'rollout'], ms: ['patch'] },
  // Trainer-Schein: für Kundenschulungen (Leistungen mit kurs: true)
  trainer: { name: 'Trainer-Schein', icon: '🎓', roles: ['berater', 'sec', 'tech'], cost: 600, hours: 10, topics: ['kurs365', 'kursphish', 'kursdsgvo', 'kursdatev', 'kursazubi', 'kurstafel', 'kurski'], ms: ['awareness'] },
  // Vertriebs-Profi: Vertriebler überzeugen bei Kundenbesuchen besser (wirkt wie SALES_CERT Stufen mehr)
  salespro: { name: 'Vertriebs-Profi', icon: '💼', roles: ['sales'], cost: 700, hours: 12, topics: [], ms: [], about: 'Bei Kundenbesuchen überzeugt dein Vertriebler besser, mehr Kunden nehmen sein Angebot an' },
  // Weitere Vertriebszertifikate: CRM = Büroarbeit geht schneller (CRM_PACE), Angebote = kleiner Vorteil bei Anfragen (BID_CERT),
  // Key-Account = Besuche bei eigenen Kunden zählen als Kundenpflege und heben die Zufriedenheit (KEYACC)
  crm: { name: 'CRM-Spezialist', icon: '🗂️', roles: ['sales'], cost: 600, hours: 10, topics: [], ms: [], about: 'Büroarbeit im Vertrieb geht schneller, so bleibt mehr Zeit für Kundenbesuche' },
  bidpro: { name: 'Angebots-Experte', icon: '📝', roles: ['sales'], cost: 1000, hours: 16, topics: [], ms: [], about: 'Deine Angebote kommen bei Anfragen etwas besser an, eine Person mit diesem Zertifikat reicht für die ganze Firma' },
  keyacc: { name: 'Key-Account-Manager', icon: '🤝', roles: ['sales'], cost: 1400, hours: 20, need: 'salespro', topics: [], ms: [], about: 'Besuche zählen als Kundenpflege und machen deine Wartungskunden zufriedener, auch wenn es nichts zu verkaufen gibt' },
  // Software-Architekt: baut auf Sichere Entwicklung auf; große Software-Aufträge, eigenes Produkt schneller (ARCH_PACE)
  arch: { name: 'Software-Architekt', icon: '🏗️', roles: ['dev'], cost: 1300, hours: 18, need: 'secdev', topics: ['portal', 'api', 'app', 'intranet', 'dashboard', 'maschinen', 'dbmove', 'oldprog'], ms: [], about: 'Große Software-Aufträge gelingen besser, und am eigenen Produkt geht es schneller voran' },
};
export const SALES_CERT = 2, ARCH_PACE = 1.15;
export const CRM_PACE = 1.5, BID_CERT = 0.02;
export const KEYACC = { sat: 4, after: 96 }; // sat = mehr Zufriedenheit pro Besuch, after = ab so vielen Stunden ohne Kontakt lohnt ein reiner Pflegebesuch
// Firmenzertifikate: bekommt die ganze Firma über ein Audit (Bereich Firma). has/run = Felder im Firmenzustand.
// staff = Mitarbeiterzertifikat, ohne das die Firma das Zertifikat nicht bekommt und es ruht.
export const FIRM_CERTS = {
  iso9001: { name: 'ISO 9001', icon: '✅', price: 5000, hours: 16, lvl: 20, has: 'iso9', run: 'audit9',
    text: 'Firmenzertifikat für Qualitätsmanagement. Läuft mal etwas schief, sind deine Kunden etwas nachsichtiger.' },
  iso27001: { name: 'ISO 27001', icon: '🏅', price: 12000, hours: 24, lvl: 27, staff: 'security', has: 'iso', run: 'audit', sec: true,
    text: 'Firmenzertifikat für Informationssicherheit. Ohne das sprechen Kraftwerke, Kliniken und Co. gar nicht erst mit dir.' },
  // needFc = Firmenzertifikat, das gelten muss (sonst kein Audit, und das Zertifikat ruht)
  tisax: { name: 'TISAX', icon: '🚗', price: 15000, hours: 24, lvl: 38, staff: 'security', needFc: 'iso27001', has: 'tisax', run: 'auditT', sec: true,
    text: 'Firmenzertifikat für die Autoindustrie. Zulieferer im Industriegebiet arbeiten nur mit TISAX-Firmen und zahlen gut, die Volksflitzer Werke ziehen sie vor.' },
  // staff als Liste: eines der Mitarbeiterzertifikate reicht
  dsgvo: { name: 'Datenschutz-geprüft', icon: '🔐', price: 6000, hours: 16, lvl: 19, staff: ['datev2', 'praxis'], has: 'dsgvo', run: 'auditD',
    text: 'Firmenzertifikat für Datenschutz. Arztpraxen, Kanzleien, Notariate und Steuerberater wählen dich lieber und bleiben dir eher treu.' },
  // BSI IT-Grundschutz: Schulen, Rathaus und städtische Betriebe ziehen zertifizierte Firmen vor (keine Pflicht)
  bsi: { name: 'BSI IT-Grundschutz', icon: '🏛️', price: 9000, hours: 20, lvl: 26, staff: 'secbase', has: 'bsi', run: 'auditB', sec: true,
    text: 'Firmenzertifikat nach dem Standard der Behörden. Schulen, das Rathaus und städtische Betriebe wählen dich lieber und bleiben dir eher treu.' },
  // Green IT: weniger laufende Kosten für das Rechenzentrum (GREEN.rz), nachhaltige Kunden ziehen zertifizierte Firmen vor
  green: { name: 'Green IT', icon: '🌱', price: 7000, hours: 16, lvl: 30, has: 'green', run: 'auditG',
    text: 'Firmenzertifikat für sparsame, nachhaltige IT. Dein Rechenzentrum kostet weniger, und Bioläden, Hofläden und Solarfirmen wählen dich lieber.' },
  // Netzbetreiber: darf Glasfaser in die Dörfer legen (FIBER)
  isp: { name: 'Netzbetreiber', icon: '📡', price: 8000, hours: 18, lvl: 29, staff: 'fiber1', has: 'isp', run: 'auditI',
    text: 'Firmenzertifikat für eigene Leitungen. Damit legst du Glasfaser in die Dörfer im Umland und bekommst dort jeden Tag Netzentgelt.' },
  // Mittelstandspartner: nur für kleine Firmen (höchstens MSP.staff eigene Leute). Kleine Kunden (Größe bis MSP.size)
  // ziehen sie vor. Wächst die Firma darüber hinaus, ist das Siegel weg.
  msp: { name: 'Mittelstandspartner', icon: '🤝', price: 2500, hours: 8, lvl: 16, has: 'msp', run: 'auditM', small: true,
    text: 'Siegel für kleine IT-Firmen. Kleine Kunden wie Bäckereien, Handwerker und Praxen wählen dich lieber und bleiben dir eher treu. Gilt nur, solange deine Firma klein ist.' },
  // Ausbildungsbetrieb: erlaubt Azubis (siehe AZUBI); das Audit braucht jemanden mit Trainer-Schein
  ausb: { name: 'Ausbildungsbetrieb', icon: '🎒', price: 3000, hours: 12, lvl: 19, staff: 'trainer', has: 'ausb', run: 'auditA',
    text: 'Deine Firma darf ausbilden. Azubis sind günstig und können anfangs wenig, lernen aber schnell und bleiben nach der Ausbildung als Fachkraft.' },
};
// Branchen, die bestimmte Firmenzertifikate verlangen oder bevorzugen. Erkannt wird der Kunde am Namen (re) und an der
// Gebäudeart (kinds); Konzerne mit corp: true bevorzugen zertifizierte Firmen nur (pref), statt sie zu verlangen.
// must = ohne das Zertifikat keine Angebote, budget/fee = Aufschlag auf Budget und marktüblichen Wartungspreis,
// pref = kleiner Vorteil bei der Angebotswertung.
export const NICHES = {
  auto: { name: 'Autoindustrie', icon: '🚗', cert: 'tisax', re: /automobilzulieferer|antriebstechnik/, kinds: ['factory'], must: true, budget: 1.3, fee: 1.2, pref: 0.05 },
  // keep = zusätzlicher Vorteil, wenn die zertifizierte Firma den Kunden schon betreut (bleibt eher treu)
  datenschutz: { name: 'Praxen und Kanzleien', icon: '🔐', cert: 'dsgvo', re: /arztpraxis|zahnarzt|augenzentrum|physiotherapie|tierarzt|kanzlei|notariat|steuerber|rechtsanw/,
    kinds: ['house', 'townhouse'], must: false, budget: 1, fee: 1, pref: 0.06, keep: 0.06 },
  // ohne kinds: jede Gebäudeart, nur der Name zählt
  public: { name: 'Öffentliche Hand', icon: '🏛️', cert: 'bsi', re: /^(grundschule|realschule|gymnasium)|stadtbücherei|stadtwerke|wasserwerk|rathaus|hochschulinstitut/,
    must: false, budget: 1, fee: 1, pref: 0.06, keep: 0.05 },
  green: { name: 'Nachhaltige Betriebe', icon: '🌱', cert: 'green', re: /bio(?!tech)|hofladen|unverpackt|solar|batteriewerk|ladestrom/,
    must: false, budget: 1, fee: 1, pref: 0.05, keep: 0.04 },
};
export const GREEN = { rz: 0.8 };
export const MSP = { staff: 8, size: 1.5, pref: 0.07, keep: 0.05 };
// Azubis (mit Firmenzertifikat Ausbildungsbetrieb): Stufe skill, Gehalt sal × normales Grundgehalt, lernen xp-mal so schnell,
// Ausbildung dauert days Spieltage, danach normales Gehalt für ihre Stufe. Höchstens max(Firmenstufe) gleichzeitig.
// Angebote: offers Stück, neu alle refresh Spielstunden, Rollen aus roles (Entwickler nur mit Softwarebude).
export const AZUBI = { skill: 1, sal: 0.45, xp: 2.5, days: 10, offers: 2, refresh: 72, roles: ['tech', 'admin', 'desk', 'sec', 'berater', 'dev'],
  three: 36, max: (lvl) => (lvl >= 36 ? 3 : 2) };
// Überwachungsaudit: Wer ein Firmenzertifikat hat, wird regelmäßig wieder geprüft (every Spielstunden, kostet share vom
// Preis, dauert hours). Durchgefallen ist man bei zu vielen verspäteten Tickets (late, ab minTk erledigten Tickets),
// zu vielen Schäden bei Kunden (incidents) oder, bei Sicherheits-Zertifikaten (sec), einem aufgeflogenen Hackerangriff.
// Dann ruht das Zertifikat, bis eine Nachprüfung (redo vom Preis, halbe Dauer) bestanden ist.
// first = erstes Überwachungsaudit für Firmen, die ihr Zertifikat schon vor dieser Regel hatten.
export const SURVEIL = { every: 1008, share: 0.3, hours: 8, late: 0.25, minTk: 8, incidents: 3, redo: 0.5, first: 336 };
// KRITIS: Betreiber kritischer Infrastruktur (Energie, Wasser, Gesundheit, Finanzen, Verkehr). Sie vergeben Aufträge
// nur an Firmen mit Firmenzertifikat (ISO 27001) und zahlen dafür spürbar mehr. Erkannt wird der Kunde am Namen.
// Das Zertifikat bekommt die Firma über ein Audit; es ruht, solange niemand im Team das Security-Zertifikat hat.
export const KRITIS = {
  cert: null, // wird unten auf FIRM_CERTS.iso27001 gesetzt
  sectors: {
    energie: { name: 'Energie', icon: '⚡', re: /kraftwerk|stadtwerke|umspannwerk|energieversorg/ },
    wasser: { name: 'Wasser', icon: '💧', re: /wasserwerk|klärwerk|wasserversorg/ },
    gesundheit: { name: 'Gesundheit', icon: '🏥', re: /klinik|krankenhaus/ },
    finanzen: { name: 'Finanzen', icon: '🏦', re: /bankhaus|sparkasse|börsenbüro/ },
    verkehr: { name: 'Verkehr', icon: '✈️', re: /flughafen|airport|stellwerk/ },
    weltraum: { name: 'Weltraum', icon: '🛰️', re: /raumhafen/ },
  },
  budget: 1.35, // Aufschlag auf das Budget von Anfragen
  fee: 1.25, // Aufschlag auf den marktüblichen Wartungspreis
};
KRITIS.cert = FIRM_CERTS.iso27001;
// Kundengröße je Stadtteil (Wirtschaft: Budget, Aufwand, Wartung, Supportlast). Die Karte nutzt weiter cu.size.
export const SCALE = { dorf: [1, 1, 1, 1.5], stadt: [1, 1.5, 2, 2.5], gewerbe: [2, 2.5, 3, 3.5], industrie: [3, 3.5, 4, 5],
  weiler: [1, 1, 1, 1.5], vorstadt: [1, 1.5, 2, 2], technologiepark: [2, 2.5, 3, 3.5], seeufer: [2, 2.5, 3, 3.5], innenstadt: [3, 3.5, 4, 5],
  altstadt: [1, 1.5, 2, 2.5], ausflug: [1.5, 2, 2.5, 3], grachten: [2, 2.5, 3, 3.5], moewenkai: [1.5, 2, 2.5, 3], speicher: [3, 3.5, 4, 5], container: [3.5, 4, 4.5, 5], doerfer: [1, 1.5, 1.5, 2] };
// Glasfaser in die Dörfer: Grundpreis plus Preis je Feld, dazu die Bauzeit. bid = kleiner Vorteil bei Anfragen im eigenen Netz
// (verdeckt), fast = Bautempo mit Schwerpunkt Internetanbieter.
// Wettbewerb: höchstens nets eigene Netze und rents Mitnutzer je Dorf, guard = Schutzzeit des Ersten in Spielstunden, next = Preis für
// weitere Leitungen im selben Dorf (das Leerrohr liegt schon), far = ab so vielen Feldern gilt field und hours für jedes weitere Feld,
// own = eigene Netze je Firma ab Firmenstufe, more = Aufschlag auf den Preis je eigenem Netz, das man schon hat, asks = Anfragen: so viele
// Dörfer am Netz fragen voll an, sind es mehr, verteilt sich dieselbe Menge. job = Zertifikat, ohne das niemand Leitungen legt. homes = Haushalte je Dorf, move = Spielstunden, bis die meisten Haushalte umgezogen sind
export const FIBER = { lvl: 29, base: 12000, field: 250, hours: 24, fieldHours: 0.5, fast: 0.8, bid: 0.02, way: 1.3, far: { from: 50, field: 100, hours: 0.2 },
  own: [[29, 3], [40, 4], [50, 5], [60, 6], [75, 7], [90, 8]], more: 0.2, asks: 6, job: 'fiber1',
  nets: 3, rents: 2, guard: 336, next: 0.75, homes: { kuckucksried: 36, kruemelbach: 40, kuhglockental: 42, hinterholzen: 38, moosbergen: 44, brezelheim: 40,
    nebelmoor: 44, lindwurmsau: 48, honigfelden: 52, igelsbrunn: 46, klapperbach: 42, schneckenlohe: 52, tannenzwick: 56, ruebenau: 66, kaulquappel: 44, erlenfluester: 60, wolkenstieg: 38, gaensewied: 42, fuchsenried: 46, apfelruh: 44 }, home: 40, move: 168,
  // Tarif: fee = Einnahme je Haushalt und Spieltag, pull = Zugkraft (verdeckt), max = so viele Haushalte machen höchstens mit
  prices: { low: { name: 'günstig', fee: 8, pull: 1.6, max: 1 }, mid: { name: 'normal', fee: 10, pull: 1, max: 1 }, high: { name: 'teuer', fee: 13, pull: 0.55, max: 0.72 } }, hold: 48,
  // Ausbaustufen: cost und hours für den Schritt dorthin, pull = Zugkraft (verdeckt), fee = Aufschlag auf die Einnahme
  speeds: [{ name: 'Schnell', pull: 1, fee: 1 }, { name: 'Sehr schnell', cost: 6000, hours: 24, pull: 1.6, fee: 1.15 }, { name: 'Rasend schnell', cost: 10000, hours: 36, pull: 2.3, fee: 1.3 }],
  // Mitnutzen: kleine Firmen mieten sich ein. cut = Anteil an den Einnahmen, den der Netzbesitzer bekommt, pull = Abschlag auf die Zugkraft, max = Dörfer je Firma
  rent: { lvl: 20, cost: 2500, cut: 0.4, pull: 0.6, max: 2, cert: 'net1' } };
// Ab welcher Stufe ein Stadtteil Referenzen aus dem vorherigen will
export const REF_FROM = { gewerbe: 'stadt', industrie: 'gewerbe', technologiepark: 'stadt', seeufer: 'stadt', innenstadt: 'gewerbe', ausflug: 'stadt', speicher: 'grachten', container: 'grachten' };
export const REF_NEED = 2;

// Fußballstadion: ein besonderer Großkunde pro Welt, 3×3 Kacheln wie ein Konzern, aber ohne Konzern-Hürden.
// d = bevorzugte Stadtteile (der erste mit Platz wird genommen), lines = Meldungen, wenn das Stadion anfragt ({s} = Projekt)
export const STADIUM = {
  name: 'Abseits-Arena', club: 'FC Abseits 09', icon: '⚽', d: ['gewerbe', 'seeufer', 'technologiepark', 'industrie', 'innenstadt'], scale: 4,
  services: ['stadionwlan', 'ticketscan', 'stadionkasse', 'videowand', 'presse', 'kamera', 'glasfaser', 'stoerung'],
  hint: 'Heimat des FC Abseits 09. Am Spieltag muss alles laufen, sonst pfeifen 30.000 Leute.',
  lines: [
    'Die Abseits-Arena sucht Unterstützung: {s}.',
    'Anpfiff in der Abseits-Arena: {s} wird vergeben.',
    'Der Stadionsprecher der Abseits-Arena bittet um Angebote: {s}.',
    'Die Abseits-Arena braucht {s}. Der Trainer hat schon gefragt, ob das bis Samstag klappt.',
    'Nach dem letzten Heimspiel ist klar: {s} muss her. Die Abseits-Arena holt Angebote ein.',
  ],
};

// Tierpark und Freizeitpark: je einer pro Welt im Ausflugsgebiet, 5×5 Kacheln, Anfragen wie beim Stadion, aber erst ab der Stufe in lvl.
// Auf der Karte läuft im Tierpark ein Dino herum, im Freizeitpark fährt die Achterbahn.
export const ZOO = {
  kind: 'zoo', lvl: 33, name: 'Tierpark Urzeitwald', icon: '🦕', d: ['ausflug', 'seeufer', 'weiler'], scale: 4, label: 'Tierpark',
  services: ['zooticket', 'gehegecam', 'zoowlan', 'tierpflege', 'zaun', 'kasse', 'kamera', 'stoerung'],
  hint: 'Elefanten, Giraffen und ein echter Dino. Fällt die Kamera am Dino-Gehege aus, rufen sofort hundert Eltern an.',
  open: 'Im Ausflugsgebiet hat der {n} eröffnet. Der Star ist ein Dino, der durch sein Gehege stapft. Niemand weiß so genau, wo er herkommt.',
  lines: [
    'Der Tierpark Urzeitwald sucht Angebote: {s}.',
    'Im Tierpark wird {s} vergeben. Der Dino schaut schon interessiert.',
    'Die Zooleitung braucht {s}. Bitte nicht die Tiere füttern, nur die Server.',
    'Der Tierpark Urzeitwald schreibt {s} aus. Die Erdmännchen stehen schon Wache.',
  ],
};
export const PARK = {
  kind: 'park', lvl: 36, name: 'Freizeitpark Loopingland', icon: '🎢', d: ['ausflug', 'seeufer', 'technologiepark'], scale: 4, label: 'Freizeitpark',
  services: ['parkticket', 'fahrnetz', 'wartezeit', 'parkwlan', 'fotopoint', 'kasse', 'kamera', 'stoerung'],
  hint: 'Achterbahn, Riesenrad und Zuckerwatte. Steht die Bahn wegen der IT, ist die Schlange bis zum Parkplatz lang.',
  open: 'Im Ausflugsgebiet hat der {n} eröffnet. Die Achterbahn rattert schon, man hört das Kreischen bis in die Altstadt.',
  lines: [
    'Der Freizeitpark Loopingland sucht Angebote: {s}.',
    'Im Loopingland wird {s} vergeben. Bitte festhalten.',
    'Die Parkleitung braucht {s}. Am Wochenende muss alles laufen.',
    'Der Freizeitpark schreibt {s} aus. Mindestgröße für Angebote: keine.',
  ],
};
export const VENUES = { zoo: ZOO, park: PARK };

// Flughafen: ein besonderer Großkunde pro Welt am hinteren Inselrand, Anfragen wie beim Stadion
export const AIRPORT = {
  name: 'Inselflughafen Funkelfurt', icon: '✈️', scale: 4,
  services: ['checkin', 'terminalwlan', 'fids', 'gepaeck', 'towerleitung', 'kamera', 'glasfaser', 'stoerung'],
  hint: 'Kleiner Flughafen am Inselrand. Fällt hier die IT aus, stehen alle im Terminal und schauen auf die Anzeigetafel.',
  lines: [
    'Der Inselflughafen sucht Angebote: {s}.',
    'Am Inselflughafen wird {s} vergeben.',
    'Die Flughafenleitung braucht {s}. Der Tower lässt grüßen.',
    'Der Inselflughafen schreibt {s} aus. Angebote bitte pünktlich, wie die Abflüge. Meistens jedenfalls.',
  ],
};

// Weitere Freischaltungen: Konzerne, Großaufträge, Flurfunk, Stadion und Flughafen (deren Aufträge haben eigene Stufen), KI-Labor.
// GPU-Ausbau n geht ab Stufe ai + n - 1. Ab lock[0] / lock[1] gehen kleine Aufträge in den ersten Stadtteilen an kleinere Firmen.
export const OPEN = { rumors: 12, stadium: 24, mini: 10, big: 26, airport: 28, corp: 40, ai: 71, lock: [30, 50] };

// Konzerne: wenige, sehr große Kunden mit Augenzwinkern. Hohe Anforderungen, viel Arbeit und viel Geld.
// d = bevorzugte Stadtteile (der erste, den es in der Welt gibt, wird genommen), cert = Pflicht-Zertifikat für alle Aufträge
export const CORPS = [
  { name: 'Elchheim Möbel', icon: '🫎', d: ['gewerbe', 'seeufer'], look: 'store', cert: 'microsoft', services: ['rollout', 'workplace', 'netz', 'security', 'ki'], hint: 'Möbel zum Selbstaufbauen, IT bitte fertig aufgebaut' },
  { name: 'Gugelhupf Suchdienste', icon: '🔎', d: ['technologiepark', 'innenstadt', 'industrie'], look: 'campus', cert: 'cloud', services: ['cloudmig', 'iaas', 'soc', 'secaudit', 'notfallrz'], hint: 'weiß alles, findet nur das eigene WLAN-Passwort nicht' },
  { name: 'Birnbaum Elektronik', icon: '🍐', d: ['innenstadt', 'technologiepark', 'industrie'], look: 'campus', cert: 'security', services: ['secaudit', 'workplace', 'soc', 'rollout', 'zerotrust'], hint: 'alles in Weiß, alles abgerundet, alles sehr teuer' },
  { name: 'Dschungelpaket Versand', icon: '📦', d: ['seeufer', 'gewerbe', 'industrie'], look: 'tower', cert: 'cloud', services: ['cloudmig', 'rz', 'netz', 'rollout', 'notfallrz'], hint: 'liefert morgen, erwartet die IT gestern' },
  { name: 'Volksflitzer Werke', icon: '🚗', d: ['industrie', 'seeufer'], look: 'plant', cert: 'security', niche: 'auto', services: ['rz', 'soc', 'secaudit', 'rollout', 'zerotrust'], hint: 'baut Autos, die angeblich sehr sauber sind' },
  { name: 'Bohnenstern Kaffeehäuser', icon: '☕', d: ['innenstadt', 'stadt'], look: 'tower', cert: 'microsoft', services: ['rollout', 'workplace', 'm365', 'netz', 'ki'], hint: 'schreibt deinen Namen falsch auf jeden Becher' },
  // Ab hier feste Standorte (world/konzerne.js): group = gemeinsam eingeführt, site = mögliche Bauplätze (Mitte von 3×3 Feldern).
  // ref = Stadtteil für Referenzen statt Industriegebiet, kritis = Branche der kritischen Infrastruktur (verlangt ISO 27001), prod = passt als
  // Kunde zu diesem eigenen Software-Produkt, onsite = eigene Einsätze (Werte wie ONSITE), way = wie die Leute hinkommen, extra = Hinweis für Spieler
  { name: 'Kistenkönig Reederei', icon: '🚢', d: ['container'], group: 'hafen', site: [[68, 123], [67, 123], [69, 123], [62, 123]], look: 'reederei', cert: 'net2', ref: 'grachten',
    services: ['netz', 'standorte', 'kamera', 'richtfunk', 'rz', 'notfallrz'], hint: 'weiß bei 20.000 Kisten genau, welche fehlt',
    extra: 'Steht die IT, steht der Hafen: Bei Einsätzen vor Ort muss es besonders schnell gehen, dafür zahlt die Reederei mehr.',
    onsite: { wait: 18, pay: 85, jobs: ['Funk am Containerkai ausgefallen', 'Scanner für 40 Kranführer tauschen', 'WLAN auf der Kaimauer erneuern', 'Kamera am Verladekran ersetzen', 'Bordrechner vor dem Auslaufen prüfen'] } },
  { name: 'Böenwerk Offshore', icon: '🌬️', d: ['container'], group: 'hafen', site: [[73, 130], [73, 131], [73, 137]], look: 'wind', cert: 'security', ref: 'grachten', kritis: 'energie',
    services: ['richtfunk', 'netz', 'standorte', 'soc', 'secaudit', 'zerotrust'], hint: 'macht Strom aus schlechtem Wetter',
    extra: 'Die Windräder stehen draußen im Meer. Einsätze dauern länger, weil deine Leute mit dem Boot hinfahren.',
    onsite: { hours: [7, 10], wait: 40, pay: 80, way: 'Es geht mit dem Boot raus, also Zeit einplanen.', jobs: ['Steuerung im Windrad 7 tauschen', 'Richtfunk zur Plattform neu ausrichten', 'Netzwerkschrank auf der Umspannplattform', 'Kameras am Windpark entsalzen', 'Notstrom draußen testen'] } },
  { name: 'Kapitän Krabbe Fischstäbchen', icon: '🐟', d: ['moewenkai'], group: 'hafen', site: [[54, 129], [54, 133]], look: 'fisch', cert: 'mdm1', ref: 'grachten', prod: 'produktion',
    services: ['proddruck', 'netz', 'mdm', 'server', 'kamera', 'rollout'], hint: 'macht aus krummen Fischen gerade Stäbchen',
    extra: 'Eine Fabrik mit Kühlhäusern. Hast du eine eigene Software für Lager und Produktion, ist der Konzern dafür ein guter Kunde.',
    onsite: { techs: [2, 2], jobs: ['Etikettendrucker im Kühlhaus aufwärmen', 'Tablets an der Panierstraße tauschen', 'Fühler im Tiefkühllager vernetzen', 'Waage meldet nur noch Kabeljau', 'WLAN hinter drei Metern Eis'] } },
  { name: 'Pfeffersack Handelshaus', icon: '🌶️', d: ['speicher'], group: 'hafen', site: [[58, 116], [59, 116], [63, 117], [64, 117], [69, 112]], look: 'handel', cert: 'cloud', ref: 'grachten',
    services: ['archiv', 'dbmove', 'iaas', 'cloudmig', 'secaudit', 'workplace'], hint: 'handelt seit 400 Jahren, die Buchhaltung vermutlich auch',
    extra: 'Hier laufen noch Programme aus einer anderen Zeit. Gut für Firmen, die umziehen, archivieren und Altes flottmachen.',
    onsite: { jobs: ['Lochkarten aus dem Keller holen', 'Bildschirme im Kontor von 1623', 'Archiv im Dachspeicher verkabeln', 'Faxgerät würdevoll verabschieden', 'Server zwischen Zimt und Nelken umbauen'] } },
  // Raumhafen: steht schon als Kulisse auf der Karte (public/js/raumfahrt.js), hier wird er Kunde. lvl = eigene Firmenstufe, place = Ortsangabe
  { name: 'Space-Z', icon: '🚀', d: ['technologiepark'], place: 'Raumhafen', lvl: 65, scale: 6, group: 'raumhafen', site: [[-49, 13]], look: 'space', cert: 'security', ref: 'technologiepark', kritis: 'weltraum',
    services: ['startleit', 'antennen', 'bordnetz', 'notfallrz', 'zerotrust', 'soc'], hint: 'zählt rückwärts, auch bei deiner Frist',
    extra: 'Der anspruchsvollste Kunde von allen. Wer den Wartungsvertrag hat, dessen Farbe und Logo fliegen auf der Rakete mit.',
    onsite: { techs: [3, 4], hours: [5, 8], wait: 24, pay: 100, jobs: ['Kabelbaum an der Startrampe prüfen', 'Bildschirme in der Leitwarte tauschen', 'Antenne auf den Satelliten ausrichten', 'Funkloch in der Montagehalle stopfen', 'Countdown-Anzeige zählt wieder vorwärts'] } },
  // Funkelfurt: site 'frei' = freiester Platz im Stadtteil. sat = ab dieser Stimmung holt der Konzern Vergleichsangebote ein,
  // fcert = verlangtes Firmenzertifikat, evening = Einsätze kommen nur abends
  { name: 'Sparstrumpf Bank', icon: '🧦', d: ['innenstadt'], group: 'funkelfurt', site: 'frei', look: 'bank', cert: 'security', kritis: 'finanzen', sat: 80,
    services: ['secaudit', 'soc', 'zerotrust', 'archiv', 'workplace', 'notfallrz'], hint: 'legt dein Geld an, am liebsten unter die Matratze',
    extra: 'Hier wird alles zweimal geprüft. Die Bank wird schneller nervös als andere Konzerne, halte die Stimmung also besonders hoch.',
    onsite: { jobs: ['Geldautomat spricht nur noch Latein', 'Tresor will ein Update', 'Kontoauszugsdrucker entknoten', 'Kameras in der Schalterhalle tauschen', 'Beraterplätze mit neuer Technik ausstatten'] } },
  { name: 'Pillepalle Pharma', icon: '💊', d: ['technologiepark'], group: 'funkelfurt', site: 'frei', look: 'pharma', cert: 'praxis', fcert: 'dsgvo',
    services: ['dsgvo', 'server', 'archiv', 'rollout', 'iaas', 'secaudit'], hint: 'hat gegen alles etwas, außer gegen Papierkram',
    extra: 'Im Labor geht es um Rezepte und Patientendaten, deshalb zählt hier vor allem der Datenschutz.',
    onsite: { jobs: ['Laborrechner im Reinraum tauschen', 'Mikroskop ans Netz bringen', 'Etikettendrucker verwechselt Hustensaft', 'Kühlschrank für Impfstoffe überwachen', 'Bildschirm im Schutzanzug bedienen lernen'] } },
  { name: 'Dauerglotz Streaming', icon: '📺', d: ['technologiepark'], group: 'funkelfurt', site: 'frei', look: 'stream', cert: 'cloud',
    services: ['rz', 'iaas', 'cloudmig', 'netz', 'standleitung', 'notfallrz'], hint: 'fragt alle zwei Stunden, ob du noch da bist',
    extra: 'Abends schaut die ganze Stadt zu. Einsätze kommen deshalb zur besten Sendezeit und müssen schnell erledigt sein, werden aber gut bezahlt.',
    onsite: { evening: true, wait: 16, pay: 95, jobs: ['Serie hängt kurz vor dem Finale', 'Server schwitzt bei der neuen Staffel', 'Bild da, Ton im Urlaub', 'Leitung für den Filmabend verdoppeln', 'Klimaanlage im Rechnersaal retten'] } },
];

// Vor-Ort-Einsätze bei Konzernen: Wer einen Konzern wartet, muss regelmäßig mehrere Techniker hinschicken.
// rate = Einsätze pro Stunde und Konzernvertrag, techs/hours = Spannen je Einsatz (Arbeit = Leute × Stunden),
// wait = Spielstunden bis zur Frist, pay = € je Technikerstunde, minTech = so viele Techniker braucht man für den Vertrag
export const ONSITE = {
  rate: 0.016, techs: [2, 3], hours: [4, 7], wait: 30, again: 12, pay: 60, minTech: 3, urgent: 8, good: 6, miss: 14,
  jobs: ['Umzug einer ganzen Abteilung', 'neue Etage mit 80 Arbeitsplätzen', 'Netzwerkschränke im Neubau verkabeln', 'Hardwaretausch in der Filiale',
    'Besprechungsräume mit Konferenztechnik ausstatten', 'Inventur aller Geräte', 'neue Drucker in jedem Stockwerk', 'Notfallübung im Serverraum',
    'Messestand mit Technik ausrüsten', 'Vorstandsetage bekommt neue Laptops', 'WLAN-Ausleuchtung im Lager', 'Kassen in allen Filialen tauschen'],
};

// Leistungsbereiche für die Automatik: statt jeder einzelnen Leistung wählt man nur grob, worauf automatisch geboten wird
export const AREAS = {
  support: { name: 'Support und Wartung', icon: '🛟', services: ['stoerung', 'wartung'] },
  arbeitsplatz: { name: 'Arbeitsplatz, Telefonie und Modern Work', icon: '💻', services: ['arbeitsplatz', 'hwtausch', 'm365', 'os', 'mdm', 'video', 'workplace', 'rollout', 'telefon', 'headsets', 'kasse', 'stadionkasse', 'ticketscan', 'checkin', 'fids', 'zooticket', 'parkticket', 'fotopoint', 'tierpflege', 'ki', 'buergeramt', 'eakte'] },
  netz: { name: 'Netzwerk und Infrastruktur', icon: '🌐', services: ['netz', 'gastwlan', 'standorte', 'server', 'nas', 'rz', 'stadionwlan', 'videowand', 'presse', 'terminalwlan', 'gepaeck', 'towerleitung', 'zoowlan', 'gehegecam', 'parkwlan', 'wartezeit', 'ratsnetz', 'inselwlan', 'antennen'] },
  isp: { name: 'Internet und Glasfaser', icon: '📡', services: ['glasfaser', 'internet', 'hausnetz', 'richtfunk', 'standleitung', 'glasfaserring'] },
  security: { name: 'Security', icon: '🛡️', services: ['security', 'mfa', 'passwort', 'soc', 'secaudit', 'notfall', 'kamera', 'zerotrust', 'wahl', 'leitstelle', 'zaun', 'fahrnetz', 'startleit', 'bordnetz'] },
  cloud: { name: 'Cloud und Datensicherung', icon: '☁️', services: ['iaas', 'cloudmig', 'backup', 'archiv', 'notfallrz'] },
  druck: { name: 'Drucken', icon: '🖨️', services: ['drucker', 'proddruck'] },
  beratung: { name: 'Schulungen und Beratung', icon: '🎓', services: ['digital', 'dsgvo', 'kurs365', 'kursphish', 'kursdsgvo', 'kursazubi', 'kursdatev', 'kurstafel', 'kurski'] },
  branche: { name: 'Branchen-IT (Kanzlei, Schule, Praxis)', icon: '🏫', services: ['datev', 'praxis', 'tafeln', 'schulnetz'] },
  software: { name: 'Softwareentwicklung', icon: '🧑‍💻', services: ['web', 'webshop', 'flow', 'api', 'app', 'portal', 'newsletter', 'oldprog', 'booking', 'barrierefrei', 'dbmove', 'schulapp', 'dashboard', 'intranet', 'maschinen'] },
};
// Spezialisierung: ein Schwerpunkt (strong = Leistungsbereiche oben), bewusst leicht gehalten.
// bid = kleiner Vorteil in der Angebotswertung (etwa so viel wie jemand im Vertrieb, kleiner als der Zufall bei jeder Anfrage),
// work = Projekte im Schwerpunkt etwas schneller. Keine Nachteile in anderen Bereichen, damit alle weiter überall gegeneinander bieten.
// Spieler sehen nur die Texte, nie die Zahlen. Erste Wahl kostenlos, ein Wechsel kostet Geld und geht erst nach einer Sperrfrist.
export const SPEC = { lvl: 30, bid: 0.02, work: 1.1, switchPrice: 25000, switchCool: 336 };
export const SPECS = {
  security: {
    name: 'Security-Spezialist', icon: '🛡️', strong: ['security'],
    text: 'Firewalls, Zugänge, Angriffe abwehren: Wenn es brennt, ruft man euch.',
    plus: 'Etwas bessere Chancen bei Security-Aufträgen, und dein Team erledigt sie etwas schneller.',
  },
  msp: {
    name: 'Managed Service Provider', icon: '🛟', strong: ['support', 'cloud'],
    text: 'Ihr betreut Kunden dauerhaft, statt von Projekt zu Projekt zu springen.',
    plus: 'Etwas bessere Chancen bei Support, Cloud und Datensicherung, und dein Team erledigt die Arbeit dort etwas schneller.',
  },
  software: {
    name: 'Softwarehaus', icon: '🧑‍💻', strong: ['software'],
    text: 'Webseiten, Apps, Schnittstellen und eigene Produkte: Ihr schreibt Code statt Kabel zu ziehen.',
    plus: 'Etwas bessere Chancen bei Software-Aufträgen, und dein Team erledigt sie etwas schneller.',
  },
  systemhaus: {
    name: 'Systemhaus', icon: '🖥️', strong: ['arbeitsplatz', 'netz', 'druck'],
    text: 'Hardware liefern, Netze bauen, Arbeitsplätze einrichten: das klassische Handwerk der IT.',
    plus: 'Etwas bessere Chancen bei Arbeitsplätzen, Netzwerk und Druckern, und dein Team erledigt die Arbeit dort etwas schneller.',
  },
  isp: {
    name: 'Internetanbieter', icon: '📡', strong: ['isp'],
    text: 'Leitungen legen, Häuser anschließen, Dörfer ans Netz holen: Ohne euch bleibt der Bildschirm leer.',
    plus: 'Etwas bessere Chancen bei Internet und Glasfaser, dein Team erledigt die Aufträge dort etwas schneller, und deine Leitungen in die Dörfer sind früher fertig.',
  },
};
export const AREA_OF = Object.fromEntries(Object.entries(AREAS).flatMap(([a, x]) => x.services.map((s) => [s, a])));
