/*
 * Prueba de «scouting en cualquier ciudad» SIN rastrear nada (no sale a internet).
 *
 *   1. Municipios: buscador, capitales y nombres en castellano.
 *   2. Direcciones de cada portal: Valencia igual que siempre; otras ciudades con candidatas.
 *   3. Barrido completo (cli.js exportar) con un rastreador falso: dos ciudades, la primera
 *      dirección candidata falla y vale la segunda, comparables separados por ciudad.
 *
 *   node probar-ciudades.js
 */
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

let ok = 0, mal = 0;
function prueba(nombre, fn) {
  try { fn(); ok++; console.log('  ✓ ' + nombre); } catch (e) { mal++; console.log('  ✕ ' + nombre + '\n    ' + e.message); }
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ciudades-'));
process.env.SCOUT_CIUDADES_JSON = path.join(tmp, 'ciudades.json');
const municipios = require('../08_App-Acceso/src/municipios');
const ciudades = require('./src/ciudades');

console.log('\nMunicipios');
prueba('están los 8.132 del INE', () => assert.strictEqual(municipios.TODOS.length, 8132));
prueba('las 52 capitales existen', () => assert.ok([...municipios.CAPITALES].every((i) => municipios.porIne(i))));
prueba('«alicante» encuentra Alacant (capital) primero', () => {
  const r = municipios.buscar('alicante');
  assert.strictEqual(r[0].ine, '03014'); assert.strictEqual(r[0].capital, true);
});
prueba('sin tildes: «malaga» → Málaga', () => assert.strictEqual(municipios.buscar('malaga')[0].nombre, 'Málaga'));
prueba('menos de 2 letras no busca', () => assert.deepStrictEqual(municipios.buscar('v'), []));
prueba('sin fichero: Valencia capital, como siempre', () => {
  const e = municipios.elegidas();
  assert.deepStrictEqual(e.ciudades.map((c) => c.ine), ['46250']); assert.strictEqual(e.guardado, false);
});
prueba('guardar y leer la lista', () => {
  const e = municipios.guardar(['28079', '03014', '28079', 'xx'], 'prueba');
  assert.deepStrictEqual(e.ciudades.map((c) => c.ine), ['28079', '03014']); assert.strictEqual(e.guardado, true);
});
prueba('no deja guardar vacía ni más del máximo', () => {
  assert.throws(() => municipios.guardar([]), /al menos una/);
  assert.throws(() => municipios.guardar(municipios.TODOS.slice(0, municipios.MAX_CIUDADES + 1).map((c) => c.ine)), /Como mucho/);
});

console.log('\nDirecciones de los portales');
prueba('Valencia: exactamente las de siempre', () => {
  const l = ciudades.listados(municipios.porIne('46250'));
  assert.deepStrictEqual(l.venta.map((x) => x[0]), ciudades.VALENCIA.venta);
  assert.ok(l.venta.every((x) => x.length === 1));
});
prueba('Madrid (capital): fotocasa prueba «madrid-capital» antes que «madrid»', () => {
  const v = ciudades.listados(municipios.porIne('28079')).venta[0];
  assert.deepStrictEqual(v, ['https://www.fotocasa.es/es/comprar/viviendas/madrid-capital/todas-las-zonas/l',
    'https://www.fotocasa.es/es/comprar/viviendas/madrid/todas-las-zonas/l']);
});
prueba('Alicante: castellano primero y oficial después', () => {
  const v = ciudades.listados(municipios.porIne('03014')).venta;
  assert.ok(v[0][0].includes('/alicante-capital/')); assert.ok(v[0].some((u) => u.includes('/alacant-capital/')));
  assert.ok(v.find((x) => x[0].includes('pisos.com'))[0].endsWith('/pisos-alicante_capital/'));
});
prueba('pueblo con apóstrofo y tilde: l\'Alfàs del Pi', () => {
  const v = ciudades.listados(municipios.porIne('03011')).venta;
  assert.ok(v[0].includes('https://www.fotocasa.es/es/comprar/viviendas/alfaz-del-pi/todas-las-zonas/l'));
  assert.ok(v[0].includes('https://www.fotocasa.es/es/comprar/viviendas/l-alfas-del-pi/todas-las-zonas/l'));
  assert.ok(!v.flat().some((u) => /[^\x00-\x7f' ]/.test(u)));
});
prueba('Jávea: se busca por su nombre en castellano y prueba los dos nombres juntos', () => {
  assert.strictEqual(municipios.buscar('javea')[0].ine, '03082');
  const v = ciudades.listados(municipios.porIne('03082')).venta.flat();
  assert.ok(v.includes('https://www.fotocasa.es/es/comprar/viviendas/javea-xabia/todas-las-zonas/l'));
  assert.ok(v.includes('https://www.pisos.com/venta/pisos-xabia_javea/'));
  assert.ok(v.includes('https://es.wallapop.com/inmobiliaria/piso/javea'));
});
prueba('municipio: se descarta lo que dice ser de otro pueblo (casos de 21-12-2026)', () => {
  const donostia = municipios.porIne('20069'), eivissa = municipios.porIne('07026'), pamplona = municipios.porIne('31201');
  assert.strictEqual(ciudades.esMunicipio(donostia, ' San Amaro'), false);
  assert.strictEqual(ciudades.esMunicipio(eivissa, 'Maó'), false);
  assert.strictEqual(ciudades.esMunicipio(municipios.porIne('28079'), 'Madrid Capital'), true);
  assert.strictEqual(ciudades.esMunicipio(municipios.porIne('46250'), 'Valencia'), true);
});
prueba('municipio: se quedan los anuncios sin municipio y los nombres en dos lenguas', () => {
  const donostia = municipios.porIne('20069'), eivissa = municipios.porIne('07026'), pamplona = municipios.porIne('31201');
  assert.strictEqual(ciudades.esMunicipio(donostia, null), true);
  assert.strictEqual(ciudades.esMunicipio(donostia, 'San Sebastián'), true);
  assert.strictEqual(ciudades.esMunicipio(eivissa, 'Ibiza'), true);
  assert.strictEqual(ciudades.esMunicipio(pamplona, ' Pamplona / Iruña'), true);
  assert.strictEqual(ciudades.esMunicipio(pamplona, 'Pamplona Iru&#xF1;a'), true);
  assert.strictEqual(ciudades.esMunicipio(pamplona, 'Iruña'), true);
});
prueba('Donostia en wallapop prueba también los dos nombres juntos', () => {
  const v = ciudades.listados(municipios.porIne('20069')).venta.flat();
  assert.ok(v.includes('https://es.wallapop.com/inmobiliaria/piso/donostia-san-sebastian'));
});
prueba('«Alicante capital» se reconoce como la ciudad (no como barrio)', () => {
  assert.ok(ciudades.esDe(municipios.porIne('03014'), 'Alicante Capital'));
  assert.ok(!ciudades.esDe(municipios.porIne('03014'), 'Centro'));
});

console.log('\nBarrido con rastreador falso (dos ciudades)');
// Madrid sirve solo «madrid» (no «madrid-capital»); Alicante solo «alicante-capital».
const falso = path.join(tmp, 'falso.js');
fs.writeFileSync(falso, `
const rastreador = require(${JSON.stringify(path.join(__dirname, 'src/fuentes/rastreador'))});
const portales = require(${JSON.stringify(path.join(__dirname, 'src/fuentes/portales'))});
const pedidas = [];
rastreador.pedir = async (url) => { pedidas.push(url);
  const bueno = url === 'https://www.fotocasa.es/es/comprar/viviendas/madrid/todas-las-zonas/l'
    || url === 'https://www.fotocasa.es/es/comprar/viviendas/alicante-capital/todas-las-zonas/l';
  return bueno ? { ok: true, html: url } : { ok: false, motivo: 'no existe (prueba)' }; };
portales.paginas = (url) => [url];
portales.parsear = (url) => {
  const madrid = url.includes('/madrid/');
  const base = madrid ? 5000 : 2000;
  const ops = [0, 1, 2, 3].map((i) => ({ id: (madrid ? 'm' : 'a') + i, portal: 'fotocasa', url: url + '#' + i,
    precio_pedido: (base + (i === 0 ? -1500 : i * 50)) * 80, m2: 80, barrio: i === 3 ? (madrid ? 'Madrid' : 'Alicante Capital') : 'Centro',
    anunciante: i === 0 ? 'particular' : 'agencia', municipio: madrid ? 'Madrid' : 'Alicante' }));
  return { status: 'ok', oportunidades: ops };
};
process.on('exit', () => require('fs').writeFileSync(${JSON.stringify(path.join(tmp, 'pedidas.json'))}, JSON.stringify(pedidas)));
`);
const salida = path.join(tmp, 'oportunidades.json');
const env = { ...process.env, SCOUT_PAGINAS: '1', SCOUT_TODOS: '1', IDEALISTA_API_KEY: '', IDEALISTA_API_SECRET: '', IMAP_HOST: '', IMAP_USER: '', IMAP_PASS: '', SCOUT_URLS: '' };
let log = '';
try {
  log = execFileSync(process.execPath, ['-r', falso, path.join(__dirname, 'cli.js'), 'exportar', salida, '7'], { env, encoding: 'utf8' });
} catch (e) { log = String(e.stdout) + String(e.stderr); }
const j = fs.existsSync(salida) ? JSON.parse(fs.readFileSync(salida, 'utf8')) : null;
const pedidas = fs.existsSync(path.join(tmp, 'pedidas.json')) ? JSON.parse(fs.readFileSync(path.join(tmp, 'pedidas.json'), 'utf8')) : [];

prueba('el barrido termina y deja el fichero', () => assert.ok(j, log.slice(-600)));
prueba('cada anuncio lleva su ciudad', () => {
  assert.deepStrictEqual([...new Set(j.oportunidades.map((o) => o.ciudad))].sort(), ['Alicante', 'Madrid']);
});
prueba('medianas por ciudad, sin mezclar (Madrid ~5.000 €/m², Alicante ~2.000)', () => {
  const m = Object.fromEntries(j.ciudades.map((c) => [c.nombre, c.mediana_m2]));
  assert.ok(m.Madrid > 4000 && m.Alicante < 2500, JSON.stringify(m));
});
prueba('el particular barato sale como oportunidad en su ciudad', () => {
  const p = j.oportunidades.find((o) => o.url.endsWith('madrid/todas-las-zonas/l#0'));
  assert.ok(p && p.diferencia_pct > 20, JSON.stringify(p));
});
prueba('«Madrid» y «Alicante Capital» no cuentan como barrio', () => {
  assert.ok(!j.oportunidades.some((o) => o.zona && /madrid|alicante/i.test(o.zona)));
});
prueba('dirección que falla: se pasa a la siguiente candidata', () => {
  const i1 = pedidas.indexOf('https://www.fotocasa.es/es/comprar/viviendas/madrid-capital/todas-las-zonas/l');
  const i2 = pedidas.indexOf('https://www.fotocasa.es/es/comprar/viviendas/madrid/todas-las-zonas/l');
  assert.ok(i1 >= 0 && i2 > i1);
});
prueba('dirección que vale: no se prueban las demás', () => {
  assert.ok(!pedidas.includes('https://www.fotocasa.es/es/comprar/viviendas/alicante/todas-las-zonas/l'));
});
prueba('un portal sin ninguna dirección válida se avisa', () => assert.ok(/ninguna de sus \d+ direcciones/.test(log)));

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${ok} bien · ${mal} mal\n`);
process.exit(mal ? 1 : 0);
