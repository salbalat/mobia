// catastro.js — consulta a los Servicios Web Libres de la Sede Electrónica
// del Catastro (Dirección General del Catastro). Son gratuitos y NO requieren
// clave de API.
//
// Fuente oficial (endpoints y parámetros):
//   https://www.catastro.hacienda.gob.es/ws/Webservices_Libres.pdf
// Base:  http://ovc.catastro.meh.es/ovcservweb/OVCSWLocalizacionRC
//   - /OVCCallejero.asmx/Consulta_DNPRC   (datos por Referencia Catastral)
//   - /OVCCallejero.asmx/Consulta_DNPLOC  (datos por dirección postal)
//   - /OVCCoordenadas.asmx/Consulta_RCCOOR (RC a partir de coordenadas)
//   - /OVCCoordenadas.asmx/Consulta_CPMRC  (coordenadas a partir de RC)
//
// Las respuestas son XML. Aquí extraemos los campos más útiles para un informe
// rápido y devolvemos también el XML íntegro por si se quiere procesar más.

import { log } from "./logger.js";

const BASE =
  process.env.CATASTRO_BASE_URL ||
  "https://ovc.catastro.meh.es/ovcservweb/OVCSWLocalizacionRC";

// GET con timeout, devuelve texto (XML) o lanza error controlado.
async function get(path, params) {
  const url = new URL(`${BASE}${path}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, v);
  }
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: "application/xml" } });
    if (!res.ok) throw new Error(`Catastro HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(t);
  }
}

// Extractor mínimo de una etiqueta XML (primer match), sin dependencias.
function tag(xml, name) {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, "i"));
  return m ? m[1].trim() : null;
}

// Todos los bloques <name>...</name> (para listas).
function blocks(xml, name) {
  return [...xml.matchAll(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, "gi"))].map((m) => m[1]);
}

// Compone la referencia catastral completa (20 dígitos) desde sus partes.
function rcCompleta(b) {
  const p = ["pc1", "pc2", "car", "cc1", "cc2"].map((t) => tag(b, t) || "");
  return p.join("");
}

// Compone una dirección legible desde un bloque <rcdnp> (caso lista).
function direccionDeBloque(b) {
  const tv = tag(b, "tv"), nv = tag(b, "nv"), pnp = tag(b, "pnp");
  const es = tag(b, "es"), pt = tag(b, "pt"), pu = tag(b, "pu");
  const dp = tag(b, "dp"), nm = tag(b, "nm");
  const calle = [tv, nv, pnp].filter(Boolean).join(" ");
  const interior = [es && `Es:${es}`, pt && `Pl:${pt}`, pu && `Pt:${pu}`].filter(Boolean).join(" ");
  return [calle, interior, dp, nm && `(${nm})`].filter(Boolean).join(" ").trim();
}

// ¿La respuesta trae un error del Catastro? (<err><des>...</des></err>)
function errorCatastro(xml) {
  const des = tag(xml, "des");
  return des ? des : null;
}

/**
 * Datos de un inmueble por su Referencia Catastral (14 o 20 dígitos).
 * @returns {object} informe normalizado + xml crudo
 */
export async function consultaPorReferenciaCatastral({ provincia = "", municipio = "", rc }) {
  if (!rc) throw new Error("Falta la referencia catastral (rc).");
  const xml = await get("/OVCCallejero.asmx/Consulta_DNPRC", { Provincia: provincia, Municipio: municipio, RC: rc });
  const err = errorCatastro(xml);
  if (err) { log.warn("Catastro devolvió error", { err }); return { ok: false, error: err, xml }; }

  // Caso A: RC completa (20 díg.) → detalle de un inmueble (<bico>).
  if (/<bico>/i.test(xml)) {
    const informe = {
      tipo: "inmueble",
      referenciaCatastral: rc,
      localizacion: tag(xml, "ldt"),           // dirección descriptiva
      uso: tag(xml, "luso"),                    // Residencial, Comercial...
      superficieConstruidaM2: tag(xml, "sfc"),
      antiguedad: tag(xml, "ant"),              // año de construcción
      provincia: tag(xml, "np"),
      municipio: tag(xml, "nm"),
    };
    log.info("Consulta Catastro por RC (inmueble)", { rc, uso: informe.uso });
    return { ok: true, informe, xml };
  }

  // Caso B: RC de parcela (14 díg.) → lista de inmuebles que contiene.
  const unidades = blocks(xml, "rcdnp").map((b) => ({
    referenciaCatastral: rcCompleta(b),
    direccion: direccionDeBloque(b),
  }));
  log.info("Consulta Catastro por RC (parcela)", { rc, unidades: unidades.length });
  return {
    ok: true,
    informe: { tipo: "parcela", referenciaCatastral: rc, numInmuebles: unidades.length, unidades },
    xml,
  };
}

/**
 * Referencia catastral a partir de coordenadas (lat/long).
 * SRS por defecto EPSG:4326 (WGS84). X = longitud, Y = latitud.
 */
export async function referenciaPorCoordenadas({ lat, lon, srs = "EPSG:4326" }) {
  if (lat == null || lon == null) throw new Error("Faltan coordenadas (lat, lon).");
  const xml = await get("/OVCCoordenadas.asmx/Consulta_RCCOOR", {
    SRS: srs, Coordenada_X: lon, Coordenada_Y: lat,
  });
  const err = errorCatastro(xml);
  if (err) return { ok: false, error: err, xml };
  // La RC viene troceada en <pc1>...<pc2>; se concatena.
  const pc1 = tag(xml, "pc1"); const pc2 = tag(xml, "pc2");
  const rc = pc1 && pc2 ? pc1 + pc2 : null;
  return { ok: true, rc, direccion: tag(xml, "ldt"), xml };
}

/**
 * Datos de un inmueble por dirección postal.
 */
export async function consultaPorDireccion({ provincia, municipio, sigla, calle, numero }) {
  const xml = await get("/OVCCallejero.asmx/Consulta_DNPLOC", {
    Provincia: provincia, Municipio: municipio, Sigla: sigla, Calle: calle, Numero: numero,
  });
  const err = errorCatastro(xml);
  if (err) return { ok: false, error: err, xml };
  return { ok: true, localizacion: tag(xml, "ldt"), xml };
}
