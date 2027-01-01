// Der Weg durch die 100 Firmenstufen: was auf welcher Stufe dazukommt. Wird aus den Stufen (lvl) in data.js
// zusammengesucht, damit Anzeige, Aufstiegsmeldung und Spielregeln nie auseinanderlaufen.
import {
  LEVELS, MAX_LVL, rank, SERVICES, MANAGED, DISTRICTS, FIRM_CERTS, ROOMS, BUILDINGS, SALES_OFFICE, SOFT, EXTRAS, RZ, CITYHALL, LANDMARKS,
  HACKS, TEMP, AZUBI, SPEC, FIBER, BRANCH, POST, FAME, VENUES, STADIUM, AIRPORT, OPEN,
} from './data.js';

let path = null;
// Je Stufe: { name (nur bei neuem Namen), need, items: [{ icon, name, big }], jobs: [{ name, soft }] }
export function levelPath() {
  if (path) return path;
  path = LEVELS.slice(1).map((l, i) => ({ lvl: i + 1, ...(!i || rank(i + 1) > rank(i) ? { name: l.name } : {}), need: l.need || '', items: [], jobs: [] }));
  const add = (lvl, icon, name, big) => { path[lvl - 1].items.push({ icon, name, ...(big ? { big: true } : {}) }); };
  BUILDINGS.forEach((b) => b && add(b.lvl, '🏢', b.name, true));
  for (const [k, d] of Object.entries(DISTRICTS)) add(d.lvl, k === 'doerfer' ? '🏡' : '📍', k === 'doerfer' ? 'Kunden in den Dörfern' : `Stadtteil ${d.name}`);
  add(OPEN.stadium, STADIUM.icon, `${STADIUM.name} als Kunde`);
  add(OPEN.airport, AIRPORT.icon, `${AIRPORT.name} als Kunde`);
  for (const v of Object.values(VENUES)) add(v.lvl, v.icon, `${v.name} als Kunde`);
  add(CITYHALL.lvl, CITYHALL.icon, 'Öffentliche Ausschreibungen im Rathaus');
  add(OPEN.mini, '📋', 'Sammelaufträge');
  add(OPEN.big, '📋', 'Großaufträge');
  add(OPEN.corp, '👑', 'Konzerne als Kunden');
  SALES_OFFICE.forEach((s) => s && add(s.lvl, '💼', s.name));
  SOFT.forEach((s) => s && add(s.lvl, '🧑‍💻', s.name, true));
  for (const r of Object.values(ROOMS)) add(r.lvl, '🛋️', r.name);
  add(OPEN.rumors, '👂', 'Flurfunk: Leute der Konkurrenz abwerben');
  add(TEMP.lvl, '🧰', 'Zeitarbeit');
  add(TEMP.two, '🧰', 'Zweite Leihkraft');
  add(AZUBI.three, '🎒', 'Dritter Azubi');
  add(SPEC.lvl, '🎯', 'Spezialisierung');
  BRANCH.at.forEach((l, i) => add(l, '📍', `${i + 1}. Niederlassung`));
  POST.at.forEach((l, i) => add(l, '🚐', i ? `${i + 1}. Stützpunkt auf dem Land` : 'Stützpunkt auf dem Land'));
  for (const m of Object.values(MANAGED)) add(m.lvl, m.icon, m.name);
  for (const c of Object.values(FIRM_CERTS)) add(c.lvl, c.icon, `Firmenzertifikat ${c.name}`);
  add(FIBER.rent.lvl, '📡', 'Glasfasernetze in den Dörfern mitnutzen');
  add(FIBER.lvl, '🌐', 'Glasfaser in die Dörfer legen');
  for (const [l, n] of FIBER.own.slice(1)) add(l, '🌐', `${n} eigene Glasfasernetze`);
  for (const h of Object.values(HACKS)) add(h.lvl, '🕶️', `Hackerangriff: ${h.name}`);
  add(RZ.lvl, '🗄️', `Eigenes ${RZ.name}`, true);
  for (const x of Object.values(EXTRAS)) add(x.lvl, x.icon, x.name);
  for (const [k, x] of Object.entries(LANDMARKS)) add(SERVICES[k].lvl, x.icon, `Wahrzeichen ${x.name}`, true);
  add(FAME.from, '⭐', 'Guter Name: Kunden zahlen für Projekte mehr, mit jeder Stufe etwas');
  add(OPEN.ai, '🤖', 'KI-Labor', true);
  for (let l = OPEN.ai; l <= MAX_LVL; l++) add(l, '🗄️', `GPU-Ausbau ${l - OPEN.ai + 1}`);
  for (const s of Object.values(SERVICES)) if (!s.contract) path[s.lvl - 1].jobs.push({ name: s.name, ...(s.soft ? { soft: true } : {}) });
  return path;
}
