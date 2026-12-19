/*
 * Los cuatro modelos de OPORTUNIDAD.
 *
 * Salvador corrigió el 2026-09-20: «precio bajo» no es «precio oportunidad».
 * Barato puede serlo por buenas razones (ocupado, nuda propiedad, sexto sin
 * ascensor) y una oportunidad puede no ser barata: lo es porque hay recorrido.
 * Y pidió las cuatro lecturas, no una.
 *
 *   margen_reventa          precio máximo de entrada para que la operación deje margen
 *   rentabilidad_alquiler   precio al que el alquiler de la zona da la rentabilidad buscada
 *   vendedor_con_prisa      la oportunidad está en quién vende, no en lo que pide
 *   precio_bajo_zona        por debajo de la mediana de SU barrio, no de la ciudad
 *
 * Todos comparten la regla del contrato: sin datos no se puntúa. Ninguno rellena
 * huecos, y cada uno dice con cuánta muestra ha trabajado.
 */
const comparables = require('./comparables');

const VERSION = '1.0.0';

/* --- Parámetros del negocio. Se ajustan con el cliente, no se adivinan. --- */
const P = {
  // Coste de reforma integral, €/m². Por defecto un rango medio de Valencia.
  reforma_ppm: Number(process.env.SCOUT_REFORMA_PPM || 700),
  // Impuestos y gastos de COMPRA sobre el precio (ITP C.Valenciana 10% + notaría,
  // registro y gestoría ~2%).
  gastos_compra_pct: Number(process.env.SCOUT_GASTOS_COMPRA || 0.12),
  // Gastos de VENTA sobre el precio de salida (comisión, plusvalía, certificados).
  gastos_venta_pct: Number(process.env.SCOUT_GASTOS_VENTA || 0.05),
  // Margen neto que se quiere sacar sobre la inversión total.
  margen_objetivo: Number(process.env.SCOUT_MARGEN || 0.20),
  // Rentabilidad bruta anual buscada en alquiler.
  rentabilidad_objetivo: Number(process.env.SCOUT_RENTABILIDAD || 0.06),
};

const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));
const banda = (s) => (s == null ? null : s >= 70 ? 'alta' : s >= 40 ? 'media' : 'baja');
const eur = (n) => Math.round(n).toLocaleString('es-ES') + ' €';
const pct1 = (n) => `${Math.round(n * 1000) / 10}%`;

/**
 * Resultado «sin datos». `faltan` mezcla nombres de campo ("precio pedido") con
 * explicaciones ya redactadas ("Solo 1 anuncio en «malilla»…"), así que se
 * redactan aparte para no producir frases como "falta Zona X sin anuncios..".
 */
const sinDatos = (slug, es, faltan) => {
  const campos = faltan.filter((t) => !/[.:»]/.test(t));
  const notas = faltan.filter((t) => /[.:»]/.test(t)).map((t) => t.replace(/\.$/, ''));
  const partes = [];
  if (campos.length) partes.push(`falta ${campos.join(', ')}`);
  if (notas.length) partes.push(notas.join('; '));
  return {
    slug, es, score: null, band: null, has_data: false,
    finding: `Sin datos: ${partes.join('. ')}.`,
    inputs_used: {}, warnings: [], version: VERSION,
  };
};

/* ---------------------------------------------------------------- */

/**
 * MARGEN DE REVENTA — ¿a qué precio entra la operación?
 *
 *   valor tras reforma = m² × €/m² de la zona
 *   precio máximo = valor_salida × (1 − gastos_venta) − reforma
 *                   − margen×inversión, despejado sobre el precio de compra.
 *
 * Se resuelve el despeje en cerrado: si C es la compra, la inversión total es
 * C×(1+gastos_compra) + reforma, y queremos
 *   salida×(1−gastos_venta) − inversión ≥ margen × inversión
 * ⇒ inversión ≤ neto / (1+margen) ⇒ C ≤ (neto/(1+margen) − reforma)/(1+gastos_compra)
 */
