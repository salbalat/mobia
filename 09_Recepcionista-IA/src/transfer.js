// transfer.js — transferencia en vivo de la llamada con Vapi.
//
// Vapi no transfiere a través del valor devuelto por la herramienta, sino
// mediante "Live Call Control": nuestro servidor hace POST al controlUrl que
// Vapi incluye en el payload (message.call.monitor.controlUrl).
// Ref: https://docs.vapi.ai/calls/call-dynamic-transfers
//
// destination.type: "number" (PSTN, teléfono en formato E.164 +34...)
//                   "sip"    (extensión de centralita VoIP)

import { log, maskPhone } from "./logger.js";

/**
 * Transfiere la llamada en curso a un número o a una URI SIP.
 * @param {string} controlUrl  URL de control que envía Vapi en el payload.
 * @param {object} destino     { telefono } o { sipUri }
 * @param {string} content     Frase que se dice antes de transferir.
 * @returns {boolean} true si Vapi aceptó la orden de transferencia.
 */
export async function transferirLlamada(controlUrl, destino, content) {
  if (!controlUrl) { log.warn("Sin controlUrl: no se puede transferir en vivo."); return false; }

  const destination = destino?.sipUri
    ? { type: "sip", sipUri: destino.sipUri }
    : destino?.telefono
      ? { type: "number", number: destino.telefono }
      : null;
  if (!destination) { log.warn("Sin destino válido para transferir."); return false; }

  try {
    const res = await fetch(controlUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "transfer", destination, content }),
      signal: AbortSignal.timeout(6000),
    });
    log.info("Transferencia solicitada a Vapi", {
      destino: destination.number ? maskPhone(destination.number) : destination.sipUri,
      status: res.status,
    });
    return res.ok;
  } catch (e) {
    log.error("Fallo al solicitar la transferencia", { msg: e.message });
    return false;
  }
}
