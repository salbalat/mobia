/*
 * Los seis modelos de oportunidad del superagente.
 * Cada uno mira unas pocas features y devuelve un score 0-100 + una banda.
 *
 * Regla del contrato: si faltan las features que necesita, el modelo NO puntúa.
 * Devuelve has_data:false y explica qué le falta. Nunca rellena huecos a ojo.
 */
const VERSION = '1.0.0';

const banda = (s) => (s == null ? null : s >= 70 ? 'alta' : s >= 40 ? 'media' : 'baja');
const pct = (n) => Math.round(n * 10) / 10;

/** Recorta a 0-100. */
const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));

/** Devuelve el resultado «sin datos» de un modelo, diciendo qué falta. */
const sinDatos = (slug, es, faltan) => ({
  slug, es, score: null, band: null, has_data: false,
  finding: `Sin datos: falta ${faltan.join(', ')}.`,
  inputs_used: {}, warnings: [], version: VERSION,
});

/* ------------------------------------------------------------------ */

/** Precio pedido por debajo del AVM de la zona. Cuanto más por debajo, más oportunidad. */
function precioBajoMercado(f) {
  const faltan = [];
  if (f.precio_pedido == null) faltan.push('precio pedido');
  if (f.avm_estimado == null) faltan.push('valoración AVM');
  if (faltan.length) return sinDatos('precio_bajo_mercado', 'Precio bajo mercado', faltan);

  const desvio = (f.avm_estimado - f.precio_pedido) / f.avm_estimado; // >0 = pedido por debajo
  // 0% de descuento → 0 puntos; 20% o más por debajo → 100 puntos.
  const score = clamp((desvio / 0.20) * 100);
  const warnings = [];
  if (desvio > 0.35) warnings.push('Descuento muy alto: comprobar cargas, ocupación o estado antes de mover nada.');

  return {
    slug: 'precio_bajo_mercado', es: 'Precio bajo mercado',
    score, band: banda(score), has_data: true,
    finding: desvio > 0
      ? `Pide un ${pct(desvio * 100)}% por debajo del AVM (${f.precio_pedido.toLocaleString('es-ES')} € vs ${Math.round(f.avm_estimado).toLocaleString('es-ES')} €).`
      : `Pide un ${pct(-desvio * 100)}% por encima del AVM. No es oportunidad de precio.`,
    inputs_used: { precio_pedido: f.precio_pedido, avm_estimado: f.avm_estimado },
    warnings, version: VERSION,
  };
}

/** Lo vende el propietario directamente ⇒ es captable como encargo. */
function particularSinAgencia(f) {
  if (!f.anunciante || f.anunciante === 'desconocido') {
    return sinDatos('particular_sin_agencia', 'Particular sin agencia', ['tipo de anunciante']);
  }
  const es_particular = f.anunciante === 'particular';
  const score = es_particular ? 85 : 0;
  return {
    slug: 'particular_sin_agencia', es: 'Particular sin agencia',
    score, band: banda(score), has_data: true,
    finding: es_particular
      ? 'Lo vende el propietario directamente: captable como encargo.'
      : 'Ya lo lleva una agencia. No es captación directa.',
    inputs_used: { anunciante: f.anunciante },
    warnings: es_particular ? ['Contacto solo por un agente humano y con base legal (RGPD).'] : [],
    version: VERSION,
  };
}

/** Lleva mucho tiempo publicado ⇒ el propietario se vuelve receptivo. */
function tiempoEnMercado(f) {
  if (f.dias_en_mercado == null) {
    return sinDatos('tiempo_en_mercado', 'Tiempo en mercado', ['días en mercado (hay que haberlo visto antes)']);
  }
  const d = f.dias_en_mercado;
  // 0 días → 0; 180 días o más → 100.
  const score = clamp((d / 180) * 100);
  return {
    slug: 'tiempo_en_mercado', es: 'Tiempo en mercado',
    score, band: banda(score), has_data: true,
    finding: `Lleva ${d} días publicado.` + (d >= 120 ? ' Propietario probablemente receptivo a revisar precio.' : ''),
    inputs_used: { dias_en_mercado: d },
    warnings: [], version: VERSION,
  };
}

/** Ha bajado el precio ⇒ hay urgencia o el precio inicial era irreal. */
function bajadaDePrecio(f) {
  const faltan = [];
  if (f.precio_inicial == null) faltan.push('precio inicial');
  if (f.precio_pedido == null) faltan.push('precio actual');
  if (faltan.length) return sinDatos('bajada_de_precio', 'Bajada de precio', faltan);

  const caida = (f.precio_inicial - f.precio_pedido) / f.precio_inicial;
  if (caida <= 0) {
    return {
      slug: 'bajada_de_precio', es: 'Bajada de precio',
      score: 0, band: 'baja', has_data: true,
      finding: 'No ha bajado de precio desde que se publicó.',
      inputs_used: { precio_inicial: f.precio_inicial, precio_pedido: f.precio_pedido },
      warnings: [], version: VERSION,
    };
  }
  // 15% de caída acumulada → 100 puntos.
  const score = clamp((caida / 0.15) * 100);
  const n = f.bajadas_de_precio ?? null;
  return {
    slug: 'bajada_de_precio', es: 'Bajada de precio',
    score, band: banda(score), has_data: true,
    finding: `Ha bajado un ${pct(caida * 100)}%${n ? ` en ${n} ajuste(s)` : ''}. Señal de urgencia.`,
    inputs_used: { precio_inicial: f.precio_inicial, precio_pedido: f.precio_pedido, bajadas: n },
    warnings: [], version: VERSION,
  };
}

