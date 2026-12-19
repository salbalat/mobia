# Conectar la plataforma de voz (Vapi)

La telefonista usa **Vapi** como plataforma de voz: pone el número, escucha,
habla y —cuando hace falta— llama a **nuestra API** (`/vapi/tools`) para enrutar,
tomar recado o consultar el Catastro.

## Lo único que tienes que hacer tú (necesita cuenta)

1. **Crea cuenta en Vapi** (https://vapi.ai) con **plan de datos en la UE** (RGPD).
2. **Compra/asigna un número de teléfono** en Vapi (o conecta el de la agencia).
3. **Crea el asistente** con la plantilla [`voice/vapi-assistant.json`](../voice/vapi-assistant.json):
   - Guion en español ya escrito.
   - Voz: elige una voz española (rellena `voiceId`).
   - `server.url` → `https://recepcionista-ia-casasmediterraneo.vercel.app/vapi/tools`
   - `server.secret` → el mismo valor que la variable **`VAPI_SECRET`** del servidor.
4. **Añade `VAPI_SECRET` en Vercel** (genera uno con `openssl rand -hex 32`) y
   ponlo idéntico en el asistente de Vapi.

## Cómo fluye una llamada

```
Cliente → número de Vapi → asistente (habla en español)
   │
   ├─ "quiero hablar con la directora" / con un agente / gestión normal
   │      → tool enrutar_llamada → responde "TRANSFERIR|+34...|..." o "RECADO|..."
   │      → si TRANSFERIR: el asistente transfiere al número indicado
   │      → si RECADO: pide datos y llama a tool tomar_recado (WhatsApp/email)
   │
   └─ "¿qué me puede decir del inmueble en...?"
          → tool consultar_catastro → el asistente lee uso, m², año
```

## Seguridad de esta integración

- El endpoint `/vapi/tools` exige el secreto **`x-vapi-secret`** (distinto del
  `WEBHOOK_SECRET` de las pruebas por curl). Sin él → 401.
- Responde siempre HTTP 200 con `{ results: [...] }` (requisito de Vapi), pero
  solo procesa si el secreto es válido.

## Transferencia en vivo (ya implementada)

Cuando `enrutar_llamada` decide transferir, el servidor ejecuta la transferencia
con el **Live Call Control** de Vapi: hace POST al `controlUrl` que Vapi incluye
en el payload (`message.call.monitor.controlUrl`) con:

```json
{ "type": "transfer", "destination": { "type": "number", "number": "+34..." },
  "content": "Le paso con ... , un momento por favor." }
```

- Por defecto transfiere a **móviles** (E.164, `+34...`) de `config/agentes.json`.
- Para **extensiones de centralita** (SIP), añade `sipUri` al destino y el
  código ya lo usa (`src/transfer.js`).
- Si la transferencia falla, la telefonista ofrece tomar recado automáticamente.

> Requiere probarlo con una **llamada real** de Vapi (el `controlUrl` solo existe
> en llamadas en curso). Todo lo demás está verificado.

## Notificaciones de recado (ya implementadas)

`tomar_recado` avisa al agente/directora por **WhatsApp** y/o **email**:

- **WhatsApp Business Cloud**: pon `WHATSAPP_API_TOKEN` y `WHATSAPP_PHONE_ID`.
  Aviso: WhatsApp exige **plantilla aprobada** para escribir al personal si no
  han hablado con el número en las últimas 24 h.
- **Email (Resend)**: pon `NOTIFY_EMAIL_API_KEY` (clave de Resend) y
  `NOTIFY_EMAIL_FROM` (remitente de un dominio verificado). Para otro proveedor
  SMTP/API, se cambia solo `src/notify.js`.

Sin credenciales, la telefonista sigue funcionando y anota el recado (degradación
elegante); solo no lo envía.

## Alternativa: Retell

Si prefieres **Retell** en lugar de Vapi, el diseño es el mismo (un webhook de
herramientas). Solo cambia el formato del payload; se adapta `src/vapi.js` a un
`src/retell.js` equivalente. Dímelo y lo preparo.

## Referencias

- Vapi · Custom Tools: <https://docs.vapi.ai/tools/custom-tools>
- Vapi · Server URLs: <https://docs.vapi.ai/server-url>
