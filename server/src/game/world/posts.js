// Stützpunkte auf dem Land: ein kleines Haus mit Garage in einem Dorf. Von dort ist die Anfahrt in alle Dörfer im Umkreis nur
// halb so lang, und bei Anfragen zählt die Firma dort als „in der Nähe“. Welche Dörfer das sind, rechnet postFor in core.js.
import { POST, postMax } from '../data.js';
import { book } from '../finance.js';
import { VILLAGES, villageOf } from '../../../public/js/dorf-karte.js';
import { GameError, chron, clog, eur, pop } from './core.js';

const list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} und ${a[a.length - 1]}` : a[0]);
// Nachbardörfer, die ein Stützpunkt in v mitversorgt
export const around = (v) => VILLAGES.filter((q) => q !== v && Math.hypot(q.x - v.x, q.y - v.y) <= POST.reach);

export function buildPost(C, W, id) {
  const v = villageOf(String(id));
  if (!v) throw new GameError('Dieses Dorf gibt es nicht.');
  if (C.lvl < POST.lvl) throw new GameError(`Stützpunkte gibt es ab Firmenstufe ${POST.lvl}.`);
  if (C.posts?.some((p) => p.v === v.id)) throw new GameError(`In ${v.name} hast du schon einen Stützpunkt.`);
  const max = postMax(C.lvl);
  if ((C.posts?.length || 0) >= max) throw new GameError(`Mit Stufe ${C.lvl} kannst du höchstens ${max === 1 ? 'einen Stützpunkt' : `${max} Stützpunkte`} haben.`);
  if (C.cash < POST.price) throw new GameError(`Ein Stützpunkt kostet ${eur(POST.price)}.`);
  // Sind alle Bauplätze im Dorf belegt, zieht die Firma bei einem Betrieb mit ein. So geht niemand leer aus
  const used = new Set(Object.values(W.companies).flatMap((F) => (F.posts || []).filter((p) => p.v === v.id && !p.shared).map((p) => `${p.x},${p.y}`)));
  const pad = v.pads.find(([x, y]) => !used.has(`${x},${y}`)), [x, y] = pad || v.lots[0];
  book(C, 'ausb', -POST.price);
  C.posts = [...(C.posts || []), { v: v.id, x, y, until: W.t + POST.hours, ...(pad ? {} : { shared: true }) }];
  clog(C, W, `In ${v.name} entsteht dein Stützpunkt (${eur(POST.price)}, fertig in ${POST.hours} Spielstunden).${pad ? '' : ' Alle Bauplätze sind belegt, deshalb richtet ihr euch in der Scheune eines Betriebs ein.'}`, 'ok');
  return `Stützpunkt in ${v.name} wird gebaut`;
}
export function closePost(C, W, id) {
  const p = C.posts?.find((q) => q.v === id), v = p && villageOf(p.v);
  if (!v) throw new GameError('Dort hast du keinen Stützpunkt.');
  const back = Math.round(POST.price * POST.back);
  C.posts = C.posts.filter((q) => q !== p);
  book(C, 'ausb', back);
  clog(C, W, `Dein Stützpunkt in ${v.name} ist geschlossen. Du bekommst ${eur(back)} zurück.`, 'ok');
  return `Stützpunkt in ${v.name} geschlossen`;
}
export function stepPosts(C, W) {
  for (const p of C.posts || []) {
    if (!p.until || W.t < p.until) continue;
    p.until = 0;
    const v = villageOf(p.v), more = around(v).map((q) => q.name);
    chron(C, W, '🚐', `Stützpunkt in ${v.name} eröffnet`);
    clog(C, W, `Dein Stützpunkt in ${v.name} ist fertig. Ab jetzt ist dein Team dort${more.length ? ` und in ${list(more)}` : ''} doppelt so schnell beim Kunden.`, 'ok');
    pop(W, p.x, p.y, 'build', 'Stützpunkt', C);
  }
}
