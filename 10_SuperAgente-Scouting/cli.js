#!/usr/bin/env node
/*
 * CLI del harness. Corre el superagente sobre oportunidades REALES y enseña
 * el estado honesto de cada capa. Sin dependencias externas.
 *
 *   node cli.js fuentes                      estado de cada fuente de datos
 *   node cli.js catastro <PROV> <MUN> <SIGLA> <CALLE> <NUM>
 *   node cli.js correr <fichero.json>        harness sobre un lote de oportunidades
 *   node cli.js demo                         harness sobre el lote de ejemplo
 */
const fs = require('node:fs');
const path = require('node:path');

const catastro = require('./src/fuentes/catastro');
const crm = require('./src/fuentes/inmovilla');
const alertas = require('./src/fuentes/alertas-email');
const lectorImap = require('./src/fuentes/lector-imap');
const harness = require('./src/harness');
const guardrail = require('./src/guardrail');

const C = { r: '\x1b[0m', b: '\x1b[1m', dim: '\x1b[2m', v: '\x1b[32m', a: '\x1b[33m', x: '\x1b[31m', c: '\x1b[36m' };
const icono = (s) => ({ ok: `${C.v}●${C.r}`, conectada: `${C.v}●${C.r}`, conectado: `${C.v}●${C.r}`,
  parcial: `${C.a}◐${C.r}`, no_configurada: `${C.a}○${C.r}`, pendiente_datos: `${C.a}○${C.r}`,
  sin_resultado: `${C.a}○${C.r}`, guardrail_activo: `${C.x}⛔${C.r}`,
  error: `${C.x}✕${C.r}`, no_disponible: `${C.x}✕${C.r}` }[s] || `${C.dim}·${C.r}`);

async function cmdFuentes() {
  console.log(`\n${C.b}Fuentes de datos del superagente${C.r}\n`);

  // Catastro: se prueba de verdad, con una consulta real.
  const cat = await catastro.porDireccion({
    provincia: 'VALENCIA', municipio: 'VALENCIA', sigla: 'CL', calle: 'COLON', numero: 1,
  });
  console.log(`${icono(cat.status)} ${C.b}Catastro OVC${C.r}  ${C.dim}libre, sin registro${C.r}`);
  console.log(`   ${cat.status === 'ok' ? `responde — ${cat.total} inmuebles en CL COLON 1, VALENCIA` : cat.error?.des}`);

  const ci = crm.estado();
  console.log(`\n${icono(ci.status)} ${C.b}Inmovilla${C.r}  ${C.dim}CRM = sistema de registro${C.r}`);
  console.log(`   ${ci.nota}`);

  const al = await alertas.recoger({ lector: lectorImap.crear(), desde: Date.now() - Number(process.env.SCOUT_ALERTAS_DIAS || 7) * 86400000 });
  console.log(`\n${icono(al.status)} ${C.b}Alertas de portales por email${C.r}  ${C.dim}canal oficial, sin scraping${C.r}`);
  console.log(`   ${al.nota}`);

  const idp = await require('./src/fuentes/idealista-api').probar();
  console.log(`\n${icono(idp.ok ? 'ok' : 'no_configurada')} ${C.b}idealista (API oficial)${C.r}  ${C.dim}apikey + secret concedidos por idealista${C.r}`);
  console.log(`   ${idp.ok ? 'credenciales válidas' : idp.motivo === 'no_configurada' ? 'Faltan IDEALISTA_API_KEY / IDEALISTA_API_SECRET — se piden en developers.idealista.com/access-request' : idp.motivo}`);

  console.log(`\n${icono('pendiente_datos')} ${C.b}Subastas BOE${C.r}  ${C.dim}sin API oficial; alertas por email${C.r}`);
  console.log(`   Pendiente de dar de alta las alertas en subastas.boe.es`);

  console.log(`\n${C.b}Guardrail — orígenes admitidos:${C.r}`);
  for (const [k, v] of Object.entries(guardrail.FUENTES_PERMITIDAS)) console.log(`   ${C.v}✓${C.r} ${k}: ${C.dim}${v}${C.r}`);
  for (const [k, v] of Object.entries(guardrail.FUENTES_PROHIBIDAS)) console.log(`   ${C.x}✕${C.r} ${k}: ${C.dim}${v}${C.r}`);
  console.log();
}

const PORTALES = ['www.idealista.com', 'www.fotocasa.es', 'www.habitaclia.com',
  'www.pisos.com', 'www.milanuncios.com', 'subastas.boe.es'];

