/*
 * Fuente: ALERTAS DE LOS PROPIOS PORTALES, recibidas por email.
 *
 * Por qué esta fuente y no scraping:
 *   Idealista, Fotocasa, Habitaclia y pisos.com permiten guardar una búsqueda y
 *   mandan un correo en cuanto se publica algo que encaja. Ese correo llega en
 *   minutos, es un canal OFICIAL del portal, y leerlo no infringe ningún término
 *   de uso: el portal nos lo está enviando a nosotros.
 *   El scraping de esos mismos portales SÍ está prohibido por sus términos
 *   (Idealista además lo ha litigado). Ver `guardrail.js`.
 *
 * Cómo se alimenta:
 *   1. El agente humano crea las búsquedas guardadas en cada portal, con la cuenta
 *      del cliente, apuntando a un buzón dedicado (p. ej. scouting@casasdelmediterraneo.com).
 *   2. Este módulo lee ese buzón y extrae las oportunidades de cada aviso.
 *
 * Estado: el parser funciona sobre el texto del aviso. La conexión al buzón se
 * inyecta desde fuera (`lector`) para no atar el módulo a IMAP ni a Gmail:
 * el harness funciona igual leyendo de un fichero de correos ya descargados.
 */

/** Remitentes conocidos de avisos de portales → etiqueta de origen. */
const REMITENTES = [
  { test: /idealista\.com$/i, portal: 'idealista' },
  { test: /fotocasa\.es$/i, portal: 'fotocasa' },
  { test: /habitaclia\.com$/i, portal: 'habitaclia' },
  { test: /pisos\.com$/i, portal: 'pisos.com' },
  { test: /milanuncios\.com$/i, portal: 'milanuncios' },
];

/*
 * Subdominios de BOLETÍN editorial: idealista y fotocasa mandan su periódico desde
 * diario./semanal./newsletter., y ahí no hay anuncios, hay artículos (comprobado el 24-sep-2026
 * con el buzón real: «Fotocasa y Barbie sortean 50.000€…» se colaba como si fuera un piso).
 * `hola.milanuncios.com` NO entra aquí: por ahí sí llegan los avisos de anuncios.
 */
const EDITORIALES = /^(?:diario|semanal|news|newsletter|noticias|blog|marketing|info)\./i;

const portalDe = (remitente = '') => {
  const dom = String(remitente).split('@').pop().replace(/[>\s]/g, '');
  if (EDITORIALES.test(dom)) return null;
  return (REMITENTES.find((r) => r.test.test(dom)) || {}).portal || null;
};

/*
 * Una oportunidad solo existe si el correo enlaza la FICHA del anuncio en el dominio del portal.
 * Un enlace a un artículo, al buscador o a un redirector de mailing (ablink.…, newsletter.…) no
 * vale: sin ficha no se da de alta nada. Esta es la red que impide inventar pisos a partir de
 * cualquier cifra en euros que aparezca en un correo.
 */
const FICHAS = {
  idealista: /^https?:\/\/(?:www\.)?idealista\.com\/inmueble\/\d+/i,
  fotocasa: /^https?:\/\/(?:www\.)?fotocasa\.es\/(?:es\/)?(?:comprar|alquiler)\/(?:vivienda|casa|obra-nueva|garaje|local)\//i,
  habitaclia: /^https?:\/\/(?:www\.)?habitaclia\.com\/[^\s]*-i\d+\.htm/i,
  'pisos.com': /^https?:\/\/(?:www\.)?pisos\.com\/(?:comprar|alquiler)\/[^\s]+/i,
  milanuncios: /^https?:\/\/(?:www\.)?milanuncios\.com\/[^\s]*\d{3,}\.htm/i,
};
const esFicha = (url, portal) => !!url && !!FICHAS[portal] && FICHAS[portal].test(url);

