// Habla con /api/compradores/* de la puerta pública con «Authorization: Bearer».
import { PORTAL } from './config';
import * as sesion from './sesion';

export class ErrorApi extends Error {
  constructor(mensaje, codigo) { super(mensaje); this.codigo = codigo; }
}

export async function api(ruta, metodo = 'GET', cuerpo) {
  const token = await sesion.leer();
  const headers = {};
  if (cuerpo) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  let r;
  try {
    r = await fetch(`${PORTAL}/api/compradores/${ruta}`, { method: metodo, headers, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  } catch (_) {
    throw new ErrorApi('No hay conexión. Revisa internet e inténtalo otra vez.', 0);
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && token && ruta !== 'entrar') await sesion.borrar();
    throw new ErrorApi(j.error || 'Algo ha fallado. Inténtalo otra vez.', r.status);
  }
  if (j.token) await sesion.guardar(j.token);
  return j;
}
