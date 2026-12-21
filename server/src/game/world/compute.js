// Eigene KI im Rechenzentrum. Alle Beträge gelten pro Spieltag.
// Eine Leistungseinheit verarbeitet 1.000 Anfragen, der Absatz ist garantiert.
const stages = [{ level: 0, requests: 0, revenue: 0, cost: 0, capital: 0 }];
for (let level = 1; level <= 30; level++) {
  const prev = stages[level - 1];
  const units = 100 + (level - 1) ** 2;
  const price = units * 100000;
  stages.push({
    level, price, required: 8 + Math.floor((level - 1) / 10),
    hours: 24 + 4 * (level - 1),
    capital: prev.capital + price,
    requests: prev.requests + units * 1000,
    revenue: prev.revenue + units * 2500,
    cost: prev.cost + units * 500,
  });
}

export function compute(C) {
  return stages[C.rz && !C.rz.until ? C.rz.aiLevel || 0 : 0] || stages[0];
}

export function computeView(C) {
  const current = compute(C);
  return { current, next: stages[current.level + 1] || null, max: stages.length - 1, build: C.rz?.aiBuild || null };
}
