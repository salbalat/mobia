/*
 * Campañas (promociones) y su canvas de clientes — capa de datos.
 *
 * Una campaña = una promoción que Mobia manda a su cartera de
 * clientes (hoy por el mailing de Inmovilla). Cada cliente de la campaña es un
 * CONTACTO que avanza por etapas hasta «interesado» o «no interesado», con una
 * probabilidad de compra que el agente elige a mano.
 *
 * Etapas (en orden; el canvas las pinta como columnas):
 *   pendiente_envio → enviado → contestado → informado (preventa) → interesado | no_interesado
 *   + sin_respuesta (enviado y sin contestar pasados N días; se marca a mano o por sync)
 *
 * Colecciones Firestore (mismo proyecto que el resto, prefijo med_):
 *   med_campanas            {id, nombre, promocion, descripcion, fecha_envio, canal, estado, creada_por}
 *   med_campana_contactos   {id, campana_id, nombre, email, telefono, cod_cli, origen, etapa,
 *                            probabilidad, nota, enviado_en, contestado_en, ultima_accion_en, historial[]}
 *
 * Origen de cada contacto: inmovilla | outlook | manual | csv. El sync con Inmovilla
 * y Outlook vive en src/campanas-sync.js y aquí solo se guarda lo que devuelve.
 *
 * En memoria (sin Firestore) funciona igual para desarrollo; se pierde al reiniciar.
 */

const ETAPAS = [
  { id: 'pendiente_envio', es: 'Pendiente de envío', orden: 1 },
  { id: 'enviado', es: 'Enviado', orden: 2 },
  { id: 'contestado', es: 'Ha contestado', orden: 3 },
  { id: 'informado', es: 'Informado (preventa)', orden: 4 },
  { id: 'interesado', es: 'Interesado en comprar', orden: 5, final: true },
  { id: 'no_interesado', es: 'No interesado', orden: 6, final: true },
  { id: 'sin_respuesta', es: 'Sin respuesta', orden: 7 },
];
const ETAPA_IDS = ETAPAS.map((e) => e.id);

/** Posibilidad de compra / oportunidad de éxito: la elige el agente, no la máquina. */
const PROBABILIDADES = [
  { id: 'muy_alta', es: 'Muy alta', peso: 90 },
  { id: 'alta', es: 'Alta', peso: 70 },
  { id: 'media', es: 'Media', peso: 45 },
  { id: 'baja', es: 'Baja', peso: 20 },
  { id: 'nula', es: 'Nula', peso: 0 },
  { id: 'sin_valorar', es: 'Sin valorar', peso: null },
];
const PROB_IDS = PROBABILIDADES.map((p) => p.id);

const ORIGENES = ['inmovilla', 'outlook', 'manual', 'csv', 'app', 'scouting'];
const now = () => new Date().toISOString();

/* --------------------------- validación --------------------------- */
const limpia = (s, max = 200) => (s == null ? null : String(s).trim().slice(0, max) || null);
const email = (s) => { const v = limpia(s, 200); return v && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v.toLowerCase() : null; };
const telefono = (s) => { const v = limpia(s, 40); return v ? v.replace(/[^\d+]/g, '') || null : null; };

function validarCampana(b = {}) {
  const nombre = limpia(b.nombre, 120);
  if (!nombre) throw new Error('La campaña necesita un nombre.');
  return {
    nombre,
    promocion: limpia(b.promocion, 200),
    descripcion: limpia(b.descripcion, 2000),
    fecha_envio: limpia(b.fecha_envio, 40),
    canal: ['email', 'whatsapp', 'ambos'].includes(b.canal) ? b.canal : 'email',
    estado: ['activa', 'cerrada'].includes(b.estado) ? b.estado : 'activa',
  };
}

function validarContacto(b = {}) {
  const c = {
    nombre: limpia(b.nombre, 160),
    email: email(b.email),
    telefono: telefono(b.telefono),
    cod_cli: limpia(b.cod_cli, 60),
    origen: ORIGENES.includes(b.origen) ? b.origen : 'manual',
    etapa: ETAPA_IDS.includes(b.etapa) ? b.etapa : 'pendiente_envio',
    probabilidad: PROB_IDS.includes(b.probabilidad) ? b.probabilidad : 'sin_valorar',
    nota: limpia(b.nota, 2000),
    // Agente responsable (ids de AGENTS de la app). null = sin asignar.
    agente_id: Number.isFinite(Number(b.agente_id)) && b.agente_id !== null && b.agente_id !== '' ? Number(b.agente_id) : null,
  };
  if (!c.nombre && !c.email && !c.telefono) throw new Error('Un contacto necesita nombre, email o teléfono.');
  return c;
}

