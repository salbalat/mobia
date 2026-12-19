/*
 * Prueba del camino completo de los avisos de Milanuncios por correo, con un BUZÓN DE MENTIRA
 * (IMAP con TLS y certificado propio; no se conecta a ningún buzón real ni rastrea nada):
 *   caja de claves → buzón → lector IMAP → aviso de Milanuncios → anuncios → «particulares nuevos».
 * El buzón tiene: 1 aviso de Milanuncios (2 anuncios: 1 particular, 1 profesional), 1 boletín de
 * idealista y 1 correo cualquiera. El aviso es SINTÉTICO (mismo HTML que pruebas/alertas-fixture.js).
 *   node pruebas/avisos-milanuncios-buzon.js     (desde 10_SuperAgente-Scouting; necesita openssl)
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const tls = require('node:tls');
const { execFileSync } = require('node:child_process');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mia-milan-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost', '-keyout', path.join(dir, 'k.pem'), '-out', path.join(dir, 'c.pem')], { stdio: 'ignore' });
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };

const hoy = new Date().toUTCString();
const html = `Content-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n<html><body><h1>Nuevos anuncios de tu b=C3=BAsqueda</h1>
<table><tr><td><a href="https://www.milanuncios.com/venta-de-pisos-en-valencia-valencia/piso-en-benimaclet-000000001.htm">Piso en Benimaclet</a><br>
Particular =C2=B7 3 hab =C2=B7 85 m=C2=B2<br>159.000 =E2=82=AC</td></tr>
<tr><td><a href="https://www.milanuncios.com/venta-de-pisos-en-valencia-valencia/atico-en-russafa-000000002.htm">=C3=81tico en Russafa</a><br>
Profesional =C2=B7 2 hab =C2=B7 70 m=C2=B2<br>245.000 =E2=82=AC</td></tr></table></body></html>`;
const correos = [
  { from: 'Milanuncios <alertas@milanuncios.com>', subject: 'Nuevos anuncios de tu búsqueda', text: html },
  { from: 'idealista <news@semanal.idealista.com>', subject: 'Las noticias de la semana', text: 'Boletín <a href="https://www.idealista.com/news/x">leer</a>' },
  { from: 'Un amigo <amigo@ejemplo.test>', subject: 'Hola', text: 'Nada que ver' },
];
const cab = (c) => `From: ${c.from}\r\nSubject: ${c.subject}\r\nDate: ${hoy}\r\nMessage-ID: <${Math.random()}@x>\r\n\r\n`;
let logins = 0;

const srv = tls.createServer({ key: fs.readFileSync(path.join(dir, 'k.pem')), cert: fs.readFileSync(path.join(dir, 'c.pem')) }, (s) => {
  s.setEncoding('latin1'); let buf = '';
  s.write('* OK buzón de mentira\r\n');
  s.on('data', (d) => {
    buf += d; let i;
    while ((i = buf.indexOf('\r\n')) >= 0) {
      const l = buf.slice(0, i); buf = buf.slice(i + 2);
      const [tag, cmd, ...resto] = l.split(' ');
      const arg = resto.join(' ');
      if (/^LOGIN$/i.test(cmd)) { logins++; s.write(arg.includes('avisos@agencia.test') ? `${tag} OK\r\n` : `${tag} NO\r\n`); }
      else if (/^(EXAMINE|SELECT)$/i.test(cmd)) s.write(`* ${correos.length} EXISTS\r\n${tag} OK\r\n`);
      else if (/^SEARCH$/i.test(cmd)) s.write(`* SEARCH ${correos.map((_, k) => k + 1).join(' ')}\r\n${tag} OK\r\n`);
      else if (/^FETCH$/i.test(cmd) && /HEADER\.FIELDS/.test(arg)) {
        const ids = arg.split(' ')[0].split(',').map(Number);
        for (const n of ids) { const h = Buffer.from(cab(correos[n - 1]), 'utf8').toString('latin1'); s.write(`* ${n} FETCH (BODY[HEADER.FIELDS (FROM SUBJECT DATE)] {${h.length}}\r\n${h})\r\n`); }
        s.write(`${tag} OK\r\n`);
      } else if (/^FETCH$/i.test(cmd) && /BODY\.PEEK\[TEXT\]/.test(arg)) {
        const n = Number(arg.split(' ')[0]); const t = Buffer.from(correos[n - 1].text, 'utf8').toString('latin1');
        s.write(`* ${n} FETCH (BODY[TEXT]<0> {${t.length}}\r\n${t})\r\n${tag} OK\r\n`);
      } else if (/^LOGOUT$/i.test(cmd)) { s.end(`* BYE\r\n${tag} OK\r\n`); return; }
      else s.write(`${tag} BAD\r\n`);
    }
  });
});

srv.listen(0, '127.0.0.1', async () => {
  try {
    for (const v of ['IMAP_HOST', 'IMAP_USER', 'IMAP_PASS']) delete process.env[v];
    // La caja de claves acepta una variable de entorno con el mismo nombre que la clave (SERVIDOR, USUARIO,
    // CONTRASENA): así se simula que el buzón está en la caja sin tocar la caja real.
    Object.assign(process.env, { SERVIDOR: 'localhost', USUARIO: 'avisos@agencia.test', CONTRASENA: 'x', IMAP_PORT: String(srv.address().port), CORREO_TLS_CA: path.join(dir, 'c.pem') });
    const { cargarBuzon } = require('../alertas-diarias');
    await cargarBuzon();
    ok(process.env.IMAP_HOST === 'localhost' && process.env.IMAP_USER === 'avisos@agencia.test', 'el buzón se coge de la caja de claves antes del barrido');

    const lectorImap = require('../src/fuentes/lector-imap');
    const alertas = require('../src/fuentes/alertas-email');
    const r = await alertas.recoger({ lector: lectorImap.crear(), desde: Date.now() - 86400000 });
    ok(r.status === 'ok' && logins === 1, `se conecta al buzón y lee (${r.status}: ${r.nota})`);
    const ops = r.oportunidades || [];
    ok(ops.length === 2 && ops.every((o) => o.portal === 'milanuncios'), `del aviso de Milanuncios salen ${ops.length} anuncios; el boletín y el correo cualquiera se descartan`);
    ok(JSON.stringify(ops.map((o) => [o.precio_pedido, o.m2, o.anunciante])) === JSON.stringify([[159000, 85, 'particular'], [245000, 70, 'agencia']]), 'precio, metros y particular / profesional bien leídos');

    const { comparar } = require('../alertas-diarias');
    const c = comparar({ oportunidades: ops }, { oportunidades: [] });
    ok(c.nuevos.length === 1 && c.nuevos[0].url.endsWith('000000001.htm'), 'entra en el aviso diario como particular nuevo (el profesional no)');
    const c2 = comparar({ oportunidades: ops }, { oportunidades: ops });
    ok(c2.nuevos.length === 0, 'al día siguiente, el mismo anuncio ya no cuenta como nuevo');

    process.env.USUARIO = 'otro@agencia.test'; process.env.IMAP_USER = 'otro@agencia.test';
    const r2 = await alertas.recoger({ lector: lectorImap.crear(), desde: Date.now() - 86400000 });
    ok(r2.status !== 'ok' || !(r2.oportunidades || []).length, `con usuario equivocado no entra nada (${r2.status}: ${String(r2.nota).slice(0, 70)})`);
  } catch (e) { console.error('ERROR', e); process.exitCode = 1; }
  srv.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(process.exitCode ? '\nHAY FALLOS' : '\nTODO OK');
  process.exit(process.exitCode || 0);
});
