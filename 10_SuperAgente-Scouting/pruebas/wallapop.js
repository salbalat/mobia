const fs = require('node:fs'); const r = require('../src/fuentes/rastreador');
const radio = (h) => ({ estado: [...new Set(h.match(/__NEXT_DATA__|__NUXT__|__INITIAL_STATE__|window\.__[A-Za-z_]+__/g) || [])].slice(0, 4), precios: (h.match(/\d{2,3}\.\d{3}\s*€/g) || []).length });
(async () => {
  const base = 'https://es.wallapop.com/inmobiliaria/piso';
  const res = await r.pedir(base); if (!res.ok) return console.log('NO', res.motivo);
  const h = res.html; fs.writeFileSync('/tmp/wallapop-piso.html', h);
  console.log('estado:', radio(h));
  // enlaces con valencia
  const ls = [...new Set([...h.matchAll(/href="([^"]*valenc[^"]*)"/gi)].map((m) => m[1]))].slice(0, 8); console.log('enlaces valencia:', ls);
  // __NEXT_DATA__ → estructura
  const m = h.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (m) { try { const j = JSON.parse(m[1]); const walk = (o, p = '', d = 0, out = []) => { if (d > 4 || !o || typeof o !== 'object') return out; if (Array.isArray(o)) { if (o.length >= 8 && o[0] && typeof o[0] === 'object') out.push(`${p} [${o.length}] claves=${Object.keys(o[0]).slice(0, 14).join(',')}`); return out; } for (const [k, v] of Object.entries(o)) walk(v, p + '.' + k, d + 1, out); return out; }; console.log('listas grandes en __NEXT_DATA__:'); for (const l of walk(j).slice(0, 8)) console.log('  ', l); } catch (e) { console.log('NEXT_DATA ilegible', e.message); } }
  else { // otros estados: buscar JSON con "price" cerca de "title"
    const i = h.indexOf('"price"'); console.log('sin __NEXT_DATA__; contexto price:', h.slice(Math.max(0, i - 200), i + 300).replace(/\s+/g, ' ')); }
  // rutas candidatas de Valencia
  for (const u of ['https://es.wallapop.com/inmobiliaria/piso/valencia', 'https://es.wallapop.com/inmobiliaria/piso?latitude=39.4699&longitude=-0.3763']) {
    const p = await r.permitido(u); if (!p.permitido) { console.log('robots NO', u); continue; }
    const x = await r.pedir(u); console.log(x.ok ? `PASA ${x.html.length}b precios:${(x.html.match(/\d{2,3}\.\d{3}\s*€/g) || []).length} valencia:${(x.html.match(/valencia/gi) || []).length} → ${(x.url || u).slice(0, 90)}` : ('NO ' + x.motivo), '|', u.slice(24, 80));
  }
})();
