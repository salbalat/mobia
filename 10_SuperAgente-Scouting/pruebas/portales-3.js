const r = require('../src/fuentes/rastreador');
const radio = (h) => ({ ld: (h.match(/application\/ld\+json/g) || []).length, estado: /__NEXT_DATA__|__INITIAL_PROPS__|__NUXT__|__STATE__|INITIAL_STATE|__APOLLO_STATE__/.test(h), particular: (h.match(/particular/gi) || []).length, precios: (h.match(/\d{2,3}\.\d{3}\s*€/g) || []).length });
const mide = async (n, u) => {
  let perm; try { perm = await r.permitido(u); } catch (e) { perm = { permitido: false, motivo: e.message }; }
  if (!perm.permitido) return console.log(`${n.padEnd(22)} ROBOTS NO  ${perm.motivo.slice(0, 60)}`);
  const res = await r.pedir(u);
  if (!res.ok) return console.log(`${n.padEnd(22)} ${res.motivo.slice(0, 80)}`);
  const x = radio(res.html);
  console.log(`${n.padEnd(22)} PASA ${String(res.html.length).padStart(8)}b ld:${x.ld} estado:${x.estado} "particular":${x.particular} precios€:${x.precios} ${res.aviso_tos ? '⚠ToS' : ''} → ${(res.url || u).slice(0, 90)}`);
  return res.html;
};
(async () => {
  await mide('tucasa Valencia', 'https://www.tucasa.com/compra-venta/viviendas/valencia?idz=0046');
  const g = await mide('globaliza Valencia', 'https://www.globaliza.com/venta/pisos/valencia');
  if (g) console.log('   globaliza claves de estado:', [...new Set((g.match(/window\.__[A-Z_]+__|__NEXT_DATA__|__NUXT__/g) || []))].slice(0, 5), '| enlaces a fichas:', (g.match(/href="\/venta\/[^"]+\/\d+/g) || []).length);
  const a = await mide('aliseda portada', 'https://www.alisedainmobiliaria.com/');
  if (a) { const ls = [...new Set([...a.matchAll(/href="([^"]*valenc[^"]*)"/gi)].map((m) => m[1]))].slice(0, 5); console.log('   aliseda enlaces valencia:', ls); if (ls[0]) await mide('aliseda Valencia', ls[0].startsWith('http') ? ls[0] : 'https://www.alisedainmobiliaria.com' + ls[0]); }
  const w = await mide('wallapop portada', 'https://es.wallapop.com/');
  if (w) { const ls = [...new Set([...w.matchAll(/href="([^"]*(?:inmobiliaria|pisos|casas|viviendas|venta)[^"]*)"/gi)].map((m) => m[1]))].slice(0, 6); console.log('   wallapop enlaces inmobiliaria:', ls); for (const l of ls.slice(0, 2)) await mide('wallapop ' + l.slice(0, 30), l.startsWith('http') ? l : 'https://es.wallapop.com' + l); }
})();
