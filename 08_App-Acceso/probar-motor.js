/*
 * Pruebas del puente al motor inmobiliario común (src/motor-inmobiliario.js), con un motor DE MENTIRA.
 * No toca el motor real ni la red. Comprueba: dirección con referencias + comparación, dirección no
 * encontrada (cae al municipio), variable ausente (no se llama a nada), caída/tiempo agotado y caché de zona.
 *   node probar-motor.js
 */
const http = require('node:http');
const assert = require('node:assert');
const motor = require('./src/motor-inmobiliario');

let ok = 0, fail = 0;
const check = (nombre, cond) => { if (cond) { ok++; console.log('  OK  ' + nombre); } else { fail++; console.log('FALLA ' + nombre); } };

// --- JSON real capturado el 24-10-2026 (recortado) ---
const VALORAR = {
  pais: 'ES',
  direccion: { etiqueta: 'CALLE CUBA 20, València, 46006 (València/Valencia)', codigo_municipio: '46250' },
  tipo: 'piso', m2: 90, valor_estimado: null,
  motivo_sin_cifra: 'España: sin ventas sueltas abiertas, solo referencias oficiales por zona',
  referencias: [
    { fuente: 'mivau_municipios', ambito: 'municipio (Valencia)', que_es: 'valor tasado medio de vivienda libre del municipio', periodo: '2026-T2', eur_m2: 2972.8, valor: 268000, tasaciones: 2735 },
    { fuente: 'mivau_valor_tasado', ambito: 'provincia (Valencia/València)', que_es: 'valor tasado medio de vivienda libre de la provincia', periodo: '2026-T2', eur_m2: 1980.1, valor: 178000 },
    { fuente: 'registradores', ambito: 'provincia (Valencia / València)', que_es: 'precio medio de las compraventas', periodo: '2026-T2', eur_m2: 1788.0, valor: 161000, compraventas: 40766 },
  ],
  confianza: { nivel: 'baja', motivo: 'media de todo el municipio; no tiene en cuenta el barrio ni el estado de la vivienda' },
  comparacion_con_anunciado: [
    { fuente: 'mivau_municipios', diferencia_pct: 11.9 },
    { fuente: 'mivau_valor_tasado', diferencia_pct: 68.5 },
    { fuente: 'registradores', diferencia_pct: 86.3 },
  ],
  fuentes: {
    mivau_municipios: { titulo: 'Ministerio de Vivienda y Agenda Urbana — Valor tasado de vivienda libre (€/m²), municipios de más de 25.000 habitantes', descargado: '2026-10-19 06:00' },
    mivau_valor_tasado: { titulo: 'Ministerio de Vivienda y Agenda Urbana — Valor tasado medio (€/m²), por provincia', descargado: '2026-10-19 06:00' },
    registradores: { titulo: 'Colegio de Registradores — Compraventas de vivienda: precio medio €/m²', descargado: '2026-10-19 06:00' },
  },
};
const ZONA = {
  nivel: 'municipio', codigo: '46250', nombre: 'Valencia',
  valor_tasado_eur_m2: { eur_m2: 2972.8, periodo: '2026-T2', tasaciones: 2735 },
  fuentes: { mivau_municipios: { titulo: 'Ministerio de Vivienda — municipios', descargado: '2026-10-19 06:00' } },
};

function levantar(handler) {
  return new Promise((resolve) => {
    const srv = http.createServer(handler);
    srv.listen(0, '127.0.0.1', () => resolve({ srv, url: 'http://127.0.0.1:' + srv.address().port }));
  });
}
const cerrar = (s) => new Promise((r) => s.close(r));

