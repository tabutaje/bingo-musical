'use strict';
{
const $ = id => document.getElementById(id);
const B = window.Bingo, CAT = window.CATALOGO, VERSION = window.VERSION, EDICION = window.EDICION ?? 0;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const guarda = (k, v) => { try { localStorage.setItem('bm.' + k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };
const lee = (k, def) => { try { return JSON.parse(localStorage.getItem('bm.' + k)) ?? def; } catch { return def; } };
const color = c => `--c:var(--d${B.decada(c.y)})`;
const bonito = cod => cod.slice(0, 3) + '-' + cod.slice(3);
const FRAGMENTO = 30; // duración de los fragmentos oficiales de Apple Music y Deezer

/* ---------- Vistas ---------- */
function ver(v) {
  for (const x of document.querySelectorAll('.vista')) x.hidden = x.id !== 'v-' + v;
  scrollTo(0, 0);
  if (v === 'inicio') { $('b-reanudar').hidden = !anterior(); if (location.hash) history.replaceState(null, '', location.pathname); }
}
document.querySelectorAll('[data-ir]').forEach(b => b.onclick = () => ver(b.dataset.ir));

function confirmar(texto, si) {
  $('t-confirmar').textContent = texto; $('b-si').textContent = si;
  const d = $('d-confirmar'); d.returnValue = 'no'; d.showModal();
  return new Promise(ok => d.onclose = () => ok(d.returnValue === 'si'));
}

/* ---------- Ajustes ---------- */
const O = Object.assign({ decadas: 127, idioma: 0, tamano: 1, segundos: 20, ritmo: 8, revelar: 'ya', voz: 0, quien: 'dora', fuente: 'auto', marca: 'ficha', adelanto: 2, juegan: 8 }, lee('ajustes'));
// Los ajustes guardados antes de que el título saliera siempre pasan al nuevo valor por defecto.
if (!(O.v >= 2)) O.revelar = 'ya';
if (!(O.v >= 3)) { O.v = 3; O.voz = 0; } // los anuncios pasan a estar apagados si no se piden
function segmento(id, clave, opciones, alCambiar) {
  const pinta = () => $(id).innerHTML = opciones.map(([v, t], i) => `<button type="button" data-i="${i}" aria-pressed="${O[clave] === v}">${t}</button>`).join('');
  $(id).onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    O[clave] = opciones[b.dataset.i][0]; guarda('ajustes', O); pinta(); $(id).children[b.dataset.i].focus(); alCambiar?.();
  };
  pinta();
}
const nombreDecada = d => `Los ${d < 2000 ? d - 1900 : d}`;
function pintaDecadas() {
  $('o-decadas').innerHTML = B.DECADAS.map((d, i) => `<button type="button" data-i="${i}" style="--c:var(--d${d})" aria-pressed="${!!(O.decadas >> i & 1)}">${nombreDecada(d)}</button>`).join('');
}
$('o-decadas').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  O.decadas ^= 1 << b.dataset.i; guarda('ajustes', O); pintaDecadas(); $('o-decadas').children[b.dataset.i].focus(); resumen();
};
let modo = 'jugar';      // jugar | imprimir
let impresos = null;     // partida de unos cartones ya impresos, si se ha escrito su código
const descripcion = p => {
  const d = B.DECADAS.filter((_, i) => p.decadas >> i & 1);
  return `${B.bombo(CAT, p).length} canciones ${['', 'en español ', 'internacionales '][p.idioma]}de ${d.length === 7 ? 'todas las décadas' : d.map(x => nombreDecada(x).replace('Los', 'los')).join(', ').replace(/, ([^,]*)$/, ' y $1')}`;
};
function resumen() {
  const q = impresos || { ...O, edicion: EDICION };
  const hay = B.candidatas(CAT, q.decadas, q.idioma, q.edicion).length, n = Math.min(hay, B.TAMANOS[q.tamano]), vale = hay >= B.MINIMO;
  const seg = O.segundos + (O.ritmo || 10) + 2 + (conVoz() ? 5 : 0), minutos = k => Math.round(k * seg / 60);
  const bingo = impresos ? Math.min(B.estimadas(n), meta(n)) : B.estimadas(n);
  $('b-crear').disabled = !vale;
  const cuantas = B.DECADAS.filter((_, i) => q.decadas >> i & 1).length;
  $('t-decadas').textContent = cuantas > 4 ? 'Cada cartón lleva como mucho 3 canciones de la misma década.'
    : cuantas > 1 ? 'Con menos de 5 décadas, cada cartón lleva más de 3 canciones de alguna, repartidas por igual.' : '';
  $('t-tamano').textContent = `Con 10 cartones, el bingo suele llegar tras unas ${B.estimadas(n)} canciones.`;
  $('b-crear').textContent = modo === 'imprimir' ? 'Imprimir' : impresos ? 'Empezar con estos cartones' : 'Crear partida';
  $('t-resumen').textContent = vale && modo === 'imprimir' ? `Cada cartón lleva 15 de ${n} canciones, elegidas al azar entre ${hay}.`
    : impresos ? `Partida ${bonito(impresos.codigo)}: ${descripcion(impresos)}. Unos ${minutos(bingo)} minutos hasta el bingo.`
    : vale
    ? `${n} canciones al azar de ${hay} posibles. Unos ${minutos(bingo)} minutos de juego.`
    : `Solo hay ${hay} canciones con estos filtros y hacen falta ${B.MINIMO}. Añade otra década o cambia el idioma.`;
  $('o-cuantos').hidden = !O.adelanto;
  $('t-adelanto').textContent = O.adelanto ? `Hacia la canción ${bingo} de ${n}, más o menos. Suenan las mismas canciones y el orden sigue siendo distinto cada vez, pero elegido para que algún cartón se complete antes.`
    : `Orden totalmente al azar. El bingo suele llegar tras unas ${bingo} canciones de ${n}.`;
  $('t-voz').textContent = O.voz && O.revelar !== 'ya' ? 'No se anunciarán, para no desvelar la canción. Para oírlas, pon el título en pantalla «Desde el inicio».'
    : O.voz ? 'Antes de sonar se dice el título, el artista y el año, como quien canta los números.' : '';
  $('o-voces').hidden = !conVoz();
  $('t-fuente').textContent = O.fuente === 'auto'
    ? 'Fragmentos oficiales de Apple Music y Deezer. No necesitas cuenta, solo internet.'
    : 'La app elige la canción y te dice en qué minuto está el estribillo; tú la pones en Spotify, Apple Music, YouTube Music o Deezer.';
}
segmento('o-idioma', 'idioma', [[0, 'Todas'], [1, 'En español'], [2, 'Internacionales']], resumen);
segmento('o-tamano', 'tamano', [[0, 'Corta'], [1, 'Normal'], [2, 'Larga']], resumen);
// Parte de las canciones que suena hasta el primer bingo con unos cartones ya impresos
const meta = n => Math.round(n * [1, 0.78, 0.67, 0.53][O.adelanto]);
const numero = (id, x) => Math.max(1, Math.min(200, Math.floor(+$(id).value) || x));
segmento('o-adelanto', 'adelanto', [[0, 'Al azar'], [1, 'Un poco antes'], [2, 'Antes'], [3, 'Mucho antes']], resumen);
segmento('o-segundos', 'segundos', [[10, '10 s'], [15, '15 s'], [20, '20 s'], [30, '30 s']], resumen);
segmento('o-ritmo', 'ritmo', [[5, 'Sola, 5 s'], [8, 'Sola, 8 s'], [15, 'Sola, 15 s'], [0, 'La paso yo']], resumen);
segmento('o-revelar', 'revelar', [['ya', 'Desde el inicio'], ['fin', 'Al acabar'], ['no', 'Si lo pido']], resumen);
segmento('o-voz', 'voz', [[1, 'Sí'], [0, 'No']], resumen);
segmento('o-quien', 'quien', [['dora', 'Dora'], ['david', 'David']], () => escucha());
segmento('o-fuente', 'fuente', [['auto', 'Automática'], ['app', 'Con mi app']], resumen);

/* ---------- Sonido ---------- */
const audio = $('audio'), locutor = $('locutor');
// WAV generado al vuelo: melodía de prueba, o silencio para que el móvil autorice el audio.
function wav(notas) {
  const f = 22050, seg = notas.length ? notas.length * 0.2 + 0.5 : 0.05, n = Math.floor(f * seg), v = new DataView(new ArrayBuffer(44 + n * 2));
  const txt = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  txt(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); txt(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, f, true); v.setUint32(28, f * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); txt(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    let s = 0; const t = i / f;
    notas.forEach((h, k) => { const u = t - k * 0.2; if (u > 0) s += Math.sin(2 * Math.PI * h * u) * Math.exp(-u * 5) * Math.min(1, u * 200); });
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s * 0.4)) * 32767, true);
  }
  return URL.createObjectURL(new Blob([v], { type: 'audio/wav' }));
}
$('b-altavoz').onclick = () => { audio.volume = 1; audio.src = wav([523, 659, 784, 1047, 784, 1047]); audio.play().catch(() => {}); };
let autorizado = false;
const autoriza = () => { if (autorizado) return; autorizado = true; for (const x of [audio, locutor]) { x.src = wav([]); x.play().catch(() => {}); } };

