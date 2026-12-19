/*
 * Prueba del resumen de captación del Panel de dirección con datos INVENTADOS de resultado conocido:
 * 3 barridos (temporales) y 4 particulares pasados a campañas en distintas etapas. No toca datos reales.
 *   node probar-captacion.js      (desde 08_App-Acceso)
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mia-capt-'));
const o = (url, anunciante, precio = 300000, extra = {}) => ({ url, anunciante, precio_pedido: precio, zona: 'Russafa', direccion: 'Carrer de Prueba ' + url.slice(-2), m2: 90, habitaciones: 3, portal: 'fotocasa', clase: 'captable', diferencia_pct: 10, precio_mercado: 330000, ...extra });
const b1 = { generado: '2026-10-07T07:00:00Z', oportunidades: [o('https://p/P1', 'particular'), o('https://p/A1', 'agencia')] };
const b2 = { generado: '2026-10-08T07:00:00Z', oportunidades: [o('https://p/P1', 'particular'), o('https://p/P2', 'particular'), o('https://p/A1', 'agencia')] };
const b3 = { generado: '2026-10-09T07:00:00Z', universo: 6, mediana_ciudad_m2: 3600, prima_reformado: 1.1, umbral_pct: 7, modo: 'todos', oportunidades: [o('https://p/P1', 'particular', 280000), o('https://p/P2', 'particular'), o('https://p/P3', 'particular'), o('https://p/P4', 'particular'), o('https://p/A1', 'agencia'), o('https://p/A2', 'agencia')] };
fs.writeFileSync(path.join(dir, 'oportunidades-2026-10-07.json'), JSON.stringify(b1));
fs.writeFileSync(path.join(dir, 'oportunidades-2026-10-08.json'), JSON.stringify(b2));
fs.writeFileSync(path.join(dir, 'oportunidades-2026-10-09.json'), JSON.stringify(b3));
fs.writeFileSync(path.join(dir, 'actual.json'), JSON.stringify(b3));
fs.writeFileSync(path.join(dir, 'nuevos-actual.json'), JSON.stringify({ barrido_generado: b3.generado, n_nuevos: 2, total_particulares: 4, nuevos: ['https://p/P3', 'https://p/P4'] }));
process.env.SCOUT_BARRIDOS_DIR = dir;
require('../10_SuperAgente-Scouting/historial').generar(dir);

Object.assign(process.env, { MIA_SQLITE: path.join(dir, 'app.db'), SCOUTING_JSON: path.join(dir, 'actual.json'), SESSION_SECRET: 'prueba-' + Date.now() });
delete process.env.SCOUTING_NUEVOS_JSON; delete process.env.SCOUTING_HISTORIAL_JSON; delete process.env.MIA_USERS;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };

const handler = require('./api/index.js');
const app = http.createServer((q, r) => handler(q, r));
app.listen(0, '127.0.0.1', async () => {
  const cliente = () => { let cookie = ''; return (ruta, { method = 'GET', body } = {}) => new Promise((res, rej) => {
    const q = http.request({ host: '127.0.0.1', port: app.address().port, path: '/api' + ruta, method, headers: { 'Content-Type': 'application/json', Cookie: cookie } }, (r) => {
      let t = ''; r.on('data', (d) => (t += d)); r.on('end', () => { if (r.headers['set-cookie']) cookie = r.headers['set-cookie'][0].split(';')[0]; res({ status: r.statusCode, body: t ? JSON.parse(t) : null }); }); });
    q.on('error', rej); if (body) q.write(JSON.stringify(body)); q.end(); }); };
  const dirc = cliente(), ana = cliente();
  await dirc('/login', { method: 'POST', body: { username: 'direccion', password: 'mediterra' } });
  await ana('/login', { method: 'POST', body: { username: 'ana', password: 'mediterra' } });
  try {
    ok((await ana('/captacion')).status === 403, 'un agente NO ve el resumen de captación');
    let c = (await dirc('/captacion')).body;
    ok(c.barrido.particulares === 4 && c.barrido.nuevos === 2 && c.barrido.bajan === 1, `último barrido: 4 particulares, 2 nuevos, 1 ha bajado (${c.barrido.particulares}, ${c.barrido.nuevos}, ${c.barrido.bajan})`);
    ok(c.campanas.pasados === 0 && c.campanas.por_agente.length === 0, 'sin campañas: todo a cero, sin inventar');
    ok(JSON.stringify(c.serie.map((x) => x.nuevos)) === JSON.stringify([null, 1, 2]), `particulares nuevos por barrido: (primero sin comparar), 1, 2 → ${JSON.stringify(c.serie.map((x) => x.nuevos))}`);

    // Pasar 4 particulares a una campaña y moverlos de etapa
    const r1 = (await dirc('/scouting/a-campana', { method: 'POST', body: { url: 'https://p/P1', nueva: true } })).body; const cid = r1.campana.id;
    await ana('/scouting/a-campana', { method: 'POST', body: { url: 'https://p/P2', campana_id: cid } });
    const r3 = (await dirc('/scouting/a-campana', { method: 'POST', body: { url: 'https://p/P3', campana_id: cid } })).body;
    const r4 = (await dirc('/scouting/a-campana', { method: 'POST', body: { url: 'https://p/P4', campana_id: cid } })).body;
    await dirc(`/campanas/${cid}/contactos/${r3.contacto_id}`, { method: 'PATCH', body: { etapa: 'interesado', agente_id: 2 } });
    await dirc(`/campanas/${cid}/contactos/${r4.contacto_id}`, { method: 'PATCH', body: { etapa: 'no_interesado' } });
    // Un contacto que NO viene de Scouting no debe contar
    await dirc(`/campanas/${cid}/contactos`, { method: 'POST', body: { csv: 'nombre;email\nCliente CSV;csv@prueba.test' } });

    c = (await dirc('/captacion')).body;
    ok(c.campanas.pasados === 4 && c.campanas.interesados === 1 && c.campanas.no_interesados === 1, `en campañas: 4 pasados, 1 interesado, 1 no interesado (${c.campanas.pasados}, ${c.campanas.interesados}, ${c.campanas.no_interesados}); el contacto de CSV no cuenta`);
    const et = Object.fromEntries(c.campanas.por_etapa.map((e) => [e.id, e.n]));
    ok(et.pendiente_envio === 2 && et.interesado === 1 && et.no_interesado === 1, `por etapa: 2 pendientes, 1 interesado, 1 no interesado (${JSON.stringify(et)})`);
    const ag = Object.fromEntries(c.campanas.por_agente.map((a) => [a.nombre, [a.total, a.interesados]]));
    const nombre2 = c.campanas.por_agente.find((a) => a.id === 2);
    ok(ag['Ana M.'] && ag['Ana M.'][0] === 1 && nombre2 && nombre2.total === 1 && nombre2.interesados === 1 && ag['Sin asignar'] && ag['Sin asignar'][0] === 2, `por agente: Ana 1, ${nombre2 && nombre2.nombre} 1 (1 interesado), sin asignar 2 (${JSON.stringify(ag)})`);
  } catch (e) { console.error('ERROR', e); process.exitCode = 1; }
  app.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(process.exitCode ? '\nHAY FALLOS' : '\nTODO OK');
  process.exit(process.exitCode || 0);
});
