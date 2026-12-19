const r = require('../src/fuentes/rastreador'); const p = require('../src/fuentes/portales');
(async () => {
  const u = 'https://www.fotocasa.es/es/comprar/viviendas/particulares/valencia-capital/todas-las-zonas/pl';
  const perm = await r.permitido(u); console.log('robots:', JSON.stringify(perm));
  if (!perm.permitido) return;
  const res = await r.pedir(u); if (!res.ok) return console.log('NO:', res.motivo);
  const ops = p.parsear(u, res.html).oportunidades; const cnt = {}; for (const o of ops) cnt[o.anunciante] = (cnt[o.anunciante] || 0) + 1;
  const m = res.html.match(/"clientType":"(private|professional)"/g) || []; const c = {}; for (const x of m) c[x.split(':')[1]] = (c[x.split(':')[1]] || 0) + 1;
  console.log('VENTA particulares ·', res.html.length + 'b ·', ops.length, 'anuncios ·', JSON.stringify(cnt), '· payload', JSON.stringify(c));
  for (const o of ops.slice(0, 6)) console.log('   ', o.anunciante, o.precio_pedido, (o.m2 || '?') + 'm²', o.barrio, '|', (o.direccion || '').slice(0, 40), '| días', o.dias_en_mercado);
})().catch((e) => console.log('ERROR', e.message));
