/*
 * Precio por barrio de cada ciudad del barrido de Scouting, para el Panel y el valorador de Workspace.
 *
 * Es la mediana de €/m² de lo que PIDEN los anuncios del último barrido, no de lo que se paga.
 * Con menos de MINIMO anuncios con metros, el barrio no sale: no se pone una cifra floja.
 */
const scouting = require('./scouting');

const MINIMO = 5;
const clave = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const mediana = (v) => { const a = [...v].sort((x, y) => x - y), m = a.length >> 1; return Math.round(a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2); };

/** Nombre para enseñar: el portal que lo escribe con mayúsculas manda sobre «nou moles». */
function nombrar(anuncios, ciudad) {
  const zonas = anuncios.map((o) => o.zona.trim());
  // Hay portales que ponen el nombre del pueblo («Xàbia/jávea») donde va el barrio.
  if (zonas[0].split('/').some((z) => clave(z) === clave(ciudad))) return `${ciudad}, sin barrio concreto`;
  const z = zonas.find((x) => x !== x.toLowerCase()) || zonas[0];
  return z.charAt(0).toUpperCase() + z.slice(1);
}

function agrupar() {
  const l = scouting.listar();
  if (l.status !== 'ok') return { status: l.status, nota: l.nota, generado: null, ciudades: [] };
  const ciudades = l.ciudades.map((c) => {
    const grupos = new Map();
    for (const o of l.data) {
      if ((o.ciudad || l.ciudades[0].nombre) !== c.nombre || !o.zona || !(o.precio_m2 > 0) || !(o.m2 > 0)) continue;
      const k = clave(o.zona);
      if (!grupos.has(k)) grupos.set(k, []);
      grupos.get(k).push(o);
    }
    const barrios = [...grupos.values()].filter((a) => a.length >= MINIMO)
      .map((a) => ({ name: nombrar(a, c.nombre), ppm: mediana(a.map((o) => o.precio_m2)), n: a.length, anuncios: a }))
      .sort((a, b) => b.ppm - a.ppm);
    return { nombre: c.nombre, mediana_m2: c.mediana_m2 ?? null, barrios };
  });
  return { status: 'ok', generado: l.generado, minimo: MINIMO, ciudades };
}

/** Lo que va a la pantalla: sin la lista de anuncios de cada barrio. */
function resumen() {
  const g = agrupar();
  return { ...g, ciudades: g.ciudades.map((c) => ({ ...c, barrios: c.barrios.map(({ anuncios, ...b }) => b) })) };
}

/** Precio de un barrio y sus anuncios más parecidos en metros. null si no hay muestra suficiente. */
function barrio(ciudad, nombre, m2, cuantos = 4) {
  const b = agrupar().ciudades.find((c) => c.nombre === ciudad)?.barrios.find((x) => x.name === nombre);
  if (!b) return null;
  const comparables = b.anuncios.filter((o) => /^https:\/\//.test(o.url || ''))
    .sort((x, y) => Math.abs(x.m2 - m2) - Math.abs(y.m2 - m2)).slice(0, cuantos)
    .map((o) => ({ url: o.url, direccion: o.direccion || null, m2: o.m2, value: o.precio_pedido, ppm: Math.round(o.precio_m2), portal: o.portal || null }));
  return { ppm: b.ppm, n: b.n, comparables };
}

module.exports = { resumen, barrio, nombrar, MINIMO };
