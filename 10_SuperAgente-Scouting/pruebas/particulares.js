const r = require('../src/fuentes/rastreador'); const p = require('../src/fuentes/portales');
const C = [
  ['fotocasa base',            'https://www.fotocasa.es/es/comprar/viviendas/valencia-capital/todas-las-zonas/l'],
  ['fotocasa ?clientTypeId=2', 'https://www.fotocasa.es/es/comprar/viviendas/valencia-capital/todas-las-zonas/l?clientTypeId=2'],
  ['fotocasa ?clientType=private','https://www.fotocasa.es/es/comprar/viviendas/valencia-capital/todas-las-zonas/l?clientType=private'],
  ['fotocasa /particulares',   'https://www.fotocasa.es/es/comprar/viviendas/valencia-capital/todas-las-zonas/particulares/l'],
  ['habitaclia ?isPrivate',    'https://www.habitaclia.com/comprar/viviendas/valencia-provincia/valencia-capital/s?isPrivate=true'],
  ['habitaclia -particular',   'https://www.habitaclia.com/viviendas-particulares-valencia.htm'],
  ['pisos base',               'https://www.pisos.com/venta/pisos-valencia_capital/'],
  ['pisos /particulares/',     'https://www.pisos.com/venta/pisos-valencia_capital/particulares/'],
  ['pisos ?particular',        'https://www.pisos.com/venta/pisos-valencia_capital/?anunciante=particular'],
];
(async () => {
  for (const [nombre, u] of C) {
    const perm = await r.permitido(u);
    if (!perm.permitido) { console.log(`${nombre.padEnd(28)} robots: NO — ${perm.motivo}`); continue; }
    const res = await r.pedir(u);
    if (!res.ok) { console.log(`${nombre.padEnd(28)} ${res.motivo}`); continue; }
    const ops = p.parsear(u, res.html).oportunidades;
    const cnt = {}; for (const o of ops) cnt[o.anunciante] = (cnt[o.anunciante] || 0) + 1;
    let extra = '';
    if (u.includes('fotocasa')) { const m = res.html.match(/"clientType":"(private|professional)"/g) || []; const c = {}; for (const x of m) c[x] = (c[x]||0)+1; extra = ' · clientType en payload: ' + JSON.stringify(c); }
    if (u.includes('pisos.com')) { const m = res.html.match(/venta-(particular|profesional)/g) || []; const c = {}; for (const x of m) c[x] = (c[x]||0)+1; extra = ' · ga-ecom: ' + JSON.stringify(c); }
    console.log(`${nombre.padEnd(28)} ${String(res.html.length).padStart(8)}b · ${ops.length} anuncios · ${JSON.stringify(cnt)}${extra} · url final ok`);
  }
})();