async function cmdPortales() {
  const rastreador = require('./src/fuentes/rastreador');
  console.log(`\n${C.b}Qué declara cada portal sobre el rastreo${C.r}`);
  console.log(`${C.dim}agente: ${rastreador.UA}${C.r}\n`);

  for (const f of await rastreador.auditar(PORTALES)) {
    const marca = f.raiz_permitida ? `${C.v}rastreable${C.r}` : `${C.x}PROHIBIDO${C.r}`;
    console.log(`${f.raiz_permitida ? `${C.v}●${C.r}` : `${C.x}✕${C.r}`} ${C.b}${f.host.padEnd(22)}${C.r} ${marca}`);
    console.log(`   robots.txt: ${f.robots} · ${f.reglas} reglas` +
      (f.crawl_delay_ms ? ` · crawl-delay ${f.crawl_delay_ms}ms` : ''));
    console.log(`   ${C.dim}${f.motivo}${C.r}`);
    if (f.aviso_tos) console.log(`   ${C.a}⚠ ${f.aviso_tos}${C.r}`);
    console.log();
  }
  console.log(`${C.dim}robots.txt dice qué se puede rastrear técnicamente. Los Términos de Uso son`);
  console.log(`otra cosa y mandan sobre él. El rastreador obedece robots.txt, va lento, se`);
  console.log(`identifica y para si un portal bloquea: no evade Cloudflare ni CAPTCHAs.${C.r}\n`);
}

/*
 * Listados. Salen de las ciudades elegidas en la app (src/ciudades.js); sin elegir,
 * Valencia capital con sus direcciones de siempre. OJO con el ámbito: «pisos-valencia»
 * devuelve la PROVINCIA mezclada con la capital y envenena los comparables.
 * SCOUT_URLS / SCOUT_URLS_ALQUILER siguen mandando si están puestas (una sola «ciudad»).
 */
const ciudades = require('./src/ciudades');
const municipios = require('../08_App-Acceso/src/municipios');
const lista = (v) => v.split(',').map((x) => x.trim()).filter(Boolean).map((u) => [u]);

/** Ciudades del barrido: [{ ciudad, nombre, venta: [[candidatas]], alquiler: [[…]] }]. */
function ciudadesDelBarrido() {
  if (process.env.SCOUT_URLS) {
    return [{ ciudad: null, nombre: process.env.SCOUT_CIUDAD || 'Listados de SCOUT_URLS',
      venta: lista(process.env.SCOUT_URLS), alquiler: lista(process.env.SCOUT_URLS_ALQUILER || '') }];
  }
  return municipios.elegidas().ciudades.map((c) => ({ ciudad: c, nombre: ciudades.etiqueta(c), ...ciudades.listados(c) }));
}

// Los comandos de diagnóstico (rastrear, oportunidades) miran la primera ciudad.
const PRIMERA = ciudadesDelBarrido()[0];
const LISTADOS = PRIMERA.venta;
const LISTADOS_ALQUILER = PRIMERA.alquiler;

/** Cuántas páginas por listado. Cada página son ~30 anuncios y 5 s de espera. */
const PAGINAS = Number(process.env.SCOUT_PAGINAS || 1);

/**
 * Rastrea una lista de listados (con sus páginas) y devuelve los anuncios parseados,
 * deduplicados por id: el mismo piso aparece en varias páginas y en varios portales.
 */
async function recoger(urls, etiqueta, nPaginas = PAGINAS, ciudad = null) {
  const rastreador = require('./src/fuentes/rastreador');
  const portales = require('./src/fuentes/portales');
  const vistos = new Map();
  // Solo fotocasa y pisos.com dicen el municipio de cada anuncio de forma fiable (21-12-2026).
  const sinOtroMunicipio = (lista, host) => {
    if (!ciudad || !/fotocasa\.es|pisos\.com/.test(host)) return lista;
    const dentro = lista.filter((o) => ciudades.esMunicipio(ciudad, o.municipio));
    const fuera = lista.filter((o) => !dentro.includes(o));
    if (fuera.length) {
      const ej = [...new Set(fuera.map((o) => String(o.municipio).slice(0, 30)))].slice(0, 3).join(', ');
      console.log(`   ${C.a}↳${C.r} ${host.padEnd(20)} ${fuera.length} de otro municipio descartados (dicen: ${ej})`);
    }
    return dentro;
  };

  for (const item of urls) {
    // Cada listado puede traer varias direcciones candidatas (otra ciudad, otro portal):
    // vale la primera que el portal sirve con anuncios; si ninguna, se dice.
    const candidatas = Array.isArray(item) ? item : [item];
    let hecho = false;
    for (const url of candidatas) {
      if (hecho) break;
      hecho = await recogerUno(url, candidatas.length > 1);
    }
    if (!hecho && candidatas.length > 1) {
      console.log(`${C.x}✕${C.r} ${etiqueta} ${new URL(candidatas[0]).host.padEnd(20)} ninguna de sus ${candidatas.length} direcciones para esta ciudad trae anuncios`);
    }
  }
  return [...vistos.values()];

  async function recogerUno(url, callarFallo) {
    const host = new URL(url).host;
    let n = 0, paginasOk = 0, primera = true;
    for (const pag of portales.paginas(url, nPaginas)) {
      // Dirección candidata que no sirve en su primera página: no se gastan más peticiones en ella.
      if (!primera && callarFallo && paginasOk === 0) break;
      primera = false;
      const res = await rastreador.pedir(pag);
      if (!res.ok) {
        // Una página que falla no tumba el portal: se sigue con la siguiente.
        if (paginasOk === 0 && !callarFallo) console.log(`${C.x}✕${C.r} ${etiqueta} ${host.padEnd(20)} ${res.motivo}`);
        continue;
      }
      const p = portales.parsear(pag, res.html);
      if (p.status === 'ok') p.oportunidades = sinOtroMunicipio(p.oportunidades, host);
      if (p.status !== 'ok' || (callarFallo && !p.oportunidades.length)) continue;
      paginasOk++;
      for (const o of p.oportunidades) if (!vistos.has(o.id)) { vistos.set(o.id, o); n++; }
      if (res.aviso_tos && paginasOk === 1) console.log(`   ${C.a}⚠ ${res.aviso_tos}${C.r}`);
    }
    if (paginasOk) {
      console.log(`${C.v}●${C.r} ${etiqueta} ${host.padEnd(20)} ${paginasOk} pág. → ${n} anuncios`);
    }

    // Fotocasa no deja paginar (robots.txt veta /*/l/2*), pero sí publica las URLs
    // de sus zonas, y la primera página de cada una está permitida. Es la forma
    // legítima de sacarle cobertura, y además cada anuncio llega con barrio.
    if (host === 'www.fotocasa.es' && nPaginas > 1) {
      const primera = await rastreador.pedir(url);
      if (primera.ok) {
        const zonas = portales.zonasFotocasa(primera.html, url).slice(0, nPaginas * 4);
        let nz = 0, zonasOk = 0;
        for (const z of zonas) {
          const res = await rastreador.pedir(z.url);
          if (!res.ok) continue;
          const p = portales.parsear(z.url, res.html);
          if (p.status !== 'ok') continue;
          p.oportunidades = sinOtroMunicipio(p.oportunidades, host);
          zonasOk++;
          for (const o of p.oportunidades) if (!vistos.has(o.id)) { vistos.set(o.id, o); nz++; }
        }
        if (zonasOk) {
          console.log(`${C.v}●${C.r} ${etiqueta} ${'  └ por zonas'.padEnd(20)} ${zonasOk} zonas → ${nz} anuncios más`);
        }
      }
    }
    return paginasOk > 0;
  }
}

