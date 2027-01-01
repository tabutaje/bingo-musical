// Reglas del juego, sin pantalla. Todo sale del código de partida: cualquier móvil
// que lo conozca reconstruye los mismos cartones, sin servidor ni cuentas.
(function (g) {
  const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const DECADAS = [1960, 1970, 1980, 1990, 2000, 2010, 2020];
  const TAMANOS = [40, 60, 90];
  const IDIOMAS = ['todo', 'e', 'i'];
  const MINIMO = 30;

  const decada = y => Math.floor(y / 10) * 10;

  // Código = edición de la lista (4 bits) + semilla (20) + décadas (7) + idioma (2) + tamaño (2).
  // Cada canción lleva la edición en que se añadió (n): un código antiguo ignora las posteriores
  // y así los cartones impresos siguen valiendo cuando la lista crece.
  function codifica({ semilla, decadas, idioma, tamano, edicion = 0 }) {
    let n = edicion * 2 ** 31 + semilla * 2048 + decadas * 16 + idioma * 4 + tamano, s = '';
    for (let i = 0; i < 7; i++) { s = ABC[n % 32] + s; n = Math.floor(n / 32); }
    return s;
  }
  function descifra(txt) {
    const s = String(txt || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
    if (s.length !== 7) return null;
    let n = 0;
    for (const c of s) { const v = ABC.indexOf(c); if (v < 0) return null; n = n * 32 + v; }
    const p = { codigo: s, tamano: n % 4, idioma: Math.floor(n / 4) % 4, decadas: Math.floor(n / 16) % 128, semilla: Math.floor(n / 2048) % 2 ** 20, edicion: Math.floor(n / 2 ** 31) };
    return p.tamano < 3 && p.idioma < 3 && p.decadas ? p : null;
  }

  function azar(texto) {
    let h = 1779033703 ^ texto.length;
    for (let i = 0; i < texto.length; i++) { h = Math.imul(h ^ texto.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    let a = h >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const azarReal = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
  function baraja(lista, r = azarReal) {
    const a = lista.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function candidatas(cat, decadas, idioma, edicion = Infinity) {
    const out = [];
    cat.forEach((c, i) => {
      if ((decadas >> DECADAS.indexOf(decada(c.y))) & 1 && (idioma === 0 || c.l === IDIOMAS[idioma]) && (c.n || 0) <= edicion) out.push(i);
    });
    return out;
  }

  // Canciones de la partida: repartidas por igual entre las décadas elegidas.
  function bombo(cat, p) {
    const r = azar('bombo' + p.codigo), pilas = {};
    for (const i of baraja(candidatas(cat, p.decadas, p.idioma, p.edicion), r)) (pilas[decada(cat[i].y)] ??= []).push(i);
    const grupos = Object.values(pilas), out = [], tope = TAMANOS[p.tamano];
    while (out.length < tope && grupos.some(x => x.length))
      for (const x of baraja(grupos, r)) if (x.length && out.length < tope) out.push(x.pop());
    return out;
  }

  // 15 canciones con un máximo de 3 por década. Si no hay bastantes décadas para llenarlo, el tope sube lo justo.
  function quince(cat, mezcla) {
    const hay = {}; for (const i of mezcla) { const d = decada(cat[i].y); hay[d] = (hay[d] || 0) + 1; }
    let tope = 3; while (tope < 15 && Object.values(hay).reduce((s, n) => s + Math.min(n, tope), 0) < 15) tope++;
    const van = {};
    return mezcla.filter(i => { const d = decada(cat[i].y); return (van[d] = (van[d] || 0) + 1) <= tope; }).slice(0, 15);
  }

  // Cartón de 3 líneas x 5 columnas, ordenado por año como las decenas del bingo: cada columna de arriba
  // abajo y luego la siguiente (en el móvil en vertical el cartón gira y se lee de izquierda a derecha).
  // Los ya repartidos o impresos se respetan: la edición 0 mezclaba las tres de cada columna y la 1 no
  // tenía el máximo por década.
  function carton(cat, p, num) {
    const r = azar('carton' + p.codigo + '#' + num);
    const m = baraja(bombo(cat, p), r), q = (p.edicion > 1 ? quince(cat, m) : m.slice(0, 15)).sort((a, b) => cat[a].y - cat[b].y || a - b);
    const lineas = [[], [], []];
    for (let c = 0; c < 5; c++) {
      const tres = q.slice(c * 3, c * 3 + 3);
      (p.edicion ? tres : baraja(tres, r)).forEach((s, f) => lineas[f].push(s));
    }
    return lineas;
  }

  function comprueba(lineas, sonadas) {
    const s = new Set(sonadas), completas = [];
    lineas.forEach((l, i) => { if (l.every(x => s.has(x))) completas.push(i + 1); });
    const faltan = lineas.flat().filter(x => !s.has(x));
    return { completas, faltan, bingo: !faltan.length };
  }

  // Canciones que suelen sonar hasta el primer bingo con 10 cartones
  const estimadas = n => Math.round(n * 0.84);

  // Canción en la que se espera el primer bingo si juegan k cartones cualesquiera de los que hay,
  // sabiendo en cuál se completa cada uno.
  function primerBingo(finales, k) {
    const f = Array.from(finales).sort((a, b) => a - b), n = f.length;
    let e = 0, quedan = 1;
    for (let i = 0; i <= n - k; i++) { const p = quedan * k / (n - i); e += f[i] * p; quedan -= p; }
    return e;
  }
  // Orden al azar en el que el primer bingo llega hacia la canción «meta»: se parte de uno cualquiera y se
  // cambian canciones de sitio mientras lo adelante. Suenan las mismas; cada vez favorece a cartones distintos.
  function ordena(canciones, cartones, k, meta, r = azarReal) {
    const o = baraja(canciones, r), sitio = new Map(canciones.map((c, i) => [c, i]));
    const puesto = new Int16Array(o.length); o.forEach((c, i) => { puesto[sitio.get(c)] = i + 1; });
    const qs = o.map(c => sitio.get(c)), cs = cartones.map(l => l.flat().map(c => sitio.get(c)));
    const calcula = () => primerBingo(Float64Array.from(cs, c => { let m = 0; for (const x of c) if (puesto[x] > m) m = puesto[x]; return m; }), k);
    let v = calcula();
    const cambia = (a, b) => { [qs[a], qs[b]] = [qs[b], qs[a]]; puesto[qs[a]] = a + 1; puesto[qs[b]] = b + 1; };
    for (const fin = Date.now() + 2000; v > meta && Date.now() < fin;) {
      const a = Math.floor(r() * o.length), b = Math.floor(r() * o.length);
      cambia(a, b); const w = calcula(); if (w <= v) v = w; else cambia(a, b);
    }
    return { orden: qs.map(i => canciones[i]), bingo: v };
  }

  g.Bingo = { DECADAS, TAMANOS, MINIMO, decada, codifica, descifra, azarReal, baraja, candidatas, bombo, carton, comprueba, estimadas, ordena };
  if (typeof module !== 'undefined') module.exports = g.Bingo;
})(typeof window !== 'undefined' ? window : globalThis);
