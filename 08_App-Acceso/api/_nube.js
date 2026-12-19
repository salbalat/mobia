/*
 * Almacén en la nube de la UE — Supabase en París (eu-west-3), proyecto «mediterra».
 * Se activa con MIA_NUBE_URL + MIA_NUBE_KEY + MIA_NUBE_TOKEN (las tres) y manda sobre
 * Firestore y Supabase antiguo; MIA_SQLITE (servidor propio) sigue mandando sobre todo.
 *
 * Por qué así: el 18-12-2026 Salvador pidió volver a tener la app en Vercel para la
 * agencia, con todo procesado en la UE (funciones de Vercel en París, cdg1) por lo
 * pactado con Business Adapter. Guarda cada registro como documento JSON por colección
 * e id, igual que SQLite y Firestore, con las mismas operaciones; la lógica del almacén
 * es la de crearAlmacen (api/_firestore.js).
 *
 * Acceso: una sola función de base de datos, public.mia(tok, op, c, i, d), que solo
 * responde si MIA_NUBE_TOKEN coincide con el hash guardado en mia.llave. Las tablas
 * (esquema «mia») tienen RLS y no se ven desde fuera. La clave pública sola no abre nada.
 */
const URL_NUBE = (process.env.MIA_NUBE_URL || '').replace(/\/+$/, '');
const KEY = process.env.MIA_NUBE_KEY || '';
const TOKEN = process.env.MIA_NUBE_TOKEN || '';
const USE_NUBE = !!(URL_NUBE && KEY && TOKEN);

async function mia(op, c, i, d) {
  const r = await fetch(`${URL_NUBE}/rest/v1/rpc/mia`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ tok: TOKEN, op, c, i: i === undefined ? null : String(i), d: d === undefined ? null : d }),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`Nube ${op} ${c}/${i ?? ''}: ${r.status} ${t.slice(0, 200)}`);
  return t ? JSON.parse(t) : null;
}

const numId = (s) => (/^\d+$/.test(s) ? Number(s) : s);
// Como SQLite y Firestore: los campos undefined no se guardan; las fechas, como texto ISO.
const limpio = (obj) => JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined))));
const toRow = (x) => (x ? { id: numId(x.id), ...x.data, id: x.data.id ?? numId(x.id) } : null);

async function listAll(col) { return ((await mia('list', col)) || []).map(toRow); }
async function getDoc(col, id) { return toRow(await mia('get', col, id)); }
async function setDoc(col, id, obj) { return toRow(await mia('set', col, id, limpio(obj))); }
async function patchDoc(col, id, obj) {
  const f = limpio(obj);
  if (!Object.keys(f).length) return;
  await mia('patch', col, id, f);
}
async function delDoc(col, id) { await mia('del', col, id); }
async function whereEq(col, field, value, limit = 1) {
  return (await listAll(col)).filter((r) => r[field] === value).slice(0, limit);
}

const COLS = ['opportunities', 'properties', 'leads', 'activities', 'firmas'];
async function ensureIds() {
  const counters = await getDoc('meta', 'counters');
  if (counters && COLS.every((c) => typeof counters[c] === 'number')) return counters;
  const next = {};
  for (const c of COLS) {
    const max = (await listAll(c)).reduce((m, r) => (typeof r.id === 'number' && r.id > m ? r.id : m), 0);
    next[c] = Math.max(max, counters?.[c] || 0);
  }
  await setDoc('meta', 'counters', { ...(counters || {}), ...next, id: 'counters' });
  return next;
}
/** Siguiente id: la función de la base de datos lo da con un candado (atómico). */
async function nextId(col) {
  for (let i = 0; i < 5; i++) {
    const id = Number(await mia('nextid', col));
    if (Number.isFinite(id) && !(await getDoc(col, id))) return id;
  }
  throw new Error('nextId: no se pudo asignar un id libre en ' + col);
}

const OPS = { listAll, getDoc, setDoc, patchDoc, delDoc, whereEq, nextId, ensureIds };
function nubeStore() { return require('./_firestore').crearAlmacen(OPS, 'nube-ue'); }

module.exports = { nubeStore, USE_NUBE, _internals: OPS };
