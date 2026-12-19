/*
 * Alertas diarias de particulares (Salvador, 04-10-2026: «a las 7:00 y a la directora»).
 *
 * Cada mañana (scouting-diario.timer):
 *   1. Barrido con el mismo programa y el mismo ritmo de siempre (`cli.js exportar`, radar completo).
 *      Se guarda como ~/scouting-barridos/oportunidades-AAAA-MM-DD.json, junto a los anteriores.
 *   2. Compara con el barrido anterior POR EL ENLACE del anuncio y se queda con los particulares
 *      que no estaban → nuevos-actual.json (la app los marca en Scouting).
 *   3. actual.json = el barrido de hoy (lo que enseña la pantalla de Scouting).
 *   4. Si hay nuevos, el buzón de la agencia está configurado y hay destinatario (SCOUT_AVISO_PARA),
 *      manda UN resumen por correo. Sin nombres ni teléfonos de los particulares.
 *
 *   node alertas-diarias.js                                   (lo normal)
 *   node alertas-diarias.js --sin-rastrear HOY.json ANTERIOR.json   (sin rastrear: pruebas / arranque)
 *   node alertas-diarias.js --a-peticion FECHA                (desde «Rastrear ahora» de la app: sin correo)
 *
 * 18-12-2026: con la nube de la UE en la caja (08_App-Acceso/src/nube-desde-caja.js) la lista de ciudades
 * se lee de allí y el resultado se sube allí, para que la copia de Vercel enseñe lo mismo. Sin ella, ficheros.
 * Mientras barre deja «en marcha» en el estado del barrido; dos barridos no corren a la vez.
 *
 * Milanuncios (07-10-2026): no se rastrea (bloquea a los programas y sus condiciones lo prohíben). Entra
 * por sus avisos de búsquedas guardadas, que `cli.js exportar` lee del buzón si está en la caja de claves.
 *
 * Aviso que conoce Salvador (04-10-2026): las condiciones de uso de algunos portales pueden no
 * permitir la extracción automática aunque su robots.txt sí deje. Barrido diario aceptado por él.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const DIR = process.env.SCOUT_BARRIDOS_DIR || path.join(os.homedir(), 'scouting-barridos');
const APP_URL = process.env.SCOUT_APP_URL || 'https://mediterra.tailf13d1b.ts.net/scouting.html';
const MAX_EN_CORREO = 40;
const BARRIDO = /^oportunidades-\d{4}-\d{2}-\d{2}(-\d{4})?\.json$/;

const hoy = () => new Date().toISOString().slice(0, 10);
const leer = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
function escribirAtomico(f, datos) {
  const tmp = f + '.nuevo'; fs.writeFileSync(tmp, JSON.stringify(datos, null, 1)); fs.renameSync(tmp, f);
}

/** Barrido de hoy con el programa de siempre. Devuelve la ruta del fichero. */
function barrer() {
  fs.mkdirSync(DIR, { recursive: true });
  let destino = path.join(DIR, `oportunidades-${hoy()}.json`);
  if (fs.existsSync(destino)) destino = destino.replace('.json', `-${new Date().toTimeString().slice(0, 5).replace(':', '')}.json`);
  execFileSync(process.execPath, [path.join(__dirname, 'cli.js'), 'exportar', destino, '7'], {
    cwd: __dirname, stdio: 'inherit',
    env: { ...process.env, SCOUT_PAGINAS: process.env.SCOUT_PAGINAS || '10', SCOUT_TODOS: process.env.SCOUT_TODOS || '1' },
  });
  return destino;
}

/** El barrido guardado más reciente que no sea `actual`. */
function anteriorA(actual) {
  const f = fs.readdirSync(DIR).filter((n) => BARRIDO.test(n) && path.join(DIR, n) !== actual).sort();
  return f.length ? path.join(DIR, f[f.length - 1]) : null;
}

/** Particulares de `hoy` cuyo enlace no aparecía en `antes`. */
function comparar(hoyJ, antesJ) {
  const vistos = new Set((antesJ?.oportunidades || []).map((o) => o.url).filter(Boolean));
  const part = (hoyJ.oportunidades || []).filter((o) => o.anunciante === 'particular' && o.url);
  return { total_particulares: part.length, nuevos: antesJ ? part.filter((o) => !vistos.has(o.url)) : [] };
}

