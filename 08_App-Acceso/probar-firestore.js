/*
 * Prueba REAL del almacén Firestore contra onyourmove-app, con las mismas llamadas que
 * hace la API. Crea un registro de prueba, lo actualiza, lo lee y lo borra: no deja rastro.
 *   node probar-firestore.js   (desde 08_App-Acceso, con FIREBASE_* en el entorno)
 */
const fs = require('node:fs');
const path = require('node:path');
try {
  for (const line of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch {}

const { store, ready, backend } = require('./api/_data');
const ok = (c, msg) => { console.log((c ? '  ✓ ' : '  ✗ ') + msg); if (!c) process.exitCode = 1; };

(async () => {
  console.log('backend:', backend);
  ok(backend === 'firestore', 'el almacén activo es Firestore');
  const db = await ready();

  const opps = await db.listOpportunities();
  const leads = await db.listLeads();
  const props = await db.listProperties();
  const acts = await db.listActivities(5);
  console.log(`  oportunidades ${opps.length} · leads ${leads.length} · inmuebles ${props.length} · actividades(5) ${acts.length}`);
  ok(opps.length >= 40 && leads.length >= 10 && props.length >= 10, 'lee los datos migrados el 5-sep');
  ok(opps.every((o) => typeof o.id === 'number') && opps[0].score >= opps[opps.length - 1].score, 'ids numéricos y orden por score desc');
  ok(Array.isArray(opps[0].signals) && 'asc' in opps[0], 'signals como array y campo asc mapeado desde ascensor');
  ok(leads.every((l) => typeof l.responded === 'boolean'), 'responded booleano en leads');

  const p = await db.getPropertyByRef(props[0].ref);
  ok(p && p.ref === props[0].ref, 'getPropertyByRef por consulta de igualdad');

  const f1 = await db.listOpportunities({ barrio: opps[0].barrio });
  ok(f1.length && f1.every((o) => o.barrio === opps[0].barrio), 'filtro por barrio');
  const f2 = await db.listOpportunities({ q: opps[0].owner.split(' ')[0].toLowerCase() });
  ok(f2.some((o) => o.id === opps[0].id), 'búsqueda por texto');

  // Ciclo de vida completo sobre un registro de prueba
  const nuevo = await db.createOpportunity({ owner: '__PRUEBA_FIRESTORE__', barrio: 'Russafa', calle: 'Carrer de Prueba', num: 1, m2: 80, hab: 3, estado: 'Buen estado', planta: 'Intermedia', asc: 'Sí', ext: 'Exterior luminoso', score: 1, val: 1, phone: '000', signals: [{ t: 'prueba', w: 1, max: 1 }] });
  ok(typeof nuevo.id === 'number' && !opps.some((o) => o.id === nuevo.id), `createOpportunity → id nuevo ${nuevo.id} sin colisión`);
  await db.updateOpportunity(nuevo.id, { status: 'contactada', asc: 'No' });
  const leido = await db.getOpportunity(nuevo.id);
  ok(leido && leido.status === 'contactada' && leido.asc === 'No', 'updateOpportunity + getOpportunity (asc↔ascensor)');
  await db.logActivity({ type: 'prueba', entity: 'opportunity', entity_id: nuevo.id, message: '__PRUEBA_FIRESTORE__', meta: { k: 1 }, agent_id: null });
  const a2 = await db.listActivities(3);
  ok(a2[0] && a2[0].message === '__PRUEBA_FIRESTORE__', 'logActivity y listActivities (más reciente primero)');
  await db.deleteOpportunity(nuevo.id);
  ok(!(await db.getOpportunity(nuevo.id)), 'deleteOpportunity');
  // La actividad de prueba también se borra para no dejar rastro.
  const { _internals } = require('./api/_firestore');
  for (const a of (await _internals.listAll('activities')).filter((x) => x.message === '__PRUEBA_FIRESTORE__')) {
    await _internals.delDoc('activities', a.id);
  }
  ok(!(await _internals.listAll('activities')).some((x) => x.message === '__PRUEBA_FIRESTORE__'), 'sin rastro de la prueba en actividades');
  console.log(process.exitCode ? '\nHAY FALLOS' : '\nTODO OK');
})().catch((e) => { console.error('ERROR', e); process.exit(1); });
