/*
 * telefonista.js — Recepcionista IA integrada en la plataforma Mediterra IA.
 *  - Consulta al Catastro (servicios web libres, sin clave).
 *  - Webhook de la plataforma de voz Vapi (/api/vapi/tools).
 *  - Recados: se guardan como actividad (type 'recado') y se ven en el panel.
 * CommonJS, sin dependencias externas (usa fetch global de Node 20+).
 * Fuente Catastro: https://www.catastro.hacienda.gob.es/ws/Webservices_Libres.pdf
 */
const { AGENTS } = require('./seed');

const CATASTRO_BASE =
  process.env.CATASTRO_BASE_URL ||
  'https://ovc.catastro.meh.es/ovcservweb/OVCSWLocalizacionRC';

/* ============ Catastro ============ */
async function catGet(path, params) {
  const url = new URL(CATASTRO_BASE + path);
  for (const [k, v] of Object.entries(params)) if (v != null && v !== '') url.searchParams.set(k, v);
  // El Catastro es intermitente (a veces 500/timeout): reintentamos 2 veces.
  let ultimoError;
  for (let intento = 0; intento < 3; intento++) {
    try {
      const res = await fetch(url, { headers: { Accept: 'application/xml' }, signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error('Catastro HTTP ' + res.status);
      return await res.text();
    } catch (e) {
      ultimoError = e;
      if (intento < 2) await new Promise((r) => setTimeout(r, 500 * (intento + 1)));
    }
  }
  throw ultimoError;
}
const tag = (xml, n) => { const m = xml.match(new RegExp('<' + n + '>([\\s\\S]*?)</' + n + '>', 'i')); return m ? m[1].trim() : null; };
const blocks = (xml, n) => [...xml.matchAll(new RegExp('<' + n + '>([\\s\\S]*?)</' + n + '>', 'gi'))].map((m) => m[1]);
const errCat = (xml) => tag(xml, 'des');
const rcCompleta = (b) => ['pc1', 'pc2', 'car', 'cc1', 'cc2'].map((t) => tag(b, t) || '').join('');
function dirDeBloque(b) {
  const calle = [tag(b, 'tv'), tag(b, 'nv'), tag(b, 'pnp')].filter(Boolean).join(' ');
  const interior = [tag(b, 'es') && 'Es:' + tag(b, 'es'), tag(b, 'pt') && 'Pl:' + tag(b, 'pt'), tag(b, 'pu') && 'Pt:' + tag(b, 'pu')].filter(Boolean).join(' ');
  return [calle, interior, tag(b, 'dp'), tag(b, 'nm') && '(' + tag(b, 'nm') + ')'].filter(Boolean).join(' ').trim();
}

async function catastroPorReferencia({ provincia = '', municipio = '', rc }) {
  if (!rc) throw new Error('Falta la referencia catastral (rc).');
  const xml = await catGet('/OVCCallejero.asmx/Consulta_DNPRC', { Provincia: provincia, Municipio: municipio, RC: rc });
  const err = errCat(xml); if (err) return { ok: false, error: err };
  if (/<bico>/i.test(xml)) {
    return { ok: true, informe: {
      tipo: 'inmueble', referenciaCatastral: rc,
      localizacion: tag(xml, 'ldt'), uso: tag(xml, 'luso'),
      superficieConstruidaM2: tag(xml, 'sfc'), antiguedad: tag(xml, 'ant'),
      provincia: tag(xml, 'np'), municipio: tag(xml, 'nm'),
    } };
  }
  const unidades = blocks(xml, 'rcdnp').map((b) => ({ referenciaCatastral: rcCompleta(b), direccion: dirDeBloque(b) }));
  return { ok: true, informe: { tipo: 'parcela', referenciaCatastral: rc, numInmuebles: unidades.length, unidades } };
}
async function catastroPorCoordenadas({ lat, lon, srs = 'EPSG:4326' }) {
  if (lat == null || lon == null) throw new Error('Faltan coordenadas (lat, lon).');
  const xml = await catGet('/OVCCoordenadas.asmx/Consulta_RCCOOR', { SRS: srs, Coordenada_X: lon, Coordenada_Y: lat });
  const err = errCat(xml); if (err) return { ok: false, error: err };
  const pc1 = tag(xml, 'pc1'), pc2 = tag(xml, 'pc2');
  return { ok: true, rc: pc1 && pc2 ? pc1 + pc2 : null, direccion: tag(xml, 'ldt') };
}
async function catastroPorDireccion({ provincia, municipio, sigla, calle, numero }) {
  const xml = await catGet('/OVCCallejero.asmx/Consulta_DNPLOC', { Provincia: provincia, Municipio: municipio, Sigla: sigla, Calle: calle, Numero: numero });
  const err = errCat(xml); if (err) return { ok: false, error: err };
  return { ok: true, localizacion: tag(xml, 'ldt') };
}

/* ============ Enrutado de llamadas (reutiliza AGENTS) ============ */
// El primer agente hace de dirección si no hay uno marcado con rol 'directora'.
function directora() { return AGENTS.find((a) => a.role === 'directora') || AGENTS[0]; }
let _idx = -1;
function siguienteAgente() { if (!AGENTS.length) return null; _idx = (_idx + 1) % AGENTS.length; return AGENTS[_idx]; }
function buscarAgente(nombre) {
  if (!nombre) return null;
  const q = String(nombre).toLowerCase();
  return AGENTS.find((a) => (a.name || '').toLowerCase().includes(q)) || null;
}
function decidirDestino({ pideDirectora, agenteSolicitado } = {}) {
  if (pideDirectora) return { tipo: 'directora', ...directora() };
  const ag = buscarAgente(agenteSolicitado);
  if (ag) return { tipo: 'agente', ...ag };
  const r = siguienteAgente();
  return r ? { tipo: 'agente', ...r } : null;
}

/* ============ Transferencia en vivo (Vapi Live Call Control) ============ */
async function transferir(controlUrl, destino, content) {
  const numero = destino && (destino.telefono || destino.phone);
  if (!controlUrl || !numero) return false;
  try {
    const res = await fetch(controlUrl, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'transfer', destination: { type: 'number', number: numero }, content }),
      signal: AbortSignal.timeout(6000),
    });
    return res.ok;
  } catch { return false; }
}

