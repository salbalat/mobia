/*
 * Prueba del envío desde el portal con servidores de correo DE MENTIRA (SMTP e IMAP con TLS,
 * certificado propio), sin enviar nada a nadie. Recorre la ruta real de la API:
 * login → campaña → contacto → /enviar → historial, copia en «Enviados» y tope diario.
 *   node probar-correo.js      (desde 08_App-Acceso; necesita openssl)
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const tls = require('node:tls');
const http = require('node:http');
const { execFileSync } = require('node:child_process');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mia-correo-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost',
  '-addext', 'subjectAltName=DNS:localhost', '-keyout', path.join(dir, 'k.pem'), '-out', path.join(dir, 'c.pem')], { stdio: 'ignore' });
const cred = { key: fs.readFileSync(path.join(dir, 'k.pem')), cert: fs.readFileSync(path.join(dir, 'c.pem')) };
const USER = 'portal@agencia.test', PASS = 'contraseña-de-prueba';
const recibidos = [], enviadosIMAP = [];

/* ---------- SMTP de mentira ---------- */
const smtp = tls.createServer(cred, (s) => {
  s.setEncoding('utf8'); let buf = '', enData = false, msg = { rcpt: [] };
  s.write('220 localhost SMTP de mentira\r\n');
  s.on('data', (d) => {
    buf += d;
    if (enData) {
      const i = buf.indexOf('\r\n.\r\n'); if (i < 0) return;
      msg.data = buf.slice(0, i).replace(/\r\n\.\./g, '\r\n.'); buf = buf.slice(i + 5); enData = false;
      recibidos.push(msg); msg = { rcpt: [] }; s.write('250 OK guardado\r\n'); return;
    }
    let i;
    while (!enData && (i = buf.indexOf('\r\n')) >= 0) {
      const l = buf.slice(0, i); buf = buf.slice(i + 2);
      if (/^EHLO/i.test(l)) s.write('250-localhost\r\n250-AUTH PLAIN LOGIN\r\n250 8BITMIME\r\n');
      else if (/^AUTH PLAIN /i.test(l)) {
        const [, u, p] = Buffer.from(l.slice(11), 'base64').toString('utf8').split('\0');
        s.write(u === USER && p === PASS ? '235 Autenticado\r\n' : '535 Credenciales incorrectas\r\n');
      } else if (/^MAIL FROM:/i.test(l)) { msg.from = l.slice(10); s.write('250 OK\r\n'); }
      else if (/^RCPT TO:/i.test(l)) { msg.rcpt.push(l.slice(8)); s.write('250 OK\r\n'); }
      else if (/^DATA/i.test(l)) { enData = true; s.write('354 Adelante\r\n'); }
      else if (/^QUIT/i.test(l)) { s.end('221 Adiós\r\n'); }
      else s.write('500 ?\r\n');
    }
  });
});
/* ---------- IMAP de mentira (solo lo que usa el portal: LOGIN, LIST, APPEND, LOGOUT) ---------- */
const imap = tls.createServer(cred, (s) => {
  s.setEncoding('latin1'); let buf = '', literal = null;
  s.write('* OK IMAP de mentira listo\r\n');
  s.on('data', (d) => {
    buf += d;
    for (;;) {
      if (literal) {
        if (buf.length < literal.n + 2) return;
        enviadosIMAP.push({ carpeta: literal.carpeta, raw: buf.slice(0, literal.n) });
        buf = buf.slice(literal.n + 2); s.write(`${literal.tag} OK APPEND completado\r\n`); literal = null; continue;
      }
      const i = buf.indexOf('\r\n'); if (i < 0) return;
      const l = buf.slice(0, i); buf = buf.slice(i + 2);
      const [tag, cmd] = l.split(' ');
      if (/^LOGIN$/i.test(cmd)) s.write(l.includes(USER) ? `${tag} OK LOGIN\r\n` : `${tag} NO LOGIN\r\n`);
      else if (/^LIST$/i.test(cmd)) s.write('* LIST (\\HasNoChildren) "." "INBOX"\r\n* LIST (\\HasNoChildren \\Sent) "." "INBOX.Sent"\r\n' + `${tag} OK LIST\r\n`);
      else if (/^APPEND$/i.test(cmd)) { const m = l.match(/APPEND "([^"]+)".*\{(\d+)\}$/); literal = { tag, carpeta: m[1], n: Number(m[2]) }; s.write('+ Listo para el literal\r\n'); }
      else if (/^LOGOUT$/i.test(cmd)) { s.end(`* BYE\r\n${tag} OK LOGOUT\r\n`); return; }
      else s.write(`${tag} BAD\r\n`);
    }
  });
});

const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const escuchar = (srv) => new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));

