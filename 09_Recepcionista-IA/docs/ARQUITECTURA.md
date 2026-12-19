# Arquitectura — Recepcionista IA (telefonista)

## Piezas y responsabilidades

1. **Plataforma de voz-IA** (Vapi / Retell / ElevenLabs Agents u otra).
   - Pone el **número de teléfono**, el **reconocimiento de voz** (STT), el
     **modelo conversacional** y la **síntesis de voz** (TTS).
   - Habla con el cliente, entiende el motivo y llama a nuestra API por webhook
     usando *function calling / tools*.
   - **Por qué gestionada y no montarlo todo a mano**: la telefonía en tiempo
     real (baja latencia, barge-in, transferencias) es difícil y frágil; una
     plataforma especializada lo resuelve. Requisito: **plan con datos en la UE**.

2. **Nuestra API** (este repo, Node/Express).
   - `enrutar-llamada`: aplica las reglas de negocio y decide **transferir** o
     **recado**, y a **quién**.
   - `tomar-recado`: notifica al agente/directora por WhatsApp/email.
   - `catastro/*`: consulta el Catastro y devuelve un informe del inmueble.
   - No almacena conversaciones; solo registra metadatos mínimos para auditar.

3. **Canales de notificación**: WhatsApp Business Cloud (o Twilio) y/o email.

## Flujo de una llamada

```
1. Entra la llamada al número de la centralita.
2. La voz-IA saluda: "Casas del Mediterráneo, ¿en qué puedo ayudarle?".
3. Según lo que diga el cliente, la voz-IA llama a /tools/enrutar-llamada con:
   { motivo, pideDirectora, agenteSolicitado, nombreLlamante, telefonoLlamante }
4. Nuestra API responde:
   - { accion: "transferir", destino: {tipo, nombre, telefono} }  → la voz-IA
     realiza una transferencia en caliente al teléfono del destino.
   - { accion: "recado" } → la voz-IA pide los datos y llama a /tools/tomar-recado,
     que avisa al agente/directora. El cliente cuelga tranquilo.
5. Si el cliente pregunta por un inmueble, la voz-IA usa /tools/catastro/* para
   dar datos oficiales (uso, superficie, año) en la propia llamada.
```

## Reglas de enrutado (configurables en `config/agentes.json`)

| Situación | Acción |
|---|---|
| Pide hablar con la directora | Transferir a la directora |
| Pide a un agente concreto (por nombre) y está activo | Transferir a ese agente |
| Fuera de horario | Recado + aviso |
| En horario, caso normal | Reparto entre agentes activos (round-robin) |
| No hay agentes activos | Recado + aviso |

## Despliegue sugerido

- **Node 20+**. Desplegable en Vercel/Render/una VPS con **HTTPS obligatorio**.
- Variables sensibles **solo** en el entorno (nunca en el repo).
- La plataforma de voz apunta sus webhooks a `https://TU-DOMINIO/tools/...`
  y envía la cabecera `x-webhook-secret`.

## Decisiones abiertas (confírmame)

- **Proveedor de voz** concreto (afecta al formato exacto de los webhooks; el
  esqueleto es agnóstico y se adapta en un rato).
- **Transferencia en vivo**: ¿a móviles del personal, a extensiones de centralita,
  o a un grupo? 
- **Idioma(s)**: castellano; ¿también valenciano?
