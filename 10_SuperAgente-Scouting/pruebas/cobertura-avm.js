/*
 * ¿Cuántos de los anuncios que rastreamos puede valorar el AVM?
 * El AVM tiene una tabla de barrios de Valencia; los portales usan sus propios
 * nombres de zona. Esto mide el solape real, sin tocar nada.
 *   node pruebas/cobertura-avm.js
 */
const path = require('node:path');
const rastreador = require('../src/fuentes/rastreador');
const portales = require('../src/fuentes/portales');

const avm = require(path.resolve(__dirname, '..', '..', '08_App-Acceso', 'src', 'avm.js'));

const URLS = [
  'https://www.fotocasa.es/es/comprar/viviendas/valencia-capital/todas-las-zonas/l',
  'https://www.habitaclia.com/viviendas-valencia.htm',
  'https://www.pisos.com/venta/pisos-valencia/',
];

(async () => {
  const todas = [];
  for (const u of URLS) {
    const r = await rastreador.pedir(u);
    if (r.ok) todas.push(...portales.parsear(u, r.html).oportunidades);
  }

  const tabulados = avm.BARRIOS.map((b) => b.name);
  const cuenta = new Map();
  for (const o of todas) {
    const b = o.barrio || '(sin barrio)';
    cuenta.set(b, (cuenta.get(b) || 0) + 1);
  }

  const cubiertos = [...cuenta].filter(([b]) => tabulados.includes(b));
  const nCub = cubiertos.reduce((a, [, n]) => a + n, 0);

  console.log(`\nAnuncios: ${todas.length}`);
  console.log(`Barrios en la tabla del AVM: ${tabulados.length}`);
  console.log(`Zonas distintas que dan los portales: ${cuenta.size}`);
  console.log(`Anuncios valorables hoy: ${nCub}/${todas.length} (${Math.round(nCub / todas.length * 100)}%)\n`);

  console.log('Zonas más frecuentes que el AVM NO cubre:');
  [...cuenta].filter(([b]) => !tabulados.includes(b))
    .sort((a, b) => b[1] - a[1]).slice(0, 15)
    .forEach(([b, n]) => console.log(`  ${String(n).padStart(3)} × ${b}`));

  console.log('\nBarrios tabulados que SÍ aparecen:');
  cubiertos.forEach(([b, n]) => console.log(`  ${String(n).padStart(3)} × ${b}`));
  console.log();
})();
