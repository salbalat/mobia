#!/usr/bin/env node
/*
 * Publica en Vercel el barrido de Scouting de esta mañana (27-12-2026, con el OK de Salvador).
 *
 *   node publicar-en-vercel.mjs            sube los anuncios y las ciudades de hoy
 *   node publicar-en-vercel.mjs --codigo   además renueva el código con lo confirmado en git (HEAD)
 *   node publicar-en-vercel.mjs --probar   solo comprueba; no sube nada
 *
 * Lo lanza scouting-vercel.service cuando scouting-diario.service acaba bien. El código que se
 * publica es el del paquete (PAQUETE), no el de la carpeta de trabajo: así un cambio a medias
 * nunca sale solo por la mañana. Si una comprobación falla, Vercel se queda con lo que tenía.
 */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BARRIDOS = process.env.SCOUT_BARRIDOS_DIR || path.join(os.homedir(), 'scouting-barridos');
const BASE = process.env.MIA_VERCEL_DIR || path.join(os.homedir(), 'datos', 'mobia-vercel');
const PAQUETE = path.join(BASE, 'paquete');
const URL_APP = 'https://mediterra-app.vercel.app';
const FICHEROS = { 'oportunidades.json': 'actual.json', 'ciudades.json': 'ciudades.json',
  'nuevos-actual.json': 'nuevos-actual.json', 'historial-actual.json': 'historial-actual.json' }; // los motivos del Radar
const arg = (a) => process.argv.includes(a);

const leer = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const dia = (d) => new Date(d).toLocaleDateString('sv-SE');
const enPaquete = (n) => path.join(PAQUETE, 'data', n);

function apuntar(ok, nota, extra = {}) {
  fs.mkdirSync(BASE, { recursive: true });
  fs.writeFileSync(path.join(BASE, 'ultimo.json'), JSON.stringify({ cuando: new Date().toISOString(), ok, nota, ...extra }, null, 1));
  console.log((ok ? 'OK · ' : 'NO PUBLICADO · ') + nota);
}

/** Lanza con el motivo si el barrido no es de fiar. */
function comprobar(hoy, ciudades, anterior) {
  const n = Array.isArray(hoy.oportunidades) ? hoy.oportunidades.length : 0;
  if (!n) throw new Error('el barrido no trae anuncios');
  if (dia(hoy.generado) !== dia(Date.now())) throw new Error(`el barrido no es de hoy (${hoy.generado})`);
  const { porIne } = require(path.join(APP, 'src', 'municipios.js'));
  const nombres = (ciudades.ciudades || []).map((i) => { const c = porIne(i); return c && (c.castellano || c.nombre); });
  if (!nombres.length || nombres.some((x) => !x)) throw new Error('la lista de ciudades no es válida');
  const faltan = nombres.filter((c) => !hoy.oportunidades.some((o) => o.ciudad === c));
  if (faltan.length) throw new Error('sin anuncios de: ' + faltan.join(', '));
  const antes = anterior?.oportunidades?.length || 0;
  if (n < antes / 2) throw new Error(`solo ${n} anuncios; el anterior traía ${antes}`);
  return { n, nombres };
}

