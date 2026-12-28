// Verwaltung von Byte City unter /admin. Eigene Seite mit eigenem Admin-Konto, das keine Firma hat.
// Alles wird auf dem Server geprüft. Diese Seite zeigt nur an und schickt Wünsche.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('de-DE');
  const eur = (n) => `${nf.format(Math.round(Number(n) || 0))} €`;
  const keur = (v) => (Math.abs(v) < 10000 ? eur(v) : Math.abs(v) < 1e6 ? `${nf.format(Math.round(v / 100) / 10)} Tsd. €` : `${nf.format(Math.round(v / 1e5) / 10)} Mio. €`);
  const bytes = (n) => (n == null ? '–' : n > 1e9 ? `${(n / 1e9).toFixed(1).replace('.', ',')} GB` : n > 1e6 ? `${(n / 1e6).toFixed(1).replace('.', ',')} MB` : `${Math.round(n / 1e3)} KB`);
  const dec = (n, d = 1) => String(Math.round(n * 10 ** d) / 10 ** d).replace('.', ',');
  const when = (d, o = { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) => (d ? new Date(d).toLocaleString('de-DE', o) : 'nie');
  const ago = (d) => {
    if (!d) return 'nie';
    const m = Math.round((Date.now() - new Date(d).getTime()) / 60000);
    if (m < 2) return 'gerade eben';
    if (m < 60) return `vor ${m} Min.`;
    if (m < 48 * 60) return `vor ${Math.round(m / 60)} Std.`;
    return `vor ${Math.round(m / 1440)} Tagen`;
  };
  const dur = (s) => (s < 3600 ? `${Math.round(s / 60)} Min.` : s < 172800 ? `${Math.round(s / 3600)} Std.` : `${Math.round(s / 86400)} Tage`);
  // Spielzeit in Sekunden, als Stunden und Minuten
  const span = (s) => { const m = Math.round((s || 0) / 60); return m < 60 ? `${m} Min.` : m % 60 && m < 6000 ? `${Math.floor(m / 60)} Std. ${m % 60} Min.` : `${nf.format(Math.round(m / 60))} Std.`; };
  const hoursAgo = (d) => (d ? (Date.now() - new Date(d).getTime()) / 3600000 : Infinity);

  async function api(path, body) {
    const r = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
    let data = {};
    try { data = await r.json(); } catch { /* leer */ }
    if (!r.ok) { const e = new Error(data.error || `Fehler ${r.status}`); e.status = r.status; throw e; }
    return data;
  }

  function toast(msg, kind = '') {
    const t = document.createElement('div');
    t.className = `toast ${kind}`; t.textContent = msg;
    $('toasts').append(t);
    setTimeout(() => t.remove(), 4200);
  }
  function modal(html) { $('modalc').innerHTML = html; $('modal').hidden = false; $('modalc').querySelector('button,input')?.focus(); }
  function closeModal() { $('modal').hidden = true; $('modalc').innerHTML = ''; }


  /* ---------- Anmelden und Einrichten ---------- */
  let sess = null;
  function gate(err = '') {
    $('app').hidden = true; $('gate').hidden = false;
    const f = $('gateform'), s = sess?.setup;
    if (s) {
      const intro = s.how === 'legacy'
        ? `<div class="notice ok">Du bist im Spiel als <b>${esc(s.player)}</b> angemeldet und warst bisher Admin. Lege jetzt ein eigenes Admin-Konto an. Dein Spielerkonto bleibt mit Firma und Spielstand erhalten und ist danach ein ganz normaler Spieler.</div>`
        : s.how === 'fresh'
          ? '<div class="notice ok"><b>Willkommen!</b> Dieser Server ist noch neu. Lege zuerst das Admin-Konto an. Es hat keine Firma und ist nur für die Verwaltung da. Deine eigene Firma gründest du danach ganz normal im Spiel.</div>'
          : '<div class="notice">Es gibt noch kein Admin-Konto. Zum Anlegen brauchst du den <b>Einrichtungscode</b> aus dem Server-Log (<code>docker compose logs app | grep Einrichtungscode</code>). Oder du meldest dich im selben Browser zuerst im Spiel mit deinem bisherigen Admin-Spielerkonto an.</div>';
      f.innerHTML = `<h2 style="font-size:20px">Admin-Konto anlegen</h2>${intro}
        ${s.how === 'code' ? '<label class="field">Einrichtungscode<input type="text" name="code" autocomplete="off" required></label>' : ''}
        <label class="field">Benutzername für die Verwaltung<input type="text" name="username" autocomplete="username" minlength="3" maxlength="24" required placeholder="z. B. admin"></label>
        <label class="field">Passwort (mindestens 10 Zeichen)<input type="password" name="password" autocomplete="new-password" minlength="10" maxlength="128" required></label>
        <div class="err">${esc(err)}</div>
        <button class="btn wide">Admin-Konto anlegen</button>`;
      f.dataset.mode = 'setup';
    } else {
      f.innerHTML = `<label class="field">Benutzername<input type="text" name="username" autocomplete="username" required></label>
        <label class="field">Passwort<input type="password" name="password" autocomplete="current-password" required></label>
        <div class="err">${esc(err)}</div>
        <button class="btn wide">Anmelden</button>
        <p class="mute small">Hier melden sich nur Admin-Konten an. Spielen geht <a href="/">im Spiel</a>.</p>`;
      f.dataset.mode = 'login';
    }
    f.querySelector('input')?.focus();
  }
  $('gateform').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, data = Object.fromEntries(new FormData(f));
    f.querySelector('button.btn').disabled = true;
    try {
      const r = await api(f.dataset.mode === 'setup' ? '/api/admin/setup' : '/api/admin/login', data);
      sess = { admin: r.admin };
      if (f.dataset.mode === 'setup') toast('Admin-Konto angelegt. Willkommen in der Verwaltung!');
      await start();
    } catch (err) {
      gate(err.message);
      for (const [k, v] of Object.entries(data)) if (k !== 'password' && f.elements[k]) f.elements[k].value = v;
    }
  });

  /* ---------- Bereiche ---------- */
  const TABS = [
    ['Spiel'],
    ['start', 'Überblick', '🏠'],
    ['spieler', 'Spieler', '👥'],
    ['hintergrund', 'Hintergrund', '🔎'],
    ['welt', 'Welt', '🌍'],
    ['meldungen', 'Fehlerberichte', '📮'],
    ['ki', 'KI-Assistent', '🤖'],
    ['System'],
    ['sicherungen', 'Sicherungen', '💾'],
    ['fehler', 'Fehler', '🐞'],
    ['server', 'Server', '🖥️'],
    ['konten', 'Admin-Konten', '🔐'],
  ];
  let A = null, I = null, tab = 'start', filter = '', loadedAt = 0, busy = false;
  let armed = '', armTimer = null; // Gefährliches braucht einen zweiten Klick
  const openErr = new Set();          // aufgeklappte Einträge im Fehlerprotokoll bleiben beim Neuzeichnen offen
  const openMore = { snaps: false, errs: false, log: false, bugs: false, ai: false };
  let logKind = '', logFirm = '', drawer = null; // Hintergrund-Filter; drawer = Spieler-ID der offenen Detailansicht

  function arm(key) { armed = key; clearTimeout(armTimer); armTimer = setTimeout(() => { armed = ''; render(); }, 5000); }
  const dangerBtn = (key, act, label, sure, extra = '', cls = 'btn sec small') => `<button class="${armed === key ? `${cls} armed` : cls}" data-act="${act}" data-arm="${key}" ${extra}>${armed === key ? sure : label}</button>`;

  async function load(quiet) {
    busy = true; $('fresh')?.classList.add('busy');
    try {
      [A, I] = await Promise.all([api('/api/admin'), api('/api/admin/insight')]);
      loadedAt = Date.now();
    } catch (err) {
      if (err.status === 401) { sess = await api('/api/admin/session'); return gate(); }
      if (!quiet) toast(err.message, 'bad');
      return;
    } finally { busy = false; $('fresh')?.classList.remove('busy'); }
    render();
  }

  /* ---------- Hilfen für die Anzeige ---------- */
  const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const gdate = (t) => `${Math.floor((t % 168) / 24) + 1}. ${MONTHS[Math.floor(t / 168) % 12]}, Jahr ${Math.floor(t / (168 * 12)) + 1}`;
  const gtime = (t) => `${gdate(t)}, ${String(Math.floor(t % 24)).padStart(2, '0')}:${String(Math.floor((t % 1) * 60)).padStart(2, '0')}`;
  const gago = (t) => { const h = I.t - t; return h < 1 ? 'gerade' : h < 48 ? `vor ${Math.round(h)} Std.` : `vor ${Math.round(h / 24)} Tagen`; };
  const page = (title, lead, tools = '') => `<div class="ph"><div><h1>${title}</h1>${lead ? `<p class="lead">${lead}</p>` : ''}</div>${tools ? `<div class="tools">${tools}</div>` : ''}</div>`;
  const tile = (k, v, { sub = '', cls = '', go = '' } = {}) => `<div class="tile ${cls} ${go ? 'click' : ''}" ${go ? `data-tab="${go}" role="button" tabindex="0"` : ''}><small>${k}</small><b>${esc(v)}</b>${sub ? `<span class="sub">${sub}</span>` : ''}</div>`;
  const speedName = () => String(A.speeds[A.speed] || A.speed).split(':')[0];
  const players = () => I.firms.filter((f) => !f.bot);
  const firmOfUser = (uid) => I?.firms.find((f) => f.userId === uid) || null;
  const initial = (s) => esc(String(s || '?').trim().slice(0, 1).toUpperCase());
  const LOG_KINDS = [['', 'Alles'], ['start', '🎉 Eröffnung'], ['direkt', '⭐ Direkt'], ['auftrag', '📋 Aufträge'], ['wartung', '🔧 Wartung'], ['stufe', '⬆️ Stufen'], ['geld', '💶 Geld'], ['neu', '🏠 Firmen'], ['soft', '🧑‍💻 Software'], ['hack', '🕶️ Angriffe'], ['leer', '🕳️ Ohne Angebot'], ['test', '🧪 Tests']];
  const KIND_IC = Object.fromEntries(LOG_KINDS.slice(1).map(([k, n]) => [k, n.split(' ')[0]]));
  const logRow = (l) => `<div class="logrow"><span class="ic" aria-hidden="true">${KIND_IC[l.k] || '•'}</span><div><div>${esc(l.text)}</div><div class="when" title="${esc(gtime(l.t))}">${esc(gago(l.t))} · ${esc(gtime(l.t))}</div></div></div>`;

  function render() {
    if (!A || !I) return;
    $('whoav').textContent = (A.me.displayName || 'A').slice(0, 1).toUpperCase();
    $('whoav').title = A.me.displayName;
    $('status').innerHTML = `<span class="live" aria-hidden="true"></span>Welt ${A.generation} läuft · ${esc(A.date ? `${A.date.day}. ${A.date.month}, Jahr ${A.date.year}` : `Tag ${A.day}`)} · ${esc(speedName())}`;
    const errs = A.errors.length;
    const bugsOpen = (A.bugs || []).filter((x) => !x.done).length;
    const cnt = { spieler: [A.users.length], fehler: [errs, errs ? 'bad' : ''], sicherungen: [A.snapshots.length], meldungen: [bugsOpen, bugsOpen ? 'bad' : ''] };
    $('nav').innerHTML = TABS.map(([k, n, ic]) => (!n ? `<div class="grp">${k}</div>`
      : `<button data-tab="${k}" ${tab === k ? 'aria-current="page"' : ''}><span class="ic" aria-hidden="true">${ic}</span>${n}${cnt[k] && cnt[k][0] ? `<span class="cnt ${cnt[k][1] || ''}">${cnt[k][0]}</span>` : ''}</button>`)).join('');
    const focus = document.activeElement?.id;
    $('main').innerHTML = ({ start: pStart, spieler: pPlayers, hintergrund: pInsight, welt: pWorld, sicherungen: pSnaps, fehler: pErrors, meldungen: pBugs, ki: pAI, server: pServer, konten: pAccounts }[tab] || pStart)();
    renderDrawer();
    tickFresh();
    if (focus && $(focus)) { const el = $(focus); el.focus(); if (el.setSelectionRange && el.type === 'text') el.setSelectionRange(el.value.length, el.value.length); }
  }
  function tickFresh() {
    if (!loadedAt || !$('freshtxt')) return;
    const s = Math.round((Date.now() - loadedAt) / 1000);
    $('freshtxt').textContent = s < 5 ? 'aktuell' : s < 60 ? `vor ${s} s` : `vor ${Math.round(s / 60)} Min.`;
  }

  /* ---------- Überblick ---------- */
  // Was Aufmerksamkeit braucht: Fehler, alte Sicherung, Firmen in Not, langsamer Server
  function alerts() {
    const out = [], P = players(), S = A.server || {};
    const bo = (A.bugs || []).filter((x) => !x.done);
    if (bo.length) out.push(['warn', '📮', `${bo.length === 1 ? 'Ein offener Fehlerbericht' : `${bo.length} offene Fehlerberichte`} von Spielern, der neueste ${ago(bo[0].at)} von <b>${esc(bo[0].user || 'gelöschtem Konto')}</b>.`, 'meldungen']);
    if (A.errors.length) out.push(['bad', '🐞', `${A.errors.length} ${A.errors.length === 1 ? 'Fehler' : 'Fehler'} im Protokoll, der neueste ${ago(A.errors[0].lastAt)}: <b>${esc(A.errors[0].message)}</b>`, 'fehler']);
    const last = A.snapshots[0];
    if (!last || hoursAgo(last.at) > 8) out.push(['warn', '💾', last ? `Die letzte Sicherung ist ${ago(last.at)} entstanden. Normal ist alle 6 Stunden.` : 'Es gibt noch keine Sicherung.', 'sicherungen']);
    for (const f of P.filter((x) => x.neg)) out.push(['bad', '🚨', `<b>${esc(f.name)}</b> ist in der Notverwaltung (Konto ${eur(f.cash)}).`, `firm:${f.userId}`]);
    for (const f of P.filter((x) => x.opening)) out.push(['ok', '🎉', `<b>${esc(f.name)}</b> ist neu und bekommt noch ${f.opening.left} Eröffnungs-${f.opening.left === 1 ? 'Anfrage' : 'Anfragen'}.`, `firm:${f.userId}`]);
    const away = A.users.filter((u) => hoursAgo(u.lastSeen) > 24 * 14);
    if (away.length) out.push(['', '💤', `${away.length === 1 ? `${esc(away[0].displayName)} war` : `${away.length} Spieler waren`} über zwei Wochen nicht mehr da.`, 'spieler']);
    if (!A.invite && A.users.length) out.push(['warn', '🔓', 'Die Registrierung ist ohne Einladungscode offen. Jeder, der die Seite erreicht, kann ein Konto anlegen.', 'spieler']);
    for (const w of S.warnings || []) out.push(['bad', '🔐', esc(w), 'server']);
    if (S.tickMs > 60) out.push(['warn', '🐢', `Ein Takt der Welt dauert im Schnitt ${dec(S.tickMs)} ms. Ab etwa 100 ms wird es zäh.`, 'server']);
    return out;
  }
  function pStart() {
    const P = players(), m = I.market, last = A.snapshots[0];
    const today = A.users.filter((u) => hoursAgo(u.lastSeen) < 24).length;
    const money = P.reduce((a, f) => a + f.cash, 0);
    const al = alerts();
    const ev = A.event;
    const feed = I.log.filter((l) => l.k !== 'leer').slice(0, 9);
    const top = I.firms.slice(0, 6), max = Math.max(1, ...top.map((f) => f.value));
    return `${page('Überblick', '')}
      <div class="hero"><img src="img/logo.svg" alt="">
        <div><h2>Welt ${A.generation}</h2><div class="mute">${esc(A.date ? `${A.date.day}. ${A.date.month}, Jahr ${A.date.year}` : `Tag ${A.day}`)} · Tempo ${esc(speedName())} · ${A.firms} Firmen${A.bots ? `, davon ${A.bots} Computer` : ''}</div>
          <div class="meta">${ev ? `<span class="tag ${ev.good ? 'ok' : 'warn'}" title="${esc(ev.text)}">${ev.good ? '📈' : '📉'} ${esc(ev.name)}</span>` : '<span class="tag">Kein Ereignis</span>'}${(A.seasons || []).map((s) => `<span class="tag info">${esc(s.icon)} ${esc(s.name)}</span>`).join('')}</div></div>
        <div class="side"><button class="btn sec small" data-act="announceopen">📢 Ankündigung</button><button class="btn sec small" data-act="snap">💾 Jetzt sichern</button></div></div>
      <div class="tiles">
        ${tile('👥 Spieler', A.users.length, { sub: `${today} heute aktiv`, go: 'spieler' })}
        ${tile('📋 Offene Anfragen', m.open, { sub: `${m.direct} direkt, ${m.noBids} ohne Angebot`, go: 'hintergrund' })}
        ${tile('🏘️ Kunden frei', `${m.free} von ${m.customers}`, { sub: 'ohne Dienstleister' })}
        ${tile('💶 Geld der Spieler', keur(money), { sub: 'Summe aller Konten' })}
        ${tile('💾 Letzte Sicherung', last ? ago(last.at) : 'keine', { cls: !last || hoursAgo(last.at) > 8 ? 't-bad' : '', go: 'sicherungen' })}
        ${tile('🐞 Fehler', A.errors.length, { cls: A.errors.length ? 't-bad' : 't-good', go: 'fehler' })}
      </div>
      <div class="grid2">
        <div class="stack">
          <div class="card"><h2>🔔 Braucht Aufmerksamkeit</h2>
            <div class="alerts" style="margin-top:10px">${al.length ? al.map(([c, ic, t, go]) => `<div class="alert ${c ? `a-${c}` : ''}"><span class="ic">${ic}</span><div>${t}</div>${go ? `<button class="btn ghost small go" ${go.startsWith('firm:') ? `data-act="firm" data-u="${go.slice(5)}"` : `data-tab="${go}"`}>Ansehen</button>` : ''}</div>`).join('')
              : '<div class="alert a-ok"><span class="ic">✅</span><div>Alles im grünen Bereich.</div></div>'}</div></div>
          <div class="card"><h2>⚡ Gerade passiert<button class="linkbtn more" data-tab="hintergrund">Alles im Hintergrund</button></h2>
            <div class="feed">${feed.map(logRow).join('') || '<div class="empty">Noch nichts protokolliert.</div>'}</div></div>
        </div>
        <div class="stack">
          <div class="card"><h2>🏆 Rangliste</h2>
            ${top.map((f, i) => `<div style="padding:8px 0;${i ? 'border-top:1px solid var(--line)' : ''}" ${f.userId ? `class="click" data-act="firm" data-u="${f.userId}"` : ''}>
              <div class="row between"><span><b class="tnum">${i + 1}.</b> <span class="dot" style="background:${esc(f.color || '#999')}"></span><b>${esc(f.name)}</b> <span class="mute small">${f.bot ? '🤖' : esc(f.owner)}</span></span><span class="num small"><b>${keur(f.value)}</b></span></div>
              <div class="bar"><i style="width:${Math.max(2, (f.value / max) * 100)}%;background:${esc(f.color || '#999')}"></i></div></div>`).join('') || '<p class="mute">Noch keine Firmen.</p>'}</div>
          ${inviteCard()}
        </div>
      </div>`;
  }
  function inviteCard() {
    return `<div class="card"><h2>✉️ Kollegen einladen</h2>
      <p class="mute">Schick die Adresse des Spiels und diesen Code.</p>
      ${A.invite ? `<div class="code">${esc(A.invite)}</div>` : '<div class="tag warn">Kein Code: offen für alle</div>'}
      <div class="row" style="margin-top:12px">${A.invite ? '<button class="btn sec small" data-act="copy" data-v="invite">📋 Kopieren</button>' : ''}<button class="btn sec small" data-act="invite" data-v="neu">Neuer Code</button>${A.invite ? '<button class="linkbtn" data-act="invite" data-v="">Ohne Code öffnen</button>' : ''}</div></div>`;
  }

  /* ---------- Spieler ---------- */
  function pPlayers() {
    const q = filter.trim().toLowerCase();
    const list = A.users.filter((u) => !q || [u.displayName, u.username, u.firm].some((x) => String(x || '').toLowerCase().includes(q)));
    const rows = list.map((u) => {
      const f = firmOfUser(u.id), on = hoursAgo(u.lastSeen) < 0.25;
      return `<tr class="click" data-act="firm" data-u="${u.id}">
        <td><div class="who2"><span class="swatch" style="background:${esc(u.color || f?.color || '#9aa')}">${initial(u.displayName)}</span><div><b>${esc(u.displayName)}</b>${on ? ' <span class="tag ok">online</span>' : ''}${u.tester ? ' <span class="tag info" title="Testkonto mit Test-Werkzeugen">🧪 Tester</span>' : ''}<div class="mute small">${esc(u.username)}</div></div></div></td>
        <td>${u.firm ? `<b>${esc(u.firm)}</b><div class="mute small">${f ? `Stufe ${f.lvl} · ${f.done} Aufträge · ${f.contracts} Verträge` : ''}</div>` : '<span class="mute">keine Firma</span>'}</td>
        <td class="num hide-m">${u.place ? `${u.place}.` : '–'}</td>
        <td class="num hide-m">${u.value != null ? keur(u.value) : '–'}</td>
        <td class="num hide-m small" title="${esc(`Letzte 7 Tage: ${span(u.play?.week.open)} offen, davon ${span(u.play?.week.active)} im Vordergrund`)}">${u.play?.week.open ? span(u.play.week.open) : '–'}</td>
        <td class="hide-m small mute" title="${esc(`Zuletzt aktiv ${when(u.lastSeen)}, zuletzt angemeldet ${when(u.lastLogin)}`)}">${esc(ago(u.lastSeen))}</td>
        <td class="act"><span class="mute" aria-hidden="true">›</span></td></tr>`;
    }).join('');
    return `${page('Spieler', 'Alle Spielerkonten mit ihrer Firma. Tipp auf einen Spieler für Details, Protokoll und Aktionen.')}
      <div class="grid2">
        <div class="stack">
          <div class="searchbar"><input type="text" id="filter" placeholder="Suchen nach Name oder Firma" value="${esc(filter)}" aria-label="Spieler suchen"><span class="kbd hide-m" title="Taste / springt in die Suche">/</span></div>
          <div class="card" style="padding:6px 10px">${A.users.length ? `<table class="list"><thead><tr><th>Spieler</th><th>Firma</th><th class="num hide-m">Platz</th><th class="num hide-m">Firmenwert</th><th class="num hide-m" title="Wie lange das Spiel in den letzten 7 Tagen offen war">Spielzeit 7 Tage</th><th class="hide-m">Zuletzt da</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="7" class="mute">Niemand gefunden.</td></tr>'}</tbody></table>`
            : '<div class="empty"><span class="big">👋</span>Noch keine Spieler. Schick den Einladungscode an deine Kollegen.</div>'}</div>
        </div>
        <div class="stack">${inviteCard()}</div>
      </div>`;
  }

  // Wie lange ein Spieler das Spiel offen hatte
  function playCard(u) {
    const p = u.play, rows = p ? [['Heute', p.today], ['Letzte 7 Tage', p.week], ['Insgesamt', p.total]] : [];
    return `<div class="card" style="padding:14px 16px"><h2>⏱️ Spielzeit</h2>${p ? `<table class="list"><thead><tr><th></th><th class="num">Offen</th><th class="num">Im Vordergrund</th></tr></thead><tbody>${rows.map(([n, t]) => `<tr><td>${n}</td><td class="num"><b>${span(t.open)}</b></td><td class="num">${span(t.active)}</td></tr>`).join('')}</tbody></table>`
      : '<p class="mute small">Noch keine Spielzeit erfasst.</p>'}
      <p class="mute small" style="margin:8px 0 0">Offen zählt auch Tabs im Hintergrund.${A.playSince ? ` Erfasst seit ${when(`${A.playSince}T12:00:00`, { day: '2-digit', month: '2-digit', year: 'numeric' })}.` : ''}</p></div>`;
  }

  // Detailansicht eines Spielers als Seitenleiste
  function renderDrawer() {
    const u = drawer != null && A.users.find((x) => x.id === drawer);
    if (!u) { $('drawer').hidden = true; return; }
    const f = firmOfUser(u.id);
    const keepScroll = $('drawerc').scrollTop;
    const log = f ? I.log.filter((l) => l.f.includes(f.id) && l.k !== 'leer').slice(0, 25) : [];
    const kv = f ? [['Konto', keur(f.cash)], ['Firmenwert', keur(f.value)], ['Platz', u.place ? `${u.place}.` : '–'], ['Stufe', f.lvl], ['Ruf', nf.format(f.rep)], ['Mitarbeiter', f.staff],
      ['Erledigt', f.done], ['Verträge', f.contracts], ['Laufend', f.projects], ['7 Tage', `${f.wins7} / ${f.bids7}`], ['Angebote offen', f.openBids], ['Kredit', f.loan ? keur(f.loan) : '–']] : [];
    // Mit eigenem Logo steht das Bild im Kopf, sonst der Anfangsbuchstabe in der Firmenfarbe
    const head = f?.logoImg ? `<span class="swatch logo" style="border-color:${esc(f.color || '#9aa')}"><img src="/api/logo/${esc(f.logoImg)}.png" alt=""></span>`
      : `<span class="swatch" style="background:${esc(f?.color || u.color || '#9aa')}">${initial(f?.name || u.displayName)}</span>`;
    $('drawerc').innerHTML = `<div class="top">${head}
        <div><h2>${esc(f?.name || u.displayName)}</h2><div class="mute small">${esc(u.displayName)} · ${esc(u.username)} · zuletzt da ${esc(ago(u.lastSeen))}</div></div>
        <button class="btn ghost small x" data-act="closedrawer" aria-label="Schließen">✕</button></div>
      <div class="body">
        ${f ? `<div class="kv">${kv.map(([k, v]) => `<div><small>${k}</small><b>${esc(v)}</b></div>`).join('')}</div>
          <div class="helps">${firmHelps(f)}</div>` : '<div class="notice">Dieser Spieler hat gerade keine Firma.</div>'}
        ${playCard(u)}
        <div class="card" style="padding:14px 16px"><h2>📜 Protokoll der Firma</h2>${log.length ? `<div class="feed">${log.map(logRow).join('')}</div>` : '<p class="mute small">Noch nichts protokolliert.</p>'}</div>
        ${f ? `<details class="fold"><summary>✏️ Firma umbenennen</summary><div><form id="renameform" data-u="${u.id}"><label class="field">Neuer Name<input type="text" name="name" maxlength="28" minlength="2" required value="${esc(f.name)}"></label><span class="mute small">Der Spieler bekommt dazu eine Nachricht im Bericht.</span><div class="row end"><button class="btn sec small">Umbenennen</button></div></form></div></details>
          ${f.logoImg ? `<details class="fold"><summary>🎨 Eigenes Logo</summary><div class="row between"><img src="/api/logo/${esc(f.logoImg)}.png" alt="Logo von ${esc(f.name)}" width="56" height="56" style="border-radius:8px;background:#fff;border:1px solid #dde2e6;object-fit:contain"><span class="small" style="flex:1;margin:0 12px">Passt das Logo nicht in die Stadt, kannst du es entfernen. Die Firma bekommt ihr Symbol zurück und der Spieler eine Nachricht.</span>${dangerBtn(`lg${u.id}`, 'rmlogo', '✕ Logo entfernen', 'Wirklich entfernen?', `data-u="${u.id}"`)}</div></details>` : ''}
          <details class="fold"><summary>💶 Ausgleichszahlung</summary><div><form id="grantform" data-u="${u.id}">
            <label class="field">Betrag in €<input type="number" name="amount" step="100" min="-100000" max="100000" required placeholder="z. B. 5000 oder -2000"><span class="hint">Mit Minus wird abgebucht. Höchstens 100.000 €.</span></label>
            <label class="field">Grund (sieht der Spieler)<input type="text" name="reason" maxlength="120" placeholder="z. B. Ausgleich für einen Fehler im Spiel"></label>
            <div class="row end"><button class="btn sec small">Buchen</button></div></form></div></details>` : ''}
        <details class="fold"><summary>🔐 Konto</summary><div class="stack" style="gap:10px">
          <div class="row between"><span class="small">${u.tester ? '<b>🧪 Tester:</b> darf im Spiel Wartezeiten überspringen, Ruf, Geld und Stufe erhöhen.' : 'Zum Tester machen: bekommt im Spiel Test-Werkzeuge (Wartezeiten überspringen, Ruf, Geld, Stufe).'}</span><button class="btn sec small" data-act="tester" data-u="${u.id}" data-v="${u.tester ? '' : '1'}">${u.tester ? 'Rolle entfernen' : '🧪 Tester'}</button></div>
          <div class="row between"><span class="small">Neues Passwort erzeugen. Der Spieler wird überall abgemeldet.</span><button class="btn sec small" data-act="pw" data-u="${u.id}">🔑 Zurücksetzen</button></div>
          ${f ? `<div class="row between"><span class="small">Firma startet von vorne, das Konto bleibt.</span>${dangerBtn(`rf${u.id}`, 'resetfirm', '↺ Firma zurücksetzen', 'Wirklich von vorne?', `data-u="${u.id}"`)}</div>` : ''}
          <div class="row between"><span class="small">Konto und Firma endgültig löschen.</span>${dangerBtn(`rm${u.id}`, 'remove', '✕ Spieler entfernen', 'Wirklich entfernen?', `data-u="${u.id}"`)}</div>
        </div></details>
      </div>`;
    $('drawer').hidden = false;
    $('drawerc').scrollTop = keepScroll;
  }

  /* ---------- Hintergrund ---------- */
  function firmHelps(f) {
    const t = [];
    if (f.opening) t.push(`<span class="tag ok" title="Garantierte Direktanfragen für neue Firmen">🎉 Eröffnung: noch ${f.opening.left}, nächste in ${dec(f.opening.inH)} Std.</span>`);
    if (f.openStat) t.push(`<span class="tag" title="Eröffnungs-Anfragen bekommen und gewonnen">🎉 ${f.openStat.won} von ${f.openStat.sent} gewonnen</span>`);
    if (!f.bot && f.newbie) t.push('<span class="tag ok" title="Kleiner Bonus bei der Vergabe: voll bis 3 erledigte Aufträge, läuft bis zum 8. aus. Computer-Firmen halten sich bei Anfragen zurück, auf die diese Firma geboten hat.">🌱 Neulingsbonus</span>');
    if (f.protect) t.push('<span class="tag info" title="48 Stunden kein Abwerben">🛡️ Abwerbeschutz</span>');
    if (f.bot && f.push > 1) t.push(`<span class="tag warn" title="Computer-Firma liegt weit hinten und strengt sich mehr an">🤖 Schub ×${dec(f.push, 2)}</span>`);
    if (f.neg) t.push('<span class="tag bad">🚨 Notverwaltung</span>');
    if (f.loan) t.push(`<span class="tag" title="Offener Kredit bei der Hausbank">🏦 ${keur(f.loan)}</span>`);
    if (f.directNow) t.push(`<span class="tag ok">⭐ ${f.directNow} Direktanfrage${f.directNow > 1 ? 'n' : ''} offen</span>`);
    if (!f.bot && f.autoBid) t.push('<span class="tag" title="Bietet per Richtlinie automatisch">🤖 Auto-Angebote</span>');
    return t.join(' ') || '<span class="mute small">–</span>';
  }
  function pInsight() {
    const m = I.market;
    const rows = I.firms.map((f) => `<tr ${f.userId ? `class="click" data-act="firm" data-u="${f.userId}"` : ''}>
        <td><div class="who2"><span class="swatch" style="background:${esc(f.color || '#999')}">${f.bot ? '🤖' : initial(f.name)}</span><div><b>${esc(f.name)}</b><div class="mute small">${f.bot ? 'Computer-Firma' : esc(f.owner)} · Stufe ${f.lvl} · seit ${f.age < 48 ? `${f.age} Std.` : `${Math.round(f.age / 24)} Tagen`}</div><div class="helps show-m">${firmHelps(f)}</div></div></div></td>
        <td class="num">${keur(f.cash)}</td>
        <td class="num hide-m">${f.done}</td>
        <td class="num hide-m">${f.contracts}</td>
        <td class="num hide-m">${f.projects}</td>
        <td class="num" title="Gewonnen / mitgeboten, letzte 7 Spieltage">${f.wins7} / ${f.bids7}</td>
        <td class="hide-m"><div class="helps">${firmHelps(f)}</div></td></tr>`).join('');
    const list = I.log.filter((l) => (logKind ? l.k === logKind : l.k !== 'leer') && (!logFirm || l.f.includes(Number(logFirm))));
    const shown = list.slice(0, openMore.log ? 600 : 60);
    return `${page('Hintergrund', 'Was die Spiellogik entscheidet, mit Werten, die Spieler nicht sehen. So lässt sich nachvollziehen, wer welche Aufträge bekommt und warum.')}
      <div class="tiles">${tile('📋 Offene Anfragen', m.open)}${tile('⭐ Direktanfragen', m.direct)}${tile('🎉 Eröffnung offen', m.opening)}${tile('🕳️ Ohne Angebot', m.noBids)}${tile('🏘️ Kunden frei', `${m.free} von ${m.customers}`)}</div>
      <div class="card" style="margin-bottom:16px"><h2>🏢 Firmen</h2>
        <div style="overflow-x:auto"><table class="list"><thead><tr><th>Firma</th><th class="num">Konto</th><th class="num hide-m">Erledigt</th><th class="num hide-m">Verträge</th><th class="num hide-m">Laufend</th><th class="num" title="Gewonnen / mitgeboten, letzte 7 Spieltage">7 Tage</th><th class="hide-m">Hilfen und Zustand</th></tr></thead><tbody>${rows}</tbody></table></div>
        <p class="mute small" style="margin:10px 0 0">7 Tage: gewonnen von allen Ausschreibungen, bei denen die Firma mitgeboten hat. Direkt angenommene Anfragen zählen mit.</p></div>
      <div class="card"><h2>📜 Protokoll<span class="more mute">${list.length} Einträge</span></h2>
        <div class="chips">${LOG_KINDS.map(([k, n]) => `<button class="chip" data-act="logkind" data-v="${k}" ${logKind === k ? 'aria-pressed="true"' : ''}>${n}</button>`).join('')}
          <select data-set="logfirm" aria-label="Nach Firma filtern" style="width:auto;min-height:34px;padding:4px 10px;font-size:14px"><option value="">Alle Firmen</option>${I.firms.map((f) => `<option value="${f.id}" ${String(f.id) === logFirm ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></div>
        <div class="feed">${shown.map(logRow).join('') || '<div class="empty"><span class="big">🔎</span>Nichts gefunden. Das Protokoll füllt sich, während die Welt läuft.</div>'}</div>
        ${list.length > 60 ? `<button class="linkbtn" data-act="more" data-k="log">${openMore.log ? 'Weniger zeigen' : `Alle ${list.length} zeigen`}</button>` : ''}</div>`;
  }

  /* ---------- Welt ---------- */
  function pWorld() {
    const ev = A.event;
    return `${page('Welt', 'Tempo, Gegner, Ankündigungen und der Infoscreen. Änderungen gelten sofort für alle.')}
      <div class="grid">
        <div class="card"><h2>⏱️ Tempo und Gegner</h2>
          <label class="field">Tempo der Welt<select data-set="speed">${Object.entries(A.speeds).map(([k, n]) => `<option value="${esc(k)}" ${A.speed === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
          <label class="field">Computer-Firmen als Lückenfüller<select data-set="bots">${[0, 1, 2, 3].map((n) => `<option value="${n}" ${A.bots === n ? 'selected' : ''}>${n === 0 ? 'keine' : n}</option>`).join('')}</select>
            <span class="hint">Beleben eine kleine Welt. Kommen mehr Kollegen dazu, kannst du sie wieder herausnehmen.</span></label></div>
        <form class="card" id="announceform"><h2>📢 Ankündigung an alle</h2>
          <p class="mute">Jeder Spieler sieht sie als Fenster im Spiel, bis er auf „Alles klar“ drückt. Sie steht auch in den Stadtmeldungen und auf dem Infoscreen.</p>
          <label class="field">Text<textarea name="text" maxlength="200" minlength="3" required placeholder="Heute um 20 Uhr gibt es ein Update, das Spiel ist kurz weg."></textarea></label>
          <div class="row end"><button class="btn small">Senden</button></div>
          ${(A.announces || []).length ? `<div class="h2" style="font-size:15px;margin-top:14px">Bisherige Ankündigungen</div>${A.announces.map((x) => `<div class="logrow"><span class="ic" aria-hidden="true">📢</span><div style="flex:1"><div>${esc(x.text)}</div><div class="when">${esc(ago(x.at))} · bestätigt von ${x.seen} von ${x.players}</div></div>${dangerBtn(`an${x.id}`, 'unannounce', 'Löschen', 'Wirklich?', `data-id="${x.id}"`)}</div>`).join('')}` : ''}</form>
        <div class="card"><h2>🌦️ Gerade in der Stadt</h2>
          ${ev ? `<div class="alert ${ev.good ? 'a-ok' : 'a-warn'}" style="margin-top:8px"><span class="ic">${ev.good ? '📈' : '📉'}</span><div><b>${esc(ev.name)}</b><div class="small">${esc(ev.text)}</div></div></div>` : '<p class="mute">Gerade kein besonderes Ereignis.</p>'}
          ${(A.seasons || []).length ? `<div class="row" style="margin-top:10px">${A.seasons.map((s) => `<span class="tag info">${esc(s.icon)} ${esc(s.name)}</span>`).join('')}</div>` : ''}</div>
        <div class="card"><h2>📺 Infoscreen</h2>
          <p class="mute">Seite für einen Bildschirm im Büro: Karte mit Kamerafahrt, Rangliste und alles, was gerade passiert. Wer den Link hat, kann nur zuschauen.</p>
          ${A.tvKey ? `<input class="mono" id="tvlink" readonly value="${esc(`${location.origin}/tv#${A.tvKey}`)}">
            <div class="row" style="margin-top:10px"><button class="btn sec small" data-act="copy" data-v="tv">📋 Kopieren</button><a class="btn sec small" href="/tv#${esc(A.tvKey)}" target="_blank" rel="noopener">Öffnen</a><button class="btn sec small" data-act="tv" data-v="1">Neuer Link</button><button class="linkbtn" data-act="tv" data-v="">Ausschalten</button></div>`
          : '<button class="btn sec small" data-act="tv" data-v="1">Infoscreen-Link erstellen</button>'}
          <details class="tvown" style="margin-top:8px"><summary class="linkbtn" style="list-style:none">Eigenen Link festlegen</summary>
            <form id="tvform"><label class="field">Alter Link oder Schlüssel<input type="text" id="tvkey" name="key" autocomplete="off" placeholder="https://…/tv#… oder nur der Teil nach #" required></label>
            <button class="btn sec small">Übernehmen</button></form></details></div>
        <div class="card"><h2>🎨 Eigene Logos</h2>
          <p class="mute">Spieler können ein eigenes Bild als Firmenlogo hochladen. Es erscheint auf der Karte, in der Rangliste und am Infoscreen. Ausgeschaltet zeigen alle Firmen wieder ihr Symbol, die Bilder bleiben gespeichert und kommen beim Einschalten zurück.</p>
          <div class="row between"><span>${A.logos?.on !== false ? '<span class="tag ok">eingeschaltet</span>' : '<span class="tag warn">abgeschaltet</span>'} <span class="mute small">${A.logos?.count || 0} hochgeladen</span></span>
            <button class="btn sec small" data-act="logos" data-v="${A.logos?.on !== false ? '' : '1'}">${A.logos?.on !== false ? 'Abschalten' : 'Einschalten'}</button></div>
          <p class="mute small" style="margin-top:8px">Ein einzelnes Logo entfernst du beim Spieler unter „Eigenes Logo“.</p></div>
        <div class="card danger-zone"><h2>⚠️ Welt zurücksetzen</h2>
          <p class="mute">Neue Stadt, alle Firmen starten bei null. Der Endstand von Welt ${A.generation} kommt in die Ruhmeshalle, Konten bleiben erhalten. Vorher wird automatisch gesichert.</p>
          ${dangerBtn('reset', 'reset', 'Welt zurücksetzen', 'Wirklich alles zurücksetzen?', '', 'btn warn')}</div>
      </div>`;
  }

  /* ---------- Sicherungen ---------- */
  function pSnaps() {
    const list = A.snapshots.slice(0, openMore.snaps ? 999 : 10);
    const rows = list.map((x) => {
      const old = x.generation !== A.generation;
      return `<tr><td><b>${esc(when(x.at, { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }))}</b><div class="mute small">${esc(ago(x.at))}</div></td>
        <td>Welt ${x.generation} · ${esc(gdate(x.t))}${old ? ' <span class="tag">alte Welt</span>' : ''}</td>
        <td class="hide-m"><span class="tag ${x.note === 'Von Hand' ? 'you' : ''}">${esc(x.note || 'Automatisch')}</span></td>
        <td class="num hide-m mute small">${bytes(x.bytes)}</td>
        <td class="act">${dangerBtn(`rs${x.id}`, 'restore', old ? 'Alte Welt zurückholen' : 'Wiederherstellen', 'Wirklich zurückholen?', `data-id="${x.id}"`)}</td></tr>`;
    }).join('');
    return `${page('Sicherungen', 'Alle 6 Stunden automatisch, die letzten 28 Stände bleiben (etwa eine Woche). Beim Wiederherstellen springt die Welt für alle auf diesen Stand, der Stand davor wird vorher gesichert.', '<button class="btn" data-act="snap">💾 Jetzt sichern</button>')}
      <div class="card" style="padding:6px 10px">${A.snapshots.length ? `<table class="list"><thead><tr><th>Zeitpunkt</th><th>Stand</th><th class="hide-m">Art</th><th class="num hide-m">Größe</th><th></th></tr></thead><tbody>${rows}</tbody></table>
        ${A.snapshots.length > 10 ? `<div style="padding:0 10px"><button class="linkbtn" data-act="more" data-k="snaps">${openMore.snaps ? 'Weniger zeigen' : `Alle ${A.snapshots.length} zeigen`}</button></div>` : ''}`
        : '<div class="empty"><span class="big">💾</span>Noch keine Sicherung vorhanden.</div>'}</div>`;
  }

  /* ---------- Fehler ---------- */
  function pErrors() {
    const list = A.errors.slice(0, openMore.errs ? 999 : 15);
    const items = list.map((e) => `<details class="errlog" data-err="${e.id}" ${openErr.has(e.id) ? 'open' : ''}><summary><span class="tag ${e.source === 'browser' ? 'info' : 'bad'}">${e.source === 'browser' ? '🌐 Browser' : '🖥️ Server'}</span>${e.count > 1 ? ` <span class="tag">${e.count}×</span>` : ''} <b>${esc(e.message)}</b>
        <div class="mute small">${esc(when(e.lastAt))}${e.count > 1 ? ` · zuerst ${esc(when(e.firstAt))}` : ''}${e.user ? ` · bei ${esc(e.user)}` : ''}</div></summary>${e.detail ? `<pre>${esc(e.detail)}</pre>` : '<p class="mute small">Keine weiteren Angaben.</p>'}</details>`).join('');
    return `${page('Fehler', 'Fehler vom Server und aus den Browsern der Spieler. Gleiche Fehler werden zusammengefasst, aufgeklappte bleiben offen.', A.errors.length ? '<button class="btn sec" data-act="clearerr">Protokoll leeren</button>' : '')}
      <div class="card">${A.errors.length ? items + (A.errors.length > 15 ? `<button class="linkbtn" data-act="more" data-k="errs">${openMore.errs ? 'Weniger zeigen' : `Alle ${A.errors.length} zeigen`}</button>` : '')
        : '<div class="empty"><span class="big">✅</span>Keine Fehler. Schön ruhig hier.</div>'}</div>`;
  }

  /* ---------- Fehlerberichte der Spieler ---------- */
  let bugView = 'open';
  function pBugs() {
    const all = A.bugs || [], open = all.filter((x) => !x.done), done = all.filter((x) => x.done);
    const src = bugView === 'done' ? done : open;
    const list = src.slice(0, openMore.bugs ? 999 : 20);
    const item = (x) => `<div class="card bug${x.done ? ' done' : ''}">
        <div class="row between"><div class="who2"><span class="avatar">${initial(x.user)}</span><div><b>${esc(x.user || 'Gelöschtes Konto')}</b>${x.firm ? ` · ${esc(x.firm)}` : ''}
          <div class="mute small">${esc(when(x.at))} · ${esc(ago(x.at))}${x.done && x.doneAt ? ` · erledigt ${esc(ago(x.doneAt))}` : ''}</div></div></div>
          <div class="row">${x.userId != null && firmOfUser(x.userId) ? `<button class="btn ghost small" data-act="firm" data-u="${x.userId}">Firma</button>` : ''}
            <button class="btn ${x.done ? 'sec' : ''} small" data-act="bugdone" data-id="${x.id}" data-v="${x.done ? '' : '1'}">${x.done ? 'Wieder öffnen' : '✓ Erledigt'}</button>
            ${dangerBtn(`bd${x.id}`, 'bugdel', 'Löschen', 'Wirklich löschen?', `data-id="${x.id}"`)}</div></div>
        <p class="bugtext">${esc(x.text)}</p>
        <div class="meta">${x.version ? `<span class="tag">Version ${esc(x.version)}</span>` : ''}${x.t != null ? `<span class="tag">🕒 ${esc(gtime(x.t))}</span>` : ''}${x.area ? `<span class="tag info">📂 ${esc(x.area)}</span>` : ''}${x.screen ? `<span class="tag">🖥️ ${esc(x.screen)}</span>` : ''}</div>
        ${x.browser ? `<div class="mute small bugua">${esc(x.browser)}</div>` : ''}</div>`;
    const seg = `<div class="row"><button class="btn small ${bugView === 'open' ? '' : 'sec'}" data-act="bugview" data-v="open">Offen (${open.length})</button><button class="btn small ${bugView === 'done' ? '' : 'sec'}" data-act="bugview" data-v="done">Erledigt (${done.length})</button></div>`;
    return `${page('Fehlerberichte', 'Was Spieler über „Fehler melden“ im Spiel geschickt haben. Firma, Version, Spielzeit, geöffneter Bereich und Browser kommen automatisch mit.', seg)}
      <div class="stack">${list.length ? list.map(item).join('') + (src.length > 20 ? `<button class="linkbtn" data-act="more" data-k="bugs">${openMore.bugs ? 'Weniger zeigen' : `Alle ${src.length} zeigen`}</button>` : '')
        : `<div class="card"><div class="empty"><span class="big">${bugView === 'done' ? '🗂️' : '📭'}</span>${bugView === 'done' ? 'Noch nichts erledigt.' : 'Keine offenen Berichte.'}</div></div>`}</div>`;
  }

  /* ---------- KI-Assistent ---------- */
  function pAI() {
    const X = A.assistant;
    if (!X) return page('KI-Assistent', '');
    const name = (uid) => A.users.find((u) => u.id === uid) || null;
    const who = (uid) => { const u = name(uid); return u ? `<b>${esc(u.displayName)}</b>${u.firm ? ` <span class="mute small">· ${esc(u.firm)}</span>` : ''}` : '<span class="mute">Gelöschtes Konto</span>'; };
    const rows = X.users.map((u) => `<tr><td>${who(u.userId)}</td>
      <td class="num">${u.today} / ${X.perDay}${u.blocked ? ' <span class="tag bad">Limit</span>' : ''}</td>
      <td class="num hide-m">${u.hour} / ${X.perHour}</td><td class="num hide-m">${u.total}</td><td class="num hide-m">${u.off || ''}</td>
      <td class="small mute hide-m">${u.last ? esc(ago(u.last)) : '–'}</td>
      <td class="act"><button class="btn sec small" data-act="aireset" data-u="${u.userId}">Zurücksetzen</button></td></tr>`).join('');
    const list = X.recent.slice(0, openMore.ai ? 50 : 10);
    const item = (r) => `<details class="errlog"><summary><div class="row between"><div>${who(r.userId)}${r.game ? '' : ' <span class="tag bad">abgelehnt</span>'}<div>${esc(r.q)}</div></div><span class="mute small">${esc(ago(r.at))}</span></div></summary>
      <p class="mute small" style="margin:6px 0 0;white-space:pre-wrap">${esc(r.a)}</p></details>`;
    return `${page('KI-Assistent', 'Wer den Byte-Assistenten im Spiel wie oft fragt. Die Zähler liegen im Arbeitsspeicher und beginnen nach einem Neustart von vorn, der Tag wechselt um Mitternacht (UTC).', X.users.length ? dangerBtn('aiall', 'aiall', 'Alle zurücksetzen', 'Wirklich alle?') : '')}
      <div class="tiles">
        ${tile('🤖 Status', X.on ? 'an' : 'aus', { cls: X.on ? 't-good' : '', sub: X.on ? esc(X.model) : 'ANTHROPIC_API_KEY in der .env setzen' })}
        ${tile('💬 Fragen heute', `${X.today} / ${X.max}`, { sub: `${X.players} ${X.players === 1 ? 'Spieler' : 'Spieler'}` })}
        ${tile('❌ Abgelehnt heute', String(X.off || 0), { sub: 'Fragen ohne Spielbezug' })}
        ${tile('⏱️ Grenzen pro Spieler', `${X.perDay} am Tag`, { sub: `${X.perHour} pro Stunde, ${X.cooldown} s Abstand, ${X.qMax} Zeichen` })}
      </div>
      <div class="stack"><div class="card" style="padding:6px 10px">${rows ? `<table class="list"><tr class="mute small"><td>Spieler</td><td class="num">Heute</td><td class="num hide-m">Stunde</td><td class="num hide-m">Gesamt</td><td class="num hide-m">Abgelehnt</td><td class="hide-m">Zuletzt</td><td></td></tr>${rows}</table>`
        : '<div class="empty"><span class="big">💬</span>Seit dem letzten Neustart hat noch niemand gefragt.</div>'}</div>
      ${X.recent.length ? `<div class="card"><h2>📝 Letzte Fragen</h2><p class="mute small" style="margin:4px 0 8px">Antippen zeigt die Antwort.</p>${list.map(item).join('')}
        ${X.recent.length > 10 ? `<button class="linkbtn" data-act="more" data-k="ai">${openMore.ai ? 'Weniger zeigen' : `Alle ${X.recent.length} zeigen`}</button>` : ''}</div>` : ''}</div>`;
  }

  /* ---------- Server ---------- */
  function pServer() {
    const S = A.server || {};
    const tickCls = S.tickMs > 100 ? 't-bad' : S.tickMs > 40 ? '' : 't-good';
    const meter = (label, v, max, txt, warnAt) => `<div class="meter"><div class="row between small"><b>${label}</b><span class="mute">${txt}</span></div><div class="bar"><i style="width:${Math.min(100, (v / max) * 100)}%;background:${v > warnAt ? 'var(--warn)' : 'var(--good)'}"></i></div></div>`;
    return `${page('Server', 'Wie es dem Spielserver geht. Die Werte kommen direkt vom laufenden Prozess.', '<button class="btn sec" data-act="refresh">↻ Aktualisieren</button>')}
      <div class="tiles">
        ${tile('🏷️ Version', S.version || '–', { sub: S.build ? `Build ${esc(S.build)}` : '' })}
        ${A.news ? tile('📰 Neuigkeiten gelesen', `${A.news.seen} von ${A.news.players}`, { sub: `Version ${esc(A.news.version)}: ${esc(A.news.title || '')}` }) : ''}
        ${tile('⏳ Läuft seit', S.uptime != null ? dur(S.uptime) : '–', { sub: S.startedAt ? `gestartet ${when(S.startedAt)}` : '' })}
        ${S.assistant ? tile('🤖 KI-Assistent', S.assistant.on ? `${S.assistant.today} Fragen heute` : 'aus', { go: 'ki', sub: S.assistant.on ? `${esc(S.assistant.model)} · ${S.assistant.players} Spieler · Grenze ${S.assistant.max} am Tag` : 'ANTHROPIC_API_KEY in der .env setzen' }) : ''}
        ${tile('⚙️ Takt der Welt', S.tickMs != null ? `${dec(S.tickMs)} ms` : '–', { cls: tickCls, sub: `Spitze ${dec(S.tickMax || 0)} ms, einmal pro Sekunde` })}
        ${tile('💽 Speichern', S.saveMs != null ? `${S.saveMs} ms` : '–', { sub: S.savedAt ? `zuletzt ${ago(S.savedAt)}` : '' })}
      </div>
      <div class="grid">
        <div class="card"><h2>📦 Speicher</h2><div class="stack" style="gap:14px;margin-top:10px">
          ${meter('Arbeitsspeicher', S.rss || 0, 1024 * 1024 * 1024, `${bytes(S.rss)} (davon ${bytes(S.heap)} Spiel)`, 600 * 1024 * 1024)}
          ${meter('Spielwelt', S.bytes || 0, 20 * 1024 * 1024, bytes(S.bytes), 10 * 1024 * 1024)}
          ${meter('Datenbank', S.dbBytes || 0, 2 * 1024 * 1024 * 1024, bytes(S.dbBytes), 1024 * 1024 * 1024)}</div></div>
        <div class="card"><h2>🧾 Details</h2>
          <table class="list" style="margin-top:6px">
            <tr><td class="mute">Node.js</td><td class="num">${esc(S.node || '–')}</td></tr>
            <tr><td class="mute">Welt</td><td class="num">Nr. ${A.generation} · ${esc(speedName())}</td></tr>
            <tr><td class="mute">Firmen</td><td class="num">${A.firms} (${A.bots} Computer)</td></tr>
            <tr><td class="mute">Protokoll Hintergrund</td><td class="num">${I.log.length} Einträge</td></tr>
            <tr><td class="mute">Sicherungen</td><td class="num">${A.snapshots.length}</td></tr></table>
          <p class="mute small" style="margin:10px 0 0">Update auf dem Server: <code>git pull && docker compose pull && docker compose up -d</code></p></div>
      </div>`;
  }

  /* ---------- Admin-Konten ---------- */
  function pAccounts() {
    const rows = A.admins.map((a) => `<tr><td><div class="who2"><span class="avatar">${initial(a.displayName)}</span><div><b>${esc(a.displayName)}</b>${a.id === A.me.id ? ' <span class="tag you">Du</span>' : ''}<div class="mute small">${esc(a.username)}</div></div></div></td>
      <td class="small mute hide-m">angelegt ${esc(when(a.createdAt, { day: '2-digit', month: '2-digit', year: 'numeric' }))}</td>
      <td class="small mute hide-m">zuletzt ${esc(ago(a.lastSeen))}</td>
      <td class="act">${a.id === A.me.id ? '' : dangerBtn(`ra${a.id}`, 'rmadmin', 'Entfernen', 'Wirklich entfernen?', `data-u="${a.id}"`)}</td></tr>`).join('');
    return `${page('Admin-Konten', 'Admin-Konten haben keine Firma und können nur die Verwaltung öffnen. Zum Mitspielen nutzt du ein normales Spielerkonto.')}
      <div class="stack">
        <div class="card" style="padding:6px 10px"><table class="list">${rows}</table></div>
        <div class="grid">
          <form class="card" id="addadmin"><h2>➕ Weiteres Admin-Konto</h2>
            <label class="field">Benutzername<input type="text" name="username" minlength="3" maxlength="24" required autocomplete="off"></label>
            <label class="field">Passwort (mindestens 10 Zeichen)<input type="password" name="password" minlength="10" maxlength="128" required autocomplete="new-password"></label>
            <div class="row end"><button class="btn sec">Anlegen</button></div></form>
          <form class="card" id="pwform"><h2>🔑 Eigenes Passwort ändern</h2>
            <label class="field">Altes Passwort<input type="password" name="old" required autocomplete="current-password"></label>
            <label class="field">Neues Passwort (mindestens 10 Zeichen)<input type="password" name="new" minlength="10" maxlength="128" required autocomplete="new-password"></label>
            <div class="row end"><button class="btn sec">Passwort ändern</button></div></form>
        </div>
      </div>`;
  }

  /* ---------- Aktionen ---------- */
  async function send(body) {
    try {
      const r = await api('/api/admin', body);
      if (r.password) {
        modal(`<h2>Neues Passwort</h2><p>Gib dieses Passwort an <b>${esc(r.for)}</b> weiter. Es kann danach im Spiel unter „Konto“ geändert werden.</p>
          <input class="mono" readonly value="${esc(r.password)}" style="font-size:20px;text-align:center"><div class="row between" style="margin-top:14px"><button class="btn sec" data-act="copypw" data-v="${esc(r.password)}">Kopieren</button><button class="btn" data-act="close">Fertig</button></div>`);
      } else toast(r.msg);
      await load();
      return true;
    } catch (err) {
      if (err.status === 401) { sess = await api('/api/admin/session'); gate(); return false; }
      toast(err.message, 'bad');
      return false;
    }
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('Kopiert'); } catch { toast('Kopieren ging nicht. Bitte von Hand markieren.', 'bad'); }
  }
  function openDrawer(uid) { drawer = uid; armed = ''; $('drawerc').scrollTop = 0; renderDrawer(); $('drawerc').querySelector('.x')?.focus(); }
  function closeDrawer() { drawer = null; armed = ''; $('drawer').hidden = true; }
  function goTab(k) { tab = k; armed = ''; history.replaceState(null, '', `#${tab}`); render(); scrollTo(0, 0); }

  document.addEventListener('click', async (e) => {
    if (e.target.id === 'modal') return closeModal();
    if (e.target.id === 'drawer') return closeDrawer();
    const b = e.target.closest('[data-act]');
    const t = !b && e.target.closest('[data-tab]');
    if (t) { closeDrawer(); goTab(t.dataset.tab); return; }
    if (!b) return;
    const a = b.dataset.act, id = Number(b.dataset.u ?? b.dataset.id);
    // Gefährliches erst beim zweiten Klick
    if (b.dataset.arm && armed !== b.dataset.arm) { arm(b.dataset.arm); render(); return; }
    if (b.dataset.arm) { armed = ''; clearTimeout(armTimer); }
    switch (a) {
      case 'logout': await api('/api/admin/logout', {}).catch(() => {}); sess = await api('/api/admin/session'); A = null; closeDrawer(); gate(); return;
      case 'refresh': load(); return;
      case 'close': closeModal(); return;
      case 'firm': if (Number.isFinite(id)) openDrawer(id); return;
      case 'closedrawer': closeDrawer(); return;
      case 'announceopen': goTab('welt'); setTimeout(() => document.querySelector('#announceform textarea')?.focus(), 30); return;
      case 'copy': copy(b.dataset.v === 'tv' ? $('tvlink').value : A.invite); return;
      case 'copypw': copy(b.dataset.v); return;
      case 'invite': send({ type: 'invite', code: b.dataset.v }); return;
      case 'tv': send({ type: 'tv', on: !!b.dataset.v }); return;
      case 'logos': send({ type: 'logos', on: !!b.dataset.v }); return;
      case 'snap': b.disabled = true; send({ type: 'snapshot' }); return;
      case 'bugview': bugView = b.dataset.v === 'done' ? 'done' : 'open'; openMore.bugs = false; render(); return;
      case 'bugdone': send({ type: 'bugDone', id, done: !!b.dataset.v }); return;
      case 'bugdel': send({ type: 'bugDelete', id }); return;
      case 'aireset': send({ type: 'aiReset', userId: id }); return;
      case 'aiall': send({ type: 'aiReset', all: true }); return;
      case 'clearerr': openErr.clear(); send({ type: 'clearErrors' }); return;
      case 'more': openMore[b.dataset.k] = !openMore[b.dataset.k]; render(); return;
      case 'logkind': logKind = b.dataset.v; openMore.log = false; render(); return;
      case 'pw': send({ type: 'resetPassword', userId: id }); return;
      case 'tester': send({ type: 'tester', userId: id, on: !!b.dataset.v }); return;
      case 'resetfirm': send({ type: 'resetCompany', userId: id, confirm: true }); return;
      case 'rmlogo': send({ type: 'removeLogo', userId: id }); return;
      case 'remove': if (await send({ type: 'removeUser', userId: id, confirm: true })) closeDrawer(); return;
      case 'restore': send({ type: 'restore', id, confirm: true }); return;
      case 'reset': send({ type: 'reset', confirm: true }); return;
      case 'unannounce': send({ type: 'unannounce', id }); return;
      case 'rmadmin': send({ type: 'removeAdmin', userId: id, confirm: true }); return;
      default:
    }
  });

  document.addEventListener('toggle', (e) => {
    const d = e.target;
    if (d.matches?.('details.errlog')) { const id = Number(d.dataset.err); if (d.open) openErr.add(id); else openErr.delete(id); }
  }, true);
  document.addEventListener('change', (e) => {
    const s = e.target.dataset.set;
    if (s === 'speed') send({ type: 'speed', speed: e.target.value });
    if (s === 'bots') send({ type: 'bots', bots: Number(e.target.value) });
    if (s === 'logfirm') { logFirm = e.target.value; openMore.log = false; render(); }
  });
  document.addEventListener('input', (e) => { if (e.target.id === 'filter') { filter = e.target.value; render(); } });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (!$('modal').hidden) closeModal(); else if (!$('drawer').hidden) closeDrawer(); return; }
    if (e.key === 'Enter' && e.target.matches?.('.tile.click')) { e.target.click(); return; }
    // „/“ springt in die Spielersuche
    if (e.key === '/' && !e.target.matches?.('input,textarea,select') && !$('app').hidden) { e.preventDefault(); if (tab !== 'spieler') goTab('spieler'); $('filter')?.focus(); }
  });
  document.addEventListener('submit', async (e) => {
    if (e.target.id === 'gateform') return;
    e.preventDefault();
    const f = e.target, data = Object.fromEntries(new FormData(f));
    if (f.id === 'addadmin' && await send({ type: 'addAdmin', ...data })) f.reset();
    if (f.id === 'pwform' && await send({ type: 'password', ...data })) f.reset();
    if (f.id === 'tvform') await send({ type: 'tv', key: data.key });
    if (f.id === 'announceform' && await send({ type: 'announce', text: data.text })) f.reset();
    if (f.id === 'renameform') await send({ type: 'renameFirm', userId: Number(f.dataset.u), name: data.name });
    if (f.id === 'grantform' && await send({ type: 'grant', userId: Number(f.dataset.u), amount: Number(data.amount), reason: data.reason })) f.reset();
  });

  /* ---------- Start ---------- */
  let timer = null, freshTimer = null;
  async function start() {
    $('gate').hidden = true; $('app').hidden = false;
    const h = location.hash.slice(1);
    if (TABS.some(([k, n]) => n && k === h)) tab = h;
    await load();
    clearInterval(timer); clearInterval(freshTimer);
    freshTimer = setInterval(tickFresh, 5000);
    // Alle 20 Sekunden auffrischen, aber nicht, während ein Menü offen ist, jemand tippt oder etwas bestätigen muss
    timer = setInterval(() => {
      if (document.hidden || $('app').hidden || !$('modal').hidden || armed || busy) return;
      if (document.querySelector('details.tvown[open], details.fold[open]') || document.activeElement?.matches('input,select,textarea')) return;
      load(true);
    }, 20000);
  }
  (async () => {
    try { sess = await api('/api/admin/session'); } catch (err) { sess = null; }
    // Testumgebung (TEST_TOOLS an): überall sichtbar als Demo kennzeichnen
    if (sess?.demo) {
      $('demotag').hidden = false; $('gatedemo').hidden = false;
      if (!document.title.startsWith('Demo')) document.title = 'Demo · ' + document.title;
    }
    if (sess?.admin) start(); else gate();
  })();
})();
