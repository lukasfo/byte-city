/*
 * Byte City – Klänge (WebAudio, ohne Audiodateien)
 *
 *   BCSound.play(name)      'click' | 'coin' | 'win' | 'done' | 'build' | 'alert' | 'levelup' | 'hire' | 'lose' | 'notify' | 'roar'
 *   BCSound.setVolume(0..1), BCSound.setMuted(bool), BCSound.setAmbient(bool)
 *   BCSound.mount(el)       hängt einen Lautsprecher-Knopf mit Einstellungen an el an
 *
 * Einstellungen werden im Browser gespeichert (localStorage 'bc.sound').
 * Der Browser erlaubt Ton erst nach der ersten Berührung/Taste, vorher wird still ignoriert.
 */
(function () {
  'use strict';
  const KEY = 'bc.sound';
  const st = Object.assign({ volume: 0.6, muted: false, ambient: false }, (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })());
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* privat */ } };
  let ac = null, master = null, amb = null, last = {}, ui = null;

  function ensure() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return ac; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ac = new AC();
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4;
    master = ac.createGain(); master.gain.value = st.muted ? 0 : st.volume * 0.5;
    master.connect(comp); comp.connect(ac.destination);
    if (st.ambient) startAmbient();
    return ac;
  }
  const unlock = () => { ensure(); window.removeEventListener('pointerdown', unlock, true); window.removeEventListener('keydown', unlock, true); };
  window.addEventListener('pointerdown', unlock, true); window.addEventListener('keydown', unlock, true);

  // Ein Ton mit weicher Hüllkurve
  function tone(f, t, dur, o) {
    o = o || {};
    const osc = ac.createOscillator(), g = ac.createGain(), t0 = ac.currentTime + t, peak = o.gain || 0.2;
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
    if (o.detune) osc.detune.value = o.detune;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + (o.attack || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let out = g;
    if (o.lp) { const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = o.lp; g.connect(fl); out = fl; }
    osc.connect(g); out.connect(o.dest || master); osc.start(t0); osc.stop(t0 + dur + 0.05);
  }
  function noise(t, dur, o) {
    o = o || {};
    const n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(), t0 = ac.currentTime + t;
    src.buffer = buf; fl.type = o.type || 'bandpass'; fl.frequency.setValueAtTime(o.f || 2000, t0); if (o.to) fl.frequency.exponentialRampToValueAtTime(o.to, t0 + dur); fl.Q.value = o.q || 1;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(o.gain || 0.1, t0 + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(fl); fl.connect(g); g.connect(master); src.start(t0); src.stop(t0 + dur);
  }
  const N = { C4: 261.6, E4: 329.6, G4: 392, A4: 440, C5: 523.3, D5: 587.3, E5: 659.3, G5: 784, A5: 880, B5: 987.8, C6: 1046.5, E6: 1318.5, G6: 1568 };
  const SOUNDS = {
    click: () => tone(1250, 0, 0.05, { gain: 0.08, type: 'triangle' }),
    notify: () => { tone(N.C6, 0, 0.9, { gain: 0.12 }); tone(N.G6, 0.06, 0.7, { gain: 0.05 }); },
    coin: () => { tone(N.B5, 0, 0.09, { gain: 0.16, type: 'triangle' }); tone(N.E6, 0.075, 0.45, { gain: 0.16, type: 'triangle' }); tone(N.E6 * 2, 0.08, 0.25, { gain: 0.03 }); },
    win: () => { [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => tone(f, i * 0.085, 0.35 + i * 0.08, { gain: 0.14, type: 'triangle' })); tone(N.E6, 0.34, 0.6, { gain: 0.05 }); },
    done: () => { tone(N.G5, 0, 0.18, { gain: 0.13 }); tone(N.C6, 0.12, 0.5, { gain: 0.13 }); },
    hire: () => tone(520, 0, 0.16, { gain: 0.14, to: 880, type: 'sine' }),
    lose: () => { tone(N.E4 * 2, 0, 0.25, { gain: 0.1, type: 'triangle' }); tone(N.C4 * 2, 0.18, 0.45, { gain: 0.1, type: 'triangle' }); },
    alert: () => { for (let i = 0; i < 2; i++) { tone(880, i * 0.28, 0.13, { gain: 0.07, type: 'square', lp: 2200 }); tone(660, i * 0.28 + 0.14, 0.13, { gain: 0.07, type: 'square', lp: 2200 }); } },
    build: () => {
      noise(0, 0.5, { f: 600, to: 3000, gain: 0.05 });
      [N.C5, N.E5, N.G5].forEach((f, i) => tone(f, 0.1 + i * 0.09, 0.5, { gain: 0.11, type: 'triangle' }));
      [N.C5, N.E5, N.G5, N.C6].forEach(f => tone(f, 0.42, 1.1, { gain: 0.06, type: 'triangle' }));
      tone(N.C6 * 2, 0.45, 0.8, { gain: 0.03 });
    },
    // Dino-Brüller: tiefes, raues Grollen, das ansteigt und abfällt, mit Rauschen für den Atem
    roar: () => {
      const t0 = ac.currentTime, out = ac.createGain(), fl = ac.createBiquadFilter();
      fl.type = 'lowpass'; fl.frequency.setValueAtTime(500, t0); fl.frequency.linearRampToValueAtTime(1500, t0 + .35); fl.frequency.exponentialRampToValueAtTime(300, t0 + 1.6);
      out.gain.setValueAtTime(0.0001, t0); out.gain.exponentialRampToValueAtTime(0.5, t0 + .18); out.gain.setValueAtTime(0.5, t0 + .7); out.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.7);
      fl.connect(out); out.connect(master);
      const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 28; lg.gain.value = 14; lfo.connect(lg); lfo.start(t0); lfo.stop(t0 + 1.8);
      for (const [f, d] of [[95, 0], [142, 7], [61, -5]]) {
        const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sawtooth'; o.detune.value = d;
        o.frequency.setValueAtTime(f * .8, t0); o.frequency.linearRampToValueAtTime(f * 1.25, t0 + .3); o.frequency.exponentialRampToValueAtTime(f * .55, t0 + 1.6);
        lg.connect(o.frequency); g.gain.value = .22; o.connect(g); g.connect(fl); o.start(t0); o.stop(t0 + 1.8);
      }
      noise(0, 1.5, { f: 700, to: 250, q: .7, gain: 0.12 });
    },
    levelup: () => {
      [N.C5, N.E5, N.G5, N.C6, N.E6, N.G6].forEach((f, i) => tone(f, i * 0.07, 0.3, { gain: 0.1, type: 'triangle' }));
      for (let i = 0; i < 5; i++) tone(2400 + Math.random() * 1600, 0.45 + i * 0.06, 0.2, { gain: 0.025 });
    },
  };
  function play(name) {
    if (st.muted || !SOUNDS[name] || !ensure() || ac.state !== 'running') return;
    const now = performance.now(); if (now - (last[name] || 0) < 140) return; last[name] = now;
    try { SOUNDS[name](); } catch (e) { /* Ton ist nur Zierde */ }
  }

  // Leise Atmosphäre: Wind und gelegentlich Vögel
  function startAmbient() {
    if (!ac || amb) return;
    const n = ac.sampleRate * 4, buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    let b = 0; for (let i = 0; i < n; i++) { b = 0.985 * b + 0.015 * (Math.random() * 2 - 1); d[i] = b * 4; }
    const src = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
    src.buffer = buf; src.loop = true; fl.type = 'lowpass'; fl.frequency.value = 700; g.gain.value = 0.05;
    lfo.frequency.value = 0.07; lg.gain.value = 0.025; lfo.connect(lg); lg.connect(g.gain);
    src.connect(fl); fl.connect(g); g.connect(master); src.start(); lfo.start();
    const bird = () => {
      if (!amb) return;
      if (!st.muted) { const base = 2200 + Math.random() * 1400, k = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < k; i++) tone(base, i * 0.12, 0.09, { gain: 0.025, to: base * (1.2 + Math.random() * 0.3) }); }
      amb.timer = setTimeout(bird, 5000 + Math.random() * 9000);
    };
    amb = { src, lfo, g, timer: setTimeout(bird, 2500) };
  }
  function stopAmbient() { if (!amb) return; clearTimeout(amb.timer); try { amb.src.stop(); amb.lfo.stop(); } catch (e) { /* schon aus */ } amb.g.disconnect(); amb = null; }

  function apply() { if (master) master.gain.setTargetAtTime(st.muted ? 0 : st.volume * 0.5, ac.currentTime, 0.05); if (ui) ui.refresh(); }
  const api = {
    play,
    get volume() { return st.volume; }, get muted() { return st.muted; }, get ambient() { return st.ambient; },
    setVolume(v) { st.volume = Math.max(0, Math.min(1, +v || 0)); if (st.volume > 0) st.muted = false; save(); apply(); },
    setMuted(m) { st.muted = !!m; save(); apply(); },
    setAmbient(a) { st.ambient = !!a; save(); if (st.ambient) { if (ensure()) startAmbient(); } else stopAmbient(); if (ui) ui.refresh(); },
    mount(el) {
      if (!el || el.querySelector('.bcsound')) return;
      const wrap = document.createElement('div'); wrap.className = 'bcsound';
      wrap.innerHTML = '<button type="button" class="bcsound-btn" aria-haspopup="true" aria-expanded="false"></button>'
        + '<div class="bcsound-pop" hidden><b class="bcsound-h">Einstellungen</b><label>Lautstärke<input type="range" min="0" max="100" step="5"></label>'
        + '<label class="bcsound-row"><input type="checkbox" data-k="muted"> Stumm</label>'
        + '<label class="bcsound-row"><input type="checkbox" data-k="ambient"> Atmosphäre (Wind, Vögel)</label>'
        + '<div class="bcsound-gfx" role="radiogroup" aria-label="Grafik"><span>Grafik</span><div><button type="button" role="radio" data-g="hoch">Hoch</button><button type="button" role="radio" data-g="niedrig">Niedrig</button></div><small>Niedrig spart Akku: weniger Verkehr, keine Effekte.</small></div>'
        + '<div class="bcsound-more"><button type="button" class="bcsound-keys" data-ev="bc-help"><i>📖</i><span>Handbuch</span><b>›</b></button>'
        + (matchMedia('(pointer: fine)').matches ? '<button type="button" class="bcsound-keys" data-ev="bc-keys"><i>⌨️</i><span>Tastaturkürzel</span><b>›</b></button>' : '')
        + '<button type="button" class="bcsound-keys" data-ev="bc-bug"><i>🐞</i><span>Fehler melden</span><b>›</b></button></div></div>';
      const btn = wrap.querySelector('.bcsound-btn'), pop = wrap.querySelector('.bcsound-pop'), rng = pop.querySelector('input[type=range]');
      // Zahnrad: Einstellungen für Ton und Grafik
      const icon = () => '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M10.3 2h3.4l.5 2.6a7.6 7.6 0 0 1 1.9 1.1l2.5-.9 1.7 2.9-2 1.8a7.7 7.7 0 0 1 0 2.2l2 1.8-1.7 2.9-2.5-.9a7.6 7.6 0 0 1-1.9 1.1l-.5 2.6h-3.4l-.5-2.6a7.6 7.6 0 0 1-1.9-1.1l-2.5.9-1.7-2.9 2-1.8a7.7 7.7 0 0 1 0-2.2l-2-1.8 1.7-2.9 2.5.9a7.6 7.6 0 0 1 1.9-1.1zM12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z"/></svg>';
      ui = { refresh() {
        const on = !st.muted && st.volume > 0;
        btn.innerHTML = icon(); btn.title = 'Einstellungen'; btn.setAttribute('aria-label', `Einstellungen (Ton ${on ? 'an' : 'aus'}, Grafik)`);
        const q = window.BCMap && window.BCMap.quality || 'hoch';
        pop.querySelectorAll('[data-g]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.g === q)));
        rng.value = Math.round(st.volume * 100); rng.style.setProperty('--p', st.volume); pop.querySelector('[data-k=muted]').checked = st.muted; pop.querySelector('[data-k=ambient]').checked = st.ambient;
      } };
      btn.addEventListener('click', () => { const open = pop.hidden; pop.hidden = !open; btn.setAttribute('aria-expanded', String(open)); ensure(); });
      rng.addEventListener('input', () => api.setVolume(rng.value / 100));
      rng.addEventListener('change', () => play('coin'));
      pop.querySelector('[data-k=muted]').addEventListener('change', e => api.setMuted(e.target.checked));
      pop.querySelector('[data-k=ambient]').addEventListener('change', e => api.setAmbient(e.target.checked));
      pop.querySelectorAll('[data-g]').forEach(b => b.addEventListener('click', () => { if (window.BCMap && window.BCMap.setQuality) window.BCMap.setQuality(b.dataset.g); play('click'); ui.refresh(); }));
      pop.querySelectorAll('.bcsound-keys').forEach((b) => b.addEventListener('click', () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); document.dispatchEvent(new CustomEvent(b.dataset.ev)); }));
      document.addEventListener('pointerdown', e => { if (!wrap.contains(e.target)) { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); } });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) { pop.hidden = true; btn.focus(); } });
      const css = document.createElement('style');
      css.textContent = '.bcsound{position:relative}.bcsound-btn{width:44px;height:44px;border-radius:12px;border:1px solid rgba(0,0,0,.12);background:#fff;color:#1c2a21;cursor:pointer;display:grid;place-items:center;box-shadow:0 2px 6px rgba(0,0,0,.12)}'
        + '.bcsound-more{display:flex;flex-direction:column;gap:6px;border-top:1px solid #eef0ee;padding-top:10px}'
        + '.bcsound-keys{display:flex;align-items:center;gap:10px;width:100%;min-height:38px;padding:0 10px;border-radius:10px;border:1px solid rgba(0,0,0,.08);background:#f5f6f4;text-align:left;font:700 13px Nunito,system-ui,sans-serif;color:#1c2a21;cursor:pointer;box-shadow:none}'
        + '.bcsound-keys i{font-style:normal;font-size:16px;width:20px;text-align:center}.bcsound-keys span{flex:1}.bcsound-keys b{font-size:18px;color:#8a968e;font-weight:700}.bcsound-keys:hover{background:#ffeedd;border-color:#ffc89a}.bcsound-keys:focus-visible{outline:3px solid #4dabf7;outline-offset:2px}'
        + '.bcsound-btn:focus-visible,.bcsound-pop input:focus-visible{outline:3px solid #4dabf7;outline-offset:2px}'
        + '.bcsound-pop{position:absolute;right:52px;bottom:0;width:230px;background:#fff;border-radius:14px;padding:12px 14px;box-shadow:0 8px 24px rgba(0,0,0,.18);font:600 14px Nunito,system-ui,sans-serif;color:#1c2a21;display:flex;flex-direction:column;gap:10px}'
        + '.bcsound-pop[hidden]{display:none}.bcsound-pop label{display:flex;flex-direction:column;gap:6px}.bcsound-pop .bcsound-row{flex-direction:row;align-items:center;gap:8px;min-height:32px;cursor:pointer}'
        + '.bcsound-pop input[type=range]{width:100%}.bcsound-pop input[type=checkbox]{width:20px;height:20px;margin:0;accent-color:#ff7a1a}.bcsound-pop{color-scheme:light}'
        + '.bcsound-gfx{display:flex;flex-direction:column;gap:6px;border-top:1px solid #eef0ee;padding-top:10px}.bcsound-gfx div{display:flex;gap:6px}'
        + '.bcsound-gfx button{flex:1;min-height:34px;border-radius:10px;border:1px solid rgba(0,0,0,.14);background:#f5f6f4;font:700 13px Nunito,system-ui,sans-serif;color:#1c2a21;cursor:pointer}'
        + '.bcsound-gfx button[aria-checked=true]{background:#ff7a1a;border-color:#ff7a1a;color:#fff}.bcsound-gfx button:focus-visible{outline:3px solid #4dabf7;outline-offset:2px}'
        + '.bcsound-gfx small{font-weight:600;font-size:12px;color:#5d6b62}.bcsound-h{font-size:15px}';
      document.head.appendChild(css);
      el.appendChild(wrap); ui.refresh();
    },
  };
  window.BCSound = api;
})();