function pintaIndice(idx, titulo, unidad) {
  if (!idx) return console.log(`\n${C.a}${titulo}: sin índice${C.r}`);
  console.log(`\n${C.b}${titulo}${C.r} · ${idx.n_total} anuncios` +
    (idx.n_descartados ? ` (${idx.n_descartados} descartados por rango)` : '') +
    ` · mediana ${idx.global.mediana} ${unidad}`);

  if (idx.n_con_estado) {
    const e = idx.estados;
    const l = ['reformado', 'buen_estado', 'a_reformar']
      .map((k) => `${k} n=${e[k].n}${e[k].mediana ? ` (${e[k].mediana})` : ''}`).join(' · ');
    console.log(`   ${C.dim}estado conocido en ${idx.n_con_estado}: ${l}${C.r}`);
    // La prima solo significa algo en venta: es lo que se usa para el valor de
    // salida del modelo de margen. En alquiler no se usa y confundía.
    if (idx.prima_reformado && idx.tipo === 'venta') {
      console.log(`   ${C.v}prima de reformado ×${idx.prima_reformado}${C.r}` +
        `${C.dim} — con ella se calcula el valor de salida del modelo de margen${C.r}`);
    }
  }
  const zonas = Object.entries(idx.zonas).filter(([, z]) => z.suficiente)
    .sort((a, b) => b[1].n - a[1].n);
  for (const [z, d] of zonas.slice(0, 10)) {
    console.log(`   n=${String(d.n).padStart(2)}  ${String(d.mediana).padStart(5)} ${unidad}  ` +
      `${C.dim}[${d.p25}–${d.p75}]${C.r}  ${z}`);
  }
  const flojas = Object.values(idx.zonas).filter((z) => !z.suficiente).length;
  if (flojas) console.log(`   ${C.dim}${flojas} zonas con menos de ${idx.min_muestra} anuncios: sin mediana${C.r}`);
}

async function cmdRastrear(args) {
  const rastreador = require('./src/fuentes/rastreador');
  const comparables = require('./src/comparables');
  const tope = Number(args[0]) || 5;

  console.log(`\n${C.b}Rastreo${C.r}  ${C.dim}${rastreador.UA}${C.r}\n`);
  const venta = await recoger(LISTADOS, 'venta   ');
  const alquiler = await recoger(LISTADOS_ALQUILER, 'alquiler');

  if (!venta.length) return console.log(`\n${C.a}Sin anuncios de venta.${C.r}\n`);

  const con = (a, k) => a.filter((o) => o[k] != null && o[k] !== 'desconocido').length;
  // idealista por su API oficial (si hay credenciales). Cada página consume cuota.
  const idealista = require('./src/fuentes/idealista-api');
  const ide = await idealista.buscar();
  if (ide.status === 'ok') { venta.push(...ide.oportunidades.filter((o) => !venta.some((v) => v.id === o.id))); console.log(`${C.v}●${C.r} venta    ${'api.idealista.com'.padEnd(20)} ${ide.nota}`); }
  else console.log(`${C.a}○${C.r} venta    ${'api.idealista.com'.padEnd(20)} ${ide.status}: ${ide.nota}`);

  console.log(`\n${C.b}${venta.length} en venta${C.r} · precio ${con(venta, 'precio_pedido')}` +
    ` · m² ${con(venta, 'm2')} · días ${con(venta, 'dias_en_mercado')}` +
    ` · bajada ${venta.filter((o) => o.bajadas_de_precio).length}` +
    ` · particular/agencia ${con(venta, 'anunciante')}` +
    ` · zona ${con(venta, 'barrio')}`);

  const compVenta = comparables.construir(venta, 'venta');
  const compAlquiler = alquiler.length ? comparables.construir(alquiler, 'alquiler') : null;
  pintaIndice(compVenta, 'Comparables de venta', '€/m²');
  pintaIndice(compAlquiler, 'Comparables de alquiler', '€/m²/mes');

  console.log(`\n${C.dim}Pasando ${Math.min(tope, venta.length)} por el harness…${C.r}`);
  const resultados = await harness.correrLote(venta.slice(0, tope), { compVenta, compAlquiler });
  resultados.forEach(pinta);

  const n = resultados.filter((r) => r.enruta).length;
  console.log(`\n${C.b}${n}/${resultados.length}${C.r} pasan a un agente humano.\n`);
}

