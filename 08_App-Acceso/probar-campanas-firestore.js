// Ciclo completo de campañas contra Firestore real (onyourmove-app), sin dejar rastro.
const fs = require('node:fs'), path = require('node:path');
for (const line of fs.readFileSync(path.join(process.cwd(), '.env'), 'utf8').split('\n')) { const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ''); }
const { campanas, parsearCSV } = require('./api/_campanas');
const { _internals } = require('./api/_firestore');
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const c = campanas(); ok(c.backend === 'firestore', 'backend firestore');
  const camp = await c.crearCampana({ nombre: '__PRUEBA_CAMPANA__', promocion: 'test' }, { username: 'direccion' });
  ok(typeof camp.id === 'number', `campaña creada id ${camp.id}`);
  const r = await c.importarContactos(camp.id, parsearCSV('nombre;email;enviado\n__P1__;p1@prueba.test;2026-09-18\n__P2__;p2@prueba.test;\n__P1__;p1@prueba.test;'), 'csv');
  ok(r.nuevos === 2 && r.repetidos === 1, `import ${JSON.stringify(r)}`);
  const l = await c.listarContactos(camp.id); ok(l.length === 2 && l.some(x => x.etapa === 'enviado'), 'lista y etapa por fecha de envío');
  const u = await c.actualizarContacto(camp.id, l[0].id, { etapa: 'contestado', probabilidad: 'muy_alta', nota: 'n' }, { username: 'ana' });
  ok(u.etapa === 'contestado' && u.probabilidad === 'muy_alta' && u.historial.length >= 3, 'actualizar + historial persistidos');
  const a = await c.registrarAccion(camp.id, u.id, { tipo: 'email', detalle: 'x' }, { username: 'ana' }); ok(a.etapa === 'informado', 'acción email → informado');
  const cs = await c.listarCampanas(); const mine = cs.find(x => x.id === camp.id); ok(mine && mine.resumen.total === 2 && mine.resumen.contestados === 1, 'resumen desde Firestore');
  for (const x of l) await c.borrarContacto(camp.id, x.id);
  await _internals.delDoc('campanas', camp.id);
  const rest = (await _internals.listAll('campana_contactos')).filter(x => x.campana_id === camp.id).length + ((await _internals.listAll('campanas')).some(x => x.id === camp.id) ? 1 : 0);
  ok(rest === 0, 'sin rastro en Firestore');
  console.log(process.exitCode ? 'HAY FALLOS' : 'TODO OK');
})().catch(e => { console.error('ERROR', e); process.exit(1); });
