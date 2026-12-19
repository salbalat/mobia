/*
 * Mobia — puerta PÚBLICA (17-12-2026): la página «Soy propietario · Valoración IA».
 * Va por un enchufe propio (MIA_SOCKET_PUBLICO), distinto del de la agencia, y solo responde a:
 *   GET  /                          → la página (publico/valoracion.html)
 *   GET  /logo.png, /logo-white.png → sus imágenes (solo ficheros de publico/)
 *   GET  /api/publico/barrios       → barrios del motor de valoración
 *   POST /api/publico/estimacion    → estimación orientativa (avm), no guarda nada
 *   POST /api/publico/solicitud     → guarda al propietario como oportunidad «nueva», sin asignar
 *   /comprar y /api/compradores/*   → portal de compradores (api/_compradores.js, 18-12-2026)
 * Todo lo demás (login, panel, datos de la agencia) da 404 por esta puerta.
 */
const fs = require('node:fs');
const path = require('node:path');
const avm = require('../src/avm');
const { ready } = require('./_data');
const compradores = require('./_compradores');

const PUB = path.join(__dirname, '..', 'publico');
const MIME = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const SEGURIDAD = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self'; form-action 'self'; frame-ancestors 'none'",
};
const SENAL_WEB = { t: 'Pide valoración en la web', w: 34, desc: 'Rellenó la página pública de valoración y dejó su contacto' };
const TIPOS = ['Piso', 'Ático', 'Casa / Chalet', 'Apartamento', 'Local / Otro'];
const OPERACIONES = ['Vender', 'Alquilar', 'No lo tengo claro'];
const ESTADOS = Object.keys(avm.ESTADOS);

// Topes contra el abuso: por dirección (si llega) y en total por día.
const TOPE_IP_HORA = 5, TOPE_DIA = 60, MAX_CUERPO = 8 * 1024;
const visto = new Map(); let dia = '', delDia = 0;
function permitir(ip, ahora = Date.now()) {
  const hoy = new Date(ahora).toISOString().slice(0, 10);
  if (hoy !== dia) { dia = hoy; delDia = 0; visto.clear(); }
  if (delDia >= TOPE_DIA) return false;
  const lista = (visto.get(ip) || []).filter((t) => ahora - t < 3600e3);
  if (lista.length >= TOPE_IP_HORA) return false;
  lista.push(ahora); visto.set(ip, lista); delDia++;
  return true;
}
function _reiniciarTopes() { visto.clear(); dia = ''; delDia = 0; }

function send(res, code, data, tipo, extra) {
  res.writeHead(code, { ...SEGURIDAD, 'Content-Type': tipo || 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...(extra || {}) });
  res.end(typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data));
}
function leerCuerpo(req) {
  return new Promise((resolve) => {
    let b = '', grande = false;
    req.on('data', (c) => { if (grande) return; b += c; if (b.length > MAX_CUERPO) { grande = true; b = ''; } });
    req.on('end', () => { if (grande) return resolve(null); try { resolve(JSON.parse(b || '{}')); } catch { resolve({}); } });
  });
}
const texto = (v, max) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const entero = (v, min, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= min && n <= max ? n : null; };
const deLista = (v, lista, porDefecto) => (lista.includes(v) ? v : porDefecto);
const esEmail = (s) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(s);
const esTelefono = (s) => (s.replace(/[^\d]/g, '').length >= 9) && /^[+\d][\d\s().-]{7,20}$/.test(s);

/** Comprueba y limpia los datos del formulario. Devuelve { datos } o { error }. */
function validar(b) {
  const barrios = avm.BARRIOS.map((x) => x.name);
  const d = {
    nombre: texto(b.nombre, 80),
    direccion: texto(b.direccion, 140),
    barrio: deLista(b.barrio, barrios, ''),
    tipo: deLista(b.tipo, TIPOS, 'Piso'),
    operacion: deLista(b.operacion, OPERACIONES, 'Vender'),
    m2: entero(b.m2, 15, 2000),
    hab: entero(b.hab, 0, 20),
    estado: deLista(b.estado, ESTADOS, 'Buen estado'),
    telefono: texto(b.telefono, 24),
    email: texto(b.email, 120).toLowerCase(),
  };
  if (d.nombre.length < 2) return { error: 'Escribe tu nombre.' };
  if (!d.barrio) return { error: 'Elige el barrio de la vivienda.' };
  if (!d.m2) return { error: 'Indica los metros cuadrados (entre 15 y 2.000).' };
  if (d.telefono && !esTelefono(d.telefono)) return { error: 'El teléfono no parece correcto.' };
  if (d.email && !esEmail(d.email)) return { error: 'El email no parece correcto.' };
  if (!d.telefono && !d.email) return { error: 'Déjanos un teléfono o un email para poder contactarte.' };
  if (b.acepta !== true) return { error: 'Para enviarla tienes que aceptar la política de privacidad.' };
  return { datos: d };
}

