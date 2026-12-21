/*
 * Listados de portales para cualquier municipio de España.
 *
 * Cada portal escribe la ciudad a su manera en la dirección («valencia-capital»,
 * «pisos-valencia_capital», «viviendas-valencia.htm»…) y no hay forma de saberlo seguro
 * sin preguntarle. Por eso cada listado lleva VARIAS direcciones candidatas, de la más
 * probable a la menos, y el rastreador se queda con la primera que el portal sirve con
 * anuncios (cli.js → recoger). Si ninguna funciona, el barrido lo dice y sigue: nada se
 * inventa.
 *
 * Valencia capital conserva sus direcciones de siempre, afinadas a mano (OJO: «pisos-valencia»
 * es la PROVINCIA mezclada con la capital y envenena los comparables).
 */
const municipios = require('../../08_App-Acceso/src/municipios');
const { slug } = municipios;

const VALENCIA = {
  venta: [
    'https://www.fotocasa.es/es/comprar/viviendas/valencia-capital/todas-las-zonas/l',
    // Listado SOLO de particulares de fotocasa (los captables). Salvador, 22-sep: particulares preferentemente.
    'https://www.fotocasa.es/es/comprar/viviendas/particulares/valencia-capital/todas-las-zonas/pl',
    'https://www.habitaclia.com/viviendas-valencia.htm',
    // Listado SOLO de particulares de habitaclia (isPrivate=true en su estado).
    'https://www.habitaclia.com/comprar/viviendas/valencia-provincia/valencia-capital/particulares/s',
    'https://www.pisos.com/venta/pisos-valencia_capital/',
    'https://www.globaliza.com/venta/pisos/valencia',
    // Wallapop: landings SEO (solo 1ª página; robots veta ?page=). Particulares.
    'https://es.wallapop.com/inmobiliaria/piso/valencia',
    'https://es.wallapop.com/inmobiliaria/casas/valencia',
    'https://es.wallapop.com/inmobiliaria/atico/valencia',
  ],
  alquiler: [
    'https://www.fotocasa.es/es/alquiler/viviendas/valencia-capital/todas-las-zonas/l',
    'https://www.pisos.com/alquiler/pisos-valencia_capital/',
  ],
};

const unicos = (a) => [...new Set(a.filter(Boolean))];

/** Formas del nombre que puede usar un portal: castellano primero, luego oficial. */
function nombres(c) {
  return unicos([c.castellano, c.nombre, ...(ALTERNATIVOS[c.ine] || [])].map((n) => slug(n)));
}

/**
 * Segundos nombres que escriben los portales y no están en la lista de castellano (21-12-2026).
 * Se prueban al final; sirven para buscar y para que el portal acepte la dirección.
 */
const ALTERNATIVOS = { '31201': ['Iruña'], '07026': ['Ibiza'] };

/** Los dos nombres juntos, en los dos órdenes: hay portales que escriben así los municipios
 * bilingües (21-12-2026, Jávea: fotocasa «javea-xabia», pisos.com «xabia_javea»). Vacío si solo hay uno.
 */
function juntos(c) {
  const ns = nombres(c);
  return ns.length === 2 ? [`${ns[0]}-${ns[1]}`, `${ns[1]}-${ns[0]}`] : [];
}

/**
 * Listados de una ciudad: { venta: [[candidatas…], …], alquiler: [[…], …] }.
 * Cada elemento es un listado; dentro, sus direcciones candidatas en orden.
 */
function listados(c) {
  if (!c) return { venta: [], alquiler: [] };
  if (c.ine === '46250') return { venta: VALENCIA.venta.map((u) => [u]), alquiler: VALENCIA.alquiler.map((u) => [u]) };

  const ns = nombres(c);
  const js = juntos(c); // van siempre al final: lo que ya funcionaba se prueba antes
  const prov = unicos([slug(c.provincia_castellano), slug(c.provincia)]);
  // Las capitales de provincia tienen dirección propia (sin los pueblos de alrededor).
  const fc = [...(c.capital ? [...ns.map((n) => `${n}-capital`), ...ns] : ns), ...js];
  const pc = c.capital ? [...ns.map((n) => `${n.replace(/-/g, '_')}_capital`), ...ns.map((n) => n.replace(/-/g, '_')), ...ns, ...js.map((n) => n.replace(/-/g, '_'))] : unicos([...ns.map((n) => n.replace(/-/g, '_')), ...ns, ...js.map((n) => n.replace(/-/g, '_'))]);

  const venta = [
    fc.map((s) => `https://www.fotocasa.es/es/comprar/viviendas/${s}/todas-las-zonas/l`),
    fc.map((s) => `https://www.fotocasa.es/es/comprar/viviendas/particulares/${s}/todas-las-zonas/pl`),
    [...ns, ...js].map((s) => `https://www.habitaclia.com/viviendas-${s}.htm`),
    prov.flatMap((p) => (c.capital ? ns.map((n) => `${n}-capital`) : ns)
      .map((s) => `https://www.habitaclia.com/comprar/viviendas/${p}-provincia/${s}/particulares/s`)),
    pc.map((s) => `https://www.pisos.com/venta/pisos-${s}/`),
    [...ns, ...js].map((s) => `https://www.globaliza.com/venta/pisos/${s}`),
    [...ns, ...js].map((s) => `https://es.wallapop.com/inmobiliaria/piso/${s}`),
    [...ns, ...js].map((s) => `https://es.wallapop.com/inmobiliaria/casas/${s}`),
    [...ns, ...js].map((s) => `https://es.wallapop.com/inmobiliaria/atico/${s}`),
  ];
  const alquiler = [
    fc.map((s) => `https://www.fotocasa.es/es/alquiler/viviendas/${s}/todas-las-zonas/l`),
    pc.map((s) => `https://www.pisos.com/alquiler/pisos-${s}/`),
  ];
  return { venta: venta.map(unicos), alquiler: alquiler.map(unicos) };
}

/** Decodifica las entidades HTML que deja algún portal («Iru&#xF1;a» → «Iruña»). */
function desescapar(t) {
  return String(t).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&');
}

/**
 * ¿El municipio que dice un anuncio es esta ciudad? Solo para portales cuyo campo de municipio
 * es fiable (fotocasa, pisos.com). Sin municipio, o con uno que no se reconoce como otro sitio,
 * el anuncio se queda: lo que se descarta es lo que dice ser de OTRO municipio.
 * Ejemplos del 21-12-2026: pisos.com «san_sebastian» traía San Amaro; «eivissa», Maó.
 */
function esMunicipio(c, municipio) {
  if (!municipio) return true;
  const txt = desescapar(municipio).split('/')[0].replace(/\bcapital\b/gi, '');
  const s = slug(txt);
  if (!s) return true;
  const ns = nombres(c);
  if (ns.includes(s)) return true;
  // «Pamplona Iruña» (pisos.com) = los dos nombres juntos, en cualquier orden.
  return ns.length === 2 && (s === `${ns[0]}-${ns[1]}` || s === `${ns[1]}-${ns[0]}`);
}

/** Nombre para enseñar: el castellano si lo hay («Alicante»), si no el oficial. */
const etiqueta = (c) => c.castellano || c.nombre;

/** ¿Este anuncio es de esta ciudad? (para repartir lo que llega por correo o por Chrome) */
function esDe(c, municipio) {
  const m = municipios.normal(municipio).replace(/ capital$/, '');
  if (!m) return false;
  return [c.nombre, c.castellano].filter(Boolean).some((n) => municipios.normal(n) === m);
}

module.exports = { listados, etiqueta, esDe, esMunicipio, nombres, juntos, VALENCIA };
