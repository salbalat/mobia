// security.js — capa de seguridad del webhook.
// Que SOLO la plataforma de voz autorizada pueda invocar nuestros endpoints.

import crypto from "node:crypto";
import { log } from "./logger.js";

// Comparación en tiempo constante (evita ataques de temporización).
function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// Exige el secreto compartido en la cabecera 'x-webhook-secret'.
export function requireWebhookSecret(req, res, next) {
  const expected = process.env.WEBHOOK_SECRET;
  if (!expected) {
    log.error("WEBHOOK_SECRET no configurado; se rechazan las peticiones.");
    return res.status(500).json({ error: "server_misconfigured" });
  }
  const provided = req.get("x-webhook-secret") || "";
  if (!safeEqual(provided, expected)) {
    log.warn("Webhook rechazado: secreto inválido", { ip: req.ip, path: req.path });
    return res.status(401).json({ error: "unauthorized" });
  }
  next();
}

// Verifica el secreto que envía Vapi en la cabecera 'x-vapi-secret'
// (se configura en el panel de Vapi, en el Server URL de cada tool).
export function requireVapiSecret(req, res, next) {
  const expected = process.env.VAPI_SECRET;
  if (!expected) {
    log.error("VAPI_SECRET no configurado; se rechazan las peticiones de Vapi.");
    return res.status(500).json({ error: "server_misconfigured" });
  }
  if (!safeEqual(req.get("x-vapi-secret") || "", expected)) {
    log.warn("Petición de Vapi rechazada: secreto inválido", { ip: req.ip });
    return res.status(401).json({ error: "unauthorized" });
  }
  next();
}

// Lista blanca opcional de IPs de la plataforma de voz.
export function ipAllowlist(req, res, next) {
  const allow = (process.env.IP_ALLOWLIST || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (allow.length === 0) return next(); // desactivado si no hay lista
  if (!allow.includes(req.ip)) {
    log.warn("Webhook rechazado: IP fuera de la lista blanca", { ip: req.ip, path: req.path });
    return res.status(403).json({ error: "forbidden" });
  }
  next();
}
