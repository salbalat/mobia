/*
 * Prueba del almacén SQLite del servidor (api/_sqlite.js) con las MISMAS comprobaciones
 * que probar-firestore.js y probar-campanas-firestore.js, sobre un fichero temporal con
 * los datos de prueba de Valencia. No toca ningún dato real ni lee el .env.
 *   node probar-sqlite.js            (desde 08_App-Acceso)
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mia-sqlite-'));
const FICHERO = path.join(dir, 'prueba.db');

// Segunda vuelta (proceso hijo): solo comprueba que lo escrito sigue ahí tras reiniciar.
if (process.argv[2] === '--releer') {
  process.env.MIA_SQLITE = process.argv[3];
  const { ready } = require('./api/_data');
  ready().then(async (db) => {
    const o = (await db.listOpportunities()).find((x) => x.owner === '__PERSISTE__');
    console.log(o && o.status === 'contactada' ? 'PERSISTE' : 'NO PERSISTE');
  });
  return;
}

process.env.MIA_SQLITE = FICHERO;
const { ready, backend } = require('./api/_data');
const { campanas, parsearCSV } = require('./api/_campanas');
const ok = (c, msg) => { console.log((c ? '  ✓ ' : '  ✗ ') + msg); if (!c) process.exitCode = 1; };

(async () => {
  console.log('backend:', backend, '· fichero', FICHERO);
  ok(backend === 'sqlite', 'el almacén activo es SQLite');
  const db = await ready();

  const opps = await db.listOpportunities();
  const leads = await db.listLeads();
  const props = await db.listProperties();
  const acts = await db.listActivities(5);
  console.log(`  oportunidades ${opps.length} · leads ${leads.length} · inmuebles ${props.length} · actividades(5) ${acts.length}`);
  ok(opps.length > 0 && leads.length > 0 && props.length > 0, 'siembra los datos de prueba al estar vacío');
  ok(acts[0] && acts[0].type === 'seed', 'deja constancia de la siembra en actividades');
  ok(opps.every((o) => typeof o.id === 'number') && opps[0].score >= opps[opps.length - 1].score, 'ids numéricos y orden por score desc');
  ok(Array.isArray(opps[0].signals) && 'asc' in opps[0], 'signals como array y campo asc mapeado desde ascensor');
  ok(leads.every((l) => typeof l.responded === 'boolean'), 'responded booleano en leads');

  const p = await db.getPropertyByRef(props[0].ref);
  ok(p && p.ref === props[0].ref, 'getPropertyByRef por consulta de igualdad');
  const f1 = await db.listOpportunities({ barrio: opps[0].barrio });
  ok(f1.length && f1.every((o) => o.barrio === opps[0].barrio), 'filtro por barrio');
  const f2 = await db.listOpportunities({ q: opps[0].owner.split(' ')[0].toLowerCase() });
  ok(f2.some((o) => o.id === opps[0].id), 'búsqueda por texto');

  const nuevo = await db.createOpportunity({ owner: '__PERSISTE__', barrio: 'Russafa', calle: 'Carrer de Prueba', num: 1, m2: 80, hab: 3, estado: 'Buen estado', planta: 'Intermedia', asc: 'Sí', ext: 'Exterior luminoso', score: 1, val: 1, phone: '000', signals: [{ t: 'prueba', w: 1, max: 1 }] });
  ok(typeof nuevo.id === 'number' && !opps.some((o) => o.id === nuevo.id), `createOpportunity → id nuevo ${nuevo.id} sin colisión`);
  await db.updateOpportunity(nuevo.id, { status: 'contactada', asc: 'No' });
  const leido = await db.getOpportunity(nuevo.id);
  ok(leido && leido.status === 'contactada' && leido.asc === 'No', 'updateOpportunity + getOpportunity (asc↔ascensor)');
  await db.logActivity({ type: 'prueba', entity: 'opportunity', entity_id: nuevo.id, message: '__PRUEBA__', meta: { k: 1 }, agent_id: null });
  ok((await db.listActivities(3))[0].message === '__PRUEBA__', 'logActivity y listActivities (más reciente primero)');

  const firma = await db.createFirma({ doc: 'Hoja de encargo', estado: 'borrador' });
  await db.updateFirma(firma.id, { estado: 'enviada' });
  ok((await db.getFirma(firma.id)).estado === 'enviada', 'firmas: crear, actualizar y leer');

  const lead = await db.createLead({ name: '__L__', signals: [], alts: [], responded: false });
  await db.updateLead(lead.id, { responded: true });
  ok((await db.getLead(lead.id)).responded === true, 'leads: crear y marcar respondido');
  await db.deleteLead(lead.id);
  ok(!(await db.getLead(lead.id)), 'deleteLead');

  let error = null;
  try { await db.updateOpportunity(999999, { status: 'x' }); } catch (e) { error = e; }
  ok(error, 'actualizar un registro que no existe da error (como Firestore)');

  // Reinicio: otro proceso abre el mismo fichero y ve lo guardado.
  const salida = execFileSync(process.execPath, [__filename, '--releer', FICHERO], { cwd: __dirname, encoding: 'utf8' }).trim();
  ok(salida === 'PERSISTE', 'los datos siguen ahí al reiniciar la app');
  await db.deleteOpportunity(nuevo.id);
  ok(!(await db.getOpportunity(nuevo.id)), 'deleteOpportunity');

  // Campañas, mismo ciclo que probar-campanas-firestore.js
  const c = campanas(); ok(c.backend === 'sqlite', 'campañas sobre SQLite');
  const camp = await c.crearCampana({ nombre: '__PRUEBA_CAMPANA__', promocion: 'test' }, { username: 'direccion' });
  ok(typeof camp.id === 'number', `campaña creada id ${camp.id}`);
  const r = await c.importarContactos(camp.id, parsearCSV('nombre;email;enviado\n__P1__;p1@prueba.test;2026-09-18\n__P2__;p2@prueba.test;\n__P1__;p1@prueba.test;'), 'csv');
  ok(r.nuevos === 2 && r.repetidos === 1, `import ${JSON.stringify(r)}`);
  const l = await c.listarContactos(camp.id); ok(l.length === 2 && l.some((x) => x.etapa === 'enviado'), 'lista y etapa por fecha de envío');
  const u = await c.actualizarContacto(camp.id, l[0].id, { etapa: 'contestado', probabilidad: 'muy_alta', nota: 'n' }, { username: 'ana' });
  ok(u.etapa === 'contestado' && u.probabilidad === 'muy_alta' && u.historial.length >= 3, 'actualizar + historial persistidos');
  const a = await c.registrarAccion(camp.id, u.id, { tipo: 'email', detalle: 'x' }, { username: 'ana' }); ok(a.etapa === 'informado', 'acción email → informado');
  const mine = (await c.listarCampanas()).find((x) => x.id === camp.id);
  ok(mine && mine.resumen.total === 2 && mine.resumen.contestados === 1, 'resumen de la campaña');
  for (const x of l) await c.borrarContacto(camp.id, x.id);
  ok((await c.listarContactos(camp.id)).length === 0, 'borrar contactos');

  fs.rmSync(dir, { recursive: true, force: true });
  console.log(process.exitCode ? '\nHAY FALLOS' : '\nTODO OK');
})().catch((e) => { console.error('ERROR', e); process.exit(1); });
