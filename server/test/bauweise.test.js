// Bauregeln aus docs/BAUWEISE.md: Alle Häuser haben denselben Maßstab, egal in welchem Ort sie stehen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { HAUS, MASS } from '../public/js/bauweise.js';

const dir = new URL('../public/js/', import.meta.url), read = (f) => readFileSync(new URL(f, dir), 'utf8');
// Jede Datei, in der Baupläne (B.house, B.shop …) vorkommen, auch künftige
const files = readdirSync(dir).filter((f) => f.endsWith('.js') && /\bB\.[a-z]+|\bB\[/.test(read(f)) && /\bcreate[A-Z]\w*\(K\)|const B = \{/.test(read(f)));
const within = (v, [lo, hi]) => v >= lo && v <= hi;
const WAHRZEICHEN = /B\.church\)?\($/; // dürfen größer sein

// Letztes Argument eines Aufrufs, open zeigt auf die öffnende Klammer
function lastArg(src, open) {
  let depth = 0, from = open + 1;
  for (let i = open; i < src.length; i++) {
    if ('([{'.includes(src[i])) depth++;
    else if (')]}'.includes(src[i])) { if (!--depth) return src.slice(from, i).trim(); } else if (src[i] === ',' && depth === 1) from = i + 1;
  }
  return '';
}
// Häuser, die mit einer eigenen Zahl statt HAUS aufgestellt werden
function ownScale(src) {
  const bad = [];
  for (const m of src.matchAll(/(?:B\.\w+\)?|\bB\[[^\n]{0,120}?\|\| B\.\w+\))\((?=(?:K\.)?(?:frame|M|F)\()/g)) {
    if (WAHRZEICHEN.test(m[0])) continue;
    const at = m.index + m[0].length, call = src.slice(at, at + 200), arg = lastArg(src, src.indexOf('(', at)), args = call.slice(0, call.indexOf(')')).split(',').length;
    if (/^(2 \* )?(HAUS|SC)$/.test(arg) || (call.startsWith('F(') && args < 4)) continue; // F in doerfer.js hat HAUS als Vorgabe
    bad.push(call.slice(0, 60));
  }
  return bad;
}

test('Häuser stehen überall im gemeinsamen Maßstab', () => {
  for (const f of ['map3d.js', 'port.js', 'dorf-bau.js', 'doerfer.js']) assert.ok(files.includes(f), `${f} wird geprüft`);
  for (const f of files) {
    const src = read(f);
    assert.match(src, /import \{[^}]*\bHAUS\b[^}]*\} from '\.\/bauweise\.js'/, `${f} nimmt HAUS aus bauweise.js`);
    assert.deepEqual(ownScale(src), [], `${f}: Haus mit eigenem Maßstab, bitte HAUS nehmen (docs/BAUWEISE.md)`);
  }
  assert.match(read('map3d.js'), /const SC = HAUS;/);
  assert.match(read('doerfer.js'), /F = \(x, z, rot = 0, s = HAUS\)/);
  assert.match(read('port.js'), /H = K\.frame\(S, x, y, K\.facing\(x, y\), HAUS\)/);
  for (const kind of ['gracht', 'speicher', 'fischer']) assert.doesNotMatch(read('port.js'), new RegExp(`\\b${kind}\\(F, q\\)`), `${kind} steht im Rahmen H`);
});

test('Die Prüfung erkennt ein Haus mit eigenem Maßstab', () => {
  assert.equal(ownScale('B.house(K.frame(S, x, y, 0, 1.1), r)').length, 1);
  assert.equal(ownScale('(B[pick(homes, r(2))] || B.house)(K.frame(S, x, y + s, rot, 1.15), r)').length, 1);
  assert.equal(ownScale('(B[pick(homes, r(2))] || B.house)(K.frame(S, x, y + s, rot, HAUS), r)').length, 0);
});

test('Türen und Stockwerke liegen in den Grenzen', () => {
  let doors = 0;
  for (const f of files) for (const m of read(f).matchAll(/(?<!function )\bdoor\(F, [^\n]*?, (\.\d+), (\.\d+)(?:\)|, (?:roof|shade))/g)) { doors++; assert.ok(within(+m[2], MASS.tuer), `${f}: Tür ${m[2]} hoch`); }
  assert.ok(doors > 15);
  const port = read('port.js');
  for (const m of port.matchAll(/\bfh = (\.\d+)/g)) assert.ok(within(+m[1], MASS.stock), `Stockwerk ${m[1]}`);
  assert.ok(MASS.breite * HAUS <= 1.01, 'ein Haus passt auf ein Feld');
});
