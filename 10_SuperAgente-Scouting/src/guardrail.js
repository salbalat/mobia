/*
 * Guardrail legal del superagente. Se ejecuta SIEMPRE y puede bloquear la salida.
 *
 * No es decoración: el scouting inmobiliario toca (a) términos de uso de portales
 * y (b) datos personales de particulares. Las dos cosas tienen consecuencias reales
 * —Idealista ha litigado contra scrapers— así que el bloqueo es duro, no un aviso.
 */

/** Fuentes con acceso legítimo declarado. Lo que no esté aquí, se bloquea. */
const FUENTES_PERMITIDAS = {
  catastro: 'Servicio web libre de la Sede Electrónica del Catastro (uso público, sin registro).',
  alerta_email: 'Aviso que el propio portal envía a un buzón del cliente tras guardar una búsqueda.',
  inmovilla: 'API del CRM con token del propio cliente.',
  boe: 'Portal de Subastas del BOE y sus alertas por email (información pública).',
  manual: 'Carga hecha a mano por un agente humano sobre algo que ya tiene delante.',
  idealista_api:
    'API oficial de idealista (Search API 3.5) con apikey+secret concedidos por idealista a este proyecto. '
    + 'Uso dentro de su cuota; ninguna extracción de la web. Ver src/fuentes/idealista-api.js.',
  rastreo_robots:
    'Rastreo de páginas que el propio portal declara rastreables en su robots.txt, '
    + 'con agente identificado y a ritmo lento. El módulo obedece robots.txt y para '
    + 'en cuanto un portal bloquea; no evade controles anti-bot. Ver src/fuentes/rastreador.js.',
};

/** Orígenes explícitamente prohibidos. */
const FUENTES_PROHIBIDAS = {
  scraping_portal:
    'Extracción automatizada saltándose lo que el portal declara o sus controles de acceso '
    + '(proxies residenciales, suplantación de huella, resolución de CAPTCHAs). No se hace. '
    + 'Para rastrear lo que el portal SÍ declara rastreable, usa el origen «rastreo_robots».',
};

/**
 * Avisos que acompañan a una oportunidad sin bloquearla: el riesgo existe pero la
 * decisión es del negocio, no de este módulo. Se registran para que quede constancia.
 */
const AVISOS = {
  rastreo_robots:
    'robots.txt no es una licencia: los Términos de Uso de algunos portales (idealista) '
    + 'prohíben la extracción automatizada aunque robots.txt no la vete. Decisión de negocio.',
};

function revisar(oportunidad, { destino } = {}) {
  const bloqueos = [];
  const origen = oportunidad?.origen || 'desconocido';

  if (FUENTES_PROHIBIDAS[origen]) {
    bloqueos.push({ regla: 'fuente_prohibida', detalle: FUENTES_PROHIBIDAS[origen] });
  } else if (!FUENTES_PERMITIDAS[origen]) {
    bloqueos.push({
      regla: 'fuente_no_declarada',
      detalle: `Origen «${origen}» sin base legal declarada. Añádelo a FUENTES_PERMITIDAS `
             + 'con su justificación antes de usarlo.',
    });
  }

  // Datos personales: el nombre o teléfono de un particular es dato personal (RGPD).
  // Se admite tenerlo para gestionar el encargo, pero nunca se difunde en la salida.
  if (oportunidad?.contacto && destino === 'publico') {
    bloqueos.push({
      regla: 'rgpd_difusion',
      detalle: 'La oportunidad lleva datos de contacto de un particular: no pueden salir '
             + 'a una vista pública. Solo al agente asignado.',
    });
  }

  const avisos = AVISOS[origen] ? [{ regla: 'tos_portal', detalle: AVISOS[origen] }] : [];

  return {
    ok: bloqueos.length === 0,
    bloqueos,
    avisos,
    nota: 'El agente no evade controles de acceso de ningún portal, no trata datos '
        + 'personales sin base legal y no contacta a ningún propietario por su cuenta: '
        + 'solo propone el contacto a un agente humano.',
  };
}

module.exports = { revisar, FUENTES_PERMITIDAS, FUENTES_PROHIBIDAS, AVISOS };
