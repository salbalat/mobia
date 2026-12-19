/*
 * Mediterra IA — host local. Sirve los frontends (public/) y delega /api/* en el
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
const MODE = inmovilla.MOCK ? 'simulado' : 'inmovilla';
const BACKEND = process.env.SUPABASE_URL && process.env.SUPABASE_KEY ? 'supabase' : 'memoria';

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

http.createServer((req, res) => {
  if (req.url.startsWith('/api/')) return handler(req, res);
  return serveStatic(req, res);
}).listen(PORT, () => {
  console.log(`\n  Mediterra IA — plataforma  [modo ${MODE} · datos: ${BACKEND}]`);
  console.log(`  ▸ App del agente:  http://localhost:${PORT}/`);
  console.log(`  ▸ Panel dirección: http://localhost:${PORT}/direccion.html`);
  console.log(`  ▸ API:             http://localhost:${PORT}/api/health\n`);
});