/** Resumen para la directora: enlace, zona, precio, metros y diferencia. Nada de nombres ni teléfonos. */
function componerCorreo(nuevos, { fecha, anterior }) {
  const orden = [...nuevos].sort((a, b) => (b.diferencia_pct ?? -1e9) - (a.diferencia_pct ?? -1e9));
  const eur = (n) => (n == null ? '—' : Math.round(n).toLocaleString('es-ES') + ' €');
  const linea = (o) => {
    const dif = o.diferencia_pct == null ? 'sin comparables en su barrio' : `${o.diferencia_pct > 0 ? o.diferencia_pct + ' % por debajo' : -o.diferencia_pct + ' % por encima'} de su barrio`;
    return `• ${o.zona ? o.zona.charAt(0).toUpperCase() + o.zona.slice(1) : 'Zona sin indicar'} · ${eur(o.precio_pedido)} · ${o.m2 || '?'} m² · ${dif} · ${o.portal || ''}\n  ${o.url}`;
  };
  const n = nuevos.length;
  const asunto = `Mediterra · ${n} ${n === 1 ? 'particular nuevo' : 'particulares nuevos'} (${fecha})`;
  const texto = [
    `Buenos días.`, '',
    `El barrido de hoy ha encontrado ${n} ${n === 1 ? 'piso nuevo de particular' : 'pisos nuevos de particular'} que no estaban en el anterior (${anterior}).`,
    `Van ordenados de más barato a más caro respecto a su barrio:`, '',
    ...orden.slice(0, MAX_EN_CORREO).map(linea),
    ...(n > MAX_EN_CORREO ? ['', `… y ${n - MAX_EN_CORREO} más en la app.`] : []),
    '', `Todos, con sus filtros, en Scouting: ${APP_URL}`, '',
    'Ojo: lo muy barato casi siempre tiene motivo (cargas, ocupación, nuda propiedad, estado). Comprobar antes de llamar.',
    '— Mobia (aviso automático diario)',
  ].join('\n');
  return { asunto, texto };
}

/** Credenciales del buzón desde la caja, solo si existen (igual que arrancar-en-servidor.mjs). */
async function cargarBuzon() {
  try {
    const { clave } = await import('/home/perrix/.config/claves/lib/claves.mjs');
    for (const [v, n] of Object.entries({ IMAP_HOST: 'correo/casasdelmediterraneo/servidor', IMAP_USER: 'correo/casasdelmediterraneo/usuario', IMAP_PASS: 'correo/casasdelmediterraneo/contrasena' })) {
      if (!process.env[v]) { const x = String(clave(n, '') || '').trim(); if (x) process.env[v] = x; }
    }
  } catch {}
}

const almacen = require(path.join(__dirname, '..', '08_App-Acceso', 'src', 'scouting-almacen'));
const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

/** La lista de ciudades guardada desde la app (en la nube, si la hay) → fichero que lee cli.js. */
async function traerCiudades() {
  if (almacen.backend() !== 'nube-ue') return;
  const c = await almacen.leer('ciudades');
  if (c && Array.isArray(c.ciudades) && c.ciudades.length) {
    escribirAtomico(process.env.SCOUT_CIUDADES_JSON || path.join(DIR, 'ciudades.json'), c);
    console.log(`Ciudades del barrido (nube): ${c.ciudades.join(', ')}`);
  }
}

async function main() {
  await require(path.join(__dirname, '..', '08_App-Acceso', 'src', 'nube-desde-caja')).cargar();
  const args = process.argv.slice(2);
  const aPeticion = args[0] === '--a-peticion' ? args[1] || null : null;
  const antes = await almacen.leer('estado').catch(() => null);
  if (antes?.en_marcha && antes.pid && antes.pid !== process.pid && vivo(antes.pid)) {
    console.log(`Ya hay un barrido en marcha (pid ${antes.pid}, desde ${antes.desde}). No se lanza otro.`);
    return;
  }
  const estado = { ...(antes || {}), en_marcha: true, pid: process.pid, desde: new Date().toISOString(), por: aPeticion ? 'peticion' : 'diario' };
  if (aPeticion) estado.peticion_atendida = aPeticion;
  await almacen.guardar('estado', estado);
  let ok = false, nota = null;
  try { await barridoCompleto(args, aPeticion); ok = true; }
  catch (e) { nota = e.message; throw e; }
  finally {
    await almacen.guardar('estado', { ...estado, en_marcha: false, pid: null,
      ultimo: { empezado: estado.desde, terminado: new Date().toISOString(), ok, nota, por: estado.por } }).catch((e) => console.error('Estado:', e.message));
  }
}

