/*
 * Mobia — portal de compradores por la puerta PÚBLICA (18-12-2026), fase 1.
 * Lo llama api/_publico.js; solo atiende estas rutas (el resto sigue dando 404):
 *   GET    /comprar                     → la página (publico/comprar.html)
 *   GET    /api/compradores/opciones    → zonas sugeridas, barrios, tipos y operaciones para el formulario
 *   GET    /api/compradores/zonas?q=    → buscador de zonas (comarcas, barrios y municipios de España)
 *   POST   /api/compradores/alta        → crea la cuenta y abre sesión
 *   POST   /api/compradores/entrar      → abre sesión con email y contraseña
 *   POST   /api/compradores/salir       → cierra la sesión (borra la cookie)
 *   GET    /api/compradores/yo          → su cuenta y su perfil de búsqueda
 *   PUT    /api/compradores/yo          → cambia nombre, teléfono, perfil o avisos
 *   DELETE /api/compradores/yo          → borra la cuenta (pide la contraseña)
 *   GET    /api/compradores/pisos       → «Pisos para ti»: la cartera que encaja con lo que busca (fase 2)
 *   POST   /api/compradores/interes     → «Me interesa»: crea un lead para el agente del inmueble (fase 2)
 * La sesión va por cookie (web) o por «Authorization: Bearer» (app móvil). No envía nada a nadie.
 */
const fs = require('node:fs');
const path = require('node:path');
const auth = require('../src/auth');
const C = require('../src/compradores');
const E = require('../src/emparejar');
const Z = require('../src/zonas');
const scoring = require('../src/scoring');
const { ready } = require('./_data');

const PAGINA = path.join(__dirname, '..', 'publico', 'comprar.html');
const HASH_FALSO = auth.hashPassword('contraseña-que-nadie-tiene');   // para tardar lo mismo si el email no existe

// Topes contra el abuso, como en la página de valoración.
const TOPE_ALTA_HORA = 5, TOPE_ALTA_DIA = 100, TOPE_FALLOS_HORA = 10, TOPE_INTERES_DIA = 20;
const altas = new Map(), fallos = new Map(); let dia = '', delDia = 0;
function contar(mapa, clave, tope, ahora) {
  const lista = (mapa.get(clave) || []).filter((t) => ahora - t < 3600e3);
  mapa.set(clave, lista);
  return lista.length < tope;
}
function permitirAlta(ip, ahora = Date.now()) {
  const hoy = new Date(ahora).toISOString().slice(0, 10);
  if (hoy !== dia) { dia = hoy; delDia = 0; altas.clear(); fallos.clear(); }
  if (delDia >= TOPE_ALTA_DIA || !contar(altas, ip, TOPE_ALTA_HORA, ahora)) return false;
  altas.get(ip).push(ahora); delDia++;
  return true;
}
const puedeIntentar = (claves, ahora = Date.now()) => claves.every((k) => contar(fallos, k, TOPE_FALLOS_HORA, ahora));
const anotarFallo = (claves, ahora = Date.now()) => claves.forEach((k) => fallos.set(k, [...(fallos.get(k) || []), ahora]));
function _reiniciarTopes() { altas.clear(); fallos.clear(); dia = ''; delDia = 0; }

async function compradorDe(req, db) {
  const s = C.comprobar(C.tokenDe(req));
  if (!s) return null;
  const c = await db.getComprador(s.cid);
  return c && c.estado === 'activo' ? c : null;
}

