/*
 * Comparables OBSERVADOS: el €/m² real de cada zona, calculado con los anuncios que
 * acabamos de rastrear hoy. Sustituye a la tabla fija de 14 barrios del AVM, que
 * solo cubría 2 de 91 anuncios y caía a un valor por defecto sin avisar.
 *
 * Reglas:
 *   - Una zona solo tiene mediana si hay muestra suficiente (MIN_MUESTRA). Con uno
 *     o dos anuncios no se dice «el barrio vale X»; se dice que no hay muestra.
 *   - Se usa MEDIANA, no media: cuatro áticos de lujo no deben mover la zona.
 *   - Se recortan los €/m² imposibles antes de calcular nada.
 *   - Nunca se mezcla venta con alquiler, ni capital con provincia.
 */

const MIN_MUESTRA = Number(process.env.SCOUT_MIN_MUESTRA || 3);
const PPM_MIN = Number(process.env.SCOUT_PPM_MIN || 500);
const PPM_MAX = Number(process.env.SCOUT_PPM_MAX || 12000);

const mediana = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

const percentil = (a, p) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};

/** Normaliza el nombre de zona: los portales mezclan mayúsculas, acentos y guiones. */
const claveZona = (z) => String(z || '')
  .toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').trim() || null;

/**
 * Construye el índice de comparables a partir de una tanda de anuncios.
 *
 * @param {Array} anuncios   oportunidades ya parseadas
 * @param {'venta'|'alquiler'} tipo
 */
function construir(anuncios, tipo = 'venta') {
  const validos = anuncios
    .filter((o) => o.precio_pedido > 0 && o.m2 > 0)
    .map((o) => ({ ...o, ppm: o.precio_pedido / o.m2, zona: claveZona(o.barrio) }))
    // En alquiler el €/m² es mensual: otro rango completamente distinto.
    .filter((o) => (tipo === 'venta'
      ? o.ppm >= PPM_MIN && o.ppm <= PPM_MAX
      : o.ppm >= 3 && o.ppm <= 60));

  const porZona = new Map();
  for (const o of validos) {
    if (!o.zona) continue;
    if (!porZona.has(o.zona)) porZona.set(o.zona, []);
    porZona.get(o.zona).push(Math.round(o.ppm));
  }

  const zonas = {};
  for (const [z, v] of porZona) {
    zonas[z] = {
      n: v.length,
      // Con poca muestra NO damos cifra: el hueco honesto vale más que un número malo.
      mediana: v.length >= MIN_MUESTRA ? mediana(v) : null,
      p25: v.length >= MIN_MUESTRA ? percentil(v, 25) : null,
      p75: v.length >= MIN_MUESTRA ? percentil(v, 75) : null,
      suficiente: v.length >= MIN_MUESTRA,
    };
  }

  const todos = validos.map((o) => Math.round(o.ppm));

  // Segmentación por estado. Solo el lado REFORMADO es fiable: los anuncios dicen
  // «reformado» a menudo y «a reformar» casi nunca (ver src/fuentes/portales.js),
  // así que `a_reformar` queda casi siempre sin muestra. Es el segmento reformado
  // el que necesita el modelo de margen, para saber a cuánto se vende tras la obra.
  const porEstado = {};
  for (const e of ['reformado', 'buen_estado', 'a_reformar']) {
    const v = validos.filter((o) => o.estado === e).map((o) => Math.round(o.ppm));
    porEstado[e] = {
      n: v.length,
      mediana: v.length >= MIN_MUESTRA ? mediana(v) : null,
      suficiente: v.length >= MIN_MUESTRA,
    };
  }

  // Cuánto más caro es lo reformado que el conjunto. Medido, no supuesto.
  const medGlobal = mediana(todos);
  const prima = porEstado.reformado.suficiente && medGlobal
    ? Math.round((porEstado.reformado.mediana / medGlobal) * 1000) / 1000
    : null;

  return {
    tipo,
    calculado_en: new Date().toISOString(),
    n_total: validos.length,
    n_descartados: anuncios.length - validos.length,
    n_con_estado: validos.filter((o) => o.estado).length,
    global: {
      n: todos.length,
      mediana: medGlobal,
      p25: percentil(todos, 25),
      p75: percentil(todos, 75),
    },
    zonas,
    estados: porEstado,
    prima_reformado: prima,
    min_muestra: MIN_MUESTRA,
  };
}

/**
 * €/m² al que se vende un piso YA REFORMADO en esa zona: el valor de salida que
 * necesita el modelo de margen.
 *
 * Tres escalones, y siempre se dice cuál se ha usado:
 *   1. mediana de los reformados de la zona, si hay muestra;
 *   2. mediana de la zona × la prima de reformado medida en la ciudad;
 *   3. nada — sin referencia de zona no se inventa un valor de salida.
 */
function valorSalida(indice, barrio) {
  const z = claveZona(barrio);
  const zona = z ? indice.zonas[z] : null;

  if (!zona?.suficiente) {
    return {
      ppm: null, fiable: false, metodo: null,
      nota: zona
        ? `Solo ${zona.n} anuncio(s) en «${z}»; hacen falta ${indice.min_muestra}.`
        : (z ? `Zona «${z}» sin anuncios en la tanda.` : 'El anuncio no trae zona.'),
    };
  }

  if (indice.prima_reformado) {
    return {
      ppm: Math.round(zona.mediana * indice.prima_reformado),
      fiable: true,
      metodo: 'zona_x_prima',
      prima: indice.prima_reformado,
      n_zona: zona.n,
      n_reformados: indice.estados.reformado.n,
      nota: `Mediana de «${z}» (${zona.mediana} €/m², n=${zona.n}) ajustada por la prima `
          + `de reformado medida en la ciudad (×${indice.prima_reformado}, `
          + `${indice.estados.reformado.n} reformados).`,
    };
  }

  return {
    ppm: zona.mediana, fiable: false, metodo: 'zona_sin_ajuste', n_zona: zona.n,
    nota: `Mediana de «${z}» sin separar reformados (no hay muestra de reformados). `
        + 'Infraestima el valor tras obra.',
  };
}

/**
 * €/m² de referencia para una zona concreta.
 * Devuelve SIEMPRE de dónde sale el número y con cuánta muestra, para que quien
 * lo use sepa si puede fiarse. Si la zona no tiene muestra, no cae al global en
 * silencio: lo dice.
 */
function referencia(indice, barrio) {
  const z = claveZona(barrio);
  const zona = z ? indice.zonas[z] : null;

  if (zona?.suficiente) {
    return {
      ppm: zona.mediana, p25: zona.p25, p75: zona.p75, n: zona.n,
      ambito: 'zona', zona: z, fiable: true,
      nota: `Mediana de ${zona.n} anuncios de «${z}» observados hoy.`,
    };
  }
  if (zona) {
    return {
      ppm: null, n: zona.n, ambito: 'zona', zona: z, fiable: false,
      nota: `Solo ${zona.n} anuncio(s) en «${z}»; hacen falta ${indice.min_muestra}. Sin referencia de zona.`,
    };
  }
  return {
    ppm: null, n: 0, ambito: null, zona: z, fiable: false,
    nota: z ? `Zona «${z}» sin anuncios en la tanda.` : 'El anuncio no trae zona.',
  };
}

module.exports = { construir, referencia, valorSalida, claveZona, mediana, percentil, MIN_MUESTRA };
