/*
 * ¿El €/m² depende del tamaño del piso? Si depende, comparar un 60 m² contra la
 * mediana de su zona (que incluye 200 m²) inventa oportunidades que no existen.
 *   node pruebas/efecto-tamano.js
 */
const rastreador = require('../src/fuentes/rastreador');
const portales = require('../src/fuentes/portales');

const URLS = [
  'https://www.fotocasa.es/es/comprar/viviendas/valencia-capital/todas-las-zonas/l',
  'https://www.habitaclia.com/viviendas-valencia.htm',
  'https://www.pisos.com/venta/pisos-valencia_capital/',
];

const mediana = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};

/** Correlación de Pearson entre dos series. */
function pearson(xs, ys) {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    dx += (xs[i] - mx) ** 2;
    dy += (ys[i] - my) ** 2;
  }
  return num / Math.sqrt(dx * dy);
}

(async () => {
  const todas = [];
  for (const u of URLS) {
    const r = await rastreador.pedir(u);
    if (r.ok) todas.push(...portales.parsear(u, r.html).oportunidades);
  }
  const v = todas.filter((o) => o.precio_pedido > 0 && o.m2 > 0)
    .map((o) => ({ m2: o.m2, ppm: o.precio_pedido / o.m2 }))
    .filter((o) => o.ppm >= 500 && o.ppm <= 12000);

  console.log(`\nn = ${v.length}`);
  console.log(`Correlación m² ↔ €/m²: ${pearson(v.map((x) => x.m2), v.map((x) => x.ppm)).toFixed(3)}`);

  const tramos = [[0, 60], [60, 90], [90, 120], [120, 180], [180, 10000]];
  console.log('\n€/m² por tramo de superficie:');
  for (const [a, b] of tramos) {
    const t = v.filter((x) => x.m2 >= a && x.m2 < b).map((x) => Math.round(x.ppm));
    if (t.length) {
      console.log(`  ${String(a).padStart(3)}-${String(b === 10000 ? '+' : b).padEnd(4)} m²  ` +
        `n=${String(t.length).padStart(2)}  mediana ${mediana(t)} €/m²`);
    }
  }
  const global = mediana(v.map((x) => Math.round(x.ppm)));
  console.log(`\nMediana global: ${global} €/m²`);
  console.log('\nSi los tramos se parecen, el tamaño no distorsiona y basta con la zona.');
  console.log('Si difieren mucho, hay que ajustar por tamaño o comparar solo entre similares.\n');
})();
