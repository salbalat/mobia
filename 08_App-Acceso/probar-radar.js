/*
 * Prueba del Radar de captación con particulares reales del barrido (barrido inventado, app de
 * prueba). Con PLAYWRIGHT=<carpeta> prueba también la pantalla, como dirección y como agente.
 *
 *   node probar-radar.js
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
    ok((await fetch(base + '/api/radar')).status === 401, 'sin sesión no se ve');
    const cookies = { direccion: await entrar('direccion'), ana: await entrar('ana') };
    const r = await (await fetch(base + '/api/radar', { headers: { cookie: cookies.ana } })).json();
    const ids = (r.data || []).map((o) => o.url.split('/').pop());
    ok(ids.join() === 'dos,viejo,barato,nuevo,sinzona', `solo particulares con motivo, primero los que tienen más (${ids})`);
    const de = (id) => (r.data || []).find((o) => o.url.endsWith('/' + id)) || { motivos: [] };
    ok(de('viejo').motivos.join(' + ') === 'ha bajado 20.000 € + 286 días anunciado', 'motivos: bajada y días');
    ok(de('barato').motivos.join() === 'pide 17,6 % menos que su barrio (9 anuncios)', 'motivo: más barato que su barrio');
    ok(de('nuevo').motivos.join() === 'nuevo en el último barrido' && de('nuevo').barrio === 'Russafa', 'motivo: nuevo');
    ok(de('viejo').barrio === 'Jávea, sin barrio concreto' && de('sinzona').barrio === null, 'no se inventa el barrio');
    ok(r.particulares === 7 && r.ciudades?.join() === 'Valencia,Madrid,Jávea', 'dice cuántos particulares se han mirado y en qué ciudades');

    if (process.env.PLAYWRIGHT) {
      const { chromium } = require(process.env.PLAYWRIGHT);
      const b = await chromium.launch({ args: ['--no-sandbox', '--disable-gpu'] });
      for (const quien of ['direccion', 'ana']) {
        const [nom, val] = cookies[quien].split('=');
        const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
        await ctx.addCookies([{ name: nom, value: val, url: base }]);
        const p = await ctx.newPage(); p.setDefaultTimeout(5000); p.on('pageerror', (e) => ok(false, `${quien}: error en la página: ${e.message}`));
        await p.goto(base + '/'); await p.waitForSelector('#opplist .opp');
        ok(await p.locator('#opplist .opp').count() === 5 && /Todas \(5\)/.test(await p.textContent('#filters')), quien + ': al entrar salen las tres ciudades');
        await p.click('#filters [data-f="Madrid"]');
        ok(await p.locator('#opplist .opp').count() === 1 && /Goya/.test(await p.textContent('#opplist')), quien + ': Madrid enseña solo Madrid');
        ok(!/ÍNDICE|Herencia|sin IA/.test(await p.textContent('#view-radar')), quien + ': nada inventado en la pantalla');
        ok(await p.$eval('#opplist a', (a) => a.href) === 'https://p/barato', quien + ': enlace al anuncio');
        const cajas = await p.$$eval('#filters button, #opplist button, #opplist a', (x) => x.map((e) => e.getBoundingClientRect()).map((c) => c.height >= 44 && c.right <= 390));
        ok(cajas.every(Boolean), quien + ': en el móvil los botones caben y se tocan bien');
        if (quien === 'direccion') {
          await p.click('#opplist button'); await p.click('#mSave');
          await p.waitForFunction(() => /En campaña «/.test(document.querySelector('#opplist').textContent));
          ok(true, 'pasar a campaña: queda marcado');
          await p.reload(); await p.waitForSelector('#opplist .opp'); await p.click('#filters [data-f="Madrid"]');
          ok(/En campaña «/.test(await p.textContent('#opplist')), 'y sigue marcado al volver a entrar');
        }
        // La copia de Vercel no tiene dónde guardar: ni botón ni guardado (27-12-2026).
        process.env.MIA_COPIA_LECTURA = '1';
        await p.goto(base + '/'); await p.waitForSelector('#opplist .opp');
        ok(await p.locator('#opplist [data-camp]').count() === 0 && await p.locator('#opplist a').count() === 5, quien + ': en la copia de lectura el Radar no deja pasar a campaña');
        await p.goto(base + '/scouting.html'); await p.waitForSelector('a.ver');
        ok(await p.locator('button.acamp').count() === 0, quien + ': ni Scouting tampoco');
        const no = await fetch(base + '/api/scouting/a-campana', { method: 'POST', headers: { cookie: cookies[quien] }, body: JSON.stringify({ url: 'https://p/nuevo', nueva: true }) });
        ok(no.status === 409, quien + ': y si se pide igual, se niega');
        delete process.env.MIA_COPIA_LECTURA;
        await p.reload(); await p.waitForSelector('a.ver');
        ok(await p.locator('button.acamp').count() > 0, quien + ': en la app del servidor el botón sigue');
        await ctx.close();
      }
      await b.close();
    }
  } catch (e) { ok(false, 'se ha roto: ' + e.message.split('\n')[0]); }
  console.log(process.exitCode ? '\nHAY FALLOS' : '\nTODO OK');
  app.close(); process.exit();
});
