# Mediterra IA — Plataforma operativa

Plataforma de optimización inmobiliaria con IA para **Casas del Mediterráneo**.
Full-stack, **sin dependencias externas**: backend en Node + base de datos SQLite integrada,
y dos frontends con la identidad de marca. Arranca con un solo comando.

## En producción (Vercel + Supabase)

**🌐 https://mediterra-ia.vercel.app** — workspace del agente · `/direccion.html` panel de dirección.

Función serverless (`api/index.js`) + **persistencia real en Supabase** (los datos NO se reinician).
Capa de datos en `api/_data.js`: usa Supabase si están las env `SUPABASE_URL` + `SUPABASE_KEY`;
si no, memoria (demo). Redeploy: `cd 06_Plataforma && vercel --prod`.

- **Tablas:** en el proyecto Supabase `onyourmove`, aisladas con prefijo `med_` (med_opportunities,
  med_properties, med_leads, med_activities). No interfieren con nada de ese proyecto.
- **Gestión manual (CRUD):** mientras no haya Inmovilla, los agentes operan a mano —
  alta/baja de inmuebles, de oportunidades y registro de leads desde la propia interfaz.

### ⚠️ Seguridad — endurecer antes de cargar datos personales reales
Las tablas `med_` usan ahora una política RLS permisiva + la clave **anon** (válido para datos
simulados). Antes de meter datos personales reales (teléfonos de propietarios/leads):
1. Crea la env `SUPABASE_KEY` con la **service_role** (Supabase → Settings → API) en Vercel.
2. Elimina las políticas permisivas: `drop policy med_all on med_<tabla>;` en cada tabla.
Así solo el servidor (con service_role) accede; la clave pública deja de poder leer/escribir.

## Arrancar en local

```bash
cd 06_Plataforma
node server.js
```

La versión local usa SQLite (persistente en `data/`); la de Vercel usa memoria. Comparten la
misma lógica (`src/avm.js`, `src/scoring.js`, `src/seed.js`, adaptadores).

O **doble clic** en `Iniciar-Plataforma.command`.

Luego abre:
- **Workspace del agente** → http://localhost:4137/
- **Panel de dirección** → http://localhost:4137/direccion.html
- **API (salud)** → http://localhost:4137/api/health

> Requiere Node ≥ 22 (usa el módulo `node:sqlite` integrado). No hace falta `npm install`.

## Qué incluye

**Frontend del agente** (`public/index.html`)
- **Radar de captación** — oportunidades pre-mercado priorizadas por Índice de Captación (0–100), con señales, valoración y guion de contacto. Acción «Añadir a Inmovilla» que persiste.
- **Leads** — bandeja con scoring A/B/C y SLA. Botón **⚡ Simular lead entrante** que dispara el flujo real de respuesta **<5 min** (scoring → WhatsApp → Inmovilla) y lo registra.
- **Valoración IA (AVM)** — estimación hiperlocal en vivo con rango y comparables.
- **Mi cartera** — inmuebles en gestión con sugerencia de IA.

**Panel de dirección** (`public/direccion.html`)
- KPIs de negocio, embudo de captación, €/m² por barrio, impacto antes/después, mix de leads y **actividad en vivo** (se refresca cada 8 s).

**Backend** (`server.js` + `src/`)
- `src/db.js` — esquema y persistencia (SQLite, `data/mediterra.db`).
- `src/seed.js` — datos realistas de Valencia (deterministas), solo si la BD está vacía.
- `src/avm.js` — motor de valoración. `src/scoring.js` — captación + leads A/B/C.
- `src/inmovilla.js` — adaptador del CRM (lecturas y escrituras). `src/whatsapp.js` — WhatsApp BSP.

## API (resumen)

| Método | Ruta | Función |
|---|---|---|
| GET  | `/api/health` | Estado y modo (simulado/inmovilla) |
| GET  | `/api/opportunities?barrio=&q=` | Radar de captación |
| GET  | `/api/opportunities/:id` | Detalle de oportunidad |
| POST | `/api/opportunities/:id/capture` | Alta en Inmovilla |
| POST | `/api/opportunities/:id/call` | Programar llamada |
| POST | `/api/valuation` | Valoración AVM + comparables |
| GET  | `/api/leads` | Bandeja de leads |
| POST | `/api/leads` | **Ingesta de lead → respuesta <5 min** |
| POST | `/api/leads/:id/respond \| /assign \| /visit` | Acciones del lead |
| GET  | `/api/properties` | Cartera |
| GET  | `/api/dashboard` | KPIs de dirección |

## Pasar a producción (conectar lo real)

1. Copia `.env.example` → `.env`.
2. Pon `INMOVILLA_TOKEN` (Inmovilla → Ajustes → «Token para API Rest») y, opcional, `WHATSAPP_TOKEN` + `WHATSAPP_PHONE_ID`.
3. Cambia `MOCK_MODE=false` y reinicia.

Los adaptadores (`src/inmovilla.js`, `src/whatsapp.js`) ya tienen el modo real implementado;
los detalles finos de endpoints de Inmovilla se confirman con su documentación oficial
(ver `../06_Integracion-API/inmovilla-api-referencia.md`).

## Cumplimiento (RGPD + AI Act)
La atención inicial se identifica como automatizada y ofrece paso a humano; toda salida de IA es
un borrador que el agente aprueba; los datos del inmueble proceden de la ficha de Inmovilla.

_Casas del Mediterráneo · Valencia · Junio 2026_
