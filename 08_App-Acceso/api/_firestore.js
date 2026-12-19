/*
 * Almacén Firestore para la función serverless — misma interfaz que supabaseStore()
 * y memoryStore() de api/_data.js. Se activa con FIREBASE_PROJECT_ID +
 * FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY (los mismos nombres que OnYour move).
 *
 * Por qué REST y no firebase-admin: esta app no tiene dependencias y así sigue.
 * El token OAuth se obtiene firmando un JWT RS256 con node:crypto; las lecturas y
 * escrituras van por la API REST de Firestore. Sin node_modules, sin el
 * ERR_REQUIRE_ESM de jose que hubo que parchear en OnYour move.
 *
 * Los datos ya estaban en Firestore: el 5-sep se volcaron las tablas med_* del
 * Supabase compartido (nnudxnwqexrbdygghdbv, pausado desde el 27-08) a
 * onyourmove-app con doc id = id numérico de Postgres. Este almacén respeta ese
 * formato: doc id numérico como cadena, campo `ascensor` (no `asc`) en oportunidades,
 * fechas como texto ISO. Lo único que añade es el campo `id` dentro del documento
 * (backfill una sola vez) y un contador en med_meta/counters para los ids nuevos.
 *
 * Las colecciones son pequeñas (decenas de filas), así que filtros y ordenaciones
 * multi-campo se hacen en memoria y no hace falta ningún índice compuesto.
 */
const crypto = require('node:crypto');

const PROJECT = process.env.FIREBASE_PROJECT_ID || '';
const CLIENT_EMAIL = process.env.FIREBASE_CLIENT_EMAIL || '';
const PRIVATE_KEY = (process.env.FIREBASE_PRIVATE_KEY || '').replace(/\\n/g, '\n');
const DATABASE = process.env.FIREBASE_DATABASE || '(default)';
const USE_FS = !!(PROJECT && CLIENT_EMAIL && PRIVATE_KEY);