/** Convierte "185.000 €" / "185000€" / "185.000" en 185000. */
function precioDe(texto) {
  const m = String(texto).match(/(\d{1,3}(?:\.\d{3})+|\d{5,9})\s*€/);
  if (!m) return null;
  const n = Number(m[1].replace(/\./g, ''));
  return Number.isFinite(n) && n >= 10000 && n <= 10000000 ? n : null;
}

/** Extrae "90 m²" → 90. */
function m2De(texto) {
  const m = String(texto).match(/(\d{2,4})\s*m(?:2|²)/i);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 15 && n <= 2000 ? n : null;
}

/** Extrae "3 hab" / "3 habitaciones" / "3 dorm". */
function habitacionesDe(texto) {
  const m = String(texto).match(/(\d{1,2})\s*(?:hab|dorm)/i);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 0 && n <= 20 ? n : null;
}

/**
 * ¿Lo anuncia un particular?
 * Solo devolvemos 'particular' si el aviso lo dice explícitamente. Si no consta,
 * 'desconocido' — el contrato prohíbe asumirlo (una captación mal dirigida a una
 * agencia quema al agente humano).
 */
function anuncianteDe(texto) {
  const t = String(texto).toLowerCase();
  if (/\bparticular\b/.test(t) && !/\bprofesional(es)?\b/.test(t)) return 'particular';
  if (/\b(agencia|inmobiliaria|profesional)\b/.test(t)) return 'agencia';
  return 'desconocido';
}

