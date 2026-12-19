/*
 * Harness del superagente inmobiliario: corre todas las capas sobre UNA oportunidad
 * real y devuelve el shape del contrato
 * (docs/contracts/mediterra_scouting_harness.md).
 *
 * Regla que manda sobre todas: razonar SOLO con datos presentes. Si una fuente no
 * está, su bloque sale vacío pero presente, con su estado. Nunca se rellena a ojo.
 *
 * Reutiliza, sin duplicar, los módulos de la app en producción:
 *   - 08_App-Acceso/src/avm.js        → valoración
 *   - 08_App-Acceso/src/inmovilla.js  → CRM (sistema de registro)
 */
const path = require('node:path');
const catastro = require('./fuentes/catastro');
const subagentes = require('./subagentes');
const oportunidad = require('./oportunidad');
const comparables = require('./comparables');
const verticales = require('./verticales');
const cribadores = require('./cribadores');
const guardrail = require('./guardrail');
const sintesis = require('./sintesis');
const { Auditoria } = require('./auditoria');

const APP = path.resolve(__dirname, '..', '..', '08_App-Acceso', 'src');

/** Carga perezosa y defensiva de los módulos de la app: si no están, se marca y sigue. */
function cargar(nombre) {
  try {
    return { mod: require(path.join(APP, nombre)), error: null };
  } catch (e) {
    return { mod: null, error: String(e.message || e) };
  }
}

/* --------------------------- features --------------------------- */

const RANGOS = {
  precio_pedido: [10000, 10000000],
  m2_anunciados: [15, 2000],
  m2_catastro: [15, 2000],
  anio_construccion: [1800, new Date().getFullYear()],
  habitaciones: [0, 20],
};

/** Acepta un valor solo si es finito y cae en su rango plausible. Si no, null. */
function plausible(clave, valor) {
  if (valor == null) return null;
  const n = Number(valor);
  if (!Number.isFinite(n)) return null;
  const r = RANGOS[clave];
  if (r && (n < r[0] || n > r[1])) return null;
  return n;
}

/**
 * Construye `features` + `sources` a partir de la oportunidad, el Catastro,
 * el historial y el AVM. Cada feature recuerda de dónde vino.
 */
function construirFeatures(op, cat, hist, avm, demandas) {
  const f = {};
  const src = {};
  const set = (k, v, fuente) => { if (v != null) { f[k] = v; src[k] = fuente; } };

  set('precio_pedido', plausible('precio_pedido', op.precio_pedido), op.origen);
  set('m2_anunciados', plausible('m2_anunciados', op.m2), op.origen);
  set('habitaciones', plausible('habitaciones', op.habitaciones), op.origen);
  set('barrio', op.barrio || null, op.origen);
  set('municipio', op.municipio || null, op.origen);
  set('anunciante', op.anunciante && op.anunciante !== 'desconocido' ? op.anunciante : null, op.origen);

  if (cat?.datos) {
    set('m2_catastro', plausible('m2_catastro', cat.datos.m2_catastro), 'catastro');
    set('anio_construccion', plausible('anio_construccion', cat.datos.anio_construccion), 'catastro');
    set('uso_catastral', cat.datos.uso_catastral, 'catastro');
    set('planta', cat.datos.planta, 'catastro');
  }

  // m² anunciados vs catastro NO se mezclan: la diferencia es en sí misma una señal.
  if (f.m2_anunciados != null && f.m2_catastro != null) {
    const d = (f.m2_anunciados - f.m2_catastro) / f.m2_catastro;
    set('m2_discrepancia_pct', Math.round(d * 1000) / 10, 'derivada');
  }

  if (f.precio_pedido != null && f.m2_anunciados != null) {
    set('precio_m2', Math.round(f.precio_pedido / f.m2_anunciados), 'derivada');
  }

  // Nuestro histórico manda si lo tenemos; si no, valen los datos que el propio
  // anuncio publica (fotocasa da los días desde que se publicó, y fotocasa,
  // habitaclia y pisos.com dan la rebaja acumulada). Así los modelos funcionan
  // desde la primera pasada, sin esperar semanas a construir histórico propio.
  if (hist?.available) {
    set('dias_en_mercado', hist.dias_en_mercado, 'historial');
    set('precio_inicial', plausible('precio_pedido', hist.precio_inicial), 'historial');
    set('bajadas_de_precio', hist.bajadas?.length ?? null, 'historial');
    set('republicaciones', hist.republicaciones, 'historial');
  } else {
    set('dias_en_mercado', op.dias_en_mercado ?? null, op.origen);
    set('precio_inicial', plausible('precio_pedido', op.precio_inicial), op.origen);
    set('bajadas_de_precio', op.bajadas_de_precio ?? null, op.origen);
  }

  if (avm?.available) {
    set('avm_estimado', avm.estimado, 'avm');
    set('avm_ppm_zona', avm.base_zona, 'avm');
  }

  if (Array.isArray(demandas)) { f.demandas = demandas; src.demandas = 'inmovilla'; }

  Object.defineProperty(f, '__sources', { value: src, enumerable: false });
  return { features: f, sources: src };
}

