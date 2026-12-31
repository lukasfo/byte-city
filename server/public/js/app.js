/*
 * Byte City – Oberfläche
 * Holt den Spielstand vom Server (/api/state), zeigt ihn an und schickt Aktionen an /api/action.
 * Die Spiellogik läuft komplett auf dem Server. Die Karte zeichnet js/map3d.js (3D, three.js).
 */
(function () {
  'use strict';

  /* ---------- Hilfen ---------- */
  const $ = (id) => document.getElementById(id);
  const nf = new Intl.NumberFormat('de-DE');
  const eur = (v) => `${nf.format(Math.round(v))} €`;
  const pad = (n) => String(n).padStart(2, '0');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // Spieldatum: 1 Monat = 1 Spielwoche (7 Tage), 1 Jahr = 12 Monate. Der Tag zählt in jedem Monat wieder ab 1.
  const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const MON_SHORT = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'];
  const gday = (t) => `${Math.floor((t % 168) / 24) + 1}. ${MON_SHORT[Math.floor(t / 168) % 12]}`;
  const gyear = (t) => Math.floor(t / (168 * 12)) + 1;
  const gameClock = (t) => `${pad(Math.floor(t % 24))}:${pad(Math.floor((t * 60) % 60))}`;
  const gt = (t) => `${gday(t)}, ${gameClock(t)}`;
  function dur(h) {
    if (h < 1) return `${Math.max(1, Math.ceil(h * 60))} Min.`;
    if (h >= 48) return `${Math.round(h / 24)} Tage`;
    const total = Math.round(h * 60), H = Math.floor(total / 60), M = total % 60;
    return `${H} Std.${M ? ` ${M} Min.` : ''}`;
  }

  async function api(path, body) {
    const opt = body === undefined ? { credentials: 'same-origin' }
      : { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
    const res = await fetch(path, opt);
    let data = {};
    try { data = await res.json(); } catch { /* leer */ }
    if (res.status === 401 && path !== '/api/login') { showAuth(); throw new Error(data.error || 'Bitte melde dich an.'); }
    if (!res.ok) throw new Error(data.error || `Fehler ${res.status}`);
    return data;
  }

  // Fehler im Browser landen im Fehlerprotokoll der Verwaltung (höchstens 5 pro Seitenaufruf, jeder nur einmal)
  const sentErr = new Set();
  function reportError(message, stack, where) {
    if (!session?.user || sentErr.size >= 5) return;
    const m = String(message || '').slice(0, 300);
    if (!m || sentErr.has(m) || /ResizeObserver loop|Script error\.?$/.test(m)) return;
    sentErr.add(m);
    fetch('/api/clienterror', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message: m, stack: String(stack || '').slice(0, 2000), where: `${where || ''} ${navigator.userAgent}`.trim().slice(0, 200) }) }).catch(() => {});
  }
  window.addEventListener('error', (e) => {
    // nur eigene Skripte melden, keine Fehler von Browser-Erweiterungen
    if (e.filename && !e.filename.startsWith(location.origin)) return;
    reportError(e.message, e.error?.stack, e.filename ? `${e.filename.replace(location.origin, '').replace(/\?.*$/, '')}:${e.lineno}` : '');
  });
  window.addEventListener('unhandledrejection', (e) => { const r = e.reason; if (r instanceof Error && !r.stack?.includes(location.origin)) return; reportError(r?.message || String(r), r?.stack, 'Promise'); });

  // Sanftes Aktualisieren: Nur was sich geändert hat, wird im DOM angefasst. So flackert nichts,
  // Animationen laufen nicht neu an und Eingaben, Fokus und Scrollposition bleiben erhalten.
  const tpl = document.createElement('template');
  function morph(target, html) {
    tpl.innerHTML = html;
    BCIcons.iconize(tpl.content); // Emojis schon vorher ersetzen, sonst würde jedes Neuzeichnen die Symbole austauschen
    patchChildren(target, tpl.content);
    target.querySelectorAll('input[type=range]').forEach(fillRange);
  }
  // Füllung der Regler bis zum Griff (Aussehen in index.html)
  function fillRange(r) { r.style.setProperty('--p', (r.value - r.min) / (r.max - r.min)); }
  function patchChildren(oldP, newP) {
    const oldK = [...oldP.childNodes], newK = [...newP.childNodes];
    for (let i = 0; i < newK.length; i++) {
      const o = oldK[i], n = newK[i];
      if (!o) { oldP.appendChild(n.cloneNode(true)); continue; }
      if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName) { oldP.replaceChild(n.cloneNode(true), o); continue; }
      if (o.nodeType === 3 || o.nodeType === 8) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; continue; }
      if (o.nodeType !== 1) continue;
      patchAttrs(o, n);
      patchChildren(o, n);
    }
    for (let i = oldK.length - 1; i >= newK.length; i--) oldK[i].remove();
  }
  function patchAttrs(o, n) {
    for (const { name } of [...o.attributes]) if (!n.hasAttribute(name)) o.removeAttribute(name);
    for (const { name, value } of [...n.attributes]) if (o.getAttribute(name) !== value) o.setAttribute(name, value);
    // Eigenschaften von Eingabefeldern nur ändern, wenn gerade niemand darin tippt oder schiebt
    if ((o.tagName === 'INPUT' || o.tagName === 'SELECT' || o.tagName === 'TEXTAREA') && o !== document.activeElement) {
      if (o.type === 'checkbox' || o.type === 'radio') o.checked = n.hasAttribute('checked');
      else if (o.tagName === 'SELECT') { const v = n.querySelector('option[selected]')?.value; if (v != null && o.value !== v) o.value = v; }
      else if (n.hasAttribute('value') && o.value !== n.getAttribute('value')) o.value = n.getAttribute('value');
    }
    if (o.tagName === 'DETAILS') o.open = n.hasAttribute('open');
  }

  const KIND_ICON = { ok: '✅', ko: '⚠️', ask: '🔔', fun: '😄', auto: '🤖', unlock: '✨', tut: '🎉' };
  function toast(m, kind) {
    const box = $('toasts'), t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = `<span aria-hidden="true">${KIND_ICON[kind] || '💬'}</span><span>${esc(m)}</span>`;
    if (kind === 'tut') t.classList.add('yay');
    box.appendChild(t);
    while (box.children.length > 3) box.firstChild.remove();
    // Lesedauer nach Textlänge (etwa 5 bis 15 Sekunden), beim Drüberfahren pausieren, Antippen schließt
    let left = Math.min(15000, 5000 + String(m).length * 70), since = Date.now(), timer;
    const go = () => { since = Date.now(); timer = setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 350); }, left); };
    t.addEventListener('mouseenter', () => { clearTimeout(timer); left -= Date.now() - since; });
    t.addEventListener('mouseleave', () => { left = Math.max(left, 1500); go(); });
    t.addEventListener('click', () => { clearTimeout(timer); t.classList.add('out'); setTimeout(() => t.remove(), 350); });
    go();
  }

  /* ---------- Zustand ---------- */
  let K = null;            // Katalog: Leistungen, Stufen, Rollen …
  let S = null;            // Spielstand vom Server
  let receivedAt = 0;      // wann S ankam (für flüssige Uhr)
  let session = null;      // { user, setup, needsInvite }
  const ui = { tab: 'tenders', drawer: false, sel: null, selFirm: null, draft: {}, confirm: '', history: null, reportShown: false, open: {}, secs: {} };
  let pollTimer = null;

  /* ---------- Neue Version ---------- */
  // Stand der eigenen Skripte (das ?v=… an app.js, siehe server/src/assets.js). Meldet /api/state einen anderen
  // Stand, läuft hier noch das alte Spiel: Dann laden wir neu, sobald es niemanden stört (Tab im Hintergrund oder
  // 15 Sekunden keine Eingabe, kein Fenster offen, nichts halb getippt). Offenes Menü und Regler-Entwürfe kommen mit.
  const BUILD = (() => { try { return new URL(document.currentScript.src).searchParams.get('v'); } catch { return null; } })();
  let lastInput = Date.now();
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(ev, () => { lastInput = Date.now(); }, { capture: true, passive: true });
  try { // nach dem Neuladen: Menü, aufgeklappte Abschnitte und Entwürfe wiederherstellen
    const r = JSON.parse(sessionStorage.getItem('bc.resume') || 'null');
    sessionStorage.removeItem('bc.resume');
    if (r && Date.now() - r.at < 120000) for (const k of ['tab', 'drawer', 'secs', 'open', 'draft', 'feeDraft', 'msDraft']) if (r[k] !== undefined) ui[k] = r[k];
  } catch { /* egal */ }
  const typed = () => [...document.querySelectorAll('textarea, input:not([type]), input[type=text], input[type=search], input[type=email], input[type=password], input[type=number]')]
    .some((el) => el.value && el.value !== el.defaultValue);
  function reloadNow() {
    try {
      sessionStorage.setItem('bc.reloadFor', JSON.stringify({ b: ui.update, at: Date.now() }));
      sessionStorage.setItem('bc.resume', JSON.stringify({ at: Date.now(), tab: ui.tab, drawer: ui.drawer, secs: ui.secs, open: ui.open, draft: ui.draft, feeDraft: ui.feeDraft, msDraft: ui.msDraft }));
    } catch { /* dann eben ohne */ }
    location.reload();
  }
  function checkUpdate(build) {
    if (!BUILD || !build || build === BUILD) return;
    if (ui.update !== build) {
      ui.update = build;
      // Bis zum Neuladen schon den neuen Katalog holen: Der Server kann jetzt Stadtteile, Leistungen usw. schicken,
      // die der alte Katalog nicht kennt, und das Spiel soll bis dahin nicht daran scheitern
      api('/api/catalog').then((k) => { K = k; if (S) renderAll(); }).catch(() => { /* dann beim Neuladen */ });
      // Schutzschalter: Kam nach dem letzten Neuladen trotzdem wieder das alte Spiel (z. B. ein Zwischenspeicher
      // im Netz), nicht endlos neu laden, sondern nur den Hinweis mit Knopf zeigen
      let last = null; try { last = JSON.parse(sessionStorage.getItem('bc.reloadFor') || 'null'); } catch { /* egal */ }
      ui.updateManual = !!(last && last.b === build && Date.now() - last.at < 10 * 60000);
    }
    if (ui.updateManual || typed()) return;
    const a = document.activeElement, field = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
    if (document.hidden || (Date.now() - lastInput > 15000 && $('modal').hidden && !field)) reloadNow();
  }

  const cust = (id) => S.customers.find((c) => c.id === id);
  const firm = (id) => S.firms.find((f) => f.id === id);
  const me = () => S.me;
  const dname = (d) => K.DISTRICTS[d]?.name || 'Stadtrand';
  const svc = (s) => K.SERVICES[s];
  const freeStaff = (roles) => me().staff.filter((e) => !e.pid && !e.sick && !e.training && !e.fiber && e.role !== 'sales' && (!roles || roles.includes(e.role)));
  // Spielzeit läuft zwischen zwei Abfragen weiter, damit Fristen flüssig herunterzählen
  const now = () => S.t + (Date.now() - receivedAt) / 1000 / K.SPEEDS[S.speed].secPerHour;

  /* ---------- Anmeldung ---------- */
  let authMode = 'login';
  function showAuth() {
    $('demonote').hidden = !session?.demo;
    clearInterval(pollTimer); pollTimer = null;
    $('game').hidden = true; $('auth').hidden = false;
    ai.msgs = []; ai.on = false; aiShow(false);
    renderAuth();
  }
  function renderAuth(err) {
    // Frischer Server ohne Admin-Konto: erst die Verwaltung einrichten
    if (session?.setup) {
      $('authtabs').innerHTML = '';
      $('authform').innerHTML = `<p class="ok small" style="margin-top:12px"><b>Dieser Server ist noch ganz neu.</b> Lege zuerst in der Verwaltung das Admin-Konto an. Danach bekommst du dort den Einladungscode, mit dem du und deine Kollegen eure Firmen gründet.</p>
        <a class="btn" style="width:100%;display:block;text-align:center;text-decoration:none" href="/admin">Zur Verwaltung</a>`;
      return;
    }
    $('authtabs').innerHTML = [['login', 'Anmelden'], ['register', 'Registrieren']]
      .map(([k, n]) => `<button type="button" role="tab" data-auth="${k}" aria-selected="${authMode === k}">${n}</button>`).join('');
    const f = $('authform');
    if (authMode === 'login') {
      f.innerHTML = `
        <label class="field">Benutzername<input type="text" name="username" autocomplete="username" required></label>
        <label class="field">Passwort<input type="password" name="password" autocomplete="current-password" required></label>
        <div class="err">${esc(err || '')}</div>
        <button class="btn" style="width:100%">Anmelden</button>
        <p class="mute small">Passwort vergessen? Der Admin deiner Welt kann es zurücksetzen.</p>`;
    } else {
      f.innerHTML = `
        <label class="field">Benutzername (zum Anmelden)<input type="text" name="username" autocomplete="username" minlength="3" maxlength="24" required></label>
        <label class="field">Anzeigename<input type="text" name="displayName" maxlength="24" placeholder="z. B. Alex"></label>
        <label class="field">Name deiner Firma<input type="text" name="firmName" maxlength="28" placeholder="z. B. ByteBude GmbH"></label>
        <label class="field">Passwort (mindestens 8 Zeichen)<input type="password" name="password" autocomplete="new-password" minlength="8" maxlength="128" required></label>
        ${session?.needsInvite ? '<label class="field">Einladungscode (bekommst du vom Admin)<input type="text" name="invite" required autocomplete="off"></label>' : ''}
        <div class="err">${esc(err || '')}</div>
        <button class="btn" style="width:100%">Firma gründen</button>`;
    }
    f.querySelector('input')?.focus();
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-auth]');
    if (b) { authMode = b.dataset.auth; renderAuth(); }
  });
  $('authform').addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target));
    const btn = e.target.querySelector('button.btn'); btn.disabled = true;
    try {
      const r = await api(authMode === 'login' ? '/api/login' : '/api/register', data);
      session = { ...session, user: r.user };
      await startGame();
    } catch (err) {
      renderAuth(err.message);
      const f = e.target;
      for (const [k, v] of Object.entries(data)) if (k !== 'password' && f.elements[k]) f.elements[k].value = v;
    }
  });

  /* ---------- Spiel starten und abfragen ---------- */
  async function startGame() {
    if (!K) K = await api('/api/catalog');
    $('auth').hidden = true; $('game').hidden = false;
    await refresh();
    clearInterval(pollTimer);
    pollTimer = setInterval(refresh, 2000);
    if (window.BCMap) setTimeout(() => BCMap.fit && BCMap.fit(), 50);
    aiInit();
  }

  let failing = false;
  async function refresh() {
    // im Hintergrund nur alle 30 Sekunden abfragen, damit Chefsachen trotzdem im Tab-Titel auftauchen
    if (document.hidden && S && Date.now() - receivedAt < 30000) return;
    try {
      const q = [S?.mapKey ? `map=${S.mapKey}` : '', document.hidden ? 'bg=1' : ''].filter(Boolean).join('&');
      apply(await api(`/api/state${q ? `?${q}` : ''}`));
      if (failing) { failing = false; $('offline').hidden = true; }
    } catch (err) {
      if (!$('game').hidden) { failing = true; $('offline').hidden = false; }
    }
  }

  let lastLogT = null;
  function feed() {
    const log = S.me.log;
    if (lastLogT != null) {
      const fresh = log.filter((l) => l.t > lastLogT && l.kind !== 'auto' && l.kind !== '');
      if (fresh.length) toast(fresh.length === 1 ? fresh[0].text : `${fresh[0].text} (+${fresh.length - 1} weitere Meldungen)`, fresh[0].kind);
    }
    if (log.length) lastLogT = log[0].t;
  }
  let logoOn = true; // eigene Logos auf diesem Server erlaubt (kann die Verwaltung abschalten)
  function apply(data) {
    const firstLoad = !S;
    if ('logoUpload' in data) logoOn = data.logoUpload !== false;
    if (!data.map && S) { data.map = S.map; data.mapKey = S.mapKey; } // Karte unverändert, der Server hat sie weggelassen
    S = data; receivedAt = Date.now();
    checkUpdate(data.client);
    session.user = data.user;
    if (!firstLoad) feed(); else lastLogT = S.me?.log[0]?.t ?? 0;
    checkUnlocks(firstLoad);
    tutCheck(firstLoad);
    renderAll(firstLoad);
    pushMap();
    if (firstLoad && !localStorage.getItem('bc_intro')) showIntro();
    else if (S.report && !ui.reportShown) { ui.reportShown = true; ui.away = S.report; banners(); }
    tabBadge();
    // Neuer Jahresbericht: einmal als Fenster zeigen
    const yr = S.year?.years?.[0];
    if (yr && !firstLoad && Number(localStorage.getItem('bc.yearSeen') || 0) < yr.year && $('modal').hidden) { localStorage.setItem('bc.yearSeen', String(yr.year)); showModal(yearReport(yr, true)); }
    else if (yr && firstLoad && Number(localStorage.getItem('bc.yearSeen') || 0) < yr.year) setTimeout(() => { if ($('modal').hidden) { localStorage.setItem('bc.yearSeen', String(yr.year)); showModal(yearReport(yr, true)); } }, 1500);
    // Neuigkeiten nach einem Update: einmal pro Sitzung zeigen, bis der Spieler sie bestätigt
    if ('news' in data) ui.news = data.news;
    if (data.version) ui.version = data.version;
    if (ui.news && !ui.newsShown && !ui.update && $('modal').hidden && localStorage.getItem('bc_intro')) { ui.newsShown = true; showModal(newsModal(ui.news), true); }
    if ('announces' in data) ui.announces = data.announces;
    showAnnounces();
  }
  // Ankündigungen der Stadtverwaltung: bleiben, bis der Spieler sie mit „Alles klar“ bestätigt.
  // Verdrängt ein anderes Fenster sie oder wird neu geladen, kommen sie wieder.
  function showAnnounces() {
    const list = (ui.announces || []).filter((a) => a.at > (ui.announceAck || 0));
    const key = list.map((a) => a.id).join(','), open = $('modal').hidden ? null : $('modalc').querySelector('[data-announces]');
    if (open?.dataset.announces === key) return;
    if (!list.length) { if (open) $('modal').hidden = true; return; } // zurückgenommen oder woanders bestätigt
    if ((!open && !$('modal').hidden) || !localStorage.getItem('bc_intro')) return;
    const when = (at) => new Date(at).toLocaleString('de-DE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    showModal(`<div data-announces="${esc(key)}"><h2>📢 ${list.length > 1 ? 'Ankündigungen' : 'Ankündigung'}</h2><p class="mute small" style="margin-top:-4px">von der Stadtverwaltung</p>
      ${list.map((a) => `<p style="font-size:17px;overflow-wrap:anywhere">${esc(a.text)}<br><span class="mute small">${esc(when(a.at))} Uhr</span></p>`).join('')}
      <button class="btn" data-act="announce-ok" data-at="${list.at(-1).at}">Alles klar</button></div>`);
  }
  // Offene Chefsachen im Browser-Tab: Zahl im Titel und ein roter Punkt am Symbol
  let tabN = -1, iconImg = null;
  function tabBadge() {
    const n = S?.me ? S.me.decisions.length : 0;
    if (n === tabN) return;
    tabN = n;
    document.title = n ? `(${n}) Byte City` : 'Byte City';
    const link = document.querySelector('link[rel="icon"]');
    if (!link) return;
    if (!n) { link.type = 'image/svg+xml'; link.href = 'img/logo-klein.svg'; return; }
    const draw = () => {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const x = c.getContext('2d'); x.drawImage(iconImg, 0, 0, 64, 64);
      x.beginPath(); x.arc(48, 16, 15, 0, 6.2832); x.fillStyle = '#e8384f'; x.fill(); x.lineWidth = 4; x.strokeStyle = '#ffffff'; x.stroke();
      x.fillStyle = '#ffffff'; x.font = 'bold 20px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(n > 9 ? '9+' : String(n), 48, 17);
      link.type = 'image/png'; link.href = c.toDataURL('image/png');
    };
    if (iconImg?.complete) draw(); else { iconImg = new Image(); iconImg.onload = draw; iconImg.src = 'img/logo-klein.svg'; }
  }
  // Jahresbericht: Rückblick ohne Zahlenwüste, ein paar Höhepunkte
  function yearReport(y, modal) {
    const rows = [
      y.cup ? ['🏆', '<b>Jahrespokal!</b> Keine Firma ist dieses Jahr stärker gewachsen.'] : y.champ ? ['🏆', `Den Jahrespokal holt ${esc(y.champ)}.`] : null,
      ['📈', y.growth > 0 ? `Firmenwert +${eur(y.growth)}, Platz ${y.place} von ${y.of} beim Wachstum` : 'Beim Firmenwert ging es dieses Jahr nicht voran.'],
      ['💶', `${eur(y.earned)} Umsatz, ${y.done} ${y.done === 1 ? 'Projekt' : 'Projekte'} fertig`],
      y.bestMonth != null ? ['📅', `Bester Monat: ${MONTHS[y.bestMonth]}`] : null,
      y.loyal ? ['🤝', `Treuester Kunde: ${esc(y.loyal)}`] : null,
      y.star ? ['⭐', `${y.star.name === 'Du selbst' ? 'Am meisten gearbeitet hast du selbst' : `Mitarbeiter des Jahres: ${esc(y.star.name)}`} (${y.star.hours} Stunden bei Kunden)`] : null,
      y.flop ? ['💥', `Größte Panne: ${esc(y.flop)}`] : null,
    ].filter(Boolean).map(([i, t]) => `<div class="row" style="justify-content:flex-start;gap:10px;margin:6px 0"><span aria-hidden="true" style="font-size:20px">${i}</span><span>${t}</span></div>`).join('');
    return modal ? `<h2>📜 Jahresbericht Jahr ${y.year}</h2>${rows}<p class="mute small">Die Stadt läuft einfach weiter. Alle Jahresberichte stehen im Bereich Firma.</p><button class="btn" data-act="close">Weiter geht's</button>`
      : `<div class="card"><b>Jahr ${y.year}</b>${rows}</div>`;
  }

  // Eigenes Logo: Bild im Browser verkleinern (durchsichtige Ränder weg) und als PNG schicken.
  // Quadratische Logos werden 128 × 128, breite bis 192 × 128: Die zeigt die Karte ohne Rahmen im Namensschild.
  async function logoFromFile(file) {
    if (!/^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(file.type)) throw new Error('Bitte ein Bild wählen (PNG, JPG, WebP, GIF oder SVG).');
    if (file.size > 5 * 1024 * 1024) throw new Error('Das Bild ist zu groß (höchstens 5 MB).');
    const src = URL.createObjectURL(file);
    try {
      const im = new Image();
      await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error('Das Bild konnte nicht gelesen werden.')); im.src = src; });
      const w0 = im.naturalWidth || 512, h0 = im.naturalHeight || 512, k = 512 / Math.max(w0, h0);
      const c1 = document.createElement('canvas'); c1.width = Math.max(1, Math.round(w0 * k)); c1.height = Math.max(1, Math.round(h0 * k));
      const x1 = c1.getContext('2d', { willReadFrequently: true }); x1.drawImage(im, 0, 0, c1.width, c1.height);
      let bx = 0, by = 0, bw = c1.width, bh = c1.height;
      try {
        const d = x1.getImageData(0, 0, c1.width, c1.height).data;
        let x0 = c1.width, y0 = c1.height, xm = -1, ym = -1;
        for (let y = 0; y < c1.height; y++) for (let x = 0; x < c1.width; x++) if (d[(y * c1.width + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > xm) xm = x; if (y < y0) y0 = y; if (y > ym) ym = y; }
        if (xm < 0) throw new Error('Auf dem Bild ist nichts zu sehen.');
        bx = x0; by = y0; bw = xm - x0 + 1; bh = ym - y0 + 1;
      } catch (err) { if (err.name !== 'SecurityError') throw err; }
      const wide = bw / bh >= 1.4, r = Math.min((wide ? 192 : 128) / bw, 128 / bh);
      // Breite Logos behalten ihr Format, alle anderen kommen mittig auf ein Quadrat
      const cw = wide ? Math.max(16, Math.round(bw * r)) : 128, ch = wide ? Math.max(16, Math.round(bh * r)) : 128;
      const c2 = document.createElement('canvas'); c2.width = cw; c2.height = ch;
      const x2 = c2.getContext('2d'); x2.imageSmoothingQuality = 'high';
      x2.drawImage(c1, bx, by, bw, bh, (cw - bw * r) / 2, (ch - bh * r) / 2, bw * r, bh * r);
      return c2.toDataURL('image/png');
    } finally { URL.revokeObjectURL(src); }
  }
  async function logoUpload(body) {
    try {
      const r = await api('/api/logo', body);
      if (r.msg) toast(r.msg);
      apply(r); renderAll(true); window.BCSound?.play('click');
    } catch (err) { toast(err.message); }
  }

  async function act(action, quiet) {
    try {
      const r = await api('/api/action', action);
      if (r.msg && !quiet) toast(r.msg);
      apply(r);
      renderAll(true);
      return true;
    } catch (err) {
      toast(err.message);
      return false;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && S) { ui.reportShown = false; refresh(); }
  });

  /* ---------- Karte ---------- */
  let mapReady = false;
  const titleIcon = (id) => S.awards?.titles.find((t) => t.id === id)?.icon || null;
  const titleOf = (id) => S.awards?.titles.find((t) => t.id === id);
  const logoSvg = (f, size) => (window.BCLogos ? window.BCLogos.svg(f.logo, f.color, size) : '');
  // In Listen: breite eigene Logos ohne Rahmen, alles andere wie gewohnt
  const logoBadge = (f, size) => (window.BCLogos ? window.BCLogos.badge(f.logo, f.color, size) : '');
  // Kamera zum Kunden fahren, dabei den Teil der Karte meiden, den das Panel verdeckt
  function showOnMap(cid) { focusAt(cid != null ? cust(cid) : S.firms.find((f) => f.mine)); }
  function focusAt(c, zoom = 3.6) {
    if (!c || !window.BCMap?.focus) return;
    const d = $('drawer').getBoundingClientRect(), m = $('map').getBoundingClientRect(), mobile = !matchMedia('(min-width: 761px)').matches;
    const offX = !mobile && ui.drawer ? Math.max(0, m.right - d.left) / 2 : 0, offY = mobile && ui.drawer ? Math.max(0, m.bottom - d.top) / 2 : 0;
    BCMap.focus(c.x, c.y, zoom, offX, offY);
    pushMap();
  }
  window.addEventListener('bcmap-ready', () => pushMap()); // 3D-Karte kommt als Modul etwas später
  function pushMap() {
    if (!window.BCMap || !S) return;
    if (!mapReady) {
      mapReady = true;
      BCMap.init($('map'), (p) => {
        ui.sel = p && p.kind === 'customer' ? p.id : null;
        ui.selFirm = p && p.kind === 'firm' ? p.id : null;
        ui.mapHl = null; // Markierung aus Anfragen endet, sobald man selbst auf die Karte tippt
        inspector();
        if (p && (p.kind === 'customer' || p.kind === 'firm')) tutMark('map');
        renderAll(true);
      });
    }
    const colorOf = (id) => firm(id)?.color || null;
    BCMap.update({
      map: { w: S.map.w, h: S.map.h, roads: S.map.roads, districts: S.map.districts, trees: S.map.trees, water: S.map.water, sites: S.map.sites },
      // je Netz eine Leitung im Bau oder ein Verteilerkasten, ohne Besitzer ein grauer Kasten
      villages: (S.villages || []).flatMap((v) => { const own = v.nets.filter((n) => !n.rent); return own.length || v.state !== 'done' ? own.map((n, i) => ({ id: `${v.id}:${n.co}`, v: v.id, slot: i, state: n.done ? 'done' : 'build', start: n.start, end: n.end, color: colorOf(n.co) })) : [{ id: `${v.id}:`, v: v.id, slot: 0, state: 'done', color: null }]; }),
      clock: { t: S.t, speed: S.speed }, // Tageszeit und Jahreszeit auf der Karte
      customers: S.customers.map((c) => {
        return {
          id: c.id, name: c.name, x: c.x, y: c.y, district: c.d, kind: c.kind, look: c.look, seats: c.seats, scale: c.scale,
          holderColor: colorOf(c.holder) || null, holder: c.holder || null, app: c.app?.color || null,
          it: c.holder ? 1 + (c.ms?.length || 0) : 0, // sichtbare IT am Gebäude
          tender: null, // Aufträge stehen unter Anfragen, nicht auf der Karte
          flag: c.holder === me().id ? (c.mood && /unzufrieden|kündigen/.test(c.mood.text) ? 'angry' : me().tickets.some((x) => x.c === c.id) ? 'ticket' : null) : null,
          // Eigene Software-Nutzer, die unzufrieden sind, bekommen einen Käfer
          ...(!(c.holder === me().id) && c.app?.mood && /unzufrieden|kündigen/.test(c.app.mood.text) ? { flag: 'bug' } : {}),
          selected: ui.sel === c.id || ui.mapHl === c.id,
        };
      }),
      events: S.events,
      activity: S.activity,
      firms: S.firms.flatMap((f) => [
        { id: f.id, name: f.name, color: f.color, x: f.x, y: f.y, level: f.lvl, stage: f.stage, rooms: f.rooms, construction: f.construction, mine: f.mine, extras: f.extras || [],
          logo: f.logo, slogan: f.slogan, titles: [...(f.cups ? ['🏆'] : []), ...(f.titles || []).map(titleIcon).filter(Boolean)], bude: f.soft ? (f.soft.lvl === 1 ? 1 : f.soft.lvl === 0 && f.soft.building === 1 ? 2 : 0) : 0 },
        ...(f.soft?.x != null ? [{ id: f.id, name: f.name, color: f.color, x: f.soft.x, y: f.soft.y, level: f.lvl, stage: 1, rooms: [], dev: true, logo: f.logo, slogan: f.slogan,
          big: f.soft.lvl >= 3, construction: f.soft.building >= 2 ? { stage: 1, progress: 0.5 } : null, mine: f.mine, app: f.prod?.name || null }] : []),
        ...f.branches.map((b) => ({ id: f.id, name: f.name, color: f.color, x: b.x, y: b.y, level: f.lvl, stage: 1, rooms: [], branch: true, logo: f.logo, slogan: f.slogan,
          construction: b.building ? { stage: 1, progress: 0.5 } : null, mine: f.mine })),
        ...f.posts.map((b) => ({ id: f.id, name: f.name, color: f.color, x: b.x, y: b.y, level: f.lvl, stage: 1, rooms: [], branch: true, post: true, logo: f.logo, slogan: f.slogan,
          construction: b.building ? { stage: 1, progress: 0.5 } : null, mine: f.mine })),
        // Eigenes Rechenzentrum auf eigenem Grundstück
        ...(f.rz?.x != null ? [{ id: f.id, name: f.name, color: f.color, x: f.rz.x, y: f.rz.y, level: f.lvl, stage: 1, rooms: [], branch: true, rz: true, aiLevel: f.rz.aiLevel || 0, logo: f.logo, slogan: f.slogan,
          construction: f.rz.building ? { stage: 1, progress: 0.5 } : null, mine: f.mine }] : []),
      ]).concat((S.landmarks || []).map((L) => ({ id: L.co, name: L.firm, color: L.color, x: L.x, y: L.y, level: 6, stage: 1, rooms: [], branch: true, lm: L.k, lmName: L.name,
        logo: S.firms.find((f) => f.id === L.co)?.logo || null, mine: L.co === me().id }))),
    });
  }

  /* ---------- Kopfleiste, Leiste links, Freischalten ---------- */
  // Bereiche: [Schlüssel, Name, Symbol (Name in img/icons.svg), Einleitung]
  // Einheitliche Symbole statt Emojis (sehen auf jedem Gerät gleich aus), siehe img/icons.svg
  const ico = (n) => BCIcons.ico(n);
  const SEASON_ICO = { abschluss: 'jahresabschluss', ferien: 'ferien' };
  const TABS = [
    ['boss', 'Chefsachen', 'chefsachen', 'Hier landet alles, was keine Richtlinie für dich entscheidet. Entscheidest du nicht rechtzeitig, gilt die vorsichtigere Antwort.'],
    ['tenders', 'Anfragen', 'anfragen', 'Hier fragen Kunden nach Angeboten. Deine Angebote sind verdeckt, also gut überlegen.'],
    ['projects', 'Projekte', 'projekte', 'Hier siehst du, womit dein Team beschäftigt ist. Wer an einem Auftrag arbeitet, entscheidest du (oder deine Richtlinie).'],
    ['team', 'Team', 'team', 'Deine Leute und wer gerade einen Job sucht.'],
    ['customers', 'Kunden', 'kunden', 'Deine Wartungskunden bringen jeden Tag Geld, solange sie zufrieden sind.'],
    ['soft', 'Software', 'software', 'Deine Softwaresparte: Entwickler, Software-Aufträge und dein eigenes Produkt.'],
    ['net', 'Internet', 'satellite-dish', 'Hier wirst du zum Internetanbieter: Netze in den Dörfern, Tarife und Ausbau.'],
    ['firm', 'Firma', 'firma', ''],
    ['rank', 'Rangliste', 'rangliste', 'So stehen die Firmen der Stadt gerade da.'],
    ['log', 'Neues', 'neues', ''],
  ];
  const TAB = Object.fromEntries(TABS.map((t) => [t[0], t]));
  // Wann sich ein Bereich zeigt. Am Anfang nur das Nötigste, der Rest kommt mit dem Wachstum.
  const UNLOCK = {
    tenders: () => true, team: () => true, firm: () => true, log: () => true,
    projects: (m) => m.projects.length > 0 || m.done > 0,
    customers: (m) => m.contracts > 0 || m.done > 0,
    boss: (m) => m.decisions.length > 0 || m.log.some((l) => l.kind === 'ask'),
    rank: (m) => now() >= 24 || m.done > 0,
    soft: (m) => !!(m.soft && (m.soft.lvl || m.soft.build)),
    net: (m) => m.lvl >= K.FIBER.rent.lvl || S.villages.some(ownNet),
  };
  const UNLOCK_TEXT = {
    projects: 'Du hast deinen ersten Auftrag! Im Bereich „Projekte“ verteilst du dein Team darauf.',
    customers: 'Erster Wartungskunde: Im Bereich „Kunden“ siehst du, wie zufrieden er ist, und legst den Preis fest.',
    boss: 'Die erste Chefsache wartet. Solche Entscheidungen nimmt dir keine Automatik ab.',
    rank: 'Die Rangliste ist da: Schau, wie du gegen die Konkurrenz dastehst.',
    soft: 'Neu: der Bereich „Software“. Hier siehst du deine Entwickler und später dein eigenes Produkt.',
    net: 'Neu: der Bereich „Internet“. Hier versorgst du die Dörfer im Umland mit schnellem Netz.',
  };
  let unlocked = null, unlockKey = '';
  function checkUnlocks(silent) {
    const key = `bc_unlocked_${session.user.id}_${S.generation}`;
    if (key !== unlockKey) { unlockKey = key; try { unlocked = new Set(JSON.parse(localStorage.getItem(key) || '[]')); } catch { unlocked = new Set(); } ui.fresh = new Set(); }
    let changed = false;
    for (const [k] of TABS) {
      if (unlocked.has(k) || !UNLOCK[k](me())) continue;
      unlocked.add(k); changed = true;
      if (!silent && UNLOCK_TEXT[k]) { ui.fresh.add(k); toast(UNLOCK_TEXT[k], 'unlock'); }
    }
    if (changed) localStorage.setItem(key, JSON.stringify([...unlocked]));
  }
  const visibleTabs = () => TABS.filter(([k]) => unlocked?.has(k));

  /* ---------- Mini-Tutorial: erste Schritte als kleine Checkliste ---------- */
  // Jeder Schritt erledigt sich von selbst, sobald man es im Spiel getan hat. Reihenfolge ist egal.
  const TUT = [
    { k: 'map', ic: '👆', t: 'Schau dich in der Stadt um', h: 'Tippe auf ein Gebäude in der Karte, zum Beispiel auf deine Garage mit dem Fähnchen.',
      done: () => tutFlag('map'), yay: 'Schöne Gegend. Noch ist WLAN hier ein Gerücht.' },
    { k: 'bid', ic: '📋', t: 'Gib dein erstes Angebot ab', h: 'Öffne die Anfragen, tippe eine an und schieb den Preis zurecht. Tipp: Kleine Aufträge im Dorf sind ein guter Anfang.', go: 'tenders',
      done: (m) => S.tenders.some((T) => T.myBid) || m.projects.length > 0 || m.done > 0, yay: 'Angebot ist raus! Jetzt heißt es Daumen drücken.' },
    { k: 'win', ic: '🏆', t: 'Gewinn deinen ersten Auftrag', h: 'Nach der Bieterfrist entscheidet der Kunde. Zu teuer? Dann klappt es beim nächsten Mal mit einem besseren Preis.', go: 'tenders',
      done: (m) => m.projects.length > 0 || m.done > 0, yay: 'Zuschlag! Der erste Kunde vertraut dir seine IT an. Mutig.' },
    { k: 'hire', ic: '👥', t: 'Stell deine erste Verstärkung ein', h: 'Sobald mehr Arbeit da ist, als du allein schaffst: Unter Team findest du Bewerber. Der Lebenslauf verrät nur ungefähr, was jemand kann. Gehälter kosten jeden Tag, also nicht zu früh und nicht zu viele.', go: 'team',
      done: (m) => m.staff.length >= 2, yay: 'Willkommen im Team! Die Kaffeemaschine freut sich über den neuen Kunden.' },
    { k: 'pol', ic: '🤖', t: 'Wirf einen Blick auf die Richtlinien', h: 'Unter Firma legst du fest, was automatisch laufen soll, zum Beispiel Projekte verteilen oder Einstellen. Was der Vertrieb tut, steht dort unter Vertrieb. Die großen Entscheidungen bleiben bei dir.', go: 'firm',
      done: () => tutFlag('pol'), yay: 'Gut. Jetzt arbeitet die Firma auch, wenn du schläfst.' },
    { k: 'done', ic: '🛠️', t: 'Schließ dein erstes Projekt ab', h: 'Deine Leute arbeiten von selbst daran. Unter Projekte kannst du weitere Leute zuweisen, damit es schneller geht.', go: 'projects',
      done: (m) => m.done > 0, yay: 'Erstes Projekt fertig, und ein Wartungsvertrag obendrauf. Ab jetzt kommt jeden Tag Geld rein.' },
  ];
  const tutKey = () => `bc_tut_${session.user.id}_${S.generation}`;
  let tutState = null, tutLoaded = '';
  function tutLoad() {
    if (tutLoaded === tutKey()) return;
    tutLoaded = tutKey();
    try { tutState = JSON.parse(localStorage.getItem(tutLoaded) || 'null'); } catch { tutState = null; }
    // Wer schon weiter ist (z. B. bestehende Firma), bekommt das Tutorial gar nicht erst
    if (!tutState) tutState = { done: [], flags: {}, hidden: me().done > 2 || me().lvl >= 20 };
  }
  const tutSave = () => localStorage.setItem(tutKey(), JSON.stringify(tutState));
  function tutFlag(k) { return !!tutState?.flags[k]; }
  function tutMark(k) { if (!S || !tutState || tutState.flags[k]) return; tutState.flags[k] = true; tutSave(); tutCheck(); }
  function tutCheck(silent) {
    if (!S) return;
    tutLoad();
    let changed = false;
    for (const st of TUT) {
      if (tutState.done.includes(st.k) || !st.done(me())) continue;
      tutState.done.push(st.k); changed = true;
      if (!silent && !tutState.hidden) { toast(`${st.ic} ${st.yay}`, 'tut'); window.BCSound?.play?.('notify'); }
      if (ui.hint === st.go) ui.hint = null;
    }
    if (changed) {
      if (tutState.done.length === TUT.length && !tutState.hidden && !silent) { tutState.finished = true; toast('Erste Schritte geschafft! Ab jetzt bist du auf dich gestellt. Viel Erfolg, Chef!', 'tut'); }
      tutSave();
    }
    tutorial();
  }
  // Ziele: nach dem Tutorial an derselben Stelle. Zugeklappt nur ein kleiner Knopf (Zustand im Browser gemerkt),
  // ein Punkt daran zeigt, dass seit dem letzten Aufklappen ein Ziel geschafft wurde.
  const goalsPref = () => { try { return JSON.parse(localStorage.getItem('bc.goals') || '{}'); } catch { return {}; } };
  function goalsCard(box) {
    const G = S.goals, pill = $('goalpill');
    if (!G || ui.goalsHidden) { box.hidden = true; pill.hidden = true; return; }
    const pref = goalsPref();
    const done = G.list.filter((g) => g.done).length, open = !!pref.open;
    const seen = pref.w === G.weekEnd ? pref.seen || 0 : 0;
    if (open && (pref.w !== G.weekEnd || seen !== done)) localStorage.setItem('bc.goals', JSON.stringify({ open, w: G.weekEnd, seen: done }));
    const fresh = !open && done > seen;
    // Knopf rechts neben der Firmenkarte, die Liste klappt darunter auf
    const ph = `<b style="--goals:${100 * done / (G.list.length || 1)}%">${done}/${G.list.length}</b><span class="sr">Ziele diese Woche${fresh ? ', neues Ziel geschafft' : ''}</span>`;
    if (pill.dataset.h !== ph) { pill.innerHTML = ph; pill.dataset.h = ph; }
    pill.classList.toggle('fresh', fresh);
    pill.setAttribute('aria-expanded', open);
    pill.title = open ? 'Ziele einklappen' : 'Ziele anzeigen';
    pill.hidden = false;
    if (!open) { if (!box.hidden) { box.hidden = true; delete box.dataset.h; if (!$('inspector').hidden) fitInspector(); } return; }
    let html = `<button class="tutcur goalhead" data-act="goals-toggle" aria-expanded="true" title="Ziele einklappen"><span class="ic" aria-hidden="true">🎯</span><b>Ziele</b><span class="small mute">${done} von ${G.list.length} diese Woche</span><span class="goalx" aria-hidden="true">▴</span></button>`;
    if (G.career.next) html += `<div class="small mute" style="margin:2px 0 0 4px">Nächster großer Schritt: <b>${esc(G.career.next)}</b></div>`;
    html += `<div class="goals">${G.list.map((g) => `<div class="goal${g.done ? ' ok' : ''}"><span aria-hidden="true">${g.done ? '✅' : g.icon}</span><span>${esc(g.text)}${!g.done && g.n > 1 ? `<small class="mute"> · ${g.have} von ${g.n}</small>` : ''}</span></div>`).join('')}</div>
        <div class="small mute">Jedes Ziel bringt ${eur(G.list[0]?.bonus || 0)} und etwas Ruf. Die Woche läuft noch ${dur(G.weekEnd - now())}.</div>
        <div class="small mute" style="margin-top:4px">Firmenkarriere: Schritt ${Math.min(G.career.step, G.career.of)} von ${G.career.of}</div>`;
    const changed = box.hidden || html !== box.dataset.h;
    if (html !== box.dataset.h) { morph(box, html); box.dataset.h = html; }
    box.hidden = false;
    if (changed && !$('inspector').hidden) fitInspector();
  }
  function tutorial() {
    const box = $('tutorial');
    if (!tutState || tutState.hidden || tutState.done.length === TUT.length) { ui.hint = null; return goalsCard(box); }
    // Weiter vorne anknüpfen: der erste offene Schritt nach dem letzten erledigten, sonst der erste offene
    const last = Math.max(-1, ...TUT.map((st, i) => (tutState.done.includes(st.k) ? i : -1)));
    const cur = TUT.find((st, i) => i > last && !tutState.done.includes(st.k)) || TUT.find((st) => !tutState.done.includes(st.k));
    const n = tutState.done.length;
    const html = `<div class="row"><b>🎓 Erste Schritte</b><span class="small mute">${n} von ${TUT.length}</span></div>
      <div class="tutbar">${TUT.map((st) => `<i class="${tutState.done.includes(st.k) ? 'on' : st === cur ? 'cur' : ''}" title="${esc(st.t)}"></i>`).join('')}</div>
      <button class="tutcur" data-act="tut-toggle" aria-expanded="${!ui.tutMin}"><span class="ic" aria-hidden="true">${cur.ic}</span><b>${esc(cur.t)}</b></button>
      ${ui.tutMin ? '' : `<div class="small mute" style="margin:4px 0 8px">${esc(cur.h)}</div>
      <div class="row">${cur.go ? `<button class="btn small" data-act="tut-go" data-k="${cur.go}">Zeig mir wo</button>` : '<span></span>'}<button class="linkbtn small" data-act="tut-hide">Tutorial ausblenden</button></div>`}`;
    $('goalpill').hidden = true;
    if (html !== box.dataset.h) { morph(box, html); box.dataset.h = html; }
    box.hidden = false;
  }

  function hudMetric(icon, value, label, tab) {
    const attrs = unlocked?.has(tab) ? `data-act="tab" data-k="${tab}" title="${TAB[tab][1]} öffnen"` : 'disabled';
    return `<button class="pill opt ${icon}" ${attrs}><span class="ic" aria-hidden="true">${ico(icon)}</span><span><b>${value}</b><small>${label}</small></span></button>`;
  }

  function hudMoney(value) {
    if (Math.abs(value) < 1e6) return eur(value);
    return `<span class="hud-full">${eur(value)}</span><span class="hud-short">${keur(value)} €</span>`;
  }

  let lastCash = null, lastHud = '', lastBanner = '', lastDock = '';
  function stats() {
    const m = me(), fixNet = m.contractIncome - m.dailyCost, net = m.avgNet ?? fixNet;
    $('worldname').textContent = `Stufe ${m.lvl} · ${K.LEVELS[m.lvl].name}`;
    $('firmname-hud').textContent = m.name;
    const firmLabel = `${m.name} · ${$('worldname').textContent}${session.demo ? ' · Demo' : ''}`;
    $('hudfirm').title = firmLabel;
    $('hudfirm').setAttribute('aria-label', 'Firma öffnen: ' + firmLabel);
    // Oben rechts das eigene Firmenlogo statt des Anfangsbuchstabens (nur neu zeichnen, wenn es sich ändert)
    const ub = $('userbtn'), mf = S.firms.find((f) => f.mine), lk = window.BCLogos && mf ? JSON.stringify([mf.logo, m.color]) : '';
    if (ub.dataset.lk !== lk) {
      ub.dataset.lk = lk;
      if (lk) ub.innerHTML = logoSvg({ logo: mf.logo, color: m.color }, 40);
      else ub.textContent = (session.user.displayName || '?').slice(0, 1).toUpperCase();
      ub.classList.toggle('haslogo', !!lk);
    }
    $('userbtn').title = `Konto: ${session.user.displayName}`;
    $('testbtn').hidden = !testAllowed();
    $('demotag').hidden = !session.demo;
    const t = now(), date = gday(t), time = gameClock(t);
    const seasons = S.calendar?.seasons.map((x) => ` <span title="${esc(x.text)}">${SEASON_ICO[x.id] ? ico(SEASON_ICO[x.id]) : x.icon}</span>`).join('') || '';
    const year = S.calendar ? `Jahr ${gyear(t)}` : 'Spielzeit';
    const daily = `${m.avgNet != null ? '≈ ' : ''}${sgn(net)}`;
    const html = [
      `<button class="pill${net < 0 ? ' loss' : ''}" id="cashpill" data-act="hud-fin" title="Finanzen · ${eur(m.cash)} · ${daily} am Tag" aria-label="Finanzen: ${eur(m.cash)}, ${daily} am Tag">
        <span class="ic" aria-hidden="true">${ico('geld')}</span>
        <span><b class="${m.cash < 0 ? 'neg' : ''}">${hudMoney(m.cash)}</b><small>${m.avgNet != null ? '≈ ' : ''}${net > 0 ? '+' : net < 0 ? '−' : ''}${hudMoney(Math.abs(net))}/Tag</small></span></button>`,
      hudMetric('ruf', nf.format(Math.round(m.rep)), 'Ruf', 'firm'),
      hudMetric('team', `${m.staff.filter((e) => !e.temp).length}/${m.maxStaff}${m.staff.some((e) => e.temp) ? ` +${m.staff.filter((e) => e.temp).length}` : ''}`, 'Team', 'team'),
      hudMetric('vertraege', m.contracts, 'Verträge', 'customers'),
      `<div class="pill uhr" title="${gt(t)} · ${year}"><span class="ic" aria-hidden="true">${ico('uhr')}</span>
        <span><b><span class="hud-full">${date}, </span>${time}</b><small><span class="hud-short">${date}</span><span class="hud-year"><span class="hud-short"> · </span>${year}</span>${seasons}</small></span></div>`,
    ].join('');
    if (html !== lastHud) { morph($('stats'), html); lastHud = html; }
    if (lastCash != null && Math.round(m.cash) !== Math.round(lastCash)) {
      const el = $('cashpill'); el.classList.remove('flash-up', 'flash-down'); void el.offsetWidth; el.classList.add(m.cash > lastCash ? 'flash-up' : 'flash-down');
    }
    lastCash = m.cash;
    banners();
  }
  function banners() {
    const ev = S.event, nd = me().decisions.length;
    const html = (nd && !(ui.drawer && ui.tab === 'boss') ? `<button class="banner boss" data-act="tab" data-k="boss">${ico('chefsachen')} ${nd} Chefsache${nd > 1 ? 'n warten' : ' wartet'} auf dich</button>` : '')
      + (ev ? `<button class="banner glass${ui.evOpen ? ' open' : ''}" data-act="evtoggle" aria-expanded="${!!ui.evOpen}"><span aria-hidden="true">${ev.good ? '🎉' : '🌩️'}</span><span class="t"><b>${esc(ev.name)}</b><span class="event-text"> · ${esc(ev.text)}</span> <span class="event-time">Noch ${dur(ev.until - now())}.</span></span></button>` : '');
    const upd = ui.update ? `<button class="banner glass upd" data-act="reload"><span aria-hidden="true">✨</span><span class="t"><b>Neue Version von Byte City ist da.</b> ${ui.updateManual ? 'Bitte einmal neu laden.' : 'Das Spiel lädt gleich kurz neu, oder jetzt tippen.'}</span></button>` : '';
    const html2 = upd + awayCard() + html;
    if (html2 !== lastBanner) { morph($('banners'), html2); lastBanner = html2; }
  }
  function tabs() {
    const m = me();
    const open = S.tenders.filter((T) => !T.myBid && !T.lock).length;
    const idleProjects = m.projects.filter((P) => !m.staff.some((e) => e.pid === P.id)).length;
    const unhappy = S.customers.filter((c) => c.holder === m.id && c.mood && /unzufrieden|kündigen/.test(c.mood.text)).length;
    const badge = { tenders: open, projects: idleProjects, boss: m.decisions.length, customers: unhappy };
    const btn = ([k, n, ic]) => `<button class="dk${ui.fresh?.has(k) ? ' new' : ''}${ui.hint === k ? ' hint' : ''}" data-act="tab" data-k="${k}" aria-pressed="${ui.drawer && ui.tab === k}" title="${n}"><span class="ic" aria-hidden="true">${ico(ic)}</span>${n}${badge[k] ? `<span class="badge">${badge[k]}</span>` : ''}</button>`;
    // Handy: höchstens fünf Knöpfe in der Leiste, der Rest steckt hinter „Mehr“
    const all = visibleTabs(), narrow = matchMedia('(max-width:760px)').matches, cut = narrow && all.length > 5;
    const main = cut ? all.slice(0, 4) : all, rest = cut ? all.slice(4) : [];
    if (!cut) ui.moreOpen = false;
    const restOn = rest.some(([k]) => ui.drawer && ui.tab === k), restNew = rest.some(([k]) => ui.fresh?.has(k) || ui.hint === k);
    const restBadge = rest.reduce((a, [k]) => a + (badge[k] || 0), 0);
    const html = main.map(btn).join('') + (cut ? `<button class="dk${restNew ? ' new' : ''}" data-act="more" aria-expanded="${!!ui.moreOpen}" aria-pressed="${restOn || !!ui.moreOpen}" title="Mehr"><span class="ic" aria-hidden="true">${ico('mehr')}</span>Mehr${restBadge ? `<span class="badge">${restBadge}</span>` : ''}</button>` : '');
    if (html !== lastDock) { morph($('dock'), html); lastDock = html; }
    const menu = $('moremenu'), mh = ui.moreOpen ? rest.map(btn).join('') : '';
    if (menu.dataset.h !== mh) { menu.innerHTML = mh; menu.dataset.h = mh; }
    menu.hidden = !ui.moreOpen;
    const t = TAB[ui.tab] || TAB.tenders;
    if ($('dicon').dataset.ic !== t[2]) { $('dicon').innerHTML = ico(t[2]); $('dicon').dataset.ic = t[2]; } $('dtitle').textContent = t[1];
    document.body.classList.toggle('drawer-open', !!ui.drawer);
  }
  // Aufklappbarer Abschnitt, der sich seinen Zustand merkt
  function sec(id, title, body, open = false, extra = '') {
    const o = ui.secs[id] ?? open;
    return `<details class="sec" data-sec="${id}"${o ? ' open' : ''}><summary>${title}${extra ? ` <small>${extra}</small>` : ''}</summary><div class="in">${body}</div></details>`;
  }
  const empty = (ic, text) => `<div class="empty"><span class="big" aria-hidden="true">${ic}</span>${text}</div>`;

  /* ---------- Chefsachen ---------- */
  function pBoss() {
    const ds = me().decisions, t = now();
    let h = ds.length ? ds.map((D) => `<div class="card hl"><div>${esc(D.text)}</div>
      <div class="mute small" style="margin-top:4px">⏳ noch ${dur(D.until - t)}</div>
      <div class="row" style="margin-top:10px;justify-content:flex-start">${D.options.map(([k, label]) => `<button class="btn${k === 'no' ? ' sec' : ''} small" data-act="decide" data-id="${D.id}" data-c="${k}">${esc(label)}</button>`).join('')}</div></div>`).join('')
      : empty('☕', 'Gerade ist nichts zu entscheiden. Ab und zu wollen Mitarbeiter mehr Gehalt, in Projekten taucht etwas Unerwartetes auf, die Konkurrenz will dir einen Kunden abnehmen oder es brennt irgendwo.');
    h += bankBox(me());
    const auto = me().log.filter((l) => l.kind === 'auto').slice(0, 12);
    h += sec('bossauto', '🤖 Zuletzt automatisch passiert', `<div class="log">${auto.map((l) => `<p class="auto"><time>${gt(l.t)}</time>${esc(l.text)}</p>`).join('') || '<p class="mute">Noch nichts.</p>'}</div>`);
    return h;
  }

  // Bewerber nebeneinander: nur, was ohnehin sichtbar ist (Lebenslauf, Gehalt), dazu die Was-wäre-wenn-Rechnung
  function appCompare(list, m, canHire) {
    if (list.length < 2) return '';
    const best = (f, low) => { const v = list.map(f); return low ? Math.min(...v) : Math.max(...v); };
    const lo = best((a) => a.sal, true), hi = best((a) => (a.cvMin + a.cvMax) / 2);
    const cv = (a) => (a.cvMin === a.cvMax ? `Stufe ${a.cvMin}` : `Stufe ${a.cvMin} bis ${a.cvMax}`);
    const left = (a) => { const h = a.until - S.t; return h <= 0 ? 'gleich weg' : h < 24 ? `noch ${Math.ceil(h)} Std.` : Math.round(h / 24) === 1 ? 'noch 1 Tag' : `noch ${Math.round(h / 24)} Tage`; };
    const row = (label, f) => `<tr><td class="mute">${label}</td>${list.map((a) => `<td>${f(a)}</td>`).join('')}</tr>`;
    return `<div class="card"><div class="row"><b>⚖️ Vergleich</b><button class="linkbtn small" data-act="cmpclear">Leeren</button></div>
      <table class="users cmp"><tr><td></td>${list.map((a) => `<td><b>${esc(a.name)}</b></td>`).join('')}</tr>
      ${row('Rolle', (a) => esc(K.ROLES[a.role]))}
      ${row('Laut Lebenslauf', (a) => `<span class="${(a.cvMin + a.cvMax) / 2 === hi ? 'ok' : ''}">${cv(a)}</span>${a.back ? ' 🪃' : ''}`)}
      ${row('Gehalt pro Tag', (a) => `<span class="${a.sal === lo ? 'ok' : ''}">${eur(a.sal)}</span>`)}
      ${row('Danach pro Tag', (a) => sgn((m.avgNet ?? -m.dailyCost) - a.sal))}
      ${row('Bewerbung', (a) => left(a))}
      ${list.some((a) => a.note || a.back?.trait) ? row('Bekannt', (a) => [a.note ? `<i>${esc(a.note)}</i>` : '', a.back?.trait ? `<b class="${a.back.trait.good ? 'ok' : 'ko'}">${esc(a.back.trait.name)}</b>` : ''].filter(Boolean).join(' · ') || '–') : ''}
      ${row('', (a) => `<button class="btn small" data-act="hire" data-a="${a.id}" ${canHire(a) ? '' : 'disabled'}>Einstellen</button>`)}</table>
      <div class="mute small" style="margin-top:4px">Was jemand wirklich kann, zeigt sich erst bei der Arbeit.</div></div>`;
  }
  // Was wäre, wenn: Wie steht die Firma pro Tag da, wenn diese Person dazukommt? Gerechnet mit dem bisherigen
  // Tagesschnitt (Einnahmen minus alle Kosten), also ohne die Aufträge, die die neue Person bringt.
  function hireCalc(m, sal) {
    const base = m.avgNet ?? -m.dailyCost, after = base - sal;
    let t, c = '';
    if (after >= 0) t = `📈 Danach bleibst du im Schnitt bei etwa ${sgn(after)} pro Tag.`;
    else if (m.cash <= 0) { t = '📉 Dein Konto ist schon im Minus. Mit dieser Person wird es pro Tag noch teurer.'; c = 'ko'; }
    else {
      const days = Math.floor(m.cash / -after);
      t = `⏳ Danach ${m.avgNet == null ? 'kostet die Firma' : 'verlierst du im Schnitt'} etwa ${eur(-after)} pro Tag. Ohne neue Aufträge reicht dein Geld ${days > 60 ? 'noch über 60 Tage' : days < 1 ? 'keinen ganzen Tag mehr' : `noch etwa ${days === 1 ? 'einen Tag' : `${days} Tage`}`}.`;
      if (days < 7) c = 'ko';
    }
    return `<div class="small ${c || 'mute'}" style="margin-top:4px">${t}</div>`;
  }
  // Spezialisierung: ein Schwerpunkt ab K.SPEC.lvl. Nur Texte, keine Zahlen (die bleiben verdeckt).
  function specSection(m) {
    const SP = K.SPEC, cur = m.spec && K.SPECS[m.spec];
    if (m.lvl < SP.lvl) return `<p class="mute small" style="margin:0">Ab Stufe ${SP.lvl} wählst du einen Schwerpunkt: Security, Managed Services, Software, Systemhaus oder Internetanbieter. Er gibt dir in deinem Bereich einen kleinen Vorsprung.</p>`;
    const wait = m.specNext != null && m.specNext > S.t ? Math.ceil((m.specNext - S.t) / 24) : 0;
    const intro = cur
      ? `Deine Firma ist <b>${cur.icon} ${esc(cur.name)}</b>. Ein Wechsel kostet ${eur(SP.switchPrice)}${wait ? ` und geht erst in ${wait === 1 ? 'einem Spieltag' : `${wait} Spieltagen`}` : ''}.`
      : 'Wähle einen Schwerpunkt für deine Firma. In deinem Bereich hast du dann einen kleinen Vorsprung, alle anderen Aufträge laufen wie bisher. Die erste Wahl ist kostenlos, ein späterer Wechsel kostet Geld.';
    return `<p class="mute small" style="margin-top:0">${intro}</p>` + Object.entries(K.SPECS).map(([k, x]) => {
      const on = m.spec === k;
      const btn = on ? '<span class="tag ok">✓ aktiv</span>'
        : `<button class="btn ${cur ? 'sec ' : ''}small" data-act="spec" data-v="${k}" ${cur && (wait || m.cash < SP.switchPrice) ? 'disabled' : ''}>${cur ? (ui.confirm === `spec${k}` ? `Wirklich wechseln? ${eur(SP.switchPrice)}` : `Wechseln (${eur(SP.switchPrice)})`) : 'Spezialisieren'}</button>`;
      return `<div class="card${on ? ' on' : ''}"><div class="row"><b>${x.icon} ${esc(x.name)}</b>${btn}</div>
        <div class="small" style="margin-top:2px">${esc(x.text)}</div>
        <div class="small">＋ ${esc(x.plus)}</div></div>`;
    }).join('');
  }
  // Hausbank: Kredit bei knapper Kasse, Rückzahlung läuft automatisch
  // Wann die Bank nach einer Überbrückung wieder Gehälter freigibt
  const bridgeWait = (m) => { const h = (m.bridgeUntil ?? S.t) - S.t; return h > 0 ? `In ${dur(h)} gibt die Bank wieder Gehälter frei, der Rest läuft dann wie ein normaler Kredit weiter.` : 'Die Bank gibt gleich wieder Gehälter frei.'; };
  function bankBox(m) {
    const amounts = [1000, 3000, 8000].filter((x) => x <= m.creditRoom);
    const body = `<p class="small" style="margin-top:0">${m.loan ? `Offener Kredit: <b>${eur(m.loan)}</b>. Wird automatisch abbezahlt, sobald genug Geld da ist.` : 'Kein Kredit offen.'}
      Wird es richtig knapp, springt die Bank von selbst ein (Überbrückungskredit, etwas teurer).</p>
      ${m.bridge ? `<div class="card small" style="margin:8px 0"><b>Überbrückung: noch ${eur(m.bridge)}</b><br>${bridgeWait(m)}${m.cash >= m.bridge ? ' Zahlst du die Überbrückung vorher zurück, geht es sofort wieder.' : ''}
        ${m.cash >= m.bridge ? `<div style="margin-top:6px"><button class="btn small" data-act="repay" data-bridge="1">Überbrückung zurückzahlen (${eur(m.bridge)})</button></div>` : ''}</div>` : ''}
      <div class="chips">${amounts.map((x) => `<button class="chip" data-act="loan" data-v="${x}">+ ${eur(x)} leihen</button>`).join('') || '<span class="mute small">Mehr gibt die Bank gerade nicht.</span>'}
      ${m.loan && m.cash >= m.loan ? `<button class="chip" data-act="repay" data-v="${m.loan}">Alles zurückzahlen</button>` : ''}</div>
      <p class="mute small">Ein normaler Kredit kostet 8 % Gebühr. Wie viel die Bank gibt, hängt von Stufe und Wartungseinnahmen ab.</p>`;
    return sec('bank', '🏦 Hausbank', body, m.cash < 0 || m.bridge > 0, m.bridge ? 'Überbrückung läuft' : m.loan ? eur(m.loan) : '');
  }

  /* ---------- Aufträge ---------- */
  const SICON = { startleit: '🚀', antennen: '🛰️', bordnetz: '🛡️', glasfaser: '📡', internet: '📡', hausnetz: '🔌', richtfunk: '📡', standleitung: '🔗', zooticket: '🎟️', gehegecam: '📹', zoowlan: '📶', tierpflege: '🐾', zaun: '⚡', parkticket: '🎟️', fahrnetz: '🎢', wartezeit: '⏱️', parkwlan: '📶', fotopoint: '📸', checkin: '🛄', terminalwlan: '📶', fids: '🪧', gepaeck: '🧳', towerleitung: '🗼', stadionwlan: '📶', ticketscan: '🎟️', stadionkasse: '🌭', videowand: '📺', presse: '🎙️', nas: '🗄️', headsets: '🎧', hwtausch: '🖥️', passwort: '🔑', gastwlan: '📶', mfa: '🔐', mdm: '📱', os: '🪟', kasse: '🛒', praxis: '💳', server: '🗄️', dsgvo: '📋', video: '📹', archiv: '🗃️', notfall: '🚨', kamera: '📷', glasfaser: '⚡', kurs365: '🎓', kursphish: '🎣', kursdsgvo: '🎓', kursdatev: '🎓', kursazubi: '🎓', kurstafel: '🎓', standorte: '🛰️', stoerung: '🩺', arbeitsplatz: '💻', backup: '💾', drucker: '🖨️', m365: '☁️', netz: '🌐', telefon: '☎️', datev: '🧾', security: '🛡️',
    tafeln: '🧑‍🏫', schulnetz: '📶', iaas: '🗄️', digital: '🧭', proddruck: '🏭', soc: '🚨', rz: '🏢', workplace: '🖥️', wartung: '🔧' };
  const sicon = (s) => SICON[s] || '💼';
  // Dorf oder Stadtteil eines Kunden, für Dörfer dazu die Anfahrt
  const villageName = (id) => S.villages?.find((v) => v.id === id)?.name || dname('doerfer');
  const placeOf = (c) => (c.v ? villageName(c.v) : c.corp?.place || dname(c.d));
  const driveText = (c) => (c.drive ? `🚐 Anfahrt ${dur(c.drive)}` : '');
  /* ---------- Internet: Netze in den Dörfern ---------- */
  const myNet = (v) => v.nets.find((n) => firm(n.co)?.mine);
  const ownNet = (v) => !!(v.mine || myNet(v)); // eigenes Netz, mitgenutzt oder gerade im Bau
  const NET_MAX = 8; // so viele Dörfer zeigt eine Liste, bevor man sie ganz aufklappt
  function pNet() {
    const m = me(), F = K.FIBER, t = now(), isp = m.fcerts?.isp?.active, name = (a, b) => a.name.localeCompare(b.name);
    const own = S.villages.filter(ownNet).sort((a, b) => !!a.mine - !!b.mine || (b.mine?.income || 0) - (a.mine?.income || 0) || name(a, b));
    const free = S.villages.filter((v) => v.state === 'open').sort((a, b) => a.cost - b.cost || name(a, b));
    const can = (v) => v.block === '' || v.rentBlock === '';
    const rest = S.villages.filter((v) => v.state !== 'open' && !ownNet(v)).sort((a, b) => can(b) - can(a) || name(a, b));
    const live = own.filter((v) => v.mine), homes = live.reduce((x, v) => x + (v.nets.find((n) => n.done && firm(n.co)?.mine)?.n || 0), 0);
    let h = `<p class="intro">${TAB.net[3]}</p><div class="card"><div class="row"><h3>Dein Netz</h3>${live.length ? `<span class="tag ok">${eur(live.reduce((x, v) => x + v.mine.income, 0))} pro Tag</span>` : ''}</div>
      <div class="small">${live.length ? `Du versorgst ${homes === 1 ? 'einen Haushalt' : `${homes} Haushalte`} in ${live.length === 1 ? 'einem Dorf' : `${live.length} Dörfern`}.` : own.length ? 'Noch surft niemand über dich, aber der Bautrupp ist unterwegs.' : 'Noch surft niemand über dich. Such dir unten ein Dorf aus.'}</div>`;
    for (const v of own) { const n = v.nets.find((x) => !x.done && firm(x.co)?.mine); if (n) h += `<div class="small" style="margin-top:5px">🏗️ Leitung nach ${esc(v.name)} fertig in ${dur(Math.max(0, n.end - t))}</div>`; }
    const T = m.fiberTeam;
    if (m.lvl >= F.lvl && isp) h += `<div class="small mute" style="margin-top:5px">Eigene Netze: ${T.own} von ${Math.max(T.own, T.max)}${T.next ? `, mehr ab Stufe ${T.next}` : ''}${T.own ? '. Mit jedem wird die nächste Leitung teurer' : ''}.</div>
      <div class="small mute">🔌 Mit Zertifikat ${hbLink(K.CERTS.fiber1.name)}: ${T.staff ? `${T.staff === 1 ? 'eine Person' : `${T.staff} Leute`}, ${T.free ? `${T.free === T.staff ? '' : `davon ${T.free} `}gerade frei` : 'gerade beschäftigt'}` : 'niemand'}. Ohne sie wird nichts gebaut.</div>`;
    if (m.lvl < F.lvl) h += `<div class="small mute" style="margin-top:5px">Netze anderer Firmen kannst du schon mitnutzen. Eigene Leitungen legst du ab Stufe ${F.lvl}.</div>`;
    else if (!isp) h += `<div class="small mute" style="margin-top:5px">Für eigene Leitungen braucht deine Firma das Firmenzertifikat ${hbLink(K.FIRM_CERTS.isp.name)}. Mitnutzen geht auch ohne.</div><button class="btn sec small" style="margin-top:6px" data-act="tab" data-k="firm" data-open="iso">Zu den Firmenzertifikaten</button>`;
    h += '</div>';
    if (own.length) h += sec('netown', '📡 Deine Dörfer', villageList('own', own, m), true, `${own.length}`);
    if (free.length) h += sec('netfree', '🏗️ Noch ohne Glasfaser', villageList('free', free, m), !own.length, `${free.length}`);
    if (rest.length) h += sec('netrest', '🏘️ Netze der anderen', villageList('rest', rest, m), false, `${rest.length}`);
    h += `<div class="card"><div class="row"><b>🛰️ Satelliten-Internet</b><span class="tag">Bald</span></div><div class="mute small">Geplant: Du buchst eine Rakete bei Space-Z, bringst eigene Satelliten ins All und baust dein Netz über den Wolken. Bis dahin bleibt das Internet unter der Erde.</div></div>`;
    return h + sec('nethow', '❔ So funktioniert es', `<p class="small" style="margin:0">Liegt in einem Dorf eine Leitung, vergeben die Betriebe dort Aufträge an alle Firmen ab Stufe ${F.lvl}. Für jeden Haushalt, der dein Netz nutzt, bekommst du jeden Tag Netzentgelt. Wer zuerst baut, ist ${Math.round(F.guard / 24)} Tage geschützt, danach dürfen auch andere bauen oder ein Netz mitnutzen.</p>`);
  }
  // Liste von Dörfern, je eine Zeile zum Aufklappen. Lange Listen zeigen erst nur den Anfang
  function villageList(k, list, m) {
    const all = ui.netAll?.[k] || list.length <= NET_MAX + 1, shown = all ? list : list.filter((v, i) => i < NET_MAX || ui.open[`v${v.id}`]);
    return shown.map((v) => villageRow(v, m)).join('') + (all ? '' : `<button class="btn sec small wide" data-act="netall" data-k="${k}">Alle ${list.length} Dörfer zeigen</button>`);
  }
  function villageRow(v, m) {
    const t = now(), o = ui.open[`v${v.id}`], n = myNet(v), dig = v.nets.find((x) => !x.done);
    const live = v.nets.filter((x) => x.done).length;
    const right = v.mine ? [`+${eur(v.mine.income)}`, 'pro Tag'] : n ? [dur(Math.max(0, n.end - t)), 'Bauzeit'] : v.state === 'open' ? [eur(v.cost), 'Leitung'] : [v.homes, 'Haushalte'];
    const sub = v.mine ? `${v.nets.find((x) => x.done && firm(x.co)?.mine)?.n || 0} von ${v.homes} Haushalten${v.mine.rent ? ' · mitgenutzt' : ''}${v.mine.up ? ' · Ausbau läuft' : ''}`
      : n ? 'Deine Leitung ist im Bau' : v.state === 'open' ? `${v.homes} Haushalte · ${v.n} Betriebe`
      : v.state === 'build' ? `${esc(firm(dig?.co)?.name || 'Eine Firma')} legt eine Leitung`
      : v.guard ? `Geschützt, noch ${dur(v.guard - t)}`
      : v.block === '' ? `Platz für dein Netz${v.rentBlock === '' ? ' oder zum Mitnutzen' : ''}` : v.rentBlock === '' ? 'Mitnutzen möglich' : live ? `${live === 1 ? 'Ein Anbieter' : `${live} Anbieter`}` : 'Am Netz, ohne Anbieter';
    return `<div class="card tender"><button class="thead" data-act="expand" data-x="v${v.id}" aria-expanded="${!!o}"><span class="sicon" aria-hidden="true">${v.mine ? '📡' : v.state === 'build' || n ? '🏗️' : '🏘️'}</span>
      <span><b>${esc(v.name)}</b><span class="sub">${sub}</span></span><span class="price">${right[0]}<small>${right[1]}</small></span></button>${o ? `<div class="tbody">${fiberCard(v, m)}</div>` : ''}</div>`;
  }
  // Ein Dorf im Einzelnen: Anbieter, Tarif, Tempo und was man hier bauen kann
  function fiberCard(v, m) {
    const t = now(), F = K.FIBER, me = v.mine, live = v.nets.filter((n) => n.done), dig = v.nets.filter((n) => !n.done), used = live.reduce((a, n) => a + n.n, 0);
    const name = (n) => { const f = firm(n.co); return f ? (f.mine ? '<b>Dein Netz</b>' : `<b style="color:${f.color}">${esc(f.name)}</b>`) : 'Eine Firma'; };
    let b = `<div class="mute small" style="margin-top:8px">${v.homes} Haushalte · ${v.n} Betriebe${v.drive ? ` · 🚐 Anfahrt ${dur(v.drive)}${m.posts.some((p) => !p.until && postArea(v).some((q) => q.id === p.v)) ? ' dank Stützpunkt' : ''}` : ''}</div>`;
    // Wer versorgt wie viele Haushalte: ein Balken in den Farben der Firmen, darunter die Liste
    if (live.length) {
      b += `<div style="display:flex;height:10px;border-radius:5px;overflow:hidden;background:rgba(128,140,134,.22);margin:7px 0 5px" aria-hidden="true">${live.map((n) => `<i style="width:${n.n / v.homes * 100}%;background:${firm(n.co)?.color || '#8a929b'}"></i>`).join('')}</div>`;
      b += live.map((n) => `<div class="small row"><span>${firm(n.co)?.mine && n.rent ? '<b>Du</b>' : name(n)}${n.rent ? ' (nutzt mit)' : ''}: ${n.n}</span><span class="mute">Tarif ${esc(F.prices[n.price].name)}${n.lvl ? ` · ${esc(F.speeds[n.lvl - 1])}` : ''}</span></div>`).join('');
      if (used < v.homes - 1) b += `<div class="small mute">Noch ohne Glasfaser: ${v.homes - used}</div>`;
    } else if (v.state === 'done') b += '<div class="small">Die Leitung gehört der Gemeinde. Um die Haushalte kümmert sich gerade niemand.</div>';
    for (const n of dig) b += `<div class="small" style="margin-top:5px">${firm(n.co)?.mine ? 'Deine Leitung' : `Leitung von ${name(n)}`} ist fertig in ${dur(Math.max(0, n.end - t))}</div><div class="bar"><i style="width:${Math.min(100, Math.max(0, (t - n.start) / (n.end - n.start) * 100))}%"></i></div>`;
    if (v.guard) b += `<div class="small mute">🛡️ ${me && !me.rent ? 'Du bist hier noch geschützt' : 'Schutzzeit für den Ersten'}: ${dur(v.guard - t)}</div>`;
    let btns = '';
    if (me) {
      const cur = v.nets.find((n) => firm(n.co)?.mine && n.done);
      b += `<div class="small" style="margin-top:6px">Dein Tarif:</div><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:4px">${Object.entries(F.prices).map(([k, x]) => `<button class="chip" data-act="fiberprice" data-v="${v.id}" data-k="${k}" aria-pressed="${cur?.price === k}" ${me.hold && cur?.price !== k ? 'disabled' : ''}>${esc(x.name)} · ${eur(x.fee * me.plus)}</button>`).join('')}</div>`;
      b += `<div class="small mute" style="margin-top:3px">${me.hold ? `Wieder änderbar in ${dur(me.hold - t)}` : 'Pro Haushalt und Tag. Günstig lockt mehr Haushalte an, bei teuer verzichten manche.'}</div>`;
      if (me.rent) b += `<div class="small mute">${Math.round(F.rent.cut * 100)} % deiner Einnahmen gehen als Miete an den Netzbesitzer. Baust du hier selbst, kommen deine Haushalte mit.</div>`;
      if (me.rent) btns += `<button class="btn sec small" data-act="fiberleave" data-v="${v.id}" title="Dein Platz wird sofort frei, die Haushalte wechseln zu anderen Anbietern">${ui.confirm === `fiberleave${v.id}` ? 'Wirklich kündigen? Kein Geld zurück' : 'Mitnutzen kündigen'}</button>`;
      if (me.up) b += `<div class="small" style="margin-top:5px">Ausbau fertig in ${dur(Math.max(0, me.up.end - t))}</div>`;
      if (me.next) btns += `<button class="btn small" data-act="fiberspeed" data-v="${v.id}" ${m.cash < me.next.cost || me.next.block ? 'disabled' : ''} title="Schnellere Netze ziehen mehr Haushalte an und bringen je Haushalt etwas mehr. Bindet jemanden mit Glasfaser-Zertifikat für ${dur(me.next.hours)}">⚡ Auf „${esc(me.next.name)}“ ausbauen (${eur(me.next.cost)})</button>`;
      if (me.next?.block) b += `<div class="small mute" style="margin-top:5px">Zum Ausbau: ${esc(me.next.block)}</div>`;
    }
    if (v.cost && !v.block) btns += `<button class="btn small" data-act="fiber" data-v="${v.id}" ${m.cash < v.cost ? 'disabled' : ''}>${m.cash < v.cost ? `Noch ${eur(v.cost - m.cash)} sparen` : v.state === 'open' ? 'Leitung legen' : `Eigenes Netz bauen (${eur(v.cost)})`}</button>`;
    if (v.rentBlock === '') btns += `<button class="btn sec small" data-act="fiberrent" data-v="${v.id}" ${m.cash < F.rent.cost ? 'disabled' : ''}>Netz mitnutzen (${eur(F.rent.cost)})</button>`;
    if (v.cost && !v.block) b += `<div class="small mute" style="margin-top:5px">Bauzeit etwa ${dur(v.hours)}. So lange ist jemand mit dem Zertifikat ${hbLink(K.CERTS.fiber1.name)} auf der Baustelle.</div>`;
    if (m.lvl >= K.POST.lvl && m.posts.length < postMax(m) && !m.posts.some((p) => postArea(v).some((q) => q.id === p.v))) btns += `<button class="btn sec small" data-act="post" data-v="${v.id}" ${m.cash < K.POST.price ? 'disabled' : ''} title="Halbe Anfahrt hier und in den Nachbardörfern, dazu der Nähe-Bonus. ${eur(K.POST.rent)} pro Tag">🚐 Stützpunkt bauen (${eur(K.POST.price)})</button>`;
    const why = v.guard && !me ? '' : v.block && m.fcerts?.isp?.active && m.lvl >= F.lvl ? v.block : v.rentBlock && m.lvl < F.lvl ? v.rentBlock : '';
    return `${b}${why ? `<div class="small mute">${esc(why)}</div>` : ''}<div style="margin-top:7px;display:flex;gap:8px;flex-wrap:wrap">${btns}<button class="btn sec small" data-act="villagego" data-x="${v.x}" data-y="${v.y}">🔍 Auf der Karte</button></div>`;
  }
  // Info-Karte zu einem Kunden (für die Karte)
  function customerCard(c) {
    const holder = c.holder && firm(c.holder);
    const mine = holder && holder.mine;
    let h = `<div class="card"><div class="row" style="padding-right:36px"><h3>${esc(c.name)}</h3><span class="tag">${esc(placeOf(c))}</span></div>
      ${personaLine(c)}${c.seats ? `<div class="small mute">👥 ${seatsText(c.seats)}</div>` : ''}`;
    if (holder) {
      h += `<div class="small" style="margin-top:8px">🔧 Wartung bei <b style="color:${holder.color}">${esc(holder.name)}</b>${mine ? ` · +${eur(c.fee)} pro Tag` : ''}</div>`;
      if (c.mood) h += `<div class="small">${c.mood.icon} Ist ${esc(c.mood.text)}${c.shop && c.mood.icon !== '😟' && c.mood.icon !== '😠' ? ', aber' : ' und'} ${esc(c.priceFeel)}.</div>${shopNote(c)}`;
      if (c.quote) h += `<div class="small quote">${esc(c.quote)}</div>`;
      else if (c.poachable) h += '<div class="small">😟 Wirkt mit seinem Dienstleister nicht glücklich.</div>';
      if (c.poachable) h += poachButton(c);
      h += careBox(c) + msBox(c);
    } else if (c.closed) h += `<div class="small" style="margin-top:8px">📡 ${esc(placeOf(c))} hat noch kein Glasfaser. Erst wenn jemand eine Leitung hierher legt, vergibt der Betrieb Aufträge.</div>
      ${unlocked?.has('net') ? `<button class="btn sec small" style="margin-top:8px" data-act="fiberopen" data-v="${c.v}">Zu den Leitungen</button>` : ''}`;
    else h += '<div class="mute small" style="margin-top:8px">Noch kein Wartungsvertrag. Wer hier einen Auftrag erledigt, bekommt ihn.</div>';
    if (c.app) h += `<div class="small" style="margin-top:8px">📱 Nutzt <b>${esc(c.app.name)}</b>${c.app.mod ? ` und <b>${esc(c.app.mod)}</b>` : ''} von <b style="color:${c.app.color}">${esc(c.app.firm)}</b>${c.app.stars != null ? ` · ${starTxt(c.app.stars)}` : ''}${c.app.mood ? ` · ${c.app.mood.icon} ${esc(c.app.mood.text)}` : ''}</div>`;
    if (c.drive) h += `<div class="small mute" style="margin-top:6px">${driveText(c)}: Aufträge und Tickets hier dauern entsprechend länger.</div>`;
    const open = S.tenders.find((T) => T.c === c.id);
    if (open) h += `<button class="btn small wide" style="margin-top:10px" data-act="opentender" data-t="${open.id}">📋 Offene Anfrage: ${esc(svc(open.s).name)}</button>`;
    return `${h}</div>`;
  }
  // Charakter des Kunden: nur ein Eindruck, keine Zahlen
  function personaLine(c) {
    if (c.corp) return `<div class="small mute">${c.corp.icon} Konzern: ${esc(c.corp.hint)}</div>${c.corp.extra ? `<div class="small">${esc(c.corp.extra)}</div>` : ''}${c.corp.fcert ? `<div class="small">${K.FIRM_CERTS[c.corp.fcert].icon} Nimmt nur Angebote von Firmen mit dem Firmenzertifikat ${hbLink(K.FIRM_CERTS[c.corp.fcert].name)} an.</div>` : ''}${c.kritis ? `<div class="small">${c.kritis.icon} Kritische Infrastruktur (${esc(c.kritis.name)}): nimmt nur Angebote von Firmen mit ${hbLink(K.FIRM_CERTS?.[K.KRITIS?.cert]?.name || 'ISO 27001')} an.</div>` : ''}<div class="small mute">🔧 Zahlt für die Wartung sehr gut, will aber regelmäßig mehrere Techniker vor Ort sehen und ist schnell verärgert.</div>${c.niche && K.NICHES?.[c.niche.k] ? `<div class="small mute">${K.NICHES[c.niche.k].icon} Zieht Firmen mit ${hbLink(K.FIRM_CERTS[K.NICHES[c.niche.k].cert].name)} etwas vor.</div>` : ''}`;
    const kr = c.kritis ? `<div class="small">${c.kritis.icon} Kritische Infrastruktur (${esc(c.kritis.name)}): nimmt nur Angebote von Firmen mit ${hbLink(K.FIRM_CERTS?.[K.KRITIS?.cert]?.name || 'ISO 27001')} an und zahlt dafür gut.</div>` : '';
    if (c.airport) return `<div class="small mute">${c.airport.icon} Flughafen: ${esc(c.airport.hint)}</div>${kr}${c.persona ? `<div class="small mute">${esc(c.persona.name)}: ${esc(c.persona.hint)}</div>` : ''}`;
    if (kr) return kr + (c.persona ? `<div class="small mute">${esc(c.persona.name)}: ${esc(c.persona.hint)}</div>` : '');
    const N = c.niche && K.NICHES?.[c.niche.k], NA = N && K.FIRM_CERTS[N.cert];
    if (N && c.niche.must) return `<div class="small">${N.icon} ${esc(N.name)}: nimmt nur Angebote von Firmen mit ${hbLink(NA.name)} an und zahlt dafür gut.</div>${c.persona ? `<div class="small mute">${esc(c.persona.name)}: ${esc(c.persona.hint)}</div>` : ''}`;
    if (N && !c.corp) return `<div class="small mute">${N.icon} ${esc(N.name)}: wählen Firmen mit ${hbLink(NA.name)} lieber und bleiben ihnen eher treu.</div>${c.persona ? `<div class="small mute">${esc(c.persona.name)}: ${esc(c.persona.hint)}</div>` : ''}`;
    if (c.cityhall) return `<div class="small mute">${c.cityhall.icon} Rathaus: ${esc(c.cityhall.hint)} Mitbieten ab Stufe ${K.CITYHALL.lvl} mit ${hbLink(K.FIRM_CERTS?.[K.CITYHALL.cert]?.name || 'ISO 9001')}.</div>`;
    if (c.stadium) return `<div class="small mute">${c.stadium.icon} ${esc(c.stadium.label || 'Stadion')}: ${esc(c.stadium.hint)}</div>${c.persona ? `<div class="small mute">${esc(c.persona.name)}: ${esc(c.persona.hint)}</div>` : ''}`;
    return c.persona ? `<div class="small mute">${esc(c.persona.name)}: ${esc(c.persona.hint)}</div>` : '';
  }
  function poachButton(c) {
    return `<div style="margin-top:8px"><div class="small mute">Abwerben kostet dich einen Rabatt von ${eur(c.poachCost)}. Ob es klappt, weiß man vorher nie.</div>
      <button class="btn small" style="margin-top:6px" data-act="poach" data-c="${c.id}">Kunden abwerben</button></div>`;
  }
  // Größe des Kunden nur als grober Eindruck
  const seatsText = (n) => (n == null ? '' : n < 10 ? 'eine Handvoll Arbeitsplätze' : n < 25 ? `rund ${Math.round(n / 5) * 5} Arbeitsplätze` : n < 100 ? `rund ${Math.round(n / 10) * 10} Arbeitsplätze` : `über ${Math.floor(n / 50) * 50} Arbeitsplätze`);
  const narrow = () => innerWidth <= 760;
  // Kundenpflege: kurzer Eindruck plus drei Aktionen
  const CARE_ICON = { visit: '☕', talk: '🗓️', gift: '🎁' };
  function careBox(c) {
    if (!c.care) return '';
    const btns = Object.entries(K.CARE || {}).map(([k, v]) => `<button class="chip" data-act="care" data-c="${c.id}" data-k="${k}"${c.care.ready ? '' : ' disabled'}>${CARE_ICON[k] || '🤝'} ${esc(v.name)}</button>`).join('');
    // Handy: solange nichts geht, nur eine Zeile statt drei grauer Knöpfe
    if (!c.care.ready && narrow()) return `<div class="msbox small"><b>Kundenpflege</b> · <span class="mute">${c.care.text ? `${esc(c.care.text)} ` : ''}Du warst gerade erst da.</span></div>`;
    return `<div class="msbox"><div class="small"><b>Kundenpflege</b>${c.care.text ? ` · <span class="mute">${esc(c.care.text)}</span>` : ''}</div><div class="chips">${btns}</div>${c.care.ready ? '' : '<div class="small mute" style="margin-top:4px">Du warst gerade erst da.</div>'}</div>`;
  }
  // Alles aus einer Hand: alle Dienste, die noch bei anderen laufen, auf einmal anbieten
  const FULL_MOOD = { hot: ['😊', 'ist sehr aufgeschlossen'], maybe: ['🙂', 'kann sich das vorstellen'], low: ['😐', 'zögert noch'] };
  function fullBox(c) {
    const F = c.full;
    if (!F) return '';
    if (F.badge) return '<div class="msbox small"><b>👑 Komplettkunde</b> · <span class="mute">Alles bei dir. Wird schneller zufrieden und lässt sich schwerer abwerben.</span></div>';
    const head = `<div class="msbox"><div class="small"><b>🤝 Alles aus einer Hand</b></div><div class="small" style="margin-top:4px">${F.n} ${F.n === 1 ? 'Dienst läuft' : 'Dienste laufen'} noch bei ${esc(andList(F.firms))}.`;
    if (F.until != null) return `${head} Dein Angebot liegt auf dem Tisch, ${F.wait ? 'und die Konkurrenz darf noch gegenhalten. Die Antwort kommt bald' : 'der Kunde überlegt noch'} (${F.wait ? 'höchstens ' : ''}${dur(Math.max(0, F.until - now()))}).</div></div>`;
    if (F.block) return `${head} Biete dem Kunden an, alles auf einmal zu dir zu holen.</div><div class="small mute" style="margin-top:4px">🔒 ${esc(F.block)}</div></div>`;
    const pct = ui.fullPct?.[c.id] ?? 95, o = F.opts.find((x) => x.pct === pct) || F.opts[0];
    return `${head} Biete dem Kunden an, alles auf einmal zu dir zu holen.</div>
      <div class="chips" style="margin-top:6px">${F.opts.map((x) => `<button class="chip" data-act="fullpct" data-c="${c.id}" data-v="${x.pct}" aria-pressed="${x === o}">${x.pct === 100 ? 'Normaler Preis' : `${100 - x.pct} % Rabatt`}</button>`).join('')}</div>
      <div class="small" style="margin-top:6px">${FULL_MOOD[o.mood][0]} Der Kunde ${FULL_MOOD[o.mood][1]}. Das wären <b class="ok">+${eur(o.fee)} pro Tag</b>, dazu kommt einmal Arbeit für den Umstieg.</div>
      <button class="btn small" style="margin-top:6px" data-act="fulloffer" data-c="${c.id}" data-v="${o.pct}">Komplettangebot machen</button></div>`;
  }
  // Managed Services: gebuchte Dienste als Chips, dazu Angebote mit grobem Interesse-Eindruck
  const MS_INT = { hot: ['🔥', 'hat großes Interesse'], maybe: ['🙂', 'könnte sich das vorstellen'], low: ['🤷', 'sieht eher keinen Bedarf'] };
  function msBox(c) {
    const M = K.MANAGED || {}, booked = c.ms || [], offers = c.msOffer || [];
    const sw = c.sw?.k.length ? `<div class="msbox small"><b>Software</b> · <span class="mute">${c.sw.k.map((k) => esc(svc(k)?.name || k)).join(', ')} (${c.sw.co === me()?.id ? 'von dir' : `von ${esc(firm(c.sw.co)?.name || 'der Konkurrenz')}`})</span></div>` : '';
    if (!booked.length && !offers.length) return sw;
    let h = `${sw}${fullBox(c)}<div class="msbox"><div class="small"><b>Managed Services</b></div><div class="chips">`;
    // Handy: viele eigene Dienste zu einer Zeile zusammenfassen, Antippen klappt die Liste auf
    const mine = booked.filter((x) => x.mine && M[x.s]);
    const fold = narrow() && mine.length >= 3 && !ui.msFold?.[c.id];
    if (fold) h += `<button class="chip ms on" data-act="msfold" data-c="${c.id}" aria-expanded="false">${mine.map((x) => M[x.s].icon).join('')} ${mine.length} gebucht · ${eur(mine.reduce((t, x) => t + (x.fee || 0), 0))} pro Tag ▸</button>`;
    for (const x of booked) {
      if (fold && x.mine) continue;
      const d = M[x.s]; if (!d) continue;
      if (x.mine) {
        const k = `ms${c.id}:${x.s}`;
        h += `<span class="chip ms on" title="${esc(d.text)}">${d.icon} ${esc(d.name)} · ${eur(x.fee)} ${x.mood?.icon || ''}<button class="msx" data-act="endservice" data-c="${c.id}" data-s="${x.s}" aria-label="${esc(d.name)} kündigen">${ui.confirm === k ? 'Wirklich?' : '✕'}</button></span>`;
      } else { const f = firm(x.co); h += `<span class="chip ms" title="Bei ${esc(f?.name || 'Konkurrenz')}" style="box-shadow:inset 0 0 0 2px ${f?.color || '#999'}">${d.icon} ${esc(d.name)} <small class="mute">bei ${esc(f?.name || 'Konkurrenz')}</small></span>`; }
    }
    if (narrow() && mine.length >= 3 && ui.msFold?.[c.id]) h += `<button class="chip" data-act="msfold" data-c="${c.id}" aria-expanded="true">▴ Zuklappen</button>`;
    h += '</div>';
    if (offers.length) {
      const sel = ui.msSel?.[c.id];
      h += `<div class="small mute" style="margin-top:6px">Anbieten:</div><div class="chips">${offers.map((o) => { const d = M[o.s]; return `<button class="chip" data-act="mssel" data-c="${c.id}" data-s="${o.s}" aria-pressed="${sel === o.s}" title="${esc(MS_INT[o.interest][1])}">${d.icon} ${esc(d.name)} ${o.pending ? '⏳' : MS_INT[o.interest][0]}${c.care?.hint === o.s ? ' 💡' : ''}</button>`; }).join('')}</div>`;
      const o = offers.find((x) => x.s === sel);
      if (o) {
        const d = M[o.s], pct = ui.msDraft?.[`${c.id}:${o.s}`] ?? 100;
        h += `<div class="small" style="margin-top:6px">${esc(d.text)} Der Kunde ${esc(MS_INT[o.interest][1])}.</div>`;
        if (o.pending) h += '<div class="small mute">⏳ Der Kunde überlegt noch.</div>';
        else if (o.block) h += `<div class="small mute">${esc(o.block)}${/Zertifikat|zertifiziert/.test(o.block) ? ` ${hbLink('Welche Zertifikate gibt es?')}` : ''}</div>`;
        else h += `<div class="bidrow"><input type="range" min="70" max="160" step="5" value="${pct}" data-ms-c="${c.id}" data-ms-s="${o.s}" data-fee="${o.fee}" aria-label="Preis für ${esc(d.name)}">
          <output>${eur((o.fee * pct) / 100)} pro Tag</output></div>
          <div class="small mute">${d.per === 'site' ? 'Preis für den ganzen Standort' : `Preis für ${c.seats ? seatsText(c.seats) : 'alle Arbeitsplätze'}`}</div>
          <button class="btn small" data-act="offerservice" data-c="${c.id}" data-s="${o.s}">Angebot schicken</button>`;
      }
    }
    return `${h}</div>`;
  }
  const leftText = (left) => (left > 0 ? `⏳ ${dur(left)}` : '⏳ wird ausgewertet');
  function tenderCard(T) {
    const c = cust(T.c), sv = svc(T.s), m = me();
    const pct = ui.draft[T.id] ?? T.myBid ?? m.pol.pct;
    const left = T.end - now();
    const open = ui.open[`t${T.id}`];
    const isC = sv.contract;
    const head = `<button class="thead" data-act="expand" data-x="t${T.id}" aria-expanded="${!!open}">
        <span class="sicon" aria-hidden="true">${sicon(T.s)}</span>
        <span><b>${T.big ? `${T.big.icon} ${esc(T.big.title)}` : esc(c.name)}</b><span class="sub">${isC ? 'Wartungsvertrag wird neu vergeben' : T.big ? `${esc(T.big.svcs.map((k) => svc(k).name).join(' + '))} für ${T.big.n} Kunden` : esc(sv.name)}</span></span>
        <span class="price">${isC ? `${eur(T.market)}<small>pro Tag üblich</small>` : `${eur(T.bud)}<small>Budget</small>`}</span></button>
      <div class="meta"><span class="tag">${esc(placeOf(c))}</span>${c.drive ? `<span class="tag">${driveText(c)}</span>` : ''}${c.seats >= 25 ? `<span class="tag">👥 ${seatsText(c.seats).replace(' Arbeitsplätze', ' Plätze')}</span>` : ''}<span class="tag">${leftText(left)}</span>${T.groups ? `<span class="tag">🎓 ${T.groups === 1 ? 'eine Kursgruppe' : `${T.groups} Kursgruppen`}</span>` : ''}${T.corp ? '<span class="tag">🏢 Konzern</span>' : ''}${T.kritis ? `<span class="tag">🏅 KRITIS: ${esc(T.kritis)}</span>` : ''}${T.niche && K.NICHES?.[T.niche] ? `<span class="tag">${K.NICHES[T.niche].icon} ${esc(K.NICHES[T.niche].name)}</span>` : ''}${c.kind === 'stadium' ? '<span class="tag">⚽ Stadion</span>' : ''}${T.lm ? '<span class="tag hot">🗼 Wahrzeichen</span>' : T.pub ? '<span class="tag">🏛️ Öffentliche Ausschreibung</span>' : ''}${c.kind === 'airport' ? '<span class="tag">✈️ Flughafen</span>' : ''}${T.big ? (T.big.mini ? '<span class="tag">🤝 Sammelauftrag</span>' : '<span class="tag hot">🏛️ Großauftrag</span>') : ''}${T.direct ? '<span class="tag ok">⭐ Direktanfrage</span>' : `<span class="tag">${esc(T.buzz)}</span>`}${T.myBid ? '<span class="tag ok">✓ Angebot abgegeben</span>' : ''}${T.lock ? `<span class="tag">🔒 ${esc(lockShort(T.lock))}</span>` : ''}</div>`;
    if (!open) return `<div class="card tender${ui.selT === T.id ? ' hl' : ''}">${head}</div>`;
    let body = personaLine(c);
    if (T.pub) body += `<div class="small" style="margin-top:6px">🏛️ Öffentliche Ausschreibung: Unter allen zugelassenen Angeboten gewinnt der günstigste Preis. Ruf und Team zählen nur bei Gleichstand.${T.lm ? ' Wer das baut, setzt der Stadt ein Wahrzeichen: Es steht danach für immer in deiner Firmenfarbe auf der Karte.' : ''}</div>`;
    if (T.big) body += `<div class="small" style="margin-top:6px">Für ${T.big.names.map(esc).join(', ')}. ${T.big.mini ? 'Nur kleinere Firmen dürfen bieten, verdeckt bis zur Frist. Zählt als zwei Referenzen.' : 'Alle Firmen bieten verdeckt bis zur Frist. Viel Arbeit, zählt dafür als drei Referenzen.'}</div>`;
    const held = cust(T.c)?.holder, HF = held && held !== me().id ? firm(held) : null;
    if (HF && !T.direct && !sv.contract) body += `<div class="small mute" style="margin-top:6px">🤝 Die Wartung macht hier ${esc(HF.name)}. Ist der Kunde dort zufrieden, bleibt er nach dem Auftrag meistens dabei.</div>`;
    if (sv.ms?.length) body += `<div class="small" style="margin-top:6px">🔁 Danach betreut ihr das weiter: ${sv.ms.map((k) => K.MANAGED?.[k] ? `${K.MANAGED[k].icon} ${esc(K.MANAGED[k].name)}` : '').filter(Boolean).join(', ')}. Läuft als Managed Service im Wartungsvertrag.</div>`;
    if (T.direct) body += T.quick ? '<div class="small" style="margin-top:6px">🎉 Dein erster Kunde! Er braucht schnell Hilfe und sagt bei einem fairen Preis (bis etwa 115 %) sofort zu. Der Einsatz dauert nur gut eine Stunde.</div>'
      : T.opening ? `<div class="small" style="margin-top:6px">🎉 Ihr seid neu in der Stadt und der Kunde will euch ausprobieren, deshalb fragt er erst nur bei dir an. ${esc(T.fair || '')} Ist es zu teuer, fragt er alle.</div>`
      : T.starter ? `<div class="small" style="margin-top:6px">🏠 Ein Kunde aus der Gegend fragt erst nur bei dir an. Solange deine Firma unter Stufe 20 ist, kommen solche kleinen Aufträge regelmäßig. ${esc(T.fair || '')} Ist es zu teuer, fragt er alle.</div>`
      : T.tip ? `<div class="small" style="margin-top:6px">💬 ${esc(T.tip)} hat dich empfohlen, deshalb fragt der Kunde erst nur bei dir an. ${esc(T.fair || '')} Ist es zu teuer, fragt er alle.</div>`
      : T.follow ? `<div class="small" style="margin-top:6px">🔁 Folgeauftrag: Du hast hier schon Software gebaut, deshalb fragt der Kunde erst nur bei dir an. ${esc(T.fair || '')} Ist es zu teuer, fragt er alle.</div>`
      : `<div class="small" style="margin-top:6px">⭐ Dein Stammkunde fragt nur bei dir an. ${esc(T.fair || '')} Ist es zu teuer, fragt er alle.</div>`;
    if (T.lock) body += `<div class="mute small" style="margin-top:8px">${esc(T.lock)}${/Zertifikat|zertifiziert|kritischen Infrastruktur/.test(T.lock) ? ` ${hbLink('Welche Zertifikate gibt es?')}` : ''}</div>`;
    else if (isC) {
      const inc = T.incumbent && firm(T.incumbent), mineInc = inc && inc.mine, fee = Math.round((T.market * pct) / 100);
      body += `<div class="small" style="margin-top:8px">${inc ? `Bisher bei <b style="color:${inc.color}">${esc(inc.name)}</b>. ` : ''}${mineInc ? 'Der Kunde schaut sich um, weil er mit Preis oder Betreuung nicht ganz glücklich ist. Bist du günstiger und er zufrieden, bleibt er dir eher treu.' : 'Der bisherige Dienstleister hat einen Vorteil, wenn der Kunde zufrieden war.'}</div>
        <div class="bidrow"><input type="range" min="60" max="150" step="5" value="${pct}" data-t="${T.id}" data-fee="${T.market}" aria-label="Preis pro Tag"><output>${eur(fee)} pro Tag</output></div>
        <button class="btn wide${T.myBid ? ' sec' : ''}" data-act="bid" data-t="${T.id}">${T.myBid ? 'Angebot ändern' : 'Angebot abgeben'}</button>
        ${T.myBid ? `<div class="mine-bid small" style="margin-top:6px">Dein Angebot: ${eur((T.market * T.myBid) / 100)} pro Tag.</div>` : ''}`;
    } else {
      const fit = m.staff.filter((e) => sv.roles.includes(e.role) && !e.sick);
      const q = fit.length ? Math.max(...fit.map((e) => e.level)) : 0;
      const free = freeStaff(sv.roles).length;
      const pk = tPkg(T), PK = K.PACKAGES?.[pk] || { price: 1, mat: 1 };
      const price = Math.round((T.bud * pct * PK.price * (T.fame || 1)) / 1000) * 10, mat = Math.round((T.mat * PK.mat) / 10) * 10;
      body += `<div class="small" style="margin-top:8px">Braucht ${sv.roles.map((r) => K.ROLES[r]).join(' oder ')}. ${q ? `Dein Bester dafür: ${q >= 9 ? 'ein echter Profi' : q >= 7 ? 'sehr erfahren' : q >= 5 ? 'solide erfahren' : q >= 3 ? 'ganz ordentlich' : 'noch Anfänger'}, ${free ? `${free} frei` : 'gerade alle beschäftigt'}.` : '<span class="ko">Du hast niemanden, der das kann.</span>'}</div>
        <div class="mute small">${K.DISTRICTS[c.d] ? `Kunden hier achten ${K.DISTRICTS[c.d].focus}.` : ''}${mat ? ` Hardware und Lizenzen kosten dich etwa ${eur(mat)}.` : ''}</div>
        ${T.fame > 1 ? `<div class="small" style="margin-top:6px">⭐ Dein guter Name: Der Kunde legt ${Math.round((T.fame - 1) * 100)} % auf deinen Preis drauf.</div>` : ''}
        ${T.pkgs && K.PACKAGES ? pkgPicker(T, pk) : ''}
        ${bidLoadLine(T, pk)}
        <div class="bidrow"><input type="range" min="60" max="120" step="5" value="${pct}" data-t="${T.id}" aria-label="Preis in Prozent des Budgets">
          <output>${pct} % = ${eur(price)}${mat ? ` (Marge ${eur(price - mat)})` : ''}</output></div>
        <button class="btn wide${T.myBid ? ' sec' : ''}" data-act="bid" data-t="${T.id}">${T.myBid ? 'Angebot ändern' : 'Angebot abgeben'}</button>
        ${T.myBid ? `<div class="row" style="margin-top:4px"><span class="mine-bid small">Dein verdecktes Angebot: ${T.myPkg && T.myPkg !== 'premium' ? `${esc(K.PACKAGES[T.myPkg].name)}, ` : ''}${T.myBid} %</span><button class="linkbtn" data-act="withdraw" data-t="${T.id}">Zurückziehen</button></div>` : ''}`;
    }
    return `<div class="card tender hl">${head}<div class="tbody">${body}</div></div>`;
  }
  // Vorschau: Schafft das Team den Auftrag rechtzeitig? Nur ein Hinweis, bieten geht immer.
  function bidLoadLine(T, pk) {
    const L = T.load?.pkg[pk], n = T.load?.bids;
    if (!L) return '';
    const [cls, text] = L === 'over' ? ['ko', '🔥 Dein Team ist voraussichtlich ausgelastet. Gewinnst du, wird wohl ein Auftrag zu spät fertig.']
      : L === 'tight' ? ['warn', `⚠️ Wird knapp, falls du auch ${n === 1 ? 'dein anderes offenes Angebot' : `deine ${n} anderen offenen Angebote`} für dieselben Leute gewinnst.`]
      : ['ok', '✅ Dein Team schafft das voraussichtlich rechtzeitig.'];
    return `<div class="small ${cls}" style="margin-top:8px">${text}</div>`;
  }
  // Paket beim Angebot: Basis, Premium oder Komplettpaket (Premium ist der Standard)
  const tPkg = (T) => (T.pkgs ? ui.pkg?.[T.id] ?? T.myPkg ?? 'premium' : 'premium');
  function pkgPicker(T, pk) {
    const PK = K.PACKAGES[pk];
    return `<div class="chips" role="group" aria-label="Paket" style="margin-top:8px">${Object.entries(K.PACKAGES).map(([k, x]) => `<button class="chip" data-act="pkg" data-t="${T.id}" data-v="${k}" aria-pressed="${k === pk}">${x.icon} ${esc(x.name)}</button>`).join('')}</div>
      <div class="mute small">${esc(PK.text)}${PK.work !== 1 ? ` Etwa ${PK.work < 1 ? `${Math.round((1 - PK.work) * 100)} % weniger` : `${Math.round((PK.work - 1) * 100)} % mehr`} Arbeit.` : ''}</div>`;
  }
  function pTenders() {
    const f = ui.boerse || (ui.boerse = { d: 'all', open: true, sort: localStorage.getItem('bc.tsort') || 'end' });
    const avail = Object.entries(K.DISTRICTS).filter(([, d]) => d.lvl <= me().lvl);
    if (f.d !== 'all' && !avail.some(([k]) => k === f.d)) f.d = 'all';
    let list = S.tenders.filter((T) => (f.d === 'all' || cust(T.c).d === f.d) && (!f.open || !T.lock));
    const mineC = (T) => (cust(T.c)?.holder === me().id ? 1 : 0), budOf = (T) => T.bud || T.market * 30;
    list.sort((a, b) => (f.sort === 'mine' ? mineC(b) - mineC(a) || a.end - b.end : f.sort === 'bud' ? budOf(b) - budOf(a) : a.end - b.end));
    const locked = S.tenders.filter((T) => T.lock).length;
    let h = `<p class="intro">${TAB.tenders[3]} Tippe eine Anfrage an, um ein Angebot abzugeben.</p>`;
    const sorts = [['end', '⏳ Frist läuft zuerst ab'], ['bud', '💶 Größtes Budget zuerst'], ['mine', '🤝 Meine Kunden zuerst']];
    h += `<div class="tbar">
      ${avail.length > 1 ? `<div class="tbar-row"><span class="tbar-l">Stadtteil</span><div class="chips">${[['all', 'Überall'], ...avail.map(([k, d]) => [k, d.name])].map(([k, n]) => `<button class="chip" data-act="bfilter" data-k="d" data-v="${k}" aria-pressed="${f.d === k}">${esc(n)}</button>`).join('')}</div></div>` : ''}
      <div class="tbar-row"><label class="tbar-l" for="tsort">Sortieren</label><select id="tsort" data-tsort>${sorts.map(([k, n]) => `<option value="${k}"${f.sort === k ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
      ${locked ? `<label class="sw tbar-sw"><input type="checkbox" data-tlocked ${f.open ? '' : 'checked'}> Gesperrte Anfragen zeigen <small class="mute">(${locked})</small></label>` : ''}
    </div>`;
    return h + (list.length ? list.map(tenderCard).join('') : empty('📭', 'Gerade keine passenden Anfragen. Neue kommen laufend.'));
  }

  /* ---------- Projekte ---------- */
  // Kurzform des Sperrgrunds für die Karte der Anfrage (der ganze Satz steht beim Aufklappen)
  function shopNote(c) {
    if (!c.shop) return '';
    return c.shop === 'soon' ? '<div class="small ko">⚠️ Dem Kunden ist das zu teuer. Er holt wohl bald Vergleichsangebote ein.</div>'
      : '<div class="small warn">⚠️ Der Preis ist dem Kunden etwas zu hoch. Er könnte sich nach Alternativen umschauen.</div>';
  }
  function lockShort(why) {
    const lvl = why.match(/Stufe (\d+)/);
    if (/Stammdienstleister/.test(why)) return 'nur für den Stammdienstleister';
    if (/kleineren Firmen/.test(why)) return 'nur für kleinere Firmen';
    if (/kritischen Infrastruktur/.test(why)) return 'ISO 27001 fehlt';
    { const n = why.match(/gehört zur Branche .*? (?:Firmen, die (\S+) zertifiziert|Dein (\S+) ruht)/); if (n) return `${n[1] || n[2]} fehlt`; }
    if (/öffentliche Ausschreibungen/.test(why)) return 'ISO 9001 fehlt';
    if (/eigenes Rechenzentrum/.test(why)) return 'Rechenzentrum fehlt';
    if (/schon an einem Wahrzeichen/.test(why)) return 'schon ein Wahrzeichen im Bau';
    if (/Leute als/.test(why)) return 'Team zu klein';
    if (/Zertifikat|zertifiziert/.test(why)) return 'Zertifikat fehlt';
    if (/Referenzen/.test(why)) return 'Referenzen fehlen';
    if (/Mitarbeiter als/.test(why)) return 'Team zu klein';
    if (/brauchst du einen/.test(why)) return 'Raum fehlt';
    if (lvl) return `ab Stufe ${lvl[1]}`;
    return 'gesperrt';
  }
  // Was während des Projekts entschieden wurde, als kleine Hinweise
  const projNotes = (P) => {
    const n = [P.hw && '🔧 bessere Hardware', P.fix && '🔍 Zusatzproblem gleich mit erledigt', P.flaw && '⚠️ ein Problem bleibt offen', P.out && '🧩 teilweise ausgelagert'].filter(Boolean);
    return n.length ? `<div class="mute small">${n.join(' · ')}</div>` : '';
  };
  // Ein Pool im geöffneten Projekt. Ein Wechsel geht direkt an den Server,
  // damit die Automatik niemanden zwischen Abziehen und Zuweisen verplant.
  function projectCerts(e, P) {
    return e.certs.map((k) => K.CERTS[k]).filter((c) => c?.topics.includes(P.s));
  }

  function projectTeam(P, team) {
    const open = ui.staffProject === P.id, roles = svc(P.s).roles;
    const pool = open ? freeStaff().filter((e) => !e.away) : [];
    const tickets = new Map(open ? (me().tickets || []).map((t) => [t.wid, t]) : []);
    const busy = [];
    const groups = [
      { title: 'Passendes Zertifikat', people: [] },
      { title: 'Passende Rolle', people: [] },
      { title: 'Fachfremde Unterstützung', people: [] },
    ];
    for (const e of pool) {
      if (tickets.has(e.id)) { busy.push(e); continue; }
      const group = projectCerts(e, P).length ? 0 : roles.includes(e.role) ? 1 : 2;
      groups[group].people.push(e);
    }
    if (busy.length) groups.push({ title: 'Bearbeitet Ticket', people: busy });
    const chip = (e, inTeam) => {
      const match = projectCerts(e, P), label = inTeam ? 'Vom Projekt abziehen' : 'Zuweisen';
      const info = match.map((c) => c.name).join(', ');
      const initials = e.founder ? 'Du' : e.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
      const auto = inTeam && e.auto, ticket = !inTeam && tickets.get(e.id);
      const foreign = !roles.includes(e.role) && (inTeam || ticket || match.length);
      const hint = [label, info, auto && 'Automatisch zugewiesen', ticket && `Bearbeitet Ticket bei ${ticket.name}`];
      return `<button class="chip project-person" data-act="${inTeam ? 'unassign' : 'assign'}" data-e="${e.id}" data-p="${P.id}" title="${esc(hint.filter(Boolean).join(' · '))}">
        <span class="project-grip" aria-hidden="true">⠿<span class="project-initials tone${e.id % 4}">${esc(initials)}${auto ? '<span class="project-auto" title="Automatisch zugewiesen">🤖</span>' : ''}</span></span>
        <span class="project-info">${esc(e.name)}${e.sick ? ' 🤒' : ''}
          <span class="mute">${K.ROLES[e.role]}${foreign ? ' · fachfremd' : ''}${auto ? '<span class="sr">Automatisch zugewiesen</span>' : ''}</span>
          ${match.length ? '<span class="ok">✓ zertifiziert</span>' : ''}</span>
        <span class="project-sign" aria-label="${label}">${inTeam ? '✕' : '+'}</span></button>`;
    };
    return `<button class="linkbtn" data-act="project-pool" data-p="${P.id}" aria-expanded="${open}">Team planen · ${team.length} im Einsatz ${open ? '▴' : '▾'}</button>
      <div class="chips project-team">${team.map((e) => chip(e, true)).join('') || '<span class="ko small">Niemand arbeitet daran.</span>'}</div>
      ${open ? `<div class="project-pool"><b class="small">Freie Mitarbeiter · ${pool.length - busy.length}</b>
        <div class="mute small">Am Griff ziehen oder antippen. Mit ✕ zurück in den Pool.${team.some((e) => e.auto) ? ' 🤖 Automatisch zugewiesen.' : ''}</div>
        ${groups.filter((g) => g.people.length).map((g) => `<div class="project-group small">${g.title} · ${g.people.length}</div>
          <div class="chips">${g.people.map((e) => chip(e, false)).join('')}</div>`).join('') || '<span class="mute small">Gerade ist niemand frei.</span>'}
      </div>` : ''}`;
  }

  // Nur beim Öffnen scrollen. Bei langen Listen sollen Team und Poolanfang zusammen sichtbar sein.
  function showProjectPool() {
    const pane = $('pane'), pool = pane.querySelector('.project-pool:not(.fixed)');
    if (!pool || ui.tab !== 'projects' || !ui.drawer) return;
    const card = pool.closest('[data-project]'), team = card.querySelector('.project-team');
    const area = pane.getBoundingClientRect(), box = card.getBoundingClientRect();
    const header = card.querySelector('.project-head').offsetHeight;
    const visible = Math.max(0, area.height - header);
    const top = box.height <= area.height ? box.top
      : Math.max(team.getBoundingClientRect().top, pool.getBoundingClientRect().top - visible / 3) - header;
    const delta = Math.min(top - area.top - 6, Math.max(0, box.bottom - area.bottom + 6));
    if (delta) pane.scrollTop += delta;
  }

  function staffPreview(d, target) {
    if (!target) return '';
    if (!target.dataset.project) return 'Zurück in den Pool';
    const p = me().projects.find((item) => item.id === Number(target.dataset.project));
    if (!p) return '';
    const n = me().staff.filter((e) => e.pid === p.id).length;
    const cert = projectCerts(d.person, p).length > 0;
    const fit = svc(p.s).roles.includes(d.person.role);
    const help = fit ? 'Passende Rolle' : 'Fachfremde Hilfe';
    const ticket = (me().tickets || []).some((t) => t.wid === d.id);
    return `Team: ${n} → ${n + 1} · ${help}${cert ? ' · Zertifikatsbonus' : ''}${ticket ? ' · Bearbeitet gerade ein Ticket' : ''}`;
  }

  let staffDrag = null;
  function staffTarget(x, y) {
    const el = document.elementFromPoint(x, y);
    const target = el?.closest('#pane .project-pool:not(.fixed), #pane [data-project]');
    if (!target) return null;
    const to = Number(target.dataset.project || 0);
    return to === staffDrag.from ? null : target;
  }

  function trackStaff() {
    const d = staffDrag, pane = $('pane'), rect = pane.getBoundingClientRect();
    if (d.x >= rect.left && d.x <= rect.right && d.y >= rect.top && d.y <= rect.bottom) {
      if (d.y < rect.top + 35) pane.scrollTop -= 7;
      else if (d.y > rect.bottom - 35) pane.scrollTop += 7;
    }
    const target = staffTarget(d.x, d.y);
    if (target !== d.target) {
      d.target?.classList.remove('staff-over');
      target?.classList.add('staff-over');
      d.target = target;
      const hint = staffPreview(d, target);
      d.ghost.textContent = hint ? d.person.name + '\n' + hint : d.person.name;
    }
    d.ghost.style.left = Math.max(4, Math.min(d.x + 10, innerWidth - d.ghost.offsetWidth - 4)) + 'px';
    d.ghost.style.top = Math.max(4, d.y - d.ghost.offsetHeight - 12) + 'px';
    d.frame = requestAnimationFrame(trackStaff);
  }

  function stopStaffDrag() {
    const d = staffDrag;
    if (!d) return;
    staffDrag = null;
    cancelAnimationFrame(d.frame);
    d.ghost?.remove();
    d.matches?.forEach((el) => el.classList.remove('staff-match'));
    d.target?.classList.remove('staff-over');
    d.button.classList.remove('staff-moving');
    pointerDown = false;
  }

  document.addEventListener('pointerdown', (ev) => {
    const button = ev.target.closest('#pane .project-person:not(.fixed)');
    if (!button || !ev.isPrimary || ev.button !== 0 || staffDrag) return;
    if (ev.pointerType === 'touch' && !ev.target.closest('.project-grip')) return;
    button.setPointerCapture(ev.pointerId);
    staffDrag = { button, pointer: ev.pointerId, x: ev.clientX, y: ev.clientY,
      id: Number(button.dataset.e), from: button.dataset.act === 'assign' ? 0 : Number(button.dataset.p) };
  });
  document.addEventListener('pointermove', (ev) => {
    const d = staffDrag;
    if (!d || d.pointer !== ev.pointerId) return;
    if (!d.ghost) {
      if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 6) return;
      d.ghost = document.createElement('span');
      d.ghost.className = 'chip staff-ghost';
      const person = me().staff.find((e) => e.id === d.id);
      if (!person) { stopStaffDrag(); return; }
      d.person = person;
      d.ghost.textContent = person.name;
      d.matches = [...$('pane').querySelectorAll('[data-project]')].filter((el) => {
        const p = me().projects.find((item) => item.id === Number(el.dataset.project));
        return p && p.id !== d.from && projectCerts(person, p).length;
      });
      d.matches.forEach((el) => el.classList.add('staff-match'));
      document.body.append(d.ghost);
      // Nach einem Zug trifft der abschließende Klick die Fläche, nicht den Plus-/Entfernen-Knopf.
      $('pane').setPointerCapture(ev.pointerId);
      d.button.classList.add('staff-moving');
      d.frame = requestAnimationFrame(trackStaff);
    }
    d.x = ev.clientX; d.y = ev.clientY;
  });
  document.addEventListener('pointerup', (ev) => {
    const d = staffDrag;
    if (!d || d.pointer !== ev.pointerId) return;
    const target = d.ghost && staffTarget(ev.clientX, ev.clientY);
    stopStaffDrag();
    if (target) changeProject(d.id, d.from, Number(target.dataset.project || 0));
  });
  document.addEventListener('lostpointercapture', (ev) => { if (staffDrag?.pointer === ev.pointerId && ev.target === $('pane')) stopStaffDrag(); });
  addEventListener('pointercancel', () => { pointerDown = false; stopStaffDrag(); });
  addEventListener('blur', stopStaffDrag);

  async function changeProject(employeeId, fromProjectId, projectId) {
    const ok = await act({ type: projectId ? 'assign' : 'unassign', employeeId, fromProjectId, projectId }, true);
    if (!ok || ui.tab !== 'projects' || !ui.drawer) return;
    const dest = projectId ? `[data-project="${projectId}"] .project-team` : '.project-pool:not(.fixed)';
    const area = $('pane').querySelector(dest);
    const el = area?.querySelector(`[data-e="${employeeId}"]`) || area;
    if (!el) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.animate([
      { boxShadow: 'inset 0 0 0 2px var(--good)', transform: reduced ? 'none' : 'translateY(-3px)' },
      { boxShadow: 'inset 0 0 0 0 transparent', transform: 'none' },
    ], { duration: 650, easing: 'ease-out' });
  }

  function pProjects() {
    const m = me();
    const digs = fiberWorks(), rest = otherWork(m);
    if (!m.projects.length && !digs.length && !rest) return empty('🧰', 'Gerade keine laufenden Projekte. Gewinne einen Auftrag unter Anfragen.');
    // Grobe Ampel: reicht die Zeit bei der jetzigen Besetzung? (etwa eine Arbeitseinheit pro Person und Stunde)
    const t0 = now();
    const risk = (P) => {
      const team = m.staff.filter((e) => e.pid === P.id && !e.sick).length, left = P.work - P.done, hours = P.due - t0;
      if (P.late || hours <= 0) return 2;
      if (!team) return left / 2 > hours * 0.8 ? 2 : 1;
      const need = left / team;
      return need > hours ? 2 : need > hours * 0.7 ? 1 : 0;
    };
    const AMPEL = [['ok', '🟢', 'liegt gut in der Zeit'], ['warn', '🟡', 'wird knapp'], ['ko', '🔴', 'schafft ihr so nicht rechtzeitig']];
    const list = [...m.projects.map((P) => [P, risk(P)]), ...digs.map((D) => [D, 0])].sort((a, b) => b[1] - a[1] || a[0].due - b[0].due);
    return `<p class="intro">${TAB.projects[3]}</p>` + (list.length ? '' : '<div class="card small mute">Gerade keine laufenden Projekte. Gewinne einen Auftrag unter Anfragen.</div>') + list.map(([P, r]) => {
      if (P.village) return fiberWork(P, m);
      const team = m.staff.filter((e) => e.pid === P.id), t = now();
      const pc = Math.min(100, (P.done / P.work) * 100), [cls, dot, txt] = AMPEL[r];
      return `<div data-project="${P.id}" class="card${r === 2 ? ' risk' : ''}"><button class="row project-head" data-act="project-pool" data-p="${P.id}" aria-expanded="${ui.staffProject === P.id}"><span style="display:flex;gap:10px;align-items:center"><span class="sicon" aria-hidden="true">${sicon(P.s)}</span><span><b>${P.big ? `${P.big.icon} ${esc(P.big.title)}` : esc(cust(P.c).name)}</b><span class="mute small" style="display:block">${esc((P.big?.svcs || [P.s]).map((k) => svc(k).name).join(' + '))}${P.big ? ` für ${P.big.n} Kunden` : ''}${P.pkg && P.pkg !== 'premium' && K.PACKAGES?.[P.pkg] ? ` · ${K.PACKAGES[P.pkg].icon} ${esc(K.PACKAGES[P.pkg].name)}` : ''}</span></span></span><b>${eur(P.price)}</b></button>
        <div class="bar"><i style="width:${pc}%"></i></div>
        <div class="mute small"><span title="${txt}" aria-label="${txt}">${dot}</span> ${Math.floor(pc)} % · ${P.late ? '<span class="ko">⏰ überfällig</span>' : `Abgabe in ${dur(P.due - t)}`}${r && !P.late ? ` · <span class="${cls}">${txt}</span>` : ''}</div>
        ${P.way > 0 ? `<div class="small">🚐 ${team.length ? `Unterwegs nach ${esc(placeOf(cust(P.c)))}, noch ${dur(P.way)}` : `Erst ${dur(P.way)} Anfahrt nach ${esc(placeOf(cust(P.c)))}, dann geht es los`}</div>` : ''}
        ${projNotes(P)}
        ${projectTeam(P, team)}
      </div>`;
    }).join('') + rest;
  }
  // Glasfaser im Bau oder im Ausbau: steht wie ein Projekt in der Liste
  function fiberWorks() {
    return (S.villages || []).flatMap((v) => {
      const dig = v.nets.find((n) => !n.done && firm(n.co)?.mine), job = dig || v.mine?.up;
      return job ? [{ village: v, up: !dig, start: job.start, due: job.end }] : [];
    });
  }
  function fiberWork(D, m) {
    const v = D.village, t = now(), key = `fiber:${v.id}`, open = ui.staffProject === key, cert = K.CERTS.fiber1.name;
    const pc = Math.max(0, Math.min(100, ((t - D.start) / (D.due - D.start)) * 100)), team = m.staff.filter((e) => e.fiber?.v === v.id);
    const face = (e) => `<span class="project-grip" aria-hidden="true"><span class="project-initials tone${e.id % 4}">${esc(e.founder ? 'Du' : e.name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase())}</span></span>`;
    const info = (e, note) => `<span class="project-info">${esc(e.name)}${e.sick ? ' 🤒' : ''}<span class="mute">${note}</span><span class="ok">✓ zertifiziert</span></span>`;
    const others = m.staff.filter((e) => e.certs.includes('fiber1') && !team.includes(e)), can = others.filter((e) => !e.sick && !e.training && !e.away), not = others.filter((e) => !can.includes(e));
    const pool = !open ? '' : `<div class="project-pool fixed"><b class="small">Wer soll übernehmen?</b>
        <div class="mute small">Der Bau geht ohne Pause weiter.${can.some((e) => e.pid > 0) ? ' Wer gerade an einem Projekt sitzt, fehlt dann dort.' : ''}</div>
        <div class="chips">${can.map((e) => `<button class="chip project-person fixed" data-act="fiberswap" data-v="${v.id}" data-e="${e.id}" title="Einwechseln">${face(e)}${info(e, staffStatus(e))}<span class="project-sign" aria-hidden="true">⇄</span></button>`).join('')}</div>
        ${not.length ? `<div class="mute small" style="margin-top:6px">Gerade nicht da: ${not.map((e) => esc(e.name)).join(', ')}</div>` : ''}
        ${can.length ? '' : `<div class="small" style="margin-top:6px">${others.length ? `Sonst hat gerade niemand mit dem Zertifikat ${hbLink(cert)} Zeit.` : `Sonst hat niemand im Team das Zertifikat ${hbLink(cert)}.`}</div>`}
      </div>`;
    return `<div class="card"><button class="row project-head" data-act="fiber-pool" data-v="${v.id}" aria-expanded="${open}"><span style="display:flex;gap:10px;align-items:center"><span class="sicon" aria-hidden="true">🔌</span><span><b>${esc(v.name)}</b><span class="mute small" style="display:block">${D.up ? 'Netz ausbauen' : 'Glasfaser verlegen'}</span></span></span><span class="tag">Eigenes Netz</span></button>
        <div class="bar"><i style="width:${pc}%"></i></div>
        <div class="mute small">${Math.floor(pc)} % · fertig in ${dur(Math.max(0, D.due - t))}</div>
        ${team.length ? `<button class="linkbtn" data-act="fiber-pool" data-v="${v.id}" aria-expanded="${open}">Person austauschen ${open ? '▴' : '▾'}</button>` : ''}
        <div class="chips project-team">${team.map((e) => `<span class="chip project-person fixed">${face(e)}${info(e, K.ROLES[e.role])}</span>`).join('') || '<span class="mute small">Der Bautrupp schafft den Rest allein.</span>'}</div>
        ${team.length ? pool : ''}
      </div>`;
  }
  // Alles, was dein Team neben Projekten macht: je Art eine Zeile zum Aufklappen
  function otherWork(m) {
    const kind = (e) => (e.sick ? '' : e.training ? 'learn' : e.pid > 0 ? '' : e.pid < 0 ? 'prod' : (m.tickets || []).some((x) => x.wid === e.id) ? 'ticket' : e.fiber ? '' : e.tour ? 'tour' : e.onsite ? 'onsite' : '');
    const KINDS = [['prod', '🧑‍💻 Eigene Software'], ['onsite', '🔧 Vor-Ort-Einsätze'], ['ticket', '🎫 Tickets'], ['tour', '💼 Kundenbesuche'], ['learn', '🎓 Weiterbildung']];
    const h = KINDS.map(([k, title]) => {
      const l = m.staff.filter((e) => kind(e) === k);
      return l.length ? sec(`work-${k}`, title, l.map((e) => `<div class="small" style="padding:4px 0"><b>${esc(e.name)}</b> <span class="mute">· ${staffStatus(e)}</span></div>`).join(''), false, `${l.length}`) : '';
    }).join('');
    return h && `<h3 style="margin:16px 0 8px">Außerdem im Einsatz</h3>${h}`;
  }

  /* ---------- Team ---------- */
  // Zertifikate, die diese Person machen könnte (nur sinnvolle, die der Firma noch fehlen)
  function certRow(e, m) {
    const opts = Object.entries(K.CERTS || {}).filter(([k, c]) => c.roles.includes(e.role) && !e.certs.includes(k) && (!c.need || e.certs.includes(c.need)) && (!c.topics.length || c.topics.some((s) => svc(s)?.lvl <= m.lvl + 10)));
    if (!opts.length) return '';
    if (e.plan || e.training || e.temp) return '';
    const busy = staffBusy(e), cut = m.rooms.schulung ? 0.7 : 1;
    const about = (c) => `${c.about || `Hilft bei ${c.topics.map((s) => svc(s)?.name).filter(Boolean).slice(0, 4).join(', ')}`}${c.gate ? `. Nötig für ${c.gate.map((s) => svc(s).name).join(' und ')}` : ''}. Dauert ${c.hours} Stunden.`;
    return `<div class="small mute" style="margin-top:8px">Zertifikat machen. ${e.role === 'sales' ? 'Jedes hilft dem Vertrieb an einer anderen Stelle, und die Leute sind stolz drauf.' : 'Kunden schätzen das, die Leute sind stolz drauf, und bei passenden Themen geht es schneller.'}</div>
      <div class="certpick"><select data-certsel="${e.id}" aria-label="Zertifikat für ${esc(e.name)}">${opts.map(([k, c]) => `<option value="${k}" title="${esc(about(c))}"${ui.certSel?.[e.id] === k ? ' selected' : ''}>${c.icon} ${esc(c.name)} · ${eur(Math.round(c.cost * cut))}${c.gate ? ' 🔓' : ''}</option>`).join('')}</select>
      <button class="btn sec small" data-act="${busy ? 'plancert' : 'certify'}" data-e="${e.id}" title="${busy ? `Startet, sobald ${esc(e.name)} Luft hat` : ''}">${busy ? '📌 Vormerken' : 'Starten'}</button></div>
      <div class="small mute certabout" data-certabout="${e.id}">${esc(about((opts.find(([k]) => k === ui.certSel?.[e.id]) || opts[0])[1]))}</div>`;
  }
  // Beschäftigt (dann kann man Schulungen nur vormerken)
  function staffBusy(e) { return !!(e.pid || e.sick || e.training || e.away || (me().tickets || []).some((x) => x.wid === e.id)); }
  // Plaketten für abgeschlossene Trainings gegen Eigenschaften: [Symbol, Name, Erklärung]
  const DRILLS = {
    care: ['🧯', 'Sorgfaltstraining', 'Bei Kunden geht deutlich seltener etwas schief'],
    care2: ['🧯', 'Sorgfaltstraining ×2', 'Bei Kunden geht nur noch selten etwas schief'],
    review: ['🔍', 'Code-Review-Training', 'Deutlich weniger Baustellen im Code'],
    pace: ['⏱️', 'Zeitmanagement-Training', 'Spürbar zügiger als vorher'],
    bond: ['🤝', 'Bindungsvereinbarung', 'Nicht mehr leichter abzuwerben']
  };
  function planText(e) { return e.plan.kind === 'careful' ? '🧯 Sorgfaltstraining' : e.plan.kind === 'review' ? '🔍 Code-Review-Training' : e.plan.kind === 'tempo' ? '⏱️ Zeitmanagement-Training' : e.plan.cert ? `${K.CERTS[e.plan.cert]?.icon || '🎓'} ${esc(K.CERTS[e.plan.cert]?.name || 'Zertifikat')}` : '📚 Schulung'; }
  // Wo steckt jemand? Kunde bei Projekt oder Vor-Ort-Ticket, sonst Firmensitz (null); krank: undefined
  function staffWhere(e) {
    const m = me(); if (e.sick) return undefined;
    const P = m.projects.find((p) => p.id === e.pid); if (P) return P.c;
    if (e.tour) return e.tour.c;
    if (e.onsite) return e.onsite.c;
    const T = (m.tickets || []).find((x) => x.wid === e.id); if (T && e.role !== 'desk') return T.c;
    return null;
  }
  // Was jemand gerade macht, als kurzer Satz (Team und Projekte)
  function staffStatus(e) {
    const m = me(), t = now();
    if (e.sick) return `<span class="ko">🤒 krank, noch ${dur(e.sickUntil - t)}</span>`;
    if (e.training && e.trainTempo) return `⏱️ im Zeitmanagement-Training, noch ${dur(e.trainUntil - t)}`;
    if (e.training && e.trainReview) return `🔍 im Code-Review-Training, noch ${dur(e.trainUntil - t)}`;
    if (e.training && e.trainCare) return `🧯 im Sorgfaltstraining, noch ${dur(e.trainUntil - t)}`;
    if (e.training) return e.trainCert ? `🎓 lernt für ${esc(K.CERTS[e.trainCert].name)}, noch ${dur(e.trainUntil - t)}` : `📚 in der Schulung, noch ${dur(e.trainUntil - t)}`;
    const P = m.projects.find((p) => p.id === e.pid);
    if (P) return `🛠️ bei ${esc(cust(P.c).name)}`;
    if (e.pid === -1 || e.pid === -2) { const p = e.pid === -2 ? m.soft?.prod2 : m.soft?.prod; return `🧑‍💻 am eigenen Produkt${p ? ` (${esc(p.name)})` : ''}`; }
    const T = (m.tickets || []).find((x) => x.wid === e.id);
    if (T) return e.role === 'desk' ? `🎧 Ticket für ${esc(T.name)}, per Fernwartung` : `🎫 Ticket bei ${esc(T.name)}`;
    if (e.fiber) return `🔌 ${e.fiber.up ? `baut das Netz in ${esc(e.fiber.name)} aus` : `verlegt Glasfaser nach ${esc(e.fiber.name)}`}, noch ${dur(e.fiber.until - t)}`;
    if (e.tour) return `💼 beim Kunden ${esc(e.tour.name)}`;
    if (e.onsite) return `🔧 im Vor-Ort-Einsatz bei ${esc(e.onsite.name)}`;
    if (e.role === 'sales') return m.pol.sales === false ? '💼 im Büro, Kundenbesuche sind ausgeschaltet' : '💼 im Büro, plant den nächsten Kundenbesuch';
    if (e.away) return '🏖️ hat gerade frei';
    if (e.ticketHold) return '🎫 bleibt bei den Tickets, bis sie erledigt sind';
    return '😎 frei, im Büro';
  }
  function pTeam() {
    const m = me(), full = m.staff.filter((e) => !e.temp).length >= m.maxStaff, t = now(); // Leihkräfte belegen keinen Platz
    // Sorgfaltstraining für bekannte Katastrophen (höchstens zweimal)
    // Trainings gegen schlechte Eigenschaften: sofort starten oder, wenn die Person beschäftigt ist, vormerken
    const traitBtn = (e, kind, icon, name, cost) => staffBusy(e)
      ? `<button class="btn sec small" style="margin-top:6px" data-act="plantrain" data-kind="${kind}" data-e="${e.id}" title="Startet, sobald ${esc(e.name)} Luft hat" ${m.cash < cost ? 'disabled' : ''}>📌 ${name} vormerken (${eur(cost)})</button>`
      : `<button class="btn sec small" style="margin-top:6px" data-act="${kind}" data-e="${e.id}" ${m.cash < cost ? 'disabled' : ''}>${icon} ${name} (${eur(cost)})</button>`;
    // Sorgfaltstraining für bekannte Katastrophen (höchstens zweimal)
    const careRow = (e) => {
      if (!e.care || e.care.cost == null || e.training || e.plan) return '';
      return `<div class="card small" style="margin:8px 0 0"><div>🧯 ${e.care.n ? 'Ein zweites Sorgfaltstraining senkt das Risiko noch einmal deutlich.' : `Mit einem Sorgfaltstraining passiert ${esc(e.name)} bei Kunden deutlich seltener etwas. Ganz weg geht es nie.`}</div>
        ${traitBtn(e, 'careful', '🧯', 'Sorgfaltstraining', e.care.cost)}</div>`;
    };
    // Zeitmanagement-Training für bekannte Gemütliche (einmal)
    const paceRow = (e) => {
      if (!e.pace || e.training || e.plan) return '';
      return `<div class="card small" style="margin:8px 0 0"><div>⏱️ Mit einem Zeitmanagement-Training packt ${esc(e.name)} die Dinge spürbar zügiger an. Ganz so flott wie die anderen wird es nicht.</div>
        ${traitBtn(e, 'tempo', '⏱️', 'Zeitmanagement-Training', e.pace.cost)}</div>`;
    };
    // Code-Review-Training für bekannte Frickler (einmal)
    const reviewRow = (e) => {
      if (!e.review || e.training || e.plan) return '';
      return `<div class="card small" style="margin:8px 0 0"><div>🔍 Mit einem Code-Review-Training hinterlässt ${esc(e.name)} deutlich weniger Baustellen im Code, arbeitet dafür etwas langsamer.</div>
        ${traitBtn(e, 'review', '🔍', 'Code-Review-Training', e.review.cost)}</div>`;
    };
    // Bindungsvereinbarung für bekannte Plaudertaschen (einmal, gilt sofort)
    const bondRow = (e) => {
      if (!e.bond) return '';
      return `<div class="card small" style="margin:8px 0 0"><div>🤝 ${esc(e.name)} lässt sich leichter abwerben, und Headhunter rufen bevorzugt hier an. Mit einer Verschwiegenheits- und Bindungsvereinbarung ist ${esc(e.name)} so treu wie alle anderen.</div>
        <button class="btn sec small" style="margin-top:6px" data-act="bond" data-e="${e.id}" ${m.cash < e.bond.cost ? 'disabled' : ''}>🤝 Bindungsvereinbarung (${eur(e.bond.cost)} Prämie)</button></div>`;
    };
    const status = staffStatus;
    // Sortiert nach Rolle (Reihenfolge wie in K.ROLES), darin nach angezeigter (geschätzter) Stufe
    const roleOrder = Object.keys(K.ROLES), byRole = (e) => { const i = roleOrder.indexOf(e.role); return i < 0 ? roleOrder.length : i; };
    const sorted = [...m.staff].sort((a, b) => byRole(a) - byRole(b) || (b.level || 0) - (a.level || 0) || a.id - b.id);
    // Weiterbildung: wer gerade lernt, was vorgemerkt ist, wer eine Stufe steigen kann, Zertifikate, Trainings gegen Eigenschaften
    const trainPanel = () => {
      const sub = (title, body, note = '') => `<div class="card small" style="background:var(--soft)"><b style="font:600 16px Fredoka,sans-serif">${title}</b>${note ? `<div class="mute" style="margin:2px 0 6px">${note}</div>` : '<div style="height:6px"></div>'}${body}</div>`;
      const nm = (e) => `<b>${esc(e.name)}</b> <span class="mute">· ${K.ROLES[e.role]}</span>`;
      const learning = m.staff.filter((e) => e.training), planned = m.staff.filter((e) => e.plan);
      const now = [...learning.map((e) => `<div class="card small" style="margin:0 0 6px"><div>${nm(e)}</div><div class="mute">${status(e)}</div></div>`),
        ...planned.map((e) => `<div class="card small" style="margin:0 0 6px"><div class="row"><span>📌 ${nm(e)}<br><span class="mute">${planText(e)}, startet, sobald ${esc(e.name)} Luft hat</span></span><button class="btn sec small" data-act="unplan" data-e="${e.id}">Abbrechen</button></div></div>`)].join('');
      const lv = m.staff.filter((e) => !e.temp && !e.training && !e.plan && e.skill !== 10 && !e.sick)
        .sort((a, b) => staffBusy(a) - staffBusy(b) || (a.skillKnown === false) - (b.skillKnown === false) || (a.level || 0) - (b.level || 0))
        .map((e) => {
          const btn = e.skillKnown === false ? '<button class="btn sec small" disabled>erst nach Einarbeitung</button>'
            : staffBusy(e) ? `<button class="btn sec small" data-act="plantrain" data-e="${e.id}" ${m.cash < e.trainCost ? 'disabled' : ''}>📌 vormerken ${eur(e.trainCost)}</button>`
            : `<button class="btn small" data-act="train" data-e="${e.id}" ${m.cash < e.trainCost ? 'disabled' : ''}>📚 Schulung ${eur(e.trainCost)}</button>`;
          return `<div class="row" style="padding:6px 0;border-top:1px solid var(--line)"><span>${nm(e)}<br><span class="mute">${esc(e.skillText)} · ${isFree(e) ? 'frei' : 'beschäftigt'}</span></span>${btn}</div>`;
        }).join('');
      const tr = m.staff.filter((e) => !e.training && !e.plan && ((e.care && e.care.cost != null) || e.review || e.pace || e.bond)).map((e) => {
        const btn = e.bond ? `<button class="btn small" data-act="bond" data-e="${e.id}" ${m.cash < e.bond.cost ? 'disabled' : ''}>🤝 Bindung ${eur(e.bond.cost)}</button>`
          : e.review ? traitBtn(e, 'review', '🔍', 'Code-Review', e.review.cost) : e.pace ? traitBtn(e, 'tempo', '⏱️', 'Zeitmanagement', e.pace.cost) : traitBtn(e, 'careful', '🧯', 'Sorgfaltstraining', e.care.cost);
        const what = e.bond ? 'Bindungsvereinbarung: danach nicht mehr leichter abzuwerben' : e.pace ? 'Zeitmanagement-Training: spürbar zügiger, aber nicht ganz so flott wie die anderen' : e.review ? 'Code-Review-Training: deutlich weniger Baustellen im Code' : 'Sorgfaltstraining: bei Kunden geht deutlich seltener etwas schief';
        return `<div class="row" style="padding:6px 0;border-top:1px solid var(--line)"><span><b>${esc(e.name)}</b> <b class="ko">· ${esc(e.trait.name)}</b><br><span class="mute">${what}</span></span>${btn}</div>`;
      }).join('');
      const cp = certPanel(m);
      const body = [now ? sub('Gerade und demnächst', now) : '', lv ? sub('Stufe steigern', lv, 'Freie Leute stehen oben. Wer beschäftigt ist, wird vorgemerkt.') : '',
        cp ? sub('Zertifikate', cp.body) : '', tr ? sub('Eigenschaften', tr, 'Nur Leute, deren Schwäche du schon kennst.') : ''].filter(Boolean).join('');
      if (!body) return '';
      const badge = [learning.length ? `${learning.length} in Schulung` : '', planned.length ? `${planned.length} vorgemerkt` : '', cp?.missed ? `⚠️ ${cp.missed}` : ''].filter(Boolean).join(' · ');
      return sec('certs', '🎓 Weiterbildung', body, false, badge);
    };
    const card = (e) => {
      const o = ui.open[`e${e.id}`];
      return `<div class="card tender"><button class="thead" data-act="expand" data-x="e${e.id}" aria-expanded="${!!o}">
        <span class="sicon" aria-hidden="true">${e.founder ? '🧑‍💼' : e.trait && e.trait.good === false ? '😬' : '🧑‍🔧'}</span>
        <span><b>${esc(e.name)}</b><span class="sub">${K.ROLES[e.role]}${e.temp ? ' · 🧰 Leihkraft' : ''}${e.azubi ? ` · 🎒 Azubi, noch ${dur(Math.max(0, e.azubi.until - t))}` : ''} · ${status(e)}${e.plan ? ' · 📌' : ''}</span></span>
        <span class="price" style="font-size:14px">${esc(e.motText.split(',')[0])}</span></button>
        ${o ? `<div class="tbody"><div class="small" style="margin-top:8px">${esc(e.skillText)}${e.trait ? ` · <b class="${e.trait.good ? 'ok' : 'ko'}">${esc(e.trait.name)}</b>: ${esc(e.trait.text)}` : ''}</div>
        ${e.certs.length || e.drills?.length ? `<div class="chips">${e.certs.map((k) => `<span class="tag ok">${K.CERTS[k].icon} ${esc(K.CERTS[k].name)}</span>`).join('')}${(e.drills || []).map((k) => `<span class="tag ok" title="${DRILLS[k][2]}">${DRILLS[k][0]} ${DRILLS[k][1]}</span>`).join('')}</div>` : ''}
        <div class="mute small">Gehalt ${eur(e.sal)} pro Tag · <span class="${e.motLow ? 'ko' : ''}">${esc(e.motText)}</span>${e.probation ? ` · Probezeit bis ${gt(e.probation)}` : ''}</div>
        <div class="row" style="margin-top:8px">
          ${e.temp ? `<span class="mute small">🧰 Leihkraft der Zeitarbeitsfirma, noch ${dur(Math.max(0, e.temp.until - t))}. Lernt bei dir nichts dazu.</span>` : e.plan || e.skill === 10 ? '<span></span>' : e.training ? '<button class="btn sec small" disabled>📚 Gerade in der Schulung</button>' : e.skillKnown === false ? `<button class="btn sec small" disabled title="Schulung möglich, sobald sich nach der Einarbeitung die echte Stufe gezeigt hat">📚 Schulung erst nach der Einarbeitung</button>` : staffBusy(e) ? `<button class="btn sec small" data-act="plantrain" data-e="${e.id}" title="Startet, sobald ${esc(e.name)} Luft hat">📌 Schulung vormerken (${eur(e.trainCost)})</button>` : `<button class="btn sec small" data-act="train" data-e="${e.id}">📚 Schulung (${eur(e.trainCost)})</button>`}
          ${e.founder ? '' : `<button class="btn sec small" data-act="fire" data-e="${e.id}"${e.training ? ' disabled title="Geht, sobald die Schulung vorbei ist"' : ''}>${ui.confirm === `fire${e.id}` ? (e.temp ? 'Wirklich? Vermittlung wird nicht erstattet' : e.probation ? 'Wirklich? (Probezeit, keine Abfindung)' : `Wirklich? Abfindung ${eur(e.sal * 3)}`) : e.temp ? 'Zurückgeben' : 'Entlassen'}</button>`}
        </div>${careRow(e)}${reviewRow(e)}${paceRow(e)}${bondRow(e)}${e.plan ? `<div class="card small" style="margin:8px 0 0"><div class="row"><span>📌 Vorgemerkt: <b>${planText(e)}</b></span><button class="btn sec small" data-act="unplan" data-e="${e.id}">Abbrechen</button></div>
        <div class="mute">Startet, sobald ${esc(e.name)} Luft hat. Bis dahin plant die Automatik ${esc(e.name)} für nichts Neues ein. Schon bezahlt, beim Abbrechen gibt es das Geld zurück.</div></div>` : ''}${certRow(e, m)}</div>` : ''}</div>`;
    };
    // Filter über der Teamliste (ab GROUP_MIN Leuten): Alle, Frei, In Schulung, Unzufrieden, Mit Eigenschaft
    const GROUP_MIN = 6, big = m.staff.length >= GROUP_MIN;
    const isFree = (e) => !e.sick && !e.training && !staffBusy(e);
    const FILTERS = [['alle', 'Alle', () => true], ['frei', 'Frei', isFree], ['schulung', 'In Schulung', (e) => e.training || !!e.plan],
      ['unzufrieden', 'Unzufrieden', (e) => e.motLow], ['eigenschaft', 'Mit Eigenschaft', (e) => !!e.trait]];
    const fk = big && FILTERS.some(([k]) => k === ui.teamFilter) ? ui.teamFilter : 'alle', fOk = FILTERS.find(([k]) => k === fk)[2];
    const chips = big ? `<div class="chips" role="group" aria-label="Teamliste filtern" style="margin:0 0 10px">${FILTERS.map(([k, label, f]) => {
      const n = m.staff.filter(f).length;
      return k !== 'alle' && !n && fk !== k ? '' : `<button class="chip" data-act="teamfilter" data-k="${k}" aria-pressed="${fk === k}">${label} <b>${n}</b></button>`;
    }).join('')}</div>` : '';
    // Gruppen je Sparte mit Kurzinfo; ein „!“, wenn dort jemand unzufrieden ist oder eine bekannte Schwäche ein Training bekommen kann
    let list;
    if (!big) list = sorted.map(card).join('');
    else {
      list = roleOrder.concat('?').map((r) => {
        const all = sorted.filter((e) => (roleOrder.includes(e.role) ? e.role : '?') === r);
        if (!all.length) return '';
        const shown = all.filter(fOk);
        if (fk !== 'alle' && !shown.length) return '';
        const free = all.filter(isFree).length, train = all.filter((e) => e.training).length, low = all.filter((e) => e.motLow).length;
        const info = [free ? `${free} frei` : '', train ? `${train} in Schulung` : '', low ? `${low} unzufrieden` : ''].filter(Boolean);
        if (!free && !train) info.push('alle beschäftigt');
        const alert = low || all.some((e) => (e.care && e.care.cost != null) || e.review || e.pace || e.bond);
        return sec(`grp-${r}`, `${esc(K.ROLES[r] || 'Sonstige')} (${all.length})`, shown.map(card).join(''), true, `${info.join(' · ')}${alert ? ' <span class="alertdot" title="Hier gibt es etwas zu tun">!</span>' : ''}`);
      }).join('');
      if (!list) list = empty('🔎', 'Niemand passt zu diesem Filter.');
    }
    let h = `<p class="intro">${TAB.team[3]} Tippe jemanden an für Details.</p>${chips}${list}`;
    h += trainPanel();
    const apps = [...S.apps].sort((a, b) => byRole(a) - byRole(b) || b.cvMax - a.cvMax);
    // Bewerbervergleich: nur, wer noch im Angebot ist
    const cmpIds = (ui.cmp ||= []).filter((id) => apps.some((a) => a.id === id)); ui.cmp = cmpIds;
    // Platz frei? Vertrieb und Entwickler haben eigene Plätze, alle anderen brauchen einen im Büro.
    const seatOk = (role) => (role === 'sales' ? m.salesSeatFree : role === 'dev' ? (m.devSeatFree ?? !m.officeFull) && !!m.soft?.lvl : !m.officeFull);
    // Überbrückung der Hausbank oder Konto im Minus: Einstellen geht gerade nicht, das steht oben statt erst beim Klick
    const blocked = m.bridge ? `<div class="card small"><b>🏦 Gerade kannst du niemanden einstellen.</b> Die Hausbank musste mit einer Überbrückung einspringen. ${bridgeWait(m)}${m.cash >= m.bridge ? ` Sofort geht es, wenn du die Überbrückung zurückzahlst:<div style="margin-top:6px"><button class="btn small" data-act="repay" data-bridge="1">Überbrückung zurückzahlen (${eur(m.bridge)})</button></div>` : ''}</div>`
      : m.cash < 0 ? '<div class="card small"><b>Dein Konto ist im Minus.</b> Solange kannst du niemanden einstellen.</div>' : '';
    const canHire = (role) => !full && !blocked && seatOk(role);
    // Bewerber je Sparte zum Aufklappen, wie bei der Teamliste. In der Zeile steht, ab welchem Gehalt es losgeht und ob Platz ist.
    const ROLE_NOTE = { sales: '💼 Besucht Kunden, bietet Managed Services an und bietet automatisch auf Anfragen. Arbeitet nicht an Projekten oder Tickets.',
      dev: m.soft?.lvl ? '' : '🔒 Entwickler brauchen einen Platz in einer Softwarebude (Bereich Firma, Firmensitz).' };
    const appGroups = (row) => roleOrder.map((r) => {
      const l = apps.filter((a) => a.role === r);
      if (!l.length) return '';
      const info = [`ab ${eur(Math.min(...l.map((a) => a.sal)))} pro Tag`, l.some((a) => a.back) ? '🪃 Bekannte dabei' : '', seatOk(r) ? '' : r === 'dev' && !m.soft?.lvl ? 'braucht eine Softwarebude' : 'kein Platz frei'].filter(Boolean);
      return sec(`app-${r}`, `${esc(K.ROLES[r])} (${l.length})`, (ROLE_NOTE[r] ? `<p class="mute small" style="margin-top:0">${ROLE_NOTE[r]}</p>` : '') + l.map(row).join(''), false, info.join(' · '));
    }).join('');
    const noApps = roleOrder.filter((r) => !apps.some((a) => a.role === r)); // eingestellt, Nachfolger lässt noch auf sich warten
    const market = blocked + (full ? '<div class="card small"><b>Dein Büro ist voll.</b> Bau deinen Firmensitz aus (Bereich Firma).</div>' : m.officeFull ? `<div class="card small"><b>Im Büro ist kein Platz mehr.</b> ${m.salesSeatFree ? 'Im Vertriebsbüro ist noch Platz für den Vertrieb. ' : ''}Freie Plätze in Softwarebude oder Vertriebsbüro sind nur für Entwickler bzw. den Vertrieb. Für alle anderen Rollen bau deinen Firmensitz aus.</div>` : '')
      + '<p class="mute small" style="margin-top:0">Alle Firmen sehen dieselben Bewerber. Was jemand wirklich kann, zeigt sich erst bei der Arbeit. In den ersten 48 Spielstunden ist Probezeit.</p>'
      + appCompare(apps.filter((a) => cmpIds.includes(a.id)), m, (a) => canHire(a.role))
      + (apps.length ? appGroups((a) => `<div class="card"><div class="row"><b>${esc(a.name)}</b><span class="tag">${K.ROLES[a.role]}</span></div>
        <div class="small">${a.back ? `🪃 Kennst du schon${a.back.skill ? `: Stufe ${a.cvMin}` : `, laut Lebenslauf Stufe ${a.cvMin} bis ${a.cvMax}`}${a.back.trait ? ` · <b class="${a.back.trait.good ? 'ok' : 'ko'}">${esc(a.back.trait.name)}</b>` : ''}` : `Laut Lebenslauf Stufe ${a.cvMin} bis ${a.cvMax}`}${a.note ? ` · <i>${esc(a.note)}</i>` : ''}</div>
        <div class="row" style="margin-top:6px"><span class="mute small">Will ${eur(a.sal)} pro Tag</span>
        <span class="row" style="gap:6px;flex-wrap:nowrap">${apps.length > 1 ? `<button class="chip" data-act="cmp" data-a="${a.id}" aria-pressed="${cmpIds.includes(a.id)}" title="Bis zu drei Bewerber nebeneinander ansehen">⚖️ Vergleichen</button>` : ''}
        <button class="btn small" data-act="hire" data-a="${a.id}" ${canHire(a.role) ? '' : 'disabled'}>Einstellen</button></span></div>${hireCalc(m, a.sal)}</div>`)
        : empty('📮', 'Gerade keine Bewerber. Neue kommen alle paar Spielstunden.'))
      + (apps.length && noApps.length ? `<p class="mute small">Gerade niemand da: ${noApps.map((r) => esc(K.ROLES[r])).join(', ')}. In ein paar Spielstunden meldet sich wieder jemand.</p>` : '');
    h += sec('apps', '📮 Bewerber', market, false, apps.length ? `${apps.length}` : '');
    // Zeitarbeit: Leihkräfte für ein paar Spieltage, teurer, aber sofort einsatzbereit
    if (m.temp) {
      const Z = m.temp, D = K.TEMP?.days || [1, 5], room = Z.have < Z.max;
      const intro = `<p class="mute small" style="margin-top:0">Die Zeitarbeitsfirma verleiht Fachkräfte für ${D[0]} bis ${D[1]} Spieltage. Teurer als eigenes Personal, dafür sofort einsatzbereit: Die Stufe ist bekannt, keine Probezeit, keine Abfindung, zurückgeben geht jederzeit, und einen Platz im Büro brauchen sie nicht. Leihkräfte lernen bei dir nichts dazu und zählen nicht, wenn ein Kunde eine Mindestzahl an Leuten verlangt.</p>
        <p class="small" style="margin:0 0 8px">${Z.have ? `Du hast ${Z.have} von ${Z.max} möglichen Leihkräften.` : `Du kannst bis zu ${Z.max === 1 ? 'eine Leihkraft' : `${Z.max} Leihkräfte`} gleichzeitig ausleihen${Z.max === 1 ? `, ab Stufe ${K.TEMP.two} zwei` : ''}.`}</p>`;
      const offers = Z.offers.map((o) => {
        const d = ui.tempDays?.[o.id] ?? 2, fee = o.rate * (K.TEMP?.fee ?? 1);
        // Warum gerade nicht ausgeliehen werden kann, steht unter dem Angebot
        const why = !room ? `Du hast schon ${Z.have === 1 ? 'eine Leihkraft' : `${Z.have} Leihkräfte`}, mehr geht ${Z.max === 1 ? `erst ab Stufe ${K.TEMP.two}` : 'gerade nicht'}.`
          : m.bridge ? 'Während der Überbrückung durch die Hausbank verleiht dir niemand Personal.'
          : m.cash < fee ? 'Für die Vermittlung reicht dein Kontostand nicht.' : '';
        const ok = !why;
        // Dauer als Segment-Auswahl, darunter der Gesamtpreis und der Knopf
        const seg = Array.from({ length: D[1] - D[0] + 1 }, (_, k) => D[0] + k).map((n) => `<button data-act="tempdays" data-o="${o.id}" data-k="${n}" aria-selected="${n === d}">${n} ${n === 1 ? 'Tag' : 'Tage'}</button>`).join('');
        return `<div class="card"><div class="row"><b>${esc(o.name)}</b><span class="tag">${K.ROLES[o.role]}</span></div>
        <div class="small">Stufe ${o.skill} · ${eur(o.rate)} pro Tag</div>
        <div class="seg" role="group" aria-label="Wie lange ausleihen?" style="margin:10px 0 8px">${seg}</div>
        <div class="row"><span class="small">Zusammen etwa <b>${eur(fee + o.rate * d)}</b><br><span class="mute">mit ${eur(fee)} Vermittlung</span></span>
          <button class="btn small" data-act="rent" data-o="${o.id}" ${ok ? '' : 'disabled'}>Ausleihen</button></div>${why ? `<div class="small ko" style="margin-top:6px">${why}</div>` : ''}</div>`;
      }).join('') || empty('🧰', 'Gerade hat die Zeitarbeitsfirma niemanden frei.');
      const next = Z.next ? `<p class="mute small">Neue Angebote gibt es in ${dur(Math.max(0, Z.next - t))}</p>` : '';
      h += sec('temp', '🧰 Zeitarbeit', intro + offers + next, false, Z.have ? `${Z.have} von ${Z.max}` : '');
    }
    // Azubis: nur als Ausbildungsbetrieb. Günstig, Stufe 1, lernen schnell und bleiben nach der Ausbildung
    if (m.azubi) {
      const Z = m.azubi, room = Z.have < Z.max;
      const intro = `<p class="mute small" style="margin-top:0">Als Ausbildungsbetrieb bekommst du Bewerbungen von Schulabgängern. Azubis kosten wenig und können anfangs kaum etwas, lernen aber viel schneller als andere. Nach ${K.AZUBI?.days ?? 10} Spieltagen haben sie ausgelernt und bleiben als normale Fachkraft bei dir.</p>
        <p class="small" style="margin:0 0 8px">${Z.have ? `Du bildest ${Z.have} von ${Z.max} möglichen Azubis aus.` : `Du kannst bis zu ${Z.max} Azubis gleichzeitig ausbilden${Z.max < 3 ? `, ab Stufe ${K.AZUBI.three} drei` : ''}.`}</p>`;
      const offers = Z.offers.map((a) => {
        const why = !room ? 'Mehr Azubis kannst du gerade nicht betreuen.' : blocked ? 'Einstellen geht gerade nicht (siehe Bewerber).'
          : !seatOk(a.role) ? (a.role === 'dev' && !m.soft?.lvl ? 'Entwickler brauchen eine Softwarebude.' : 'Dafür ist gerade kein Platz frei.') : '';
        return `<div class="card"><div class="row"><b>${esc(a.name)}</b><span class="tag">${K.ROLES[a.role]}</span></div>
        <div class="row" style="margin-top:6px"><span class="mute small">Ausbildungsgehalt ${eur(a.sal)} pro Tag</span>
          <button class="btn small" data-act="azubi" data-o="${a.id}" ${why ? 'disabled' : ''}>Ausbilden</button></div>${why ? `<div class="small ko" style="margin-top:6px">${why}</div>` : ''}</div>`;
      }).join('') || empty('🎒', 'Gerade gibt es keine Bewerbungen von Schulabgängern.');
      const next = Z.next ? `<p class="mute small">Neue Bewerbungen gibt es in ${dur(Math.max(0, Z.next - t))}</p>` : '';
      h += sec('azubi', '🎒 Azubis', intro + offers + next, false, Z.have ? `${Z.have} von ${Z.max}` : '');
    }
    if (m.lvl >= K.OPEN.rumors || S.rumors.length) {
      const rum = '<p class="mute small" style="margin-top:0">Man hört so einiges über die Leute bei der Konkurrenz. Wer unzufrieden ist und ein gutes Angebot bekommt, wechselt vielleicht.</p>'
        + (S.rumors.length ? S.rumors.map((r) => { const offer = ui.offer?.[r.id] ?? Math.round((r.salHint * 1.2) / 10) * 10; return `<div class="card"><div class="row"><b>${esc(r.name)}</b><span class="tag">${K.ROLES[r.role]}</span></div>
        <div class="small">Bei <b style="color:${r.color}">${esc(r.firmName)}</b>, ${esc(r.hint)}, ${esc(r.mood)}. Verdient angeblich um die ${eur(r.salHint)} pro Tag.</div>
        <div class="bidrow"><label class="small" style="flex:1">Dein Angebot pro Tag<input type="number" min="50" step="10" value="${offer}" data-offer="${r.id}"></label>
          <button class="btn small" data-act="poachemp" data-e="${r.id}" ${full ? 'disabled' : ''}>Abwerben</button></div></div>`; }).join('')
          : '<p class="mute">Gerade scheinen alle bei der Konkurrenz zufrieden zu sein. Oder sie lassen sich nichts anmerken.</p>');
      h += sec('rumors', '👂 Flurfunk', rum, false, S.rumors.length ? `${S.rumors.length}` : '');
    }
    if (m.staff.length >= 2) {
      const wait = m.teamEventNext - t, low = m.staff.filter((e) => e.motLow).length;
      const evs = Object.entries(K.TEAM_EVENTS).map(([k, ev]) => `<div class="card"><div class="row"><b>${ev.icon} ${esc(ev.name)}</b><span class="mute small">${eur(ev.perHead * m.staff.length)}</span></div>
        <div class="mute small">${esc(ev.text)}</div><div style="margin-top:6px"><button class="btn sec small" data-act="teamevent" data-k="${k}" ${wait > 0 || m.cash < ev.perHead * m.staff.length ? 'disabled' : ''}>Feiern</button></div></div>`).join('');
      const intro = wait > 0 ? `Das letzte Teamevent ist noch frisch. Das nächste geht in ${dur(wait)}.` : 'Einmal pro Spielwoche hebt ein Teamevent die Laune aller. Je aufwendiger, desto mehr.';
      h += sec('teamevent', '🎉 Teamevent', `<p class="mute small" style="margin-top:0">${intro}</p>${evs}`, false, wait <= 0 && low ? '!' : '');
    }
    h += sec('roles', '❔ Wer macht was?', '<p class="small" style="margin:0">Techniker für Hardware und Vor-Ort-Einsätze, Systemadmins für Server, Backup und Netzwerk, Security für Firewall und Schutz, Berater für Microsoft 365, DATEV und Digitalisierung. Der Servicedesk hält deine Wartungskunden zufrieden.</p>');
    return h;
  }

  /* ---------- Kunden ---------- */
  // Servicedesk: offene Tickets, ganz knapp. Farbe/Emoji statt Stoppuhr.
  const TK_MOOD = { calm: ['🙂', 'wartet geduldig'], soon: ['😐', 'wird bald ungeduldig'], late: ['😤', 'ist ungeduldig'], angry: ['😠', 'beschwert sich'] };
  function ticketBox(m) {
    if (!m.contracts) return '';
    const list = m.tickets || [];
    const help = `<label class="sw"><input type="checkbox" data-pol="ticketHelp" ${m.ticketHelp ? 'checked' : ''}> Freie Leute ohne Projekt nehmen Tickets an</label><div class="mute small">Der Servicedesk arbeitet Tickets immer ab.</div>`;
    const rows = list.map((t) => { const [ic, tx] = TK_MOOD[t.mood]; return `<div class="tk${t.mood === 'late' || t.mood === 'angry' ? ' bad' : ''}"><span aria-hidden="true">${ic}</span>
      <span><button class="linkbtn tkname" data-act="showmap" data-c="${t.c}" title="Auf der Karte zeigen">📍 ${esc(t.name)}</button>${t.sla ? ' <span class="tag">🚑 SLA</span>' : ''}${t.flat ? ' <span class="tag" title="Hat die Helpdesk-Flatrate, das Ticket ist inklusive">🎧 Flatrate</span>' : t.bill ? ` <span class="tag" title="Ohne Flatrate zahlt der Kunde nach Aufwand${t.mood === 'late' ? ', wegen der Wartezeit nur die Hälfte' : ''}">${eur(t.bill)}</span>` : ' <span class="tag" title="Hat zu lange gedauert, das Ticket geht aufs Haus">Kulanz</span>'}<span class="sub">„${esc(t.txt)}“ · ${t.who ? `🛠️ ${esc(t.who)}` : esc(tx)}</span>${t.who && t.prog != null ? `<span class="bar tkbar" title="${t.prog < 0.3 ? 'gerade angefangen' : t.prog < 0.7 ? 'gut dabei' : 'fast fertig'}"><i style="width:${Math.round(4 + t.prog * 96)}%"></i></span>` : ''}</span>
      ${t.who ? '' : `<button class="btn sec small" data-act="ticket" data-id="${t.id}">Jemanden schicken</button>`}</div>`; }).join('');
    // Kurzer Hinweis, warum Tickets liegen bleiben (keine Zahlen, nur der Grund)
    const waiting = list.filter((t) => !t.who).length, desk = m.staff.filter((e) => e.role === 'desk').length;
    const why = !waiting ? '' : !desk ? 'Du hast noch niemanden am Servicedesk' : 'Am Servicedesk sind alle beschäftigt';
    const rest = !m.ticketHelp ? 'und andere helfen gerade nicht aus.' : 'und alle anderen stecken in Projekten.';
    const hint = why && !m.staff.some((e) => e.role !== 'desk' && !staffBusy(e) && m.ticketHelp) ? `<div class="small mute" style="margin-top:8px">⏳ ${why}, ${rest} <button class="linkbtn small" data-act="tab" data-k="team" data-open="apps">Bewerber ansehen</button></div>` : '';
    // Vor-Ort-Einsätze bei Konzernen: Wer ist schon da, wie dringend ist es?
    const os = m.onsite || [];
    const osRows = os.map((J) => { const bad = J.late || (J.have < J.need && J.left < 8); return `<div class="tk${bad ? ' bad' : ''}"><span aria-hidden="true">${J.late ? '😠' : J.have >= J.need ? '🔧' : '🏢'}</span>
      <span><button class="linkbtn tkname" data-act="showmap" data-c="${J.c}" title="Auf der Karte zeigen">📍 ${esc(J.name)}</button> <span class="tag">Vor Ort</span><span class="sub">„${esc(J.txt)}“ · ${J.have ? `${J.have} von ${J.need} Technikern vor Ort` : `braucht ${J.need} Techniker, noch niemand da`}${J.late ? ', der Konzern ist verärgert' : J.have < J.need && J.left < 8 ? ', die Zeit wird knapp' : ''}</span>${J.have ? `<span class="bar tkbar"><i style="width:${Math.round(4 + J.prog * 96)}%"></i></span>` : ''}</span></div>`; }).join('');
    const osHint = os.some((J) => J.have < J.need) ? '<div class="small mute" style="margin-top:8px">🔧 Konzerne wollen Techniker vor Ort. Die Automatik schickt freie Techniker hin und holt bei knapper Zeit auch welche von Projekten.</div>' : '';
    return sec('tickets', `🎫 Tickets`, `${osRows}${rows || (os.length ? '' : '<div class="mute small">Keine offenen Tickets. Verdächtig ruhig.</div>')}${osHint}${hint}<div style="margin-top:10px">${help}</div>`, list.some((t) => !t.who || t.mood !== 'calm') || os.some((J) => J.late || J.have < J.need), list.length + os.length ? `${list.length + os.length}` : '');
  }
  // Empfehlung, wenn Tickets auf jemanden warten: Wie viele Leute am Servicedesk jetzt helfen würden
  function deskLine(m) {
    const D = m.desk;
    if (!m.contracts || !D || D.have >= D.need) return '';
    return `<div class="card small">🎧 Damit keine Tickets liegen bleiben, ${D.need === 1 ? 'würde eine Person' : `würden etwa ${D.need} Leute`} am Servicedesk helfen. Du hast ${D.have === 0 ? 'dort noch niemanden' : D.have === 1 ? 'eine Person' : D.have}. <button class="linkbtn small" data-act="tab" data-k="team" data-open="apps">Bewerber ansehen</button></div>`;
  }
  function pCustomers() {
    const m = me();
    // Wer am meisten pro Tag bringt (Wartung plus eigene Managed Services), steht oben
    const daily = (c) => c.fee + c.ms.filter((x) => x.mine).reduce((a, x) => a + x.fee, 0);
    const mine = S.customers.filter((c) => c.holder === m.id).sort((a, b) => daily(b) - daily(a) || a.name.localeCompare(b.name));
    let h = `<p class="intro">${TAB.customers[3]} ${esc(m.support)}</p>${deskLine(m)}${ticketBox(m)}`;
    h += mine.length ? mine.map((c) => {
      const pct = ui.feeDraft?.[c.id] ?? c.pricePct, o = ui.open[`c${c.id}`];
      return `<div class="card tender"><button class="thead" data-act="expand" data-x="c${c.id}" aria-expanded="${!!o}">
        <span class="sicon" aria-hidden="true">${c.mood.icon}</span>
        <span><b>${esc(c.name)}${c.full?.badge ? ' <span title="Komplettkunde">👑</span>' : ''}</b><span class="sub">${esc(c.mood.text)}${c.shop && c.mood.icon !== '😟' && c.mood.icon !== '😠' ? ', aber' : ','} ${esc(c.priceFeel)}${c.shop ? ` <span class="${c.shop === 'soon' ? 'ko' : 'warn'}" title="${c.shop === 'soon' ? 'Holt wohl bald Vergleichsangebote ein' : 'Könnte sich nach günstigeren Angeboten umschauen'}">⚠️</span>` : ''}${c.care?.text && !c.care.text.startsWith('Ihr') ? ' · 💤' : ''}</span></span>
        <span class="price">+${eur(daily(c))}<small>pro Tag${c.ms.some((x) => x.mine) ? ` · ${c.ms.filter((x) => x.mine).map((x) => K.MANAGED[x.s]?.icon).join('')}` : ''}</small></span></button>
        ${o ? `<div class="tbody">${shopNote(c)}${personaLine(c)}${c.quote ? `<div class="small quote">${esc(c.quote)}</div>` : ''}
        <div class="bidrow"><input type="range" min="70" max="150" step="5" value="${pct}" data-fee-c="${c.id}" data-fee="${c.market}" aria-label="Wartungspreis pro Tag">
          <output>${eur((c.market * pct) / 100)} pro Tag</output></div>
        <button class="btn sec small" data-act="setfee" data-c="${c.id}">Preis ändern</button>
        <div class="note" style="margin-top:6px">Zu teuer oder schlecht betreut? Dann holt der Kunde irgendwann Vergleichsangebote ein.</div>${careBox(c)}${msBox(c)}</div>` : ''}</div>`;
    }).join('')
      : empty('🤝', 'Noch keine Wartungskunden. Ein fertiger Auftrag bringt meist einen Wartungsvertrag.');
    const prey = S.customers.filter((c) => c.poachable);
    if (prey.length) h += sec('prey', '😟 Unzufrieden bei der Konkurrenz', prey.map((c) => { const f = firm(c.holder); return `<div class="card"><div class="row"><b>${esc(c.name)}</b><span class="tag">${dname(c.d)}</span></div>
      <div class="mute small">Bei <b style="color:${f.color}">${esc(f.name)}</b>, wirkt dort nicht glücklich.</div>${poachButton(c)}${msBox(c)}</div>`; }).join(''), false, `${prey.length}`);
    return h;
  }

  /* ---------- Firma ---------- */
  function levelProgress(m) {
    const n = K.LEVELS[m.lvl + 1];
    if (!n) return 'Höchste Stufe erreicht.';
    const num = (v) => Math.floor(v).toLocaleString('de-DE');
    const x = [`Ruf ${num(m.rep)} / ${num(n.rep)}`];
    if (n.done) x.push(`${m.done} / ${n.done} ${n.done === 1 ? 'fertiges Projekt' : 'fertige Projekte'}`);
    if (n.earned) x.push(`${eur(m.earned)} / ${eur(n.earned)} Umsatz`);
    if (n.contracts) x.push(`${m.contracts} / ${n.contracts} ${n.contracts === 1 ? 'Wartungsvertrag' : 'Wartungsverträge'}`);
    if (n.value) x.push(`Firmenwert ${eur(firm(m.id)?.value ?? m.value)} / ${eur(n.value)}`);
    if (n.iso) x.push(`ISO 27001 ${m.need?.iso ? '✓' : 'fehlt'}`);
    if (n.corp) x.push(`Konzern als Wartungskunde ${m.need?.corp ? '✓' : 'fehlt'}`);
    return x.join(', ');
  }
  // Vorwarnung: Beim Aufstieg auf Stufe 30 und 50 fallen kleine Aufträge weg
  function levelNote(m) {
    const where = m.lvl === 29 ? 'im Dorf und im Weiler' : m.lvl === 49 ? 'in Kleinstadt, Vorstadt und Altstadt' : '';
    return where ? `<div class="mute small">Mit dem Aufstieg gehen kleine Aufträge ${where} an kleinere Firmen. Deine Wartungskunden dort behältst du.</div>` : '';
  }
  // Der Weg bis Stufe 100: je zehn Stufen ein Abschnitt, offen ist der, in dem die Firma gerade steht
  function levelPath(m) {
    const soft = !!m.soft?.lvl, blocks = [];
    for (const p of K.PATH) {
      if (p.name) blocks.push({ name: p.name, list: [] });
      blocks.at(-1).list.push(p);
    }
    const row = (p) => {
      const jobs = p.jobs.filter((x) => !x.soft || soft).map((x) => x.name), more = p.jobs.length - jobs.length;
      const got = [
        ...p.items.map((x) => `<span class="lp-it${x.big ? ' big' : ''}">${x.icon} ${esc(x.name)}</span>`),
        jobs.length ? `<span class="small">📋 Aufträge: ${esc(jobs.join(', '))}</span>` : '',
        more ? `<span class="small mute">${more === 1 ? 'Ein weiterer Auftrag' : `${more} weitere Aufträge`} mit Softwarebude</span>` : '',
      ].filter(Boolean);
      return `<li class="${p.lvl < m.lvl ? 'done' : p.lvl === m.lvl ? 'here' : ''}"><b class="lp-n">${p.lvl}</b><div>${p.lvl === m.lvl ? '<span class="tag ok">Hier stehst du</span>' : ''}${got.join('') || '<span class="small mute">Etwas mehr Kredit von der Hausbank</span>'}${p.lvl > m.lvl ? `<span class="small mute">🎯 ${esc(p.need)}</span>` : ''}</div></li>`;
    };
    return `<div class="lp"><p class="mute small">Dein Weg bis Stufe ${K.LEVELS.length - 1}: was auf jeder Stufe dazukommt und was du dafür brauchst.</p>${blocks.map((b, i) => {
      const a = b.list[0].lvl, z = b.list.at(-1).lvl;
      return sec(`lp${i}`, esc(b.name), `<ol>${b.list.map(row).join('')}</ol>`, m.lvl >= a && m.lvl <= z, m.lvl > z ? '✓ geschafft' : a === z ? `Stufe ${a}` : `Stufe ${a} bis ${z}`);
    }).join('')}</div>`;
  }
  const chipsFor = (key, all, names, selected) => `<div class="chips">${all.map((k) => `<button class="chip" data-act="polchip" data-key="${key}" data-v="${k}" aria-pressed="${selected.includes(k)}">${esc(names(k))}</button>`).join('')}</div>`;
  // Firmenzertifikate (ISO 9001, ISO 27001): über ein Audit, ISO 27001 ist Voraussetzung für KRITIS-Kunden
  // Verweis auf die Zertifikate-Übersicht im Handbuch
  function hbLink(text) { return `<button class="linkbtn small hblink" data-act="hb" data-k="certs" title="Im Handbuch nachlesen, wer welches Zertifikat machen kann">🎓 ${esc(text)}</button>`; }
  function fcertSection(m) {
    const own = m.staff.filter((e) => !e.temp).length; // eigene Leute, für den Mittelstandspartner
    return Object.entries(K.FIRM_CERTS).map(([k, A]) => {
      const i = m.fcerts?.[k] || {}, sl = [].concat(A.staff || []), staffCert = sl.map((x) => K.CERTS[x]?.name || x).join(' oder '), staffOk = !sl.length || sl.some((x) => m.certs.includes(x));
      const sectors = k === K.KRITIS.cert ? `<div class="small" style="margin-top:4px">${Object.values(K.KRITIS.sectors).map((x) => `${x.icon} ${esc(x.name)}`).join(' · ')}</div>` : '';
      let h = `<div class="card"><div class="row"><b>${A.icon} ${esc(A.name)}</b>${i.audit ? '<span class="tag">Audit läuft</span>' : i.active ? '<span class="tag ok">✓ zertifiziert</span>' : i.has ? '<span class="tag ko">ruht</span>' : i.audit ? '<span class="tag">Audit läuft</span>' : `<span>${eur(A.price)}</span>`}</div>
        <div class="mute small">${esc(A.text)}</div>${sectors}`;
      if (i.audit) h += `<div class="small" style="margin-top:6px">⏳ ${i.audit.surv ? 'Überwachungsaudit läuft' : i.audit.redo || i.audit.re ? 'Nachprüfung läuft' : 'Die Auditoren sind im Haus'}, noch ${dur(Math.max(0, i.audit.end - now()))}.</div>`;
      else if (i.hold) {
        const p = Math.round(A.price * (K.SURVEIL?.redo ?? 0.5)), why = !staffOk ? `Für die Nachprüfung braucht jemand im Team das Zertifikat ${hbLink(staffCert)}.` : '';
        h += `<div class="small ko" style="margin-top:6px">Ruht: Beim Überwachungsaudit gab es zu viele Mängel. Mit einer bestandenen Nachprüfung gilt es wieder.</div>${why ? `<div class="small mute">${why}</div>` : ''}<button class="btn sec small" style="margin-top:6px" data-act="audit" data-k="${k}" ${why || m.cash < p ? 'disabled' : ''}>Nachprüfung beauftragen (${eur(p)})</button>`;
      } else if (i.has && !i.active) h += `<div class="small ko" style="margin-top:6px">${esc(i.why || `Ruht, bis wieder jemand im Team das Zertifikat ${staffCert} hat.`)}</div>`;
      else if (i.has && i.due) h += `<div class="small mute" style="margin-top:6px">Bis zum nächsten Überwachungsaudit: ${dur(Math.max(0, i.due - now()))}. Die Auditoren schauen vor allem auf pünktliche Tickets und Ärger bei Kunden.</div>`;
      else if (!i.has) {
        const why = m.lvl < A.lvl ? `Ab Stufe ${A.lvl}.` : !staffOk ? `Dafür braucht jemand im Team das Zertifikat ${hbLink(staffCert)}. Wer das machen kann, steht im Handbuch.` : A.needFc && !m.fcerts?.[A.needFc]?.active ? `Dafür muss deine Firma erst ${esc(K.FIRM_CERTS[A.needFc]?.name || A.needFc)} zertifiziert sein.` : A.small && own > (K.MSP?.staff ?? 8) ? `Nur für kleine Firmen mit höchstens ${K.MSP?.staff ?? 8} eigenen Leuten.` : '';
        h += `${why ? `<div class="small mute" style="margin-top:6px">${why}</div>` : ''}<button class="btn sec small" style="margin-top:6px" data-act="audit" data-k="${k}" ${why || m.cash < A.price ? 'disabled' : ''}>Audit beauftragen</button>`;
      }
      if (A.small && i.has && i.active) h += `<div class="small mute" style="margin-top:6px">Gilt, solange deine Firma höchstens ${K.MSP?.staff ?? 8} eigene Leute hat (jetzt ${own}).</div>`;
      return `${h}</div>`;
    }).join('');
  }
  function hqSection(m) {
    const B = K.BUILDINGS, cur = B[m.stage], next = B[m.stage + 1], t = now();
    let h = `<div class="card"><div class="row"><b>${esc(cur.name)}</b><span class="tag">Gebäude ${m.stage} von 5</span></div>
      <div class="mute small">${esc(cur.text)} Platz für ${cur.max} Mitarbeiter, Kosten ${eur(m.hqRent ?? cur.rent)} pro Tag${m.hqRent != null && m.hqRent < cur.rent ? ' (dank Solardach)' : ''}${cur.bonus ? `, +${Math.round(cur.bonus * 100)} Punkte bei Anfragen` : ''}.</div>`;
    if (m.build) {
      const p = Math.min(1, (t - m.build.start) / (m.build.end - m.build.start));
      h += `<div class="small" style="margin-top:8px"><b>Im Bau: ${esc(B[m.build.stage].name)}</b> · fertig in ${dur(m.build.end - t)}</div><div class="bar"><i style="width:${p * 100}%"></i></div>`;
    } else if (next) {
      const ok = next.lvl <= m.lvl, money = m.cash >= next.price;
      h += `<div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--line)"><div class="row"><b>Nächster Ausbau: ${esc(next.name)}</b><span>${eur(next.price)}</span></div>
        <div class="mute small">${esc(next.text)} Platz für ${next.max} Mitarbeiter, Kosten ${eur(next.rent)} pro Tag, +${Math.round(next.bonus * 100)} Punkte bei Anfragen, Bauzeit ${next.hours} Spielstunden.</div>
        ${ok ? '' : `<div class="small ko">Ab Firmenstufe ${next.lvl} (${esc(K.LEVELS[next.lvl].name)}).</div>`}
        <button class="btn" style="margin-top:8px" data-act="upgrade" ${ok && money ? '' : 'disabled'}>${ok && !money ? `Noch ${eur(next.price - m.cash)} sparen` : 'Ausbauen'}</button></div>`;
    } else h += '<div class="ok small" style="margin-top:6px">Ganz ausgebaut. Mehr geht nicht.</div>';
    h += '</div>';
    h += softCard(m);
    h += rzCard(m) + extrasCard(m);
    const cost = (n, rent) => (rent ? K.BRANCH.office.price : K.BRANCH.price) * Math.max(1, n - K.BRANCH.dear + 2), houses = m.branches.filter((b) => !b.rent).length, nextLvl = K.BRANCH.at.find((l) => l > m.lvl); // wie branchPrice im Server
    const br = K.BRANCH, maxBr = br.at.filter((l) => l <= m.lvl).length;
    h += `<div class="card"><b>Niederlassungen</b><div class="mute small">Ein Büro in einem anderen Stadtteil bringt dort den Nähe-Bonus bei Anfragen und ${br.max} weitere Arbeitsplätze. ${m.lvl < br.lvl ? `Ab Firmenstufe ${br.lvl}.` : `Mit deiner Stufe bis zu ${maxBr}${nextLvl ? `, die nächste ab Stufe ${nextLvl}` : ''}.`}</div>`;
    h += m.branches.map((b) => {
      const ask = ui.branchEnd === b.d, back = Math.round((b.paid || br.price) * br.back);
      return `<div class="row" style="margin-top:8px"><span class="small"><b>${esc(dname(b.d))}</b> · ${b.rent ? 'gemietetes Büro' : 'eigenes Haus'}${b.until ? `, fertig in ${dur(b.until - t)}` : ''}<br><span class="mute">${eur(b.rent ? br.office.rent : br.rent)} pro Tag</span></span>${ask ? '' : `<button class="btn sec small" data-act="branchask" data-d="${b.d}">Schließen …</button>`}</div>
        ${b.rent && !b.until && !ask ? `<button class="btn sec small" style="margin-top:4px" data-act="branch" data-d="${b.d}" ${m.cash < cost(houses) ? 'disabled' : ''}>Eigenes Haus bauen (${eur(cost(houses))})</button>` : ''}
        ${ask ? `<div class="small" style="margin-top:4px">${b.until ? 'Der Bau wird abgebrochen.' : `Nähe-Bonus und ${br.max} Arbeitsplätze fallen dort weg.`} ${b.rent ? 'Den Einstiegspreis bekommst du nicht zurück.' : `Du bekommst ${eur(back)} zurück.`}</div>
        <div style="display:flex;gap:6px;margin-top:5px"><button class="btn small" data-act="branchclose" data-d="${b.d}">Wirklich schließen</button><button class="btn sec small" data-act="branchask" data-d="">Behalten</button></div>` : ''}`;
    }).join('');
    if (m.lvl >= br.lvl && m.branches.length < maxBr) {
      const options = Object.entries(K.DISTRICTS).filter(([id, d]) => d.lvl <= m.lvl && id !== 'doerfer' && id !== m.d && !m.branches.some((b) => b.d === id));
      const rent = !!ui.branchRent, kind = rent ? br.office : br, price = cost(rent ? m.branches.length : houses, rent);
      h += `<div class="chips" style="margin-top:10px"><button class="chip" data-act="branchkind" data-k="" aria-pressed="${!rent}">🏠 Eigenes Haus</button><button class="chip" data-act="branchkind" data-k="1" aria-pressed="${rent}">🔑 Büro mieten</button></div>
        <div class="mute small" style="margin-top:4px">${eur(price)}, danach ${eur(kind.rent)} pro Tag, fertig in ${kind.hours} Spielstunden. ${rent ? 'Billiger Einstieg, auf Dauer aber teurer. Kein eigenes Gebäude auf der Karte.' : 'Lohnt sich, wenn du länger bleiben willst.'}${price > kind.price ? ' Ab dem sechsten Standort wird jeder weitere teurer.' : ''}</div>`;
      h += `<div class="chips">${options.map(([id, d]) => `<button class="chip" data-act="branch" data-d="${id}" data-office="${rent ? 1 : ''}" ${m.cash < price ? 'disabled' : ''}>+ ${esc(d.name)}</button>`).join('') || '<span class="mute small">Kein weiterer Stadtteil frei.</span>'}</div>`;
    }
    return `${h}</div>${postCard(m)}`;
  }

  /* ---------- Stützpunkte auf dem Land ---------- */
  // Dörfer, die ein Stützpunkt in v mitversorgt, das eigene zählt mit
  const postArea = (v) => S.villages.filter((q) => q.id === v.id || Math.hypot(q.x - v.x, q.y - v.y) <= K.POST.reach);
  const postMax = (m) => K.POST.at.filter((l) => l <= m.lvl).length;
  const names = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} und ${a[a.length - 1]}` : a[0] || '');
  function postCard(m) {
    const P = K.POST, t = now(), max = postMax(m), next = P.at.find((l) => l > m.lvl), done = new Set(m.posts.flatMap((p) => postArea(S.villages.find((v) => v.id === p.v)).map((v) => v.id)));
    let h = `<div class="card"><b>🚐 Stützpunkte auf dem Land</b><div class="mute small">Ein kleines Haus mit Garage in einem Dorf. Dort und in den Nachbardörfern ist dein Team doppelt so schnell beim Kunden, und bei Anfragen gibt es den Nähe-Bonus. Weitere Arbeitsplätze bringt er nicht. ${m.lvl < P.lvl ? `Ab Firmenstufe ${P.lvl}.` : `Mit deiner Stufe bis zu ${max}${next ? `, der nächste ab Stufe ${next}` : ''}.`}</div>`;
    h += m.posts.map((p) => {
      const v = S.villages.find((q) => q.id === p.v), more = postArea(v).filter((q) => q !== v), ask = ui.postEnd === p.v;
      return `<div class="row" style="margin-top:8px;flex-wrap:nowrap"><span class="small"><b>${esc(v.name)}</b>${p.until ? ` · fertig in ${dur(Math.max(0, p.until - t))}` : ''}<br><span class="mute">${more.length ? `versorgt auch ${esc(names(more.map((q) => q.name)))} · ` : ''}${eur(P.rent)} pro Tag</span></span>${ask ? '' : `<button class="btn sec small" style="flex:none" data-act="postask" data-v="${p.v}">Schließen …</button>`}</div>
        ${ask ? `<div class="small" style="margin-top:4px">${p.until ? 'Der Bau wird abgebrochen.' : 'Die Anfahrt dauert dann wieder so lange wie vorher.'} Du bekommst ${eur(P.price * P.back)} zurück.</div>
        <div style="display:flex;gap:6px;margin-top:5px"><button class="btn small" data-act="postclose" data-v="${p.v}">Wirklich schließen</button><button class="btn sec small" data-act="postask" data-v="">Behalten</button></div>` : ''}`;
    }).join('');
    if (m.lvl >= P.lvl && m.posts.length < max) {
      // Oben steht, was am meisten bringt: viele Dörfer, die noch kein Stützpunkt versorgt, und dort möglichst schon Glasfaser
      const gain = (v) => postArea(v).filter((q) => !done.has(q.id)).reduce((a, q) => a + (q.state === 'done' ? 3 : 1), 0);
      const all = S.villages.filter((v) => !m.posts.some((p) => p.v === v.id)).map((v) => [v, gain(v)]).sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name)), shown = ui.postAll ? all : all.slice(0, 4);
      h += `<div class="mute small" style="margin-top:10px">${eur(P.price)}, danach ${eur(P.rent)} pro Tag, fertig in ${P.hours} Spielstunden. Such dir ein Dorf aus:</div>`;
      h += shown.map(([v]) => { const more = postArea(v).filter((q) => q !== v); return `<div class="row" style="margin-top:8px;flex-wrap:nowrap"><span class="small"><b>${esc(v.name)}</b>${v.state === 'done' ? ' · am Netz' : ''}<br><span class="mute">${more.length ? `versorgt auch ${esc(names(more.map((q) => q.name)))}` : 'liegt für sich allein'}</span></span><button class="btn sec small" style="flex:none" data-act="post" data-v="${v.id}" ${m.cash < P.price ? 'disabled' : ''}>Bauen</button></div>`; }).join('');
      if (!ui.postAll) h += `<button class="btn sec small wide" style="margin-top:8px" data-act="postall">Alle ${all.length} Dörfer zeigen</button>`;
    }
    return `${h}</div>`;
  }

  /* ---------- Rechenzentrum und Campus-Extras ---------- */
  // Das Labor zeigt Versuchsergebnisse und Eindrücke. Die eigentliche Bewertung bleibt auf dem Server.
  function labPanel(m) {
    const { lab: l, ai } = m.rz, p = l.project, D = K.LAB, t = now();
    const u = ui.lab ||= { page: 'research', field: 'desk', size: 'mid', name: '', share: 25, parent: 0 };
    const active = l.models.find(v => v.id === l.active);
    const number = n => nf.format(n);
    const chips = (key, options, selected) => (key === 'page' ? '<div class="lab-pages">' : '<div class="chips">') + Object.entries(options).map(([v, item]) =>
      `<button class="chip" data-act="labopt" data-key="${key}" data-v="${v}" aria-pressed="${String(selected) === v}">${esc(item[0])}</button>`).join('') + '</div>';
    const button = (op, label, v = 0, disabled = false, secondary = false) =>
      `<button class="btn small${secondary ? ' sec' : ''}" style="margin:5px 3px 0 0;white-space:normal;max-width:100%" data-act="labdo" data-op="${op}" data-v="${v}" ${disabled ? 'disabled' : ''}>${esc(label)}</button>`;
    const confirm = (op, v, label, yes, disabled = false) => ui.confirm === 'lab:' + op + ':' + v
      ? button(op, yes, v, disabled) + '<button class="btn sec small" data-act="sellcancel">Abbrechen</button>'
      : button(op, label, v, disabled, op === 'cancel');
    const card = body => '<div class="card" style="overflow-wrap:anywhere">' + body + '</div>';
    const sub = text => '<div class="small mute" style="margin:5px 0">' + esc(text) + '</div>';
    const power = share => ai.dedicated + ai.power * share / 100 * ai.researchFactor;
    const shares = (share, live) => {
      if (m.rz.site?.outage) return sub('Die GPUs stehen nach der Störung wieder bereit.');
      const rate = power(share);
      let h = '<b>GPU-Anteil fürs Training</b><div class="chips">';
      for (const n of D.shares) h += `<button class="chip" data-act="${live ? 'labdo' : 'labopt'}" data-op="share" data-key="share" data-v="${n}" aria-pressed="${n === share}">${n} %</button>`;
      const split = '<div class="lab-split" aria-hidden="true">' + Array.from({ length: 20 }, (_, i) => i < share / 5 ? '<i class="train"></i>' : '<i></i>').join('') + '</div>';
      return h + '</div>' + split + sub('Training ' + share + ' % · Kunden ' + (100 - share) + ' %') + sub(rate ? number(rate) + ' Recheneinheiten pro Stunde · ' + eur(ai.full * share / 100) + ' weniger Umsatz pro Trainingstag.' : 'Pausiert. Du kannst jederzeit wieder Leistung zuteilen.');
    };
    const model = v => `<div class="row"><b>${esc(v.name)}</b><span class="tag">Gen. ${v.generation}</span></div>`
      + sub(D.fields[v.field][0] + ' · ' + D.sizes[v.size][0] + (v.parent ? ' · Basis: ' + v.parent : '') + ' · ' + eur(v.spent))
      + sub('Einschätzung im Hauptfach') + v.hints.map(s => '<div class="small">• ' + esc(s) + '</div>').join('')
      + '<div class="lab-quote small">' + esc(v.note) + '</div>' + sub(v.praise + ' gelöst · ' + v.complaints + ' Rückfragen');
    const icons = {
      vision: 'M2 12Q12 -3 22 12Q12 27 2 12ZM9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
      forecast: 'M3 3V21H21M6 16L11 10L14 13L21 5M16 5H21V10',
      logistics: 'M3 7L12 2L21 7V17L12 22L3 17ZM3 7L12 12L21 7M12 12V22M8 5L17 9',
      research: 'M9 3H15M10 3V9L4 19Q3 21 6 21H18Q21 21 20 19L14 9V3M8 14H16',
      tutor: 'M2 8L12 3L22 8L12 13ZM5 10V16Q12 21 19 16V10M22 8V16',
      translate: 'M2 5H14M8 2V5M12 5Q10 14 3 16M5 8L11 15M12 21L17 9L22 21M14 17H20',
      desk: 'M3 14V11A9 9 0 0 1 21 11V17H17V11H21M3 11H7V17H3ZM20 17Q20 21 13 21',
      code: 'M7 6L2 12L7 18M17 6L22 12L17 18M14 3L10 21',
      shield: 'M12 2L21 6V12Q21 17 12 22Q3 17 3 12V6ZM8 12L11 15L16 9',
      plan: 'M3 5H21V21H3ZM7 2V7M17 2V7M3 10H21M7 14H13M12 17H17',
      edge: 'M14 2L4 14H11L10 22L20 10H13Z',
      voice: 'M3 10V14M7 6V18M12 2V22M17 7V17M21 10V14',
    };
    const known = v => Object.entries(v.courses).filter(([, course]) => course.rank)
      .sort((a, b) => b[1].rank - a[1].rank);
    const profile = v => '<div class="lab-profile">' + known(v).map(([field, course]) =>
      `<span>${esc(D.fields[field][0])} <b>${course.rank}</b></span>`).join('') + '</div>';
    const fieldTiles = courses => '<div class="lab-fields">' + Object.entries(D.fields).map(([v, item]) =>
      `<button class="chip" data-act="labopt" data-key="field" data-v="${v}" aria-pressed="${u.field === v}"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[v]}"/></svg><span>${esc(item[0])}${courses ? '<small>' + (courses[v].rank ? 'Stufe ' + courses[v].rank : 'Neu lernen') + '</small>' : ''}</span></button>`).join('') + '</div>';
    const customers = l.customers, incident = customers.incident;
    let h = `<div class="lab-head"><div class="lab-top">
      <div class="lab-gpu" style="--train:${ai.share}%"><b>${ai.current.level}<small>GPU</small></b></div>
      <div><small class="lab-caption">${m.rz.site?.outage ? 'OFFLINE' : 'IM BETRIEB'}</small><strong>${esc(active?.name || 'Basismodell')}</strong><small>${esc(D.channels[l.channel][0])} · ${ai.share} % fürs Training</small></div></div>
      <div class="lab-stats"><div><small>Anfragen / Tag</small><b>${number(ai.current.requests)}</b></div><div><small>Vor Steuern / Tag</small><b>${sgn(ai.current.revenue - ai.current.cost)}</b></div></div>
      ${customers.boost && active ? '<small>Zusätzliche Nachfrage für ' + dur(Math.max(0, customers.boost - t)) + '</small>' : ''}
      ${customers.perk ? '<small>' + esc(customers.perk.text) + ' · ' + dur(Math.max(0, customers.perk.until - t)) + '</small>' : ''}</div>`;
    h += chips('page', { research: [p?.event ? 'Entscheidung!' : p?.ready ? 'Ergebnis!' : 'Forschung'], hardware: ['GPUs'], models: ['Modelle · ' + l.models.length], customers: [incident ? 'Kunden!' : 'Kunden'], pilot: [l.contract.model ? 'Einsatz läuft' : 'Aufträge'], journal: ['Laborbuch'] }, u.page);
    if (m.rz.site?.outage) h += card('<b class="ko">Rechenzentrum offline</b>' + sub('Training und KI-Umsatz pausieren. Die Modellbibliothek bleibt verfügbar.') + '<button class="btn small" data-act="siteopen">Störung ansehen</button>');
    if (u.page === 'customers') {
      if (incident && !m.rz.site?.outage) h += card('<span class="tag hot">Deine Entscheidung</span><h3>' + esc(incident.title) + '</h3>' + sub(incident.text)
        + confirm('incident', 0, incident.paid + ' …', eur(incident.price) + ' bezahlen', m.cash < incident.price)
        + sub(incident.effect + ' · 48 Spielstunden für ' + eur(incident.price))
        + button('incident', incident.free, 1, false, true) + sub('Kostenlos · +35 Ruf'));
      if (!customers.feed.length) return h + card('<b>Wer nutzt deine KI?</b>' + sub('Sobald ein eigenes Modell läuft, erhältst du alle acht Spielstunden einen Bericht aus dem Kundenalltag. Passende Lösungen bringen Ruf.'));
      return h + customers.feed.map(x => card(`<div class="row"><b>${esc(x.client)}</b><span class="tag ${x.ok ? 'ok' : 'hot'}">${x.ok ? 'Gelöst' : 'Rückfrage'}</span></div>`
        + sub([x.model, ...(x.fields || []).map(f => D.fields[f][0]), gt(x.t)].join(' · ')) + '<div class="small">' + esc(x.task) + '</div><div class="lab-quote small' + (x.ok ? '' : ' issue') + '">' + esc(x.text) + '</div>')).join('');
    }
    if (u.page === 'hardware') {
      const price = l.rackPrice, build = l.rackBuild;
      const rack = build ? '<b>Rack ' + (l.racks + 1) + ' im Aufbau · noch ' + dur(build.until - t) + '</b>' + progressBar(build, t)
        : !price ? '<b>Voll ausgebaut</b>' : m.rz.site?.build || m.rz.site?.outage ? sub('Nach der Einrichtung oder Störung wieder verfügbar.')
        : sub('Bauzeit ' + dur(D.rackHours[l.racks]) + ' · Betrieb im Preis enthalten.')
          + confirm('rack', price, 'Rack für ' + eur(price) + ' bauen …', 'Jetzt ' + eur(price) + ' zahlen', m.cash < price);
      return h + card(aiCard(m, ai, t) + sub('Der Cluster liefert ' + number(ai.power) + ' Recheneinheiten pro Stunde. Du teilst sie zwischen Kunden und Training auf.'))
        + card(`<div class="row"><b>Eigene Trainingsracks</b><span class="tag">${l.racks} / ${D.racks.length}</span></div>`
          + sub(number(ai.dedicated) + ' zusätzliche Einheiten pro Stunde. Jedes fertige Rack liefert 250 weitere, ohne den Kundenbetrieb zu bremsen.')
          + rack);
    }
    if (u.page === 'journal') return h + card('<b>Letzte Versuche und Entscheidungen</b>' + (l.journal.map(j => sub(gt(j.t)) + '<div class="small">' + esc(j.text) + '</div>').join('') || sub('Dein erster Eintrag entsteht beim Start der Forschung.')));
    if (u.page === 'pilot') {
      const x = l.pilot, c = l.contract;
      const list = fields => fields.map(f => D.fields[f][0]).join(' + ');
      if (c.model) {
        const stop = m.rz.site?.outage ? 'Störung' : l.active !== c.model ? 'Anderes Modell aktiv' : '';
        h += card('<b>' + esc(c.client + ' · ' + c.name) + '</b>' + sub(c.brief)
          + '<div class="bar"><i style="width:' + Math.min(100, 100 * c.done / c.target) + '%"></i></div>'
          + sub(number(Math.floor(c.done * 10) / 10) + ' von ' + c.target + ' Std. Kundenarbeit · noch ' + (c.until > t ? dur(c.until - t) : '0 Min.') + ' Zeit')
          + sub(stop ? 'Pausiert · ' + stop : Math.round(100 * c.rate) + ' % der GPU-Leistung für Kunden')
          + (c.atRisk ? '<b class="ko">Bei diesem Tempo verpasst du die Frist.</b>' : '')
          + sub('Bei Erfolg ' + eur(c.fee) + ' und ' + c.rep + ' Ruf.'));
      }
      if (x.result) return h + (c.slot === x.slot ? '' : card('<b>Diese Runde</b>' + sub(x.result)))
        + sub('Nächste Angebote in ' + dur(Math.max(0, x.until - t)) + ' · ' + l.wins + ' gewonnen');
      if (!c.model) {
        h += sub('Wähle einen Auftrag pro Runde. Die Angebote wechseln in ' + dur(Math.max(0, x.until - t)) + '.');
        h += card('<b>Praxiseinsatz · ' + esc(c.client) + '</b>' + sub(c.brief) + sub(list(c.fields))
          + sub(c.target + ' Stunden Kundenarbeit in ' + c.hours + ' Spielstunden ab Start. Training teilt die Leistung. Bei Störungen und Modellwechsel läuft die Frist weiter.')
          + sub('Bei Erfolg ' + eur(c.fee) + ' und ' + c.rep + ' Ruf. Bei Fristablauf entfällt das Honorar.')
          + (ai.share >= 50 ? sub('Dein Trainingsanteil ist aktuell zu hoch, um die Frist bei gleichbleibendem Betrieb zu schaffen.') : '')
          + (!active ? sub('Aktiviere ein eigenes Modell.') : c.missing.length ? sub('Dem aktiven Modell fehlt noch ' + list(c.missing) + '.')
            : m.rz.site?.outage ? sub('Nach der Reparatur verfügbar.') : confirm('contract', x.slot, 'Praxiseinsatz annehmen …', 'Mit ' + active.name + ' starten')));
      }
      return h + card(`<b>Soforttest</b><div class="row"><b>${esc(x.client)}</b><span class="tag">${l.wins} gewonnen</span></div>`
        + sub(x.brief) + sub((active?.courses[x.field].rank ? 'Passendes Fach · ' : 'Vorteil für ') + D.fields[x.field][0] + ' · Wechsel in ' + dur(Math.max(0, x.until - t)))
        + (m.rz.site?.outage ? sub('Soforttest nach der Störung verfügbar.') : active ? sub('Ein Versuch mit dem aktiven Modell. Bei Erfolg erhältst du ' + eur(x.fee) + ' und ' + x.rep + ' Ruf.')
          + confirm('pilot', x.slot, 'Am Soforttest teilnehmen …', 'Mit ' + active.name + ' antreten') : sub('Aktiviere zuerst ein eigenes Modell.')));
    }
    if (u.page === 'models') {
      const channel = u.channel || l.channel, blocked = l.switchAt > t;
      h += card('<b>Einsatz wählen</b>' + chips('channel', D.channels, channel) + sub(D.channels[channel][1])
        + sub(blocked ? 'Nächster Wechsel in ' + dur(l.switchAt - t) : 'Ein Wechsel bindet dich für 12 Spielstunden. Nur ein Modell ist gleichzeitig aktiv.'));
      if (!l.models.length) return h + card('Deine Bibliothek ist leer. Starte unter Forschung deinen ersten Versuch.');
      h += card('<b>Weitertrainieren oder neue Version?</b>' + sub('Weitertrainieren ergänzt oder vertieft Fächer im selben Modell. Eine neue Version übernimmt alle Lernstufen und bekommt einen eigenen Namen und Bibliotheksplatz.')
        + sub('Belegt sind ' + l.models.length + ' von ' + D.archive + ' Plätzen.')
        + (incident ? sub('Beim Modellwechsel verfällt die offene Kundenanfrage.') : '')
        + (l.contract.model ? sub('Nur ' + l.contract.name + ' kann den laufenden Praxiseinsatz abschließen. Die Frist läuft beim Wechsel weiter.') : ''));
      for (const v of l.models) {
        const same = l.active === v.id && l.channel === channel;
        h += card(model(v) + profile(v) + (known(v).length > 1 ? sub('Alle erlernten Fächer wirken gemeinsam.') : sub(D.fields[v.field][1])) + (same ? '<span class="tag ok">Aktiv</span>' : button('switch', 'Für ' + D.channels[channel][0] + ' einsetzen', v.id, blocked))
          + button('studyplan', 'Weitertrainieren', v.id, !!p)
          + button('follow', 'Neue Modellversion erstellen', v.id, !!p, true));
      }
      return h + (active ? button('switch', 'Zum Basismodell zurück', 0, blocked, true) : '');
    }
    if (!p) {
      const target = l.models.find(v => v.id === u.study);
      if (target) {
        const c = target.courses[u.field], rate = power(u.share), topic = D.fields[u.field];
        const from = c.rank ? 'Stufe ' + c.rank + ' → ' + (c.rank + 1) : 'Neu lernen · Stufe 1';
        h += card('<div class="row"><b>' + esc(target.name) + '</b><span class="tag">' + known(target).length + ' / ' + Object.keys(D.fields).length + ' Fächer</span></div>'
          + sub('Vertiefe ein Fach beliebig oft oder lerne ein neues. Alle bisherigen Fähigkeiten bleiben erhalten.')
          + button('studyplan', 'Zurück zu den Modellen', 0, false, true)
          + fieldTiles(target.courses));
        return h + card('<b>' + esc(topic[0]) + ' · ' + from + '</b>' + sub(topic[1])
          + '<div class="lab-quote small">' + esc(topic[2]) + '</div>' + shares(u.share, false)
          + '<div class="row"><b>' + eur(c.price) + '</b><span class="small">' + (rate ? 'ca. ' + dur(c.work / rate) : 'Keine GPUs') + '</span></div>'
          + sub('Zwei Entscheidungen können Zeit und Kosten verändern. Erst nach deiner Freigabe wird das Gelernte aktiv.')
          + (m.cash < c.price ? sub('Noch ' + eur(c.price - m.cash) + ' sparen.') : confirm('study', l.serial, 'Weiterbildung starten …', 'Für ' + eur(c.price) + ' starten', !rate)));
      }
      const latest = active || l.models[0];
      if (latest && !u.parent) h += card('<b>Bestehendes Modell erweitern</b>' + profile(latest)
        + button('studyplan', latest.name + ' weitertrainieren', latest.id)
        + (l.models.length > 1 ? button('studyplan', 'Anderes Modell wählen', 0, false, true) : ''));
      const [title, price, work] = D.sizes[u.size], rate = power(u.share), parent = l.models.find(v => v.id === u.parent);
      if (u.parent && !parent) return h + card('Die gewählte Basis ist nicht mehr verfügbar.' + button('studyplan', 'Zu den Modellen'));
      h += card((parent ? '<b>Neue Version von ' + esc(parent.name) + ' · Gen. ' + (parent.generation + 1) + '</b>'
        + profile(parent) + sub('Alle Lernstufen bleiben erhalten, auch bei einem neuen Hauptfach. Größe und Training beeinflussen die neuen Stärken. Die Basis bleibt in der Bibliothek.')
        + button('follow', 'Ohne Vorgänger starten', 0, false, true) : '<b>Neues Modell · Gen. 1</b>')
        + (l.models.length >= D.archive ? sub('Bibliothek voll. Beim Speichern musst du ein anderes inaktives Modell ersetzen. Weitertrainieren braucht keinen Platz.') : '')
        + `<label class="field">Modellname<input id="labname" type="text" maxlength="32" autocomplete="off" placeholder="z. B. Isar 1" value="${esc(u.name)}"></label>`
        + '<b>Hauptfach</b>' + fieldTiles(parent?.courses) + sub(D.fields[u.field][1])
        + '<div class="small">' + esc(D.fields[u.field][2]) + '</div>');
      h += card('<b>Modellgröße</b>' + chips('size', D.sizes, u.size) + sub(D.sizes[u.size][3]) + shares(u.share, false)
        + `<div class="row"><b>${esc(title)} · ${eur(price)}</b><span class="small">${rate ? 'ca. ' + dur(work / rate) : 'Keine GPUs'}</span></div>`
        + sub('Zwei Entscheidungen unterbrechen das Training. Bis du antwortest, stehen die GPUs wieder für Kunden bereit.')
        + (m.cash < price ? sub('Noch ' + eur(price - m.cash) + ' sparen.') : confirm('start', l.serial, 'Forschung starten …', 'Für ' + eur(price) + ' starten', !rate)));
      return h;
    }
    if (p.ready) {
      h += card('<b>Praxistest abgeschlossen</b>' + (p.target
        ? sub(p.name + ' · ' + D.fields[p.field][0] + ' · ' + eur(p.spent)) + p.ready.hints.map(s => '<div class="small">• ' + esc(s) + '</div>').join('')
        : model(p.ready)) + sub('Die Einschätzungen beruhen auf Stichproben. Wie gut das Modell wirklich ist, zeigt sich im Einsatz.'));
      if (p.target) h += card('<b>' + esc(D.fields[p.field][0]) + ' · Stufe ' + p.rank + '</b>'
        + sub('Du übernimmst das Ergebnis direkt in ' + p.name + '. Alle anderen Fächer bleiben erhalten.')
        + button('save', 'Weiterbildung übernehmen'));
      else if (l.models.length < D.archive) h += button('save', 'In die Bibliothek übernehmen');
      else h += card('<b>Bibliothek voll</b>' + sub('Basis und Modelle im Einsatz bleiben geschützt. Welches andere Modell möchtest du dauerhaft ersetzen?') + l.models.filter(v => v.id !== l.active && v.id !== p.parentId && v.id !== l.contract.model).map(v => confirm('save', v.id, v.name + ' ersetzen …', v.name + ' endgültig ersetzen')).join(''));
    } else {
      h += card(`<div class="row"><b>${esc(p.name)}</b><span class="tag">${Math.floor(p.progress * 100)} %</span></div>
        <div class="lab-step">${['Training', 'Feinschliff', 'Praxistest'].map((name, i) => '<span class="' + (i === p.phase ? 'on' : '') + '">' + name + '</span>').join('')}</div>
        <div class="bar"><i style="width:${p.progress * 100}%"></i></div>` + sub(D.fields[p.field][0] + (p.target ? ' · Zielstufe ' + p.rank : '') + ' · ' + [p.target ? 'Weiterbildung' : 'Grundtraining', 'Feinabstimmung', 'Praxistest'][p.phase] + ' · ' + eur(p.spent) + ' investiert'));
      if (p.event) {
        h += card('<b>' + esc(p.event.title) + '</b>' + sub(p.event.text) + p.event.choices.map((o, i) =>
          '<div style="margin-top:8px">' + button('choice', o.label, i, m.cash < o.price) + sub((o.price ? eur(o.price) : 'Kostenlos') + (o.extra ? ' · +' + o.extra + ' % Trainingsaufwand' : ' · kein Zeitaufschlag')) + '</div>').join('') + sub(m.rz.site?.outage ? 'Die Forschung wartet auf deine Entscheidung und die Reparatur.' : 'Die Forschung wartet. Deine Kunden nutzen die volle Leistung.'));
      } else h += card(shares(p.share, true) + (p.rate ? sub('Noch ' + dur(p.remaining / p.rate) + (p.phase < 2 ? ' bis zur nächsten Entscheidung.' : ' bis zum Ergebnis.')) : ''));
    }
    return h + confirm('cancel', p.id, 'Projekt verwerfen …', 'Ohne Erstattung verwerfen');
  }
  function aiCard(m, ai, t) {
    const { current: c, next: n, max, build } = ai;
    const profit = c.revenue - c.cost;
    const count = v => nf.format(v);
    let h = `<div class="row" style="margin-top:14px"><b>GPU-Cluster</b><span class="tag">Stufe ${c.level} / ${max}</span></div>`;
    if (c.level) {
      h += `<div class="small">${count(c.requests)} Anfragen pro Spieltag · <b class="${profit < 0 ? 'ko' : 'ok'}">${sgn(profit)} vor Steuern</b></div>
        <div class="mute small">${eur(c.revenue)} Umsatz − ${eur(c.cost)} für Strom und Kühlung pro Tag</div>`;
    } else h += '<div class="small">Installiere deinen ersten GPU-Cluster. Das Basismodell übernimmt Kundenanfragen und du schaltest das KI-Labor frei.</div>';
    if (m.rz.site?.build || m.rz.site?.outage) return h + '<div class="small">Neue GPU-Ausbaustufen sind nach der Einrichtung oder Störung wieder verfügbar.</div>';
    if (!n) return h + '<div class="small ok">Alle Ausbaustufen erreicht.</div>';
    const gain = n.revenue - n.cost - profit;
    if (build) {
      const pct = Math.max(0, Math.min(100, 100 * (t - build.start) / n.hours));
      return h + `<div class="small" style="margin-top:8px">${c.level ? 'Ausbau' : 'GPU-Installation'} · noch ${dur(Math.max(0, build.until - t))}</div>
        <div class="bar"><i style="width:${pct}%"></i></div><div class="mute small">Danach ${count(n.requests)} Anfragen und ${eur(profit + gain)} Gewinn pro Tag vor Steuern.</div>`;
    }
    h += `<div class="small" style="margin-top:10px"><b>Stufe ${n.level} · ${eur(n.price)}</b> · ${dur(n.hours)}</div>
      <div class="small">+${count(n.requests - c.requests)} Anfragen und ${sgn(gain)} Gewinn pro Tag</div>
      <div class="mute small">${gain > 0 ? 'Bei aktueller Zuteilung nach ' + Math.ceil(n.price / gain) + ' Betriebstagen bezahlt, vor Steuern.' : 'Bei dieser Zuteilung entstehen zusätzliche laufende Kosten.'}</div>`;
    if (m.lvl < n.required) return h + `<div class="small">Ab Firmenstufe ${n.required}</div>`;
    if (m.cash < n.price) return h + `<div class="small">Noch ${eur(n.price - m.cash)} sparen</div>`;
    const confirm = ui.confirm === 'ai' + n.level + ':' + n.price;
    return h + `<div style="margin-top:8px"><button class="btn small" data-act="rzai" data-level="${n.level}" data-price="${n.price}">${confirm ? 'Jetzt ' + eur(n.price) + ' investieren' : c.level ? 'KI ausbauen …' : 'GPU-Cluster kaufen …'}</button>
      ${confirm ? '<button class="btn sec small" data-act="sellcancel">Abbrechen</button>' : ''}</div>`;
  }
  function sitePanel(m) {
    const z = m.rz, s = z.site, t = now(), x = s.outage, b = s.build, a = z.ai.current;
    const card = body => '<div class="card">' + body + '</div>';
    const sub = text => '<p class="small mute" style="margin:5px 0">' + esc(text) + '</p>';
    const pay = (op, label, price, start = 0, reasons = []) => {
      if (m.cash < price) reasons.push('Noch ' + eur(price - m.cash) + ' sparen.');
      if (reasons.length) return '<button class="btn small" disabled data-op="' + op + '">' + esc(label) + '</button>' + reasons.map(sub).join('');
      const yes = ui.confirm === [op, price, start].join(':');
      return '<button class="btn small" data-act="site" data-op="' + op + '" data-price="' + price + '" data-start="' + start + '">' + (yes ? 'Für ' + eur(price) + ' bestätigen' : label + ' …') + '</button>'
        + (yes ? '<button class="btn sec small" data-act="sellcancel">Abbrechen</button>' : '');
    };
    const station = (offset, color, label) => {
      let row = '';
      for (let i = 0; i < 4; i++) row += `<g transform="translate(0 ${i * 11})"><rect width="63" height="9" rx="2" fill="#18374a" stroke="${color}" stroke-opacity=".6"/><path d="M6 4.5h23" stroke="#7193a3" stroke-width="2" stroke-dasharray="2 2"/><circle cx="50" cy="4.5" r="2" fill="${color}"/><circle cx="57" cy="4.5" r="2" fill="${color}"/></g>`;
      return `<g transform="translate(${offset} 12)"><rect x="-5" y="-6" width="73" height="55" rx="5" fill="#0c1e2d" stroke="${color}"/>${row}<text x="31" y="67" text-anchor="middle" fill="${color}">${label}</text></g>`;
    };
    const color = x ? '#ffae91' : '#7bffce', mirror = s.mirror ? '#83defd' : b ? '#ffda83' : '#a2b3c5';
    let h = `<div class="lab-head site-board"><div class="row"><small class="lab-caption">RECHENZENTRUM</small><b style="color:${color}">${x ? x.mirrored ? 'Umschaltung' : 'Offline' : 'Online'}</b></div>
      <svg viewBox="0 0 280 88" aria-hidden="true">
        <path d="M85 33H195" stroke="${mirror}" stroke-width="2" stroke-dasharray="5 4" class="${s.mirror ? 'site-link' : ''}"/>
        <circle cx="140" cy="33" r="13" fill="#102632" stroke="${mirror}"/><path d="M133 30h14l-4-4m4 10h-14l4 4" fill="none" stroke="${mirror}" stroke-width="2"/>
        ${station(17, color, 'Hauptstandort')}${station(200, mirror, b ? 'Im Aufbau' : s.mirror ? 'Reserve' : 'Keine Reserve')}
      </svg>
      <small>${s.mirror ? 'Zwei Standorte · automatische Umschaltung' : b ? 'Reserve wird eingerichtet' : 'Ein Standort · keine Absicherung'}</small>
      <div class="lab-stats"><div><small>Verfügbarkeit</small><b>${(s.uptime * 100).toLocaleString('de-DE',{minimumFractionDigits:2,maximumFractionDigits:2})} %</b></div><div><small>KI-Umsatz / Tag</small><b>${eur(a.revenue)}</b></div></div></div>`;
    if (x) {
      const left = Math.max(0, x.until - t);
      h += card('<b class="ko">' + esc(x.title) + '</b>' + sub(x.detail) + sub('Hosting und KI-Umsatz pausieren. Die Forschung behält ihren Fortschritt. Die Betriebskosten laufen weiter.')
        + '<b>' + (x.mirrored ? 'Reserve übernimmt' : x.rush ? 'Notdienst vor Ort' : 'Automatische Reparatur') + ' · ' + dur(left) + '</b>'
        + (left > 2 && !x.rush ? sub('Der Notdienst verkürzt die Restzeit auf zwei Stunden. Kosten ' + eur(x.fee) + '. Möglicher zusätzlicher KI-Umsatz bis dahin ' + eur(s.hourly * (left - 2)) + '.') + pay('rush', 'Notdienst rufen', x.fee, x.start) : ''));
    }
    if (a.level && !x) {
      const wait = s.switchAt > t;
      h += card('<div class="row"><b>Betriebsart</b>' + (s.load ? '<span class="tag hot">' + esc(s.load) + '</span>' : '') + '</div>'
        + '<div class="chips">' + s.modes.map(v => `<button class="chip" data-act="site" data-op="mode" data-mode="${v.id}" aria-pressed="${v.id === s.mode}" ${wait || v.id === s.mode ? 'disabled' : ''}>${esc(v.label)}</button>`).join('') + '</div>'
        + s.modes.map(v => sub(v.label + ' · ' + v.text)).join('')
        + sub(wait ? 'Wechsel möglich in ' + dur(s.switchAt - t) : 'Jede Umstellung gilt mindestens einen Spieltag.'));
    }
    if (s.mirror) h += card('<b>Ausweichstandort aktiv</b>' + sub('Bei Störungen übernimmt die Reserve in einer Stunde. Strom und Kühlung kosten 10 % mehr. GPU- und Rackpreise enthalten die Reserve.'));
    else if (b) h += card('<b>Ausweichstandort · noch ' + dur(b.until - t) + '</b>' + progressBar(b, t) + sub('Dein Team synchronisiert die Server. Nach dem Umschalttest kannst du die Hardware wieder erweitern.'));
    else {
      const reasons = [];
      const remaining = until => {
        const minutes = Math.ceil(Math.max(0, until - t) * 60 - 1e-6);
        return minutes > 0 ? 'noch ' + Math.floor(minutes / 60) + ' Std. ' + minutes % 60 + ' Min.' : 'Abschluss läuft';
      };
      if (z.ai.build) reasons.push('GPU-Ausbau auf Stufe ' + (a.level + 1) + ' · ' + remaining(z.ai.build.until));
      if (z.lab?.rackBuild) reasons.push('Aufbau von Trainingsrack ' + (z.lab.racks + 1) + ' · ' + remaining(z.lab.rackBuild.until));
      if (x) reasons.push('Störung im Rechenzentrum · ' + remaining(x.until));
      if (s.busy) reasons.push('Nach dem Ausbau wird der Preis neu berechnet.');
      h += card('<div class="row"><b>Ausweichstandort</b><b>' + (s.busy ? 'ab ' : '') + eur(s.price) + '</b></div>'
        + sub('Eine Stunde Ausfall statt einer langen Reparatur. Strom und Kühlung kosten 10 % mehr.')
        + sub('Bauzeit ' + dur(s.hours) + ' · 60 % des bisherigen Hardware- und Gebäudepreises. Zukünftige GPUs und Racks kosten 60 % mehr. Während der Einrichtung pausieren neue Bauaufträge.')
        + pay('mirror', 'Reserve einrichten', s.price, 0, reasons));
    }
    return h + card('<b>Letzte Störungen</b>' + (s.history.map(v => '<div class="site-entry"><b>' + esc(v.title) + '</b> · ' + dur(v.duration) + sub(gt(v.t) + ' · ' + v.result + (v.saved ? ' · ' + dur(v.saved) + ' gespart' : '')) + '</div>').join('') || sub('Bisher keine abgeschlossenen Störungen. Die Verfügbarkeit zählt seit Beginn der Aufzeichnung.')));
  }
  function progressBar(b, t) {
    const pct = Math.max(0, Math.min(100, 100 * (t - b.start) / Math.max(.01, b.until - b.start)));
    return `<div class="bar"><i style="width:${pct}%"></i></div>`;
  }
  function rzCard(m) {
    const R = K.RZ, z = m.rz, t = now();
    if (m.lvl < R.lvl && !z) return `<div class="card"><div class="row"><b>🗄️ ${esc(R.name)}</b><span class="tag">ab Stufe ${R.lvl}</span></div><div class="mute small">${esc(R.text)}</div></div>`;
    let h = `<div class="card"><div class="row"><b>🗄️ ${esc(R.name)}</b>${z?.ready ? `<span class="tag ${z.site?.outage ? 'ko' : 'ok'}">${z.site?.outage ? 'offline' : 'läuft'} · ${esc(K.DISTRICTS[z.d]?.name || '')}</span>` : z ? '<span class="tag">im Bau</span>' : `<span>${eur(R.price)}</span>`}</div>
      <div class="mute small">${esc(R.text)} Kosten ${eur(z?.ready ? z.rent : R.rent)} pro Tag${z ? '' : `, Bauzeit ${R.hours} Spielstunden`}.</div>`;
    if (z && !z.ready) {
      const p = Math.min(1, (t - z.start) / Math.max(1, z.until - z.start));
      h += `<div class="small" style="margin-top:8px"><b>Im Bau im Stadtteil ${esc(K.DISTRICTS[z.d]?.name || '')}</b> · fertig in ${dur(z.until - t)}</div><div class="bar"><i style="width:${p * 100}%"></i></div>`;
    } else if (!z) h += `<button class="btn" style="margin-top:8px" data-act="rzbuild" ${m.cash >= R.price ? '' : 'disabled'}>${m.cash >= R.price ? 'Rechenzentrum bauen' : `Noch ${eur(R.price - m.cash)} sparen`}</button>`;
    if (z?.site) h += '<button class="btn sec small" data-act="siteopen">Betriebsansicht und Ausfallschutz</button>';
    if (z?.ready && z.ai) h += z.lab && K.LAB
      ? '<button class="btn small" data-act="labopen">KI-Labor und GPU-Ausbau öffnen</button>' : aiCard(m, z.ai, t);
    return `${h}</div>`;
  }
  function extrasCard(m) {
    const X = K.EXTRA, ok = m.lvl >= X.lvl && m.stage >= X.stage;
    if (!ok && m.lvl < X.lvl) return '';
    let h = `<div class="card"><b>✨ Campus-Extras</b><div class="mute small">${ok ? 'Macht deinen Campus schöner und wirkt im Hintergrund. Was genau es bringt, merkst du im Alltag.' : `Mit fertigem ${esc(K.BUILDINGS[X.stage].name)} kannst du deinen Campus ausstatten.`}</div>`;
    if (ok) h += Object.entries(K.EXTRAS).map(([k, x]) => {
      const has = m.extras?.[k] != null;
      return `<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--line)"><div class="row"><b>${x.icon} ${esc(x.name)}</b>${has ? '<span class="tag ok">✓ gebaut</span>' : `<span>${eur(x.price)}</span>`}</div>
        <div class="mute small">${esc(x.text)}${x.rent ? ` Kosten ${eur(x.rent)} pro Tag.` : ''}</div>
        ${has ? '' : `<button class="btn sec small" style="margin-top:6px" data-act="extra" data-k="${k}" ${m.cash >= x.price && m.lvl >= x.lvl ? '' : 'disabled'}>${m.lvl >= x.lvl ? 'Bauen' : `Ab Stufe ${x.lvl}`}</button>`}</div>`;
    }).join('');
    return `${h}</div>`;
  }

  /* ---------- Software ---------- */
  // Softwarebude am Firmensitz, Ausbau zum Entwicklerhaus im Technologiepark
  function softCard(m) {
    const s = m.soft || { lvl: 0 }, t = now(), cur = K.SOFT[s.lvl], nx = s.next ? K.SOFT[s.next] : null;
    let h = `<div class="card"><div class="row"><b>🧑‍💻 ${cur ? esc(cur.name) : 'Softwaresparte'}</b>${cur ? `<span class="tag ok">${cur.max} Plätze für Entwickler</span>` : '<span class="tag">optional</span>'}</div>
      <div class="mute small">${cur ? `${esc(cur.text)} Kosten ${eur(cur.rent)} pro Tag.` : 'Ein zweites Standbein: Webseiten, Shops und Apps für Kunden bauen. Dafür brauchst du Entwickler und einen Platz für sie.'}</div>`;
    if (s.build) {
      const p = Math.min(1, (t - s.build.start) / (s.build.end - s.build.start));
      h += `<div class="small" style="margin-top:8px"><b>Im Bau: ${esc(K.SOFT[s.build.lvl].name)}</b> · fertig in ${dur(s.build.end - t)}</div><div class="bar"><i style="width:${p * 100}%"></i></div>`;
    } else if (nx) {
      const ok = nx.lvl <= m.lvl, money = m.cash >= nx.price;
      h += `<div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--line)"><div class="row"><b>${s.lvl ? 'Ausbau' : 'Gründen'}: ${esc(nx.name)}</b><span>${eur(nx.price)}</span></div>
        <div class="mute small">${esc(nx.text)} ${nx.max} Plätze, ${eur(nx.rent)} pro Tag, Bauzeit ${nx.hours} Spielstunden.</div>
        ${ok ? '' : `<div class="small ko">Ab Firmenstufe ${nx.lvl} (${esc(K.LEVELS[nx.lvl].name)}).</div>`}
        <button class="btn${s.lvl ? '' : ' sec'}" style="margin-top:8px" data-act="softbuild" ${ok && money ? '' : 'disabled'}>${ok && !money ? `Noch ${eur(nx.price - m.cash)} sparen` : s.lvl ? 'Ausbauen' : 'Softwarebude aufstellen'}</button></div>`;
    }
    return `${h}</div>`;
  }
  const andList = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} und ${a[a.length - 1]}`);
  // Sterne als Text, z. B. 4,5: vier volle, ein halb gefüllter (CSS .half), keine leeren
  const starTxt = (s) => (s == null ? '' : `<span class="stars" title="${String(s).replace('.', ',')} von 5 Sternen">${'★'.repeat(Math.floor(s))}${s % 1 ? '<span class="half">★</span>' : ''}<span class="mute">${'★'.repeat(5 - Math.ceil(s))}</span> ${String(s).replace('.', ',')}</span>`);
  function featChooser(P) {
    return `<div class="card" style="margin:8px 0 0"><div class="row"><b>✨ Was kommt ins große Update?</b><button class="btn sec small" data-act="featopen" data-slot="${P.slot}">Schließen</button></div>
      <div class="mute small">Eine Funktion pro Update. ⭐ zeigt, wie viele Kunden sie sich wünschen. Erfüllte Wünsche machen Nutzer glücklich und locken Interessenten an.</div>
      ${[[true, 'Passend zu deinem Produkt'], [false, 'Für jede Software']].map(([own, title]) => { const list = P.open.filter((f) => f.own === own); return list.length ? `<div class="mute small" style="margin-top:10px"><b>${title}</b></div>${list.map((f) => featPick(P, f)).join('')}` : ''; }).join('') || '<div class="mute small">Alles eingebaut. Mehr geht nicht.</div>'}</div>`;
  }
  const featPick = (P, f) => `<button class="pick" data-act="prodfeat" data-k="${f.k}" data-slot="${P.slot}" ${f.need ? 'disabled' : ''}>
        <div class="row"><b>${f.icon} ${esc(f.name)}</b><span>${f.wish ? `<span class="tag hot">⭐ ${f.wish} ${f.wish === 1 ? 'Wunsch' : 'Wünsche'}</span> ` : ''}<span class="tag">${f.work} h</span></span></div>
        <div class="mute small">${esc(f.text)}</div>
        ${f.need ? `<div class="small ko">🔒 Braucht zuerst: ${esc(f.need)}</div>` : `<div class="chips">${f.tags.map((x) => `<span class="tag">${esc(x)}</span>`).join('')}</div>`}</button>`;
  function prodCard(m, P) {
    const T = K.TEMPO;
    let h = `<div class="card"><div class="row"><h3>${P.icon} ${esc(P.name)}</h3><span class="tag ${P.launched ? 'ok' : ''}">${P.launched ? `Version ${esc(P.ver)}` : 'in Entwicklung'}</span></div>
      ${ui.prodName === P.slot ? `<label class="field" style="margin:8px 0">Neuer Name<input id="prodnewname" type="text" maxlength="24" autocomplete="off" value="${esc(P.name)}"></label>
      <div class="row" style="margin-bottom:8px;justify-content:flex-start;gap:6px"><button class="btn small" data-act="prodrename" data-slot="${P.slot}">Speichern</button><button class="btn sec small" data-act="prodnameopen" data-slot="${P.slot}">Abbrechen</button></div>` : ''}
      <div class="mute small">${esc(P.kind)} · ${P.targets} mögliche Kunden in der Stadt${P.stars != null ? ` · ${starTxt(P.stars)}` : ''}</div>
      ${P.rivals.length ? `<div class="small">Konkurrenz: ${P.rivals.map((r) => `<b style="color:${r.color}">${esc(r.name)}</b> (${esc(r.firm)}${r.stars != null ? `, ${starTxt(r.stars)}` : r.live ? '' : ', in Entwicklung'})`).join(' · ')}</div>` : ''}`;
    if (ui.prodName !== P.slot) h += `<button class="btn sec small" style="margin-top:6px" data-act="prodnameopen" data-slot="${P.slot}" ${P.nameWait ? 'disabled' : ''}>✏️ ${P.nameWait ? `Umbenennen: noch ${dur(P.nameWait)} warten` : 'Umbenennen'}</button>`;
    if (P.peak && !P.peak.room && (P.peak.now || P.peak.soon)) h += `<div class="card small" style="margin:8px 0 0;border-color:var(--bad)"><b>${P.peak.now ? '🔥 Hochsaison!' : '⚠️ Bald Hochsaison'}</b> Im ${esc(andList(P.peak.months))} wollen besonders viele gleichzeitig rein. Ohne Serverraum können deine Server in die Knie gehen, dann sind die Nutzer sauer.
      <div style="margin-top:6px"><button class="btn small" data-act="gorooms">Serverraum bauen (${eur(P.peak.price)})</button></div></div>`;
    if (P.offer) h += `<div class="card small" style="margin:8px 0 0"><b>💰 Kaufangebot: ${eur(P.offer.price)}</b> von ${P.offer.buyer ? esc(P.offer.buyer) : 'einem Konzern aus der Großstadt'}, gilt bis ${gt(P.offer.until)}.
      <div class="mute">${P.offer.buyer ? `${esc(P.offer.buyer)} übernimmt dein Produkt samt Nutzern.` : 'Der Konzern stellt es in Funkelfurt ein, die Nutzer müssen sich etwas Neues suchen.'} Danach kannst du ein neues Produkt anfangen, nur zwei Wochen lang nicht für dieselbe Zielgruppe.</div>
      ${ui.confirm === `sell${P.slot}`
    ? `<div class="card small" style="margin:8px 0 0"><b>Wirklich für ${eur(P.offer.price)} verkaufen?</b>
      <div class="mute">${esc(P.name)} gehört dann nicht mehr dir${P.users ? `, und die ${P.users === 1 ? 'Abo-Einnahme' : 'Abo-Einnahmen'} von zuletzt ${eur(P.income)} pro Tag ${P.users === 1 ? 'fällt' : 'fallen'} weg` : ''}. Das lässt sich nicht rückgängig machen.</div>
      <div class="row" style="margin-top:6px;justify-content:flex-start;gap:6px"><button class="btn small" data-act="prodsell" data-slot="${P.slot}">Ja, für ${eur(P.offer.price)} verkaufen</button><button class="btn sec small" data-act="sellcancel">Doch nicht</button></div></div>`
    : `<div class="row" style="margin-top:6px;justify-content:flex-start;gap:6px"><button class="btn small" data-act="prodsell" data-slot="${P.slot}">Verkaufen …</button><button class="btn sec small" data-act="proddecline" data-slot="${P.slot}">Ablehnen</button></div>`}</div>`;
    // Arbeit: Sonderwunsch, laufende Version oder neue planen
    if (P.custom) h += `<div class="small" style="margin-top:8px"><b>⭐ Sonderwunsch: ${P.custom.icon} ${esc(P.custom.name)}</b> für ${esc(P.custom.c)}${P.custom.all ? ', danach für alle' : ''} · ${eur(P.custom.bonus)} · fertig bis ${gt(P.custom.due)}</div><div class="bar"><i style="width:${P.custom.prog * 100}%"></i></div>`;
    if (P.job) {
      const what = P.job.kind === 'v1' ? 'Erste Version 1.0' : P.job.kind === 'link' ? 'Produkte verknüpfen' : P.job.kind === 'minor' ? `Fehlerbehebung ${P.job.next}` : `Version ${P.job.next}: ${P.jobFeat ? `${P.jobFeat.icon} ${esc(P.jobFeat.name)}` : 'neue Funktionen'}`;
      h += `<div class="small" style="margin-top:8px"><b>🛠️ ${what}</b> · ${P.job.hours ? `noch rund ${dur(P.job.hours)}` : '<span class="ko">niemand arbeitet daran</span>'}</div><div class="bar"><i style="width:${P.job.prog * 100}%"></i></div>`;
    } else if (P.launched) {
      h += `<div class="row" style="margin-top:8px;gap:6px;justify-content:flex-start"><button class="btn sec small" data-act="prodver" data-k="minor" data-slot="${P.slot}" title="Räumt Fehler auf">🧹 Fehler beheben (${K.PROD.minor} h)</button>
        <button class="btn small" data-act="featopen" data-slot="${P.slot}" aria-expanded="${ui.featOpen === P.slot}">✨ Großes Update planen</button></div>`;
      if (ui.featOpen === P.slot) h += featChooser(P);
    }
    h += `<div class="mute small" style="margin-top:8px">Arbeitsweise:</div><div class="chips">${Object.entries(T).map(([k, x]) => `<button class="chip" data-act="prodtempo" data-k="${k}" data-slot="${P.slot}" aria-pressed="${P.tempo === k}" title="${esc(x.text)}">${esc(x.name)}</button>`).join('')}</div>
      <div class="mute small">${esc(T[P.tempo]?.text || '')}</div></div>`;
    // Zahlen und Stimmung
    if (P.launched) {
      const mood = P.mood ? `${P.mood.icon || ''} ${esc(P.mood.text || P.mood)}` : '–';
      h += `<div class="card"><div class="fintiles"><div><span class="mute small">Nutzer</span><b>${P.users}</b></div><div><span class="mute small">Abo-Einnahmen</span><b class="ok">${eur(P.income)} / Tag</b></div><div><span class="mute small">Hosting</span><b class="ko">${eur(P.host)} / Tag</b></div></div>
        <div class="small">Stimmung: ${mood}${P.interest ? ` · Interesse in der Stadt: ${esc(P.interest)}` : ''}${P.own ? ` · ${P.own} davon auch deine Wartungskunden` : ''}</div>
        <div class="small">🐞 ${esc(P.bugs)} ${esc(P.reps)}</div>
        ${P.viral ? `<div class="small ok">🔥 In ${esc(P.viral)} spricht man gerade über dein Produkt.</div>` : ''}
        ${P.sec ? `<div class="small ko">🔓 Jemand hat eine Sicherheitslücke gemeldet.${P.sec.due ? ` Wird sie nicht bis ${gt(P.sec.due)} behoben, macht der Melder sie öffentlich. Dafür müssen Entwickler ans Produkt.` : ''}</div>` : ''}
        ${P.peak && P.peak.room ? `<div class="small mute">🗄️ Hochsaison im ${esc(andList(P.peak.months))}: Dein Serverraum hält den Ansturm aus.</div>` : ''}</div>`;
    } else h += `<div class="card small">${esc(P.bugs)}</div>`;
    // Funktionen und Wünsche
    const wishes = P.open.filter((f) => f.wish).slice(0, 5);
    h += `<div class="card"><div class="row"><b>🧩 Funktionen</b><span class="tag">${P.feats.length} von ${P.feats.length + P.open.length}</span></div>
      ${P.feats.length ? `<div class="chips">${P.feats.map((f) => `<span class="tag ok">${f.icon} ${esc(f.name)}</span>`).join('')}</div>` : '<div class="mute small">Noch nur das Nötigste. Mit jedem großen Update kommt eine Funktion dazu.</div>'}
      <div class="mute small" style="margin-top:8px">💡 Was sich Kunden wünschen:</div>
      ${wishes.length ? wishes.map((f) => `<div class="row small" style="margin-top:4px"><span>${f.icon} ${esc(f.name)}${P.jobFeat?.name === f.name ? ' <span class="ok">(kommt mit dem nächsten Update)</span>' : f.need ? ` <span class="mute">(braucht ${esc(f.need)})</span>` : ''}</span><span class="tag hot">⭐ ${f.wish}</span></div>`).join('') : `<div class="mute small">${P.launched ? 'Noch keine Wünsche. Die kommen, sobald Kunden damit arbeiten oder es sich anschauen.' : 'Kommen nach dem Start.'}</div>`}</div>`;
    if (P.revs.length) h += `<div class="card"><b>💬 Bewertungen</b>${P.revs.map((r) => `<div class="small" style="margin-top:6px">${starTxt(r.s).replace(/ [\d,]+<\/span>$/, '</span>')} <i>„${esc(r.text)}“</i><span class="mute"> · ${esc(r.c)}</span></div>`).join('')}</div>`;
    // Preis
    const pct = (ui.prodPctSlot === P.slot ? ui.prodPct : null) ?? P.pct, PL = K.PLANS;
    h += `<div class="card"><b>💶 Abo-Preis</b><div class="mute small">Marktpreis rund ${eur(P.market)} pro Kunde und Tag, große Kunden zahlen mehr. Manche Funktionen machen einen höheren Preis möglich.</div>
      <div class="bidrow"><input type="range" min="60" max="150" step="5" value="${pct}" data-prodpct="${P.market}" data-slot="${P.slot}" aria-label="Abo-Preis"><output>${pct} % · rund ${eur((P.market * pct) / 100)} pro Kunde und Tag</output></div>
      ${ui.prodPctSlot === P.slot && ui.prodPct != null && ui.prodPct !== P.pct ? `<button class="btn small" data-act="prodprice" data-slot="${P.slot}">Preis übernehmen</button>` : ''}
      <div class="chips" style="margin-top:8px"><button class="chip" data-act="prodplans" data-v="0" data-slot="${P.slot}" aria-pressed="${!P.plans}">Ein Preis für alle</button><button class="chip" data-act="prodplans" data-v="1" data-slot="${P.slot}" aria-pressed="${P.plans}" ${P.plansOk || P.plans ? '' : 'disabled'}>Basis und Profi</button></div>
      <div class="mute small">${P.plans ? `Kleine Kunden zahlen für Basis rund ${eur((P.market * P.pct * PL.basis.price) / 100)}, größere für Profi rund ${eur((P.market * P.pct * PL.pro.price) / 100)}, je nach Größe auch mehr. ${P.users ? `${P.proN} von ${P.users} Nutzern haben Profi. ` : ''}Je mehr Funktionen drin sind, desto eher ist Profi sein Geld wert.`
    : P.plansOk ? `Mit zwei Paketen zahlen kleine Kunden weniger und größere mehr. Lohnt sich, wenn viele größere dabei sind: Hier sind es ${P.bigN} von ${P.targets}.` : `Zwei Pakete gehen ab ${PL.min} eingebauten Funktionen.`}</div></div>`;
    // Werbung
    if (P.launched) {
      const A = P.ad && K.CAMPAIGNS[P.ad.k];
      h += `<div class="card"><b>📣 Werbung</b>${A ? `<div class="small" style="margin-top:4px">${A.icon} <b>${esc(A.name)}</b> läuft noch ${dur(Math.max(0, P.ad.until - now()))}. Neue Nutzer seit dem Start: ${P.ad.got}</div>`
        : `<div class="mute small">Bringt für ein paar Tage mehr Interessenten, am besten vor der Hochsaison. Mit vielen offenen Fehlern sind neue Nutzer aber schnell wieder weg.${P.adWait ? ` Wieder möglich in ${dur(P.adWait)}.` : ''}</div>
        ${P.adWait ? '' : Object.entries(K.CAMPAIGNS).map(([k, x]) => `<div class="row" style="margin-top:8px;flex-wrap:nowrap;gap:8px"><div style="flex:1"><div class="small">${x.icon} <b>${esc(x.name)}</b></div><div class="mute small">${esc(x.text)}</div></div><button class="btn sec small" style="white-space:nowrap" data-act="prodad" data-k="${k}" data-slot="${P.slot}" ${me().cash < x.price ? 'disabled title="So viel ist nicht auf dem Konto"' : ''}>${eur(x.price)}</button></div>`).join('')}`}</div>`;
    }
    // Verkaufen
    if (P.launched && !P.offer) h += `<div class="card"><b>💰 Produkt verkaufen</b><div class="mute small">Du kannst dich nach Käufern umhören. Was sie bieten, hängt am Gewinn, an den Bewertungen, am freien Markt und daran, wie lange das Produkt schon läuft. Ein schwaches Produkt will vielleicht niemand.</div>
      <button class="btn sec small" style="margin-top:6px" data-act="prodoffer" data-slot="${P.slot}" ${P.offerWait ? 'disabled' : ''}>${P.offerWait ? `Wieder in ${dur(P.offerWait)}` : 'Käufer suchen'}</button></div>`;
    // Einstellen
    h += `<div class="card"><b>🗑️ ${P.launched ? 'Produkt einstellen' : 'Entwicklung abbrechen'}</b><div class="mute small">${P.launched
      ? 'Läuft es nicht, kannst du das Produkt auch einfach einstellen. Dafür gibt es kein Geld, und die Nutzer sind verärgert. Danach kannst du ein neues Produkt anfangen.'
      : 'Doch eine andere Idee? Brich die Arbeit ab und fang ein anderes Produkt an. Was schon programmiert ist, geht dabei verloren.'}</div>
      ${ui.confirm === `drop${P.slot}`
    ? `<div class="card small" style="margin:8px 0 0"><b>Wirklich ${esc(P.name)} ${P.launched ? 'einstellen' : 'aufgeben'}?</b>
      <div class="mute">${P.launched && P.users ? `${P.users === 1 ? 'Dein Nutzer verliert' : `Alle ${P.users} Nutzer verlieren`} das Produkt, ${eur(P.income)} Abo-Einnahmen pro Tag fallen weg, und dein Ruf leidet etwas. ` : ''}${P.feats.length ? 'Alle eingebauten Funktionen sind weg. ' : ''}Das lässt sich nicht rückgängig machen.</div>
      <div class="row" style="margin-top:6px;justify-content:flex-start;gap:6px"><button class="btn small" data-act="proddrop" data-slot="${P.slot}">Ja, ${P.launched ? 'einstellen' : 'aufgeben'}</button><button class="btn sec small" data-act="sellcancel">Doch nicht</button></div></div>`
    : `<button class="btn sec small" style="margin-top:6px" data-act="proddrop" data-slot="${P.slot}">${P.launched ? 'Einstellen …' : 'Abbrechen …'}</button>`}</div>`;
    return h;
  }
  // Schalter für die Automatik am eigenen Produkt, steht unter Software und bei den Richtlinien
  const softPol = (p) => `<label class="sw" style="margin-top:8px"><input type="checkbox" data-pol="autoSoft" ${p.autoSoft ? 'checked' : ''}> Freie Entwickler automatisch an die eigene Software setzen</label>
    <div class="mute small">${p.autoSoft ? (p.autoAssign ? 'Braucht ein Kundenprojekt Entwickler, geht es vor. Danach kommen sie zurück.' : 'Kundenprojekte besetzt du selbst.') : 'Wer an deiner Software arbeitet, bestimmst nur du.'}</div>`;
  function pSoft() {
    const m = me(), s = m.soft || { lvl: 0 }, t = now();
    let h = `<p class="intro">${TAB.soft[3]}</p>`;
    if (!s.lvl) return `${h}${softCard(m)}`;
    // Eigenes Produkt
    // Zwei Produkte (Software-Zentrale): oben umschalten, welches gerade gezeigt wird
    const prods = [s.prod, s.prod2].filter(Boolean), cur = prods.find((p) => p.slot === ui.prodSlot) || prods[0];
    if (prods.length > 1) h += `<div class="chips" style="margin-bottom:8px">${prods.map((p) => `<button class="chip" data-act="prodslot" data-slot="${p.slot}" aria-pressed="${p === cur}">${p.icon} ${esc(p.name)}</button>`).join('')}</div>`;
    if (s.link) {
      const L = s.link, busy = !L.block && cur.job;
      h += `<div class="card"><div class="row"><b>🔗 Produkte verknüpfen</b>${L.on ? '<span class="tag ok">verknüpft</span>' : ''}</div>${L.on
        ? `<div class="small" style="margin-top:4px">${L.n ? `${L.n} ${L.n === 1 ? 'Kunde nutzt' : 'Kunden nutzen'} beide Produkte, das bringt zusätzlich <b class="ok">${eur(L.income)} pro Tag</b>.` : 'Noch nutzt niemand beide. Zufriedene Nutzer nehmen das andere Produkt nach und nach dazu.'}</div>`
        : `<div class="mute small">Arbeiten deine Produkte zusammen, nehmen zufriedene Nutzer das andere als Zusatzmodul dazu und bleiben dir eher treu.</div>${L.block ? `<div class="small" style="margin-top:4px">🔒 ${esc(L.block)}</div>`
          : `<button class="btn small" style="margin-top:6px" data-act="prodlink" data-slot="${cur.slot}" ${busy ? 'disabled' : ''}>Verknüpfen (${L.work} h Arbeit)</button>${busy ? `<div class="mute small">An ${esc(cur.name)} läuft noch eine Version. Danach geht es.</div>` : ''}`}`}</div>`;
    }
    if (cur) h += prodCard(m, cur);
    if (s.ideas) {
      const pick = ui.prodPick && s.ideas.find((i) => i.k === ui.prodPick);
      h += `<div class="card"><b>💡 ${s.prod ? 'Zweites Produkt starten' : 'Eigenes Produkt starten'}</b><div class="mute small">${s.prod ? 'Mit der Software-Zentrale geht ein zweites Produkt, für eine andere Zielgruppe als das erste. Deine Entwickler teilen sich dann auf beide auf.' : `Ein Produkt pro Firma${K.SOFT[3] ? ` (ein zweites ab der ${esc(K.SOFT[3].name)})` : ''}. Es kostet erst einmal nur Zeit deiner Entwickler, danach zahlen Kunden jeden Tag dafür, auch die der Konkurrenz.`}</div>
        ${s.ideas.map((i) => `<button class="pick" data-act="prodpick" data-k="${i.k}" aria-pressed="${ui.prodPick === i.k}">
          <div class="row"><b>${i.icon} ${esc(i.name)}</b><span class="tag">${i.targets} mögliche Kunden</span></div><div class="mute small">${esc(i.text)}</div>${i.rivals.length ? `<div class="small rivals">Gibt es schon von: ${i.rivals.map((r) => esc(r.firm)).join(', ')}</div>` : ''}</button>`).join('')}
        ${pick ? `<label class="field" style="margin-top:8px">Name für ${esc(pick.name)}<input id="prodname" maxlength="24" placeholder="leer lassen für einen Vorschlag"></label>
        <button class="btn" data-act="prodstart">Entwicklung starten (${K.PROD.v1} h Arbeit)</button>` : ''}</div>`;
    } else if (s.lvl < 2) h += `<div class="card"><b>💡 Eigenes Produkt</b><div class="mute small">Mit dem Entwicklerhaus (ab Firmenstufe ${K.SOFT[2].lvl}) kannst du ein eigenes Produkt bauen, das Kunden im Abo nutzen. Bis dahin baut deine Bude Software im Auftrag.</div></div>`;
    // Entwickler
    const devs = m.staff.filter((e) => e.role === 'dev');
    h += `<div class="card"><div class="row"><b>👩‍💻 Entwickler</b><span class="tag">${devs.length} von ${K.SOFT[s.lvl].max}</span></div>`;
    if (!devs.length) h += '<div class="mute small">Noch niemand. Entwickler findest du unter „Team“ bei den Bewerbern.</div>';
    if (prods.length && devs.length) h += softPol(m.pol);
    h += devs.map((e) => {
      const P = m.projects.find((p) => p.id === e.pid);
      const on = prods.find((p) => p.pid === e.pid);
      const st = e.sick ? `🤒 krank, noch ${dur(e.sickUntil - t)}` : e.training ? '📚 in der Schulung' : on ? `🧑‍💻 an ${prods.length > 1 ? esc(on.name) : 'eigenem Produkt'}` : P ? `🛠️ bei ${esc(cust(P.c).name)}` : e.softHold > t && m.pol.autoSoft ? `😎 frei, Automatik wartet noch ${dur(e.softHold - t)}` : '😎 frei';
      const to = (p) => `<button class="btn sec small" data-act="prodon" data-e="${e.id}" data-slot="${p.slot}">${prods.length > 1 ? `An ${esc(p.name)}` : 'Ans Produkt'}</button>`;
      const btn = !prods.length || e.sick || e.training ? '' : on ? `<span>${prods.filter((p) => p !== on).map(to).join('')} <button class="btn sec small" data-act="prodoff" data-e="${e.id}" data-slot="${on.slot}">Abziehen</button></span>` : P ? '' : `<span>${prods.map(to).join(' ')}</span>`;
      return `<div class="row small" style="margin-top:6px"><span><b>${esc(e.name)}</b> · ${st}</span>${btn}</div>`;
    }).join('');
    h += '</div>';
    // Software-Aufträge
    const sp = m.projects.filter((p) => K.SERVICES[p.s]?.soft);
    if (sp.length) h += `<div class="card"><b>📦 Software-Aufträge</b>${sp.map((p) => `<div class="small" style="margin-top:6px">${esc(K.SERVICES[p.s].name)} für ${esc(cust(p.c).name)}</div>`).join('')}</div>`;
    h += softCard(m);
    return h;
  }

  /* ---------- Finanzen ---------- */
  // Kategorien aus dem Finanzbuch des Servers. fix = fällt regelmäßig an.
  const FIN_CAT = {
    ki: ['🗄️', 'KI-Anfragen', 1], kibetrieb: ['🗄️', 'KI-Betrieb', 1],
    proj: ['🛠️', 'Projekte'], wart: ['🔧', 'Wartungsverträge', 1], netz: ['📡', 'Netzentgelt', 1], ms: ['☁️', 'Managed Services', 1], tk: ['🎫', 'Tickets'], ziel: ['🎯', 'Wochenziele'],
    geh: ['👥', 'Gehälter', 1], miete: ['🏢', 'Miete', 1], mat: ['📦', 'Material für Projekte'], schul: ['🎓', 'Schulungen und Zertifikate'],
    ausb: ['🏗️', 'Ausbau und Räume'], abf: ['📄', 'Abfindungen'], schad: ['💥', 'Schäden und Ausfälle'], team: ['🎉', 'Teamevents'], vert: ['🤝', 'Kundenpflege und Abwerben'],
    amt: ['🏛️', 'Stadtverwaltung (Ausgleich)'], zins: ['🏦', 'Überziehungszinsen'], kred: ['🏦', 'Kredit aufgenommen'], tilg: ['🏦', 'Kredit getilgt'], steuer: ['🏛️', 'Gewerbesteuer'], foerd: ['🏛️', 'Wirtschaftsförderung'],
    hack: ['🕶️', 'Hackerangriffe'], strafe: ['🚓', 'Strafen'], soft: ['📱', 'Software-Abos', 1], host: ['🗄️', 'Hosting', 1], exit: ['💰', 'Produktverkauf'], werb: ['📣', 'Werbung'], fremd: ['🧩', 'Partnerfirmen (ausgelagert)'],
  };
    const keur = (v) => (Math.abs(v) < 1000 ? `${nf.format(Math.round(v))} €` : Math.abs(v) < 1e6 ? `${nf.format(Math.round(v / 100) / 10)} Tsd.` : `${nf.format(Math.round(v / 1e5) / 10)} Mio.`);
  const sgn = (v) => (v > 0 ? `+${eur(v)}` : v < 0 ? `−${eur(-v)}` : eur(0));
  async function loadFin() {
    if (ui.finBusy) return;
    ui.finBusy = true;
    try { ui.fin = await api('/api/finance'); ui.finAt = Date.now(); } catch { ui.finAt = Date.now(); } finally { ui.finBusy = false; }
    if (ui.drawer && ui.tab === 'firm') renderAll(true);
  }
  // Summen je Kategorie für einen Zeitraum: Heute (bisher), 7 oder 30 Spieltage
  function finSums(F, range) {
    const sum = { ...F.cur }, today = F.day;
    let from = today;
    if (range > 1) for (const [d, b] of F.days) if (d > today - range) { from = Math.min(from, d); for (const [k, v] of Object.entries(b)) sum[k] = (sum[k] || 0) + v; }
    return { sum, from };
  }
  function finChart(F, m) {
    const long = ui.finRange === 'long';
    const pts = (long ? F.long.map(([d, c, v]) => [d * 24 + 24, c, v]) : F.pts.slice()).filter((p) => p[0] < now() - 0.01);
    pts.push([now(), m.cash, m.value]);
    if (pts.length < 3) return '<p class="mute small">Der Verlauf füllt sich mit der Zeit. Schau in ein paar Spielstunden wieder rein.</p>';
    const W = 320, H = 150, L = 46, R = 8, T = 8, B = 20;
    const t0 = pts[0][0], t1 = pts[pts.length - 1][0];
    let lo = Math.min(0, ...pts.map((p) => Math.min(p[1], p[2]))), hi = Math.max(...pts.map((p) => Math.max(p[1], p[2])));
    if (hi - lo < 1000) hi = lo + 1000;
    const step = 10 ** Math.floor(Math.log10((hi - lo) / 3)), nice = [1, 2, 2.5, 5, 10].map((k) => k * step).find((s) => (hi - lo) / s <= 4) || step * 10;
    lo = Math.floor(lo / nice) * nice; hi = Math.ceil(hi / nice) * nice;
    const x = (t) => L + ((t - t0) / Math.max(1e-6, t1 - t0)) * (W - L - R), y = (v) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
    const line = (i) => pts.map((p, j) => `${j ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[i]).toFixed(1)}`).join('');
    let g = '';
    for (let v = lo; v <= hi + 1e-6; v += nice) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="fg${v === 0 ? ' z' : ''}"/><text x="${L - 6}" y="${y(v) + 3.5}" text-anchor="end">${keur(v)}</text>`;
    const day = (t) => gday(t);
    g += `<text x="${L}" y="${H - 5}">${day(t0)}</text><text x="${W - R}" y="${H - 5}" text-anchor="end">jetzt</text>`;
    const hi_ = ui.finHover != null && ui.finHover < pts.length ? ui.finHover : pts.length - 1, P = pts[hi_];
    const cross = ui.finHover != null && hi_ < pts.length - 1 ? `<line x1="${x(P[0])}" x2="${x(P[0])}" y1="${T}" y2="${H - B}" class="fx"/>` : '';
    const svg = `<svg id="finsvg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Verlauf von Kontostand und Firmenwert" data-n="${pts.length}" data-l="${L}" data-r="${R}" data-w="${W}">${g}${cross}
      <path d="${line(2)}" class="fl v"/><path d="${line(1)}" class="fl c"/>
      <circle cx="${x(P[0])}" cy="${y(P[2])}" r="4" class="fd v"/><circle cx="${x(P[0])}" cy="${y(P[1])}" r="4" class="fd c"/></svg>`;
    const when = hi_ === pts.length - 1 ? 'Jetzt' : long ? `Ende ${day(P[0] - 1)}` : gt(P[0]);
    return `<div class="finlg"><span class="mute">${when}</span><span><i class="c"></i>Kontostand <b>${eur(P[1])}</b></span><span><i class="v"></i>Firmenwert <b>${eur(P[2])}</b></span></div>${svg}`;
  }
  function finRows(list, max) {
    return list.map(([k, v]) => { const c = FIN_CAT[k] || ['•', k];
      return `<div class="finrow"><span aria-hidden="true">${c[0]}</span><span>${esc(c[1])}${c[2] ? ' <span class="tag">fix</span>' : ''}</span><b class="${v < 0 ? 'ko' : 'ok'}">${sgn(v)}</b>
        <div class="finbar ${v < 0 ? 'out' : 'in'}"><i style="width:${Math.max(2, (Math.abs(v) / max) * 100)}%"></i></div></div>`; }).join('');
  }
  function finSection(m) {
    const F = ui.fin;
    if (!F || Date.now() - (ui.finAt || 0) > 30000) loadFin();
    if (!F) return '<p class="mute">Lädt …</p>';
    const fx = F.fix, fixIn = fx.wart + fx.ms + (fx.netz || 0) + (fx.ki || 0) + (fx.soft || 0), fixOut = fx.geh + fx.miete + (fx.kibetrieb || 0) + fx.filiale + (fx.posten || 0) + (fx.softRent || 0) + (fx.host || 0) + (fx.rz || 0) + (fx.extras || 0) + (fx.vtb || 0), cover = fixOut ? fixIn / fixOut : 1;
    let h = `<div class="fintiles"><div><span class="mute small">Kontostand</span><b class="${m.cash < 0 ? 'ko' : ''}">${eur(m.cash)}</b></div>
      <div><span class="mute small">Firmenwert</span><b>${eur(m.value)}</b></div>
      <div><span class="mute small">Schnitt pro Tag</span><b class="${m.avgNet < 0 ? 'ko' : m.avgNet > 0 ? 'ok' : ''}">${m.avgNet == null ? '–' : sgn(m.avgNet)}</b></div>
      ${m.loan ? `<div><span class="mute small">Kredit offen</span><b>${eur(m.loan)}</b></div>` : ''}</div>`;
    h += `<div class="card"><div class="row"><b>📈 Verlauf</b><div class="chips" style="margin:0">
      <button class="chip" data-act="finrange" data-v="week" aria-pressed="${ui.finRange !== 'long'}">7 Tage</button>
      <button class="chip" data-act="finrange" data-v="long" aria-pressed="${ui.finRange === 'long'}">60 Tage</button></div></div>
      <div id="finchart">${finChart(F, m)}</div></div>`;
    // Laufende Posten: was jeden Tag sicher rein- und rausgeht
    const fin = [['wart', fx.wart, `${fx.wartN} ${fx.wartN === 1 ? 'Vertrag' : 'Verträge'}`], ['ms', fx.ms, `${fx.msN} ${fx.msN === 1 ? 'Dienst' : 'Dienste'}`]];
    const fout = [['geh', fx.geh, `${fx.gehN} ${fx.gehN === 1 ? 'Person' : 'Leute'}`], ['miete', fx.miete, 'Firmensitz']];
    if (fx.filialeN) fout.push(['miete', fx.filiale, `${fx.filialeN} ${fx.filialeN === 1 ? 'Niederlassung' : 'Niederlassungen'}`]);
    if (fx.postenN) fout.push(['miete', fx.posten, `${fx.postenN} ${fx.postenN === 1 ? 'Stützpunkt' : 'Stützpunkte'}`]);
    if (fx.softRent) fout.push(['miete', fx.softRent, fx.softName || 'Softwarebude']);
    if (fx.netz) fin.push(['netz', fx.netz, `${fx.netzN} ${fx.netzN === 1 ? 'Dorf' : 'Dörfer'}`]);
    if (fx.ki) {
      fin.push(['ki', fx.ki, 'Rechenzentrum']);
      fout.push(['kibetrieb', fx.kibetrieb, 'Strom und Kühlung']);
    }
    if (fx.rz) fout.push(['miete', fx.rz, K.RZ.name]);
    if (fx.extras) fout.push(['miete', fx.extras, 'Campus-Extras']);
    if (fx.vtb) fout.push(['miete', fx.vtb, 'Vertriebsbüro']);
    if (fx.softN) { fin.push(['soft', fx.soft, `${fx.softN} ${fx.softN === 1 ? 'Nutzer' : 'Nutzer'}`]); fout.push(['host', fx.host, `${fx.softN} Nutzer`]); }
    const li = (arr, s) => arr.map(([k, v, n]) => `<div class="finfix"><span>${FIN_CAT[k][0]} ${esc(FIN_CAT[k][1])}<span class="mute small"> · ${esc(n)}</span></span><b class="${s < 0 ? 'ko' : 'ok'}">${s < 0 ? '−' : '+'}${eur(v)}</b></div>`).join('');
    h += `<div class="card"><b>🔁 Feste Posten pro Tag</b>
      <div class="mute small finh">Fixe Einnahmen</div>${li(fin, 1)}<div class="mute small finh">Fixe Ausgaben</div>${li(fout, -1)}
      <div class="finfix sum"><span>Saldo der festen Posten</span><b class="${fixIn - fixOut < 0 ? 'ko' : 'ok'}">${sgn(fixIn - fixOut)} / Tag</b></div>
      <div class="bar" title="Anteil der Fixkosten, den feste Einnahmen decken"><i style="width:${Math.min(100, cover * 100)}%"></i></div>
      <div class="mute small">${cover >= 1 ? '💪 Deine festen Einnahmen tragen die laufenden Kosten. Jedes Projekt ist Gewinn.' : `Feste Einnahmen decken ${Math.round(cover * 100)} % der laufenden Kosten. Den Rest müssen Projekte bringen.`}</div></div>`;
    // Einnahmen und Ausgaben im Zeitraum
    const range = ui.finPer || 7, { sum } = finSums(F, range);
    const fin2 = Object.entries(sum).filter(([k, v]) => k !== 'kred' && k !== 'tilg' && Math.round(v));
    const ins = fin2.filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]), outs = fin2.filter(([, v]) => v < 0).sort((a, b) => a[1] - b[1]);
    const tin = ins.reduce((a, [, v]) => a + v, 0), tout = outs.reduce((a, [, v]) => a + v, 0), max = Math.max(1, ...fin2.map(([, v]) => Math.abs(v)));
    h += `<div class="card"><div class="row"><b>💶 Einnahmen und Ausgaben</b><div class="chips" style="margin:0">
      ${[[1, 'Heute'], [7, '7 Tage'], [30, '30 Tage']].map(([v, n]) => `<button class="chip" data-act="finper" data-v="${v}" aria-pressed="${range === v}">${n}</button>`).join('')}</div></div>
      ${fin2.length ? `<div class="finh mute small">Einnahmen · ${eur(tin)}</div>${finRows(ins, max) || '<div class="mute small">Noch nichts.</div>'}
      <div class="finh mute small">Ausgaben · ${eur(-tout)}</div>${finRows(outs, max) || '<div class="mute small">Noch nichts.</div>'}
      <div class="finfix sum"><span>Ergebnis</span><b class="${tin + tout < 0 ? 'ko' : 'ok'}">${sgn(tin + tout)}</b></div>` : '<p class="mute small">In diesem Zeitraum ist noch nichts gebucht.</p>'}
      ${sum.kred || sum.tilg ? `<div class="mute small" style="margin-top:6px">🏦 Außerdem: ${sum.kred ? `Kredit aufgenommen ${eur(sum.kred)}` : ''}${sum.kred && sum.tilg ? ', ' : ''}${sum.tilg ? `getilgt ${eur(-sum.tilg)}` : ''}. Das zählt nicht als Einnahme oder Ausgabe.</div>` : ''}</div>`;
    return h;
  }
  // Fahren über den Verlauf zeigt die Werte zu diesem Zeitpunkt
  function finHover(e) {
    const s = e.target.closest?.('#finsvg');
    if (!s) { if (ui.finHover != null) { ui.finHover = null; const c = $('finchart'); if (c && ui.fin) c.innerHTML = finChart(ui.fin, me()); } return; }
    const r = s.getBoundingClientRect(), W = +s.dataset.w, L = +s.dataset.l, R = +s.dataset.r, n = +s.dataset.n;
    const fx = ((e.clientX - r.left) / r.width) * W, i = Math.round(((fx - L) / (W - L - R)) * (n - 1));
    const idx = Math.max(0, Math.min(n - 1, i));
    if (idx === ui.finHover) return;
    ui.finHover = idx; $('finchart').innerHTML = finChart(ui.fin, me());
  }
  document.addEventListener('pointermove', finHover);

  // Vertrieb: Auslastung als Balken, darunter die Einstellungen
  const SALES_TASKS = [['visit', '🚗', 'Kunden besuchen', 'jeden Kunden einmal pro Woche'], ['bid', '✍️', 'Angebote schreiben', 'automatisch auf Anfragen'], ['bill', '🧾', 'Rechnungen und Zahlungen', 'Wartung und Managed Services'], ['plan', '🗂️', 'Auftragsplanung', 'Leute auf Projekte verteilen']];
  // Vertriebsbüro: eigene Plätze für den Vertrieb, in Stufen ausbaubar
  function salesOfficeCard(m) {
    const O = m.salesOffice, L = K.SALES_OFFICE, cur = L[O.lvl], nx = L[O.lvl + 1];
    const seats = (n) => (n === 1 ? 'ein Platz' : `${n} Plätze`);
    let h = `<div class="card"><div class="row"><b>🏢 ${cur ? esc(cur.name) : 'Vertriebsbüro'}</b>${cur ? `<span class="tag">Stufe ${O.lvl} von ${L.length - 1}</span>` : ''}</div>`;
    if (cur) h += `<div class="mute small">${esc(cur.text)}</div><div class="small" style="margin-top:4px">${seats(cur.seats)} nur für den Vertrieb, ${O.used} im Vertrieb · Kosten ${eur(cur.rent)} pro Tag</div>
      ${O.used > cur.seats ? '<div class="mute small">Wer keinen Platz im Vertriebsbüro hat, sitzt im normalen Büro.</div>' : ''}`;
    else h += '<div class="mute small">Noch keins. Ein Vertriebsbüro gibt deinem Vertrieb eigene Plätze, damit im Büro Platz für Techniker und Co. bleibt. Außerdem kommen deine Angebote bei Anfragen besser an.</div>';
    if (nx) h += `<div class="row" style="margin-top:8px"><span class="small">${cur ? 'Ausbau' : 'Einrichten'}: <b>${esc(nx.name)}</b>, ${seats(nx.seats)}, ${eur(nx.rent)} pro Tag</span>
      <button class="btn sec small" data-act="salesoffice" ${nx.lvl > m.lvl || m.cash < nx.price ? 'disabled' : ''}>${eur(nx.price)}</button></div>${nx.lvl > m.lvl ? `<div class="mute small">Ab Stufe ${nx.lvl}.</div>` : ''}`;
    return h + '</div>';
  }
  // Richtlinie Einstellen: was das Team schon kostet und warum gerade niemand kommt
  function hireHint(ah) {
    if (!ah) return '';
    const why = {
      full: 'Alle Plätze im Firmensitz sind besetzt. Erst nach einem Ausbau kommt jemand dazu.',
      cash: 'Solange das Konto nicht im Plus ist, stellt die Richtlinie niemanden ein.',
      bridge: 'Solange die Überbrückung der Hausbank läuft, stellt die Richtlinie niemanden ein. Zurückzahlen kannst du sie unter Chefsachen, Hausbank.',
      seats: 'Für die passenden Bewerber ist gerade kein Platz frei.',
      none: 'Gerade bewirbt sich niemand in den gewählten Rollen.',
      budget: `Die Grenze ist erreicht: Mit dem günstigsten passenden Bewerber wären es ${eur(ah.need)} pro Tag. Erhöhe die Grenze, wenn die Richtlinie weiter einstellen soll.`,
    }[ah.why];
    return `<div class="mute small">Dein Team kostet jetzt ${eur(ah.pay)} pro Tag, die Grenze zählt alle Gehälter zusammen.</div>${why ? `<div class="${ah.why === 'budget' ? 'ko' : 'mute'} small">${why}</div>` : ''}`;
  }
  function salesSection(m, areas) {
    const p = m.pol, sl = m.salesLoad, hrs = (v) => (v < 1 && v > 0 ? 'unter 1 Std.' : `${Math.round(v)} Std.`);
    let h = '';
    if (!sl) h += '<div class="card"><div class="mute small">Dafür brauchst du jemanden mit der Rolle Vertrieb (Bereich Team, Bewerber). Der Vertrieb besucht deine Kunden, bietet Managed Services an, bietet für dich auf Anfragen und hält Rechnungen und Auftragsplanung in Ordnung. Hier siehst du dann, wie ausgelastet er ist.</div></div>';
    else {
      const r = sl.need / Math.max(1, sl.have), pct = Math.round(Math.min(1, r) * 100), done = Math.round(Math.min(1, sl.have / Math.max(0.1, sl.need)) * 100);
      const max = Math.max(1, ...Object.values(sl.tasks));
      const say = !sl.have ? '🤒 Gerade ist niemand aus dem Vertrieb da. Die Arbeit bleibt liegen, bis jemand zurück ist.'
        : r > 1 ? `🔥 Überlastet: Dein Vertrieb schafft etwa ${done} % der Arbeit. Büroarbeit geht vor, deshalb werden deine Kunden seltener besucht. Eine weitere Person im Vertrieb würde helfen.`
        : r > 0.75 ? '💪 Gut ausgelastet. Dein Vertrieb schafft alles, viel Luft ist aber nicht mehr.'
        : r > 0.35 ? '✅ Dein Vertrieb schafft alles und hat noch Luft für mehr Kunden.'
        : '☕ Viel Luft: Dein Vertrieb könnte deutlich mehr Kunden betreuen.';
      h += `<div class="card"><div class="row"><b>📊 Auslastung</b><span class="tag${r > 1 ? ' hot' : ''}">${r > 1 ? 'überlastet' : `${pct} %`}</span></div>
        <div class="bar${r > 1 ? ' over' : ''}" title="So viel der möglichen Arbeitszeit braucht der Vertrieb"><i style="width:${Math.max(2, pct)}%"></i></div>
        <div class="mute small">Arbeit ca. ${hrs(sl.need)} pro Tag · ${sl.team === 1 ? 'eine Person schafft' : `${sl.team} Leute schaffen`} ${hrs(sl.have)}${sl.away ? ` (${sl.away} gerade nicht da)` : ''}</div>
        <div class="small" style="margin-top:6px">${say}</div>
        ${SALES_TASKS.map(([k, ic, n, sub]) => `<div class="finrow"><span aria-hidden="true">${ic}</span><span>${n}<span class="mute small"> · ${sub}</span></span><b>${hrs(sl.tasks[k])}</b>
          <div class="finbar in"><i style="width:${Math.max(2, (sl.tasks[k] / max) * 100)}%"></i></div></div>`).join('')}
        ${sl.salesOff ? '<div class="mute small" style="margin-top:6px">Kundenbesuche sind unten ausgeschaltet.</div>' : sl.deskBusy ? '<div class="mute small" style="margin-top:6px">Dein Servicedesk ist ausgelastet, deshalb besucht der Vertrieb deine Kunden gerade nicht.</div>' : ''}
        <div class="mute small" style="margin-top:6px">Letzte 7 Tage: ${sl.week.visits} ${sl.week.visits === 1 ? 'Besuch' : 'Besuche'}, ${sl.week.offers} Managed-Services-Angebote, ${sl.week.bids} Angebote auf Anfragen.</div></div>`;
    }
    h += salesOfficeCard(m);
    const seller = !!sl;
    h += `<div class="card"><b>⚙️ Was der Vertrieb tut</b>
        <label class="sw"><input type="checkbox" data-pol="sales" ${p.sales !== false ? 'checked' : ''} ${seller ? '' : 'disabled'}> Kunden besuchen und Managed Services anbieten</label>
        ${seller && p.sales !== false ? `<div class="bidrow"><input type="range" min="60" max="160" step="5" value="${p.msPct ?? 100}" data-pol="msPct" aria-label="Preis für Managed Services"><output id="polmspct">${p.msPct ?? 100} % vom üblichen Preis</output></div>
        <label class="sw"><input type="checkbox" data-pol="salesFee" ${p.salesFee !== false ? 'checked' : ''}> Wartungspreise beim Besuch anpassen</label>
        <div class="mute small">Findet ein Kunde die Wartung zu teuer, senkt der Vertrieb auf den üblichen Preis. Ist sie viel zu günstig, hebt er sie behutsam an.</div>
        <label class="sw"><input type="checkbox" data-pol="salesRivals" ${p.salesRivals !== false ? 'checked' : ''}> Auch unzufriedene Kunden der Konkurrenz besuchen</label>
        <div class="mute small">Jeder Kunde höchstens einmal pro Woche. Ist dein Servicedesk ausgelastet, verkauft der Vertrieb deinen Kunden nichts Neues.</div>` : ''}
        <label class="sw" style="margin-top:8px"><input type="checkbox" data-pol="autoBid" ${p.autoBid ? 'checked' : ''} ${seller ? '' : 'disabled'}> Automatisch auf Aufträge bieten</label>
        ${seller && p.autoBid ? `<div class="bidrow"><input type="range" min="60" max="120" step="5" value="${p.pct}" data-pol="pct" aria-label="Preis für automatische Angebote"><output id="polpct">${p.pct} % vom Budget</output></div>
        <label class="sw"><input type="checkbox" data-pol="onlyFree" ${p.onlyFree ? 'checked' : ''}> Nur, wenn ein passender Mitarbeiter frei ist</label>
        <label class="field">Nur bis zu diesem Budget (€). Mit Stufe ${m.lvl} höchstens ${eur(m.autoBidMax)}, größere Aufträge sind Chefsache.<input type="number" min="0" step="500" value="${m.autoBidCap}" data-pol="maxBudget"></label>
        <div class="mute small">Nur in diesen Bereichen (nichts gewählt = alle):</div>
        ${chipsFor('areas', areas, (a) => `${K.AREAS[a].icon} ${K.AREAS[a].name}`, p.areas || [])}` : ''}
      </div>`;
    return h;
  }

  function pFirm() {
    const m = me(), p = m.pol, taken = S.firms.filter((f) => !f.mine).map((f) => f.color);
    // Bereiche, in denen es auf der aktuellen Stufe schon etwas gibt
    const areas = Object.keys(K.AREAS).filter((a) => K.AREAS[a].services.some((s) => K.SERVICES[s] && K.SERVICES[s].lvl <= m.lvl));
    let h = `<div class="card"><div class="row"><h3>${esc(m.name)}</h3><span class="tag hot">Stufe ${m.lvl} · ${K.LEVELS[m.lvl].name}</span></div>
      <div class="mute small">Firmenwert ${eur(m.value)} · ${m.done} Projekte fertig · Umsatz ${eur(m.earned)}</div>
      ${rivalLine(S.firms.find((f) => f.mine) || {})}
      ${m.lvl < K.LEVELS.length - 1 ? `<div class="small" style="margin-top:8px">🎯 Nächste Stufe ${m.lvl + 1}${K.LEVELS[m.lvl + 1].name !== K.LEVELS[m.lvl].name ? ` (${K.LEVELS[m.lvl + 1].name})` : ''}: ${levelProgress(m)}${levelNote(m)}</div>` : ''}
      <button class="btn sec small" style="margin-top:8px" data-act="levelpath" aria-expanded="${!!ui.levelPath}">ℹ️ ${ui.levelPath ? 'Weg zuklappen' : 'Alle Stufen und was sie bringen'}</button>
      ${ui.levelPath ? levelPath(m) : ''}
      ${now() < m.protectedUntil ? `<div class="ok small">🛡️ Neu in der Stadt: Bis ${gt(m.protectedUntil)} kann dir niemand Kunden abwerben.</div>` : ''}
      ${m.negSince != null ? '<div class="ko small"><b>Notverwaltung:</b> Dein Konto ist im Minus und die Bank gibt nichts mehr. Alle 24 Spielstunden geht ein Mitarbeiter, bis wieder Geld da ist.</div>' : ''}
    </div>`;
    { const mf = S.firms.find((f) => f.mine); if (mf?.chron?.length) h += sec('chron', '📜 Firmenchronik', `<p class="mute small" style="margin-top:0">Die wichtigsten Momente deiner Firma. Die anderen sehen sie in deinem Firmenprofil.</p>${chronList(mf)}`); }
    if (S.year?.years?.length) h += sec('years', '📜 Jahresberichte', S.year.years.map((y) => yearReport(y, false)).join(''), false, S.year.cups ? '🏆'.repeat(Math.min(5, S.year.cups)) : '');
    h += sec('fin', '📊 Finanzen', ui.secs.fin ? finSection(m) : '', false, m.avgNet == null ? '' : `${sgn(m.avgNet)} pro Tag`);
    if (K.SPECS) h += sec('spec', '🎯 Spezialisierung', specSection(m), false, m.spec ? `${K.SPECS[m.spec]?.icon || ''} ${K.SPECS[m.spec]?.name || ''}` : m.lvl >= K.SPEC.lvl ? '!' : `ab Stufe ${K.SPEC.lvl}`);
    h += sec('hq', '🏠 Firmensitz und Ausbau', hqSection(m), false, m.build ? 'im Bau' : '');
    if (m.rz?.site) {
      const s = m.rz.site;
      h += sec('site', '🗄️ Rechenzentrum', sitePanel(m), false, s.outage ? 'Störung!' : s.build ? 'Reserve im Bau' : s.mirror ? 'Abgesichert' : 'Online');
    }
    if (m.rz?.lab && K.LAB) {
      const p = m.rz.lab.project;
      h += sec('lab', '🗄️ KI-Labor', labPanel(m), false, m.rz.site?.outage ? 'Offline' : p?.event ? 'Entscheidung!' : p?.ready ? 'Modell fertig!' : m.rz.lab.customers.incident ? 'Kundenanfrage!' : p ? Math.floor(p.progress * 100) + ' %' : 'GPU-Stufe ' + m.rz.ai.current.level);
    }
    const seller = m.staff.some((e) => e.role === 'sales'), sl = m.salesLoad;
    h += sec('sales', '💼 Vertrieb', salesSection(m, areas), false, !seller ? 'niemand' : sl.need > sl.have ? 'überlastet' : `${Math.round((sl.need / Math.max(1, sl.have)) * 100)} % ausgelastet`);
    const soft = !!(m.soft?.prod || m.soft?.prod2), on = [p.autoAssign, soft && p.autoSoft, p.autoHire].filter(Boolean).length;
    h += sec('pol', '🤖 Richtlinien (Automatik)', `<p class="mute small" style="margin-top:0">Richtlinien erledigen Routine, auch wenn du nicht da bist. Alles, was sie tun, steht unter „Neues“ (🤖). Große Aufträge, Ausbau, Abwerben, Schulungen, Kündigungen und Chefsachen bleiben deine Sache. Automatisch bieten und Kundenbesuche stellst du unter Vertrieb ein.</p>
      <div class="card"><label class="sw"><input type="checkbox" data-pol="autoAssign" ${p.autoAssign ? 'checked' : ''}> Freie Leute automatisch auf Kundenprojekte verteilen</label>${soft ? softPol(p) : ''}</div>
      <div class="card"><label class="sw"><input type="checkbox" data-pol="autoHire" ${p.autoHire ? 'checked' : ''}> Automatisch Bewerber einstellen</label>
        ${p.autoHire ? `<label class="field">Höchstens so viel Gehalt pro Tag insgesamt (€)<input type="number" min="0" step="50" value="${p.maxPayroll}" data-pol="maxPayroll"></label>
        ${hireHint(m.autoHire)}
        <div class="mute small">Nur diese Rollen (nichts gewählt = alle), die Besten zuerst:</div>
        ${chipsFor('hireRoles', Object.keys(K.ROLES), (r) => K.ROLES[r], p.hireRoles || [])}` : ''}
      </div>`, false, on ? `${on} an` : 'aus');
    const built = Object.keys(m.rooms).length;
    h += sec('rooms', '🛋️ Räume', Object.entries(K.ROOMS).map(([k, r]) => `<div class="card"><div class="row"><b>${esc(r.name)}</b>${m.rooms[k] ? '<span class="tag ok">✓ gebaut</span>' : `<span>${eur(r.price)}</span>`}</div>
      <div class="mute small">${esc(r.text)}${r.lvl > m.lvl ? ` Ab Stufe ${r.lvl}.` : ''}</div>
      ${m.rooms[k] ? '' : `<button class="btn sec small" style="margin-top:6px" data-act="room" data-r="${k}" ${r.lvl > m.lvl || m.cash < r.price ? 'disabled' : ''}>Bauen</button>`}</div>`).join(''), false, `${built} von ${Object.keys(K.ROOMS).length}`);
    { const fc = Object.values(m.fcerts || {}); h += sec('iso', '📜 Firmenzertifikate', fcertSection(m), false, `${fc.filter((x) => x.active).length} von ${fc.length}`); }
    h += sec('badges', '🏅 Abzeichen und Titel', badgeSection(), false, `${S.awards?.mine?.badges.length || 0} von ${S.awards?.badges.length || 0}`);
    const mf = S.firms.find((f) => f.mine) || {}, lg = window.BCLogos?.norm(mf.logo) || { sym: 'chip', shape: 'circle' };
    h += sec('look', '🎨 Profil: Logo, Farbe, Slogan', `<div class="profprev">${logoSvg({ logo: lg, color: m.color }, 56)}<div><b style="color:${m.color}">${esc(m.name)}</b><div class="mute small">${mf.slogan ? `„${esc(mf.slogan)}“` : 'Noch kein Slogan'}</div></div></div>
      ${window.BCLogos ? `<div class="mute small" style="margin-top:10px">Eigenes Logo:</div>
      ${!logoOn ? '<div class="mute small" style="margin-top:4px">Eigene Logos sind auf diesem Server gerade abgeschaltet. Deine Firma zeigt so lange ihr Symbol.</div>' : `<div class="row" style="justify-content:flex-start;gap:8px;margin-top:6px;flex-wrap:wrap">
        <label class="btn sec small logoup">📤 ${lg.img ? 'Anderes Bild' : 'Bild hochladen'}<input type="file" id="logofile" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"></label>
        ${lg.img ? '<button class="btn sec small" data-act="logo-remove">✕ Eigenes Logo entfernen</button>' : ''}
      </div>
      <div class="mute small" style="margin-top:4px">PNG, JPG, WebP oder SVG, am besten quadratisch mit durchsichtigem Hintergrund. Die gewählte Form rahmt das Bild ein. Breite Logos stehen auf der Karte ohne Rahmen neben dem Namen. Bitte nur Logos, die du verwenden darfst: Die Verwaltung kann unpassende Bilder entfernen.</div>`}
      <div class="mute small" style="margin-top:10px">${lg.img ? 'Oder ein Symbol statt des Bildes:' : 'Symbol:'}</div>
      <div class="logopick">${window.BCLogos.SYMBOLS.map((k) => `<button data-act="logo-sym" data-v="${k}" aria-pressed="${!lg.img && lg.sym === k}" title="${esc(window.BCLogos.NAMES[k])}" aria-label="Symbol ${esc(window.BCLogos.NAMES[k])}">${window.BCLogos.svg({ sym: k, shape: lg.shape }, m.color, 34)}</button>`).join('')}</div>
      <div class="mute small" style="margin-top:8px">Form:</div>
      <div class="chips">${window.BCLogos.SHAPES.map((k) => `<button class="chip" data-act="logo-shape" data-v="${k}" aria-pressed="${lg.shape === k}">${esc(window.BCLogos.SHAPE_NAMES[k])}</button>`).join('')}</div>` : ''}
      <label class="field" style="margin-top:10px">Slogan (steht auf der Karte, wenn man über deine Firma fährt)<input type="text" maxlength="${K.SLOGAN_MAX || 40}" value="${esc(mf.slogan || '')}" id="slogan" placeholder="z. B. IT, die einfach läuft"></label>
      <button class="btn sec small" data-act="slogan">Slogan speichern</button>
      <label class="field" style="margin-top:14px">Firmenname<input type="text" maxlength="28" value="${esc(m.name)}" id="firmname"></label>
      <button class="btn sec small" data-act="rename">Namen speichern</button>
      <div class="mute small" style="margin-top:10px">Firmenfarbe auf der Karte:</div>
      <div class="colors">${K.FIRM_COLORS.map((c) => `<button style="background:${c}" data-act="color" data-c="${c}" aria-label="Farbe ${c}" aria-pressed="${m.color === c}" ${taken.includes(c) ? 'disabled title="schon vergeben"' : ''}></button>`).join('')}</div>`);
    return h;
  }

  /* ---------- Erfolge ---------- */
  function badgeSection() {
    const A = S.awards; if (!A) return '<p class="mute">Lädt …</p>';
    const got = new Map((A.mine?.badges || []).map((b) => [b.id, b.t]));
    const titles = Object.entries(A.mine?.titles || {}).filter(([, n]) => n > 0);
    let h = titles.length ? `<div class="card"><b>Deine Wochentitel</b><div class="chips" style="margin-top:6px">${titles.map(([id, n]) => { const T = titleOf(id); return T ? `<span class="chip" title="${esc(T.text)}">${T.icon} ${esc(T.name)}${n > 1 ? ` ×${n}` : ''}</span>` : ''; }).join('')}</div></div>` : '';
    h += `<p class="mute small">Abzeichen gibt es für Meilensteine. Graue hast du noch nicht, da steht dran, was fehlt.</p><div class="badges">`;
    h += [...A.badges].sort((a, b) => (got.has(b.id) ? 1 : 0) - (got.has(a.id) ? 1 : 0)).map((b) => { const t = got.get(b.id); return `<div class="bdg${t != null ? ' got' : ''}" title="${esc(b.text)}"><span class="bi" aria-hidden="true">${b.icon}</span><b>${esc(b.name)}</b><span class="small mute">${t != null ? `seit ${gt(t)}` : esc(b.text)}</span></div>`; }).join('');
    return h + '</div>';
  }
  function titleRace() {
    const A = S.awards; if (!A) return '';
    const left = A.weekEnd - now();
    let h = `<div class="card"><div class="row"><b>🏆 Titel der Woche ${A.week}</b><span class="tag">noch ${dur(left)}</span></div>
      <div class="mute small">Am Ende der Woche bekommt jeweils die beste Firma den Titel. Jede Firma kann höchstens zwei Titel pro Woche holen.</div><div class="race">`;
    h += A.titles.map((T) => { const r = A.race.find((x) => x.id === T.id) || {}; const L = r.leader;
      return `<div class="rr"><span class="bi" aria-hidden="true">${T.icon}</span><div><b>${esc(T.name)}</b><div class="small">${L ? `<span style="color:${L.color};font-weight:800">${esc(L.name)}</span> liegt ${esc(L.how)}` : '<span class="mute">Noch ist alles offen.</span>'}</div>${r.me ? `<div class="small ok">${esc(r.me)}</div>` : ''}</div></div>`; }).join('');
    h += '</div></div>';
    if (A.current?.length) h += `<div class="card"><b>Titel der letzten Woche</b><div class="small" style="margin-top:4px">${A.current.map((c) => { const T = titleOf(c.id); return `${T?.icon || ''} ${esc(T?.name || '')}: <b style="color:${c.color}">${esc(c.name)}</b>`; }).join('<br>')}</div></div>`;
    return h;
  }

  /* ---------- Rangliste ---------- */
  function pRank() {
    const list = S.firms.filter((f) => !f.test || f.mine); // Testfirmen spielen außer Konkurrenz
    const mx = Math.max(1, ...list.map((f) => f.value));
    let h = `<p class="intro">${TAB.rank[3]} Tippe eine Firma an, um sie auf der Karte anzusehen.</p>`;
    h += titleRace();
    let place = 0;
    h += list.map((f) => { const i = f.test ? -1 : place++; return `<div class="firm" data-act="pickfirm" data-f="${f.id}" style="cursor:pointer${f.mine ? ';background:var(--soft);border-radius:14px;padding-inline:6px' : ''}"><span class="place" style="background:${f.color}" ${f.test ? 'title="Testfirma, außer Konkurrenz"' : ''}>${f.test ? '🧪' : i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</span>
      <div><b>${logoBadge(f, 18)} ${esc(f.name)}${f.mine ? ' (du)' : ''}</b>${(f.titles || []).map((id) => `<span title="${esc(titleOf(id)?.name || '')}"> ${titleIcon(id) || ''}</span>`).join('')}<div class="mute small">${f.bot ? 'Computer' : esc(f.owner)} · Stufe ${f.lvl} · ${f.contracts} Verträge · 🏅 ${f.badgeCount || 0}</div>
      <div class="bar" style="height:6px;margin:4px 0 0"><i style="width:${Math.max(2, (f.value / mx) * 100)}%;background:${f.color}"></i></div></div><b>${eur(f.value)}</b></div>`; }).join('');
    h += '<p class="note">Firmenwert = Kontostand − Kredite + anteiliger Wert von Gebäuden, Räumen, Software und RZ-Technik + 20 × Ruf + 30 × Wartungseinnahmen pro Tag.</p>';
    let hist;
    if (!ui.history) { loadHistory(); hist = '<p class="mute">Lädt …</p>'; }
    else if (!ui.history.length) hist = '<p class="mute">Noch keine beendete Welt. Setzt der Admin die Welt zurück, landet der Endstand hier.</p>';
    else hist = ui.history.map((w) => `<div class="card"><b>Welt ${w.generation}</b> <span class="mute small">beendet ${new Date(w.ended_at).toLocaleDateString('de-DE')}</span>
      <div class="small">${w.ranking.filter((f) => !f.bot).slice(0, 3).map((f, i) => `${['🥇', '🥈', '🥉'][i]} ${esc(f.name)} (${esc(f.owner)}) ${eur(f.value)}`).join('<br>')}</div></div>`).join('');
    const wk = S.awards?.hist || [];
    const weeks = wk.length ? wk.map((w) => `<div class="card"><b>Woche ${w.week}</b><div class="small">${w.titles.map((c) => { const T = titleOf(c.id); return `${T?.icon || ''} ${esc(T?.name || '')}: <span style="color:${c.color};font-weight:800">${esc(c.name)}</span>`; }).join('<br>') || '<span class="mute">Diesmal kein Titel vergeben.</span>'}</div></div>`).join('') : '<p class="mute">Die erste Woche läuft noch.</p>';
    return h + `<div style="margin-top:14px">${sec('weeks', '📅 Frühere Wochentitel', weeks)}${sec('hall', '🏛️ Ruhmeshalle', hist)}</div>`;
  }
  // Info-Karte zu einer Firma (für die Karte)
  // Erzrivale: wer wem am häufigsten Aufträge wegschnappt
  function rivalLine(sf) {
    const m = me(), mine = S.firms.find((f) => f.mine);
    if (sf.mine) { const r = sf.rival != null && firm(sf.rival); return r ? `<div class="small" style="margin-top:4px">⚔️ Dein Erzrivale: <b style="color:${r.color}">${esc(r.name)}</b></div>` : ''; }
    if (mine && mine.rival === sf.id) return '<div class="small ko" style="margin-top:4px">⚔️ Dein Erzrivale. Schnappt dir am häufigsten Aufträge weg.</div>';
    if (m && sf.rival === m.id) return '<div class="small" style="margin-top:4px">⚔️ Hält dich für den Erzrivalen.</div>';
    const r = sf.rival != null && firm(sf.rival);
    return r ? `<div class="mute small" style="margin-top:4px">⚔️ Erzrivale: ${esc(r.name)}</div>` : '';
  }
  // Firmenchronik: Meilensteine als kleiner Zeitstrahl, neueste oben
  function chronList(sf, max = 12) {
    const list = (sf.chron || []).slice(-max).reverse();
    if (!list.length) return '';
    return `<ol class="chron">${list.map((c) => `<li><span class="ci" aria-hidden="true">${c.icon}</span><span><span class="mute small">${gt(c.t)}</span><br>${esc(c.text)}</span></li>`).join('')}</ol>`;
  }
  function firmCard(sf) {
    const held = S.customers.filter((c) => c.holder === sf.id);
    return `<div class="card"><div class="row" style="padding-right:36px"><h3 style="color:${sf.color};display:flex;align-items:center;gap:8px">${logoSvg(sf, 28)}${esc(sf.name)}${sf.mine ? ' (du)' : ''}</h3><span class="tag">${sf.bot ? 'Computer' : esc(sf.owner)}</span></div>
      ${sf.slogan ? `<div class="small" style="font-style:italic">„${esc(sf.slogan)}“</div>` : ''}
      ${rivalLine(sf)}
      ${(sf.titles || []).length ? `<div class="small" style="margin-top:4px">${sf.titles.map((id) => `${titleIcon(id) || ''} ${esc(titleOf(id)?.name || '')}`).join(' · ')}</div>` : ''}
      <div class="mute small">${sf.cups ? `🏆 ${sf.cups === 1 ? 'Ein Jahrespokal' : `${sf.cups} Jahrespokale`} · ` : ''}🏅 ${sf.badgeCount || 0} Abzeichen${sf.titleTotal ? ` · ${sf.titleTotal} Wochentitel insgesamt` : ''}</div>
      ${sf.spec && K.SPECS?.[sf.spec] ? `<div class="small" style="margin-top:4px">${K.SPECS[sf.spec].icon} Spezialisiert: <b>${esc(K.SPECS[sf.spec].name)}</b></div>` : ''}
      <div class="small" style="margin-top:4px">Stufe ${sf.lvl} · ${esc(K.LEVELS[sf.lvl].name)} · ${esc(K.BUILDINGS[sf.stage].name)}${sf.construction ? ` (baut gerade ${esc(K.BUILDINGS[sf.construction.stage].name)})` : ''}</div>
      <div class="mute small">${sf.staff} Mitarbeiter · ${sf.contracts} Wartungsverträge · Firmenwert ${eur(sf.value)}</div>
      ${sf.rooms.length ? `<div class="mute small">Ausstattung: ${sf.rooms.map((r) => esc(K.ROOMS[r].name)).join(', ')}</div>` : ''}
      ${held.length ? `<div class="mute small" style="margin-top:4px">Betreut: ${held.map((c) => esc(c.name)).join(', ')}</div>` : ''}
      ${[sf.prod, sf.prod2].filter(Boolean).map((p) => `<div class="small" style="margin-top:6px">${p.icon} Eigenes Produkt: <b>${esc(p.name)}</b> ${esc(p.ver)} · ${p.users} Nutzer${p.stars != null ? ` · ${starTxt(p.stars)}` : ''}${p.feats ? ` · ${p.feats} Funktionen` : ''}</div>
        ${(p.revs || []).map((r) => `<div class="small mute">„${esc(r.text)}“ (${'★'.repeat(r.s)}, ${esc(r.c)})</div>`).join('')}`).join('')}
      ${(sf.chron || []).length > 1 && !sf.mine ? `<details class="sec" data-sec="fchron" style="margin-top:8px"${ui.secs.fchron ? ' open' : ''}><summary>📜 Firmenchronik</summary><div class="in">${chronList(sf, 8)}</div></details>` : ''}
      ${hackBox(sf)}
      ${sf.mine ? '<button class="btn small sec" style="margin-top:10px" data-act="tab" data-k="firm">Zur Firma</button>' : ''}</div>`;
  }
  // Hackerangriff auf eine andere Firma: zugeklappt, erst ab der nötigen Stufe sichtbar
  function hackBox(sf) {
    const m = me();
    if (!sf.hack || !m || !K.HACKS || m.lvl < K.HACK.lvl) return '';
    const blocked = sf.hack.block;
    const rows = blocked ? `<p class="small mute">${esc(blocked)}</p>` : Object.entries(K.HACKS).map(([k,h]) =>
      `<button class="raid-choice" data-act="hack" data-f="${sf.id}" data-k="${k}" ${m.cash < h.cost || m.lvl < h.lvl ? 'disabled' : ''}>
        <span>${h.icon}</span><span>${esc(h.name)}<small>${m.lvl < h.lvl ? `Ab Stufe ${h.lvl}. ` : ''}${esc(h.text)}</small></span><b>${eur(h.cost)} ›</b>
      </button>`).join('');
    return `<details class="sec" data-sec="hack" style="margin-top:10px"${ui.secs.hack ? ' open' : ''}>
      <summary>🕶️ Angreifen</summary><div class="in">
      ${sf.hack.guard ? `<div class="small mute">Abwehr · ${esc(sf.hack.guard)}</div>` : ''}${rows}
      ${blocked ? '' : '<small class="mute">Wähle ein Ziel. Du bestätigst die Kosten im nächsten Schritt.</small>'}
      </div></details>`;
  }
  async function loadHistory() {
    try { ui.history = (await api('/api/history')).history; } catch { ui.history = []; }
    if (ui.tab === 'rank') renderAll(true);
  }

  /* ---------- Bericht ---------- */
  const logLine = (l) => `<p class="${l.kind}"><time>${gt(l.t)}</time>${l.kind === 'auto' ? '🤖 ' : l.kind === 'ask' ? '🔔 ' : l.kind === 'fun' ? '😄 ' : ''}${esc(l.text)}</p>`;
  // Stadtmeldung mit Emoji-Reaktionen der Firmen
  function cityLine(l) {
    const rs = l.r || [], open = ui.reactOpen === l.id;
    const chips = rs.map((r) => `<button class="rx${r.me ? ' me' : ''}" data-act="react" data-id="${l.id}" data-v="${esc(r.e)}" aria-pressed="${r.me}" title="${esc(r.who.join(', '))}">${esc(r.e)} ${r.n}</button>`).join('');
    const pick = open ? (K.REACTIONS || []).map((e) => `<button class="rx" data-act="react" data-id="${l.id}" data-v="${esc(e)}">${esc(e)}</button>`).join('') : '';
    return `<p><time>${gt(l.t)}</time>${esc(l.text)}${l.id != null ? `<span class="rxs">${chips}${pick}<button class="rx add" data-act="react-pick" data-id="${l.id}" aria-expanded="${open}" aria-label="Reagieren">${open ? '✕' : '☺+'}</button></span>` : ''}</p>`;
  }
  // Wochenbericht: Kurzfassung der letzten Spielwoche, oben unter „Neues“, bis die nächste Woche endet
  function weekCard(m) {
    const R = m.weekRep;
    if (!R) return '';
    const pl = (k, one, many) => `${k} ${k === 1 ? one : many}`, d = (v) => (v > 0 ? ` (+${v})` : v < 0 ? ` (−${-v})` : '');
    const lines = [
      `💶 Umsatz ${eur(Math.max(0, R.earned))} · Konto diese Woche ${sgn(R.cash)}`,
      R.won || R.lost ? `📋 ${pl(R.won, 'Anfrage', 'Anfragen')} gewonnen, ${R.lost} verloren` : '📋 Keine Anfragen entschieden',
      R.done ? `✅ ${pl(R.done, 'Projekt', 'Projekte')} fertig` : '',
      `🤝 ${pl(R.contracts, 'Wartungskunde', 'Wartungskunden')}${d(R.dContracts)} · 👥 ${pl(R.staff, 'Person', 'Leute')} im Team${d(R.dStaff)}`,
      R.rep ? `⭐ Ruf ${R.rep > 0 ? '+' : '−'}${Math.abs(R.rep)}` : '',
      ...R.titles.map((id) => `🏆 Wochentitel: ${titleIcon(id) || ''} ${esc(titleOf(id)?.name || '')}`),
    ].filter(Boolean);
    return sec('week', `📅 Deine Woche ${R.week}`, lines.map((l) => `<div class="small">${l}</div>`).join(''), true, R.cash >= 0 ? sgn(R.cash) : `<span class="ko">${sgn(R.cash)}</span>`);
  }
  // Stadtzeitung: Ausgaben der letzten Spieltage, die neueste zuerst. „neu“, bis man die neueste Ausgabe gesehen hat.
  const paperSeen = () => { try { return Number(localStorage.getItem('bc.paperSeen')) || 0; } catch { return 0; } };
  const paperFresh = () => { const E = S.papers?.[0]; return !!E && E.no > paperSeen() && E.no > 1; };
  function paperView() {
    const P = S.papers || [], PK = K.PAPER || { name: 'Stadtzeitung', rubrics: {} };
    if (!P.length) return empty('📰', `Die erste Ausgabe vom ${esc(PK.name)} erscheint nach dem nächsten Tageswechsel.`);
    const i = Math.min(Math.max(ui.paperIdx || 0, 0), P.length - 1), E = P[i];
    if (i === 0 && E.no > paperSeen()) { try { localStorage.setItem('bc.paperSeen', String(E.no)); } catch { /* egal */ } }
    const rub = (r) => esc(PK.rubrics[r] || '');
    const groups = Object.keys(PK.rubrics).map((r) => [r, E.items.filter((x) => x.r === r)]).filter(([, l]) => l.length);
    const L = E.lage, lage = [
      L.event ? `⚡ ${esc(L.event.name)}` : '☕ Kein besonderes Ereignis',
      ...L.seasons.map((x) => `${x.icon} ${esc(x.name)}`),
      `📋 ${L.tenders === 1 ? 'Eine offene Anfrage' : `${L.tenders} offene Anfragen`} · 🏢 ${L.firms} Firmen`,
    ];
    return `<div class="paper"><div class="mast"><b>📰 ${esc(PK.name)}</b><span class="mute small">Ausgabe ${E.no} · ${gday(E.d * 24)}</span></div>
      <div class="row" style="margin:4px 0 10px">${i + 1 < P.length ? `<button class="linkbtn small" data-act="paper" data-v="${i + 1}">‹ Ältere Ausgabe</button>` : '<span></span>'}
        ${i > 0 ? `<button class="linkbtn small" data-act="paper" data-v="${i - 1}">Neuere Ausgabe ›</button>` : '<span></span>'}</div>
      ${E.top ? `<div class="mute small">${rub(E.top.r)}</div><h3 class="head">${esc(E.top.text)}</h3>` : '<h3 class="head">Ein ruhiger Tag in Funkelfurt.</h3><p class="small mute">Keine besonderen Vorkommnisse. Die Kaffeemaschinen der Stadt laufen trotzdem auf Hochtouren.</p>'}
      ${groups.map(([r, l]) => `<div class="rub">${rub(r)}</div>${l.map((x) => `<p class="small">${esc(x.text)}</p>`).join('')}`).join('')}
      ${E.more ? `<p class="mute small">Dazu ${E.more === 1 ? 'eine kleinere Meldung' : `${E.more} kleinere Meldungen`} unter 🏙️ Stadt.</p>` : ''}
      <div class="card small lage"><b>Lage in der Stadt</b>${lage.map((x) => `<div>${x}</div>`).join('')}</div></div>`;
  }
  function pLog() {
    const m = me();
    const f = ui.logFilter || 'all';
    const list = m.log.filter((l) => f === 'all' || (f === 'auto' ? l.kind === 'auto' : l.kind !== 'auto'));
    const fresh = paperFresh();
    return (f === 'paper' ? '' : weekCard(m)) + `<div class="chips" style="margin-bottom:12px">${[['all', 'Alles'], ['manual', 'Ohne Automatik'], ['auto', '🤖 Automatik'], ['city', '🏙️ Stadt'], ['paper', `📰 Zeitung${fresh ? ' <span class="tag ok">neu</span>' : ''}`]].map(([k, n]) => `<button class="chip" data-act="logfilter" data-k="${k}" aria-pressed="${f === k}">${n}</button>`).join('')}</div>
      ${f === 'paper' ? paperView() : `<div class="log">${f === 'city' ? S.worldLog.map(cityLine).join('') : list.map(logLine).join('')}</div>`}`;
  }

  /* ---------- Fenster ---------- */
  function showModal(html, wide) { $('modalc').innerHTML = html; $('modalc').classList.remove('testwin'); $('modalc').classList.toggle('relwin', !!wide); $('modal').hidden = false; }
  // Kurzfassung nach längerer Abwesenheit: kleine Karte statt großem Fenster, Details stehen unter „Neues“
  function awayCard() {
    const r = ui.away;
    if (!r) return '';
    const u = r.sum || {}, pl = (k, one, many) => `${k} ${k === 1 ? one : many}`, lines = [];
    lines.push(`💶 Kontostand ${r.cash >= 0 ? '+' : '−'}${eur(Math.abs(r.cash))}${Math.round(r.rep) ? `, Ruf ${r.rep > 0 ? '+' : '−'}${Math.abs(Math.round(r.rep))}` : ''}`);
    if (u.won || u.lost) lines.push(`📋 ${u.won ? [pl(u.won, 'Anfrage gewonnen', 'Anfragen gewonnen'), u.lost && `${u.lost} verloren`].filter(Boolean).join(', ') : pl(u.lost, 'Anfrage verloren', 'Anfragen verloren')}`);
    if (u.done) lines.push(`✅ ${pl(u.done, 'Projekt fertig', 'Projekte fertig')}`);
    if (u.newC || u.lostC) lines.push(`🤝 ${[u.newC && pl(u.newC, 'neuer Wartungskunde', 'neue Wartungskunden'), u.lostC && pl(u.lostC, 'Kunde gekündigt', 'Kunden gekündigt')].filter(Boolean).join(', ')}`);
    if (u.badges) lines.push(`🏅 ${pl(u.badges, 'neues Abzeichen', 'neue Abzeichen')}`);
    if (lines.length === 1 && !u.lostC) lines.push('☕ Sonst eine ruhige Zeit.');
    return `<div class="banner glass away" role="status"><div class="t"><b>Während du weg warst</b> <span class="mute small">${dur(r.hours)}</span>
      ${lines.map((l) => `<div class="small">${l}</div>`).join('')}</div>
      <span class="awb"><button class="btn sec small" data-act="away-log">Alles lesen</button><button class="x" data-act="away-close" aria-label="Schließen">✕</button></span></div>`;
  }
  function showIntro() {
    const m = me();
    showModal(`<h2>Willkommen in Funkelfurt! 👋</h2>
      <p class="mute" style="margin:0">${esc(m.name)} startet klein: eine Garage im Dorf, du als Gründer und ein bisschen Startkapital. So geht's los:</p>
      <div class="steps">
        <div class="step"><span class="ic">📋</span><div><b>Aufträge an Land ziehen</b><div class="small mute">Unter Anfragen suchen Kunden ein Angebot für ihre IT-Aufträge. Biete verdeckt, aber nicht zu billig: Hardware und Gehälter kosten echtes Geld.</div></div></div>
        <div class="step"><span class="ic">🛠️</span><div><b>Erledigen und Kunden behalten</b><div class="small mute">Ein fertiger Auftrag bringt meist einen Wartungsvertrag mit täglichen Einnahmen.</div></div></div>
        <div class="step"><span class="ic">🏢</span><div><b>Wachsen</b><div class="small mute">Stell Leute ein, bau aus und schalte neue Stadtteile frei. Weitere Bereiche tauchen auf, sobald du sie brauchst.</div></div></div>
      </div>
      <p class="small mute">Oben links begleitet dich eine kleine Checkliste durch die ersten Schritte. Alles Weitere steht im Handbuch unter dem Zahnrad. Die Stadt läuft übrigens weiter, auch wenn du offline bist.</p>
      <button class="btn wide" data-act="intro-done">Los geht's!</button>`);
  }
  // Schwebende Info-Karte zum angetippten Gebäude
  function inspector() {
    const box = $('inspector');
    const c = ui.sel != null && cust(ui.sel), f = ui.selFirm != null && firm(ui.selFirm);
    document.body.classList.toggle('insp-open', !!(c || f));
    if (!c && !f) { box.hidden = true; box.innerHTML = ''; return; }
    const html = `<button class="x" data-act="close-insp" aria-label="Schließen">✕</button>${c ? customerCard(c) : firmCard(f)}`;
    morph(box, html);
    box.hidden = false;
    fitInspector();
  }
  // Die Infokarte wächst von unten nach oben. Sie soll nicht unter Firmenkarte oder Ziele-Box rutschen:
  // Platz bis knapp unter das unterste Element oben links, sonst scrollt die Karte selbst.
  function fitInspector() {
    const box = $('inspector');
    if (box.hidden) { box.style.maxHeight = ''; box.classList.remove('over'); return; }
    if (narrow()) {
      // Handy: Karte bleibt unter der Kopfzeile (sonst verschwindet der Schließen-Knopf) und nimmt höchstens gut die halbe Höhe ein
      box.classList.remove('over');
      const hudBottom = $('hud').getBoundingClientRect().bottom || 64;
      const bottom = innerHeight - box.getBoundingClientRect().bottom;
      box.style.maxHeight = `${Math.round(Math.max(160, Math.min(innerHeight * 0.58, innerHeight - bottom - hudBottom - 10)))}px`;
      return;
    }
    let top = 0;
    for (const id of ['hud', 'tutorial']) { const el = $(id); if (el && !el.hidden) { const r = el.getBoundingClientRect(); if (r.left < box.getBoundingClientRect().right) top = Math.max(top, id === 'hud' ? (el.firstElementChild?.getBoundingClientRect().bottom || r.bottom) : r.bottom); } }
    const room = innerHeight - 22 - top - 12;
    // Reicht der Platz unter der Ziele-Box nicht, darf die Karte darüber liegen (aber nie über die Firmenkarte)
    const hudBottom = $('hud').firstElementChild?.getBoundingClientRect().bottom || 70;
    const over = room < 280;
    box.classList.toggle('over', over);
    box.style.maxHeight = `${Math.round(over ? innerHeight - 22 - hudBottom - 12 : room)}px`;
  }
  addEventListener('resize', () => { if (!$('inspector').hidden) fitInspector(); if (S) tabs(); });
  function openTab(k) {
    ui.staffProject = null;
    ui.tab = k; ui.drawer = true; ui.fresh?.delete(k); if (ui.hint === k) ui.hint = null;
    ui.open = {}; ui.secs = {}; ui.netAll = {}; ui.mapHl = null; ui.feeDraft = {}; ui.msDraft = {}; delete $('pane').dataset.tab; // beim Öffnen ist alles zugeklappt
    if (k === 'rank') ui.history = null;
    $('pane').scrollTop = 0;
  }
  // Versionshinweise: eine Version mit neuen Funktionen und Fehlerbehebungen
  function releaseHtml(r) {
    const d = new Date(`${r.date}T12:00:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
    return `<section class="rel"><div class="relhead"><b>Version ${esc(r.version)}</b>${r.title ? ` · ${esc(r.title)}` : ''}<span class="mute small">${d}</span></div>
      ${r.intro ? `<p>${esc(r.intro)}</p>` : ''}
      ${r.features?.length ? `<h4>✨ Neue Funktionen</h4><ul class="rellist">${r.features.map((f) => `<li><b>${esc(f.title)}</b><br>${esc(f.text)}</li>`).join('')}</ul>` : ''}
      ${r.fixes?.length ? `<h4>🔧 Fehlerbehebungen</h4><ul class="rellist">${r.fixes.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}</section>`;
  }
  function newsModal(list) {
    return `<h2>🎉 Neu in Byte City</h2><p class="mute small" style="margin-top:-4px">Seit deinem letzten Besuch habe ich weitergebaut.</p>
      ${list.map(releaseHtml).join('')}
      <div class="modfoot"><button class="btn" data-act="news-ok">Gelesen, weiter geht's</button></div>`;
  }
  async function showReleases() {
    try {
      const d = await api('/api/releases');
      showModal(`<h2>📰 Was ist neu?</h2><p class="mute small" style="margin-top:-4px">Aktuelle Version ${esc(d.version)}</p>${d.releases.map(releaseHtml).join('')}<div class="modfoot"><button class="btn" data-act="close">Schließen</button></div>`, true);
    } catch (err) { toast(err.message); }
  }
  // Fehler melden: Spieler schreibt, was passiert ist. Version, Firma und Spielzeit hängt der Server an.
  function showBugReport() {
    const draft = ui.bugDraft || '';
    showModal(`<h2>🐞 Fehler melden</h2><p class="mute small" style="margin-top:-4px">Etwas klemmt, sieht falsch aus oder ergibt keinen Sinn? Schreib kurz, was du gemacht hast und was passiert ist. Die Meldung geht direkt an den Admin.</p>
      <form id="bugform"><label class="field">Was ist passiert?<textarea name="text" rows="6" minlength="10" maxlength="2000" required placeholder="Zum Beispiel: Ich habe im Bereich Team auf „Schulen“ getippt, danach war die Liste leer.">${esc(draft)}</textarea></label>
      <p class="mute small" style="margin:-4px 0 12px">Mitgeschickt werden deine Firma, die Spielversion, die Spielzeit und welcher Browser. Bitte keine Passwörter hineinschreiben.</p>
      <div class="row"><button class="btn sec" type="button" data-act="close">Abbrechen</button><button class="btn">Senden</button></div></form>`);
    const f = $('bugform'), ta = f.elements.text;
    ta.focus();
    ta.addEventListener('input', () => { ui.bugDraft = ta.value; });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = f.querySelector('button:not([type])');
      btn.disabled = true;
      try {
        const dpr = Math.round((window.devicePixelRatio || 1) * 100) / 100;
        const r = await api('/api/bugreport', { text: ta.value, area: ui.drawer ? (TAB[ui.tab]?.[1] || ui.tab) : 'Karte', browser: navigator.userAgent, screen: `${innerWidth}x${innerHeight} @${dpr}x` });
        ui.bugDraft = '';
        $('modal').hidden = true;
        toast(r.msg);
      } catch (err) { toast(err.message); btn.disabled = false; }
    });
  }
  // Test-Werkzeuge: für Testkonten (Rolle vergibt der Admin) und im Demo-Modus für alle, der Server prüft das noch einmal.
  // Die erweiterten Werkzeuge (Bewerber, Anfragen, Zeit …) gibt es nur im Demo-Modus.
  const testAllowed = () => !!(session?.user?.tester || session?.demo);
  function showTestTools() {
    const m = me() || {}, demo = !!session.demo;
    const btn = (type, step, label) => `<button class="btn sec small" style="white-space:nowrap" data-act="testdo" data-v="${type}" data-s="${step}">${label}</button>`;
    const tool = (text, ...btns) => `<div class="row between" style="gap:12px;margin:10px 0;flex-wrap:nowrap"><span class="small" style="flex:1;min-width:0">${text}</span><span class="row" style="gap:6px;flex-wrap:wrap;justify-content:flex-end;flex:none;max-width:60%">${btns.join('')}</span></div>`;
    const head = (t) => `<h3 style="margin:18px 0 4px;font-size:15px">${t}</h3>`;
    let ext = '';
    if (demo) {
      const staff = (m.staff || []).map((e) => `<option value="${e.id}">${esc(e.name)} · ${K.ROLES[e.role]}</option>`).join('');
      const certs = Object.entries(K.CERTS || {}).map(([k, c]) => `<option value="${esc(k)}">${esc(c.name)} (${c.roles.map((r) => K.ROLES[r]).join(', ')})</option>`).join('');
      ext = `${head('Stadt und Markt')}
        ${tool(`Drei neue Bewerber auf dem Arbeitsmarkt <select id="testrole" aria-label="Rolle" style="margin-top:4px"><option value="">Gemischt</option>${Object.entries(K.ROLES).map(([k, r]) => `<option value="${k}"${ui.testRole === k ? ' selected' : ''}>${esc(r)}</option>`).join('')}</select>`, btn('apps', 0, '👥 Bewerber'), btn('apps', 1, '⭐ Gute Bewerber'))}
        ${tool('Kundenanfragen auslösen', btn('tenders', 0, '📣 3 offene'), btn('tenders', 1, '🏠 Direkt an dich'))}
        ${tool('Tickets bei deinen Wartungskunden', btn('tickets', 0, '🎫 Tickets'))}
        ${tool('Zeit vorspulen (die ganze Welt, alle Firmen)', btn('time', 0, '⏩ 1 Tag'), btn('time', 1, '⏩ 1 Woche'))}
        ${tool('Ereignis auslösen', btn('event', 'city', '🎉 Stadtereignis'), btn('event', 'big', '🏗 Großauftrag'), btn('event', 'mini', '🤝 Sammelauftrag'), btn('event', 'wave', '🐛 Zero-Day'), btn('event', 'hack', '💥 Angriff'), btn('event', 'outage', '🗄️ RZ-Ausfall'), btn('event', 'sick', '🤒 Krank'))}
        ${head('Werte setzen')}
        <form id="testset" class="row" style="gap:8px;align-items:flex-end;flex-wrap:wrap">
          <label class="field" style="flex:1;min-width:110px;margin:0">Geld (bis 10 Mrd. €)<input type="number" name="cash" max="10000000000" step="1" value="${m.cash > 1e10 ? '' : Math.round(m.cash || 0)}"></label>
          <label class="field" style="width:90px;margin:0">Ruf<input type="number" name="rep" min="0" value="${Math.round(m.rep || 0)}"></label>
          <label class="field" style="width:80px;margin:0">Stufe<input type="number" name="lvl" min="1" max="${K.LEVELS.length - 1}" value="${m.lvl || 1}"></label>
          <button class="btn sec small">Setzen</button></form>
        ${head('Team')}
        ${tool('Laufende Schulungen sofort beenden', btn('train', 0, '🎓 Fertig'))}
        ${staff ? `<form id="testcert" class="row" style="gap:8px;align-items:flex-end;flex-wrap:wrap">
          <label class="field" style="flex:1;min-width:140px;margin:0">Mitarbeiter<select name="emp">${staff}</select></label>
          <label class="field" style="flex:1;min-width:140px;margin:0">Zertifikat<select name="cert">${certs}</select></label>
          <button class="btn sec small">Geben</button><button class="btn sec small" type="button" data-act="testcertall">🎓 Alle passenden</button></form>` : ''}
        ${head('Firma')}
        ${tool('Deine Firma komplett von vorne starten (Name, Farbe und Logo bleiben)', ui.testReset ? `<button class="btn warn small" data-act="testreset">Wirklich zurücksetzen</button>` : `<button class="btn sec small" data-act="testreset">🔄 Neu starten</button>`)}`;
    }
    showModal(`<h2>🧪 Test-Werkzeuge</h2><p class="mute small">${demo ? 'Demo-Modus: Die Werkzeuge hat hier jeder.' : 'Nur für Testkonten.'} Alles wird im Bericht und in der Verwaltung vermerkt.</p>
      ${demo ? head('Deine Firma') : ''}
      ${tool('Wartezeiten beenden: Bau, Ausbau, Niederlassungen, Audits, Schulungen, Krankheit', btn('skip', 0, '⏩ Überspringen'))}
      ${tool('Alle laufenden Projekte sofort fertig', btn('projects', 0, '✅ Fertig'))}
      ${tool(m.soft?.prod?.job || m.soft?.prod2?.job ? 'Softwareprodukte: laufende Versionen sofort veröffentlichen (beide Produkte)' : 'Softwareprodukt: gerade wird keine Version entwickelt', btn('product', 0, '📱 Fertig'))}
      ${tool(`Ruf erhöhen (jetzt ${Math.round(m.rep || 0)})`, btn('rep', 0, '+50'), btn('rep', 1, '+500'))}
      ${tool('Geld gutschreiben', btn('money', 0, '+10.000 €'), btn('money', 1, '+100.000 €'))}
      ${tool(`Firmenstufe erhöhen (jetzt ${m.lvl || 1})`, btn('level', 0, '+1'), btn('level', 1, 'Nächster Zehner'))}
      ${ext}
      <div class="row end" style="margin-top:14px"><button class="btn" data-act="close">Schließen</button></div>`);
    $('modalc').classList.add('testwin'); // breiter, schließt mit Esc
    const sub = (id, fn) => $(id)?.addEventListener('submit', (e) => { e.preventDefault(); testDo(fn(Object.fromEntries(new FormData(e.target)))); });
    sub('testset', (f) => ({ type: 'set', ...f }));
    sub('testcert', (f) => ({ type: 'cert', emp: Number(f.emp), cert: f.cert }));
  }
  async function testDo(body) {
    try {
      const r = await api('/api/test', body);
      apply(r); renderAll(true); // Meldung kommt über den Bericht
      if (body.type === 'reset' || body.type === 'cert' || body.type === 'set') toast(r.msg);
      if (!$('modal').hidden) showTestTools();
    } catch (err) { toast(err.message); }
  }
  function testReset() {
    if (!ui.testReset) { ui.testReset = true; showTestTools(); setTimeout(() => { ui.testReset = false; }, 8000); return; }
    ui.testReset = false;
    testDo({ type: 'reset', confirm: true });
  }
  function showAccount() {
    showModal(`<h2>Konto</h2><p class="mute">Angemeldet als <b>${esc(session.user.displayName)}</b> (${esc(session.user.username)}).</p>
      <form id="pwform"><label class="field">Altes Passwort<input type="password" name="old" autocomplete="current-password" required></label>
      <label class="field">Neues Passwort (mindestens 8 Zeichen)<input type="password" name="new" autocomplete="new-password" minlength="8" maxlength="128" required></label>
      <button class="btn sec">Passwort ändern</button></form>
      <div class="row" style="margin-top:16px"><button class="btn warn" data-act="logout">Abmelden</button><button class="btn" data-act="close">Schließen</button></div>
      <p class="mute small" style="margin:14px 0 0">Byte City ${esc(ui.version || '')} · <button class="linkbtn small" data-act="releases">Was ist neu?</button> · <button class="linkbtn small" data-act="bugreport">🐞 Fehler melden</button></p>`);
    $('pwform').addEventListener('submit', async (e) => {
      e.preventDefault();
      try { toast((await api('/api/password', Object.fromEntries(new FormData(e.target)))).msg); $('modal').hidden = true; } catch (err) { toast(err.message); }
    });
  }

  /* ---------- Darstellung ---------- */
  const PANES = { boss: pBoss, tenders: pTenders, projects: pProjects, team: pTeam, customers: pCustomers, soft: pSoft, net: pNet, firm: pFirm, rank: pRank, log: pLog };
  let pointerDown = false;
  addEventListener('pointerdown', () => { pointerDown = true; });
  addEventListener('pointerup', () => setTimeout(() => { pointerDown = false; }, 50));
  // GUI-Akzent = Firmenfarbe. Helle Farben bekommen dunkle Schrift, Text in Akzentfarbe wird bei Bedarf abgedunkelt.
  let accentOf = null;
  function applyAccent(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex || '') || hex === accentOf) return;
    accentOf = hex;
    const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const mix = (t, k) => '#' + rgb.map((v) => Math.round(v + (t - v) * k).toString(16).padStart(2, '0')).join('');
    const lum = (c) => { const v = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const light = 1.05 / (lum(rgb) + 0.05) < 2.4; // nur sehr helle Farben (z. B. Gold) bekommen dunkle Schrift
    let k = 0.2; while (k < 0.7 && (1.05) / (lum(rgb.map((v) => v * (1 - k))) + 0.05) < 4.5) k += 0.05; // Text auf Weiß mind. 4,5:1
    const st = document.documentElement.style;
    st.setProperty('--you', hex); st.setProperty('--you2', mix(255, 0.22)); st.setProperty('--youd', mix(0, k));
    st.setProperty('--on-you', light ? '#1d2a20' : '#fff');
    document.documentElement.dataset.acc = light ? 'light' : 'dark';
  }
  function renderAll(force) {
    if (staffDrag) {
      if (!force && ui.drawer && ui.tab === 'projects' && S?.me) return;
      stopStaffDrag();
    }
    if (!S || !S.me) return;
    applyAccent(me()?.color);
    if (!unlocked?.has(ui.tab)) ui.tab = 'tenders';
    stats(); tabs();
    if (!$('inspector').hidden) inspector();
    if (!ui.drawer) return;
    const pane = $('pane'), a = document.activeElement;
    if (!force && (pointerDown || (a && pane.contains(a) && (a.tagName === 'INPUT' || a.tagName === 'SELECT')))) return;
    const html = (PANES[ui.tab] || pTenders)();
    if (pane.dataset.tab !== ui.tab) { pane.innerHTML = html; pane.querySelectorAll('input[type=range]').forEach(fillRange); pane.dataset.tab = ui.tab; pane.scrollTop = 0; } // neuer Bereich: frisch aufbauen
    else morph(pane, html);
  }
  // Uhr und Fristen jede Sekunde weiterzählen
  setInterval(() => { if (S && !$('game').hidden) { stats(); } }, 1000);

  /* ---------- Eingaben ---------- */
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (ui.moreOpen && b?.dataset.act !== 'more' && !e.target.closest('#moremenu')) { ui.moreOpen = false; if (S) tabs(); }
    if (!b || !S && !['close', 'logout'].includes(b.dataset.act)) return;
    const a = b.dataset.act, id = Number(b.dataset.e), slot = Number(b.dataset.slot) === 2 ? 2 : 1;
    if (!['fire', 'endservice', 'prodsell', 'proddrop', 'rzai', 'labdo', 'site'].includes(a)) ui.confirm = '';
    switch (a) {
      case 'tab': ui.moreOpen = false; if (ui.drawer && ui.tab === b.dataset.k && b.classList.contains('dk')) ui.drawer = false; else openTab(b.dataset.k);
        if (b.dataset.open) { ui.secs[b.dataset.open] = true; renderAll(true); document.querySelector(`#pane [data-sec="${b.dataset.open}"]`)?.scrollIntoView({ block: 'start' }); return; }
        break;
      case 'more': ui.moreOpen = !ui.moreOpen; tabs(); return;
      case 'reload': reloadNow(); return;
      case 'goals-toggle': { const G = S.goals, o = !goalsPref().open; localStorage.setItem('bc.goals', JSON.stringify({ open: o, w: G?.weekEnd, seen: G ? G.list.filter((g) => g.done).length : 0 })); tutorial(); return; }
      case 'close-drawer': ui.drawer = false; ui.mapHl = null; ui.feeDraft = {}; ui.msDraft = {}; break;
      case 'showmap': { // am Handy verdeckt das Panel die Karte: dann zuklappen
        const cid = b.dataset.c ? Number(b.dataset.c) : null; ui.mapHl = cid;
        if (!matchMedia('(min-width: 761px)').matches) ui.drawer = false;
        setTimeout(() => showOnMap(cid), 60); break;
      }
      case 'close-insp': ui.sel = null; ui.selFirm = null; ui.mapHl = null; inspector(); pushMap(); return;
      case 'teamfilter': ui.teamFilter = b.dataset.k; break;
      case 'tempdays': (ui.tempDays ||= {})[b.dataset.o] = Number(b.dataset.k); break;
      case 'azubi': await act({ type: 'azubi', offerId: Number(b.dataset.o) }); return;
      case 'rent': { const o = b.dataset.o; await act({ type: 'rent', offerId: Number(o), days: ui.tempDays?.[o] ?? 2 }); return; }
      case 'expand': {
        const k = b.dataset.x, was = !!ui.open[k];
        for (const x of Object.keys(ui.open)) if (x[0] === k[0]) delete ui.open[x]; // immer nur ein Eintrag je Liste offen
        ui.open[k] = !was;
        if (k[0] === 'c') { ui.feeDraft = {}; ui.msDraft = {}; } // nicht bestätigte Preise verwerfen
        // Anfrage oder eigener Kunde aufgeklappt: Kunde auf der Karte zeigen
        const T = k[0] === 't' && S.tenders.find((x) => `t${x.id}` === k), cid = T ? T.c : k[0] === 'c' ? Number(k.slice(1)) : null;
        if (cid != null) { ui.mapHl = ui.open[k] ? cid : null; if (ui.open[k]) showOnMap(cid); else pushMap(); }
        else if (k[0] === 'e' && ui.open[k]) { const e = me().staff.find((x) => `e${x.id}` === k), where = e && staffWhere(e); if (where !== undefined) { ui.mapHl = where; showOnMap(where); } }
        break;
      }
      case 'opentender': { const t = Number(b.dataset.t); openTab('tenders'); ui.open[`t${t}`] = true; ui.selT = t; ui.boerse = { d: 'all', open: false, sort: localStorage.getItem('bc.tsort') || 'end' }; renderAll(true); document.querySelector(`[data-x="t${t}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
      case 'pickfirm': ui.selFirm = Number(b.dataset.f); ui.sel = null; inspector(); return;
      case 'tut-go': { const k = b.dataset.k; if (unlocked.has(k)) { openTab(k); if (k === 'firm') ui.secs.pol = true; if (k === 'team') ui.secs.apps = true; } else { ui.hint = k; toast('Dieser Bereich taucht auf, sobald es so weit ist.', 'unlock'); } break; }
      case 'tut-hide': tutState.hidden = true; tutSave(); tutorial(); toast('Tutorial ausgeblendet. Du schaffst das auch so.', 'ok'); return;
      case 'tut-toggle': ui.tutMin = !ui.tutMin; tutorial(); return;
      case 'evtoggle': ui.evOpen = !ui.evOpen; banners(); return;
      case 'intro-done': localStorage.setItem('bc_intro', '1'); $('modal').hidden = true; ui.drawer = matchMedia('(min-width: 761px)').matches; break;
      case 'bid': { const T = S.tenders.find((x) => x.id === Number(b.dataset.t)); if (T) { await act({ type: 'bid', tenderId: T.id, pct: ui.draft[T.id] ?? T.myBid ?? me().pol.pct, pkg: tPkg(T) }); delete ui.draft[T.id]; if (ui.pkg) delete ui.pkg[T.id]; } return; }
      case 'pkg': { (ui.pkg ||= {})[b.dataset.t] = b.dataset.v; renderAll(true); return; }
      case 'withdraw': await act({ type: 'withdraw', tenderId: Number(b.dataset.t) }); return;
      case 'project-pool':
        ui.staffProject = ui.staffProject === Number(b.dataset.p) ? null : Number(b.dataset.p);
        if (ui.staffProject) requestAnimationFrame(showProjectPool);
        break;
      case 'fiber-pool': { const k = `fiber:${b.dataset.v}`; ui.staffProject = ui.staffProject === k ? null : k; break; }
      case 'fiberswap': if (await act({ type: 'fiberswap', village: b.dataset.v, employeeId: id }, true)) { ui.staffProject = null; renderAll(true); } return;
      case 'assign': await changeProject(id, 0, Number(b.dataset.p)); return;
      case 'unassign': await changeProject(id, Number(b.dataset.p), 0); return;
      case 'hire': await act({ type: 'hire', appId: Number(b.dataset.a) }); return;
      case 'cmp': { const id = Number(b.dataset.a), l = ui.cmp || []; ui.cmp = l.includes(id) ? l.filter((x) => x !== id) : [...l, id].slice(-3); break; }
      case 'cmpclear': ui.cmp = []; break;
      case 'train': await act({ type: 'train', employeeId: id }); return;
      case 'careful': await act({ type: 'careful', employeeId: id }); return;
      case 'review': await act({ type: 'review', employeeId: id }); return;
      case 'tempo': await act({ type: 'tempo', employeeId: id }); return;
      case 'bond': await act({ type: 'bond', employeeId: id }); return;
      case 'plantrain': await act({ type: 'plan', employeeId: id, ...(b.dataset.kind ? { kind: b.dataset.kind } : {}) }); return;
      case 'certgo': { const k = b.dataset.k, e = me().staff.find((x) => x.id === Number(document.querySelector(`[data-certwho="${k}"]`)?.value)); if (e) await act({ type: staffBusy(e) ? 'plan' : 'certify', employeeId: e.id, cert: k }); return; }
      case 'unplan': await act({ type: 'unplan', employeeId: id }); return;
      case 'plancert': { const sel = document.querySelector(`[data-certsel="${b.dataset.e}"]`); await act({ type: 'plan', employeeId: id, cert: sel?.value }); return; }
      case 'fire': if (ui.confirm === `fire${id}`) { ui.confirm = ''; await act({ type: 'fire', employeeId: id }); return; } ui.confirm = `fire${id}`; break;
      // Erste Wahl sofort, ein Wechsel kostet Geld und braucht einen zweiten Klick
      case 'fiber': case 'fiberrent': case 'fiberspeed': await act({ type: b.dataset.act, village: b.dataset.v }); return;
      case 'fiberleave': { const k = `fiberleave${b.dataset.v}`; if (ui.confirm === k) { ui.confirm = ''; await act({ type: 'fiberleave', village: b.dataset.v }); return; } ui.confirm = k; break; }
      case 'fiberprice': await act({ type: 'fiberprice', village: b.dataset.v, price: b.dataset.k }); return;
      case 'villagego': focusAt({ x: Number(b.dataset.x), y: Number(b.dataset.y) }, 2.2); return;
      case 'fiberopen': { const v = `v${b.dataset.v}`; ui.sel = null; inspector(); openTab('net'); ui.secs.netown = ui.secs.netfree = ui.secs.netrest = true; ui.open[v] = true; renderAll(true); document.querySelector(`#pane [data-x="${v}"]`)?.scrollIntoView({ block: 'start' }); return; }
      case 'netall': ui.netAll[b.dataset.k] = true; break;
      case 'spec': { const v = b.dataset.v; if (!me()?.spec || ui.confirm === `spec${v}`) { ui.confirm = ''; await act({ type: 'spec', spec: v }); return; } ui.confirm = `spec${v}`; break; }
      case 'room': await act({ type: 'room', room: b.dataset.r }); return;
      case 'salesoffice': await act({ type: 'salesoffice' }); return;
      case 'teamevent': await act({ type: 'teamevent', kind: b.dataset.k }); return;
      case 'setfee': { const id = Number(b.dataset.c), c = cust(id); await act({ type: 'setFee', customerId: id, pct: ui.feeDraft?.[id] ?? c.pricePct }); if (ui.feeDraft) delete ui.feeDraft[id]; return; }
      case 'hack': {
        const firmId = Number(b.dataset.f), kind = b.dataset.k;
        const f = S.firms.find(x => x.id === firmId);
        if (!f?.hack || f.hack.block || !Object.hasOwn(K.HACKS,kind)) return;
        window.BCHeist({
          name: f.name, kind, guard: f.hack.guard, first: !me().hack.intro,
          cost: eur(K.HACKS[kind].cost), fine: eur(me().hack.fine),
          send: async action => (await api('/api/action', {...action,firmId})).run,
          close: refresh,
        });
        return;
      }
      case 'poachemp': await act({ type: 'poachEmployee', employeeId: id, offer: ui.offer?.[id] ?? Number(document.querySelector(`[data-offer="${id}"]`)?.value) }); return;
      case 'decide': await act({ type: 'decide', id: Number(b.dataset.id), choice: b.dataset.c }); return;
      case 'upgrade': await act({ type: 'upgrade' }); return;
      case 'audit': await act({ type: 'audit', cert: b.dataset.k }); return;
      case 'branch': await act({ type: 'branch', d: b.dataset.d, ...(b.dataset.office ? { office: true } : {}) }); return;
      case 'branchkind': ui.branchRent = !!b.dataset.k; break;
      case 'branchask': ui.branchEnd = b.dataset.d || null; break;
      case 'post': await act({ type: 'post', village: b.dataset.v }); return;
      case 'postask': ui.postEnd = b.dataset.v || null; break;
      case 'postall': ui.postAll = true; break;
      case 'postclose': ui.postEnd = null; await act({ type: 'postclose', village: b.dataset.v }); return;
      case 'branchclose': ui.branchEnd = null; await act({ type: 'branchclose', d: b.dataset.d }); return;
      case 'siteopen':
        ui.secs.site = true; ui.secs.hq = false; ui.secs.lab = false;
        renderAll(true);
        document.querySelector('[data-sec="site"]')?.scrollIntoView({ block: 'start' });
        return;
      case 'site': {
        const { op, mode } = b.dataset, price = Number(b.dataset.price || 0), start = Number(b.dataset.start || 0);
        const key = [op, price, start].join(':');
        if (op !== 'mode' && ui.confirm !== key) { ui.confirm = key; break; }
        ui.confirm = '';
        await act({ type: 'site', op, mode, price, start });
        return;
      }
      case 'labopen':
        ui.secs.lab = true; ui.secs.hq = false;
        renderAll(true);
        document.querySelector('[data-sec="lab"]')?.scrollIntoView({ block: 'start' });
        return;
      case 'labopt': {
        const u = ui.lab, k = b.dataset.key, v = b.dataset.v;
        if (['field', 'page', 'channel', 'size', 'share'].includes(k)) u[k] = k === 'share' ? Number(v) : v;
        break;
      }
      case 'labdo': {
        const u = ui.lab, l = me().rz.lab, p = l.project, op = b.dataset.op, v = Number(b.dataset.v);
        if (op === 'studyplan') {
          const model = l.models.find(x => x.id === v);
          u.study = model?.id || 0; u.parent = 0; u.page = model ? 'research' : 'models';
          if (model) u.field = model.field;
          ui.confirm = '';
          break;
        }
        if (op === 'follow') {
          const parent = l.models.find(x => x.id === v);
          u.study = 0; u.parent = v; u.page = 'research'; u.name = ''; ui.confirm = '';
          if (parent) { u.field = parent.field; u.size = parent.size; }
          break;
        }
        const key = 'lab:' + op + ':' + v;
        if (['start', 'study', 'rack', 'cancel', 'pilot', 'contract'].includes(op) || (op === 'incident' && !v) || (op === 'save' && v)) {
          if (ui.confirm !== key) { ui.confirm = key; break; }
        }
        ui.confirm = '';
        const data = { type: 'lab', op, id: p?.id, phase: p?.phase };
        if (op === 'start') Object.assign(data, { name: u.name, field: u.field, size: u.size, share: u.share, parent: u.parent, serial: v });
        if (op === 'study') {
          const model = l.models.find(x => x.id === u.study);
          if (!model) return;
          Object.assign(data, { target: model.id, serial: v, field: u.field, rank: model.courses[u.field].rank, share: u.share });
        }
        if (op === 'incident') { data.id = l.customers.incident?.id; data.choice = v; }
        if (op === 'rack') { data.index = l.racks; data.price = v; }
        if (op === 'share') data.share = v;
        if (op === 'choice') data.choice = v;
        if (op === 'save') data.replace = v;
        if (op === 'switch') { data.id = v; data.channel = v ? u.channel || l.channel : 'api'; }
        if (op === 'pilot' || op === 'contract') { data.id = l.active; data.slot = v; }
        if (await act(data)) {
          if (op === 'start') { u.name = ''; u.parent = 0; }
          if (op === 'study') u.study = 0;
          if (op === 'save') u.page = 'models';
          if (op === 'switch') u.channel = null;
          renderAll(true);
        }
        return;
      }
      case 'rzai': {
        const level = Number(b.dataset.level);
        const price = Number(b.dataset.price), key = 'ai' + level + ':' + price;
        if (ui.confirm !== key) { ui.confirm = key; break; }
        ui.confirm = '';
        await act({ type: 'rzai', level, price });
        return;
      }
      case 'rzbuild': await act({ type: 'rzbuild' }); return;
      case 'extra': await act({ type: 'extra', k: b.dataset.k }); return;
      case 'softbuild': await act({ type: 'softBuild' }); return;
      case 'prodpick': ui.prodPick = b.dataset.k; break;
      case 'prodstart': await act({ type: 'prodStart', k: ui.prodPick, name: $('prodname')?.value || '' }); return;
      case 'prodslot': ui.prodSlot = slot; ui.featOpen = 0; ui.prodName = 0; break;
      case 'prodnameopen': ui.prodName = ui.prodName === slot ? 0 : slot; break;
      case 'prodrename': if (await act({ type: 'prodRename', slot, name: $('prodnewname')?.value || '' })) { ui.prodName = 0; renderAll(true); } return;
      case 'prodver': await act({ type: 'prodVersion', kind: b.dataset.k, slot }); return;
      case 'featopen': ui.featOpen = ui.featOpen === slot ? 0 : slot; break;
      case 'prodfeat': ui.featOpen = 0; await act({ type: 'prodVersion', kind: 'major', f: b.dataset.k, slot }); return;
      case 'prodoffer': await act({ type: 'prodOffer', slot }); return;
      case 'prodsell': if (ui.confirm === `sell${slot}`) { ui.confirm = ''; await act({ type: 'prodSell', slot }); return; } ui.confirm = `sell${slot}`; break;
      case 'proddrop': if (ui.confirm === `drop${slot}`) { ui.confirm = ''; await act({ type: 'prodDrop', slot, name: (slot === 2 ? me().soft?.prod2 : me().soft?.prod)?.name }); return; } ui.confirm = `drop${slot}`; break;
      case 'sellcancel': ui.confirm = ''; break;
      case 'proddecline': await act({ type: 'prodDecline', slot }); return;
      case 'gorooms': openTab('firm'); ui.secs.rooms = true; break;
      case 'prodtempo': await act({ type: 'prodTempo', tempo: b.dataset.k, slot }, true); return;
      case 'prodprice': await act({ type: 'prodPrice', slot, pct: ui.prodPct ?? (slot === 2 ? me().soft?.prod2 : me().soft?.prod)?.pct }); ui.prodPct = null; return;
      case 'prodlink': await act({ type: 'prodLink', slot }); return;
      case 'prodplans': await act({ type: 'prodPlans', on: b.dataset.v === '1', slot }); return;
      case 'prodad': await act({ type: 'prodAd', k: b.dataset.k, slot }); return;
      case 'prodon': await act({ type: 'prodAssign', employeeId: id, on: true, slot }, true); return;
      case 'prodoff': await act({ type: 'prodAssign', employeeId: id, on: false, slot }, true); return;
      case 'certify': { const sel = document.querySelector(`[data-certsel="${b.dataset.e}"]`); await act({ type: 'certify', employeeId: id, cert: b.dataset.k || sel?.value }); return; }
      case 'finrange': ui.finRange = b.dataset.v; ui.finHover = null; renderAll(true); return;
      case 'finper': ui.finPer = Number(b.dataset.v); renderAll(true); return;
      case 'loan': await act({ type: 'loan', amount: Number(b.dataset.v) }); return;
      case 'repay': await act(b.dataset.bridge ? { type: 'repay', bridge: true } : { type: 'repay', amount: Number(b.dataset.v) }); return;
      case 'ticket': await act({ type: 'ticket', ticketId: Number(b.dataset.id) }); return;
      case 'tkhelp': await act({ type: 'policy', policy: { ticketHelp: !me().ticketHelp } }, true); return;
      case 'care': await act({ type: 'care', customerId: Number(b.dataset.c), kind: b.dataset.k }); return;
      case 'msfold': { ui.msFold ||= {}; const c = b.dataset.c; ui.msFold[c] = !ui.msFold[c]; if (!$('inspector').hidden) inspector(); break; }
      case 'mssel': { ui.msSel ||= {}; const c = b.dataset.c; ui.msSel[c] = ui.msSel[c] === b.dataset.s ? null : b.dataset.s; if (!$('inspector').hidden) inspector(); break; }
      case 'fullpct': (ui.fullPct ||= {})[b.dataset.c] = Number(b.dataset.v); if (!$('inspector').hidden) inspector(); break;
      case 'fulloffer': await act({ type: 'fullOffer', customerId: Number(b.dataset.c), pct: Number(b.dataset.v) }); return;
      case 'offerservice': { const c = Number(b.dataset.c), s = b.dataset.s, k = `${c}:${s}`; await act({ type: 'offerService', customerId: c, service: s, pct: ui.msDraft?.[k] ?? 100 }); if (ui.msDraft) delete ui.msDraft[k]; return; }
      case 'endservice': { const k = `ms${b.dataset.c}:${b.dataset.s}`; if (ui.confirm === k) { ui.confirm = ''; await act({ type: 'endService', customerId: Number(b.dataset.c), service: b.dataset.s }); return; } ui.confirm = k; if (!$('inspector').hidden) inspector(); break; }
      case 'poach': await act({ type: 'poach', customerId: Number(b.dataset.c) }); return;
      case 'rename': await act({ type: 'rename', name: $('firmname').value }); return;
      case 'color': await act({ type: 'color', color: b.dataset.c }, true); return;
      case 'logo-sym': { const f = S.firms.find((x) => x.mine), l = window.BCLogos.norm(f?.logo); await act({ type: 'profile', logo: { sym: b.dataset.v, shape: l.shape } }, true); window.BCSound?.play('click'); return; }
      case 'logo-shape': { const f = S.firms.find((x) => x.mine), l = window.BCLogos.norm(f?.logo); await act({ type: 'profile', logo: { sym: l.sym, shape: b.dataset.v, keepImg: !!l.img } }, true); window.BCSound?.play('click'); return; }
      case 'logo-remove': await logoUpload({ remove: true }); return;
      case 'slogan': await act({ type: 'profile', slogan: $('slogan').value }); return;
      case 'polchip': {
        const key = b.dataset.key, cur = new Set(me().pol[key] || []);
        cur.has(b.dataset.v) ? cur.delete(b.dataset.v) : cur.add(b.dataset.v);
        await act({ type: 'policy', policy: { [key]: [...cur] } }, true); return;
      }
      case 'hud-fin': openTab('firm'); ui.secs.fin = true; break;
      case 'account': showAccount(); return;
      case 'testtools': showTestTools(); return;
      case 'testdo': {
        const body = { type: b.dataset.v, step: /^\d+$/.test(b.dataset.s) ? Number(b.dataset.s) : b.dataset.s };
        if (body.type === 'apps' && $('testrole')?.value) body.role = ui.testRole = $('testrole').value; else if (body.type === 'apps') ui.testRole = '';
        testDo(body); return;
      }
      case 'testreset': testReset(); return;
      case 'testcertall': testDo({ type: 'cert', emp: Number($('testcert').elements.emp.value), cert: 'all' }); return;
      case 'bfilter': { const k = b.dataset.k, v = b.dataset.v; ui.boerse[k] = k === 'open' ? !!v : v; if (k === 'sort') localStorage.setItem('bc.tsort', v); break; }
      case 'logfilter': ui.logFilter = b.dataset.k; if (b.dataset.k === 'paper') ui.paperIdx = 0; break;
      case 'paper': ui.paperIdx = Number(b.dataset.v) || 0; break;
      case 'react-pick': ui.reactOpen = ui.reactOpen === Number(b.dataset.id) ? null : Number(b.dataset.id); break;
      case 'react': ui.reactOpen = null; await act({ type: 'react', logId: Number(b.dataset.id), emoji: b.dataset.v }, true); return;
      case 'logout': await api('/api/logout', {}).catch(() => {}); $('modal').hidden = true; S = null; ui.announces = null; ui.announceAck = 0; session = await api('/api/session'); showAuth(); return;
      case 'close': $('modal').hidden = true; return;
      case 'hb': handbook(b.dataset.k); return;
      case 'levelpath': ui.levelPath = !ui.levelPath; renderAll(true); return;
      case 'releases': showReleases(); return;
      case 'bugreport': showBugReport(); return;
      case 'ai-toggle': aiShow(!ai.open); return;
      case 'ai-sugg': aiAsk(b.textContent); return;
      case 'ai-go': aiGo(b.dataset.k); return;
      case 'ai-do': {
        const m = ai.msgs[Number(b.dataset.i)];
        if (!m?.a || m.done || b.disabled) return;
        const a = { ...m.a }; delete a.label;
        b.disabled = true;
        act(a).then((ok) => { if (ok) { m.done = true; aiSave(); } if (ai.open) aiRender(); });
        return;
      }
      case 'ai-reset': ai.msgs = []; ai.hi = null; aiSave(); aiRender(); api('/api/assistant/reset', {}).catch(() => {}); $('aiq').focus(); return;
      case 'announce-ok': ui.announceAck = Number(b.dataset.at); $('modal').hidden = true; await api('/api/announce/seen', { at: ui.announceAck }).catch(() => { ui.announceAck = 0; }); return;
      case 'news-ok': ui.news = null; $('modal').hidden = true; await api('/api/news/seen', {}).catch(() => {}); return;
      case 'bfilter-reset': ui.boerse = null; break;
      case 'away-close': ui.away = null; banners(); await act({ type: 'seen' }, true); return;
      case 'away-log': ui.away = null; ui.logFilter = 'all'; openTab('log'); banners(); await act({ type: 'seen' }, true); return;
      default: return;
    }
    renderAll(true);
  });
  // Aufklappzustand von Abschnitten merken (toggle blubbert nicht, daher capture)
  document.addEventListener('toggle', (e) => { const d = e.target; if (d.dataset?.sec) { ui.secs[d.dataset.sec] = d.open; if (d.dataset.sec === 'pol' && d.open) tutMark('pol'); if (d.dataset.sec === 'fin' && d.open) { ui.fin ? renderAll(true) : loadFin(); } } }, true);
  // Tastaturkürzel am PC: Buchstabe öffnet den Bereich, nochmal drücken schließt ihn
  const KEYS = { a: 'tenders', p: 'projects', t: 'team', k: 'customers', s: 'soft', i: 'net', f: 'firm', r: 'rank', n: 'log', c: 'boss' };
  function keyHelp() {
    const rows = [...Object.entries(KEYS).filter(([, k]) => unlocked?.has(k)).map(([key, k]) => [key.toUpperCase(), TAB[k][1], TAB[k][2]]),
      ['Leertaste', '🏠 Zur eigenen Firma auf der Karte'], ['+ / −', '🔍 Hinein- und herauszoomen'], ['V', '🗺️ Revier-Ansicht: wer betreut welchen Kunden'], ['H', '📖 Handbuch'], ['Esc', 'Fenster oder Bereich schließen'], ['?', 'Diese Übersicht']];
    showModal(`<h2>⌨️ Tastaturkürzel</h2><table class="keys">${rows.map(([k, t, ic]) => `<tr><td><kbd>${esc(k)}</kbd></td><td>${ic ? `${ico(ic)} ` : ''}${esc(t)}</td></tr>`).join('')}</table><button class="btn" data-act="close" style="margin-top:12px">Alles klar</button>`);
  }
  // Übersicht im Handbuch: welche Rolle welches Zertifikat machen kann, dazu die Firmenzertifikate
  // Zertifikate im Überblick: wer hat es, wer lernt, wer könnte. Vorschlag nur nach Rolle, Vorstufe und ob jemand frei ist,
  // nie nach der verdeckten Stufe. Hinweise auf verpasste Anfragen kommen vom Server (nur echte Sperrgründe).
  function certPanel(m) { // Inhalt des Teils „Zertifikate“ in der Weiterbildung (body, missed) oder null
    const C = K.CERTS || {}, miss = m.certMiss || { past: {}, open: {} }, cut = m.rooms.schulung ? 0.7 : 1;
    const learning = (e, k) => (e.training && e.trainCert === k) || e.plan?.cert === k;
    const fits = (e, k) => { const c = C[k]; return !e.temp && c.roles.includes(e.role) && !e.certs.includes(k) && !learning(e, k) && !e.plan && (!c.need || e.certs.includes(c.need)); };
    const rows = Object.entries(C).map(([k, c]) => {
      const has = m.staff.filter((e) => e.certs.includes(k)), learn = m.staff.filter((e) => learning(e, k));
      const cand = m.staff.filter((e) => fits(e, k)).sort((a, b) => staffBusy(a) - staffBusy(b) || a.certs.length - b.certs.length || a.id - b.id);
      const past = has.length ? 0 : miss.past[k] || 0, open = miss.open[k] || 0;
      const roleOk = m.staff.some((e) => c.roles.includes(e.role)), near = !c.topics.length || c.topics.some((s) => svc(s)?.lvl <= m.lvl + 10);
      if (!past && !open && !(roleOk && near && (has.length || learn.length || cand.length))) return null; // Folgestufen erst zeigen, wenn jemand die Vorstufe hat
      return { k, c, has, learn, cand, past, open, prio: (past + open) * 10 + (c.gate && !has.length ? 2 : 0) - (has.length ? 5 : 0) };
    }).filter(Boolean).sort((a, b) => b.prio - a.prio);
    if (!rows.length) return null;
    const names = (l) => l.map((e) => esc(e.name)).join(', ');
    const body = rows.map(({ k, c, has, learn, cand, past, open }) => {
      const hint = [past ? `${past === 1 ? 'Eine Anfrage' : `${past} Anfragen`} in den letzten 7 Tagen verpasst` : '', open ? `${open === 1 ? 'eine offene Anfrage' : `${open} offene Anfragen`} gerade gesperrt` : ''].filter(Boolean).join(', ');
      const who = [has.length ? `<span class="ok">✓ ${names(has)}</span>` : '', learn.length ? `🎓 lernt: ${names(learn)}` : ''].filter(Boolean).join(' · ');
      const prev = c.need && !m.staff.some((e) => e.certs.includes(c.need)) ? `Vorher braucht jemand ${esc(C[c.need].name)}.` : '';
      const nobody = has.length || learn.length ? '' : m.staff.some((e) => c.roles.includes(e.role)) ? '' : `Das machen nur ${c.roles.map((r) => K.ROLES[r]).join(' oder ')}, die hast du gerade nicht.`;
      const pickRow = cand.length ? `<div class="certpick"><select data-certwho="${k}" aria-label="Wer macht ${esc(c.name)}?">${cand.map((e, i) => `<option value="${e.id}">${esc(e.name)} · ${K.ROLES[e.role]} · ${staffBusy(e) ? 'beschäftigt, wird vorgemerkt' : 'frei'}${i === 0 ? ' (Vorschlag)' : ''}</option>`).join('')}</select>
        <button class="btn sec small" data-act="certgo" data-k="${k}">${eur(Math.round(c.cost * cut))}</button></div>`
        : nobody || prev ? `<div class="mute">${[nobody, prev].filter(Boolean).join(' ')}</div>` : '';
      return `<div class="card small"><div class="row"><b>${c.icon} ${esc(c.name)}${c.gate ? ' 🔓' : ''}</b><span class="mute">${c.hours} Std.</span></div>
        ${hint ? `<div class="ko">${hint}</div>` : ''}
        <div class="mute">${[c.about ? esc(c.about) : '', c.gate ? `Nötig für ${c.gate.map((s) => svc(s).name).join(' und ')}` : '', (() => { const l = c.topics.filter((s) => !c.gate?.includes(s)).map((s) => svc(s)?.name).filter(Boolean).slice(0, 4); return l.length ? `${c.gate ? 'Hilft auch bei' : 'Hilft bei'} ${l.join(', ')}` : ''; })()].filter(Boolean).join('. ')}.</div>
        ${who ? `<div>${who}</div>` : ''}${pickRow}</div>`;
    }).join('');
    const n = rows.filter((r) => (r.past || r.open) && !r.has.length && !r.learn.length).length;
    return { body: `<p class="mute small" style="margin-top:0">Was dein Team schon hat und wer welches Zertifikat machen könnte. Oben stehen die, für die dir zuletzt Anfragen entgangen sind. Geht jemand, ist sein Zertifikat weg.</p>${body}`, missed: n };
  }
  function certOverview() {
    const C = K.CERTS || {}, R = K.ROLES || {};
    // „das Security-Zertifikat“, aber „das Zertifikat Glasfaser-Techniker“
    const needs = (staff) => { const n = [].concat(staff).map((x) => C[x]?.name || x).join(' oder '); return /zertifikat$/i.test(n) ? n : `Zertifikat ${n}`; };
    const firm = Object.values(K.FIRM_CERTS || {}).map((A) => `<li>${A.icon} <b>${esc(A.name)}</b>: ab Stufe ${A.lvl}, ${eur(A.price)}${A.staff ? `, jemand im Team braucht das ${esc(needs(A.staff))}` : ''}. ${esc(A.text)}</li>`).join('');
    const roles = Object.entries(R).map(([r, rn]) => {
      const list = Object.entries(C).filter(([, c]) => c.roles.includes(r));
      if (!list.length) return '';
      return `<div class="hbrole"><b>${esc(rn)}</b><ul>${list.map(([k, c]) => `<li${k === K.FIRM_CERTS?.[K.KRITIS?.cert]?.staff ? ' class="hbkey"' : ''}>${c.icon} ${esc(c.name)}${c.need ? ` <span class="mute">(nach ${esc(C[c.need]?.name || c.need)})</span>` : ''}</li>`).join('')}</ul></div>`;
    }).join('');
    return `<div class="hbcerts"><h4>Firmenzertifikate</h4><ul>${firm}</ul><h4>Wer kann welches Zertifikat machen?</h4>${roles}</div>`;
  }
  function handbook(open) {
    const hb = window.BCHandbook || [];
    const at = typeof open === 'string' ? hb.findIndex((x) => x[3] === open) : open ?? -1;
    showModal(`<h2>📖 Handbuch</h2><p class="mute small" style="margin-top:0">Wie Byte City funktioniert, kurz erklärt. Den Rest findest du beim Spielen heraus.</p>
      <div class="hbwrap hb">${hb.map(([i, t, ps, key], n) => `<details${n === at ? ' open' : ''}><summary><span aria-hidden="true">${i}</span>${esc(t)}</summary>${ps.map((p) => `<p>${esc(p)}</p>`).join('')}${key === 'certs' ? certOverview() : ''}</details>`).join('')}</div>
      <button class="btn" data-act="close">Zurück ins Spiel</button>`);
    if (at >= 0) document.querySelectorAll('.hbwrap details')[at]?.scrollIntoView({ block: 'start' });
  }
  document.addEventListener('bc-keys', () => { if (S) keyHelp(); });
  document.addEventListener('bc-help', () => { if (S) handbook(); });
  document.addEventListener('bc-bug', () => { if (S) showBugReport(); });
  document.addEventListener('keydown', (e) => {
    if (!S || $('game').hidden || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (!$('modal').hidden) return;
    const k = e.key.toLowerCase();
    if (KEYS[k] && unlocked?.has(KEYS[k])) { e.preventDefault(); if (ui.drawer && ui.tab === KEYS[k]) ui.drawer = false; else openTab(KEYS[k]); renderAll(true); return; }
    if (e.key === ' ' && e.target.closest?.('#hud button')) return;
    if (e.key === ' ') { e.preventDefault(); window.BCMap?.fit?.(); return; }
    if (e.key === '?') { e.preventDefault(); keyHelp(); return; }
    if (k === 'h') { e.preventDefault(); handbook(); return; }
    if (k === 'v') { e.preventDefault(); window.BCMap?.revier?.(); return; }
    const z = e.key === '+' || e.key === '=' ? 'in' : e.key === '-' ? 'out' : null;
    if (z) { e.preventDefault(); document.querySelector(`.bcmap-zoom [data-z="${z}"]`)?.click(); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('modal').hidden && $('modalc').classList.contains('testwin')) { $('modal').hidden = true; return; } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('modal').hidden && S) { if (!$('inspector').hidden) { ui.sel = null; ui.selFirm = null; inspector(); } else if (ui.drawer) { ui.drawer = false; renderAll(true); } } });
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.type === 'range') fillRange(t);
    if (t.id === 'labname' && ui.lab) { ui.lab.name = t.value; return; }
    if (t.dataset.offer) { ui.offer = ui.offer || {}; ui.offer[t.dataset.offer] = Number(t.value); }
    if (t.dataset.msC) { (ui.msDraft ||= {})[`${t.dataset.msC}:${t.dataset.msS}`] = Number(t.value); t.nextElementSibling.textContent = `${eur((Number(t.dataset.fee) * Number(t.value)) / 100)} pro Tag`; return; }
    if (t.dataset.feeC) {
      ui.feeDraft = ui.feeDraft || {};
      ui.feeDraft[t.dataset.feeC] = Number(t.value);
      t.nextElementSibling.textContent = `${eur((Number(t.dataset.fee) * Number(t.value)) / 100)} pro Tag`;
    }
    if (t.dataset.t && t.dataset.fee) { ui.draft[t.dataset.t] = Number(t.value); t.nextElementSibling.textContent = `${eur((Number(t.dataset.fee) * Number(t.value)) / 100)} pro Tag`; return; }
    if (t.dataset.t) {
      const T = S.tenders.find((x) => x.id === Number(t.dataset.t)), v = Number(t.value);
      ui.draft[t.dataset.t] = v;
      if (T) { const PK = K.PACKAGES?.[tPkg(T)] || { price: 1, mat: 1 }, price = Math.round((T.bud * v * PK.price * (T.fame || 1)) / 1000) * 10, mat = Math.round((T.mat * PK.mat) / 10) * 10; t.nextElementSibling.textContent = `${v} % = ${eur(price)}${mat ? ` (Marge ${eur(price - mat)})` : ''}`; }
    }
    if (t.dataset.pol === 'pct') $('polpct').textContent = `${t.value} % vom Budget`;
    if (t.dataset.pol === 'msPct') $('polmspct').textContent = `${t.value} % vom üblichen Preis`;
    if (t.dataset.prodpct) { ui.prodPct = Number(t.value); ui.prodPctSlot = Number(t.dataset.slot) || 1; t.nextElementSibling.textContent = `${t.value} % · rund ${eur((Number(t.dataset.prodpct) * Number(t.value)) / 100)} pro Kunde und Tag`; }
  });
  document.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.id === 'logofile') {
      const file = t.files?.[0]; t.value = '';
      if (!file) return;
      try { await logoUpload({ data: await logoFromFile(file) }); } catch (err) { toast(err.message); }
      return;
    }
    if (t.matches('[data-certsel]')) { (ui.certSel ||= {})[t.dataset.certsel] = t.value; const c = K.CERTS[t.value], el = document.querySelector(`[data-certabout="${t.dataset.certsel}"]`); if (c && el) el.textContent = t.selectedOptions[0]?.title || ''; return; }
    if (t.matches('[data-tsort]')) { ui.boerse.sort = t.value; localStorage.setItem('bc.tsort', t.value); renderAll(true); return; }
    if (t.matches('[data-tlocked]')) { ui.boerse.open = !t.checked; renderAll(true); return; }
    if (t.dataset.pol) {
      const k = t.dataset.pol;
      const v = t.type === 'checkbox' ? t.checked : Number(t.value);
      await act({ type: 'policy', policy: { [k]: v } }, true);
    }
  });


  /* ---------- KI-Assistent ---------- */
  // Chat unten rechts. Fragen gehen an den Server (/api/assistant), der die Claude API fragt.
  // Der Assistent kann nichts im Spiel tun, er schlägt nur Menüs vor. Die Knöpfe dafür öffnet der Browser hier.
  const AI_GO = {
    boss: 'Chefsachen', 'boss.bank': 'Hausbank', tenders: 'Anfragen', projects: 'Projekte',
    team: 'Team', 'team.apps': 'Bewerber', 'team.rumors': 'Flurfunk', 'team.teamevent': 'Teamevent', 'team.roles': 'Wer macht was?', 'team.certs': 'Weiterbildung', 'team.temp': 'Zeitarbeit', 'team.azubi': 'Azubis', 'team.tickets': 'Tickets',
    customers: 'Kunden', 'customers.prey': 'Unzufriedene Kunden der Konkurrenz', soft: 'Software', net: 'Internet',
    firm: 'Firma', 'firm.pol': 'Richtlinien', 'firm.sales': 'Vertrieb', 'firm.fin': 'Finanzen', 'firm.hq': 'Firmensitz und Ausbau', 'firm.rooms': 'Räume', 'firm.iso': 'Firmenzertifikate',
    'firm.badges': 'Abzeichen und Titel', 'firm.look': 'Firmenprofil', 'firm.chron': 'Firmenchronik', 'firm.years': 'Jahresberichte',
    rank: 'Rangliste', 'rank.weeks': 'Frühere Wochentitel', 'rank.hall': 'Ruhmeshalle', log: 'Neues',
    handbook: 'Handbuch', keys: 'Tastenkürzel', releases: 'Was ist neu?', account: 'Konto', revier: 'Revier-Ansicht',
  };
  // Begrüßung: jedes Mal ein anderer frecher Spruch
  const AI_HI = [
    'Ah, die Chefetage persönlich. Hast du schon mal versucht, die Firma aus- und wieder einzuschalten? Nein? Dann frag halt mich.',
    'Oh nein, du schon wieder. Was hast du diesmal kaputt gemacht?',
    'Byte-Assistent hier. Ich kenne alle Regeln, du kennst offensichtlich keine. Schieß los.',
    'Willkommen beim Support. Ihre Frage ist uns wichtig. War gelogen, aber ich antworte trotzdem.',
    'Ich bin der einzige Mitarbeiter, der nie Gehalt will. Im Gegensatz zu deinen. Was gibt\'s?',
    'Keine Panik. Ich hab schon schlimmere Firmen gesehen. Gut, eine. Und die ist pleite. Frag ruhig.',
    'Ticket eröffnet: „Chef braucht Hilfe“. Priorität: hoch. Überraschung: keine.',
    'Halb Handbuch, halb Besserwisser, ganz sicher klüger als deine Preispolitik. Was willst du wissen?',
    'Lass mich raten: Du hast auf etwas geklickt und jetzt ist alles anders. Erzähl.',
    'Hallo! Ich bin hier, damit du nicht ins Handbuch schauen musst. Bequem bist du, das muss man dir lassen.',
  ];
  const AI_SUGG = ['Wie gewinne ich mehr Aufträge?', 'Wie stelle ich jemanden ein?', 'Wie komme ich auf die nächste Stufe?', 'Was machen die Richtlinien?'];
  const ai = { on: false, open: false, busy: false, msgs: [], left: null, max: null, qMax: 500 };
  const aiKey = () => `bc_ai_${session?.user?.id}`;
  const aiSave = () => { try { sessionStorage.setItem(aiKey(), JSON.stringify(ai.msgs.slice(-30))); } catch { /* egal */ } };
  async function aiInit() {
    try { const r = await api('/api/assistant'); Object.assign(ai, { on: !!r.on, left: r.left, max: r.max, qMax: r.qMax || 500 }); } catch { ai.on = false; }
    try { ai.msgs = JSON.parse(sessionStorage.getItem(aiKey()) || '[]'); } catch { ai.msgs = []; }
    $('aibtn').hidden = !ai.on;
    if (!ai.on) aiShow(false);
  }
  function aiShow(open) {
    ai.open = open;
    $('aichat').hidden = !open; $('aibtn').setAttribute('aria-expanded', String(open)); document.body.classList.toggle('ai-open', open);
    if (open) { aiRender(); setTimeout(() => $('aiq').focus(), 30); }
  }
  function aiRender() {
    const log = $('ailog');
    ai.hi ??= AI_HI[Math.floor(Math.random() * AI_HI.length)];
    const hello = `<div class="aimsg bot">${esc(ai.hi)}</div>`
      + (ai.msgs.length ? '' : `<div class="aisugg">${AI_SUGG.map((q) => `<button type="button" data-act="ai-sugg">${esc(q)}</button>`).join('')}</div>`);
    const msgs = ai.msgs.map((m, i) => {
      if (m.r === 'me') return `<div class="aimsg me">${esc(m.t)}</div>`;
      if (m.r === 'err') return `<div class="aimsg err">${esc(m.t)}</div>`;
      const go = (m.g || []).filter((k) => AI_GO[k]);
      // Vorgeschlagene Aktion: passiert erst mit dem Klick, über dieselbe Aktion wie im Menü
      const doIt = m.a ? `<div class="aido">${m.done ? `<span class="small mute">✓ Erledigt: ${esc(m.a.label)}</span>` : `<button type="button" data-act="ai-do" data-i="${i}">✓ ${esc(m.a.label)}</button>`}</div>` : '';
      return `<div class="aimsg bot">${esc(m.t)}${doIt}${go.length ? `<div class="aigo"><span class="small mute" style="width:100%">Hier geht's lang:</span>${go.map((k) => `<button type="button" data-act="ai-go" data-k="${esc(k)}">→ ${esc(AI_GO[k])}</button>`).join('')}</div>` : ''}</div>`;
    }).join('');
    log.innerHTML = hello + msgs + (ai.busy ? '<div class="aimsg bot wait" aria-label="Der Assistent schreibt">Denke nach <i>.</i><i>.</i><i>.</i></div>' : '');
    log.scrollTop = log.scrollHeight;
    $('aifoot').textContent = ai.left === 0 ? 'Für heute sind deine Fragen aufgebraucht. Das Handbuch (Taste H) hilft weiter.' : 'Antworten kommen von einer KI und können danebenliegen.';
  }
  async function aiAsk(text) {
    const q = String(text || '').trim();
    if (!q || ai.busy) return;
    if (q.length > ai.qMax) { toast(`Bitte fasse dich kürzer (höchstens ${ai.qMax} Zeichen).`, 'ko'); return; }
    ai.msgs.push({ r: 'me', t: q }); ai.busy = true; $('aiq').value = ''; aiGrow(); aiRender();
    try {
      const r = await api('/api/assistant', { text: q, tabs: [...(unlocked || [])] });
      ai.msgs.push({ r: 'bot', t: r.text, g: r.goals || [], a: r.action || null }); ai.left = r.left; ai.max = r.max;
    } catch (err) {
      ai.msgs.push({ r: 'err', t: err.message });
    }
    ai.busy = false; aiSave();
    if (ai.open) aiRender();
  }
  function aiGo(k) {
    if (!AI_GO[k]) return;
    if (matchMedia('(max-width: 760px)').matches) aiShow(false); // am Handy verdeckt der Chat sonst alles
    const special = { handbook: () => handbook(), keys: () => keyHelp(), releases: () => showReleases(), account: () => showAccount(), revier: () => window.BCMap?.revier?.() };
    if (special[k]) { special[k](); return; }
    const [tab, part] = k.split('.');
    if (!unlocked?.has(tab)) { ui.hint = tab; tabs(); toast('Dieser Bereich taucht auf, sobald es so weit ist.', 'unlock'); return; }
    openTab(tab);
    if (part) ui.secs[part] = true;
    renderAll(true);
    if (part) requestAnimationFrame(() => document.querySelector(`#pane [data-sec="${part}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  }
  // Feld wächst mit dem Text (bis 120 px), Scrollbalken erst, wenn es noch länger wird
  function aiGrow() {
    const t = $('aiq'); t.style.height = '40px';
    const h = t.scrollHeight + 2; // plus Rahmen
    t.style.height = `${Math.min(120, Math.max(40, h))}px`; t.style.overflowY = h > 120 ? 'auto' : 'hidden';
  }
  $('aiform').addEventListener('submit', (e) => { e.preventDefault(); aiAsk($('aiq').value); });
  $('aiq').addEventListener('input', aiGrow);
  $('aiq').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); aiAsk($('aiq').value); } if (e.key === 'Escape') { e.stopPropagation(); aiShow(false); $('aibtn').focus(); } });

  /* ---------- Start ---------- */
  (async function boot() {
    try {
      session = await api('/api/session');
      if (session.user) await startGame(); else showAuth();
    } catch (err) {
      document.body.insertAdjacentHTML('afterbegin', `<p class="offline">Der Server ist nicht erreichbar: ${esc(err.message)}</p>`);
    }
  })();
})();
