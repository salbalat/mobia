/*
 * Fichas para redes — textos listos para publicar (Instagram, Facebook, TikTok/Reels y estado de
 * WhatsApp) a partir de un inmueble de la cartera.
 *
 * Mismo principio que el resto de la app (mock-first): sin clave de IA escribe con plantillas
 * fijas; con ANTHROPIC_API_KEY (puesta desde la caja, nunca en el código) los redacta Claude.
 * Si la IA falla o tarda, se vuelve a la plantilla: la pantalla nunca se queda sin texto.
 *
 * NO publica nada en ninguna red: solo devuelve los textos para que el agente los copie.
 * Sin dependencias: la llamada a la API va con fetch (Node 22), como el resto de integraciones.
 */
const API_URL = process.env.ANTHROPIC_BASE_URL ? process.env.ANTHROPIC_BASE_URL.replace(/\/$/, '') + '/v1/messages' : 'https://api.anthropic.com/v1/messages';
const MODELO = process.env.REDES_IA_MODELO || 'claude-opus-5-5';
const TIEMPO_MAX_MS = 60000;

const REDES = {
  instagram: { nombre: 'Instagram', que: 'post de feed: gancho + texto + llamada a la acción + hashtags' },
  facebook: { nombre: 'Facebook', que: 'publicación algo más larga y explicativa' },
  tiktok: { nombre: 'TikTok / Reels', que: 'guion de vídeo de 20-30 s por escenas + texto del pie' },
  whatsapp: { nombre: 'Estado de WhatsApp', que: 'texto muy corto para el estado o una difusión' },
};
const modo = () => (process.env.ANTHROPIC_API_KEY ? 'claude' : 'plantilla');

const eur = (n) => (Number(n) > 0 ? Math.round(Number(n)).toLocaleString('es-ES') + ' €' : '');
const limpio = (s, max = 200) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);
const etiqueta = (s) => '#' + limpio(s, 40).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]/g, '');

// Junta lo que sabe la cartera con lo que añade el agente en pantalla. Solo datos del inmueble,
// nunca del propietario: lo que sale de aquí acaba en una red pública.
function datosDe(prop, extras) {
  const x = extras || {};
  const num = (v) => (Number(v) > 0 ? Math.round(Number(v)) : null);
  return {
    ref: limpio(prop.ref, 20),
    tipo: limpio(prop.tipo || 'Vivienda', 30),
    barrio: limpio(prop.barrio || 'València', 60),
    m2: num(prop.m2),
    precio: num(prop.price),
    habitaciones: num(x.habitaciones),
    banos: num(x.banos),
    rasgos: (Array.isArray(x.rasgos) ? x.rasgos : []).map((r) => limpio(r, 40)).filter(Boolean).slice(0, 12),
    notas: limpio(x.notas, 400),
    operacion: x.operacion === 'alquiler' ? 'alquiler' : 'venta',
  };
}

function resumenCorto(d) {
  return [d.habitaciones && d.habitaciones + ' hab.', d.banos && d.banos + ' baños', d.m2 && d.m2 + ' m²'].filter(Boolean).join(' · ');
}

function hashtags(d) {
  return [...new Set([etiqueta(d.barrio), '#Valencia', '#Inmobiliaria', etiqueta(d.tipo + (d.operacion === 'venta' ? 'EnVenta' : 'EnAlquiler')), '#Mobia'])].filter((h) => h.length > 1);
}

