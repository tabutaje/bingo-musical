// Servidor mínimo: sirve la carpeta app en la red local. Sin dependencias.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, join, normalize, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { networkInterfaces } from 'node:os';
import { exec } from 'node:child_process';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), 'app');
const PUERTO = +process.env.PORT || 4321;
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

// Dirección de este equipo en la wifi de casa. Se descartan VPN y tarjetas virtuales.
const VIRTUAL = /vpn|proton|nord|wireguard|tailscale|zerotier|tun|tap|vethernet|virtual|vmware|vbox|hyper-v|wsl|docker|bluetooth/i;
function miIp() {
  const l = [];
  for (const [nombre, dirs] of Object.entries(networkInterfaces())) for (const d of dirs) {
    if (d.family !== 'IPv4' || d.internal || d.address.startsWith('169.254.')) continue;
    l.push({ ip: d.address, p: (d.netmask === '255.255.255.255' || VIRTUAL.test(nombre) ? 10 : 0) + (/wi-?fi|wlan|inal/i.test(nombre) ? 0 : 1) + (d.address.startsWith('192.168.') ? 0 : 1) });
  }
  return l.sort((a, b) => a.p - b.p)[0]?.ip ?? null;
}

const cartones = new Map(); // código de partida -> último número repartido
const json = (res, d) => { res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(d)); };

const servidor = createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/api/info') { const ip = miIp(); return json(res, { url: ip && `http://${ip}:${PUERTO}/` }); }
  if (u.pathname === '/api/carton') {
    const p = (u.searchParams.get('p') || '').slice(0, 7);
    if (cartones.size > 500) cartones.clear();
    const n = (cartones.get(p) ?? 1000 + Math.floor(Math.random() * 8000)) + 1;
    cartones.set(p, n);
    return json(res, { n });
  }
  try {
    const f = normalize(join(RAIZ, decodeURIComponent(u.pathname === '/' ? 'index.html' : u.pathname)));
    if (!f.startsWith(RAIZ + sep)) throw 0;
    const d = await readFile(f);
    res.writeHead(200, { 'Content-Type': (TIPOS[extname(f)] || 'application/octet-stream') + '; charset=utf-8', 'Cache-Control': 'no-cache' });
    res.end(d);
  } catch { res.writeHead(404); res.end('No encontrado'); }
});

const abrir = () => { if (process.argv.includes('--abrir')) exec(`start "" "http://localhost:${PUERTO}/"`); };
servidor.on('error', e => {
  if (e.code === 'EADDRINUSE') { console.log('El Bingo Musical ya estaba en marcha. Lo abro en el navegador.'); abrir(); }
  else console.error(e.message);
});
servidor.listen(PUERTO, () => {
  const ip = miIp();
  console.log(`\n  BINGO MUSICAL en marcha\n\n  En este equipo:  http://localhost:${PUERTO}/`);
  if (ip) console.log(`  En los móviles:  http://${ip}:${PUERTO}/   (misma wifi)`);
  console.log('\n  Deja esta ventana abierta mientras jugáis. Para terminar, ciérrala.\n');
  abrir();
});
