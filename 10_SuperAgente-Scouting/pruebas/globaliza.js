const r = require('../src/fuentes/rastreador');
(async () => {
  const res = await r.pedir('https://www.globaliza.com/venta/pisos/valencia'); if (!res.ok) return console.log('NO', res.motivo);
  const h = res.html;
  const apis = [...new Set((h.match(/https?:\/\/[^"' ]*(?:api|graphql|search)[^"' ]{0,80}/gi) || []).concat(h.match(/["'](\/(?:api|graphql|search)[^"' ]{0,80})/gi) || []))].slice(0, 10);
  console.log('endpoints candidatos:', apis);
  console.log('scripts:', (h.match(/<script[^>]+src="([^"]+)"/g) || []).slice(0, 6).map((s) => s.slice(0, 120)));
  const i = h.indexOf('€'); console.log('contexto de un precio:', h.slice(Math.max(0, i - 400), i + 100).replace(/\s+/g, ' ').slice(0, 500));
})();
