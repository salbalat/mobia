/*
 * Verticales del superagente: cada una agrupa los subagentes que la sostienen y
 * declara honestamente cuánta señal tiene. `coverage_pct` mide señales presentes,
 * NO probabilidad de cerrar la operación.
 */

const VERTICALES = [
  {
    slug: 'captacion_propietario',
    es: 'Captación del propietario',
    scope: 'Fichar al propietario para llevar la venta.',
    señales: ['anunciante', 'dias_en_mercado', 'republicaciones', 'precio_inicial'],
    subagentes: ['particular_sin_agencia', 'tiempo_en_mercado', 'republicacion', 'bajada_de_precio'],
  },
  {
    slug: 'inversion_compra',
    es: 'Oportunidad de compra',
    scope: 'Detectar compra por debajo de mercado para inversores.',
    señales: ['precio_pedido', 'avm_estimado', 'm2_catastro', 'anio_construccion'],
    subagentes: ['precio_bajo_mercado'],
  },
  {
    slug: 'casacion_demanda',
    es: 'Casación con demanda',
    scope: 'Casar el inmueble con demandas vivas de la cartera.',
    señales: ['precio_pedido', 'm2_anunciados', 'habitaciones', 'demandas'],
    subagentes: ['casacion_demanda'],
  },
  {
    slug: 'valoracion_avm',
    es: 'Valoración',
    scope: 'Estimar valor con el AVM del proyecto.',
    señales: ['m2_anunciados', 'barrio', 'anio_construccion'],
    subagentes: ['precio_bajo_mercado'],
  },
  {
    slug: 'legal_urbanistico',
    es: 'Legal y urbanístico',
    scope: 'Uso catastral, antigüedad y discrepancias de superficie.',
    señales: ['uso_catastral', 'anio_construccion', 'm2_catastro', 'm2_anunciados'],
    subagentes: [],
  },
  {
    slug: 'financiacion',
    es: 'Financiación',
    scope: 'Encaje del precio con la capacidad del comprador.',
    señales: ['precio_pedido'],
    subagentes: [],
  },
];

/** Conecta cada vertical con las señales realmente presentes. */
function conectar(features = {}, subagents = [], guardrail = { ok: true }) {
  const porSlug = new Map(subagents.map((s) => [s.slug, s]));

  return VERTICALES.map((v) => {
    const presentes = v.señales.filter((s) => features[s] != null &&
      !(Array.isArray(features[s]) && features[s].length === 0));
    const coverage = Math.round((presentes.length / v.señales.length) * 100);
    const apoyos = v.subagentes.map((s) => porSlug.get(s)).filter(Boolean);
    const conDatos = apoyos.filter((s) => s.has_data);

    let status;
    if (!guardrail.ok) status = 'guardrail_activo';
    else if (coverage === 0) status = 'pendiente_datos';
    else if (coverage === 100 && (!apoyos.length || conDatos.length === apoyos.length)) status = 'conectado';
    else status = 'parcial';

    const faltan = v.señales.filter((s) => !presentes.includes(s));
    return {
      slug: v.slug,
      es: v.es,
      scope: v.scope,
      status,
      coverage_pct: coverage,
      signals_present: presentes,
      sources: Object.fromEntries(presentes.map((s) => [s, features.__sources?.[s] || 'desconocida'])),
      backing_subagents: v.subagentes,
      finding: status === 'pendiente_datos'
        ? `Sin señal. Falta: ${faltan.join(', ')}.`
        : status === 'parcial'
          ? `${presentes.length}/${v.señales.length} señales. Falta: ${faltan.join(', ')}.`
          : status === 'guardrail_activo'
            ? 'Bloqueada por el guardrail legal.'
            : 'Todas las señales presentes.',
    };
  });
}

module.exports = { conectar, VERTICALES };
