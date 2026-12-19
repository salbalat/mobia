/*
 * Prueba de historial.js con barridos INVENTADOS de resultado conocido (no toca ~/scouting-barridos).
 *   node probar-historial.js      (desde 10_SuperAgente-Scouting)
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mia-hist-'));
process.env.SCOUT_BARRIDOS_DIR = dir;
const { historial, repetidos, generar } = require('./historial');
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) process.exitCode = 1; };

const o = (url, precio, extra = {}) => ({ url, precio_pedido: precio, zona: 'Russafa', m2: 90, habitaciones: 3, portal: 'pisos.com', anunciante: 'agencia', ...extra });
const d1 = { generado: '2026-09-24T07:00:00Z', oportunidades: [o('A', 300000), o('B', 200000, { m2: 60 })] };
const d2 = { generado: '2026-10-04T07:00:00Z', oportunidades: [o('A', 300000), o('B', 210000, { m2: 60 })] };
const d3 = { generado: '2026-10-07T07:00:00Z', oportunidades: [
  o('A', 285000), o('B', 210000, { m2: 60 }), o('C', 150000, { m2: 50 }),
  o('D', 250000, { zona: 'El Carmen', m2: 80, portal: 'fotocasa', anunciante: 'particular' }), o('E', 253000, { zona: 'el carmen', m2: 81, portal: 'habitaclia' }),
  o('F', 250000, { zona: 'Benimaclet', m2: 80 }), o('G', 270000, { zona: 'Benimaclet', m2: 80 }),
  o('H', 180000, { zona: 'Patraix', m2: 70, habitaciones: null }), o('I', 180000, { zona: 'Patraix', m2: 70, habitaciones: 2 }),
  o('J', 400000, { zona: null, m2: 84, direccion: 'Piso en venta en Jesús' }), o('K', 400000, { zona: null, m2: 84, direccion: 'Piso en venta en Malilla' }),
  o('L', 280000, { zona: '', m2: 95, habitaciones: 2, portal: 'wallapop', direccion: 'Ático en venta en Barrio de la Luz en Xirivella' }), o('M', 280000, { zona: '', m2: 95, habitaciones: 2, portal: 'wallapop', direccion: 'Ático en venta en Barrio de la Luz en Xirivella' }),
  o('N', 300000, { zona: null, m2: 60, direccion: null }), o('P', 300000, { zona: null, m2: 60, direccion: null }),
] };

const h = historial([d1, d2, d3], d3);
ok(h.A.cambio_eur === -15000 && h.A.cambio_pct === -5 && h.A.desde_precio === d1.generado, `A ha bajado 15.000 € (−5 %) desde el 24-09 (${h.A.cambio_eur}, ${h.A.cambio_pct} %)`);
ok(h.A.primera_vez === d1.generado && h.A.veces === 3, 'A: visto desde el primer barrido, en los 3');
ok(h.B.cambio_eur === 10000 && h.B.cambio_pct === 5, 'B ha subido 10.000 € (+5 %)');
ok(h.B.precios.length === 2, 'B: solo se guardan los cambios de precio (200.000 → 210.000), no cada barrido');
ok(h.C.cambio_eur === 0 && h.C.primera_vez === d3.generado && h.C.desde_precio === null, 'C: nuevo hoy, sin cambio de precio');

const r = repetidos(d3);
ok(r.D && r.D[0].url === 'E' && r.E && r.E[0].url === 'D', 'D (fotocasa) y E (habitaclia): posible repetido (misma zona escrita distinto, 80/81 m², precio 1,2 % distinto)');
ok(!r.F && !r.G, 'F y G: mismos metros pero precio 8 % distinto → NO se marcan');
ok(!r.H && !r.I, 'H e I: distinto número de habitaciones → NO se marcan');
ok(!r.J && !r.K, 'J y K: sin zona y con títulos distintos → NO se marcan');
ok(r.L && r.L[0].url === 'M' && r.M, 'L y M: sin zona pero mismo título, metros y precio → posible repetido');
ok(!r.N && !r.P, 'N y P: sin zona ni título → NO se comparan');
ok(!r.A && !r.B && !r.C, 'el resto, sin repetidos');

fs.writeFileSync(path.join(dir, 'oportunidades-2026-09-24.backup.json'), JSON.stringify(d1));
fs.writeFileSync(path.join(dir, 'oportunidades-2026-10-04.json'), JSON.stringify(d2));
fs.writeFileSync(path.join(dir, 'oportunidades-2026-10-07.json'), JSON.stringify(d3));
fs.writeFileSync(path.join(dir, 'actual.json'), JSON.stringify(d3));
fs.writeFileSync(path.join(dir, 'nuevos-actual.json'), '{}');
const g = generar(dir);
const f = JSON.parse(fs.readFileSync(path.join(dir, 'historial-actual.json'), 'utf8'));
ok(g.barridos === 3 && g.bajan === 1 && g.suben === 1 && g.con_repetido === 4, `generar(): ${g.barridos} barridos (incluida la copia .backup), ${g.bajan} baja, ${g.suben} sube, ${g.con_repetido} con repetido`);
ok(f.barrido_generado === d3.generado && Object.keys(f.por_url).length === 15, 'historial-actual.json corresponde al barrido actual y cubre sus 15 anuncios');

fs.rmSync(dir, { recursive: true, force: true });
console.log(process.exitCode ? '\nHAY FALLOS' : '\nTODO OK');
