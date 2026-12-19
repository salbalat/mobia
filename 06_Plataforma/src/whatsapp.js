/*
 * Adaptador de WhatsApp Business API (BSP).
 * Modo simulado por defecto: "envía" registrando el mensaje y devolviendo un id.
 * Modo real: define WHATSAPP_TOKEN + WHATSAPP_PHONE_ID y MOCK_MODE=false.
 * Cumplimiento AI Act: el primer mensaje identifica que la atención puede ser
 * automatizada y ofrece hablar con una persona.
 */
const MOCK = process.env.MOCK_MODE !== 'false' || !process.env.WHATSAPP_TOKEN;

/** Construye el borrador de respuesta a un lead (inmueble + 2 alternativas + visita). */
function buildLeadReply({ first, agente = 'Ana', property, alts = [] }, eur) {
  const altTxt = alts.map((a, i) => `  ${i + 1}) ${a.ref} · ${a.barrio} · ${a.tipo} · ${eur(a.price)}`).join('\n');
  return (
    `Hola ${first}, soy ${agente} de Casas del Mediterráneo.\n` +
    `Gracias por tu interés en ${property.ref} (${property.barrio}). Sigue disponible.\n` +
    (altTxt ? `Según lo que buscas, también te encajarían:\n${altTxt}\n` : '') +
    `¿Te viene bien que te enseñe alguna esta semana?\n` +
    `Reserva tu visita aquí: calendly.com/casasmediterraneo\n` +
    `— Atención inicial asistida por IA; respóndeme y te atiende una persona.`
  );
}

/** Envía (o simula) un mensaje de WhatsApp. Devuelve {id, status, mode}. */
async function send(to, body) {
  if (MOCK) {
    return { id: 'wamid.mock_' + Math.abs(hash(to + body)).toString(36), status: 'sent', mode: 'mock' };
  }
  // --- Modo real (Cloud API) ---
  const url = `https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_ID}/messages`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body } }),
  });
  if (!res.ok) throw new Error('WhatsApp API ' + res.status + ': ' + (await res.text()));
  const j = await res.json();
  return { id: j.messages?.[0]?.id, status: 'sent', mode: 'real' };
}

function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) { h = (h << 5) - h + s.charCodeAt(i) | 0; } return h; }

module.exports = { MOCK, buildLeadReply, send };
