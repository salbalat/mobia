# Mediterra Scouting Harness — Contrato

Estado: contrato del módulo `10_SuperAgente-Scouting`. Documenta lo que el código
hace hoy. No define datos que no existan.

Ruta fuente de verdad: `/home/perrix/Proyectos/CasasDelMediterraneo/10_SuperAgente-Scouting`.

## Procedencia

La **forma** de este harness (subagentes + verticales + cribadores + guardrail +
síntesis + auditoría encadenada, y la regla de razonar solo con datos presentes)
está tomada literalmente del contrato ya operativo en MEISSON:

- `/home/perrix/Proyectos/Flux/docs/contracts/flux_phos_harness.md`
- `/home/perrix/MEISSON/src/okm/harness.py`

Se copia la arquitectura por ADR-013 (la implementación real manda). **No se copia
ningún dato, modelo ni regla clínica**: los subagentes, verticales y señales de este
documento son inmobiliarios y nada más.

## Objetivo

Detectar **oportunidades inmobiliarias** en la zona de Casas del Mediterráneo y
cribarlas antes de pasárselas a un agente humano, cubriendo los tres roles que
Salvador fijó el 2026-09-15 (ver `brainstorms/scouting-super-agente.md`):

- (a) fichar al propietario para llevar la venta,
- (b) detectar oportunidades de compra para inversores,
- (c) casar demandas de comprador con la cartera.

El harness razona **solo con datos presentes**. Si una fuente no está disponible,
queda marcada como `pendiente_datos` o `no_configurada`. No se inventan precios,
metros, titulares ni intenciones de venta.

## Shape raíz

```json
{
  "oportunidad": {},
  "features_count": 0,
  "features": {},
  "sources": {},
  "historial": {},
  "senales_mercado": {},
  "subagents": [],
  "vertical_agents": [],
  "avm": {},
  "cribadores": [],
  "guardrail": {},
  "synthesis": {},
  "audit": []
}
```

Campos obligatorios en toda respuesta válida: todos los de arriba. Un bloque sin
datos se devuelve vacío pero **presente**, con su estado honesto. No se omite.

## oportunidad

```json
{
  "id": "string",
  "origen": "inmovilla|catastro|boe|manual",
  "direccion": "string|null",
  "municipio": "string|null",
  "barrio": "string|null",
  "ref_catastral": "string|null",
  "precio_pedido": "number|null",
  "m2": "number|null",
  "habitaciones": "number|null",
  "anunciante": "particular|agencia|desconocido",
  "publicado_en": "datetime|null"
}
```

Reglas:

- `anunciante` solo vale `particular` si la fuente lo afirma. Si no consta, `desconocido`.
- `ref_catastral` se rellena desde Catastro cuando la dirección permite resolverla;
  si no, `null`.

## features y sources

`features` son las señales normalizadas que consumen los subagentes. `sources` dice
de dónde salió cada una, con el mismo juego de claves.

Señales leídas:

- `precio_pedido`
- `m2_anunciados`
- `m2_catastro`
- `precio_m2`
- `anio_construccion`
- `uso_catastral`
- `planta`
- `habitaciones`
- `dias_en_mercado`
- `bajadas_de_precio`
- `precio_inicial`
- `republicaciones`
- `avm_estimado`
- `avm_ppm_zona`

Reglas:

- Los valores pasan por rangos plausibles (m² entre 15 y 2000, precio entre 10.000 y
  10.000.000 €, año entre 1800 y el año en curso). Fuera de rango **se descarta**, no
  se corrige a ojo.
- `m2_catastro` y `m2_anunciados` **no se mezclan**: la discrepancia entre ambos es en
  sí misma una señal (`m2_discrepancia`).
- Un valor ausente es `null`, nunca 0.

## historial

```json
{
  "available": true,
  "dias_en_mercado": 0,
  "precio_inicial": 0,
  "precio_actual": 0,
  "variacion_pct": 0,
  "bajadas": [],
  "republicaciones": 0,
  "primera_vez_visto": "datetime|null",
  "ultima_vez_visto": "datetime|null"
}
```

Regla: `available: false` si el inmueble se ve por primera vez. No se estima
antigüedad de anuncio que no se haya observado.

## senales_mercado

```json
{
  "ppm_zona": { "valor": 0, "fuente": "string", "n_comparables": 0, "nota": "string" },
  "comparables": [],
  "nota": "string"
}
```

Regla: si no hay comparables reales, `n_comparables: 0` y `valor: null`. El AVM del
proyecto (`08_App-Acceso/src/avm.js`) usa una base €/m² por barrio del informe de
mercado; **eso es una base de referencia, no un comparable observado**, y se marca
como tal en `fuente`.

## subagents

Seis modelos de oportunidad. Shape por item:

