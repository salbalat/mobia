/*
 * Vigilante del scouting: SOLO en el servidor (lo arranca arrancar-en-servidor.mjs).
 *
 * 18-12-2026, Salvador: «que el scouting se haga en cualquier momento». La app (también la de
 * Vercel) deja una petición con «Rastrear ahora»; este vigilante la mira cada 2 minutos y, si
 * no hay otro barrido en marcha, lanza el de siempre (10_SuperAgente-Scouting/alertas-diarias.js
 * --a-peticion: mismo ritmo, robots.txt, sin correo). El barrido sube el resultado a la nube.
 *
 * Al arrancar, si la nube aún no tiene la lista de ciudades o el último barrido y aquí sí están
 * en ficheros, los sube una vez, para que Vercel no salga vacío.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const almacen = require('./scouting-almacen');

const BARRIDO = path.join(__dirname, '..', '..', '10_SuperAgente-Scouting', 'alertas-diarias.js');
const CADA_MS = Number(process.env.SCOUT_VIGILAR_MS || 120000);
let hijo = null;

const vivo = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const leerFichero = (nombre) => { try { return JSON.parse(fs.readFileSync(almacen.FICHEROS[nombre](), 'utf8')); } catch { return null; } };

/** Sube a la nube lo que falte allí y sí haya en ficheros (solo con la nube configurada). */
async function sembrar() {
  if (almacen.backend() !== 'nube-ue') return [];
  const subidos = [];
  for (const n of ['ciudades', 'actual', 'nuevos', 'historial']) {
    if (await almacen.leer(n)) continue;
    const local = leerFichero(n);
    if (local) { await almacen.guardar(n, local); subidos.push(n); }
  }
  return subidos;
}

/** Una vuelta: ¿hay petición sin atender y nada en marcha? Entonces barrer. */
async function vuelta({ lanzar = lanzarBarrido } = {}) {
  if (hijo) return 'en_marcha';
  const [p, e] = await Promise.all([almacen.leer('peticion'), almacen.leer('estado')]);
  if (!p || !p.pedido || p.pedido === e?.peticion_atendida) return 'nada';
  if (e?.en_marcha && e.pid && vivo(e.pid)) return 'en_marcha';
  lanzar(p.pedido);
  return 'lanzado';
}

function lanzarBarrido(pedido) {
  hijo = spawn(process.execPath, [BARRIDO, '--a-peticion', pedido], {
    cwd: path.dirname(BARRIDO), stdio: 'inherit',
    env: { ...process.env, SCOUT_PAGINAS: process.env.SCOUT_PAGINAS || '10', SCOUT_TODOS: process.env.SCOUT_TODOS || '1' },
  });
  console.log(`Scouting: barrido pedido el ${pedido} → en marcha (pid ${hijo.pid}).`);
  hijo.on('exit', (code) => { console.log(`Scouting: barrido terminado (código ${code}).`); hijo = null; });
}

function arrancar() {
  sembrar().then((s) => s.length && console.log('Scouting: subido a la nube ' + s.join(', ')))
    .catch((e) => console.error('Scouting: no se pudo sembrar la nube:', e.message));
  const t = setInterval(() => vuelta().catch((e) => console.error('Scouting vigilante:', e.message)), CADA_MS);
  t.unref();
  console.log(`Scouting: vigilante de «Rastrear ahora» cada ${Math.round(CADA_MS / 1000)} s (${almacen.backend()}).`);
}

module.exports = { arrancar, vuelta, sembrar };
