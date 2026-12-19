/*
 * Síntesis de la oportunidad, en una frase que un agente humano pueda leer de un vistazo.
 * Claude solo si hay ANTHROPIC_API_KEY. El fallback determinista es OBLIGATORIO:
 * el harness no puede quedarse mudo porque falte una clave.
 *
 * La síntesis es orientativa. No afirma que el propietario quiera vender.
 */
const MODELO = process.env.SCOUT_CLAUDE_MODEL || 'claude-sonnet-5';

/** Redacción determinista a partir de los subagentes con datos. */
function determinista(op, subagents, global) {
  const conDatos = subagents.filter((s) => s.has_data && s.score != null);
  if (!conDatos.length) {
    const faltan = subagents.filter((s) => !s.has_data).length;
    return {
      text: `Sin señal suficiente para valorar la oportunidad: ${faltan} de ${subagents.length} `
          + 'modelos se han quedado sin datos. Hace falta completar la ficha antes de moverla.',
      model: 'reglas', source: 'deterministic',
    };
  }

  const fuertes = conDatos.filter((s) => s.score >= 60).sort((a, b) => b.score - a.score);
  const cabecera = op.direccion ? `${op.direccion}` : (op.ref_catastral || op.id);
  const precio = op.precio_pedido != null ? ` · ${op.precio_pedido.toLocaleString('es-ES')} €` : '';

  const cuerpo = fuertes.length
    ? `Motivos: ${fuertes.map((s) => s.finding).join(' ')}`
    : 'Ningún modelo la marca como oportunidad clara.';

  return {
    text: `${cabecera}${precio} — puntuación ${global.score ?? 's/d'}/100 (${global.band ?? 's/d'}), `
        + `${global.modelos_con_datos}/${subagents.length} modelos con datos. ${cuerpo}`,
    model: 'reglas', source: 'deterministic',
  };
}

/** Pide a Claude una síntesis breve. Si falla, cae al determinista sin ruido. */
async function conClaude(op, subagents, global) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;

  const resumen = subagents.map((s) =>
    `- ${s.es}: ${s.has_data ? `${s.score}/100 — ${s.finding}` : `sin datos (${s.finding})`}`).join('\n');

  const prompt = `Eres el analista de captación de una inmobiliaria de Valencia. `
    + `Resume en DOS frases, en español, para un agente comercial, si esta oportunidad merece una llamada.\n\n`
    + `Inmueble: ${op.direccion || op.ref_catastral || op.id}\n`
    + `Precio pedido: ${op.precio_pedido ?? 'desconocido'}\n`
    + `Puntuación global: ${global.score ?? 'sin datos'}/100\n\n`
    + `Modelos:\n${resumen}\n\n`
    + `Reglas: no afirmes que el propietario quiere vender; no inventes datos que no estén arriba; `
    + `si la señal es floja, dilo.`;

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: AbortSignal.timeout(Number(process.env.SCOUT_CLAUDE_TIMEOUT_MS || 20000)),
      headers: {
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: MODELO,
        max_tokens: 300,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const text = (json.content || []).map((c) => c.text || '').join(' ').trim();
    return text ? { text, model: MODELO, source: 'claude' } : null;
  } catch {
    return null;
  }
}

async function emitir(op, subagents, global) {
  return (await conClaude(op, subagents, global)) || determinista(op, subagents, global);
}

module.exports = { emitir, determinista };