let njsonp = 0;
const jsonp = url => new Promise((ok, mal) => {
  const cb = '_bm' + (++njsonp), s = document.createElement('script');
  const fin = () => { delete window[cb]; s.remove(); clearTimeout(t); };
  const t = setTimeout(() => { fin(); window[cb] = () => {}; mal(Error('tiempo')); }, 8000);
  window[cb] = d => { fin(); ok(d); };
  s.onerror = () => { fin(); mal(Error('red')); };
  s.src = url + (url.includes('?') ? '&' : '?') + 'callback=' + cb;
  document.head.append(s);
});
const APPLE = 'https://audio-ssl.itunes.apple.com/itunes-assets/';
async function direccion(c, f) {
  if (f === 'a') return APPLE + c.u;
  const r = await jsonp(`https://api.deezer.com/track/${c.d}?output=jsonp`);
  if (!r.preview) throw Error('sin fragmento');
  return r.preview;
}
const fuentes = c => { const f = [c.u && 'a', c.d && 'd'].filter(Boolean); return c.f === 'd' ? f.reverse() : f; };
// Segundo del fragmento por el que empezar para que entre lo reconocible
const entrada = (c, f) => Math.max(0, Math.min((f === 'a' ? c.sa : c.sd) || 0, FRAGMENTO - O.segundos));

const listas = new Map(); // canción+fuente -> dirección ya resuelta
function prepara(i) {
  const c = CAT[i], f = fuentes(c)[0], k = i + f;
  if (!listas.has(k)) {
    const p = direccion(c, f).then(u => { const a = new Audio(); a.preload = 'auto'; a.src = u; return u; });
    p.catch(() => listas.delete(k)); listas.set(k, p);
  }
}

/* ---------- Voz ---------- */
// Los anuncios (título, artista y año) están grabados en voces/ con herramientas/voces.py. Si falta uno o no carga, lo lee la voz del aparato.
const conVoz = () => !!O.voz && O.revelar === 'ya'; // si el título está oculto, no se chiva
// Nombre del archivo de cada canción: la misma cuenta que hace clave() en herramientas/voces.py.
function clave(c) {
  let h = 0x811c9dc5;
  for (const x of `${c.t}|${c.a}|${c.y}`.split('')) for (const b of [x.charCodeAt() & 255, x.charCodeAt() >> 8]) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}
const grabacion = c => `voces/${O.quien}/${clave(c)}.mp3`;
// Pone la grabación. Devuelve false si no ha llegado a sonar.
let finLocutor = null; // da por terminada la que esté puesta
const pon = c => new Promise(ok => {
  let sonado = false; const fin = finLocutor = () => { clearTimeout(r); finLocutor = null; locutor.onplaying = locutor.onended = locutor.onpause = locutor.onerror = null; ok(sonado); };
  let r = setTimeout(() => { fin(); locutor.pause(); }, 4000);
  locutor.src = grabacion(c);
  locutor.onplaying = () => { sonado = true; clearTimeout(r); r = setTimeout(fin, 15000); };
  locutor.onended = locutor.onpause = locutor.onerror = fin;
  locutor.play().catch(fin);
});
// Acaba siempre, aunque la voz falle: la música nunca se queda esperando.
async function anuncia(c) {
  const t = turno;
  if (!await pon(c) && t === turno) await leeAparato(c);
}