/**
 * El comando principal: qué piden frente a qué vale, ordenado por la diferencia.
 * Todo lo demás (prisa del vendedor, margen de obra) matiza; esto manda.
 */

/*
 * Anuncios capturados fuera del rastreador (p. ej. una página de Milanuncios leída desde el
 * Chrome de Salvador: navegador real, IP doméstica, visita normal). Se guardan en
 * data/ingeridos/<portal>.json y el export los suma como una fuente más, con origen
 * «manual» en el guardrail. No es un rastreo: es lo que una persona tiene delante.
 *   node cli.js ingerir <fichero.json>    → {portal, capturado_en, anuncios:[…]}
 */
const DIR_INGERIDOS = path.join(__dirname, 'data', 'ingeridos');
function cargarIngeridos() {
  if (!fs.existsSync(DIR_INGERIDOS)) return [];
  const out = [];
  for (const f of fs.readdirSync(DIR_INGERIDOS).filter((x) => x.endsWith('.json'))) {
    try { const j = JSON.parse(fs.readFileSync(path.join(DIR_INGERIDOS, f), 'utf8')); for (const a of j.anuncios || []) out.push({ ...a, origen: 'manual', portal: a.portal || j.portal, visto_en: a.visto_en || j.capturado_en }); } catch {}
  }
  return out;
}
async function cmdIngerir(args) {
  const f = args[0]; if (!f || !fs.existsSync(f)) return console.error('uso: node cli.js ingerir <fichero.json>');
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (!Array.isArray(j.anuncios)) return console.error('el fichero necesita {portal, anuncios:[…]}');
  fs.mkdirSync(DIR_INGERIDOS, { recursive: true });
  const destino = path.join(DIR_INGERIDOS, `${(j.portal || 'externo').replace(/[^a-z0-9.-]/gi, '_')}.json`);
  let previos = []; try { previos = JSON.parse(fs.readFileSync(destino, 'utf8')).anuncios || []; } catch {}
  const ids = new Set(previos.map((a) => a.id));
  const nuevos = j.anuncios.filter((a) => a.id && !ids.has(a.id));
  fs.writeFileSync(destino, JSON.stringify({ portal: j.portal, capturado_en: j.capturado_en || new Date().toISOString(), anuncios: [...previos, ...nuevos] }, null, 1));
  const parts = j.anuncios.filter((a) => a.anunciante === 'particular').length;
  console.log(`${C.v}${nuevos.length}${C.r} anuncios nuevos de ${j.portal} (${previos.length} ya guardados) · particulares en la captura: ${parts} → ${destino}`);
}

