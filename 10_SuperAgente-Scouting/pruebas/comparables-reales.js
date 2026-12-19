/*
 * €/m² REAL por zona, calculado con los anuncios que acabamos de rastrear.
 * Son comparables observados hoy en el mercado, no una tabla fija de hace meses.
 *   node pruebas/comparables-reales.js
 */
const rastreador = require('../src/fuentes/rastreador');
const portales = require('../src/fuentes/portales');

const URLS = [
  'https://www.fotocasa.es/es/comprar/viviendas/valencia-capital/todas-las-zonas/l',
  'https://www.habitaclia.com/viviendas-valencia.htm',
  'https://www.pisos.com/venta/pisos-valencia/',
];

const mediana = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

(async () => {
  const todas = [];
  for (const u of URLS) {
    const r = await rastreador.pedir(u);
    if (r.ok) todas.push(...portales.parsear(u, r.html).oportunidades);
  }

  const conPpm = todas
    .filter((o) => o.precio_pedido && o.m2)
    .map((o) => ({ ...o, ppm: Math.round(o.precio_pedido / o.m2) }))
    .filter((o) => o.ppm >= 300 && o.ppm <= 15000); // rango plausible

  console.log(`\n${conPpm.length}/${todas.length} anuncios con €/m² calculable\n`);

  const global = mediana(conPpm.map((o) => o.ppm));
  console.log(`Mediana global Valencia: ${global} €/m²`);
  console.log(`Rango: ${Math.min(...conPpm.map((o) => o.ppm))} – ${Math.max(...conPpm.map((o) => o.ppm))} €/m²\n`);

  // Por zona, solo donde hay muestra suficiente para que signifique algo.
  const porZona = new Map();
  for (const o of conPpm) {
    const z = (o.barrio || '(sin zona)').toLowerCase();
    if (!porZona.has(z)) porZona.set(z, []);
    porZona.get(z).push(o.ppm);
  }

  console.log('Por zona (n ≥ 2):');
  [...porZona].filter(([, v]) => v.length >= 2)
    .sort((a, b) => b[1].length - a[1].length)
    .forEach(([z, v]) => console.log(`  n=${String(v.length).padStart(2)}  ${String(mediana(v)).padStart(5)} €/m²  ${z}`));

  const pocos = [...porZona].filter(([, v]) => v.length < 2).length;
  console.log(`\n${pocos} zonas con un solo anuncio: no dan mediana fiable.\n`);

  // Los que más se desvían de la mediana global, por abajo.
  console.log('Más por debajo de la mediana global:');
  conPpm.sort((a, b) => a.ppm - b.ppm).slice(0, 8).forEach((o) => {
    const d = Math.round((1 - o.ppm / global) * 100);
    console.log(`  -${String(d).padStart(2)}%  ${String(o.ppm).padStart(5)} €/m²  ` +
      `${String(o.precio_pedido).padStart(7)} €  ${o.m2}m²  ${o.anunciante.padEnd(11)} ` +
      `${(o.barrio || '—').slice(0, 24).padEnd(24)} ${o.portal}`);
  });
  console.log();
})();