const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/${DATABASE}/documents`;
const PREFIX = 'med_';

/* ------------------------------ auth (JWT → token) ------------------------------ */
let tokenCache = { value: null, exp: 0 };
const b64url = (s) => Buffer.from(s).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function token() {
  const now = Math.floor(Date.now() / 1000);
  if (tokenCache.value && tokenCache.exp - 120 > now) return tokenCache.value;
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({
    iss: CLIENT_EMAIL, scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  }));
  const sig = crypto.sign('RSA-SHA256', Buffer.from(`${header}.${claims}`), PRIVATE_KEY);
  const assertion = `${header}.${claims}.${b64url(sig)}`;
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  const j = await r.json();
  if (!r.ok || !j.access_token) throw new Error('Firestore auth: ' + (j.error_description || j.error || r.status));
  tokenCache = { value: j.access_token, exp: now + (j.expires_in || 3600) };
  return j.access_token;
}

/* ------------------------------ codificación de valores ------------------------------ */
function enc(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (typeof v === 'object') return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
  return { stringValue: String(v) };
}
function dec(v) {
  if (!v || typeof v !== 'object') return null;
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec);
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)]));
  if ('referenceValue' in v) return v.referenceValue;
  return null;
}
const docId = (name) => decodeURIComponent(String(name).split('/').pop());
const numId = (s) => (/^\d+$/.test(s) ? Number(s) : s);
function toRow(doc) {
  const f = Object.fromEntries(Object.entries(doc.fields || {}).map(([k, v]) => [k, dec(v)]));
  const id = docId(doc.name);
  return { id: numId(id), ...f, id: f.id ?? numId(id) };
}
const fields = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined).map(([k, v]) => [k, enc(v)]));

/* ------------------------------ HTTP ------------------------------ */
async function call(path, { method = 'GET', body, query } = {}) {
  const url = new URL(BASE + path);
  if (query) for (const [k, v] of Object.entries(query)) (Array.isArray(v) ? v : [v]).forEach((x) => url.searchParams.append(k, x));
  const r = await fetch(url, {
    method, headers: { Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  if (r.status === 404 && method === 'GET') return null;
  if (!r.ok) throw new Error(`Firestore ${r.status} ${method} ${path}: ${t.slice(0, 300)}`);
  return t ? JSON.parse(t) : null;
}

/*
 * Caché de lecturas. La cuota gratuita de Firestore es de 50.000 lecturas/día por
 * PROYECTO (y este proyecto lo comparte OnYour move). El panel de dirección hace
 * polling cada pocos segundos y cada dashboard lee 4 colecciones enteras: el 21-sep
 * saltó «429 Quota exceeded» con un solo día de uso. Con caché de 2 min, el polling
 * se sirve de memoria y solo se lee de Firestore cuando toca; toda escritura en una
 * colección invalida su caché, así que nada se queda viejo tras guardar.
 */
const CACHE_MS = Number(process.env.FIRESTORE_CACHE_MS || 120000);
const cache = new Map();   // col → {at, rows}
const invalidar = (col) => cache.delete(col);
async function listAll(col) {
  const c = cache.get(col);
  if (c && Date.now() - c.at < CACHE_MS) return c.rows.map((r) => ({ ...r }));
  const rows = await listAllSinCache(col);
  cache.set(col, { at: Date.now(), rows });
  return rows.map((r) => ({ ...r }));
}
/** Todos los documentos de una colección (paginado; colecciones pequeñas). */
async function listAllSinCache(col) {
  const out = [];
  let pageToken;
  do {
    const r = await call(`/${PREFIX}${col}`, { query: { pageSize: 300, ...(pageToken ? { pageToken } : {}) } });
    for (const d of (r && r.documents) || []) out.push(toRow(d));
    pageToken = r && r.nextPageToken;
  } while (pageToken);
  return out;
}
async function getDoc(col, id) { const d = await call(`/${PREFIX}${col}/${encodeURIComponent(String(id))}`); return d ? toRow(d) : null; }
async function setDoc(col, id, obj) { invalidar(col); return toRow(await call(`/${PREFIX}${col}/${encodeURIComponent(String(id))}`, { method: 'PATCH', body: { fields: fields(obj) } })); }
async function patchDoc(col, id, obj) {
  invalidar(col);
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined);
  if (!keys.length) return;
  await call(`/${PREFIX}${col}/${encodeURIComponent(String(id))}`, {
    method: 'PATCH', body: { fields: fields(obj) }, query: { 'updateMask.fieldPaths': keys, 'currentDocument.exists': 'true' },
  });
}
async function delDoc(col, id) { invalidar(col); await call(`/${PREFIX}${col}/${encodeURIComponent(String(id))}`, { method: 'DELETE' }); }

/** Consulta por igualdad de un campo (índice automático de un solo campo). */
async function whereEq(col, field, value, limit = 1) {
  const r = await call(':runQuery', {
    method: 'POST',
    body: { structuredQuery: { from: [{ collectionId: PREFIX + col }], where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: enc(value) } }, limit } },
  });
  return (r || []).filter((x) => x.document).map((x) => toRow(x.document));
}

/* ------------------------------ ids nuevos ------------------------------ */
const COUNTERS = `/${PREFIX}meta/counters`;
const COLS = ['opportunities', 'properties', 'leads', 'activities', 'firmas'];

/**
 * Deja el contador de cada colección por encima del mayor id existente, para que los
 * ids nuevos no pisen los migrados (1..46 en oportunidades, etc.). Idempotente: si el
 * contador ya está completo no toca nada. Se ejecuta una vez por arranque en frío.
 * Los documentos migrados no llevan campo `id`; toRow() lo saca del nombre del doc.
 */
async function ensureIds() {
  const raw = await call(COUNTERS);
  const counters = raw ? toRow(raw) : null;
  if (counters && COLS.every((c) => typeof counters[c] === 'number')) return counters;
  const next = {};
  for (const c of COLS) {
    const max = (await listAll(c)).reduce((m, r) => (typeof r.id === 'number' && r.id > m ? r.id : m), 0);
    next[c] = Math.max(max, counters?.[c] || 0);
  }
  await setDoc('meta', 'counters', { ...(counters || {}), ...next, id: 'counters' });
  return next;
}

/** Siguiente id numérico de la colección, atómico (transform increment) y a prueba de colisiones. */
async function nextId(col) {
  for (let i = 0; i < 5; i++) {
    const r = await call(':commit', {
      method: 'POST',
      body: { writes: [{ transform: { document: `projects/${PROJECT}/databases/${DATABASE}/documents/${PREFIX}meta/counters`, fieldTransforms: [{ fieldPath: col, increment: { integerValue: '1' } }] } }] },
    });
    const v = r && r.writeResults && r.writeResults[0] && r.writeResults[0].transformResults && r.writeResults[0].transformResults[0];
    const id = v ? Number(v.integerValue) : NaN;
    if (Number.isFinite(id) && !(await getDoc(col, id))) return id;
  }
  throw new Error('nextId: no se pudo asignar un id libre en ' + col);
}

/* ------------------------------ normalización (igual que _data.js) ------------------------------ */
const parse = (s, d) => { try { return typeof s === 'string' ? JSON.parse(s) : (s ?? d); } catch { return d; } };
const normOpp = (o) => ({ ...o, asc: o.asc ?? o.ascensor ?? null, signals: parse(o.signals, []) });
const normLead = (l) => ({ ...l, signals: parse(l.signals, []), alts: parse(l.alts, []), responded: !!l.responded });
const now = () => new Date().toISOString();
const byDesc = (k) => (a, b) => (b[k] ?? 0) - (a[k] ?? 0);

/* ------------------------------ el almacén ------------------------------ */
/**
 * El almacén, sobre unas operaciones de colección `P` (las de Firestore por defecto).
 * api/_sqlite.js le pasa las suyas para guardar en un fichero del servidor: misma
 * lógica, mismos formatos, otro sitio.
 */
function crearAlmacen(P, backend) {
  const { buildDataset } = require('../src/seed');
  let readyIds = null;
  const ids = () => (readyIds ||= P.ensureIds());

  return {
    backend,
    async seedIfEmpty() {
      await ids();
      const n = await P.listAll('opportunities');
      if (n.length) return false;
      const ds = buildDataset();
      for (const { id, asc, signals, ...o } of ds.opportunities) await P.setDoc('opportunities', id, { ...o, id, ascensor: asc, signals: parse(signals, []), created_at: now() });
      for (const p of ds.properties) await P.setDoc('properties', p.id, { ...p, created_at: now() });
      for (const { id, signals, alts, ...l } of ds.leads) await P.setDoc('leads', id, { ...l, id, signals: parse(signals, []), alts: parse(alts, []), created_at: now() });
      const aid = await P.nextId('activities');
      await P.setDoc('activities', aid, { id: aid, type: 'seed', entity: null, entity_id: null, message: `Datos iniciales de Valencia cargados (${backend}).`, meta: null, created_at: now() });
      readyIds = null; await ids();
      return true;
    },

    async listOpportunities({ barrio, q } = {}) {
      let l = (await P.listAll('opportunities')).map(normOpp);
      if (barrio && barrio !== 'Todos') l = l.filter((o) => o.barrio === barrio);
      if (q) { const s = q.toLowerCase(); l = l.filter((o) => (o.owner || '').toLowerCase().includes(s) || (o.calle || '').toLowerCase().includes(s)); }
      return l.sort(byDesc('score'));
    },
    async getOpportunity(id) { const r = await P.getDoc('opportunities', id); return r ? normOpp(r) : null; },
    async updateOpportunity(id, f) { const { asc, ...rest } = f; await P.patchDoc('opportunities', id, { ...rest, ...(asc !== undefined ? { ascensor: asc } : {}) }); },
    async createOpportunity(o) {
      const id = await P.nextId('opportunities'); const { asc, ...rest } = o;
      return normOpp(await P.setDoc('opportunities', id, { ...rest, id, ascensor: asc ?? null, signals: o.signals || [], status: o.status || 'nueva', created_at: now() }));
    },
    async deleteOpportunity(id) { await P.delDoc('opportunities', id); },

    async listProperties() { return (await P.listAll('properties')).sort((a, b) => (a.dias ?? 0) - (b.dias ?? 0)); },
    async getPropertyByRef(ref) { return (await P.whereEq('properties', 'ref', ref))[0] || null; },
    async createProperty(p) { const id = await P.nextId('properties'); return P.setDoc('properties', id, { ...p, id, created_at: now() }); },
    async updateProperty(id, f) { await P.patchDoc('properties', id, f); },
    async deleteProperty(id) { await P.delDoc('properties', id); },

    async listLeads() {
      return (await P.listAll('leads')).map(normLead)
        .sort((a, b) => (Number(a.responded) - Number(b.responded)) || ((b.mins_ago ?? 0) - (a.mins_ago ?? 0)));
    },
    async getLead(id) { const r = await P.getDoc('leads', id); return r ? normLead(r) : null; },
    async createLead(l) { const id = await P.nextId('leads'); return normLead(await P.setDoc('leads', id, { ...l, id, signals: l.signals || [], alts: l.alts || [], responded: !!l.responded, created_at: now() })); },
    async updateLead(id, f) { await P.patchDoc('leads', id, f); },
    async deleteLead(id) { await P.delDoc('leads', id); },

    async listActivities(limit = 40) { return (await P.listAll('activities')).sort(byDesc('id')).slice(0, limit); },
    async logActivity(a) {
      const id = await P.nextId('activities');
      await P.setDoc('activities', id, { id, type: a.type, entity: a.entity || null, entity_id: a.entity_id || null, message: a.message, meta: a.meta || null, agent_id: a.agent_id ?? null, created_at: now() });
    },

    // Los usuarios viven en MIA_USERS (variable de entorno); esto queda por compatibilidad de interfaz.
    async getUser(username) { return (await P.whereEq('users', 'username', username)).find((u) => u.active) || null; },
    async listUsers() { return (await P.listAll('users')).map(({ salt, hash, ...u }) => u).sort((a, b) => (a.id ?? 0) - (b.id ?? 0)); },

    async listFirmas() { return (await P.listAll('firmas')).sort(byDesc('id')); },
    async getFirma(id) { return P.getDoc('firmas', id); },
    async createFirma(f) { const id = await P.nextId('firmas'); return P.setDoc('firmas', id, { ...f, id, created_at: now() }); },
    async updateFirma(id, f) { await P.patchDoc('firmas', id, f); },

    // Portal de compradores (18-12-2026): cuentas de la puerta pública, aparte de los leads.
    async listCompradores() { return (await P.listAll('compradores')).sort(byDesc('id')); },
    async getComprador(id) { return P.getDoc('compradores', id); },
    async getCompradorPorEmail(email) { return (await P.whereEq('compradores', 'email', email))[0] || null; },
    async createComprador(c) { const id = await P.nextId('compradores'); return P.setDoc('compradores', id, { ...c, id, created_at: now() }); },
    async updateComprador(id, f) { await P.patchDoc('compradores', id, { ...f, updated_at: now() }); },
    async deleteComprador(id) { await P.delDoc('compradores', id); },
  };
}

const FS_OPS = { listAll, getDoc, setDoc, patchDoc, delDoc, whereEq, nextId, ensureIds };
const firestoreStore = () => crearAlmacen(FS_OPS, 'firestore');

module.exports = { firestoreStore, crearAlmacen, USE_FS, PROJECT, _internals: { enc, dec, toRow, token, listAll, listAllSinCache, invalidar, getDoc, setDoc, patchDoc, delDoc, whereEq, nextId, ensureIds, CACHE_MS } };
