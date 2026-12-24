// Die Spielwelt: Zustand, Simulation (läuft serverseitig weiter) und Spieleraktionen.
// Der Zustand ist ein reines JSON-Objekt, damit er sich einfach in PostgreSQL sichern lässt.
// Die Logik steckt in world/ (nach Themen aufgeteilt), hier wird nur die Schnittstelle nach außen gebündelt.
//   core       Welt anlegen, Firmen, Hilfsfunktionen, Sperren und Preise
//   market     Wartungsverträge, Anfragen, Angebote und Vergabe
//   staff      Projekte und Mitarbeiter
//   capacity   Vorschau beim Bieten, ob das Team den Auftrag rechtzeitig schafft
//   boss       Chefsachen und Hausbank
//   company    Takt einer Firma und Servicedesk
//   customers  Kunden wachsen, ziehen um, fusionieren, gehen pleite
//   sim        Großaufträge, Weltschritt und Takt
//   actions    alle Aktionen der Spieler
//   view       was Spieler, Rangliste und Infoscreen sehen
export {
  GameError, cleanName, WORLD_VERSION, createWorld, freePlotList, knownSkill, addCompany, removeCompany, setBots, autoBidMax, autoBidCap,
  hasCert, kritisOf, hasIso, maxStaff, value, monthOf, lockReason, marketFee, announce, openAnnounces, unannounce, renameFirm, removeFirmLogo, grantMoney, currentEvent, seasonsAt,
} from './world/core.js';
export { msFee, interestText, moodOf, priceFeel, archRival, materialCost, careText } from './world/market.js';
export { REACTIONS, creditLimit } from './world/boss.js';
export { TICKET_HOUR } from './world/company.js';
export { advance, tick } from './world/sim.js';
export { act } from './world/actions.js';
export { testAction } from './world/tester.js';
export { ranking, view, financeView, tvView, CARE_KINDS, catalog, adminInsight } from './world/view.js';