// Textos sin IA: fijos, honestos (solo lo que viene en los datos) y útiles desde el primer día.
function plantilla(d) {
  const precio = eur(d.precio);
  const accion = d.operacion === 'venta' ? 'en venta' : 'en alquiler';
  const titulo = `${d.tipo} ${accion} en ${d.barrio}`;
  const resumen = resumenCorto(d);
  const rasgos = d.rasgos.length ? d.rasgos.join(', ') : '';
  const pie = `Ref. ${d.ref} · Mobia, en València desde 1996.`;
  const tags = hashtags(d).join(' ');
  return {
    instagram: {
      titulo,
      texto: [`✨ ${titulo}${precio ? ' por ' + precio : ''}`, resumen, rasgos && `Lo mejor: ${rasgos}.`, d.notas, '📩 Escríbenos por mensaje directo o WhatsApp y te enseñamos la vivienda.', pie].filter(Boolean).join('\n\n'),
      hashtags: hashtags(d),
    },
    facebook: {
      titulo,
      texto: [`🏡 ${titulo}`, [resumen, precio && 'Precio: ' + precio].filter(Boolean).join(' · '), rasgos && `Destaca por: ${rasgos}.`, d.notas, '¿Quieres verla? Escríbenos y te organizamos una visita sin compromiso.', pie].filter(Boolean).join('\n\n'),
      hashtags: hashtags(d).slice(0, 3),
    },
    tiktok: {
      titulo,
      texto: [
        `ESCENA 1 (0-3 s): fachada o mejor estancia. Texto en pantalla: «${titulo}».`,
        `ESCENA 2 (3-12 s): recorrido por el salón y la cocina.${resumen ? ' Texto: «' + resumen + '».' : ''}`,
        `ESCENA 3 (12-22 s): ${rasgos ? 'planos de ' + rasgos + '.' : 'detalles que más llaman la atención.'}`,
        `ESCENA 4 (22-30 s): cierre con logo.${precio ? ' Texto: «' + precio + '».' : ''} «Escríbenos para verla».`,
        '',
        `PIE: ${titulo}${precio ? ' · ' + precio : ''} · ${pie} ${tags}`,
      ].join('\n'),
      hashtags: hashtags(d),
    },
    whatsapp: {
      titulo,
      texto: `🏠 ${titulo}${resumen ? ' · ' + resumen : ''}${precio ? ' · ' + precio : ''}. ¿Te interesa? Contéstame y te paso fotos. (Ref. ${d.ref})`,
      hashtags: [],
    },
  };
}

const SISTEMA = `Eres el redactor de redes sociales de Mobia, agencia inmobiliaria de València desde 1996.
Escribes en español de España, cercano y profesional, sin exagerar.
Reglas que no se rompen:
- Usa solo los datos que te dan. No inventes metros, habitaciones, vistas, reformas, calidades ni nada que no esté.
- Si das el precio, copia la cifra exacta que te dan.
- Incluye siempre la referencia del inmueble.
- Nada de datos personales del propietario ni dirección exacta: solo barrio.
- Nada de promesas de rentabilidad ni de frases discriminatorias.`;

function esquema(redes) {
  const pieza = { type: 'object', additionalProperties: false, required: ['titulo', 'texto', 'hashtags'], properties: { titulo: { type: 'string' }, texto: { type: 'string' }, hashtags: { type: 'array', items: { type: 'string' } } } };
  return { type: 'object', additionalProperties: false, required: redes, properties: Object.fromEntries(redes.map((r) => [r, pieza])) };
}

async function conClaude(d, redes, fetchImpl) {
  const pedido = redes.map((r) => `- ${r}: ${REDES[r].que}`).join('\n');
  const res = await fetchImpl(API_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'anthropic-beta': 'server-side-fallback-2026-07-01' },
    body: JSON.stringify({
      model: MODELO,
      max_tokens: 8000,
      system: SISTEMA,
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: esquema(redes) } },
      messages: [{ role: 'user', content: `Datos del inmueble (JSON):\n${JSON.stringify(d)}\n\nEscribe una pieza para cada red:\n${pedido}\nEn "hashtags" pon de 3 a 8, con #, sin repetir los del texto.` }],
    }),
    signal: AbortSignal.timeout(TIEMPO_MAX_MS),
  });
  if (!res.ok) throw new Error('La IA respondió ' + res.status);
  const msg = await res.json();
  if (msg.stop_reason === 'refusal') throw new Error('La IA no quiso redactar este texto');
  const txt = (msg.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  const out = JSON.parse(txt);
  for (const r of redes) if (!out[r] || typeof out[r].texto !== 'string') throw new Error('Respuesta de la IA incompleta');
  return out;
}

/** Devuelve { modo, piezas: { red: { titulo, texto, hashtags } }, aviso? }. Nunca lanza por la IA. */
async function generar({ prop, extras, redes, fetchImpl = fetch }) {
  const elegidas = (Array.isArray(redes) && redes.length ? redes : Object.keys(REDES)).filter((r) => REDES[r]);
  const d = datosDe(prop, extras);
  const base = plantilla(d);
  const soloElegidas = (p) => Object.fromEntries(elegidas.map((r) => [r, p[r]]));
  if (modo() !== 'claude') return { modo: 'plantilla', datos: d, piezas: soloElegidas(base) };
  try {
    return { modo: 'claude', datos: d, piezas: await conClaude(d, elegidas, fetchImpl) };
  } catch (e) {
    return { modo: 'plantilla', datos: d, piezas: soloElegidas(base), aviso: 'No se pudo usar la IA (' + e.message + '); van los textos de plantilla.' };
  }
}

module.exports = { REDES, modo, datosDe, plantilla, generar };