function margenReventa(f, ctx) {
  const faltan = [];
  if (f.precio_pedido == null) faltan.push('precio pedido');
  if (f.m2_anunciados == null && f.m2_catastro == null) faltan.push('m²');
  // El valor de salida es el de un piso YA REFORMADO, no la mediana general de la
  // zona: si no se separan, se compara un piso a reformar con pisos ya reformados
  // y el modelo dice «no entra» a todo por construcción.
  const salidaRef = ctx?.salida;
  if (!salidaRef?.ppm) faltan.push(salidaRef?.nota || 'comparables de la zona');
  if (faltan.length) return sinDatos('margen_reventa', 'Margen de reventa', faltan);

  const m2 = f.m2_anunciados ?? f.m2_catastro;
  const salida = m2 * salidaRef.ppm;
  const reforma = m2 * P.reforma_ppm;
  const neto = salida * (1 - P.gastos_venta_pct);
  const maxInversion = neto / (1 + P.margen_objetivo);
  const precioMax = (maxInversion - reforma) / (1 + P.gastos_compra_pct);

  if (precioMax <= 0) {
    return {
      slug: 'margen_reventa', es: 'Margen de reventa',
      score: 0, band: 'baja', has_data: true,
      finding: `Ni gratis sale: solo la reforma (${eur(reforma)}) ya se come el margen `
             + `sobre un valor de salida de ${eur(salida)}.`,
      inputs_used: { m2, ppm_salida: salidaRef.ppm, metodo: salidaRef.metodo, reforma },
      warnings: [], version: VERSION,
    };
  }

  const holgura = (precioMax - f.precio_pedido) / precioMax; // >0 = entra con margen
  // Pedir justo el máximo → 50 puntos. Un 25% por debajo del máximo → 100.
  const score = clamp(50 + (holgura / 0.25) * 50);

  const inversion = f.precio_pedido * (1 + P.gastos_compra_pct) + reforma;
  const beneficio = neto - inversion;

  return {
    slug: 'margen_reventa', es: 'Margen de reventa',
    score, band: banda(score), has_data: true,
    finding: holgura > 0
      ? `Entra: precio máximo ${eur(precioMax)} y piden ${eur(f.precio_pedido)} `
        + `(${pct1(holgura)} de holgura). Reforma ${eur(reforma)}, salida ${eur(salida)}, `
        + `beneficio estimado ${eur(beneficio)} sobre ${eur(inversion)} invertidos.`
      : `No entra: el máximo para dejar ${pct1(P.margen_objetivo)} de margen es ${eur(precioMax)} `
        + `y piden ${eur(f.precio_pedido)} (${pct1(-holgura)} por encima).`,
    inputs_used: {
      m2, ppm_salida: salidaRef.ppm, metodo_salida: salidaRef.metodo,
      prima_reformado: salidaRef.prima ?? null,
      muestra_zona: salidaRef.n_zona ?? null, muestra_reformados: salidaRef.n_reformados ?? null,
      valor_salida: Math.round(salida), reforma: Math.round(reforma),
      precio_maximo: Math.round(precioMax), beneficio_estimado: Math.round(beneficio),
      parametros: P,
    },
    warnings: [
      `Valor de salida: ${salidaRef.nota}`,
      'Supone reforma integral y venta al €/m² de un piso reformado de la zona. No es una tasación.',
      // El estado del inmueble que se COMPRA sigue sin poder confirmarse: los anuncios
      // dicen «reformado» a menudo y «a reformar» casi nunca, así que no se puede
      // afirmar que este piso necesite obra. Se asume reforma integral, que es el
      // supuesto conservador.
      ...(f.estado === 'reformado'
        ? ['El anuncio dice que YA está reformado: si es cierto, no hay recorrido de obra '
         + 'y este cálculo no aplica.']
        : ['No consta el estado: se presupone reforma integral, que es el supuesto caro. '
         + 'Si está mejor de lo previsto, el margen real es mayor.']),
      ...(salidaRef.metodo === 'zona_sin_ajuste'
        ? ['Sin muestra de reformados: el valor de salida infraestima y el modelo sale pesimista.']
        : []),
      ...(f.m2_discrepancia_pct != null && Math.abs(f.m2_discrepancia_pct) > 10
        ? [`Los m² anunciados y los del Catastro difieren un ${f.m2_discrepancia_pct}%.`] : []),
    ],
    version: VERSION,
  };
}

