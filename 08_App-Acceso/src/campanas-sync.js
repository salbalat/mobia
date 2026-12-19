/*
 * Sincronización del canvas de una campaña con las fuentes externas.
 *
 *   correo   → quién ha CONTESTADO al mailing (respuestas) y quién ha llegado por un
 *              PORTAL (Fotocasa, Idealista, Habitaclia, pisos.com…) preguntando por
 *              la promoción. Lector IMAP con correo + contraseña (src/correo-imap.js).
 *   inmovilla→ clientes de la cartera y seguimientos desde la fecha de envío: si el
 *              mailing se anota como seguimiento, de ahí sale «enviado». Y los leads
 *              de portales que Inmovilla ya recoge (con su `source`).
 *
 * Cada fuente devuelve un estado honesto: ok | no_configurada | error, con nota.
 * Nunca se inventa un contacto ni una etapa: solo se sube de etapa con evidencia
 * (una respuesta = «contestado»; un envío = «enviado»). Bajar de etapa o marcar
 * interesado/no interesado lo hace siempre una persona.
 */
const correo = require('./correo-imap');
const inmovilla = require('./inmovilla');

const now = () => new Date().toISOString();

/** Respuestas y leads de portal del buzón → contactos del canvas. */
async function sincronizarCorreo(campana, dominio) {
  const desde = campana.fecha_envio ? new Date(campana.fecha_envio).getTime() - 86400000 : Date.now() - 30 * 86400000;
  const r = await correo.leerCampana({ desde, asunto: campana.asunto_email || campana.nombre, message_ids: campana.message_ids || [] });
  if (r.status !== 'ok') return { fuente: 'correo', status: r.status, nota: r.nota, contactos: [], detalle: { respuestas: 0, leads_portal: 0 } };

  const contactos = [];
  for (const m of r.respuestas) {
    contactos.push({ nombre: m.from_nombre, email: m.from_email, origen: 'outlook', contestado_en: m.date || now(), etapa: 'contestado',
      evidencia: `Respuesta «${m.subject}» (${m.por})` });
  }
  for (const l of r.leads_portal) {
    const c = l.contacto || {};
    if (!c.email && !c.telefono && !c.nombre) continue;   // aviso sin datos útiles: no se inventa nada
    contactos.push({ nombre: c.nombre, email: c.email, telefono: c.telefono, origen: 'outlook', contestado_en: l.date || now(), etapa: 'contestado',
      portal: l.portal, evidencia: `Aviso de ${l.portal}: «${l.subject}»` });
  }
  const propios = contactos.filter((c) => c.email && dominio && c.email.endsWith('@' + dominio));
  return {
    fuente: 'correo', status: 'ok', nota: r.nota,
    contactos: contactos.filter((c) => !propios.includes(c)),   // fuera los correos internos de la agencia
    detalle: { respuestas: r.respuestas.length, leads_portal: r.leads_portal.length, internos_descartados: propios.length, leidos: r.total_leidos },
  };
}

