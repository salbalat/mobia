/*
 * Prueba de la pantalla de Scouting en un navegador, con datos inventados: elegir ciudad cambia la
 * lista, los barrios y los recuadros, y al entrar salen las ciudades mezcladas. No usa red ni base.
 *
 *   PLAYWRIGHT=<carpeta de playwright> node probar-scouting-pantalla.js
 *
 * En HomeAI hace falta además LD_LIBRARY_PATH=~/.cache/ms-playwright/libs/raiz/usr/lib/x86_64-linux-gnu
 */
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');

let mal = 0;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) mal++; };
const CIUDADES = [['Valencia', 'Valencia', 50], ['Madrid', 'Madrid', 30], ['Jávea', 'Alicante', 20]];
const data = [];
// Valencia siempre con más diferencia: es lo que la ponía entera por delante.
for (const [ciudad, , base] of CIUDADES) for (let i = 0; i < 6; i++) data.push({
  url: `https://p/${ciudad}${i}`, ciudad, zona: `${ciudad} barrio ${i % 2}`, anunciante: i < 4 ? 'particular' : 'agencia', clase: i ? 'oportunidad' : 'revisar_ya',
  direccion: `Calle ${ciudad} ${i}`, precio_pedido: 100000 + i, precio_mercado: 150000, ahorro_eur: base * 1000, diferencia_pct: base - i, m2: 80, eur_m2: 1250, mediana_zona_m2: 1900, comparables_zona: 5, portal: 'fotocasa' });
const api = {
  '/api/me': { user: { name: 'Prueba', role: 'direccion' } },
  '/api/scouting': { status: 'ok', generado: new Date().toISOString(), caducado: false, universo: 18, mediana_m2: 1, modo: 'todos', total: 18, data, aviso: '',
    ciudades: CIUDADES.map(([nombre, provincia_castellano], i) => ({ nombre, provincia_castellano, universo: 6, mediana_m2: 1000 * (i + 1) })) },
};

(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox', '--disable-gpu'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  p.on('pageerror', (e) => ok(false, 'error en la página: ' + e.message));
  await p.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === '/scouting.html') return r.fulfill({ contentType: 'text/html', body: fs.readFileSync(path.join(__dirname, 'public', 'scouting.html')) });
    if (api[u.pathname]) return r.fulfill({ json: api[u.pathname] });
    return r.fulfill({ status: 404, json: {} });
  });
  await p.goto('http://prueba.local/scouting.html');
  await p.waitForSelector('.opp');
  const lista = () => p.$$eval('.opp .zona', (z) => z.map((x) => x.textContent.split(' · ')[0].trim()));
  const zonas = () => p.$$eval('#zona option', (o) => o.slice(1).map((x) => x.value));
  const kpis = () => p.$$eval('.kpi .val', (v) => v.map((x) => x.textContent));
  const tocar = (c) => p.click(`#ciudBotones [data-ciudad="${c}"]`, { timeout: 2000 });

  const l0 = await lista();
  ok(l0.length === 12 && new Set(l0.slice(0, 3)).size === 3, 'al entrar, los 3 primeros son de 3 ciudades: ' + l0.slice(0, 3).join(', '));
  ok((await zonas()).length === 6, 'sin ciudad elegida están los barrios de las tres');
  try {
    for (const [c, , base] of CIUDADES) {
      await tocar(c);
      const l = await lista(), z = await zonas(), k = await kpis();
      ok(l.length === 4 && l.every((x) => x === c), `${c}: la lista es solo de ${c}`);
      ok(z.length === 2 && z.every((x) => x.startsWith(c)), `${c}: los barrios son solo de ${c}`);
      ok(k[0] === '4' && k[2] === `${base * 4}k €`, `${c}: los recuadros cuentan solo ${c} (${k.join(' | ')})`);
      ok(await p.$eval('#nRojas', (x) => x.textContent) === '1', `${c}: el aviso de «muy barato» cuenta solo ${c}`);
    }
    await tocar('Valencia'); await p.selectOption('#zona', 'Valencia barrio 1'); await tocar('Madrid');
    ok((await lista()).length === 4, 'cambiar de ciudad quita el barrio de la anterior');
    await p.selectOption('#provincia', 'Alicante'); await tocar('Madrid');
    ok((await lista()).every((x) => x === 'Madrid') && (await lista()).length === 4, 'elegir una ciudad de otra provincia no deja la lista vacía');
    await p.click('.chip[data-an="todos"]');
    ok((await p.textContent('#ciudBotones [data-ciudad="Madrid"]')).includes('6') && (await lista()).length === 6, 'el número del botón es el de la lista');
    await tocar('');
    ok((await lista()).length === 18, '«Todas» vuelve a enseñar las tres');
    await p.selectOption('#orden', 'precio');
    ok((await p.$$eval('.opp .dir', (d) => d.slice(0, 3).map((x) => x.textContent.slice(-1)))).join('') === '000', 'ordenar por precio respeta el precio');
    ok(await p.$$eval('#ciudBotones button', (x) => x.every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height >= 44; })), 'en el móvil los botones caben y se pueden tocar');
  } catch (e) { ok(false, 'no se puede elegir ciudad con un botón: ' + e.message.split('\n')[0]); }
  await b.close();
  console.log(mal ? '\nHAY FALLOS' : '\nTODO OK');
  process.exit(mal ? 1 : 0);
})();
