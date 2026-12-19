/*
 * Adaptador de la API de Inmovilla  (datos reales tomados de la doc oficial:
 * https://procesos.apinmo.com/api/v1/apidoc/)
 * ---------------------------------------------------------------------------
 * Base:  https://procesos.inmovilla.com/api/v1
 * Auth:  cabecera  Token: <tu_token>   +   Content-Type: application/json
 *        El token sale de Inmovilla: Ajustes > Opciones > "Token para API Rest".
 *        (Caduca tras 3 meses sin actividad.) Vive solo en el servidor (.env).
 *
 * Secciones reales de la API: ENUMS, CLIENTES, PROPIEDADES/PROSPECTOS,
 * PROPIETARIOS, SEGUIMIENTOS.
 *
 * Quedan 2 detalles menores marcados  >>> CONFIRMAR  (ruta/param exacto de Leads
 * y campos de superficie/habitaciones), que se cierran con una llamada de prueba.
 */

const BASE = process.env.INMOVILLA_BASE || "https://procesos.inmovilla.com/api/v1";
const TOKEN = process.env.INMOVILLA_TOKEN || "";

async function call(path, { params = {}, method = "GET", body } = {}) {
  if (!TOKEN) throw new Error("Falta INMOVILLA_TOKEN");
  const url = new URL(BASE + path);
  Object.entries(params).forEach(([k, v]) => v != null && url.searchParams.set(k, v));
  const res = await fetch(url, {
    method,
    headers: { "Token": TOKEN, "Content-Type": "application/json", Accept: "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`Inmovilla ${res.status} en ${method} ${path}`);
  return res.json();
}

/* ---- ENUMS: resolver key_zona -> nombre de barrio, key_tipo -> tipo ---- */
let _enumCache = null;
async function loadEnums() {
  if (_enumCache) return _enumCache;
  // GET /enums/?zonas  y  /enums/?tipos  (la doc lista: Calidades, Tipos, Paises,
  // Ciudades, Zonas, Tipos de Seguimiento).
  const [zonas, tipos] = await Promise.all([
    call("/enums/", { params: { zonas: "" } }).catch(() => ({})),
    call("/enums/", { params: { tipos: "" } }).catch(() => ({})),
  ]);
  const toMap = (d) => {
    const m = {}; const arr = d.zonas || d.tipos || d.items || d.results || d || [];
    (Array.isArray(arr) ? arr : Object.values(arr)).forEach((x) => {
      if (x && (x.key || x.id) != null) m[x.key ?? x.id] = x.nombre ?? x.name ?? x.valor;
    });
    return m;
  };
  _enumCache = { zonas: toMap(zonas), tipos: toMap(tipos) };
  return _enumCache;
}

/* ---- Mapeos Inmovilla -> formato Mediterra IA ---- */
function mapInmueble(x, enums = { zonas: {}, tipos: {} }) {
  return {
    ref: x.ref ?? String(x.cod_ofer ?? ""),
    cod_ofer: x.cod_ofer,
    b: enums.zonas[x.key_zona] ?? x.zona ?? "—",
    tipo: enums.tipos[x.key_tipo] ?? x.tipo ?? "Piso",
    price: Number(x.precio ?? x.precioinmo ?? 0),
    m2: Number(x.metros ?? x.superficie ?? x.m_cons ?? 0), // >>> CONFIRMAR campo de superficie
    hab: Number(x.habitaciones ?? x.dormitorios ?? 0),
    banyos: Number(x.banyos ?? 0),
    estado: x.nodisponible ? "neg" : "pub",
  };
}
function mapLead(x) {
  const created = x.date ? new Date(x.date) : null;
  return {
    name: [x.contact_firstname, x.contact_lastname].filter(Boolean).join(" ").trim() || "Lead",
    first: x.contact_firstname || "",
    phone: x.contact_mobile || x.contact_phone || "",
    email: x.contact_email || "",
    canal: x.source || "Portal",
    message: x.message || "",
    inm: { ref: x.ref ?? x.cod_ofer ?? "", b: "" },
    minsAgo: created ? Math.max(0, Math.round((Date.now() - created.getTime()) / 60000)) : null,
    // tier y responded los calcula nuestra capa (scoring + estado de seguimiento)
  };
}
function mapPropietario(x) {
  return {
    id: x.cod_cli,
    owner: [x.nombre, x.apellidos].filter(Boolean).join(" ").trim(),
    phone: x.telefono1 || x.telefono2 || x.telefono3 || "",
    email: x.email || "",
    barrio: x.zona ?? "",
    propiedades: x.propiedades ?? [],
  };
}

/* ---- Endpoints que consume el front ---- */

// Cartera = propiedades activas (no prospectos)
async function getCartera() {
  const enums = await loadEnums().catch(() => ({ zonas: {}, tipos: {} }));
  const data = await call("/propiedades/", { params: { prospecto: 0, page: 1 } });
  const items = data.propiedades || data.items || data.results || data;
  return (Array.isArray(items) ? items : []).map((x) => mapInmueble(x, enums));
}

// Leads de portales (buyer-side). Doc: sección PROPIEDADES, params dateStart/dateEnd/page.
async function getLeads() {
  const today = new Date();
  const from = new Date(today.getTime() - 7 * 864e5).toISOString().slice(0, 10);
  // >>> CONFIRMAR ruta exacta de Leads (p.ej. "/propiedades/leads/" o "/propiedades/?leads=1")
  const data = await call("/propiedades/", { params: { leads: 1, dateStart: from, dateEnd: today.toISOString().slice(0, 10), page: 1 } });
  const items = data.leads || data.items || data.results || data;
  return (Array.isArray(items) ? items : []).map(mapLead);
}

// Captación pre-mercado: propietarios en cartera (luego se les calcula el Índice).
async function getOpportunities() {
  const data = await call("/propietarios/", { params: { page: 1 } });
  const items = data.propietarios || data.items || data.results || data;
  return (Array.isArray(items) ? items : []).map(mapPropietario);
}

module.exports = { call, loadEnums, getCartera, getLeads, getOpportunities, mapInmueble, mapLead, mapPropietario };
