/*
 * Resumen de captación de particulares para la dirección (Salvador, 09-10-2026). DATOS REALES:
 *  - del último barrido de portales (Scouting): particulares, nuevos, bajadas de precio;
 *  - de Campañas: los particulares pasados desde Scouting (origen «scouting»), por etapa y por agente;
 *  - de los barridos guardados: particulares nuevos de cada barrido (últimos 7).
 * Nada de multiplicadores ni cifras de demostración.
 */
const fs = require('node:fs');
const path = require('node:path');

const GUARDADO = /^oportunidades-\d{4}-\d{2}-\d{2}.*\.json$/;

/** Particulares nuevos de cada barrido guardado respecto al anterior (por enlace). Con caché por ficheros. */
let _cache = { clave: '', serie: [] };
function serieBarridos(dir, max = 7) {
  let nombres;
  try { nombres = fs.readdirSync(dir).filter((n) => GUARDADO.test(n)); } catch { return []; }
  const clave = nombres.map((n) => { try { return n + ':' + fs.statSync(path.join(dir, n)).mtimeMs; } catch { return n; } }).join('|');
  if (clave === _cache.clave) return _cache.serie;
  const barridos = nombres.map((n) => {
    try { const j = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')); return { generado: j.generado, todos: new Set((j.oportunidades || []).map((o) => o.url).filter(Boolean)), part: (j.oportunidades || []).filter((o) => o.anunciante === 'particular' && o.url).map((o) => o.url) }; } catch { return null; }
  }).filter((b) => b && b.generado).sort((a, b) => String(a.generado).localeCompare(String(b.generado)));
  const serie = barridos.map((b, i) => ({
    fecha: b.generado, particulares: b.part.length,
    nuevos: i === 0 ? null : b.part.filter((u) => !barridos[i - 1].todos.has(u)).length,   // el primero no tiene con quién comparar
  }));
  _cache = { clave, serie: serie.slice(-max) };
  return _cache.serie;
}

async function resumen({ scouting, campanasMod, AGENTS }) {
  // 1. Último barrido
  const l = scouting.listar();
  const n = scouting.nuevos();
  const h = scouting.historial();
  const part = l.status === 'ok' ? l.data.filter((o) => o.anunciante === 'particular') : [];
  const bajan = part.filter((o) => h.por_url && h.por_url[o.url] && h.por_url[o.url].cambio_eur < 0).length;
  const barrido = {
    status: l.status, generado: l.generado || null,
    particulares: part.length,
    nuevos: n.status === 'ok' ? n.n_nuevos : null,
    bajan: h.status === 'ok' ? bajan : null,
  };
  // 2. Pasados a campañas desde Scouting
  const st = campanasMod.almacen();
  const conts = (await st.list('campana_contactos')).filter((c) => c.origen === 'scouting');
  const porEtapa = campanasMod.ETAPAS.map((e) => ({ id: e.id, es: e.es, n: conts.filter((c) => c.etapa === e.id).length }));
  const porAgente = [...AGENTS.map((a) => ({ id: a.id, nombre: a.name })), { id: null, nombre: 'Sin asignar' }]
    .map((a) => ({ ...a, total: conts.filter((c) => (c.agente_id ?? null) === a.id).length, interesados: conts.filter((c) => (c.agente_id ?? null) === a.id && c.etapa === 'interesado').length }))
    .filter((a) => a.total > 0);
  return {
    generado: new Date().toISOString(),
    barrido,
    campanas: {
      pasados: conts.length,
      interesados: conts.filter((c) => c.etapa === 'interesado').length,
      no_interesados: conts.filter((c) => c.etapa === 'no_interesado').length,
      por_etapa: porEtapa, por_agente: porAgente,
    },
    serie: serieBarridos(path.dirname(scouting.RUTA)),
  };
}

module.exports = { resumen, serieBarridos };
