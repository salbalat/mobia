/*
 * Almacén en el propio servidor — un fichero SQLite (node:sqlite, sin dependencias).
 * Se activa con MIA_SQLITE=<ruta del fichero> y entonces manda sobre Firestore y Supabase.
 *
 * Por qué así: los datos de la agencia se quedan en el servidor de Salvador (España),
 * sin Google ni Vercel por medio (decisión del 02-10-2026, a raíz de la revisión de
 * protección de datos de Business Adapter). Solo se usa cuando la app corre en el
 * servidor (server.js); en Vercel no existe MIA_SQLITE y todo sigue igual.
 *
 * Guarda cada registro como un documento JSON por colección e id, igual que Firestore,
 * y ofrece las mismas operaciones (listAll, getDoc, setDoc, patchDoc, delDoc, whereEq,
 * nextId, ensureIds). La lógica del almacén es la MISMA que la de Firestore
 * (crearAlmacen en api/_firestore.js): mismos formatos, mismos ids, mismo orden.
 */
const fs = require('node:fs');
const path = require('node:path');

const FICHERO = process.env.MIA_SQLITE || '';
const USE_SQL = !!FICHERO;

let _db = null;
function db() {
  if (_db) return _db;
  const { DatabaseSync } = require('node:sqlite');
  fs.mkdirSync(path.dirname(path.resolve(FICHERO)), { recursive: true });
  _db = new DatabaseSync(FICHERO);
  _db.exec(`PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS docs (
      col  TEXT NOT NULL,
      id   TEXT NOT NULL,
      data TEXT NOT NULL,
      PRIMARY KEY (col, id)
    );`);
  return _db;
}

const numId = (s) => (/^\d+$/.test(s) ? Number(s) : s);
// Como Firestore: los campos undefined no se guardan; las fechas, como texto ISO.
const limpio = (obj) => JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined))));
function toRow(id, data) {
  const f = JSON.parse(data);
  return { id: numId(id), ...f, id: f.id ?? numId(id) };
}

async function listAll(col) {
  return db().prepare('SELECT id, data FROM docs WHERE col = ? ORDER BY rowid').all(col).map((r) => toRow(r.id, r.data));
}
async function getDoc(col, id) {
  const r = db().prepare('SELECT id, data FROM docs WHERE col = ? AND id = ?').get(col, String(id));
  return r ? toRow(r.id, r.data) : null;
}
async function setDoc(col, id, obj) {
  const data = JSON.stringify(limpio(obj));
  db().prepare('INSERT INTO docs (col, id, data) VALUES (?, ?, ?) ON CONFLICT (col, id) DO UPDATE SET data = excluded.data').run(col, String(id), data);
  return toRow(String(id), data);
}
/** Mezcla campos en un registro que debe existir (como Firestore con currentDocument.exists). */
async function patchDoc(col, id, obj) {
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined);
  if (!keys.length) return;
  const d = db();
  const r = d.prepare('SELECT data FROM docs WHERE col = ? AND id = ?').get(col, String(id));
  if (!r) throw new Error(`SQLite patch ${col}/${id}: no existe`);
  const data = JSON.stringify({ ...JSON.parse(r.data), ...limpio(obj) });
  d.prepare('UPDATE docs SET data = ? WHERE col = ? AND id = ?').run(data, col, String(id));
}
async function delDoc(col, id) { db().prepare('DELETE FROM docs WHERE col = ? AND id = ?').run(col, String(id)); }

/** Registros cuyo campo es igual al valor dado. */
async function whereEq(col, field, value, limit = 1) {
  return (await listAll(col)).filter((r) => r[field] === value).slice(0, limit);
}

/* ------------------------------ ids nuevos ------------------------------ */
const COLS = ['opportunities', 'properties', 'leads', 'activities', 'firmas'];

/** Igual que en Firestore: deja cada contador por encima del mayor id existente. */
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

/** Siguiente id numérico de la colección. Atómico: SQLite escribe de uno en uno. */
async function nextId(col) {
  const d = db();
  for (let i = 0; i < 5; i++) {
    d.exec('BEGIN IMMEDIATE');
    let id;
    try {
      const r = d.prepare("SELECT data FROM docs WHERE col = 'meta' AND id = 'counters'").get();
      const c = r ? JSON.parse(r.data) : { id: 'counters' };
      // Nunca por debajo del mayor id que ya existe (p. ej. tras la siembra inicial, que
      // escribe ids 1..46 con el contador recién creado a 0).
      const maxExiste = d.prepare('SELECT id FROM docs WHERE col = ?').all(col)
        .reduce((m, x) => (/^\d+$/.test(x.id) && Number(x.id) > m ? Number(x.id) : m), 0);
      id = Math.max(typeof c[col] === 'number' ? c[col] : 0, maxExiste) + 1;
      c[col] = id;
      d.prepare("INSERT INTO docs (col, id, data) VALUES ('meta', 'counters', ?) ON CONFLICT (col, id) DO UPDATE SET data = excluded.data").run(JSON.stringify(c));
      d.exec('COMMIT');
    } catch (e) { d.exec('ROLLBACK'); throw e; }
    if (!(await getDoc(col, id))) return id;
  }
  throw new Error('nextId: no se pudo asignar un id libre en ' + col);
}

const OPS = { listAll, getDoc, setDoc, patchDoc, delDoc, whereEq, nextId, ensureIds };
function sqliteStore() { return require('./_firestore').crearAlmacen(OPS, 'sqlite'); }

module.exports = { sqliteStore, USE_SQL, FICHERO, _internals: { ...OPS, db } };
