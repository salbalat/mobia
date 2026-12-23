/*
 * Motor de Valoración (AVM) — hiperlocal por barrios de Valencia.
 * Estimación transparente y auditable: base €/m² del barrio ajustada por
 * estado, planta, ascensor, exterior y aprovechamiento de superficie (habitaciones).
 * En producción, la base €/m² se recalibra con el histórico de operaciones de Inmovilla.
 */

// €/m² de referencia por barrio. Valencia 2026: informe de mercado del proyecto. Madrid y Jávea: ver abajo.
const BARRIOS = [
  { name: 'Russafa', ppm: 3200 }, { name: 'El Carmen', ppm: 3400 },
  { name: 'El Cabanyal', ppm: 2900 }, { name: 'Benimaclet', ppm: 2600 },
  { name: 'Mestalla / Pla del Real', ppm: 3300 }, { name: 'Gran Vía / Extramurs', ppm: 3100 },
  { name: 'Patraix', ppm: 2300 }, { name: 'Campanar', ppm: 2800 },
  { name: 'Algirós', ppm: 2500 }, { name: 'Quatre Carreres', ppm: 2400 },
  { name: 'Jesús', ppm: 2200 }, { name: 'Poblats Marítims', ppm: 2700 },
  { name: "L'Eixample", ppm: 3300 }, { name: 'Benimàmet', ppm: 1900 },
  // Madrid y Jávea (22-12-2026): mediana de los anuncios reales del barrido de Scouting (3 o más por barrio).
  // Son precios de oferta de portales, no de cierre.
  { name: "Goya", ppm: 12301 }, { name: "Castellana", ppm: 12593 }, { name: "Universidad", ppm: 8548 },
  { name: "Lista", ppm: 8868 }, { name: "Justicia", ppm: 12299 }, { name: "Recoletos", ppm: 13784 },
  { name: "Ibiza", ppm: 10496 }, { name: "San Diego", ppm: 3123 }, { name: "Embajadores", ppm: 5987 },
  { name: "Sol", ppm: 7972 }, { name: "Pacifico", ppm: 6038 },
  { name: "Casco Historico De Vallecas", ppm: 5416 }, { name: "Almagro", ppm: 9956 },
  { name: "Rios Rosas", ppm: 7749 }, { name: "Valdeacederas", ppm: 5124 },
  { name: "Hispanoamérica", ppm: 8775 }, { name: "Arapiles", ppm: 8384 }, { name: "Palacio", ppm: 6842 },
  { name: "Casco Historico De Vicalvaro", ppm: 5931 }, { name: "Puerta Del Angel", ppm: 5773 },
  { name: "Lucero", ppm: 5460 }, { name: "Prosperidad", ppm: 6236 }, { name: "Trafalgar", ppm: 11440 },
  { name: "Cortes", ppm: 9102 }, { name: "Nueva España", ppm: 7058 }, { name: "Castillejos", ppm: 7432 },
  { name: "San Isidro", ppm: 3836 }, { name: "Ventas", ppm: 4436 }, { name: "Argüelles", ppm: 6434 },
  { name: "Castilla", ppm: 7432 }, { name: "Vallehermoso", ppm: 7291 }, { name: "Concepción", ppm: 5573 },
  { name: "Palos De Moguer", ppm: 5820 }, { name: "Valdebebas - Valdefuentes", ppm: 6917 },
  { name: "Fuente Del Berro", ppm: 6814 }, { name: "Guindalera", ppm: 8214 }, { name: "Imperial", ppm: 6811 },
  { name: "El Cañaveral", ppm: 6850 }, { name: "Acacias", ppm: 5841 }, { name: "Aluche", ppm: 3317 },
  { name: "Berruguete", ppm: 5000 }, { name: "Pilar", ppm: 5614 },
  { name: "Embajadores - Lavapiés", ppm: 6528 }, { name: "Delicias", ppm: 6333 },
  { name: "Peñagrande", ppm: 5041 }, { name: "Casa De Campo", ppm: 5000 }, { name: "Aravaca", ppm: 7185 },
  { name: "San Andrés", ppm: 3397 }, { name: "Simancas", ppm: 4483 }, { name: "Canillas", ppm: 4696 },
  { name: "Las Águilas", ppm: 3646 }, { name: "Adelfas", ppm: 6296 }, { name: "El Viso", ppm: 9321 },
  { name: "Xàbia/jávea", ppm: 4008 }, { name: "Montañar - El Arenal", ppm: 3824 },
  { name: "Centro ciudad", ppm: 2529 }, { name: "Portichol - Balcón al Mar", ppm: 8077 },
  { name: "Cap Martí - El Tossalet - Pinomar", ppm: 3514 }, { name: "Puerto", ppm: 5620 },
  { name: "La Granadella  - Costa Nova", ppm: 3000 },
];

const ESTADOS = { 'A reformar': 0.82, 'Buen estado': 1.0, 'Reformado / nuevo': 1.12 };
const PLANTAS = { 'Bajo': 0.94, 'Intermedia': 1.0, 'Ático': 1.10 };

const barrioPpm = (name) => (BARRIOS.find((b) => b.name === name) || { ppm: 2500 }).ppm;

/**
 * Calcula la valoración de un inmueble.
 * @returns {{value,min,max,ppm,base,factors}}
 */
function valuation({ barrio, m2, estado = 'Buen estado', planta = 'Intermedia', asc = 'Sí', ext = 'Exterior luminoso', hab }) {
  const base = barrioPpm(barrio);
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

/** Genera N comparables sintéticos coherentes con la valoración (transparencia del modelo). */
function comparables(rnd, { barrio, m2, planta }, n = 4) {
  const estadosArr = Object.keys(ESTADOS), plantasArr = Object.keys(PLANTAS);
  const out = [];
  for (let i = 0; i < n; i++) {
    const dm = Math.max(30, m2 + Math.round((rnd() - 0.5) * 30));
    const est = estadosArr[Math.floor(rnd() * estadosArr.length)];
    const pl = plantasArr[Math.floor(rnd() * plantasArr.length)];
    const v = valuation({ barrio, m2: dm, estado: est, planta: pl, asc: rnd() > 0.3 ? 'Sí' : 'No' });
    out.push({ m2: dm, estado: est, planta: pl, value: v.value, ppm: v.ppm });
  }
  return out;
}

module.exports = { BARRIOS, ESTADOS, PLANTAS, barrioPpm, valuation, comparables };
