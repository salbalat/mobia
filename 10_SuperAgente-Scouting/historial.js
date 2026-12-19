/*
 * Historial de precio y posibles repetidos (Salvador, 07-10-2026).
 *
 * Con TODOS los barridos guardados en ~/scouting-barridos calcula, para cada anuncio del barrido
 * actual (por su enlace):
 *   - desde cuándo lo vemos y cómo ha cambiado su precio entre barridos (lo que hemos visto nosotros,
 *     no lo que diga el portal);
 * y busca POSIBLES repetidos: misma zona (o, si no la trae, mismo título), mismos m² (±1), mismas habitaciones
 * y precio casi igual (±2 %).
 * La regla puede equivocarse (dos pisos iguales en el mismo edificio): por eso solo se MARCAN, nunca
 * se juntan ni se borran.
 *
 * Deja historial-actual.json junto a actual.json. Lo lanza alertas-diarias.js después del barrido;
 * también se puede lanzar solo:   node historial.js
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DIR = process.env.SCOUT_BARRIDOS_DIR || path.join(os.homedir(), 'scouting-barridos');
const GUARDADO = /^oportunidades-\d{4}-\d{2}-\d{2}.*\.json$/;   // incluye la copia «.backup» del 24-09
const TOL_M2 = 1, TOL_PRECIO = 0.02;

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/-/g, ' ').trim();

/** Historial de cada anuncio de `actual`, a partir de barridos ordenados por fecha. */
function historial(barridos, actual) {
  const vistos = new Map();   // url → [{fecha, precio}]
  for (const b of [...barridos].sort((x, y) => String(x.generado).localeCompare(String(y.generado)))) {
    for (const o of b.oportunidades || []) {
      if (!o.url) continue;
      const h = vistos.get(o.url) || []; h.push({ fecha: b.generado, precio: o.precio_pedido ?? null }); vistos.set(o.url, h);
    }
  }
  const out = {};
  for (const o of actual.oportunidades || []) {
    if (!o.url) continue;
    const h = (vistos.get(o.url) || []).concat(vistos.get(o.url)?.some((x) => x.fecha === actual.generado) ? [] : [{ fecha: actual.generado, precio: o.precio_pedido ?? null }]);
    // Solo los puntos donde cambia el precio (y el primero).
    const precios = h.filter((x, i) => x.precio != null && (i === 0 || x.precio !== h[i - 1].precio || h[i - 1].precio == null));
    const primero = precios[0]?.precio ?? null, ultimo = o.precio_pedido ?? null;
    const cambio = primero != null && ultimo != null && precios.length > 1 ? ultimo - primero : 0;
    out[o.url] = {
      primera_vez: h[0]?.fecha || actual.generado,
      veces: h.length,
      precios,
      cambio_eur: cambio,
      cambio_pct: cambio && primero ? Math.round((cambio / primero) * 1000) / 10 : 0,
      desde_precio: precios.length > 1 ? precios[0].fecha : null,
    };
  }
  return out;
}

/** Posibles repetidos dentro del barrido actual: url → [{url, portal}] de los otros del grupo. */
function repetidos(actual) {
  // Dónde está: la zona; si el anuncio no la trae, su título completo (lleva barrio y localidad).
  // Sin ninguna de las dos no se compara: podría juntar pisos de barrios distintos.
  const lugar = (o) => (norm(o.zona) ? 'z:' + norm(o.zona) : norm(o.direccion) ? 't:' + norm(o.direccion) : '');
  const v = (actual.oportunidades || []).filter((o) => o.url && o.m2 && o.precio_pedido && lugar(o));
  const pareja = (x, y) => lugar(x) === lugar(y) && Math.abs(x.m2 - y.m2) <= TOL_M2
    && (x.habitaciones ?? null) === (y.habitaciones ?? null)
    && Math.abs(x.precio_pedido - y.precio_pedido) <= TOL_PRECIO * Math.max(x.precio_pedido, y.precio_pedido);
  // Grupos: si A~B y B~C, los tres van juntos (búsqueda por zona para no comparar todo con todo).
  const porZona = new Map();
  for (const o of v) { const k = lugar(o); if (!porZona.has(k)) porZona.set(k, []); porZona.get(k).push(o); }
  const padre = new Map(v.map((o) => [o.url, o.url]));
  const raiz = (u) => { while (padre.get(u) !== u) { padre.set(u, padre.get(padre.get(u))); u = padre.get(u); } return u; };
  for (const lista of porZona.values()) {
    for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) {
      if (pareja(lista[i], lista[j])) padre.set(raiz(lista[i].url), raiz(lista[j].url));
    }
  }
  const grupos = new Map();
  for (const o of v) { const r = raiz(o.url); if (!grupos.has(r)) grupos.set(r, []); grupos.get(r).push(o); }
  const out = {};
  for (const g of grupos.values()) {
    if (g.length < 2) continue;
    for (const o of g) out[o.url] = g.filter((x) => x.url !== o.url).map((x) => ({ url: x.url, portal: x.portal || null, anunciante: x.anunciante || null, precio_pedido: x.precio_pedido }));
  }
  return out;
}

function escribirAtomico(f, datos) { const tmp = f + '.nuevo'; fs.writeFileSync(tmp, JSON.stringify(datos)); fs.renameSync(tmp, f); }

/** Lee los barridos guardados y actual.json, y deja historial-actual.json. */
function generar(dir = DIR) {
  const actual = JSON.parse(fs.readFileSync(path.join(dir, 'actual.json'), 'utf8'));
  const barridos = fs.readdirSync(dir).filter((n) => GUARDADO.test(n)).map((n) => {
    try { const j = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')); return { generado: j.generado, oportunidades: j.oportunidades || [] }; } catch { return null; }
  }).filter((b) => b && b.generado);
  const h = historial(barridos, actual);
  const r = repetidos(actual);
  const res = {
    generado: new Date().toISOString(), barrido_generado: actual.generado, barridos_usados: barridos.length,
    regla_repetidos: `misma zona (o mismo título si no hay zona), m² ±${TOL_M2}, mismas habitaciones y precio ±${TOL_PRECIO * 100} %`,
    por_url: h, repetidos: r,
  };
  escribirAtomico(path.join(dir, 'historial-actual.json'), res);
  const bajan = Object.values(h).filter((x) => x.cambio_eur < 0).length, suben = Object.values(h).filter((x) => x.cambio_eur > 0).length;
  return { barridos: barridos.length, bajan, suben, con_repetido: Object.keys(r).length };
}

if (require.main === module) {
  const r = generar();
  console.log(`Historial: ${r.barridos} barridos · ${r.bajan} han bajado · ${r.suben} han subido · ${r.con_repetido} anuncios con posible repetido`);
}
module.exports = { historial, repetidos, generar };
