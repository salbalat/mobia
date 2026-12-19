/*
 * Copia TODAS las colecciones med_* de Firestore al fichero SQLite del servidor.
 * Solo LEE de Firestore: allí no se borra ni se cambia nada.
 *
 *   node copiar-firestore-a-servidor.js <ruta del fichero .db>
 *
 * Credenciales de Firestore: FIREBASE_* del entorno o del .env de 08_App-Acceso.
 * Si el fichero de destino ya tiene datos, se para (no pisa nada).
 * Al final compara registro a registro y dice si cuadra.
 */
const fs = require('node:fs');
const path = require('node:path');

const destino = process.argv[2];
if (!destino) { console.error('Uso: node copiar-firestore-a-servidor.js <ruta del fichero .db>'); process.exit(2); }

const envFile = process.env.MIA_ENV_FIRESTORE || path.join(__dirname, '.env');
try {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i);
    if (m && m[1].startsWith('FIREBASE_') && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch {}

process.env.MIA_SQLITE = destino;
const fsm = require('./api/_firestore');
const sql = require('./api/_sqlite');
if (!fsm.USE_FS) { console.error('Faltan FIREBASE_PROJECT_ID / _CLIENT_EMAIL / _PRIVATE_KEY'); process.exit(2); }
const F = fsm._internals, S = sql._internals;

const iguales = (a, b) => JSON.stringify(orden(a)) === JSON.stringify(orden(b));
function orden(v) {
  if (Array.isArray(v)) return v.map(orden);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, orden(v[k])]));
  return v;
}

(async () => {
  // Qué colecciones hay de verdad en Firestore (no una lista escrita a mano).
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${fsm.PROJECT}/databases/(default)/documents:listCollectionIds`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + await F.token(), 'Content-Type': 'application/json' }, body: JSON.stringify({ pageSize: 300 }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error('listCollectionIds: ' + JSON.stringify(j).slice(0, 200));
  const cols = (j.collectionIds || []).filter((c) => c.startsWith('med_')).map((c) => c.slice(4)).sort();
  console.log('Proyecto', fsm.PROJECT, '· colecciones med_*:', cols.join(', '));

  const yaHay = S.db().prepare('SELECT COUNT(*) AS n FROM docs').get().n;
  if (yaHay) { console.error(`El fichero de destino ya tiene ${yaHay} registros: no se pisa nada.`); process.exit(3); }

  let fallos = 0, total = 0;
  const leidos = {};
  for (const col of cols) {
    const rows = await F.listAllSinCache(col);
    leidos[col] = rows;
    for (const row of rows) await S.setDoc(col, row.id, row);
    total += rows.length;
  }
  console.log(`\nCopiados ${total} registros. Comprobación registro a registro:`);
  for (const col of cols) {
    const origen = leidos[col];
    const copia = await S.listAll(col);
    const malos = origen.filter((o) => { const c = copia.find((x) => String(x.id) === String(o.id)); return !c || !iguales(o, c); });
    if (malos.length || copia.length !== origen.length) fallos++;
    console.log(`  ${malos.length || copia.length !== origen.length ? '✗' : '✓'} ${col.padEnd(18)} Firestore ${String(origen.length).padStart(4)} · servidor ${String(copia.length).padStart(4)}${malos.length ? ` · distintos: ${malos.map((m) => m.id).join(',')}` : ''}`);
  }
  console.log(fallos ? '\nNO CUADRA' : '\nCUADRA TODO');
  process.exitCode = fallos ? 1 : 0;
})().catch((e) => { console.error('ERROR', e.message); process.exit(1); });
