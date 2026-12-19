# Automatización n8n — Respuesta a leads en <5 min

Motor de producción del flujo P1: cuando entra un lead de un portal, n8n lo puntúa,
responde por WhatsApp en menos de 5 minutos y lo registra en Inmovilla.

```
Portal (Idealista/Fotocasa/Habitaclia/web)
   └─ webhook ─▶ n8n
                 ├─ Scoring A/B/C + plantilla
                 ├─ Inmovilla: alta de contacto + demanda + seguimiento
                 ├─ WhatsApp: respuesta <5 min
                 └─ (Tier A) alerta al agente de zona
```

> La web de la plataforma (`06_Plataforma`) es el **panel del agente**; **n8n es el motor**
> que responde en tiempo real. Los dos comparten la misma lógica de scoring.

## Importar

1. Abre tu n8n (cloud o self-hosted) → **Workflows → Import from File** → `mediterra-leads-5min.json`.
2. Define estas **variables de entorno** en n8n (Settings → Variables / o variables del contenedor):
   - `INMOVILLA_TOKEN` — token de Inmovilla (Ajustes → Opciones → “Token para API Rest”).
   - `WHATSAPP_TOKEN` y `WHATSAPP_PHONE_ID` — de WhatsApp Business Cloud API.
3. Activa el workflow. Copia la **URL del webhook** del primer nodo.

## Conectar los portales

En cada portal (o en tu gestor de leads) configura el reenvío de leads (webhook/email-to-webhook)
a la URL del nodo **Webhook · Lead de portal**. Payload esperado (flexible):

```json
{ "nombre": "Laura Pérez", "telefono": "+34600111222", "email": "l@x.com",
  "ref": "CM-1234", "zona": "Russafa", "precio": 295000, "presupuesto": 280000,
  "source": "Idealista", "mensaje": "Me interesa, ¿se puede visitar esta semana?" }
```

## Qué hace cada nodo

| Nodo | Función |
|---|---|
| **Webhook · Lead de portal** | Recibe el lead en tiempo real. |
| **Scoring A/B/C + plantilla** | Normaliza, puntúa (presupuesto, zona, urgencia, canal) y redacta el WhatsApp (con aviso de IA + paso a humano). |
| **Inmovilla · Alta contacto / Demanda / Seguimiento** | Crea el contacto, su demanda y deja traza de la respuesta. |
| **WhatsApp · Respuesta <5 min** | Envía el mensaje por WhatsApp Business Cloud API. |
| **¿Tier A (caliente)?** | Rama para avisar al agente de zona (añade ahí tu notificación: email, Slack, llamada). |
| **Responder al portal** | Devuelve 200 al portal. |

## Notas
- **Plantillas de WhatsApp:** para iniciar conversación fuera de la ventana de 24 h, la plantilla
  debe estar **aprobada por Meta**. Mantén el tono de las plantillas para evitar bloqueos.
- **Datos en la UE / RGPD:** despliega n8n self-hosted en servidor propio/UE; firma DPA con WhatsApp BSP.
- **Confirmar con Inmovilla:** ruta exacta del listado de leads y nombres de campos (superficie/habitaciones)
  — se validan con `06_Plataforma/api/diag` cuando tengas el token.
- **Matching de 2 alternativas:** opcional, añadir un nodo HTTP que consulte la cartera de Inmovilla
  (`GET /propiedades/`) y filtre por zona y ±10 % de presupuesto antes del WhatsApp.

_Casas del Mediterráneo · Mediterra IA · Junio 2026_
