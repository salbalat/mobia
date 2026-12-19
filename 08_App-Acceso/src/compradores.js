/*
 * Mobia — portal de compradores (18-12-2026), fase 1: registro y «qué busco».
 * Lógica sin red: validar el alta y el perfil de búsqueda, la sesión del comprador y lo
 * que se le enseña. Lo usa la puerta pública (api/_compradores.js) y, más adelante, la app móvil.
 *
 * La sesión del comprador NO es la de la agencia: va firmada con otra clave (derivada de
 * SESSION_SECRET) y lleva tipo «comprador», así que un token de comprador nunca abre el panel.
 */
const crypto = require('node:crypto');
const auth = require('./auth');
const { BARRIOS } = require('./avm');

const OPERACIONES = ['Comprar', 'Alquilar'];
const TIPOS = ['Piso', 'Ático', 'Dúplex', 'Estudio', 'Casa / Chalet'];
const DURACION = 30 * 24 * 3600;   // 30 días: el comprador entra desde el móvil y no queremos pedirle la clave cada día
const COOKIE = 'mia_comprador';
const TEXTO_PRIVACIDAD = 'Política de privacidad del portal de compradores';

const CLAVE = crypto.createHmac('sha256', process.env.SESSION_SECRET || 'mediterra-dev-secret-cambiar').update('portal-compradores').digest();

/* ---- sesión ---- */
function firmar(comprador, ahora = Date.now()) {
  const p = Buffer.from(JSON.stringify({ tipo: 'comprador', cid: comprador.id, exp: ahora + DURACION * 1000 })).toString('base64url');
  return p + '.' + crypto.createHmac('sha256', CLAVE).update(p).digest('base64url');
}
function comprobar(token, ahora = Date.now()) {
  if (typeof token !== 'string' || token.indexOf('.') < 0) return null;
  const [p, sig] = token.split('.');
  const bueno = crypto.createHmac('sha256', CLAVE).update(p).digest('base64url');
  const a = Buffer.from(sig || ''), b = Buffer.from(bueno);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const o = JSON.parse(Buffer.from(p, 'base64url').toString());
    if (o.tipo !== 'comprador' || !o.cid || !o.exp || ahora > o.exp) return null;
    return o;
  } catch { return null; }
}
/** El token llega por cabecera (app móvil: «Authorization: Bearer …») o por cookie (web). */
function tokenDe(req) {
  const h = String(req.headers.authorization || '');
  if (/^Bearer\s+/i.test(h)) return h.replace(/^Bearer\s+/i, '').trim();
  return auth.parseCookies(req)[COOKIE] || '';
}
const cookie = (token) => `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${DURACION}`;
const cookieFuera = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

/* ---- validación ---- */
const texto = (v, max) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const entero = (v, min, max) => { if (v === '' || v === null || v === undefined) return null; const n = Math.round(Number(v)); return Number.isFinite(n) && n >= min && n <= max ? n : null; };
const esEmail = (s) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(s);
const esTelefono = (s) => (s.replace(/[^\d]/g, '').length >= 9) && /^[+\d][\d\s().-]{7,20}$/.test(s);
const nombresBarrios = () => BARRIOS.map((b) => b.name);
const MAX_ZONAS = 15;
const normal = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9ñ]+/g, ' ').trim();

/** Zonas escritas por el comprador (ciudad, barrio, pueblo…): texto libre limpio, sin repetir. */
function limpiarZonas(lista) {
  const vistas = new Set(), out = [];
  for (const z of Array.isArray(lista) ? lista : []) {
    const t = texto(z, 60);
    const n = normal(t);
    if (n.length < 2 || vistas.has(n)) continue;
    vistas.add(n); out.push(t);
    if (out.length >= MAX_ZONAS) break;
  }
  return out;
}
/** Zonas de un perfil; los perfiles antiguos guardaban «barrios». */
const zonasDe = (perfil = {}) => (perfil.zonas?.length ? perfil.zonas : perfil.barrios || []);
const listaDe = (v, validos, max) => [...new Set((Array.isArray(v) ? v : []).filter((x) => validos.includes(x)))].slice(0, max);

