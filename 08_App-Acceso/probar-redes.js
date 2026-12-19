/*
 * Pruebas de «Fichas para redes» (src/redes.js y /api/redes/*). Sin red y sin clave real:
 * la IA es DE MENTIRA (un fetch falso) y los datos van a una base SQLite temporal.
 * Comprueba: plantilla sin IA (honesta, con referencia y precio exactos), IA correcta, IA caída,
 * IA que se niega, respuesta incompleta, que no salen datos del propietario, y la ruta con sesión.
 *   node probar-redes.js      (desde 08_App-Acceso)
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mia-redes-'));
Object.assign(process.env, { MIA_SQLITE: path.join(dir, 'app.db'), SESSION_SECRET: 'prueba-' + Date.now() });
delete process.env.ANTHROPIC_API_KEY; delete process.env.MIA_USERS;

let fallos = 0;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) { fallos++; process.exitCode = 1; } };
const redes = require('./src/redes');

const PISO = { id: 7, ref: 'CM-4321', barrio: 'Russafa', tipo: 'Ático', m2: 110, price: 495000, owner: 'Fulanita Pérez', telefono: '600000000' };
const EXTRAS = { habitaciones: '3', banos: '2', rasgos: ['Terraza', 'Ascensor'], notas: 'Orientación sur' };
const respuesta = (cuerpo, status = 200) => async () => ({ ok: status < 400, status, json: async () => cuerpo });
const piezasIA = { instagram: { titulo: 'Ático en Russafa', texto: 'Texto IA · Ref. CM-4321', hashtags: ['#Russafa'] }, facebook: { titulo: 't', texto: 'f', hashtags: [] } };

(async () => {
  console.log('Plantilla (sin clave de IA)');
  ok(redes.modo() === 'plantilla', 'sin ANTHROPIC_API_KEY el modo es plantilla');
  const p = await redes.generar({ prop: PISO, extras: EXTRAS });
  ok(p.modo === 'plantilla' && Object.keys(p.piezas).join() === 'instagram,facebook,tiktok,whatsapp', 'saca las 4 redes');
  const todo = JSON.stringify(p.piezas);
  ok(Object.values(p.piezas).every((x) => x.texto.includes('CM-4321')), 'todas llevan la referencia');
  ok(todo.includes('495.000 €') && todo.includes('3 hab.') && todo.includes('110 m²'), 'precio, habitaciones y metros exactos');
  ok(!todo.includes('Fulanita') && !todo.includes('600000000'), 'no sale nada del propietario');
  ok(p.piezas.instagram.hashtags.includes('#Russafa'), 'hashtag del barrio');
  const solo = await redes.generar({ prop: PISO, extras: {}, redes: ['whatsapp', 'inventada'] });
  ok(Object.keys(solo.piezas).join() === 'whatsapp', 'solo las redes pedidas y conocidas');
  const sinPrecio = await redes.generar({ prop: { ...PISO, price: 0 }, extras: {} });
  ok(!JSON.stringify(sinPrecio.piezas).includes(' 0 €'), 'sin precio no se inventa una cifra');

  console.log('Con IA (fetch de mentira)');
  process.env.ANTHROPIC_API_KEY = 'clave-de-prueba';
  let enviado = null;
  const bien = async (url, opt) => { enviado = JSON.parse(opt.body); return respuesta({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(piezasIA) }] })(); };
  const c = await redes.generar({ prop: PISO, extras: EXTRAS, redes: ['instagram', 'facebook'], fetchImpl: bien });
  ok(c.modo === 'claude' && c.piezas.instagram.texto === 'Texto IA · Ref. CM-4321', 'usa el texto de la IA');
  ok(enviado.model === 'claude-opus-5-5' && enviado.output_config.format.type === 'json_schema', 'modelo y salida estructurada');
  ok(!JSON.stringify(enviado).includes('Fulanita'), 'a la IA no le llegan datos del propietario');
  const caida = await redes.generar({ prop: PISO, fetchImpl: async () => { throw new Error('sin red'); } });
  ok(caida.modo === 'plantilla' && /sin red/.test(caida.aviso) && caida.piezas.instagram, 'IA caída → plantilla con aviso');
  const error = await redes.generar({ prop: PISO, fetchImpl: respuesta({ error: {} }, 529) });
  ok(error.modo === 'plantilla' && /529/.test(error.aviso), 'IA con error HTTP → plantilla');
  const niega = await redes.generar({ prop: PISO, fetchImpl: respuesta({ stop_reason: 'refusal', content: [] }) });
  ok(niega.modo === 'plantilla' && /no quiso/.test(niega.aviso), 'IA que se niega → plantilla');
  const corta = await redes.generar({ prop: PISO, redes: ['instagram', 'tiktok'], fetchImpl: respuesta({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ instagram: piezasIA.instagram }) }] }) });
  ok(corta.modo === 'plantilla' && /incompleta/.test(corta.aviso), 'respuesta incompleta → plantilla');
  delete process.env.ANTHROPIC_API_KEY;

  console.log('Ruta /api/redes');
  const auth = require('./src/auth');
  const handler = require('./api/index.js');
  const app = http.createServer((q, r) => handler(q, r));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  const pedir = (ruta, { method = 'GET', body, cookie = '' } = {}) => new Promise((res, rej) => {
    const q = http.request({ host: '127.0.0.1', port: app.address().port, path: '/api' + ruta, method, headers: { 'Content-Type': 'application/json', Cookie: cookie } }, (r) => {
      let t = ''; r.on('data', (d) => (t += d)); r.on('end', () => res({ status: r.statusCode, body: t ? JSON.parse(t) : null }));
    });
    q.on('error', rej); if (body) q.write(JSON.stringify(body)); q.end();
  });
  const cookie = auth.COOKIE + '=' + auth.sign({ uid: 1, role: 'vendedor', agent_id: 1, name: 'Agente Prueba', username: 'prueba' });
  ok((await pedir('/redes/estado')).status === 401, 'sin sesión no entra');
  const est = await pedir('/redes/estado', { cookie });
  ok(est.status === 200 && est.body.ia === 'plantilla' && est.body.redes.instagram, 'estado con sesión');
  const cartera = (await pedir('/properties', { cookie })).body.data;
  const ref = cartera[0].ref;
  const gen = await pedir('/redes/generar', { method: 'POST', cookie, body: { ref, extras: EXTRAS, redes: ['instagram'] } });
  ok(gen.status === 200 && gen.body.piezas.instagram.texto.includes(ref), 'genera para un inmueble real de la cartera (' + ref + ')');
  ok((await pedir('/redes/generar', { method: 'POST', cookie, body: { ref: 'NO-EXISTE' } })).status === 404, 'referencia que no está → 404');
  app.close();

  console.log(fallos ? `\n${fallos} prueba(s) fallan` : '\nTodas las pruebas pasan');
  fs.rmSync(dir, { recursive: true, force: true });
})();
