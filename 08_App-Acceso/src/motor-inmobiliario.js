/*
 * Puente de SOLO LECTURA al motor inmobiliario común de HomeAI (decisión de Salvador, 11-10-2026:
 * un solo motor para todas las apps, nada de valoradores propios duplicados).
 *
 * Es una SEGUNDA OPINIÓN de zona, no sustituye a nuestro valorador propio (src/avm.js): conviven.
 * España no tasa la vivienda suelta: el motor devuelve valor_estimado=null y "referencias" oficiales
 * por municipio/provincia (Ministerio MIVAU, Registradores). NUNCA se promedian entre sí; cada una
 * se enseña con su fuente, su ámbito y su fecha.
 *
 * Solo funciona desde el servidor (red privada Tailscale; http://100.89.139.18:8495). Si no existe
 * la variable MOTOR_INMOBILIARIO_URL, devuelve { disponible:false } y NO hace ninguna llamada.
 */

const MUNICIPIO_VALENCIA = '46250'; // todos los barrios de avm.js son la ciudad de Valencia
const TIMEOUT_MS = 8000;            // el motor tardó >20 s el 11-10; nunca bloquear la ficha
const ZONA_TTL_MS = 24 * 60 * 60 * 1000; // los datos de España se actualizan los lunes 06:00
const zonaCache = new Map();        // codigo -> { t, datos }

async function pedirJson(u, opts) {
  const f = (opts && opts.fetchImpl) || fetch;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), (opts && opts.timeoutMs) || TIMEOUT_MS);
  try {
    const resp = await f(u, { signal: ctrl.signal });
    const body = await resp.json().catch(() => null);
    return { status: resp.status, body };
  } finally {
    clearTimeout(t);
  }
}

function fuenteInfo(fuentes, clave) {
  const f = fuentes && fuentes[clave];
  return { titulo: (f && f.titulo) || clave, descargado: (f && f.descargado) || null };
}

// Convierte las "referencias" de /v1/valorar al formato que pinta la ficha, añadiendo la
// diferencia con el precio pasado (comparacion_con_anunciado) a cada referencia POR SEPARADO.
function refsDesdeValorar(d) {
  const comp = Array.isArray(d.comparacion_con_anunciado) ? d.comparacion_con_anunciado : [];
  const difPorFuente = {};
  comp.forEach((c) => { difPorFuente[c.fuente] = c.diferencia_pct; });
  return (d.referencias || []).map((r) => {
    const f = fuenteInfo(d.fuentes, r.fuente);
    return {
      fuente: f.titulo,
      ambito: r.ambito,
      que_es: r.que_es || '',
      eur_m2: r.eur_m2,
      valor: r.valor != null ? r.valor : null,
      periodo: r.periodo || null,
      descargado: f.descargado,
      diferencia_pct: (r.fuente in difPorFuente) ? difPorFuente[r.fuente] : null,
    };
  });
}

// Referencia de zona a nivel municipio (sin calle, o dirección no encontrada). Cacheada 24 h.
async function zonaMunicipio(codigo, base, opts) {
  const hit = zonaCache.get(codigo);
  let datos = hit && (Date.now() - hit.t) < ZONA_TTL_MS ? hit.datos : null;
  if (!datos) {
    const { status, body } = await pedirJson(`${base}/v1/zona?pais=ES&nivel=municipio&codigo=${codigo}`, opts);
    if (status !== 200 || !body || !body.valor_tasado_eur_m2) return null;
    const f = fuenteInfo(body.fuentes, 'mivau_municipios');
    const v = body.valor_tasado_eur_m2;
    datos = { nombre: body.nombre, eur_m2: v.eur_m2, periodo: v.periodo, titulo: f.titulo, descargado: f.descargado };
    zonaCache.set(codigo, { t: Date.now(), datos });
  }
  return datos;
}

/*
 * Devuelve la segunda opinión de zona para un inmueble.
 *   entrada: { calle, num, m2, precio, tipo }  (precio = con el que comparar, p. ej. nuestra valoración IA)
 *   opts:    { baseUrl, fetchImpl, timeoutMs } (para pruebas; baseUrl por defecto = MOTOR_INMOBILIARIO_URL)
 * salida:    { disponible, ok, direccion, valor_estimado, motivo_sin_cifra, confianza, referencias, error }
 */
async function referenciaOficial({ calle, num, m2, precio, tipo } = {}, opts = {}) {
  const baseUrl = opts.baseUrl || process.env.MOTOR_INMOBILIARIO_URL || '';
  if (!baseUrl) return { disponible: false };
  const base = baseUrl.replace(/\/+$/, '');
  const m2n = Number(m2) || 90;
  const t = tipo === 'casa' ? 'casa' : 'piso';
  const o = { disponible: true, ok: false, direccion: null, valor_estimado: null, motivo_sin_cifra: null, confianza: null, referencias: [], ambito_fallback: false, error: null };

  try {
    const calleTxt = String(calle || '').trim();
    if (calleTxt) {
      const dir = [calleTxt, String(num || '').trim()].filter(Boolean).join(' ') + ', Valencia';
      const q = new URLSearchParams({ pais: 'ES', direccion: dir, tipo: t, m2: String(m2n) });
      if (precio) q.set('precio_anunciado', String(Math.round(precio)));
      const { status, body } = await pedirJson(`${base}/v1/valorar?${q.toString()}`, opts);
      if (status === 200 && body && Array.isArray(body.referencias) && body.referencias.length) {
        o.ok = true;
        o.direccion = (body.direccion && body.direccion.etiqueta) || dir;
        o.valor_estimado = body.valor_estimado != null ? body.valor_estimado : null;
        o.motivo_sin_cifra = body.motivo_sin_cifra || null;
        o.confianza = body.confianza || null;
        o.referencias = refsDesdeValorar(body);
        return o;
      }
      // Dirección no encontrada (404) o sin referencias: se cae al municipio.
    }

    const z = await zonaMunicipio(MUNICIPIO_VALENCIA, base, opts);
    if (z) {
      o.ok = true;
      o.ambito_fallback = true;
      o.motivo_sin_cifra = 'España: sin ventas sueltas abiertas, solo referencias oficiales por zona';
      o.confianza = { nivel: 'baja', motivo: 'media de todo el municipio; no tiene en cuenta el barrio ni el estado de la vivienda' };
      o.referencias = [{
        fuente: z.titulo,
        ambito: `municipio (${z.nombre})`,
        que_es: 'valor tasado medio de vivienda libre del municipio',
        eur_m2: z.eur_m2,
        valor: z.eur_m2 != null ? Math.round(z.eur_m2 * m2n) : null,
        periodo: z.periodo,
        descargado: z.descargado,
        diferencia_pct: (precio && z.eur_m2) ? Math.round((precio / (z.eur_m2 * m2n) - 1) * 1000) / 10 : null,
      }];
      return o;
    }

    o.error = 'no_contesto';
    return o;
  } catch (e) {
    o.error = 'no_contesto';
    return o;
  }
}

module.exports = { referenciaOficial, _zonaCache: zonaCache, MUNICIPIO_VALENCIA };
