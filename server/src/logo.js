// Eigene Firmenlogos: prüft hochgeladene Bilder und macht sie sicher.
// Angenommen wird nur PNG, das der Browser vorher auf 128 × 128 Pixel verkleinert hat. Der Server baut die Datei
// aus den nötigen Bildblöcken neu zusammen und lässt alles andere weg (Texte, Metadaten, Animationen, Anhänge).
import crypto from 'node:crypto';

// So groß rechnet der Browser das Bild: quadratische Logos 128 × 128, breite bis 192 × 128 (für Namensschilder ohne Rahmen)
export const LOGO_PX = 128;
export const LOGO_WIDE_PX = 192;
export const LOGO_MIN_PX = 16;
export const LOGO_MAX_PX = 256;
export const LOGO_MAX_BYTES = 128 * 1024;
export const LOGO_HASH = /^[0-9a-f]{32}$/;

const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// Diese Blöcke braucht ein Bild zum Anzeigen (dazu Farbraum, damit die Farben stimmen). Alles andere fliegt raus.
const KEEP = new Set(['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND', 'sRGB', 'gAMA']);

const CRC_TABLE = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
export function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

export class LogoError extends Error {}

// Text aus dem Browser (Base64 oder data:image/png;base64,...) in ein geprüftes PNG verwandeln
export function decodeLogo(data) {
  const s = String(data || '').replace(/^data:image\/png;base64,/, '');
  if (!s || s.length > Math.ceil(LOGO_MAX_BYTES / 3) * 4 + 4 || !/^[A-Za-z0-9+/]+=*$/.test(s)) throw new LogoError('Das Bild konnte nicht gelesen werden.');
  return cleanPng(Buffer.from(s, 'base64'));
}

// Gibt { png, hash, w, h } zurück oder wirft LogoError mit einer Meldung für den Spieler
export function cleanPng(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < SIG.length + 12 || !buf.subarray(0, 8).equals(SIG)) throw new LogoError('Bitte ein Bild hochladen (PNG, JPG, WebP oder SVG).');
  if (buf.length > LOGO_MAX_BYTES) throw new LogoError('Das Bild ist zu groß.');
  const out = [SIG];
  let pos = 8, w = 0, h = 0, idat = 0, ended = false, first = true;
  while (pos < buf.length) {
    if (pos + 12 > buf.length) throw new LogoError('Die Bilddatei ist beschädigt.');
    const len = buf.readUInt32BE(pos), type = buf.toString('latin1', pos + 4, pos + 8);
    if (len > buf.length || pos + 12 + len > buf.length || !/^[A-Za-z]{4}$/.test(type)) throw new LogoError('Die Bilddatei ist beschädigt.');
    const chunk = buf.subarray(pos, pos + 12 + len);
    if (crc32(chunk.subarray(4, 8 + len)) !== chunk.readUInt32BE(8 + len)) throw new LogoError('Die Bilddatei ist beschädigt.');
    if (first) {
      if (type !== 'IHDR' || len !== 13) throw new LogoError('Die Bilddatei ist beschädigt.');
      w = chunk.readUInt32BE(8); h = chunk.readUInt32BE(12);
      first = false;
    }
    if (type === 'IDAT') idat++;
    if (KEEP.has(type)) out.push(chunk);
    pos += 12 + len;
    if (type === 'IEND') { ended = true; break; }
  }
  if (!ended || !idat) throw new LogoError('Die Bilddatei ist beschädigt.');
  if (w < LOGO_MIN_PX || h < LOGO_MIN_PX || w > LOGO_MAX_PX || h > LOGO_MAX_PX) throw new LogoError(`Das Bild muss zwischen ${LOGO_MIN_PX} und ${LOGO_MAX_PX} Pixel groß sein.`);
  const png = Buffer.concat(out);
  return { png, hash: crypto.createHash('sha256').update(png).digest('hex').slice(0, 32), w, h };
}