/* ============ Webhook de Vapi ============ */
const oneLine = (s) => String(s).replace(/\s*\n\s*/g, ' ').trim();

async function resumenCatastro(args) {
  let r;
  if (args.rc) r = await catastroPorReferencia(args);
  else if (args.lat != null && args.lon != null) r = await catastroPorCoordenadas(args);
  else if (args.calle) r = await catastroPorDireccion(args);
  else return 'Para consultar el Catastro necesito la referencia, coordenadas o la dirección.';
  if (!r.ok) return 'No he podido localizar ese inmueble en el Catastro: ' + (r.error || 'sin datos') + '.';
  if (r.informe && r.informe.tipo === 'inmueble') {
    const i = r.informe;
    return `Según el Catastro: ${i.localizacion}. Uso ${i.uso || 'no especificado'}, ${i.superficieConstruidaM2 || '?'} metros cuadrados construidos, año ${i.antiguedad || 'desconocido'}.`;
  }
  if (r.informe && r.informe.tipo === 'parcela') return `Esa referencia es una finca con ${r.informe.numInmuebles} inmuebles. ¿Le indico alguno en concreto?`;
  if (r.rc) return `He localizado la referencia catastral ${r.rc}, en ${r.direccion}.`;
  return 'He consultado el Catastro pero no obtengo un resultado claro.';
}

// db: capa de datos de la plataforma (para guardar el recado como actividad).
async function manejarVapi(body, db) {
  const msg = (body && body.message) || {};
  const controlUrl = msg.call && msg.call.monitor && msg.call.monitor.controlUrl;
  const lista = msg.toolCallList || [];
  const results = await Promise.all(lista.map(async (call) => {
    const a = call.arguments || {};
    try {
      let result;
      if (call.name === 'consultar_catastro') {
        result = await resumenCatastro(a);
      } else if (call.name === 'enrutar_llamada') {
        const destino = decidirDestino(a);
        if (destino) {
          const frase = `Le paso con ${destino.name}, un momento por favor.`;
          const ok = await transferir(controlUrl, destino, frase);
          result = ok ? frase : `Ahora mismo no puedo pasarle la llamada con ${destino.name}. Le tomo el recado y le devolvemos la llamada.`;
        } else {
          result = 'Ahora mismo no hay nadie disponible. ¿Me deja su nombre, teléfono y el motivo?';
        }
      } else if (call.name === 'tomar_recado') {
        const out = await guardarRecado(db, a);
        result = `Recado tomado${out.destino ? ' para ' + out.destino : ''}. Le devolveremos la llamada. ¿Algo más?`;
      } else {
        result = 'Herramienta desconocida: ' + call.name;
      }
      return { toolCallId: call.id, result: oneLine(result) };
    } catch (e) {
      return { toolCallId: call.id, result: 'Ha habido un problema técnico procesando la petición.' };
    }
  }));
  return { results };
}

/* ============ Recados (persisten como actividad) ============ */
async function guardarRecado(db, { nombreLlamante, telefonoLlamante, motivo, agenteSolicitado, pideDirectora } = {}) {
  const destino = decidirDestino({ agenteSolicitado, pideDirectora });
  const msg = `Recado de ${nombreLlamante || 'cliente sin identificar'} (${telefonoLlamante || 'sin teléfono'}): ${motivo || 'sin motivo'}` + (destino ? ` → ${destino.name}` : '');
  await db.logActivity({ type: 'recado', entity: 'telefonista', message: msg, meta: { nombreLlamante, telefonoLlamante, motivo, destino: destino && destino.name } });
  return { ok: true, destino: destino && destino.name };
}
async function listarRecados(db) {
  const acts = await db.listActivities();
  return acts.filter((x) => x.type === 'recado');
}

module.exports = {
  catastroPorReferencia, catastroPorCoordenadas, catastroPorDireccion,
  manejarVapi, guardarRecado, listarRecados,
};
