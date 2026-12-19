// El filtro de particulares de habitaclia se refleja en su estado: buscamos \"isPrivate\":true en la página.
const r = require('../src/fuentes/rastreador'); const p = require('../src/fuentes/portales');
const C = [
  'https://www.habitaclia.com/comprar/viviendas/particulares/valencia-provincia/valencia-capital/s',
  'https://www.habitaclia.com/comprar/viviendas/valencia-provincia/valencia-capital/particulares/s',
  'https://www.habitaclia.com/comprar/viviendas/valencia-provincia/valencia-capital/s?isPrivates=true',
  'https://www.habitaclia.com/comprar/viviendas/valencia-provincia/valencia-capital/s?isPrivate=true',
  'https://www.habitaclia.com/viviendas-de-particulares-valencia.htm',
  'https://www.habitaclia.com/comprar-viviendas-de-particulares-en-valencia.htm',
];
(async () => {
  for (const u of C) {
    const perm = await r.permitido(u); if (!perm.permitido) { console.log('robots NO', u); continue; }
    const res = await r.pedir(u); if (!res.ok) { console.log(String(res.motivo).slice(0, 28).padEnd(28), u.replace('https://www.habitaclia.com', '')); continue; }
    const priv = /\\"isPrivate\\":true/.test(res.html) || /"isPrivate":true/.test(res.html);
    const n = p.parsear(u, res.html).oportunidades.length;
    console.log((priv ? 'FILTRA particulares' : 'sin filtrar').padEnd(28), n + ' anuncios', u.replace('https://www.habitaclia.com', ''), '| final:', (res.url || '').replace('https://www.habitaclia.com', ''));
  }
})().catch((e) => console.log('ERROR', e.message));
