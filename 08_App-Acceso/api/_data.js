/*
 * Capa de datos para la función serverless.
 *  - Si hay SUPABASE_URL + SUPABASE_KEY → persistencia real en Supabase (PostgREST).
 *  - Si hay FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY → Firestore (api/_firestore.js). Manda sobre Supabase.
 *  - Si hay MIA_SQLITE (ruta de un fichero) → SQLite en el servidor (api/_sqlite.js). Manda sobre todo.
 *  - Si no → almacén en memoria (demo, se reinicia en frío).
 * Interfaz async común; los handlers de api/index.js hacen await.
 */
const { buildDataset, AGENTS } = require('../src/seed');
const { BARRIOS } = require('../src/avm');

const SB_URL = process.env.SUPABASE_URL || '';
const SB_KEY = process.env.SUPABASE_KEY || '';
const SB_SCHEMA = process.env.SUPABASE_SCHEMA || '';   // esquema dedicado (p.ej. "mediterra")
const USE_SB = !!(SB_URL && SB_KEY);

const parse = (s, d) => { try { return typeof s === 'string' ? JSON.parse(s) : (s ?? d); } catch { return d; } };
const normOpp = (o) => ({ ...o, signals: parse(o.signals, []) });
const normLead = (l) => ({ ...l, signals: parse(l.signals, []), alts: parse(l.alts, []), responded: !!l.responded });

