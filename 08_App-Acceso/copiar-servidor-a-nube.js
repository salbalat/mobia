/*
 * Copia TODOS los registros del fichero SQLite del servidor a la nube de la UE
 * (Supabase «mediterra», París; ver api/_nube.js). Solo LEE el fichero: allí no se
 * borra ni se cambia nada.
 *
 *   MIA_NUBE_URL=… MIA_NUBE_KEY=… MIA_NUBE_TOKEN=… node copiar-servidor-a-nube.js <ruta del fichero .db>
 *
 * Si la nube ya tiene datos en alguna colección, se para (no pisa nada).
 * Al final compara registro a registro y dice si cuadra.
 */
const destinoVacio = process.argv.includes('--forzar') ? false : true;
const origen = process.argv.slice(2).find((a) => !a.startsWith('--'));
if (!origen) { console.error('Uso: node copiar-servidor-a-nube.js <ruta del fichero .db>'); process.exit(2); }

process.env.MIA_SQLITE = origen;
const sql = require('./api/_sqlite');
const nube = require('./api/_nube');
if (!nube.USE_NUBE) { console.error('Faltan MIA_NUBE_URL / MIA_NUBE_KEY / MIA_NUBE_TOKEN'); process.exit(2); }
const S = sql._internals, N = nube._internals;

(async () => {
  const cols = S.db().prepare('SELECT DISTINCT col FROM docs ORDER BY col').all().map((r) => r.col);
  if (destinoVacio) {
    for (const c of cols) {
      const ya = await N.listAll(c);
      if (ya.length) { console.error(`La nube ya tiene ${ya.length} registros en «${c}». No se copia nada.`); process.exit(1); }
    }
  }
  let total = 0;
  for (const c of cols) {
    // Orden de rowid, el mismo en que se leen en el servidor.
    const filas = S.db().prepare('SELECT id, data FROM docs WHERE col = ? ORDER BY rowid').all(c);
    for (const f of filas) await N.setDoc(c, f.id, JSON.parse(f.data));
    total += filas.length;
    console.log(`  ${c}: ${filas.length}`);
  }
  // Comprobación registro a registro (la nube guarda JSON sin orden de campos: se ordenan).
  const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
  let mal = 0;
  for (const c of cols) {
    const a = await S.listAll(c), b = await N.listAll(c);
    const mapa = new Map(b.map((r) => [String(r.id), JSON.stringify(canon(r))]));
    if (a.length !== b.length) { mal++; console.error(`  ${c}: ${a.length} en el servidor, ${b.length} en la nube`); }
    for (const r of a) if (mapa.get(String(r.id)) !== JSON.stringify(canon(r))) { mal++; console.error(`  distinto: ${c}/${r.id}`); }
  }
  console.log(mal ? `NO CUADRA (${mal} diferencias)` : `CUADRA TODO: ${total} registros copiados.`);
  process.exit(mal ? 1 : 0);
})().catch((e) => { console.error(e.message); process.exit(1); });