async function cmdOportunidades(args) {
  const comparables = require('./src/comparables');
  const mercado = require('./src/mercado');
  const umbral = Number(args[0]) || 7;   // % mínimo por debajo del mercado

  console.log(`\n${C.b}Precio de mercado frente a precio de venta${C.r}\n`);
  const venta = await recoger(LISTADOS, 'venta   ');
  if (!venta.length) return console.log(`\n${C.a}Sin anuncios.${C.r}\n`);

  const idx = comparables.construir(venta, 'venta');
  console.log(`\n${C.b}${venta.length} anuncios${C.r} · mediana ${idx.global.mediana} €/m²` +
    (idx.prima_reformado ? ` · prima de reformado ×${idx.prima_reformado}` : ''));

  const filas = [];
  const sinReferencia = [];
  for (const op of venta) {
    const ref = comparables.referencia(idx, op.barrio);
    const mer = mercado.precioMercado(idx, op, ref);
    if (!mer.fiable) { sinReferencia.push({ op, motivo: mer.nota }); continue; }
    const dif = mercado.diferencial(op, mer);
    filas.push({ op, mer, dif, score: mercado.puntuar(dif), clase: mercado.clasificar(dif, op) });
  }

  filas.sort((a, b) => (b.dif.pct ?? -999) - (a.dif.pct ?? -999));

  const COLOR = {
    revisar_ya: C.x, oportunidad: C.v, a_vigilar: C.a,
    precio_de_mercado: C.dim, caro: C.dim,
  };

  console.log(`\n${C.b}${'DIF'.padStart(6)}  ${'PIDEN'.padStart(9)}  ${'MERCADO'.padStart(9)}  ` +
    `${'AHORRO'.padStart(9)}  ${'m²'.padStart(4)}  ZONA / DIRECCIÓN${C.r}`);
  console.log(C.dim + '─'.repeat(100) + C.r);

  const destacadas = filas.filter((f) => (f.dif.pct ?? -999) >= umbral);
  for (const f of destacadas) {
    const c = COLOR[f.clase] || '';
    console.log(`${c}${(f.dif.pct + '%').padStart(6)}${C.r}  ` +
      `${f.op.precio_pedido.toLocaleString('es-ES').padStart(9)}  ` +
      `${f.mer.precio.toLocaleString('es-ES').padStart(9)}  ` +
      `${c}${f.dif.euros.toLocaleString('es-ES').padStart(9)}${C.r}  ` +
      `${String(f.mer.m2).padStart(4)}  ` +
      `${(f.op.barrio || '—').slice(0, 18).padEnd(18)} ${(f.op.direccion || '').slice(0, 34)}`);
    const marcas = [
      ...mercado.conMotivo(f.op).map((m) => `${C.x}${m.replace(/_/g,' ')}${C.r}`),
      f.clase === 'revisar_ya' && !mercado.conMotivo(f.op).length && `${C.x}muy por debajo: comprobar cargas, ocupación o estado${C.r}`,
      f.dif.dentro_del_rango && `${C.dim}dentro del rango normal de la zona${C.r}`,
      f.op.anunciante === 'particular' && `${C.v}particular${C.r}`,
      f.op.dias_en_mercado >= 120 && `${f.op.dias_en_mercado} días`,
      f.op.bajadas_de_precio && 'ha bajado',
      f.op.estado && `estado: ${f.op.estado}`,
      ...(f.op.marcas_portal || []),
    ].filter(Boolean);
    if (marcas.length) console.log(`        ${C.dim}└${C.r} ${marcas.join(' · ')}`);
  }

  if (!destacadas.length) {
    console.log(`${C.dim}Ninguno por debajo del ${umbral}% de su zona en esta tanda.${C.r}`);
  }

  const porClase = {};
  for (const f of filas) porClase[f.clase] = (porClase[f.clase] || 0) + 1;
  console.log(`\n${C.b}Resumen${C.r} de ${filas.length} con referencia de zona: ` +
    Object.entries(porClase).map(([k, n]) => `${k} ${n}`).join(' · '));
  if (sinReferencia.length) {
    console.log(`${C.dim}${sinReferencia.length} sin referencia de zona (no se puede decir si es oportunidad).${C.r}`);
  }
  console.log();
}

/**
 * Quita los anuncios repetidos: misma dirección, precio y m² (el mismo piso publicado dos veces,
 * con dos enlaces). Se queda el primero. Aprobado por Salvador el 26-12-2026; no toca las casas.
 */
function sinRepetidos(lista) {
  const vistos = new Set();
  return lista.filter((o) => {
    if (!o.direccion) return true;
    const clave = `${o.direccion}|${o.precio_pedido}|${o.m2}`;
    if (vistos.has(clave)) return false;
    vistos.add(clave);
    return true;
  });
}

/** Saca las oportunidades a JSON, con enlace al anuncio, para trabajarlas fuera. */
/**
 * Filas del export para los anuncios de UNA ciudad. Los comparables (medianas por barrio)
 * se calculan dentro de cada ciudad: mezclar ciudades daría medianas sin sentido.
 */