/** Clave para no duplicar el mismo cliente dentro de una campaña. */
const claveDedup = (c) => c.anuncio?.url ? `url:${c.anuncio.url}` : c.cod_cli ? `cli:${c.cod_cli}` : c.email ? `mail:${c.email}` : c.telefono ? `tel:${c.telefono}` : `nom:${(c.nombre || '').toLowerCase()}`;

/* --------------------------- almacén genérico --------------------------- */
/**
 * Operaciones de colección independientes del backend. SQLite en el servidor (api/_sqlite.js),
 * Firestore (api/_firestore.js) o, sin ninguno, memoria.
 */
let _memoria = null;   // el almacén en memoria es ÚNICO por proceso: si no, cada petición empezaría de cero
function almacen() {
  const fsm = require('./_firestore');
  const sql = require('./_sqlite');
  const nube = require('./_nube');
  if (!sql.USE_SQL && !nube.USE_NUBE && !fsm.USE_FS && _memoria) return _memoria;
  if (sql.USE_SQL || nube.USE_NUBE || fsm.USE_FS) {
    const i = sql.USE_SQL ? sql._internals : nube.USE_NUBE ? nube._internals : fsm._internals;
    return {
      backend: sql.USE_SQL ? 'sqlite' : nube.USE_NUBE ? 'nube-ue' : 'firestore',
      list: (col) => i.listAll(col),
      get: (col, id) => i.getDoc(col, id),
      set: (col, id, obj) => i.setDoc(col, id, obj),
      patch: (col, id, obj) => i.patchDoc(col, id, obj),
      del: (col, id) => i.delDoc(col, id),
      nextId: (col) => i.nextId(col),
    };
  }
  const mem = {}; let seq = 1000;
  const T = (col) => (mem[col] ||= new Map());
  return (_memoria = {
    backend: 'memory',
    async list(col) { return [...T(col).values()].map((x) => ({ ...x })); },
    async get(col, id) { const x = T(col).get(Number(id)); return x ? { ...x } : null; },
    async set(col, id, obj) { T(col).set(Number(id), { ...obj, id: Number(id) }); return { ...obj, id: Number(id) }; },
    async patch(col, id, obj) { const x = T(col).get(Number(id)); if (x) Object.assign(x, obj); },
    async del(col, id) { T(col).delete(Number(id)); },
    async nextId() { return ++seq; },
  });
}

