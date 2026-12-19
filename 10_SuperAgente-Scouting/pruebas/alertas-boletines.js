/*
 * REGRESIÓN con correos REALES del buzón (24-sep-2026): idealista y fotocasa mandan su boletín
 * de noticias desde diario./newsletter., y el parser llegó a sacar de ahí un "piso" de 50.000 €
 * («Fotocasa y Barbie sortean 50.000€ para la entrada de tu próximo hogar»). Un boletín no es
 * una alerta de búsqueda: ni es portal (EDITORIALES) ni enlaza fichas (FICHAS) → 0 anuncios.
 * Extractos anonimizados en pruebas/datos/.
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const al = require('../src/fuentes/alertas-email');

const casos = [
  { fichero: 'boletin-fotocasa-24sep2026.txt', from: 'newsletter.fotocasa@newsletter.fotocasa.es', asunto: 'Gonzalo Bernardos prevé qué pasará con el precio de la vivienda' },
  { fichero: 'boletin-idealista-24sep2026.txt', from: 'news@diario.idealista.com', asunto: 'Está pasando 24/09/2026' },
];
for (const c of casos) {
  const text = fs.readFileSync(path.join(__dirname, 'datos', c.fichero), 'utf8');
  assert.strictEqual(al.portalDe(c.from), null, `${c.from} no debe contar como alerta de portal`);
  assert.deepStrictEqual(al.parsearAviso({ from: c.from, subject: c.asunto, date: '2026-09-24', text }), [],
    `${c.fichero} no debe producir anuncios`);
}
// Los remitentes de aviso de verdad siguen valiendo, y solo con ficha.
assert.strictEqual(al.portalDe('no-reply@hola.milanuncios.com'), 'milanuncios');
assert.strictEqual(al.esFicha('https://www.milanuncios.com/anuncios/-535691106.htm', 'milanuncios'), true);
assert.strictEqual(al.esFicha('http://ablink.newsletter.fotocasa.es/ls/click', 'fotocasa'), false);
assert.strictEqual(al.esFicha('https://www.fotocasa.es/es/comprar/vivienda/valencia-capital/12345', 'fotocasa'), true);
console.log('OK boletines: idealista y fotocasa editoriales descartados, 0 anuncios inventados');