function filasDeCiudad(venta, umbral) {
  const comparables = require('./src/comparables');
  const mercado = require('./src/mercado');
  const idx = comparables.construir(venta, 'venta');

  const filas = [];
  for (const op of venta) {
    const ref = comparables.referencia(idx, op.barrio);
    const mer = mercado.precioMercado(idx, op, ref);
    if (!mer.fiable) continue;
    const dif = mercado.diferencial(op, mer);
    if ((dif.pct ?? -999) < umbral) continue;
    filas.push({
      diferencia_pct: dif.pct,
      ahorro_eur: dif.euros,
      precio_pedido: op.precio_pedido,
      precio_mercado: mer.precio,
      m2: mer.m2,
      precio_m2: Math.round(op.precio_pedido / mer.m2),
      mercado_m2: mer.ppm,
      zona: op.barrio,
      direccion: op.direccion,
      clase: mercado.clasificar(dif, op),
      dentro_del_rango: dif.dentro_del_rango,
      anunciante: op.anunciante,
      dias_en_mercado: op.dias_en_mercado,
      ha_bajado: Boolean(op.bajadas_de_precio),
      precio_inicial: op.precio_inicial,
      estado: op.estado,
      marcas: op.marcas_portal || [],
      portal: op.portal,
      url: op.url,
      habitaciones: op.habitaciones,
      banos: op.banos,
      comparables_zona: ref.n,
    });
  }
  // PARTICULARES: entran todos, estén o no por debajo del mercado (Salvador, 22-sep:
  // «particulares preferentemente»). Para captar, que venda el propietario ya es la
  // oportunidad; el precio solo la ordena. Van con clase «captable» si no llegaron por
  // diferencia, y con su diferencia real cuando hay comparables de zona.
  const yaIds = new Set(filas.map((f) => f.url || f.direccion));
  for (const op of venta) {
    if (op.anunciante !== 'particular') continue;
    if (yaIds.has(op.url || op.direccion)) continue;
    const ref = comparables.referencia(idx, op.barrio);
    const mer = mercado.precioMercado(idx, op, ref);
    const dif = mer.fiable ? mercado.diferencial(op, mer) : { pct: null, euros: null, dentro_del_rango: false };
    filas.push({
      diferencia_pct: dif.pct, ahorro_eur: dif.euros, precio_pedido: op.precio_pedido,
      precio_mercado: mer.fiable ? mer.precio : null, m2: op.m2, precio_m2: op.m2 ? Math.round(op.precio_pedido / op.m2) : null,
      mercado_m2: mer.fiable ? mer.ppm : null, zona: op.barrio, direccion: op.direccion,
      clase: 'captable', dentro_del_rango: Boolean(dif.dentro_del_rango), anunciante: 'particular',
      dias_en_mercado: op.dias_en_mercado, ha_bajado: Boolean(op.bajadas_de_precio), precio_inicial: op.precio_inicial,
      estado: op.estado, marcas: op.marcas_portal || [], portal: op.portal, url: op.url,
      habitaciones: op.habitaciones, banos: op.banos, comparables_zona: ref.n,
      sin_referencia: !mer.fiable, nota_referencia: mer.fiable ? null : mer.nota,
    });
  }
  /*
   * RADAR COMPLETO (`SCOUT_TODOS=1`): además de lo anterior, entra TODO lo que se ha visto en
   * el barrido, para que la pantalla pueda enseñar el mercado entero y no solo lo que pasa el
   * umbral. Nada se inventa: el que no tiene comparables suficientes en su barrio entra con
   * `precio_mercado: null` y clase `sin_referencia`, diciendo por qué (`nota_referencia`).
   * Sin la variable, el export se comporta exactamente igual que antes.
   */
  if (process.env.SCOUT_TODOS === '1') {
    const yaTodos = new Set(filas.map((f) => f.url || f.direccion));
    for (const op of venta) {
      const clave = op.url || op.direccion;
      if (yaTodos.has(clave)) continue;
      yaTodos.add(clave);
      const ref = comparables.referencia(idx, op.barrio);
      const mer = mercado.precioMercado(idx, op, ref);
      const dif = mer.fiable ? mercado.diferencial(op, mer) : { pct: null, euros: null, dentro_del_rango: false };
      const m2 = mer.fiable ? mer.m2 : op.m2;
      filas.push({
        diferencia_pct: dif.pct, ahorro_eur: dif.euros, precio_pedido: op.precio_pedido,
        precio_mercado: mer.fiable ? mer.precio : null, m2,
        precio_m2: m2 ? Math.round(op.precio_pedido / m2) : null,
        mercado_m2: mer.fiable ? mer.ppm : null, zona: op.barrio, direccion: op.direccion,
        clase: mer.fiable ? mercado.clasificar(dif, op) : 'sin_referencia',
        dentro_del_rango: Boolean(dif.dentro_del_rango), anunciante: op.anunciante,
        dias_en_mercado: op.dias_en_mercado, ha_bajado: Boolean(op.bajadas_de_precio),
        precio_inicial: op.precio_inicial, estado: op.estado, marcas: op.marcas_portal || [],
        portal: op.portal, url: op.url, habitaciones: op.habitaciones, banos: op.banos,
        comparables_zona: ref.n, sin_referencia: !mer.fiable, nota_referencia: mer.fiable ? null : mer.nota,
      });
    }
  }

  return { filas, idx };
}

