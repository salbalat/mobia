/*
 * Mobia — Función serverless con ACCESO (login + roles).
 * Roles: "direccion" (ve todo + panel) y "vendedor" (su workspace; leads filtrados por agente).
 * Persistencia en Supabase (api/_data.js). Reutiliza avm, scoring, inmovilla, whatsapp, auth.
 */
const avm = require('../src/avm');
const scoring = require('../src/scoring');
const inmovilla = require('../src/inmovilla');
const whatsapp = require('../src/whatsapp');
const docusign = require('../src/docusign');
const auth = require('../src/auth');
const users = require('../src/users');
const tele = require('../src/telefonista');
const scouting = require('../src/scouting');
const preciosBarrio = require('../src/precios-barrio');
const radar = require('../src/radar');
const municipios = require('../src/municipios');
const almacenScouting = require('../src/scouting-almacen');

/** Barrido pedido / en marcha / último terminado. «pendiente»: pedido y aún no recogido por el servidor. */
async function estadoBarrido() {
  const [p, e] = await Promise.all([almacenScouting.leer('peticion'), almacenScouting.leer('estado')]);
  const atendido = e?.peticion_atendida || null;
  return {
    backend: almacenScouting.backend(),
    peticion: p || null,
    pendiente: Boolean(p && p.pedido && p.pedido !== atendido && !e?.en_marcha),
    en_marcha: Boolean(e?.en_marcha),
    desde: e?.desde || null,
    ultimo: e?.ultimo || null,
  };
}
const campanasMod = require('./_campanas');
const campanasSync = require('../src/campanas-sync');
const correoImap = require('../src/correo-imap');
const correoSmtp = require('../src/correo-smtp');
const seguridad = require('./_seguridad');
const captacion = require('./_captacion');
const motor = require('../src/motor-inmobiliario');
const redes = require('../src/redes');
const compradoresMod = require('../src/compradores');
const emparejar = require('../src/emparejar');
const { ready, USE_SB, AGENTS, BARRIOS, backend: DATA_BACKEND } = require('./_data');
const db_backend = () => DATA_BACKEND;

const MODE = inmovilla.MOCK ? 'simulado' : 'inmovilla';
const eur = (n) => '€' + Math.round(n).toLocaleString('es-ES');
const agentById = (id) => AGENTS.find((a) => a.id === +id) || AGENTS[0];
const tierLabel = (t) => (t === 'A' ? 'Caliente — llamar hoy' : t === 'B' ? 'Templado — seguimiento 24 h' : 'Frío — secuencia de nurturing');
const pubUser = (u) => ({ name: u.name, role: u.role, agent_id: u.agent_id, username: u.username });

function send(res, code, data, extraHeaders) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', ...(extraHeaders || {}) });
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
  await inmovilla.registrarSeguimiento(contacto.cod_cli, 'Respuesta automática enviada por WhatsApp (Mobia).', 'nota');
  const resp_min = Math.max(1, Math.min(4, lead.mins_ago || 2));
  await db.updateLead(lead.id, { responded: true, resp_min, reply, status: 'respondido', cod_cli: contacto.cod_cli });
  await db.logActivity({ type: 'lead_respuesta', entity: 'lead', entity_id: lead.id, message: `Respuesta <5 min a ${lead.name} (tier ${lead.tier}) · ${prop.ref}${contacto.mode === 'solo_lectura' ? ' (no se escribe en Inmovilla: solo lectura)' : ''}`, meta: { wa: wa.id, mode: wa.mode }, agent_id: lead.agent_id });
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

async function agentsReport(db) {
  const [leads, opps, acts] = [await db.listLeads(), await db.listOpportunities(), await db.listActivities(500)];
  const agentes = AGENTS.map((a) => {
    const aLeads = leads.filter((l) => l.agent_id === a.id);
    const leadsResp = aLeads.filter((l) => l.responded).length;
    const leadsPend = aLeads.length - leadsResp;
    const aOpps = opps.filter((o) => o.agent_id === a.id);
    const oppsCaptadas = aOpps.filter((o) => o.status === 'captada').length;
    const oppsPend = aOpps.filter((o) => o.status !== 'captada').length;
    const aActs = acts.filter((x) => x.agent_id === a.id);
    const tareasPendientes = leadsPend + oppsPend;
    return {
      id: a.id, name: a.name, zona: a.zona, iniciales: a.iniciales,
      leads: aLeads.length, leadsResp, leadsPend, pctSLA: aLeads.length ? Math.round(leadsResp / aLeads.length * 100) : 100,
      opps: aOpps.length, oppsCaptadas, oppsPend,
      acciones: aActs.length, ultima: aActs.length ? aActs[0].created_at : null,
      tareasPendientes, estado: tareasPendientes === 0 ? 'al_dia' : 'atencion',
    };
  });
  return {
    agentes,
    totales: {
      leads: leads.length, leadsResp: leads.filter((l) => l.responded).length, leadsPend: leads.filter((l) => !l.responded).length,
      opps: opps.length, oppsCaptadas: opps.filter((o) => o.status === 'captada').length, oppsSinAsignar: opps.filter((o) => !o.agent_id).length,
      acciones: acts.length, tareasPendientes: agentes.reduce((s, a) => s + a.tareasPendientes, 0),
    },
  };
}

