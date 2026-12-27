/*
 * Dónde viven las cosas del scouting que comparten la app y el barrido del servidor:
 *
 *   ciudades   las ciudades elegidas para el barrido
 *   peticion   «rastrear ahora» pedido desde la app (18-12-2026, Salvador: «en cualquier momento»)
 *   estado     si hay un barrido en marcha, desde cuándo, y cómo acabó el último
 *   actual · nuevos · historial   el resultado del último barrido (lo que enseña Scouting)
 *
 * Con la nube de la UE configurada (MIA_NUBE_*, api/_nube.js: Supabase en París) va todo a la
 * colección «scouting» de public.mia, y así la copia de Vercel y el servidor ven lo mismo.
 * Sin ella, ficheros en ~/scouting-barridos, como siempre.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const COL = 'scouting';
const DIR = () => process.env.SCOUT_BARRIDOS_DIR || path.join(os.homedir(), 'scouting-barridos');
const FICHEROS = {
  // En la copia de Vercel va dentro del paquete (la pone servidor/publicar-en-vercel.mjs).
  ciudades: () => process.env.SCOUT_CIUDADES_JSON
    || (soloLectura() ? path.join(__dirname, '..', 'data', 'ciudades.json') : path.join(DIR(), 'ciudades.json')),
  peticion: () => process.env.SCOUT_PETICION_JSON || path.join(DIR(), 'peticion.json'),
  estado: () => process.env.SCOUT_ESTADO_JSON || path.join(DIR(), 'estado-barrido.json'),
  actual: () => process.env.SCOUTING_JSON || path.join(DIR(), 'actual.json'),
  nuevos: () => process.env.SCOUTING_NUEVOS_JSON || path.join(DIR(), 'nuevos-actual.json'),
  historial: () => process.env.SCOUTING_HISTORIAL_JSON || path.join(DIR(), 'historial-actual.json'),
};

/** La nube, si está configurada y el módulo existe. Se mira cada vez (las pruebas cambian el entorno). */
function nube() {
  if (!(process.env.MIA_NUBE_URL && process.env.MIA_NUBE_KEY && process.env.MIA_NUBE_TOKEN)) return null;
  try { return require('../api/_nube')._internals; } catch { return null; }
}
const backend = () => (nube() ? 'nube-ue' : 'ficheros');
/** Copia de Vercel sin nube: enseña el barrido publicado; ni elige ciudades ni pide barridos (vercel.json). */
const soloLectura = () => process.env.MIA_COPIA_LECTURA === '1' && !nube();

async function leer(nombre) {
  const n = nube();
  if (n) {
    const r = await n.getDoc(COL, nombre);
    if (!r) return null;
    const { id, ...resto } = r;   // getDoc añade el id del documento
    return resto.valor !== undefined ? resto.valor : resto;
  }
  try { return JSON.parse(fs.readFileSync(FICHEROS[nombre](), 'utf8')); } catch { return null; }
}

async function guardar(nombre, valor) {
  const n = nube();
  if (n) return n.setDoc(COL, nombre, { id: nombre, valor });
  const f = FICHEROS[nombre]();
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = f + '.nuevo';
  fs.writeFileSync(tmp, JSON.stringify(valor, null, 1));
  fs.renameSync(tmp, f);
  return valor;
}

module.exports = { leer, guardar, backend, soloLectura, FICHEROS, DIR };
