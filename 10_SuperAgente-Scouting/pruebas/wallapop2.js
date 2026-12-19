const fs = require('node:fs'); const r = require('../src/fuentes/rastreador');
(async () => {
  const u = 'https://es.wallapop.com/inmobiliaria/piso/valencia';
  const res = await r.pedir(u); if (!res.ok) return console.log('NO', res.motivo);
  fs.writeFileSync('/tmp/wallapop-valencia.html', res.html);
  const j = JSON.parse(res.html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)[1]);
  const items = j.props.pageProps.seoLandingData.items;
  console.log('items:', items.length);
  const it = items[0]; console.log('claves item:', Object.keys(it).join(','));
  console.log('itemRealEstate claves:', it.itemRealEstate && Object.keys(it.itemRealEstate).join(','));
  console.log('ejemplo:', JSON.stringify({ title: it.title, price: it.price, currency: it.currency, itemRealEstate: it.itemRealEstate, location: it.location, images: (it.images || []).length, slugId: it.slugId, sellerId: it.sellerId }).slice(0, 900));
  const ops = {}; for (const x of items) { const k = (x.itemRealEstate && (x.itemRealEstate.operation || x.itemRealEstate.operationType)) || '?'; ops[k] = (ops[k] || 0) + 1; }
  console.log('operaciones:', JSON.stringify(ops));
  const tipos = {}; for (const x of items) { const k = (x.itemRealEstate && (x.itemRealEstate.type || x.itemRealEstate.typeOfSpace)) || '?'; tipos[k] = (tipos[k] || 0) + 1; }
  console.log('tipos:', JSON.stringify(tipos));
  console.log('otras claves de pageProps:', Object.keys(j.props.pageProps).join(','));
  const sld = j.props.pageProps.seoLandingData; console.log('seoLandingData claves:', Object.keys(sld).join(','), '| total?', sld.total ?? sld.totalItems ?? sld.pagination);
  for (const p of ['https://es.wallapop.com/inmobiliaria/piso/valencia?page=2', 'https://es.wallapop.com/inmobiliaria/piso/valencia/2', 'https://es.wallapop.com/inmobiliaria/casas/valencia']) {
    const perm = await r.permitido(p); if (!perm.permitido) { console.log('robots NO', p.slice(24)); continue; }
    const x = await r.pedir(p); if (!x.ok) { console.log('NO', p.slice(24), x.motivo.slice(0, 40)); continue; }
    try { const jj = JSON.parse(x.html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)[1]); const its = jj.props.pageProps.seoLandingData.items; console.log(p.slice(24).padEnd(40), its.length, 'items · primero:', its[0] && its[0].id, '| distinto de pág1:', its[0] && its[0].id !== items[0].id); } catch (e) { console.log(p.slice(24), 'sin NEXT_DATA'); }
  }
})();
