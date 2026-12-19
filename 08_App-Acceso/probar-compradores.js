/*
 * Prueba del portal de compradores por la puerta PÚBLICA (api/_compradores.js, fase 1):
 * alta, entrar, «qué busco», borrar cuenta, topes y que la sesión del comprador no abre la app.
 * Arranca las dos puertas en puertos libres sobre un SQLite temporal. No toca datos reales.
 *   node probar-compradores.js            (desde 08_App-Acceso)
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mia-compradores-'));
process.env.MIA_SQLITE = path.join(dir, 'prueba.db');
const publico = require('./api/_publico');
const interna = require('./api/index');
const compradores = require('./api/_compradores');
const C = require('./src/compradores');
const auth = require('./src/auth');
const { ready } = require('./api/_data');
const ok = (c, msg) => { console.log((c ? '  ✓ ' : '  ✗ ') + msg); if (!c) process.exitCode = 1; };

const ALTA = { nombre: 'Lucía Prueba', email: 'Lucia@Ejemplo.com', telefono: '+34 611 000 111', password: 'una-clave-larga', acepta: true, perfil: { operacion: 'Comprar', zonas: ['Russafa', ' russafa ', '<b>Xàbia</b>', 'Marina Alta', 'x'], tipos: ['Piso', 'Castillo'], precio_max: 300000, m2_min: 70, hab_min: 2 } };

async function puerta(handler) {
  const srv = http.createServer(handler).listen(0, '127.0.0.1');
  await new Promise((r) => srv.once('listening', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const pedir = async (ruta, { metodo, cuerpo, cab = {} } = {}) => {
    const r = await fetch(base + ruta, { method: metodo || (cuerpo === undefined ? 'GET' : 'POST'), headers: { 'Content-Type': 'application/json', ...cab }, body: cuerpo === undefined ? undefined : (typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo)) });
    const tipo = r.headers.get('content-type') || '';
    return { status: r.status, h: r.headers, body: tipo.includes('json') ? await r.json() : await r.text() };
  };
  return { srv, pedir };
}

(async () => {
  const pub = await puerta(publico);
  const int = await puerta(interna);
  const pedir = pub.pedir;
  const ip = (n) => ({ 'X-Forwarded-For': '203.0.113.' + n });

  console.log('Página y opciones');
  const pag = await pedir('/comprar');
  ok(pag.status === 200 && pag.body.includes('Dinos qué casa buscas'), 'GET /comprar da la página del portal');
  ok((pag.h.get('content-security-policy') || '').includes("frame-ancestors 'none'"), 'lleva las cabeceras de seguridad de la puerta pública');
  const opc = await pedir('/api/compradores/opciones');
  ok(opc.body.data.barrios.includes('Russafa') && opc.body.data.zonas_sugeridas.includes('Marina Alta') && opc.body.data.tipos.includes('Piso'), 'opciones: zonas sugeridas, barrios y tipos');
  const zb = await pedir('/api/compradores/zonas?q=jav');
  ok(zb.status === 200 && zb.body.data[0].nombre === 'Xàbia', 'buscador de zonas sin sesión: «jav» → Xàbia');
  ok((await pedir('/')).status === 200, 'la página de valoración sigue en /');

  console.log('Alta');
  const mal = async (cambio, msg) => ok((await pedir('/api/compradores/alta', { cuerpo: { ...ALTA, ...cambio }, cab: ip(1) })).status === 400, msg);
  await mal({ acepta: false }, 'sin aceptar privacidad → 400');
  await mal({ email: 'no-es-email' }, 'email incorrecto → 400');
  await mal({ password: 'corta' }, 'contraseña de menos de 8 → 400');
  await mal({ nombre: '' }, 'sin nombre → 400');
  await mal({ perfil: { precio_max: 'mucho' } }, 'precio que no es número → 400');
  const trampa = await pedir('/api/compradores/alta', { cuerpo: { ...ALTA, email: 'robot@spam.com', web: 'http://spam' }, cab: ip(2) });
  ok(trampa.status === 200 && !trampa.body.token, 'campo trampa: responde ok y no crea cuenta');
  const alta = await pedir('/api/compradores/alta', { cuerpo: { ...ALTA, nombre: 'Lucía <b>Prueba</b>' }, cab: ip(3) });
  ok(alta.status === 200 && alta.body.token, 'alta buena: cuenta creada y sesión abierta');
  ok((alta.h.get('set-cookie') || '').includes('mia_comprador=') && (alta.h.get('set-cookie') || '').includes('HttpOnly'), 'deja la cookie de sesión (HttpOnly)');
  const yo0 = alta.body.comprador;
  ok(yo0.email === 'lucia@ejemplo.com', 'el email se guarda en minúsculas');
  ok(!yo0.nombre.includes('<'), 'el nombre se guarda sin etiquetas HTML');
  ok(!('hash' in yo0) && !('salt' in yo0), 'nunca devuelve el hash ni la sal');
  ok(yo0.perfil.zonas.join('|') === 'Russafa|b Xàbia /b|Marina Alta' && yo0.perfil.tipos.join() === 'Piso', 'zonas libres limpias y sin repetir; tipos inventados se descartan');
  ok(yo0.consentimiento && yo0.consentimiento.acepta === true && yo0.avisos === false, 'consentimiento apuntado; avisos apagados si no los pide');
  ok((await pedir('/api/compradores/alta', { cuerpo: ALTA, cab: ip(4) })).status === 409, 'el mismo email otra vez → 409');
  const db = await ready();
  const act = (await db.listActivities(5)).find((a) => a.type === 'comprador_alta');
  ok(act && act.message.includes('Nuevo comprador en el portal') && act.message.includes('Russafa'), 'queda en la actividad de la agencia');

  console.log('Sesión');
  const bearer = { Authorization: 'Bearer ' + alta.body.token };
  ok((await pedir('/api/compradores/yo')).status === 401, 'sin sesión → 401');
  ok((await pedir('/api/compradores/yo', { cab: { Authorization: 'Bearer basura.firma' } })).status === 401, 'token falso → 401');
  ok((await pedir('/api/compradores/yo', { cab: bearer })).body.comprador.nombre === yo0.nombre, 'con «Authorization: Bearer» (app móvil) entra');
  ok((await pedir('/api/compradores/yo', { cab: { Cookie: 'mia_comprador=' + alta.body.token } })).status === 200, 'con la cookie (web) entra');
  const caducado = C.firmar({ id: yo0.id }, Date.now() - 31 * 864e5);
  ok((await pedir('/api/compradores/yo', { cab: { Authorization: 'Bearer ' + caducado } })).status === 401, 'sesión de hace más de 30 días → 401');
  const deAgencia = auth.sign({ uid: 1, role: 'direccion', cid: yo0.id, tipo: 'comprador' });
  ok((await pedir('/api/compradores/yo', { cab: { Authorization: 'Bearer ' + deAgencia } })).status === 401, 'un token de la agencia no vale como comprador');

  console.log('La sesión del comprador no abre la app de la agencia');
  ok((await int.pedir('/api/me', { cab: { Cookie: 'mia_session=' + alta.body.token } })).status === 401, 'token de comprador en la cookie de la agencia → 401');
  ok((await int.pedir('/api/compradores', { cab: { Cookie: 'mia_session=' + alta.body.token } })).status === 401, 'la lista de compradores no se ve con sesión de comprador');
  for (const ruta of ['/api/opportunities', '/api/properties', '/api/compradores']) ok((await pedir(ruta, { cab: bearer })).status === 404, `${ruta} da 404 por la puerta pública`);

  console.log('Entrar');
  const fallo = await pedir('/api/compradores/entrar', { cuerpo: { email: 'lucia@ejemplo.com', password: 'mala' }, cab: ip(5) });
  ok(fallo.status === 401 && fallo.body.error === 'Email o contraseña incorrectos.', 'contraseña mala → 401');
  ok((await pedir('/api/compradores/entrar', { cuerpo: { email: 'nadie@ejemplo.com', password: 'una-clave-larga' }, cab: ip(5) })).body.error === 'Email o contraseña incorrectos.', 'email que no existe → el mismo mensaje');
  const ent = await pedir('/api/compradores/entrar', { cuerpo: { email: 'LUCIA@ejemplo.com ', password: 'una-clave-larga' }, cab: ip(5) });
  ok(ent.status === 200 && ent.body.token && ent.body.comprador.id === yo0.id, 'email y contraseña buenos → entra');

  console.log('Qué busco');
  const put = await pedir('/api/compradores/yo', { metodo: 'PUT', cuerpo: { perfil: { operacion: 'Alquilar', zonas: ['El Carmen'], precio_max: 1200, notas: 'Con <terraza>' }, avisos: true, telefono: '' }, cab: bearer });
  ok(put.status === 200 && put.body.comprador.perfil.operacion === 'Alquilar' && put.body.comprador.perfil.zonas[0] === 'El Carmen', 'cambia el perfil');
  ok(put.body.comprador.avisos === true && !!put.body.comprador.avisos_fecha, 'avisos encendidos con su fecha');
  ok(!put.body.comprador.perfil.notas.includes('<'), 'las notas se guardan sin etiquetas');
  ok((await pedir('/api/compradores/yo', { metodo: 'PUT', cuerpo: { telefono: '12' }, cab: bearer })).status === 400, 'teléfono incorrecto → 400');
  const guardado = await db.getComprador(yo0.id);
  ok(guardado.perfil.precio_max === 1200 && guardado.telefono === '', 'queda guardado en el almacén');

  console.log('La agencia lo ve en su panel');
  const ses = auth.sign({ uid: 2, role: 'vendedor', agent_id: 1, name: 'Ana M.', username: 'ana' });
  const lista = await int.pedir('/api/compradores', { cab: { Cookie: 'mia_session=' + ses } });
  ok(lista.status === 200 && lista.body.data.length === 1 && lista.body.data[0].resumen.includes('Alquilar'), 'GET /api/compradores con sesión de la agencia');
  ok(!('hash' in lista.body.data[0]) && !('salt' in lista.body.data[0]), 'sin hash ni sal');
  ok((await int.pedir('/api/compradores')).status === 401, 'sin sesión de la agencia → 401');

  console.log('Topes');
  compradores._internals._reiniciarTopes();
  let ultimo;
  for (let i = 0; i <= compradores._internals.TOPE_FALLOS_HORA; i++) ultimo = await pedir('/api/compradores/entrar', { cuerpo: { email: 'lucia@ejemplo.com', password: 'mala' + i }, cab: ip(9) });
  ok(ultimo.status === 429, `el intento ${compradores._internals.TOPE_FALLOS_HORA + 1}º fallido en una hora → 429`);
  compradores._internals._reiniciarTopes();
  for (let i = 0; i <= compradores._internals.TOPE_ALTA_HORA; i++) ultimo = await pedir('/api/compradores/alta', { cuerpo: { ...ALTA, email: `a${i}@ejemplo.com` }, cab: ip(10) });
  ok(ultimo.status === 429, `el alta ${compradores._internals.TOPE_ALTA_HORA + 1}ª de la misma dirección en una hora → 429`);
  ok((await pedir('/api/compradores/alta', { cuerpo: 'x'.repeat(20000), cab: ip(11) })).status === 413, 'cuerpo demasiado grande → 413');

  console.log('Borrar la cuenta');
  ok((await pedir('/api/compradores/yo', { metodo: 'DELETE', cuerpo: { password: 'mala' }, cab: bearer })).status === 401, 'con contraseña mala no borra');
  const baja = await pedir('/api/compradores/yo', { metodo: 'DELETE', cuerpo: { password: 'una-clave-larga' }, cab: bearer });
  ok(baja.status === 200 && !(await db.getComprador(yo0.id)), 'con su contraseña se borra');
  ok((await pedir('/api/compradores/yo', { cab: bearer })).status === 401, 'y su sesión deja de valer');

  pub.srv.close(); int.srv.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(process.exitCode ? '\nHAY FALLOS' : '\nTodo bien');
  process.exit();
})();
