// Finanzbuch der Spielerfirmen: jede Geldbewegung bekommt eine Kategorie.
// Gespeichert wird wenig: Tagessummen der letzten 60 Spieltage und ein Kontostand-Verlauf der letzten 7 Spieltage.

export const FIN_DAYS = 60; // Tagessummen
const PT_EVERY = 3; // Spielstunden zwischen zwei Verlaufspunkten
const PT_MAX = 56; // 7 Spieltage

// Bucht einen Betrag (positiv = Einnahme, negativ = Ausgabe) und verändert den Kontostand
export function book(C, cat, amount) {
  if (!Number.isFinite(amount) || !amount) return;
  C.cash += amount;
  if (C.bot) return;
  const f = (C.fin ||= { day: null, cur: {}, days: [], pts: [] });
  f.cur[cat] = (f.cur[cat] || 0) + amount;
}

const round = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v)]).filter(([, v]) => v));

// Einmal pro Simulationsschritt: Tag abschließen und Verlaufspunkt setzen
export function noteFin(C, W, value) {
  if (C.bot) return;
  const f = (C.fin ||= { day: null, cur: {}, days: [], pts: [] });
  const day = Math.floor(W.t / 24);
  if (f.day == null) f.day = day;
  if (day !== f.day) {
    f.days.push([f.day, round(f.cur), Math.round(C.cash), value(C, W)]);
    if (f.days.length > FIN_DAYS) f.days.splice(0, f.days.length - FIN_DAYS);
    f.cur = {}; f.day = day;
  }
  const last = f.pts[f.pts.length - 1];
  if (!last || W.t - last[0] >= PT_EVERY) {
    f.pts.push([Math.round(W.t * 10) / 10, Math.round(C.cash), value(C, W)]);
    if (f.pts.length > PT_MAX) f.pts.splice(0, f.pts.length - PT_MAX);
  }
}

export function finHistory(C) {
  const f = C.fin || { day: null, cur: {}, days: [], pts: [] };
  return { day: f.day, cur: round(f.cur), days: f.days.slice(-30), long: f.days.map(([d, , c, v]) => [d, c, v]), pts: f.pts };
}