/* --------------------------- API de dominio --------------------------- */
function campanas(store = almacen()) {
  const C = 'campanas', K = 'campana_contactos';

  async function listarCampanas() {
    const todas = (await store.list(C)).sort((a, b) => (b.id ?? 0) - (a.id ?? 0));
    const contactos = await store.list(K);
    return todas.map((c) => ({ ...c, resumen: resumen(contactos.filter((x) => x.campana_id === c.id)) }));
  }
  async function crearCampana(b, user) {
    const id = await store.nextId(C);
    return store.set(C, id, { id, ...validarCampana(b), creada_por: user?.username || null, creada_en: now() });
  }
  async function editarCampana(id, b) { await store.patch(C, id, validarCampana({ ...(await store.get(C, id)), ...b })); return store.get(C, id); }

  async function listarContactos(campanaId, { etapa, probabilidad, q, agente_id } = {}) {
    let l = (await store.list(K)).filter((x) => x.campana_id === Number(campanaId));
    // Un vendedor solo ve los contactos que tiene asignados (la API pasa su agente_id).
    if (agente_id != null) l = l.filter((x) => x.agente_id === Number(agente_id));
    if (etapa) l = l.filter((x) => x.etapa === etapa);
    if (probabilidad) l = l.filter((x) => x.probabilidad === probabilidad);
    if (q) { const s = q.toLowerCase(); l = l.filter((x) => [x.nombre, x.email, x.telefono].some((v) => (v || '').toLowerCase().includes(s))); }
    return l.sort((a, b) => (b.ultima_accion_en || '').localeCompare(a.ultima_accion_en || ''));
  }

  /**
   * Añade contactos a una campaña sin duplicar: el mismo cliente (cod_cli, email o
   * teléfono) se actualiza en vez de repetirse. Devuelve cuántos nuevos y cuántos ya estaban.
   */
  async function importarContactos(campanaId, lista, origen = 'csv') {
    const cid = Number(campanaId);
    if (!(await store.get(C, cid))) throw new Error('Campaña no encontrada.');
    const existentes = (await store.list(K)).filter((x) => x.campana_id === cid);
    const porClave = new Map(existentes.map((x) => [claveDedup(x), x]));
    let nuevos = 0, repetidos = 0, invalidos = 0;
    for (const raw of lista) {
      let c; try { c = validarContacto({ ...raw, origen: raw.origen || origen }); } catch { invalidos++; continue; }
      const k = claveDedup(c);
      if (porClave.has(k)) {
        // Se conservan etapa, probabilidad y nota del agente; solo se completan huecos.
        const e = porClave.get(k);
        const relleno = {};
        for (const f of ['nombre', 'email', 'telefono', 'cod_cli', 'agente_id']) if (e[f] == null && c[f] != null) relleno[f] = c[f];
        if (raw.enviado_en && !e.enviado_en) { relleno.enviado_en = raw.enviado_en; if (e.etapa === 'pendiente_envio') relleno.etapa = 'enviado'; }
        if (Object.keys(relleno).length) await store.patch(K, e.id, relleno);
        repetidos++; continue;
      }
      const id = await store.nextId(K);
      const doc = {
        id, campana_id: cid, ...c,
        enviado_en: raw.enviado_en || null, contestado_en: raw.contestado_en || null,
        ultima_accion_en: now(), creado_en: now(),
        historial: [{ en: now(), tipo: 'alta', detalle: `Alta por ${c.origen}` }],
      };
      if (doc.enviado_en && doc.etapa === 'pendiente_envio') doc.etapa = 'enviado';
      if (doc.contestado_en && ['pendiente_envio', 'enviado'].includes(doc.etapa)) doc.etapa = 'contestado';
      await store.set(K, id, doc); porClave.set(k, doc); nuevos++;
    }
    return { nuevos, repetidos, invalidos };
  }

  /** Cambia etapa / probabilidad / nota y deja rastro en el historial. */
  async function actualizarContacto(campanaId, id, b, user) {
    const x = await store.get(K, id);
    if (!x || x.campana_id !== Number(campanaId)) throw new Error('Contacto no encontrado.');
    const cambios = {}; const hist = [];
    if (b.etapa && ETAPA_IDS.includes(b.etapa) && b.etapa !== x.etapa) {
      cambios.etapa = b.etapa; hist.push({ en: now(), tipo: 'etapa', detalle: `${x.etapa} → ${b.etapa}`, por: user?.username || null });
      if (b.etapa === 'enviado' && !x.enviado_en) cambios.enviado_en = now();
      if (b.etapa === 'contestado' && !x.contestado_en) cambios.contestado_en = now();
    }
    if (b.probabilidad && PROB_IDS.includes(b.probabilidad) && b.probabilidad !== x.probabilidad) {
      cambios.probabilidad = b.probabilidad; hist.push({ en: now(), tipo: 'probabilidad', detalle: `${x.probabilidad} → ${b.probabilidad}`, por: user?.username || null });
    }
    if (b.nota !== undefined && limpia(b.nota, 2000) !== x.nota) { cambios.nota = limpia(b.nota, 2000); hist.push({ en: now(), tipo: 'nota', detalle: 'Nota actualizada', por: user?.username || null }); }
    for (const f of ['nombre', 'email', 'telefono']) if (b[f] !== undefined) { const v = f === 'email' ? email(b[f]) : f === 'telefono' ? telefono(b[f]) : limpia(b[f], 160); if (v !== x[f]) cambios[f] = v; }
    if (b.agente_id !== undefined) { const v = b.agente_id === null || b.agente_id === '' ? null : Number(b.agente_id); if (v !== x.agente_id) { cambios.agente_id = v; hist.push({ en: now(), tipo: 'agente', detalle: `Asignado a agente ${v ?? 'ninguno'}`, por: user?.username || null }); } }
    if (!Object.keys(cambios).length) return x;
    cambios.ultima_accion_en = now();
    cambios.historial = [...(x.historial || []), ...hist].slice(-100);
    await store.patch(K, id, cambios);
    return store.get(K, id);
  }

  /** Registra una acción de comunicación (borrador abierto, correo/WhatsApp enviado por la persona). */
  /** Correos enviados hoy desde el portal. `contar` suma uno (solo tras un envío que ha salido). */
  async function enviosDeHoy(tope = 50, { contar = false } = {}) {
    const hoy = Number(new Date().toISOString().slice(0, 10).replace(/-/g, ''));
    const n = (await store.get('correo_envios', hoy))?.n || 0;
    if (!contar) { if (n >= tope) throw new Error(`Ya se han enviado ${tope} correos hoy desde el portal (tope diario).`); return n; }
    await store.set('correo_envios', hoy, { id: hoy, n: n + 1 });
    return n + 1;
  }

  /**
   * Un anuncio de particular de Scouting entra en la campaña como contacto (07-10-2026).
   * Los anuncios no traen nombre, teléfono ni correo: entra solo lo público del anuncio y el agente
   * apunta los datos de la persona si se los da. Mismo anuncio = no se duplica.
   */
  async function anadirDesdeScouting(campanaId, a, user) {
    const cid = Number(campanaId);
    const camp = await store.get(C, cid);
    if (!camp) throw new Error('Campaña no encontrada.');
    const ya = (await store.list(K)).find((x) => x.campana_id === cid && x.anuncio?.url === a.url);
    if (ya) return { nuevo: false, contacto: ya, campana: camp };
    const eur = (n) => (n == null ? '—' : Math.round(n).toLocaleString('es-ES') + ' €');
    const sitio = String(a.direccion || '').split(',')[0].trim() || 'Sin dirección en el anuncio';
    const dif = a.diferencia_pct == null ? 'sin comparables en su barrio'
      : `${Math.abs(a.diferencia_pct).toLocaleString('es-ES')} % ${a.diferencia_pct >= 0 ? 'por debajo' : 'por encima'}`;
    const c = validarContacto({
      nombre: `Particular · ${sitio}${a.zona ? ' · ' + a.zona : ''}`,
      origen: 'scouting', etapa: 'pendiente_envio',
      agente_id: user?.role === 'direccion' ? null : (user?.agent_id ?? null),
      nota: `Piden ${eur(a.precio_pedido)} · mercado de su barrio ${eur(a.precio_mercado)} (${dif}) · ${a.m2 || '?'} m² · ${a.portal || ''}`,
    });
    const id = await store.nextId(K);
    const doc = {
      id, campana_id: cid, ...c,
      anuncio: { url: a.url, portal: a.portal || null, zona: a.zona || null, direccion: a.direccion || null, precio_pedido: a.precio_pedido ?? null,
        precio_mercado: a.precio_mercado ?? null, diferencia_pct: a.diferencia_pct ?? null, m2: a.m2 ?? null },
      ultima_accion_en: now(), creado_en: now(),
      historial: [{ en: now(), tipo: 'alta', detalle: 'Alta desde Scouting', por: user?.username || null }],
    };
    await store.set(K, id, doc);
    return { nuevo: true, contacto: doc, campana: camp };
  }

  /** Para Scouting: en qué campañas está ya cada anuncio (url → nombres de campaña). */
  async function anunciosEnCampanas() {
    const camps = new Map((await store.list(C)).map((x) => [x.id, x.nombre]));
    const out = {};
    for (const x of await store.list(K)) if (x.anuncio?.url) (out[x.anuncio.url] ||= []).push(camps.get(x.campana_id) || 'campaña');
    return out;
  }

  async function registrarAccion(campanaId, id, { tipo, detalle }, user) {
    const x = await store.get(K, id);
    if (!x || x.campana_id !== Number(campanaId)) throw new Error('Contacto no encontrado.');
    const t = ['email', 'whatsapp', 'llamada', 'nota'].includes(tipo) ? tipo : 'nota';
    const cambios = { ultima_accion_en: now(), historial: [...(x.historial || []), { en: now(), tipo: t, detalle: limpia(detalle, 500), por: user?.username || null }].slice(-100) };
    // Mandar la info de preventa mueve al contacto a «informado» si venía de contestar.
    if ((t === 'email' || t === 'whatsapp') && x.etapa === 'contestado') cambios.etapa = 'informado';
    await store.patch(K, id, cambios);
    return store.get(K, id);
  }

  /**
   * Los leads que ya tiene la app (bandeja de leads) entran en la campaña con su agente.
   * `leads` son las filas de db.listLeads(); se deduplican por teléfono/nombre como el resto.
   */
  async function importarDesdeLeads(campanaId, leads) {
    const lista = (leads || []).map((l) => ({
      nombre: l.name || l.first || null, telefono: l.phone || null, email: l.email || null,
      cod_cli: l.cod_cli || null, agente_id: l.agent_id ?? null, origen: 'app',
      etapa: 'pendiente_envio',
    }));
    return importarContactos(campanaId, lista, 'app');
  }

  async function borrarContacto(campanaId, id) {
    const x = await store.get(K, id);
    if (!x || x.campana_id !== Number(campanaId)) throw new Error('Contacto no encontrado.');
    await store.del(K, id);
  }

  return { listarCampanas, crearCampana, editarCampana, listarContactos, importarContactos, importarDesdeLeads, actualizarContacto, registrarAccion, enviosDeHoy, anadirDesdeScouting, anunciosEnCampanas, borrarContacto, backend: store.backend };
}

