// Grundstücke für Firmen: Die Stadt weist neue aus, bevor in einem Stadtteil keins mehr frei ist. So findet jede Firma Platz,
// auch wenn sie erst spät dazukommt.
import { DISTRICTS } from '../data.js';
import { freePlotList, atPort, worldLog } from './core.js';
import { freeLot } from './customers.js';

const RESERVE = { dorf: 2 }; // im Dorf starten neue Firmen, dort liegen immer zwei bereit, sonst eins
const RETRY = 24; // Spielstunden bis zum nächsten Versuch, wenn ein Stadtteil wirklich voll ist
const TIGHT = [0, 1, 2]; // erst mit viel Abstand suchen, dann enger

// Freier Bauplatz im Stadtteil: am liebsten mit Abstand zu den Nachbarn, sonst dichter. null = kein Platz mehr
export function findLot(W, d) {
  for (const t of TIGHT) { if (t > 1 && !atPort({ d })) break; const lot = freeLot(W, d, t); if (lot) return lot; }
  return null;
}
// Bäume weichen, wenn gebaut wird
export const clearTrees = (W, [x, y]) => { if (W.map.trees) W.map.trees = W.map.trees.filter(([a, b]) => Math.round(a) !== x || Math.round(b) !== y); };

// Neues Grundstück ausweisen
export function openPlot(W, d) {
  const lot = findLot(W, d);
  if (!lot) return null;
  const p = { x: lot[0], y: lot[1], d };
  W.plots.push(p); clearTrees(W, lot);
  return p;
}
// Läuft mit der Welt: In jedem Stadtteil bleibt mindestens ein Grundstück frei
export function stepPlots(W) {
  const free = {}, fresh = [];
  for (const p of freePlotList(W)) free[p.d] = (free[p.d] || 0) + 1;
  for (const d of Object.keys(DISTRICTS)) {
    if (d === 'doerfer' || (W.plotWait?.[d] || 0) > W.t) continue;
    for (let n = free[d] || 0; n < (RESERVE[d] || 1); n++) {
      if (openPlot(W, d)) { if (!fresh.includes(d)) fresh.push(d); continue; }
      (W.plotWait ||= {})[d] = W.t + RETRY; break;
    }
  }
  if (!fresh.length) return;
  const names = fresh.map((d) => DISTRICTS[d].name), last = names.pop();
  worldLog(W, `🏗️ Die Stadt schafft Platz für Firmen: Neue Grundstücke gibt es jetzt hier: ${names.length ? `${names.join(', ')} und ` : ''}${last}.`);
}
