// Erfolge: Abzeichen für Meilensteine und Wochentitel ("Umsatzkönig", "Kundenliebling", ...).
// Eine Spielwoche hat 168 Spielstunden (bei Tempo "Normal" also eine echte Woche).
// Alles ist locker formuliert und ohne exakte Prozentwerte.

export const WEEK = 168;

// ---------- Firmenprofil: Logo ----------
export const LOGO_SYMBOLS = ['chip', 'cloud', 'bolt', 'shield', 'rocket', 'gear', 'wifi', 'server', 'star', 'leaf', 'wave', 'heart', 'key', 'cube', 'globe', 'crown'];
export const LOGO_SHAPES = ['circle', 'square', 'hex', 'shield'];
export const SLOGAN_MAX = 40;
// Eigenes Bild statt Symbol: Im Logo steht dann der Hash des hochgeladenen Bildes (img). Symbol und Form bleiben gespeichert,
// die Form rahmt das Bild ein, das Symbol kommt zurück, wenn das Bild wieder entfernt wird.
const IMG = /^[0-9a-f]{32}$/;
export function logoBase(logo) {
  return { sym: LOGO_SYMBOLS.includes(logo?.sym) ? logo.sym : 'chip', shape: LOGO_SHAPES.includes(logo?.shape) ? logo.shape : 'circle' };
}
// ar: Seitenverhältnis Breite/Höhe, nur bei deutlich breiten Bildern gespeichert (Namensschilder zeigen sie dann ohne Rahmen)
export const WIDE_AR = 1.4;
export function setLogoImage(C, hash, ar = 1) {
  if (hash != null && !IMG.test(String(hash))) throw new Error('Ungültiger Logo-Hash');
  const a = Math.round(Math.min(4, Number(ar) || 1) * 100) / 100;
  C.logo = hash ? { ...logoBase(C.logo), img: String(hash), ...(a >= WIDE_AR ? { ar: a } : {}) } : logoBase(C.logo);
}
export function cleanSlogan(s) {
  return String(s || '').replace(/[<>\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, SLOGAN_MAX);
}

// ---------- Zähler ----------
const ZERO = { won: 0, lost: 0, poachC: 0, poachE: 0, incident: 0, hire: 0, appNew: 0 };
export function stats(C) { if (!C.st) C.st = { ...ZERO }; else for (const k in ZERO) if (C.st[k] == null) C.st[k] = 0; return C.st; }
export function note(C, key, n = 1) { if (C) stats(C)[key] = (stats(C)[key] || 0) + n; }

// ---------- Abzeichen ----------
// x = { contracts, value, minSat, rooms, maxRooms }
export const BADGES = [
  { id: 'first_win', icon: '🤝', name: 'Erster Handschlag', text: 'Den ersten Auftrag an Land gezogen.', test: (C, s) => s.won >= 1 },
  { id: 'won10', icon: '📋', name: 'Gut im Geschäft', text: '10 Aufträge gewonnen.', test: (C, s) => s.won >= 10 },
  { id: 'won50', icon: '🏗️', name: 'Auftragsmaschine', text: '50 Aufträge gewonnen.', test: (C, s) => s.won >= 50 },
  { id: 'done5', icon: '🔧', name: 'Schraubt was weg', text: '5 Projekte fertig gemacht.', test: (C) => C.done >= 5 },
  { id: 'done25', icon: '🛠️', name: 'Profi-Werkstatt', text: '25 Projekte fertig gemacht.', test: (C) => C.done >= 25 },
  { id: 'done100', icon: '🏆', name: 'Legende der Stadt', text: '100 Projekte fertig gemacht.', test: (C) => C.done >= 100 },
  { id: 'earn10k', icon: '💶', name: 'Die ersten Zehntausend', text: '10.000 € Umsatz gemacht.', test: (C) => C.earned >= 10000 },
  { id: 'earn100k', icon: '💰', name: 'Sechsstellig', text: '100.000 € Umsatz gemacht.', test: (C) => C.earned >= 100000 },
  { id: 'earn1m', icon: '🤑', name: 'Millionär', text: 'Eine Million Euro Umsatz. Champagner!', test: (C) => C.earned >= 1000000 },
  { id: 'ct1', icon: '📄', name: 'Stammkunde', text: 'Den ersten Wartungsvertrag abgeschlossen.', test: (C, s, x) => x.contracts >= 1 },
  { id: 'ct10', icon: '🗂️', name: 'Volle Kartei', text: '10 Wartungskunden gleichzeitig.', test: (C, s, x) => x.contracts >= 10 },
  { id: 'ct25', icon: '🏰', name: 'Platzhirsch', text: '25 Wartungskunden gleichzeitig.', test: (C, s, x) => x.contracts >= 25 },
  { id: 'love', icon: '💖', name: 'Alle lieben dich', text: 'Mindestens 5 Wartungskunden und alle richtig zufrieden.', test: (C, s, x) => x.contracts >= 5 && x.minSat >= 75 },
  { id: 'team5', icon: '👥', name: 'Kleine Truppe', text: '5 Mitarbeiter im Team.', test: (C) => C.staff.filter((e) => !e.temp).length >= 5 },
  { id: 'team15', icon: '🎉', name: 'Großes Team', text: '15 Mitarbeiter im Team.', test: (C) => C.staff.filter((e) => !e.temp).length >= 15 },
  { id: 'hire10', icon: '🧲', name: 'Personalmagnet', text: '10 Leute eingestellt.', test: (C, s) => s.hire + s.poachE >= 10 },
  { id: 'stage2', icon: '🚪', name: 'Raus aus der Garage', text: 'Ins erste richtige Büro gezogen.', test: (C) => (C.stage || 1) >= 2 },
  { id: 'stage4', icon: '🏢', name: 'Glaspalast', text: 'Eine richtige Firmenzentrale gebaut.', test: (C) => (C.stage || 1) >= 4 },
  { id: 'stage5', icon: '🚁', name: 'Tech-Campus', text: 'Den Firmensitz ganz ausgebaut. Mehr Turm geht nicht.', test: (C) => (C.stage || 1) >= 5 },
  { id: 'rz', icon: '🗄️', name: 'Eigenes Rechenzentrum', text: 'Die Server der Kunden laufen jetzt bei dir.', test: (C) => !!C.rz && !C.rz.until },
  { id: 'campus', icon: '🔋', name: 'Rundum-Campus', text: 'Alle Campus-Extras gebaut.', test: (C, s, x) => Object.keys(C.extras || {}).length >= x.maxExtras },
  { id: 'rooms', icon: '🛋️', name: 'Rundum-Ausstattung', text: 'Alle Räume gebaut.', test: (C, s, x) => x.rooms >= x.maxRooms },
  { id: 'branch', icon: '📍', name: 'Expansion', text: 'Die erste Niederlassung eröffnet.', test: (C) => (C.branches || []).some((b) => !b.until) },
  { id: 'lvl3', icon: '📈', name: 'Auf dem Weg nach oben', text: 'Firmenstufe 30 erreicht.', test: (C) => C.lvl >= 30 },
  { id: 'lvl5', icon: '⭐', name: 'Systemhaus-Gruppe', text: 'Firmenstufe 50 erreicht.', test: (C) => C.lvl >= 50 },
  { id: 'lvl6', icon: '👑', name: 'IT-Konzern', text: 'Firmenstufe 60 erreicht.', test: (C) => C.lvl >= 60 },
  { id: 'lvl7', icon: '🏙️', name: 'Digitalkonzern', text: 'Firmenstufe 70 erreicht.', test: (C) => C.lvl >= 70 },
  { id: 'lvl8', icon: '📈', name: 'Technologiekonzern', text: 'Firmenstufe 80 erreicht.', test: (C) => C.lvl >= 80 },
  { id: 'lvl9', icon: '⭐', name: 'Global Player', text: 'Firmenstufe 90 erreicht.', test: (C) => C.lvl >= 90 },
  { id: 'labFirst', icon: '🗄️', name: 'Aus dem Labor', text: 'Das erste eigene Modell entwickelt.', test: C => !!C.rz?.lab?.models.length },
  { id: 'labNext', icon: '📈', name: 'Dritte Generation', text: 'Ein Modell in dritter Generation entwickelt.', test: C => C.rz?.lab?.models.some(m => m.generation >= 3) },
  { id: 'labPilot', icon: '🏆', name: 'Praxiserprobt', text: 'Drei KI-Pilotkunden überzeugt.', test: C => C.rz?.lab?.wins >= 3 },
  { id: 'lvl10', icon: '👑', name: 'Ganz oben', text: 'Tech-Imperium auf Firmenstufe 100 erreicht.', test: (C) => C.lvl >= 100 },
  { id: 'landmark', icon: '🗼', name: 'Wahrzeichen', text: 'Der Stadt ein Wahrzeichen gebaut. Steht für immer auf der Karte.', test: (C, s) => (s.landmark || 0) >= 1 },
  { id: 'fox', icon: '🦊', name: 'Schlauer Fuchs', text: 'Der Konkurrenz einen Kunden abgeworben.', test: (C, s) => s.poachC >= 1 },
  { id: 'headhunter', icon: '🎣', name: 'Kopfjäger', text: 'Jemanden von der Konkurrenz abgeworben.', test: (C, s) => s.poachE >= 1 },
  { id: 'oops', icon: '🙈', name: 'Lehrgeld', text: 'Beim Kunden ist etwas schiefgegangen. Passiert den Besten.', test: (C, s) => s.incident >= 1 },
  { id: 'comeback', icon: '🔄', name: 'Comeback', text: 'Aus den roten Zahlen wieder richtig ins Plus gekommen.', test: (C) => !!C.wasRed && C.cash >= 5000 },
  { id: 'titled', icon: '🏅', name: 'Wochensieger', text: 'Den ersten Wochentitel geholt.', test: (C) => titleTotal(C) >= 1 },
  { id: 'collector', icon: '🎖️', name: 'Titelsammler', text: '5 Wochentitel geholt.', test: (C) => titleTotal(C) >= 5 },
  { id: 'school1', icon: '🏫', name: 'Schulstoff', text: 'Das erste Projekt bei einer Schule fertig gemacht.', test: (C, s) => (s.doneSchool || 0) >= 1 },
  { id: 'kanzlei3', icon: '🧾', name: 'Kanzleiflüsterer', text: '3 Kanzleien als Wartungskunden gewonnen.', test: (C, s) => (s.ctKanzlei || 0) >= 3 },
  { id: 'ct100', icon: '📚', name: 'Hundert Handschläge', text: 'Insgesamt 100 Wartungsverträge abgeschlossen.', test: (C, s) => (s.ctNew || 0) >= 100 },
  { id: 'ms10', icon: '📦', name: 'Rundum-sorglos', text: '10 Managed Services an den Kunden gebracht.', test: (C, s) => (s.msSold || 0) >= 10 },
  { id: 'big1', icon: '🏛️', name: 'Großkaliber', text: 'Einen Großauftrag gewonnen.', test: (C, s) => (s.bigWon || 0) >= 1 },
  { id: 'hello', icon: '🧑‍💻', name: 'Hallo Welt', text: 'Die Softwarebude eröffnet.', test: (C) => (C.soft?.lvl || 0) >= 1 },
  { id: 'release', icon: '📱', name: 'Version 1.0', text: 'Ein eigenes Software-Produkt veröffentlicht.', test: (C) => !!C.prod?.launched },
  { id: 'zeroday', icon: '🏄', name: 'Wellenreiter', text: 'Eine Zero-Day-Welle ohne eine einzige Beschwerde überstanden.', test: (C, s) => (s.zdClean || 0) >= 1 },
  // Geheime Erfolge: erst sichtbar, wenn man sie hat
  { id: 'printer', icon: '🖨️', name: 'Druckerflüsterer', text: 'Einen Drucker repariert, der nie kaputt war.', secret: true, test: (C, s) => (s.printer || 0) >= 1 },
  { id: 'gerhard', icon: '🖥️', name: 'Er heißt Gerhard', text: 'Der Server hat jetzt einen Namen. Und eine Persönlichkeit.', secret: true, test: (C, s) => (s.gerhard || 0) >= 1 },
  { id: 'cables', icon: '🪢', name: 'Kabelbändiger', text: 'Das Kabelchaos im Lager ist besiegt. Fürs Erste.', secret: true, test: (C, s) => (s.cables || 0) >= 1 },
  { id: 'talk', icon: '🫖', name: 'Offenes Ohr', text: 'Jemanden mit einem ehrlichen Gespräch vom Kündigen abgehalten.', secret: true, test: (C, s) => (s.talkSaved || 0) >= 1 },
  { id: 'bust', icon: '🌧️', name: 'Kopf hoch', text: 'Ein Kunde ist pleite gegangen. Die letzte Rechnung bleibt offen.', secret: true, test: (C, s) => (s.custBust || 0) >= 1 },
];
const titleTotal = (C) => Object.values(C.titles || {}).reduce((a, n) => a + n, 0);

// ---------- Wochentitel ----------
// m(d, C, x) liefert die Kennzahl der Woche, min = Mindestwert, damit niemand für "nichts" gewinnt
export const TITLES = [
  { id: 'umsatz', icon: '👑', name: 'Umsatzkönig', text: 'hat diese Woche am meisten Geld reingeholt.', m: (d) => d.earned, min: 1 },
  { id: 'liebling', icon: '💖', name: 'Kundenliebling', text: 'hat die zufriedensten Wartungskunden.', m: (d, C, x) => (x.contracts >= 3 ? x.avgSat : 0), min: 1 },
  { id: 'jaeger', icon: '🎯', name: 'Auftragsjäger', text: 'hat die meisten Anfragen gewonnen.', m: (d) => d.won, min: 2 },
  { id: 'macher', icon: '⚙️', name: 'Projekt-Maschine', text: 'hat die meisten Projekte fertig gemacht.', m: (d) => d.done, min: 2 },
  { id: 'rakete', icon: '🚀', name: 'Ruf-Rakete', text: 'hat sich den besten Ruf erarbeitet.', m: (d) => d.rep, min: 15 },
  { id: 'abwerbe', icon: '🦊', name: 'Abwerbe-Profi', text: 'hat der Konkurrenz die meisten Kunden und Leute weggeschnappt.', m: (d) => d.poachC * 2 + d.poachE, min: 1 },
  { id: 'magnet', icon: '🧲', name: 'Personalmagnet', text: 'hat die meisten neuen Leute an Bord geholt.', m: (d) => d.hire + d.poachE, min: 2 },
  { id: 'star', icon: '🌟', name: 'Shootingstar', text: 'ist neu in der Stadt und legt richtig los.', m: (d, C, x) => (x.age < WEEK * 2 ? d.earned + 1 : 0), min: 2 },
  { id: 'app', icon: '📱', name: 'App der Woche', text: 'hat mit der eigenen Software die meisten neuen Nutzer gewonnen.', m: (d) => d.appNew, min: 2 },
  { id: 'pech', icon: '🐦', name: 'Pechvogel', text: 'hatte diese Woche einfach kein Glück. Kopf hoch!', m: (d) => d.lost + d.incident * 3, min: 4 },
];

function snapshot(C) {
  const s = stats(C);
  return { earned: C.earned, rep: C.rep, done: C.done, won: s.won, lost: s.lost, poachC: s.poachC, poachE: s.poachE, incident: s.incident, hire: s.hire, appNew: s.appNew };
}
function delta(C, snap) {
  const now = snapshot(C), d = {};
  for (const k of Object.keys(now)) d[k] = now[k] - (snap?.[k] ?? now[k]);
  return d;
}
function extra(W, C, H) {
  const mc = H.contractsOf(W, C.id).map(([, ct]) => ct.sat);
  return {
    contracts: mc.length, minSat: mc.length ? Math.min(...mc) : 0, avgSat: mc.length ? mc.reduce((a, b) => a + b, 0) / mc.length : 0,
    rooms: Object.keys(C.rooms || {}).length, maxRooms: H.roomCount, maxExtras: H.extraCount || 4, age: W.t - (C.created || 0),
  };
}
// Wer führt gerade? Liefert pro Titel die Sieger-Firma (oder null)
function leaders(W, H) {
  const firms = Object.values(W.companies).filter((C) => !C.test), snap = W.aw?.snap || {}; // Testfirmen spielen außer Konkurrenz
  return TITLES.map((T) => {
    const rows = firms.map((C) => ({ C, v: T.m(delta(C, snap[C.id]), C, extra(W, C, H)) })).filter((r) => r.v >= T.min).sort((a, b) => b.v - a.v);
    return { T, rows };
  });
}

// Einmal pro Stunde aufrufen (am Ende von stepWorld)
export function step(W, H) {
  if (!W.aw) W.aw = { week: Math.floor(W.t / WEEK), snap: {}, current: [], hist: [] };
  const A = W.aw;
  for (const C of Object.values(W.companies)) {
    if (!A.snap[C.id]) A.snap[C.id] = snapshot(C);
    if (!C.bot && !C.wk) C.wk = weekBase(W, C, H);
    if (C.cash < -1000) C.wasRed = true;
  }
  // Abzeichen höchstens alle halbe Spielstunde prüfen
  if (W.t - (A.lastCheck || 0) >= 0.5) {
    A.lastCheck = W.t;
    for (const C of Object.values(W.companies)) checkBadges(W, C, H);
  }
  // Wochenwechsel: Titel vergeben
  const wk = Math.floor(W.t / WEEK);
  if (wk > A.week) {
    const won = [], count = new Map();
    // Jede Firma höchstens zwei Titel pro Woche, damit es sich verteilt (außer es gibt sonst niemanden)
    for (const { T, rows } of leaders(W, H)) {
      if (!rows.length) continue;
      const C = (rows.find((r) => (count.get(r.C) || 0) < 2) || rows[0]).C;
      count.set(C, (count.get(C) || 0) + 1);
      C.titles = C.titles || {}; C.titles[T.id] = (C.titles[T.id] || 0) + 1;
      won.push({ id: T.id, firm: C.id, name: C.name, color: C.color });
      if (!C.bot) H.clog(C, W, `Wochentitel: ${T.icon} ${T.name}! ${C.name} ${T.text}`, 'ok');
      H.pop(W, C.x, C.y, 'trophy', `${T.icon} ${T.name}`, C);
    }
    for (const C of Object.values(W.companies)) if (!C.bot) weekReport(W, C, H, A, won);
    if (won.length) H.worldLog(W, `Die Titel der Woche ${A.week + 1}: ${won.map((w) => `${TITLES.find((t) => t.id === w.id).icon} ${TITLES.find((t) => t.id === w.id).name}: ${w.name}`).join(' · ')}`, 'titles');
    A.hist.unshift({ week: A.week + 1, titles: won });
    if (A.hist.length > 12) A.hist.length = 12;
    A.current = won; A.week = wk; A.snap = {};
    for (const C of Object.values(W.companies)) { A.snap[C.id] = snapshot(C); checkBadges(W, C, H); }
  }
}

// ---------- Wochenbericht ----------
// Zum Wochenwechsel bekommt jede Spielerfirma eine Kurzfassung ihrer Woche (unter „Neues“ und als Eintrag im Logbuch).
// Kontostand, Wartungskunden und Team vergleicht sie mit dem Stand zu Wochenbeginn (C.wk), der Rest kommt aus den Wochenzählern.
function weekBase(W, C, H) { return { cash: Math.round(C.cash), contracts: H.contractsOf(W, C.id).length, staff: C.staff.length }; }
function weekReport(W, C, H, A, won) {
  const d = delta(C, A.snap[C.id]), b = C.wk || weekBase(W, C, H), now = weekBase(W, C, H);
  const R = {
    week: A.week + 1, earned: Math.round(d.earned), cash: now.cash - b.cash, won: d.won, lost: d.lost, done: d.done, rep: Math.round(d.rep),
    contracts: now.contracts, dContracts: now.contracts - b.contracts, staff: now.staff, dStaff: now.staff - b.staff,
    titles: won.filter((w) => w.firm === C.id).map((w) => w.id),
  };
  C.weekRep = R; C.wk = now;
  const eur = H.eur || ((v) => `${v} €`), n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  const parts = [`Umsatz ${eur(Math.max(0, R.earned))}, Konto ${R.cash >= 0 ? 'plus' : 'minus'} ${eur(Math.abs(R.cash))}`];
  if (R.won || R.lost) parts.push(`${n(R.won, 'Anfrage', 'Anfragen')} gewonnen, ${R.lost} verloren`);
  if (R.dContracts) parts.push(`${n(Math.abs(R.dContracts), 'Wartungskunde', 'Wartungskunden')} ${R.dContracts > 0 ? 'dazu' : 'weniger'}`);
  H.clog(C, W, `📅 Deine Woche ${R.week}: ${parts.join(', ')}. Die ganze Übersicht steht unter „Neues“.`, R.cash >= 0 ? 'ok' : 'ko');
}

function checkBadges(W, C, H) {
  C.badges = C.badges || {};
  const s = stats(C), x = extra(W, C, H);
  for (const B of BADGES) {
    if (C.badges[B.id] != null || !B.test(C, s, x)) continue;
    C.badges[B.id] = W.t;
    if (C.bot) continue;
    H.clog(C, W, `Neues Abzeichen: ${B.icon} ${B.name}. ${B.text}`, 'ok');
    H.pop(W, C.x, C.y, 'badge', `${B.icon} ${B.name}`, C, true);
  }
}

// ---------- Für die Ansicht ----------
const vague = (a, b) => (b <= 0 ? 'mit großem Abstand' : a >= b * 1.5 ? 'deutlich vorne' : a >= b * 1.1 ? 'vorne' : 'ganz knapp vorne');
export function firmAwards(W, C) {
  const cur = (W.aw?.current || []).filter((t) => t.firm === C.id).map((t) => t.id);
  return { titles: cur, badgeCount: Object.keys(C.badges || {}).length, titleTotal: titleTotal(C) };
}
export function viewFor(W, C, H) {
  const A = W.aw || { week: Math.floor(W.t / WEEK), current: [], hist: [] };
  const weekEnd = (A.week + 1) * WEEK;
  const race = C ? leaders(W, H).map(({ T, rows }) => {
    const lead = rows[0], second = rows[1], mineIdx = rows.findIndex((r) => r.C === C);
    let me = null;
    if (T.id === 'pech') { // Den Titel will keiner gewinnen, also anders formulieren
      if (mineIdx === 0) me = 'Bei dir lief diese Woche am meisten schief. Kopf hoch!';
      else if (mineIdx > 0) me = rows[mineIdx].v >= lead.v * 0.8 ? 'Bei dir lief es auch nicht ganz rund.' : 'Bei dir läuft es vergleichsweise rund.';
    } else if (mineIdx === 0) me = second ? (lead.v >= second.v * 1.25 ? 'Du führst deutlich.' : 'Du führst, aber es ist eng.') : 'Du führst, keiner ist in Sicht.';
    else if (mineIdx > 0) me = rows[mineIdx].v >= lead.v * 0.8 ? 'Du bist dicht dran.' : 'Da ist noch Luft nach oben.';
    return { id: T.id, leader: lead ? { id: lead.C.id, name: lead.C.name, color: lead.C.color, how: vague(lead.v, second?.v ?? 0) } : null, me };
  }) : [];
  return {
    week: A.week + 1, weekEnd,
    titles: TITLES.map(({ id, icon, name, text }) => ({ id, icon, name, text })),
    // Geheime Abzeichen bleiben verdeckt, bis man sie hat
    badges: BADGES.map(({ id, icon, name, text, secret }) => (secret && !C?.badges?.[id] ? { id, icon: '❓', name: 'Geheim', text: 'Wird verraten, wenn du es schaffst.', secret: true } : { id, icon, name, text })),
    current: A.current, hist: A.hist, race,
    mine: C ? {
      badges: Object.entries(C.badges || {}).map(([id, t]) => ({ id, t })).sort((a, b) => b.t - a.t),
      titles: C.titles || {},
    } : null,
  };
}