/**
 * RENTABILIDAD POR ALQUILER — ¿a qué precio renta lo que quieres?
 * Necesita el índice de alquiler de la zona, que se rastrea igual que el de venta.
 */
function rentabilidadAlquiler(f, ctx) {
  const faltan = [];
  if (f.precio_pedido == null) faltan.push('precio pedido');
  if (f.m2_anunciados == null && f.m2_catastro == null) faltan.push('m²');
  const ref = ctx?.refAlquiler;
  if (!ref?.fiable) faltan.push(ref?.nota || 'comparables de alquiler de la zona');
  if (faltan.length) return sinDatos('rentabilidad_alquiler', 'Rentabilidad por alquiler', faltan);

  const m2 = f.m2_anunciados ?? f.m2_catastro;
  const rentaMes = m2 * ref.ppm;           // €/m²/mes de la zona
  const rentaAnual = rentaMes * 12;
  const bruta = rentaAnual / f.precio_pedido;
  const precioObjetivo = rentaAnual / P.rentabilidad_objetivo;

  // Alcanzar justo el objetivo → 60 puntos; doblarlo → 100.
  const score = clamp((bruta / P.rentabilidad_objetivo) * 60);

  return {
    slug: 'rentabilidad_alquiler', es: 'Rentabilidad por alquiler',
    score, band: banda(score), has_data: true,
    finding: `Alquiler estimado ${eur(rentaMes)}/mes (${ref.n} comparables). `
           + `Rentabilidad bruta ${pct1(bruta)} sobre ${eur(f.precio_pedido)}. `
           + (bruta >= P.rentabilidad_objetivo
             ? `Supera el ${pct1(P.rentabilidad_objetivo)} buscado.`
             : `Para llegar al ${pct1(P.rentabilidad_objetivo)} habría que comprar por ${eur(precioObjetivo)}.`),
    inputs_used: {
      m2, alquiler_ppm_mes: ref.ppm, muestra: ref.n,
      renta_mes: Math.round(rentaMes), rentabilidad_bruta: Math.round(bruta * 1000) / 1000,
      precio_objetivo: Math.round(precioObjetivo),
    },
    warnings: ['Rentabilidad BRUTA: no descuenta IBI, comunidad, seguro, derramas ni vacíos.'],
    version: VERSION,
  };
}

/**
 * VENDEDOR CON PRISA — la oportunidad está en quién vende.
 * El precio publicado es el punto de partida de la negociación, no el dato.
 */
