/*
 * Fuente: API OFICIAL de idealista (Search API 3.5) — la única vía legítima a idealista.
 *
 * Rastrear idealista.com no es opción: devuelve 403 de entrada (Cloudflare) y sus
 * términos prohíben la extracción; este módulo no lo evade. La API oficial se pide en
 * https://developers.idealista.com/access-request contando el proyecto; idealista da
 * una apikey y un secret (la cuota habitual de una clave gratuita es de ~100
 * peticiones/mes, así que aquí cada llamada cuenta y se cachea el token).
 *
 * Contrato (Search API 3.5):
 *   POST https://api.idealista.com/oauth/token
 *        Authorization: Basic base64(apikey:secret)
 *        grant_type=client_credentials&scope=read            → { access_token, expires_in }
 *   POST https://api.idealista.com/3.5/es/search   (form-urlencoded, Bearer)
 *        operation=sale · propertyType=homes · center=lat,lon · distance=metros
 *        (o locationId) · maxItems≤50 · numPage · order=publicationDate · sort=desc
 *        → { elementList:[…], total, totalPages, actualPage }
 *   Cada elemento: propertyCode, price, priceByArea, size, rooms, bathrooms, floor,
 *        address, district, neighborhood, municipality, province, latitude, longitude,
 *        url, status (good|renew|newdevelopment), hasLift, exterior, priceInfo,
 *        contactInfo { userType: private|professional, contactName, commercialName }
 *
 * Lo que este módulo aporta y los demás no pueden: idealista dice EXPLÍCITAMENTE si el
 * anunciante es particular (userType=private). Y sin token, devuelve no_configurada.
 *
 * Variables: IDEALISTA_API_KEY, IDEALISTA_API_SECRET, IDEALISTA_CENTER (lat,lon; por
 * defecto Valencia 39.4699,-0.3763), IDEALISTA_DISTANCE (m; 6000), SCOUT_IDEALISTA_PAGINAS (2).
 */
const KEY = process.env.IDEALISTA_API_KEY || '';
const SECRET = process.env.IDEALISTA_API_SECRET || '';
const CENTER = process.env.IDEALISTA_CENTER || '39.4699,-0.3763';
const DISTANCE = Number(process.env.IDEALISTA_DISTANCE || 6000);
const PAGINAS = Number(process.env.SCOUT_IDEALISTA_PAGINAS || 2);
const TIMEOUT_MS = Number(process.env.SCOUT_HTTP_TIMEOUT_MS || 20000);

const configurado = () => !!(KEY && SECRET);
let tokenCache = { value: null, exp: 0 };

async function token() {
  if (tokenCache.value && tokenCache.exp - 60000 > Date.now()) return tokenCache.value;
  const r = await fetch('https://api.idealista.com/oauth/token', {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(`${KEY}:${SECRET}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials&scope=read',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(`idealista oauth ${r.status}: ${JSON.stringify(j).slice(0, 160)}`);
  tokenCache = { value: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
  return j.access_token;
}

/** Un item de la API → la forma de oportunidad del scouting. */
function normalizar(e) {
  const ut = String(e.contactInfo?.userType || '').toLowerCase();
  const status = String(e.status || '').toLowerCase();
  return {
    id: `idealista:${e.propertyCode}`,
    origen: 'idealista_api',
    portal: 'idealista',
    url: e.url || (e.propertyCode ? `https://www.idealista.com/inmueble/${e.propertyCode}/` : null),
    direccion: e.address || null,
    municipio: e.municipality || null,
    barrio: e.neighborhood || e.district || null,
    coordenadas: e.latitude != null ? { lat: e.latitude, lon: e.longitude } : null,
    precio_pedido: Number(e.price) || null,
    m2: Number(e.size) || null,
    habitaciones: e.rooms ?? null,
    banos: e.bathrooms ?? null,
    anunciante: ut === 'private' ? 'particular' : ut === 'professional' ? 'agencia' : 'desconocido',
    anunciante_nombre: e.contactInfo?.commercialName || e.contactInfo?.contactName || null,
    tipo: e.propertyType || 'flat',
    estado: status === 'renew' ? 'a_reformar' : status === 'newdevelopment' ? 'reformado' : status === 'good' ? 'buen_estado' : null,
    estado_fuente: status ? 'portal' : null,
    planta: e.floor || null,
    dias_en_mercado: null,
    precio_inicial: e.priceInfo?.price?.priceDropValue && e.price ? Number(e.price) + Number(e.priceInfo.price.priceDropValue) : null,
    bajadas_de_precio: e.priceInfo?.price?.priceDropValue ? 1 : 0,
    marcas_portal: [status === 'newdevelopment' && 'obra_nueva'].filter(Boolean),
    visto_en: new Date().toISOString(),
  };
}

/**
 * Busca viviendas en venta alrededor del centro. Cada página es una petición de la cuota.
 * @returns {{status, nota, oportunidades:[], total?:number}}
 */
async function buscar({ operation = 'sale', paginas = PAGINAS, extra = {} } = {}) {
  if (!configurado()) {
    return { status: 'no_configurada', nota: 'Faltan IDEALISTA_API_KEY e IDEALISTA_API_SECRET (se piden en developers.idealista.com/access-request).', oportunidades: [] };
  }
  const out = new Map();
  let total = null, pags = null;
  try {
    const t = await token();
    for (let n = 1; n <= paginas; n++) {
      const params = { operation, propertyType: 'homes', center: CENTER, distance: String(DISTANCE), maxItems: '50', numPage: String(n), order: 'publicationDate', sort: 'desc', ...extra };
      // La doc pública envía los parámetros como formulario; algún cliente los manda en JSON.
      // Se prueba el formulario y, si la API lo rechaza (400/415), reintento en JSON.
      const pedir = (ct, body) => fetch('https://api.idealista.com/3.5/es/search', {
        method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': ct }, body, signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      let r = await pedir('application/x-www-form-urlencoded', new URLSearchParams(params));
      if (r.status === 400 || r.status === 415) r = await pedir('application/json', JSON.stringify(params));
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return { status: 'error', nota: `idealista search ${r.status}: ${JSON.stringify(j).slice(0, 160)}`, oportunidades: [...out.values()] };
      total = j.total ?? total; pags = j.totalPages ?? pags;
      for (const e of j.elementList || []) { const o = normalizar(e); if (!out.has(o.id)) out.set(o.id, o); }
      if (pags != null && n >= pags) break;
    }
    return { status: 'ok', nota: `${out.size} anuncios (${total ?? '?'} en total, ${Math.min(paginas, pags ?? paginas)} pág. de ${pags ?? '?'}) — cada página consume cuota`, oportunidades: [...out.values()], total };
  } catch (e) {
    return { status: 'error', nota: String(e.message || e), oportunidades: [...out.values()] };
  }
}

/** Prueba de credenciales: pide el token y nada más (1 petición). */
async function probar() {
  if (!configurado()) return { ok: false, motivo: 'no_configurada' };
  try { await token(); return { ok: true }; } catch (e) { return { ok: false, motivo: String(e.message || e) }; }
}

module.exports = { buscar, probar, configurado, normalizar };