/** Recuento por etapa y probabilidad, para las cabeceras del canvas. */
function resumen(contactos) {
  const porEtapa = Object.fromEntries(ETAPA_IDS.map((e) => [e, 0]));
  const porProb = Object.fromEntries(PROB_IDS.map((p) => [p, 0]));
  for (const c of contactos) { porEtapa[c.etapa] = (porEtapa[c.etapa] || 0) + 1; porProb[c.probabilidad] = (porProb[c.probabilidad] || 0) + 1; }
  const enviados = contactos.filter((c) => c.etapa !== 'pendiente_envio').length;
  const contestados = contactos.filter((c) => ['contestado', 'informado', 'interesado', 'no_interesado'].includes(c.etapa)).length;
  return {
    total: contactos.length, por_etapa: porEtapa, por_probabilidad: porProb,
    enviados, contestados,
    tasa_respuesta: enviados ? Math.round((contestados / enviados) * 100) : null,
    interesados: porEtapa.interesado,
  };
}

/** CSV/pegado → filas. Acepta cabecera con nombre,email,telefono,cod_cli,enviado_en (cualquier orden) o columnas sueltas. */
function parsearCSV(texto) {
  const lineas = String(texto || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lineas.length) return [];
  const sep = (lineas[0].match(/;/g) || []).length >= (lineas[0].match(/,/g) || []).length ? ';' : (lineas[0].includes('\t') ? '\t' : ',');
  const celdas = (l) => l.split(sep).map((x) => x.trim().replace(/^"|"$/g, ''));
  const cab = celdas(lineas[0]).map((h) => h.toLowerCase());
  const conCabecera = cab.some((h) => /nombre|email|correo|tel|cod_cli|enviad/.test(h));
  const filas = [];
  for (const l of lineas.slice(conCabecera ? 1 : 0)) {
    const v = celdas(l); const r = {};
    if (conCabecera) {
      cab.forEach((h, i) => {
        if (/^nombre|^name/.test(h)) r.nombre = v[i];
        else if (/email|correo|mail/.test(h)) r.email = v[i];
        else if (/tel|m[oó]vil|phone/.test(h)) r.telefono = v[i];
        else if (/cod_cli|codigo|cliente/.test(h)) r.cod_cli = v[i];
        else if (/enviad/.test(h)) r.enviado_en = v[i];
        else if (/contest|respond/.test(h)) r.contestado_en = v[i];
      });
    } else {
      // Sin cabecera: se adivina por forma. Email y teléfono se reconocen; el resto es nombre.
      for (const x of v) { if (/@/.test(x)) r.email = x; else if (/^\+?[\d\s.-]{7,}$/.test(x)) r.telefono = x; else if (!r.nombre) r.nombre = x; }
    }
    if (r.nombre || r.email || r.telefono) filas.push(r);
  }
  return filas;
}

module.exports = { campanas, almacen, resumen, parsearCSV, validarContacto, validarCampana, claveDedup, ETAPAS, PROBABILIDADES, ORIGENES };
