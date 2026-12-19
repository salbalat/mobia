# 09 · Recepcionista IA (telefonista) — Casas del Mediterráneo

Agente de voz que **contesta las llamadas** de la inmobiliaria, las **redistribuye**
a cualquiera de los **agentes** o a la **directora**, y puede **consultar el Catastro**
de un inmueble en tiempo real durante la llamada.

Sustituye a la telefonista: atiende 24/7, transfiere en vivo cuando procede y
toma recado (con aviso por WhatsApp/email) cuando no hay nadie disponible.

## Cómo funciona (visión rápida)

```
  Cliente llama
        │
        ▼
  Nº de la centralita  ──►  Plataforma de voz-IA (Vapi/Retell)
                                 │  (habla con el cliente, entiende el motivo)
                                 │  llama por webhook a NUESTRA API ▼
                                 ├─►  POST /tools/enrutar-llamada   → transferir o recado
                                 ├─►  POST /tools/tomar-recado      → WhatsApp/email al agente
                                 └─►  POST /tools/catastro/*        → informe del inmueble
```

Este repositorio es **nuestra API** (la caja de la derecha). La voz, el número de
teléfono y el reconocimiento del habla los pone la plataforma de voz contratada.

## Estructura

| Ruta | Qué es |
|---|---|
| `src/server.js` | API Express con los endpoints que invoca la plataforma de voz. |
| `src/routing.js` | Decide a quién pasar la llamada (directora / agente / recado). |
| `src/notify.js` | Envía el recado por WhatsApp / email. |
| `src/catastro.js` | Consulta los servicios web libres del Catastro. |
| `src/security.js` | Seguridad de los webhooks (secreto compartido + IPs). |
| `src/logger.js` | Registro con minimización de datos personales (RGPD). |
| `config/agentes.example.json` | Plantilla de agentes/directora/horario. Copiar a `agentes.json`. |
| `docs/` | Arquitectura, Seguridad y Catastro. |

## Puesta en marcha

```bash
cd 09_Recepcionista-IA
npm install
cp .env.example .env                 # y rellena los valores
cp config/agentes.example.json config/agentes.json   # datos reales del equipo
npm start
```

Comprobación rápida (sin plataforma de voz):

```bash
curl -s localhost:3000/health
curl -s -X POST localhost:3000/tools/catastro/por-referencia \
  -H "x-webhook-secret: $WEBHOOK_SECRET" -H "content-type: application/json" \
  -d '{"provincia":"VALENCIA","municipio":"VALENCIA","rc":"REFERENCIA_CATASTRAL"}'
```

## Lo que tienes que aportar tú (no puedo crear cuentas ni claves)

1. **Cuenta en la plataforma de voz** (Vapi / Retell / similar) con **plan UE (RGPD)**
   y un **número de teléfono** para la centralita.
2. **Credenciales de notificación**: WhatsApp Business Cloud (o Twilio) y/o email.
3. Rellenar `.env` y `config/agentes.json` con teléfonos y horario reales.

Detalles en [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md),
[`docs/SEGURIDAD.md`](docs/SEGURIDAD.md) y [`docs/CATASTRO.md`](docs/CATASTRO.md).

## Estado

Esqueleto funcional: enrutado, seguridad de webhooks y Catastro operativos.
Pendiente de conectar credenciales reales de voz y de notificación (marcado con `TODO`).
