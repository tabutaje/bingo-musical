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
const O = Object.assign({ decadas: 127, idioma: 0, tamano: 1, segundos: 20, ritmo: 8, revelar: 'ya', fuente: 'auto', marca: 'ficha' }, lee('ajustes'));
// Los ajustes guardados antes de que el título saliera siempre pasan al nuevo valor por defecto.
if (O.v !== 2) { O.v = 2; O.revelar = 'ya'; }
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
  const seg = O.segundos + (O.ritmo || 10) + 2, min = Math.round(B.estimadas(n) * seg / 60);
  $('b-crear').disabled = !vale;
  $('t-tamano').textContent = `Con 10 cartones, el bingo suele llegar tras unas ${B.estimadas(n)} canciones.`;
  $('b-crear').textContent = modo === 'imprimir' ? 'Imprimir' : impresos ? 'Empezar con estos cartones' : 'Crear partida';
  $('t-resumen').textContent = vale && modo === 'imprimir' ? `Cada cartón lleva 15 de ${n} canciones, elegidas al azar entre ${hay}.`
    : impresos ? `Partida ${bonito(impresos.codigo)}: ${descripcion(impresos)}. Unos ${min} minutos de juego.`
    : vale
    ? `${n} canciones al azar de ${hay} posibles. Unos ${min} minutos de juego.`
    : `Solo hay ${hay} canciones con estos filtros y hacen falta ${B.MINIMO}. Añade otra década o cambia el idioma.`;
  $('t-fuente').textContent = O.fuente === 'auto'
    ? 'Fragmentos oficiales de Apple Music y Deezer. No necesitas cuenta, solo internet.'
    : 'La app elige la canción y te dice en qué minuto está el estribillo; tú la pones en Spotify, Apple Music, YouTube Music o Deezer.';
}
segmento('o-idioma', 'idioma', [[0, 'Todas'], [1, 'En español'], [2, 'Internacionales']], resumen);
segmento('o-tamano', 'tamano', [[0, 'Corta'], [1, 'Normal'], [2, 'Larga']], resumen);
segmento('o-segundos', 'segundos', [[10, '10 s'], [15, '15 s'], [20, '20 s'], [30, '30 s']], resumen);
segmento('o-ritmo', 'ritmo', [[5, 'Sola, 5 s'], [8, 'Sola, 8 s'], [15, 'Sola, 15 s'], [0, 'La paso yo']], resumen);
segmento('o-revelar', 'revelar', [['ya', 'Desde el inicio'], ['fin', 'Al acabar'], ['no', 'Si lo pido']]);
segmento('o-fuente', 'fuente', [['auto', 'Automática'], ['app', 'Con mi app']], resumen);

/* ---------- Sonido ---------- */
const audio = $('audio');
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
const autoriza = () => { if (autorizado) return; autorizado = true; audio.src = wav([]); audio.play().catch(() => {}); };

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

/* ---------- Presentador ---------- */
let P = null;            // { codigo, orden, pos, visto, cat }
// Si la lista de canciones ha cambiado, una partida guardada ya no vale.
function anterior() { const p = lee('partida'); return p?.cat === VERSION ? p : null; }
let fase = 'parado';     // parado | cargando | sonando | pausa | espera | fin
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
  abrePartida({ codigo, orden: B.baraja(B.bombo(CAT, B.descifra(codigo))), pos: -1, visto: false, cat: VERSION });
  if (!repartidos) abreCartones();
};
$('b-reanudar').onclick = () => abrePartida(anterior());
$('b-salir').onclick = async () => { pausa(); if (P.pos < 0 || await confirmar('La partida queda guardada: podrás seguirla desde la portada.', 'Salir')) { calla(); ver('inicio'); } };

