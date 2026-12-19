// notify.js — envía el recado al agente/directora por WhatsApp y/o email.
// Implementación REAL: solo faltan los tokens en variables de entorno.
//   - WhatsApp: API oficial de WhatsApp Business Cloud (graph.facebook.com).
//   - Email: Resend (api.resend.com). Cambiable por otro proveedor SMTP/API.

import { log, maskPhone } from "./logger.js";

const WHATSAPP_API_VERSION = "v20.0";

// Solo dígitos y sin '+', como exige la API de WhatsApp Cloud.
const soloDigitos = (tel) => String(tel || "").replace(/\D/g, "");

// Texto del recado que reciben agente/directora.
function textoRecado(recado) {
  const nombre = recado?.nombreLlamante || "Cliente sin identificar";
  const tel = recado?.telefonoLlamante || "sin teléfono";
  const motivo = recado?.motivo || "sin motivo indicado";
  return `📞 Nuevo recado (telefonista IA)\nCliente: ${nombre}\nTeléfono: ${tel}\nMotivo: ${motivo}`;
}

async function enviarWhatsApp(destino, texto) {
  const token = process.env.WHATSAPP_API_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_ID;
  const to = soloDigitos(destino?.telefono);
  if (!token || !phoneId || !to) return null;
  try {
    const res = await fetch(`https://graph.facebook.com/${WHATSAPP_API_VERSION}/${phoneId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to, type: "text", text: { body: texto } }),
      signal: AbortSignal.timeout(8000),
    });
    log.info("Recado por WhatsApp", { destino: maskPhone(destino?.telefono), status: res.status });
    return res.ok ? "whatsapp:ok" : "whatsapp:error";
  } catch (e) {
    log.error("Fallo al enviar WhatsApp", { msg: e.message });
    return "whatsapp:error";
  }
}

async function enviarEmail(destino, texto) {
  const apiKey = process.env.NOTIFY_EMAIL_API_KEY;
  const from = process.env.NOTIFY_EMAIL_FROM;
  if (!apiKey || !from || !destino?.email) return null;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        from, to: [destino.email],
        subject: "Nuevo recado de la telefonista IA",
        text: texto,
      }),
      signal: AbortSignal.timeout(8000),
    });
    log.info("Recado por email", { para: destino.email, status: res.status });
    return res.ok ? "email:ok" : "email:error";
  } catch (e) {
    log.error("Fallo al enviar email", { msg: e.message });
    return "email:error";
  }
}

/**
 * Notifica un recado por los canales disponibles (WhatsApp y/o email).
 * @param {object} destino { nombre, telefono, email }
 * @param {object} recado  { nombreLlamante, telefonoLlamante, motivo }
 */
export async function enviarRecado(destino, recado) {
  const texto = textoRecado(recado);
  const canales = (await Promise.all([
    enviarWhatsApp(destino, texto),
    enviarEmail(destino, texto),
  ])).filter(Boolean);

  const enviado = canales.some((c) => c.endsWith(":ok"));
  if (!enviado) {
    log.warn("Recado NO entregado (sin credenciales o error en todos los canales)", {
      destino: destino?.nombre, canales,
    });
  }
  return { enviado, canales };
}
