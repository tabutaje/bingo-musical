// Construye app/catalogo.js a partir de canciones.txt.
// Uso:  node actualizar.mjs            (busca solo lo que falte)
//       node actualizar.mjs deezer | apple | letras | montar   (una fase suelta)
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const AQUI = dirname(fileURLToPath(import.meta.url));
const DATOS = join(AQUI, 'datos');
mkdirSync(DATOS, { recursive: true });
const espera = ms => new Promise(r => setTimeout(r, ms));
const lee = n => existsSync(join(DATOS, n + '.json')) ? JSON.parse(readFileSync(join(DATOS, n + '.json'), 'utf8')) : {};
const guarda = (n, d) => writeFileSync(join(DATOS, n + '.json'), JSON.stringify(d, null, 1));

export const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[øö]/g, 'o').replace(/&/g, ' ').replace(/[^a-z0-9ñ]+/g, ' ').trim();
const pelado = s => norm(s.replace(/\s*[([].*?[)\]]/g, ' ').replace(/\s+-\s+.*$/, '').replace(/\b(feat|ft)\b.*$/i, '')) || norm(s);

export const canciones = readFileSync(join(AQUI, 'canciones.txt'), 'utf8').split(/\r?\n/)
  .filter(l => l.trim() && !l.startsWith('#'))
  .map(l => { const [a, t, ar, id, alt] = l.split('|').map(x => x.trim()); return { a: +a, t, ar, id, alt, k: `${t}|${ar}` }; });

const primero = ar => ar.split(/,| & | y su /)[0].trim();
const MALA = /\b(live|directo|en vivo|karaoke|instrumental|remix|cover|tribute|acoustic|acustic[oa]|version|sped|slowed|demo|mix|edit|medley|piano|8 bit|lullaby|made famous)\b/;

// Puntúa un resultado: 0 = no es la canción.
function puntos(c, titulo, artista) {
  const pide = c.alt || c.t, q = pelado(pide), t = pelado(titulo);
  const a1 = norm(primero(c.ar)).replace(/^(the|los|las|la) /, ''), a2 = norm(artista);
  const artistas = c.ar.split(/,| & | y su /).map(x => norm(x).replace(/^(the|los|las|la) /, ''));
  if (!artistas.some(a => a2.includes(a) || a.includes(a2.replace(/^(the|los|las|la) /, '')))) return 0;
  let p = 0;
  if (t === q) p = 100; else if (t.replace(/ /g, '') === q.replace(/ /g, '')) p = 95;
  else if (t.startsWith(q) || q.startsWith(t)) p = 60; else if (t.includes(q)) p = 40; else return 0;
  if (a2.includes(a1)) p += 10;
  const extra = norm(titulo).match(MALA);
  if (extra && !norm(pide).includes(extra[0])) p -= /version|edit|mix/.test(extra[0]) ? 15 : 45;
  return p;
}

async function json(url, intentos = 5) {
  for (let i = 0; i < intentos; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'BingoMusical/1.0' }, signal: AbortSignal.timeout(20000) });
      if (r.status === 404) return null;
      if (r.ok) { const j = await r.json(); if (!j.error) return j; }
      await espera((r.status === 403 || r.status === 429 ? 15000 : 1500) * (i + 1));
    } catch { await espera(1500 * (i + 1)); }
  }
  return undefined;
}

async function fase(nombre, hilos, pausa, buscar) {
  const d = lee(nombre), faltan = canciones.filter(c => !(c.k in d));
  let n = 0, i = 0;
  await Promise.all(Array.from({ length: hilos }, async () => {
    while (i < faltan.length) {
      const c = faltan[i++], r = await buscar(c);
      if (r !== undefined) d[c.k] = r;
      if (++n % 25 === 0) { guarda(nombre, d); console.log(`${nombre} ${n}/${faltan.length}`); }
      await espera(pausa);
    }
  }));
  guarda(nombre, d);
  console.log(`${nombre}: ${canciones.filter(c => d[c.k]).length}/${canciones.length} encontradas`);
  for (const c of canciones) if (!d[c.k]) console.log(`  sin ${nombre}: ${c.a} ${c.t} - ${c.ar}`);
}

const deezer = c => (async () => {
  const t = c.alt || c.t, a = primero(c.ar);
  let mejor = null;
  for (const q of [`artist:"${a}" track:"${t.replace(/"/g, '')}"`, `${a} ${t}`]) {
    const j = await json('https://api.deezer.com/search?limit=40&q=' + encodeURIComponent(q));
    if (!j) return undefined;
    for (const r of j.data) {
      const p = puntos(c, r.title, r.artist.name);
      if (!p || !r.preview) continue;
      const s = p * 1e4 + r.rank / 100;
      if (!mejor || s > mejor.s) mejor = { s, id: r.id, t: r.title, a: r.artist.name, d: r.duration, p };
    }
    if (mejor?.p >= 95) break;
  }
  return mejor;
})();

const apple = c => (async () => {
  let mejor = null;
  const j = await json(`https://itunes.apple.com/search?country=ES&entity=song&limit=50&term=` + encodeURIComponent(`${primero(c.ar)} ${c.alt || c.t}`));
  if (!j) return undefined;
  j.results.forEach((r, i) => {
    const p = puntos(c, r.trackName, r.artistName);
    if (!p || !r.previewUrl) return;
    const s = p * 100 - i;
    if (!mejor || s > mejor.s) mejor = { s, id: r.trackId, t: r.trackName, a: r.artistName, d: Math.round(r.trackTimeMillis / 1000), u: r.previewUrl, p };
  });
  return mejor;
})();

// Los fragmentos de Deezer empiezan siempre hacia este segundo de la canción (medido).
const INICIO_DEEZER = 48.5;

