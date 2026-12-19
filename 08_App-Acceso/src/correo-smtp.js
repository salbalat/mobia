/*
 * Envío de correo por SMTP desde el buzón de la agencia — sin dependencias (node:tls).
 *
 * Salvador, 03-10-2026: el portal tiene que poder enviar la información con el correo de
 * la empresa. Mismo planteamiento que el lector (src/correo-imap.js): correo + contraseña,
 * TLS directo (puerto 465). El buzón de la agencia está en Dinahosting
 * (mail.casasdelmediterraneo.com responde «220 … SMTP Ready» en el 465, comprobado el 03-10).
 *
 * Un envío = un destinatario. Nada de envíos masivos: el portal solo llama aquí cuando una
 * persona pulsa «Enviar» en la ficha de un contacto (ver api/index.js, ruta /enviar).
 *
 * Variables: SMTP_HOST, SMTP_PORT (465), SMTP_USER, SMTP_PASS, SMTP_FROM (por defecto
 * SMTP_USER). Si faltan, se usan las del lector (IMAP_HOST/IMAP_USER/IMAP_PASS): es el
 * mismo buzón. CORREO_TLS_CA: certificado de confianza adicional (solo para las pruebas
 * con el servidor de mentira; en producción no se usa y la verificación TLS es la normal).
 */
const tls = require('node:tls');
const fs = require('node:fs');
const crypto = require('node:crypto');

const TIMEOUT_MS = Number(process.env.SMTP_TIMEOUT_MS || 25000);

const cfg = () => {
  const user = process.env.SMTP_USER || process.env.IMAP_USER || '';
  return {
    host: process.env.SMTP_HOST || process.env.IMAP_HOST || '',
    port: Number(process.env.SMTP_PORT || 465),
    user, pass: process.env.SMTP_PASS || process.env.IMAP_PASS || '',
    from: process.env.SMTP_FROM || user,
  };
};
function configurado() { const c = cfg(); return !!(c.host && c.user && c.pass); }
/** Opciones TLS: verificación normal; CORREO_TLS_CA añade una autoridad de confianza (pruebas). */
function opcionesTLS(host) {
  const o = { host, servername: host };
  if (process.env.CORREO_TLS_CA) o.ca = [...tls.rootCertificates, fs.readFileSync(process.env.CORREO_TLS_CA, 'utf8')];
  return o;
}

