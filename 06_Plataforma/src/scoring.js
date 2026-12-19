/*
 * Motores de scoring de Mediterra IA.
 *  - Índice de Captación (0–100): probabilidad de que un propietario venda pronto.
 *  - Scoring de Leads (A/B/C): urgencia y encaje de un comprador entrante.
 * Pesos coherentes con la especificación P1 (Integración de Leads–Inmovilla).
 */

// Señales del radar de captación (seller-side) y su peso.
const CAPTACION_SIGNALS = [
  { t: 'Valoración online reciente', w: 30, desc: 'Solicitó una valoración en un portal hace pocos días' },
  { t: 'Herencia / sucesión', w: 26, desc: 'Cambio de titularidad reciente por herencia (fuente pública)' },
  { t: 'Cliente histórico', w: 22, desc: 'Operó con Casas del Mediterráneo en el pasado' },
  { t: 'Fin de alquiler de larga duración', w: 18, desc: 'Contrato de alquiler que finaliza en los próximos meses' },
  { t: 'Mudanza / traslado laboral', w: 17, desc: 'Indicios de cambio de residencia' },
  { t: 'Anuncio decae en portal', w: 16, desc: 'Lleva +120 días publicado por un particular sin cerrar' },
  { t: 'Segunda vivienda infrautilizada', w: 14, desc: 'Vivienda vacía la mayor parte del año' },
];

const BARRIO_BOOST = { 'Russafa': 6, 'El Cabanyal': 5, "L'Eixample": 4, 'Benimaclet': 4 };

/** Calcula el Índice de Captación a partir de señales detectadas. */
function captacionScore(signals, barrio, noise = 0) {
  const raw = signals.reduce((a, s) => a + s.w, 0) + noise + (BARRIO_BOOST[barrio] || 0);
  return Math.max(38, Math.min(97, Math.round(raw)));
}

const captacionBand = (s) => (s >= 75 ? 'alta' : s >= 55 ? 'media' : 'baja');
const captacionLabel = (s) =>
  s >= 75 ? 'Prioridad alta — contactar hoy' : s >= 55 ? 'Seguimiento esta semana' : 'Vigilar';

/**
 * Scoring de un lead comprador. Devuelve tier A/B/C, puntuación y desglose de señales.
 * @param {{budget:number, price:number, zoneMatch:number, typeMatch:number, urgency:number, canal:string}} p
 */
function leadScore({ budget, price, zoneMatch, typeMatch, urgency, canal }) {
  const sBudget = budget >= price * 0.95 ? 28 : budget >= price * 0.85 ? 16 : 8; // encaje presupuesto
  const sZone = zoneMatch;                                                        // 10–20
  const sType = typeMatch;                                                        // 6–16
  const sUrg = urgency;                                                           // 0–18
  const sChan = canal === 'Web propia' ? 14 : canal === 'Habitaclia' ? 8 : 11;    // canal de origen
  const raw = sBudget + sZone + sType + sUrg + sChan;
  const tier = raw >= 72 ? 'A' : raw >= 52 ? 'B' : 'C';
  return {
    raw,
    tier,
    signals: [
      { t: 'Presupuesto vs. precio', w: sBudget, max: 28 },
      { t: 'Zona objetivo', w: sZone, max: 20 },
      { t: 'Tipología y habitaciones', w: sType, max: 16 },
      { t: 'Urgencia declarada', w: sUrg, max: 18 },
      { t: 'Canal · ' + canal, w: sChan, max: 14 },
    ],
  };
}

// SLA por tier (especificación P1).
const TIER_SLA = {
  A: { perfil: 'Caliente', auto: 'WhatsApp <5 min', humano: 'Llamada del agente el mismo día' },
  B: { perfil: 'Templado', auto: 'WhatsApp <5 min + alternativas', humano: 'Seguimiento del agente en 24 h' },
  C: { perfil: 'Frío', auto: 'WhatsApp + nurturing', humano: 'Secuencia automática 7/30/60 días' },
};

module.exports = {
  CAPTACION_SIGNALS, BARRIO_BOOST, captacionScore, captacionBand, captacionLabel,
  leadScore, TIER_SLA,
};
