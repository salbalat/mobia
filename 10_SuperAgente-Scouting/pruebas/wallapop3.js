const fs = require('node:fs'); const r = require('../src/fuentes/rastreador');
const nd = (h) => JSON.parse(h.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)[1]).props.pageProps;
(async () => {
  const h = fs.readFileSync('/tmp/wallapop-valencia.html', 'utf8'); const pp = nd(h); const items = pp.seoLandingData.items;
  const it = items[0]; console.log('seller:', JSON.stringify(it.seller).slice(0, 300)); console.log('images[0]:', JSON.stringify((it.images || [])[0]).slice(0, 160));
  const alq = items.filter((x) => x.price < 10000 || /alquil/i.test(x.title + ' ' + x.slugId)).length; console.log(`alquiler (precio<10k o "alquil"): ${alq}/${items.length}`);
  const pros = items.filter((x) => x.seller && (x.seller.isPro || x.seller.type === 'pro' || x.seller.professional)).length; console.log('vendedores pro:', pros);
  console.log('ejemplos venta:', items.filter((x) => x.price >= 10000).slice(0, 4).map((x) => `${x.price}€ ${x.title} [${x.slugId}]`));
  // enlaces a otras landings de Valencia (barrios, tipos)
  const ls = [...new Set([...h.matchAll(/href="(\/inmobiliaria\/[^"]*valenc[^"]*)"/gi)].map((m) => m[1]))]; console.log('landings valencia en la página:', ls.length, ls.slice(0, 12));
  console.log('seoLandingSearchParams:', JSON.stringify(pp.seoLandingSearchParams).slice(0, 300));
  console.log('seoLocation:', JSON.stringify(pp.seoLocation).slice(0, 200), '| seoCategory:', JSON.stringify(pp.seoCategory).slice(0, 120));
  for (const u of ['https://es.wallapop.com/inmobiliaria/atico/valencia', 'https://es.wallapop.com/inmobiliaria/piso/valencia-benimaclet', 'https://es.wallapop.com/inmobiliaria/piso-en-venta/valencia']) {
    const p = await r.permitido(u); if (!p.permitido) { console.log('robots NO', u.slice(24)); continue; }
    const x = await r.pedir(u); if (!x.ok) { console.log('NO', u.slice(24), x.motivo.slice(0, 30)); continue; }
    try { const its = nd(x.html).seoLandingData.items; console.log(u.slice(24).padEnd(42), its.length, 'items · venta:', its.filter((y) => y.price >= 10000).length); } catch { console.log(u.slice(24), 'sin items'); }
  }
})();
