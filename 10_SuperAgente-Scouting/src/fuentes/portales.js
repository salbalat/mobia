/*
 * Parsers de listado por portal. Convierten una página de resultados en
 * oportunidades con la forma del contrato.
 *
 * Se parsea SIEMPRE el dato estructurado que el propio portal publica, no el
 * maquetado: es lo que está pensado para ser leído por máquina y lo que menos
 * se rompe cuando cambian el diseño.
 *
 *   fotocasa    → <script id="__initial_props__"> · initialSearch.result.realEstates
 *   habitaclia  → window.__INITIAL_PROPS__ · initialSearchResultsPage…results.items
 *   pisos.com   → JSON-LD SingleFamilyResidence + la tarjeta con el mismo id
 *
 * Mapeado el 2026-09-20 sobre páginas reales de Valencia. Si un portal cambia la
 * estructura, el parser devuelve 0 anuncios y lo dice: no adivina.
 *
 * Los tres traen de serie lo que los modelos necesitaban y que creíamos que exigía
 * histórico propio: días publicado, bajada de precio y si vende particular o agencia.
 */

const num = (v) => {
  if (v == null) return null;
  const n = Number(String(v).replace(/[^\d,-]/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

/** "579.000 €" → 579000 */
const precioEs = (s) => {
  const m = String(s ?? '').match(/(\d{1,3}(?:\.\d{3})+|\d{4,9})/);
  return m ? Number(m[1].replace(/\./g, '')) : null;
};

/** Entidades HTML mínimas que aparecen en estos portales. */
const texto = (s) => String(s ?? '')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ')
  .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/*
 * Estado de conservación.
 *
 * Los portales lo publican poco: fotocasa lo trae en 10 de 31 anuncios y habitaclia
 * en 6 de 30 (medido el 2026-09-20). Deducirlo de la descripción cubre más —13 y 14
 * respectivamente— pero tiene un sesgo que hay que tener presente: los anuncios se
 * escriben para vender, así que dicen «reformado» constantemente y «a reformar» casi
 * nunca. En la muestra no apareció ni un solo «a reformar» por texto.
 *
 * Conclusión práctica: el lado REFORMADO se mide bien y es el que necesita el modelo
 * de margen (valor de salida tras obra). El lado «a reformar» NO es fiable por texto,
 * y por eso nunca se usa para afirmar que un piso necesita obra: solo como pista.
 *
 * Diccionario oficial de fotocasa (CONSERVATION_STATE.TYPES, leído de su propio HTML):
 *   UNKNOWN, ALMOST_NEW, FOR_RENOVATION («A reformar»), GOOD, REFURBISHED
 *   («Reformado»), VERY_GOOD. En el listado llega como código numérico cuyo mapeo
 *   no se ha podido confirmar con muestra suficiente, así que se guarda en crudo
 *   (`estado_codigo`) sin interpretarlo.
 */
const PISTAS_ESTADO = [
  ['a_reformar', /\b(a|para)\s+reformar\b|\bnecesita\s+(una\s+)?reforma|\breformar\s+(entero|completo)|\bsin\s+reformar\b|\bobra\s+a\s+realizar\b/i],
  ['reformado', /\breformad[oa]\b|\brehabilitad[oa]\b|\breforma\s+integral\s+(realizada|en\s+\d{4})|\brecién\s+reformad|\ba\s+estrenar\b|\bobra\s+nueva\b|\bseminuev[oa]\b/i],
  ['buen_estado', /\bbuen\s+estado\b|\b(listo\s+)?para\s+entrar\s+a\s+vivir\b|\bperfecto\s+estado\b|\bimpecable\b/i],
];

/** Deduce el estado del texto del anuncio. Devuelve null si no hay pista clara. */
function estadoDeTexto(...textos) {
  const t = textos.filter(Boolean).join(' ');
  for (const [estado, re] of PISTAS_ESTADO) if (re.test(t)) return estado;
  return null;
}

/** Normaliza el estado textual de habitaclia. */
const ESTADO_HABITACLIA = {
  GOOD: 'buen_estado', PRETTY_GOOD: 'buen_estado', VERY_GOOD: 'buen_estado',
  NEEDS_RENOVATION: 'a_reformar', ALMOST_NEW: 'reformado', REFURBISHED: 'reformado',
};

/*
 * No todo lo que los portales ponen donde va el barrio ES un barrio. pisos.com mete
 * ahí etiquetas comerciales («obra nueva»), y comparar contra la «mediana de obra
 * nueva» no significa nada: no es una zona geográfica, y mezcla toda la ciudad.
 * También se descartan los distritos demasiado grandes para servir de comparable.
 */
const NO_SON_ZONA = [
  /^obra\s+nueva$/i, /^promoci[oó]n/i, /^nueva\s+construcci[oó]n$/i,
  /^piso[s]?$/i, /^casa[s]?$/i, /^chalet/i, /^[aá]tico/i, /^d[uú]plex/i, /^estudio$/i,
  /^valencia(\s+capital)?$/i, /^espa[ñn]a$/i, /^zona\s/i, /^otras?\s/i, /^centro$/i,
  /^venta$/i, /^se\s+vende$/i, /^\d+$/,
];

/** ¿Este texto sirve como zona para comparar? */
function esZona(z) {
  const t = String(z || '').trim();
  if (t.length < 3 || t.length > 60) return false;
  return !NO_SON_ZONA.some((re) => re.test(t));
}


/*
 * Señales de «barato con motivo» que el anuncio canta en el texto.
 *
 * fotocasa las publica como campos (isBareOwnership, isOccupied…), pero habitaclia
 * y pisos.com no: ahí solo están escritas. Sin leerlas, un piso titulado
 * «OPORTUNIDAD INVERSION INMOBILIARIA NUDA PROPIEDAD» sale clasificado como
 * oportunidad limpia y en verde — pasó el 2026-09-20 y por eso existe esto.
 *
 * Un inmueble con cualquiera de estas marcas está barato por una razón concreta,
 * y la razón tiene que ir delante del descuento.
 */
const MARCAS_TEXTO = [
  ['nuda_propiedad', /\bnuda\s+propiedad\b|\busufructo\b|\bnudo\s+propietario\b/i],
  ['ocupado', /\bocupad[oa]\b|\bokupa|\bcon\s+ocupantes\b|\bsin\s+posesi[oó]n\b|\bposesi[oó]n\s+no\s+garantizada\b/i],
  ['alquilado_con_inquilinos', /\balquilad[oa]\s+con\s+inquilin|\bcon\s+inquilinos?\b|\brentabilidad\s+garantizada\s+con\s+inquilino/i],
  ['proindiviso', /\bproindiviso\b|\bpro\s+indiviso\b|\bcuota\s+indivisa\b/i],
  ['subasta', /\bsubasta\b|\badjudicaci[oó]n\s+judicial\b/i],
  ['embargo', /\bembargad[oa]\b|\bejecuci[oó]n\s+hipotecaria\b/i],
  ['obra_parada', /\bobra\s+parada\b|\bsin\s+c[eé]dula\s+de\s+habitabilidad\b|\bfuera\s+de\s+ordenaci[oó]n\b/i],
];

/** Marcas de «barato con motivo» leídas del texto del anuncio. */
function marcasDeTexto(...textos) {
  const t = textos.filter(Boolean).join(' ');
  return MARCAS_TEXTO.filter(([, re]) => re.test(t)).map(([k]) => k);
}

/** Días publicado a partir de {diff, unit} de fotocasa. */
function aDias(date) {
  if (!date || date.diff == null) return null;
  const u = String(date.unit || '').toUpperCase();
  const f = { DAYS: 1, WEEKS: 7, MONTHS: 30, YEARS: 365, HOURS: 1 / 24, MINUTES: 0 }[u];
  return f == null ? null : Math.round(date.diff * f);
}

/* ------------------------------- fotocasa ------------------------------- */

function fotocasa(html, urlBase = 'https://www.fotocasa.es', urlListado = '') {
  // El listado /particulares/…/pl de fotocasa es SOLO de particulares, pero su payload no
  // trae clientType (medido el 22-sep: 15 anuncios, payload sin el campo). La URL es la
  // evidencia: si venimos de ese listado, el anunciante es particular.
  const listadoParticulares = /\/particulares\//.test(urlListado);
  const m = html.match(/<script[^>]+id=["']__initial_props__["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!m) return { status: 'sin_estructura', nota: 'no está __initial_props__', oportunidades: [] };

  let j;
  try { j = JSON.parse(m[1].trim()); }
  catch (e) { return { status: 'error', nota: `__initial_props__ ilegible: ${e.message}`, oportunidades: [] }; }

  const lista = j?.initialSearch?.result?.realEstates;
  if (!Array.isArray(lista)) {
    return { status: 'sin_estructura', nota: 'initialSearch.result.realEstates no es una lista', oportunidades: [] };
  }

  const ops = lista.map((r) => {
    const feats = Object.fromEntries((r.features || []).map((f) => [f.key, f.value]));
    const detalle = r.detail?.['es-ES'] || r.detailWithParams?.['es-ES'] || null;
    // clientType: "private" = particular, "professional" = agencia. Si no consta, desconocido.
    const ct = String(r.clientType || '').toLowerCase();
    // clientTypeId es más fiable que el texto (del bundle de Adevinta: PARTICULAR:1, PROFESSIONAL:3).
    const ctId = Number(r.clientTypeId);
    const anunciante = ctId === 1 || ct === 'private' ? 'particular'
      : ctId === 3 || ct === 'professional' ? 'agencia'
      : (listadoParticulares ? 'particular' : 'desconocido');
    const bajada = precioEs(r.reducedPrice);
    const precio = r.rawPrice ?? precioEs(r.price);

    return {
      id: `fotocasa:${r.id}`,
      origen: 'rastreo_robots',
      portal: 'fotocasa',
      url: detalle ? urlBase + detalle : null,
      direccion: texto(r.location) || null,
      municipio: r.address?.municipality || null,
      barrio: [r.address?.neighborhood, r.address?.district].find(esZona) || null,
      cp: r.address?.zipCode || null,
      coordenadas: r.coordinates ? { lat: r.coordinates.latitude, lon: r.coordinates.longitude } : null,
      precio_pedido: precio,
      m2: feats.surface ?? null,
      habitaciones: feats.rooms ?? null,
      banos: feats.bathrooms ?? null,
      anunciante,
      anunciante_nombre: r.clientAlias || null,
      tipo: r.buildingType || null,
      estado: estadoDeTexto(r.description),
      estado_fuente: estadoDeTexto(r.description) ? 'descripcion' : null,
      estado_codigo: feats.conservationStatus ?? null,  // crudo, sin interpretar
      dias_en_mercado: aDias(r.date),
      // reducedPrice es el IMPORTE de la rebaja, así que el precio inicial se reconstruye.
      precio_inicial: bajada != null && precio != null ? precio + bajada : null,
      bajadas_de_precio: bajada != null ? 1 : 0,
      marcas_portal: [
        r.isOpportunity && 'oportunidad', r.isAuctioned && 'subasta',
        r.isOccupied && 'ocupado', r.isBareOwnership && 'nuda_propiedad',
        r.isRentedWithTenants && 'alquilado_con_inquilinos', r.isNewConstruction && 'obra_nueva',
        ...marcasDeTexto(r.description, r.location),
      ].filter((v, i, a) => v && a.indexOf(v) === i),
      visto_en: new Date().toISOString(),
    };
  });

  return { status: 'ok', nota: `${ops.length} anuncios`, oportunidades: ops };
}

/* ------------------------------ habitaclia ------------------------------ */

function habitaclia(html, urlBase = 'https://www.habitaclia.com', urlListado = '') {
  // …/valencia-capital/particulares/s (o ?isPrivate=true) es el listado SOLO de particulares
  // (comprobado el 22-sep: la página lleva \"isPrivate\":true en su estado). Los items no
  // traen anunciante, así que la URL es la evidencia.
  const listadoParticularesH = /\/particulares\//.test(urlListado) || /isPrivate=true/.test(urlListado) || /\\"isPrivate\\":true/.test(html);
  const m = html.match(/window\.__INITIAL_PROPS__\s*=\s*JSON\.parse\("([\s\S]*?)"\);/);
  if (!m) return { status: 'sin_estructura', nota: 'no está __INITIAL_PROPS__', oportunidades: [] };

  let j;
  try {
    // Doble parseo: primero el literal de cadena escapado, luego el JSON de dentro.
    j = JSON.parse(JSON.parse(`"${m[1]}"`));
  } catch (e) {
    return { status: 'error', nota: `__INITIAL_PROPS__ ilegible: ${e.message}`, oportunidades: [] };
  }

  const lista = j?.initialSearchResultsPage?.initialSearchContext?.results?.items;
  if (!Array.isArray(lista)) {
    return { status: 'sin_estructura', nota: 'results.items no es una lista', oportunidades: [] };
  }

  const ops = lista.map((it) => {
    const p = it.property || {};
    const precio = it.transaction?.price || {};
    const bajada = num(precio.priceDrop);
    const importe = precio.hidden ? null : num(precio.amount);
    const url = it.urls?.canonical || it.navigationUrl || null;

    return {
      id: `habitaclia:${it.legacyNumericId || it.id}`,
      origen: 'rastreo_robots',
      portal: 'habitaclia',
      url: url ? urlBase + url.split('?')[0] : null,
      direccion: texto(it.summary?.title) || null,
      // habitaclia mete la zona en la URL canónica: /comprar/<planta>/<barrio>/<municipio>/<id>/d
      barrio: [(url || '').split('/')[3]?.replace(/-/g, ' ')].find(esZona) || null,
      municipio: (url && url.split('/')[4]) ? url.split('/')[4].replace(/-/g, ' ') : null,
      precio_pedido: importe,
      m2: num(p.builtSurface),
      habitaciones: p.rooms ?? null,
      banos: p.bathrooms ?? null,
      // habitaclia no publica si es particular o agencia por item; solo por listado filtrado.
      anunciante: listadoParticularesH ? 'particular' : 'desconocido',
      tipo: p.propertyType || null,
      // El campo estructurado manda sobre la deducción por texto.
      estado: ESTADO_HABITACLIA[p.status]
        || estadoDeTexto(it.summary?.title, it.summary?.description),
      estado_fuente: ESTADO_HABITACLIA[p.status] ? 'portal'
        : (estadoDeTexto(it.summary?.title, it.summary?.description) ? 'descripcion' : null),
      estado_portal: p.status || null,
      planta: p.floor || null,
      dias_en_mercado: null,
      precio_inicial: bajada != null && importe != null ? importe + bajada : null,
      bajadas_de_precio: bajada != null ? 1 : 0,
      // El listado trae email y teléfono: son datos personales si el anunciante es
      // un particular. No se copian a la oportunidad; el guardrail los vetaría.
      marcas_portal: [
        it.kind === 'newDevelopment' && 'obra_nueva',
        ...marcasDeTexto(it.summary?.title, it.summary?.description),
      ].filter((v, i, a) => v && a.indexOf(v) === i),
      visto_en: new Date().toISOString(),
    };
  });

  return { status: 'ok', nota: `${ops.length} anuncios`, oportunidades: ops };
}

/* ------------------------------- pisos.com ------------------------------- */

function pisos(html, urlBase = 'https://www.pisos.com') {
  const bloques = [...html.matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )];
  if (!bloques.length) return { status: 'sin_estructura', nota: 'no hay JSON-LD', oportunidades: [] };

  const ops = [];
  for (const b of bloques) {
    let j;
    try { j = JSON.parse(texto(b[1]).length ? b[1].trim() : '{}'); } catch { continue; }
    const tipo = String(j['@type'] || '');
    if (!/Residence|Apartment|House/i.test(tipo)) continue;

    const id = j['@id'];
    // La tarjeta del anuncio lleva el mismo id que el JSON-LD; de ahí salen
    // precio, m² y habitaciones, que el JSON-LD no publica.
    const i = id ? html.indexOf(`id="${id}"`) : -1;
    const tarjeta = i >= 0 ? html.slice(i, i + 14000) : '';

    const precio = precioEs((tarjeta.match(/data-ad-price="(\d+)"/) || [])[1])
      ?? precioEs((tarjeta.match(/class="ad-preview__price"[^>]*>([\s\S]{0,40}?)</) || [])[1]);
    const bajada = precioEs((tarjeta.match(/class="ad-preview__drop"[^>]*>([\s\S]{0,40}?)</) || [])[1]);

    const chars = [...tarjeta.matchAll(/class="ad-preview__char[^"]*"[^>]*>([\s\S]{0,40}?)</g)]
      .map((m) => texto(m[1]));
    const busca = (re) => { const c = chars.find((x) => re.test(x)); return c ? num(c) : null; };

    // data-ga-ecom trae "venta-particular-…" o "venta-profesional-…".
    const ga = (tarjeta.match(/data-ga-ecom="[^"]*venta-(particular|profesional)/) || [])[1];

    ops.push({
      id: `pisos:${id}`,
      origen: 'rastreo_robots',
      portal: 'pisos.com',
      url: j.url ? urlBase + j.url : null,
      direccion: texto(j.name) || null,
      municipio: j.address?.addressLocality || null,
      barrio: [texto((tarjeta.match(/class="ad-preview__subtitle[^"]*"[^>]*>([\s\S]{0,120}?)</) || [])[1])]
        .map((t) => (t || '').split('(')[0].trim()).find(esZona) || null,
      coordenadas: j.geo ? { lat: num(j.geo.latitude), lon: num(j.geo.longitude) } : null,
      precio_pedido: precio,
      m2: busca(/m²|m2/),
      habitaciones: busca(/hab/),
      banos: busca(/ba[ñn]o/),
      anunciante: ga === 'particular' ? 'particular' : ga === 'profesional' ? 'agencia' : 'desconocido',
      estado: estadoDeTexto(j.name, j.description, texto(tarjeta.slice(0, 4000))),
      estado_fuente: estadoDeTexto(j.name, j.description) ? 'descripcion' : null,
      dias_en_mercado: null,
      precio_inicial: bajada != null && precio != null ? precio + bajada : null,
      bajadas_de_precio: bajada != null ? 1 : 0,
      marcas_portal: marcasDeTexto(j.name, j.description, texto(tarjeta.slice(0, 6000))),
      visto_en: new Date().toISOString(),
    });
  }

  return {
    status: ops.length ? 'ok' : 'sin_estructura',
    nota: ops.length ? `${ops.length} anuncios` : 'JSON-LD sin inmuebles',
    oportunidades: ops,
  };
}


/* ------------------------------- globaliza ------------------------------- */
/*
 * globaliza.com: listado servido en HTML con microdatos (itemprop name/url/description/
 * address/geo) y un bloque `ad-data` por anuncio con precio, m², habitaciones y baños.
 * 30 por página, pagina con /p_N. Medido el 22-sep-2026 (Valencia: 30 anuncios).
 * No publica si el anunciante es particular; cuando la tarjeta dice «Profesional» o
 * «Inmobiliaria» se marca agencia, si no, desconocido.
 */
function globaliza(html, urlBase = 'https://www.globaliza.com') {
  const partes = html.split('class="ad-data"').slice(1);
  if (!partes.length) return { status: 'sin_estructura', nota: 'no hay bloques ad-data', oportunidades: [] };
  const ops = [];
  for (const b of partes) {
    const t = b.slice(0, 6000);
    const href = (t.match(/itemprop="url"[^>]*href="([^"]+)"/) || [])[1];
    const nombre = texto((t.match(/itemprop="name"[^>]*>([\s\S]*?)<\/h2>/) || [])[1] || '');
    const precio = precioEs((t.match(/class="price"[^>]*>([\s\S]{0,200}?)<\/div>/) || [])[1]);   // el precio va entre tabulaciones y saltos
    const m2 = num((t.match(/class="areaBuilt"[^>]*>([\d.,]+)/) || [])[1]);
    const hab = num((t.match(/class="rooms"[^>]*>(\d+)/) || [])[1]);
    const ban = num((t.match(/class="bathrooms"[^>]*>(\d+)/) || [])[1]);
    const loc = (t.match(/itemprop="addressLocality"[^>]*>([^<]*)</) || [])[1];
    const zona = (nombre.match(/en\s+([^,]+),/) || [])[1];
    const pro = /Profesional|Inmobiliaria/i.test(t);
    if (!href || !precio) continue;
    ops.push({
      id: `globaliza:${href.split('/').pop()}`, origen: 'rastreo_robots', portal: 'globaliza',
      url: href.startsWith('http') ? href : urlBase + href,
      direccion: nombre || null, municipio: texto(loc || '') || 'Valencia', barrio: [zona].find(esZona) || null,
      precio_pedido: precio, m2, habitaciones: hab, banos: ban,
      anunciante: pro ? 'agencia' : 'desconocido', tipo: 'flat',
      estado: estadoDeTexto(nombre, texto((t.match(/itemprop="description"[^>]*>([\s\S]*?)<\/p>/) || [])[1] || '')),
      dias_en_mercado: null, precio_inicial: null, bajadas_de_precio: 0,
      marcas_portal: marcasDeTexto(nombre, texto((t.match(/itemprop="description"[^>]*>([\s\S]*?)<\/p>/) || [])[1] || '')),
      visto_en: new Date().toISOString(),
    });
  }
  return { status: ops.length ? 'ok' : 'sin_estructura', nota: `${ops.length} anuncios`, oportunidades: ops };
}


/* -------------------------------- wallapop -------------------------------- */
/*
 * Wallapop: sus «landings» SEO /inmobiliaria/<tipo>/<ciudad> se sirven con __NEXT_DATA__ y
 * traen 80 anuncios en props.pageProps.seoLandingData.items (medido el 22-sep-2026:
 * piso 80, casas 79, ático 80). robots.txt solo veta /app/ (la app interna) y los
 * parámetros de paginación (?page=), así que solo se lee la primera página de cada landing.
 *
 * Es el sitio de los PARTICULARES: los vendedores son usuarios (seller con userName,
 * valoraciones), sin marca de profesional. Se etiqueta particular con esa evidencia.
 * Mezcla venta y alquiler sin campo de operación: se separa por precio (<10.000 € es un
 * alquiler mensual) y por «alquiler» en el slug. La zona va dentro del título/slug
 * («piso-en-venta-en-morvedre-en-valencia»).
 *
 * Términos de uso: como en idealista, prohíben la extracción automatizada aunque
 * robots.txt permita la ruta; queda registrado en `aviso_tos` (decisión de negocio).
 */
function wallapop(html, urlBase = 'https://es.wallapop.com', urlListado = '') {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return { status: 'sin_estructura', nota: 'no está __NEXT_DATA__', oportunidades: [] };
  let items;
  try { items = JSON.parse(m[1]).props?.pageProps?.seoLandingData?.items; } catch (e) { return { status: 'error', nota: `__NEXT_DATA__ ilegible: ${e.message}`, oportunidades: [] }; }
  if (!Array.isArray(items)) return { status: 'sin_estructura', nota: 'seoLandingData.items no es una lista', oportunidades: [] };
  const ops = [];
  for (const it of items) {
    const slug = String(it.slugId || '');
    const esAlquiler = it.price < 10000 || /alquil/i.test(slug + ' ' + (it.title || ''));
    if (esAlquiler || it.sold || it.reserved) continue;
    const re = it.itemRealEstate || {};
    // slug: piso-en-venta-en-russafa-en-valencia-1304… → «russafa» (fuera «venta»/«alquiler»)
    const barrio = (slug.match(/(?:-en-(?:venta|alquiler))?-en-([a-z0-9-]+?)-en-valencia/) || [])[1];
    ops.push({
      id: `wallapop:${it.id || it.itemId}`, origen: 'rastreo_robots', portal: 'wallapop',
      url: `${urlBase}/item/${slug}`,
      direccion: it.title || null, municipio: 'Valencia',
      barrio: barrio ? [barrio.replace(/-/g, ' ')].find(esZona) || null : null,
      precio_pedido: Number(it.price) || null,
      m2: num((String(re.surface || '').match(/\d+/) || [])[0]),
      habitaciones: num((String(re.rooms || '').match(/\d+/) || [])[0]),
      banos: num((String(re.bathrooms || '').match(/\d+/) || [])[0]),
      anunciante: 'particular',
      anunciante_nombre: it.seller?.userName || null,
      tipo: /casa|chalet/i.test(urlListado) ? 'house' : 'flat',
      estado: estadoDeTexto(it.title, it.description),
      dias_en_mercado: null, precio_inicial: null, bajadas_de_precio: it.discount ? 1 : 0,
      marcas_portal: marcasDeTexto(it.title, it.description),
      visto_en: new Date().toISOString(),
    });
  }
  return { status: ops.length ? 'ok' : 'sin_estructura', nota: `${ops.length} anuncios en venta (de ${items.length})`, oportunidades: ops };
}

/* -------------------------------- registro -------------------------------- */

const PARSERS = {
  'www.fotocasa.es': fotocasa,
  'www.habitaclia.com': habitaclia,
  'www.pisos.com': pisos,
  'www.globaliza.com': globaliza,
  'es.wallapop.com': wallapop,
};

/*
 * Paginación. Una sola página da ~30 anuncios y casi ninguna zona llega a los 3
 * comparables que exige el índice: de 94 anuncios, 68 se quedaban sin referencia.
 * Paginando se cubren las zonas.
 *
 * Patrones leídos de los propios enlaces de cada portal (2026-09-20):
 *   fotocasa    .../l   → .../l/2
 *   habitaclia  /comprar/viviendas/valencia-provincia/valencia-capital/s/2
 *   pisos.com   /venta/pisos-valencia_capital/   → .../2/
 *
 * El rastreador comprueba robots.txt en cada página, así que una ruta de paginación
 * vetada simplemente no se pide.
 */
const PAGINADORES = {
  'www.fotocasa.es': (url, n) => (n === 1 ? url : `${url.replace(/\/$/, '')}/${n}`),
  'www.pisos.com': (url, n) => (n === 1 ? url : `${url.replace(/\/$/, '')}/${n}/`),
  'www.globaliza.com': (url, n) => (n === 1 ? url : `${url.replace(/\/$/, '')}/p_${n}`),
  'www.habitaclia.com': (url, n) => {
    if (n === 1) return url;
    // La URL bonita (/viviendas-valencia.htm) no pagina; la de búsqueda sí. El listado de
    // particulares pagina igual, conservando su segmento.
    if (/\/particulares\/s\/?$/.test(url)) return url.replace(/\/s\/?$/, `/s/${n}`);
    return `https://www.habitaclia.com/comprar/viviendas/valencia-provincia/valencia-capital/s/${n}`;
  },
};

/** Devuelve las URLs de las primeras `n` páginas de un listado. */
function paginas(url, n = 1) {
  const host = new URL(url).host;
  const p = PAGINADORES[host];
  if (!p) return [url];
  return Array.from({ length: Math.max(1, n) }, (_, i) => p(url, i + 1));
}

/*
 * Fotocasa PROHÍBE paginar en su robots.txt («disallow: /*​/l/2*»), así que de su
 * listado general solo se puede leer la primera página: 31 anuncios y poco más.
 *
 * Pero su propio payload publica URLs de zonas (`closeZones`), y la primera página
 * de cada una SÍ está permitida. Rastreando zona por zona se obtiene cobertura sin
 * pisar una regla, y cada anuncio llega con su barrio.
 *
 * CUIDADO: «closeZones» son zonas CERCANAS, no barrios de la ciudad. En Valencia
 * capital devuelve Alboraya, Sueca, La Patacona, Torre en Conill… municipios a
 * decenas de kilómetros. Meterlos en el índice hunde la mediana (se midió: de 4.460
 * a 2.886 €/m²) y convierte chalés de pueblo en falsas oportunidades de Valencia.
 * Por eso solo se aceptan las zonas cuya URL sigue siendo del mismo ámbito que el
 * listado de partida.
 */
function zonasFotocasa(html, urlListado, urlBase = 'https://www.fotocasa.es') {
  const m = html.match(/<script[^>]+id=["']__initial_props__["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!m) return [];

  // Ámbito del listado: p. ej. «valencia-capital» en
  // /es/comprar/viviendas/valencia-capital/todas-las-zonas/l
  const ambito = (() => {
    try {
      const partes = new URL(urlListado).pathname.split('/').filter(Boolean);
      const i = partes.indexOf('viviendas');
      return i >= 0 && partes[i + 1] ? partes[i + 1] : null;
    } catch { return null; }
  })();

  try {
    const j = JSON.parse(m[1].trim());
    return (j.closeZones || [])
      .filter((z) => z.url)
      // Sin ámbito reconocible no se acepta ninguna: mejor menos datos que datos de otro sitio.
      .filter((z) => ambito && z.url.includes(`/${ambito}/`))
      .map((z) => ({ nombre: z.name, url: z.url.startsWith('http') ? z.url : urlBase + z.url }));
  } catch {
    return [];
  }
}

/** Elige el parser por dominio. */
function parsear(url, html) {
  const host = new URL(url).host;
  const p = PARSERS[host];
  if (!p) return { status: 'sin_parser', nota: `no hay parser para ${host}`, oportunidades: [] };
  try {
    return p(html, `https://${host}`, url);
  } catch (e) {
    return { status: 'error', nota: `parser de ${host}: ${String(e.message || e)}`, oportunidades: [] };
  }
}

module.exports = {
  parsear, paginas, zonasFotocasa, esZona, marcasDeTexto,
  fotocasa, habitaclia, pisos, globaliza, wallapop, PARSERS, PAGINADORES,
};
