/*
 * Fuente: Sede Electrónica del Catastro — servicios web LIBRES (gratuitos, sin registro).
 * Doc oficial: https://www.catastro.hacienda.gob.es/ws/Webservices_Libres.pdf
 *
 * Es la única fuente del harness que funciona hoy sin credenciales de nadie.
 * Probada el 2026-09-20 desde el servidor: CL COLON 1, VALENCIA → 147 inmuebles.
 *
 * Nos da lo que el anuncio no dice o miente: superficie construida real, año de
 * construcción y uso catastral. La discrepancia entre los m² anunciados y los del
 * Catastro es en sí misma una señal (ver subagentes).
 */
const BASE = 'https://ovc.catastro.meh.es';
const DNPLOC = `${BASE}/OVCServWeb/OVCWcfCallejero/COVCCallejero.svc/json/Consulta_DNPLOC`;
const RCCOOR = `${BASE}/ovcservweb/ovcswlocalizacionrc/ovccoordenadas.asmx/Consulta_RCCOOR`;

const TIMEOUT_MS = Number(process.env.CATASTRO_TIMEOUT_MS || 20000);

async function get(url) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Catastro ${res.status}`);
  return res.json();
}

/** Referencia catastral completa a partir del bloque `rc` que devuelve el servicio. */
const refCompleta = (rc) =>
  rc ? `${rc.pc1 || ''}${rc.pc2 || ''}${rc.car || ''}${rc.cc1 || ''}${rc.cc2 || ''}` : null;

/**
 * Normaliza un inmueble del Catastro a la forma que consume el harness.
 * Acepta las dos formas que devuelve el servicio: el item de `lrcdnp.rcdnp`
 * (varios inmuebles, `rc` en la raíz) y el de `bico.bi` (un único inmueble,
 * `rc` colgando de `idbi`).
 */
function normalizar(item) {
  const dir = item?.dt?.locs?.lous?.lourb?.dir || {};
  const loint = item?.dt?.locs?.lous?.lourb?.loint || {};
  const debi = item?.debi || {};
  const sfc = Number(debi.sfc);
  const ant = Number(debi.ant);
  return {
    ref_catastral: refCompleta(item?.rc || item?.idbi?.rc),
    via: [dir.tv, dir.nv, dir.pnp].filter(Boolean).join(' ') || null,
    municipio: item?.dt?.nm || null,
    cp: item?.dt?.locs?.lous?.lourb?.dp || null,
    planta: loint.pt || null,
    puerta: loint.pu || null,
    escalera: loint.es || null,
    uso_catastral: debi.luso || null,
    m2_catastro: Number.isFinite(sfc) && sfc > 0 ? sfc : null,
    anio_construccion: Number.isFinite(ant) && ant > 1800 ? ant : null,
  };
}

/** Error del servicio, si lo hay: {cod, des}. */
function errorDe(payload, clave) {
  const r = payload?.[clave];
  if (r?.control?.cuerr) {
    const e = r.lerr?.[0] || {};
    return { cod: String(e.cod ?? ''), des: e.des || 'error desconocido' };
  }
  return null;
}

/**
 * Consulta por dirección postal.
 * @param {{provincia:string,municipio:string,sigla:string,calle:string,numero:string|number}} d
 * @returns {Promise<{status:string, inmuebles:Array, total:number, error?:object}>}
 */
async function porDireccion({ provincia, municipio, sigla, calle, numero }) {
  const url = new URL(DNPLOC);
  url.searchParams.set('Provincia', provincia || '');
  url.searchParams.set('Municipio', municipio || '');
  url.searchParams.set('Sigla', sigla || '');
  url.searchParams.set('Calle', calle || '');
  url.searchParams.set('Numero', String(numero ?? ''));

  try {
    const json = await get(url);
    const err = errorDe(json, 'consulta_dnplocResult');
    // cod 5 = no existe inmueble con esos parámetros; cod 33 = la vía no existe.
    if (err) return { status: 'sin_resultado', inmuebles: [], total: 0, error: err };

    const r = json.consulta_dnplocResult;
    // Dos formas según cuántos inmuebles haya:
    //   varios  → lrcdnp.rcdnp (array)
    //   uno     → bico.bi      (objeto)  ← el caso de una planta/puerta concreta
    const lrc = r?.lrcdnp?.rcdnp;
    const lista = Array.isArray(lrc) ? lrc : lrc ? [lrc] : r?.bico?.bi ? [r.bico.bi] : [];
    return {
      status: lista.length ? 'ok' : 'sin_resultado',
      total: Number(r?.control?.cudnp) || lista.length,
      inmuebles: lista.map(normalizar),
    };
  } catch (e) {
    return { status: 'error', inmuebles: [], total: 0, error: { cod: 'red', des: String(e.message || e) } };
  }
}

/**
 * Referencia catastral a partir de coordenadas WGS84.
 * Devuelve `sin_resultado` (cod 16) si el punto cae fuera de parcela — pasa a menudo
 * si la coordenada está en medio de la calzada.
 */
async function porCoordenadas({ lon, lat, srs = 'EPSG:4326' }) {
  const url = new URL(RCCOOR);
  url.searchParams.set('SRS', srs);
  url.searchParams.set('Coordenada_X', String(lon));
  url.searchParams.set('Coordenada_Y', String(lat));

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error(`Catastro ${res.status}`);
    const xml = await res.text();
    if (/<cuerr>\s*1\s*<\/cuerr>/.test(xml)) {
      const des = (xml.match(/<des>([^<]*)<\/des>/) || [])[1] || 'sin referencia';
      return { status: 'sin_resultado', ref_catastral: null, error: { cod: '16', des } };
    }
    const pc1 = (xml.match(/<pc1>([^<]*)<\/pc1>/) || [])[1] || '';
    const pc2 = (xml.match(/<pc2>([^<]*)<\/pc2>/) || [])[1] || '';
    const ref = (pc1 + pc2) || null;
    return { status: ref ? 'ok' : 'sin_resultado', ref_catastral: ref };
  } catch (e) {
    return { status: 'error', ref_catastral: null, error: { cod: 'red', des: String(e.message || e) } };
  }
}

/**
 * Enriquece una oportunidad con datos catastrales.
 * Si la oportunidad trae planta/puerta, intenta afinar al inmueble concreto;
 * si no, devuelve el primero y avisa de cuántos había en el portal.
 */
async function enriquecer(op) {
  if (!op.direccion_estructurada) {
    return { status: 'pendiente_datos', nota: 'la oportunidad no trae dirección estructurada', datos: null };
  }
  const r = await porDireccion(op.direccion_estructurada);
  if (r.status !== 'ok' || !r.inmuebles.length) {
    return { status: r.status, nota: r.error?.des || 'sin resultado', datos: null };
  }

  const { planta, puerta } = op.direccion_estructurada;
  let elegido = null;
  if (planta || puerta) {
    elegido = r.inmuebles.find(
      (i) => (!planta || i.planta === planta) && (!puerta || i.puerta === puerta),
    ) || null;
  }
  if (elegido) return { status: 'ok', nota: `inmueble identificado por planta/puerta`, datos: elegido };

  return {
    status: 'parcial',
    nota: `${r.total} inmuebles en el portal; sin planta/puerta no se puede identificar el concreto`,
    datos: r.inmuebles[0],
    candidatos: r.total,
  };
}

module.exports = { porDireccion, porCoordenadas, enriquecer, normalizar, refCompleta };
