const r = require('../src/fuentes/rastreador');
(async () => {
  const res = await r.pedir('https://www.globaliza.com/venta/pisos/valencia'); if (!res.ok) return console.log('NO', res.motivo);
  const h = res.html;
  const props = {}; for (const m of h.matchAll(/itemprop="([a-zA-Z]+)"/g)) props[m[1]] = (props[m[1]] || 0) + 1;
  console.log('itemprop:', JSON.stringify(props));
  const bloques = h.split('class="ad-data"').length - 1; console.log('bloques ad-data:', bloques);
  const i = h.indexOf('class="ad-data"'); console.log('un anuncio:', h.slice(i, i + 1400).replace(/\s+/g, ' ').slice(0, 900));
  console.log('particular/profesional:', (h.match(/particular|profesional|agencia|inmobiliaria/gi) || []).slice(0, 10));
  const pag = [...new Set((h.match(/href="\/venta\/pisos\/valencia[^"]*"/g) || []))].slice(0, 6); console.log('paginación:', pag);
})();
