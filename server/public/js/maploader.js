/*
 * Lädt die 3D-Karte (map3d.js, three.js als Modul über die Import-Map in index.html).
 * Kann der Browser kein WebGL oder keine Import-Maps, steht statt der Karte ein kurzer Hinweis da.
 */
(function () {
  'use strict';
  var me = document.currentScript, q = (me && me.src.match(/\?.*$/) || [''])[0], base = me ? me.src.replace(/maploader\.js(\?.*)?$/, '') : 'js/';
  var ok = !!(window.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports('importmap'));
  if (ok) { try { var c = document.createElement('canvas'); ok = !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { ok = false; } }
  function hint() {
    var wrap = document.getElementById('mapwrap'); if (!wrap || wrap.querySelector('.bcmap-hint')) return;
    var d = document.createElement('div'); d.className = 'bcmap-hint';
    d.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;padding:24px;text-align:center;background:linear-gradient(180deg,#9fd3f2,#f7ead6);font:700 16px/1.5 Nunito,system-ui,sans-serif;color:#1c2a21';
    d.innerHTML = '<div>🗺️<br>Die Stadtkarte braucht 3D-Grafik (WebGL), die dieser Browser gerade nicht anbietet.<br><span style="font-weight:600;font-size:14px">Spielen geht trotzdem: Alles Wichtige steht in den Menüs. Mit einem aktuellen Browser oder eingeschalteter Hardwarebeschleunigung siehst du auch die Karte.</span></div>';
    if (getComputedStyle(wrap).position === 'static') wrap.style.position = 'relative';
    wrap.appendChild(d);
  }
  if (!ok) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hint); else hint(); return; }
  var s = document.createElement('script'); s.type = 'module'; s.src = base + 'map3d.js' + q;
  s.onerror = function () { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hint); else hint(); };
  document.head.appendChild(s);
  window.BCMapHint = hint;
})();
