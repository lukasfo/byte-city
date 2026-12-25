// 2.0.2: GPUs, Trainingsracks und Forschung kosten viel weniger und bringen viel weniger ein.
// Wer vorher zum alten Preis gekauft hat, bekommt einmalig den Unterschied zurück, aber nur, was die KI nicht schon
// eingespielt hat. Sonst lägen Firmen mit früher KI durch die Erstattung uneinholbar vorn.
import { book } from '../finance.js';
import { stages } from './compute.js';
import { LAB } from './lab.js';
import { clog, eur } from './core.js';

const SPENT = 1 / 60; // so viel kosten Modelle und Weiterbildungen jetzt im Vergleich zu früher
const OLD_RACKS = [15000000, 25000000, 40000000, 65000000, 100000000, 150000000];
const sum = (list, n) => list.slice(0, n).reduce((a, b) => a + b, 0);
// Früherer Gesamtpreis der ersten n GPU-Stufen
const oldCapital = (n) => Array.from({ length: n }, (_, i) => (100 + i ** 2) * 100000).reduce((a, b) => a + b, 0);

// Was die KI bisher nach Betriebskosten verdient hat (das Finanzbuch reicht 60 Spieltage zurück, länger gibt es die KI nicht)
const aiProfit = (C) => Math.max(0, [...(C.fin?.days || []).map(([, d]) => d), C.fin?.cur || {}].reduce((a, d) => a + (d.ki || 0) + (d.kibetrieb || 0), 0));

export function rebalanceAi(C, W) {
  const z = C.rz, l = z?.lab;
  if (!z) return 0;
  const gpus = (z.aiLevel || 0) + (z.aiBuild ? 1 : 0), racks = (l?.racks || 0) + (l?.rackBuild ? 1 : 0);
  if (!gpus && !l) return 0;
  let back = oldCapital(gpus) - stages[gpus].capital + sum(OLD_RACKS, racks) - sum(LAB.racks, racks);
  // Die Reserve kostet 60 % der Hardware, egal ob sie vorher oder nachher dazukam
  if (z.mirror || z.mirrorBuild) back *= 1.6;
  if (l) {
    if (l.racks) l.rackCapital = sum(LAB.racks, l.racks);
    for (const p of [...l.models, ...(l.project ? [l.project] : [])]) {
      const now = Math.round((p.spent || 0) * SPENT);
      back += (p.spent || 0) - now;
      p.spent = now;
    }
    if (l.incident) l.incident.price = Math.round(l.incident.price * SPENT);
  }
  if (z.outage?.fee) z.outage.fee = Math.round(z.outage.fee * SPENT);
  back = Math.max(0, Math.round(back - aiProfit(C)));
  if (!back) {
    clog(C, W, '🗄️ KI-Hardware und Forschung sind viel günstiger geworden, dafür bringt die KI weniger ein. Deine alten Käufe hat die KI schon selbst wieder eingespielt.', 'ok');
    return 0;
  }
  // Kein Gewinn: Auf die Erstattung fällt keine Gewerbesteuer an
  book(C, 'amt', back);
  clog(C, W, `🗄️ KI-Hardware und Forschung sind viel günstiger geworden, dafür bringt die KI weniger ein. Was deine alten Käufe zu viel gekostet und noch nicht eingespielt haben, bekommst du zurück: ${eur(back)}.`, 'ok');
  return back;
}
