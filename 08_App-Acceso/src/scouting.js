/*
 * Scouting — oportunidades detectadas por el módulo 10_SuperAgente-Scouting.
 *
 * Aquí NO se rastrea nada: el rastreo vive en 10_SuperAgente-Scouting y corre en el
 * servidor (respeta robots.txt, va a 1 petición cada 5 s y tarda minutos). Una
 * función serverless no es sitio para eso. El módulo deja un JSON y esta capa lo
 * sirve a la app.
 *
 *   10_SuperAgente-Scouting  →  node cli.js exportar  →  data/oportunidades.json  →  aquí
 *
 * Si el fichero no está, se devuelve estado honesto y la pantalla lo dice: no se
 * inventan oportunidades ni se deja la pantalla en blanco.
 */
const fs = require('node:fs');
const path = require('node:path');

const RUTA = process.env.SCOUTING_JSON
  || path.join(__dirname, '..', 'data', 'oportunidades.json');

/** Cuántos días puede tener el fichero antes de avisar de que está viejo. */
const CADUCIDAD_DIAS = Number(process.env.SCOUTING_CADUCIDAD_DIAS || 7);

/*
 * Nube de la UE (18-12-2026): en Vercel no hay ficheros del barrido; el servidor los sube a la
 * colección «scouting» (src/scouting-almacen.js) y aquí se traen una vez cada 30 s como mucho.
 */
const almacen = require('./scouting-almacen');
const NUBE = { at: 0, actual: null, nuevos: null, historial: null };
async function refrescar(forzar = false) {
  if (almacen.backend() !== 'nube-ue') return;
  if (!forzar && Date.now() - NUBE.at < 30000) return;
  const [actual, nuevos, historial] = await Promise.all(['actual', 'nuevos', 'historial'].map((n) => almacen.leer(n).catch(() => null)));
  Object.assign(NUBE, { at: Date.now(), actual, nuevos, historial });
}
const enNube = () => almacen.backend() === 'nube-ue';
/** Lee uno de los ficheros del barrido (o su copia en la nube). Lanza como readFileSync+JSON.parse. */
function leerJson(ruta, nombre) {
  if (enNube()) {
    if (!NUBE[nombre]) { const e = new Error('Todavía no hay ningún barrido en la nube.'); e.code = 'ENOENT'; throw e; }
    return NUBE[nombre];
  }
  return JSON.parse(fs.readFileSync(ruta, 'utf8'));
}

function leer() {
  try {
    const j = leerJson(RUTA, 'actual');
    if (!Array.isArray(j.oportunidades)) {
      return { ok: false, motivo: 'El fichero no trae la lista de oportunidades.', datos: null };
    }
    return { ok: true, datos: j };
  } catch (e) {
    return {
      ok: false,
      motivo: e.code === 'ENOENT'
        ? 'Todavía no se ha ejecutado ningún rastreo. Lánzalo con «node cli.js exportar» '
          + 'en 10_SuperAgente-Scouting y copia el JSON a data/oportunidades.json.'
        : `No se pudo leer el rastreo: ${e.message}`,
      datos: null,
    };
  }
}

const dias = (iso) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? Math.floor((Date.now() - t) / 86400000) : null;
};

/**
 * Lista de oportunidades para la app.
 *
 * @param {{ciudad?:string, zona?:string, clase?:string, min?:number, limite?:number}} filtros
 */
function listar(filtros = {}) {
  const r = leer();
  if (!r.ok) {
    return { status: 'sin_datos', nota: r.motivo, generado: null, antiguedad_dias: null, data: [] };
  }

  const j = r.datos;
  const edad = dias(j.generado);
  let v = j.oportunidades;

  if (filtros.ciudad) v = v.filter((o) => (o.ciudad || ciudadUnica(j)) === filtros.ciudad);
  if (filtros.zona) v = v.filter((o) => o.zona === filtros.zona);
  if (filtros.clase) v = v.filter((o) => o.clase === filtros.clase);
  if (filtros.min != null) v = v.filter((o) => o.diferencia_pct >= filtros.min);

  // Los que no tienen comparables en su barrio (diferencia desconocida) van al final, no en medio.
  v = [...v].sort((a, b) => (b.diferencia_pct ?? -1e9) - (a.diferencia_pct ?? -1e9));
  if (filtros.limite) v = v.slice(0, filtros.limite);

  return {
    status: 'ok',
    generado: j.generado,
    antiguedad_dias: edad,
    // La pantalla debe poder avisar de que está mirando datos viejos.
    caducado: edad != null && edad > CADUCIDAD_DIAS,
    universo: j.universo,
    mediana_m2: j.mediana_ciudad_m2,
    prima_reformado: j.prima_reformado,
    umbral_pct: j.umbral_pct,
    modo: j.modo || 'umbral',
    total: j.oportunidades.length,
    zonas: [...new Set(j.oportunidades.map((o) => o.zona))].sort(),
    // Barridos de antes del 18-12 no traen ciudad: eran todos de Valencia capital.
    ciudades: conProvincia(j.ciudades || [{ nombre: ciudadUnica(j), universo: j.universo, mediana_m2: j.mediana_ciudad_m2 }]),
    data: v,
    aviso: 'Precio de oferta contra precio de oferta: cada inmueble se compara con la '
         + 'mediana de €/m² de los anuncios vivos en su mismo barrio. No es una tasación '
         + 'y no refleja precios de cierre.',
  };
}

