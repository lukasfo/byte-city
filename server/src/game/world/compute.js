import { RZ } from '../data.js';
// Eigene KI im Rechenzentrum. Alle Beträge gelten pro Spieltag.
// Eine Leistungseinheit verarbeitet 1.000 Anfragen, der Absatz ist garantiert.
// Die Einnahmen wachsen bewusst viel langsamer als die Leistung: KI ist ein Nebengeschäft, das Hauptgeschäft
// bleiben Projekte, Wartung und Managed Services.
export const stages = [{ level: 0, requests: 0, revenue: 0, cost: 0, capital: 0 }];
for (let level = 1; level <= 30; level++) {
  const prev = stages[level - 1];
  const units = 100 + (level - 1) ** 2;
  const price = 120000 + 8000 * (level - 1);
  const income = 1400 + 5 * (level - 1);
  stages.push({
    level, price, required: 8 + Math.floor((level - 1) / 10),
    hours: 24 + 4 * (level - 1),
    capital: prev.capital + price,
    requests: prev.requests + units * 1000,
    revenue: prev.revenue + income,
    cost: prev.cost + income / 5,
  });
}

export const hardware = C => stages[C.rz && !C.rz.until ? C.rz.aiLevel || 0 : 0] || stages[0];
export const activeModel = C => {
  const l = C.rz?.lab;
  return l?.active ? l.models.find(m => m.id === l.active) : null;
};
// Alte Modelle haben nur ihr Hauptfach. Zusatzfächer haben eigene, verdeckte Testwerte.
export const skillFor = (m, field) => m?.field === field ? m : m?.skills?.[field];
// Auch bei sehr hohen Stufen bleibt jeder weitere Fortschritt wirksam.
export const experience = skill => Math.log2(skill.rank || 1);
export const learnedFields = m => [m.field, ...Object.keys(m.skills || {})];
export const trainingFactor = C => (1 + modelBonus(C, 'research')) * (C.rz?.lab?.perk?.kind === 'training' ? 1.3 : 1);
export const trainingPower = (C, share) => C.rz?.outage ? 0 : (hardware(C).requests / 1000 * share / 100 + (C.rz?.lab?.racks || 0) * 250) * trainingFactor(C);
export const rackCapital = C => C.rz?.lab?.rackCapital || 0;

export const mirrorCost = C => Math.round((RZ.price + hardware(C).capital + rackCapital(C)) * .6);
export const equipmentPrice = (C, price) => C.rz?.mirror ? Math.round(price * 1.6) : price;

// Grobe Leistungsklassen, keine Rückrechnung der eigentlichen Modellwerte aus dem Umsatz.
const band = v => v >= 75 ? 2 : v >= 54 ? 1 : 0;
export function modelBonus(C, field) {
  const skill = skillFor(activeModel(C), field);
  if (C.rz?.outage || !skill) return 0;
  const depth = experience(skill);
  return (.05 + .025 * band(skill.quality) + .025 * band(skill.trust) + .25 * depth / (depth + 12)) * (C.rz.lab.channel === 'team' ? 2 : 1);
}
function service(C, base, share) {
  const l = C.rz?.lab, m = activeModel(C);
  const z = C.rz;
  if (!base.level || (!l && !z?.mirror && !z?.outage && !z?.mode)) return base;
  let volume = 1 - share / 100, price = 1, cost = 1;
  if (m) {
    const speed = band(m.speed), quality = band(m.quality), trust = band(m.trust);
    cost = ({ small: .8, mid: 1, large: 1.35 })[m.size] * (1 - modelBonus(C, 'edge'));
    if (l.boostUntil) volume *= 1.18;
    volume *= 1 + modelBonus(C, 'voice');
    if (l.channel === 'business') {
      volume *= .65;
      price = (1.25 + .16 * quality + .22 * trust) * (1 + modelBonus(C, 'translate'));
      // Große Modelle erzielen einen Aufpreis nur bei präzisen, verlässlichen Antworten.
      if (m.size === 'large' && quality && trust) price *= 1 + .06 * (quality + trust);
    } else {
      volume *= .86 + .15 * speed;
      price = 1 + .055 * quality;
      if (l.channel === 'team') volume *= .8;
    }
  }
  if (l?.perk?.kind === 'energy') cost *= .75;
  if (z?.mirror) { price *= 1.12; cost *= 1.10; }
  if (z?.outage) volume = 0;
  else if (z?.mode === 'safe') volume *= .985;
  else if (z?.mode === 'peak') { volume *= 1.04; cost *= 1.08; }
  return { ...base, price: equipmentPrice(C, base.price), requests: Math.round(base.requests * volume), revenue: Math.round(base.revenue * volume * price), cost: Math.round(base.cost * cost) };
}
export function allocation(C) {
  const p = C.rz?.lab?.project;
  return p && p.phase < 3 && p.event == null ? p.share : 0;
}
export function compute(C) {
  return service(C, hardware(C), allocation(C));
}
export function computeView(C) {
  const base = hardware(C), next = stages[base.level + 1], share = allocation(C);
  return { current: compute(C), next: next && !C.rz?.mirrorBuild && !C.rz?.outage ? service(C, next, share) : null, max: stages.length - 1, build: C.rz?.aiBuild || null,
    power: C.rz?.outage ? 0 : base.requests / 1000, researchFactor: trainingFactor(C), dedicated: trainingPower(C, 0), share, full: service(C, base, 0).revenue };
}
