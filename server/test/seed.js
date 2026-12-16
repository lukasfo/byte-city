// Feste Zufallszahlen für die Tests: Viele Spielregeln würfeln (Math.random). Ohne festen Startwert schlagen
// Tests, die Wahrscheinlichkeiten prüfen, ab und zu zufällig fehl. Wird vor allen Tests geladen (npm test).
// Anderen Startwert ausprobieren: TEST_SEED=123 npm test
let s = Number(process.env.TEST_SEED || 20261216) >>> 0;
Math.random = () => {
  s = (s + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
