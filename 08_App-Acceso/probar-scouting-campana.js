/*
 * Prueba de «del anuncio a la campaña en un clic» con una app de prueba (fichero temporal, usuarios de
 * desarrollo) y un barrido inventado (2 particulares, 1 agencia). No toca datos reales.
 *   node probar-scouting-campana.js      (desde 08_App-Acceso)
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mia-scamp-'));
const an = (url, anunciante, extra = {}) => ({ url, anunciante, zona: 'Russafa', direccion: 'Carrer de Prueba, 1, Valencia', precio_pedido: 620000, precio_mercado: 934360, diferencia_pct: 33.6, m2: 140, portal: 'fotocasa', clase: 'revisar_ya', ...extra });
fs.writeFileSync(path.join(dir, 'actual.json'), JSON.stringify({ generado: new Date().toISOString(), universo: 3, mediana_ciudad_m2: 3600, prima_reformado: 1.1, umbral_pct: 7, modo: 'todos',
  oportunidades: [an('https://p/A', 'particular'), an('https://p/B', 'particular', { zona: 'Benimaclet', diferencia_pct: -5 }), an('https://p/C', 'agencia')] }));
Object.assign(process.env, { MIA_SQLITE: path.join(dir, 'app.db'), SCOUTING_JSON: path.join(dir, 'actual.json'), SCOUTING_NUEVOS_JSON: path.join(dir, 'no-hay.json'), SESSION_SECRET: 'prueba-' + Date.now() });
delete process.env.MIA_USERS;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };

const handler = require('./api/index.js');
const app = http.createServer((q, r) => handler(q, r));
app.listen(0, '127.0.0.1', async () => {
  const port = app.address().port;
  const cliente = () => { let cookie = ''; return (ruta, { method = 'GET', body } = {}) => new Promise((res, rej) => {
    const q = http.request({ host: '127.0.0.1', port, path: '/api' + ruta, method, headers: { 'Content-Type': 'application/json', Cookie: cookie } }, (r) => {
      let t = ''; r.on('data', (d) => (t += d)); r.on('end', () => { if (r.headers['set-cookie']) cookie = r.headers['set-cookie'][0].split(';')[0]; res({ status: r.statusCode, body: t ? JSON.parse(t) : null }); }); });
    q.on('error', rej); if (body) q.write(JSON.stringify(body)); q.end(); }); };
  const dirc = cliente(), ana = cliente();
  await dirc('/login', { method: 'POST', body: { username: 'direccion', password: 'mediterra' } });
  await ana('/login', { method: 'POST', body: { username: 'ana', password: 'mediterra' } });

  const r1 = await dirc('/scouting/a-campana', { method: 'POST', body: { url: 'https://p/A', nueva: true } });
  ok(r1.status === 200 && r1.body.nuevo && /^Captación de particulares/.test(r1.body.campana.nombre), `«Nueva campaña de captación»: creada «${r1.body.campana && r1.body.campana.nombre}» con el anuncio dentro`);
  const cid = r1.body.campana.id;
  const c = (await dirc(`/campanas/${cid}/contactos`)).body.data.find((x) => x.anuncio && x.anuncio.url === 'https://p/A');
  ok(c && c.etapa === 'pendiente_envio' && c.origen === 'scouting', 'entra en «Pendiente de envío», con origen Scouting');
  ok(c && c.nombre === 'Particular · Carrer de Prueba · Russafa' && !c.email && !c.telefono, `nombre descriptivo y sin datos de la persona («${c && c.nombre}»)`);
  ok(c && /Piden 620\.000 € · mercado de su barrio 934\.360 € \(33,6 % por debajo\) · 140 m² · fotocasa/.test(c.nota), `nota automática: «${c && c.nota}»`);
  ok(c && c.agente_id === null, 'pasado por la dirección: queda sin asignar');

  const r2 = await dirc('/scouting/a-campana', { method: 'POST', body: { url: 'https://p/A', campana_id: cid } });
  const n = (await dirc(`/campanas/${cid}/contactos`)).body.data.filter((x) => x.anuncio && x.anuncio.url === 'https://p/A').length;
  ok(r2.status === 200 && r2.body.nuevo === false && n === 1, 'pulsar otra vez no lo duplica');

  const r3 = await ana('/scouting/a-campana', { method: 'POST', body: { url: 'https://p/B', campana_id: cid } });
  const cb = (await dirc(`/campanas/${cid}/contactos`)).body.data.find((x) => x.anuncio && x.anuncio.url === 'https://p/B');
  ok(r3.status === 200 && cb && cb.agente_id === 1, 'pasado por un agente (Ana): queda asignado a él');
  ok(cb && /5 % por encima/.test(cb.nota), 'si pide por encima de su barrio, la nota lo dice');

  const r4 = await dirc('/scouting/a-campana', { method: 'POST', body: { url: 'https://p/C', campana_id: cid } });
  ok(r4.status === 400 && /particular/.test(r4.body.error), `anuncio de agencia: rechazado («${r4.body.error}»)`);
  const r5 = await dirc('/scouting/a-campana', { method: 'POST', body: { url: 'https://p/INVENTADO', campana_id: cid } });
  ok(r5.status === 400 && /barrido actual/.test(r5.body.error), `enlace que no está en el barrido: rechazado («${r5.body.error}»)`);

  const en = (await dirc('/scouting/en-campanas')).body;
  ok(en['https://p/A'] && en['https://p/A'][0] === r1.body.campana.nombre && en['https://p/B'] && !en['https://p/C'], 'Scouting sabe en qué campaña está cada anuncio');

  // El resto de Campañas sigue igual: importar por CSV no choca con los anuncios
  const imp = (await dirc(`/campanas/${cid}/contactos`, { method: 'POST', body: { csv: 'nombre;email\nCliente Prueba;cliente@prueba.test' } })).body;
  ok(imp.nuevos === 1 && imp.repetidos === 0, 'importar contactos por CSV sigue funcionando');

  app.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(process.exitCode ? '\nHAY FALLOS' : '\nTODO OK');
  process.exit(process.exitCode || 0);
});
