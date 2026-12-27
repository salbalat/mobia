/*
 * Prueba de «elegir cualquier ciudad de España para el scouting» con una app de prueba (fichero
 * temporal, usuarios de prueba). No rastrea nada: solo la API de ciudades y el filtro por ciudad.
 *
 *   node probar-scouting-ciudades.js
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mia-sciud-'));
const an = (url, ciudad, extra = {}) => ({ url, ciudad, anunciante: 'particular', zona: 'Centro', precio_pedido: 200000, m2: 80, diferencia_pct: 10, portal: 'fotocasa', clase: 'captable', ...extra });
const barrido = (ops, ciudades) => fs.writeFileSync(path.join(dir, 'actual.json'), JSON.stringify({ generado: new Date().toISOString(), universo: ops.length, mediana_ciudad_m2: 3600, prima_reformado: 1.1, umbral_pct: 7, modo: 'todos', ciudades, oportunidades: ops }));
barrido([an('https://p/M1', 'Madrid'), an('https://p/A1', 'Alicante'), an('https://p/A2', 'Alicante')],
  [{ nombre: 'Madrid', ine: '28079', universo: 1, mediana_m2: 5000 }, { nombre: 'Alicante', ine: '03014', universo: 2, mediana_m2: 2000 }]);
Object.assign(process.env, { MIA_SQLITE: path.join(dir, 'app.db'), SCOUTING_JSON: path.join(dir, 'actual.json'), SCOUTING_NUEVOS_JSON: path.join(dir, 'no-hay.json'),
  SCOUT_CIUDADES_JSON: path.join(dir, 'ciudades.json'), SCOUT_BARRIDOS_DIR: dir, SESSION_SECRET: 'prueba-' + Date.now() });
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
  const dirc = cliente(), ana = cliente(), nadie = cliente();
  await dirc('/login', { method: 'POST', body: { username: 'direccion', password: 'mediterra' } });
  await ana('/login', { method: 'POST', body: { username: 'ana', password: 'mediterra' } });

  ok((await nadie('/scouting/municipios?q=mad')).status === 401, 'sin sesión no se ve nada');
  const b = (await ana('/scouting/municipios?q=castellon')).body.data;
  ok(b[0] && b[0].ine === '12040', `buscar «castellon» → ${b[0] && b[0].nombre} (capital)`);
  const e0 = (await ana('/scouting/ciudades')).body;
  ok(e0.ciudades.length === 1 && e0.ciudades[0].ine === '46250' && !e0.guardado, 'sin elegir: Valencia capital, como siempre');
  ok(e0.barrido.ciudades.map((c) => c.nombre).join() === 'Madrid,Alicante', 'dice qué ciudades trae el barrido actual');

  const r403 = await ana('/scouting/ciudades', { method: 'PUT', body: { ciudades: ['28079'] } });
  ok(r403.status === 403, 'una agente no puede cambiar las ciudades');
  const rMal = await dirc('/scouting/ciudades', { method: 'PUT', body: { ciudades: [] } });
  ok(rMal.status === 400 && /al menos una/.test(rMal.body.error), 'lista vacía: se explica el motivo');
  const rOk = await dirc('/scouting/ciudades', { method: 'PUT', body: { ciudades: ['28079', '03014', '29067'] } });
  ok(rOk.status === 200 && rOk.body.ciudades.map((c) => c.ine).join() === '28079,03014,29067', 'dirección guarda Madrid, Alicante y Málaga');
  const guardado = JSON.parse(fs.readFileSync(path.join(dir, 'ciudades.json'), 'utf8'));
  ok(guardado.ciudades.join() === '28079,03014,29067' && guardado.por, 'queda en el fichero que lee el barrido de la mañana');
  ok((await ana('/scouting/ciudades')).body.guardado === true, 'la agente ve la lista nueva');

  const l = (await ana('/scouting?ciudad=Alicante')).body;
  ok(l.data.length === 2 && l.data.every((o) => o.ciudad === 'Alicante'), 'filtro por ciudad en la lista');
  ok(l.ciudades.length === 2, 'la lista trae las medianas de cada ciudad');

  // Barrido antiguo (sin campo ciudad): todo es Valencia.
  barrido([an('https://p/V1', undefined)], undefined);
  const v = (await ana('/scouting?ciudad=Valencia')).body;
  ok(v.data.length === 1 && v.ciudades[0].nombre === 'Valencia', 'barridos de antes: cuentan como Valencia');

  // ---- Rastrear ahora (ficheros: el servidor de casa) ----
  const vig = require('./src/vigilante-scouting');
  ok((await ana('/scouting/barrido', { method: 'POST' })).status === 403, 'una agente no puede lanzar un barrido');
  const p1 = (await dirc('/scouting/barrido', { method: 'POST' })).body;
  ok(p1.pendiente && !p1.en_marcha && p1.peticion.ciudades.join() === '28079,03014,29067', 'dirección pide un barrido: queda pendiente, con sus ciudades');
  const p2 = (await dirc('/scouting/barrido', { method: 'POST' })).body;
  ok(/Ya hay/.test(p2.nota) && p2.peticion.pedido === p1.peticion.pedido, 'pedir otra vez no duplica la petición');
  let lanzado = null;
  ok(await vig.vuelta({ lanzar: (x) => { lanzado = x; } }) === 'lanzado' && lanzado === p1.peticion.pedido, 'el vigilante del servidor la recoge y lanza el barrido');
  fs.writeFileSync(path.join(dir, 'estado-barrido.json'), JSON.stringify({ en_marcha: true, pid: process.pid, desde: new Date().toISOString(), peticion_atendida: p1.peticion.pedido }));
  const e1 = (await ana('/scouting/barrido')).body;
  ok(e1.en_marcha && !e1.pendiente, 'mientras barre, la app lo dice («en marcha»)');
  ok(await vig.vuelta({ lanzar: () => { throw new Error('no'); } }) === 'nada', 'no se lanza dos veces la misma petición');
  fs.writeFileSync(path.join(dir, 'estado-barrido.json'), JSON.stringify({ en_marcha: false, peticion_atendida: p1.peticion.pedido, ultimo: { terminado: new Date().toISOString(), ok: true } }));
  const e2 = (await ana('/scouting/barrido')).body;
  ok(!e2.en_marcha && !e2.pendiente && e2.ultimo.ok, 'al terminar: «último barrido» y se puede pedir otro');

  // ---- Nube de la UE (Vercel): lo mismo, guardado en la colección «scouting» (nube falsa en memoria) ----
  const docs = new Map();
  require.cache[require.resolve('./api/_nube')] = { exports: { USE_NUBE: true, _internals: {
    getDoc: async (c, i) => { const d = docs.get(c + '/' + i); return d ? { id: i, ...JSON.parse(d) } : null; },
    setDoc: async (c, i, o) => { docs.set(c + '/' + i, JSON.stringify(o)); return { id: i, ...o }; },
  } } };
  Object.assign(process.env, { MIA_NUBE_URL: 'https://nube.prueba', MIA_NUBE_KEY: 'k', MIA_NUBE_TOKEN: 't' });
  const n0 = (await ana('/scouting')).body;
  ok(n0.status === 'sin_datos', 'nube vacía: Scouting dice que no hay barrido (no enseña el fichero viejo)');
  const sem = await vig.sembrar();
  ok(sem.includes('ciudades') && sem.includes('actual'), 'el servidor sube a la nube la lista y el último barrido que tenía');
  await require('./src/scouting').refrescar(true);
  const n1 = (await ana('/scouting')).body;
  ok(n1.status === 'ok' && n1.data.length === 1, 'Vercel enseña el barrido que está en la nube');
  ok((await ana('/scouting/ciudades')).body.ciudades.length === 3, 'Vercel ve la lista de ciudades del servidor');
  const g = (await dirc('/scouting/ciudades', { method: 'PUT', body: { ciudades: ['41091'] } })).body;
  ok(g.ciudades[0].ine === '41091' && JSON.parse(docs.get('scouting/ciudades')).valor.ciudades.join() === '41091', 'guardar desde Vercel: va a la nube');
  ok((await dirc('/scouting/barrido', { method: 'POST' })).body.pendiente && docs.has('scouting/peticion'), '«Rastrear ahora» desde Vercel: la petición queda en la nube');
  ok(await vig.vuelta({ lanzar: () => {} }) === 'lanzado', 'y el servidor la ve allí');
  for (const k of ['MIA_NUBE_URL', 'MIA_NUBE_KEY', 'MIA_NUBE_TOKEN']) delete process.env[k];

  // ---- Copia de Vercel sin nube (27-12): solo enseña; ni guarda ciudades ni pide barridos ----
  ok((await dirc('/scouting/ciudades')).body.solo_lectura === false, 'en el servidor no es de solo lectura');
  process.env.MIA_COPIA_LECTURA = '1';
  ok((await dirc('/scouting/ciudades')).body.solo_lectura === true && (await dirc('/scouting/barrido')).body.solo_lectura === true, 'copia de Vercel: avisa de que solo enseña');
  ok((await dirc('/scouting/ciudades', { method: 'PUT', body: { ciudades: ['41091'] } })).status === 409, 'copia de Vercel: no guarda ciudades');
  ok((await dirc('/scouting/barrido', { method: 'POST' })).status === 409, 'copia de Vercel: no pide barridos');
  delete process.env.MIA_COPIA_LECTURA;

  app.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(process.exitCode ? '\nHAY FALLOS' : '\nTODO OK');
  process.exit(process.exitCode || 0);
});