// La voz del aparato, de reserva
const hayVoz = 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;
const LENGUA = 'es-ES'; // el juego es en español: también se leen así los títulos en otros idiomas
const enEspanol = () => speechSynthesis.getVoices().filter(v => /^es\b|^es_/i.test(v.lang));
if (hayVoz) speechSynthesis.getVoices(); // algunos navegadores tardan en cargarlas: se piden ya
// Voces con las que intentarlo, por orden: dos de las que suenan naturales y una del propio aparato, que no falla sin internet.
function voces() {
  const todas = enEspanol(), puntos = v => (v.lang.replace('_', '-') === LENGUA) * 2 + !/multilingual/i.test(v.name);
  const buenas = todas.filter(v => /natural|google|premium|enhanced|mejorada/i.test(v.name)).sort((a, b) => puntos(b) - puntos(a));
  const lista = [...buenas.slice(0, 2), todas.find(v => v.localService)].filter((v, i, a) => v && a.indexOf(v) === i);
  return (lista.length ? lista : [null]).map(voz => ({ voz, lang: voz?.lang || LENGUA }));
}
// Sin los signos y añadidos que una voz leería mal: «(Remix)», «&», «AC/DC», títulos en mayúsculas…
function legible(s, titulo) {
  s = s.replace(/(?!^)\s*\([^)]*\)/g, '').replace(/<3|[()"*]/g, '').replace(/\bPt\. /, 'Part ').replace(/\//g, ' ').replace(/&/g, 'y').trim();
  return titulo && s.length > 3 && !/[\p{Ll}.]/u.test(s) ? s.toLowerCase() : s;
}
let diciendo = null; // se guarda porque Chrome olvida avisar del final si nadie la retiene
// Corta lo que se esté diciendo. Se apunta cuándo: Chrome y Edge pierden sin avisar lo que se pide justo después de cortar.
let cortado = -1e9;
function corta() { if (speechSynthesis.speaking || speechSynthesis.pending) { cortado = performance.now(); speechSynthesis.cancel(); } }
// Dice una frase. Devuelve '' si ha ido bien, 'muda' si la voz no responde o el error que dé.
async function di(texto, { voz, lang }) {
  const t = turno, falta = cortado + 250 - performance.now();
  if (falta > 0) { await new Promise(ok => setTimeout(ok, falta)); if (t !== turno) return 'interrupted'; }
  return new Promise(ok => {
    const u = diciendo = new SpeechSynthesisUtterance(texto); u.lang = lang; if (voz) u.voice = voz; u.rate = 0.95;
    const fin = e => { clearTimeout(r); ok(e); }; let r = setTimeout(fin, 3000, 'muda');
    u.onstart = () => { clearTimeout(r); r = setTimeout(fin, 10000, 'muda'); };
    u.onend = () => fin(''); u.onerror = e => fin(e.error || 'error');
    speechSynthesis.resume(); // por si el navegador se había quedado en pausa
    speechSynthesis.speak(u);
  });
}
async function leeAparato(c) {
  if (!hayVoz) return;
  const t = turno;
  for (const texto of [legible(c.t, true), legible(c.a), String(c.y)]) for (const v of voces()) {
    const e = await di(texto, v);
    if (t !== turno) return;
    if (e === 'muda') return corta();
    if (!e) break;
  }
}

// Prueba la voz elegida con una canción al azar.
async function escucha() {
  calla(); const t = turno, dice = x => $('t-voces').textContent = x, c = CAT[Math.floor(Math.random() * CAT.length)];
  dice(`Suena: ${c.t}, ${c.a}, ${c.y}`);
  const bien = await pon(c); if (t !== turno) return;
  if (!bien) dice('No se ha podido cargar la voz. Revisa la conexión a internet y pulsa Escuchar.');
}
$('b-voz').onclick = escucha;

/* ---------- Presentador ---------- */
let P = null;            // { codigo, orden, pos, visto, cat }
// Si la lista de canciones ha cambiado, una partida guardada ya no vale.
function anterior() { const p = lee('partida'); return p?.cat === VERSION ? p : null; }
let fase = 'parado';     // parado | anuncio | cargando | sonando | pausa | espera | fin
let pendiente = false;   // en pausa antes de que llegue a sonar: al seguir se empieza esta misma canción
let turno = 0, desde = 0, usa = 0, reloj = 0, quedan = 0;
const actual = () => P && P.pos >= 0 ? CAT[P.orden[P.pos]] : null;
const sonadas = () => P.orden.slice(0, P.pos + 1);

function abrePartida(p) {
  P = p; if (P.pos >= 0 && O.revelar === 'ya') P.visto = true;
  guarda('partida', P); fase = 'parado';
  $('t-codigo').textContent = bonito(P.codigo);
  ver('partida'); pinta(); if (P.orden[P.pos + 1] !== undefined && O.fuente === 'auto') prepara(P.orden[P.pos + 1]);
}
function preparar(m) {
  modo = m; impresos = null; $('i-impresos').value = ''; $('t-impresos').textContent = '';
  const u = lee('impresa'), hay = u && B.descifra(u.codigo)?.edicion <= EDICION;
  $('b-ultimos').hidden = $('b-mas').hidden = !hay;
  if (hay) { $('b-ultimos').textContent = `Usar los últimos (${bonito(u.codigo)})`; $('b-mas').textContent = `Añadir más a los de ${bonito(u.codigo)}`; }
  $('v-preparar').dataset.modo = m; delete $('v-preparar').dataset.impresos;
  $('t-preparar').textContent = m === 'jugar' ? 'Prepara la partida' : 'Imprime cartones';
  pintaDecadas(); resumen(); ver('preparar');
}
$('b-presentar').onclick = () => preparar('jugar');
$('b-solo-imprimir').onclick = () => preparar('imprimir');
$('i-impresos').oninput = () => {
  const v = $('i-impresos').value.replace(/[^0-9a-z]/gi, ''), p = v.length === 7 ? B.descifra(v) : null;
  impresos = p && p.edicion <= EDICION && B.bombo(CAT, p).length >= 15 ? p : null;
  $('t-impresos').textContent = impresos ? 'Código correcto. Las canciones serán las de esos cartones.'
    : v.length < 7 ? '' : p?.edicion > EDICION ? 'Esos cartones usan una lista de canciones más nueva. Recarga la página y vuelve a escribirlo.'
    : 'Ese código no existe. Está en la parte de arriba de cada cartón, junto a «Partida».';
  if (impresos) { const u = lee('impresa'); $('i-hay').value = u?.codigo === impresos.codigo ? u.n : lee('hay')?.[impresos.codigo] || 50; $('i-juegan').value = O.juegan; }
  $('v-preparar').toggleAttribute('data-impresos', !!impresos); resumen();
};
$('b-ultimos').onclick = () => { $('i-impresos').value = bonito(lee('impresa').codigo); $('i-impresos').oninput(); };
const codigoNuevo = () => B.codifica({ semilla: Math.floor(B.azarReal() * 2 ** 20), decadas: O.decadas, idioma: O.idioma, tamano: O.tamano, edicion: EDICION });
function imprimeSolo(codigo, desde) {
  const n = imprime(codigo, desde, $('i-cuantos-solo'));
  preparar('imprimir');
  $('t-resumen').textContent = `Listo: cartones ${desde} a ${desde + n - 1} con el código ${bonito(codigo)}. Para jugar con ellos, pulsa «Presentar una partida» y escríbelo.`;
}
$('b-mas').onclick = () => { const u = lee('impresa'); imprimeSolo(u.codigo, u.n + 1); };
$('b-crear').onclick = async () => {
  if (modo === 'imprimir') return imprimeSolo(codigoNuevo(), 1);
  if (anterior()?.pos >= 0 && !await confirmar('Hay una partida empezada. Si empiezas otra, se pierde lo que lleva jugado.', 'Empezar otra')) return;
  const codigo = impresos?.codigo ?? codigoNuevo(), repartidos = !!impresos;
  const p = B.descifra(codigo), canciones = B.bombo(CAT, p);
  let orden = B.baraja(canciones);
  if (repartidos && O.adelanto) {
    const juegan = numero('i-juegan', 8), hay = Math.max(juegan, numero('i-hay', 50));
    O.juegan = juegan; guarda('ajustes', O); guarda('hay', { [codigo]: hay });
    orden = B.ordena(canciones, Array.from({ length: hay }, (_, k) => B.carton(CAT, p, k + 1)), juegan, meta(canciones.length)).orden;
  }
  abrePartida({ codigo, orden, pos: -1, visto: false, cat: VERSION });
  if (!repartidos) abreCartones();
};
$('b-reanudar').onclick = () => abrePartida(anterior());
$('b-salir').onclick = async () => { pausa(); if (P.pos < 0 || await confirmar('La partida queda guardada: podrás seguirla desde la portada.', 'Salir')) { calla(); ver('inicio'); } };

function calla() { turno++; clearInterval(reloj); audio.pause(); finLocutor?.(); locutor.pause(); if (hayVoz) corta(); }
// Mientras se anuncia, el fragmento se va cargando para que entre justo después.
async function suena(cual = 0, anuncio = conVoz()) {
  calla(); const t = turno, c = actual(), F = fuentes(c);
  usa = cual % F.length; pendiente = false; fase = anuncio ? 'anuncio' : 'cargando'; aviso(''); aro(0); pinta(); despierto();
  const dicho = anuncio && anuncia(c).then(() => { if (t === turno && fase === 'anuncio') { fase = 'cargando'; botones(); } });
  for (let k = 0; k < F.length; k++) {
    const f = F[(usa + k) % F.length], clave = P.orden[P.pos] + f;
    try {
      const u = await (listas.get(clave) || direccion(c, f));
      if (t !== turno) return;
      await carga(u, t);
      if (t !== turno) return;
      desde = entrada(c, f); if (desde) audio.currentTime = desde;
      await dicho; if (t !== turno) return;
      audio.volume = 1; await audio.play();
      if (t !== turno) return;
      usa = (usa + k) % F.length; fase = 'sonando';
      guarda('partida', P); pinta(); despierto();
      const sig = P.orden[P.pos + 1]; if (sig !== undefined) { prepara(sig); if (conVoz()) fetch(grabacion(CAT[sig])).catch(() => {}); }
      return;
    } catch (e) {
      if (t !== turno) return;
      listas.delete(clave);
      if (e.name === 'NotAllowedError') { fase = 'pausa'; aviso('Pulsa Reproducir para que el navegador permita el sonido.'); return pinta(); }
    }
  }
  fase = 'parado';
  aviso(navigator.onLine === false ? 'No hay conexión a internet. Cuando vuelva, pulsa Repetir.' : 'No se ha podido cargar esta canción. Prueba Repetir o pasa a la siguiente.');
  pinta();
}
const carga = (u, t) => new Promise((ok, mal) => {
  const fin = f => { clearTimeout(r); audio.onloadedmetadata = audio.onerror = null; f(); };
  const r = setTimeout(() => fin(() => mal(Error('tiempo'))), 12000);
  audio.onloadedmetadata = () => fin(ok);
  audio.onerror = () => fin(() => mal(Error('audio')));
  audio.src = u; audio.load();
});
function siguiente() {
  if (P.pos + 1 >= P.orden.length) { calla(); fase = 'fin'; return pinta(); }
  P.pos++; P.visto = O.fuente === 'app' || O.revelar === 'ya'; guarda('partida', P);
  if (O.fuente === 'app') { calla(); fase = 'parado'; aro(0); pinta(); if (conVoz()) anuncia(actual()); } else suena();
}
function acaba() {
  calla(); if (O.revelar === 'fin') { P.visto = true; guarda('partida', P); }
  fase = 'parado'; aro(100);
  if (O.ritmo && P.pos + 1 < P.orden.length) cuenta(O.ritmo); else pinta();
}
function cuenta(s) {
  clearInterval(reloj); quedan = s; fase = 'espera'; pinta();
  reloj = setInterval(() => { if (--quedan <= 0) { clearInterval(reloj); siguiente(); } else botones(); }, 1000);
}
function pausa() {
  if (fase === 'sonando') { audio.pause(); fase = 'pausa'; }
  else if (fase === 'espera') { clearInterval(reloj); fase = 'parado'; }
  else if (fase === 'anuncio' || fase === 'cargando') { calla(); fase = 'pausa'; pendiente = true; }
  pinta();
}
function pulsa() {
  autoriza();
  if (['anuncio', 'cargando', 'sonando', 'espera'].includes(fase)) return pausa();
  if (fase === 'pausa' && pendiente) return suena(usa);
  if (fase === 'pausa') return audio.play().then(() => { fase = 'sonando'; aviso(''); pinta(); }).catch(() => {});
  siguiente();
}
audio.ontimeupdate = () => {
  if (fase !== 'sonando') return;
  const x = audio.currentTime - desde; aro(100 * x / O.segundos);
  if (x > O.segundos - 0.6) audio.volume = Math.max(0.05, Math.min(1, (O.segundos - x) / 0.6)); // cierre suave
  if (x >= O.segundos) acaba();
};
audio.onended = () => { if (fase === 'sonando') acaba(); };
const aro = v => { $('aro').style.strokeDasharray = `${Math.max(0, Math.min(100, v))} 100`; };
const aviso = t => $('aviso').textContent = $('m-aviso').textContent = t;

function botones() {
  const app = O.fuente === 'app', c = actual(), hay = !!c && fase !== 'fin';
  $('b-play').hidden = app && P.pos >= 0;
  $('b-play').textContent = { anuncio: 'Pausa', sonando: 'Pausa', cargando: 'Cargando…', espera: `Pausa (${quedan} s)`, pausa: 'Reproducir', fin: 'Fin' }[fase] || (P.pos < 0 ? 'Empezar' : P.pos + 1 >= P.orden.length ? 'Fin' : 'Continuar');
  $('b-play').disabled = fase === 'fin' || (fase === 'parado' && P.pos + 1 >= P.orden.length);
  $('b-sig').hidden = P.pos < 0; $('b-sig').disabled = P.pos + 1 >= P.orden.length;
  $('b-rep').hidden = $('b-otro').hidden = !hay || app;
  $('b-otro').disabled = !hay || fuentes(c).length < 2;
  $('b-rev').hidden = !hay || P.visto;
  for (const x of ['play', 'sig']) { const a = $('b-' + x), m = $('m-' + x); m.hidden = a.hidden; m.disabled = a.disabled; m.textContent = a.textContent; }
}
function busqueda(c) { return encodeURIComponent(`${c.t} ${c.a}`.replace(/[&,]/g, ' ')); }
function pinta() {
  const c = actual();
  $('t-num').textContent = P.pos < 0 ? '♪' : P.pos + 1; $('t-de').textContent = `de ${P.orden.length}`;
  $('disco').classList.toggle('gira', fase === 'sonando');
  $('cartel').innerHTML = fase === 'fin' ? '<p class="duda">Han sonado todas las canciones</p>'
    : !c ? '<p class="duda">Reparte los cartones y dale a Empezar</p>'
    : P.visto ? `<p class="titulo">${esc(c.t)}</p><p class="quien">${esc(c.a)}, ${c.y}</p>`
    : '<p class="duda">¿Qué canción es?</p>';
  $('m-tema').textContent = fase === 'fin' ? 'Han sonado todas las canciones' : !c ? 'Aún no ha empezado' : `${P.pos + 1}. ${P.visto ? c.t : '¿Qué canción es?'}`;
  $('m-quien').textContent = c && P.visto && fase !== 'fin' ? `${c.a}, ${c.y}` : '';
  const q = c && busqueda(c), min = c?.e && `${Math.floor(c.e / 60)}:${String(c.e % 60).padStart(2, '0')}`;
  $('enlaces').innerHTML = c && P.visto && fase !== 'fin' ? `${O.fuente === 'app' ? `<p>${min ? `El estribillo entra sobre el minuto <b>${min}</b>. ` : ''}Ponla en:</p>` : ''}
    <a target="_blank" rel="noopener" href="https://open.spotify.com/search/${q}">Spotify</a>
    <a target="_blank" rel="noopener" href="${c.i ? 'https://music.apple.com/es/song/' + c.i : 'https://music.apple.com/es/search?term=' + q}">Apple Music</a>
    <a target="_blank" rel="noopener" href="https://music.youtube.com/search?q=${q}">YouTube Music</a>
    <a target="_blank" rel="noopener" href="${c.d ? 'https://www.deezer.com/track/' + c.d : 'https://www.deezer.com/search/' + q}">Deezer</a>` : '';
  botones(); if ($('d-jugadores').open) pintaJugadores();
  const v = sonadas().slice(0, P.visto ? undefined : -1).map((i, n) => {
    const x = CAT[i]; return `<li style="${color(x)}"><span class="n">${n + 1}</span><span><b>${esc(x.t)}</b><small>${esc(x.a)}</small></span><small>${x.y}</small></li>`;
  }).reverse();
  $('t-sonadas').textContent = P.pos < 0 ? '' : `(${P.pos + 1})`;
  $('lista').innerHTML = v.join('') || '<li class="vacio">Aquí irán apareciendo las canciones.</li>';
  if ('mediaSession' in navigator && typeof MediaMetadata !== 'undefined') // en la pantalla de bloqueo no se chiva el título
    navigator.mediaSession.metadata = new MediaMetadata({ title: P.pos < 0 ? 'Bingo Musical' : `Canción ${P.pos + 1}`, artist: 'Bingo Musical' });
}
$('b-play').onclick = $('m-play').onclick = pulsa;
$('b-sig').onclick = $('m-sig').onclick = () => { autoriza(); siguiente(); };
$('b-rep').onclick = () => { autoriza(); suena(usa); };
$('b-otro').onclick = () => { autoriza(); suena(usa + 1, false); };
$('b-rev').onclick = () => { P.visto = true; guarda('partida', P); pinta(); };
if ('mediaSession' in navigator) for (const [a, f] of [['play', pulsa], ['pause', pausa], ['nexttrack', siguiente]])
  try { navigator.mediaSession.setActionHandler(a, () => P && f()); } catch { /* no disponible */ }
addEventListener('keydown', e => {
  if ($('v-partida').hidden && ($('v-carton').hidden || !J?.presenta) || document.querySelector('dialog[open]') || /INPUT|BUTTON|A/.test(e.target.tagName) && e.key === ' ' || e.repeat) return;
  if (e.key === ' ') { e.preventDefault(); if (!$('b-play').hidden && !$('b-play').disabled) pulsa(); }
  if (e.key === 'ArrowRight' && P.pos >= 0 && !$('b-sig').disabled) siguiente();
});
let vela = null;
async function despierto() { try { if (!vela || vela.released) vela = await navigator.wakeLock.request('screen'); } catch { /* solo en https o localhost */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && fase === 'sonando') despierto(); });

