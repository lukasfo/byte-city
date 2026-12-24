// Bleibt ein Kunde bei seinem Wartungsdienstleister, wenn eine andere Firma dort einen Auftrag erledigt? Und was passiert mit
// den Diensten, wenn er wechselt. Beides steht hier, damit Auftrag, Vergleichsangebot und Abwerben gleich funktionieren.
import { STAY, MANAGED, isNewbie } from '../data.js';
import { rnd, clamp } from './core.js';
import { catchUpOf, CATCH_UP } from './boss.js';

// Komplettkunden bleiben, solange sie nicht unzufrieden sind. Andere bleiben umso eher, je zufriedener sie sind.
// Kleinen Spielerfirmen neben einer viel größeren geben Kunden öfter eine Chance, sonst blieben in einer alten Stadt keine Verträge für sie übrig.
// Firmen unter Stufe 20 gewinnen den Kunden wie immer, sonst kämen sie kaum an ihre ersten Verträge.
export function stayChance(W, C, ct) {
  if (!ct || ct.co === C.id || !W.companies[ct.co]) return 0;
  if (ct.full) return ct.sat >= STAY.fullSat ? 1 : 0;
  return isNewbie(C) ? 0 : clamp((ct.sat - STAY.from) / (STAY.top - STAY.from), 0, 1) * STAY.max * (1 - (STAY.small * catchUpOf(C)) / CATCH_UP.max);
}
export const stays = (W, C, ct) => rnd() < stayChance(W, C, ct);

// Vertrag wechselt weg von H: Dienste, die schon vorher liefen, kündigt der Kunde oft gleich mit. Gibt deren Namen zurück.
export function dropServices(W, cu, H) {
  const m = W.managed?.[cu.id] || {}, lost = [];
  for (const [s, x] of Object.entries(m)) {
    if (x.co !== H.id) continue;
    x.chk = true; // entschieden, stepManaged würfelt nicht noch einmal
    if (rnd() >= STAY.drop) continue;
    delete m[s]; (W.msLost ||= {})[`${cu.id}:${s}:${H.id}`] = W.t + 168;
    lost.push(MANAGED[s].name);
  }
  return lost;
}
export const listText = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} und ${l.at(-1)}`);
export const lostText = (l) => (l.length ? ` ${l.length === 1 ? 'Weg ist' : 'Weg sind'} damit auch: ${listText(l)}.` : '');
