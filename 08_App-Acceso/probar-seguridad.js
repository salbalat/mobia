/*
 * Prueba de la página «Seguridad y RGPD» con una app de prueba (fichero temporal, usuarios de
 * desarrollo). Comprueba permisos, que las comprobaciones dicen la verdad y que el estado se guarda.
 *   node probar-seguridad.js      (desde 08_App-Acceso)
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mia-seg-'));
fs.mkdirSync(path.join(dir, 'copias'));
fs.writeFileSync(path.join(dir, 'copias', 'mediterra-martes.db'), 'x');
Object.assign(process.env, { MIA_SQLITE: path.join(dir, 'app.db'), MIA_COPIAS_DIR: path.join(dir, 'copias'), HOST: '100.64.0.1', SESSION_SECRET: 'prueba-' + Date.now() });
for (const v of ['MIA_USERS', 'IMAP_HOST', 'IMAP_USER', 'IMAP_PASS', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASS']) delete process.env[v];
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };

const handler = require('./api/index.js');
const app = http.createServer((q, r) => handler(q, r));
app.listen(0, '127.0.0.1', async () => {
  const port = app.address().port;
  const cliente = () => {
    let cookie = '';
    return (ruta, { method = 'GET', body } = {}) => new Promise((res, rej) => {
      const q = http.request({ host: '127.0.0.1', port, path: '/api' + ruta, method, headers: { 'Content-Type': 'application/json', Cookie: cookie } }, (r) => {
        let t = ''; r.on('data', (d) => (t += d)); r.on('end', () => { if (r.headers['set-cookie']) cookie = r.headers['set-cookie'][0].split(';')[0]; res({ status: r.statusCode, body: t ? JSON.parse(t) : null }); });
      });
      q.on('error', rej); if (body) q.write(JSON.stringify(body)); q.end();
    });
  };
  const dirc = cliente(), ana = cliente();
  await dirc('/login', { method: 'POST', body: { username: 'direccion', password: 'mediterra' } });
  await ana('/login', { method: 'POST', body: { username: 'ana', password: 'mediterra' } });

  ok((await ana('/seguridad')).status === 403, 'un agente NO puede ver la página');
  ok((await ana('/seguridad/rgpd/5', { method: 'PATCH', body: { estado: 'cumple' } })).status === 403, 'un agente NO puede cambiar estados');
  const s = (await dirc('/seguridad')).body;
  const c = Object.fromEntries(s.comprobaciones.map((x) => [x.id, x]));
  ok(s.comprobaciones.length === 7 && s.obligaciones.length === 13, `dirección ve 7 comprobaciones y 13 obligaciones`);
  ok(c.red.nivel === 'ok' && c.datos.nivel === 'ok', 'red privada y datos en el servidor propio: en verde');
  ok(c.reales.nivel === 'ok' && /Ninguno/.test(c.reales.detalle), `datos reales: «${c.reales.detalle}»`);
  ok(c.copias.nivel === 'ok' && /1 copia en el servidor/.test(c.copias.detalle), `copias: «${c.copias.detalle}»`);
  ok(c.crm.nivel === 'ok' && /Sin conectar/.test(c.crm.detalle), 'CRM sin conectar: correcto');
  ok(/Sin configurar/.test(c.correo.detalle), 'buzón sin configurar: lo dice');
  const cuenta = (l) => l.reduce((a, o) => ((a[o.estado] = (a[o.estado] || 0) + 1), a), {});
  ok(JSON.stringify(cuenta(s.obligaciones)) === JSON.stringify({ cumple: 1, en_parte: 4, falta: 7, a_valorar: 1 }), 'punto de partida = informe del 7-10 (1 / 4 / 7 / 1)');

  const p = await dirc('/seguridad/rgpd/5', { method: 'PATCH', body: { estado: 'en_parte' } });
  ok(p.status === 200 && p.body.data.estado === 'en_parte' && p.body.data.cambiado_por === 'Dirección', 'dirección cambia el estado y queda quién lo hizo');
  ok((await dirc('/seguridad')).body.obligaciones.find((o) => o.id === 5).estado === 'en_parte', 'el cambio se guarda');
  ok((await dirc('/seguridad/rgpd/5', { method: 'PATCH', body: { estado: 'inventado' } })).status === 400, 'un estado que no existe se rechaza');
  ok((await dirc('/seguridad/rgpd/99', { method: 'PATCH', body: { estado: 'cumple' } })).status === 400, 'una obligación que no existe se rechaza');

  // Si cambian las cosas, las comprobaciones cambian
  process.env.IMAP_HOST = 'mail.ejemplo.test'; process.env.IMAP_USER = 'portal@ejemplo.test'; process.env.IMAP_PASS = 'x';
  process.env.HOST = '0.0.0.0';
  const { store } = require('./api/_data');
  await store.createLead({ name: 'Persona Real', phone: '600123456', signals: [], alts: [] });
  const s2 = Object.fromEntries((await dirc('/seguridad')).body.comprobaciones.map((x) => [x.id, x]));
  ok(s2.red.nivel === 'aviso', 'si la app no está limitada a la red privada, sale en ámbar');
  ok(/Configurado/.test(s2.correo.detalle), 'con buzón, lo dice');
  ok(s2.reales.nivel === 'info' && /1 de/.test(s2.reales.detalle), `con un contacto real, lo detecta: «${s2.reales.detalle}»`);

  app.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(process.exitCode ? '\nHAY FALLOS' : '\nTODO OK');
  process.exit(process.exitCode || 0);
});
