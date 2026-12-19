/*
 * Mediterra IA — Función serverless (Vercel).
 * API completa con persistencia (Supabase si hay env; memoria si no).
 * Reutiliza avm.js, scoring.js, inmovilla.js, whatsapp.js.
 */
const avm = require('../src/avm');
const scoring = require('../src/scoring');
const inmovilla = require('../src/inmovilla');
const whatsapp = require('../src/whatsapp');
const tele = require('../src/telefonista');
const { ready, USE_SB, AGENTS, BARRIOS } = require('./_data');

const MODE = inmovilla.MOCK ? 'simulado' : 'inmovilla';
const eur = (n) => '€' + Math.round(n).toLocaleString('es-ES');
const agentById = (id) => AGENTS.find((a) => a.id === +id) || AGENTS[0];
const tierLabel = (t) => (t === 'A' ? 'Caliente — llamar hoy' : t === 'B' ? 'Templado — seguimiento 24 h' : 'Frío — secuencia de nurturing');

function send(res, code, data) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
  res.end(typeof data === 'string' ? data : JSON.stringify(data));
}
function readBody(req) { return new Promise((resolve) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch { resolve({}); } }); }); }

async function autoRespond(db, lead) {
  const prop = (await db.getPropertyByRef(lead.property_ref)) || { ref: lead.property_ref, barrio: '—', tipo: 'Piso', price: 0 };
  const alts = [];
  for (const ref of (lead.alts || [])) { const p = await db.getPropertyByRef(ref); if (p) alts.push({ ref: p.ref, barrio: p.barrio, tipo: p.tipo, price: p.price }); }
  const agente = agentById(lead.agent_id).name.split(' ')[0];
  const reply = whatsapp.buildLeadReply({ first: lead.first, agente, property: prop, alts }, eur);
  const wa = await whatsapp.send(lead.phone, reply);
  const contacto = await inmovilla.upsertContacto({ nombre: lead.first, telefono1: lead.phone, origen: lead.canal });
  await inmovilla.upsertDemanda({ cod_cli: contacto.cod_cli, zona: prop.barrio, precio_max: lead.budget, inmueble_interes: prop.ref });
  await inmovilla.registrarSeguimiento(contacto.cod_cli, 'Respuesta automática enviada por WhatsApp (Mediterra IA).', 'nota');
  const resp_min = Math.max(1, Math.min(4, lead.mins_ago || 2));
  await db.updateLead(lead.id, { responded: true, resp_min, reply, status: 'respondido', cod_cli: contacto.cod_cli });
  await db.logActivity({ type: 'lead_respuesta', entity: 'lead', entity_id: lead.id, message: `Respuesta <5 min a ${lead.name} (tier ${lead.tier}) · ${prop.ref}`, meta: { wa: wa.id, mode: wa.mode } });
  return { reply, wa, contacto, resp_min };
}

async function dashboard(db) {
  const [opps, leads] = [await db.listOpportunities(), await db.listLeads()];
  const hot = opps.filter((o) => o.score >= 75);
  const pctResp = leads.length ? Math.round(leads.filter((l) => l.responded).length / leads.length * 100) : 0;
  const captadas = opps.filter((o) => o.status === 'captada').length;
  const tiers = { A: 0, B: 0, C: 0 }; leads.forEach((l) => (tiers[l.tier] = (tiers[l.tier] || 0) + 1));
  const porBarrio = {}; opps.forEach((o) => (porBarrio[o.barrio] = (porBarrio[o.barrio] || 0) + 1));
  return {
    mode: MODE, backend: db.backend,
    kpis: { captacionesMes: 14 + captadas, captacionesAntes: 8, tiempoRespuesta: '4 min', tiempoAntes: '3 h', horasAdmin: '10 h', horasAntes: '50 h', roi: '340%', payback: '2 meses', leadsHoy: leads.length, pctResp, oportunidadesActivas: opps.filter((o) => o.score >= 55).length, valorPotencial: hot.reduce((a, o) => a + (o.val || 0), 0) },
    funnel: [['Detectadas por IA', opps.length * 9 + 6], ['Contactadas', Math.round(opps.length * 4)], ['Valoración hecha', Math.round(opps.length * 2.1)], ['Encargo firmado', 14 + captadas]],
    tiers, barrios: [...BARRIOS].sort((a, b) => b.ppm - a.ppm), porBarrio: Object.entries(porBarrio).sort((a, b) => b[1] - a[1]),
    impacto: [['Leads atendidos en <5 min', '30%', pctResp + '%'], ['Captaciones mensuales', '8', String(14 + captadas)], ['Tiempo de respuesta', '3 h', '4 min'], ['Horas de administración / mes', '50 h', '10 h'], ['CAC medio por lead', '345 €', '214 €']],
    actividad: await db.listActivities(),
  };
}

