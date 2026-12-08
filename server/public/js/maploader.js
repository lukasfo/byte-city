/*
 * Lädt die Karte: 3D (map3d.js, three.js) oder die klassische 2D-Karte (map.js).
 * 2D, wenn der Browser kein WebGL kann oder der Spieler in den Einstellungen „Klassisch“ gewählt hat
 * (localStorage 'bc.map' = '2d'). Beide liefern dieselbe Schnittstelle window.BCMap.
 */
(function () {
  'use strict';
  var me = document.currentScript, q = (me && me.src.match(/\?.*$/) || [''])[0], base = me ? me.src.replace(/maploader\.js(\?.*)?$/, '') : 'js/';
  var want3d = true;
  try { if (localStorage.getItem('bc.map') === '2d') want3d = false; } catch (e) { /* privat */ }
  if (want3d) { try { var c = document.createElement('canvas'); if (!(c.getContext('webgl2') || c.getContext('webgl'))) want3d = false; } catch (e) { want3d = false; } }
  if (!want3d || !(HTMLScriptElement.supports && HTMLScriptElement.supports('importmap'))) { document.write('<script src="' + base + 'map.js' + q + '"><\/script>'); return; }
  var s = document.createElement('script'); s.type = 'module'; s.src = base + 'map3d.js' + q;
  s.onerror = function () { var f = document.createElement('script'); f.src = base + 'map.js' + q; document.head.appendChild(f); };
  document.head.appendChild(s);
  window.BCMapKind = '3d';
})();
