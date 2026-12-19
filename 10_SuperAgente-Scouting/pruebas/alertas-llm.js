/*
 * Respaldo LLM de las alertas (ScrapeGraphAI + Ollama local).
 *  1. Siempre: la red anti-invención con un LLM simulado (url inventada, precio inventado, particular sin base).
 *  2. Siempre: recoger() solo llama al respaldo cuando el parser determinista no saca nada.
 *  3. Si el extractor está instalado y SCOUT_EXTRACTOR_LLM=1: pasada REAL con Ollama sobre un aviso
 *     en un formato que el parser determinista no entiende (precio en «EUR» sin «€»).
 */
const assert = require('assert');
process.env.SCOUT_RESOLVER_ENLACES = '0'; // la prueba no sale a la red a resolver redirectores
const alertas = require('../src/fuentes/alertas-email');
const llm = require('../src/fuentes/extractor-llm');
const deps = { esFicha: alertas.esFicha, anuncianteDe: alertas.anuncianteDe };

// Formato raro: precio como «EUR 159.000», sin «€». El parser determinista no lo ve.
const correo = {
  from: 'alertas@fotocasa.es', subject: 'Nuevos pisos en tu búsqueda', date: '2026-09-25',
  text: [
    'Hay novedades en tu búsqueda guardada',
    'Piso luminoso en Benimaclet · 3 hab · 85 m2 · EUR 159.000 · Particular',
    'Ver: https://www.fotocasa.es/es/comprar/vivienda/valencia-capital/benimaclet/123456789/d?from=alerta',
    'Ático en Russafa · 2 hab · 70 m2 · EUR 245.000 · Inmobiliaria Sol',
    'Ver: https://www.fotocasa.es/es/comprar/vivienda/valencia-capital/russafa/987654321/d',
  ].join('\n'),
};
assert.strictEqual(alertas.parsearAviso(correo).length, 0, 'el formato debe ser opaco al parser determinista');

// 1. Red anti-invención
const simulado = () => JSON.stringify({ anuncios: [
  { url: 'https://www.fotocasa.es/es/comprar/vivienda/valencia-capital/benimaclet/123456789/d', titulo: 'Piso Benimaclet', precio: 159000, m2: 85, habitaciones: 3, anunciante: 'particular' },
  { url: 'https://www.fotocasa.es/es/comprar/vivienda/valencia-capital/russafa/987654321/d', titulo: 'Ático Russafa', precio: 250000, m2: 70, habitaciones: 2, anunciante: 'agencia' },
  { url: 'https://www.fotocasa.es/es/comprar/vivienda/valencia-capital/inventado/555/d', precio: 100000 },
  { url: 'https://www.idealista.com/inmueble/1/', precio: 159000 },
] });
const ops = llm.extraer(correo, 'fotocasa', deps, { ejecutar: simulado });
assert.strictEqual(ops.length, 2, 'url inventada o de otro portal → fuera: ' + JSON.stringify(ops, null, 1));
assert.deepStrictEqual(ops.map((o) => [o.precio_pedido, o.m2, o.habitaciones, o.anunciante]),
  [[159000, 85, 3, 'particular'], [null, 70, 2, 'agencia']], 'precio que no está en el correo → null');
assert(ops.every((o) => o.extraido_por === 'llm_respaldo' && o.origen === 'alerta_email'));
assert.deepStrictEqual(llm.extraer(correo, 'fotocasa', deps, { ejecutar: () => 'no es json' }), [], 'salida rota → []');
console.log('OK red anti-invención: url inventada fuera, precio inventado a null, marcas de origen');

(async () => {
  // 2. recoger(): el respaldo solo entra cuando el determinista falla
  let llamadas = 0;
  const falso = (c, p, d) => { llamadas++; return llm.extraer(c, p, d, { ejecutar: simulado }); };
  const normal = { from: 'alertas@milanuncios.com', subject: 's', date: 'd', text: 'Piso https://www.milanuncios.com/anuncios/x-111.htm 150.000 €' };
  const r = await alertas.recoger({ lector: { listar: async () => [normal, correo] }, extractorLLM: falso });
  assert.strictEqual(llamadas, 1, 'el aviso normal no debe pasar por el LLM');
  assert.strictEqual(r.oportunidades.length, 3);
  assert(/respaldo LLM/.test(r.nota), r.nota);
  console.log('OK recoger(): respaldo solo en el correo que el parser no entiende — ' + r.nota);

  // 3. Pasada real
  if (!llm.activo()) { console.log('SALTADO pasada real: pon SCOUT_EXTRACTOR_LLM=1 (y el venv de extractor-llm/)'); return; }
  const t0 = Date.now();
  const reales = llm.extraer(correo, 'fotocasa', deps);
  console.log(`Pasada real (${process.env.SCOUT_LLM_MODELO || 'qwen2.5:14b'}, ${((Date.now() - t0) / 1000).toFixed(1)} s):`, JSON.stringify(reales.map((o) => [o.url.split('/').slice(-3, -1).join('/'), o.precio_pedido, o.m2, o.habitaciones, o.anunciante])));
  assert.strictEqual(reales.length, 2, 'el LLM debe encontrar los 2 anuncios');
  assert(reales.some((o) => o.precio_pedido === 159000 && o.anunciante === 'particular'), 'Benimaclet: 159.000, particular');
  console.log('OK pasada real con Ollama');
})().catch((e) => { console.error(e); process.exit(1); });
