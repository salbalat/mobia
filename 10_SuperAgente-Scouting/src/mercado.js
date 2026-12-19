/*
 * El eje del detector: PRECIO DE MERCADO frente a PRECIO DE VENTA.
 *
 * Lo que vale (mercado) se estima con los comparables observados hoy en su zona.
 * Lo que piden (venta) lo dice el anuncio. La diferencia entre ambos, en euros y en
 * porcentaje, ES la oportunidad. Todo lo demás —margen de obra, rentabilidad de
 * alquiler, prisa del vendedor— matiza esa cifra, no la sustituye.
 *
 * Comprobado el 2026-09-20 sobre 94 anuncios de Valencia: la correlación entre
 * superficie y €/m² es -0,004, o sea ninguna. Por eso NO se ajusta por tamaño:
 * comparar un 70 m² con la mediana de su zona es legítimo.
 *
 * Sí se ajusta por estado cuando el anuncio lo declara, porque ahí sí hay efecto
 * medido (prima de reformado ≈ ×1,09).
 */

/**
 * Precio de mercado de un inmueble concreto.
 *
 * @param {object} indice   salida de comparables.construir(..., 'venta')
 * @param {object} op       la oportunidad
 * @returns {{precio:number|null, ppm:number|null, fiable:boolean, metodo:string|null, nota:string}}
 */
function precioMercado(indice, op, referencia) {
  const m2 = op.m2 ?? op.m2_catastro ?? null;
  if (!m2) return { precio: null, ppm: null, fiable: false, metodo: null, nota: 'Sin m².' };
  if (!referencia?.fiable) {
    return { precio: null, ppm: null, fiable: false, metodo: null, nota: referencia?.nota || 'Sin comparables de zona.' };
  }

  let ppm = referencia.ppm;
  let metodo = 'mediana_zona';
  const notas = [`Mediana de «${referencia.zona}»: ${referencia.ppm} €/m² (${referencia.n} comparables)`];

  // Ajuste por estado, solo si el anuncio lo declara y hay prima medida.
  const prima = indice?.prima_reformado;
  if (prima && op.estado === 'reformado') {
    ppm = Math.round(ppm * prima);
    metodo = 'mediana_zona_reformado';
    notas.push(`ajustada ×${prima} por estar reformado`);
  } else if (prima && op.estado === 'a_reformar') {
    ppm = Math.round(ppm / prima);
    metodo = 'mediana_zona_a_reformar';
    notas.push(`ajustada ÷${prima} por necesitar reforma`);
  }

  return {
    precio: Math.round(ppm * m2),
    ppm,
    m2,
    fiable: true,
    metodo,
    rango: referencia.p25 && referencia.p75
      ? { min: Math.round(referencia.p25 * m2), max: Math.round(referencia.p75 * m2) }
      : null,
    nota: notas.join(', ') + '.',
  };
}

/**
 * El diferencial: cuánto se separa lo que piden de lo que vale.
 * Positivo = piden MENOS que el mercado (oportunidad).
 */
function diferencial(op, mercado) {
  if (!mercado?.fiable || op.precio_pedido == null) {
    return { euros: null, pct: null, hay: false, nota: mercado?.nota || 'Sin precio pedido.' };
  }
  const euros = mercado.precio - op.precio_pedido;
  const pct = euros / mercado.precio;

  // Dentro del rango intercuartílico de la zona no se llama oportunidad a nada:
  // es dispersión normal del mercado, no un chollo.
  const dentroDelRango = mercado.rango
    && op.precio_pedido >= mercado.rango.min
    && op.precio_pedido <= mercado.rango.max;

  return {
    euros: Math.round(euros),
    pct: Math.round(pct * 1000) / 10,
    hay: euros > 0,
    dentro_del_rango: Boolean(dentroDelRango),
    nota: euros > 0
      ? `Piden ${Math.round(pct * 1000) / 10}% por debajo del mercado de su zona `
        + `(${Math.round(euros).toLocaleString('es-ES')} € de diferencia).`
      : `Piden ${Math.round(-pct * 1000) / 10}% por encima del mercado de su zona.`,
  };
}

/**
 * Puntuación de oportunidad, 0-100, SOLO sobre el diferencial.
 * 0% de diferencia → 0. Un 25% por debajo del mercado → 100.
 * Si el precio cae dentro del rango normal de la zona, se recorta: no es un chollo,
 * es el mercado.
 */
function puntuar(dif) {
  if (dif.pct == null) return null;
  if (dif.pct <= 0) return 0;
  let s = Math.min(100, Math.round((dif.pct / 25) * 100));
  if (dif.dentro_del_rango) s = Math.round(s * 0.5);
  return s;
}

/*
 * Marcas que explican por sí solas por qué algo está barato. Un inmueble con
 * cualquiera de ellas NUNCA se presenta como oportunidad limpia, por grande que
 * sea el descuento: la razón va delante del número.
 *
 * El 2026-09-20 un piso titulado «OPORTUNIDAD INVERSION INMOBILIARIA NUDA
 * PROPIEDAD» salió clasificado en verde. De ahí esta lista.
 */
const MARCAS_CON_MOTIVO = ['nuda_propiedad', 'ocupado', 'alquilado_con_inquilinos',
  'proindiviso', 'subasta', 'embargo', 'obra_parada'];

/** ¿El anuncio trae alguna marca que explica el descuento? */
function conMotivo(op) {
  return (op?.marcas_portal || []).filter((m) => MARCAS_CON_MOTIVO.includes(m));
}

/**
 * Clasificación legible para el agente.
 * Pásale la oportunidad para que las marcas cuenten; sin ella solo mira el %.
 */
function clasificar(dif, op) {
  if (dif.pct == null) return 'sin_datos';
  // Con motivo conocido, el descuento no es una oportunidad: es una condición.
  if (op && conMotivo(op).length && dif.pct >= 7) return 'revisar_ya';
  if (dif.pct >= 25) return 'revisar_ya';     // tan barato que o es un error o tiene motivo
  if (dif.pct >= 15) return 'oportunidad';
  if (dif.pct >= 7) return 'a_vigilar';
  if (dif.pct > -7) return 'precio_de_mercado';
  return 'caro';
}

module.exports = { precioMercado, diferencial, puntuar, clasificar, conMotivo, MARCAS_CON_MOTIVO };
