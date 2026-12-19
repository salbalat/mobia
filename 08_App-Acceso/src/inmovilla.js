/*
 * Adaptador de Inmovilla (CRM = sistema de registro).
 * Modo simulado por defecto: las escrituras devuelven ids sintéticos sin salir de la app.
 * Modo real: define INMOVILLA_TOKEN (Ajustes → Token para API Rest) y MOCK_MODE=false.
 *
 * Base y rutas tomadas de la doc oficial (https://procesos.apinmo.com/api/v1/apidoc/).
 * Mobia NO reemplaza a Inmovilla: lo enriquece.
 *
 * SOLO LECTURA (Salvador, 09-10-2026; compromiso con la asesoría Business Adapter): la llave de
 * Inmovilla no se puede limitar desde Inmovilla (su documentación no lo ofrece), así que el
 * bloqueo está aquí, en la puerta: cualquier orden que no sea GET se rechaza antes de salir.
 * Solo se abriría con INMOVILLA_ESCRITURA=1, que NO se enciende sin permiso de Salvador y de la
 * asesoría. Y se lee POR EXPEDIENTE (un cliente, un inmueble, una demanda, un propietario por su
 * código), nunca listas enteras. Rutas según https://procesos.apinmo.com/api/v1/apidoc/ (09-10-2026).
 */
const BASE = process.env.INMOVILLA_BASE || 'https://procesos.inmovilla.com/api/v1';
const TOKEN = process.env.INMOVILLA_TOKEN || '';
const MOCK = process.env.MOCK_MODE !== 'false' || !TOKEN;
const ESCRITURA = process.env.INMOVILLA_ESCRITURA === '1';
const SOLO_LECTURA_MSG = 'Inmovilla está en solo lectura: Mobia no escribe en el CRM.';