function estimar(d) {
  const v = avm.valuation({ barrio: d.barrio, m2: d.m2, estado: d.estado, planta: 'Intermedia', hab: d.hab || undefined });
  return { valor: v.value, min: v.min, max: v.max, ppm: v.ppm, base: v.base, barrio: d.barrio, m2: d.m2 };
}

module.exports = async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const m = req.method;
    const p = url.pathname;

    if (m === 'GET' && (p === '/' || p === '/valoracion' || p === '/valoracion.html')) {
      return send(res, 200, fs.readFileSync(path.join(PUB, 'valoracion.html')), MIME['.html']);
    }
    // Portal de compradores (registro, «qué busco», sesión): api/_compradores.js.
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'sin-ip').split(',')[0].trim();
    if (await compradores.manejar(req, res, { send, leerCuerpo, ip })) return;
    if (m === 'GET' && /^\/[a-z0-9-]+\.(png|svg|ico)$/i.test(p)) {
      const file = path.join(PUB, p.slice(1));
      if (!fs.existsSync(file)) return send(res, 404, { error: 'No encontrado' });
      return send(res, 200, fs.readFileSync(file), MIME[path.extname(file)]);
    }
    if (m === 'GET' && p === '/api/publico/barrios') {
      return send(res, 200, { data: avm.BARRIOS.map((b) => b.name).sort((a, b) => a.localeCompare(b, 'es')) });
    }
    if (m === 'POST' && (p === '/api/publico/estimacion' || p === '/api/publico/solicitud')) {
      const b = await leerCuerpo(req);
      if (b === null) return send(res, 413, { error: 'Demasiados datos.' });
      if (p === '/api/publico/estimacion') {
        const barrio = deLista(b.barrio, avm.BARRIOS.map((x) => x.name), '');
        const m2 = entero(b.m2, 15, 2000);
        if (!barrio || !m2) return send(res, 400, { error: 'Elige barrio y metros cuadrados.' });
        return send(res, 200, { data: estimar({ barrio, m2, estado: deLista(b.estado, ESTADOS, 'Buen estado'), hab: entero(b.hab, 0, 20) }) });
      }
      // Campo trampa: las personas no lo ven; si viene relleno, es un robot. Se responde «ok» sin guardar.
      if (texto(b.web, 200)) return send(res, 200, { ok: true });
      const { datos: d, error } = validar(b);
      if (error) return send(res, 400, { error });
      if (!permitir(ip)) return send(res, 429, { error: 'Hemos recibido muchas solicitudes. Llámanos al 960 660 660 y te atendemos.' });

      const e = estimar(d);
      const db = await ready();
      const contacto = [d.telefono, d.email].filter(Boolean).join(' · ');
      const row = await db.createOpportunity({
        owner: d.nombre, barrio: d.barrio, calle: d.direccion, num: 0, m2: d.m2, hab: d.hab ?? 0,
        estado: d.estado, planta: 'Intermedia', asc: 'Sí', ext: 'Exterior luminoso',
        score: 70, val: e.valor, phone: d.telefono, email: d.email, signals: [SENAL_WEB],
        status: 'nueva', agent_id: null, origen: 'web', tipo: d.tipo, operacion: d.operacion,
        consentimiento: { acepta: true, fecha: new Date().toISOString(), texto: 'Política de privacidad de la página de valoración' },
      });
      await db.logActivity({ type: 'web_valoracion', entity: 'opportunity', entity_id: row.id, message: `Nuevo propietario desde la web: ${d.nombre} (${d.barrio}, ${d.m2} m², ${d.operacion.toLowerCase()}) · ${contacto} · sin asignar`, agent_id: null });
      return send(res, 200, { ok: true, data: e });
    }
    return send(res, 404, { error: 'No encontrado' });
  } catch (err) {
    console.error('[publico]', err);
    return send(res, 500, { error: 'No se ha podido enviar. Llámanos al 960 660 660.' });
  }
};
module.exports._internals = { validar, permitir, _reiniciarTopes, TOPE_IP_HORA };
