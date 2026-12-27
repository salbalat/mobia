# Auditoría UX · 7. Estados del sistema

Alcance: P1 (acceso). Resto: no verificado (falta sesión).

## Matriz pantalla × estado

| Estado | P1 acceso | P2 a P9 |
|--------|-----------|---------|
| Primer uso | n/a (no hay onboarding en la pantalla de acceso) | no verificado |
| Vacío | n/a | no verificado |
| Cargando | no verificado | no verificado |
| Parcial | n/a | no verificado |
| Éxito tras acción | no verificado (no hay credenciales válidas) | no verificado |
| Error (datos vacíos o incorrectos) | **mal**: mismo mensaje para todo, sin anuncio a lector de pantalla | no verificado |
| Sin conexión o red lenta | no verificado | no verificado |
| Sesión caducada | no verificado | no verificado |

Lectura de la matriz: en P1, el único estado que se ha podido provocar es el error, y ahí el mensaje es genérico (U-01 en `02-usabilidad.md`) y no se anuncia (A-02 en `03-accesibilidad.md`).

## Hallazgos

| Id | Pantalla | Estado | Problema | Sev. | Evidencia | Propuesta |
|----|----------|--------|----------|------|-----------|-----------|
| E-01 | P1 | Error | Un único mensaje («Usuario o contraseña incorrectos») para campos vacíos y para credenciales malas | 2 Moderado | Snapshot tras pulsar «Entrar» sin datos | Mensajes distintos según el fallo (ver C-01 en `04-contenido.md`) |
| E-02 | P1 | Error | El error no se anuncia a lectores de pantalla | 2 Moderado | Evaluación: el `div.err` no tiene `role` ni `aria-live` (ver A-02 en `03-accesibilidad.md`) | `role="alert"` en el contenedor del error |

## Pantallas con sesión (copia de prueba, P2 a P9)

| Estado | P2 | P3 | P4 | P5 | P6 | P7 | P8 | P9 |
|--------|----|----|----|----|----|----|----|----|
| Vacío | bien (no probado) | bien («Sin recados», «Sin particulares asignados») | bien («Sin campañas todavía», con acción) | — | — | — | — | — |
| Cargando | — | — | — | **mal**: «Cargando…» y cifras «—» unos 6 s, sin esqueleto | — | — | — | — |
| Dato desactualizado | — | — | — | — | — | **mal**: «datos de hace 90 días» junto a «hoy a las 07:09» | — | — |
| Aviso de simulado | **mal**: solo al pie | **mal**: «datos de prueba» sí aparece | — | — | — | — | — | — |

Hallazgos nuevos:

| Id | Pantalla | Problema | Sev. | Evidencia | Propuesta |
|----|----------|----------|------|-----------|-----------|
| E-03 | P5 Compradores | Espera de unos 6 s con «Cargando…» y cifras vacías | 1 Leve | `copia-compradores.png` | Indicador o esqueleto |
| E-04 | P7 Scouting | Dato antiguo y dato de hoy en la misma pantalla | 2 Moderado | U-03 en `02-usabilidad.md` | Una sola fecha real |

Lo que no se ha probado en la copia: errores de servidor, sin conexión, sesión caducada a mitad de tarea (no provocados).

## Prueba de red lenta y sin conexión
- No se ha forzado la red (Playwright no se ha configurado con red limitada en esta auditoría). **No verificado.**

Siguiente: área «formularios» (`08-formularios.md`).