/* --------------------------- AVM --------------------------- */

function calcularAvm(op, cat) {
  const { mod, error } = cargar('avm.js');
  if (!mod) {
    return { available: false, nota: `AVM no disponible: ${error}`, fuente: '08_App-Acceso/src/avm.js' };
  }
  const m2 = plausible('m2_anunciados', op.m2) ?? plausible('m2_catastro', cat?.datos?.m2_catastro);
  if (!op.barrio || m2 == null) {
    return {
      available: false,
      nota: `Faltan datos para valorar: ${!op.barrio ? 'barrio' : ''}${!op.barrio && m2 == null ? ' y ' : ''}${m2 == null ? 'm²' : ''}.`,
      fuente: '08_App-Acceso/src/avm.js',
    };
  }

  // El AVM cae a 2.500 €/m² por defecto cuando no conoce el barrio, sin avisar.
  // Eso devolvería una valoración inventada con pinta de buena, y el modelo de
  // «precio bajo mercado» la tomaría por cierta. Si el barrio no está tabulado,
  // NO valoramos: preferimos un hueco honesto a una cifra falsa.
  const tabulados = (mod.BARRIOS || []).map((b) => b.name);
  if (!tabulados.includes(op.barrio)) {
    return {
      available: false,
      fuente: '08_App-Acceso/src/avm.js',
      barrio_recibido: op.barrio,
      nota: `El barrio «${op.barrio}» no está en la tabla de €/m² del AVM `
          + `(${tabulados.length} barrios tabulados). No se valora: el AVM usaría `
          + 'su valor por defecto y daría una cifra sin fundamento. '
          + 'Para cubrirlo, añade el barrio a BARRIOS en 08_App-Acceso/src/avm.js.',
    };
  }
  try {
    const v = mod.valuation({ barrio: op.barrio, m2, estado: op.estado, planta: op.planta, hab: op.habitaciones });
    return {
      available: true,
      estimado: v.value, min: v.min, max: v.max, ppm: v.ppm, base_zona: v.base, factores: v.factors,
      fuente: '08_App-Acceso/src/avm.js',
      nota: 'Base €/m² por barrio del informe de mercado del proyecto. Es una referencia, '
          + 'no un comparable observado, y no es una tasación oficial.',
    };
  } catch (e) {
    return { available: false, nota: `Error del AVM: ${String(e.message || e)}`, fuente: '08_App-Acceso/src/avm.js' };
  }
}

/* --------------------------- historial --------------------------- */

/**
 * El historial solo existe si hemos visto antes el inmueble. No se estima.
 * `previos` son las observaciones guardadas de ese mismo id.
 */
