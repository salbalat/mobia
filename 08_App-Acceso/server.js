/*
 * Mobia — host local. Sirve los frontends (public/) y delega /api/* en el
 * MISMO handler que usa Vercel (api/index.js), para que local y producción sean idénticos.
 *
 * Persistencia: si defines SUPABASE_URL + SUPABASE_KEY (en .env o entorno) usa Supabase;
 * si no, almacén en memoria (se reinicia al reiniciar el proceso).
 *
 *   App del agente   →  http://localhost:PORT/
 *   Panel dirección  →  http://localhost:PORT/direccion.html
 *   API              →  http://localhost:PORT/api/...
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

// Carga .env si existe (sin dependencias).
try {
  const env = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
  env.split('\n').forEach((line) => {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  });
} catch {}

const handler = require('./api/index.js');
const inmovilla = require('./src/inmovilla');
const PORT = process.env.PORT || 4137;
// HOST: en el servidor de Salvador, solo la IP de Tailscale (red privada). Sin HOST, todas.
const HOST = process.env.HOST || undefined;
const MODE = inmovilla.MOCK ? 'simulado' : 'inmovilla';
// El backend real lo decide api/_data.js (Firestore > Supabase > memoria); el rótulo lo lee de ahí.
const BACKEND = require('./api/_data').backend;

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const PUB = path.join(__dirname, 'public');
function serveStatic(req, res) {
  let p = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (p === '/') p = '/index.html';
  const file = path.normalize(path.join(PUB, p));
  if (!file.startsWith(PUB)) { res.writeHead(403); return res.end('forbidden'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'No encontrado: ' + p })); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}

const app = (req, res) => {
  if (req.url.startsWith('/api/')) return handler(req, res);
  return serveStatic(req, res);
};

// MIA_SOCKET: además, un enchufe local (fichero) para la puerta «mediterra» de Tailscale,
// que corre en una caja Docker sin red hacia el servidor y solo puede llegar a la app por aquí.
if (process.env.MIA_SOCKET) {
  const sock = process.env.MIA_SOCKET;
  try { if (fs.statSync(sock).isSocket()) fs.unlinkSync(sock); } catch {}   // el que dejó el arranque anterior
  http.createServer(app).listen(sock, () => console.log(`  ▸ Enchufe local:   ${sock}`));
}

// Puerta PÚBLICA (17-12-2026): solo la página de valoración para propietarios (api/_publico.js).
// Va por su propio enchufe (MIA_SOCKET_PUBLICO), para la caja Docker «valora» con Funnel de Tailscale;
// ver servidor/ts-valora.md. PUBLICO_PORT sirve para probarla en local. Nada de la app interna pasa por aquí.
const publico = require('./api/_publico.js');
if (process.env.MIA_SOCKET_PUBLICO) {
  const sock = process.env.MIA_SOCKET_PUBLICO;
  try { if (fs.statSync(sock).isSocket()) fs.unlinkSync(sock); } catch {}
  http.createServer(publico).listen(sock, () => console.log(`  ▸ Puerta pública:  ${sock}`));
}
if (process.env.PUBLICO_PORT) {
  http.createServer(publico).listen(process.env.PUBLICO_PORT, HOST, () => console.log(`  ▸ Página pública:  http://localhost:${process.env.PUBLICO_PORT}/`));
}

http.createServer(app).listen(PORT, HOST, () => {
  console.log(`\n  Mobia — plataforma  [modo ${MODE} · datos: ${BACKEND}${HOST ? ' · escucha en ' + HOST : ''}]`);
  console.log(`  ▸ App del agente:  http://localhost:${PORT}/`);
  console.log(`  ▸ Panel dirección: http://localhost:${PORT}/direccion.html`);
  console.log(`  ▸ API:             http://localhost:${PORT}/api/health\n`);
});
