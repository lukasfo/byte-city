// Kleine Browserprobe ohne Datenbank, externe Seiten, Zugangsdaten oder zusätzliche npm-Abhängigkeiten.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { act, advance, catalog, testAction, view } from '../src/game/world.js';
import { freshWorld } from './helpers.js';

const app = readFileSync(new URL('../public/js/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8').split('<style>')[1].split('</style>')[0];
function part(start, end) {
  const i = app.indexOf(start), j = app.indexOf(end, i);
  assert.ok(i >= 0 && j > i, start);
  return app.slice(i, j);
}
const renderCode = [
  part('  const nf =', '  async function api('), part('  const sgn =', '\n'),
  part('  function labPanel(', '  function rzCard('),
].join('\n');
function fixtures() {
  const { W, C } = freshWorld({ bots: 0 });
  C.lvl = 10; C.cash = 2e9; C.rz = { d: 'industrie', x: 1, y: 1, aiLevel: 6, until: 0 };
  const states = [];
  const save = () => states.push(structuredClone({ cash: C.cash, lvl: C.lvl, rz: view(W, C.id).me.rz, time: W.t }));
  save();
  const send = data => act(W, C.id, { type: 'lab', ...data });
  send({ op: 'start', field: 'code', name: 'Isar & Co.', size: 'large', share: 50, parent: 0, serial: 0 });
  save();
  for (let phase = 0; phase <= 2; phase++) {
    testAction(W, C, { type: 'skip' }); advance(W, .1); save();
    if (phase < 2) send({ op: 'choice', id: 1, phase, choice: 1 });
  }
  send({ op: 'save', id: 1, phase: 3 }); save();
  send({ op: 'switch', id: 1, channel: 'api' }); advance(W, 25); save();
  send({ op: 'rack', index: 0 }); save();
  testAction(W, C, { type: 'skip' }); advance(W, .1); save();
  testAction(W, C, { type: 'event', step: 'outage' }, true); advance(W, .1); save();
  advance(W, 17);
  act(W, C.id, { type: 'site', op: 'mirror', price: view(W, C.id).me.rz.site.price }); save();
  testAction(W, C, { type: 'skip' }); advance(W, .1); save();
  return states;
}

test('Laboransicht: alle Register und Projektphasen mit echten Spieleransichten', () => {
  const render = Function('K', 'ui', 'now', 'm', renderCode + '\nreturn labPanel(m);');
  for (const m of fixtures()) {
    const ui = {};
    render(catalog, ui, () => m.time, m);
    for (const page of ['research', 'hardware', 'models', 'customers', 'pilot', 'journal']) {
      ui.lab.page = page;
      const html = render(catalog, ui, () => m.time, m);
      assert.doesNotMatch(html, /undefined|NaN|Isar & Co\./);
      assert.match(html, /lab-head/);
    }
  }
});

test('Betriebsansicht zeigt die Ursache, Restzeit und Reserve nur im passenden Zustand', () => {
  const render = Function('K', 'ui', 'now', 'm', renderCode + '\nreturn sitePanel(m);');
  const results = fixtures().map(m => render(catalog, {}, () => m.time, m));
  assert.doesNotMatch(results.join(''), /undefined|NaN/);
  assert.match(results[7], /Nach dem Ausbau/);
  assert.match(results[9], /Notdienst rufen/);
  assert.match(results[10], /synchronisiert/);
  assert.match(results[11], /Ausweichstandort aktiv/);
  assert.doesNotMatch(results[11], /Reserve einrichten/);
});

const chrome = ['/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => existsSync(p) && (p !== '/usr/bin/chromium' || existsSync('/usr/lib/chromium/chromium')));
test('Labor im Browser: Eingabe, Start, Entscheidungen, Modellwechsel und schmale Ansicht', { skip: !chrome }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'byte-city-labor-'));
  try {
    const path = join(dir, 'labor.html');
    const script = `
      const K = ${JSON.stringify({ LAB: catalog.LAB })}, states = ${JSON.stringify(fixtures())};
      let m = states[0];
      const ui = {}, now = () => m.time, me = () => m, pane = document.querySelector('.in');
      ${renderCode}
      const actions = [];
      function renderAll() { pane.innerHTML = labPanel(m) + sitePanel(m); }
      async function act(data) { actions.push(data); return true; }
      document.addEventListener('input', e => { const t = e.target; ${part("    if (t.id === 'labname'", '\n')} });
      document.addEventListener('click', async e => {
        const b = e.target.closest('button'), a = b.dataset.act;
        if (!['site', 'labdo'].includes(a)) ui.confirm = '';
        switch(a) { ${part("      case 'site':", "      case 'labopen':")} ${part("      case 'labopt':", "      case 'rzai':")} }
        renderAll();
      });
      const click = q => pane.querySelector(q).click();
      const check = (v, msg) => { if (!v) throw Error(msg); };
      async function probe() {
        renderAll();
        const name = document.getElementById('labname');
        name.value = 'Isar & Co.'; name.dispatchEvent(new Event('input',{bubbles:true}));
        for (const v of ['code','large','50']) click('[data-v="' + v + '"]');
        click('[data-op=start]'); click('[data-op=start]'); await Promise.resolve();
        const a = actions[0];
        check(a.name === 'Isar & Co.' && a.field === 'code' && a.share === 50 && a.size === 'large','Eingabe');
        for (const i of [2,3,4,5]) {
          m = states[i]; renderAll();
          click(i < 4 ? '[data-op=choice]' : i === 4 ? '[data-op=save]' : '[data-op=switch]');
          await Promise.resolve();
        }
        check(actions.map(x => x.op).join() === 'start,choice,choice,save,switch','Aktionen');
        m = structuredClone(states[6]);
        for (const mode of m.rz.site.modes) {
          m.rz.site.mode = mode.id;
          renderAll();
          const board = pane.querySelector('.site-board'), card = board.nextElementSibling;
          const active = card.querySelector('[aria-pressed=true]');
          check(active.textContent === mode.label, 'Betriebsart markiert');
          check([...card.querySelectorAll('p')].some(p => p.textContent === mode.label + ' · ' + mode.text), 'Beschreibung ' + mode.label);
          check(card.getBoundingClientRect().top > board.getBoundingClientRect().bottom, 'Abstand unter der Standortübersicht');
        }
        click('[data-key=page][data-v=hardware]');
        click('[data-op=rack]'); click('[data-op=rack]'); await Promise.resolve();
        check(actions.at(-1).index === 0 && actions.at(-1).price === 15000000, 'Rackpreis');
        for (const [index, op] of [[8,'mirror'],[9,'rush']]) {
          m = states[index]; renderAll();
          const selector = '[data-op=' + op + ']';
          const n = actions.length;
          click(selector); check(actions.length === n, 'Bestätigung ' + op);
          click(selector); await Promise.resolve();
          const last = actions.at(-1);
          check(last.type === 'site' && last.op === op && last.price > 0, 'Aktion ' + op);
        }
        for (const width of [280,405]) for (const state of states) {
          pane.style.width = width + 'px'; m = state; renderAll();
          for (const key of ['research','hardware','customers','models','pilot','journal']) {
            click('[data-key=page][data-v="' + key + '"]');
            check(pane.scrollWidth <= pane.clientWidth + 1, 'Überlauf ' + key + ' ' + width);
          }
        }
        document.body.textContent = 'LABOR_OK';
      }
      probe().catch(e => { document.body.textContent = 'Fehler: ' + e.message; });
    `;
    writeFileSync(path, '<!doctype html><meta charset="utf-8"><style>' + css + '</style><details class="sec" data-sec="lab" open><div class="in"></div></details><script>' + script + '</script>');
    const args = ['--headless', '--disable-gpu', '--disable-background-networking', '--user-data-dir=' + dir, '--dump-dom', pathToFileURL(path).href];
    if (process.env.GITHUB_ACTIONS) args.unshift('--no-sandbox');
    const r = spawnSync(chrome, args, { encoding: 'utf8', timeout: 30000 });
    assert.equal(r.status, 0, r.stderr?.slice(-500));
    assert.ok(r.stdout.includes('<body>LABOR_OK</body>'), r.stdout.split('<body>').pop().slice(0, 170));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
