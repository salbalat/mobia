// Entrypoint serverless para Vercel (@vercel/node).
// Reutiliza la app Express de src/server.js. La ruta de la plataforma de voz
// (/vapi/tools) se registra AQUÍ a propósito: el bundler de Vercel refleja de
// forma fiable los cambios de este fichero de entrada, no siempre los de sus
// imports (por eso definirla en src/server.js daba 404 en producción).
import app from "../src/server.js";
import { manejarToolCalls } from "../src/vapi.js";

// Webhook de Vapi: recibe { message: { toolCallList } }, responde { results }.
// Protegido con su propio secreto (cabecera x-vapi-secret == VAPI_SECRET).
app.post("/vapi/tools", async (req, res) => {
  const expected = process.env.VAPI_SECRET;
  if (!expected) return res.status(500).json({ error: "server_misconfigured" });
  if ((req.get("x-vapi-secret") || "") !== expected) return res.status(401).json({ error: "unauthorized" });
  try {
    res.json(await manejarToolCalls(req.body || {}));
  } catch (e) {
    // Vapi exige HTTP 200 siempre; devolvemos un result de error legible.
    res.json({ results: [{ toolCallId: req.body?.message?.toolCallList?.[0]?.id, result: "Error técnico." }] });
  }
});

export default app;
