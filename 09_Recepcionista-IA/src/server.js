// server.js — API de la telefonista IA.
// La plataforma de voz-IA (Vapi/Retell) contesta la llamada y, mediante
// "function calling / tools", invoca ESTOS endpoints para:
//   1) decidir a quién pasar la llamada (transferir o recado),
//   2) dejar un recado si nadie está disponible,
//   3) consultar el Catastro de un inmueble en tiempo real.
//
// Seguridad: todos los endpoints /tools y /webhook exigen el secreto compartido
// y (opcionalmente) lista blanca de IPs. Ver src/security.js.

import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

import { log } from "./logger.js";
import { requireWebhookSecret, ipAllowlist } from "./security.js";
import { decidirEnrutado } from "./routing.js";
import { enviarRecado } from "./notify.js";
import {
  consultaPorReferenciaCatastral,
  referenciaPorCoordenadas,
  consultaPorDireccion,
} from "./catastro.js";

const app = express();
app.set("trust proxy", 1);          // detrás de proxy/HTTPS (Vercel, Nginx...)
app.use(helmet());                  // cabeceras de seguridad
app.use(express.json({ limit: "100kb" }));

// Límite de peticiones para frenar abuso.
const limiter = rateLimit({ windowMs: 60_000, max: 120, standardHeaders: true, legacyHeaders: false });
app.use(limiter);

// Salud (sin secreto) para monitorización.
app.get("/health", (_req, res) => res.json({ ok: true, ts: new Date().toISOString() }));

// A partir de aquí, todo exige seguridad.
const guard = [ipAllowlist, requireWebhookSecret];

// --- 1) Enrutado de la llamada ------------------------------------------
app.post("/tools/enrutar-llamada", guard, async (req, res) => {
  try {
    const d = decidirEnrutado(req.body || {});
    // La plataforma de voz usa 'accion' para transferir o para tomar recado.
    res.json(d);
  } catch (e) {
    log.error("Error en enrutar-llamada", { msg: e.message });
    res.status(500).json({ error: "routing_error" });
  }
});

// --- 2) Tomar recado -----------------------------------------------------
app.post("/tools/tomar-recado", guard, async (req, res) => {
  try {
    const { destino, recado } = req.body || {};
    const r = await enviarRecado(destino, recado);
    res.json(r);
  } catch (e) {
    log.error("Error en tomar-recado", { msg: e.message });
    res.status(500).json({ error: "message_error" });
  }
});

// --- 3) Catastro ---------------------------------------------------------
app.post("/tools/catastro/por-referencia", guard, async (req, res) => {
  try { res.json(await consultaPorReferenciaCatastral(req.body || {})); }
  catch (e) { res.status(502).json({ ok: false, error: e.message }); }
});

app.post("/tools/catastro/por-coordenadas", guard, async (req, res) => {
  try { res.json(await referenciaPorCoordenadas(req.body || {})); }
  catch (e) { res.status(502).json({ ok: false, error: e.message }); }
});

app.post("/tools/catastro/por-direccion", guard, async (req, res) => {
  try { res.json(await consultaPorDireccion(req.body || {})); }
  catch (e) { res.status(502).json({ ok: false, error: e.message }); }
});

// NOTA: el webhook de la plataforma de voz (POST /vapi/tools) se registra en
// api/index.js (el entrypoint de Vercel), por fiabilidad del despliegue.
// Para probarlo en local usa `vercel dev` (que ejecuta api/index.js).

// En local (npm start) arrancamos el servidor. En Vercel NO: la plataforma
// invoca la app exportada como función serverless (process.env.VERCEL=1).
if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => log.info(`Telefonista IA escuchando en :${PORT}`));
}

export default app;