/* ---------- Cartones ---------- */
// modo: 'juega' (botones), 'comprueba' (con las sonadas) o 'papel'
function htmlCarton(lineas, modo, marcas) {
  return `<div class="rotulos" aria-hidden="true"><span>Línea 1</span><span>Línea 2</span><span>Línea 3</span></div><div class="carton">${lineas.map((l, f) => l.map(i => {
    const c = CAT[i], dentro = `<span class="t">${esc(c.t)}</span><span class="a">${esc(c.a)}</span><span class="y">${c.y}</span>`;
    return modo === 'juega' ? `<button type="button" class="tira" data-s="${i}" aria-pressed="${marcas.has(i)}" style="${color(c)}">${dentro}</button>`
      : `<div class="tira ${modo === 'comprueba' ? marcas.has(i) ? 'suena' : 'falta' : ''}" style="${color(c)}">${dentro}</div>`;
  }).join('')).join('')}</div>`;
}
const local = /^(localhost|127\.|\[::1\])/.test(location.hostname);
async function base() {
  if (location.protocol === 'file:') return null;
  if (!local) return location.origin + location.pathname;
  try { return (await (await fetch('api/info')).json()).url; } catch { return null; }
}
let enlace = '';
function dibujaQR(id, texto) { const q = qrcode(0, 'M'); q.addData(texto); q.make(); $(id).innerHTML = q.createSvgTag({ cellSize: 6, margin: 24, scalable: true }); }
async function abreCartones() {
  $('d-cartones').showModal();
  const b = await base(); $('b-copiar').hidden = !b; $('b-copiar').textContent = navigator.share ? 'Enviar enlace' : 'Copiar enlace';
  if (!b) { $('qr').innerHTML = ''; $('t-qr').textContent = 'Para repartir cartones por QR, abre el juego con «Iniciar Bingo» y conéctate a la wifi.'; return; }
  enlace = `${b}#j=${P.codigo}`;
  dibujaQR('qr', enlace);
  $('t-qr').textContent = `Escanead el código con la cámara${local ? ', conectados a esta misma wifi' : ''}. Cada móvil recibe un cartón distinto y puede añadir más. También vale entrar en ${b} y escribir ${bonito(P.codigo)}.`;
}
$('b-cartones').onclick = abreCartones;
$('b-copiar').onclick = async () => {
  if (navigator.share) return navigator.share({ title: 'Bingo Musical', text: 'Tu cartón para el Bingo Musical', url: enlace }).catch(() => {});
  try { await navigator.clipboard.writeText(enlace); $('b-copiar').textContent = 'Enlace copiado'; } catch { $('t-qr').textContent = enlace; }
};
// En móviles y tabletas la ventana de impresión no siempre existe (nunca en la web abierta como app): se da un PDF.
const enMovil = () => navigator.standalone === true || matchMedia('(pointer: coarse)').matches;
let pdf = null, urlPDF = '';
function preparaPDF(codigo, desde, n, p) {
  const css = getComputedStyle(document.documentElement);
  const datos = cartonesPDF(Array.from({ length: n }, (_, k) => ({ codigo: bonito(codigo), num: desde + k,
    lineas: B.carton(CAT, p, desde + k).map(l => l.map(i => ({ ...CAT[i], color: css.getPropertyValue('--d' + B.decada(CAT[i].y)).trim() }))) })));
  pdf = new File([datos], `Bingo Musical ${bonito(codigo)} cartones ${desde}-${desde + n - 1}.pdf`, { type: 'application/pdf' });
  URL.revokeObjectURL(urlPDF); urlPDF = URL.createObjectURL(pdf);
  $('b-guardar').href = urlPDF; $('b-guardar').download = pdf.name;
  const folios = Math.ceil(n / 4), comparte = !!navigator.canShare?.({ files: [pdf] });
  $('b-compartir').hidden = !comparte;
  $('t-pdf').textContent = `${n} ${n > 1 ? 'cartones' : 'cartón'} en ${folios} ${folios > 1 ? 'folios' : 'folio'} A4. Código: ${bonito(codigo)}.`;
  $('n-pdf').textContent = (comparte ? 'Pulsa «Imprimir o enviar» y elige «Imprimir» o la app de tu impresora. Si no aparece, guarda el PDF y ábrelo para imprimirlo.' : 'Guarda el PDF, ábrelo e imprímelo desde ahí.') + ' También puedes enviártelo e imprimirlo desde un ordenador.';
  $('d-pdf').showModal();
}
$('b-compartir').onclick = () => navigator.share({ files: [pdf] }).catch(e => { if (e.name !== 'AbortError') $('n-pdf').textContent = 'Este móvil no ha podido abrir el menú. Pulsa «Guardar PDF» y ábrelo para imprimirlo.'; });

