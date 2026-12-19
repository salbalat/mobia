/*
 * Lector IMAP para las ALERTAS de portales (canal oficial: el portal nos manda el correo
 * de una búsqueda guardada). Es la vía automática para Milanuncios, que bloquea el rastreo.
 * Reutiliza la conexión IMAP mínima de 08_App-Acceso/src/correo-imap.js (node:tls, sin deps).
 * Credenciales: IMAP_HOST, IMAP_USER, IMAP_PASS (+ IMAP_PORT, IMAP_FOLDER opcionales) del entorno
 * o, si no están, del .env de esta carpeta o del de 08_App-Acceso (mismo buzón que las campañas).
 */
const fs = require('fs');
const path = require('path');
const { Imap } = require('../../../08_App-Acceso/src/correo-imap');
const { portalDe } = require('./alertas-email');

function cargarEnv() {
  if (process.env.IMAP_HOST && process.env.IMAP_USER && process.env.IMAP_PASS) return;
  for (const f of [path.join(__dirname, '..', '..', '.env'), path.join(__dirname, '..', '..', '..', '08_App-Acceso', '.env')]) {
    if (!fs.existsSync(f)) continue;
    for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
      const m = l.match(/^\s*(IMAP_[A-Z_]+)\s*=\s*(.*?)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}
function configurado() { cargarEnv(); return !!(process.env.IMAP_HOST && process.env.IMAP_USER && process.env.IMAP_PASS); }

/** Cuerpo crudo del correo (leído en latin1) → texto plano CONSERVANDO saltos de línea y enlaces. */
function aTexto(raw) {
  let s = String(raw || '');
  // Partes en base64 (HTML codificado): se decodifican a bytes latin1 y al final todo pasa a utf8.
  s = s.replace(/Content-Transfer-Encoding:\s*base64[^\n]*\r?\n(?:[^\r\n]+\r?\n)*\r?\n([A-Za-z0-9+/=\r\n]+)/gi,
    (_, b) => { try { return '\n' + Buffer.from(b.replace(/\s/g, ''), 'base64').toString('latin1') + '\n'; } catch { return ''; } });
  s = s.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
  try { s = Buffer.from(s, 'latin1').toString('utf8'); } catch {}
  s = s.replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ');
  s = s.replace(/<a\s[^>]*href="([^"]+)"[^>]*>/gi, '\n$1 ');                 // el enlace es la identidad del anuncio
  s = s.replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d|\/td)\b[^>]*>/gi, '\n').replace(/<\/(table|tbody)>/gi, '\n\n');
  s = s.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&euro;/g, '€').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n));
  return s.split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .filter((l) => !/^(Content-|MIME-Version|--[\w=.-]{6,})/i.test(l))
    .join('\n').replace(/\n{3,}/g, '\n\n');
}

/** Devuelve el lector que espera alertas-email.recoger(), o null si no hay credenciales. */
function crear() {
  if (!configurado()) return null;
  return {
    async listar({ desde, max = Number(process.env.SCOUT_ALERTAS_MAX || 200) } = {}) {
      const imap = new Imap({ host: process.env.IMAP_HOST, port: process.env.IMAP_PORT, user: process.env.IMAP_USER, pass: process.env.IMAP_PASS });
      try {
        await imap.conectar(); await imap.login(); await imap.examinar(process.env.IMAP_FOLDER || 'INBOX');
        const ids = (await imap.buscarDesde(desde || Date.now() - 7 * 86400000)).slice(-max);
        const cabs = [];
        for (let i = 0; i < ids.length; i += 50) cabs.push(...await imap.cabeceras(ids.slice(i, i + 50)));
        const out = [];
        for (const c of cabs.filter((x) => portalDe(x.from_email))) {
          const r = await imap.cmd(`FETCH ${c.id} (BODY.PEEK[TEXT]<0.${Number(process.env.SCOUT_ALERTAS_BYTES || 120000)}>)`);
          const m = r.match(/\{(\d+)\}\r\n/);
          const raw = m ? r.substr(r.indexOf(m[0]) + m[0].length, Number(m[1])) : '';
          out.push({ id: c.id, from: c.from_email, subject: c.subject, date: c.date, text: aTexto(raw) });
        }
        return out;
      } finally { await imap.cerrar(); }
    },
  };
}

module.exports = { crear, configurado, aTexto };