// Embudos: ventas (compradores) y captación (propietarios).
function computeFunnels(leads, opps) {
  const cnt = (arr, ...st) => arr.filter((x) => st.includes(x.status)).length;
  return {
    ventas: [
      ['Leads entrantes', leads.length],
      ['Respondidos <5 min', leads.filter((l) => l.responded).length],
      ['Asignados a agente', cnt(leads, 'asignado', 'visita', 'cerrado')],
      ['Visita agendada', cnt(leads, 'visita', 'cerrado')],
      ['Operación cerrada', cnt(leads, 'cerrado')],
    ],
    captacion: [
      ['Detectadas por IA', opps.length],
      ['Contactadas', cnt(opps, 'contactada', 'captada')],
      ['Captadas (encargo)', cnt(opps, 'captada')],
    ],
  };
}

async function pipeline(db) {
  const [leads, opps] = [await db.listLeads(), await db.listOpportunities()];
  return {
    global: computeFunnels(leads, opps),
    porAgente: AGENTS.map((a) => ({ id: a.id, name: a.name, iniciales: a.iniciales, ...computeFunnels(leads.filter((l) => l.agent_id === a.id), opps.filter((o) => o.agent_id === a.id)) })),
  };
}

async function agentDetail(db, id) {
  const a = AGENTS.find((x) => x.id === id);
  if (!a) return null;
  const leads = (await db.listLeads()).filter((l) => l.agent_id === id);
  const opps = (await db.listOpportunities()).filter((o) => o.agent_id === id);
  const actividad = (await db.listActivities(500)).filter((x) => x.agent_id === id).slice(0, 25);
  const leadsResp = leads.filter((l) => l.responded).length;
  const oppsPend = opps.filter((o) => o.status !== 'captada').length;
  return {
    agent: a,
    kpis: { leads: leads.length, leadsResp, leadsPend: leads.length - leadsResp, pctSLA: leads.length ? Math.round(leadsResp / leads.length * 100) : 100, opps: opps.length, oppsCaptadas: opps.filter((o) => o.status === 'captada').length, tareasPendientes: (leads.length - leadsResp) + oppsPend },
    funnels: computeFunnels(leads, opps),
    leads, opps, actividad,
  };
}

// Asignación automática: vendedor con menos trabajo abierto (leads no cerrados + oportunidades no captadas).
async function leastLoaded(db) {
  const [leads, opps] = [await db.listLeads(), await db.listOpportunities()];
  let best = AGENTS[0].id, bestN = Infinity;
  for (const a of AGENTS) {
    const n = leads.filter((l) => l.agent_id === a.id && l.status !== 'cerrado').length
            + opps.filter((o) => o.agent_id === a.id && o.status !== 'captada').length;
    if (n < bestN) { bestN = n; best = a.id; }
  }
  return best;
}

