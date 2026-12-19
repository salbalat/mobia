const fs = require('node:fs'); const r = require('../src/fuentes/rastreador');
const U = { fotocasa: 'https://www.fotocasa.es/es/comprar/viviendas/valencia-capital/todas-las-zonas/l', habitaclia: 'https://www.habitaclia.com/comprar/viviendas/valencia-provincia/valencia-capital/s', pisos: 'https://www.pisos.com/venta/pisos-valencia_capital/' };
(async () => { for (const [k, u] of Object.entries(U)) { const res = await r.pedir(u); if (res.ok) { fs.writeFileSync(`/tmp/f-${k}.html`, res.html); console.log(k, res.html.length); } else console.log(k, res.motivo); } })();