function construirHistorial(op, previos = []) {
  if (!previos.length) {
    return {
      available: false, dias_en_mercado: null, precio_inicial: null, precio_actual: op.precio_pedido ?? null,
      variacion_pct: null, bajadas: [], republicaciones: 0,
      primera_vez_visto: null, ultima_vez_visto: null,
      nota: 'Primera vez que se ve este inmueble. El histórico se construye a partir de aquí.',
    };
  }
  const orden = [...previos].sort((a, b) => new Date(a.visto_en) - new Date(b.visto_en));
  const primera = orden[0];
  const precioInicial = primera.precio_pedido ?? null;
  const actual = op.precio_pedido ?? orden[orden.length - 1].precio_pedido ?? null;

  const bajadas = [];
  for (let i = 1; i < orden.length; i++) {
    const a = orden[i - 1].precio_pedido, b = orden[i].precio_pedido;
    if (a != null && b != null && b < a) bajadas.push({ de: a, a: b, en: orden[i].visto_en });
  }

  const dias = Math.round((Date.now() - new Date(primera.visto_en)) / 86400000);
  return {
    available: true,
    dias_en_mercado: Number.isFinite(dias) ? dias : null,
    precio_inicial: precioInicial,
    precio_actual: actual,
    variacion_pct: precioInicial && actual ? Math.round(((actual - precioInicial) / precioInicial) * 1000) / 10 : null,
    bajadas,
    republicaciones: previos.filter((p) => p.republicado).length,
    primera_vez_visto: primera.visto_en,
    ultima_vez_visto: orden[orden.length - 1].visto_en,
  };
}

/* --------------------------- harness --------------------------- */

/**
 * Corre el harness completo sobre una oportunidad.
 *
 * @param {object} op  oportunidad en la forma del contrato
 * @param {object} ctx {previos:[], demandas:[], vistos:Set, destino:'agente'|'publico'}
 * @returns {Promise<object>} shape raíz del contrato
 */