/** URL del anuncio dentro del aviso (nos sirve como identidad estable). */
function urlDe(texto, portal) {
  for (const u of String(texto).match(/https?:\/\/[^\s"'<>]+/g) || []) {
    const limpia = u.replace(/[?#].*$/, '');
    if (esFicha(limpia, portal)) return limpia;
  }
  return null;
}

/**
 * Parsea UN aviso y devuelve las oportunidades que contiene.
 * Un aviso puede traer varios anuncios: se parte por bloques que contengan un precio.
 *
 * @param {{from:string, subject:string, date:string, text:string}} correo
 * @returns {Array<object>} oportunidades en la forma del contrato
 */
function parsearAviso(correo) {
  const portal = portalDe(correo.from);
  if (!portal) return [];

  // Cada bloque separado por líneas en blanco que contenga un precio es un anuncio.
  const t = String(correo.text || '');
  const puntua = (bs) => bs.filter((b) => urlDe(b, portal)).length;
  // Dos formas de partir el aviso; se queda la que deja más anuncios con su propio enlace.
  //  a) por líneas en blanco (avisos en texto plano)
  const porBlancos = t.split(/\n{2,}/).map((b) => b.trim()).filter((b) => b && precioDe(b) != null);
  //  b) por enlaces al portal (avisos HTML: cada enlace abre un anuncio y el precio va detrás)
  const idx = [...t.matchAll(/https?:\/\/[^\s"'<>]+/g)]
    .filter((m) => esFicha(m[0].replace(/[?#].*$/, ''), portal)).map((m) => m.index);
  const trozos = idx.map((p, k) => t.slice(p, idx[k + 1] ?? t.length).trim());
  const fundidos = [];
  for (const tr of trozos) {
    const u = urlDe(tr, portal);
    const ult = fundidos[fundidos.length - 1];
    if (ult && u && ult.url === u) ult.texto += '\n' + tr; else fundidos.push({ url: u, texto: tr });
  }
  const porUrl = fundidos.map((f) => f.texto).filter((b) => precioDe(b) != null);
  // Misma puntuación → la partición que conserva más texto por anuncio (título, m², habitaciones).
  const largo = (bs) => bs.reduce((n, b) => n + b.length, 0);
  const bloques = puntua(porUrl) > puntua(porBlancos) || (puntua(porUrl) === puntua(porBlancos) && largo(porUrl) > largo(porBlancos)) ? porUrl : porBlancos;

  return bloques.map((b) => {
    const url = urlDe(b, portal);
    if (!url) return null;          // sin ficha del portal no hay anuncio: no se inventa nada
    return {
      id: url,
      origen: 'alerta_email',
      portal,
      url,
      direccion: (b.split('\n').map((l) => l.replace(/https?:\/\/\S+/g, '').trim()).find((l) => /[a-záéíóúñ]{3}/i.test(l) && precioDe(l) == null) || '').slice(0, 160) || null,
      precio_pedido: precioDe(b),
      m2: m2De(b),
      habitaciones: habitacionesDe(b),
      anunciante: anuncianteDe(b) !== 'desconocido' ? anuncianteDe(b) : /particular/i.test(correo.subject || '') ? 'particular' : 'desconocido',
      publicado_en: correo.date || null,
      visto_en: new Date().toISOString(),
      aviso_asunto: correo.subject || null,
    };
  }).filter(Boolean);
}

/**
 * Lee el buzón de scouting y devuelve todas las oportunidades nuevas.
 *
 * @param {{listar: function}} lector  adaptador de buzón inyectado desde fuera.
 *   Debe exponer `listar({desde})` y devolver [{from, subject, date, text}].
 *   Sin lector configurado, la fuente queda `no_configurada` — no falla el harness.
 */
async function recoger({ lector, desde, resolverOpts, extractorLLM } = {}) {
  if (!lector || typeof lector.listar !== 'function') {
    return {
      status: 'no_configurada',
      nota: 'Sin credenciales del buzón: IMAP_HOST, IMAP_USER, IMAP_PASS (en .env o en 08_App-Acceso/.env). '
          + 'El lector IMAP ya está conectado (src/fuentes/lector-imap.js); faltan las alertas guardadas en los portales.',
      oportunidades: [],
    };
  }
  try {
    const correos = await lector.listar({ desde });
    if (process.env.SCOUT_RESOLVER_ENLACES !== '0') {
      const { resolverTexto } = require('./enlaces');
      const max = Number(process.env.SCOUT_RESOLVER_MAX || 40);
      for (const c of correos) if (portalDe(c.from)) c.text = await resolverTexto(c.text, { max, ...resolverOpts });
    }
    // Respaldo LLM (ScrapeGraphAI + Ollama, ver extractor-llm.js): solo para correos de portal que
    // enlazan fichas pero de los que el parser determinista no saca nada. Apagado salvo SCOUT_EXTRACTOR_LLM=1.
    const llm = extractorLLM || require('./extractor-llm').extraer;
    let porLlm = 0;
    const ops = correos.flatMap((c) => {
      const det = parsearAviso(c);
      if (det.length) return det;
      const portal = portalDe(c.from);
      const enlaces = String(c.text || '').match(/https?:\/\/[^\s"'<>]+/g) || [];
      if (!portal || !enlaces.some((u) => esFicha(u.replace(/[?#].*$/, ''), portal))) return [];
      const r = llm(c, portal, { esFicha, anuncianteDe });
      porLlm += r.length;
      return r;
    });
    // Deduplicación por URL del anuncio: el mismo piso llega en varios avisos.
    const vistas = new Map();
    for (const o of ops) if (!vistas.has(o.id)) vistas.set(o.id, o);
    return {
      status: 'ok',
      nota: `${correos.length} correo(s) de portales leídos, ${vistas.size} anuncio(s) con ficha`
          + `${porLlm ? ` (${porLlm} por el respaldo LLM)` : ''}${correos.length && !vistas.size ? ' — ninguno enlazaba una ficha: parecen boletines, no alertas de búsqueda' : ''}`,
      oportunidades: [...vistas.values()],
    };
  } catch (e) {
    return { status: 'error', nota: String(e.message || e), oportunidades: [] };
  }
}

module.exports = { recoger, parsearAviso, portalDe, precioDe, m2De, habitacionesDe, anuncianteDe, esFicha, FICHAS, EDITORIALES };
