/*
 * Prueba del almacén en la nube de la UE (api/_nube.js) SIN red: se sustituye fetch por
 * una imitación de la función public.mia de Supabase (misma respuesta, mismo control de
 * la llave). No toca ningún dato real ni lee el .env.
 *   node probar-nube.js            (desde 08_App-Acceso)
 */
process.env.MIA_NUBE_URL = 'https://imitacion.supabase.co';
process.env.MIA_NUBE_KEY = 'clave-publica';
process.env.MIA_NUBE_TOKEN = 'llave-buena';
delete process.env.MIA_SQLITE;

// ── imitación de public.mia ──────────────────────────────────────────────
const docs = new Map();   // "col\0id" → {col,id,data,seq}
let seq = 0;
const llamadas = [];
global.fetch = async (url, opt) => {
  const b = JSON.parse(opt.body);
  llamadas.push({ url, b, apikey: opt.headers.apikey });
  const res = (status, v) => ({ ok: status < 300, status, text: async () => (v === undefined ? '' : JSON.stringify(v)) });
  if (!url.endsWith('/rest/v1/rpc/mia')) return res(404, { message: 'ruta' });
  if (b.tok !== 'llave-buena') return res(403, { code: '42501', message: 'sin permiso' });
  const k = `${b.c}\0${b.i}`;
  switch (b.op) {
    case 'list': return res(200, [...docs.values()].filter((x) => x.col === b.c).sort((x, y) => x.seq - y.seq).map((x) => ({ id: x.id, data: x.data })));
    case 'get': { const x = docs.get(k); return res(200, x ? { id: x.id, data: x.data } : null); }
    case 'set': { const prev = docs.get(k); docs.set(k, { col: b.c, id: b.i, data: b.d, seq: prev ? prev.seq : ++seq }); return res(200, { id: b.i, data: b.d }); }
    case 'patch': { const x = docs.get(k); if (!x) return res(400, { message: 'no existe' }); x.data = { ...x.data, ...b.d }; return res(200, { id: b.i, data: x.data }); }
    case 'del': docs.delete(k); return res(200, null);
    case 'nextid': {
      const ck = 'meta\0counters'; const cur = docs.get(ck)?.data || { id: 'counters' };
      const mx = [...docs.values()].filter((x) => x.col === b.c && /^\d+$/.test(x.id)).reduce((m, x) => Math.max(m, Number(x.id)), 0);
      const n = Math.max(cur[b.c] || 0, mx) + 1;
      docs.set(ck, { col: 'meta', id: 'counters', data: { ...cur, [b.c]: n }, seq: docs.get(ck)?.seq || ++seq });
      return res(200, n);
    }
  }
  return res(400, { message: 'op' });
};

const ok = (c, msg) => { console.log((c ? '  ✓ ' : '  ✗ ') + msg); if (!c) process.exitCode = 1; };

(async () => {
  const { ready, backend, USE_NUBE } = require('./api/_data');
  console.log('backend:', backend);
  ok(USE_NUBE && backend === 'nube-ue', 'el almacén activo es la nube de la UE');
  const db = await ready();

  const opps = await db.listOpportunities(), leads = await db.listLeads(), props = await db.listProperties();
  console.log(`  oportunidades ${opps.length} · leads ${leads.length} · inmuebles ${props.length}`);
  ok(opps.length > 0 && leads.length > 0 && props.length > 0, 'la siembra de prueba entra en la nube vacía');
  ok(llamadas.every((l) => l.apikey === 'clave-publica' && l.b.tok === 'llave-buena'), 'todas las llamadas llevan clave y llave');

  const l = await db.createLead({ name: '__PRUEBA_NUBE__', phone: '600000000', signals: ['a'] });
  ok(typeof l.id === 'number' && l.id > Math.max(...leads.map((x) => x.id)), `id nuevo por encima de los existentes (${l.id})`);
  await db.updateLead(l.id, { responded: true });
  const l2 = await db.getLead(l.id);
  ok(l2 && l2.responded === true && l2.signals[0] === 'a', 'actualizar y releer un lead');
  await db.deleteLead(l.id);
  ok(!(await db.getLead(l.id)), 'borrar un lead no deja rastro');

  const o = opps[0];
  await db.updateOpportunity(o.id, { status: 'contactada' });
  ok((await db.getOpportunity(o.id)).status === 'contactada', 'actualizar una oportunidad');

  let error = '';
  try { await require('./api/_nube')._internals.patchDoc('leads', 999999, { x: 1 }); } catch (e) { error = e.message; }
  ok(/400/.test(error), 'cambiar un registro que no existe da error (no lo crea)');

  const A = require('./api/_campanas').almacen();
  ok(A.backend === 'nube-ue', 'campañas usa el mismo almacén de la nube');
  await A.set('cmp_prueba', 1, { nombre: 'x' });
  ok((await A.get('cmp_prueba', 1))?.nombre === 'x', 'campañas guarda y lee en la nube');
  await A.del('cmp_prueba', 1);

  process.env.MIA_NUBE_TOKEN = 'mala';
  delete require.cache[require.resolve('./api/_nube')];
  let rechazo = '';
  try { await require('./api/_nube')._internals.listAll('leads'); } catch (e) { rechazo = e.message; }
  ok(/403/.test(rechazo), 'con una llave mala la nube no da nada');

  console.log(process.exitCode ? 'FALLA' : 'TODO BIEN');
})().catch((e) => { console.error(e); process.exit(1); });