/* ------------------------------ mensaje ------------------------------ */
const palabra = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, 'utf8').toString('base64')}?=`);
const direccion = (nombre, email) => (nombre ? `${palabra(String(nombre).replace(/["\r\n]/g, ''))} <${email}>` : `<${email}>`);
const emailValido = (e) => /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(String(e || ''));

/** Mensaje completo (cabeceras + cuerpo en UTF-8, base64), listo para DATA o para APPEND. */
function construir({ from, fromNombre, to, toNombre, asunto, texto }) {
  const dominio = String(from).split('@')[1] || 'localhost';
  const id = `<${crypto.randomUUID()}@${dominio}>`;
  const cuerpo = Buffer.from(String(texto).replace(/\r?\n/g, '\r\n'), 'utf8').toString('base64').replace(/.{76}/g, '$&\r\n');
  const raw = [
    `From: ${direccion(fromNombre, from)}`,
    `To: ${direccion(toNombre, to)}`,
    `Subject: ${palabra(String(asunto).replace(/[\r\n]+/g, ' '))}`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: ${id}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    cuerpo,
  ].join('\r\n');
  return { raw, messageId: id };
}

/* ------------------------------ diálogo SMTP ------------------------------ */
class Smtp {
  constructor({ host, port }) { Object.assign(this, { host, port, buf: '' }); }
  conectar() {
    return new Promise((res, rej) => {
      const s = tls.connect({ ...opcionesTLS(this.host), port: this.port });
      const t = setTimeout(() => { s.destroy(); rej(new Error(`SMTP: sin respuesta de ${this.host}:${this.port}`)); }, TIMEOUT_MS);
      s.setEncoding('utf8');
      s.once('error', (e) => { clearTimeout(t); rej(e); });
      this.s = s;
      this.leer().then((r) => { clearTimeout(t); if (r.code !== 220) return rej(new Error('SMTP saludo inesperado: ' + r.texto)); res(r); }, rej);
    });
  }
  /** Lee una respuesta completa (varias líneas «250-…» hasta «250 …»). */
  leer() {
    return new Promise((res, rej) => {
      const t = setTimeout(() => { this.s.off('data', on); rej(new Error('SMTP: tiempo agotado esperando respuesta')); }, TIMEOUT_MS);
      const mirar = () => {
        const m = this.buf.match(/(?:^|\r\n)(\d{3}) [^\r\n]*\r\n/);
        if (!m) return false;
        const fin = this.buf.indexOf(m[0]) + m[0].length;
        const texto = this.buf.slice(0, fin).trim(); this.buf = this.buf.slice(fin);
        clearTimeout(t); this.s.off('data', on); res({ code: Number(m[1]), texto });
        return true;
      };
      const on = (d) => { this.buf += d; mirar(); };
      if (!mirar()) this.s.on('data', on);
    });
  }
  async cmd(linea, esperado) {
    this.s.write(linea + '\r\n');
    const r = await this.leer();
    const ok = Array.isArray(esperado) ? esperado.includes(r.code) : r.code === esperado;
    if (!ok) throw new Error(`SMTP ${linea.split(' ')[0]} → ${r.texto.split('\r\n').pop()}`);
    return r;
  }
  cerrar() { try { this.s.write('QUIT\r\n'); this.s.end(); } catch {} }
}

/**
 * Envía un correo a UNA persona desde el buzón de la agencia.
 * @returns {Promise<{ok:true, messageId, raw}>}  (raw: el mensaje tal cual, para guardarlo en «Enviados»)
 */
async function enviar({ to, toNombre, asunto, texto, fromNombre }) {
  if (!configurado()) throw new Error('El correo de la agencia no está configurado.');
  if (!emailValido(to)) throw new Error('El contacto no tiene un correo válido.');
  if (!String(asunto || '').trim() || !String(texto || '').trim()) throw new Error('Falta el asunto o el texto.');
  const c = cfg();
  const { raw, messageId } = construir({ from: c.from, fromNombre, to, toNombre, asunto, texto });
  const smtp = new Smtp({ host: c.host, port: c.port });
  try {
    await smtp.conectar();
    const ehlo = await smtp.cmd(`EHLO ${String(c.from).split('@')[1] || 'localhost'}`, 250);
    const metodos = (ehlo.texto.match(/AUTH[ =]([^\r\n]*)/i) || [null, ''])[1].toUpperCase();
    if (/PLAIN/.test(metodos) || !/LOGIN/.test(metodos)) {
      await smtp.cmd('AUTH PLAIN ' + Buffer.from(`\0${c.user}\0${c.pass}`, 'utf8').toString('base64'), 235)
        .catch((e) => { throw new Error('Usuario o contraseña del correo rechazados (' + e.message + ')'); });
    } else {
      await smtp.cmd('AUTH LOGIN', 334);
      await smtp.cmd(Buffer.from(c.user, 'utf8').toString('base64'), 334);
      await smtp.cmd(Buffer.from(c.pass, 'utf8').toString('base64'), 235)
        .catch((e) => { throw new Error('Usuario o contraseña del correo rechazados (' + e.message + ')'); });
    }
    await smtp.cmd(`MAIL FROM:<${c.from}>`, 250);
    await smtp.cmd(`RCPT TO:<${to}>`, [250, 251]);
    await smtp.cmd('DATA', 354);
    // Transparencia SMTP: una línea que empieza por «.» se dobla.
    await smtp.cmd(raw.replace(/\r\n\./g, '\r\n..') + '\r\n.', 250);
    smtp.cerrar();
    return { ok: true, messageId, raw };
  } catch (e) { smtp.cerrar(); throw e; }
}

module.exports = { enviar, configurado, construir, emailValido, opcionesTLS, _cfg: cfg };