async function barridoCompleto(args, aPeticion) {
  let actual, anterior;
  await traerCiudades().catch((e) => console.log('Ciudades de la nube: no se pudieron leer (' + e.message + '); se usa el fichero.'));
  // El buzón se carga ANTES del barrido: `cli.js exportar` lee con él los avisos por correo de los
  // portales (la única vía para Milanuncios, que bloquea el rastreo). Sin buzón, el barrido sigue igual.
  await cargarBuzon();
  console.log(process.env.IMAP_HOST && process.env.IMAP_USER && process.env.IMAP_PASS
    ? `Avisos por correo (Milanuncios y otros): se leen del buzón ${process.env.IMAP_USER}.`
    : 'Avisos por correo (Milanuncios y otros): sin buzón configurado, no se leen.');
  if (args[0] === '--sin-rastrear') { actual = path.resolve(args[1]); anterior = args[2] ? path.resolve(args[2]) : null; }
  else { actual = barrer(); anterior = anteriorA(actual); }

  const hoyJ = leer(actual);
  const antesJ = anterior ? leer(anterior) : null;
  const { total_particulares, nuevos } = comparar(hoyJ, antesJ);
  const resumen = {
    generado: new Date().toISOString(),
    barrido: path.basename(actual), barrido_generado: hoyJ.generado,
    anterior: anterior ? path.basename(anterior) : null, anterior_generado: antesJ?.generado || null,
    total_particulares, n_nuevos: nuevos.length,
    nuevos: nuevos.map((o) => o.url),
    nota: antesJ ? null : 'Primer barrido: no hay uno anterior con el que comparar.',
  };
  escribirAtomico(path.join(DIR, 'actual.json'), hoyJ);
  escribirAtomico(path.join(DIR, 'nuevos-actual.json'), resumen);
  console.log(`Particulares en el barrido: ${total_particulares} · nuevos respecto a ${resumen.anterior || '(ninguno)'}: ${nuevos.length}`);
  // Historial de precio y posibles repetidos (07-10-2026): con todos los barridos guardados.
  try {
    const h = require('./historial').generar(DIR);
    console.log(`Historial: ${h.barridos} barridos · ${h.bajan} han bajado · ${h.suben} han subido · ${h.con_repetido} anuncios con posible repetido`);
  } catch (e) { console.log('Historial: no se pudo calcular: ' + e.message); }

  // Nube de la UE: lo que enseña Scouting, también para la copia de Vercel.
  if (almacen.backend() === 'nube-ue') {
    await almacen.guardar('actual', hoyJ);
    await almacen.guardar('nuevos', resumen);
    try { await almacen.guardar('historial', leer(path.join(DIR, 'historial-actual.json'))); } catch {}
    console.log('Nube UE: barrido subido.');
  }

  // «Rastrear ahora» desde la app: el aviso por correo es solo el de la mañana.
  if (aPeticion) return console.log('Barrido a petición: sin correo.');

  // Aviso por correo
  const para = (process.env.SCOUT_AVISO_PARA || '').trim();
  if (!nuevos.length) return console.log('Sin particulares nuevos: no se envía correo.');
  await cargarBuzon();
  const smtp = require(path.join(__dirname, '..', '08_App-Acceso', 'src', 'correo-smtp'));
  if (!para) return console.log('Correo: falta el destinatario (SCOUT_AVISO_PARA). Solo aviso en la app.');
  if (!smtp.configurado()) return console.log('Correo: falta configurar el buzón de la agencia. Solo aviso en la app.');
  const fecha = new Date(hoyJ.generado || Date.now()).toLocaleDateString('es-ES');
  const anteriorTxt = antesJ ? new Date(antesJ.generado).toLocaleDateString('es-ES') : '—';
  const { asunto, texto } = componerCorreo(nuevos, { fecha, anterior: anteriorTxt });
  const r = await smtp.enviar({ to: para, asunto, texto, fromNombre: 'Mobia' });
  console.log(`Correo enviado a ${para} (${r.messageId}).`);
}

if (require.main === module) main().catch((e) => { console.error('ERROR', e.message); process.exit(1); });
module.exports = { comparar, componerCorreo, anteriorA, cargarBuzon };