/** Código del paquete = lo confirmado en git, sin los datos ni nada que esté fuera de git. */
function renovarCodigo() {
  const nuevo = PAQUETE + '.nuevo-' + Date.now();
  fs.mkdirSync(nuevo, { recursive: true });
  const raiz = execFileSync('git', ['-C', APP, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  const tar = execFileSync('git', ['-C', raiz, 'archive', 'HEAD:' + path.relative(raiz, fs.realpathSync(APP))], { maxBuffer: 200e6 });
  execFileSync('tar', ['-x', '-C', nuevo], { input: tar });
  fs.cpSync(path.join(PAQUETE, '.vercel'), path.join(nuevo, '.vercel'), { recursive: true });
  for (const n of Object.keys(FICHEROS)) if (fs.existsSync(enPaquete(n))) fs.copyFileSync(enPaquete(n), path.join(nuevo, 'data', n));
  const viejo = path.join(BASE, 'paquete-anterior-' + Date.now());
  fs.renameSync(PAQUETE, viejo);
  fs.renameSync(nuevo, PAQUETE);
}

/** Entra como una persona y mira que Vercel enseña este barrido. */
async function verEnVercel(generado, n, nombres, conMotivo) {
  const { clave } = await import(path.join(os.homedir(), '.config', 'claves', 'lib', 'claves.mjs'));
  const password = String(clave('propio/casasdelmediterraneo/vero_clave')).trim();
  const r = await fetch(URL_APP + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'vero', password }) });
  if (!r.ok) throw new Error('subido, pero la entrada responde ' + r.status);
  const cookie = r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  const ver = async (ruta) => (await fetch(URL_APP + ruta, { headers: { cookie } })).json();
  const s = await ver('/api/scouting');
  const c = await ver('/api/scouting/ciudades');
  const radar = await ver('/api/radar');
  if (s.generado !== generado || s.total !== n) throw new Error(`subido, pero Vercel enseña ${s.total} anuncios de ${s.generado}`);
  const vistas = (c.ciudades || []).map((x) => x.castellano || x.nombre);
  if (vistas.join() !== nombres.join()) throw new Error('subido, pero Vercel enseña las ciudades ' + vistas.join(', '));
  if (radar.data?.length !== conMotivo) throw new Error(`subido, pero el Radar de Vercel enseña ${radar.data?.length} particulares y aquí salen ${conMotivo}`);
}

async function main() {
  const hoy = leer(path.join(BARRIDOS, 'actual.json'));
  const anterior = fs.existsSync(enPaquete('oportunidades.json')) ? leer(enPaquete('oportunidades.json')) : null;
  const { n, nombres } = comprobar(hoy, leer(path.join(BARRIDOS, 'ciudades.json')), anterior);
  const resumen = `${n} anuncios de ${nombres.join(', ')} (${hoy.generado})`;
  if (arg('--probar')) { console.log('Se podría publicar: ' + resumen); return; }

  if (arg('--codigo')) renovarCodigo();
  const previos = {};
  for (const [destino, origen] of Object.entries(FICHEROS)) {
    previos[destino] = fs.existsSync(enPaquete(destino)) ? fs.readFileSync(enPaquete(destino)) : null;
    fs.copyFileSync(path.join(BARRIDOS, origen), enPaquete(destino));
  }
  try {
    execFileSync(path.join(os.homedir(), '.local', 'bin', 'vercel'), ['--prod', '--yes', '--archive=tgz'], { cwd: PAQUETE, stdio: ['ignore', 'pipe', 'pipe'], timeout: 600000 });
  } catch (e) {
    for (const [d, b] of Object.entries(previos)) if (b) fs.writeFileSync(enPaquete(d), b);
    throw new Error('Vercel no aceptó la subida: ' + String(e.stderr || e.message).trim().split('\n').slice(-2).join(' ').slice(0, 300));
  }
  // El Radar de Vercel tiene que dar lo mismo que el código del paquete con los datos que se acaban de subir.
  for (const [v, f] of [['SCOUTING_JSON', 'oportunidades.json'], ['SCOUTING_NUEVOS_JSON', 'nuevos-actual.json'], ['SCOUTING_HISTORIAL_JSON', 'historial-actual.json']]) process.env[v] = enPaquete(f);
  const conMotivo = require(path.join(PAQUETE, 'src', 'radar.js')).listar().data.length;
  // Vercel tarda un poco en pasar a la versión nueva (visto el 27-12): se mira cada 10 s, hasta 3 minutos.
  for (const fin = Date.now() + 180000; ;) {
    try { await verEnVercel(hoy.generado, n, nombres, conMotivo); break; } catch (e) {
      if (Date.now() > fin) throw e;
      await new Promise((r) => setTimeout(r, 10000));
    }
  }
  apuntar(true, `Vercel enseña ${resumen}; ${conMotivo} particulares en el Radar`, { anuncios: n, generado: hoy.generado });
}

main().catch((e) => {
  if (arg('--probar')) console.log('NO se publicaría: ' + e.message); else apuntar(false, e.message);
  process.exit(1);
});
