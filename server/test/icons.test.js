// Emojis sehen auf jedem Gerät anders aus, deshalb zeigt das Spiel eigene Symbole (public/js/icons.js).
// Dieser Test findet Emojis im Code, für die noch kein Symbol zugeordnet ist.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');
const window = {};
vm.runInNewContext(read('public/js/icons-data.js'), { window });
const { emoji, symbols } = window.BC_ICON_DATA;

// Längere Folgen zuerst, wie in icons.js
const known = new RegExp(Object.keys(emoji).sort((a, b) => b.length - a.length)
  .map((k) => [...k].map((ch) => `${ch}\\uFE0F?`).join('')).join('|'), 'gu');
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|\u20E3/gu;
const decode = (s) => s
  .replace(/\\u\{([0-9a-f]+)\}/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
const missing = (text) => decode(text).replace(known, '').match(EMOJI) || [];

test('Jedes Emoji im Spiel hat ein eigenes Symbol', () => {
  const list = (dir, ok) => readdirSync(new URL(dir, root), { recursive: true }).map((f) => `${dir}${f}`.replaceAll('\\', '/')).filter((f) => ok.test(f));
  const files = [...list('src/', /\.(js|txt)$/), ...list('public/', /\.(js|html)$/)].filter((f) => !/^public\/vendor\/|\/icons(-data)?\.js$/.test(f));
  assert.ok(files.includes('public/js/app.js') && files.includes('src/game/data.js'));
  const found = files.flatMap((f) => read(f).split('\n').flatMap((l, i) => missing(l).map((e) => `${e} in ${f}:${i + 1}`)));
  assert.deepEqual(found, [], 'Emoji in tools/icons/emoji.json einem Symbol zuordnen, dann „npm run icons“');
});

test('Die Suche erkennt fehlende Emojis auch als Code geschrieben', () => {
  assert.equal(missing('\u{1FAE0} Text').length, 1);
  assert.equal(missing('\\u{1FAE0}').length, 1);
  assert.equal(missing('&#129760;').length, 1);
  assert.equal(missing('✓ ★ → 🏆 ℹ️').length, 0);
});

test('icons-data.js passt zu emoji.json, jedes Symbol ist da und hat eine Farbe', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(emoji)), JSON.parse(read('tools/icons/emoji.json')), '„npm run icons“ ausführen');
  for (const [e, [name, color]] of Object.entries(emoji)) assert.ok(symbols[name] && color, e);
});
