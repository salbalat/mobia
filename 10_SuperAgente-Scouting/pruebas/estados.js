/*
 * ¿Qué valores usa cada portal para el estado de conservación?
 * Sin saberlo no se puede separar «reformado» de «a reformar», y sin esa separación
 * el modelo de margen compara peras con peras.
 *   node pruebas/estados.js
 */
const rastreador = require('../src/fuentes/rastreador');

const cuenta = (arr) => {
  const m = new Map();
  for (const v of arr) m.set(v, (m.get(v) || 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]);
};

(async () => {
  // fotocasa: conservationStatus y antiquity vienen como códigos numéricos.
  const f = await rastreador.pedir('https://www.fotocasa.es/es/comprar/viviendas/valencia-capital/todas-las-zonas/l');
  if (f.ok) {
    const m = f.html.match(/<script[^>]+id=["']__initial_props__["'][^>]*>([\s\S]*?)<\/script>/i);
    const j = JSON.parse(m[1].trim());
    const res = j.initialSearch.result.realEstates;
    const cs = res.map((r) => (r.features || []).find((x) => x.key === 'conservationStatus')?.value);
    const an = res.map((r) => (r.features || []).find((x) => x.key === 'antiquity')?.value);
    console.log('FOTOCASA conservationStatus:', JSON.stringify(cuenta(cs)));
    console.log('FOTOCASA antiquity        :', JSON.stringify(cuenta(an)));
    // ¿Hay texto que explique el código en algún sitio del payload?
    for (const clave of ['conservationStatus', 'Buen estado', 'reformar', 'A reformar', 'Reformado']) {
      const i = f.html.indexOf(clave);
      if (i > 0) console.log(`  texto «${clave}» aparece en el HTML (offset ${i})`);
    }
    // Relación entre estado y €/m², que es lo que de verdad importa.
    const filas = res.filter((r) => r.rawPrice && (r.features || []).some((x) => x.key === 'surface'))
      .map((r) => ({
        cs: (r.features.find((x) => x.key === 'conservationStatus') || {}).value ?? null,
        ppm: Math.round(r.rawPrice / r.features.find((x) => x.key === 'surface').value),
      }));
    const porCs = new Map();
    for (const x of filas) {
      const k = String(x.cs);
      if (!porCs.has(k)) porCs.set(k, []);
      porCs.get(k).push(x.ppm);
    }
    console.log('  €/m² por conservationStatus:');
    for (const [k, v] of porCs) {
      const s = [...v].sort((a, b) => a - b);
      console.log(`    ${k.padEnd(6)} n=${String(v.length).padStart(2)}  mediana ${s[Math.floor(s.length / 2)]}`);
    }
  }

  // habitaclia: property.status viene como texto.
  const h = await rastreador.pedir('https://www.habitaclia.com/viviendas-valencia.htm');
  if (h.ok) {
    const m = h.html.match(/window\.__INITIAL_PROPS__\s*=\s*JSON\.parse\("([\s\S]*?)"\);/);
    const j = JSON.parse(JSON.parse(`"${m[1]}"`));
    const items = j.initialSearchResultsPage.initialSearchContext.results.items;
    console.log('\nHABITACLIA property.status:', JSON.stringify(cuenta(items.map((i) => i.property?.status))));
    console.log('HABITACLIA kind          :', JSON.stringify(cuenta(items.map((i) => i.kind))));
  }

  // pisos.com: ¿lo dice en la tarjeta?
  const p = await rastreador.pedir('https://www.pisos.com/venta/pisos-valencia_capital/');
  if (p.ok) {
    for (const t of ['reformar', 'reformado', 'buen estado', 'obra nueva', 'seminuevo']) {
      const n = (p.html.toLowerCase().match(new RegExp(t, 'g')) || []).length;
      console.log(`PISOS.COM «${t}»: ${n} apariciones`);
    }
  }
})();
