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
    $('lockmsg').textContent = `${msg || 'Kein gültiger Link.'} Einen neuen Link gibt es im Spiel unter Admin → Infoscreen.`;
    $('lock').hidden = false;
  }

  function apply(data) {
    const first = !S;
    S = data;
    renderHead(); renderRank(); feed(first); renderTicker(); pushMap();
    if (first) setTimeout(nextShot, 2500);
  }

  /* ---------- Kopf: Datum, Zahlen, Stadtereignis ---------- */
  function renderHead() {
    const day = Math.floor(S.t / 24) + 1;
    $('date').textContent = `· Tag ${day} · ${S.calendar.month} · Woche ${S.week + 1}`;
    const humans = S.firms.filter((f) => !f.bot).length, held = S.customers.filter((c) => c.holder != null).length;
    const stat = (v, l) => `<div class="stat"><b>${v}</b><small>${l}</small></div>`;
    $('stats').innerHTML = stat(S.firms.length, humans === S.firms.length ? 'Firmen' : `Firmen (${humans} Spieler)`)
      + stat(`${held}/${S.customers.length}`, 'Kunden betreut') + stat(S.tenders, 'offene Anfragen')
      + stat(nf.format(S.firms.reduce((a, f) => a + f.staff, 0)), 'Mitarbeiter in der Stadt');
    const ev = S.event || (S.calendar.seasons[0] && { ...S.calendar.seasons[0], season: true });
    const box = $('event');
    if (!ev) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = `<div class="ic">${esc(ev.icon || (ev.good === false ? '⚠️' : '📣'))}</div><div><b>${esc(ev.name)}${ev.districtName ? ` · ${esc(ev.districtName)}` : ''}</b><span>${esc(ev.text)}</span></div>`;
  }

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
  }

  /* ---------- Was gerade passiert ---------- */
  const ICONS = { trophy: '🏆', badge: '🎖️', bid: '📝', win: '🤝', lose: '❌', project: '⚙️', done: '✅', money: '💶', hire: '👋', won: '💶', switch: '🔄', alert: '🚨',
    levelup: '⭐', quit: '🚪', sick: '🤒', warn: '⚠️', build: '🏗️', star: '⭐', ticket: '🎫', visit: '☕', party: '🎉', crane: '🏗️' };
  const seen = new Set(); const hot = [];
  const firmAt = (x, y) => S.firms.find((f) => f.x === x && f.y === y) || null;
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

  /* ---------- Laufband mit Stadtgeflüster ---------- */
  let tickKey = '';
  function renderTicker() {
    const lines = (S.worldLog || []).slice(0, 10).map((l) => l.text);
    const k = lines.join('|'); if (k === tickKey || !lines.length) return; tickKey = k;
    const tr = document.querySelector('#ticker .track'), html = lines.map((t) => `<span>${esc(t)}</span>`).join('');
    tr.innerHTML = html + html; // doppelt für eine nahtlose Schleife
    const chars = lines.join('').length;
    tr.style.setProperty('--dur', `${Math.max(40, chars * 0.22)}s`);
  }

  /* ---------- Karte ---------- */
  function pushMap() {
    if (!window.BCMap || !S) return;
    if (!mapReady) { mapReady = true; window.BCMap.init($('map'), null, { tv: true }); }
    const icon = (id) => S.titles.find((t) => t.id === id)?.icon || null;
    const colorOf = (id) => S.firms.find((f) => f.id === id)?.color || null;
    window.BCMap.update({
      map: { w: S.map.w, h: S.map.h, roads: S.map.roads, districts: S.map.districts, trees: S.map.trees, water: S.map.water },
      customers: S.customers.map((c) => ({ id: c.id, name: c.name, x: c.x, y: c.y, district: c.d, kind: c.kind, look: c.look, seats: c.seats, holderColor: colorOf(c.holder), tender: null, selected: false })),
      events: S.events.map((e) => ({ ...e, mine: false })),
      activity: { trips: S.activity.trips.map((t) => ({ ...t, mine: false })) },
      firms: S.firms.flatMap((f) => [
        { id: f.id, name: f.name, color: f.color, x: f.x, y: f.y, level: f.lvl, stage: f.stage, rooms: f.rooms, construction: f.construction, mine: false,
          logo: f.logo, slogan: f.slogan, titles: (f.titles || []).map(icon).filter(Boolean) },
        ...f.branches.map((b) => ({ id: f.id, name: f.name, color: f.color, x: b.x, y: b.y, level: f.lvl, stage: 1, rooms: [], branch: true, logo: f.logo, slogan: f.slogan,
          construction: b.building ? { stage: 1, progress: 0.5 } : null, mine: false })),
      ]),
    });
  }
  window.addEventListener('bcmap-ready', pushMap);

  /* ---------- Kamera-Regie ---------- */
  // Wechselt alle paar Sekunden die Einstellung: Überblick, Firmen der Reihe nach, frische Ereignisse, Stadtteile
  let shot = 0, firmIdx = 0, timer = null;
  const followed = new Set(), tripKey = (t) => `${t.firmId}|${t.to.join(',')}`;
  const drift = (s = 0.35) => { const a = Math.random() * Math.PI * 2; return [Math.cos(a) * s, Math.sin(a) * s, (Math.random() - 0.3) * 0.012]; };
  function caption(html) {
    const c = $('cap'); c.classList.add('hide');
    setTimeout(() => { if (!html) return; c.innerHTML = html; c.classList.remove('hide'); }, 700);
  }
  function nextShot() {
    clearTimeout(timer);
    if (!S || !window.BCMap?.glide) { timer = setTimeout(nextShot, 2000); return; }
    const n = shot++, firms = S.firms.filter((f) => f.x != null);
    let ms = 15000;
    const ev = hot.pop();
    if (n % 6 === 0) {
      window.BCMap.glide(0, 0, 'fit', 7000, [0, 0, 0.01], off() * 0.6);
      const held = S.customers.filter((c) => c.holder != null).length;
      caption(`<div class="lg">🗺️</div><div><div class="k">Überblick</div><b>Die ganze Stadt</b><span>${S.firms.length} Firmen kämpfen um ${S.customers.length} Kunden, ${held} sind schon vergeben.</span></div>`);
      ms = 14000;
    } else if (n % 4 === 2 && (S.activity.trips || []).some((t) => t.who?.length)) {
      // Verfolgerszene: ein Firmenwagen auf dem Weg zum Kunden, Kamera fährt nah mit
      const trips = S.activity.trips.filter((t) => t.who?.length), fresh = trips.filter((t) => !followed.has(tripKey(t)));
      const t = pick(fresh.length ? fresh : trips), f = S.firms.find((x) => x.id === t.firmId);
      followed.add(tripKey(t)); if (followed.size > 40) followed.clear();
      const names = t.who.length > 2 ? `${t.who[0]}, ${t.who[1]} und ${t.who.length - 2} weitere` : t.who.join(' und ');
      const dur = window.BCMap.follow ? window.BCMap.follow(t, { offX: off(), zoom: 11, dist: 17, label: t.who.length > 1 ? `${t.who[0]} +${t.who.length - 1}` : t.who[0] }) : 0;
      if (dur) {
        caption(`<div class="lg">🚐</div><div><div class="k">Unterwegs${f ? ` · ${esc(f.name)}` : ''}</div><b>${esc(names)}</b><span>auf dem Weg zu ${esc(t.cust)}${t.job ? ` · ${esc(t.job)}` : ''}</span></div>`);
        ms = Math.min(24000, dur + 2500);
      } else { timer = setTimeout(nextShot, 100); return; }
    } else if (ev && Date.now() - ev.at < 120000) {
      window.BCMap.glide(ev.x, ev.y, 3.4, 5000, drift(0.2), off());
      caption(`<div class="lg">${ev.icon}</div><div><div class="k">Gerade eben</div><b>${esc(ev.title)}</b><span>${esc(ev.sub)}</span></div>`);
      ms = 11000;
    } else if (n % 2 === 1 && firms.length) {
      const f = firms[firmIdx++ % firms.length], rank = S.firms.indexOf(f) + 1;
      window.BCMap.glide(f.x, f.y + 0.5, 3, 6000, drift(0.25), off());
      const who = f.bot ? 'Computer-Firma' : `Chef: ${f.owner}`;
      caption(`<div class="lg firm">${logo(f)}</div><div><div class="k">Platz ${rank} · ${esc(S.stages[f.stage] || '')}</div><b>${esc(f.name)}</b><span>${f.slogan ? `„${esc(f.slogan)}“ · ` : ''}${esc(who)} · ${f.contracts} Kunden · ${f.staff} Mitarbeiter</span></div>`);
    } else {
      const ds = (S.map.districts || []).filter((d) => d.unlocked !== false), d = pick(ds.length ? ds : S.map.districts || []);
      if (!d) { timer = setTimeout(nextShot, 3000); return; }
      const cs = S.customers.filter((c) => c.d === d.id), held = cs.filter((c) => c.holder != null);
      const lead = Object.entries(held.reduce((a, c) => ((a[c.holder] = (a[c.holder] || 0) + 1), a), {})).sort((a, b) => b[1] - a[1])[0];
      const lf = lead && S.firms.find((f) => f.id === Number(lead[0]));
      window.BCMap.glide((d.x0 + d.x1) / 2, (d.y0 + d.y1) / 2, 2.2, 7000, drift(0.4), off());
      caption(`<div class="lg">📍</div><div><div class="k">Stadtteil</div><b>${esc(d.name)}</b><span>${cs.length} Kunden${lf ? ` · hier vorn: ${esc(lf.name)} (${lead[1]})` : held.length ? '' : ' · noch alles offen'}</span></div>`);
    }
    timer = setTimeout(nextShot, ms);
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
