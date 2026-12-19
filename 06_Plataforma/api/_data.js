/*
 * Capa de datos para la función serverless.
 *  - Si hay SUPABASE_URL + SUPABASE_KEY → persistencia real en Supabase (PostgREST).
 *  - Si no → almacén en memoria (demo, se reinicia en frío).
 * Interfaz async común; los handlers de api/index.js hacen await.
 */
const { buildDataset, AGENTS } = require('../src/seed');
const { BARRIOS } = require('../src/avm');

const SB_URL = process.env.SUPABASE_URL || '';
const SB_KEY = process.env.SUPABASE_KEY || '';
const USE_SB = !!(SB_URL && SB_KEY);

const parse = (s, d) => { try { return typeof s === 'string' ? JSON.parse(s) : (s ?? d); } catch { return d; } };
const normOpp = (o) => ({ ...o, signals: parse(o.signals, []) });
const normLead = (l) => ({ ...l, signals: parse(l.signals, []), alts: parse(l.alts, []), responded: !!l.responded });

/* ============ Supabase (PostgREST) ============ */
function sb(path, { method = 'GET', body, prefer } = {}) {
  const headers = { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' };
  if (prefer) headers.Prefer = prefer;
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
    async listActivities() { return await sb('med_activities?select=*&order=id.desc&limit=40'); },
    async logActivity(a) { await sb('med_activities', { method: 'POST', body: { type: a.type, entity: a.entity || null, entity_id: a.entity_id || null, message: a.message, meta: a.meta || null } }); },
  };
}

/* ============ Memoria (demo) ============ */
function memoryStore() {
  const ds = buildDataset();
  ds.opportunities = ds.opportunities.map(normOpp);
  ds.leads = ds.leads.map(normLead);
  const activities = [{ id: 1, type: 'seed', message: 'Datos iniciales de Valencia cargados (memoria).', created_at: new Date().toISOString() }];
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
    async listActivities() { return activities.slice(0, 40); },
    async logActivity(a) { activities.unshift({ id: ++aseq, ...a, created_at: now() }); },
  };
}

const store = USE_SB ? supabaseStore() : memoryStore();
let _seeded = false;
async function ready() { if (!_seeded) { _seeded = true; try { await store.seedIfEmpty(); } catch (e) { console.error('seed', e.message); } } return store; }

module.exports = { store, ready, USE_SB, AGENTS, BARRIOS, backend: store.backend };