(async () => {
  const [pSmtp, pImap] = [await escuchar(smtp), await escuchar(imap)];
  Object.assign(process.env, {
    MIA_SQLITE: path.join(dir, 'app.db'), CORREO_TLS_CA: path.join(dir, 'c.pem'),
    IMAP_HOST: 'localhost', IMAP_PORT: String(pImap), IMAP_USER: USER, IMAP_PASS: PASS,
    SMTP_PORT: String(pSmtp), CORREO_TOPE_DIA: '2', SESSION_SECRET: 'prueba-' + Date.now(),
  });
  delete process.env.MIA_USERS;   // usuarios de desarrollo (contraseña «mediterra»)
  const handler = require('./api/index.js');
  const app = http.createServer((q, r) => handler(q, r));
  const pApp = await escuchar(app);
  let cookie = '';
  const api = (ruta, { method = 'GET', body } = {}) => new Promise((res, rej) => {
    const q = http.request({ host: '127.0.0.1', port: pApp, path: '/api' + ruta, method, headers: { 'Content-Type': 'application/json', Cookie: cookie } }, (r) => {
      let t = ''; r.on('data', (d) => (t += d)); r.on('end', () => { if (r.headers['set-cookie']) cookie = r.headers['set-cookie'][0].split(';')[0]; res({ status: r.statusCode, body: t ? JSON.parse(t) : null }); });
    });
    q.on('error', rej); if (body) q.write(JSON.stringify(body)); q.end();
  });

  ok((await api('/login', { method: 'POST', body: { username: 'direccion', password: 'mediterra' } })).status === 200, 'login de dirección');
  const f = (await api('/campanas/fuentes')).body;
  ok(f.envio && f.envio.ok && f.envio.desde === USER, `estado «Envío desde el portal»: conectado (desde ${f.envio && f.envio.desde})`);
  const camp = (await api('/campanas', { method: 'POST', body: { nombre: 'Prueba correo', promocion: 'Residencial Ñandú' } })).body.data;
  await api(`/campanas/${camp.id}/contactos`, { method: 'POST', body: { csv: 'nombre;email\nMaría Peñalver;maria@cliente.test\nSin Correo;' } });
  const conts = (await api(`/campanas/${camp.id}/contactos`)).body.data;
  const maria = conts.find((c) => c.email === 'maria@cliente.test');
  ok(!!maria, 'contacto de prueba creado');

  const asunto = 'Preventa · Residencial Ñandú — información';
  const texto = 'Hola María,\n\nte envío la información de la promoción.\n.\nUna línea que empieza por punto.\nUn saludo';
  const r1 = await api(`/campanas/${camp.id}/contactos/${maria.id}/enviar`, { method: 'POST', body: { asunto, texto } });
  ok(r1.status === 200, `envío aceptado por la API (${r1.status}${r1.body && r1.body.error ? ' ' + r1.body.error : ''})`);
  const m = recibidos[0] || {};
  ok(m.from === `<${USER}>` && m.rcpt.length === 1 && m.rcpt[0] === '<maria@cliente.test>', 'sale del buzón de la agencia y va a UNA sola persona');
  const cab = (n) => ((m.data || '').match(new RegExp(`^${n}: (.*)$`, 'mi')) || [])[1] || '';
  const dec = (s) => s.replace(/=\?UTF-8\?B\?([^?]+)\?=/g, (_, b) => Buffer.from(b, 'base64').toString('utf8'));
  ok(dec(cab('Subject')) === asunto, `asunto con acentos intacto («${dec(cab('Subject'))}»)`);
  ok(/Ana|Dirección/.test(dec(cab('From'))) && dec(cab('From')).includes('Mobia'), `remitente visible: ${dec(cab('From'))}`);
  const cuerpo = Buffer.from((m.data || '').split('\r\n\r\n').slice(1).join('').replace(/\r\n/g, ''), 'base64').toString('utf8').replace(/\r\n/g, '\n');
  ok(cuerpo === texto, 'texto intacto (acentos, saltos de línea y línea con punto)');
  ok(enviadosIMAP.length === 1 && enviadosIMAP[0].carpeta === 'INBOX.Sent' && r1.body.copia_enviados === 'INBOX.Sent', 'copia guardada en «Enviados» (carpeta marcada \\Sent)');
  const h = (r1.body.data.historial || []).slice(-1)[0] || {};
  ok(h.tipo === 'email' && /Enviado desde el portal/.test(h.detalle) && h.por === 'direccion', `historial: «${h.detalle}» (${h.por})`);

  const sin = conts.find((c) => !c.email);
  const r2 = await api(`/campanas/${camp.id}/contactos/${sin.id}/enviar`, { method: 'POST', body: { asunto, texto } });
  ok(r2.status === 400 && /correo válido/.test(r2.body.error), `contacto sin correo: no envía («${r2.body.error}»)`);
  const r3 = await api(`/campanas/${camp.id}/contactos/${maria.id}/enviar`, { method: 'POST', body: { asunto, texto } });
  const r4 = await api(`/campanas/${camp.id}/contactos/${maria.id}/enviar`, { method: 'POST', body: { asunto, texto } });
  ok(r3.status === 200 && r4.status === 400 && /tope diario/.test(r4.body.error), `tope diario (2): el siguiente se para («${r4.body.error}»)`);
  ok(recibidos.length === 2, `el servidor de mentira recibió exactamente ${recibidos.length} correos`);

  process.env.IMAP_PASS = 'mala';
  const { enviar } = require('./src/correo-smtp');
  let err = null; try { await enviar({ to: 'x@cliente.test', asunto: 'a', texto: 'b' }); } catch (e) { err = e; }
  ok(err && /rechazados/.test(err.message), `contraseña mala: error claro («${err && err.message}»)`);
  delete process.env.IMAP_HOST; delete process.env.IMAP_USER; delete process.env.IMAP_PASS;
  const r5 = await api(`/campanas/${camp.id}/contactos/${maria.id}/enviar`, { method: 'POST', body: { asunto, texto } });
  ok(r5.status === 409, `sin buzón configurado: el portal no envía (${r5.status} «${r5.body.error}»)`);

  app.close(); smtp.close(); imap.close();
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(process.exitCode ? '\nHAY FALLOS' : '\nTODO OK');
  process.exit(process.exitCode || 0);
})().catch((e) => { console.error('ERROR', e); process.exit(1); });
