// Eigene Firmenlogos: nur saubere PNG-Bilder kommen durch, und das Profil behält oder ersetzt das Bild richtig.
import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { cleanPng, decodeLogo, crc32, LogoError } from '../src/logo.js';
import { act, view, removeFirmLogo } from '../src/game/world.js';
import { setLogoImage } from '../src/game/awards.js';
import { freshWorld } from './helpers.js';

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
function chunk(type, data = Buffer.alloc(0)) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
// Einfarbiges RGBA-Bild
function png(w, h, extra = []) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.writeUInt32BE(0x2f6fd6ff, y * (w * 4 + 1) + 1 + x * 4);
  return Buffer.concat([SIG, chunk('IHDR', ihdr), ...extra, chunk('IDAT', deflateSync(raw)), chunk('IEND')]);
}
const HASH = 'a'.repeat(32);

test('Prüfsumme wie im PNG-Standard', () => {
  assert.equal(crc32(Buffer.from('IEND', 'latin1')), 0xae426082);
});

test('Ein normales PNG kommt durch, Texte und Metadaten fliegen raus', () => {
  const secret = chunk('tEXt', Buffer.from('Comment\0<script>alert(1)</script>', 'latin1'));
  const r = cleanPng(png(128, 128, [secret, chunk('eXIf', Buffer.from('GPS'))]));
  assert.equal(r.w, 128); assert.equal(r.h, 128);
  assert.match(r.hash, /^[0-9a-f]{32}$/);
  assert.ok(!r.png.includes(Buffer.from('script')), 'Textblock muss entfernt sein');
  assert.ok(!r.png.includes(Buffer.from('eXIf')), 'Metadaten müssen entfernt sein');
  // Gleiches Bild ohne Zusätze ergibt dieselbe Datei
  assert.deepEqual(r.png, cleanPng(png(128, 128)).png);
});

test('Base64 und data:-Adresse werden angenommen', () => {
  const b = png(64, 64);
  assert.equal(decodeLogo(b.toString('base64')).w, 64);
  assert.equal(decodeLogo('data:image/png;base64,' + b.toString('base64')).w, 64);
});

test('Falsche Dateien, kaputte Bilder und falsche Größen werden abgelehnt', () => {
  const bad = (buf) => assert.throws(() => cleanPng(buf), LogoError);
  bad(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'));
  bad(Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...Buffer.alloc(40)])); // JPEG
  bad(png(8, 8)); // zu klein
  bad(png(300, 20)); // zu breit
  const broken = Buffer.from(png(64, 64)); broken[broken.length - 20] ^= 0xff; bad(broken); // Prüfsumme stimmt nicht
  bad(png(64, 64).subarray(0, 50)); // abgeschnitten
  assert.throws(() => decodeLogo('kein bild!'), LogoError);
  assert.throws(() => decodeLogo('A'.repeat(200000)), LogoError);
});

test('Profil: Form ändern behält das Bild, Symbol wählen ersetzt es', () => {
  const { W, C } = freshWorld();
  act(W, C.id, { type: 'profile', logo: { sym: 'rocket', shape: 'hex' } });
  setLogoImage(C, HASH);
  assert.deepEqual(C.logo, { sym: 'rocket', shape: 'hex', img: HASH });
  assert.equal(view(W, C.id, {}).firms.find((f) => f.id === C.id).logo.img, HASH);
  act(W, C.id, { type: 'profile', logo: { sym: 'rocket', shape: 'shield', keepImg: true } });
  assert.deepEqual(C.logo, { sym: 'rocket', shape: 'shield', img: HASH });
  // Ein Bild lässt sich nicht über die Aktion unterschieben
  act(W, C.id, { type: 'profile', logo: { sym: 'star', shape: 'shield', img: 'b'.repeat(32) } });
  assert.deepEqual(C.logo, { sym: 'star', shape: 'shield' });
  assert.throws(() => setLogoImage(C, '../../etc/passwd'));
});

test('Verwaltung entfernt ein Logo, die Firma bekommt ihr Symbol zurück', () => {
  const { W, C } = freshWorld();
  act(W, C.id, { type: 'profile', logo: { sym: 'leaf', shape: 'square' } });
  setLogoImage(C, HASH);
  assert.equal(removeFirmLogo(W, C), true);
  assert.deepEqual(C.logo, { sym: 'leaf', shape: 'square' });
  assert.equal(removeFirmLogo(W, C), false);
});

test('Breite Logos: Seitenverhältnis wird gemerkt und bleibt beim Formwechsel', () => {
  assert.equal(cleanPng(png(192, 64)).w, 192); // Breitformat ist erlaubt
  const { W, C } = freshWorld();
  setLogoImage(C, HASH, 3);
  assert.equal(C.logo.ar, 3);
  act(W, C.id, { type: 'profile', logo: { sym: 'chip', shape: 'square', keepImg: true } });
  assert.deepEqual(C.logo, { sym: 'chip', shape: 'square', img: HASH, ar: 3 });
  setLogoImage(C, HASH, 1.1); // fast quadratisch: kein Breitformat
  assert.equal(C.logo.ar, undefined);
  setLogoImage(C, HASH, 99);
  assert.equal(C.logo.ar, 4); // gedeckelt
});
