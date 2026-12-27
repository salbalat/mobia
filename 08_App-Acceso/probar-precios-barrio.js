/*
 * Prueba de los precios por barrio y del valorador por ciudad (Panel y Workspace), con un barrido
 * inventado y una app de prueba. Con PLAYWRIGHT=<carpeta> prueba también las dos pantallas.
 *
 *   node probar-precios-barrio.js
 *
 * En HomeAI, para las pantallas: LD_LIBRARY_PATH=~/.cache/ms-playwright/libs/raiz/usr/lib/x86_64-linux-gnu
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mia-precios-'));
let n = 0;
const an = (ciudad, zona, precio_m2, m2, extra = {}) => ({ url: `https://p/${++n}`, ciudad, zona, m2, precio_m2, precio_pedido: m2 ? precio_m2 * m2 : 300000,
  anunciante: 'agencia', portal: 'fotocasa', clase: 'caro', direccion: `Calle ${n}`, diferencia_pct: 0, ...extra });
const ops = [
  ...[4000, 4100, 4200, 4300, 9000].map((p, i) => an('Valencia', i % 2 ? 'nou moles' : 'Nou Moles', p, 80 + i)),
  an('Valencia', 'Nou Moles', null, null),                                   // sin metros: no cuenta
  ...[10000, 11000, 12000, 13000, 14000, 15000].map((p, i) => an('Madrid', 'Goya', p, 60 + i * 10)),
  ...[7000, 7000, 7000, 7000].map((p) => an('Madrid', 'Sol', p, 50)),          // 4: pocos
  ...[4000, 4000, 4000, 4000, 4000].map((p) => an('Jávea', 'Xàbia/jávea', p, 100)),
  an('Madrid', null, 8000, 70), an('Madrid', 'Goya', 11500, 95, { url: 'javascript:alert(1)' }),
];
fs.writeFileSync(path.join(dir, 'actual.json'), JSON.stringify({ generado: new Date().toISOString(), universo: ops.length, modo: 'todos', oportunidades: ops,
  ciudades: [{ nombre: 'Valencia', ine: '46250', mediana_m2: 4200 }, { nombre: 'Madrid', ine: '28079', mediana_m2: 11500 }, { nombre: 'Jávea', ine: '03082', mediana_m2: 4000 }] }));
Object.assign(process.env, { MIA_SQLITE: path.join(dir, 'app.db'), SCOUTING_JSON: path.join(dir, 'actual.json'), SCOUTING_NUEVOS_JSON: path.join(dir, 'no.json'),
  SCOUT_CIUDADES_JSON: path.join(dir, 'ciudades.json'), SCOUT_BARRIDOS_DIR: dir, SESSION_SECRET: 'prueba-' + Date.now() });
delete process.env.MIA_USERS;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };

const handler = require('./api/index.js');
const PUB = path.join(__dirname, 'public');
const app = http.createServer((q, r) => {
  if (q.url.startsWith('/api')) return handler(q, r);
  const f = path.join(PUB, path.normalize(q.url.split('?')[0] === '/' ? '/index.html' : q.url.split('?')[0]));
  if (!f.startsWith(PUB) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml' }[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f));
});
app.listen(0, '127.0.0.1', async () => {
  const base = `http://127.0.0.1:${app.address().port}`;
  const entrar = async (username) => { const r = await fetch(base + '/api/login', { method: 'POST', body: JSON.stringify({ username, password: 'mediterra' }) }); return r.headers.get('set-cookie').split(';')[0]; };
  const cookie = await entrar('direccion');
  const pedir = async (ruta, body) => { const r = await fetch(base + '/api' + ruta, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { cookie } }); return { status: r.status, body: await r.json() }; };
  try {
    ok((await fetch(base + '/api/precios-barrio')).status === 401, 'sin sesión no se ven los precios');
    const P = (await pedir('/precios-barrio')).body;
    const c = Object.fromEntries((P.ciudades || []).map((x) => [x.nombre, x]));
    ok(Object.keys(c).join() === 'Valencia,Madrid,Jávea', 'salen las ciudades del barrido');
    ok(c.Valencia?.barrios.length === 1 && c.Valencia.barrios[0].name === 'Nou Moles' && c.Valencia.barrios[0].n === 5 && c.Valencia.barrios[0].ppm === 4200, 'junta «nou moles» y «Nou Moles», sin el anuncio sin metros');
    ok(c.Madrid?.barrios.map((b) => b.name).join() === 'Goya', 'un barrio con menos de 5 anuncios no sale');
    ok(c['Jávea']?.barrios[0]?.name === 'Jávea, sin barrio concreto', 'el nombre del pueblo no se hace pasar por barrio');
    const v = await pedir('/valuation', { ciudad: 'Madrid', barrio: 'Goya', m2: 95, hab: 3 });
    ok(v.status === 200 && v.body.data.base === 12000 && v.body.data.value === 1140000, `valora con el precio del barrido (${v.body.data?.value})`);
    const cs = v.body.data?.comparables || [];
    ok(cs.length === 4 && cs.every((x) => ops.some((o) => o.url === x.url && o.zona === 'Goya' && o.ciudad === 'Madrid')), 'los comparables son 4 anuncios reales de Goya');
    ok(cs.every((x) => x.url.startsWith('https://')), 'solo enlaces https');
    ok((await pedir('/valuation', { ciudad: 'Madrid', barrio: 'Nou Moles', m2: 95 })).status === 400, 'barrio de otra ciudad: no valora');
    ok((await pedir('/valuation', { m2: 95 })).status === 400, 'sin ciudad ni barrio: no valora');
    const avm = require('./src/avm');
    ok(avm.valuation({ barrio: 'Russafa', m2: 95, hab: 3 }).value === 304000, 'la web pública y las fichas siguen con sus precios');

    if (process.env.PLAYWRIGHT) {
      const { chromium } = require(process.env.PLAYWRIGHT);
      const b = await chromium.launch({ args: ['--no-sandbox', '--disable-gpu'] });
      const [nom, val] = cookie.split('=');
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
      await ctx.addCookies([{ name: nom, value: val, url: base }]);
      const p = await ctx.newPage(); p.setDefaultTimeout(5000); p.on('pageerror', (e) => ok(false, 'error en la página: ' + e.message));
      await p.goto(base + '/direccion.html');
      await p.waitForSelector('#precioCiudad button');
      const barras = () => p.$$eval('#barchart [data-b]', (x) => x.map((e) => e.dataset.b));
      ok((await barras()).join() === 'Valencia,Madrid,Jávea', 'Panel: al entrar salen las ciudades, no barrios de Valencia');
      await p.click('#precioCiudad [data-ciudad="Madrid"]');
      ok((await barras()).join() === 'Goya', 'Panel: Madrid enseña sus barrios');
      await p.goto(base + '/'); await p.waitForFunction(() => document.querySelectorAll('#f_ciudad option').length === 4);
      await p.evaluate(() => { location.hash = ''; document.querySelectorAll('section').forEach((s) => s.classList.toggle('hide', s.id !== 'view-avm')); });
      ok(await p.$eval('#f_ciudad', (x) => x.value) === '' && !/€/.test(await p.textContent('#avmres')), 'Workspace: al entrar no hay ciudad ni precio');
      await p.selectOption('#f_ciudad', 'Madrid');
      ok((await p.$$eval('#f_barrio option', (o) => o.map((x) => x.value).filter(Boolean))).join() === 'Goya', 'Workspace: solo barrios de Madrid');
      await p.selectOption('#f_barrio', 'Goya'); await p.waitForSelector('#comps a');
      ok(/1\.140\.000/.test(await p.textContent('#avmres')) && await p.locator('#comps a').count() === 4, 'Workspace: valora Goya y enseña 4 anuncios con enlace');
      await p.selectOption('#f_ciudad', 'Valencia'); await p.waitForFunction(() => !/€/.test(document.querySelector('#avmres').textContent));
      ok(await p.$eval('#f_barrio', (x) => x.value) === '' && await p.locator('#comps a').count() === 0, 'Workspace: al cambiar de ciudad se quita lo anterior');
      await b.close();
    }
  } catch (e) { ok(false, 'se ha roto: ' + e.message.split('\n')[0]); }
  console.log(process.exitCode ? '\nHAY FALLOS' : '\nTODO OK');
  app.close(); process.exit();
});
