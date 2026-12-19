/*
 * Prueba de Inmovilla en SOLO LECTURA y POR EXPEDIENTE con un «Inmovilla de mentira» (servidor local
 * que apunta cada orden que le llega). No se conecta al Inmovilla real ni usa ninguna llave real.
 *   node probar-inmovilla.js      (desde 08_App-Acceso)
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const llegadas = [];   // {method, path, params}
const respuestas = (u) => {
  const p = u.pathname.replace(/^\/api\/v1/, ''), q = Object.fromEntries(u.searchParams);
  if (p === '/enums/') return q.zonas !== undefined ? { zonas: [{ key: 1, nombre: 'Russafa' }] } : { tipos: [{ key: 2, nombre: 'Piso' }] };
  if (p === '/clientes/') return { clientes: [{ cod_cli: Number(q.cod_cli), nombre: 'Cliente de mentira' }] };
  if (p === '/clientes/buscar/') return { clientes: [{ cod_cli: 9, telefono1: q.telefono }] };
  if (p === '/demandas/') return { demandas: [{ cod_dem: Number(q.cod_dem) }] };
  if (p === '/propietarios/') return { propietarios: [{ cod_cli: 7, nombre: 'Ana', apellidos: 'Prueba', telefono1: '600000000', email: 'ana@prueba.test' }] };
  if (p === '/propiedades/' && q.leads) return { leads: [{ contact_firstname: 'Lead', contact_email: 'lead@prueba.test', source: 'Idealista', date: q.dateStart }] };
  if (p === '/propiedades/') return { propiedades: [{ cod_ofer: Number(q.cod_ofer) || 5, ref: q.ref || 'R5', key_zona: 1, key_tipo: 2, precio: 210000, metros: 80, habitaciones: 3 }] };
  if (p === '/seguimientos/search/') return [];
  return { error: 'ruta de mentira no prevista' };
};
const falso = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  llegadas.push({ method: req.method, path: u.pathname.replace(/^\/api\/v1/, ''), params: Object.fromEntries(u.searchParams), token: req.headers.token });
  res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(respuestas(u)));
});

falso.listen(0, '127.0.0.1', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mia-inmo-'));
  Object.assign(process.env, { INMOVILLA_BASE: `http://127.0.0.1:${falso.address().port}/api/v1`, INMOVILLA_TOKEN: 'llave-de-mentira', MOCK_MODE: 'false',
    MIA_SQLITE: path.join(dir, 'app.db'), SESSION_SECRET: 'prueba-' + Date.now() });
  for (const v of ['MIA_USERS', 'INMOVILLA_ESCRITURA']) delete process.env[v];
  const escrituras = () => llegadas.filter((x) => x.method !== 'GET');
  try {
    const inm = require('./src/inmovilla');
    ok(!inm.MOCK && !inm.ESCRITURA, 'modo real (con llave) y escritura cerrada');

    // 1. La puerta: nada que no sea GET sale
    let e = null; try { await inm.call('/clientes/', { method: 'POST', body: { nombre: 'x' } }); } catch (x) { e = x; }
    ok(e && /solo lectura/.test(e.message) && escrituras().length === 0, `una escritura directa se rechaza antes de salir («${e && e.message}»)`);
    for (const [n, f] of [['upsertContacto', () => inm.upsertContacto({ nombre: 'x' })], ['upsertDemanda', () => inm.upsertDemanda({})], ['asignarAgente', () => inm.asignarAgente(1, 'Ana')], ['registrarSeguimiento', () => inm.registrarSeguimiento(1, 't')], ['crearVisita', () => inm.crearVisita(1, 'R', null)]]) {
      const r = await f(); ok(r.mode === 'solo_lectura', `${n}: no escribe (modo «solo_lectura»)`);
    }

    // 2. Los 4 caminos de la app que antes escribían
    const handler = require('./api/index.js');
    const app = http.createServer((q, r) => handler(q, r));
    await new Promise((r) => app.listen(0, '127.0.0.1', r));
    let cookie = '';
    const api = (ruta, { method = 'GET', body } = {}) => new Promise((res, rej) => {
      const q = http.request({ host: '127.0.0.1', port: app.address().port, path: '/api' + ruta, method, headers: { 'Content-Type': 'application/json', Cookie: cookie } }, (r) => {
        let t = ''; r.on('data', (d) => (t += d)); r.on('end', () => { if (r.headers['set-cookie']) cookie = r.headers['set-cookie'][0].split(';')[0]; res({ status: r.statusCode, body: t ? JSON.parse(t) : null }); }); });
      q.on('error', rej); if (body) q.write(JSON.stringify(body)); q.end(); });
    await api('/login', { method: 'POST', body: { username: 'direccion', password: 'mediterra' } });
    const leads = (await api('/leads')).body.data, opps = (await api('/opportunities')).body.data;
    const l = leads.find((x) => !x.responded) || leads[0], o = opps[0];
    const r1 = await api(`/leads/${l.id}/respond`, { method: 'POST' });
    const r2 = await api(`/opportunities/${o.id}/capture`, { method: 'POST' });
    const r3 = await api(`/leads/${l.id}/assign`, { method: 'POST', body: { agent_id: 2 } });
    const r4 = await api(`/leads/${l.id}/visit`, { method: 'POST' });
    ok([r1, r2, r3, r4].every((r) => r.status === 200), `respuesta automática, captar, asignar y visita siguen funcionando en la app (${[r1, r2, r3, r4].map((r) => r.status).join(', ')})`);
    ok(escrituras().length === 0, `al Inmovilla de mentira NO le ha llegado ninguna escritura (llegadas: ${llegadas.length}, escrituras: ${escrituras().length})`);
    const act = (await api('/activities')).body;
    const lista = Array.isArray(act) ? act : (act && act.data) || [];
    ok(lista.some((a) => /no se escribe en Inmovilla/.test(a.message || '')), 'la actividad dice «no se escribe en Inmovilla (solo lectura)»');

    // 3. Lectura por expediente
    llegadas.length = 0;
    const c = await inm.getCliente(7), p = await inm.getPropiedad({ cod_ofer: 5 }), d = await inm.getDemanda(3), pr = await inm.getPropietario({ cod_cli: 7 }), b = await inm.buscarCliente({ telefono: '600000000' });
    const rutas = llegadas.map((x) => `${x.path}?${new URLSearchParams(x.params)}`);
    ok(rutas.includes('/clientes/?cod_cli=7') && rutas.includes('/propiedades/?cod_ofer=5') && rutas.includes('/demandas/?cod_dem=3') && rutas.includes('/propietarios/?cod_cli=7') && rutas.some((x) => x.startsWith('/clientes/buscar/?telefono=600000000')), 'cada lectura pide UN expediente por su código, con las rutas de la documentación oficial');
    ok(c.cod_cli === 7 && p.ref === 'R5' && p.barrio === 'Russafa' && d.cod_dem === 3 && pr.owner === 'Ana Prueba' && b.cod_cli === 9, 'devuelven la ficha de ese expediente');
    ok(llegadas.every((x) => x.token === 'llave-de-mentira'), 'todas las peticiones llevan la llave en la cabecera');
    let e2 = null; try { await inm.getCliente(''); } catch (x) { e2 = x; } ok(e2 && /Falta cod_cli/.test(e2.message), 'sin código no se pide nada');
    ok(typeof inm.getCartera === 'undefined' && typeof inm.getPropietarios === 'undefined', 'ya no existen las descargas de toda la cartera ni de todos los propietarios');

    // 4. Comprobación de la conexión: solo zonas y tipos
    llegadas.length = 0; const pr2 = await inm.probe();
    ok(llegadas.length === 2 && llegadas.every((x) => x.path === '/enums/') && pr2.solo_lectura === true, `la comprobación de la conexión solo lee zonas y tipos (${llegadas.map((x) => x.path).join(', ')})`);

    // 5. Campañas: lecturas por fechas de la campaña
    llegadas.length = 0;
    const camp = (await api('/campanas', { method: 'POST', body: { nombre: 'Prueba Inmovilla', fecha_envio: '2026-10-01' } })).body.data;
    const s = await api(`/campanas/${camp.id}/sync`, { method: 'POST' });
    const leadsReq = llegadas.find((x) => x.params.leads), segReq = llegadas.find((x) => x.path === '/seguimientos/search/');
    ok(s.status === 200 && segReq && segReq.params.fechaalta_desde === '2026-10-01', 'Campañas: seguimientos desde la fecha de la campaña');
    ok(leadsReq && leadsReq.params.dateStart === '2026-10-01' && /^\d{4}-\d{2}-\d{2}$/.test(leadsReq.params.dateEnd), `Campañas: leads desde la fecha de la campaña (arreglado: antes salían fechas erróneas) (${leadsReq && leadsReq.params.dateStart} → ${leadsReq && leadsReq.params.dateEnd})`);
    ok(escrituras().length === 0, 'Campañas tampoco escribe');
    app.close();
  } catch (x) { console.error('ERROR', x); process.exitCode = 1; }
  falso.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(process.exitCode ? '\nHAY FALLOS' : '\nTODO OK');
  process.exit(process.exitCode || 0);
});