module.exports = async (req, res) => {
  try {
    if (req.method === 'OPTIONS') return send(res, 204, '');
    const url = new URL(req.url, 'http://localhost');
    const r = url.pathname.split('/').filter(Boolean).slice(1);
    const m = req.method;

    if (r[0] === 'health') return send(res, 200, { ok: true, mode: MODE, backend: db_backend(), auth: true, time: new Date().toISOString() });

    const db = await ready();
    const user = auth.userFromReq(req);

    if (r[0] === 'login' && m === 'POST') {
      const { username, password } = await readBody(req);
      const u = users.getUser(username);
      if (!u || !auth.verifyPassword(password, u.salt, u.hash)) return send(res, 401, { error: 'Usuario o contraseña incorrectos' });
      const token = auth.sign({ uid: u.id, role: u.role, agent_id: u.agent_id, name: u.name, username: u.username });
      await db.logActivity({ type: 'login', message: `Acceso de ${u.name} (${u.role})` });
      return send(res, 200, { ok: true, user: pubUser(u) }, { 'Set-Cookie': auth.setCookieHeader(token) });
    }
    if (r[0] === 'logout') return send(res, 200, { ok: true }, { 'Set-Cookie': auth.clearCookieHeader() });
    if (r[0] === 'me') return user ? send(res, 200, { user: pubUser(user) }) : send(res, 401, { error: 'No autenticado' });

    // ---- Webhook de la telefonista IA (Vapi). Público: Vapi no tiene sesión;
    //      se autentica con su propio secreto (cabecera x-vapi-secret). ----
    if (r[0] === 'vapi' && r[1] === 'tools' && m === 'POST') {
      const expected = process.env.VAPI_SECRET;
      if (!expected) return send(res, 500, { error: 'server_misconfigured' });
      if ((req.headers['x-vapi-secret'] || '') !== expected) return send(res, 401, { error: 'unauthorized' });
      const b = await readBody(req);
      return send(res, 200, await tele.manejarVapi(b, db));
    }

    // ---- requiere sesión ----
    if (!user) return send(res, 401, { error: 'No autenticado' });
    const isDir = user.role === 'direccion';
    // Scouting desde la nube de la UE (Vercel): se trae el último barrido antes de usarlo.
    if (['scouting', 'captacion', 'seguridad', 'precios-barrio', 'valuation', 'radar'].includes(r[0])) { try { await scouting.refrescar(); } catch (e) { console.error('scouting nube', e.message); } }

    /* ---------- Resumen de captación de particulares (solo dirección; datos reales) ---------- */
    if (r[0] === 'captacion' && m === 'GET') {
      if (!isDir) return send(res, 403, { error: 'Solo dirección' });
      return send(res, 200, await captacion.resumen({ scouting, campanasMod, AGENTS }));
    }

    /* ---------- Seguridad y RGPD (solo dirección) ---------- */
    if (r[0] === 'seguridad') {
      if (!isDir) return send(res, 403, { error: 'Solo dirección' });
      const st = campanasMod.almacen();
      try {
        if (!r[1] && m === 'GET') return send(res, 200, { comprobado_en: new Date().toISOString(), comprobaciones: await seguridad.comprobaciones({ db, backend: db.backend, inmovilla, correoSmtp, scouting }), obligaciones: await seguridad.obligaciones(st), estados: seguridad.ESTADOS });
        if (r[1] === 'rgpd' && r[2] && m === 'PATCH') { const b = await readBody(req); const o = await seguridad.cambiarEstado(st, r[2], b.estado, user); await db.logActivity({ type: 'rgpd', message: `RGPD: «${o.ob}» → ${o.estado} (${user.name})` }); return send(res, 200, { ok: true, data: o }); }
      } catch (e) { return send(res, 400, { error: e.message }); }
      return send(res, 404, { error: 'Ruta de seguridad no encontrada' });
    }
    if (r[0] === 'diag') { if (!isDir) return send(res, 403, { error: 'Solo dirección' }); return send(res, 200, await inmovilla.probe()); }
    if (r[0] === 'barrios') return send(res, 200, { data: [...BARRIOS].sort((a, b) => b.ppm - a.ppm) });
    if (r[0] === 'precios-barrio' && m === 'GET') return send(res, 200, preciosBarrio.resumen());
    if (r[0] === 'radar' && m === 'GET') return send(res, 200, { ...radar.listar(), solo_lectura: almacenScouting.soloLectura() });
    if (r[0] === 'agents') return send(res, 200, { data: AGENTS });

    /* ---------- Catastro (función disponible para TODOS los usuarios) ---------- */
    if (r[0] === 'catastro' && m === 'POST') {
      const b = await readBody(req);
      try {
        if (r[1] === 'por-referencia') return send(res, 200, await tele.catastroPorReferencia(b));
        if (r[1] === 'por-coordenadas') return send(res, 200, await tele.catastroPorCoordenadas(b));
        if (r[1] === 'por-direccion') return send(res, 200, await tele.catastroPorDireccion(b));
      } catch (e) { return send(res, 502, { ok: false, error: e.message }); }
    }

    /* ---------- Scouting: oportunidades por debajo del precio de su zona ----------
       Datos del modulo 10_SuperAgente-Scouting (el rastreo corre en el servidor, NO
       aqui: respeta robots.txt, va a 1 peticion cada 5 s y tarda minutos).
       Lectura para cualquier usuario con sesion; desde la web no se dispara rastreo. */
    if (r[0] === 'scouting') {
      /* Del anuncio a la campaña (07-10-2026): solo anuncios de particular del barrido actual. */
      if (r[1] === 'a-campana' && m === 'POST') {
        if (almacenScouting.soloLectura()) return send(res, 409, { error: 'Las campañas se llevan en la app del servidor: esta copia no las guarda.' });
        try {
          const b = await readBody(req);
          const a = (scouting.listar().data || []).find((o) => o.url && o.url === b.url);
          if (!a) return send(res, 400, { error: 'Ese anuncio no está en el barrido actual.' });
          if (a.anunciante !== 'particular') return send(res, 400, { error: 'Solo se pasan a campañas los anuncios de particular.' });
          const cmp = campanasMod.campanas();
          let campanaId = Number(b.campana_id);
          if (b.nueva) {
            const c = await cmp.crearCampana({ nombre: `Captación de particulares · ${new Date().toLocaleDateString('es-ES')}`, promocion: 'Captación de particulares (Scouting)' }, user);
            campanaId = c.id;
          }
          const out = await cmp.anadirDesdeScouting(campanaId, a, user);
          if (out.nuevo) await db.logActivity({ type: 'campana_import', entity: 'campana', entity_id: campanaId, message: `Anuncio de particular pasado de Scouting a «${out.campana.nombre}» por ${user.name}`, agent_id: user.agent_id ?? null });
          return send(res, 200, { ok: true, nuevo: out.nuevo, campana: { id: out.campana.id, nombre: out.campana.nombre }, contacto_id: out.contacto.id });
        } catch (e) { return send(res, 400, { error: e.message }); }
      }
      if (r[1] === 'en-campanas' && m === 'GET') return send(res, 200, await campanasMod.campanas().anunciosEnCampanas());
      /* Ciudades del barrido (18-12-2026): cualquier municipio de España. Elegirlas solo cambia
         qué rastrea el barrido de la mañana en el servidor; desde aquí no se rastrea nada. */
      if (r[1] === 'municipios' && m === 'GET') return send(res, 200, { data: municipios.buscar(url.searchParams.get('q') || '') });
      if (r[1] === 'ciudades' && m === 'GET') return send(res, 200, { ...(await municipios.elegidasCompartidas()), barrido: scouting.ciudadesDelBarrido(), solo_lectura: almacenScouting.soloLectura() });
      if (almacenScouting.soloLectura() && m !== 'GET' && ['ciudades', 'barrido'].includes(r[1])) {
        return send(res, 409, { error: 'Esto se hace en la app del servidor: esta copia solo enseña el último barrido.' });
      }
      if (r[1] === 'ciudades' && m === 'PUT') {
        if (user.role !== 'direccion') return send(res, 403, { error: 'Solo dirección puede cambiar las ciudades del barrido.' });
        try {
          const b = await readBody(req);
          const out = await municipios.guardarCompartidas(b.ciudades, user.name);
          await db.logActivity({ type: 'scouting_ciudades', entity: 'scouting', entity_id: null, message: `Ciudades del scouting: ${out.ciudades.map((c) => c.castellano || c.nombre).join(', ')} (por ${user.name})`, agent_id: user.agent_id ?? null });
          return send(res, 200, { ...out, barrido: scouting.ciudadesDelBarrido() });
        } catch (e) { return send(res, 400, { error: e.message }); }
      }
      /* Rastrear ahora (18-12-2026, Salvador: «en cualquier momento»). La app solo DEJA LA PETICIÓN;
         el servidor la recoge en unos minutos (10_SuperAgente-Scouting/vigilar-peticiones.js), barre al
         ritmo de siempre y sube el resultado. Aquí no se rastrea nada. */
      if (r[1] === 'barrido' && m === 'GET') return send(res, 200, { ...(await estadoBarrido()), solo_lectura: almacenScouting.soloLectura() });
      if (r[1] === 'barrido' && m === 'POST') {
        if (user.role !== 'direccion') return send(res, 403, { error: 'Solo dirección puede lanzar un barrido.' });
        const e = await estadoBarrido();
        if (e.pendiente || e.en_marcha) return send(res, 200, { ...e, nota: 'Ya hay un barrido pedido o en marcha.' });
        const el = await municipios.elegidasCompartidas();
        await almacenScouting.guardar('peticion', { pedido: new Date().toISOString(), por: user.name, ciudades: el.ciudades.map((c) => c.ine) });
        await db.logActivity({ type: 'scouting_barrido', entity: 'scouting', entity_id: null, message: `Barrido de scouting pedido por ${user.name}`, agent_id: user.agent_id ?? null });
        return send(res, 200, await estadoBarrido());
      }
      if (m !== 'GET') return send(res, 405, { error: 'Solo lectura' });
      if (r[1] === 'resumen') return send(res, 200, scouting.resumen());
      if (r[1] === 'nuevos') return send(res, 200, scouting.nuevos());
      if (r[1] === 'historial') return send(res, 200, scouting.historial());
      const q = url.searchParams;
      return send(res, 200, { solo_lectura: almacenScouting.soloLectura(), ...scouting.listar({
        zona: q.get('zona') || undefined,
        ciudad: q.get('ciudad') || undefined,
        clase: q.get('clase') || undefined,
        min: q.get('min') ? Number(q.get('min')) : undefined,
        limite: q.get('limite') ? Number(q.get('limite')) : undefined,
      }) });
    }

    /* ---------- Campañas (promociones) y su canvas de clientes ----------
       Datos en Firestore (med_campanas, med_campana_contactos). Lectura y escritura con
       sesión. Los conectores externos (correo IMAP, Inmovilla) solo LEEN y solo suben de
       etapa con evidencia; interesado/no interesado y la probabilidad los pone la persona. */
    if (r[0] === 'campanas') {
      const cmp = campanasMod.campanas();
      try {
        if (r[1] === 'catalogo') return send(res, 200, { etapas: campanasMod.ETAPAS, probabilidades: campanasMod.PROBABILIDADES, origenes: campanasMod.ORIGENES });
        if (r[1] === 'fuentes') {
          return send(res, 200, {
            correo: correoImap.configurado() ? await correoImap.probar() : { ok: false, motivo: 'no_configurada', nota: 'Faltan IMAP_HOST, IMAP_USER, IMAP_PASS (correo + contraseña del buzón).' },
            envio: correoSmtp.configurado() ? { ok: true, desde: correoSmtp._cfg().from } : { ok: false, motivo: 'no_configurada', nota: 'Falta el buzón de la agencia para enviar (correo y contraseña).' },
            inmovilla: inmovilla.MOCK ? { ok: false, motivo: 'no_configurada', nota: 'Falta INMOVILLA_TOKEN.' } : { ok: true, base: inmovilla.BASE },
            whatsapp: process.env.WHATSAPP_TOKEN ? { ok: true } : { ok: false, motivo: 'no_configurada', nota: 'Sin WHATSAPP_TOKEN: se usan borradores wa.me que envía la persona.' },
            backend: cmp.backend,
          });
        }
        if (!r[1]) {
          if (m === 'GET') return send(res, 200, { data: await cmp.listarCampanas() });
          if (m === 'POST') { const b = await readBody(req); const c = await cmp.crearCampana(b, user); await db.logActivity({ type: 'campana', entity: 'campana', entity_id: c.id, message: `Campaña creada: «${c.nombre}»`, agent_id: user.agent_id ?? null }); return send(res, 200, { ok: true, data: c }); }
        }
        const id = Number(r[1]);
        if (!Number.isFinite(id)) return send(res, 404, { error: 'Campaña no válida' });
        if (!r[2]) {
          if (m === 'PATCH') { const b = await readBody(req); return send(res, 200, { ok: true, data: await cmp.editarCampana(id, b) }); }
          if (m === 'GET') { const todas = await cmp.listarCampanas(); const c = todas.find((x) => x.id === id); return c ? send(res, 200, { data: c }) : send(res, 404, { error: 'Campaña no encontrada' }); }
        }
        if (r[2] === 'sync' && m === 'POST') {
          const todas = await cmp.listarCampanas(); const c = todas.find((x) => x.id === id);
          if (!c) return send(res, 404, { error: 'Campaña no encontrada' });
          const out = await campanasSync.sincronizar(c, cmp);
          await db.logActivity({ type: 'campana_sync', entity: 'campana', entity_id: id, message: `Sync «${c.nombre}»: ${out.altas} altas, ${out.subidas} subidas de etapa`, meta: out.fuentes.map((f) => ({ fuente: f.fuente, status: f.status })), agent_id: user.agent_id ?? null });
          return send(res, 200, { ok: true, ...out });
        }
        if (r[2] === 'contactos') {
          if (!r[3]) {
            if (m === 'GET') return send(res, 200, { data: await cmp.listarContactos(id, { etapa: url.searchParams.get('etapa') || undefined, probabilidad: url.searchParams.get('probabilidad') || undefined, q: url.searchParams.get('q') || undefined,
              // Dirección ve todo (y puede filtrar por agente); un vendedor solo lo suyo.
              agente_id: isDir ? (url.searchParams.get('agente_id') || undefined) : (user.agent_id ?? -1) }) });
            if (m === 'POST') {
              const b = await readBody(req);
              const lista = Array.isArray(b.contactos) ? b.contactos : b.csv ? campanasMod.parsearCSV(b.csv) : [];
              const out = await cmp.importarContactos(id, lista, b.csv ? 'csv' : 'manual');
              await db.logActivity({ type: 'campana_import', entity: 'campana', entity_id: id, message: `Importados ${out.nuevos} contactos (${out.repetidos} ya estaban)`, agent_id: user.agent_id ?? null });
              return send(res, 200, { ok: true, ...out });
            }
          } else if (r[3] === 'desde-leads' && m === 'POST') {
            // Los leads de la bandeja de la app entran en la campaña (un vendedor, solo los suyos).
            let leads = await db.listLeads();
            if (!isDir) leads = leads.filter((l) => l.agent_id === user.agent_id);
            const out = await cmp.importarDesdeLeads(id, leads);
            await db.logActivity({ type: 'campana_import', entity: 'campana', entity_id: id, message: `Importados ${out.nuevos} leads de la app a la campaña (${out.repetidos} ya estaban)`, agent_id: user.agent_id ?? null });
            return send(res, 200, { ok: true, ...out });
          } else {
            const cid = Number(r[3]);
            // Un vendedor solo puede tocar (etapa, nota, acción, borrar) los contactos que tiene asignados.
            if (!isDir && m !== 'GET') {
              const propios = await cmp.listarContactos(id, { agente_id: user.agent_id ?? -1 });
              if (!propios.some((x) => x.id === cid)) return send(res, 403, { error: 'Solo puedes tocar tus contactos' });
            }
            if (r[4] === 'accion' && m === 'POST') { const b = await readBody(req); return send(res, 200, { ok: true, data: await cmp.registrarAccion(id, cid, b, user) }); }
            /* Enviar desde el portal con el buzón de la agencia: UN correo, UNA persona, por clic.
               Tope diario (CORREO_TOPE_DIA, 50 por defecto) y copia en «Enviados» si el buzón lo permite. */
            if (r[4] === 'enviar' && m === 'POST') {
              if (!correoSmtp.configurado()) return send(res, 409, { error: 'Falta configurar el correo de la agencia.' });
              const b = await readBody(req);
              const c = (await cmp.listarContactos(id)).find((x) => x.id === cid);
              if (!c) return send(res, 404, { error: 'Contacto no encontrado' });
              const tope = Number(process.env.CORREO_TOPE_DIA || 50);
              await cmp.enviosDeHoy(tope);   // si ya se llegó al tope, no se envía
              const env = await correoSmtp.enviar({ to: c.email, toNombre: c.nombre, asunto: b.asunto, texto: b.texto, fromNombre: `${user.name} · Mobia` });
              await cmp.enviosDeHoy(tope, { contar: true });   // solo cuenta lo que ha salido
              const copia = await correoImap.guardarEnEnviados(env.raw);
              const data = await cmp.registrarAccion(id, cid, { tipo: 'email', detalle: `Enviado desde el portal: «${String(b.asunto).slice(0, 120)}»${copia.ok ? '' : ' (sin copia en Enviados)'}` }, user);
              await db.logActivity({ type: 'correo', entity: 'campana', entity_id: id, message: `Correo enviado desde el portal por ${user.name}`, agent_id: user.agent_id ?? null });
              return send(res, 200, { ok: true, data, copia_enviados: copia.ok ? copia.carpeta : null, aviso: copia.ok ? null : copia.motivo });
            }
            if (m === 'PATCH') { const b = await readBody(req); return send(res, 200, { ok: true, data: await cmp.actualizarContacto(id, cid, b, user) }); }
            if (m === 'DELETE') { await cmp.borrarContacto(id, cid); return send(res, 200, { ok: true }); }
          }
        }
        return send(res, 404, { error: 'Ruta de campañas no encontrada' });
      } catch (e) { return send(res, 400, { error: e.message }); }
    }

    /* ---------- Recados de la telefonista (solo Dirección los gestiona) ---------- */
    if (r[0] === 'recados') {
      if (!isDir) return send(res, 403, { error: 'Solo dirección' });
      if (m === 'GET') return send(res, 200, { data: await tele.listarRecados(db) });
      if (m === 'POST') { const b = await readBody(req); const out = await tele.guardarRecado(db, b); return send(res, 200, { ok: true, ...out }); }
    }
    if (r[0] === 'dashboard') { if (!isDir) return send(res, 403, { error: 'Solo dirección' }); return send(res, 200, await dashboard(db)); }
    if (r[0] === 'agents-report') { if (!isDir) return send(res, 403, { error: 'Solo dirección' }); return send(res, 200, await agentsReport(db)); }
    if (r[0] === 'pipeline') { if (!isDir) return send(res, 403, { error: 'Solo dirección' }); return send(res, 200, await pipeline(db)); }
    if (r[0] === 'agent') { if (!isDir) return send(res, 403, { error: 'Solo dirección' }); const det = await agentDetail(db, +r[1]); return det ? send(res, 200, det) : send(res, 404, { error: 'Agente no encontrado' }); }
    if (r[0] === 'activities') { if (!isDir) return send(res, 403, { error: 'Solo dirección' }); return send(res, 200, { data: await db.listActivities() }); }

    /* ---------- Oportunidades ---------- */
    if (r[0] === 'opportunities') {
      if (m === 'GET' && !r[1]) { const data = await db.listOpportunities({ barrio: url.searchParams.get('barrio'), q: url.searchParams.get('q') }); return send(res, 200, { data, total: data.length }); }
      if (m === 'POST' && !r[1]) {
        const b = await readBody(req);
        const sigs = Array.isArray(b.signals) && b.signals.length ? b.signals : [scoring.CAPTACION_SIGNALS[0]];
        const score = b.score || scoring.captacionScore(sigs, b.barrio, 0);
        const val = b.val || avm.valuation({ barrio: b.barrio, m2: +b.m2 || 90, estado: b.estado, planta: b.planta, asc: b.asc, ext: b.ext, hab: +b.hab }).value;
        const agente = +b.agent_id || user.agent_id || (await leastLoaded(db));
        const row = await db.createOpportunity({ owner: b.owner || 'Propietario', barrio: b.barrio || 'Russafa', calle: b.calle || '', num: +b.num || 0, m2: +b.m2 || 90, hab: +b.hab || 3, estado: b.estado || 'Buen estado', planta: b.planta || 'Intermedia', asc: b.asc || 'Sí', ext: b.ext || 'Exterior luminoso', score, val, phone: b.phone || '', signals: sigs, status: 'nueva', agent_id: agente });
        await db.logActivity({ type: 'alta', entity: 'opportunity', entity_id: row.id, message: `${user.name} dio de alta la oportunidad ${row.owner} (${row.barrio}) · asignada a ${agentById(agente).name}`, agent_id: agente });
        return send(res, 200, { ok: true, data: row });
      }
      const id = +r[1]; const o = await db.getOpportunity(id);
      if (!o) return send(res, 404, { error: 'Oportunidad no encontrada' });
      if (m === 'GET' && r[2] === 'referencia-oficial') {
        // Segunda opinión de zona del motor común (solo lectura). No sustituye a avm (o.val).
        const ref = await motor.referenciaOficial({ calle: o.calle, num: o.num, m2: o.m2, precio: o.val, tipo: o.tipo || 'piso' });
        return send(res, 200, { data: ref });
      }
      if (m === 'GET') return send(res, 200, { data: o });
      if (m === 'PUT') { const b = await readBody(req); await db.updateOpportunity(id, b); return send(res, 200, { ok: true }); }
      if (m === 'DELETE') { await db.deleteOpportunity(id); await db.logActivity({ type: 'baja', entity: 'opportunity', entity_id: id, message: `${user.name} eliminó la oportunidad ${o.owner}`, agent_id: user.agent_id }); return send(res, 200, { ok: true }); }
      if (m === 'POST' && r[2] === 'capture') {
        const c = await inmovilla.upsertContacto({ nombre: o.owner, telefono1: o.phone, zona: o.barrio });
        await db.updateOpportunity(id, { status: 'captada', cod_cli: c.cod_cli, agent_id: o.agent_id || user.agent_id });
        await db.logActivity({ type: 'captacion', entity: 'opportunity', entity_id: id, message: c.mode === 'solo_lectura' ? `${o.owner} (${o.barrio}) captado por ${user.name} (no se escribe en Inmovilla: solo lectura)` : `${o.owner} (${o.barrio}) añadido a Inmovilla por ${user.name}`, meta: { cod_cli: c.cod_cli, mode: c.mode }, agent_id: o.agent_id || user.agent_id });
        return send(res, 200, { ok: true, cod_cli: c.cod_cli, status: 'captada' });
      }
      if (m === 'POST' && r[2] === 'call') { await db.updateOpportunity(id, { status: 'contactada', agent_id: o.agent_id || user.agent_id }); await db.logActivity({ type: 'llamada', entity: 'opportunity', entity_id: id, message: `${user.name} programó llamada a ${o.owner}`, agent_id: user.agent_id }); return send(res, 200, { ok: true, status: 'contactada' }); }
      if (m === 'POST' && r[2] === 'assign') { const b = await readBody(req); const ag = agentById(+b.agent_id || o.agent_id); await db.updateOpportunity(id, { agent_id: ag.id }); await db.logActivity({ type: 'asignacion', entity: 'opportunity', entity_id: id, message: `Oportunidad ${o.owner} (${o.barrio}) asignada a ${ag.name} por ${user.name}`, agent_id: ag.id }); return send(res, 200, { ok: true, agent: ag }); }
    }

    /* ---------- Fichas para redes (textos con IA; no publica en ninguna red) ---------- */
    if (r[0] === 'redes') {
      if (m === 'GET' && r[1] === 'estado') return send(res, 200, { ia: redes.modo(), redes: redes.REDES });
      if (m === 'POST' && r[1] === 'generar') {
        const b = await readBody(req);
        const prop = await db.getPropertyByRef(String(b.ref || ''));
        if (!prop) return send(res, 404, { error: 'No está en la cartera: ' + (b.ref || '—') });
        const out = await redes.generar({ prop, extras: b.extras, redes: b.redes });
        await db.logActivity({ type: 'redes', entity: 'property', entity_id: prop.id, message: `${user.name} preparó textos para redes de ${prop.ref} (${out.modo === 'claude' ? 'IA' : 'plantilla'})`, agent_id: user.agent_id });
        return send(res, 200, out);
      }
    }

    /* ---------- Portal de compradores: quién se ha registrado y qué busca (solo lectura) ---------- */
    if (r[0] === 'compradores' && m === 'GET' && !r[1]) {
      if (typeof db.listCompradores !== 'function') return send(res, 200, { data: [] });
      const cartera = await db.listProperties();
      const data = (await db.listCompradores()).map((c) => {
        const encajan = emparejar.emparejar(c.perfil || {}, cartera, 5).map((x) => ({ ref: x.ref, puntos: x.puntos }));
        return { ...compradoresMod.vista(c), resumen: compradoresMod.resumen(c.perfil), encajan };
      });
      return send(res, 200, { data });
    }

    /* ---------- Cartera ---------- */
    if (r[0] === 'properties') {
      if (m === 'GET' && !r[1]) return send(res, 200, { data: await db.listProperties() });
      if (m === 'POST' && !r[1]) {
        const b = await readBody(req);
        const price = +b.price || avm.valuation({ barrio: b.barrio, m2: +b.m2 || 90, estado: b.estado, planta: b.planta }).value;
        const ref = b.ref || ('CM-' + (1000 + Math.floor(Math.random() * 9000)));
        const row = await db.createProperty({ ref, barrio: b.barrio || 'Russafa', tipo: b.tipo || 'Piso', m2: +b.m2 || 90, price, dias: +b.dias || 0, visitas: +b.visitas || 0, estado: b.estado_portal || 'pub', sugerencia: b.sugerencia || 'Optimizar título (+30% clics)', agent_id: +b.agent_id || user.agent_id || 1, hab: +b.hab || null, banos: +b.banos || null, ciudad: b.ciudad ? String(b.ciudad).replace(/[<>]/g, '').trim().slice(0, 60) || null : null, titulo: b.titulo ? String(b.titulo).slice(0, 120) : null, descripcion: b.descripcion ? String(b.descripcion).slice(0, 2000) : null, fotos: Array.isArray(b.fotos) ? b.fotos.filter((u) => /^https:\/\//.test(u)).slice(0, 12) : [] });
        await db.logActivity({ type: 'alta', entity: 'property', entity_id: row.id, message: `${user.name} dio de alta el inmueble ${row.ref} (${row.barrio})`, agent_id: user.agent_id });
        return send(res, 200, { ok: true, data: row });
      }
      const id = +r[1]; if (m === 'PUT') { const b = await readBody(req); await db.updateProperty(id, b); return send(res, 200, { ok: true }); }
      if (m === 'DELETE') { await db.deleteProperty(id); await db.logActivity({ type: 'baja', entity: 'property', entity_id: id, message: `${user.name} eliminó un inmueble (#${id})`, agent_id: user.agent_id }); return send(res, 200, { ok: true }); }
    }

    /* ---------- Firmas electrónicas (DocuSign) ---------- */
    if (r[0] === 'firmas') {
      if (m === 'GET' && !r[1]) {
        let data = await db.listFirmas();
        if (!isDir) data = data.filter((f) => f.agent_id === user.agent_id);
        return send(res, 200, { data, pendientes: data.filter((f) => f.status !== 'firmado' && f.status !== 'rechazado').length });
      }
      if (m === 'POST' && !r[1]) {
        const b = await readBody(req);
        let signer = b.signer_name, titulo = b.titulo, ref = '';
        if (b.entity === 'opportunity') { const o = await db.getOpportunity(+b.entity_id); if (o) { signer = signer || o.owner; ref = `${o.calle || ''} (${o.barrio})`; } }
        else if (b.entity === 'lead') { const l = await db.getLead(+b.entity_id); if (l) { signer = signer || l.name; ref = l.property_ref; } }
        const tipo = b.tipo || 'encargo';
        const tlabel = { encargo: 'Hoja de encargo de venta', reserva: 'Contrato de reserva', arras: 'Contrato de arras' }[tipo] || 'Documento';
        titulo = titulo || `${tlabel} · ${ref}`;
        const env = await docusign.createEnvelope({ signerName: signer || 'Firmante', signerEmail: b.signer_email || 'firmante@ejemplo.com', docTitle: titulo });
        const row = await db.createFirma({ tipo, titulo, entity: b.entity || null, entity_id: +b.entity_id || null, signer_name: signer || 'Firmante', signer_email: b.signer_email || '', status: 'enviado', envelope_id: env.envelopeId, recordatorios: 0, agent_id: user.agent_id || (b.agent_id ? +b.agent_id : null) });
        await db.logActivity({ type: 'firma_enviada', entity: 'firma', entity_id: row.id, message: `${user.name} envió a firmar «${titulo}» a ${signer}`, meta: { envelope: env.envelopeId, mode: env.mode }, agent_id: user.agent_id });
        return send(res, 200, { ok: true, data: row, mode: env.mode });
      }
      const id = +r[1]; const fdoc = await db.getFirma(id);
      if (!fdoc) return send(res, 404, { error: 'Documento no encontrado' });
      if (!isDir && fdoc.agent_id !== user.agent_id) return send(res, 403, { error: 'Documento de otro agente' });
      if (m === 'POST' && r[2] === 'remind') { await docusign.sendReminder(fdoc.envelope_id); await db.updateFirma(id, { recordatorios: (fdoc.recordatorios || 0) + 1 }); await db.logActivity({ type: 'firma_recordatorio', entity: 'firma', entity_id: id, message: `Recordatorio de firma reenviado a ${fdoc.signer_name} («${fdoc.titulo}»)`, agent_id: fdoc.agent_id }); return send(res, 200, { ok: true }); }
      if (m === 'POST' && r[2] === 'sign') { await db.updateFirma(id, { status: 'firmado', signed_at: new Date().toISOString() }); await db.logActivity({ type: 'firma_firmada', entity: 'firma', entity_id: id, message: `Documento firmado: «${fdoc.titulo}» por ${fdoc.signer_name}`, agent_id: fdoc.agent_id }); return send(res, 200, { ok: true }); }
    }

    /* ---------- Valoración ---------- */
    if (r[0] === 'valuation' && m === 'POST') {
      const p = await readBody(req); const m2 = +p.m2 || 90;
      const b = preciosBarrio.barrio(p.ciudad, p.barrio, m2);
      if (!b) return send(res, 400, { error: 'Elige una ciudad y un barrio con anuncios suficientes.' });
      return send(res, 200, { data: { ...avm.valuation({ ...p, m2, base: b.ppm }), anuncios: b.n, comparables: b.comparables } });
    }

    /* ---------- Leads ---------- */
    if (r[0] === 'leads') {
      if (m === 'GET' && !r[1]) {
        let data = await db.listLeads();
        if (!isDir) data = data.filter((l) => l.agent_id === user.agent_id);
        return send(res, 200, { data, pendientes: data.filter((l) => !l.responded).length });
      }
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
        const agent_id = +b.agent_id || (user.role === 'vendedor' ? user.agent_id : (await leastLoaded(db)));
        const lead = await db.createLead({ name: `${first} ${last}`, first, canal, property_ref: prop.ref, budget, tier: sc.tier, score: sc.raw, signals: sc.signals, alts, mins_ago: 0, responded: false, resp_min: null, reply: null, phone: b.phone || ('6' + (10 + Math.floor(Math.random() * 70)) + ' ' + (100 + Math.floor(Math.random() * 800)) + ' ' + (100 + Math.floor(Math.random() * 800))), agent_id, status: 'nuevo' });
        const out = await autoRespond(db, lead);
        return send(res, 200, { ok: true, lead: { ...lead, responded: true, resp_min: out.resp_min, reply: out.reply }, respuesta: out.reply, whatsapp: out.wa });
      }
      const id = +r[1]; const l = await db.getLead(id);
      if (!l) return send(res, 404, { error: 'Lead no encontrado' });
      if (!isDir && l.agent_id !== user.agent_id) return send(res, 403, { error: 'Lead de otro agente' });
      if (m === 'GET') return send(res, 200, { data: l, sla: scoring.TIER_SLA[l.tier], tierLabel: tierLabel(l.tier) });
      if (m === 'DELETE') { await db.deleteLead(id); return send(res, 200, { ok: true }); }
      if (m === 'POST' && r[2] === 'respond') { const out = await autoRespond(db, l); return send(res, 200, { ok: true, respuesta: out.reply, whatsapp: out.wa }); }
      if (m === 'POST' && r[2] === 'assign') { const b = await readBody(req); const ag = agentById(b.agent_id || l.agent_id); await inmovilla.asignarAgente(l.cod_cli, ag.name); await db.updateLead(id, { agent_id: ag.id, status: 'asignado' }); await db.logActivity({ type: 'asignacion', entity: 'lead', entity_id: id, message: `Lead ${l.name} asignado a ${ag.name} por ${user.name}`, agent_id: ag.id }); return send(res, 200, { ok: true, agent: ag }); }
      if (m === 'POST' && r[2] === 'visit') { await inmovilla.crearVisita(l.cod_cli, l.property_ref, null); await db.updateLead(id, { status: 'visita' }); await db.logActivity({ type: 'visita', entity: 'lead', entity_id: id, message: `Visita (Calendly) enviada a ${l.name} por ${user.name}`, agent_id: l.agent_id }); return send(res, 200, { ok: true }); }
      if (m === 'POST' && r[2] === 'close') { await db.updateLead(id, { status: 'cerrado' }); await db.logActivity({ type: 'cierre', entity: 'lead', entity_id: id, message: `Operación cerrada con ${l.name} (${l.property_ref}) por ${user.name}`, agent_id: l.agent_id }); return send(res, 200, { ok: true }); }
    }

    return send(res, 404, { error: 'Ruta no encontrada: ' + url.pathname });
  } catch (e) { send(res, 500, { error: e.message }); }
};
