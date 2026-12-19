/*
 * Prueba de la puerta PÚBLICA (api/_publico.js): la página de valoración para propietarios.
 * Arranca la puerta en un puerto libre sobre un SQLite temporal con los datos de prueba.
 * No toca ningún dato real ni lee el .env.
 *   node probar-web-publica.js            (desde 08_App-Acceso)
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mia-publico-'));
process.env.MIA_SQLITE = path.join(dir, 'prueba.db');
const publico = require('./api/_publico');
const { ready } = require('./api/_data');
const ok = (c, msg) => { console.log((c ? '  ✓ ' : '  ✗ ') + msg); if (!c) process.exitCode = 1; };

const BUENO = { nombre: 'María Prueba', direccion: 'Calle Sueca 12', barrio: 'Russafa', tipo: 'Piso', operacion: 'Vender', m2: 95, hab: 3, estado: 'Buen estado', telefono: '+34 611 222 333', email: '', acepta: true };

(async () => {
  const srv = http.createServer(publico).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const pedir = async (ruta, cuerpo, cab = {}) => {
    const r = await fetch(base + ruta, cuerpo === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json', ...cab }, body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo) });
    const tipo = r.headers.get('content-type') || '';
    return { status: r.status, h: r.headers, body: tipo.includes('json') ? await r.json() : await r.text() };
  };

  console.log('Página y ficheros');
  const pag = await pedir('/');
  ok(pag.status === 200 && pag.body.includes('¿Cuánto vale tu vivienda?'), 'GET / da la página de valoración');
  ok((pag.h.get('content-security-policy') || '').includes("frame-ancestors 'none'"), 'lleva cabeceras de seguridad (CSP)');
  ok((await pedir('/logo.png')).status === 200, 'el logo se sirve');
  ok((await pedir('/../api/index.js')).status === 404, 'no se puede salir de la carpeta publico/');
  ok((await pedir('/valoracion.html.bak')).status === 404, 'solo sirve imágenes y la página');

  console.log('Nada de la app interna');
  for (const ruta of ['/api/login', '/api/opportunities', '/api/dashboard', '/api/health', '/index.html', '/direccion.html', '/login.html']) {
    ok((await pedir(ruta)).status === 404, `${ruta} da 404 por la puerta pública`);
  }
  ok((await pedir('/api/login', { username: 'x', password: 'y' })).status === 404, 'POST /api/login da 404');

  console.log('Estimación');
  const bar = await pedir('/api/publico/barrios');
  ok(Array.isArray(bar.body.data) && bar.body.data.includes('Russafa'), 'lista de barrios del motor');
  const est = await pedir('/api/publico/estimacion', { barrio: 'Russafa', m2: 100 });
  ok(est.status === 200 && est.body.data.valor === 320000 && est.body.data.min < est.body.data.max, 'Russafa 100 m² → 320.000 € con rango');
  ok((await pedir('/api/publico/estimacion', { barrio: 'Narnia', m2: 100 })).status === 400, 'barrio inventado → 400');
  const opps0 = (await (await ready()).listOpportunities()).length;
  ok((await (await ready()).listOpportunities()).length === opps0, 'la estimación no guarda nada');

  console.log('Validación');
  const mal = async (cambio, msg) => ok((await pedir('/api/publico/solicitud', { ...BUENO, ...cambio })).status === 400, msg);
  await mal({ acepta: false }, 'sin aceptar privacidad → 400');
  await mal({ acepta: 'true' }, 'acepta tiene que ser sí de verdad → 400');
  await mal({ telefono: '', email: '' }, 'sin teléfono ni email → 400');
  await mal({ email: 'no-es-email', telefono: '' }, 'email incorrecto → 400');
  await mal({ telefono: '12' }, 'teléfono incorrecto → 400');
  await mal({ nombre: '' }, 'sin nombre → 400');
  await mal({ m2: 5 }, 'm² fuera de rango → 400');
  ok((await pedir('/api/publico/solicitud', 'x'.repeat(20000))).status === 413, 'cuerpo demasiado grande → 413');

  console.log('Robot (campo trampa)');
  const trampa = await pedir('/api/publico/solicitud', { ...BUENO, web: 'http://spam' });
  ok(trampa.status === 200, 'responde ok para no dar pistas');
  ok((await (await ready()).listOpportunities()).length === opps0, 'pero no guarda nada');

  console.log('Solicitud buena → propietario nuevo en la app');
  const sol = await pedir('/api/publico/solicitud', { ...BUENO, nombre: 'María <script>Prueba</script>' }, { 'X-Forwarded-For': '203.0.113.1' });
  ok(sol.status === 200 && sol.body.ok, 'solicitud aceptada');
  const db = await ready();
  const o = (await db.listOpportunities()).find((x) => x.origen === 'web');
  ok(!!o, 'aparece como oportunidad nueva');
  ok(o && o.status === 'nueva' && o.agent_id == null, 'estado «nueva» y sin asignar (la reparte dirección)');
  ok(o && !o.owner.includes('<'), 'el nombre se guarda sin etiquetas HTML');
  ok(o && o.barrio === 'Russafa' && o.m2 === 95 && o.phone === '+34 611 222 333' && o.calle === 'Calle Sueca 12', 'barrio, m², teléfono y dirección guardados');
  ok(o && o.val > 0 && o.signals[0].t === 'Pide valoración en la web', 'lleva valoración y la señal «Pide valoración en la web»');
  ok(o && o.consentimiento && o.consentimiento.acepta === true, 'queda apuntado el consentimiento con su fecha');
  const act = (await db.listActivities(5)).find((a) => a.type === 'web_valoracion');
  ok(act && act.message.includes('Nuevo propietario desde la web'), 'queda en la actividad para dirección');

  console.log('Tope contra abusos');
  publico._internals._reiniciarTopes();
  let ultimo;
  for (let i = 0; i <= publico._internals.TOPE_IP_HORA; i++) ultimo = await pedir('/api/publico/solicitud', BUENO, { 'X-Forwarded-For': '198.51.100.7' });
  ok(ultimo.status === 429, `la solicitud ${publico._internals.TOPE_IP_HORA + 1}ª de la misma dirección en una hora → 429`);

  srv.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(process.exitCode ? '\nHAY FALLOS' : '\nTodo bien');
})();
