# Campañas (promociones) — canvas de clientes

Pantalla `campanas.html` de la app (V1, `08_App-Acceso`). Una campaña es una promoción
que Casas del Mediterráneo manda a su cartera; cada cliente avanza por etapas hasta
«interesado en comprar» o «no interesado», con una **posibilidad de compra** que elige
el agente.

```
Pendiente de envío → Enviado → Ha contestado → Informado (preventa) → Interesado | No interesado
                                                                     └→ Sin respuesta
```

Posibilidad de compra (la pone la persona, nunca la máquina): Muy alta · Alta · Media · Baja · Nula · Sin valorar.

## De dónde salen los datos — estado real (2026-09-21)

| Fuente | Qué aporta | Estado | Qué hace falta |
|---|---|---|---|
| **Inmovilla** (CRM, confirmado por Cristina el 21-sep) | Clientes de la cartera (`GET /clientes/buscar/`) y **seguimientos por fecha** (`/seguimientos/search/?fechaalta_desde=`) — si el mailing se anota como seguimiento, de ahí sale «enviado / falta por enviar» | `no_configurada` | El **token** (Ajustes → Opciones → Token para API Rest). Caduca a los 3 meses sin uso |
| **Outlook (Microsoft 365)** de Casas del Mediterráneo | Quién ha **contestado** al correo de la promoción | `no_configurada` | Autorización del cliente: app en su Microsoft 365 (Graph API, permiso `Mail.Read` sobre el buzón que envía) **o** contraseña de aplicación IMAP de ese buzón |
| **WhatsApp** | Aviso «promoción en preventa, te enviamos más información» | `no_configurada` | Su número en Meta WhatsApp Business (Cloud API). Mientras tanto: **borrador de un clic** (`wa.me`) que envía la persona |
| **Correo de seguimiento** | Mismo aviso por email | listo como **borrador de un clic** (`mailto:`) | Envío automático solo cuando esté Outlook autorizado (Graph `Mail.Send`) |
| **CSV / pegado** | Lista de enviados exportada del mailing de Inmovilla o de Outlook | **operativa** | — |
| **Manual** | Alta y cambio de etapa a mano | **operativa** | — |

La API de Inmovilla **no tiene endpoints de mailing ni campañas** (comprobado en
https://procesos.apinmo.com/api/v1/apidoc/ el 21-sep): solo Enums, Clientes,
Propiedades/Prospectos, Propietarios y Seguimientos. Los clientes traen flags
`enviosauto`, `nonewsletters`, `rgpdwhats` — sirven para saber a quién se le PUEDE
escribir, no qué se le ha escrito.

## Preguntas para la reunión de esta tarde con Cristina / Pau

1. **¿Cómo se manda la promoción exactamente?** ¿Desde el módulo de mailing de Inmovilla,
   desde Outlook con la lista de Inmovilla, o desde otra herramienta? → decide de dónde sale
   «enviado / falta por enviar».
2. **¿Queda anotado en Inmovilla como seguimiento** cuando se envía? Si sí, ¿con qué tipo de
   seguimiento (`keytiposeg`)? → con eso el canvas se rellena solo por API.
3. **¿Se puede exportar la lista de enviados** del mailing (CSV con nombre, email, fecha)?
   → vía inmediata para cargar el canvas hoy.
4. **¿Desde qué buzón sale el correo y a cuál llegan las respuestas?** (¿pau@, cristina@,
   info@?) → es el buzón que hay que autorizar.
5. **Autorización de Outlook**: ¿tienen administrador de Microsoft 365 (para registrar la
   app y dar `Mail.Read` a ese buzón) o preferís una **contraseña de aplicación** IMAP?
6. **El token de Inmovilla**: generarlo en la reunión (Ajustes → Opciones → Token para
   API Rest) y pasarlo por un canal seguro, no por correo.
7. **WhatsApp**: ¿tienen WhatsApp Business con número propio? ¿Quieren envío automático
   (Meta Cloud API, alta con su cuenta) o les vale el borrador de un clic que manda el agente?
8. **Textos** del aviso de preventa (correo y WhatsApp) y **qué promoción** es (nombre,
   inmueble/obra, fecha prevista de preventa).
9. **Consentimiento**: la lista que se mandó, ¿está filtrada por `nonewsletters`/RGPD?
   Los que no tengan consentimiento no deben entrar en el canvas de reenvíos.

## Cómo se conecta cada cosa cuando llegue

- **Inmovilla**: `INMOVILLA_TOKEN` en `.env` y en Vercel → `POST /api/campanas/:id/sync/inmovilla`
  trae clientes y seguimientos desde `fecha_envio` y los cruza con el canvas.
- **Outlook (Graph)**: `MS_TENANT_ID`, `MS_CLIENT_ID`, `MS_CLIENT_SECRET`, `MS_MAILBOX` →
  `POST /api/campanas/:id/sync/outlook` busca respuestas al asunto de la promoción y marca
  «ha contestado». Sin variables devuelve `no_configurada` con estas instrucciones.
- **WhatsApp**: `WHATSAPP_TOKEN` + `WHATSAPP_PHONE_ID` (el adaptador `src/whatsapp.js` ya existe).
