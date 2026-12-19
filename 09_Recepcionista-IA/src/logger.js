// logger.js — registro estructurado con MINIMIZACIÓN de datos personales (RGPD).
// No registramos el contenido íntegro de la conversación. Solo lo imprescindible
// para operar y auditar (a qué agente se enrutó, a qué hora, resultado).

// Oculta parcialmente un teléfono para no dejarlo en claro en los logs.
export function maskPhone(phone) {
  if (!phone) return "(sin teléfono)";
  const s = String(phone);
  if (s.length <= 4) return "****";
  return s.slice(0, 3) + "****" + s.slice(-2);
}

function line(level, msg, meta = {}) {
  const entry = { ts: new Date().toISOString(), level, msg, ...meta };
  const out = JSON.stringify(entry); // una línea JSON: fácil de mandar a un SIEM
  if (level === "error") console.error(out);
  else console.log(out);
}

export const log = {
  info: (msg, meta) => line("info", msg, meta),
  warn: (msg, meta) => line("warn", msg, meta),
  error: (msg, meta) => line("error", msg, meta),
};