/** Se ha vuelto a publicar ⇒ encargo anterior caducado o agencia fallida. */
function republicacion(f) {
  if (f.republicaciones == null) {
    return sinDatos('republicacion', 'Republicación', ['histórico de republicaciones']);
  }
  const r = f.republicaciones;
  const score = clamp(r * 40); // 1 republicación → 40; 2 → 80; 3+ → 100
  return {
    slug: 'republicacion', es: 'Republicación',
    score, band: banda(score), has_data: true,
    finding: r === 0
      ? 'Primera publicación observada.'
      : `Republicado ${r} vez/veces: el encargo anterior no funcionó. Momento bueno para ofrecer alternativa.`,
    inputs_used: { republicaciones: r },
    warnings: [], version: VERSION,
  };
}

/**
 * Encaja con una demanda viva de la cartera.
 * `f.demandas` son las demandas reales del CRM; sin CRM conectado no hay nada que casar.
 */
function casacionDemanda(f) {
  if (!Array.isArray(f.demandas)) {
    return sinDatos('casacion_demanda', 'Casación con demanda', ['demandas de la cartera (Inmovilla)']);
  }
  if (!f.demandas.length) {
    return {
      slug: 'casacion_demanda', es: 'Casación con demanda',
      score: 0, band: 'baja', has_data: true,
      finding: 'No hay demandas vivas en la cartera con las que casar.',
      inputs_used: { demandas: 0 }, warnings: [], version: VERSION,
    };
  }

  const encajes = f.demandas.filter((d) => {
    const zonaOk = !d.zona || d.zona === f.barrio || d.zona === f.municipio;
    const precioOk = f.precio_pedido == null || (
      (d.precio_min == null || f.precio_pedido >= d.precio_min) &&
      (d.precio_max == null || f.precio_pedido <= d.precio_max)
    );
    const m2Ok = d.m2_min == null || (f.m2_anunciados != null && f.m2_anunciados >= d.m2_min);
    const habOk = d.hab_min == null || (f.habitaciones != null && f.habitaciones >= d.hab_min);
    return zonaOk && precioOk && m2Ok && habOk;
  });

  const score = clamp(encajes.length ? 60 + encajes.length * 15 : 0);
  return {
    slug: 'casacion_demanda', es: 'Casación con demanda',
    score, band: banda(score), has_data: true,
    finding: encajes.length
      ? `Encaja con ${encajes.length} demanda(s) viva(s) de la cartera.`
      : 'No encaja con ninguna demanda viva de la cartera.',
    inputs_used: { demandas_evaluadas: f.demandas.length, encajes: encajes.length },
    warnings: [], version: VERSION,
  };
}

/*
 * Modelos de CAPTACIÓN activos.
 *
 * Cuatro de los seis originales quedaron consolidados el 2026-09-20 en los modelos
 * de oportunidad (src/oportunidad.js), y se sacan de aquí para no contar la misma
 * señal dos veces en el score global:
 *   tiempoEnMercado, bajadaDePrecio, republicacion → dentro de «vendedor_con_prisa»
 *   precioBajoMercado (tabla fija del AVM)         → sustituido por «precio_bajo_zona»,
 *     que compara con la mediana real de su barrio en vez de una tabla de 14 barrios
 *     que solo cubría 2 de cada 91 anuncios.
 * El código se conserva y se exporta: sigue sirviendo suelto y para comparar.
 */
const MODELOS = [particularSinAgencia, casacionDemanda];

const CONSOLIDADOS = {
  tiempo_en_mercado: 'vendedor_con_prisa',
  bajada_de_precio: 'vendedor_con_prisa',
  republicacion: 'vendedor_con_prisa',
  precio_bajo_mercado: 'precio_bajo_zona',
};

/** Corre los modelos de captación. Ninguno puede tumbar al resto. */
function evaluar(features) {
  return MODELOS.map((m) => {
    try {
      return m(features);
    } catch (e) {
      return {
        slug: m.name, es: m.name, score: null, band: null, has_data: false,
        finding: `Error del modelo: ${String(e.message || e)}`,
        inputs_used: {}, warnings: ['excepción'], version: VERSION,
      };
    }
  });
}

/** Score global: media de los modelos que SÍ tienen datos. Sin datos ⇒ null, no 0. */
function scoreGlobal(subagents) {
  const conDatos = subagents.filter((s) => s.has_data && s.score != null);
  if (!conDatos.length) return { score: null, band: null, modelos_con_datos: 0 };
  const media = conDatos.reduce((a, s) => a + s.score, 0) / conDatos.length;
  return { score: Math.round(media), band: banda(media), modelos_con_datos: conDatos.length };
}

module.exports = {
  evaluar, scoreGlobal, VERSION, MODELOS, CONSOLIDADOS,
  // Consolidados en oportunidad.js, se conservan para uso suelto y comparación.
  precioBajoMercado, tiempoEnMercado, bajadaDePrecio, republicacion,
  particularSinAgencia, casacionDemanda,
};