async function cmdExportar(args) {
  const destino = args[0] || '/tmp/oportunidades.json';
  const umbral = Number(args[1]) || 7;
  const idealista = require('./src/fuentes/idealista-api');

  const grupos = [];
  for (const g of ciudadesDelBarrido()) {
    console.log(`\n${C.b}${g.nombre}${C.r}${g.ciudad ? ` ${C.dim}(${g.ciudad.provincia})${C.r}` : ''}`);
    const venta = await recoger(g.venta, 'venta   ', undefined, g.ciudad);
    // «Madrid» o «Alicante capital» no es un barrio: como zona mezclaría toda la ciudad.
    if (g.ciudad) for (const o of venta) if (o.barrio && ciudades.esDe(g.ciudad, o.barrio)) o.barrio = null;
    // idealista por su API oficial, centrada en cada ciudad (Valencia: su centro de siempre).
    const extra = g.ciudad && g.ciudad.ine !== '46250' && !process.env.IDEALISTA_CENTER ? { center: `${g.ciudad.lat},${g.ciudad.lon}` } : {};
    const ideal = await idealista.buscar({ extra });
    if (ideal.status === 'ok') venta.push(...ideal.oportunidades.filter((o) => !venta.some((v) => v.id === o.id)));
    console.log(`${ideal.status === 'ok' ? C.v + '●' : C.a + '○'}${C.r} venta    ${'api.idealista.com'.padEnd(20)} ${ideal.status === 'ok' ? ideal.nota : ideal.status + ': ' + ideal.nota}`);
    grupos.push({ ...g, venta });
  }

  // Lo que llega sin ciudad (Chrome, avisos por correo) se reparte por su municipio;
  // si no se reconoce, va a la primera ciudad, como antes iba todo a Valencia.
  const repartir = (lista) => {
    for (const o of lista) {
      const g = grupos.find((x) => x.ciudad && ciudades.esDe(x.ciudad, o.municipio)) || grupos[0];
      if (!grupos.some((x) => x.venta.some((v) => v.id === o.id))) g.venta.push(o);
    }
  };
  console.log();
  const ing = cargarIngeridos(); if (ing.length) { repartir(ing); console.log(`${C.v}●${C.r} venta    ${'ingeridos (Chrome)'.padEnd(20)} ${ing.length} anuncios de ${[...new Set(ing.map((o) => o.portal))].join(', ')}`); }
  const al = await alertas.recoger({ lector: lectorImap.crear(), desde: Date.now() - Number(process.env.SCOUT_ALERTAS_DIAS || 7) * 86400000 });
  if (al.status === 'ok') repartir(al.oportunidades);
  console.log(`${al.status === 'ok' ? C.v + '●' : C.a + '○'}${C.r} venta    ${'alertas por correo'.padEnd(20)} ${al.status === 'ok' ? al.nota : al.status + ': ' + al.nota}`);

  for (const g of grupos) g.venta = sinRepetidos(g.venta);
  const filas = [];
  const resumen = [];
  for (const g of grupos) {
    if (!g.venta.length) {
      resumen.push({ nombre: g.nombre, ine: g.ciudad?.ine || null, provincia: g.ciudad?.provincia || null, universo: 0, mediana_m2: null, anuncios: 0,
        nota: 'Ningún portal ha devuelto anuncios para esta ciudad.' });
      continue;
    }
    const r = filasDeCiudad(g.venta, umbral);
    for (const f of r.filas) f.ciudad = g.nombre;
    filas.push(...r.filas);
    resumen.push({ nombre: g.nombre, ine: g.ciudad?.ine || null, provincia: g.ciudad?.provincia || null,
      universo: g.venta.length, mediana_m2: r.idx.global.mediana, prima_reformado: r.idx.prima_reformado, anuncios: r.filas.length });
  }
  const venta = grupos.flatMap((g) => g.venta);
  const primera = resumen.find((x) => x.universo) || {};

  // Orden: diferencia conocida de mayor a menor; los sin referencia al final de su grupo.
  filas.sort((a, b) => (b.diferencia_pct ?? -999) - (a.diferencia_pct ?? -999));

  const salida = {
    generado: new Date().toISOString(),
    modo: process.env.SCOUT_TODOS === '1' ? 'todos' : 'umbral',
    universo: venta.length,
    // Mediana de la primera ciudad con anuncios (la de siempre cuando solo hay una);
    // las de cada ciudad van en «ciudades».
    mediana_ciudad_m2: primera.mediana_m2 ?? null,
    ciudades: resumen,
    prima_reformado: resumen.length === 1 ? resumen[0].prima_reformado ?? null : null,
    umbral_pct: umbral,
    particulares: filas.filter((f) => f.anunciante === 'particular').length,
    oportunidades: filas,
  };
  require('node:fs').writeFileSync(destino, JSON.stringify(salida, null, 2));
  console.log(`\n${C.v}${filas.length}${C.r} ${process.env.SCOUT_TODOS === '1' ? 'anuncios (radar completo)' : `oportunidades ≥${umbral}%`} → ${destino}`);
  console.log(`${C.dim}sobre ${venta.length} anuncios, en ${resumen.length} ciudad(es): ${resumen.map((x) => `${x.nombre} ${x.mediana_m2 ?? '—'} €/m²`).join(' · ')}${C.r}\n`);
}

async function cmdCatastro(args) {
  const [provincia, municipio, sigla, calle, numero] = args;
  if (!calle) return console.error('uso: node cli.js catastro VALENCIA VALENCIA CL COLON 1');
  const r = await catastro.porDireccion({ provincia, municipio, sigla, calle, numero });
  console.log(`\n${icono(r.status)} ${r.status} — ${r.total} inmueble(s)${r.error ? ` (${r.error.des})` : ''}\n`);
  for (const i of r.inmuebles.slice(0, 12)) {
    console.log(`  ${C.c}${i.ref_catastral}${C.r}  ${i.via}  ${C.dim}pl ${i.planta || '—'} pta ${i.puerta || '—'}${C.r}`);
    console.log(`     ${i.uso_catastral || 'uso s/d'} · ${i.m2_catastro ?? '—'} m² · ${i.anio_construccion ?? '—'}`);
  }
  if (r.total > 12) console.log(`  ${C.dim}… y ${r.total - 12} más${C.r}`);
  console.log();
}

