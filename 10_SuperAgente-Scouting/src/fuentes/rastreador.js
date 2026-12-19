/*
 * Rastreador de portales que OBEDECE lo que cada portal declara.
 *
 * Qué hace:
 *   - Descarga y parsea el robots.txt de cada dominio (con caché).
 *   - Antes de pedir una URL, comprueba si está permitida. Si no, no la pide.
 *   - Respeta Crawl-delay; si no lo hay, usa un ritmo humano (por defecto 1 req/5 s).
 *   - Se identifica con un User-Agent honesto y contactable.
 *   - Si recibe 403, 429 o un reto anti-bot, PARA ese dominio y lo reporta.
 *
 * Qué NO hace, por decisión explícita:
 *   - No rota proxies ni IPs residenciales.
 *   - No falsifica huella de navegador ni cabeceras para parecer humano.
 *   - No resuelve CAPTCHAs ni retos de Cloudflare.
 *   - No reintenta lo que un portal ha bloqueado.
 *   Saltarse un control de acceso ajeno es otra cosa que rastrear lo publicado.
 *
 * Comprobado el 2026-09-20:
 *   idealista, fotocasa, habitaclia, pisos.com y milanuncios NO tienen
 *   «Disallow: /»: vetan rutas concretas (ajax, ordenaciones, paginación).
 *   subastas.boe.es SÍ tiene «Disallow: /» → este módulo no lo tocará nunca.
 *   Para las subastas hay que usar las alertas por email del propio portal.
 *
 * OJO — robots.txt no son los Términos de Uso. Que robots.txt permita una ruta no
 * significa que los ToS del portal permitan la extracción automatizada; los de
 * idealista no la permiten y han litigado por ello. Esa decisión es del negocio,
 * no de este fichero, y por eso se registra en cada resultado (`aviso_tos`).
 */
const UA = process.env.SCOUT_UA
  || 'MediterraScoutBot/0.1 (+contacto: pau@casasdelmediterraneo.com) Node';

const RITMO_MS = Number(process.env.SCOUT_CRAWL_DELAY_MS || 5000);
const TIMEOUT_MS = Number(process.env.SCOUT_HTTP_TIMEOUT_MS || 20000);

/** Portales cuyos ToS prohíben la extracción automatizada aunque robots.txt calle. */
const TOS_RESTRICTIVOS = {
  'wallapop.com': 'Los Términos de Uso de Wallapop prohíben la extracción automatizada aunque robots.txt permita las landings /inmobiliaria/. robots.txt no es una licencia.',
  'idealista.com': 'Los Términos de Uso de idealista prohíben la extracción automatizada '
                 + 'y la empresa ha obtenido sentencias favorables. robots.txt no es una licencia.',
};

const cacheRobots = new Map();   // host → {reglas, crawlDelay, obtenido}
const ultimaPeticion = new Map(); // host → timestamp
const bloqueados = new Map();    // host → motivo

/* ----------------------------- robots.txt ----------------------------- */

/** Parsea robots.txt quedándose con los grupos que aplican a nuestro agente y a `*`. */
function parsearRobots(txt) {
  const lineas = String(txt).split(/\r?\n/);
  const grupos = [];
  let actual = null;

  for (let linea of lineas) {
    linea = linea.replace(/#.*$/, '').trim();
    if (!linea) continue;
    const i = linea.indexOf(':');
    if (i < 0) continue;
    const campo = linea.slice(0, i).trim().toLowerCase();
    const valor = linea.slice(i + 1).trim();

    if (campo === 'user-agent') {
      // Varios user-agent seguidos comparten el mismo bloque de reglas.
      if (!actual || actual.reglas.length || actual.crawlDelay != null) {
        actual = { agentes: [], reglas: [], crawlDelay: null };
        grupos.push(actual);
      }
      actual.agentes.push(valor.toLowerCase());
    } else if (actual && (campo === 'disallow' || campo === 'allow')) {
      actual.reglas.push({ tipo: campo, patron: valor });
    } else if (actual && campo === 'crawl-delay') {
      const n = Number(valor);
      if (Number.isFinite(n)) actual.crawlDelay = n * 1000;
    }
  }

  const nuestro = UA.split('/')[0].toLowerCase();
  const aplica = grupos.filter((g) => g.agentes.some((a) => a === '*' || nuestro.includes(a)));
  return {
    reglas: aplica.flatMap((g) => g.reglas),
    crawlDelay: aplica.map((g) => g.crawlDelay).find((d) => d != null) ?? null,
  };
}

/** Convierte un patrón de robots.txt en expresión regular. */
function aRegex(patron) {
  if (!patron) return null;
  const anclaFinal = patron.endsWith('$');
  const p = anclaFinal ? patron.slice(0, -1) : patron;
  const escapado = p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${escapado}${anclaFinal ? '$' : ''}`);
}

async function robotsDe(host) {
  if (cacheRobots.has(host)) return cacheRobots.get(host);
  let parsed = { reglas: [], crawlDelay: null, estado: 'sin_robots' };
  try {
    const res = await fetch(`https://${host}/robots.txt`, {
      headers: { 'User-Agent': UA },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) {
      parsed = { ...parsearRobots(await res.text()), estado: 'ok' };
    } else if (res.status === 404) {
      parsed.estado = 'sin_robots'; // sin robots.txt, se entiende permitido
    } else {
      parsed.estado = `http_${res.status}`;
    }
  } catch (e) {
    // Sin robots.txt legible no rastreamos: ante la duda, no.
    parsed = { reglas: [], crawlDelay: null, estado: `error: ${String(e.message || e)}` };
  }
  cacheRobots.set(host, parsed);
  return parsed;
}