/** Perfil de búsqueda limpio. Todo es opcional salvo la operación; lo que no encaja se descarta. */
function validarPerfil(b = {}) {
  const perfil = {
    operacion: OPERACIONES.includes(b.operacion) ? b.operacion : 'Comprar',
    // Cualquier sitio: «Valencia», «Madrid», «Russafa», «cerca del mar»… («barrios» es el nombre antiguo).
    zonas: limpiarZonas([...(Array.isArray(b.zonas) ? b.zonas : []), ...(Array.isArray(b.barrios) ? b.barrios : [])]),
    tipos: listaDe(b.tipos, TIPOS, TIPOS.length),
    precio_max: entero(b.precio_max, 100, 20000000),
    m2_min: entero(b.m2_min, 10, 2000),
    hab_min: entero(b.hab_min, 0, 10),
    notas: texto(b.notas, 400),
  };
  if (b.precio_max !== undefined && b.precio_max !== '' && b.precio_max !== null && perfil.precio_max === null) return { error: 'El precio máximo no parece correcto.' };
  if (b.m2_min !== undefined && b.m2_min !== '' && b.m2_min !== null && perfil.m2_min === null) return { error: 'Los metros mínimos no parecen correctos.' };
  return { perfil };
}

/** Alta: nombre, email, contraseña, teléfono opcional, aceptar la privacidad y, si quiere, el perfil. */
function validarAlta(b = {}) {
  const d = {
    nombre: texto(b.nombre, 80),
    email: texto(b.email, 120).toLowerCase(),
    telefono: texto(b.telefono, 24),
    password: typeof b.password === 'string' ? b.password : '',
  };
  if (d.nombre.length < 2) return { error: 'Escribe tu nombre.' };
  if (!esEmail(d.email)) return { error: 'El email no parece correcto.' };
  if (d.telefono && !esTelefono(d.telefono)) return { error: 'El teléfono no parece correcto.' };
  if (d.password.length < 8) return { error: 'La contraseña tiene que tener al menos 8 caracteres.' };
  if (d.password.length > 200) return { error: 'La contraseña es demasiado larga.' };
  if (b.acepta !== true) return { error: 'Para registrarte tienes que aceptar la política de privacidad.' };
  const { perfil, error } = validarPerfil(b.perfil || {});
  if (error) return { error };
  return { datos: { ...d, perfil, avisos: b.avisos === true } };
}

/** Registro listo para guardar (con la contraseña ya convertida en hash). */
function nuevoRegistro(d, ahora = new Date()) {
  const { password, ...resto } = d;
  return {
    ...resto, ...auth.hashPassword(password),
    consentimiento: { acepta: true, fecha: ahora.toISOString(), texto: TEXTO_PRIVACIDAD },
    avisos_fecha: d.avisos ? ahora.toISOString() : null,
    estado: 'activo',
  };
}

/** Lo que ve el propio comprador o la agencia: nunca el hash ni la sal. */
function vista({ salt, hash, ...c }) { return c; }

/** Frase corta del perfil, para el panel y para el registro de actividad. */
function resumen(perfil = {}) {
  const partes = [perfil.operacion || 'Comprar'];
  if (perfil.tipos?.length) partes.push(perfil.tipos.join('/').toLowerCase());
  const zonas = zonasDe(perfil);
  partes.push(zonas.length ? 'en ' + zonas.join(', ') : 'en cualquier zona');
  if (perfil.precio_max) partes.push('hasta ' + perfil.precio_max.toLocaleString('es-ES') + ' €');
  if (perfil.m2_min) partes.push('desde ' + perfil.m2_min + ' m²');
  if (perfil.hab_min) partes.push(perfil.hab_min + '+ hab.');
  return partes.join(' · ');
}

module.exports = { OPERACIONES, TIPOS, COOKIE, DURACION, TEXTO_PRIVACIDAD, firmar, comprobar, tokenDe, cookie, cookieFuera, validarPerfil, validarAlta, nuevoRegistro, vista, resumen, nombresBarrios, esTelefono, limpiarZonas, zonasDe, normal, MAX_ZONAS };
