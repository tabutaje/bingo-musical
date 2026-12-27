// Cartones en PDF, hechos en el propio aparato: 4 por folio A4 apaisado, igual que al imprimir desde la web.
// Hace falta en el móvil, donde la web abierta como app no tiene ventana de impresión.
(g => {
  'use strict';
  // Anchos (milésimas) de las letras Helvetica y Helvetica-Bold, que todo lector de PDF trae de serie.
  const ANCHOS = { N: [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,333,400,584,333,333,333,556,537,278,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,584,611,556,556,556,556,500,556,500], G: [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,333,400,584,333,333,333,611,556,278,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,584,611,611,611,611,611,556,611,556] };
  const latin = s => String(s).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[^\x20-\x7e\xa1-\xff]/g, '?');
  const mide = (s, f, c) => { let n = 0; for (const x of s) n += ANCHOS[f][x.charCodeAt(0) - 32]; return n * c / 1000; };
  const num = x => +x.toFixed(2);
  const rgb = h => [1, 3, 5].map(i => num(parseInt(h.slice(i, i + 2), 16) / 255)).join(' ');
  const texto = (s, x, y, f, c, col) => `BT /${f} ${num(c)} Tf ${rgb(col)} rg ${num(x)} ${num(y)} Td (${s.replace(/[\\()]/g, '\\$&')}) Tj ET\n`;
  function parte(s, f, c, ancho) {
    const out = []; let l = '';
    for (const p of s.split(' ')) { const u = l ? l + ' ' + p : p; if (l && mide(u, f, c) > ancho) { out.push(l); l = p; } else l = u; }
    return [...out, l];
  }
  // La letra más grande con la que el texto cabe en el hueco.
  function encaja(s, f, ancho, alto, max, min, lineas) {
    for (let c = max; ; c -= 0.25) {
      const l = parte(s, f, c, ancho);
      if (c <= min || (l.length <= lineas && l.length * c * 1.12 <= alto && l.every(x => mide(x, f, c) <= ancho))) return { l, c };
    }
  }
  const TINTA = '#14213d', W = 841.89, H = 595.28, M = 17;
  function redondo(x, y, w, h, r) {
    const k = r * 0.45, P = (...a) => a.map(num).join(' ');
    return `${P(x + r, y)} m ${P(x + w - r, y)} l ${P(x + w - k, y, x + w, y + k, x + w, y + r)} c ${P(x + w, y + h - r)} l ${P(x + w, y + h - k, x + w - k, y + h, x + w - r, y + h)} c ${P(x + r, y + h)} l ${P(x + k, y + h, x, y + h - k, x, y + h - r)} c ${P(x, y + r)} l ${P(x, y + k, x + k, y, x + r, y)} c h `;
  }
  function centra({ l, c }, f, x, w, y, h, col) { // bloque de líneas centrado en el hueco
    const p = c * 1.12; let b = y + h / 2 + l.length * p / 2 - p / 2 - c * 0.35;
    return l.map(s => { const t = texto(s, x + (w - mide(s, f, c)) / 2, b, f, c, col); b -= p; return t; }).join('');
  }
  function carton({ codigo, num: n, lineas }, x0, y0) {
    const w = W / 2 - 2 * M, x = x0 + M, alto = H / 2 - 2 * M, arriba = y0 + M + alto;
    const cod = latin('Partida ' + codigo), nom = latin('Cartón ' + n);
    let o = texto('Bingo Musical', x, arriba - 11, 'G', 13, TINTA) + texto(cod, x + (w - mide(cod, 'N', 9)) / 2, arriba - 11, 'N', 9, TINTA) + texto(nom, x + w - mide(nom, 'G', 13), arriba - 11, 'G', 13, TINTA);
    const cw = (w - 4 * 3) / 5, ch = (alto - 18 - 2 * 5) / 3;
    lineas.forEach((l, f) => l.forEach((c, k) => {
      const cx = x + k * (cw + 3), cy = arriba - 18 - (f + 1) * ch - f * 5, a = encaja(latin(c.a), 'G', cw - 5, 19, 7.5, 5, 2), ha = a.l.length * a.c * 1.12 + 3;
      o += `${rgb(c.color)} rg ${num(cx)} ${num(cy + 12)} ${num(cw)} ${num(ha)} re f\n${rgb(TINTA)} RG 0.8 w ${redondo(cx, cy, cw, ch, 3)}S\n`;
      o += centra(a, 'G', cx, cw, cy + 12, ha, '#ffffff') + centra({ l: [String(c.y)], c: 8.5 }, 'G', cx, cw, cy, 12, TINTA);
      const hueco = ch - 12 - ha - 4;
      o += centra(encaja(latin(c.t), 'G', cw - 6, hueco, 11, 5, 5), 'G', cx, cw, cy + 12 + ha + 2, hueco, TINTA);
    }));
    return o;
  }
  g.cartonesPDF = cartones => {
    const obj = ['<</Type/Catalog/Pages 2 0 R>>', '', ...['Helvetica', 'Helvetica-Bold'].map(f => `<</Type/Font/Subtype/Type1/BaseFont/${f}/Encoding/WinAnsiEncoding>>`)], hojas = [];
    for (let i = 0; i < cartones.length; i += 4) {
      const s = `0.6 G 0.6 w [3 3] 0 d ${W / 2} 0 m ${W / 2} ${H} l 0 ${H / 2} m ${W} ${H / 2} l S [] 0 d\n` + cartones.slice(i, i + 4).map((c, k) => carton(c, k % 2 * W / 2, k < 2 ? H / 2 : 0)).join('');
      obj.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Resources<</Font<</N 3 0 R/G 4 0 R>>>>/Contents ${obj.length + 2} 0 R>>`, `<</Length ${s.length}>>stream\n${s}\nendstream`);
      hojas.push(`${obj.length - 1} 0 R`);
    }
    obj[1] = `<</Type/Pages/Count ${hojas.length}/Kids[${hojas.join(' ')}]>>`;
    let d = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const pos = obj.map((o, i) => { const p = d.length; d += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; }), x = d.length;
    d += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${pos.map(p => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${obj.length + 1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
    return Uint8Array.from(d, c => c.charCodeAt(0));
  };
})(typeof window !== 'undefined' ? window : globalThis);
