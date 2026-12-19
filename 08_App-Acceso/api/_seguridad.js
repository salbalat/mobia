/*
 * Página «Seguridad y RGPD» (Salvador, 07-10-2026). Solo para la cuenta de dirección.
 *
 *  1. Comprobaciones EN VIVO: se calculan cada vez que se abre la página, con lo que hay de
 *     verdad en el servidor (dónde escucha la app, qué datos hay, copias, barrido, conexiones).
 *  2. Las 13 obligaciones del RGPD con su estado. Punto de partida: el informe del 07-10-2026
 *     (https://claude.ai/code/artifact/501dda91-3710-47da-8cc6-f156cfed9cb0). Desde aquí la
 *     dirección cambia el estado; se guarda quién y cuándo. Esta tabla es la que vale a partir de
 *     ahora: el documento queda como informe de esa fecha (no se sincronizan).
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ESTADOS = ['cumple', 'en_parte', 'falta', 'a_valorar'];

const OBLIGACIONES = [
  { id: 1, ob: 'Seguridad del tratamiento (art. 32)', estado: 'cumple', situacion: 'Datos en España, solo red privada, contraseñas cifradas, copias diarias cifradas fuera, ficheros solo legibles por el servidor.', falta: 'Cambiar las contraseñas de demostración antes de cargar datos reales.', quien: 'Proveedor' },
  { id: 2, ob: 'Minimización de datos (art. 5.1.c)', estado: 'en_parte', situacion: 'El correo a la directora no lleva nombres ni teléfonos. Inmovilla se lee solo por expediente, sin descargar listas enteras (09-10). Los barridos guardan la dirección de cada anuncio.', falta: 'Decidir si hace falta guardar la dirección de los anuncios.', quien: 'Proveedor' },
  { id: 3, ob: 'Protección desde el diseño (art. 25)', estado: 'en_parte', situacion: 'Envío de correos de uno en uno, con tope diario. Los contactos de particulares nunca salen en vistas públicas. Inmovilla bloqueado en solo lectura (09-10).', falta: 'Aviso de privacidad en la app.', quien: 'Proveedor' },
  { id: 4, ob: 'Subencargados autorizados (art. 28.2)', estado: 'en_parte', situacion: 'Listados en el documento para Business Adapter: servidor propio, Tailscale, Dropbox.', falta: 'Que la agencia los autorice por escrito. Dónde tratan los datos Tailscale y Dropbox: sin comprobar.', quien: 'Agencia y proveedor' },
  { id: 5, ob: 'Contrato de encargo (art. 28.3)', estado: 'falta', situacion: 'No existe.', falta: 'Redactarlo y firmarlo: COOLOGICS CONTINENTAL, S.L. (encargado) y la agencia (responsable).', quien: 'Asesoría o abogado' },
  { id: 6, ob: 'Registro de actividades de tratamiento (art. 30)', estado: 'falta', situacion: 'No existe en el proyecto.', falta: 'Hacerlo: uno de la agencia y otro del proveedor como encargado.', quien: 'Agencia y proveedor' },
  { id: 7, ob: 'Base legal de cada tratamiento (art. 6)', estado: 'falta', situacion: 'No está escrita ni para los contactos de campañas ni para los anuncios de particulares.', falta: 'Decidirla y apuntarla (por ejemplo, consentimiento o interés legítimo, con su ponderación).', quien: 'Agencia con la asesoría' },
  { id: 8, ob: 'Informar a las personas (arts. 13 y 14)', estado: 'falta', situacion: 'Ni la app ni los correos llevan información de privacidad.', falta: 'Texto de privacidad en los correos y al contactar a un particular.', quien: 'Agencia con la asesoría' },
  { id: 9, ob: 'Plazos de conservación (art. 5.1.e)', estado: 'falta', situacion: 'Las copias de seguridad se renuevan cada 7 días. Los barridos se acumulan sin borrar ninguno.', falta: 'Fijar plazos por tipo de dato y programar el borrado.', quien: 'Agencia y proveedor' },
  { id: 10, ob: 'Derechos de las personas (arts. 15 a 22)', estado: 'falta', situacion: 'Se puede quitar un contacto de una campaña. No hay procedimiento escrito.', falta: 'Procedimiento para acceso, rectificación y supresión, con plazo de respuesta.', quien: 'Agencia y proveedor' },
  { id: 11, ob: 'Transferencias fuera de la UE (art. 44)', estado: 'en_parte', situacion: 'La app ya no funciona en Vercel (EE. UU.). Quedan versiones antiguas guardadas allí.', falta: 'Borrar las versiones antiguas; comprobar Tailscale y Dropbox.', quien: 'Proveedor' },
  { id: 12, ob: 'Brechas de seguridad: avisar en 72 horas (art. 33)', estado: 'falta', situacion: 'No hay procedimiento escrito.', falta: 'Procedimiento: quién avisa a quién y en cuánto tiempo.', quien: 'Agencia y proveedor' },
  { id: 13, ob: 'Evaluación de impacto (art. 35)', estado: 'a_valorar', situacion: 'Los barridos diarios de portales siguen de forma sistemática anuncios de particulares.', falta: 'Que la asesoría diga si hace falta.', quien: 'Asesoría' },
];

const diasDesde = (ms) => (ms == null ? null : Math.floor((Date.now() - ms) / 86400000));
const fecha = (ms) => (ms == null ? null : new Date(ms).toISOString());

/** Comprobaciones en vivo. Cada una: {id, titulo, nivel: ok|aviso|mal|info, detalle}. */
async function comprobaciones({ db, backend, inmovilla, correoSmtp, scouting }) {
  const out = [];
  // 1. Dónde escucha la app
  const host = process.env.HOST || '';
  out.push(/^100\./.test(host)
    ? { id: 'red', titulo: 'Solo red privada', nivel: 'ok', detalle: `La app solo escucha en la red privada (${host}). No está publicada en internet.` }
    : { id: 'red', titulo: 'Solo red privada', nivel: 'aviso', detalle: host ? `La app escucha en ${host}, que no es la red privada.` : 'La app no está limitada a la red privada en este arranque.' });
  // 2. Dónde están los datos
  out.push(backend === 'sqlite'
    ? { id: 'datos', titulo: 'Datos en el servidor propio', nivel: 'ok', detalle: 'La base de datos es un fichero del servidor del proveedor, en España.' }
    : backend === 'nube-ue'
      ? { id: 'datos', titulo: 'Datos en el servidor propio', nivel: 'info', detalle: 'La base de datos está en la nube de la UE (Supabase, París) y la app en Vercel (París). No es el servidor propio: Vercel y Supabase son subencargados.' }
      : { id: 'datos', titulo: 'Datos en el servidor propio', nivel: 'aviso', detalle: `La base de datos activa es «${backend}», no la del servidor propio.` });
  // 3. ¿Datos reales?
  try {
    const { buildDataset } = require('../src/seed');
    const ds = buildDataset();
    const firma = (o, k) => k.map((x) => String(o[x] ?? '')).join('|');
    const cmp = (lista, semilla, k) => { const s = new Set(semilla.map((o) => firma(o, k))); return lista.filter((o) => !s.has(firma(o, k))).length; };
    const [opps, leads, props] = [await db.listOpportunities(), await db.listLeads(), await db.listProperties()];
    const distintos = cmp(opps, ds.opportunities, ['owner', 'calle', 'num', 'm2']) + cmp(leads, ds.leads, ['name', 'phone']) + cmp(props, ds.properties, ['ref', 'barrio', 'm2']);
    const total = opps.length + leads.length + props.length;
    out.push(distintos === 0
      ? { id: 'reales', titulo: 'Datos reales de clientes', nivel: 'ok', detalle: `Ninguno: los ${total} registros (oportunidades, contactos, inmuebles) son los de prueba.` }
      : { id: 'reales', titulo: 'Datos reales de clientes', nivel: 'info', detalle: `${distintos} de ${total} registros no son de prueba: hay datos reales. Tienen que cumplir todo lo de la tabla.` });
  } catch (e) { out.push({ id: 'reales', titulo: 'Datos reales de clientes', nivel: 'aviso', detalle: 'No se pudo comprobar: ' + e.message }); }
  // 4. Copias de seguridad
  const dir = process.env.MIA_COPIAS_DIR || path.join(os.homedir(), 'datos', 'casasdelmediterraneo', 'copias');
  try {
    const f = fs.readdirSync(dir).filter((n) => /^mediterra-.*\.db$/.test(n)).map((n) => fs.statSync(path.join(dir, n)).mtimeMs);
    const ult = f.length ? Math.max(...f) : null; const d = diasDesde(ult);
    out.push(!f.length ? { id: 'copias', titulo: 'Copias de seguridad', nivel: 'mal', detalle: 'No hay ninguna copia en el servidor.' }
      : { id: 'copias', titulo: 'Copias de seguridad', nivel: d <= 1 ? 'ok' : 'mal', detalle: `${f.length} ${f.length === 1 ? 'copia' : 'copias'} en el servidor. La última, ${d === 0 ? 'de hoy' : 'de hace ' + d + ' día' + (d === 1 ? '' : 's')}.`, fecha: fecha(ult) });
  } catch { out.push({ id: 'copias', titulo: 'Copias de seguridad', nivel: 'aviso', detalle: 'No se encuentra la carpeta de copias en este arranque.' }); }
  // 5. Último barrido de portales
  const r = scouting.resumen();
  const dB = r.generado ? diasDesde(Date.parse(r.generado)) : null;
  out.push(r.status === 'ok'
    ? { id: 'barrido', titulo: 'Barrido de portales', nivel: dB <= 1 ? 'ok' : 'aviso', detalle: `El último es ${dB === 0 ? 'de hoy' : 'de hace ' + dB + ' día' + (dB === 1 ? '' : 's')} (${r.universo} anuncios). Solo anuncios públicos, sin nombres ni teléfonos.`, fecha: r.generado }
    : { id: 'barrido', titulo: 'Barrido de portales', nivel: 'aviso', detalle: 'No hay barrido disponible.' });
  // 6 y 7. Conexiones
  out.push(inmovilla.MOCK
    ? { id: 'crm', titulo: 'CRM (Inmovilla)', nivel: 'ok', detalle: 'Sin conectar, como debe estar hasta el visto bueno de la asesoría. Si se conecta, solo leerá y por expediente.' }
    : inmovilla.ESCRITURA
      ? { id: 'crm', titulo: 'CRM (Inmovilla)', nivel: 'mal', detalle: 'Conectado CON ESCRITURA abierta: Mobia puede escribir en el CRM.' }
      : { id: 'crm', titulo: 'CRM (Inmovilla)', nivel: 'ok', detalle: 'Conectado en solo lectura y por expediente: Mobia no escribe en el CRM.' });
  out.push(correoSmtp.configurado()
    ? { id: 'correo', titulo: 'Buzón de la agencia', nivel: 'info', detalle: `Configurado (${correoSmtp._cfg().from}). El portal puede enviar correos con tope diario.` }
    : { id: 'correo', titulo: 'Buzón de la agencia', nivel: 'info', detalle: 'Sin configurar: el portal no envía correos.' });
  return out;
}

/** Tabla RGPD: la base de arriba con los cambios guardados por dirección encima. */
async function obligaciones(store) {
  const guardados = new Map((await store.list('rgpd')).map((x) => [Number(x.id), x]));
  return OBLIGACIONES.map((o) => { const g = guardados.get(o.id); return g ? { ...o, estado: g.estado, cambiado_por: g.por, cambiado_en: g.en } : o; });
}
async function cambiarEstado(store, id, estado, user) {
  const n = Number(id);
  if (!OBLIGACIONES.some((o) => o.id === n)) throw new Error('Obligación no encontrada');
  if (!ESTADOS.includes(estado)) throw new Error('Estado no válido');
  await store.set('rgpd', n, { id: n, estado, por: user?.name || user?.username || null, en: new Date().toISOString() });
  return (await obligaciones(store)).find((o) => o.id === n);
}

module.exports = { comprobaciones, obligaciones, cambiarEstado, OBLIGACIONES, ESTADOS };
