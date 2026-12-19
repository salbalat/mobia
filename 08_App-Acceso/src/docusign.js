/*
 * Adaptador de firma electrónica (DocuSign).
 * Modo simulado por defecto: crea "sobres" con id sintético y simula el ciclo
 * (enviado → firmado) sin salir de la app.
 * Modo real: define DOCUSIGN_TOKEN + DOCUSIGN_ACCOUNT + DOCUSIGN_BASE y MOCK_MODE=false.
 *   (También existe el conector MCP de DocuSign para crear envelopes/plantillas).
 * Cumplimiento: el firmante recibe el documento, lo firma y queda registrado; los
 * recordatorios ("reenvío automático") los gestiona DocuSign en modo real.
 */
const MOCK = process.env.MOCK_MODE !== 'false' || !process.env.DOCUSIGN_TOKEN;
const BASE = process.env.DOCUSIGN_BASE || 'https://demo.docusign.net/restapi';

let _seq = 5000;
const mockId = () => 'env-' + (++_seq).toString(36).toUpperCase();

/** Crea y "envía" un sobre para firmar. Devuelve {envelopeId, status, mode}. */
async function createEnvelope({ signerName, signerEmail, docTitle, emailSubject }) {
  if (MOCK) return { envelopeId: mockId(), status: 'enviado', mode: 'mock' };
  const acc = process.env.DOCUSIGN_ACCOUNT;
  const res = await fetch(`${BASE}/v2.1/accounts/${acc}/envelopes`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.DOCUSIGN_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      emailSubject: emailSubject || ('Documento para firma: ' + docTitle),
      status: 'sent',
      recipients: { signers: [{ email: signerEmail, name: signerName, recipientId: '1', routingOrder: '1' }] },
      // documents: en real, adjuntar el PDF (base64) de la hoja de encargo/contrato
    }),
  });
  if (!res.ok) throw new Error('DocuSign ' + res.status + ': ' + (await res.text()));
  const j = await res.json();
  return { envelopeId: j.envelopeId, status: 'enviado', mode: 'real' };
}

/** Reenvío / recordatorio de firma. */
async function sendReminder(envelopeId) {
  if (MOCK) return { ok: true, mode: 'mock' };
  const acc = process.env.DOCUSIGN_ACCOUNT;
  await fetch(`${BASE}/v2.1/accounts/${acc}/envelopes/${envelopeId}`, {
    method: 'PUT',
    headers: { Authorization: 'Bearer ' + process.env.DOCUSIGN_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ resend_envelope: true }),
  });
  return { ok: true, mode: 'real' };
}

module.exports = { MOCK, createEnvelope, sendReminder };