// Imprime n cartones de una partida a partir del número dado y recuerda hasta cuál se ha llegado.
function imprime(codigo, desde, campo) {
  const n = Math.max(1, Math.min(200, Math.floor(+campo.value) || 10)), p = B.descifra(codigo), u = lee('impresa'); campo.value = n;
  guarda('impresa', { codigo, n: Math.max(desde + n - 1, u?.codigo === codigo ? u.n : 0) });
  if (enMovil()) { preparaPDF(codigo, desde, n, p); return n; }
  const hojas = Array.from({ length: n }, (_, k) => `<section class="hoja"><header><b>Bingo Musical</b><span>Partida ${bonito(codigo)}</span><b>Cartón ${desde + k}</b></header>${htmlCarton(B.carton(CAT, p, desde + k), 'papel')}</section>`);
  let folios = ''; for (let k = 0; k < n; k += 4) folios += `<div class="pliego">${hojas.slice(k, k + 4).join('')}</div>`;
  $('impresion').innerHTML = folios;
  (document.fonts?.ready ?? Promise.resolve()).then(() => print());
  return n;
}
$('b-imprimir').onclick = () => imprime(P.codigo, 1, $('i-cuantos'));
$('mis-nums').onclick = e => { const b = e.target.closest('button'); if (b) { $('i-num').value = b.dataset.n; $('f-comprobar').requestSubmit(); } };
$('b-comprobar').onclick = $('m-comprobar').onclick = () => { pintaNums(); $('veredicto').textContent = ''; $('v-comprobado').innerHTML = ''; $('i-num').value = ''; if (['anuncio', 'cargando', 'sonando', 'espera'].includes(fase)) pausa(); $('d-comprobar').showModal(); $('i-num').focus(); };
$('f-comprobar').onsubmit = e => {
  e.preventDefault(); const n = Math.floor(+$('i-num').value); if (!(n > 0)) return;
  const l = B.carton(CAT, B.descifra(P.codigo), n), s = sonadas(), r = B.comprueba(l, s), k = r.completas.length, de = duenno(n);
  $('veredicto').className = k ? 'bien' : '';
  $('veredicto').textContent = r.bingo ? `¡Bingo correcto! Han sonado las 15 canciones del cartón ${n}${de && `, de ${de}`}.`
    : k ? `¡Línea correcta! Cartón ${n}${de && `, de ${de}`}: ${k > 1 ? 'líneas' : 'línea'} ${r.completas.join(' y ')}. Para el bingo ${r.faltan.length > 1 ? 'faltan' : 'falta'} ${r.faltan.length}.`
    : `Aún no hay línea en el cartón ${n}${de && `, de ${de}`}. Para el bingo faltan ${r.faltan.length}.`;
  if (!de && apuntados().length) $('veredicto').textContent += ' Ojo: este cartón no está en tu lista de jugadores.';
  $('v-comprobado').innerHTML = htmlCarton(l, 'comprueba', new Set(s));
};