function vendedorConPrisa(f) {
  const señales = [];
  let puntos = 0;
  let hayAlgo = false;

  if (f.dias_en_mercado != null) {
    hayAlgo = true;
    if (f.dias_en_mercado >= 365) { puntos += 35; señales.push(`${f.dias_en_mercado} días publicado (más de un año)`); }
    else if (f.dias_en_mercado >= 180) { puntos += 25; señales.push(`${f.dias_en_mercado} días publicado`); }
    else if (f.dias_en_mercado >= 90) { puntos += 15; señales.push(`${f.dias_en_mercado} días publicado`); }
  }

  if (f.precio_inicial != null && f.precio_pedido != null) {
    hayAlgo = true;
    const caida = (f.precio_inicial - f.precio_pedido) / f.precio_inicial;
    if (caida > 0) {
      puntos += Math.min(35, Math.round((caida / 0.15) * 35));
      señales.push(`ha bajado ${pct1(caida)} desde ${eur(f.precio_inicial)}`);
    }
  }

  if (f.republicaciones) { hayAlgo = true; puntos += Math.min(20, f.republicaciones * 20); señales.push(`republicado ${f.republicaciones} vez/veces`); }
  if (f.anunciante === 'particular') { hayAlgo = true; puntos += 20; señales.push('vende el propietario directamente'); }

  if (!hayAlgo) {
    return sinDatos('vendedor_con_prisa', 'Vendedor con prisa',
      ['días publicado, bajadas de precio, republicaciones o tipo de anunciante']);
  }

  const score = clamp(puntos);
  return {
    slug: 'vendedor_con_prisa', es: 'Vendedor con prisa',
    score, band: banda(score), has_data: true,
    finding: señales.length
      ? `${señales.join('; ')}. ${score >= 60 ? 'Hay margen para negociar.' : 'Señal floja.'}`
      : 'Ninguna señal de urgencia.',
    inputs_used: {
      dias_en_mercado: f.dias_en_mercado ?? null,
      precio_inicial: f.precio_inicial ?? null,
      republicaciones: f.republicaciones ?? null,
      anunciante: f.anunciante ?? null,
    },
    warnings: ['Que el vendedor tenga prisa no significa que vaya a aceptar una oferta baja.'],
    version: VERSION,
  };
}

/** PRECIO BAJO SU ZONA — contra la mediana de su barrio, nunca contra la de la ciudad. */
function precioBajoZona(f, ctx) {
  const faltan = [];
  if (f.precio_pedido == null) faltan.push('precio pedido');
  if (f.m2_anunciados == null && f.m2_catastro == null) faltan.push('m²');
  const ref = ctx?.refVenta;
  if (!ref?.fiable) faltan.push(ref?.nota || 'comparables de la zona');
  if (faltan.length) return sinDatos('precio_bajo_zona', 'Precio bajo su zona', faltan);

  const m2 = f.m2_anunciados ?? f.m2_catastro;
  const ppm = f.precio_pedido / m2;
  const desvio = (ref.ppm - ppm) / ref.ppm;          // >0 = más barato que su zona
  const score = clamp((desvio / 0.20) * 100);

  const warnings = [];
  if (desvio > 0.35) {
    warnings.push('Muy por debajo de su zona: mirar si está ocupado, es nuda propiedad, '
                + 'necesita reforma integral o tiene cargas. Barato suele tener motivo.');
  }
  if (ppm < ref.p25) warnings.push(`Por debajo del percentil 25 de la zona (${ref.p25} €/m²).`);

  return {
    slug: 'precio_bajo_zona', es: 'Precio bajo su zona',
    score, band: banda(score), has_data: true,
    finding: desvio > 0
      ? `${Math.round(ppm)} €/m² frente a ${ref.ppm} €/m² de «${ref.zona}»: ${pct1(desvio)} más barato `
        + `(${ref.n} comparables).`
      : `${Math.round(ppm)} €/m² frente a ${ref.ppm} €/m² de «${ref.zona}»: ${pct1(-desvio)} más caro.`,
    inputs_used: { ppm: Math.round(ppm), ppm_zona: ref.ppm, muestra: ref.n, zona: ref.zona },
    warnings, version: VERSION,
  };
}

const MODELOS = [margenReventa, rentabilidadAlquiler, vendedorConPrisa, precioBajoZona];

/** Corre los cuatro modelos. `ctx` lleva las referencias de venta y alquiler. */
function evaluar(features, ctx = {}) {
  return MODELOS.map((m) => {
    try { return m(features, ctx); }
    catch (e) {
      return {
        slug: m.name, es: m.name, score: null, band: null, has_data: false,
        finding: `Error del modelo: ${String(e.message || e)}`,
        inputs_used: {}, warnings: ['excepción'], version: VERSION,
      };
    }
  });
}

module.exports = { evaluar, P, VERSION, margenReventa, rentabilidadAlquiler, vendedorConPrisa, precioBajoZona };