function pinta(res) {
  const op = res.oportunidad;
  const g = res.score_global;
  const cab = op.direccion || op.ref_catastral || op.id;
  const marca = res.enruta ? `${C.v}ENRUTA${C.r}` : `${C.a}NO ENRUTA${C.r}`;

  console.log(`\n${C.b}${cab}${C.r}  ${marca}`);
  console.log(`${C.dim}${'─'.repeat(70)}${C.r}`);
  console.log(`  origen ${op.origen}${op.portal ? `/${op.portal}` : ''} · ` +
    `${op.precio_pedido ? op.precio_pedido.toLocaleString('es-ES') + ' €' : 'sin precio'} · ` +
    `${res.features_count} features`);
  console.log(`  puntuación ${C.b}${g.score ?? 's/d'}${C.r}/100 (${g.band ?? 's/d'}) · ` +
    `${g.modelos_con_datos}/${res.subagents.length} modelos con datos`);

  console.log(`\n  ${C.b}Modelos${C.r}`);
  for (const s of res.subagents) {
    const p = s.has_data ? `${String(s.score).padStart(3)}/100` : ` s/d  `;
    console.log(`    ${s.has_data ? icono('ok') : icono('no_configurada')} ${p}  ${s.es.padEnd(24)} ${C.dim}${s.finding}${C.r}`);
  }

  console.log(`\n  ${C.b}Verticales${C.r}`);
  for (const v of res.vertical_agents) {
    console.log(`    ${icono(v.status)} ${String(v.coverage_pct).padStart(3)}%  ${v.es.padEnd(24)} ${C.dim}${v.status}${C.r}`);
  }

  console.log(`\n  ${C.b}Cribadores${C.r}`);
  for (const c of res.cribadores) {
    console.log(`    ${c.pasa ? `${C.v}✓${C.r}` : `${C.x}✕${C.r}`} ${c.slug.padEnd(20)} ${C.dim}${c.motivo}${C.r}`);
  }

  if (!res.guardrail.ok) {
    console.log(`\n  ${C.x}${C.b}GUARDRAIL BLOQUEA${C.r}`);
    for (const b of res.guardrail.bloqueos) console.log(`    ${C.x}✕${C.r} ${b.regla}: ${b.detalle}`);
  }

  console.log(`\n  ${C.b}Síntesis${C.r} ${C.dim}(${res.synthesis.source}/${res.synthesis.model})${C.r}`);
  console.log(`    ${res.synthesis.text}`);
  console.log(`\n  ${C.dim}auditoría: ${res.audit.length} eventos, cadena ${res.audit_ok.ok ? 'íntegra' : 'ROTA'}${C.r}`);
}

async function cmdCorrer(fichero) {
  const ruta = path.resolve(fichero);
  if (!fs.existsSync(ruta)) return console.error(`No existe ${ruta}`);
  const lote = JSON.parse(fs.readFileSync(ruta, 'utf8'));
  const ops = Array.isArray(lote) ? lote : lote.oportunidades || [];

  const dem = await crm.demandasVivas();
  if (dem.status !== 'ok') console.log(`${C.dim}Demandas de cartera: ${dem.status} — ${dem.nota}${C.r}`);

  const previosPorId = (lote.historico || []).reduce((a, h) => {
    (a[h.id] ||= []).push(h); return a;
  }, {});

  const resultados = [];
  for (const op of ops) {
    resultados.push(await harness.correr(op, { previos: previosPorId[op.id] || [], demandas: dem.demandas }));
  }
  resultados.sort((a, b) => (a.enruta !== b.enruta ? (a.enruta ? -1 : 1)
    : (b.score_global.score ?? -1) - (a.score_global.score ?? -1)));

  resultados.forEach(pinta);

  const n = resultados.filter((r) => r.enruta).length;
  console.log(`\n${C.b}${n}/${resultados.length}${C.r} oportunidad(es) pasan a un agente humano.\n`);
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  switch (cmd) {
    case 'fuentes': return cmdFuentes();
    case 'portales': return cmdPortales();
    case 'rastrear': return cmdRastrear(args);
    case 'oportunidades': return cmdOportunidades(args);
    case 'exportar': return cmdExportar(args);
    case 'ingerir': return cmdIngerir(args);
    case 'catastro': return cmdCatastro(args);
    case 'correr': return cmdCorrer(args[0]);
    case 'demo': return cmdCorrer(path.join(__dirname, 'ejemplos', 'lote-demo.json'));
    default:
      console.log(`
${C.b}Harness del superagente inmobiliario${C.r}

  node cli.js fuentes                estado real de cada fuente
  node cli.js portales               qué declara cada portal sobre el rastreo
  node cli.js oportunidades [%]      QUÉ PIDEN vs QUÉ VALE, ordenado (por defecto 7%)
  node cli.js rastrear [n]           rastrea los listados y pasa n por el harness
  node cli.js ingerir <json>         suma anuncios capturados a mano (p. ej. Milanuncios desde Chrome)
  node cli.js catastro VALENCIA VALENCIA CL COLON 1
  node cli.js correr <lote.json>     harness sobre oportunidades reales
  node cli.js demo                   harness sobre el lote de ejemplo
`);
  }
}

main().catch((e) => { console.error(`${C.x}Error:${C.r}`, e); process.exit(1); });
