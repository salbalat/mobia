# Auditoría UX · 5. Jerarquía y claridad visual

Alcance: P1 (`login.html`) en escritorio y a 390 px. Resto: no verificado.

## Prueba de los 5 segundos (P1)
- Lo que se recuerda: logo «Mobia», «Acceso a la plataforma», los botones de nombres y el botón azul «Entrar».
- Coincide con lo que la pantalla debe comunicar: sí. Es una pantalla de acceso.

## Acción principal
- Hay una sola acción principal clara: el botón azul ancho «Entrar» (`capturas/login-movil-390.png`). Ninguna otra acción compite con ella.
- Los botones de usuario tienen el mismo peso visual, salvo «Dirección», que tiene borde teal y no se sabe si está seleccionado por defecto (sin dato; no verificado).

## Por pantalla

| Pantalla | Resultado 5 s | Acción principal | Estado |
|----------|---------------|------------------|--------|
| P1 escritorio | Logo, título, usuarios, formulario | Entrar | verificada |
| P1 móvil 390 px | Todo el formulario visible sin desplazarse (`capturas/login-movil-390.png`) | Entrar | verificada |
| P2 a P9 | — | — | no verificado (falta sesión) |

## Hallazgos

| Id | Pantalla | Problema | Sev. | Evidencia | Propuesta |
|----|----------|----------|------|-----------|-----------|
| J-01 | P1 | El botón «Dirección» tiene borde teal y los demás gris. Puede leerse como «elegido» sin estarlo. | 1 Leve | `capturas/login-escritorio.png` | Quitar el borde teal fijo o marcar el seleccionado con un estado claro |
| J-02 | P1 | El texto «¿QUIÉN ENTRA?» y el pie «Mobia · Valencia» son muy pequeños (11 px) y de bajo contraste. | 1 Leve | `capturas/login-escritorio.png` (ver A-04 en `03-accesibilidad.md`) | Subir a 12-13 px y oscurecer el color |

## Lo que funciona
- Jerarquía vertical clara: logo, título, selección de usuario, campos, acción.
- Espacio en blanco suficiente en móvil.

## Pantallas con sesión (copia de prueba, P2 a P9)

Prueba de los 5 segundos sobre las capturas:

| Pantalla | Lo que se recuerda | Acción principal | Hallazgo |
|----------|--------------------|------------------|----------|
| P2 Workspace (`copia-index-radar.png`) | Radar de captación, cifras grandes, lista de oportunidades | Ninguna clara: la lista compite con los filtros | J-03 Leve |
| P3 Panel (`copia-direccion-panel.png`) | Muchas cifras y tablas a la vez, con la mezcla de «datos de prueba» y datos de la app | No hay una acción principal; todo pesa igual | J-04 Moderado |
| P4 Campañas (`copia-campanas.png`) | «Canvas de clientes», botón «+ Nueva campaña» | «+ Nueva campaña» y «Importar» compiten | J-05 Leve |
| P5 Compradores (`copia-compradores.png`) | Cifras «—» y tabla | Cifras vacías durante la carga | (ver U-05) |
| P6 Redes, P9 Vídeo | Selección de inmueble | Clara | sin hallazgo |
| P7 Scouting | Cifras, filtros, «Rastrear ahora» y «Guardar» | «Rastrear ahora» (escritura) compite con los filtros | J-06 Leve |
| P8 Seguridad | Comprobaciones con «Solo red privada», etc. | Clara | sin hallazgo |

| Id | Pantalla | Problema | Sev. | Evidencia | Propuesta |
|----|----------|----------|------|-----------|-----------|
| J-03 | P2 | La lista de oportunidades y los filtros tienen el mismo peso | 1 Leve | `copia-index-radar.png` | Destacar la lista y dejar los filtros plegados |
| J-04 | P3 | Demasiadas cifras y tablas con el mismo peso; no hay acción principal | 2 Moderado | `copia-direccion-panel.png` | Una fila de «lo que hay que hacer hoy» arriba |
| J-05 | P4 | «+ Nueva campaña» e «Importar contactos» con el mismo peso | 1 Leve | `copia-campanas.png` | Dejar una acción principal |
| J-06 | P7 | «Rastrear ahora» (acción de escritura) con el mismo peso que los filtros | 1 Leve | `copia-scouting.png` | Separar la acción de rastreo del resto |

Siguiente: área «navegación» (`06-navegacion.md`).
