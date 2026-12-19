/*
 * Puente con el CRM — **SOLO LECTURA**.
 *
 * Decisión de Salvador (2026-09-20): de momento el scouting NO modifica Inmovilla.
 * Usa sus datos externamente. Por eso aquí no hay ni una escritura: no se llama a
 * upsertContacto, upsertDemanda, asignarAgente ni crearVisita, aunque el adaptador
 * de la app las tenga. Si algún día se quiere escribir, se añade con permiso expreso
 * y pasando por el guardrail.
 *
 * Lo que sí hacemos: leer la cartera y las demandas vivas para que el subagente de
 * casación pueda trabajar, y dejar preparada la ficha de la oportunidad para que un
 * agente humano la meta donde quiera.
 *
 * Reutilizamos el adaptador de la app (08_App-Acceso/src/inmovilla.js) en vez de
 * duplicarlo. El token lo genera el cliente: Ajustes → Opciones → Token para API Rest.
 */
const path = require('node:path');

const RUTA = path.resolve(__dirname, '..', '..', '..', '08_App-Acceso', 'src', 'inmovilla.js');

/** Métodos del adaptador que este módulo tiene PROHIBIDO llamar. */
const SOLO_LECTURA_PROHIBIDO = ['upsertContacto', 'upsertDemanda', 'asignarAgente',
  'registrarSeguimiento', 'crearVisita'];

function adaptador() {
  try {
    return { mod: require(RUTA), error: null };
  } catch (e) {
    return { mod: null, error: String(e.message || e) };
  }
}

/** ¿Está el CRM conectado? */
function estado() {
  const { mod, error } = adaptador();
  if (!mod) return { status: 'no_disponible', nota: `No se pudo cargar el adaptador: ${error}` };
  if (!process.env.INMOVILLA_TOKEN) {
    return {
      status: 'no_configurada',
      modo: 'solo_lectura',
      nota: 'Falta INMOVILLA_TOKEN. Lo genera el cliente en Ajustes → Opciones → Token para API Rest.',
    };
  }
  return { status: 'conectada', modo: 'solo_lectura', nota: `Base ${mod.BASE} — lectura únicamente` };
}

/** Lee la cartera. Nunca escribe. */
async function leer(metodo) {
  if (SOLO_LECTURA_PROHIBIDO.includes(metodo)) {
    throw new Error(`«${metodo}» es una escritura: este módulo es de solo lectura por decisión del 2026-09-20.`);
  }
  const { mod } = adaptador();
  const est = estado();
  if (est.status !== 'conectada' || !mod) return { status: est.status, nota: est.nota, datos: null };
  if (typeof mod[metodo] !== 'function') {
    // 09-10-2026: el adaptador de la app ya no descarga la cartera entera (minimización, RGPD art. 5.1.c).
    return { status: 'no_disponible', nota: `«${metodo}» se quitó el 09-10-2026: no se descargan listas enteras del CRM, solo expedientes concretos.`, datos: null };
  }
  try {
    return { status: 'ok', datos: await mod[metodo]() };
  } catch (e) {
    return { status: 'error', nota: String(e.message || e), datos: null };
  }
}

/** Demandas vivas de la cartera, para el subagente de casación. */
async function demandasVivas() {
  const r = await leer('getCartera');
  if (r.status !== 'ok') return { status: r.status, nota: r.nota, demandas: [] };
  const d = r.datos?.demandas;
  return { status: 'ok', demandas: Array.isArray(d) ? d : [] };
}

/** Cartera de inmuebles, para detectar duplicados con lo que ya lleva la agencia. */
async function cartera() {
  const r = await leer('getCartera');
  return { status: r.status, nota: r.nota, inmuebles: r.datos?.inmuebles || [] };
}

/**
 * Prepara la ficha de una oportunidad cribada. **No escribe nada en ningún sitio.**
 * Devuelve el texto listo para que un agente humano lo pegue donde decida.
 */
function prepararFicha(resultado, { agente } = {}) {
  const { oportunidad: op, score_global: score, guardrail: gr, enruta } = resultado;

  if (!gr.ok) return { listo: false, motivo: 'guardrail', detalle: gr.bloqueos };
  if (!enruta) {
    const fallan = resultado.cribadores.filter((c) => !c.pasa).map((c) => `${c.slug}: ${c.motivo}`);
    return { listo: false, motivo: 'cribadores', detalle: fallan };
  }

  return {
    listo: true,
    escribe_en_crm: false,
    ficha: {
      origen: 'scouting',
      direccion: op.direccion || null,
      ref_catastral: op.ref_catastral || null,
      precio_pedido: op.precio_pedido ?? null,
      agente_sugerido: agente || null,
      observaciones: [
        `[Scouting Mediterra] ${op.origen}${op.portal ? `/${op.portal}` : ''}`,
        `Puntuación: ${score.score ?? 's/d'}/100 (${score.band ?? 's/d'})`,
        op.url ? `Anuncio: ${op.url}` : null,
        op.ref_catastral ? `Ref. catastral: ${op.ref_catastral}` : null,
        resultado.synthesis?.text,
      ].filter(Boolean).join('\n'),
    },
    nota: 'Ficha preparada. El scouting NO la ha escrito en Inmovilla: eso lo decide una persona.',
  };
}

module.exports = { estado, demandasVivas, cartera, prepararFicha, SOLO_LECTURA_PROHIBIDO };
