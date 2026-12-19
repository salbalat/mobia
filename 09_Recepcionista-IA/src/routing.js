// routing.js — el "cerebro" de la telefonista: decide QUÉ hacer con la llamada.
// No habla con el cliente (eso lo hace la plataforma de voz-IA); aquí solo se
// decide el destino: transferir en vivo o tomar recado, y a quién.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { log, maskPhone } from "./logger.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIR = join(__dirname, "..", "config");

function loadConfig() {
  try {
    return JSON.parse(readFileSync(join(DIR, "agentes.json"), "utf8"));
  } catch {
    log.warn("No hay config/agentes.json; usando agentes.example.json (solo pruebas).");
    return JSON.parse(readFileSync(join(DIR, "agentes.example.json"), "utf8"));
  }
}

const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];

// ¿Está la agencia abierta ahora mismo, según su zona horaria?
export function estaAbierto(config, now = new Date()) {
  const tz = config?.agencia?.zonaHoraria || "Europe/Madrid";
  const fmt = new Intl.DateTimeFormat("es-ES", {
    timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false,
  });
  const parts = fmt.formatToParts(now);
  const hh = parts.find((p) => p.type === "hour").value;
  const mm = parts.find((p) => p.type === "minute").value;
  const ahora = `${hh}:${mm}`;
  const idx = new Date(now.toLocaleString("en-US", { timeZone: tz })).getDay();
  const tramos = config?.agencia?.horario?.[DIAS[idx]] || [];
  return tramos.some(([ini, fin]) => ahora >= ini && ahora <= fin);
}

// Busca un agente por id o por nombre (para "quiero hablar con Fulano").
function buscarAgente(config, solicitado) {
  if (!solicitado) return null;
  const q = String(solicitado).toLowerCase().trim();
  return (config.agentes || []).find(
    (a) => a.activo && (a.id.toLowerCase() === q || a.nombre.toLowerCase().includes(q))
  ) || null;
}

// Reparto round-robin entre los agentes activos.
let _ultimoIndice = -1;
function siguienteAgente(config) {
  const activos = (config.agentes || []).filter((a) => a.activo);
  if (activos.length === 0) return null;
  _ultimoIndice = (_ultimoIndice + 1) % activos.length;
  return activos[_ultimoIndice];
}

/**
 * Decide el enrutado de una llamada.
 * @param {object} datos { motivo, pideDirectora, agenteSolicitado, telefonoLlamante, nombreLlamante }
 * @returns {object} { accion, destino, motivoDecision }
 *   accion:  "transferir" | "recado"
 *   destino: { tipo: "directora"|"agente", nombre, telefono, email } | null
 */
export function decidirEnrutado(datos = {}) {
  const config = loadConfig();
  const abierto = estaAbierto(config);
  const reglas = config.reglas || {};

  // 1) Pide expresamente a la directora.
  if (datos.pideDirectora && reglas.transferirADirectoraSiLoPide !== false) {
    return decision("transferir", destinoDirectora(config), "pide_directora", { abierto });
  }

  // 2) Pide a un agente concreto por su nombre y está activo.
  if (reglas.transferirAlAgenteSolicitado !== false) {
    const ag = buscarAgente(config, datos.agenteSolicitado);
    if (ag) return decision("transferir", destinoAgente(ag), "agente_solicitado", { abierto });
  }

  // 3) Fuera de horario → recado.
  if (!abierto && (reglas.fueraDeHorario || "recado") === "recado") {
    return decision("recado", null, "fuera_de_horario", { abierto });
  }

  // 4) En horario y caso normal → reparto entre agentes disponibles.
  const ag = siguienteAgente(config);
  if (ag) return decision("transferir", destinoAgente(ag), "reparto_agente", { abierto });

  // 5) Sin agentes activos → recado.
  return decision("recado", null, "sin_agentes_activos", { abierto });
}

/**
 * ¿A quién se le deja el recado? (aunque la acción sea "recado" por estar
 * fuera de horario, el mensaje debe llegar a la persona adecuada).
 * Prioridad: directora si la piden → agente solicitado → reparto → directora.
 */
export function destinatarioParaRecado(datos = {}) {
  const config = loadConfig();
  if (datos.pideDirectora) return destinoDirectora(config);
  const ag = buscarAgente(config, datos.agenteSolicitado) || siguienteAgente(config);
  return ag ? destinoAgente(ag) : destinoDirectora(config);
}

function destinoDirectora(config) {
  const d = config.directora || {};
  return { tipo: "directora", nombre: d.nombre, telefono: d.telefono, email: d.email };
}
function destinoAgente(a) {
  return { tipo: "agente", nombre: a.nombre, telefono: a.telefono, email: a.email };
}
function decision(accion, destino, motivoDecision, extra) {
  log.info("Decisión de enrutado", {
    accion, motivoDecision,
    destino: destino ? { tipo: destino.tipo, telefono: maskPhone(destino.telefono) } : null,
    ...extra,
  });
  return { accion, destino, motivoDecision };
}
