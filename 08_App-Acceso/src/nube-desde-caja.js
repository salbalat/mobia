/*
 * Credenciales de la nube de la UE (Supabase en París) para el SERVIDOR, desde la caja de claves.
 * Solo se cargan si están las tres; si falta alguna, todo sigue con ficheros como antes.
 * En Vercel no hace falta: allí MIA_NUBE_* son variables del proyecto.
 *
 * La llave del servidor es suya («nube_token_barrido»): la de Vercel no se puede leer y no se toca.
 */
const CAJA = '/home/perrix/.config/claves/lib/claves.mjs';
const NOMBRES = {
  MIA_NUBE_URL: 'propio/casasdelmediterraneo/nube_url',
  MIA_NUBE_KEY: 'propio/casasdelmediterraneo/nube_key',
  MIA_NUBE_TOKEN: 'propio/casasdelmediterraneo/nube_token_barrido',
};

async function cargar() {
  if (Object.keys(NOMBRES).every((v) => process.env[v])) return true;
  let clave;
  try { ({ clave } = await import(CAJA)); } catch { return false; }
  const v = {};
  for (const [variable, nombre] of Object.entries(NOMBRES)) {
    try { v[variable] = String(clave(nombre, '') || '').trim().replace(/^["']|["']$/g, ''); } catch { v[variable] = ''; }
  }
  if (!Object.values(v).every(Boolean)) return false;
  Object.assign(process.env, v);
  return true;
}

module.exports = { cargar, NOMBRES };
