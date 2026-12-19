// Inventario de portales inmobiliarios posibles para Valencia: ¿robots.txt lo permite? ¿nos deja
// entrar? ¿trae datos estructurados? ¿habla de particulares? Solo mide; no parsea nada.
const r = require('../src/fuentes/rastreador');
const C = [
  ['idealista',      'https://www.idealista.com/venta-viviendas/valencia-valencia/'],
  ['fotocasa',       'https://www.fotocasa.es/es/comprar/viviendas/particulares/valencia-capital/todas-las-zonas/pl'],
  ['habitaclia',     'https://www.habitaclia.com/comprar/viviendas/valencia-provincia/valencia-capital/particulares/s'],
  ['pisos.com',      'https://www.pisos.com/venta/pisos-valencia_capital/'],
  ['milanuncios',    'https://www.milanuncios.com/venta-de-pisos-en-valencia/'],
  ['wallapop',       'https://es.wallapop.com/app/search?category_ids=200&latitude=39.4699&longitude=-0.3763'],
  ['yaencontre',     'https://www.yaencontre.com/venta/pisos/valencia'],
  ['tucasa',         'https://www.tucasa.com/compra-venta/viviendas/valencia/valencia/'],
  ['globaliza',      'https://www.globaliza.com/venta-viviendas-valencia'],
  ['trovit',         'https://casas.trovit.es/venta-valencia'],
  ['mitula',         'https://casas.mitula.com/casas/valencia'],
  ['nestoria',       'https://www.nestoria.es/valencia/piso/comprar'],
  ['indomio',        'https://www.indomio.es/venta-casas/valencia/'],
  ['kyero',          'https://www.kyero.com/es/valencia-provincia-inmuebles-en-venta-0l55253'],
  ['thinkspain',     'https://www.thinkspain.com/property-for-sale/valencia'],
  ['inmobiliaria.com','https://www.inmobiliaria.com/venta/pisos/valencia/'],
  ['casaktua',       'https://www.casaktua.com/es/venta/viviendas/valencia'],
  ['haya',           'https://www.haya.es/inmuebles/valencia'],
  ['aliseda',        'https://www.alisedainmobiliaria.com/es/venta/viviendas/valencia'],
  ['servihabitat',   'https://www.servihabitat.com/es/venta/viviendas/valencia'],
];
(async () => {
  for (const [n, u] of C) {
    const host = new URL(u).host;
    let perm; try { perm = await r.permitido(u); } catch (e) { perm = { permitido: false, motivo: e.message }; }
    if (!perm.permitido) { console.log(`${n.padEnd(16)} ROBOTS NO  ${perm.motivo.slice(0, 60)}`); continue; }
    const res = await r.pedir(u);
    if (!res.ok) { console.log(`${n.padEnd(16)} ${res.motivo.slice(0, 70)}`); continue; }
    const h = res.html;
    const ld = (h.match(/application\/ld\+json/g) || []).length;
    const spa = /__NEXT_DATA__|__INITIAL_PROPS__|__NUXT__|window\.__STATE__|INITIAL_STATE/.test(h) ? 'estado' : (ld ? 'json-ld' : 'html');
    const part = (h.match(/particular/gi) || []).length;
    const tel = (h.match(/tel:|teléfono|telefono/gi) || []).length;
    console.log(`${n.padEnd(16)} PASA ${String(h.length).padStart(8)}b  datos:${spa.padEnd(7)} ld:${String(ld).padStart(2)}  "particular":${String(part).padStart(3)}  ${res.aviso_tos ? '⚠ToS' : ''}`);
  }
})();