/** Clientes, seguimientos y leads de Inmovilla → contactos del canvas. */
async function sincronizarInmovilla(campana) {
  if (inmovilla.MOCK) {
    return { fuente: 'inmovilla', status: 'no_configurada', nota: 'Falta INMOVILLA_TOKEN (Ajustes → Opciones → Token para API Rest) y MOCK_MODE=false.', contactos: [], detalle: {} };
  }
  const desde = (campana.fecha_envio || now()).slice(0, 10);
  const contactos = [];
  const detalle = {};
  try {
    // 1. Seguimientos desde la fecha de envío: si el mailing se anota, cada uno es un «enviado».
    const seg = await inmovilla.call('/seguimientos/search/', { params: { fechaalta_desde: desde } });
    const lista = Array.isArray(seg) ? seg : (seg && (seg.data || seg.seguimientos)) || [];
    const filtro = (campana.inmovilla_tiposeg || '').toString();
    const relevantes = lista.filter((s) => !filtro || String(s.keytiposeg) === filtro)
      .filter((s) => !campana.asunto_email || String(s.asunto || '').toLowerCase().includes(String(campana.asunto_email).toLowerCase()));
    detalle.seguimientos = { total: lista.length, relevantes: relevantes.length };
    for (const s of relevantes) {
      if (s.keyprospecto || s.cod_cli) contactos.push({ cod_cli: String(s.keyprospecto || s.cod_cli), origen: 'inmovilla', enviado_en: s.fechaalta || desde, etapa: 'enviado', evidencia: `Seguimiento «${s.asunto || ''}»` });
    }
    // 2. Leads de portales recogidos por Inmovilla desde esa fecha.
    const leads = await inmovilla.getLeads({ dateStart: desde });
    const ll = Array.isArray(leads) ? leads : (leads && leads.data) || [];
    detalle.leads = ll.length;
    for (const l of ll) {
      const raw = inmovilla.mapLeadRaw ? inmovilla.mapLeadRaw(l) : l;
      contactos.push({ nombre: [raw.contact_firstname || raw.first || raw.name, raw.contact_lastname].filter(Boolean).join(' ') || null,
        email: raw.contact_email || raw.email || null, telefono: raw.contact_mobile || raw.contact_phone || raw.phone || null,
        origen: 'inmovilla', contestado_en: raw.date || now(), etapa: 'contestado', portal: raw.source || raw.canal || null,
        evidencia: `Lead ${raw.source || raw.canal || 'portal'} en Inmovilla` });
    }
    return { fuente: 'inmovilla', status: 'ok', nota: `Seguimientos desde ${desde}: ${detalle.seguimientos.relevantes}/${detalle.seguimientos.total} · leads: ${detalle.leads}`, contactos, detalle };
  } catch (e) {
    return { fuente: 'inmovilla', status: 'error', nota: String(e.message || e), contactos, detalle };
  }
}

/**
 * Aplica lo sincronizado al canvas: alta de los que no estaban y subida de etapa con
 * evidencia. Nunca baja de etapa ni toca probabilidad/nota del agente.
 */
async function aplicar(dominio, campana, fuentes, cmp) {
  const resultado = { fuentes: [], altas: 0, subidas: 0, ya_estaban: 0 };
  const ORDEN = ['pendiente_envio', 'enviado', 'contestado', 'informado', 'interesado', 'no_interesado', 'sin_respuesta'];
  for (const f of fuentes) {
    resultado.fuentes.push({ fuente: f.fuente, status: f.status, nota: f.nota, detalle: f.detalle, contactos: f.contactos.length });
    if (f.status !== 'ok' || !f.contactos.length) continue;
    const imp = await cmp.importarContactos(campana.id, f.contactos.map((c) => ({ ...c, etapa: 'pendiente_envio' })), f.contactos[0].origen);
    resultado.altas += imp.nuevos; resultado.ya_estaban += imp.repetidos;
    // Subir de etapa a los que traen evidencia (solo hacia delante, y nunca a las finales).
    const actuales = await cmp.listarContactos(campana.id);
    const { claveDedup } = require('../api/_campanas');
    const porClave = new Map(actuales.map((x) => [claveDedup(x), x]));
    for (const c of f.contactos) {
      const x = porClave.get(claveDedup({ cod_cli: c.cod_cli, email: c.email, telefono: c.telefono, nombre: c.nombre }));
      if (!x || !c.etapa) continue;
      const de = ORDEN.indexOf(x.etapa), a = ORDEN.indexOf(c.etapa);
      const esFinal = ['interesado', 'no_interesado'].includes(x.etapa);
      if (a > de && !esFinal && a <= ORDEN.indexOf('contestado')) {
        await cmp.actualizarContacto(campana.id, x.id, { etapa: c.etapa }, { username: 'sync:' + f.fuente });
        await cmp.registrarAccion(campana.id, x.id, { tipo: 'nota', detalle: c.evidencia }, { username: 'sync:' + f.fuente });
        resultado.subidas++;
      }
    }
  }
  return resultado;
}

async function sincronizar(campana, cmp, { dominio = process.env.AGENCIA_DOMINIO || 'casasdelmediterraneo.com' } = {}) {
  const fuentes = await Promise.all([sincronizarCorreo(campana, dominio), sincronizarInmovilla(campana)]);
  const r = await aplicar(dominio, campana, fuentes, cmp);
  return { ...r, sincronizado_en: now() };
}

module.exports = { sincronizar, sincronizarCorreo, sincronizarInmovilla, aplicar };
