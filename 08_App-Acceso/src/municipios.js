/*
 * Municipios de España (los 8.132 del INE) para elegir dónde se hace el scouting.
 *
 * Lo usan dos sitios:
 *   - la app (pantalla Scouting): buscador de ciudad y lista de ciudades del barrido;
 *   - 10_SuperAgente-Scouting/src/ciudades.js: arma las URLs de cada portal.
 *
 * Las ciudades elegidas se guardan en un JSON pequeño junto a los barridos del servidor
 * (SCOUT_CIUDADES_JSON, por defecto ~/scouting-barridos/ciudades.json). Sin fichero, el
 * barrido sigue siendo el de siempre: Valencia capital.
 *
 * Los nombres son los oficiales del INE (València, Alacant, Elx…). Los portales usan casi
 * siempre el castellano en sus direcciones, así que aquí va también ese nombre para los
 * municipios bilingües más habituales. Si un portal no reconoce ninguno, el barrido lo dice.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DATOS = require('./datos/municipios.json');

/** Capitales de provincia (código INE). Los portales les dan una dirección propia («-capital»). */
const CAPITALES = new Set([
  '01059', '02003', '03014', '04013', '05019', '06015', '07040', '08019', '09059', '10037',
  '11012', '12040', '13034', '14021', '15030', '16078', '17079', '18087', '19130', '20069',
  '21041', '22125', '23050', '24089', '25120', '26089', '27028', '28079', '29067', '30030',
  '31201', '32054', '33044', '34120', '35016', '36038', '37274', '38038', '39075', '40194',
  '41091', '42173', '43148', '44216', '45168', '46250', '47186', '48020', '49275', '50297',
  '51001', '52001',
]);

/** Nombre en castellano de municipios bilingües (por código INE). */
const CASTELLANO = {
  '46250': 'Valencia', '03014': 'Alicante', '12040': 'Castellón de la Plana', '03065': 'Elche',
  '03009': 'Alcoy', '01059': 'Vitoria', '20069': 'San Sebastián', '15030': 'La Coruña',
  '32054': 'Orense', '25120': 'Lérida', '17079': 'Gerona', '46220': 'Sagunto', '46131': 'Gandía',
  '46145': 'Játiva', '07040': 'Palma de Mallorca', '12135': 'Villarreal', '08101': 'Hospitalet de Llobregat',
  '03122': 'San Vicente del Raspeig', '03119': 'San Juan de Alicante', '12126': 'Vall de Uxó',
  '03011': 'Alfaz del Pi', '46017': 'Alcira', '03082': 'Jávea',
};

/** Nombre en castellano de provincias con nombre oficial en otra lengua. */
const PROVINCIA_CASTELLANO = {
  'València': 'Valencia', 'Alacant': 'Alicante', 'Castelló': 'Castellón', 'Araba': 'Álava',
  'Bizkaia': 'Vizcaya', 'Gipuzkoa': 'Guipúzcoa', 'Illes Balears': 'Baleares', 'A Coruña': 'La Coruña',
  'Ourense': 'Orense', 'Girona': 'Gerona', 'Lleida': 'Lérida',
};