/* ---------- Jugadores apuntados por quien presenta ---------- */
// Los móviles no avisan de qué cartón tienen (la web no lleva servidor): o se apunta el número, o quien
// presenta elige el cartón y lo da con un enlace que ya lo lleva puesto (#j=código&n=número).
const apuntados = () => { const l = lee('jugadores'); return l?.codigo === P.codigo ? l.lista : []; };
const apunta = lista => guarda('jugadores', { codigo: P.codigo, lista });
const todos = () => { const yo = mios(P.codigo); return [...apuntados(), ...(yo.length ? [{ nombre: 'Yo', c: yo, yo: 1 }] : [])]; };
const duenno = n => todos().find(j => j.c.includes(n))?.nombre || '';
const pintaNums = () => $('mis-nums').innerHTML = todos().flatMap(j => j.c.map(n => `<button type="button" class="boton claro" data-n="${n}">${j.yo ? 'Mi cartón' : esc(j.nombre)} ${n}</button>`)).join('');
let editando = -1, enlace2 = '';
const dice = (t, mal) => { $('t-jugador').textContent = t; $('t-jugador').classList.toggle('mal', !!mal); };
function pintaJugadores() {
  const l = todos(), s = sonadas(), p = B.descifra(P.codigo), n = l.reduce((x, j) => x + j.c.length, 0);
  $('t-cuantos').textContent = n ? `(${n} ${n > 1 ? 'cartones' : 'cartón'} en juego)` : '';
  $('l-jugadores').innerHTML = l.map((j, k) => `<li><span class="nombre">${esc(j.nombre)}</span>${j.c.map(x => {
    const r = B.comprueba(B.carton(CAT, p, x), s), m = r.completas.length;
    return `<button type="button" class="ficha-n ${r.bingo ? 'bingo' : m ? 'premio' : ''}" data-n="${x}" aria-label="Comprobar el cartón ${x}"><b>${x}</b><small>${r.bingo ? '¡Bingo!' : `${m ? m > 1 ? '2 líneas, ' : 'Línea, ' : ''}${r.faltan.length > 1 ? 'faltan' : 'falta'} ${r.faltan.length}`}</small></button>`;
  }).join('')}${j.yo ? '' : `<span class="cambios"><button type="button" class="volver" data-editar="${k}">Editar</button><button type="button" class="volver" data-quitar="${k}">Quitar</button></span>`}</li>`).join('')
    || '<li class="vacio">Todavía no hay nadie apuntado.</li>';
  $('b-vaciar').hidden = !apuntados().length;
}
function edita(k) {
  const j = apuntados()[k]; editando = j ? k : -1;
  $('i-nombre').value = j?.nombre || ''; $('i-nums').value = j ? j.c.join(', ') : '';
  $('b-apuntar').textContent = j ? 'Guardar' : 'Apuntar'; $('b-noeditar').hidden = !j; $('b-darqr').hidden = !!j;
}
// Añade los cartones a quien ya tenga ese nombre o, si se está editando, sustituye los suyos.
function anota(nombre, nums) {
  const l = apuntados(), k = editando >= 0 ? editando : l.findIndex(j => nombre && j.nombre.toLowerCase() === nombre.toLowerCase());
  const otro = nums.find(n => todos().some(j => j.c.includes(n) && j !== l[k] && !(k >= 0 && j.nombre === l[k].nombre)));
  if (otro) { dice(`El cartón ${otro} ya lo tiene ${duenno(otro)}.`, true); return ''; }
  if (k >= 0) l[k] = { nombre: (editando >= 0 && nombre) || l[k].nombre, c: editando >= 0 ? nums : [...new Set([...l[k].c, ...nums])] };
  else { let x = l.length + 1; while (l.some(j => j.nombre === `Jugador ${x}`)) x++; l.push({ nombre: nombre || `Jugador ${x}`, c: nums }); }
  const q = l[k >= 0 ? k : l.length - 1].nombre;
  apunta(l); edita(-1); pintaJugadores(); return q;
}
const abreJugadores = () => { edita(-1); dice(''); $('suqr').hidden = true; pintaJugadores(); $('d-jugadores').showModal(); };
$('b-jugadores').onclick = abreJugadores;
$('b-jugadores2').onclick = () => { $('d-cartones').close(); abreJugadores(); };
$('f-jugador').onsubmit = e => {
  e.preventDefault(); const nums = [...new Set(($('i-nums').value.match(/\d+/g) || []).map(Number))];
  if (!nums.length) { dice('Escribe el número de su cartón: está arriba, junto a «Cartón». Si juega con el móvil y aún no tiene, pulsa «Dar cartón con QR».', true); return $('i-nums').focus(); }
  const malo = nums.find(n => n < 1 || n > 99999); if (malo !== undefined) return dice(`El número ${malo} no es de ningún cartón.`, true);
  const q = anota($('i-nombre').value.trim(), nums); if (q) { $('suqr').hidden = true; dice(`${q}: ${nums.length > 1 ? 'cartones' : 'cartón'} ${nums.join(', ')}.`); $('i-nombre').focus(); }
};
let dando = false;
$('b-darqr').onclick = async () => {
  if (dando) return; dando = true;
  try {
    const b = await base(); if (!b) return dice('Para dar cartones por QR, abre el juego con «Iniciar Bingo» y conéctate a la wifi.', true);
    const n = await repartir(P.codigo, todos().flatMap(j => j.c)), q = anota($('i-nombre').value.trim(), [n]); if (!q) return;
    enlace2 = `${b}#j=${P.codigo}&n=${n}`; dibujaQR('qr2', enlace2); dice('');
    $('t-qr2').textContent = `Cartón ${n}, para ${q}. Que escanee este QR solo su móvil${local ? ', conectado a esta misma wifi' : ''}.`;
    $('b-enviar2').textContent = navigator.share ? 'Enviar enlace' : 'Copiar enlace'; $('suqr').hidden = false; $('suqr').scrollIntoView({ block: 'nearest' });
  } finally { dando = false; }
};
$('b-enviar2').onclick = async () => {
  if (navigator.share) return navigator.share({ title: 'Bingo Musical', text: 'Tu cartón para el Bingo Musical', url: enlace2 }).catch(() => {});
  try { await navigator.clipboard.writeText(enlace2); $('b-enviar2').textContent = 'Enlace copiado'; } catch { dice(enlace2); }
};
$('b-listo').onclick = () => { $('suqr').hidden = true; $('i-nombre').focus(); };
$('b-noeditar').onclick = () => { edita(-1); dice(''); };
$('b-vaciar').onclick = async () => { if (await confirmar('Se borrará la lista de jugadores. Sus cartones seguirán valiendo.', 'Vaciar')) { apunta([]); edita(-1); dice(''); $('suqr').hidden = true; pintaJugadores(); } };
$('l-jugadores').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.editar) { dice(''); $('suqr').hidden = true; edita(+b.dataset.editar); return $('i-nums').focus(); }
  if (b.dataset.quitar) {
    const l = apuntados(), j = l[b.dataset.quitar];
    if (await confirmar(`${j.nombre} saldrá de la lista.`, 'Quitar')) { l.splice(b.dataset.quitar, 1); apunta(l); edita(-1); $('suqr').hidden = true; dice(''); pintaJugadores(); }
    return;
  }
  $('d-jugadores').close(); $('b-comprobar').onclick(); $('i-num').value = b.dataset.n; $('f-comprobar').requestSubmit();
};