async function call(path, { params = {}, method = 'GET', body } = {}) {
  if (!TOKEN) throw new Error('Falta INMOVILLA_TOKEN');
  if (String(method).toUpperCase() !== 'GET' && !ESCRITURA) throw new Error(SOLO_LECTURA_MSG + ` (${method} ${path} rechazado)`);
  const url = new URL(BASE + path);
  Object.entries(params).forEach(([k, v]) => v != null && url.searchParams.set(k, v));
  const res = await fetch(url, {
    method,
    headers: { Token: TOKEN, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`Inmovilla ${res.status} en ${method} ${path}`);
  return res.json();
}

let _seq = 1000;
const mockId = (p) => `${p}-${(++_seq).toString(36).toUpperCase()}`;

/** Alta/actualización de contacto (lead u oportunidad de captación). */
async function upsertContacto(c) {
  if (MOCK) return { cod_cli: mockId('CLI'), mode: 'mock' };
  if (!ESCRITURA) return { cod_cli: null, mode: 'solo_lectura' };
  const r = await call('/clientes/', { method: 'POST', body: c });
  return { cod_cli: r.cod_cli ?? r.id, mode: 'real' };
}

/** Registra la demanda (criterios de búsqueda) de un comprador. */
async function upsertDemanda(d) {
  if (MOCK) return { cod_demanda: mockId('DEM'), mode: 'mock' };
  if (!ESCRITURA) return { cod_demanda: null, mode: 'solo_lectura' };
  const r = await call('/demandas/', { method: 'POST', body: d });
  return { cod_demanda: r.cod_demanda ?? r.id, mode: 'real' };
}

/** Asigna un agente de zona al contacto. */
async function asignarAgente(cod_cli, agente) {
  if (MOCK) return { ok: true, mode: 'mock' };
  if (!ESCRITURA) return { ok: false, mode: 'solo_lectura' };
  await call('/clientes/', { method: 'PUT', body: { cod_cli, agente } });
  return { ok: true, mode: 'real' };
}

/** Registra una nota/seguimiento (traza de la respuesta automática, llamada, etc.). */
async function registrarSeguimiento(cod_cli, texto, tipo = 'nota') {
  if (MOCK) return { cod_seg: mockId('SEG'), mode: 'mock' };
  if (!ESCRITURA) return { cod_seg: null, mode: 'solo_lectura' };
  const r = await call('/seguimientos/', { method: 'POST', body: { cod_cli, texto, tipo } });
  return { cod_seg: r.cod_seg ?? r.id, mode: 'real' };
}

/** Crea una cita/visita confirmada (desde Calendly). */
async function crearVisita(cod_cli, ref, fecha) {
  if (MOCK) return { cod_cita: mockId('CITA'), mode: 'mock' };
  if (!ESCRITURA) return { cod_cita: null, mode: 'solo_lectura' };
  const r = await call('/seguimientos/', { method: 'POST', body: { cod_cli, ref, fecha, tipo: 'visita' } });
  return { cod_cita: r.cod_cita ?? r.id, mode: 'real' };
}

/* ============================================================
 *  LECTURAS (cartera, leads, propietarios) + DIAGNÓSTICO
 *  Mapeos según la doc oficial. Los 2 puntos marcados >>> CONFIRMAR
 *  se cierran con una llamada de prueba (/api/diag) cuando hay token.
 * ============================================================ */

let _enums = null;
async function loadEnums() {
  if (_enums) return _enums;
  const z = await call('/enums/', { params: { zonas: '' } }).catch(() => ({}));
  const t = await call('/enums/', { params: { tipos: '' } }).catch(() => ({}));
  const toMap = (d) => {
    const m = {}; const arr = d.zonas || d.tipos || d.items || d.results || d || [];
    (Array.isArray(arr) ? arr : Object.values(arr)).forEach((x) => { if (x && (x.key ?? x.id) != null) m[x.key ?? x.id] = x.nombre ?? x.name ?? x.valor; });
    return m;
  };
  _enums = { zonas: toMap(z), tipos: toMap(t) };
  return _enums;
}

function mapInmueble(x, e = { zonas: {}, tipos: {} }) {
  return {
    ref: x.ref ?? String(x.cod_ofer ?? ''), cod_ofer: x.cod_ofer,
    barrio: e.zonas[x.key_zona] ?? x.zona ?? '—', tipo: e.tipos[x.key_tipo] ?? x.tipo ?? 'Piso',
    price: Number(x.precio ?? x.precioinmo ?? 0),
    m2: Number(x.metros ?? x.superficie ?? x.m_cons ?? x.sup_util ?? 0), // >>> CONFIRMAR
    hab: Number(x.habitaciones ?? x.dormitorios ?? x.habdobles ?? 0),     // >>> CONFIRMAR
    estado: x.nodisponible ? 'neg' : 'pub',
  };
}
function mapLeadRaw(x) {
  const created = x.date ? new Date(x.date) : null;
  return {
    name: [x.contact_firstname, x.contact_lastname].filter(Boolean).join(' ').trim() || 'Lead',
    first: x.contact_firstname || '', phone: x.contact_mobile || x.contact_phone || '',
    email: x.contact_email || '', canal: x.source || 'Portal', message: x.message || '',
    property_ref: x.ref ?? String(x.cod_ofer ?? ''),
    mins_ago: created ? Math.max(0, Math.round((Date.now() - created.getTime()) / 60000)) : null,
  };
}

/* Lectura POR EXPEDIENTE (una ficha por su código). Las descargas de toda la cartera y de todos
 * los propietarios se quitaron el 09-10-2026 (minimización de datos, RGPD art. 5.1.c). */
const primero = (d, ...k) => { for (const x of k) { const v = d && d[x]; if (Array.isArray(v)) return v[0] || null; } return Array.isArray(d) ? d[0] || null : d || null; };
const exigir = (v, nombre) => { if (v == null || String(v).trim() === '') throw new Error(`Falta ${nombre}`); return String(v).trim(); };
/** Un cliente por su código. */
async function getCliente(cod_cli) { return primero(await call('/clientes/', { params: { cod_cli: exigir(cod_cli, 'cod_cli') } }), 'clientes', 'data'); }
/** Un inmueble por su código (cod_ofer) o, si no, por su referencia. */
async function getPropiedad({ cod_ofer, ref } = {}) {
  const params = cod_ofer != null ? { cod_ofer: exigir(cod_ofer, 'cod_ofer') } : { ref: exigir(ref, 'cod_ofer o ref') };
  const e = await loadEnums().catch(() => ({ zonas: {}, tipos: {} }));
  const x = primero(await call('/propiedades/', { params }), 'propiedades', 'data');
  return x ? mapInmueble(x, e) : null;
}
/** Una demanda por su código. */
async function getDemanda(cod_dem) { return primero(await call('/demandas/', { params: { cod_dem: exigir(cod_dem, 'cod_dem') } }), 'demandas', 'data'); }
/** El propietario de un expediente: por su código de cliente o por el inmueble. */
async function getPropietario({ cod_cli, cod_ofer, ref } = {}) {
  const params = cod_cli != null ? { cod_cli: exigir(cod_cli, 'cod_cli') } : cod_ofer != null ? { cod_ofer: exigir(cod_ofer, 'cod_ofer') } : { ref: exigir(ref, 'cod_cli, cod_ofer o ref') };
  const x = primero(await call('/propietarios/', { params }), 'propietarios', 'data');
  return x ? { cod_cli: x.cod_cli, owner: [x.nombre, x.apellidos].filter(Boolean).join(' ').trim(), phone: x.telefono1 || x.telefono2 || '', email: x.email || '' } : null;
}
/** Buscar UN cliente por su teléfono y/o correo (para saber si ya existe). */
async function buscarCliente({ telefono, email } = {}) {
  if (!telefono && !email) throw new Error('Falta teléfono o correo');
  return primero(await call('/clientes/buscar/', { params: { telefono, email } }), 'clientes', 'data');
}
/** Leads reales de portales (últimos N días). */
// Lectura por FECHAS que se mantiene (decisión de Salvador, 09-10-2026): la usa Campañas, limitada
// a las fechas de la campaña. Acepta un número de días o { dateStart, dateEnd } (AAAA-MM-DD).
async function getLeads(opts = 7) {
  const to = (typeof opts === 'object' && opts.dateEnd) || new Date().toISOString().slice(0, 10);
  const from = typeof opts === 'object' ? (opts.dateStart || to) : new Date(Date.now() - Number(opts) * 864e5).toISOString().slice(0, 10);
  const d = await call('/propiedades/', { params: { leads: 1, dateStart: from, dateEnd: to, page: 1 } });
  const items = d.leads || d.items || d.results || (Array.isArray(d) ? d : []);
  return items.map(mapLeadRaw);
}
/** Sonda de diagnóstico: prueba conectividad y devuelve muestras crudas para validar campos. */
async function probe() {
  const out = { base: BASE, hasToken: !!TOKEN, mock: MOCK, solo_lectura: !ESCRITURA, checks: {} };
  if (!TOKEN) { out.error = 'Falta INMOVILLA_TOKEN'; return out; }
  // Solo listas de zonas y tipos: comprueban la llave sin traer datos de personas (09-10-2026).
  const tryCall = async (label, fn) => { try { const r = await fn(); out.checks[label] = { ok: true, sample: JSON.stringify(r).slice(0, 300) }; } catch (e) { out.checks[label] = { ok: false, error: e.message }; } };
  await tryCall('zonas', () => call('/enums/', { params: { zonas: '' } }));
  await tryCall('tipos', () => call('/enums/', { params: { tipos: '' } }));
  return out;
}

module.exports = {
  MOCK, BASE, ESCRITURA, call,
  upsertContacto, upsertDemanda, asignarAgente, registrarSeguimiento, crearVisita,
  loadEnums, getCliente, getPropiedad, getDemanda, getPropietario, buscarCliente, getLeads, mapInmueble, mapLeadRaw, probe,
};
