// Einheitliche Symbole statt Emojis. Emojis sehen auf Windows, Mac und Handy jeweils anders aus,
// deshalb ersetzt BCIcons.iconize() bekannte Emojis in der Seite durch eigene SVG-Symbole.
// Die Daten kommen aus js/icons-data.js (erzeugt mit "npm run icons", Zuordnung in tools/icons/emoji.json).
(function () {
  const D = window.BC_ICON_DATA || { symbols: {}, emoji: {} };
  const ATTR = ' viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  const COLORS = { green: '#2b9a43', amber: '#e0a020', red: '#d6334a', blue: '#3d7bff', purple: '#8d4bd1', orange: '#ff7a1a', pink: '#e64980', teal: '#12a594', gold: '#e0a020', silver: '#8a9aa6', bronze: '#c07a3a', indigo: '#5c6ac4', cyan: '#1c9ccf', brown: '#a0662f', slate: '#62787f' };

  // Dunkle Töne im dunklen Design etwas heller, damit sie auf dem dunklen Grund lesbar bleiben
  const DARK = { slate: '#9cb1a4', indigo: '#8f9bf0', brown: '#d09a63', purple: '#b07ce8', blue: '#6d9bff' };

  function ico(name, color) {
    const s = D.symbols[name];
    if (!s) return '';
    return `<svg class="ico${color ? ` c-${color}` : ''}"${ATTR}>${s}</svg>`;
  }

  // Längere Folgen zuerst (z. B. 🧑‍💻 vor 🧑), FE0F (Emoji-Darstellung) darf fehlen
  const keys = Object.keys(D.emoji).sort((a, b) => b.length - a.length);
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const RE = keys.length ? new RegExp(`(?:${keys.map((k) => [...k].map((ch) => escRe(ch) + '\\uFE0F?').join('')).join('|')})`, 'gu') : null;
  const lookup = (m) => D.emoji[m.replace(/️/g, '')];
  const has = (s) => RE && s && (RE.lastIndex = 0, RE.test(s));

  const tpl = document.createElement('template');
  const cache = new Map();
  function node(name, color) {
    const k = name + '|' + color;
    if (!cache.has(k)) { tpl.innerHTML = ico(name, color); cache.set(k, tpl.content.firstChild); }
    return cache.get(k).cloneNode(true);
  }

  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'TITLE', 'svg', 'CANVAS']);
  // Ersetzt Emojis in allen Textstellen unter root. In Auswahllisten (option) und Tooltips gehen keine Bilder,
  // dort wird das Emoji einfach weggelassen.
  function iconize(root) {
    if (!RE || !root) return;
    if (root.nodeType === 3) { textNode(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 11) return;
    if (root.nodeType === 1) attrs(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode(n) {
        if (n.nodeType === 1) return SKIP.has(n.nodeName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
        return has(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      },
    });
    const list = [];
    while (w.nextNode()) list.push(w.currentNode);
    for (const t of list) textNode(t);
    if (root.querySelectorAll) for (const el of root.querySelectorAll('[title],[aria-label],[placeholder]')) attrs(el);
  }
  function strip(s) { RE.lastIndex = 0; return s.replace(RE, (m) => (lookup(m) ? '' : m)).replace(/^\s+/, '').replace(/\s{2,}/g, ' '); }
  function attrs(el) {
    for (const a of ['title', 'aria-label', 'placeholder']) {
      const v = el.getAttribute && el.getAttribute(a);
      if (v && has(v)) el.setAttribute(a, strip(v));
    }
  }
  function textNode(t) {
    const p = t.parentNode;
    if (!p || !has(t.nodeValue)) return;
    if (p.nodeName === 'OPTION' || p.nodeName === 'OPTGROUP') { t.nodeValue = strip(t.nodeValue); return; }
    if (SKIP.has(p.nodeName) || p.closest?.('svg,textarea,[contenteditable="true"]')) return;
    const s = t.nodeValue, frag = document.createDocumentFragment();
    let last = 0;
    RE.lastIndex = 0;
    for (let m; (m = RE.exec(s));) {
      const e = lookup(m[0]);
      if (!e) continue;
      if (m.index > last) frag.appendChild(document.createTextNode(s.slice(last, m.index)));
      frag.appendChild(node(e[0], e[1] || ''));
      last = m.index + m[0].length;
    }
    if (!last) return;
    if (last < s.length) frag.appendChild(document.createTextNode(s.slice(last)));
    p.replaceChild(frag, t);
  }

  // Alles, was später per innerHTML oder textContent in die Seite kommt, gleich mit umwandeln.
  // Der Beobachter läuft vor dem nächsten Bildaufbau, Emojis sind also nie zu sehen.
  function watch(root = document.body) {
    iconize(root);
    new MutationObserver((ms) => {
      for (const m of ms) {
        if (m.type === 'characterData') { if (has(m.target.nodeValue)) iconize(m.target); continue; }
        if (m.type === 'attributes') { attrs(m.target); continue; }
        for (const n of m.addedNodes) if (n.isConnected) iconize(n);
      }
    }).observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title', 'aria-label', 'placeholder'] });
  }

  // Für Zeichnungen auf der Karte (Canvas): Symbol als Bild in einer festen Farbe
  const imgs = new Map();
  function image(nameOrEmoji, color) {
    const e = D.symbols[nameOrEmoji] ? [nameOrEmoji] : lookup(nameOrEmoji || '');
    if (!e) return null;
    const col = color || COLORS[e[1]] || '#33453a', k = e[0] + col;
    if (!imgs.has(k)) {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"${ATTR.replace('currentColor', col).replace('fill="none"', `fill="none" color="${col}"`)}>${D.symbols[e[0]]}</svg>`;
      const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); imgs.set(k, im);
    }
    const im = imgs.get(k);
    return im.complete && im.naturalWidth ? im : null;
  }
  const isIcon = (s) => !!(s && (D.symbols[s] || lookup(s)));

  // Farben für die farbigen Symbole, gilt für Spiel, Infoscreen und Verwaltung
  const css = document.createElement('style');
  css.textContent = '.ico{width:1.2em;height:1.2em;display:inline-block;vertical-align:-.22em;flex:none}'
    + Object.entries(COLORS).map(([k, v]) => `.ico.c-${k}{color:${DARK[k] ? `light-dark(${v},${DARK[k]})` : v}}`).join('')
    // Auf farbigen Knöpfen nimmt das Symbol die Schriftfarbe an, sonst wird es unlesbar
    + '.btn:not(.ghost):not(.sec) .ico,.banner.boss .ico{color:inherit}';
  document.head.prepend(css);

  window.BCIcons = { ico, iconize, watch, image, isIcon, has };
  if (document.body) watch(); else document.addEventListener('DOMContentLoaded', () => watch());
})();