module.exports = async (req, res) => {
  try {
    if (req.method === 'OPTIONS') return send(res, 204, '');
    const url = new URL(req.url, 'http://localhost');
    const r = url.pathname.split('/').filter(Boolean).slice(1);
    const m = req.method;

    if (r[0] === 'health') return send(res, 200, { ok: true, mode: MODE, backend: USE_SB ? 'supabase' : 'memory', time: new Date().toISOString() });
    if (r[0] === 'diag') return send(res, 200, await inmovilla.probe());
    if (r[0] === 'barrios') return send(res, 200, { data: [...BARRIOS].sort((a, b) => b.ppm - a.ppm) });
    if (r[0] === 'agents') return send(res, 200, { data: AGENTS });

    const db = await ready();

    if (r[0] === 'dashboard') return send(res, 200, await dashboard(db));
    if (r[0] === 'activities') return send(res, 200, { data: await db.listActivities() });

    /* ---------- Oportunidades ---------- */
    if (r[0] === 'opportunities') {
      if (m === 'GET' && !r[1]) { const data = await db.listOpportunities({ barrio: url.searchParams.get('barrio'), q: url.searchParams.get('q') }); return send(res, 200, { data, total: data.length }); }
      if (m === 'POST' && !r[1]) {
        const b = await readBody(req);
        const sigs = Array.isArray(b.signals) && b.signals.length ? b.signals : [scoring.CAPTACION_SIGNALS[0]];
        const score = b.score || scoring.captacionScore(sigs, b.barrio, 0);
        const val = b.val || avm.valuation({ barrio: b.barrio, m2: +b.m2 || 90, estado: b.estado, planta: b.planta, asc: b.asc, ext: b.ext, hab: +b.hab }).value;
        const row = await db.createOpportunity({ owner: b.owner || 'Propietario', barrio: b.barrio || 'Russafa', calle: b.calle || '', num: +b.num || 0, m2: +b.m2 || 90, hab: +b.hab || 3, estado: b.estado || 'Buen estado', planta: b.planta || 'Intermedia', asc: b.asc || 'Sí', ext: b.ext || 'Exterior luminoso', score, val, phone: b.phone || '', signals: sigs, status: 'nueva' });
        await db.logActivity({ type: 'alta', entity: 'opportunity', entity_id: row.id, message: `Alta manual de oportunidad: ${row.owner} (${row.barrio})` });
        return send(res, 200, { ok: true, data: row });
      }
      const id = +r[1]; const o = await db.getOpportunity(id);
      if (!o) return send(res, 404, { error: 'Oportunidad no encontrada' });
      if (m === 'GET') return send(res, 200, { data: o });
      if (m === 'PUT') { const b = await readBody(req); await db.updateOpportunity(id, b); return send(res, 200, { ok: true }); }
      if (m === 'DELETE') { await db.deleteOpportunity(id); await db.logActivity({ type: 'baja', entity: 'opportunity', entity_id: id, message: `Oportunidad eliminada: ${o.owner}` }); return send(res, 200, { ok: true }); }
      if (m === 'POST' && r[2] === 'capture') {
        const c = await inmovilla.upsertContacto({ nombre: o.owner, telefono1: o.phone, zona: o.barrio });
        await db.updateOpportunity(id, { status: 'captada', cod_cli: c.cod_cli });
        await db.logActivity({ type: 'captacion', entity: 'opportunity', entity_id: id, message: `${o.owner} (${o.barrio}) añadido a Inmovilla como oportunidad de captación`, meta: { cod_cli: c.cod_cli, mode: c.mode } });
        return send(res, 200, { ok: true, cod_cli: c.cod_cli, status: 'captada' });
      }
      if (m === 'POST' && r[2] === 'call') { await db.updateOpportunity(id, { status: 'contactada' }); await db.logActivity({ type: 'llamada', entity: 'opportunity', entity_id: id, message: `Recordatorio de llamada a ${o.owner} creado en la agenda` }); return send(res, 200, { ok: true, status: 'contactada' }); }
    }

    /* ---------- Cartera ---------- */
    if (r[0] === 'properties') {
      if (m === 'GET' && !r[1]) return send(res, 200, { data: await db.listProperties() });
      if (m === 'POST' && !r[1]) {
        const b = await readBody(req);
        const price = +b.price || avm.valuation({ barrio: b.barrio, m2: +b.m2 || 90, estado: b.estado, planta: b.planta }).value;
        const ref = b.ref || ('CM-' + (1000 + Math.floor(Math.random() * 9000)));
        const row = await db.createProperty({ ref, barrio: b.barrio || 'Russafa', tipo: b.tipo || 'Piso', m2: +b.m2 || 90, price, dias: +b.dias || 0, visitas: +b.visitas || 0, estado: b.estado_portal || 'pub', sugerencia: b.sugerencia || 'Optimizar título (+30% clics)', agent_id: +b.agent_id || 1 });
        await db.logActivity({ type: 'alta', entity: 'property', entity_id: row.id, message: `Alta manual de inmueble ${row.ref} (${row.barrio})` });
        return send(res, 200, { ok: true, data: row });
      }
      const id = +r[1]; if (m === 'PUT') { const b = await readBody(req); await db.updateProperty(id, b); return send(res, 200, { ok: true }); }
      if (m === 'DELETE') { await db.deleteProperty(id); await db.logActivity({ type: 'baja', entity: 'property', entity_id: id, message: `Inmueble eliminado (#${id})` }); return send(res, 200, { ok: true }); }
    }

    /* ---------- Valoración ---------- */
    if (r[0] === 'valuation' && m === 'POST') {
      const p = await readBody(req); const v = avm.valuation(p);
      let a = (p.m2 | 0) + 7; const rnd = () => (a = (a * 16807) % 2147483647) / 2147483647;
      await db.logActivity({ type: 'valoracion', message: `Valoración IA · ${p.barrio || 'Russafa'} ${p.m2 || ''} m² → ${eur(v.value)}` });
      return send(res, 200, { data: { ...v, comparables: avm.comparables(rnd, { barrio: p.barrio || 'Russafa', m2: +p.m2 || 90, planta: p.planta }) } });
    }

    /* ---------- Leads ---------- */
    if (r[0] === 'leads') {
      if (m === 'GET' && !r[1]) { const data = await db.listLeads(); return send(res, 200, { data, pendientes: data.filter((l) => !l.responded).length }); }
      if (m === 'POST' && !r[1]) {
        const b = await readBody(req); const props = await db.listProperties();
        if (!props.length) return send(res, 400, { error: 'No hay inmuebles en cartera para asociar el lead' });
        const prop = b.property_ref ? (await db.getPropertyByRef(b.property_ref)) || props[0] : props[Math.floor(Math.random() * props.length)];
        const first = b.first || ['Carlos', 'Laura', 'Sergio', 'Nuria', 'Pau', 'Aitana'][Math.floor(Math.random() * 6)];
        const last = b.last || ['Navarro', 'Ortí', 'Sanchis', 'Climent', 'Beltrán'][Math.floor(Math.random() * 5)];
        const canal = b.canal || ['Idealista', 'Fotocasa', 'Habitaclia', 'Web propia'][Math.floor(Math.random() * 4)];
        const budget = +b.budget || Math.round(prop.price * (0.85 + Math.random() * 0.28) / 1000) * 1000;
        const sc = scoring.leadScore({ budget, price: prop.price, zoneMatch: 12 + Math.floor(Math.random() * 9), typeMatch: 8 + Math.floor(Math.random() * 9), urgency: Math.floor(Math.random() * 19), canal });
        const alts = props.filter((x) => x.ref !== prop.ref).sort((a, b2) => Math.abs(a.price - budget) - Math.abs(b2.price - budget)).slice(0, 2).map((a) => a.ref);
        const lead = await db.createLead({ name: `${first} ${last}`, first, canal, property_ref: prop.ref, budget, tier: sc.tier, score: sc.raw, signals: sc.signals, alts, mins_ago: 0, responded: false, resp_min: null, reply: null, phone: b.phone || ('6' + (10 + Math.floor(Math.random() * 70)) + ' ' + (100 + Math.floor(Math.random() * 800)) + ' ' + (100 + Math.floor(Math.random() * 800))), agent_id: +b.agent_id || (1 + Math.floor(Math.random() * 3)), status: 'nuevo' });
        const out = await autoRespond(db, lead);
        return send(res, 200, { ok: true, lead: { ...lead, responded: true, resp_min: out.resp_min, reply: out.reply }, respuesta: out.reply, whatsapp: out.wa });
      }
      const id = +r[1]; const l = await db.getLead(id);
      if (!l) return send(res, 404, { error: 'Lead no encontrado' });
      if (m === 'GET') return send(res, 200, { data: l, sla: scoring.TIER_SLA[l.tier], tierLabel: tierLabel(l.tier) });
      if (m === 'DELETE') { await db.deleteLead(id); return send(res, 200, { ok: true }); }
      if (m === 'POST' && r[2] === 'respond') { const out = await autoRespond(db, l); return send(res, 200, { ok: true, respuesta: out.reply, whatsapp: out.wa }); }
      if (m === 'POST' && r[2] === 'assign') { const b = await readBody(req); const ag = agentById(b.agent_id || l.agent_id); await inmovilla.asignarAgente(l.cod_cli, ag.name); await db.updateLead(id, { agent_id: ag.id, status: 'asignado' }); await db.logActivity({ type: 'asignacion', entity: 'lead', entity_id: id, message: `Lead ${l.name} asignado a ${ag.name} en Inmovilla` }); return send(res, 200, { ok: true, agent: ag }); }
      if (m === 'POST' && r[2] === 'visit') { await inmovilla.crearVisita(l.cod_cli, l.property_ref, null); await db.updateLead(id, { status: 'visita' }); await db.logActivity({ type: 'visita', entity: 'lead', entity_id: id, message: `Enlace de visita (Calendly) enviado a ${l.name}` }); return send(res, 200, { ok: true }); }
    }

    /* ---------- Recepcionista IA: Catastro ---------- */
    if (r[0] === 'catastro' && m === 'POST') {
      const b = await readBody(req);
      try {
        if (r[1] === 'por-referencia') return send(res, 200, await tele.catastroPorReferencia(b));
        if (r[1] === 'por-coordenadas') return send(res, 200, await tele.catastroPorCoordenadas(b));
        if (r[1] === 'por-direccion') return send(res, 200, await tele.catastroPorDireccion(b));
      } catch (e) { return send(res, 502, { ok: false, error: e.message }); }
    }

    /* ---------- Recepcionista IA: recados ---------- */
    if (r[0] === 'recados') {
      if (m === 'GET') return send(res, 200, { data: await tele.listarRecados(db) });
      if (m === 'POST') { const b = await readBody(req); const out = await tele.guardarRecado(db, b); return send(res, 200, { ok: true, ...out }); }
    }

    /* ---------- Recepcionista IA: webhook de voz (Vapi) ---------- */
    if (r[0] === 'vapi' && r[1] === 'tools' && m === 'POST') {
      const expected = process.env.VAPI_SECRET;
      if (!expected) return send(res, 500, { error: 'server_misconfigured' });
      if ((req.headers['x-vapi-secret'] || '') !== expected) return send(res, 401, { error: 'unauthorized' });
      const b = await readBody(req);
      return send(res, 200, await tele.manejarVapi(b, db));
    }

    return send(res, 404, { error: 'Ruta no encontrada: ' + url.pathname });
  } catch (e) { send(res, 500, { error: e.message }); }
};
