/*
 * Lector de buzón por IMAP — correo + contraseña, sin dependencias (node:tls).
 *
 * Salvador, 21-sep: «sí que conectamos con un correo y el password». Así que nada
 * de Graph API ni OAuth: IMAP clásico sobre TLS (puerto 993), con LOGIN.
 *
 * Solo LEE. Busca en la carpeta que se indique (INBOX por defecto) los mensajes
 * desde una fecha y devuelve cabeceras + un trozo de texto. No mueve, no borra,
 * no marca como leído (usa BODY.PEEK).
 *
 * Implementa lo mínimo del RFC 3501 que hace falta: LOGIN, SELECT/EXAMINE, SEARCH
 * SINCE, FETCH de cabeceras y de texto, LOGOUT. Si el servidor exige OAuth (algunos
 * Microsoft 365 con auth básica desactivada), LOGIN falla y se devuelve el motivo
 * literal del servidor para que se vea sin adivinar.
 *
 * Variables: IMAP_HOST, IMAP_PORT (993), IMAP_USER, IMAP_PASS, IMAP_FOLDER (INBOX).
 */
const tls = require('node:tls');

const TIMEOUT_MS = Number(process.env.IMAP_TIMEOUT_MS || 25000);

function configurado() {
  return !!(process.env.IMAP_HOST && process.env.IMAP_USER && process.env.IMAP_PASS);
}

