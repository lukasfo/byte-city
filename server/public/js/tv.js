/*
 * Byte City – Infoscreen (/tv#SCHLÜSSEL)
 * Läuft ohne Bedienung: fragt alle 2 Sekunden den Stand der Stadt ab, zeigt Rangliste, Ereignisse und Laufband
 * und fährt mit der Kamera selbstständig über die Karte. Nur lesen, keine Spielaktionen.
 */
(function () {
  'use strict';
  // Schlüssel nur aus dem Teil hinter „#“: Den schickt der Browser nie an den Server, er landet also in keinem
  // Protokoll (anders als ?key=…). Zum Server geht er nur als Header x-tv-key.
  const params = new URLSearchParams(location.search);
  const KEY = (() => { try { return decodeURIComponent(location.hash.slice(1)).trim(); } catch (e) { return ''; } })();
  // ?gfx=niedrig für schwache Rechner am Bildschirm (vor dem Laden der Karte setzen)
  if (params.get('gfx')) try { localStorage.setItem('bc.gfx', params.get('gfx') === 'niedrig' ? 'niedrig' : 'hoch'); } catch (e) { /* egal */ }

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const nf = new Intl.NumberFormat('de-DE');
  const eur = (v) => (Math.abs(v) >= 1e6 ? `${(v / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Mio. €` : `${nf.format(Math.round(v))} €`);
  const logo = (f) => (window.BCLogos && f ? window.BCLogos.svg(f.logo, f.color, 40) : '');
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  // Die rechte Spalte verdeckt einen Teil der Karte: Kamera-Ziele in die Mitte des freien Bereichs rücken
  const off = () => { const r = $('side').getBoundingClientRect(); return Math.max(0, innerWidth - r.left) / 2; };

  let S = null, mapReady = false;

  /* ---------- Abfragen ---------- */
  // Alle 2 Sekunden; ohne gültigen Schlüssel nur noch jede Minute (falls der Admin den Link wieder einschaltet)
  async function poll() {
    let wait = 2000;
    try {
      const r = await fetch(S?.mapKey ? `/api/tv?map=${S.mapKey}` : '/api/tv', { headers: { 'x-tv-key': KEY }, cache: 'no-store' });
      const data = await r.json().catch(() => ({}));
      if (r.status === 403) { lock(data.error); wait = 60000; return; }
      if (!r.ok) throw new Error(data.error || r.status);
      // Server wurde aktualisiert: Seite neu laden, damit der Bildschirm die neue Version zeigt
      if (S && data.boot && S.boot && data.boot !== S.boot) { location.reload(); return; }
      if (!data.map && S) { data.map = S.map; data.mapKey = S.mapKey; }
      $('lock').hidden = true; $('offline').hidden = true; $('live').classList.remove('off');
      apply(data);
    } catch (e) {
      $('offline').hidden = false; $('live').classList.add('off'); wait = 5000;
    } finally { setTimeout(poll, wait); }
  }
  function lock(msg) {
    $('lockmsg').textContent = `${msg || 'Kein gültiger Link.'} Einen neuen Link gibt es in der Verwaltung unter /admin → Überblick → Infoscreen.`;
    $('lock').hidden = false;
  }

  function apply(data) {
    const first = !S;
    S = data; gotAt = Date.now();
    renderHead(); tickClock(); renderRank(); feed(first); renderTicker(); pushMap();
    if (first) setTimeout(nextShot, 1200);
    if (first) setTimeout(() => $('mapwrap').classList.add('on'), 4000); // auch ohne 3D-Karte (Hinweis) sichtbar machen
  }

  /* ---------- Kopf: Datum, Zahlen, Stadtereignis ---------- */
  function renderHead() {
    const humans = S.firms.filter((f) => !f.bot).length, held = S.customers.filter((c) => c.holder != null).length;
    const stat = (v, l) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`;
    $('stats').innerHTML = stat(S.firms.length, humans === S.firms.length ? 'Firmen' : `Firmen (${humans} Spieler)`)
      + stat(`${held}/${openCust()}`, 'Kunden mit Wartungsvertrag') + stat(S.tenders, 'offene Anfragen')
      + stat(nf.format(S.firms.reduce((a, f) => a + f.staff, 0)), 'Mitarbeiter in der Stadt');
    const ev = S.event || (S.calendar.seasons[0] && { ...S.calendar.seasons[0], season: true });
    const box = $('event');
    if (!ev) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = `<div class="ic">${esc(ev.icon || (ev.good === false ? '⚠️' : '📣'))}</div><div><b>${esc(ev.name)}${ev.districtName ? ` · ${esc(ev.districtName)}` : ''}</b><span>${esc(ev.text)}</span></div>`;
  }

  /* ---------- Uhr: Spielzeit (läuft zwischen den Abfragen weiter) ---------- */
  const SEC_PER_HOUR = { normal: 3600, taeglich: 86400 / 168, schnell: 60, test: 10 };
  let gotAt = 0, clockPh = '';
  // Tageszeit als flaches Symbol im Stil der Karte (Emojis sehen je nach Gerät anders und oft unruhig aus)
  const ray = (n, r0, r1, col) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return `<line x1="${(16 + c * r0).toFixed(1)}" y1="${(16 + s * r0).toFixed(1)}" x2="${(16 + c * r1).toFixed(1)}" y2="${(16 + s * r1).toFixed(1)}" stroke="${col}" stroke-width="2.4" stroke-linecap="round"/>`; }).join('');
  const horizon = (sun, sky) => `<svg viewBox="0 0 32 32" aria-hidden="true"><defs><linearGradient id="hz-${sun.slice(1)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset="1" stop-color="${sky[1]}"/></linearGradient></defs><rect width="32" height="32" rx="9" fill="url(#hz-${sun.slice(1)})"/><circle cx="16" cy="20" r="7" fill="${sun}"/>${[-60, -90, -120, -30, -150].map((d) => { const a = d * Math.PI / 180; return `<line x1="${(16 + Math.cos(a) * 9.5).toFixed(1)}" y1="${(20 + Math.sin(a) * 9.5).toFixed(1)}" x2="${(16 + Math.cos(a) * 12).toFixed(1)}" y2="${(20 + Math.sin(a) * 12).toFixed(1)}" stroke="${sun}" stroke-width="2.2" stroke-linecap="round"/>`; }).join('')}<rect x="0" y="21" width="32" height="11" fill="#5aa63f"/><path d="M0 21h32v2.2H0z" fill="#7cc24f"/></svg>`;
  const SKY = {
    day: `<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#bfe6fb"/>${ray(8, 9.5, 12.5, '#f6b93b')}<circle cx="16" cy="16" r="6.5" fill="#ffd23f"/><circle cx="16" cy="16" r="6.5" fill="none" stroke="#f6b93b" stroke-width="1.2"/></svg>`,
    dawn: horizon('#ffb347', ['#ffd9a8', '#ffe9c9']),
    dusk: horizon('#ff7a3d', ['#f7a07a', '#fbd0a6']),
    night: '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#26375e"/><path d="M19.5 7.5a9 9 0 1 0 5 15.2A9.5 9.5 0 0 1 19.5 7.5z" fill="#f4e7b5"/><circle cx="9" cy="9" r="1.1" fill="#fff"/><circle cx="24.5" cy="10" r=".9" fill="#fff"/><circle cx="12" cy="25" r=".8" fill="#fff" opacity=".8"/></svg>',
  };
  function tickClock() {
    if (!S) return;
    const t = S.t + (Date.now() - gotAt) / 1000 / (SEC_PER_HOUR[S.speed] || 3600), h = ((t % 24) + 24) % 24, m = Math.floor((h % 1) * 60);
    $('gtime').textContent = `${String(Math.floor(h)).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    const ph = h < 5 || h >= 21 ? 'night' : h < 8 ? 'dawn' : h < 18 ? 'day' : 'dusk';
    if (ph !== clockPh) { clockPh = ph; const ic = $('clockic'); ic.innerHTML = SKY[ph]; ic.className = 'ic ' + ph; ic.title = { night: 'Nacht', dawn: 'Morgen', day: 'Tag', dusk: 'Abend' }[ph]; }
    // Datum steht nur hier (früher doppelt auch unter dem Logo); ein Spieljahr hat 12 Wochen zu 168 Stunden
    $('gdate').textContent = `${Math.floor((t % 168) / 24) + 1}. ${S.calendar.month} · Woche ${Math.floor(t / 168) + 1} · Jahr ${Math.floor(t / (168 * 12)) + 1}`;
  }
  setInterval(tickClock, 1000);

  /* ---------- Rangliste ---------- */
  let prevRank = new Map(); const moved = new Map();
  function renderRank() {
    const list = S.firms.slice(0, 8), top = Math.max(1, list[0]?.value || 1), now = Date.now();
    const icon = (id) => S.titles.find((t) => t.id === id)?.icon || '';
    list.forEach((f, i) => { const p = prevRank.get(f.id); if (p != null && p !== i) moved.set(f.id, { dir: p > i ? 'up' : 'dn', until: now + 90000 }); });
    prevRank = new Map(S.firms.map((f, i) => [f.id, i]));
    $('rank').querySelector('ol').innerHTML = list.map((f, i) => {
      const m = moved.get(f.id), mv = m && m.until > now ? `<span class="mv ${m.dir}">${m.dir === 'up' ? '▲' : '▼'}</span>` : '';
      const stage = S.stages[f.stage] || '', who = f.bot ? 'Computer' : f.owner;
      return `<li class="${m && m.until > now && m.dir === 'up' ? 'hot' : ''}"><span class="no">${i + 1}</span><span class="lg">${logo(f)}</span>
        <span class="nm">${esc(f.name)} ${(f.titles || []).map(icon).join('')}${mv}<small>${esc(who)} · ${esc(stage)} · ${f.contracts} Kunden · ${f.staff} Mitarbeiter</small></span>
        <span class="val">${eur(f.value)}<small>Firmenwert</small></span>
        <span class="bar"><i style="width:${Math.max(3, (f.value / top) * 100).toFixed(1)}%;background:${esc(f.color)}"></i></span></li>`;
    }).join('');
    fitFeed();
  }
  // Bei vielen Firmen braucht die Rangliste fast die ganze Seite. Passen unter ihr keine drei Meldungen mehr hin,
  // „Gerade passiert“ ausblenden; die Meldungen laufen dann im Stadtgeflüster mit.
  let feedHidden = false;
  function fitFeed() {
    const side = $('side'), rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const room = side.clientHeight - $('clock').offsetHeight - $('rank').offsetHeight - 2 * rem;
    const hide = room < 15 * rem;
    if (hide === feedHidden) return;
    feedHidden = hide; $('feed').hidden = hide; tickAt = 0; renderTicker();
  }
  window.addEventListener('resize', () => { if (S) fitFeed(); });

  /* ---------- Was gerade passiert ---------- */
  const ICONS = { trophy: '🏆', badge: '🎖️', bid: '📝', win: '🤝', lose: '❌', project: '⚙️', done: '✅', money: '💶', hire: '👋', won: '💶', switch: '🔄', alert: '🚨',
    levelup: '⭐', quit: '🚪', sick: '🤒', warn: '⚠️', build: '🏗️', star: '⭐', ticket: '🎫', visit: '☕', party: '🎉', crane: '🏗️' };
  const seen = new Set(); const hot = []; const recent = []; // recent: letzte Meldungen fürs Stadtgeflüster, wenn die Liste ausgeblendet ist
  const firmAt = (x, y) => S.firms.find((f) => f.x === x && f.y === y) || null;
  const openCust = () => S.customers.filter((c) => !c.closed).length; // Dörfer ohne Glasfaser zählen noch nicht
  const custAt = (x, y) => S.customers.find((c) => c.x === x && c.y === y) || null;
  function describe(e) {
    const firm = S.firms.find((f) => f.id === e.firm) || null, hq = firmAt(e.x, e.y), cu = hq ? null : custAt(e.x, e.y);
    const place = hq ? hq.name : cu ? cu.name : '';
    if (!place) return null;
    let sub = e.text;
    if (hq) {
      sub = { hire: `Neu im Team: ${e.text}`, quit: `Hat gekündigt: ${e.text}`, build: `Baut aus: ${e.text}`, star: `Aufgestiegen: ${e.text}`, money: `Projekt bezahlt: ${e.text}` }[e.icon] || e.text;
    } else if (e.icon === 'win') sub = `Auftrag an ${e.text}`;
    else if (e.icon === 'done' && firm) sub = `${e.text} · ${firm.name}`;
    else if (firm && !String(e.text).includes(firm.name) && e.icon !== 'warn') sub = `${e.text} · ${firm.name}`;
    return { title: place, sub, icon: ICONS[e.icon] || '✦', color: e.color || firm?.color || '#3d7bff', x: e.x, y: e.y, firm: firm?.id ?? null };
  }
  function feed(first) {
    const fresh = [];
    for (const e of S.events || []) {
      if (seen.has(e.id)) continue; seen.add(e.id);
      if (e.type !== 'pop' || !e.text) continue;
      const d = describe(e); if (!d) continue;
      d.at = Date.now(); fresh.push(d);
    }
    if (!fresh.length) return;
    recent.unshift(...fresh.slice().reverse()); recent.length = Math.min(recent.length, 6);
    if (!first) hot.push(...fresh.filter((d) => ['🤝', '🔄', '⭐', '🏗️', '🚨'].includes(d.icon)));
    while (hot.length > 6) hot.shift();
    // Nur neue Zeilen oben einfügen, damit nur sie hereingleiten und der Rest stehen bleibt
    const ul = $('feed').querySelector('ul');
    ul.querySelector('.empty')?.remove();
    for (const d of fresh) {
      const li = document.createElement('li');
      li.style.setProperty('--c', d.color);
      li.innerHTML = `<span class="ic">${d.icon}</span><span><b>${esc(d.title)}</b><span>${esc(d.sub)}</span></span>`;
      ul.prepend(li);
    }
    while (ul.children.length > 12) ul.lastElementChild.remove();
    if (seen.size > 3000) { const a = [...seen].slice(-1500); seen.clear(); a.forEach((x) => seen.add(x)); }
  }

  /* ---------- Sprüche nur für den Infoscreen (reine Unterhaltung, verraten nichts Privates) ---------- */
  // {f}/{g} zufällige Firmen, {top} Spitzenreiter, {last} Letzter der Rangliste, {c} Kunde, {d} Stadtteil, {n} Zufallszahl
  const TV_LINES = [
    '📺 Live aus Funkelfurt: Die Server laufen, die Kaffeemaschinen auch.',
    '☕ Kaffeeverbrauch der IT-Branche heute: {n} Tassen. Tendenz steigend.',
    '🖨️ Wetterbericht: Im ganzen Stadtgebiet leichte Druckerstaus, gegen Abend auflockernd.',
    '📡 Verkehrsfunk: Auf der Datenautobahn bei {d} stockender Verkehr. Grund ist ein Update.',
    '🏆 {top} führt die Rangliste an. Die Konkurrenz behauptet, das liege nur am Firmennamen.',
    '🐢 {last} sagt: „Wir sind nicht Letzter, wir sind nur besonders gründlich.“',
    '🔌 Tipp des Tages: Kabel, die man nicht kennt, nicht ziehen. Bitte.',
    '🔐 Erinnerung an alle: „Passwort123“ ist kein Passwort. Auch nicht mit Ausrufezeichen.',
    '📞 Die Hotline von {f} meldet: 40 % aller Anrufe lösen sich durch Neustart.',
    '🦆 Bei {f} gibt es jetzt eine Quietscheente zum Fehlererklären. Sie hört gut zu.',
    '🎧 Radio Funkelfurt spielt: „Highway to Shell“.',
    '💾 Heute vor vielen Jahren: Die erste Diskette der Stadt war voll. Mit 1,44 MB.',
    '🧯 Brandschutzübung bei {f}: Alle draußen, nur der Server durfte drinbleiben.',
    '🤖 Die KI von {g} hat ein Gedicht geschrieben. Es reimt sich auf „Firewall“.',
    '🍕 Bei {f} wurde Pizza bestellt. Das bedeutet entweder ein Fest oder ein Serverausfall.',
    '📦 {c} hat ein Paket bekommen. Darin: ein Kabel. Für was, weiß keiner.',
    '🔋 Akku-Lage im Stadtgebiet: 3 % und kein Ladekabel in Sicht.',
    '🪟 Bei {c} wurde ein Update auf Freitag 16:55 Uhr gelegt. Mutig.',
    '👀 Gerücht: {f} und {g} grüßen sich beim Bäcker nicht mehr.',
    '🧩 Bei {c} heißt das WLAN jetzt „Virus-Gefahr“. Die Nachbarn sind beunruhigt.',
    '📈 Funkelfurter Index: IT-Aktien steigen, Druckerpatronen sind wieder teurer als Gold.',
    '🧹 Frühjahrsputz bei {f}: 14 kaputte Mäuse gefunden, 2 davon lebendig.',
    '🌧️ Achtung: In der Cloud ist heute mit Schauern zu rechnen.',
    '🚀 {top} soll ein Raketen-Emoji im Firmenchat haben. Sehr ambitioniert.',
    '🏃 Auf dem Weg zum Kunden: Die Firmenwagen in {d} fahren heute besonders vorbildlich.',
    '🎂 Bei {f} hat heute jemand Geburtstag. Den Kuchen gibt es im Serverraum, da ist es kühler.',
    '🧠 Fun Fact: Der häufigste Satz bei {g} ist „Bei mir geht es aber“.',
    '📮 Leserbrief eines Bürgers aus {d}: „Warum heißt es Cloud, wenn es doch auf einem Server liegt?“',
    '🛠️ Werkstattbericht: {f} hat einen Schraubenzieher verloren. Die Suche läuft.',
    '🎮 Nach Feierabend zocken die Leute von {f} und {g} gegeneinander. Natürlich nur zum Teambuilding.',
    '📻 Durchsage: Der silberne Kombi mit dem Firmenlogo von {f} steht im Halteverbot.',
    '🧾 Bei {c} wurde ein Faxgerät gesichtet. Das Ordnungsamt ist informiert.',
    '🦖 In {d} läuft angeblich noch ein Rechner mit Windows XP. Er hat einen Namen und Gefühle.',
    '🎯 Motivation des Tages: Jeder Ausfall ist nur ein Ticket, das noch nichts von seinem Glück weiß.',
    '🌭 Der Würstchenstand vor {c} meldet Rekordumsatz durch Techniker im Außendienst.',
    '🔭 Teleskop-Beobachtung: Über {d} ein Schwarm Drohnen. Es waren dann doch Tauben.',
    '🧑‍💻 Bei {f} gilt ab heute: Wer „kurze Frage“ sagt, bringt Kekse mit.',
    '🔄 {g} hat das Intranet neu gestartet. Alle haben es gemerkt, keiner hat es vermisst.',
  ];
  const FIRM_LINES = [
    'Kaffeeverbrauch: bedenklich', 'Lieblingssatz: „Haben Sie es schon neu gestartet?“', 'Bürohund: in Planung',
    'Geheimwaffe: ein Schrank voller Adapter', 'Kabelmanagement: kreativ', 'Motto intern: Backup ist Liebe',
    'Teamsport: Drucker zähmen', 'Pausenraum: direkt neben dem Server', 'Meistgenutzte Taste: F5',
    'Aktueller Ohrwurm im Büro: das Modem-Geräusch', 'Inoffizielles Maskottchen: eine Quietscheente',
    'Lieblingsfarbe der Kabel: alle gleichzeitig', 'Firmenwagen: frisch gewaschen, angeblich',
    'Bekannt für: sehr lange Signaturen in E-Mails', 'Geheimrezept: Gummibärchen und Geduld',
    'Laufende Wette: Wer zuerst „Es ist immer DNS“ sagt', 'Notfallplan: Pizza bestellen',
    'Größter Feind: der Drucker im zweiten Stock', 'Teambuilding: gemeinsames Kabel-Entwirren',
    'Status Kaffeemaschine: läuft stabiler als manches Netzwerk', 'Stolz auf: 0 Tickets seit gestern Abend',
  ];
  // Ziehen ohne baldige Wiederholung: gemischter Stapel, erst wenn er leer ist, wird neu gemischt
  const decks = new Map();
  function draw(list) {
    let d = decks.get(list);
    if (!d || !d.length) { d = list.map((_, i) => i).sort(() => Math.random() - 0.5); decks.set(list, d); }
    return list[d.pop()];
  }
  function funny(list) {
    const firms = S.firms, cs = S.customers, ds = (S.map.districts || []).filter((d) => d.unlocked !== false);
    const f = pick(firms), g = pick(firms.filter((x) => x !== f)) || f;
    const v = { f: f?.name, g: g?.name, top: firms[0]?.name, last: firms[firms.length - 1]?.name, c: pick(cs)?.name, d: pick(ds)?.name, n: nf.format(200 + Math.floor(Math.random() * 1800)) };
    return draw(list).replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m);
  }

  /* ---------- Laufband mit Stadtgeflüster ---------- */
  // Meldungen der Stadt, dazwischen immer wieder ein Infoscreen-Spruch. Alle paar Minuten neu gemischt.
  let tickKey = '', tickAt = 0;
  function renderTicker() {
    const log = (S.worldLog || []).slice(0, 10).map((l) => l.text.replace(/^Stadtgeflüster:\s*/, '💬 ')); // Das Band heißt schon so, kein Vorsatz vor jeder Meldung
    // „Gerade passiert“ ausgeblendet: die neuesten Meldungen hier mitlaufen lassen (alle zwei Minuten aufgefrischt)
    const news = feedHidden ? recent.map((d) => `${d.icon} ${d.title}: ${d.sub}`) : [];
    const k = log.join('|') + '#' + news.join('|'), fresh = feedHidden && news.length ? 120000 : 240000;
    if ((k === tickKey || Date.now() - tickAt < (feedHidden ? 30000 : 0)) && Date.now() - tickAt < fresh) return;
    if (!log.length && !news.length) return; tickKey = k; tickAt = Date.now();
    const lines = [...news]; log.forEach((t, i) => { lines.push(t); if (i % 2 === 1) lines.push(funny(TV_LINES)); });
    const tr = document.querySelector('#ticker .track'), html = lines.map((t) => `<span>${esc(t)}</span>`).join('');
    tr.innerHTML = html + html; // doppelt für eine nahtlose Schleife
    const chars = lines.join('').length;
    tr.style.setProperty('--dur', `${Math.max(40, chars * 0.22)}s`);
  }

  /* ---------- Karte ---------- */
  function pushMap() {
    if (!window.BCMap || !S) return;
    if (!mapReady) { mapReady = true; window.BCMap.init($('map'), null, { tv: true }); setTimeout(() => $('mapwrap').classList.add('on'), 300); } // Karte sanft einblenden
    const icon = (id) => S.titles.find((t) => t.id === id)?.icon || null;
    const colorOf = (id) => S.firms.find((f) => f.id === id)?.color || null;
    window.BCMap.update({
      map: { w: S.map.w, h: S.map.h, roads: S.map.roads, districts: S.map.districts, trees: S.map.trees, water: S.map.water, sites: S.map.sites },
      villages: (S.villages || []).map((v) => ({ id: v.id, state: v.state, start: v.start, end: v.end, color: colorOf(v.co) })),
      clock: { t: S.t, speed: S.speed }, // Tageszeit und Jahreszeit auf der Karte
      customers: S.customers.map((c) => ({ id: c.id, name: c.name, x: c.x, y: c.y, district: c.d, kind: c.kind, look: c.look, seats: c.seats, holderColor: colorOf(c.holder), it: c.holder ? 1 + (c.ms || 0) : 0, app: c.app?.color || null, tender: null, selected: false })),
      events: S.events.map((e) => ({ ...e, mine: false })),
      activity: { trips: S.activity.trips.map((t) => ({ ...t, mine: false })) },
      firms: S.firms.flatMap((f) => [
        { id: f.id, name: f.name, color: f.color, x: f.x, y: f.y, level: f.lvl, stage: f.stage, rooms: f.rooms, construction: f.construction, mine: false, extras: f.extras || [],
          logo: f.logo, slogan: f.slogan, titles: (f.titles || []).map(icon).filter(Boolean), bude: f.soft ? (f.soft.lvl === 1 ? 1 : f.soft.lvl === 0 && f.soft.building === 1 ? 2 : 0) : 0 },
        ...(f.soft?.x != null ? [{ id: f.id, name: f.name, color: f.color, x: f.soft.x, y: f.soft.y, level: f.lvl, stage: 1, rooms: [], dev: true, logo: f.logo, slogan: f.slogan,
          big: f.soft.lvl >= 3, construction: f.soft.building >= 2 ? { stage: 1, progress: 0.5 } : null, mine: false }] : []),
        ...f.branches.map((b) => ({ id: f.id, name: f.name, color: f.color, x: b.x, y: b.y, level: f.lvl, stage: 1, rooms: [], branch: true, logo: f.logo, slogan: f.slogan,
          construction: b.building ? { stage: 1, progress: 0.5 } : null, mine: false })),
        ...f.posts.map((b) => ({ id: f.id, name: f.name, color: f.color, x: b.x, y: b.y, level: f.lvl, stage: 1, rooms: [], branch: true, post: true, logo: f.logo, slogan: f.slogan,
          construction: b.building ? { stage: 1, progress: 0.5 } : null, mine: false })),
        // Stufe 6: eigenes Rechenzentrum auf eigenem Grundstück
        ...(f.rz?.x != null ? [{ id: f.id, name: f.name, color: f.color, x: f.rz.x, y: f.rz.y, level: f.lvl, stage: 1, rooms: [], branch: true, rz: true, aiLevel: f.rz.aiLevel || 0, logo: f.logo, slogan: f.slogan,
          construction: f.rz.building ? { stage: 1, progress: 0.5 } : null, mine: false }] : []),
      ]).concat((S.landmarks || []).map((L) => ({ id: L.co, name: L.firm, color: L.color, x: L.x, y: L.y, level: 6, stage: 1, rooms: [], branch: true, lm: L.k, lmName: L.name,
        logo: S.firms.find((f) => f.id === L.co)?.logo || null, mine: false }))),
    });
  }
  window.addEventListener('bcmap-ready', pushMap);

  /* ---------- Kamera-Regie ---------- */
  // Wechselt alle paar Sekunden die Einstellung: Überblick, Firmen der Reihe nach, frische Ereignisse, Stadtteile
  let shot = 0, firmIdx = 0, timer = null;
  const followed = new Set(), tripKey = (t) => `${t.firmId}|${t.to.join(',')}`;
  // drift = [x, y, Zoom, Kreisen] pro Sekunde: langsam treiben und dabei um den Punkt herumdrehen
  const drift = (s = 0.35) => { const a = Math.random() * Math.PI * 2; return [Math.cos(a) * s, Math.sin(a) * s, (Math.random() - 0.3) * 0.012, (Math.random() < 0.5 ? -1 : 1) * (0.006 + Math.random() * 0.008)]; };
  const between = (a, b) => a + Math.random() * (b - a);
  // Blickwinkel nur leicht anders als die gewohnte Spielansicht (Richtung höchstens etwa ±15°, Neigung etwa 32° bis 40°)
  const YAW = Math.PI / 4;
  const look = () => ({ yaw: YAW + between(-0.26, 0.26), pitch: between(0.56, 0.7) });
  function caption(html) {
    const c = $('cap'); c.classList.add('hide');
    setTimeout(() => { if (!html) return; c.innerHTML = html; c.classList.remove('hide'); }, 700);
  }
  function nextShot() {
    clearTimeout(timer);
    if (!S || !window.BCMap?.glide) { timer = setTimeout(nextShot, 2000); return; }
    let gd = 0; const go = (...a) => { gd = window.BCMap.glide(...a) || 0; }; // Flugdauer, damit die Einstellung danach noch etwas steht
    const n = shot++, firms = S.firms.filter((f) => f.x != null);
    let ms = 15000;
    const ev = hot.pop();
    if (n % 6 === 0) {
      go(0, 0, 'fit', 7000, [0, 0, 0.008, 0.01], off() * 0.6, 0, look());
      const held = S.customers.filter((c) => c.holder != null).length;
      caption(`<div class="lg">🗺️</div><div><div class="k">Überblick</div><b>Die ganze Stadt</b><span>${S.firms.length} Firmen kämpfen um ${openCust()} Kunden, ${held} sind schon vergeben.</span></div>`);
      ms = 14000;
    } else if (n % 4 === 2 && (S.activity.trips || []).some((t) => t.who?.length)) {
      // Verfolgerszene: ein Firmenwagen auf dem Weg zum Kunden, Kamera fährt nah mit
      const trips = S.activity.trips.filter((t) => t.who?.length), fresh = trips.filter((t) => !followed.has(tripKey(t)));
      const t = pick(fresh.length ? fresh : trips), f = S.firms.find((x) => x.id === t.firmId);
      followed.add(tripKey(t)); if (followed.size > 40) followed.clear();
      const names = t.who.length > 2 ? `${t.who[0]}, ${t.who[1]} und ${t.who.length - 2} weitere` : t.who.join(' und ');
      const dur = window.BCMap.follow ? window.BCMap.follow(t, { offX: off(), zoom: 11, dist: 17, ...look(), label: t.who.length > 1 ? `${t.who[0]} +${t.who.length - 1}` : t.who[0] }) : 0;
      if (dur) {
        caption(`<div class="lg">🚐</div><div><div class="k">Unterwegs${f ? ` · ${esc(f.name)}` : ''}</div><b>${esc(names)}</b><span>auf dem Weg zu ${esc(t.cust)}${t.job ? ` · ${esc(t.job)}` : ''}</span></div>`);
        ms = Math.min(24000, dur + 2500);
      } else { timer = setTimeout(nextShot, 100); return; }
    } else if (ev && Date.now() - ev.at < 120000) {
      go(ev.x, ev.y, 3.4, 5000, drift(0.2), off(), 0, look());
      caption(`<div class="lg">${ev.icon}</div><div><div class="k">Gerade eben</div><b>${esc(ev.title)}</b><span>${esc(ev.sub)}</span></div>`);
      ms = 11000;
    } else if (n % 2 === 1 && firms.length) {
      const f = firms[firmIdx++ % firms.length], rank = S.firms.indexOf(f) + 1;
      go(f.x, f.y, 3, 6000, drift(0.15), off(), 0, look());
      const who = f.bot ? 'Computer-Firma' : `Chef: ${f.owner}`;
      caption(`<div class="lg firm">${logo(f)}</div><div><div class="k">Platz ${rank} · ${esc(S.stages[f.stage] || '')}</div><b>${esc(f.name)}</b><span>${f.slogan ? `„${esc(f.slogan)}“ · ` : ''}${esc(who)} · ${f.contracts} Kunden · ${f.staff} Mitarbeiter</span><em>${esc(draw(FIRM_LINES))}</em></div>`);
    } else {
      const ds = (S.map.districts || []).filter((d) => d.unlocked !== false), d = pick(ds.length ? ds : S.map.districts || []);
      if (!d) { timer = setTimeout(nextShot, 3000); return; }
      const cs = S.customers.filter((c) => c.d === d.id), held = cs.filter((c) => c.holder != null);
      const lead = Object.entries(held.reduce((a, c) => ((a[c.holder] = (a[c.holder] || 0) + 1), a), {})).sort((a, b) => b[1] - a[1])[0];
      const lf = lead && S.firms.find((f) => f.id === Number(lead[0]));
      go((d.x0 + d.x1) / 2, (d.y0 + d.y1) / 2, 2.2, 7000, drift(0.3), off(), 0, look());
      caption(`<div class="lg">📍</div><div><div class="k">Stadtteil</div><b>${esc(d.name)}</b><span>${cs.length} Kunden${lf ? ` · hier vorn: ${esc(lf.name)} (${lead[1]})` : held.length ? '' : ' · noch alles offen'}</span></div>`);
    }
    timer = setTimeout(nextShot, Math.max(ms, gd + 5000));
  }

  /* ---------- Dauerbetrieb ---------- */
  // Bildschirm wach halten, wo der Browser das kann
  async function wake() { try { if (navigator.wakeLock && !document.hidden) await navigator.wakeLock.request('screen'); } catch (e) { /* nicht schlimm */ } }
  document.addEventListener('visibilitychange', wake);
  // Alle 6 Stunden neu laden (holt Updates, räumt Speicher auf), aber nur, wenn der Server gerade erreichbar ist
  setInterval(async () => { try { const r = await fetch('/api/health', { cache: 'no-store' }); if (r.ok) location.reload(); } catch (e) { /* später */ } }, 6 * 3600 * 1000);
  window.addEventListener('hashchange', () => location.reload());

  function start() {
    if (!KEY) return lock('In der Adresse fehlt der Schlüssel.');
    wake(); poll();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