/* ---------- Jugador ---------- */
const MAXIMO = 6;        // cartones por aparato
let J = null;            // { p, presenta, i, cartones: [{ num, lineas, marcas }] }; i = el que se está viendo
const mios = codigo => { const m = lee('mio'); return m?.codigo === codigo ? m.nums || [m.num] : []; };
const claveMarcas = c => `c.${J.p.codigo}.${c.num}`;
async function repartir(codigo, tengo = []) {
  for (let k = 0; ; k++) {
    let n = 0;
    try { const r = await fetch('api/carton?p=' + codigo); if (r.ok) n = (await r.json()).n; } catch { /* sin servidor: al azar */ }
    if (!(n > 0)) n = 1000 + Math.floor(B.azarReal() * 90000);
    if (!tengo.includes(n) || k > 9) return n;
  }
}
const carton = (p, num) => ({ num, lineas: B.carton(CAT, p, num), marcas: new Set(lee(`c.${p.codigo}.${num}`, [])) });
async function juega(p, presenta, dado = 0) {
  const nums = mios(p.codigo); if (dado && !nums.includes(dado) && nums.length < MAXIMO) nums.push(dado); if (!nums.length) nums.push(await repartir(p.codigo));
  vistos.clear();
  J = { p, presenta, i: nums.includes(dado) ? nums.indexOf(dado) : Math.min(nums.length - 1, lee('mio')?.i || 0), cartones: nums.map(n => carton(p, n)) };
  // Sin el número: reenviar el enlace da otro cartón. Quien presenta no lo lleva, para volver a su partida si recarga.
  if (!presenta) history.replaceState(null, '', `#j=${p.codigo}`);
  $('c-codigo').textContent = bonito(p.codigo); $('c-volver').textContent = presenta ? 'Presentar' : 'Salir'; $('c-mando').hidden = !presenta;
  ver('carton'); pintaCartones(); despierto();
}
const guardaMios = () => guarda('mio', { codigo: J.p.codigo, nums: J.cartones.map(c => c.num), i: J.i });
function pintaCartones() {
  const varios = J.cartones.length > 1;
  $('v-carton').classList.toggle('muchos', varios);
  $('c-carton').className = O.marca;
  $('c-carton').innerHTML = J.cartones.map((c, k) => `<section class="micarton" data-k="${k}"><h2>Cartón ${c.num}</h2>${htmlCarton(c.lineas, 'juega', c.marcas)}</section>`).join('');
  $('b-anadir').hidden = J.cartones.length >= MAXIMO; $('b-dejar').hidden = !varios;
  enfoca(J.i, 'instant');
}
// Pone delante el cartón k: en el móvil se desliza hasta él; en pantallas anchas ya se ven todos.
// Mientras se desliza hacia él, lo que diga la posición intermedia no cuenta.
let destino = -1, suelta = 0;
function enfoca(k, modo = 'smooth') {
  J.i = destino = k; clearTimeout(suelta); suelta = setTimeout(() => destino = -1, 1500); const caja = $('c-carton'), h = caja.children[k];
  if (caja.scrollWidth > caja.clientWidth + 5) caja.scrollTo({ left: h.offsetLeft - caja.offsetLeft, behavior: modo });
  else if (modo === 'smooth') h.scrollIntoView({ block: 'nearest', behavior: modo });
  marcador();
}
$('c-carton').onpointerdown = () => destino = -1;
$('c-carton').onscroll = () => {
  const caja = $('c-carton'), k = Math.round(caja.scrollLeft / (caja.scrollWidth / J.cartones.length));
  if (destino >= 0) { if (k === destino) destino = -1; return; }
  if (k !== J.i && J.cartones[k] && caja.scrollWidth > caja.clientWidth + 5) { J.i = k; marcador(); }
};
// Todo lo que depende de las marcas o del cartón que se está viendo
function marcador(extra = '', dura = 3500) {
  guardaMios();
  const R = J.cartones.map(c => B.comprueba(c.lineas, c.marcas)), c = J.cartones[J.i], varios = J.cartones.length > 1;
  $('c-titulo').textContent = varios ? 'Mis cartones' : `Cartón ${c.num}`;
  $('c-pestanas').innerHTML = J.cartones.map((x, k) => {
    const n = R[k].completas.length, que = R[k].bingo ? '¡Bingo!' : n ? (n > 1 ? `${n} líneas` : 'Línea') : `${x.marcas.size} de 15`;
    return `<button type="button" data-k="${k}" aria-pressed="${k === J.i}" class="${n ? 'premio' : ''}"><b>${x.num}</b><small>${que}</small></button>`;
  }).join('');
  [...$('c-carton').children].forEach((h, k) => h.classList.toggle('actual', k === J.i));
  // El premio que toca cantar; una vez leído se quita con «Vale» y no vuelve hasta que haya otro.
  const en = k => varios ? ` en el ${J.cartones[k].num}` : '', nuevos = R.map((r, k) => ({ r, k, id: `${J.cartones[k].num}.${r.bingo ? 'bingo' : r.completas.length}` }))
    .filter(x => x.r.completas.length && !vistos.has(x.id)).sort((x, y) => y.r.bingo - x.r.bingo || (y.k === J.i) - (x.k === J.i)), x = nuevos[0];
  clearTimeout(borra); $('b-vale').hidden = !x; $('b-vale').dataset.id = x?.id || '';
  $('t-canta').textContent = !x ? extra : x.r.bingo ? `¡Bingo${en(x.k)}! Cántalo` : x.r.completas.length === 1 ? `¡Línea${en(x.k)}! Cántala`
    : `¡Dos líneas${en(x.k)}! Para el bingo ${x.r.faltan.length > 1 ? 'faltan' : 'falta'} ${x.r.faltan.length}`;
  $('c-canta').classList.toggle('menor', !x);
  if (!x && extra) borra = setTimeout(() => $('t-canta').textContent = '', dura);
}
const vistos = new Set(); let borra = 0;
$('b-vale').onclick = () => { vistos.add($('b-vale').dataset.id); marcador(); };
$('c-pestanas').onclick = e => { const b = e.target.closest('button'); if (!b) return; const k = +b.dataset.k; enfoca(k); $('c-pestanas').children[k].focus({ preventScroll: true }); };
$('c-carton').onclick = e => {
  const h = e.target.closest('.micarton'), b = e.target.closest('.tira'); if (!h) return;
  J.i = +h.dataset.k; if (!b) return marcador();
  // Una canción repetida en varios de tus cartones se marca (o se quita) en todos a la vez.
  const i = +b.dataset.s, pon = !J.cartones[J.i].marcas.has(i), otros = [];
  if (!pon) vistos.clear();
  J.cartones.forEach((c, k) => {
    const t = $('c-carton').children[k].querySelector(`[data-s="${i}"]`); if (!t || c.marcas.has(i) === pon) return;
    pon ? c.marcas.add(i) : c.marcas.delete(i);
    t.setAttribute('aria-pressed', pon); guarda(claveMarcas(c), [...c.marcas]); if (k !== J.i) otros.push(c.num);
  });
  marcador(pon && otros.length ? `Marcada también en ${otros.length > 1 ? 'los cartones' : 'el cartón'} ${otros.join(', ').replace(/, ([^,]*)$/, ' y $1')}` : '');
};
segmento('o-marca', 'marca', [['ficha', 'Poner fichas'], ['tachar', 'Tachar']], () => { if (J) $('c-carton').className = O.marca; });
let repartiendo = false; // evita que dos toques seguidos den dos cartones
async function otro(k) {
  if (repartiendo || k >= MAXIMO) return; repartiendo = true;
  try {
    J.cartones[k] = carton(J.p, await repartir(J.p.codigo, J.cartones.map(c => c.num)));
    J.i = k; pintaCartones(); if (!J.presenta) marcador(`Si quien presenta lleva la lista, dile tu número: ${J.cartones[k].num}`, 9000);
  } finally { repartiendo = false; }
}
$('b-anadir').onclick = () => otro(J.cartones.length);
$('b-limpiar').onclick = async () => {
  const c = J.cartones[J.i];
  if (c.marcas.size && await confirmar(`Se quitarán todas las marcas del cartón ${c.num}.`, 'Quitar marcas')) { c.marcas.clear(); vistos.clear(); guarda(claveMarcas(c), []); pintaCartones(); }
};
$('b-otrocarton').onclick = async () => { const c = J.cartones[J.i]; if (!c.marcas.size || await confirmar(`Dejarás el cartón ${c.num} y sus marcas por otro nuevo.`, 'Cambiar cartón')) otro(J.cartones.indexOf(c)); };
$('b-dejar').onclick = async () => {
  const c = J.cartones[J.i];
  if (c.marcas.size && !await confirmar(`Dejarás de jugar con el cartón ${c.num}.`, 'Dejar cartón')) return;
  J.cartones.splice(J.cartones.indexOf(c), 1); J.i = Math.max(0, J.i - 1); pintaCartones();
};
$('c-volver').onclick = () => { if (J.presenta) ver('partida'); else { ver('inicio'); actualiza(); } };
// Quien presenta juega en el mismo aparato: la música y la partida siguen mientras mira sus cartones.
$('b-jugar').onclick = $('b-jugar2').onclick = async () => { $('d-cartones').close(); await juega(B.descifra(P.codigo), true); pinta(); };