```json
{
  "slug": "string",
  "es": "string",
  "score": "number|null",
  "band": "alta|media|baja|null",
  "finding": "string",
  "has_data": true,
  "inputs_used": {},
  "warnings": [],
  "version": "string"
}
```

Modelos:

| slug | qué detecta |
|---|---|
| `precio_bajo_mercado` | precio pedido por debajo del AVM de la zona |
| `particular_sin_agencia` | lo vende el propietario ⇒ captable |
| `tiempo_en_mercado` | lleva demasiado sin venderse ⇒ propietario receptivo |
| `bajada_de_precio` | ha bajado el precio ⇒ urgencia |
| `republicacion` | se ha vuelto a publicar ⇒ encargo anterior fallido |
| `casacion_demanda` | encaja con una demanda viva de la cartera |

Reglas:

- Si faltan features, `has_data: false`, `score: null` y `finding` explica **qué falta**.
- `score` es 0-100 y mide **oportunidad**, no certeza de venta.

## vertical_agents

```json
{
  "slug": "string",
  "es": "string",
  "status": "conectado|parcial|pendiente_datos|guardrail_activo",
  "coverage_pct": 0,
  "signals_present": [],
  "sources": {},
  "backing_subagents": [],
  "finding": "string"
}
```

Verticales: `captacion_propietario`, `inversion_compra`, `casacion_demanda`,
`valoracion_avm`, `legal_urbanistico`, `financiacion`.

Regla: `coverage_pct` mide señales presentes, no probabilidad de cerrar la operación.

## avm

```json
{
  "available": true,
  "estimado": 0, "min": 0, "max": 0, "ppm": 0,
  "base_zona": 0, "factores": {},
  "fuente": "08_App-Acceso/src/avm.js",
  "nota": "string"
}
```

Regla: reutiliza el motor del proyecto. No se duplica la lógica de valoración aquí.

## cribadores

Filtros duros que se aplican **antes** de pasar nada a un humano.

```json
[ { "slug": "string", "pasa": true, "motivo": "string" } ]
```

Cribadores actuales: `zona_operativa`, `tipo_admitido`, `datos_minimos`,
`no_duplicado`, `precio_plausible`.

Regla: si un cribador no pasa, la oportunidad **no se enruta**, pero se devuelve
igualmente con el motivo. Nada se descarta en silencio.

## guardrail

```json
{
  "ok": true,
  "bloqueos": [],
  "nota": "El agente no extrae datos de portales cuyos términos lo prohíben, no trata datos personales sin base legal y no contacta a ningún propietario por su cuenta: solo propone el contacto a un agente humano."
}
```

Reglas (**no eliminar de UI ni de contrato**):

1. **Nada de scraping de portales cuyos términos de uso lo prohíben.** Solo fuentes
   con acceso legítimo: API con credencial del cliente, servicio público libre, o
   carga manual de algo que el agente humano ya tiene delante.
2. **RGPD**: los datos de un particular que anuncia su vivienda son datos personales.
   No se almacenan sin base legal ni se usan para nada distinto de la gestión del
   encargo.
3. **El agente no contacta a nadie.** Propone; contacta la persona.
4. Nada de valoraciones presentadas como tasación oficial.

## synthesis

```json
{ "text": "string", "model": "string", "source": "claude|deterministic" }
```

Regla: Claude solo si hay `ANTHROPIC_API_KEY`. **Fallback determinista obligatorio.**
La síntesis es orientativa; no afirma que el propietario quiera vender.

## audit

```json
[ { "event": "string", "prev": "string", "hash": "string", "at": "datetime" } ]
```

Eventos: `oportunidad.ingerida`, `catastro.consultado`, `historial.cargado`,
`avm.calculado`, `subagents.evaluados`, `verticales.conectados`,
`cribadores.aplicados`, `guardrail.revisado`, `synthesis.emitida`.

Regla: append-only con cadena de hashes. No quitar eventos sin adaptar consumidores.

## Fuentes de datos y su estado

| fuente | acceso | estado hoy (2026-09-20) |
|---|---|---|
| Catastro OVC | libre, sin registro | **operativa y probada** |
| Inmovilla | API REST con token del cliente | `no_configurada` — falta `INMOVILLA_TOKEN` |
| Subastas BOE | portal sin API oficial; alertas por email | `pendiente_datos` |
| idealista | API bajo solicitud | `no_configurada` |
| manual | JSON que carga el agente | operativa |

## Reglas de cambio

1. No renombrar claves del contrato sin migrar el CLI y cualquier pantalla que lo lea.
2. No ocultar bloques vacíos: estado honesto.
3. No convertir `desconocido` en `particular` por conveniencia.
4. No mezclar `m2_catastro` con `m2_anunciados`.
5. No añadir una fuente sin declarar su base legal en `guardrail`.
6. No persistir ni contactar: este módulo propone, no ejecuta.
