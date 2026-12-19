// vapi.js — adaptador entre la plataforma de voz Vapi y nuestra lógica.
//
// Vapi hace POST a nuestro endpoint con:
//   { message: { type: "tool-calls", toolCallList: [ { id, name, arguments } ] } }
// y espera de vuelta:
//   { results: [ { toolCallId, result: "<texto en una sola línea>" } ] }
// (result SIEMPRE string; responder 200 aunque haya error). Ref:
//   https://docs.vapi.ai/tools/custom-tools
//
// Cada "result" es lo que el asistente leerá/usará, así que devolvemos frases
// claras en español.

import { decidirEnrutado, destinatarioParaRecado } from "./routing.js";
import { enviarRecado } from "./notify.js";
import { transferirLlamada } from "./transfer.js";
import {
  consultaPorReferenciaCatastral,
  referenciaPorCoordenadas,
  consultaPorDireccion,
} from "./catastro.js";
import { log } from "./logger.js";

// Aplana saltos de línea (Vapi exige result en una sola línea).
const oneLine = (s) => String(s).replace(/\s*\n\s*/g, " ").trim();

// --- Implementación de cada herramienta ---------------------------------

async function enrutarLlamada(args, ctx) {
  const d = decidirEnrutado(args);
  if (d.accion === "transferir" && d.destino) {
    const frase = `Le paso con ${d.destino.nombre}, un momento por favor.`;
    // Transferencia en vivo vía Live Call Control de Vapi (controlUrl).
    const ok = await transferirLlamada(ctx?.controlUrl, d.destino, frase);
    return oneLine(
      ok ? frase
         : `Ahora mismo no puedo pasarle la llamada con ${d.destino.nombre}. Le tomo el recado y le devolvemos la llamada.`
    );
  }
  return oneLine("Ahora mismo no hay nadie disponible. ¿Me deja su nombre, teléfono y el motivo, y le devolvemos la llamada enseguida?");
}

async function tomarRecado(args) {
  const destino = destinatarioParaRecado(args);
  const recado = {
    nombreLlamante: args.nombreLlamante,
    telefonoLlamante: args.telefonoLlamante,
    motivo: args.motivo,
  };
  const r = await enviarRecado(destino, recado);
  return oneLine(
    r.enviado
      ? `Recado tomado para ${destino.nombre}. Le devolveremos la llamada. ¿Algo más?`
      : `He anotado el recado para ${destino.nombre}. (Aviso pendiente de configurar credenciales.)`
  );
}

async function consultarCatastro(args) {
  let r;
  if (args.rc) r = await consultaPorReferenciaCatastral(args);
  else if (args.lat != null && args.lon != null) r = await referenciaPorCoordenadas(args);
  else if (args.calle) r = await consultaPorDireccion(args);
  else return oneLine("Para consultar el Catastro necesito la referencia catastral, unas coordenadas o la dirección.");

  if (!r.ok) return oneLine(`No he podido localizar ese inmueble en el Catastro: ${r.error || "sin datos"}.`);

  if (r.informe?.tipo === "inmueble") {
    const i = r.informe;
    return oneLine(
      `Según el Catastro: ${i.localizacion}. Uso ${i.uso || "no especificado"}, ` +
      `${i.superficieConstruidaM2 || "?"} metros cuadrados construidos, año ${i.antiguedad || "desconocido"}.`
    );
  }
  if (r.informe?.tipo === "parcela") {
    return oneLine(`Esa referencia es una finca con ${r.informe.numInmuebles} inmuebles. ¿Le indico alguno en concreto?`);
  }
  if (r.rc) return oneLine(`He localizado la referencia catastral ${r.rc}, en ${r.direccion}.`);
  return oneLine("He consultado el Catastro pero no obtengo un resultado claro.");
}

// Enrutador por nombre de función.
const TOOLS = {
  enrutar_llamada: enrutarLlamada,
  tomar_recado: tomarRecado,
  consultar_catastro: consultarCatastro,
};

/**
 * Procesa el cuerpo que envía Vapi y devuelve el objeto { results: [...] }.
 */
export async function manejarToolCalls(body) {
  const msg = body?.message || {};
  const lista = msg.toolCallList || [];
  // Contexto de la llamada (para transferencia en vivo).
  const ctx = { controlUrl: msg.call?.monitor?.controlUrl };
  const results = await Promise.all(
    lista.map(async (call) => {
      const fn = TOOLS[call.name];
      try {
        const result = fn ? await fn(call.arguments || {}, ctx) : `Herramienta desconocida: ${call.name}`;
        return { toolCallId: call.id, result };
      } catch (e) {
        log.error("Error en tool de Vapi", { name: call.name, msg: e.message });
        // Aun con error, devolvemos 200 y un texto (requisito de Vapi).
        return { toolCallId: call.id, result: "Ha habido un problema técnico procesando la petición." };
      }
    })
  );
  return { results };
}
