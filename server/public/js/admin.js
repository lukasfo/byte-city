// Verwaltung von Byte City unter /admin. Eigene Seite mit eigenem Admin-Konto, das keine Firma hat.
// Alles wird auf dem Server geprüft. Diese Seite zeigt nur an und schickt Wünsche.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = (n) => `${Math.round(Number(n) || 0).toLocaleString('de-DE')} €`;
  const when = (d, o = { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) => (d ? new Date(d).toLocaleString('de-DE', o) : 'nie');
  const ago = (d) => {
    if (!d) return 'nie';
    const m = Math.round((Date.now() - new Date(d).getTime()) / 60000);
    if (m < 2) return 'gerade eben';
    if (m < 60) return `vor ${m} Min.`;
    if (m < 48 * 60) return `vor ${Math.round(m / 60)} Std.`;
    return `vor ${Math.round(m / 1440)} Tagen`;
  };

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
    ['start', 'Überblick', '🏠'],
    ['spieler', 'Spieler', '👥'],
    ['hintergrund', 'Hintergrund', '🔎'],
    ['welt', 'Welt', '🌍'],
    ['sicherungen', 'Sicherungen', '💾'],
    ['fehler', 'Fehlerprotokoll', '🐞'],
    ['konten', 'Admin-Konten', '🔐'],
  ];
  let A = null, tab = 'start', filter = '';
  let armed = '', armTimer = null; // Gefährliche Knöpfe brauchen einen zweiten Klick
  const openErr = new Set();          // aufgeklappte Einträge im Fehlerprotokoll bleiben beim Neuzeichnen offen
  const openMore = { snaps: false, errs: false, log: false };
  let I = null, logKind = '', logFirm = ''; // Hintergrund: Daten, Filter nach Art und Firma

  function arm(key) { armed = key; clearTimeout(armTimer); armTimer = setTimeout(() => { armed = ''; render(); }, 5000); }
  const dangerBtn = (key, act, label, sure, extra = '', cls = 'btn sec small') => `<button class="${armed === key ? cls.replace('sec', '') + ' armed' : cls}" data-act="${act}" data-arm="${key}" ${extra}>${armed === key ? sure : label}</button>`;

  async function load(quiet) {
    try { A = await api('/api/admin'); if (tab === 'hintergrund') I = await api('/api/admin/insight'); } catch (err) {
      if (err.status === 401) { sess = await api('/api/admin/session'); return gate(); }
      if (!quiet) toast(err.message, 'bad');
      return;
    }
    render();
  }

  function render() {
    if (!A) return;
    $('whoname').textContent = A.me.displayName;
    $('whoav').textContent = (A.me.displayName || 'A').slice(0, 1).toUpperCase();
    const errs = A.errors.length;
    $('nav').innerHTML = TABS.map(([k, n, ic]) => `<button data-tab="${k}" ${tab === k ? 'aria-current="page"' : ''}><span class="ic" aria-hidden="true">${ic}</span>${n}${k === 'fehler' && errs ? `<span class="cnt">${errs}</span>` : ''}</button>${k === 'welt' ? '<hr>' : ''}`).join('');
    const focus = document.activeElement?.id;
    $('main').innerHTML = ({ start: pStart, spieler: pPlayers, hintergrund: pInsight, welt: pWorld, sicherungen: pSnaps, fehler: pErrors, konten: pAccounts }[tab] || pStart)();
    if (focus && $(focus)) { const el = $(focus); el.focus(); if (el.setSelectionRange) el.setSelectionRange(el.value.length, el.value.length); }
  }

  const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const gdate = (t) => `${Math.floor((t % 168) / 24) + 1}. ${MONTHS[Math.floor(t / 168) % 12]}, Jahr ${Math.floor(t / (168 * 12)) + 1}`;
  const head = (title, lead) => `<h1>${title}</h1><p class="lead">${lead}</p>`;

  function pStart() {
    const last = A.snapshots[0];
    const tiles = [
      ['Welt', `Nr. ${A.generation}`], [A.date ? `Spieldatum · Jahr ${A.date.year}` : 'Spieltag', A.date ? `${A.date.day}. ${A.date.month}` : `Tag ${A.day}`], ['Spieler', A.users.length],
      ['Tempo', String(A.speeds[A.speed] || A.speed).split(':')[0]], ['Letzte Sicherung', last ? ago(last.at) : 'keine'], ['Fehler', A.errors.length, A.errors.length ? 'alert' : ''],
    ].map(([k, v, c]) => `<div class="tile ${c || ''}"><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('');
    return `${head('Überblick', 'Alles Wichtige über deine Welt auf einen Blick. Einladen, Infoscreen und Tempo stellst du hier ein, ohne selbst mitzuspielen.')}
      <div class="tiles">${tiles}</div>
      <div class="grid">
        <div class="card"><h2>✉️ Kollegen einladen</h2>
          <p class="mute">Schick die Adresse des Spiels und diesen Code. Ohne Code kann sich jeder registrieren, der die Seite erreicht.</p>
          <div class="row"><span class="code">${A.invite ? esc(A.invite) : '<span class="mute" style="font-size:16px;letter-spacing:0">kein Code, offen für alle</span>'}</span></div>
          <div class="row" style="margin-top:12px;justify-content:flex-start">${A.invite ? '<button class="btn sec small" data-act="copy" data-v="invite">Kopieren</button>' : ''}<button class="btn sec small" data-act="invite" data-v="neu">Neuer Code</button>${A.invite ? '<button class="linkbtn" data-act="invite" data-v="">Ohne Code öffnen</button>' : ''}</div></div>
        <div class="card"><h2>📺 Infoscreen</h2>
          <p class="mute">Eine Seite für einen Bildschirm im Büro: Karte mit Kamerafahrt, Rangliste und alles, was gerade passiert. Wer den Link hat, kann nur zuschauen.</p>
          ${A.tvKey ? `<input class="mono" id="tvlink" readonly value="${esc(`${location.origin}/tv#${A.tvKey}`)}">
            <div class="row" style="margin-top:10px;justify-content:flex-start"><button class="btn sec small" data-act="copy" data-v="tv">Kopieren</button><a class="btn sec small" href="/tv#${esc(A.tvKey)}" target="_blank" rel="noopener">Öffnen</a><button class="btn sec small" data-act="tv" data-v="1">Neuer Link</button><button class="linkbtn" data-act="tv" data-v="">Ausschalten</button></div>`
          : '<button class="btn sec small" data-act="tv" data-v="1">Infoscreen-Link erstellen</button>'}
          <details class="tvown" style="margin-top:8px"><summary class="linkbtn" style="list-style:none">Eigenen Link festlegen</summary>
            <form id="tvform"><label class="field">Alter Link oder Schlüssel<input type="text" id="tvkey" name="key" autocomplete="off" placeholder="https://…/tv#… oder nur der Teil nach #" required></label>
            <button class="btn sec small">Übernehmen</button></form></details></div>
        <div class="card"><h2>🏆 Rangliste</h2>${miniRank()}</div>
        <div class="card"><h2>🐞 Zuletzt</h2>${A.errors.length ? `<p class="mute">${A.errors.length} ${A.errors.length === 1 ? 'Fehler' : 'Fehler'} im Protokoll, der neueste ${ago(A.errors[0].lastAt)}:</p><p style="margin:0"><b>${esc(A.errors[0].message)}</b></p><button class="linkbtn" data-tab="fehler">Zum Fehlerprotokoll</button>` : '<p class="ok" style="margin:6px 0 0">✅ Keine Fehler. Schön ruhig hier.</p>'}</div>
      </div>`;
  }
  function miniRank() {
    const top = (A.ranking || []).slice(0, 6);
    if (!top.length) return '<p class="mute">Noch keine Firmen.</p>';
    return `<table class="list">${top.map((f) => `<tr><td style="width:36px"><b>${f.place}.</b></td><td><span class="dot" style="background:${esc(f.color || '#999')}"></span><b>${esc(f.name)}</b><div class="mute small">${f.bot ? '🤖 Computer-Firma' : esc(f.owner)}</div></td><td class="num">${eur(f.value)}</td></tr>`).join('')}</table>`;
  }
  function pPlayers() {
    const q = filter.trim().toLowerCase();
    const list = A.users.filter((u) => !q || [u.displayName, u.username, u.firm].some((x) => String(x || '').toLowerCase().includes(q)));
    const rows = list.map((u) => `<tr>
        <td><b>${esc(u.displayName)}</b><div class="mute small">${esc(u.username)}</div></td>
        <td>${u.firm ? `<span class="dot" style="background:${esc(u.color || '#999')}"></span>${esc(u.firm)}` : '<span class="mute">keine Firma</span>'}</td>
        <td class="num hide-m">${u.place ? `${u.place}.` : '–'}</td>
        <td class="num hide-m">${u.value != null ? eur(u.value) : '–'}</td>
        <td class="hide-m small mute" title="${esc(`Zuletzt aktiv ${when(u.lastSeen)}, zuletzt angemeldet ${when(u.lastLogin)}`)}">${esc(ago(u.lastSeen))}</td>
        <td class="act"><details class="menu"><summary aria-label="Aktionen für ${esc(u.displayName)}">⋯</summary><div>
          <button data-act="pw" data-u="${u.id}">🔑 Passwort zurücksetzen</button>
          ${u.firm ? `<button class="danger ${armed === `rf${u.id}` ? 'armed' : ''}" data-act="resetfirm" data-arm="rf${u.id}" data-u="${u.id}">${armed === `rf${u.id}` ? 'Wirklich von vorne?' : '↺ Firma zurücksetzen'}</button>` : ''}
          <button class="danger ${armed === `rm${u.id}` ? 'armed' : ''}" data-act="remove" data-arm="rm${u.id}" data-u="${u.id}">${armed === `rm${u.id}` ? 'Wirklich entfernen?' : '✕ Spieler entfernen'}</button>
        </div></details></td></tr>`).join('');
    return `${head('Spieler', 'Alle Spielerkonten mit ihrer Firma. Passwörter kannst du zurücksetzen, Firmen neu starten lassen oder Spieler ganz entfernen.')}
      <div class="searchbar"><input type="text" id="filter" placeholder="Suchen nach Name oder Firma" value="${esc(filter)}" aria-label="Spieler suchen"></div>
      <div class="card">${A.users.length ? `<table class="list"><thead><tr><th>Spieler</th><th>Firma</th><th class="hide-m" style="text-align:right">Platz</th><th class="hide-m" style="text-align:right">Firmenwert</th><th class="hide-m">Zuletzt da</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="6" class="mute">Niemand gefunden.</td></tr>'}</tbody></table>`
        : '<div class="empty"><span class="big">👋</span>Noch keine Spieler. Schick den Einladungscode aus dem Überblick an deine Kollegen.</div>'}</div>`;
  }

  // ---------- Hintergrund ----------
  const LOG_KINDS = [['', 'Alles außer ohne Angebot'], ['start', '🎉 Eröffnung'], ['direkt', '⭐ Direkt'], ['auftrag', '📋 Aufträge'], ['wartung', '🔧 Wartung'], ['stufe', '⬆️ Stufen'], ['geld', '💶 Geld'], ['neu', '🏠 Firmen'], ['leer', '🕳️ Ohne Angebot']];
  const KIND_IC = Object.fromEntries(LOG_KINDS.slice(1).map(([k, n]) => [k, n.split(' ')[0]]));
  const gtime = (t) => `${gdate(t)}, ${String(Math.floor(t % 24)).padStart(2, '0')}:${String(Math.floor((t % 1) * 60)).padStart(2, '0')}`;
  const gago = (t) => { const h = I.t - t; return h < 1 ? 'gerade' : h < 48 ? `vor ${Math.round(h)} Std.` : `vor ${Math.round(h / 24)} Tagen`; };
  function firmHelps(f) {
    const t = [];
    if (f.opening) t.push(`<span class="tag ok" title="Garantierte Direktanfragen für neue Firmen">🎉 Eröffnung: noch ${f.opening.left}, nächste in ${String(f.opening.inH).replace(".", ",")} Std.</span>`);
    if (f.openStat) t.push(`<span class="tag" title="Eröffnungs-Anfragen bekommen und gewonnen">🎉 ${f.openStat.won} von ${f.openStat.sent} gewonnen</span>`);
    if (!f.bot && f.newbie) t.push('<span class="tag ok" title="Kleiner Bonus bei der Vergabe bis 3 erledigte Aufträge">🌱 Neulingsbonus</span>');
    if (f.protect) t.push('<span class="tag" title="48 Stunden kein Abwerben">🛡️ Abwerbeschutz</span>');
    if (f.bot && f.push > 1) t.push(`<span class="tag" title="Computer-Firma liegt weit hinten und strengt sich mehr an">🤖 Schub ×${String(f.push).replace(".", ",")}</span>`);
    if (f.neg) t.push('<span class="tag bad">🚨 Notverwaltung</span>');
    if (f.loan) t.push(`<span class="tag" title="Offener Kredit bei der Hausbank">🏦 ${eur(f.loan)}</span>`);
    if (f.directNow) t.push(`<span class="tag ok">⭐ ${f.directNow} Direktanfrage${f.directNow > 1 ? 'n' : ''} offen</span>`);
    if (!f.bot && f.autoBid) t.push('<span class="tag" title="Bietet per Richtlinie automatisch">🤖 Auto-Angebote</span>');
    return t.join(' ') || '<span class="mute small">–</span>';
  }
  function pInsight() {
    const lead = head('Hintergrund', 'Was die Spiellogik im Hintergrund entscheidet, mit Werten, die Spieler nicht sehen. So lässt sich nachvollziehen, wer welche Aufträge bekommt und warum.');
    if (!I) return `${lead}<div class="card"><p class="mute">Lädt …</p></div>`;
    const m = I.market;
    const tiles = [['Offene Anfragen', m.open], ['davon Direktanfragen', m.direct], ['Eröffnungs-Anfragen offen', m.opening], ['noch ohne Angebot', m.noBids], ['Kunden ohne Dienstleister', `${m.free} von ${m.customers}`]]
      .map(([k, v]) => `<div class="tile"><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('');
    const rows = I.firms.map((f) => `<tr>
        <td><span class="dot" style="background:${esc(f.color || '#999')}"></span><b>${esc(f.name)}</b><div class="mute small">${f.bot ? '🤖 Computer-Firma' : esc(f.owner)} · Stufe ${f.lvl} · seit ${f.age < 48 ? `${f.age} Std.` : `${Math.round(f.age / 24)} Tagen`}</div><div class="helps show-m">${firmHelps(f)}</div></td>
        <td class="num">${eur(f.cash)}</td>
        <td class="num hide-m">${f.done}</td>
        <td class="num hide-m">${f.contracts}</td>
        <td class="num hide-m">${f.projects}</td>
        <td class="num" title="Gewonnen von Ausschreibungen mit Angebot, letzte 7 Spieltage">${f.wins7} / ${f.bids7}</td>
        <td class="hide-m"><div class="helps">${firmHelps(f)}</div></td></tr>`).join('');
    const list = I.log.filter((l) => (logKind ? l.k === logKind : l.k !== 'leer') && (!logFirm || l.f.includes(Number(logFirm))));
    const shown = list.slice(0, openMore.log ? 600 : 80);
    const items = shown.map((l) => `<div class="logrow"><span class="ic" aria-hidden="true">${KIND_IC[l.k] || '•'}</span><div><div>${esc(l.text)}</div><div class="mute small" title="${esc(gtime(l.t))}">${esc(gago(l.t))} · ${esc(gtime(l.t))}</div></div></div>`).join('');
    return `${lead}
      <div class="tiles">${tiles}</div>
      <div class="card"><h2>🏢 Firmen</h2><div style="overflow-x:auto"><table class="list"><thead><tr><th>Firma</th><th style="text-align:right">Konto</th><th class="hide-m" style="text-align:right">Erledigt</th><th class="hide-m" style="text-align:right">Verträge</th><th class="hide-m" style="text-align:right">Laufend</th><th style="text-align:right" title="Gewonnen / mitgeboten, letzte 7 Spieltage">7 Tage</th><th class="hide-m">Hilfen und Zustand</th></tr></thead><tbody>${rows}</tbody></table></div>
        <p class="mute small" style="margin:10px 0 0">7 Tage: gewonnene Ausschreibungen von denen, bei denen die Firma mitgeboten hat. Direkt angenommene Anfragen zählen mit.</p></div>
      <div class="card"><h2>📜 Protokoll</h2>
        <div class="chips">${LOG_KINDS.map(([k, n]) => `<button class="chip" data-act="logkind" data-v="${k}" ${logKind === k ? 'aria-pressed="true"' : ''}>${n}</button>`).join('')}
          <select data-set="logfirm" aria-label="Nach Firma filtern" style="width:auto;min-height:36px"><option value="">Alle Firmen</option>${I.firms.map((f) => `<option value="${f.id}" ${String(f.id) === logFirm ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></div>
        ${items || '<div class="empty"><span class="big">🔎</span>Noch nichts protokolliert. Das Protokoll füllt sich ab jetzt, während die Welt läuft.</div>'}
        ${list.length > 80 ? `<button class="linkbtn" data-act="more" data-k="log">${openMore.log ? 'Weniger zeigen' : `Alle ${list.length} zeigen`}</button>` : ''}</div>`;
  }

  function pWorld() {
    return `${head('Welt', 'Wie schnell die Zeit läuft und wie viele Computer-Firmen mitspielen. Änderungen gelten sofort für alle.')}
      <div class="grid">
        <div class="card"><h2>⏱️ Tempo und Gegner</h2>
          <label class="field">Tempo der Welt<select data-set="speed">${Object.entries(A.speeds).map(([k, n]) => `<option value="${esc(k)}" ${A.speed === k ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
          <label class="field">Computer-Firmen als Lückenfüller<select data-set="bots">${[0, 1, 2, 3].map((n) => `<option value="${n}" ${A.bots === n ? 'selected' : ''}>${n === 0 ? 'keine' : n}</option>`).join('')}</select></label>
          <p class="mute small" style="margin:0">Computer-Firmen beleben eine kleine Welt. Kommen mehr Kollegen dazu, kannst du sie hier wieder herausnehmen.</p></div>
        <div class="card danger-zone"><h2>⚠️ Welt zurücksetzen</h2>
          <p class="mute">Neue Stadt, alle Firmen starten bei null. Der Endstand von Welt ${A.generation} kommt in die Ruhmeshalle, Konten bleiben erhalten. Vorher wird automatisch gesichert.</p>
          ${dangerBtn('reset', 'reset', 'Welt zurücksetzen', 'Wirklich alles zurücksetzen?', '', 'btn warn')}</div>
      </div>`;
  }

  function pSnaps() {
    const kb = (n) => (n > 1e6 ? `${(n / 1e6).toFixed(1).replace('.', ',')} MB` : `${Math.round(n / 1e3)} KB`);
    const list = A.snapshots.slice(0, openMore.snaps ? 999 : 10);
    const rows = list.map((x) => {
      const old = x.generation !== A.generation;
      return `<tr><td><b>${esc(when(x.at, { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }))}</b><div class="mute small">${esc(ago(x.at))}</div></td>
        <td>Welt ${x.generation} · ${esc(gdate(x.t))}${old ? ' <span class="tag">alte Welt</span>' : ''}</td>
        <td class="hide-m"><span class="tag ${x.note === 'Von Hand' ? 'you' : ''}">${esc(x.note || 'Automatisch')}</span></td>
        <td class="num hide-m mute small">${kb(x.bytes)}</td>
        <td class="act">${dangerBtn(`rs${x.id}`, 'restore', old ? 'Alte Welt zurückholen' : 'Wiederherstellen', 'Wirklich zurückholen?', `data-id="${x.id}"`)}</td></tr>`;
    }).join('');
    return `${head('Sicherungen', 'Die Welt wird alle 6 Stunden automatisch gesichert, die letzten 28 Stände bleiben (etwa eine Woche). Beim Wiederherstellen springt die Welt für alle auf diesen Stand. Der Stand davor wird vorher selbst gesichert, du kannst es also rückgängig machen.')}
      <div class="row" style="margin-bottom:12px;justify-content:flex-start"><button class="btn" data-act="snap">💾 Jetzt sichern</button></div>
      <div class="card">${A.snapshots.length ? `<table class="list"><thead><tr><th>Zeitpunkt</th><th>Stand</th><th class="hide-m">Art</th><th class="hide-m" style="text-align:right">Größe</th><th></th></tr></thead><tbody>${rows}</tbody></table>
        ${A.snapshots.length > 10 ? `<button class="linkbtn" data-act="more" data-k="snaps">${openMore.snaps ? 'Weniger zeigen' : `Alle ${A.snapshots.length} zeigen`}</button>` : ''}`
        : '<div class="empty"><span class="big">💾</span>Noch keine Sicherung vorhanden.</div>'}</div>`;
  }

  function pErrors() {
    const list = A.errors.slice(0, openMore.errs ? 999 : 15);
    const items = list.map((e) => `<details class="errlog" data-err="${e.id}" ${openErr.has(e.id) ? 'open' : ''}><summary><span class="tag ${e.source === 'browser' ? '' : 'bad'}">${e.source === 'browser' ? '🌐 Browser' : '🖥️ Server'}</span> <b>${esc(e.message)}</b>
        <div class="mute small">${esc(when(e.lastAt))}${e.count > 1 ? ` · ${e.count}× seit ${esc(when(e.firstAt))}` : ''}${e.user ? ` · bei ${esc(e.user)}` : ''}</div></summary>${e.detail ? `<pre>${esc(e.detail)}</pre>` : '<p class="mute small">Keine weiteren Angaben.</p>'}</details>`).join('');
    return `${head('Fehlerprotokoll', 'Fehler vom Server und aus den Browsern der Spieler. Gleiche Fehler werden zusammengefasst. Aufgeklappte Einträge bleiben offen, auch wenn sich die Seite aktualisiert.')}
      ${A.errors.length ? `<div class="row" style="margin-bottom:12px;justify-content:flex-start"><button class="btn sec" data-act="clearerr">Protokoll leeren</button></div>` : ''}
      <div class="card">${A.errors.length ? items + (A.errors.length > 15 ? `<button class="linkbtn" data-act="more" data-k="errs">${openMore.errs ? 'Weniger zeigen' : `Alle ${A.errors.length} zeigen`}</button>` : '')
        : '<div class="empty"><span class="big">✅</span>Keine Fehler. Schön ruhig hier.</div>'}</div>`;
  }

  function pAccounts() {
    const rows = A.admins.map((a) => `<tr><td><b>${esc(a.displayName)}</b>${a.id === A.me.id ? ' <span class="tag you">Du</span>' : ''}<div class="mute small">${esc(a.username)}</div></td>
      <td class="small mute hide-m">angelegt ${esc(when(a.createdAt, { day: '2-digit', month: '2-digit', year: 'numeric' }))}</td>
      <td class="small mute">zuletzt ${esc(ago(a.lastSeen))}</td>
      <td class="act">${a.id === A.me.id ? '' : dangerBtn(`ra${a.id}`, 'rmadmin', 'Entfernen', 'Wirklich entfernen?', `data-u="${a.id}"`)}</td></tr>`).join('');
    return `${head('Admin-Konten', 'Admin-Konten haben keine Firma und können nur die Verwaltung öffnen. Zum Mitspielen nutzt du ein normales Spielerkonto.')}
      <div class="stack">
        <div class="card"><table class="list">${rows}</table></div>
        <div class="grid">
          <form class="card" id="addadmin"><h2>➕ Weiteres Admin-Konto</h2>
            <label class="field">Benutzername<input type="text" name="username" minlength="3" maxlength="24" required autocomplete="off"></label>
            <label class="field">Passwort (mindestens 10 Zeichen)<input type="password" name="password" minlength="10" maxlength="128" required autocomplete="new-password"></label>
            <button class="btn sec">Anlegen</button></form>
          <form class="card" id="pwform"><h2>🔑 Eigenes Passwort ändern</h2>
            <label class="field">Altes Passwort<input type="password" name="old" required autocomplete="current-password"></label>
            <label class="field">Neues Passwort (mindestens 10 Zeichen)<input type="password" name="new" minlength="10" maxlength="128" required autocomplete="new-password"></label>
            <button class="btn sec">Passwort ändern</button></form>
        </div>
      </div>`;
  }

  /* ---------- Aktionen ---------- */
  async function send(body) {
    try {
      const r = await api('/api/admin', body);
      if (r.password) {
        modal(`<h2>Neues Passwort</h2><p>Gib dieses Passwort an <b>${esc(r.for)}</b> weiter. Es kann danach im Spiel unter „Konto“ geändert werden.</p>
          <input class="mono" readonly value="${esc(r.password)}" style="font-size:20px;text-align:center"><div class="row" style="margin-top:14px"><button class="btn sec" data-act="copypw" data-v="${esc(r.password)}">Kopieren</button><button class="btn" data-act="close">Fertig</button></div>`);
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

  document.addEventListener('click', async (e) => {
    if (e.target.id === 'modal') return closeModal();
    const t = e.target.closest('[data-tab]');
    if (t) { tab = t.dataset.tab; armed = ''; history.replaceState(null, '', `#${tab}`); render(); scrollTo(0, 0); if (tab === 'hintergrund') load(true); return; }
    // offene Menüs schließen, wenn woanders geklickt wird
    for (const m of document.querySelectorAll('details.menu[open]')) if (!m.contains(e.target)) m.open = false;
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const a = b.dataset.act, id = Number(b.dataset.u ?? b.dataset.id);
    // Gefährliches erst beim zweiten Klick
    if (b.dataset.arm && armed !== b.dataset.arm) { arm(b.dataset.arm); render(); reopenMenu(b.dataset.arm); return; }
    if (b.dataset.arm) { armed = ''; clearTimeout(armTimer); }
    switch (a) {
      case 'logout': await api('/api/admin/logout', {}).catch(() => {}); sess = await api('/api/admin/session'); A = null; gate(); return;
      case 'close': closeModal(); return;
      case 'copy': copy(b.dataset.v === 'tv' ? $('tvlink').value : A.invite); return;
      case 'copypw': copy(b.dataset.v); return;
      case 'invite': send({ type: 'invite', code: b.dataset.v }); return;
      case 'tv': send({ type: 'tv', on: !!b.dataset.v }); return;
      case 'snap': b.disabled = true; send({ type: 'snapshot' }); return;
      case 'clearerr': openErr.clear(); send({ type: 'clearErrors' }); return;
      case 'more': openMore[b.dataset.k] = !openMore[b.dataset.k]; render(); return;
      case 'logkind': logKind = b.dataset.v; openMore.log = false; render(); return;
      case 'pw': send({ type: 'resetPassword', userId: id }); return;
      case 'resetfirm': send({ type: 'resetCompany', userId: id, confirm: true }); return;
      case 'remove': send({ type: 'removeUser', userId: id, confirm: true }); return;
      case 'restore': send({ type: 'restore', id, confirm: true }); return;
      case 'reset': send({ type: 'reset', confirm: true }); return;
      case 'rmadmin': send({ type: 'removeAdmin', userId: id, confirm: true }); return;
      default:
    }
  });
  // Nach dem Neuzeichnen das Menü wieder öffnen, in dem gerade „Wirklich?“ steht
  function reopenMenu(key) { const el = document.querySelector(`[data-arm="${key}"]`)?.closest('details.menu'); if (el) el.open = true; }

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
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('modal').hidden) closeModal(); });
  document.addEventListener('submit', async (e) => {
    if (e.target.id === 'gateform') return;
    e.preventDefault();
    const f = e.target, data = Object.fromEntries(new FormData(f));
    if (f.id === 'addadmin' && await send({ type: 'addAdmin', ...data })) f.reset();
    if (f.id === 'pwform' && await send({ type: 'password', ...data })) f.reset();
    if (f.id === 'tvform') await send({ type: 'tv', key: data.key });
  });

  /* ---------- Start ---------- */
  let timer = null;
  async function start() {
    $('gate').hidden = true; $('app').hidden = false;
    const h = location.hash.slice(1);
    if (TABS.some(([k]) => k === h)) tab = h;
    await load();
    clearInterval(timer);
    // Alle 20 Sekunden auffrischen, aber nicht, während ein Menü offen ist oder jemand tippt
    timer = setInterval(() => {
      if (document.hidden || $('app').hidden || !$('modal').hidden || armed) return;
      if (document.querySelector('details.menu[open], details.tvown[open]') || document.activeElement?.matches('input,select')) return;
      load(true);
    }, 20000);
  }
  (async () => {
    try { sess = await api('/api/admin/session'); } catch (err) { sess = null; }
    if (sess?.admin) start(); else gate();
  })();
})();