async function correr(op, ctx = {}) {
  const audit = new Auditoria();
  audit.anota('oportunidad.ingerida', { id: op.id, origen: op.origen });

  // 1. Guardrail PRIMERO: si la fuente no es legítima, no se toca nada más.
  const gr = guardrail.revisar(op, { destino: ctx.destino || 'agente' });
  audit.anota('guardrail.revisado', { ok: gr.ok, bloqueos: gr.bloqueos.length });

  // 2. Catastro (única fuente que funciona sin credenciales).
  let cat = { status: 'no_intentado', nota: 'guardrail bloqueó la oportunidad', datos: null };
  if (gr.ok) {
    cat = await catastro.enriquecer(op);
    audit.anota('catastro.consultado', { status: cat.status, nota: cat.nota });
  }

  // 3. Historial e AVM.
  const historial = construirHistorial(op, ctx.previos || []);
  audit.anota('historial.cargado', { available: historial.available });

  const avm = gr.ok ? calcularAvm(op, cat) : { available: false, nota: 'guardrail activo' };
  audit.anota('avm.calculado', { available: avm.available });

  // 4. Features con procedencia.
  const { features, sources } = construirFeatures(op, cat, historial, avm, ctx.demandas);

  // 5. Modelos. Dos ejes distintos que se evalúan juntos:
  //    captación (¿puedo llevar yo este encargo?) y oportunidad (¿sale la operación?).
  const refVenta = ctx.compVenta ? comparables.referencia(ctx.compVenta, op.barrio) : null;
  const refAlquiler = ctx.compAlquiler ? comparables.referencia(ctx.compAlquiler, op.barrio) : null;
  // El valor de salida va aparte: es el €/m² de un piso YA REFORMADO en esa zona,
  // no la mediana general. Sin esa distinción el margen sale pesimista por construcción.
  const salida = ctx.compVenta ? comparables.valorSalida(ctx.compVenta, op.barrio) : null;
  audit.anota('comparables.resueltos', {
    venta: refVenta?.fiable ? `${refVenta.ppm} €/m² (n=${refVenta.n})` : refVenta?.nota || 'sin índice',
    salida: salida?.ppm ? `${salida.ppm} €/m² por ${salida.metodo}` : salida?.nota || 'sin índice',
    alquiler: refAlquiler?.fiable ? `${refAlquiler.ppm} €/m²/mes (n=${refAlquiler.n})` : refAlquiler?.nota || 'sin índice',
  });

  const feats = { ...features, barrio: op.barrio, municipio: op.municipio, estado: op.estado ?? null };
  const subs = gr.ok
    ? [...subagentes.evaluar(feats), ...oportunidad.evaluar(feats, { refVenta, refAlquiler, salida })]
    : [];
  const global = subagentes.scoreGlobal(subs);
  audit.anota('subagents.evaluados', { n: subs.length, con_datos: global.modelos_con_datos, score: global.score });

  // 6. Verticales.
  const verts = verticales.conectar(features, subs, gr);
  audit.anota('verticales.conectados', { n: verts.length });

  // 7. Cribadores.
  const opConCatastro = { ...op, ref_catastral: op.ref_catastral || cat?.datos?.ref_catastral || null };
  const { cribadores: cribs, enruta: pasaCribas } = cribadores.aplicar(opConCatastro, features, ctx);
  // El guardrail manda sobre los cribadores: una fuente sin base legal NO se enruta
  // aunque pase todos los filtros de negocio.
  const enruta = gr.ok && pasaCribas;
  audit.anota('cribadores.aplicados', { enruta, guardrail_ok: gr.ok, fallan: cribs.filter((c) => !c.pasa).map((c) => c.slug) });

  // 8. Síntesis.
  const synthesis = gr.ok
    ? await sintesis.emitir(opConCatastro, subs, global)
    : { text: 'Oportunidad bloqueada por el guardrail legal.', model: 'reglas', source: 'deterministic' };
  audit.anota('synthesis.emitida', { source: synthesis.source });

  return {
    oportunidad: opConCatastro,
    features_count: Object.keys(features).length,
    features,
    sources,
    historial,
    senales_mercado: {
      ppm_zona: avm.available
        ? { valor: avm.base_zona, fuente: 'base €/m² por barrio (informe del proyecto)', n_comparables: 0,
            nota: 'Referencia de zona, no comparables observados.' }
        : { valor: null, fuente: null, n_comparables: 0, nota: avm.nota },
      comparables: [],
      nota: 'Los comparables reales requieren el histórico de operaciones de Inmovilla.',
    },
    subagents: subs,
    score_global: global,
    comparables: { venta: refVenta, salida, alquiler: refAlquiler },
    vertical_agents: verts,
    avm,
    cribadores: cribs,
    enruta,
    guardrail: gr,
    synthesis,
    audit: audit.toJSON(),
    audit_ok: audit.verificar(),
  };
}

/**
 * Corre el harness sobre un lote.
 * Los comparables se calculan UNA vez con todo el lote —son una propiedad del
 * mercado, no de cada anuncio— y se pasan a cada evaluación.
 */
async function correrLote(oportunidades, ctx = {}) {
  const vistos = ctx.vistos instanceof Set ? ctx.vistos : new Set();
  const compVenta = ctx.compVenta
    ?? comparables.construir(ctx.muestraVenta || oportunidades, 'venta');
  const compAlquiler = ctx.compAlquiler
    ?? (ctx.muestraAlquiler ? comparables.construir(ctx.muestraAlquiler, 'alquiler') : null);

  const out = [];
  for (const op of oportunidades) {
    out.push(await correr(op, { ...ctx, vistos, compVenta, compAlquiler }));
    vistos.add(op.id);
  }
  return out.sort((a, b) => {
    if (a.enruta !== b.enruta) return a.enruta ? -1 : 1;
    return (b.score_global.score ?? -1) - (a.score_global.score ?? -1);
  });
}

module.exports = { correr, correrLote, construirFeatures, construirHistorial, calcularAvm };
