/*
 * Respaldo LLM para avisos de portales — ScrapeGraphAI + Ollama local.
 *
 * Cuándo entra: SOLO cuando `alertas-email.parsearAviso` no saca ningún anuncio de un correo
 * de portal que, sin embargo, enlaza al menos una ficha del portal (formato de aviso nuevo o raro).
 * Si el parser determinista funciona, esto no se ejecuta nunca.
 *
 * Qué NO hace: no descarga nada. El extractor Python recibe el texto del correo que ya está en
 * nuestro buzón; ScrapeGraphAI se usa sobre ese texto, jamás contra un portal (ver guardrail.js).
 *
 * Red anti-invención (el contrato prohíbe rellenar huecos a ojo):
 *   - url: tiene que ser ficha del portal (`esFicha`) Y aparecer literalmente en el correo; si no, el anuncio se descarta.
 *   - precio / m² / habitaciones: si el número no aparece en el correo con su unidad, se deja en null.
 *   - anunciante: 'particular' solo si el correo o el asunto lo dicen; si no, 'desconocido'.
 *
 * Activación: SCOUT_EXTRACTOR_LLM=1. Modelo: SCOUT_LLM_MODELO (qwen2.5:14b). Tiempo: SCOUT_LLM_TIMEOUT (ms, 180000).
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const DIR = path.join(__dirname, '..', '..', 'extractor-llm');
const PY = path.join(DIR, '.venv', 'bin', 'python');

const activo = () => process.env.SCOUT_EXTRACTOR_LLM === '1' && fs.existsSync(PY);

/** Todos los números que el correo muestra con una unidad dada, normalizados. */
function numerosCon(texto, unidad) {
  // Precio con la unidad delante o detrás («159.000 €», «EUR 159.000», «159000 euros»).
  const re = {
    euros: /(?:€|EUR)\s*(\d{1,3}(?:\.\d{3})+|\d{4,9})|(\d{1,3}(?:\.\d{3})+|\d{4,9})\s*(?:€|EUR|euros)/gi,
    m2: /(\d{2,4})\s*m(?:2|²)/gi,
    hab: /(\d{1,2})\s*(?:hab|dorm)/gi,
  }[unidad];
  return new Set([...String(texto).matchAll(re)].map((m) => Number((m[1] || m[2]).replace(/\./g, ''))));
}

const num = (v) => {
  if (v == null || v === '') return null;
  const n = Number(String(v).replace(/[^\d]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Filtra lo que devuelve el LLM contra el correo original. Exportada para las pruebas. */
function validar(crudos, correo, portal, { esFicha, anuncianteDe }) {
  const texto = String(correo.text || '');
  const precios = numerosCon(texto, 'euros'), m2s = numerosCon(texto, 'm2'), habs = numerosCon(texto, 'hab');
  const particularEnCorreo = anuncianteDe(texto) === 'particular' || /particular/i.test(correo.subject || '');
  const vistas = new Set();
  const out = [];
  for (const a of Array.isArray(crudos) ? crudos : []) {
    const url = String((a && a.url) || '').trim().replace(/[?#].*$/, '');
    if (!esFicha(url, portal) || !texto.includes(url) || vistas.has(url)) continue;
    vistas.add(url);
    const precio = num(a.precio), m2 = num(a.m2), hab = num(a.habitaciones);
    const anun = String(a.anunciante || '').toLowerCase();
    out.push({
      id: url,
      origen: 'alerta_email',
      extraido_por: 'llm_respaldo',
      portal,
      url,
      direccion: a.titulo ? String(a.titulo).slice(0, 160) : null,
      precio_pedido: precio && precios.has(precio) && precio >= 10000 && precio <= 10000000 ? precio : null,
      m2: m2 && m2s.has(m2) ? m2 : null,
      habitaciones: hab && habs.has(hab) ? hab : null,
      anunciante: anun === 'particular' && particularEnCorreo ? 'particular'
        : anun === 'agencia' && /\b(agencia|inmobiliaria|profesional)\b/i.test(texto) ? 'agencia' : 'desconocido',
      publicado_en: correo.date || null,
      visto_en: new Date().toISOString(),
      aviso_asunto: correo.subject || null,
    });
  }
  return out;
}

/**
 * Extrae anuncios de un correo con el LLM local. Nunca lanza: ante cualquier fallo devuelve [].
 * @param {object} correo {from, subject, date, text}
 * @param {string} portal
 * @param {object} deps   {esFicha, anuncianteDe} de alertas-email (se inyectan para no crear un ciclo)
 */
function extraer(correo, portal, deps, { ejecutar } = {}) {
  if (!ejecutar && !activo()) return [];
  const entrada = JSON.stringify({ portal, asunto: correo.subject || '', texto: correo.text || '' });
  let salida;
  if (ejecutar) salida = ejecutar(entrada);
  else {
    const r = spawnSync(PY, [path.join(DIR, 'extraer.py')], {
      input: entrada, encoding: 'utf8', timeout: Number(process.env.SCOUT_LLM_TIMEOUT || 180000), maxBuffer: 4 << 20,
    });
    if (r.error || r.status !== 0) return [];
    salida = r.stdout;
  }
  try {
    const j = JSON.parse(String(salida).trim().split('\n').pop());
    return validar(j.anuncios, correo, portal, deps);
  } catch {
    return [];
  }
}

module.exports = { extraer, validar, activo, numerosCon };
