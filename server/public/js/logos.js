/*
 * Byte City – Firmenlogos (Symbol + Form + Firmenfarbe), für Oberfläche und Karte.
 *   BCLogos.svg({sym, shape}, color, size)  -> SVG-Text
 *   BCLogos.draw(ctx, {sym, shape}, color, x, y, size)  -> zeichnet auf ein Canvas (Mitte x,y)
 *   BCLogos.SYMBOLS, BCLogos.SHAPES, BCLogos.NAMES
 *   BCLogos.onImage(fn)  -> fn(hash) wenn ein eigenes Logo fertig geladen ist (Karte zeichnet dann neu)
 * Eigenes Logo: {sym, shape, img} mit img = Hash des hochgeladenen Bildes. Die Form rahmt das Bild weiß ein.
 */
(function () {
  'use strict';
  // Symbole im 24er-Raster. f = Fläche (evenodd), s = Linie, c = Linie in Hintergrundfarbe
  function gear() {
    let d = '';
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, r = i % 2 ? 7.2 : 10;
      const a2 = a + Math.PI / 16;
      d += `${i ? 'L' : 'M'}${(12 + Math.cos(a) * r).toFixed(2)} ${(12 + Math.sin(a) * r).toFixed(2)}L${(12 + Math.cos(a2) * r).toFixed(2)} ${(12 + Math.sin(a2) * r).toFixed(2)}`;
    }
    return `${d}ZM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z`;
  }
  const SYMBOLS = {
    chip: { f: 'M7 7h10v10H7zM9 3h2v3H9zM13 3h2v3h-2zM9 18h2v3H9zM13 18h2v3h-2zM3 9h3v2H3zM3 13h3v2H3zM18 9h3v2h-3zM18 13h3v2h-3z', c: 'M10 10h4v4h-4z' },
    cloud: { f: 'M7 19a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 17.6 9.1 5 5 0 0 1 17.5 19z' },
    bolt: { f: 'M13.5 2 4 14h7l-1.5 8L19 10h-7z' },
    shield: { f: 'M12 2 4 5v6c0 5.2 3.4 9.6 8 11 4.6-1.4 8-5.8 8-11V5z', c: 'M8.5 12l2.5 2.5 4.5-5' },
    rocket: { f: 'M12 2c3.2 2.2 5 6.2 5 10.5L15 16H9l-2-3.5C7 8.2 8.8 4.2 12 2zM12 7.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM7 14l-3 5 4.5-1.5zM17 14l3 5-4.5-1.5zM10 17h4l-2 5z' },
    gear: { f: gear() },
    wifi: { s: 'M3.5 9.5a12 12 0 0 1 17 0M6.5 13a7.5 7.5 0 0 1 11 0M9.5 16.5a3.2 3.2 0 0 1 5 0', f: 'M12 18.5a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4z' },
    server: { f: 'M4 3h16v7H4zM4 14h16v7H4zM6.5 5.5h2v2h-2zM6.5 16.5h2v2h-2z' },
    star: { f: 'M12 2l3 6.6 7 .7-5.3 4.7 1.6 7L12 17.4 5.7 21l1.6-7L2 9.3l7-.7z' },
    leaf: { f: 'M20.5 3.5C10 3.5 4 8.5 4 15.5c0 2.2.6 3.6 1.2 4.6 1.2-4.4 4.6-8 9.3-10.1-4 3-6.4 6.2-7.6 10.4 9.6 1 13.6-6.3 13.6-16.9z' },
    wave: { s: 'M2 8.5c3-3 5-3 8 0s5 3 8 0 4-2 4-2M2 15.5c3-3 5-3 8 0s5 3 8 0 4-2 4-2' },
    heart: { f: 'M12 21s-8.5-5.4-8.5-11.3A4.7 4.7 0 0 1 12 7a4.7 4.7 0 0 1 8.5 2.7C20.5 15.6 12 21 12 21z' },
    key: { f: 'M8 6.5a5.5 5.5 0 1 0 5 7.5h2.5v2.5h2.5V14h1v3h2.5v-5.5h-9A5.5 5.5 0 0 0 8 6.5zm0 3.3a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4z' },
    cube: { f: 'M12 2l9 5v10l-9 5-9-5V7z', c: 'M3.5 7.3 12 12l8.5-4.7M12 12v9.5' },
    globe: { s: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3.3 3 3.3 15 0 18M12 3c-3.3 3-3.3 15 0 18' },
    crown: { f: 'M3 7.5l4.8 4.2L12 4.5l4.2 7.2L21 7.5 19 19H5zM5 20.5h14V22H5z' },
  };
  const NAMES = { chip: 'Chip', cloud: 'Wolke', bolt: 'Blitz', shield: 'Schild', rocket: 'Rakete', gear: 'Zahnrad', wifi: 'WLAN', server: 'Server', star: 'Stern', leaf: 'Blatt', wave: 'Welle', heart: 'Herz', key: 'Schlüssel', cube: 'Würfel', globe: 'Globus', crown: 'Krone' };
  const SHAPES = {
    circle: 'M12 0a12 12 0 1 0 0 24 12 12 0 0 0 0-24z',
    square: 'M5 0h14a5 5 0 0 1 5 5v14a5 5 0 0 1-5 5H5a5 5 0 0 1-5-5V5a5 5 0 0 1 5-5z',
    hex: 'M12 0l10.4 6v12L12 24 1.6 18V6z',
    shield: 'M12 0 1.5 3.5V11c0 6.5 4.5 11.4 10.5 13 6-1.6 10.5-6.5 10.5-13V3.5z',
  };
  const SHAPE_NAMES = { circle: 'Kreis', square: 'Quadrat', hex: 'Sechseck', shield: 'Wappen' };
  const IMG = /^[0-9a-f]{32}$/;
  const norm = (l) => {
    const n = { sym: (l && SYMBOLS[l.sym]) ? l.sym : 'chip', shape: (l && SHAPES[l.shape]) ? l.shape : 'circle' };
    if (l && IMG.test(l.img || '')) { n.img = l.img; if (l.ar >= 1.4) n.ar = Math.min(4, Number(l.ar)); }
    return n;
  };
  // Breites eigenes Logo? Dann Seitenverhältnis, sonst 0
  const wide = (logo) => { const l = norm(logo); return l.img && l.ar ? l.ar : 0; };
  const url = (img) => `/api/logo/${img}.png`;
  // Bereich, in dem das Bild in der jeweiligen Form steht (x, y, Größe im 24er-Raster)
  const BOX = { circle: [4, 4, 16], square: [2.5, 2.5, 19], hex: [4.4, 5, 15.2], shield: [4.2, 3.6, 15.6] };
  let uid = 0;
  function imgSvg(l, col, size) {
    const [x, y, s] = BOX[l.shape], id = `bcl${++uid}`;
    return `<svg viewBox="0 0 24 24" width="${size || 32}" height="${size || 32}" aria-hidden="true" class="bclogo"><defs><clipPath id="${id}"><path d="${SHAPES[l.shape]}"/></clipPath></defs>`
      + `<path d="${SHAPES[l.shape]}" fill="#fff"/><image href="${url(l.img)}" x="${x}" y="${y}" width="${s}" height="${s}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${id})"/>`
      + `<path d="${SHAPES[l.shape]}" fill="none" stroke="${col}" stroke-width="2.2" clip-path="url(#${id})"/></svg>`;
  }
  // Bilder für Canvas (Karte): einmal laden, danach Bescheid geben, damit neu gezeichnet wird
  const imgs = new Map(), waiters = new Set();
  function image(hash) {
    let im = imgs.get(hash);
    if (!im) {
      im = new Image(); im.decoding = 'async';
      im.onload = () => { for (const fn of waiters) { try { fn(hash); } catch { /* egal */ } } };
      im.src = url(hash); imgs.set(hash, im);
    }
    return im.complete && im.naturalWidth ? im : null;
  }

  function svg(logo, color, size) {
    const l = norm(logo), S = SYMBOLS[l.sym], col = color || '#2f6fd6';
    if (l.img) return imgSvg(l, col, size);
    return `<svg viewBox="0 0 24 24" width="${size || 32}" height="${size || 32}" aria-hidden="true" class="bclogo"><path d="${SHAPES[l.shape]}" fill="${col}"/>`
      + `<g transform="translate(5.4 5.4) scale(.55)">${S.f ? `<path d="${S.f}" fill="#fff" fill-rule="evenodd"/>` : ''}${S.s ? `<path d="${S.s}" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>` : ''}${S.c ? `<path d="${S.c}" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` : ''}</g></svg>`;
  }
  const cache = {};
  const P = (d) => (cache[d] || (cache[d] = new Path2D(d)));
  function draw(ctx, logo, color, x, y, size) {
    const l = norm(logo), S = SYMBOLS[l.sym], k = size / 24, col = color || '#2f6fd6';
    ctx.save(); ctx.translate(x - size / 2, y - size / 2); ctx.scale(k, k);
    if (l.img) {
      const sh = P(SHAPES[l.shape]), im = image(l.img), [bx, by, bs] = BOX[l.shape];
      ctx.fillStyle = '#fff'; ctx.fill(sh);
      if (im) {
        const r = Math.min(bs / im.naturalWidth, bs / im.naturalHeight), w = im.naturalWidth * r, h = im.naturalHeight * r;
        ctx.save(); ctx.clip(sh); ctx.drawImage(im, bx + (bs - w) / 2, by + (bs - h) / 2, w, h); ctx.restore();
      }
      ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.stroke(sh);
      ctx.restore();
      return;
    }
    ctx.fillStyle = col; ctx.fill(P(SHAPES[l.shape]));
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.2; ctx.stroke(P(SHAPES[l.shape]));
    ctx.translate(5.4, 5.4); ctx.scale(0.55, 0.55);
    if (S.f) { ctx.fillStyle = '#fff'; ctx.fill(P(S.f), 'evenodd'); }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (S.s) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.6; ctx.stroke(P(S.s)); }
    if (S.c) { ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke(P(S.c)); }
    ctx.restore();
  }
  const onImage = (fn) => { waiters.add(fn); return () => waiters.delete(fn); };
  // Für Listen und Namensschilder: breite Logos ohne Rahmen in voller Breite, sonst das gerahmte Logo
  function badge(logo, color, size) {
    const l = norm(logo), a = wide(l), h = size || 32;
    if (!a) return svg(l, color, h);
    const w = Math.round(h * Math.min(a, 3.2));
    return `<img src="${url(l.img)}" width="${w}" height="${h}" alt="" aria-hidden="true" class="bclogo wide" style="object-fit:contain;vertical-align:middle">`;
  }
  // Breites Logo ohne Rahmen auf ein Canvas, h = Höhe, linke Kante bei x. Gibt die belegte Breite zurück (0 = noch nicht geladen).
  function drawWide(ctx, logo, x, y, h) {
    const l = norm(logo), a = wide(l), w = h * Math.min(a, 3.2), im = a ? image(l.img) : null;
    if (im) { const r = Math.min(w / im.naturalWidth, h / im.naturalHeight), iw = im.naturalWidth * r, ih = im.naturalHeight * r; ctx.drawImage(im, x + (w - iw) / 2, y - ih / 2, iw, ih); }
    return w;
  }
  window.BCLogos = { SYMBOLS: Object.keys(SYMBOLS), SHAPES: Object.keys(SHAPES), NAMES, SHAPE_NAMES, svg, draw, norm, onImage, url, wide, badge, drawWide };
})();
