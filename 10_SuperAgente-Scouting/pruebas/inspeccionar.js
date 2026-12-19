/*
 * Descarga una página de listado de cada portal que nos deja pasar y dice QUÉ trae
 * dentro: JSON-LD, estado inicial de la SPA, o solo HTML. Sirve para decidir por
 * dónde parsear antes de escribir ni una línea de parser.
 *   node pruebas/inspeccionar.js
 */
const fs = require('node:fs');
const path = require('node:path');
const r = require('../src/fuentes/rastreador');

const DESTINO = '/tmp/scout-html';

const URLS = {
  fotocasa: 'https://www.fotocasa.es/es/comprar/viviendas/valencia-capital/todas-las-zonas/l',
  habitaclia: 'https://www.habitaclia.com/viviendas-valencia.htm',
  pisos: 'https://www.pisos.com/venta/pisos-valencia/',
};

/** Busca los contenedores de datos habituales y dice cuánto pesan. */
function radiografia(html) {
  const out = [];

  const ld = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  if (ld.length) {
    const tipos = ld.map((m) => {
      try {
        const j = JSON.parse(m[1].trim());
        const t = Array.isArray(j) ? j.map((x) => x['@type']).join(',') : j['@type'];
        return `${t || '?'}(${m[1].length}b)`;
      } catch { return `ilegible(${m[1].length}b)`; }
    });
    out.push(`JSON-LD × ${ld.length}: ${tipos.join(' · ')}`);
  }

  for (const clave of ['__NEXT_DATA__', '__INITIAL_STATE__', '__NUXT__', 'INITIAL_PROPS', 'preloadedState']) {
    const i = html.indexOf(clave);
    if (i >= 0) out.push(`${clave} presente (offset ${i})`);
  }

  // Pistas de cuántas tarjetas de anuncio hay.
  const pistas = [
    ['re-Card', (html.match(/re-Card/g) || []).length],
    ['data-testid', (html.match(/data-testid="[^"]*[Cc]ard[^"]*"/g) || []).length],
    ['itemprop', (html.match(/itemprop=/g) || []).length],
    ['/comprar/vivienda/', (html.match(/\/comprar\/vivienda\//g) || []).length],
    ['href a ficha .htm', (html.match(/href="[^"]*-\d{6,}\.htm/g) || []).length],
  ];
  out.push('pistas: ' + pistas.filter(([, n]) => n > 0).map(([k, n]) => `${k}=${n}`).join(' '));

  return out;
}

(async () => {
  fs.mkdirSync(DESTINO, { recursive: true });
  for (const [nombre, url] of Object.entries(URLS)) {
    const res = await r.pedir(url);
    if (!res.ok) { console.log(`\n${nombre}: NO — ${res.motivo}`); continue; }
    const f = path.join(DESTINO, `${nombre}.html`);
    fs.writeFileSync(f, res.html);
    console.log(`\n${nombre}: ${res.html.length} bytes → ${f}`);
    for (const l of radiografia(res.html)) console.log(`   ${l}`);
  }
})();
