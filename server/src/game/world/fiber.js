// Dörfer im Umland: Erst wenn eine Firma die Glasfaserleitung dorthin gelegt hat, fragen dort Betriebe an. Eine Leitung je Dorf,
// offen für alle Firmen. Wer sie gelegt hat, bekommt dafür jeden Tag Netzentgelt.
import { FIBER, FIRM_CERTS, DISTRICTS } from '../data.js';
import { VILLAGES, villageOf } from '../../../public/js/dorf-karte.js';
import { book } from '../finance.js';
import { eur, fcOn, baseFor, clog, chron, news, worldLog, pop, atVillage } from './core.js';
import { newBusiness } from './customers.js';

export const fiberCost = (v) => FIBER.base + FIBER.field * v.len;
export const fiberHours = (C, v) => Math.round((FIBER.hours + FIBER.fieldHours * v.len) * (C?.spec === 'isp' ? FIBER.fast : 1));
export const fiberIncome = (W, C) => Object.values(W.fiber || {}).filter((F) => F.done && F.co === C.id).length * FIBER.fee;
// Kleiner Vorteil bei Kunden in Dörfern, die am eigenen Netz hängen (verdeckt)
export const fiberBid = (W, C, cu) => (cu.v && W.fiber?.[cu.v]?.done && W.fiber[cu.v].co === C.id ? FIBER.bid : 0);

// Anfahrt in Spielstunden, nur in die Dörfer: je weiter das Dorf vom Firmensitz liegt, desto länger
export function driveHours(C, cu) {
  if (!C || !cu || !atVillage(cu)) return 0;
  const [x, y] = baseFor(C, cu);
  return Math.min(3, Math.max(1, Math.round(Math.hypot(cu.x - x, cu.y - y) / 20) / 2));
}

// Betriebe in allen Dörfern anlegen, einmal je Welt. Bis zur Leitung fragt dort niemand an.
export function addVillages(W) {
  W.villages = true; W.fiber ||= {};
  const surnames = new Set(W.customers.map((c) => c.name.split(' ').pop()));
  for (const v of VILLAGES) {
    const more = { names: [], surnames }; // im selben Dorf keine Branche doppelt
    for (const [x, y] of v.lots) if (!W.customers.some((c) => c.x === x && c.y === y)) W.customers.push({ ...newBusiness(W, 'doerfer', x, y, more), v: v.id });
  }
}

export function fiberBlock(C, W, v) {
  const A = FIRM_CERTS.isp, F = W.fiber?.[v.id];
  if (F?.done) return `${v.name} ist schon am Netz.`;
  if (F) return `Nach ${v.name} wird schon eine Leitung gelegt.`;
  if (C.lvl < FIBER.lvl) return `Leitungen verlegen kannst du ab Stufe ${FIBER.lvl}.`;
  if (!fcOn(C, 'isp')) return `Dafür braucht deine Firma das Firmenzertifikat ${A.name}.`;
  if (Object.values(W.fiber || {}).some((x) => !x.done && x.co === C.id)) return 'Dein Bautrupp ist noch unterwegs. Erst die eine Leitung, dann die nächste.';
  return '';
}
export function layFiber(C, W, id, GameError) {
  const v = villageOf(String(id));
  if (!v) throw new GameError('Dieses Dorf gibt es nicht.');
  const why = fiberBlock(C, W, v), cost = fiberCost(v), hours = fiberHours(C, v);
  if (why) throw new GameError(why);
  if (C.cash < cost) throw new GameError(`Die Leitung nach ${v.name} kostet ${eur(cost)}.`);
  book(C, 'ausb', -cost);
  (W.fiber ||= {})[v.id] = { co: C.id, start: W.t, end: W.t + hours, paid: cost };
  clog(C, W, `Der Bautrupp rollt: Glasfaser nach ${v.name} (${eur(cost)}, etwa ${hours} Spielstunden). Auf der Karte siehst du die Leitung wachsen.`, 'ok');
  pop(W, v.gate[0], v.gate[1], 'build', 'Glasfaser', C);
  return `Leitung nach ${v.name} wird gelegt`;
}

export function stepFiber(W, h) {
  for (const [id, F] of Object.entries(W.fiber || {})) {
    const C = W.companies[F.co], v = villageOf(id);
    if (F.done) { if (C) { const x = (FIBER.fee / 24) * h; book(C, 'netz', x); C.earned += x; } continue; }
    if (!C || !v) { delete W.fiber[id]; continue; }
    if (W.t < F.end) continue;
    F.done = true;
    clog(C, W, `${v.name} ist am Netz! Ab jetzt fragen dort Höfe, Praxen und Betriebe an, und du bekommst jeden Tag Netzentgelt.`, 'ok');
    chron(C, W, '🌐', `Glasfaser nach ${v.name} gelegt`);
    news(W, 'fiber', { f: C.name, v: v.name });
    worldLog(W, `🌐 ${v.name} hat Glasfaser, gelegt von ${C.name}. Ab Stufe ${DISTRICTS.doerfer.lvl} bekommt ihr dort Aufträge.`);
    pop(W, Math.round(v.x), Math.round(v.y), 'party', 'Am Netz!', C);
  }
}
// Verlässt eine Firma die Stadt, bleiben fertige Leitungen liegen, angefangene verschwinden
export function dropFiber(W, id) {
  for (const [k, F] of Object.entries(W.fiber || {})) if (F.co === id) { if (F.done) F.co = null; else delete W.fiber[k]; }
}
export const fiberView = (W, C) => VILLAGES.map((v) => {
  const F = W.fiber?.[v.id];
  return { id: v.id, name: v.name, x: v.x, y: v.y, state: F?.done ? 'done' : F ? 'build' : 'open', co: F?.co ?? null, start: F && !F.done ? F.start : null, end: F && !F.done ? F.end : null,
    ...(C && !F ? { cost: fiberCost(v), hours: fiberHours(C, v), block: fiberBlock(C, W, v) } : {}), drive: C ? driveHours(C, { d: 'doerfer', x: v.x, y: v.y }) : null, n: W.customers.filter((c) => c.v === v.id).length };
});