/** Conexión IMAP mínima con comandos etiquetados y espera de la respuesta completa. */
class Imap {
  constructor({ host, port = 993, user, pass }) {
    Object.assign(this, { host, port: Number(port) || 993, user, pass, n: 0, buf: '' });
  }
  conectar() {
    return new Promise((res, rej) => {
      const o = { host: this.host, port: this.port, servername: this.host };
      // CORREO_TLS_CA: autoridad de confianza adicional, solo para las pruebas con servidor de mentira.
      if (process.env.CORREO_TLS_CA) o.ca = [...tls.rootCertificates, require('node:fs').readFileSync(process.env.CORREO_TLS_CA, 'utf8')];
      const s = tls.connect(o, () => {});
      const t = setTimeout(() => { s.destroy(); rej(new Error(`IMAP: sin respuesta de ${this.host}:${this.port}`)); }, TIMEOUT_MS);
      s.setEncoding('latin1');
      s.once('data', (d) => { clearTimeout(t); this.s = s; if (!/^\* OK/.test(d)) return rej(new Error('IMAP saludo inesperado: ' + d.slice(0, 120))); res(d); });
      s.once('error', (e) => { clearTimeout(t); rej(e); });
    });
  }
  /** Envía un comando y resuelve con todas las líneas hasta la respuesta etiquetada. */
  cmd(linea) {
    const tag = 'A' + String(++this.n).padStart(3, '0');
    return new Promise((res, rej) => {
      let acc = '';
      const t = setTimeout(() => { this.s.off('data', on); rej(new Error(`IMAP timeout en ${linea.split(' ')[0]}`)); }, TIMEOUT_MS);
      const on = (d) => {
        acc += d;
        const m = acc.match(new RegExp(`(?:^|\\r\\n)${tag} (OK|NO|BAD)([^\\r\\n]*)`));
        if (m) { clearTimeout(t); this.s.off('data', on); (m[1] === 'OK' ? res : rej)(m[1] === 'OK' ? acc : new Error(`IMAP ${m[1]}${m[2]}`)); }
      };
      this.s.on('data', on);
      this.s.write(`${tag} ${linea}\r\n`);
    });
  }
  async login() {
    const q = (v) => '"' + String(v).replace(/(["\\])/g, '\\$1') + '"';
    try { await this.cmd(`LOGIN ${q(this.user)} ${q(this.pass)}`); }
    catch (e) { throw new Error('IMAP login rechazado: ' + e.message.replace(/^IMAP /, '') + ' (si es Microsoft 365 con auth básica desactivada, hace falta contraseña de aplicación o activar IMAP básico)'); }
  }
  async examinar(carpeta = 'INBOX') { return this.cmd(`EXAMINE "${carpeta}"`); }
  async buscarDesde(fecha) {
    // IMAP quiere 18-Sep-2026
    const d = new Date(fecha);
    const s = `${d.getUTCDate()}-${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getUTCMonth()]}-${d.getUTCFullYear()}`;
    const r = await this.cmd(`SEARCH SINCE ${s}`);
    const m = r.match(/\* SEARCH([^\r\n]*)/);
    return m ? m[1].trim().split(/\s+/).filter(Boolean).map(Number) : [];
  }
  /** Cabeceras de un lote de mensajes (sin marcar como leídos). */
  async cabeceras(ids) {
    if (!ids.length) return [];
    const r = await this.cmd(`FETCH ${ids.join(',')} (BODY.PEEK[HEADER.FIELDS (FROM TO SUBJECT DATE MESSAGE-ID IN-REPLY-TO REFERENCES)])`);
    const out = [];
    const re = /\* (\d+) FETCH \(BODY\[HEADER\.FIELDS[^\]]*\] \{(\d+)\}\r\n/g;
    let m;
    while ((m = re.exec(r))) {
      const raw = r.substr(m.index + m[0].length, Number(m[2]));
      out.push({ id: Number(m[1]), ...parsearCabeceras(raw) });
    }
    return out;
  }
  /** Primeros bytes del texto de un mensaje (para extraer nombre/teléfono de avisos de portal). */
  async texto(id, bytes = 4000) {
    const r = await this.cmd(`FETCH ${id} (BODY.PEEK[TEXT]<0.${bytes}>)`);
    const m = r.match(/\{(\d+)\}\r\n/);
    if (!m) return '';
    const i = r.indexOf(m[0]) + m[0].length;
    return decodificarTexto(r.substr(i, Number(m[1])));
  }
  /** Carpeta de enviados: la marcada \\Sent (RFC 6154) o, si no, un nombre habitual que exista. */
  async carpetaEnviados() {
    const r = await this.cmd('LIST "" "*"');
    const lineas = r.split('\r\n').filter((l) => l.startsWith('* LIST'));
    const nombre = (l) => { const m = l.match(/"([^"]+)"\s*$/) || l.match(/ (\S+)\s*$/); return m ? m[1] : null; };
    const marcada = lineas.find((l) => /\\Sent\b/i.test(l));
    if (marcada) return nombre(marcada);
    const todas = lineas.map(nombre).filter(Boolean);
    return ['INBOX.Sent', 'Sent', 'INBOX.Enviados', 'Enviados', 'Sent Items', 'INBOX.Sent Messages', 'Sent Messages']
      .find((n) => todas.includes(n)) || null;
  }
  /** Guarda un mensaje ya enviado en una carpeta (APPEND con literal), marcado como leído. */
  append(carpeta, raw) {
    const tag = 'A' + String(++this.n).padStart(3, '0');
    const bytes = Buffer.byteLength(raw, 'latin1');
    return new Promise((res, rej) => {
      let acc = '', enviado = false;
      const t = setTimeout(() => { this.s.off('data', on); rej(new Error('IMAP timeout en APPEND')); }, TIMEOUT_MS);
      const on = (d) => {
        acc += d;
        if (!enviado && /(?:^|\r\n)\+ /.test(acc)) { enviado = true; this.s.write(raw + '\r\n', 'latin1'); }
        const m = acc.match(new RegExp(`(?:^|\\r\\n)${tag} (OK|NO|BAD)([^\\r\\n]*)`));
        if (m) { clearTimeout(t); this.s.off('data', on); (m[1] === 'OK' ? res(acc) : rej(new Error(`IMAP APPEND ${m[1]}${m[2]}`))); }
      };
      this.s.on('data', on);
      this.s.write(`${tag} APPEND "${carpeta}" (\\Seen) {${bytes}}\r\n`);
    });
  }
  async cerrar() { try { await this.cmd('LOGOUT'); } catch {} try { this.s.end(); } catch {} }
}

/**
 * Guarda en «Enviados» del buzón de la agencia un correo que el portal acaba de enviar
 * (SMTP no lo hace solo). Si no se puede, el envío ya está hecho: se devuelve el motivo.
 */
async function guardarEnEnviados(raw) {
  if (!configurado()) return { ok: false, motivo: 'no_configurada' };
  const imap = new Imap({ host: process.env.IMAP_HOST, port: process.env.IMAP_PORT, user: process.env.IMAP_USER, pass: process.env.IMAP_PASS });
  try {
    await imap.conectar(); await imap.login();
    const carpeta = process.env.IMAP_SENT || await imap.carpetaEnviados();
    if (!carpeta) { await imap.cerrar(); return { ok: false, motivo: 'No se encontró la carpeta de enviados' }; }
    // El mensaje lleva cuerpo en base64 y cabeceras ASCII: viaja igual en latin1.
    await imap.append(carpeta, Buffer.from(raw, 'utf8').toString('latin1'));
    await imap.cerrar();
    return { ok: true, carpeta };
  } catch (e) { try { await imap.cerrar(); } catch {} return { ok: false, motivo: String(e.message || e) }; }
}

/* ------------------------------ parsers ------------------------------ */
function decodificarPalabra(s) {
  // =?UTF-8?B?...?= y =?UTF-8?Q?...?=
  return String(s).replace(/=\?([^?]+)\?([BbQq])\?([^?]*)\?=/g, (_, cs, enc, txt) => {
    try {
      const b = enc.toUpperCase() === 'B' ? Buffer.from(txt, 'base64')
        : Buffer.from(txt.replace(/_/g, ' ').replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))), 'latin1');
      return b.toString(/utf-?8/i.test(cs) ? 'utf8' : 'latin1');
    } catch { return txt; }
  });
}
function parsearCabeceras(raw) {
  const h = {};
  for (const l of raw.replace(/\r\n[ \t]+/g, ' ').split('\r\n')) {
    const i = l.indexOf(':'); if (i < 0) continue;
    h[l.slice(0, i).trim().toLowerCase()] = decodificarPalabra(l.slice(i + 1).trim());
  }
  const from = h.from || '';
  const mail = (from.match(/<([^>]+)>/) || [null, from.trim()])[1];
  return {
    from: from, from_email: (mail || '').toLowerCase(), from_nombre: from.replace(/<[^>]+>/, '').replace(/"/g, '').trim() || null,
    to: h.to || '', subject: h.subject || '', date: h.date ? new Date(h.date).toISOString() : null,
    message_id: h['message-id'] || null, in_reply_to: h['in-reply-to'] || null, references: h.references || null,
  };
}
function decodificarTexto(s) {
  // quoted-printable suave + quitar HTML si viene; suficiente para buscar nombre y teléfono
  let t = s.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
  try { t = Buffer.from(t, 'latin1').toString('utf8'); } catch {}
  return t.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

/* ------------------------------ clasificación ------------------------------ */
/** Remitentes de avisos de portales: «alguien está interesado en tu anuncio». */
const PORTALES = [
  { re: /idealista\.com$/i, portal: 'idealista' },
  { re: /fotocasa\.es$/i, portal: 'fotocasa' },
  { re: /habitaclia\.com$/i, portal: 'habitaclia' },
  { re: /pisos\.com$/i, portal: 'pisos.com' },
  { re: /milanuncios\.com$/i, portal: 'milanuncios' },
  { re: /inmovilla\.com$/i, portal: 'inmovilla' },
];
const portalDe = (email) => (PORTALES.find((p) => p.re.test(String(email).split('@').pop())) || {}).portal || null;
const norm = (s) => String(s || '').toLowerCase().replace(/^(re|rv|fw|fwd|aw)\s*:\s*/gi, '').replace(/\s+/g, ' ').trim();

/**
 * Clasifica un mensaje respecto a una campaña:
 *  - 'respuesta'  : contesta al correo de la promoción (asunto igual quitando RE:, o In-Reply-To)
 *  - 'lead_portal': aviso de un portal (Fotocasa, Idealista…) — el contacto real va en el cuerpo
 *  - null         : no tiene que ver
 */
function clasificar(msg, { asunto, message_ids = [] } = {}) {
  const p = portalDe(msg.from_email);
  if (p) return { tipo: 'lead_portal', portal: p };
  const refs = `${msg.in_reply_to || ''} ${msg.references || ''}`;
  if (message_ids.some((id) => id && refs.includes(id))) return { tipo: 'respuesta', por: 'in_reply_to' };
  if (asunto && norm(msg.subject) === norm(asunto)) return { tipo: 'respuesta', por: 'asunto' };
  if (asunto && norm(msg.subject).includes(norm(asunto)) && /^(re|rv|aw)\s*:/i.test(msg.subject)) return { tipo: 'respuesta', por: 'asunto_parcial' };
  return null;
}

/** Del texto de un aviso de portal saca el contacto (nombre, email, teléfono) como pueda. */
function contactoDeAvisoPortal(texto) {
  const t = String(texto || '');
  const email = (t.match(/[A-Z0-9._%+-]+@(?!(?:idealista|fotocasa|habitaclia|pisos|milanuncios|inmovilla)\.)[A-Z0-9.-]+\.[A-Z]{2,}/i) || [null])[0];
  const tel = (t.match(/(?:\+34[\s.-]?)?(?:[6789]\d{2}[\s.-]?\d{3}[\s.-]?\d{3})/) || [null])[0];
  const nombre = (t.match(/(?:nombre|name|contacto)\s*[:\-]\s*([A-ZÁÉÍÓÚÑ][^\n:,]{2,60}?)(?=\s{2,}|\s(?:tel|email|correo|mensaje|$))/i) || [null, null])[1];
  return { nombre: nombre ? nombre.trim() : null, email: email ? email.toLowerCase() : null, telefono: tel ? tel.replace(/[^\d+]/g, '') : null };
}

/**
 * Lee el buzón desde una fecha y devuelve los mensajes ya clasificados para la campaña.
 * @returns {{status, nota, respuestas:[], leads_portal:[], total_leidos:number}}
 */
async function leerCampana({ desde, asunto, message_ids = [], carpeta = process.env.IMAP_FOLDER || 'INBOX', max = 300 }) {
  if (!configurado()) {
    return { status: 'no_configurada', nota: 'Faltan IMAP_HOST, IMAP_USER e IMAP_PASS (correo y contraseña del buzón que recibe las respuestas).', respuestas: [], leads_portal: [], total_leidos: 0 };
  }
  const imap = new Imap({ host: process.env.IMAP_HOST, port: process.env.IMAP_PORT, user: process.env.IMAP_USER, pass: process.env.IMAP_PASS });
  try {
    await imap.conectar(); await imap.login(); await imap.examinar(carpeta);
    const ids = (await imap.buscarDesde(desde || Date.now() - 30 * 86400000)).slice(-max);
    const cabs = [];
    for (let i = 0; i < ids.length; i += 50) cabs.push(...await imap.cabeceras(ids.slice(i, i + 50)));
    const respuestas = [], leads_portal = [];
    for (const m of cabs) {
      const c = clasificar(m, { asunto, message_ids });
      if (!c) continue;
      if (c.tipo === 'respuesta') respuestas.push({ ...m, por: c.por });
      else { const cuerpo = await imap.texto(m.id); leads_portal.push({ ...m, portal: c.portal, contacto: contactoDeAvisoPortal(cuerpo) }); }
    }
    await imap.cerrar();
    return { status: 'ok', nota: `${cabs.length} mensajes leídos desde ${new Date(desde || Date.now() - 30 * 86400000).toISOString().slice(0, 10)} en ${carpeta}`, respuestas, leads_portal, total_leidos: cabs.length };
  } catch (e) {
    try { await imap.cerrar(); } catch {}
    return { status: 'error', nota: String(e.message || e), respuestas: [], leads_portal: [], total_leidos: 0 };
  }
}

/** Prueba de conexión: saludo, login y número de mensajes en la carpeta. No lee ninguno. */
async function probar() {
  if (!configurado()) return { ok: false, motivo: 'no_configurada' };
  const imap = new Imap({ host: process.env.IMAP_HOST, port: process.env.IMAP_PORT, user: process.env.IMAP_USER, pass: process.env.IMAP_PASS });
  try {
    const saludo = await imap.conectar(); await imap.login();
    const ex = await imap.examinar(process.env.IMAP_FOLDER || 'INBOX');
    const n = (ex.match(/\* (\d+) EXISTS/) || [null, '?'])[1];
    await imap.cerrar();
    return { ok: true, servidor: saludo.slice(0, 80).trim(), mensajes: Number(n) };
  } catch (e) { try { await imap.cerrar(); } catch {} return { ok: false, motivo: String(e.message || e) }; }
}

module.exports = { leerCampana, probar, configurado, guardarEnEnviados, clasificar, contactoDeAvisoPortal, parsearCabeceras, portalDe, Imap };
