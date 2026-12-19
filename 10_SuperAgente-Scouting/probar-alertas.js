/*
 * Prueba de alertas-diarias.js SIN rastrear nada: dos barridos inventados con resultado conocido,
 * y el resumen enviado a un servidor de correo DE MENTIRA (no sale nada a nadie).
 *   node probar-alertas.js      (desde 10_SuperAgente-Scouting; necesita openssl)
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const tls = require('node:tls');
const { execFileSync, spawnSync } = require('node:child_process');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mia-alertas-'));
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };
const op = (url, anunciante, extra = {}) => ({ url, anunciante, zona: 'russafa', precio_pedido: 200000, m2: 80, diferencia_pct: 12, portal: 'fotocasa', ...extra });
const antes = { generado: '2026-10-03T07:00:00Z', oportunidades: [op('https://p/A', 'particular'), op('https://p/B', 'particular'), op('https://p/C', 'agencia')] };
const hoy = { generado: '2026-10-04T07:00:00Z', oportunidades: [
  op('https://p/A', 'particular'), op('https://p/D', 'particular', { diferencia_pct: 25, zona: 'el carmen' }),
  op('https://p/E', 'agencia'), op('https://p/F', 'particular', { diferencia_pct: -5 }), op('https://p/G', 'desconocido')] };
fs.writeFileSync(path.join(dir, 'oportunidades-2026-10-03.json'), JSON.stringify(antes));
fs.writeFileSync(path.join(dir, 'oportunidades-2026-10-04.json'), JSON.stringify(hoy));

process.env.SCOUT_BARRIDOS_DIR = dir;   // antes de cargar el módulo: fija su carpeta al cargarse
const { comparar, componerCorreo, anteriorA } = require('./alertas-diarias');
const c = comparar(hoy, antes);
ok(c.total_particulares === 3, `particulares de hoy: ${c.total_particulares} (A, D, F)`);
ok(c.nuevos.map((o) => o.url).join() === 'https://p/D,https://p/F', `nuevos = D y F (${c.nuevos.map((o) => o.url.slice(-1)).join(', ')}); A ya estaba, E es agencia, G desconocido`);
ok(comparar(hoy, null).nuevos.length === 0, 'sin barrido anterior: no marca nada como nuevo');
const { asunto, texto } = componerCorreo(c.nuevos, { fecha: '4/10/2026', anterior: '3/10/2026' });
ok(asunto === 'Mediterra · 2 particulares nuevos (4/10/2026)', `asunto: «${asunto}»`);
ok(texto.indexOf('https://p/D') < texto.indexOf('https://p/F'), 'ordenados de más barato a más caro respecto al barrio');
ok(/25 % por debajo/.test(texto) && /5 % por encima/.test(texto), 'dice cuánto por debajo o por encima de su barrio');

// Proceso completo con servidor de correo de mentira
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost', '-keyout', path.join(dir, 'k.pem'), '-out', path.join(dir, 'c.pem')], { stdio: 'ignore' });
const recibidos = [];
const srv = tls.createServer({ key: fs.readFileSync(path.join(dir, 'k.pem')), cert: fs.readFileSync(path.join(dir, 'c.pem')) }, (s) => {
  s.setEncoding('utf8'); let buf = '', data = false, m = { rcpt: [] };
  s.write('220 mentira\r\n');
  s.on('data', (d) => {
    buf += d;
    if (data) { const i = buf.indexOf('\r\n.\r\n'); if (i < 0) return; m.data = buf.slice(0, i); buf = buf.slice(i + 5); data = false; recibidos.push(m); m = { rcpt: [] }; s.write('250 OK\r\n'); return; }
    let i; while (!data && (i = buf.indexOf('\r\n')) >= 0) {
      const l = buf.slice(0, i); buf = buf.slice(i + 2);
      if (/^EHLO/i.test(l)) s.write('250-x\r\n250 AUTH PLAIN\r\n'); else if (/^AUTH/i.test(l)) s.write('235 OK\r\n');
      else if (/^MAIL/i.test(l)) s.write('250 OK\r\n'); else if (/^RCPT TO:/i.test(l)) { m.rcpt.push(l.slice(8)); s.write('250 OK\r\n'); }
      else if (/^DATA/i.test(l)) { data = true; s.write('354 OK\r\n'); } else if (/^QUIT/i.test(l)) s.end('221\r\n');
    }
  });
});
srv.listen(0, '127.0.0.1', () => {
  const base = { ...process.env, SCOUT_BARRIDOS_DIR: dir, CORREO_TLS_CA: path.join(dir, 'c.pem'), SMTP_HOST: 'localhost', SMTP_PORT: String(srv.address().port), SMTP_USER: 'portal@agencia.test', SMTP_PASS: 'x' };
  const correr = (env, ...a) => new Promise((res) => { const p = require('node:child_process').spawn(process.execPath, ['alertas-diarias.js', '--sin-rastrear', ...a], { cwd: __dirname, env }); let o = ''; p.stdout.on('data', (d) => (o += d)); p.stderr.on('data', (d) => (o += d)); p.on('close', () => res(o)); });
  (async () => {
    const hoyF = path.join(dir, 'oportunidades-2026-10-04.json'), antesF = path.join(dir, 'oportunidades-2026-10-03.json');
    ok(anteriorA(hoyF) === antesF, 'encuentra solo el barrido anterior en la carpeta');
    let o = await correr({ ...base, SCOUT_AVISO_PARA: '' }, hoyF, antesF);
    ok(/falta el destinatario/.test(o) && recibidos.length === 0, 'sin destinatario: no envía, solo aviso en la app');
    const n = JSON.parse(fs.readFileSync(path.join(dir, 'nuevos-actual.json'), 'utf8'));
    const a = JSON.parse(fs.readFileSync(path.join(dir, 'actual.json'), 'utf8'));
    ok(n.n_nuevos === 2 && n.barrido_generado === hoy.generado && a.generado === hoy.generado, 'deja actual.json y nuevos-actual.json del mismo barrido');
    o = await correr({ ...base, SCOUT_AVISO_PARA: 'directora@agencia.test' }, hoyF, antesF);
    const m = recibidos[0] || {};
    ok(recibidos.length === 1 && m.rcpt[0] === '<directora@agencia.test>', 'con destinatario: UN correo a la directora');
    const cuerpo = Buffer.from((m.data || '').split('\r\n\r\n').slice(1).join('').replace(/\r\n/g, ''), 'base64').toString('utf8');
    ok(cuerpo.includes('https://p/D') && cuerpo.includes('El carmen'), 'el correo lleva enlace y zona de cada nuevo');
    ok(!/tel[eé]fono|\b[6789]\d{8}\b/i.test(cuerpo), 'sin teléfonos de particulares');
    o = await correr({ ...base, SCOUT_AVISO_PARA: 'directora@agencia.test' }, hoyF, hoyF);
    ok(/no se envía correo/.test(o) && recibidos.length === 1, 'sin particulares nuevos: no envía nada');
    srv.close(); fs.rmSync(dir, { recursive: true, force: true });
    console.log(process.exitCode ? '\nHAY FALLOS' : '\nTODO OK');
  })();
});
