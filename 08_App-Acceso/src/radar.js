/*
 * Radar de captación: los particulares del último barrido con algún motivo real para llamarles.
 * El motivo sale siempre de los datos del anuncio; no se estima quién va a vender.
 */
const scouting = require('./scouting');
const { MINIMO, nombrar } = require('./precios-barrio');

const REBAJA_PCT = 7;       // cuánto más barato que su barrio para que cuente
const DIAS_ANUNCIADO = 120; // desde cuándo «lleva mucho anunciado»

function motivos(o, historia, esNuevo) {
  const m = [];
  if (historia?.cambio_eur < 0) m.push(`ha bajado ${(-historia.cambio_eur).toLocaleString('es-ES')} €`);
  // Con menos de MINIMO anuncios para comparar, «más barato que su barrio» no se sostiene.
  if (o.diferencia_pct >= REBAJA_PCT && o.comparables_zona >= MINIMO) m.push(`pide ${o.diferencia_pct.toLocaleString('es-ES')} % menos que su barrio (${o.comparables_zona} anuncios)`);
  if (esNuevo) m.push('nuevo en el último barrido');
  if (o.dias_en_mercado >= DIAS_ANUNCIADO) m.push(`${o.dias_en_mercado.toLocaleString('es-ES')} días anunciado`);
  return m;
}

function listar() {
  const l = scouting.listar();
  if (l.status !== 'ok') return { status: l.status, nota: l.nota, generado: null, ciudades: [], particulares: 0, data: [] };
  const nuevos = new Set(scouting.nuevos().urls), { por_url: historia, repetidos } = scouting.historial();
  const ciudades = l.ciudades.map((c) => c.nombre);
  const particulares = l.data.filter((o) => o.anunciante === 'particular' && /^https:\/\//.test(o.url || ''));
  const data = particulares.map((o) => {
    const ciudad = o.ciudad || ciudades[0];
    return { url: o.url, ciudad, barrio: o.zona ? nombrar([o], ciudad) : null, direccion: o.direccion || null, m2: o.m2 ?? null, habitaciones: o.habitaciones ?? null,
      precio: o.precio_pedido, portal: o.portal || null, tambien_en: (repetidos[o.url] || []).map((x) => x.portal).filter(Boolean), motivos: motivos(o, historia[o.url], nuevos.has(o.url)) };
  }).filter((o) => o.motivos.length)
    .sort((a, b) => b.motivos.length - a.motivos.length); // a igual número, sigue el orden de Scouting (más barato primero)
  return { status: 'ok', generado: l.generado, ciudades, particulares: particulares.length, data };
}

module.exports = { listar };
