/*
 * FIXTURE SINTÉTICO (no es un correo real): comprueba que un aviso HTML con varios anuncios
 * se parte en anuncios distintos, con precio, m², url y particular/agencia. Cuando llegue
 * el primer aviso REAL de Milanuncios hay que repetir esto con él (ver ESTADO.md).
 */
const assert = require('assert');
const { aTexto } = require('../src/fuentes/lector-imap');
const alertas = require('../src/fuentes/alertas-email');

const html = `<html><body><h1>Nuevos anuncios de tu b=C3=BAsqueda</h1>
<table><tr><td><a href="https://www.milanuncios.com/venta-de-pisos-en-valencia-valencia/piso-en-benimaclet-000000001.htm">Piso en Benimaclet</a><br>
Particular =C2=B7 3 hab =C2=B7 85 m=C2=B2<br>159.000 =E2=82=AC</td></tr>
<tr><td><a href="https://www.milanuncios.com/venta-de-pisos-en-valencia-valencia/atico-en-russafa-000000002.htm">=C3=81tico en Russafa</a><br>
Profesional =C2=B7 2 hab =C2=B7 70 m=C2=B2<br>245.000 =E2=82=AC</td></tr></table></body></html>`;
const texto = aTexto('Content-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n' + html);
assert(texto.includes('búsqueda') && texto.includes('Ático') && texto.includes('€'), 'decodificación QP/utf8');
const ops = alertas.parsearAviso({ from: 'alertas@milanuncios.com', subject: 'Nuevos anuncios', date: '2026-09-22T10:00:00Z', text: texto });
assert.strictEqual(ops.length, 2, `esperaba 2 anuncios, hay ${ops.length}: ${JSON.stringify(ops, null, 1)}`);
assert.deepStrictEqual(ops.map((o) => [o.precio_pedido, o.m2, o.habitaciones, o.anunciante]), [[159000, 85, 3, 'particular'], [245000, 70, 2, 'agencia']]);
assert(ops[0].url.endsWith('000000001.htm') && ops[1].url.endsWith('000000002.htm'));
assert(!/^https?:/.test(ops[0].direccion), 'la dirección no debe ser la url');
// Lector falso → recoger() completo, y comparables/mercado no deben romper con estos campos.
// Estructura REAL de un aviso de Milanuncios (22-sep-2026): imagen, título y precio van en enlaces de
// seguimiento DISTINTOS (ablink…/uni/ls/click?upn=…) que redirigen (302) al mismo anuncio. Aquí el
// resolver se simula; en producción src/fuentes/enlaces.js hace un HEAD al redirector del portal.
const real = [
  'Estos anuncios que te interesan',
  '', 'https://ablink.hola.milanuncios.com/uni/ls/click?upn=AAA1', '',
  'https://ablink.hola.milanuncios.com/uni/ls/click?upn=AAA2 Piso 3 habitaciones Benimaclet', '',
  'https://ablink.hola.milanuncios.com/uni/ls/click?upn=AAA3 149.000 €', '', 'Valencia', '',
  'https://ablink.hola.milanuncios.com/uni/ls/click?upn=BBB1', '',
  'https://ablink.hola.milanuncios.com/uni/ls/click?upn=BBB2 Ático Russafa 70 m2', '',
  'https://ablink.hola.milanuncios.com/uni/ls/click?upn=BBB3 239.000 €', '', 'Valencia', '',
  'Si deseas dejar de recibir https://ablink.hola.milanuncios.com/ls/click?upn=CCC pulsa aquí .',
].join('\n');
const destino = { AAA: 'https://www.milanuncios.com/anuncios/-111.htm?lid=x&stc=em-alert', BBB: 'https://www.milanuncios.com/anuncios/-222.htm?lid=y&stc=em-alert', CCC: 'https://www.milanuncios.com/baja' };
const fetchFalso = async (u) => ({ status: 302, headers: { get: (h) => (h === 'location' ? destino[u.match(/upn=([A-Z]+)/)[1]] : null) } });
(async () => {
  const { resolverTexto } = require('../src/fuentes/enlaces');
  const resuelto = await resolverTexto(real, { fetchImpl: fetchFalso });
  const opsReal = alertas.parsearAviso({ from: 'no-reply@hola.milanuncios.com', subject: '"pisos valencia particulares", nuevos anuncios', date: '2026-09-22', text: resuelto });
  assert.strictEqual(opsReal.length, 2, 'aviso real: ' + JSON.stringify(opsReal, null, 1));
  assert.deepStrictEqual(opsReal.map((o) => [o.url, o.precio_pedido, o.m2, o.habitaciones, o.anunciante, o.direccion]), [
    ['https://www.milanuncios.com/anuncios/-111.htm', 149000, null, 3, 'particular', 'Piso 3 habitaciones Benimaclet'],
    ['https://www.milanuncios.com/anuncios/-222.htm', 239000, 70, null, 'particular', 'Ático Russafa 70 m2'],
  ]);
  console.log('OK aviso real Milanuncios: enlaces de seguimiento resueltos, título+precio fundidos por anuncio, particular por el nombre de la búsqueda');

  const r = await alertas.recoger({ lector: { listar: async () => [{ from: 'alertas@milanuncios.com', subject: 's', date: '2026-09-22', text: texto }] } });
  assert.strictEqual(r.status, 'ok'); assert.strictEqual(r.oportunidades.length, 2);
  const comparables = require('../src/comparables'); const mercado = require('../src/mercado');
  const idx = comparables.construir(r.oportunidades, 'venta');
  for (const op of r.oportunidades) mercado.precioMercado(idx, op, comparables.referencia(idx, op.barrio));
  console.log('OK alertas-fixture: 2 anuncios, QP+utf8, particular/agencia, url, recoger() y modelos sin romper');
})().catch((e) => { console.error(e); process.exit(1); });