async function unirse(codigo, dado) {
  const p = B.descifra(codigo);
  if (!p || B.bombo(CAT, p).length < 15) { ver('inicio'); $('e-codigo').textContent = 'Ese código no existe. Revisa las 7 letras y números.'; return; }
  juega(p, false, dado);
}
$('f-unirse').onsubmit = e => { e.preventDefault(); $('e-codigo').textContent = ''; entra($('i-codigo').value); };

// Un código de una lista de canciones más nueva que la que tiene este móvil: se descarga y se recarga.
async function entra(codigo, dado = 0) {
  const p = B.descifra(codigo);
  if (!p || p.edicion <= EDICION) return unirse(codigo, dado);
  let visto; try { visto = sessionStorage.getItem('bm.ed'); sessionStorage.setItem('bm.ed', p.codigo); } catch { visto = p.codigo; }
  if (visto !== p.codigo) {
    await Promise.all(['./', 'catalogo.js', 'nucleo.js', 'pdf.js', 'app.js', 'estilo.css'].map(f => fetch(f, { cache: 'reload' }))).catch(() => {});
    history.replaceState(null, '', '#j=' + p.codigo + (dado ? '&n=' + dado : '')); return location.reload();
  }
  ver('inicio'); $('e-codigo').textContent = 'Ese código no existe, o la lista de canciones de este móvil es antigua. Espera unos minutos y vuelve a intentarlo.';
}
function arranca() {
  const h = new URLSearchParams(location.hash.slice(1)), j = h.get('j'), n = Math.floor(+h.get('n'));
  if (j) entra(j, n > 0 && n < 1e5 ? n : 0); else ver('inicio');
}

// El acceso directo del móvil no tiene botón de recargar: al abrirlo o volver a él se mira si hay
// una versión nueva y, solo si se está en la portada, se carga. Nunca interrumpe una partida.
const PIEZAS = [location.pathname + location.search, 'estilo.css', 'catalogo.js', 'nucleo.js', 'pdf.js', 'app.js'];
const piezas = cache => Promise.all(PIEZAS.map(f => fetch(f, { cache }).then(r => r.ok ? r.text() : Promise.reject(r.status))));
const cargadas = piezas('force-cache').catch(() => null);
let hayNueva = false, revisado = -Infinity;
async function actualiza() {
  if (document.hidden || !navigator.onLine) return;
  if (!hayNueva && performance.now() - revisado > 20000) {
    revisado = performance.now();
    try { const a = await cargadas, b = await piezas('no-cache'); hayNueva = !!a && b.some((t, i) => t !== a[i]); } catch { return; }
  }
  if (!hayNueva || $('v-inicio').hidden || $('i-codigo').value) return;
  // Como mucho una recarga por minuto, por si la web está a medio publicar.
  try { if (Date.now() - (+sessionStorage.getItem('bm.act') || 0) < 60000) return; sessionStorage.setItem('bm.act', Date.now()); } catch { return; }
  location.reload();
}
document.addEventListener('visibilitychange', actualiza);
addEventListener('pageshow', actualiza);
document.querySelectorAll('[data-ir=inicio]').forEach(b => b.addEventListener('click', actualiza));
addEventListener('hashchange', arranca);
arranca();
}
