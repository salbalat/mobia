/*
 * Prueba del portal de compradores, fase 2 (src/emparejar.js y /api/compradores/{pisos,interes}):
 * qué pisos le encajan a cada comprador, qué ve de cada ficha y que «Me interesa» crea un lead
 * para el agente del inmueble sin enviar nada. SQLite temporal; no toca datos reales.
 *   node probar-emparejar.js            (desde 08_App-Acceso)
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mia-emparejar-'));
process.env.MIA_SQLITE = path.join(dir, 'prueba.db');
const publico = require('./api/_publico');
const interna = require('./api/index');
const E = require('./src/emparejar');
const auth = require('./src/auth');
const { ready } = require('./api/_data');
const ok = (c, msg) => { console.log((c ? '  ✓ ' : '  ✗ ') + msg); if (!c) process.exitCode = 1; };

const P = (o) => ({ ref: 'X', tipo: 'Piso', barrio: 'Russafa', m2: 90, hab: 3, banos: 2, price: 280000, estado: 'pub', agent_id: 2, dias: 10, visitas: 3, sugerencia: 'Mantener', ...o });
const PERFIL = { operacion: 'Comprar', zonas: ['Russafa'], tipos: ['Piso'], precio_max: 300000, m2_min: 80, hab_min: 2 };

(async () => {
  console.log('Reglas de encaje');
  ok(E.puntuar(PERFIL, P()).encaja, 'piso en su barrio, tipo, precio, metros y habitaciones → encaja');
  ok(!E.puntuar(PERFIL, P({ barrio: 'Benimaclet' })).encaja, 'otro barrio → no');
  ok(!E.puntuar(PERFIL, P({ tipo: 'Ático' })).encaja, 'otro tipo → no');
  ok(E.puntuar(PERFIL, P({ price: 314000 })).encaja && !E.puntuar(PERFIL, P({ price: 316000 })).encaja, 'precio: hasta un 5 % por encima sí, más no');
  ok(E.puntuar(PERFIL, P({ m2: 72 })).encaja && !E.puntuar(PERFIL, P({ m2: 71 })).encaja, 'metros: hasta el 90 % de lo pedido sí, menos no');
  ok(!E.puntuar(PERFIL, P({ hab: 1 })).encaja, 'menos habitaciones → no');
  const sinHab = E.puntuar(PERFIL, P({ hab: null }));
  ok(sinHab.encaja && sinHab.motivos.includes('Habitaciones sin confirmar'), 'ficha sin habitaciones: encaja y lo dice');
  ok(!E.puntuar(PERFIL, P({ estado: 'vendido' })).encaja && !E.puntuar(PERFIL, P({ visible_portal: false })).encaja, 'vendido u oculto en el portal → no');
  ok(!E.puntuar({ ...PERFIL, operacion: 'Alquilar' }, P()).encaja && E.puntuar({ ...PERFIL, operacion: 'Alquilar', precio_max: 1500 }, P({ operacion: 'Alquiler', price: 1200 })).encaja, 'compra y alquiler no se mezclan');
  ok(E.puntuar({ operacion: 'Comprar' }, P()).encaja, 'perfil vacío: le encaja todo lo de venta');
  ok(E.puntuar(PERFIL, P({ price: 290000 })).puntos > E.puntuar(PERFIL, P({ price: 150000 })).puntos, 'más puntos cuanto mejor aprovecha su presupuesto');
  const pub = E.fichaPublica(P({ fotos: ['https://ejemplo.com/a.jpg', 'javascript:alert(1)'] }));
  ok(!('agent_id' in pub) && !('dias' in pub) && !('visitas' in pub) && !('sugerencia' in pub), 'la ficha pública no lleva datos internos');
  ok(pub.fotos.length === 1 && pub.fotos[0].startsWith('https://'), 'solo fotos https');
  const orden = E.emparejar(PERFIL, [P({ ref: 'A', price: 150000 }), P({ ref: 'B', price: 295000 }), P({ ref: 'C', barrio: 'El Carmen' })]);
  ok(orden.map((x) => x.ref).join() === 'B,A', 'ordena de más a menos puntos y quita lo que no encaja');

  console.log('Zonas escritas a mano');
  const Z = (zonas, o) => E.puntuar({ operacion: 'Comprar', zonas }, P(o)).encaja;
  ok(Z(['Valencia'], {}) && Z(['València'], {}) && Z(['valencia capital'], {}), '«Valencia» (con o sin acento) encaja con los barrios de València');
  ok(Z(['russafa'], {}) && Z(['Russafa, Valencia'], {}) && !Z(['Russafa, Valencia'], { barrio: 'Benimaclet' }), 'barrio escrito a mano; en «Russafa, Valencia» manda Russafa');
  ok(Z(['Mestalla'], { barrio: 'Mestalla / Pla del Real' }), 'parte del nombre del barrio («Mestalla») vale');
  ok(!Z(['Madrid'], {}) && Z(['Madrid'], { barrio: 'Salamanca', ciudad: 'Madrid' }), 'Madrid solo encaja con fichas de Madrid');
  ok(!Z(['Valencia de Alcántara'], {}), 'un pueblo que se llama parecido no encaja');
  ok(Z(['Javia'], { barrio: 'Arenal', ciudad: 'Xàbia' }) && Z(['Jávea'], { barrio: 'Arenal', ciudad: 'Xàbia' }) && Z(['Xàbia'], { barrio: 'Arenal', ciudad: 'Jávea' }), 'Xàbia = Jávea = «Javia»');
  ok(Z(['Marina Alta'], { barrio: 'Centro', ciudad: 'Dénia' }) && Z(['Marina Alta'], { barrio: 'Centro', ciudad: 'Moraira' }) && !Z(['Marina Alta'], {}), 'Marina Alta cubre Dénia, Moraira…, no València');
  ok(Z(['Alicante'], { barrio: 'Centro', ciudad: 'Calp' }) && Z(['Provincia de Valencia'], { barrio: 'Centro', ciudad: 'Gandia' }), 'provincias');
  ok(E.puntuar({ operacion: 'Comprar', barrios: ['Russafa'] }, P()).encaja && !E.puntuar({ operacion: 'Comprar', barrios: ['Russafa'] }, P({ barrio: 'Benimaclet' })).encaja, 'perfiles antiguos con «barrios» siguen funcionando');
  const ZB = require('./src/zonas');
  ok(ZB.buscar('jav')[0].nombre === 'Xàbia' && ZB.buscar('marina a')[0].nombre === 'Marina Alta' && ZB.buscar('madr').some((x) => x.nombre === 'Madrid'), 'buscador de zonas: Xàbia, Marina Alta, Madrid');

  console.log('Por la puerta pública');
  const srv = http.createServer(publico).listen(0, '127.0.0.1');
  const sint = http.createServer(interna).listen(0, '127.0.0.1');
  await Promise.all([srv, sint].map((s) => new Promise((r) => s.once('listening', r))));
  const pedir = async (s, ruta, { metodo, cuerpo, cab = {} } = {}) => {
    const r = await fetch(`http://127.0.0.1:${s.address().port}${ruta}`, { method: metodo || (cuerpo === undefined ? 'GET' : 'POST'), headers: { 'Content-Type': 'application/json', ...cab }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  };
  const db = await ready();
  const cartera = await db.listProperties();
  const ejemplo = cartera[0];
  ok(cartera.length > 0 && ejemplo.hab > 0, 'la cartera de prueba lleva habitaciones');

  ok((await pedir(srv, '/api/compradores/pisos')).status === 401, 'sin sesión → 401');
  const alta = await pedir(srv, '/api/compradores/alta', { cuerpo: { nombre: 'Pablo Prueba', email: 'pablo@ejemplo.com', telefono: '+34 622 333 444', password: 'una-clave-larga', acepta: true, perfil: { operacion: 'Comprar', barrios: [ejemplo.barrio], precio_max: ejemplo.price } }, cab: { 'X-Forwarded-For': '203.0.113.20' } });
  const bearer = { Authorization: 'Bearer ' + alta.body.token };
  const pisos = await pedir(srv, '/api/compradores/pisos', { cab: bearer });
  ok(pisos.status === 200 && pisos.body.data.some((x) => x.ref === ejemplo.ref), 'GET pisos: le sale el inmueble de su barrio y precio');
  ok(pisos.body.data.every((x) => x.barrio === ejemplo.barrio && x.precio <= ejemplo.price * 1.05), 'todos los que salen cumplen su barrio y su precio');
  ok(pisos.body.data.every((x) => !('agent_id' in x) && !('sugerencia' in x)), 'sin datos internos de la agencia');
  ok(typeof pisos.body.total_cartera === 'number', 'dice cuántos hay en la cartera');

  console.log('Me interesa');
  const leads0 = (await db.listLeads()).length;
  ok((await pedir(srv, '/api/compradores/interes', { cuerpo: { ref: 'NO-EXISTE' }, cab: bearer })).status === 404, 'inmueble que no existe → 404');
  const int = await pedir(srv, '/api/compradores/interes', { cuerpo: { ref: ejemplo.ref }, cab: bearer });
  ok(int.status === 200 && int.body.ok, 'pulsa «Me interesa» → ok');
  const leads = await db.listLeads();
  const lead = leads.find((l) => l.canal === 'Portal compradores');
  ok(leads.length === leads0 + 1 && !!lead, 'entra un lead nuevo con canal «Portal compradores»');
  ok(lead && lead.property_ref === ejemplo.ref && lead.agent_id === ejemplo.agent_id && lead.phone === '+34 622 333 444', 'para el agente del inmueble, con su teléfono');
  ok(lead && lead.responded === false && !lead.reply, 'sin respuesta automática: no se le envía nada');
  ok((await pedir(srv, '/api/compradores/interes', { cuerpo: { ref: ejemplo.ref }, cab: bearer })).body.ya === true && (await db.listLeads()).length === leads0 + 1, 'pulsar otra vez no duplica el lead');
  const again = await pedir(srv, '/api/compradores/pisos', { cab: bearer });
  ok(again.body.data.find((x) => x.ref === ejemplo.ref).me_interesa === true, 'la ficha queda marcada como «Me interesa»');
  const act = (await db.listActivities(5)).find((a) => a.type === 'comprador_interes');
  ok(act && act.message.includes(ejemplo.ref), 'queda en la actividad de la agencia');

  console.log('Panel de la agencia');
  const ses = auth.sign({ uid: 1, role: 'direccion', agent_id: null, name: 'Dirección', username: 'direccion' });
  const lista = await pedir(sint, '/api/compradores', { cab: { Cookie: 'mia_session=' + ses } });
  const pablo = lista.body.data.find((c) => c.email === 'pablo@ejemplo.com');
  ok(pablo && pablo.encajan.some((x) => x.ref === ejemplo.ref), 'dice qué inmuebles le encajan');
  ok(pablo && pablo.intereses.some((x) => x.ref === ejemplo.ref), 'y de cuáles pidió información');

  srv.close(); sint.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(process.exitCode ? '\nHAY FALLOS' : '\nTodo bien');
  process.exit();
})();