/** Añade la provincia en castellano (la del catálogo de municipios) a cada ciudad del barrido. */
function conProvincia(lista) {
  const municipios = require('./municipios');
  return lista.map((c) => {
    const m = c.ine ? municipios.porIne(c.ine) : null;
    return { ...c, provincia_castellano: m ? m.provincia_castellano : (c.provincia || null) };
  });
}

/** Ciudad de un barrido antiguo (sin el campo «ciudad»): siempre fue Valencia capital. */
function ciudadUnica(j) { return j.ciudades?.length === 1 ? j.ciudades[0].nombre : 'Valencia'; }

/** Qué ciudades trae el barrido que se está enseñando (para la pantalla de elegir ciudades). */
function ciudadesDelBarrido() {
  const r = leer();
  if (!r.ok) return { status: 'sin_datos', generado: null, ciudades: [] };
  const j = r.datos;
  return { status: 'ok', generado: j.generado,
    ciudades: conProvincia(j.ciudades || [{ nombre: ciudadUnica(j), universo: j.universo, mediana_m2: j.mediana_ciudad_m2 }]) };
}

/** Resumen corto para una tarjeta del panel, sin cargar la lista entera. */
function resumen() {
  const l = listar();
  if (l.status !== 'ok') return { status: l.status, nota: l.nota };
  const porClase = {};
  for (const o of l.data) porClase[o.clase] = (porClase[o.clase] || 0) + 1;
  return {
    status: 'ok',
    total: l.total,
    universo: l.universo,
    generado: l.generado,
    antiguedad_dias: l.antiguedad_dias,
    caducado: l.caducado,
    por_clase: porClase,
    ahorro_total: l.data.reduce((a, o) => a + (o.ahorro_eur || 0), 0),
  };
}

/**
 * Particulares nuevos del último barrido (los deja 10_SuperAgente-Scouting/alertas-diarias.js).
 * Solo vale si corresponde al MISMO barrido que se está enseñando; si no, no se marca nada.
 */
const RUTA_NUEVOS = process.env.SCOUTING_NUEVOS_JSON || path.join(path.dirname(RUTA), 'nuevos-actual.json');
function nuevos() {
  const r = leer();
  let n;
  try { n = leerJson(RUTA_NUEVOS, 'nuevos'); } catch { return { status: 'sin_datos', urls: [] }; }
  if (!r.ok || n.barrido_generado !== r.datos.generado) return { status: 'otro_barrido', urls: [] };
  return { status: 'ok', urls: n.nuevos || [], n_nuevos: n.n_nuevos || 0, total_particulares: n.total_particulares,
    anterior_generado: n.anterior_generado, nota: n.nota || null };
}

/**
 * Historial de precio y posibles repetidos del barrido actual (10_SuperAgente-Scouting/historial.js).
 * Solo vale si corresponde al MISMO barrido que se está enseñando.
 */
const RUTA_HISTORIAL = process.env.SCOUTING_HISTORIAL_JSON || path.join(path.dirname(RUTA), 'historial-actual.json');
function historial() {
  const r = leer();
  let h;
  try { h = leerJson(RUTA_HISTORIAL, 'historial'); } catch { return { status: 'sin_datos', por_url: {}, repetidos: {} }; }
  if (!r.ok || h.barrido_generado !== r.datos.generado) return { status: 'otro_barrido', por_url: {}, repetidos: {} };
  return { status: 'ok', barridos_usados: h.barridos_usados, regla_repetidos: h.regla_repetidos, por_url: h.por_url || {}, repetidos: h.repetidos || {} };
}

module.exports = { listar, resumen, nuevos, historial, ciudadesDelBarrido, refrescar, RUTA, RUTA_NUEVOS, RUTA_HISTORIAL, CADUCIDAD_DIAS };
