/*
 * Motor de Valoración (AVM) — hiperlocal por barrios de Valencia.
 * Estimación transparente y auditable: base €/m² del barrio ajustada por
 * estado, planta, ascensor, exterior y aprovechamiento de superficie (habitaciones).
 * En producción, la base €/m² se recalibra con el histórico de operaciones de Inmovilla.
 */

// €/m² de referencia por barrio (Valencia 2026). Fuente: informe de mercado del proyecto.
const BARRIOS = [
  { name: 'Russafa', ppm: 3200 }, { name: 'El Carmen', ppm: 3400 },
  { name: 'El Cabanyal', ppm: 2900 }, { name: 'Benimaclet', ppm: 2600 },
  { name: 'Mestalla / Pla del Real', ppm: 3300 }, { name: 'Gran Vía / Extramurs', ppm: 3100 },
  { name: 'Patraix', ppm: 2300 }, { name: 'Campanar', ppm: 2800 },
  { name: 'Algirós', ppm: 2500 }, { name: 'Quatre Carreres', ppm: 2400 },
  { name: 'Jesús', ppm: 2200 }, { name: 'Poblats Marítims', ppm: 2700 },
  { name: "L'Eixample", ppm: 3300 }, { name: 'Benimàmet', ppm: 1900 },
];

const ESTADOS = { 'A reformar': 0.82, 'Buen estado': 1.0, 'Reformado / nuevo': 1.12 };
const PLANTAS = { 'Bajo': 0.94, 'Intermedia': 1.0, 'Ático': 1.10 };

const barrioPpm = (name) => (BARRIOS.find((b) => b.name === name) || { ppm: 2500 }).ppm;

/**
 * Calcula la valoración de un inmueble. `base` (€/m²) sustituye al precio fijo del barrio.
 * @returns {{value,min,max,ppm,base,factors}}
 */
function valuation({ barrio, m2, estado = 'Buen estado', planta = 'Intermedia', asc = 'Sí', ext = 'Exterior luminoso', hab, base = barrioPpm(barrio) }) {
  const estadoF = ESTADOS[estado] ?? 1;
  const plantaF = PLANTAS[planta] ?? 1;
  m2 = Number(m2) || 90;

  let v = m2 * base * estadoF * plantaF;
  if (asc === 'No' && planta !== 'Bajo') v *= 0.90;       // sin ascensor penaliza salvo bajo
  if (ext === 'Interior') v *= 0.93;                       // interior vs exterior luminoso

  // Aprovechamiento de superficie: penaliza distribuciones con demasiadas o muy pocas
  // habitaciones para los m² (≈ 28 m² por habitación como óptimo).
  if (hab) {
    const ideal = Math.max(1, Math.round(m2 / 28));
    v *= 1 - Math.min(0.06, Math.abs(Number(hab) - ideal) * 0.02);
  }

  return {
    value: Math.round(v),
    min: Math.round(v * 0.93),
    max: Math.round(v * 1.07),
    ppm: Math.round(v / m2),
    base,
    factors: { estadoF, plantaF, asc, ext, hab: hab || null },
  };
}

module.exports = { BARRIOS, ESTADOS, PLANTAS, barrioPpm, valuation };
