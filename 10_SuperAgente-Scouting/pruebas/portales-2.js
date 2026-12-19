const r = require('../src/fuentes/rastreador');
const HOME = { tucasa: 'https://www.tucasa.com/', globaliza: 'https://www.globaliza.com/', aliseda: 'https://www.alisedainmobiliaria.com/', haya: 'https://www.haya.es/', casaktua: 'https://www.casaktua.com/', mitula: 'https://casas.mitula.com/', wallapop: 'https://es.wallapop.com/', milanuncios_rss: 'https://www.milanuncios.com/rss/' };
const mide = async (n, u) => {
  let perm; try { perm = await r.permitido(u); } catch (e) { perm = { permitido: false, motivo: e.message }; }
  if (!perm.permitido) return console.log(`${n.padEnd(18)} ROBOTS NO  ${perm.motivo.slice(0, 70)}`);
  const res = await r.pedir(u);
  if (!res.ok) return console.log(`${n.padEnd(18)} ${res.motivo.slice(0, 80)}`);
  const h = res.html; const ld = (h.match(/application\/ld\+json/g) || []).length;
  const part = (h.match(/particular/gi) || []).length; const anuncios = (h.match(/<article|class="[^"]*(?:card|listing|item|anuncio)[^"]*"/gi) || []).length;
  console.log(`${n.padEnd(18)} PASA ${String(h.length).padStart(8)}b  ld:${String(ld).padStart(2)} "particular":${String(part).padStart(3)} bloques:${anuncios}  ${res.aviso_tos ? '⚠ToS' : ''}`);
  return h;
};
(async () => {
  for (const [n, u] of Object.entries(HOME)) {
    const h = await mide(n + ' (portada)', u); if (!h) continue;
    // enlaces de la portada que huelan a Valencia + venta/comprar
    const links = [...new Set([...h.matchAll(/href="([^"]+)"/g)].map((m) => m[1]).filter((x) => /valenc/i.test(x) && /(venta|comprar|compra|sale|buy|inmueble|vivienda|piso|casa)/i.test(x)))].slice(0, 4);
    for (const l of links) { const abs = l.startsWith('http') ? l : new URL(l, u).href; console.log('   ↳ candidato:', abs.slice(0, 110)); }
    if (links.length) { const abs = links[0].startsWith('http') ? links[0] : new URL(links[0], u).href; await mide(n + ' (Valencia)', abs); }
  }
})();
