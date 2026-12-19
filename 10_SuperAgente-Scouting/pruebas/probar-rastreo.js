/*
 * Prueba real del rastreador contra los portales. No parsea nada: solo comprueba
 * si nos dejan pasar, y deja constancia honesta de quién bloquea.
 *   node pruebas/probar-rastreo.js
 */
const r = require('../src/fuentes/rastreador');

const URLS = [
  'https://www.idealista.com/venta-viviendas/valencia-valencia/',
  'https://www.fotocasa.es/es/comprar/viviendas/valencia-capital/todas-las-zonas/l',
  'https://www.habitaclia.com/viviendas-valencia.htm',
  'https://www.pisos.com/venta/pisos-valencia/',
  'https://www.milanuncios.com/venta-de-pisos-en-valencia/',
  'https://subastas.boe.es/subastas_ava.php',
];

(async () => {
  console.log(`agente: ${r.UA}\n`);
  for (const u of URLS) {
    const t0 = Date.now();
    const res = await r.pedir(u);
    const host = new URL(u).host.padEnd(22);
    const ms = String(Date.now() - t0).padStart(5);
    if (res.ok) {
      console.log(`PASA   ${host} ${ms}ms  ${res.html.length} bytes`);
      if (res.aviso_tos) console.log(`       ⚠ ${res.aviso_tos}`);
    } else {
      console.log(`NO     ${host} ${ms}ms  ${res.motivo}`);
    }
  }
})();
