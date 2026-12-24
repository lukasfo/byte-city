// Spezialisierung: ab Stufe SPEC.lvl wählt jede Firma einen Schwerpunkt (siehe SPECS in data.js).
// Bewusst leicht: ein kleiner Vorteil in der Angebotswertung und etwas schnellere Projekte im Schwerpunkt.
// Keine Nachteile in anderen Bereichen und keine weiteren Sonderwerte, damit Wettbewerb und Balancing bleiben, wie sie sind.
import { SPEC, SPECS, AREA_OF } from '../data.js';

export const specOf = (C) => (C && Object.hasOwn(SPECS, C.spec || '') ? SPECS[C.spec] : null);
const strong = (C, s) => !!specOf(C)?.strong.includes(AREA_OF[s]);
// Kleiner Vorteil in der Angebotswertung für Leistungen im Schwerpunkt
export const specBid = (C, s) => (strong(C, s) ? SPEC.bid : 0);
// Arbeitstempo bei Projekten: im Schwerpunkt etwas schneller
export const specWork = (C, s) => (strong(C, s) ? SPEC.work : 1);
// Wann wieder gewechselt werden darf (null = erste Wahl)
export const specNext = (C) => (specOf(C) && C.specAt != null ? C.specAt + SPEC.switchCool : null);

// Computer-Firmen wählen ab derselben Stufe selbst, fest nach ihrer Nummer verteilt, damit die Stadt gemischt bleibt
export function botSpec(C) {
  if (!C.bot || C.spec || C.lvl < SPEC.lvl) return;
  const keys = Object.keys(SPECS);
  let h = 0;
  for (const ch of String(C.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  C.spec = keys[h % keys.length];
}
