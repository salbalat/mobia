/*
 * Dos preguntas:
 *  1. ¿Qué significan los códigos de conservationStatus de fotocasa?
 *  2. Si el campo estructurado viene vacío casi siempre, ¿se puede deducir el estado
 *     de la DESCRIPCIÓN, que sí viene completa? ¿Con cuánta cobertura?
 *   node pruebas/estados2.js
 */
const rastreador = require('../src/fuentes/rastreador');

/** Pistas de texto, de más específica a menos. Orden importa. */
const PISTAS = [
  ['a_reformar', /\b(a|para)\s+reformar\b|\bnecesita\s+(una\s+)?reforma|\breformar\s+(entero|completo)|\bpara\s+entrar\s+a\s+reformar|\bobra\s+a\s+realizar|\bsin\s+reformar\b/i],
  ['reformado', /\breformad[oa]\b|\brehabilitad[oa]\b|\breforma\s+integral\s+(realizada|en\s+\d{4})|\brecién\s+reformad|\ba\s+estrenar\b|\bobra\s+nueva\b|\bseminuev[oa]\b/i],
  ['buen_estado', /\bbuen\s+estado\b|\blisto\s+para\s+entrar\s+a\s+vivir\b|\bpara\s+entrar\s+a\s+vivir\b|\bperfecto\s+estado\b|\bimpecable\b/i],
];

const deTexto = (t) => {
  for (const [estado, re] of PISTAS) if (re.test(t || '')) return estado;
  return null;
};

(async () => {
  const f = await rastreador.pedir('https://www.fotocasa.es/es/comprar/viviendas/valencia-capital/todas-las-zonas/l');
  if (f.ok) {
    // 1. El diccionario de etiquetas suele ir junto a "A reformar"/"Reformado".
    const i = f.html.indexOf('A reformar');
    console.log('--- contexto del diccionario de fotocasa ---');
    console.log(f.html.slice(Math.max(0, i - 400), i + 300).replace(/\s+/g, ' '));

    // 2. Cobertura: campo estructurado vs descripción.
    const m = f.html.match(/<script[^>]+id=["']__initial_props__["'][^>]*>([\s\S]*?)<\/script>/i);
    const res = JSON.parse(m[1].trim()).initialSearch.result.realEstates;
    let cs = 0, txt = 0, ambos = 0;
    const porEstado = new Map();
    for (const r of res) {
      const c = (r.features || []).find((x) => x.key === 'conservationStatus')?.value ?? null;
      const t = deTexto(`${r.description || ''}`);
      if (c != null) cs++;
      if (t) txt++;
      if (c != null && t) ambos++;
      const surface = (r.features || []).find((x) => x.key === 'surface')?.value;
      if (t && r.rawPrice && surface) {
        if (!porEstado.has(t)) porEstado.set(t, []);
        porEstado.get(t).push(Math.round(r.rawPrice / surface));
      }
      if (c != null && t) console.log(`   código ${c} ↔ texto «${t}»`);
    }
    console.log(`\nFOTOCASA n=${res.length}: campo estructurado ${cs}, por descripción ${txt}, ambos ${ambos}`);
    console.log('€/m² por estado deducido del texto:');
    for (const [k, v] of porEstado) {
      const s = [...v].sort((a, b) => a - b);
      console.log(`   ${k.padEnd(12)} n=${String(v.length).padStart(2)}  mediana ${s[Math.floor(s.length / 2)]}`);
    }
  }

  const h = await rastreador.pedir('https://www.habitaclia.com/viviendas-valencia.htm');
  if (h.ok) {
    const m = h.html.match(/window\.__INITIAL_PROPS__\s*=\s*JSON\.parse\("([\s\S]*?)"\);/);
    const items = JSON.parse(JSON.parse(`"${m[1]}"`))
      .initialSearchResultsPage.initialSearchContext.results.items;
    let st = 0, txt = 0;
    const porEstado = new Map();
    for (const it of items) {
      if (it.property?.status) st++;
      const t = deTexto(`${it.summary?.title || ''} ${it.summary?.description || ''}`);
      if (t) txt++;
      const m2 = it.property?.builtSurface, pr = it.transaction?.price?.amount;
      if (t && m2 && pr) {
        if (!porEstado.has(t)) porEstado.set(t, []);
        porEstado.get(t).push(Math.round(pr / m2));
      }
    }
    console.log(`\nHABITACLIA n=${items.length}: campo estructurado ${st}, por descripción ${txt}`);
    for (const [k, v] of porEstado) {
      const s = [...v].sort((a, b) => a - b);
      console.log(`   ${k.padEnd(12)} n=${String(v.length).padStart(2)}  mediana ${s[Math.floor(s.length / 2)]}`);
    }
  }
})();