(async () => {
  console.log('Pruebas del motor inmobiliario (motor de mentira):');

  // 1) Dirección con referencias + comparación
  {
    const { srv, url } = await levantar((req, res) => {
      if (req.url.startsWith('/v1/valorar')) { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(VALORAR)); }
      else { res.writeHead(404); res.end('{}'); }
    });
    const d = await motor.referenciaOficial({ calle: 'Carrer de Cuba', num: 20, m2: 90, precio: 300000 }, { baseUrl: url });
    check('1 disponible y ok', d.disponible && d.ok);
    check('1 España no da cifra (valor_estimado null + motivo)', d.valor_estimado === null && !!d.motivo_sin_cifra);
    check('1 tres referencias', d.referencias.length === 3);
    check('1 primera referencia es el municipio con su €/m²', d.referencias[0].ambito.includes('municipio') && d.referencias[0].eur_m2 === 2972.8);
    check('1 cada referencia lleva su diferencia con el anunciado (sin promediar)', d.referencias[0].diferencia_pct === 11.9 && d.referencias[2].diferencia_pct === 86.3);
    check('1 lleva título de fuente y fecha', d.referencias[0].fuente.includes('Ministerio') && d.referencias[0].descargado === '2026-10-19 06:00');
    check('1 confianza baja', d.confianza && d.confianza.nivel === 'baja');
    check('1 etiqueta de dirección del motor', d.direccion && d.direccion.includes('CUBA'));
    await cerrar(srv);
  }

  // 2) Dirección no encontrada (404) -> cae al municipio
  motor._zonaCache.clear();
  {
    const { srv, url } = await levantar((req, res) => {
      if (req.url.startsWith('/v1/valorar')) { res.writeHead(404, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ detail: 'dirección no encontrada' })); }
      else if (req.url.startsWith('/v1/zona')) { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(ZONA)); }
      else { res.writeHead(404); res.end('{}'); }
    });
    const d = await motor.referenciaOficial({ calle: 'Calle Inexistente', num: 1, m2: 100, precio: 300000 }, { baseUrl: url });
    check('2 ok por el municipio', d.ok && d.ambito_fallback);
    check('2 una sola referencia (municipio)', d.referencias.length === 1 && d.referencias[0].ambito.includes('municipio'));
    check('2 valor calculado para los m² (2972.8 x 100)', d.referencias[0].valor === Math.round(2972.8 * 100));
    check('2 sin cifra de tasación de la vivienda', d.valor_estimado === null && !!d.motivo_sin_cifra);
    await cerrar(srv);
  }

  // 3) Sin variable / sin baseUrl -> no se llama a nada
  {
    const prev = process.env.MOTOR_INMOBILIARIO_URL;
    delete process.env.MOTOR_INMOBILIARIO_URL;
    const d = await motor.referenciaOficial({ calle: 'Carrer de Cuba', num: 20, m2: 90 }, {});
    check('3 disponible = false cuando no hay URL', d.disponible === false);
    if (prev) process.env.MOTOR_INMOBILIARIO_URL = prev;
  }

  // 4) El motor no contesta a tiempo -> error, nunca una cifra inventada
  {
    const { srv, url } = await levantar(() => { /* nunca responde */ });
    const d = await motor.referenciaOficial({ calle: 'Carrer de Cuba', num: 20, m2: 90 }, { baseUrl: url, timeoutMs: 200 });
    check('4 disponible pero con error no_contesto', d.disponible && d.ok === false && d.error === 'no_contesto');
    check('4 sin referencias', d.referencias.length === 0);
    await cerrar(srv);
  }

  // 5) Caché de zona: dos consultas al municipio = una sola llamada al motor
  motor._zonaCache.clear();
  {
    let zonaHits = 0;
    const { srv, url } = await levantar((req, res) => {
      if (req.url.startsWith('/v1/zona')) { zonaHits++; res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(ZONA)); }
      else { res.writeHead(404); res.end('{}'); }
    });
    await motor.referenciaOficial({ m2: 80, precio: 200000 }, { baseUrl: url }); // sin calle -> zona
    await motor.referenciaOficial({ m2: 95, precio: 250000 }, { baseUrl: url }); // sin calle -> zona (cacheada)
    check('5 la zona se pide una sola vez (caché)', zonaHits === 1);
    await cerrar(srv);
  }

  console.log(`\nResultado: ${ok} OK · ${fail} fallan`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