const sinTildes = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const normal = (s) => sinTildes(s).toLowerCase().replace(/[’']/g, ' ').replace(/[^a-z0-9ñ ]+/g, ' ')
  .replace(/\s+/g, ' ').trim();

/** Texto → trozo de dirección web: «L'Alfàs del Pi» → «l-alfas-del-pi». */
function slug(s, sep = '-') {
  return sinTildes(s).toLowerCase().replace(/ñ/g, 'n').replace(/[’']/g, sep === '-' ? '-' : sep)
    .replace(/[^a-z0-9]+/g, sep).replace(new RegExp(`\\${sep}+`, 'g'), sep)
    .replace(new RegExp(`^\\${sep}|\\${sep}$`, 'g'), '');
}

function aCiudad(fila) {
  const [nombre, ine, provincia, lat, lon] = fila;
  return {
    ine, nombre, provincia, lat, lon,
    castellano: CASTELLANO[ine] || null,
    provincia_castellano: PROVINCIA_CASTELLANO[provincia] || provincia,
    capital: CAPITALES.has(ine),
  };
}

const TODOS = DATOS.municipios.map(aCiudad);
const POR_INE = new Map(TODOS.map((c) => [c.ine, c]));
const INDICE = TODOS.map((c) => ({ c, claves: [normal(c.nombre), c.castellano ? normal(c.castellano) : null].filter(Boolean) }));

/** Valencia capital: lo que se barría antes de poder elegir. */
const POR_DEFECTO = ['46250'];

function porIne(ine) { return POR_INE.get(String(ine || '').padStart(5, '0')) || null; }

/**
 * Buscador para la pantalla: por nombre oficial o castellano, sin tildes.
 * Primero los que empiezan por lo escrito; entre ellos, capitales delante.
 */
function buscar(texto, limite = 12) {
  const q = normal(texto);
  if (q.length < 2) return [];
  const empieza = [], contiene = [];
  for (const { c, claves } of INDICE) {
    if (claves.some((k) => k.startsWith(q))) empieza.push(c);
    else if (claves.some((k) => k.includes(q))) contiene.push(c);
  }
  const orden = (a, b) => (b.capital - a.capital) || a.nombre.localeCompare(b.nombre, 'es');
  return [...empieza.sort(orden), ...contiene.sort(orden)].slice(0, limite);
}

/* ---------- Ciudades elegidas para el barrido ---------- */

const MAX_CIUDADES = Number(process.env.SCOUT_MAX_CIUDADES || 5);
const rutaElegidas = () => process.env.SCOUT_CIUDADES_JSON
  || path.join(os.homedir(), 'scouting-barridos', 'ciudades.json');

/** De lo guardado ({ciudades:[ine…], actualizado}) a la lista para la app. Vacío o roto: Valencia. */
function desdeGuardado(j) {
  const v = ((j && j.ciudades) || []).map(porIne).filter(Boolean);
  const guardado = v.length > 0;
  return { ciudades: guardado ? v : POR_DEFECTO.map(porIne), guardado, actualizado: guardado ? j.actualizado || null : null, max: MAX_CIUDADES };
}

/** Lista limpia de códigos INE, o lanza con un motivo claro. */
function limpiar(ines) {
  const limpias = [...new Set((ines || []).map((i) => porIne(i)?.ine).filter(Boolean))];
  if (!limpias.length) throw new Error('Elige al menos una ciudad.');
  if (limpias.length > MAX_CIUDADES) {
    throw new Error(`Como mucho ${MAX_CIUDADES} ciudades: cada una alarga el barrido unos 10 minutos.`);
  }
  return limpias;
}

/** Ciudades del barrido desde el fichero local (lo que lee cli.js). */
function elegidas() {
  let j = null;
  try { j = JSON.parse(fs.readFileSync(rutaElegidas(), 'utf8')); } catch { /* sin fichero: por defecto */ }
  return desdeGuardado(j);
}

/** Guarda la lista en el fichero local. */
function guardar(ines, quien) {
  const datos = { ciudades: limpiar(ines), actualizado: new Date().toISOString(), por: quien || null };
  const ruta = rutaElegidas();
  try {
    fs.mkdirSync(path.dirname(ruta), { recursive: true });
    const tmp = ruta + '.nuevo';
    fs.writeFileSync(tmp, JSON.stringify(datos, null, 1));
    fs.renameSync(tmp, ruta);
  } catch (e) {
    throw new Error('No se pudo guardar la lista de ciudades: ' + e.message);
  }
  return elegidas();
}

/* La app usa estas dos: con la nube de la UE configurada, la lista vive allí (la ven Vercel y el servidor). */
async function elegidasCompartidas() {
  return desdeGuardado(await require('./scouting-almacen').leer('ciudades'));
}
async function guardarCompartidas(ines, quien) {
  const datos = { ciudades: limpiar(ines), actualizado: new Date().toISOString(), por: quien || null };
  await require('./scouting-almacen').guardar('ciudades', datos);
  return desdeGuardado(datos);
}

module.exports = { buscar, porIne, elegidas, guardar, elegidasCompartidas, guardarCompartidas, desdeGuardado, limpiar, slug, normal, TODOS, CAPITALES, POR_DEFECTO, MAX_CIUDADES, rutaElegidas };
