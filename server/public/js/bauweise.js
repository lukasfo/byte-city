/*
 * Byte City – Maßstab für alle Gebäude auf der Karte. Die Regeln mit Beispielen stehen in docs/BAUWEISE.md, test/bauweise.test.js
 * prüft sie. Wer irgendwo ein Haus aufstellt, nimmt HAUS als Größe und nie eine eigene Zahl.
 */
export const HAUS = 1.3; // so viele Kartenfelder ist eine Einheit im Bauplan eines Hauses groß
// Grenzen für Baupläne, in Einheiten des Bauplans
export const MASS = { breite: .77, tuer: [.12, .18], stock: [.15, .2] };
