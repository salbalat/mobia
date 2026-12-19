# Seguridad — Recepcionista IA

> Contexto: la empresa **ya sufrió un ciberataque**. Esta plataforma se diseña
> partiendo de esa premisa: minimizar superficie, cifrar, aislar credenciales y
> dejar rastro para auditar. La auditoría del incidente y del resto de activos
> (web, correo, red) se lleva en el proyecto **`Cybersecurity`**
> (`~/Documents/Claude/Projects/Cybersecurity`), que ya tiene módulos de
> reconocimiento, web, email, red e IA. Este documento cubre **solo** la
> seguridad de la telefonista.

## 1. Medidas ya implementadas en el código

- **Autenticación de webhooks**: todos los `/tools/*` exigen el secreto
  compartido `WEBHOOK_SECRET` (cabecera `x-webhook-secret`), comparado en
  tiempo constante (`src/security.js`).
- **Lista blanca de IPs** opcional para la plataforma de voz (`IP_ALLOWLIST`).
- **Cabeceras de seguridad** con `helmet`.
- **Rate limiting** (120 req/min) para frenar abuso/fuerza bruta.
- **Límite de tamaño de cuerpo** (100 kb) contra payloads abusivos.
- **Secretos fuera del código**: todo en `.env` (en `.gitignore`); `agentes.json`
  con los teléfonos del personal **no** se versiona.
- **Minimización en logs** (`src/logger.js`): no se guarda la conversación;
  los teléfonos se enmascaran.

## 2. Medidas que debes aplicar en el despliegue

- **HTTPS obligatorio** (sin HTTP en claro). Renovación automática de certificado.
- **Gestor de secretos** del proveedor (variables de entorno cifradas), no ficheros.
- **Rotación** del `WEBHOOK_SECRET` y de las claves de voz/notificación cada X meses.
- **Principio de mínimo privilegio** en las claves de WhatsApp/email/voz.
- **Copias de seguridad** y registro centralizado (enviar los logs JSON a un SIEM
  o, como mínimo, a almacenamiento con retención y acceso restringido).
- **2FA** en todas las cuentas (plataforma de voz, WhatsApp Business, email, hosting).
- **Alertas** ante picos anómalos de llamadas o de errores 401/403.

## 3. RGPD (protección de datos — datos personales, NO de salud)

Aunque no hay datos de salud, sí se tratan datos personales de quien llama
(nombre, teléfono, motivo). Requisitos mínimos:

- **Aviso de grabación**: si se graba la llamada, informarlo al inicio y recabar
  el consentimiento. Si no es imprescindible grabar, **no grabar** (minimización).
- **Base legal e información**: informar de quién trata los datos y para qué
  (gestión de la llamada y del contacto comercial).
- **Residencia de datos en la UE**: contratar el plan europeo de la plataforma
  de voz y de los proveedores de notificación.
- **Encargados del tratamiento**: firmar el **contrato de encargo (art. 28 RGPD)**
  con cada proveedor (voz, WhatsApp/Twilio, email, hosting).
- **Minimización y retención**: guardar solo lo necesario y borrar recados y
  grabaciones pasado un plazo definido.
- **Derechos**: procedimiento para acceso/rectificación/supresión.

> Ya tienes documentos RGPD en `01_Plan/` (p. ej. *Cumplimiento-RGPD-AI-Act*).
> Conviene añadir un anexo específico para la telefonista y las grabaciones.

## 4. Enlace con el proyecto Cybersecurity

Antes de pasar a producción, ejecutar sobre esta plataforma el checklist de
**`Cybersecurity/cybersecurity/05_ia_seguridad`** (blindaje de proyectos de IA)
y registrar el resultado en `06_informes`. Toda prueba requiere la autorización
firmada de ese proyecto (`docs/AUTORIZACION.md`).
