/*
 * Prueba del Panel de Dirección: solo datos reales (barrido inventado, app de prueba).
 * Con PLAYWRIGHT=<carpeta> prueba también la pantalla.
 *
 *   node probar-panel.js
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mia-radar-'));
const generado = new Date().toISOString();
const an = (id, ciudad, extra = {}) => ({ url: `https://p/${id}`, ciudad, zona: 'Goya', anunciante: 'particular', m2: 80, precio_pedido: 200000, precio_m2: 2500,
  portal: 'fotocasa', clase: 'caro', direccion: 'Calle ' + id, diferencia_pct: -5, comparables_zona: 9, dias_en_mercado: null, ...extra });
const ops = [
  an('barato', 'Madrid', { diferencia_pct: 17.6 }),
  an('pocos', 'Madrid', { diferencia_pct: 41, comparables_zona: 3 }),       // comparado con 3: no es motivo
  an('agencia', 'Madrid', { diferencia_pct: 30, anunciante: 'agencia' }),   // no es particular
  an('normal', 'Madrid'),                                                   // particular sin motivo
  an('nuevo', 'Valencia', { zona: 'russafa' }),
  an('viejo', 'Jávea', { zona: 'Xàbia/jávea', dias_en_mercado: 286 }),
  an('dos', 'Jávea', { zona: 'Arenal', diferencia_pct: 10, dias_en_mercado: 130 }),
  an('sinzona', 'Valencia', { zona: null, dias_en_mercado: 200 }),
];
const escribe = (f, x) => fs.writeFileSync(path.join(dir, f), JSON.stringify(x));
escribe('actual.json', { generado, universo: ops.length, mediana_ciudad_m2: 3000, prima_reformado: 1.2, modo: 'todos', oportunidades: ops, ciudades: ['Valencia', 'Madrid', 'Jávea'].map((nombre) => ({ nombre, mediana_m2: 3000 })) });
escribe('nuevos-actual.json', { barrido_generado: generado, nuevos: ['https://p/nuevo'], n_nuevos: 1 });
escribe('historial-actual.json', { barrido_generado: generado, por_url: { 'https://p/viejo': { cambio_eur: -20000, cambio_pct: -6.3, desde_precio: generado }, 'https://p/normal': { cambio_eur: 5000, cambio_pct: 2.5, desde_precio: generado } }, repetidos: {} });
Object.assign(process.env, { MIA_SQLITE: path.join(dir, 'app.db'), SCOUTING_JSON: path.join(dir, 'actual.json'), SCOUTING_NUEVOS_JSON: path.join(dir, 'nuevos-actual.json'),
  SCOUTING_HISTORIAL_JSON: path.join(dir, 'historial-actual.json'), SCOUT_CIUDADES_JSON: path.join(dir, 'ciudades.json'), SCOUT_BARRIDOS_DIR: dir, SESSION_SECRET: 'prueba-' + Date.now() });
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
  try {
    const cookies = { direccion: await entrar('direccion'), ana: await entrar('ana') };
    const ver = async (quien, ruta, body) => { const x = await fetch(base + ruta, { method: body ? 'POST' : 'GET', headers: { cookie: cookies[quien] }, body: body && JSON.stringify(body) }); return { status: x.status, ...(await x.json()) }; };
    ok((await ver('ana', '/api/dashboard')).status === 403, 'un agente no ve el Panel');
    const d = await ver('direccion', '/api/dashboard');
    const k = d.kpis || {};
    ok(k.anuncios === 8 && k.a_quien_llamar === 5, `cifras del barrido (${k.anuncios} anuncios, ${k.a_quien_llamar} a quien llamar)`);
    ok(k.compradores === 0 && k.campanas === 0, 'sin compradores ni campañas: 0 y 0');
    ok(!('roi' in k) && !d.funnel && !d.impacto && !d.tiers, 'la app ya no manda ROI, impacto, embudo ni mix de leads');
    ok(Array.isArray(d.actividad) && d.actividad.length > 0 && !d.actividad.some((a) => a.type === 'seed'), 'actividad sin el apunte de datos iniciales');
    await ver('direccion', '/api/campanas', { nombre: 'Prueba' });
    ok((await ver('direccion', '/api/dashboard')).kpis?.campanas === 1, 'al crear una campaña, la cuenta sube a 1');
    process.env.MIA_COPIA_LECTURA = '1';
    const v = (await ver('direccion', '/api/dashboard')).kpis || {};
    ok(v.compradores === null && v.campanas === null && v.anuncios === 8, 'en la copia de Vercel no se dan compradores ni campañas');
    delete process.env.MIA_COPIA_LECTURA;

    if (process.env.PLAYWRIGHT) {
      const { chromium } = require(process.env.PLAYWRIGHT);
      const b = await chromium.launch({ args: ['--no-sandbox', '--disable-gpu'] });
      for (const [ancho, alto, copia] of [[1280, 900, false], [390, 844, false], [390, 844, true]]) {
        const donde = `${ancho} px${copia ? ' (copia de Vercel)' : ''}`;
        if (copia) process.env.MIA_COPIA_LECTURA = '1';
        const [nom, val] = cookies.direccion.split('=');
        const ctx = await b.newContext({ viewport: { width: ancho, height: alto } });
        await ctx.addCookies([{ name: nom, value: val, url: base }]);
        const p = await ctx.newPage(); p.setDefaultTimeout(5000); p.on('pageerror', (e) => ok(false, `${donde}: error en la página: ${e.message}`));
        await p.goto(base + '/direccion.html'); await p.waitForSelector('#feed .fitem'); await p.waitForSelector('#capKpis .kpi'); await p.waitForSelector('#barchart [data-b]');
        ok(await p.locator('#kpis .kpi').count() === (copia ? 2 : 4), donde + `: ${copia ? 2 : 4} cifras arriba`);
        const t = await p.innerText('body');
        ok(!/datos de prueba|demostraci|ROI|payback|340|Impacto|Embudo|Túnel de ventas|Mix de leads|Control del equipo|simulado/i.test(t), donde + ': nada inventado en la pantalla');
        ok(/Captación de particulares/.test(t) && /Catastro/.test(t) && /Actividad reciente/.test(t) && /Telefonista/.test(t), donde + ': lo demás sigue');
        ok(await p.$$eval('#kpis .kpi', (x) => x.every((e) => e.getBoundingClientRect().right <= innerWidth)), donde + ': las cifras caben');
        const menu = await p.evaluate(() => ({ sobra: document.documentElement.scrollWidth - innerWidth, botones: [...document.querySelectorAll('.topbar a')].map((e) => e.getBoundingClientRect()).map((c) => c.left >= 0 && c.right <= innerWidth && (innerWidth > 880 || c.height >= 44)) }));
        ok(menu.sobra <= 0 && menu.botones.length === 8 && menu.botones.every(Boolean), donde + `: el menú cabe y se toca bien (sobran ${menu.sobra} px)`);
        await ctx.close(); delete process.env.MIA_COPIA_LECTURA;
      }
      await b.close();
    } else console.log('  (pantalla sin probar: falta PLAYWRIGHT)');
  } catch (e) { ok(false, 'se ha roto: ' + e.message); }
  console.log(process.exitCode ? '\nHAY FALLOS' : '\nTODO OK');
  app.close(); process.exit();
});