/** Devuelve true si la ruta era del portal (y ya ha respondido). */
async function manejar(req, res, { send, leerCuerpo, ip }) {
  const url = new URL(req.url, 'http://localhost');
  const m = req.method, p = url.pathname;

  if (m === 'GET' && (p === '/comprar' || p === '/comprar.html')) {
    send(res, 200, fs.readFileSync(PAGINA), 'text/html; charset=utf-8');
    return true;
  }
  if (!p.startsWith('/api/compradores/')) return false;
  const ruta = p.slice('/api/compradores/'.length);

  if (m === 'GET' && ruta === 'opciones') {
    send(res, 200, { data: { zonas_sugeridas: Z.SUGERIDAS, barrios: C.nombresBarrios().sort((a, b) => a.localeCompare(b, 'es')), tipos: C.TIPOS, operaciones: C.OPERACIONES, max_zonas: C.MAX_ZONAS } });
    return true;
  }
  if (m === 'GET' && ruta === 'zonas') {
    send(res, 200, { data: Z.buscar(String(url.searchParams.get('q') || '').slice(0, 60)) });
    return true;
  }

  const db = await ready();
  if (typeof db.createComprador !== 'function') { send(res, 503, { error: 'El portal no está disponible ahora mismo.' }); return true; }
  const b = (m === 'POST' || m === 'PUT' || m === 'DELETE') ? await leerCuerpo(req) : {};
  if (b === null) { send(res, 413, { error: 'Demasiados datos.' }); return true; }

  if (m === 'POST' && ruta === 'alta') {
    // Campo trampa: si viene relleno es un robot; se responde «ok» sin guardar nada.
    if (String(b.web || '').trim()) { send(res, 200, { ok: true }); return true; }
    const { datos, error } = C.validarAlta(b);
    if (error) { send(res, 400, { error }); return true; }
    if (!permitirAlta(ip)) { send(res, 429, { error: 'Hemos recibido muchas altas. Inténtalo más tarde o llámanos al 960 660 660.' }); return true; }
    if (await db.getCompradorPorEmail(datos.email)) { send(res, 409, { error: 'Ya hay una cuenta con ese email. Entra con tu contraseña.' }); return true; }
    const row = await db.createComprador(C.nuevoRegistro(datos));
    await db.logActivity({ type: 'comprador_alta', entity: 'comprador', entity_id: row.id, message: `Nuevo comprador en el portal: ${row.nombre} · ${C.resumen(row.perfil)} · ${[row.telefono, row.email].filter(Boolean).join(' · ')}`, agent_id: null });
    const token = C.firmar(row);
    send(res, 200, { ok: true, token, comprador: C.vista(row) }, undefined, { 'Set-Cookie': C.cookie(token) });
    return true;
  }

  if (m === 'POST' && ruta === 'entrar') {
    const email = String(b.email || '').trim().toLowerCase().slice(0, 120);
    const password = typeof b.password === 'string' ? b.password.slice(0, 200) : '';
    const claves = ['ip:' + ip, 'email:' + email];
    if (!puedeIntentar(claves)) { send(res, 429, { error: 'Demasiados intentos. Espera una hora o llámanos al 960 660 660.' }); return true; }
    const c = email ? await db.getCompradorPorEmail(email) : null;
    const bien = c ? auth.verifyPassword(password, c.salt, c.hash) : (auth.verifyPassword(password, HASH_FALSO.salt, HASH_FALSO.hash), false);
    if (!bien || c.estado !== 'activo') { anotarFallo(claves); send(res, 401, { error: 'Email o contraseña incorrectos.' }); return true; }
    await db.updateComprador(c.id, { ultimo_acceso: new Date().toISOString() });
    const token = C.firmar(c);
    send(res, 200, { ok: true, token, comprador: C.vista(c) }, undefined, { 'Set-Cookie': C.cookie(token) });
    return true;
  }

  if (m === 'POST' && ruta === 'salir') { send(res, 200, { ok: true }, undefined, { 'Set-Cookie': C.cookieFuera() }); return true; }

  // Fase 2: «Pisos para ti» y «Me interesa» (crea un lead para el agente del inmueble; no envía nada).
  if (ruta === 'pisos' || ruta === 'interes') {
    const c = await compradorDe(req, db);
    if (!c) { send(res, 401, { error: 'Entra con tu email y contraseña.' }); return true; }
    const cartera = await db.listProperties();
    const pisos = E.emparejar(c.perfil || {}, cartera);
    if (m === 'GET' && ruta === 'pisos') {
      const ya = new Set((c.intereses || []).map((x) => x.ref));
      send(res, 200, { data: pisos.map((x) => ({ ...x, me_interesa: ya.has(x.ref) })), total_cartera: cartera.filter(E.ofrecible).length });
      return true;
    }
    if (m === 'POST' && ruta === 'interes') {
      const ref = String(b.ref || '').slice(0, 40);
      const prop = ref ? await db.getPropertyByRef(ref) : null;
      if (!prop || !E.ofrecible(prop)) { send(res, 404, { error: 'Esa vivienda ya no está disponible.' }); return true; }
      const intereses = c.intereses || [];
      if (intereses.some((x) => x.ref === ref)) { send(res, 200, { ok: true, ya: true }); return true; }
      const hoy = new Date().toISOString().slice(0, 10);
      if (intereses.filter((x) => String(x.fecha).startsWith(hoy)).length >= TOPE_INTERES_DIA) { send(res, 429, { error: 'Hoy ya nos has pedido muchas viviendas. Te llamamos y lo vemos juntos.' }); return true; }
      const perfil = c.perfil || {};
      const budget = perfil.precio_max || prop.price;
      const canal = 'Portal compradores';
      const sc = scoring.leadScore({ budget, price: prop.price, zoneMatch: E.zonaQueEncaja(C.zonasDe(perfil), prop) ? 20 : 14, typeMatch: perfil.tipos?.includes(prop.tipo) ? 16 : 10, urgency: 9, canal });
      const lead = await db.createLead({
        name: c.nombre, first: c.nombre.split(' ')[0], canal, property_ref: prop.ref, budget, tier: sc.tier, score: sc.raw, signals: sc.signals,
        alts: pisos.filter((x) => x.ref !== prop.ref).slice(0, 2).map((x) => x.ref), mins_ago: 0, responded: false, resp_min: null, reply: null,
        phone: c.telefono || '', email: c.email, agent_id: prop.agent_id ?? null, status: 'nuevo', comprador_id: c.id,
      });
      await db.updateComprador(c.id, { intereses: [...intereses, { ref: prop.ref, fecha: new Date().toISOString(), lead_id: lead.id }].slice(-100) });
      await db.logActivity({ type: 'comprador_interes', entity: 'lead', entity_id: lead.id, message: `${c.nombre} (portal) pide información de ${prop.ref} · ${prop.tipo} en ${prop.barrio} · ${[c.telefono, c.email].filter(Boolean).join(' · ')}`, agent_id: prop.agent_id ?? null });
      send(res, 200, { ok: true });
      return true;
    }
  }

  if (ruta === 'yo') {
    const c = await compradorDe(req, db);
    if (!c) { send(res, 401, { error: 'Entra con tu email y contraseña.' }); return true; }
    if (m === 'GET') { send(res, 200, { comprador: C.vista(c) }); return true; }
    if (m === 'PUT') {
      const cambios = {};
      if (b.perfil !== undefined) {
        const { perfil, error } = C.validarPerfil(b.perfil);
        if (error) { send(res, 400, { error }); return true; }
        cambios.perfil = perfil;
      }
      if (b.nombre !== undefined) {
        const nombre = String(b.nombre || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
        if (nombre.length < 2) { send(res, 400, { error: 'Escribe tu nombre.' }); return true; }
        cambios.nombre = nombre;
      }
      if (b.telefono !== undefined) {
        const telefono = String(b.telefono || '').replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 24);
        if (telefono && !C.esTelefono(telefono)) { send(res, 400, { error: 'El teléfono no parece correcto.' }); return true; }
        cambios.telefono = telefono;
      }
      if (typeof b.avisos === 'boolean' && b.avisos !== !!c.avisos) { cambios.avisos = b.avisos; cambios.avisos_fecha = new Date().toISOString(); }
      if (Object.keys(cambios).length) {
        await db.updateComprador(c.id, cambios);
        if (cambios.perfil) await db.logActivity({ type: 'comprador_perfil', entity: 'comprador', entity_id: c.id, message: `${cambios.nombre || c.nombre} cambió lo que busca: ${C.resumen(cambios.perfil)}`, agent_id: null });
      }
      send(res, 200, { ok: true, comprador: C.vista({ ...c, ...cambios }) });
      return true;
    }
    if (m === 'DELETE') {
      if (!auth.verifyPassword(typeof b.password === 'string' ? b.password : '', c.salt, c.hash)) { send(res, 401, { error: 'La contraseña no es correcta.' }); return true; }
      await db.deleteComprador(c.id);
      await db.logActivity({ type: 'comprador_baja', entity: 'comprador', entity_id: c.id, message: `Un comprador borró su cuenta del portal (#${c.id})`, agent_id: null });
      send(res, 200, { ok: true }, undefined, { 'Set-Cookie': C.cookieFuera() });
      return true;
    }
  }
  send(res, 404, { error: 'No encontrado' });
  return true;
}

module.exports = { manejar, _internals: { permitirAlta, _reiniciarTopes, TOPE_ALTA_HORA, TOPE_FALLOS_HORA, TOPE_INTERES_DIA } };