/* ============ Supabase (PostgREST) ============ */
function sb(path, { method = 'GET', body, prefer } = {}) {
  const headers = { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' };
  if (prefer) headers.Prefer = prefer;
  if (SB_SCHEMA) headers[method === 'GET' || method === 'HEAD' ? 'Accept-Profile' : 'Content-Profile'] = SB_SCHEMA;
  return fetch(SB_URL + '/rest/v1/' + path, { method, headers, body: body ? JSON.stringify(body) : undefined })
    .then(async (r) => { const t = await r.text(); if (!r.ok) throw new Error('Supabase ' + r.status + ': ' + t); return t ? JSON.parse(t) : null; });
}

function supabaseStore() {
  const ret = 'return=representation';
  return {
    backend: 'supabase',
    async seedIfEmpty() {
      const n = await sb('med_opportunities?select=id&limit=1');
      if (n && n.length) return false;
      const ds = buildDataset();
      await sb('med_opportunities', { method: 'POST', body: ds.opportunities.map(({ id, asc, signals, ...o }) => ({ ...o, ascensor: asc, signals: parse(signals, []) })) });
      await sb('med_properties', { method: 'POST', body: ds.properties.map(({ id, ...p }) => p) });
      await sb('med_leads', { method: 'POST', body: ds.leads.map(({ id, signals, alts, ...l }) => ({ ...l, signals: parse(signals, []), alts: parse(alts, []) })) });
      await sb('med_activities', { method: 'POST', body: [{ type: 'seed', message: 'Datos iniciales de Valencia cargados en Supabase.' }] });
      return true;
    },
    async listOpportunities({ barrio, q } = {}) {
      let path = 'med_opportunities?select=*&order=score.desc';
      if (barrio && barrio !== 'Todos') path += '&barrio=eq.' + encodeURIComponent(barrio);
      if (q) path += `&or=(owner.ilike.*${encodeURIComponent(q)}*,calle.ilike.*${encodeURIComponent(q)}*)`;
      return (await sb(path)).map((o) => normOpp({ ...o, asc: o.ascensor }));
    },
    async getOpportunity(id) { const r = await sb('med_opportunities?id=eq.' + id + '&select=*'); return r[0] ? normOpp({ ...r[0], asc: r[0].ascensor }) : null; },
    async updateOpportunity(id, f) { await sb('med_opportunities?id=eq.' + id, { method: 'PATCH', body: f }); },
    async createOpportunity(o) { const { asc, ...rest } = o; return (await sb('med_opportunities', { method: 'POST', prefer: ret, body: { ...rest, ascensor: asc } }))[0]; },
    async deleteOpportunity(id) { await sb('med_opportunities?id=eq.' + id, { method: 'DELETE' }); },
    async listProperties() { return await sb('med_properties?select=*&order=dias.asc'); },
    async getPropertyByRef(ref) { const r = await sb('med_properties?ref=eq.' + encodeURIComponent(ref) + '&select=*'); return r[0] || null; },
    async createProperty(p) { return (await sb('med_properties', { method: 'POST', prefer: ret, body: p }))[0]; },
    async updateProperty(id, f) { await sb('med_properties?id=eq.' + id, { method: 'PATCH', body: f }); },
    async deleteProperty(id) { await sb('med_properties?id=eq.' + id, { method: 'DELETE' }); },
    async listLeads() { return (await sb('med_leads?select=*&order=responded.asc,mins_ago.desc')).map(normLead); },
    async getLead(id) { const r = await sb('med_leads?id=eq.' + id + '&select=*'); return r[0] ? normLead(r[0]) : null; },
    async createLead(l) { return normLead((await sb('med_leads', { method: 'POST', prefer: ret, body: l }))[0]); },
    async updateLead(id, f) { await sb('med_leads?id=eq.' + id, { method: 'PATCH', body: f }); },
    async deleteLead(id) { await sb('med_leads?id=eq.' + id, { method: 'DELETE' }); },
    async listActivities(limit = 40) { return await sb('med_activities?select=*&order=id.desc&limit=' + limit); },
    async logActivity(a) { await sb('med_activities', { method: 'POST', body: { type: a.type, entity: a.entity || null, entity_id: a.entity_id || null, message: a.message, meta: a.meta || null, agent_id: a.agent_id ?? null } }); },
    async getUser(username) { const r = await sb('med_users?username=eq.' + encodeURIComponent(username) + '&active=is.true&select=*'); return r[0] || null; },
    async listUsers() { return await sb('med_users?select=id,name,role,username,agent_id,active&order=id.asc'); },
    async listFirmas() { return await sb('med_firmas?select=*&order=id.desc'); },
    async getFirma(id) { const r = await sb('med_firmas?id=eq.' + id + '&select=*'); return r[0] || null; },
    async createFirma(f) { return (await sb('med_firmas', { method: 'POST', prefer: ret, body: f }))[0]; },
    async updateFirma(id, f) { await sb('med_firmas?id=eq.' + id, { method: 'PATCH', body: f }); },
  };
}

/* ============ Memoria (demo) ============ */
function memoryStore() {
  const ds = buildDataset();
  ds.opportunities = ds.opportunities.map(normOpp);
  ds.leads = ds.leads.map(normLead);
  const activities = [{ id: 1, type: 'seed', message: 'Datos iniciales de Valencia cargados (memoria).', created_at: new Date().toISOString() }];
  const firmas = [], compradores = [];
  let seq = Math.max(0, ...ds.leads.map((l) => l.id)) + 1, aseq = 1;
  const now = () => new Date().toISOString();
  return {
    backend: 'memory',
    async seedIfEmpty() { return false; },
    async listOpportunities({ barrio, q } = {}) {
      let l = ds.opportunities;
      if (barrio && barrio !== 'Todos') l = l.filter((o) => o.barrio === barrio);
      if (q) { const s = q.toLowerCase(); l = l.filter((o) => o.owner.toLowerCase().includes(s) || (o.calle || '').toLowerCase().includes(s)); }
      return l;
    },
    async getOpportunity(id) { return ds.opportunities.find((o) => o.id === +id) || null; },
    async updateOpportunity(id, f) { Object.assign(ds.opportunities.find((o) => o.id === +id) || {}, f); },
    async createOpportunity(o) { const row = { ...o, id: ++seq, signals: o.signals || [], status: o.status || 'nueva' }; ds.opportunities.unshift(row); ds.opportunities.sort((a, b) => b.score - a.score); return row; },
    async deleteOpportunity(id) { ds.opportunities = ds.opportunities.filter((o) => o.id !== +id); },
    async listProperties() { return [...ds.properties].sort((a, b) => a.dias - b.dias); },
    async getPropertyByRef(ref) { return ds.properties.find((p) => p.ref === ref) || null; },
    async createProperty(p) { const row = { ...p, id: ++seq }; ds.properties.push(row); return row; },
    async updateProperty(id, f) { Object.assign(ds.properties.find((p) => p.id === +id) || {}, f); },
    async deleteProperty(id) { ds.properties = ds.properties.filter((p) => p.id !== +id); },
    async listLeads() { return [...ds.leads].sort((a, b) => (a.responded - b.responded) || (b.mins_ago - a.mins_ago)); },
    async getLead(id) { return ds.leads.find((l) => l.id === +id) || null; },
    async createLead(l) { const row = { ...l, id: ++seq }; ds.leads.push(row); return row; },
    async updateLead(id, f) { Object.assign(ds.leads.find((l) => l.id === +id) || {}, f); },
    async deleteLead(id) { ds.leads = ds.leads.filter((l) => l.id !== +id); },
    async listActivities(limit = 40) { return activities.slice(0, limit); },
    async logActivity(a) { activities.unshift({ id: ++aseq, ...a, created_at: now() }); },
    async getUser(username) { return memUsers.find((u) => u.username === username && u.active) || null; },
    async listUsers() { return memUsers.map(({ salt, hash, ...u }) => u); },
    async listFirmas() { return [...firmas].sort((a, b) => b.id - a.id); },
    async getFirma(id) { return firmas.find((f) => f.id === +id) || null; },
    async createFirma(f) { const row = { ...f, id: ++seq }; firmas.push(row); return row; },
    async updateFirma(id, f) { Object.assign(firmas.find((x) => x.id === +id) || {}, f); },
    async listCompradores() { return [...compradores].sort((a, b) => b.id - a.id); },
    async getComprador(id) { return compradores.find((c) => c.id === +id) || null; },
    async getCompradorPorEmail(email) { return compradores.find((c) => c.email === email) || null; },
    async createComprador(c) { const row = { ...c, id: ++seq, created_at: now() }; compradores.push(row); return row; },
    async updateComprador(id, f) { Object.assign(compradores.find((c) => c.id === +id) || {}, f, { updated_at: now() }); },
    async deleteComprador(id) { const i = compradores.findIndex((c) => c.id === +id); if (i >= 0) compradores.splice(i, 1); },
  };
}
// Usuarios de desarrollo para el modo memoria (sin Supabase). Contraseña: "mediterra".
const auth = require('../src/auth');
const memUsers = [
  { id: 1, name: 'Dirección', role: 'direccion', username: 'direccion', agent_id: null, active: true, ...auth.hashPassword('mediterra') },
  { id: 2, name: 'Ana M.', role: 'vendedor', username: 'ana', agent_id: 1, active: true, ...auth.hashPassword('mediterra') },
];

// Firestore tiene prioridad si esta configurado: el Supabase compartido con OnYour move
// (nnudxnwqexrbdygghdbv) esta pausado por el limite de 2 proyectos activos y sus tablas
// med_* ya se volcaron a Firestore el 5-sep. Ver api/_firestore.js.
const { firestoreStore, USE_FS } = require('./_firestore');
// MIA_SQLITE (fichero en el servidor de Salvador) manda sobre todo lo demás: ver api/_sqlite.js.
const { sqliteStore, USE_SQL } = require('./_sqlite');
// MIA_NUBE_* (Supabase en París, UE) manda sobre Firestore y el Supabase antiguo: ver api/_nube.js.
const { nubeStore, USE_NUBE } = require('./_nube');
const store = USE_SQL ? sqliteStore() : USE_NUBE ? nubeStore() : USE_FS ? firestoreStore() : USE_SB ? supabaseStore() : memoryStore();
let _seeded = false;
async function ready() { if (!_seeded) { _seeded = true; try { await store.seedIfEmpty(); } catch (e) { console.error('seed', e.message); } } return store; }

module.exports = { store, ready, USE_SB, USE_FS, USE_SQL, USE_NUBE, AGENTS, BARRIOS, backend: store.backend };
