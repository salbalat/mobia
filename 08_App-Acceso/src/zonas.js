/*
 * Mobia — zonas que puede pedir un comprador (19-12-2026).
 * El comprador escribe lo que quiera (ciudad, barrio, pueblo o comarca). Aquí se traduce a algo
 * comparable con las fichas: nombres en castellano o con faltas habituales («Jávea», «Javia») pasan
 * al nombre oficial («Xàbia»), y una comarca («Marina Alta») vale por todos sus municipios.
 * Sin red: los municipios salen del listado del INE de src/municipios.js.
 */
const municipios = require('./municipios');
const { nombresBarrios, normal } = require('./compradores');

// Comarcas por código INE de sus municipios.
const COMARCAS = {
  'Marina Alta': ['03006', '03026', '03029', '03030', '03040', '03041', '03042', '03047', '03054', '03063', '03071', '03085', '03091', '03095', '03097', '03100', '03101', '03901', '03110', '03115', '03117', '03125', '03128', '03131', '03134', '03135', '03136', '03137', '03082', '03081', '03102', '03138'],
};

// Otros nombres con que la gente escribe un municipio (además del castellano del INE) → código INE.
const ALIAS = {
  javea: '03082', javia: '03082', xabia: '03082', denia: '03063', calpe: '03047', jalon: '03081', benitachell: '03042',
  'poble nou de benitatxell': '03042', moraira: '03128', vergel: '03138', 'el vergel': '03138', 'rafol de almunia': '03110',
  benichembla: '03029', 'els poblets': '03901', 'los poblets': '03901', 'sanet i negrals': '03117', valencia: '46250', 'valencia capital': '46250',
};

const nombresDe = (m) => [m.nombre, m.castellano].filter(Boolean).map((x) => normal(x).replace(/^(el|la|els|les|l) /, ''));

/** Código INE de un nombre de municipio escrito a mano (o null). */
function ineDe(texto) {
  const n = normal(texto).replace(/^(el|la|els|les|l) /, '');
  if (!n) return null;
  if (ALIAS[n]) return ALIAS[n];
  const m = municipios.TODOS.find((x) => nombresDe(x).includes(n));
  return m ? m.ine : null;
}

const comarcaDe = (texto) => Object.keys(COMARCAS).find((k) => normal(k) === normal(texto).replace(/^comarca (de |de la )?/, '')) || null;

/** Prefijo INE (2 cifras) si lo escrito es una provincia: «Alicante», «Provincia de Alicante», «Alacant». */
function provinciaDe(texto) {
  const t = normal(texto);
  const n = t.replace(/^provincia (de )?/, '');
  if (!n || t === 'valencia') return null; // «Valencia» a secas se toma como la ciudad
  const m = municipios.TODOS.find((x) => [x.provincia, x.provincia_castellano].filter(Boolean).map(normal).includes(n));
  return m ? m.ine.slice(0, 2) : null;
}

/** ¿Cubre lo que escribió el municipio con este código INE? */
function cubre(texto, ine) {
  if (!ine) return false;
  const pr = provinciaDe(texto);
  if (pr) return ine.startsWith(pr);
  return ineDeZona(texto).includes(ine);
}

/** Municipios (INE) que cubre lo que escribió: uno si es un pueblo, todos si es una comarca. */
function ineDeZona(texto) {
  const c = comarcaDe(texto);
  if (c) return COMARCAS[c];
  const i = ineDe(texto);
  return i ? [i] : [];
}

/** Ideas para el formulario: comarcas y pueblos de la costa, València y sus barrios, Madrid. */
const SUGERIDAS = ['València', 'Marina Alta', 'Xàbia', 'Dénia', 'Calp', 'Moraira', 'Benissa', 'el Poble Nou de Benitatxell', 'Madrid', ...nombresBarrios()];

/** Buscador para el campo de zona: comarcas, barrios y municipios de España que empiezan así. */
function buscar(q, max = 10) {
  const n = normal(q);
  if (n.length < 2) return [];
  const out = [];
  for (const k of Object.keys(COMARCAS)) if (normal(k).includes(n)) out.push({ nombre: k, tipo: 'Comarca' });
  for (const b of nombresBarrios()) if (normal(b).includes(n)) out.push({ nombre: b, tipo: 'Barrio de València' });
  for (const [k, ine] of Object.entries(ALIAS)) {
    const m = k.startsWith(n) && municipios.porIne(ine);
    if (m && !out.some((x) => x.nombre === m.nombre)) out.push({ nombre: m.nombre, tipo: m.provincia_castellano || m.provincia });
  }
  for (const m of municipios.buscar(q)) {
    if (out.length >= max) break;
    if (!out.some((x) => x.nombre === m.nombre)) out.push({ nombre: m.nombre, tipo: m.provincia_castellano || m.provincia });
  }
  return out.slice(0, max);
}

module.exports = { COMARCAS, ALIAS, ineDe, ineDeZona, provinciaDe, cubre, comarcaDe, buscar, SUGERIDAS };