/**
 * ¿Permite el portal pedir esta URL?
 * La regla Allow más específica gana sobre Disallow, como manda el estándar.
 */
async function permitido(url) {
  const u = new URL(url);
  const robots = await robotsDe(u.host);
  if (robots.estado.startsWith('error')) {
    return { permitido: false, motivo: `no se pudo leer robots.txt (${robots.estado}); ante la duda, no se rastrea` };
  }

  const ruta = u.pathname + (u.search || '');
  let mejor = null;
  for (const r of robots.reglas) {
    const re = aRegex(r.patron);
    if (r.patron === '' || !re) continue;         // "Disallow:" vacío = permite todo
    if (!re.test(ruta)) continue;
    if (!mejor || r.patron.length > mejor.patron.length) mejor = r;
  }

  if (mejor && mejor.tipo === 'disallow') {
    return { permitido: false, motivo: `robots.txt lo prohíbe: «${mejor.tipo}: ${mejor.patron}»` };
  }
  return { permitido: true, motivo: mejor ? `robots.txt lo permite: «allow: ${mejor.patron}»` : 'no hay regla que lo prohíba' };
}

/* ----------------------------- petición ----------------------------- */

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

/** Señales de que el portal nos está plantando cara. No las esquivamos: paramos. */
function retoAntiBot(status, cuerpo) {
  if (status === 403 || status === 429 || status === 503) return `HTTP ${status}`;
  if (/cf-browser-verification|challenge-platform|Just a moment/i.test(cuerpo || '')) {
    return 'reto de Cloudflare';
  }
  return null;
}

/**
 * Pide una URL respetando robots.txt y el ritmo. Devuelve el HTML o el motivo.
 * Nunca fuerza: si el portal bloquea, ese dominio queda marcado y no se insiste.
 */
async function pedir(url) {
  const u = new URL(url);
  const host = u.host;

  if (bloqueados.has(host)) {
    return { ok: false, motivo: `dominio parado: ${bloqueados.get(host)}`, html: null };
  }

  const p = await permitido(url);
  if (!p.permitido) return { ok: false, motivo: p.motivo, html: null };

  const robots = await robotsDe(host);
  const espera = robots.crawlDelay ?? RITMO_MS;
  const desde = Date.now() - (ultimaPeticion.get(host) || 0);
  if (desde < espera) await esperar(espera - desde);
  ultimaPeticion.set(host, Date.now());

  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Accept: 'text/html' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: 'follow',
    });
    const cuerpo = await res.text();
    const reto = retoAntiBot(res.status, cuerpo);
    if (reto) {
      bloqueados.set(host, `${reto} — no se evade por decisión de diseño`);
      return { ok: false, motivo: `${host} nos ha bloqueado (${reto}). No se reintenta ni se evade.`, html: null };
    }
    if (!res.ok) return { ok: false, motivo: `HTTP ${res.status}`, html: null };

    return {
      ok: true,
      html: cuerpo,
      url,
      permiso: p.motivo,
      aviso_tos: TOS_RESTRICTIVOS[host.replace(/^www\./, '')] || null,
    };
  } catch (e) {
    return { ok: false, motivo: String(e.message || e), html: null };
  }
}

/** Informe de lo que cada dominio permite, sin pedir ni una página de contenido. */
async function auditar(hosts) {
  const out = [];
  for (const host of hosts) {
    const robots = await robotsDe(host);
    const raiz = await permitido(`https://${host}/`);
    out.push({
      host,
      robots: robots.estado,
      reglas: robots.reglas.length,
      crawl_delay_ms: robots.crawlDelay,
      raiz_permitida: raiz.permitido,
      motivo: raiz.motivo,
      aviso_tos: TOS_RESTRICTIVOS[host.replace(/^www\./, '')] || null,
    });
  }
  return out;
}

module.exports = { pedir, permitido, auditar, parsearRobots, UA, TOS_RESTRICTIVOS };
