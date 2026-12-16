// Baut public/js/icons-data.js aus den eigenen Symbolen (tools/icons/eigene.svg) und den Symbolen aus Lucide
// (lucide-static, ISC-Lizenz), die in tools/icons/emoji.json vorkommen.
// Aufruf im Ordner server: npm run icons
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';

const here = (p) => new URL(p, import.meta.url);
const require = createRequire(import.meta.url);
const lucideDir = require.resolve('lucide-static/package.json').replace(/package\.json$/, 'icons/');
const lucideVersion = JSON.parse(readFileSync(lucideDir + '../package.json', 'utf8')).version;
const lucideLicense = readFileSync(lucideDir + '../LICENSE', 'utf8').trim().replace(/\*\//g, '* /');

const clean = (s) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\s*\n\s*/g, '').replace(/\s*\/>/g, '/>').trim();
const symbols = {};
const own = readFileSync(here('./icons/eigene.svg'), 'utf8');
for (const [, id, inner] of own.matchAll(/<symbol id="([^"]+)"[^>]*>([\s\S]*?)<\/symbol>/g)) symbols[id] = clean(inner);

const emoji = JSON.parse(readFileSync(here('./icons/emoji.json'), 'utf8'));
const extra = ['plus', 'pause', 'play'];
const wanted = new Set([...Object.values(emoji).map(([n]) => n), ...extra]);
for (const name of wanted) {
  if (symbols[name]) continue;
  const file = `${lucideDir}${name}.svg`;
  if (!existsSync(file)) throw new Error(`Symbol "${name}" gibt es weder in eigene.svg noch in Lucide`);
  symbols[name] = clean(readFileSync(file, 'utf8').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, ''));
}

const sorted = Object.fromEntries(Object.keys(symbols).sort().map((k) => [k, symbols[k]]));
const out = `// Automatisch erzeugt von tools/icons.mjs, nicht von Hand ändern.
// Symbole: eigene (tools/icons/eigene.svg) und Lucide ${lucideVersion} (https://lucide.dev), Lizenz von Lucide:
/*
${lucideLicense}
*/
window.BC_ICON_DATA = ${JSON.stringify({ symbols: sorted, emoji })};
`;
writeFileSync(here('../public/js/icons-data.js'), out);
console.log(`[icons] ${Object.keys(sorted).length} Symbole, ${Object.keys(emoji).length} Emojis zugeordnet`);