function calla() { turno++; clearInterval(reloj); audio.pause(); }
async function suena(cual = 0) {
  calla(); const t = turno, c = actual(), F = fuentes(c);
  usa = cual % F.length; fase = 'cargando'; aviso(''); aro(0); pinta();
  for (let k = 0; k < F.length; k++) {
    const f = F[(usa + k) % F.length], clave = P.orden[P.pos] + f;
    try {
      const u = await (listas.get(clave) || direccion(c, f));
      if (t !== turno) return;
      await carga(u, t);
      if (t !== turno) return;
      desde = entrada(c, f); if (desde) audio.currentTime = desde;
      audio.volume = 1; await audio.play();
      if (t !== turno) return;
      usa = (usa + k) % F.length; fase = 'sonando';
      guarda('partida', P); pinta(); despierto();
      const sig = P.orden[P.pos + 1]; if (sig !== undefined) prepara(sig);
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
  if (O.fuente === 'app') { calla(); fase = 'parado'; aro(0); pinta(); } else suena();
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
  else if (fase === 'cargando') { calla(); fase = 'parado'; }
  pinta();
}
function pulsa() {
  autoriza();
  if (fase === 'sonando' || fase === 'espera' || fase === 'cargando') return pausa();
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
const aviso = t => $('aviso').textContent = t;

function botones() {
  const app = O.fuente === 'app', c = actual(), hay = !!c && fase !== 'fin';
  $('b-play').hidden = app && P.pos >= 0;
  $('b-play').textContent = { sonando: 'Pausa', cargando: 'Cargando…', espera: `Pausa (${quedan} s)`, pausa: 'Reproducir', fin: 'Fin' }[fase] || (P.pos < 0 ? 'Empezar' : P.pos + 1 >= P.orden.length ? 'Fin' : 'Continuar');
  $('b-play').disabled = fase === 'fin' || (fase === 'parado' && P.pos + 1 >= P.orden.length);
  $('b-sig').hidden = P.pos < 0; $('b-sig').disabled = P.pos + 1 >= P.orden.length;
  $('b-rep').hidden = $('b-otro').hidden = !hay || app;
  $('b-otro').disabled = !hay || fuentes(c).length < 2;
  $('b-rev').hidden = !hay || P.visto;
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
  const q = c && busqueda(c), min = c?.e && `${Math.floor(c.e / 60)}:${String(c.e % 60).padStart(2, '0')}`;
  $('enlaces').innerHTML = c && P.visto && fase !== 'fin' ? `${O.fuente === 'app' ? `<p>${min ? `El estribillo entra sobre el minuto <b>${min}</b>. ` : ''}Ponla en:</p>` : ''}
    <a target="_blank" rel="noopener" href="https://open.spotify.com/search/${q}">Spotify</a>
    <a target="_blank" rel="noopener" href="${c.i ? 'https://music.apple.com/es/song/' + c.i : 'https://music.apple.com/es/search?term=' + q}">Apple Music</a>
    <a target="_blank" rel="noopener" href="https://music.youtube.com/search?q=${q}">YouTube Music</a>
    <a target="_blank" rel="noopener" href="${c.d ? 'https://www.deezer.com/track/' + c.d : 'https://www.deezer.com/search/' + q}">Deezer</a>` : '';
  botones();
  const v = sonadas().slice(0, P.visto ? undefined : -1).map((i, n) => {
    const x = CAT[i]; return `<li style="${color(x)}"><span class="n">${n + 1}</span><span><b>${esc(x.t)}</b><small>${esc(x.a)}</small></span><small>${x.y}</small></li>`;
  }).reverse();
  $('t-sonadas').textContent = P.pos < 0 ? '' : `(${P.pos + 1})`;
  $('lista').innerHTML = v.join('') || '<li class="vacio">Aquí irán apareciendo las canciones.</li>';
  if ('mediaSession' in navigator && typeof MediaMetadata !== 'undefined') // en la pantalla de bloqueo no se chiva el título
    navigator.mediaSession.metadata = new MediaMetadata({ title: P.pos < 0 ? 'Bingo Musical' : `Canción ${P.pos + 1}`, artist: 'Bingo Musical' });
}
$('b-play').onclick = pulsa;
$('b-sig').onclick = () => { autoriza(); siguiente(); };
$('b-rep').onclick = () => { autoriza(); suena(usa); };
$('b-otro').onclick = () => { autoriza(); suena(usa + 1); };
$('b-rev').onclick = () => { P.visto = true; guarda('partida', P); pinta(); };
if ('mediaSession' in navigator) for (const [a, f] of [['play', pulsa], ['pause', pausa], ['nexttrack', siguiente]])
  try { navigator.mediaSession.setActionHandler(a, () => P && f()); } catch { /* no disponible */ }
addEventListener('keydown', e => {
  if ($('v-partida').hidden || document.querySelector('dialog[open]') || /INPUT|BUTTON|A/.test(e.target.tagName) && e.key === ' ' || e.repeat) return;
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
async function abreCartones() {
  $('d-cartones').showModal();
  const b = await base(); $('b-copiar').hidden = !b; $('b-copiar').textContent = navigator.share ? 'Enviar enlace' : 'Copiar enlace';
  if (!b) { $('qr').innerHTML = ''; $('t-qr').textContent = 'Para repartir cartones por QR, abre el juego con «Iniciar Bingo» y conéctate a la wifi.'; return; }
  enlace = `${b}#j=${P.codigo}`;
  const q = qrcode(0, 'M'); q.addData(enlace); q.make(); $('qr').innerHTML = q.createSvgTag({ cellSize: 6, margin: 24, scalable: true });
  $('t-qr').textContent = `Escanead el código con la cámara${local ? ', conectados a esta misma wifi' : ''}. Cada móvil recibe un cartón distinto. También vale entrar en ${b} y escribir ${bonito(P.codigo)}.`;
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
$('b-comprobar').onclick = () => { $('veredicto').textContent = ''; $('v-comprobado').innerHTML = ''; $('i-num').value = ''; if (fase === 'espera' || fase === 'sonando') pausa(); $('d-comprobar').showModal(); $('i-num').focus(); };
$('f-comprobar').onsubmit = e => {
  e.preventDefault(); const n = Math.floor(+$('i-num').value); if (!(n > 0)) return;
  const l = B.carton(CAT, B.descifra(P.codigo), n), s = sonadas(), r = B.comprueba(l, s), k = r.completas.length;
  $('veredicto').className = k ? 'bien' : '';
  $('veredicto').textContent = r.bingo ? `¡Bingo correcto! Han sonado las 15 canciones del cartón ${n}.`
    : k ? `¡Línea correcta! Cartón ${n}: ${k > 1 ? 'líneas' : 'línea'} ${r.completas.join(' y ')}. Para el bingo ${r.faltan.length > 1 ? 'faltan' : 'falta'} ${r.faltan.length}.`
    : `Aún no hay línea en el cartón ${n}. Para el bingo faltan ${r.faltan.length}.`;
  $('v-comprobado').innerHTML = htmlCarton(l, 'comprueba', new Set(s));
};

/* ---------- Jugador ---------- */
let J = null; // { p, num, lineas, marcas }
async function repartir(codigo) {
  try { const r = await fetch('api/carton?p=' + codigo); if (r.ok) { const { n } = await r.json(); if (n > 0) return n; } } catch { /* sin servidor: al azar */ }
  return 1000 + Math.floor(B.azarReal() * 90000);
}
function juega(p, num) {
  J = { p, num, lineas: B.carton(CAT, p, num), marcas: new Set(lee(`c.${p.codigo}.${num}`, [])) };
  guarda('mio', { codigo: p.codigo, num });
  history.replaceState(null, '', `#j=${p.codigo}`); // sin el número: reenviar el enlace da otro cartón
  $('c-num').textContent = num; $('c-codigo').textContent = bonito(p.codigo);
  ver('carton'); pintaCarton(); despierto();
}
function pintaCarton() {
  $('c-carton').className = O.marca; $('c-carton').innerHTML = htmlCarton(J.lineas, 'juega', J.marcas); canta();
}
function canta() {
  const r = B.comprueba(J.lineas, J.marcas), k = r.completas.length;
  $('c-canta').textContent = r.bingo ? '¡Canta bingo!' : k === 1 ? '¡Tienes línea! Cántala' : k ? `Dos líneas. Para el bingo ${r.faltan.length > 1 ? 'faltan' : 'falta'} ${r.faltan.length}` : '';
}
$('c-carton').onclick = e => {
  const b = e.target.closest('.tira'); if (!b) return; const i = +b.dataset.s;
  J.marcas.has(i) ? J.marcas.delete(i) : J.marcas.add(i);
  b.setAttribute('aria-pressed', J.marcas.has(i)); guarda(`c.${J.p.codigo}.${J.num}`, [...J.marcas]); canta();
};
segmento('o-marca', 'marca', [['ficha', 'Poner fichas'], ['tachar', 'Tachar']], () => J && pintaCarton());
$('b-limpiar').onclick = async () => { if (J.marcas.size && await confirmar('Se quitarán todas las marcas de este cartón.', 'Quitar marcas')) { J.marcas.clear(); guarda(`c.${J.p.codigo}.${J.num}`, []); pintaCarton(); } };
$('b-otrocarton').onclick = async () => { if (!J.marcas.size || await confirmar(`Dejarás el cartón ${J.num} y sus marcas.`, 'Cambiar de cartón')) juega(J.p, await repartir(J.p.codigo)); };

async function unirse(codigo) {
  const p = B.descifra(codigo);
  if (!p || B.bombo(CAT, p).length < 15) { ver('inicio'); $('e-codigo').textContent = 'Ese código no existe. Revisa las 7 letras y números.'; return; }
  const m = lee('mio');
  juega(p, m?.codigo === p.codigo ? m.num : await repartir(p.codigo));
}
$('f-unirse').onsubmit = e => { e.preventDefault(); $('e-codigo').textContent = ''; entra($('i-codigo').value); };

// Un código de una lista de canciones más nueva que la que tiene este móvil: se descarga y se recarga.
async function entra(codigo) {
  const p = B.descifra(codigo);
  if (!p || p.edicion <= EDICION) return unirse(codigo);
  let visto; try { visto = sessionStorage.getItem('bm.ed'); sessionStorage.setItem('bm.ed', p.codigo); } catch { visto = p.codigo; }
  if (visto !== p.codigo) {
    await Promise.all(['./', 'catalogo.js', 'nucleo.js', 'pdf.js', 'app.js', 'estilo.css'].map(f => fetch(f, { cache: 'reload' }))).catch(() => {});
    history.replaceState(null, '', '#j=' + p.codigo); return location.reload();
  }
  ver('inicio'); $('e-codigo').textContent = 'Ese código no existe, o la lista de canciones de este móvil es antigua. Espera unos minutos y vuelve a intentarlo.';
}
function arranca() {
  const j = new URLSearchParams(location.hash.slice(1)).get('j');
  if (j) entra(j); else ver('inicio');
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