// Busca en la letra sincronizada el tramo que más se repite (el estribillo).
// e: segundo donde empieza. r: qué parte de ese estribillo cabe en el fragmento de Deezer (0 a 1).
// sd: segundo de ese fragmento por el que conviene entrar.
export function estribillo(lrc, titulo) {
  const L = lrc.split('\n').map(l => l.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/)).filter(m => m && norm(m[3]))
    .map(m => ({ s: +m[1] * 60 + +m[2], n: norm(m[3]) }));
  if (L.length < 6) return null;
  const veces = {}; for (const l of L) veces[l.n] = (veces[l.n] || 0) + 1;
  const tit = pelado(titulo);
  const mejor = (min, max, fin) => {
    let m = null;
    for (const l of L) {
      if (l.s < min || l.s > max) continue;
      let p = veces[l.n] === 1 ? -1 : 0;
      for (const x of L) if (x.s >= l.s && x.s < Math.min(l.s + 16, fin)) p += Math.min(veces[x.n] - 1, 4) + (x.n.includes(tit) ? 2 : 0);
      if (!m || p > m.p + 0.5) m = { p, s: l.s };
    }
    return m;
  };
  const g = mejor(8, 1e4, 1e4), d = mejor(INICIO_DEEZER - 1, INICIO_DEEZER + 18, INICIO_DEEZER + 29);
  if (!g) return null;
  return { e: +g.s.toFixed(1), r: d && g.p > 0 ? +Math.max(0, d.p / g.p).toFixed(2) : 0, sd: d ? +Math.max(0, d.s - INICIO_DEEZER - 0.5).toFixed(1) : 0,
    t: L.some(l => l.s >= INICIO_DEEZER && l.s < INICIO_DEEZER + 28 && l.n.includes(tit)) ? 1 : 0 };
}

const letras = c => (async () => {
  const dz = lee.dz ??= lee('deezer'), dur = dz[c.k]?.d;
  const q = new URLSearchParams({ track_name: c.alt || c.t, artist_name: primero(c.ar) });
  const j = await json('https://lrclib.net/api/search?' + q);
  if (!j) return undefined;
  const ok = j.filter(r => r.syncedLyrics && puntos(c, r.trackName, r.artistName) > 50)
    .sort((x, y) => Math.abs(x.duration - dur) - Math.abs(y.duration - dur))[0];
  if (!ok) return null;
  const e = estribillo(ok.syncedLyrics, c.alt || c.t);
  return e && { id: ok.id, d: Math.round(ok.duration), ...e };
})();

function montar() {
  const dz = lee('deezer'), ap = lee('apple'), le = lee('letras'), fr = lee('fragmentos');
  const ed = lee('ediciones'), nuevas = canciones.filter(c => !(c.k in ed) && (dz[c.k] || ap[c.k]));
  // Las ediciones 1 y 2 no añadieron canciones, sino reglas de los cartones: orden por año y máximo de 3
  // por década (ver carton en nucleo.js).
  const edicion = Object.keys(ed).length ? Math.max(2, ...Object.values(ed)) + (nuevas.length ? 1 : 0) : 2;
  if (edicion > 15) throw Error('Se han agotado las 16 ediciones de la lista: hay que ampliar el código de partida.');
  for (const c of nuevas) ed[c.k] = edicion;
  const quitadas = Object.keys(ed).filter(k => !canciones.some(c => c.k === k));
  if (quitadas.length) console.log('AVISO: faltan canciones que ya estaban; los cartones impresos dejarán de valer:', quitadas.join(', '));
  guarda('ediciones', ed);
  const out = [];
  for (const c of canciones) {
    const D = dz[c.k], A = ap[c.k], E = le[c.k], F = fr[c.k] || {};
    if (!D && !A) continue;
    const o = { t: c.t, a: c.ar, y: c.a, l: c.id };
    if (ed[c.k]) o.n = ed[c.k];              // edición de la lista en que se añadió
    if (D) o.d = D.id;
    if (A) { o.i = F.i || A.id; o.u = (F.u || A.u).replace('https://audio-ssl.itunes.apple.com/itunes-assets/', ''); }
    if (E) o.e = Math.round(E.e);
    if (F.f) o.f = F.f; else if (E && !(E.t || E.r >= 0.7)) o.f = 'a'; else o.f = 'd';                      // fuente preferida: 'a' Apple, 'd' Deezer
    if (F.sa) o.sa = F.sa;                   // segundo del fragmento de Apple donde entra lo reconocible
    if (F.sd || E?.sd >= 1) o.sd = F.sd || E.sd;                   // lo mismo en el de Deezer
    out.push(o);
  }
  // Cambia solo si cambian las canciones o su orden, que es lo que altera los cartones.
  const version = createHash('sha1').update(JSON.stringify(out.map(o => [o.t, o.a, o.y, o.l]))).digest('hex').slice(0, 6);
  writeFileSync(join(AQUI, '..', 'app', 'catalogo.js'),
    `// Generado por herramientas/actualizar.mjs: no editar a mano.\nwindow.VERSION = '${version}';\nwindow.EDICION = ${edicion};\n` + 'window.CATALOGO = [\n' + out.map(o => JSON.stringify(o)).join(',\n') + '\n];\n');
  console.log(`catalogo.js: ${out.length} canciones`);
}

const fases = {
  deezer: () => fase('deezer', 5, 550, deezer),
  apple: () => fase('apple', 1, 1500, apple),
  letras: () => fase('letras', 10, 50, letras),
  montar
};
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const f = process.argv[2];
  if (f) await fases[f]();
  else { await Promise.all([fases.deezer().then(fases.letras), fases.apple()]); montar(); }
}
